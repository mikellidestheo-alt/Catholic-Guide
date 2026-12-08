import type { Settings } from "../../shared/types.ts";
import type { VisemeTrack } from "../../shared/bus.ts";
import { applyPronunciations, type PronunciationMap } from "../../shared/pronounce.ts";
import { computeVisemeTrack } from "../lipsync.ts";
import { applyVoiceFx } from "./voicefx.ts";
import { hesitate } from "./natural.ts";
import { AudioCache, hashKey } from "./cache.ts";
import { BrowserProvider } from "./browser.ts";
import { AzureProvider } from "./azure.ts";
import { ElevenLabsProvider, type WorkerLink } from "./elevenlabs.ts";
import { KokoroProvider } from "./kokoro.ts";
import { KokoroHostedProvider } from "./kokorohosted.ts";
import { PiperProvider } from "./piper.ts";
import { PhononProvider } from "./phonon.ts";
import type { LiveProvider, PcmProvider, ProgressInfo } from "./types.ts";

/** Budget mode uses the lighter q4 model unless a quality was chosen explicitly. */
function kokoroCfg(s: Settings) {
  const k = s.voice.kokoro;
  return s.performance === "budget" && k.dtype === "auto" ? { ...k, dtype: "q4" as const } : k;
}

export interface Prepared { pcm: Float32Array; sampleRate: number; track: VisemeTrack; cached: boolean; ms: number }

/** Chooses the voice engine, respells names for it, caches audio and computes lip-sync tracks. */
export class TtsEngine {
  readonly cache = new AudioCache();
  readonly kokoro: KokoroProvider;
  readonly kokoroHosted: KokoroHostedProvider;
  readonly eleven: ElevenLabsProvider;
  readonly azure: AzureProvider;
  readonly piper: PiperProvider;
  readonly phonon: PhononProvider;
  readonly browser: BrowserProvider;
  private settings: Settings;
  private pron: PronunciationMap;
  private pronKokoro: PronunciationMap;
  private pronAzure: PronunciationMap;

  constructor(settings: Settings, pron: PronunciationMap, pronAzure: PronunciationMap, link: WorkerLink, pronKokoro: PronunciationMap = {}) {
    this.pronKokoro = pronKokoro;
    this.settings = settings;
    this.pron = pron;
    this.pronAzure = pronAzure;
    this.kokoro = new KokoroProvider(kokoroCfg(settings));
    this.kokoroHosted = new KokoroHostedProvider(settings.voice.kokoro, link);
    this.eleven = new ElevenLabsProvider(settings.voice.elevenlabs, link);
    this.azure = new AzureProvider(settings.voice.azure, link);
    this.piper = new PiperProvider(settings.voice.piper);
    this.phonon = new PhononProvider(settings.voice.phonon);
    this.browser = new BrowserProvider(settings.voice.browser);
  }

  update(settings: Settings) {
    this.settings = settings;
    this.kokoro.setConfig(kokoroCfg(settings));
    this.kokoroHosted.setConfig(settings.voice.kokoro);
    this.eleven.setConfig(settings.voice.elevenlabs);
    this.azure.setConfig(settings.voice.azure);
    this.piper.setConfig(settings.voice.piper);
    this.phonon.setConfig(settings.voice.phonon);
    this.browser.setConfig(settings.voice.browser);
  }

  get active(): PcmProvider | LiveProvider {
    switch (this.settings.voice.provider) {
      case "elevenlabs": return this.eleven;
      case "azure": return this.azure;
      case "kokorohosted": return this.kokoroHosted;
      case "piper": return this.piper;
      case "phonon": return this.phonon;
      case "browser": return this.browser;
      default: return this.kokoro;
    }
  }

  get activeId() { return this.settings.voice.provider; }
  get ready(): boolean { return this.active.ready; }

  loading = false;
  async init(onProgress: (p: ProgressInfo) => void) {
    const a = this.active;
    if (a.kind !== "pcm") return;
    this.loading = true;
    try { await a.init(onProgress); } finally { this.loading = false; }
  }

  /** Respelled text for the engine (subtitles keep the real spelling). */
  respell(text: string) {
    // The Greek-accent voice gets the plain spelling (the shared respellings are written for English voices);
    // only the optional Azure-only list applies to it (empty by default). Kokoro reads names as written,
    // apart from the short list of words it is known to get wrong (D92).
    const p = this.settings.voice.provider;
    const map = p === "azure" ? this.pronAzure : p === "kokoro" || p === "kokorohosted" ? this.pronKokoro : this.pron;
    return applyPronunciations(text, map);
  }

  /**
   * Synthesises one sentence (or loads it from the cache) and builds its mouth track. `ctx` marks a sentence of
   * a reply, which may get hesitations (Settings); without it the sentence is spoken as written.
   */
  async prepare(text: string, signal?: AbortSignal, ctx?: { first: boolean }): Promise<Prepared> {
    const a = this.active;
    if (a.kind !== "pcm") throw new Error("This voice plays directly in the browser");
    if (!a.ready) await this.init(() => {});
    const natural = ctx ? this.settings.voice.natural ?? "full" : "off";
    const spoken = this.respell(hesitate(text, natural, !!ctx?.first));
    const key = await hashKey(a.cacheKey() + "|" + spoken);
    const t0 = performance.now();
    const hit = await this.cache.get_(key);
    // The cache keeps the plain voice; the deeper/older treatment is applied each time.
    // Lip-sync follows the *spoken* vowels when we know them (respelled names), else the written text.
    const finish = (raw: Float32Array, sr: number, charTimes: { start: number[]; end: number[] } | undefined, cached: boolean): Prepared => {
      const pcm = this.fx(raw, sr);
      return { pcm, sampleRate: sr, track: computeVisemeTrack(pcm, sr, { text: spoken, charTimes }), cached, ms: performance.now() - t0 };
    };
    if (hit) return finish(hit.pcm, hit.sampleRate, hit.charTimes, true);
    const r = await a.synth(spoken, signal);
    // keep a private copy for the cache (the PCM is also posted to the projector)
    void this.cache.put(key, { pcm: r.pcm.slice(), sampleRate: r.sampleRate, charTimes: r.charTimes });
    return finish(r.pcm, r.sampleRate, r.charTimes, false);
  }

  /**
   * Makes the voice engine do one real, uncached synthesis so the first reply does not pay for it: the first
   * synthesis after loading compiles the GPU programs and prepares the chosen voice, which is what made the
   * first sentence slow to start. (The speed check alone is often answered from the cache and warms nothing.)
   */
  async warm(): Promise<void> {
    const a = this.active;
    if (a.kind !== "pcm" || !a.ready) return;
    try { await a.synth(this.respell("Well now, let us begin.")); } catch { /* the first real sentence will report it */ }
  }

  /** The "deeper, older voice" setting, applied after synthesis (and after the cache). */
  fx(pcm: Float32Array, sampleRate: number): Float32Array {
    const v = this.settings.voice;
    return applyVoiceFx(pcm, sampleRate, { amount: v.older ?? 0, tremor: v.tremor ?? 0 });
  }

  async isCached(text: string): Promise<boolean> {
    const a = this.active;
    if (a.kind !== "pcm") return false;
    return this.cache.has(await hashKey(a.cacheKey() + "|" + this.respell(text)));
  }
}
