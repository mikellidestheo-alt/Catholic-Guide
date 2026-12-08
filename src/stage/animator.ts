import type { Frame } from "./renderer.ts";
import type { Manifest } from "./assets.ts";
import type { StageState } from "../shared/bus.ts";
import type { Gaze, Mood } from "../shared/types.ts";
import type { Cue } from "../shared/cues.ts";

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/** Exponential approach with separate attack/release time constants (seconds). */
const approach = (cur: number, target: number, dt: number, attack: number, release: number) => {
  const tau = target > cur ? attack : release;
  return cur + (target - cur) * (1 - Math.exp(-dt / Math.max(tau, 1e-3)));
};
/** Cheap smooth noise in about [-1, 1]. */
/** "Reduce motion" in the device's accessibility settings: the head moves less. */
const REDUCED_MOTION = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const noise = (t: number, seed: number) =>
  0.5 * Math.sin(t * 1.31 + seed) + 0.3 * Math.sin(t * 2.17 + seed * 2.3 + 1.7) + 0.2 * Math.sin(t * 0.73 + seed * 0.7 + 4.1);

const GAZE_POSE: Record<Gaze, { yaw: number; pitch: number }> = {
  // the study page has one viewer, straight in front: "student" looks out of the screen
  student: { yaw: 0.0, pitch: 0.05 },
  down: { yaw: 0.0, pitch: -0.5 },
  up: { yaw: 0.05, pitch: 0.38 },
  aside: { yaw: 0.42, pitch: -0.08 },
};

/**
 * Resting expression per mood (layer -> weight), tuned by eye on Brother Anselm's portrait. His base
 * picture already has a faint kind smile; "warm" deepens it a little, "concerned" takes it away.
 */
const MOOD_REST: Record<Mood, Record<string, number>> = {
  neutral: {},
  warm: { brows_raised: 0.12, mouth_wry: 0.35, wry_up: 0.3 },
  earnest: { brows_raised: 0.22 },
  thoughtful: { brow_right: 0.4, mouth_wry: 0.12 },
  surprised: { brows_raised: 0.9 },
  concerned: { brows_furrowed: 0.4, stern_up: 0.3 },
};
/** While speaking: extra mouth character blended in on top of the visemes. */
const MOOD_SPEAK: Record<Mood, Record<string, number>> = {
  neutral: {},
  warm: { mouth_smile: 0.12 },
  earnest: { mouth_stern: 0.1 },
  thoughtful: {},
  surprised: {},
  concerned: { mouth_stern: 0.18 },
};
/** Layers driven syllable by syllable (fast springs). */
const VISEME_LAYERS = ["mouth_eh", "mouth_ah", "mouth_fv", "mouth_ee", "mouth_oo", "mouth_mid", "mouth_osoft", "mouth_rest"];
const GAZE_LAYERS = ["gaze_left", "gaze_right", "gaze_up", "gaze_down"];
/** Most of each extreme mouth photograph that running speech may show (see the visemes below). */
const SHAPE_CAP: Record<string, number> = { mouth_ah: 0.26, mouth_ee: 0.1, mouth_oo: 0.35, mouth_osoft: 0.75, mouth_eh: 0.6 };

export interface AnimInput {
  state: StageState;
  mood: Mood;
  gaze: Gaze;
  /** raw viseme channels eh, ah, fv, ee, oo (0..1) and, when present, lips-closed, from the active utterance, or null */
  visemes: Float32Array | null;
  /** speech energy 0..1; 0.5 with visemes==null means "speaking but no track" */
  energy: number;
  speaking: boolean;
  /** procedural mouth drive 0..1 (browser voices), -1 for none */
  external: number;
  mirrorGaze: boolean;
  dust: boolean;
  lampFlicker: number;
  /** what is being said (or was just shown): cues read from the words, see shared/cues.ts */
  cue?: Cue | null;
  /** how far through that sentence the voice is, 0..1 */
  cueT?: number;
  /** true when the cue is a reaction to a shown (not spoken) reply */
  reacting?: boolean;
}

interface Dust { x: number; y: number; vy: number; ph: number; size: number; a: number; }

export class Animator {
  private idx = new Map<string, number>();
  private names: string[] = [];
  private w: Float32Array;
  private rest: Float32Array;
  private n: number;
  private t = 0;
  private yaw = 0; private pitch = 0; private yawV = 0; private pitchV = 0;
  // the head on the neck (critically damped springs): tilt in radians, shift in bust px
  private hR = 0; private hX = 0; private hY = 0; private hRV = 0; private hXV = 0; private hYV = 0;
  private blinkAt = 3; private blinkStart = -1; private blinkDur = 0.2; private doubleBlink = false;
  private prevEnergy = 0; private quiet = 0; private pulse = 0; private nod = 0;
  private activity = 0;
  private dustP: Dust[] = [];
  private dustBuf = new Float32Array(32 * 4);
  private rng = mulberry32(0x50c4a7e5);
  private extSmooth = 0;
  /** velocities for the mouth springs (critically damped: they accelerate and settle, never snap) */
  private vel: Float32Array;
  private speakSlow = 0; private speakFast = 0; private lastPulse = -9; private lastBlink = 0; private wasSpeaking = false;
  private lid = 0; private browDrift = 0; private pulseAmp = 1;
  private extPhase = 0;
  /** eye direction (+x viewer's right, +y up) with saccade dynamics */
  private eyeX = 0; private eyeY = 0; private eyeTX = 0; private eyeTY = 0;
  private glanceX = 0; private glanceY = 0; private glanceUntil = 0; private nextGlance = 4;
  private microX = 0; private microY = 0; private nextMicro = 1;
  private lastGazeTarget = 0;
  /** relaxed speaking gap between syllables, and which brow leads an emphasis */
  private talkGate = 0; private pulseSide = 0;
  /** speech cues: which events of the current cue have fired, and the looks they started */
  private cueRef: Cue | null = null; private cueFired = 0; private lastCueT = 0;
  private lastTalkT = -10;
  private cueDip = 1; private pitchCue = 0;
  private lookUp = 0; private lookAside = 0; private asideSide = 1;
  private cueSmile = 0; private cueGrave = 0; private cueQ = 0;
  /** a contented settle after he finishes speaking */
  private afterglow = 0; private wasTalking = false;
  frame: Frame;

  constructor(manifest: Manifest) {
    manifest.layers.forEach((l, i) => { this.idx.set(l.name, i); this.names[i] = l.name; });
    this.n = manifest.layers.length;
    this.w = new Float32Array(this.n);
    this.rest = new Float32Array(this.n);
    this.vel = new Float32Array(this.n);
    this.frame = {
      time: 0, weights: new Float32Array(this.n), yaw: 0, pitch: 0, roll: 0, shiftX: 0, shiftY: 0, breath: 1, headRoll: 0, headX: 0, headY: 0, browUp: 0, browPinch: 0, cheekUp: 0, squint: 0, cheekIn: 0, jawOpen: 0,
      flicker: 1, lampX: 0, blink: 0, eyeDark: 0.5, dust: this.dustBuf, dustCount: 0,
    };
    for (let i = 0; i < 22; i++) this.dustP.push(this.newDust(true));
    this.scheduleBlink(2.0);
  }

  private newDust(anywhere: boolean): Dust {
    const r = this.rng;
    return { x: 0.25 + r() * 0.5, y: anywhere ? r() : 1.02, vy: 0.004 + r() * 0.007, ph: r() * 6.28, size: 1.6 + r() * 2.6, a: 0.12 + r() * 0.3 };
  }

  private scheduleBlink(from: number, slow = 1) {
    this.blinkAt = from + (3 + this.rng() * 4) * slow;
    this.doubleBlink = this.rng() < 0.15;
  }

  private L(name: string) { return this.idx.get(name) ?? -1; }

  update(dt: number, inp: AnimInput): Frame {
    dt = Math.min(dt, 0.1);
    this.t += dt;
    const t = this.t;
    const w = this.w;
    const target = new Float32Array(this.n);
    const set = (name: string, v: number) => { const i = this.L(name); if (i >= 0) target[i] = clamp(target[i] + v, 0, 1); };

    // ---- speech activity ----
    let vis = inp.visemes;
    let energy = inp.energy;
    if (inp.external >= 0) {
      // browser voice: procedural flapping driven by boundary events
      this.extSmooth = approach(this.extSmooth, inp.external, dt, 0.05, 0.18);
      this.extPhase += dt * (7 + 3 * noise(t, 3));
      const open = this.extSmooth * (0.55 + 0.45 * Math.abs(Math.sin(this.extPhase)));
      vis = new Float32Array([open * 0.3, open * 0.75, 0, open * 0.15, open * 0.25 * (0.5 + 0.5 * Math.sin(this.extPhase * 0.37))]);
      energy = this.extSmooth;
    } else if (inp.speaking && !vis) {
      // speaking without a track: gentle procedural motion
      this.extPhase += dt * (6.5 + 2 * noise(t, 5));
      const open = 0.5 * (0.35 + 0.65 * Math.abs(Math.sin(this.extPhase)));
      vis = new Float32Array([open * 0.3, open * 0.8, 0, open * 0.1, open * 0.2]);
      energy = 0.5;
    }
    let visSum = 0;
    if (vis) for (let i = 0; i < 5; i++) visSum += vis[i];
    this.activity = approach(this.activity, clamp(visSum * 1.6), dt, 0.05, 0.2);

    // ---- mouth visemes ----
    // The track has five shapes; the stage has in-between images as well. Most open vowels use the
    // medium opening and only strong ones the wide "ah"; rounded vowels use the soft "o" and only
    // the strongest a little of the full pucker. Between syllables inside a phrase the lips stay
    // slightly parted, as a real speaker's do, except on m/b/p where they close.
    if (vis) {
      // How far the mouth opens comes from the total of the track, boosted so that every voiced
      // syllable shows a clearly open mouth with a dark gap (a half-faded open shape looks closed).
      // Which shape comes from each channel's share. The thin "eh"/"ee" images read as closed lips,
      // so they mostly borrow the medium opening; strong syllables go on to the wide "ah".
      const [eh, ah, fv, ee, oo] = vis;
      const closed = vis.length > 5 ? vis[5] : 0;
      const voc = eh + ah + ee + oo;
      const open = Math.min(1, 1.2 * (0.35 + 0.65 * smooth(0.3, 0.8, voc))) * smooth(0.03, 0.15, voc);   // opens and partly closes with each syllable
      const hasMid = this.L("mouth_mid") >= 0, hasSoft = this.L("mouth_osoft") >= 0;
      if (voc > 0.005) {
        const sEh = eh / voc, sAh = ah / voc, sEe = ee / voc, sOo = oo / voc;
        const wide = 0.5 * smooth(0.7, 0.95, voc);   // only strong syllables take some of the wide "ah"
        // Candidate shapes, then "winner takes most": two open shapes blended at similar strength
        // show a faint double lip and a washed-out gap, so the strongest shape gets nearly all of it.
        const cand: Array<[string, number]> = hasMid
          ? [["mouth_mid", sAh * (1 - wide) + sEh + sEe * 0.7], ["mouth_ah", sAh * wide], ["mouth_ee", sEe * 0.3]]
          : [["mouth_ah", sAh], ["mouth_eh", sEh], ["mouth_ee", sEe]];
        if (hasSoft) cand.push(["mouth_osoft", sOo * 0.8], ["mouth_oo", sOo * 0.2]); else cand.push(["mouth_oo", sOo]);
        let tot3 = 0;
        for (const c of cand) { c[1] = c[1] * c[1] * c[1]; tot3 += c[1]; }
        if (tot3 > 1e-6) {
          // The extreme photographs (the wide "ah" jaw drop, the full "ee" grin, the full pucker) look comic at
          // full strength in running speech: cap them and give the rest to the medium opening, which reads as
          // open without exaggeration.
          let spill = 0;
          for (const [k, v] of cand) {
            const want = open * v / tot3;
            const cap = SHAPE_CAP[k] ?? 1;
            set(k, Math.min(want, cap));
            spill += Math.max(0, want - cap);
          }
          if (spill > 0) set(hasMid ? "mouth_mid" : "mouth_eh", Math.min(spill, 1));
        }
      }
      set("mouth_fv", fv * 0.8);
      this.talkGate = approach(this.talkGate, energy > 0.08 ? 1 : 0, dt, 0.08, 0.35);
      set("mouth_rest", this.talkGate * (1 - closed) * clamp(1 - open * 1.2) * 0.85);
    } else this.talkGate = approach(this.talkGate, 0, dt, 0.08, 0.35);

    // ---- cues from the words being said ----
    const cue = inp.cue ?? null, cueT = clamp(inp.cueT ?? 0);
    if (cue !== this.cueRef) {
      this.cueRef = cue; this.cueFired = 0; this.lastCueT = 0;
      this.cueDip = 0.5 + 0.5 * this.rng();   // no two sentences end on exactly the same fall
      // a new thought often starts with a blink (not mid-question, not twice in a row)
      if (cue && (inp.speaking || inp.external >= 0) && this.blinkStart < 0 && t - this.lastBlink > 1.5 && this.rng() < 0.45) this.blinkAt = t + 0.04;
    }
    if (cue) {
      for (let i = this.cueFired; i < cue.events.length; i++) {
        const e = cue.events[i];
        if (cueT < e.at) break;
        this.cueFired = i + 1;
        if (cueT - e.at > 0.25) continue;   // jumped past it (a long frame): skip rather than act late
        if (e.kind === "up") { this.lookUp = e.strength; this.glanceX = 0; this.glanceY = 0.55 * e.strength; this.glanceUntil = t + 0.75; }
        else if (e.kind === "aside") {
          this.asideSide = this.rng() < 0.6 ? 1 : -1;
          this.lookAside = e.strength; this.glanceX = 0.45 * this.asideSide; this.glanceY = -0.05; this.glanceUntil = t + 0.6;
          this.pulse = 1; this.pulseAmp = 0.7; this.pulseSide = 1; this.lastPulse = t;
        } else if (e.kind === "nod") {
          this.nod = Math.max(this.nod, (0.45 + 0.4 * (cue.emphasis)) * e.strength);
          if (this.blinkStart < 0 && t - this.lastBlink > 1.8 && this.rng() < 0.3) this.blinkAt = t + 0.08;   // a blink on a stressed word
        }
        else if (e.kind === "brows") { this.pulse = 1; this.pulseAmp = e.strength; this.pulseSide = 0; this.lastPulse = t; }
        this.nextGlance = Math.max(this.nextGlance, t + 2.5);
      }
      this.lastCueT = cueT;
    }
    this.lookUp = Math.max(0, this.lookUp - dt * 1.1);
    this.lookAside = Math.max(0, this.lookAside - dt * 1.3);
    this.cueSmile = approach(this.cueSmile, cue ? cue.smile : 0, dt, 0.25, 0.6);
    this.cueGrave = approach(this.cueGrave, cue ? cue.grave : 0, dt, 0.25, 0.8);
    this.cueQ = approach(this.cueQ, cue && cue.question ? smooth(0.5, 0.95, cueT) : 0, dt, 0.15, 0.5);
    const mood: Mood = cue?.mood && inp.mood !== "concerned" ? cue.mood : inp.mood;

    // ---- mood: resting expression and speaking bias ----
    const speakMix = smooth(0.05, 0.35, this.activity);
    for (const [k, v] of Object.entries(MOOD_REST[mood])) {
      const isMouth = k.startsWith("mouth_");
      set(k, isMouth ? v * (1 - speakMix) : v * (1 - 0.35 * speakMix));
    }
    for (const [k, v] of Object.entries(MOOD_SPEAK[mood])) set(k, v * speakMix * 0.6);
    // what the words carry: a smile in the voice, a graver face, brows rising on a question
    set("mouth_smile", 0.22 * this.cueSmile * speakMix);
    set("mouth_stern", 0.2 * this.cueGrave * speakMix);
    set("brows_furrowed", 0.28 * this.cueGrave);
    set("brows_raised", 0.38 * this.cueQ);
    if (inp.reacting) { set("mouth_wry", 0.5 * this.cueSmile); set("wry_up", 0.35 * this.cueSmile); set("stern_up", 0.4 * this.cueGrave); }
    // after he finishes speaking the face settles into a small contented smile, unless the subject is grave
    const talkingNow = inp.speaking || inp.external >= 0;
    if (this.wasTalking && !talkingNow) this.afterglow = mood === "concerned" || this.cueGrave > 0.3 ? 0 : 1;
    this.wasTalking = talkingNow;
    this.afterglow = Math.max(0, this.afterglow - dt / 5);
    set("mouth_wry", 0.3 * Math.sin(Math.PI * Math.min(1, (1 - this.afterglow) * 1.2)) * (this.afterglow > 0 ? 1 : 0));

    // ---- state ----
    if (inp.state === "listening") { set("brows_raised", 0.14); set("brow_left", 0.18); }
    if (inp.state === "thinking") { set("brows_furrowed", 0.32); }

    // ---- emphasis: brow pulse and a small nod on energy onsets ----
    // Two speech envelopes: a slow one (phrase level) and a fast one (syllables). A stressed syllable is
    // where the fast one jumps above the slow one; people lift their brows and nod on some of those.
    const talking = inp.speaking || inp.external >= 0;
    this.speakFast = approach(this.speakFast, talking ? energy : 0, dt, 0.04, 0.12);
    this.speakSlow = approach(this.speakSlow, talking ? energy : 0, dt, 0.6, 0.9);
    this.quiet = energy < 0.15 ? this.quiet + dt : 0;
    const stress = this.speakFast - this.speakSlow;
    if (talking && stress > 0.22 && this.prevEnergy <= 0.22 && t - this.lastPulse > 1.3 && this.rng() < 0.55) {
      this.pulse = 1; this.pulseAmp = 0.6 + 0.4 * this.rng(); this.nod = 0.7 + 0.3 * this.rng(); this.lastPulse = t;
      // about one emphasis in three is a single raised brow, the sceptic's look
      const r = this.rng(); this.pulseSide = r < 0.17 ? -1 : r < 0.34 ? 1 : 0;
    }
    this.prevEnergy = stress;
    this.pulse = Math.max(0, this.pulse - dt * 1.6);
    this.nod = Math.max(0, this.nod - dt * 2.2);
    const pulseShape = this.pulseAmp * Math.sin(Math.PI * Math.min(1, 1 - this.pulse)) * (this.pulse > 0 ? 1 : 0);   // rises and falls, no jump
    if (mood === "concerned") set("brows_furrowed", 0.12 * pulseShape);
    else if (this.pulseSide !== 0 && this.L("brow_left") >= 0) set(this.pulseSide < 0 ? "brow_left" : "brow_right", 0.55 * pulseShape);
    else set("brows_raised", 0.2 * pulseShape);
    // slow wandering of the brows while he talks, so the face is never frozen
    this.browDrift = approach(this.browDrift, talking ? 0.06 + 0.06 * noise(t * 0.4, 11) : 0, dt, 0.8, 1.2);
    set("brows_raised", Math.max(0, this.browDrift));
    // relaxed lids while speaking (a fully wide-open stare looks fixed)
    this.lid = approach(this.lid, talking ? 0.1 + 0.05 * noise(t * 0.3, 13) : 0.03, dt, 0.7, 1.0);
    // people blink at the ends of phrases
    if (this.wasSpeaking && this.quiet > 0.22 && this.quiet - dt <= 0.22 && this.blinkStart < 0 && t - this.lastBlink > 1.2 && this.rng() < 0.6) this.blinkAt = t;
    this.wasSpeaking = talking ? true : this.quiet > 1.5 ? false : this.wasSpeaking;

    // ---- blinks (eyes bypass smoothing) ----
    const slow = inp.state === "thinking" ? 1.4 : inp.state === "listening" ? 1.15 : 1;
    const holdBlink = !!cue && cue.question && talking && cueT > 0.55;   // no blink while the question is still rising
    if (this.blinkStart < 0 && t >= this.blinkAt && !holdBlink) { this.blinkStart = t; this.blinkDur = 0.17 + this.rng() * 0.06; this.lastBlink = t; }
    let b = 0;
    if (this.blinkStart >= 0) {
      const p = (t - this.blinkStart) / this.blinkDur;
      if (p >= 1) {
        this.blinkStart = -1;
        if (this.doubleBlink) { this.doubleBlink = false; this.blinkAt = t + 0.22 + this.rng() * 0.08; }
        else this.scheduleBlink(t, slow);
      } else b = p < 0.45 ? smooth(0, 0.45, p) : 1 - smooth(0.5, 1, p);
    }
    // the blink itself is a lid wiping down (shader); the half-lid image only carries the relaxed / thinking lids
    const halfW = Math.max(inp.state === "thinking" ? 0.26 : 0, this.lid);

    // ---- smooth the layer weights ----
    for (let i = 0; i < this.n; i++) {
      const name = this.names[i];
      if (name === "eyes_closed" || name === "eyes_half" || GAZE_LAYERS.includes(name)) continue;
      const isMouth = name.startsWith("mouth_");
      if (isMouth) {
        // critically damped spring, about 70 ms to settle: smooth acceleration between shapes
        const om = VISEME_LAYERS.includes(name) ? 24 : 9;
        const steps = Math.ceil(dt * 400), h = dt / steps;   // small steps keep the spring stable on slow frames
        for (let s = 0; s < steps; s++) {
          this.vel[i] += (om * om * (target[i] - w[i]) - 2 * om * this.vel[i]) * h;
          w[i] += this.vel[i] * h;
        }
        w[i] = clamp(w[i], 0, 1);
      } else w[i] = approach(w[i], target[i], dt, 0.35, 0.45);
    }
    const ih = this.L("eyes_half"), ic = this.L("eyes_closed");
    // the half-lid image has the eyes looking ahead: ease it off while the eyes look aside
    const aside = clamp(Math.hypot(this.eyeX, this.eyeY) * 1.6);
    if (ih >= 0) w[ih] = approach(w[ih], halfW * (b > 0.05 ? 1 : 1 - 0.75 * aside), dt, 0.04, 0.07);
    if (ic >= 0) w[ic] = b > 0.002 ? 1 : 0;   // shown in full; the shader's lid wipe (frame.blink) decides how much is covered
    this.frame.blink = b;

    // mouth layers must sum to <= 1 (convex blend)
    let mouthSum = 0;
    for (const [name, i] of this.idx) if (name.startsWith("mouth_")) mouthSum += w[i];
    const norm = mouthSum > 1 ? 1 / mouthSum : 1;
    const out = this.frame.weights;
    for (const [name, i] of this.idx) out[i] = name.startsWith("mouth_") ? w[i] * norm : w[i];

    // ---- pose: gaze turns with a soft spring, sway, breath ----
    // gaze holds steady while he speaks (and through the short gaps between sentences)
    if (talking) this.lastTalkT = t;
    const holdGaze = talking || t - this.lastTalkT < 1.2;
    const gp = GAZE_POSE[inp.gaze];
    const flip = inp.mirrorGaze ? -1 : 1;
    const ty = gp.yaw * flip * 0.85;
    // the head follows the sentence's melody: it lifts a little at the end of a question and settles at the end of a statement
    const cueEnd = cue && talking ? (cue.question ? 0.07 * smooth(0.55, 1, cueT) : -0.045 * this.cueDip * smooth(0.72, 1, cueT)) : 0;
    this.pitchCue = approach(this.pitchCue, cueEnd, dt, 0.12, 0.35);
    const tp = gp.pitch + this.pitchCue + (inp.state === "thinking" ? -0.35 : 0) + (inp.state === "listening" ? 0.05 : 0) - 0.12 * this.nod
      + (holdGaze ? 0 : 0.16 * smooth(0, 0.5, this.lookUp));
    const tyCue = (holdGaze ? 0 : 1) * 0.14 * this.asideSide * smooth(0, 0.5, this.lookAside);
    const k = 14, c = 2 * Math.sqrt(k) * 0.85;
    this.yawV += (k * (ty + tyCue - this.yaw) - c * this.yawV) * dt; this.yaw += this.yawV * dt;
    this.pitchV += (k * (tp - this.pitch) - c * this.pitchV) * dt; this.pitch += this.pitchV * dt;

    // ---- eyes: they lead the head, glance about, and never hold perfectly still ----
    if (Math.abs(ty - this.lastGazeTarget) > 0.3) {
      // a big change of gaze: the eyes jump first, often with a blink
      if (this.blinkStart < 0 && this.rng() < 0.5 && t - this.lastBlink > 0.6) this.blinkAt = t + 0.03;
      this.glanceUntil = 0;
    }
    this.lastGazeTarget = ty;
    // while he is speaking his gaze stays on the student: glances and looks away happen only while he waits
    if (!holdGaze && t >= this.nextGlance && this.blinkStart < 0) {
      // a short look away: to the side while listening or idle, up while thinking, a small one while speaking
      const s2 = this.rng() < 0.5 ? -1 : 1;
      if (inp.state === "thinking") { this.glanceX = s2 * (0.25 + 0.3 * this.rng()); this.glanceY = 0.35 + 0.2 * this.rng(); }
      else if (talking) { this.glanceX = s2 * (0.15 + 0.25 * this.rng()); this.glanceY = (this.rng() - 0.6) * 0.4; }
      else { this.glanceX = s2 * (0.3 + 0.4 * this.rng()); this.glanceY = (this.rng() - 0.5) * 0.3; }
      this.glanceUntil = t + (talking ? 0.5 + 0.6 * this.rng() : 0.8 + 1.4 * this.rng());
      this.nextGlance = this.glanceUntil + (talking ? 2.5 + 4 * this.rng() : 2 + 4 * this.rng());
    }
    // while he speaks the eyes stay on the student: only a very slow, tiny drift (a fixed stare looks dead), never a look away
    if (holdGaze) { this.microX = 0.035 * noise(t * 0.23, 31); this.microY = 0.025 * noise(t * 0.19, 32) - 0.02; this.nextMicro = t + 0.3; }
    else if (t >= this.nextMicro) {
      this.microX = (this.rng() - 0.5) * 0.12; this.microY = (this.rng() - 0.5) * 0.08;
      this.nextMicro = t + 0.4 + this.rng() * 1.2;
    }
    const glancing = !holdGaze && t < this.glanceUntil;
    // lead: what the head has not turned yet, the eyes cover; then a share of the final direction
    const leadX = clamp((ty - this.yaw) * 1.5, -1, 1) + 0.25 * ty;
    const leadY = clamp((tp - this.pitch) * 1.2, -1, 1) + 0.2 * gp.pitch;
    // a target change is a saccade: the eyes jump to it in a few frames rather than drifting
    this.eyeTX = clamp(leadX + (glancing ? this.glanceX : 0) + this.microX, -1, 1);
    this.eyeTY = clamp(leadY + (glancing ? this.glanceY : 0) + this.microY + (inp.state === "thinking" && !glancing ? 0.15 : 0), -1, 1);
    this.eyeX = approach(this.eyeX, this.eyeTX, dt, 0.035, 0.035);
    this.eyeY = approach(this.eyeY, this.eyeTY, dt, 0.035, 0.035);
    {
      const gl = this.L("gaze_left"), gr = this.L("gaze_right"), gu = this.L("gaze_up"), gd = this.L("gaze_down");
      if (gr >= 0) w[gr] = clamp(this.eyeX) * 0.85;
      if (gl >= 0) w[gl] = clamp(-this.eyeX) * 0.85;
      if (gu >= 0) w[gu] = clamp(this.eyeY) * 0.8;
      if (gd >= 0) w[gd] = clamp(-this.eyeY) * 0.75;
      for (const i of [gl, gr, gu, gd]) if (i >= 0) out[i] = w[i];
    }
    // while the eyes are travelling the outlines go a little darker (more so mid-jump), settling to a light touch at rest
    this.frame.eyeDark = clamp(0.45 + Math.hypot(this.eyeTX - this.eyeX, this.eyeTY - this.eyeY) * 3.0, 0, 1);

    const breathRate = inp.state === "thinking" ? 5.2 : 4.4;
    const f = this.frame;
    f.time = t;
    // while speaking the head moves a little more, following the phrase
    const beat = this.speakSlow;
    f.yaw = clamp(this.yaw + 0.06 * noise(t * 0.5, 1) + 0.05 * beat * noise(t * 1.1, 21), -0.9, 0.9);
    f.pitch = clamp(this.pitch + 0.05 * noise(t * 0.45, 2) + 0.04 * beat * noise(t * 1.3, 22) + 0.03 * clamp(stress * 2, -1, 1), -0.9, 0.9);
    f.roll = (noise(t * 0.35, 4) * 0.0055) + (inp.state === "listening" ? 0.006 : 0);   // radians (~0.3°)
    f.shiftX = noise(t * 0.28, 6) * 2.4 + this.yaw * 5;
    f.shiftY = noise(t * 0.31, 8) * 1.6 + (inp.state === "listening" ? 3 : 0) + 0.6 * this.nod;
    // ---- the head on the neck: small tilts, sways and nods against still shoulders, so he is never stiff ----
    {
      const st = inp.state;
      // tilt: a slow drift at rest, livelier while he talks; a curious tilt while listening, the other way
      // while thinking, and a tilt toward the side he glances to or when he asks a question
      const tR = 0.026 * noise(t * 0.21, 41) + 0.012 * noise(t * 0.57, 42)
        + beat * 0.036 * noise(t * 0.66, 43)
        + (st === "listening" ? 0.035 : 0) + (st === "thinking" ? -0.03 : 0)
        + 0.03 * this.asideSide * smooth(0, 0.5, this.lookAside) + 0.03 * this.cueQ;
      // sway: drifts a little, follows where he looks, and moves with the phrase while speaking
      const tX = 4 * noise(t * 0.19, 44) + beat * 4 * noise(t * 0.5, 45) + 5 * this.yaw;
      // nods: the head dips on stressed words and lifts when he looks up or thinks
      const tY = 1.2 * noise(t * 0.25, 46) + 1.6 * Math.min(this.nod, 0.8) + beat * 0.8 * clamp(stress * 3, -1, 1)
        - 1.5 * smooth(0, 0.5, this.lookUp) - (st === "thinking" ? 1 : 0);
      const hk = 12, hc = 2 * Math.sqrt(hk);
      this.hRV += (hk * (tR - this.hR) - hc * this.hRV) * dt; this.hR += this.hRV * dt;
      this.hXV += (hk * (tX - this.hX) - hc * this.hXV) * dt; this.hX += this.hXV * dt;
      this.hYV += (hk * (tY - this.hY) - hc * this.hYV) * dt; this.hY += this.hYV * dt;
      const calm = REDUCED_MOTION ? 0.4 : 1;
      f.headRoll = clamp(this.hR * calm, -0.07, 0.07);
      f.headX = clamp(this.hX * calm, -7, 7);
      f.headY = clamp(this.hY * calm, -3, 3.5);
    }
    // small movements of the upper face follow the expression already being shown (brow photographs, smile, grin)
    {
      const W = (n: string) => { const i = this.L(n); return i >= 0 ? f.weights[i] : 0; };
      const calmM = REDUCED_MOTION ? 0.4 : 1;
      const talkingNow = inp.state === "speaking";
      const idle = talkingNow ? 0.12 * (0.5 + 0.5 * noise(t * 0.33, 51)) : 0.04;
      const up = clamp(W("brows_raised") + 0.6 * (W("brow_left") + W("brow_right")) + idle);
      const pinch = clamp(W("brows_furrowed") + 0.5 * W("stern_up"));
      const smile = clamp(2.0 * W("mouth_smile") + 0.9 * W("mouth_wry") + 0.5 * W("wry_up") + 2.5 * W("mouth_ee"));
      const opening = clamp(W("mouth_mid") + W("mouth_eh") + 1.5 * W("mouth_ah") + 0.8 * W("mouth_osoft") + 0.6 * W("mouth_ee"));
      f.cheekIn = clamp(2 * W("mouth_oo") + 0.7 * W("mouth_osoft")) * calmM;
      f.jawOpen = opening * calmM;
      f.browUp = up * calmM; f.browPinch = pinch * calmM; f.cheekUp = clamp(smile + 0.2 * opening) * calmM;
      // the upper cheeks answer warmth, smiles and a raised brow, and breathe a little with the voice
      const warm = clamp(smile + 0.9 * this.cueSmile + (mood === "warm" ? 0.35 : 0) + 0.25 * up);
      const lively = talkingNow ? 0.12 * (0.5 + 0.5 * noise(t * 0.47, 52)) : 0.05;
      f.squint = clamp(0.75 * warm + 0.25 * pinch + 0.35 * opening * warm + lively + (inp.state === "thinking" ? 0.15 : 0)) * calmM;
    }
    f.breath = 1 + 0.0028 * Math.sin((2 * Math.PI * t) / breathRate) + 0.0007 * Math.sin((2 * Math.PI * t) / 11.3);
    const fl = inp.lampFlicker;
    f.flicker = 1 + fl * (0.5 * Math.sin(t * 7.3 + 0.4) + 0.3 * Math.sin(t * 12.9 + 2.1) + 0.2 * Math.sin(t * 3.3 + 5.0)) * (0.7 + 0.3 * Math.sin(t * 0.9));
    f.lampX = noise(t * 0.6, 9);

    // ---- dust ----
    let nd = 0;
    if (inp.dust) {
      for (const d of this.dustP) {
        d.y -= d.vy * dt;
        d.x += Math.sin(t * 0.25 + d.ph) * 0.0006;
        if (d.y < -0.03) Object.assign(d, this.newDust(false));
        const tw = 0.5 + 0.5 * Math.sin(t * 0.7 + d.ph);
        const fade = smooth(0.0, 0.1, d.y) * smooth(1.0, 0.85, d.y);
        this.dustBuf[nd * 4] = d.x; this.dustBuf[nd * 4 + 1] = d.y; this.dustBuf[nd * 4 + 2] = d.size; this.dustBuf[nd * 4 + 3] = d.a * tw * fade;
        nd++;
      }
    }
    f.dustCount = nd;
    return f;
  }
}

function mulberry32(a: number) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
