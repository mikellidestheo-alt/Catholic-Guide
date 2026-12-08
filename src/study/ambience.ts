/**
 * Quiet background ambience (a looping stone-cloister room tone). Off unless the student turns it on in
 * Settings. Web Audio, so the loop has no gap; it fades in and out, and drops lower while Brother Anselm
 * is speaking so his voice stays clear. To remove the feature: delete this file, public/audio/ambience.mp3,
 * the Settings checkbox and the few `ambience` lines in main.ts.
 */
const FILE = "audio/ambience.mp3";
const LEVEL = 0.1;       // the file is normalised to about -26 dBFS: this is about -46 dBFS in the room, a very faint bed
const DUCKED = 0.045;    // while he speaks
const FADE = 1.6;        // seconds

export class Ambience {
  private ctx: AudioContext | null = null;
  private gain: GainNode | null = null;
  private src: AudioBufferSourceNode | null = null;
  private buf: AudioBuffer | null = null;
  private loading: Promise<void> | null = null;
  private wantOn = false;
  private speaking = false;

  /** Call from a tap or key press (browsers only allow sound after one). */
  async setOn(on: boolean) {
    this.wantOn = on;
    if (!on) { this.apply(); window.setTimeout(() => { if (!this.wantOn) this.stopSource(); }, FADE * 1000 + 200); return; }
    try {
      this.ctx ??= new AudioContext();
      if (this.ctx.state === "suspended") await this.ctx.resume();
      await this.load();
      if (!this.wantOn || !this.buf || !this.ctx) return;
      if (!this.gain) { this.gain = this.ctx.createGain(); this.gain.gain.value = 0; this.gain.connect(this.ctx.destination); }
      if (!this.src) {
        const s = this.ctx.createBufferSource();
        s.buffer = this.buf; s.loop = true; s.connect(this.gain); s.start();
        this.src = s;
      }
      this.apply();
    } catch { /* no ambience is better than an error */ }
  }

  /** Lower the ambience while he speaks. */
  setSpeaking(on: boolean) { if (on !== this.speaking) { this.speaking = on; this.apply(); } }

  /** Re-check after the page comes back (iOS suspends audio when the app is backgrounded). */
  async nudge() { if (this.wantOn && this.ctx && this.ctx.state !== "running") { try { await this.ctx.resume(); } catch { /* ignore */ } } }

  private apply() {
    if (!this.ctx || !this.gain) return;
    const target = this.wantOn ? (this.speaking ? DUCKED : LEVEL) : 0;
    const t = this.ctx.currentTime;
    this.gain.gain.cancelScheduledValues(t);
    this.gain.gain.setValueAtTime(this.gain.gain.value, t);
    this.gain.gain.linearRampToValueAtTime(target, t + (this.speaking ? 0.6 : FADE));
  }

  private stopSource() { try { this.src?.stop(); } catch { /* already stopped */ } this.src = null; }

  private load(): Promise<void> {
    if (this.buf) return Promise.resolve();
    this.loading ??= (async () => {
      const r = await fetch(import.meta.env.BASE_URL + FILE);
      if (!r.ok) throw new Error("ambience file missing");
      this.buf = await this.ctx!.decodeAudioData(await r.arrayBuffer());
    })().catch((e) => { this.loading = null; throw e; });
    return this.loading;
  }
}
