/** Push-to-talk speech recognition with Chrome's Web Speech API (audio goes to Google; see SETUP.md). */
export interface SttHandlers {
  onInterim(text: string): void;
  onError(kind: "denied" | "no-speech" | "unsupported" | "network" | "other", message: string): void;
  /** Recognition ended by itself (silence, or the browser's own time limit), not through stop(). */
  onEnd?(text: string): void;
}

type Rec = SpeechRecognition;

export class WebSpeechStt {
  readonly supported: boolean;
  private rec: Rec | null = null;
  private finals: string[] = [];
  private interim = "";
  private lang: string;
  private h: SttHandlers;
  private resolveEnd: ((text: string) => void) | null = null;
  active = false;

  constructor(lang: string, handlers: SttHandlers) {
    this.lang = lang; this.h = handlers;
    this.supported = typeof window !== "undefined" && !!(window.SpeechRecognition || window.webkitSpeechRecognition);
  }
  setLang(l: string) { this.lang = l; }

  start(): boolean {
    if (!this.supported) { this.h.onError("unsupported", "This browser has no speech recognition. Use Chrome or Edge, or type instead."); return false; }
    if (this.active) return true;
    const Ctor = window.SpeechRecognition || window.webkitSpeechRecognition!;
    const rec = new Ctor();
    rec.lang = this.lang; rec.continuous = true; rec.interimResults = true; rec.maxAlternatives = 1;
    this.finals = []; this.interim = "";
    rec.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) this.finals.push(r[0].transcript.trim()); else interim += r[0].transcript;
      }
      this.interim = interim;
      this.h.onInterim((this.finals.join(" ") + " " + interim).trim());
    };
    rec.onerror = (e) => {
      const err = (e as SpeechRecognitionErrorEvent).error;
      const apple = /iPad|iPhone|Macintosh/.test(navigator.userAgent) && "ontouchend" in document;
      if (err === "service-not-allowed" && apple) this.h.onError("denied", "Speaking needs Siri and Dictation turned on (Settings, then Siri, and Settings, then General, then Keyboard). Or tap the microphone key on the keyboard, or type.");
      else if (err === "not-allowed" || err === "service-not-allowed") this.h.onError("denied", apple
        ? "The microphone is blocked. Allow it in Settings, then Safari, then Microphone. Or use the microphone key on the keyboard."
        : /Android/.test(navigator.userAgent)
          ? "The microphone is blocked. Tap the icon left of the address (or the three dots, then Settings, then Site settings, then Microphone) and allow it. Or use the microphone key on the keyboard."
          : "The microphone is blocked. Click the padlock in the address bar and allow the microphone.");
      else if (err === "no-speech") this.h.onError("no-speech", "No speech was heard.");
      else if (err === "network") this.h.onError("network", "Speech recognition needs the internet and could not connect.");
      else if (err !== "aborted") this.h.onError("other", `Speech recognition problem: ${err}`);
    };
    rec.onend = () => {
      this.active = false;
      const text = (this.finals.join(" ") + " " + this.interim).replace(/\s+/g, " ").trim();
      if (this.resolveEnd) { this.resolveEnd(text); this.resolveEnd = null; } else this.h.onEnd?.(text);
    };
    try { rec.start(); this.rec = rec; this.active = true; return true; }
    catch { this.h.onError("other", "Could not start the microphone."); return false; }
  }

  /** Stops listening and resolves with everything heard (final results plus the last interim text). */
  stop(): Promise<string> {
    if (!this.rec || !this.active) return Promise.resolve((this.finals.join(" ") + " " + this.interim).trim());
    return new Promise<string>((resolve) => {
      this.resolveEnd = resolve;
      const t = setTimeout(() => { this.resolveEnd?.((this.finals.join(" ") + " " + this.interim).trim()); this.resolveEnd = null; }, 1500);
      const prev = this.resolveEnd;
      this.resolveEnd = (s) => { clearTimeout(t); prev?.(s); };
      try { this.rec!.stop(); } catch { /* already stopped */ }
    });
  }
  abort() { const r = this.rec; this.rec = null; this.active = false; this.resolveEnd = null; if (r) { r.onend = null; try { r.abort(); } catch { /* ignore */ } } }
}
