/**
 * "Breaths and hesitations": small human touches added to the synthesised voice. Off by default.
 *
 *  - breaths: a soft, quiet in-breath before some sentences (nearly always before the first sentence of a
 *    reply, more often before long sentences), followed by a short pause. Made here from filtered noise, so
 *    nothing is downloaded and the same sentence always gets the same breath.
 *  - hesitations ("full" only): now and then a thinking word at the start of a sentence ("Well,", "Hmm,",
 *    "Now,") and, rarely, an "um" at a comma in a long sentence. Only the spoken audio changes: the
 *    conversation and the subtitles keep the words exactly as written.
 *
 * Everything lives in this file and the Settings choice "Breaths and hesitations"; to remove the feature,
 * delete this file and its three call sites (tts/index.ts, and the Settings option in index.html/main.ts).
 */

export type NaturalLevel = "off" | "breaths" | "full";

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
/** Small seeded random numbers (mulberry32): the same sentence is always treated the same way. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const OPENERS_FIRST = ["Well, ", "Hmm, ", "Ah, ", "Well now, ", "Now, "];
const OPENERS_LATER = ["Now, ", "So, ", "Well, "];
// sentences that already open with a connective are left alone
const HAS_OPENER = /^(well|now|so|hmm|ah|oh|yes|no|and|but|first|second|third|finally|also|however|then|indeed|of course)\b/i;
const COMMON_FIRST = /^(The|This|That|These|Those|It|It's|There|There's|We|You|A|An|In|On|For|When|If|Some|Many|Most|One|Let's|Let|What|Why|How|Here|Think|Remember)\b/;

/** The words to say: the written sentence, now and then with a thinking word or an "um". */
export function hesitate(text: string, level: NaturalLevel, first: boolean): string {
  if (level !== "full") return text;
  const t = text.trim();
  if (t.length < 20) return text;
  const r = rng(hash(t));
  let out = t;
  const chance = first ? 0.35 : t.length > 60 ? 0.12 : 0.06;
  if (!HAS_OPENER.test(t) && r() < chance) {
    const list = first ? OPENERS_FIRST : OPENERS_LATER;
    const w = list[Math.floor(r() * list.length)];
    out = w + (COMMON_FIRST.test(t) ? t[0].toLowerCase() + t.slice(1) : t);
  } else r();
  // a rare "um" at a comma well into a long sentence
  if (t.length > 80 && r() < 0.12) {
    const at = out.indexOf(", ", 25);
    if (at > 0 && at < out.length - 20) out = out.slice(0, at) + ", um, " + out.slice(at + 2);
  }
  return out;
}

/** One-pole filters for shaping the breath noise. */
function lowpass(x: Float32Array, sr: number, fc: number) {
  const a = Math.exp(-2 * Math.PI * fc / sr); let y = 0;
  for (let i = 0; i < x.length; i++) { y = (1 - a) * x[i] + a * y; x[i] = y; }
}
function highpass(x: Float32Array, sr: number, fc: number) {
  const a = Math.exp(-2 * Math.PI * fc / sr); let lp = 0;
  for (let i = 0; i < x.length; i++) { lp = (1 - a) * x[i] + a * lp; x[i] = x[i] - lp; }
}

/** A soft in-breath: airy noise that swells and stops, as when drawing breath through a slightly open mouth. */
export function makeBreath(sr: number, seconds: number, peak: number, seed: number): Float32Array {
  const n = Math.max(1, Math.round(sr * seconds));
  const r = rng(seed);
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = r() * 2 - 1;
  highpass(x, sr, 650); highpass(x, sr, 650);
  lowpass(x, sr, 3200); lowpass(x, sr, 4200);
  // swells as the breath is drawn in, then stops quickly
  let mx = 0;
  for (let i = 0; i < n; i++) {
    const u = i / n;
    const env = u < 0.7 ? Math.pow(u / 0.7, 1.6) : Math.pow(Math.max(0, 1 - (u - 0.7) / 0.3), 2.2);
    x[i] *= env;
    mx = Math.max(mx, Math.abs(x[i]));
  }
  if (mx > 0) for (let i = 0; i < n; i++) x[i] *= peak / mx;
  return x;
}

/**
 * Puts a breath and a short pause before the sentence, sometimes. Returns the new audio and how many
 * seconds were added at the start (word timings must be moved by that much).
 */
export function withBreath(pcm: Float32Array, sr: number, text: string, level: NaturalLevel, first: boolean): { pcm: Float32Array; lead: number } {
  if (level === "off" || pcm.length === 0) return { pcm, lead: 0 };
  const r = rng(hash(text) ^ 0x9e3779b9);
  const len = text.trim().length;
  const p = first ? 0.9 : len > 110 ? 0.6 : len > 55 ? 0.35 : 0.1;
  if (r() >= p) return { pcm, lead: 0 };
  let peak = 0;
  for (let i = 0; i < pcm.length; i++) peak = Math.max(peak, Math.abs(pcm[i]));
  const breathSec = 0.3 + 0.18 * r() + (first ? 0.06 : 0);
  const gapSec = 0.09 + 0.08 * r();
  const breath = makeBreath(sr, breathSec, peak * (0.06 + 0.03 * r()), hash(text));
  const gap = Math.round(sr * gapSec);
  const out = new Float32Array(breath.length + gap + pcm.length);
  out.set(breath, 0);
  out.set(pcm, breath.length + gap);
  return { pcm: out, lead: (breath.length + gap) / sr };
}
