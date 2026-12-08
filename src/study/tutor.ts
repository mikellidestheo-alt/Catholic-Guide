import { content } from "../shared/content.ts";
import { correctNames } from "../shared/names.ts";
import { buildDirective, userTurnText, type TurnInfo } from "../shared/prompt.ts";
import { SentenceSplitter, splitSentences } from "../shared/sentences.ts";
import { DEFAULT_TAG, looksLikeSafeguardConcern, parseHead, stripTags } from "../shared/tags.ts";
import type { ChatTurn, ModeId, ReplyLength, ReplyTag, Settings } from "../shared/types.ts";
import type { FromStage } from "../shared/bus.ts";
import { ChatError, type ChatCall, type ChatProvider } from "../engine/llm/types.ts";
import { SpeechPipeline, type StageSink } from "../engine/pipeline.ts";
import type { TtsEngine } from "../engine/tts/index.ts";
import type { Entry, Session } from "./session.ts";

export type TState = "idle" | "listening" | "thinking" | "speaking";

export interface TutorDeps {
  settings: () => Settings;
  session: Session;
  tts: TtsEngine;
  stage: StageSink;
  llm: () => ChatProvider;
  /** true when the student wants the guide to speak (voice on and not "none") */
  voiceOn: () => boolean;
}

/**
 * One student's revision conversation: sends questions to Claude with the turn directive, streams the
 * reply into the transcript, speaks it sentence by sentence (when the voice is on) and moves the face.
 * A simpler cousin of Socrates' Orchestrator: no teacher, no approval step, no trial phases.
 */
export class Tutor {
  state: TState = "idle";
  mode: ModeId = "explain";
  topic = "";
  length: ReplyLength;
  /** set when a safeguarding concern was detected; the page shows the contacts panel */
  safeguard: { ts: number; source: "model" | "keywords" } | null = null;
  notice: { level: "info" | "warn" | "error"; text: string } | null = null;
  waitingForVoice = false;
  onChange: () => void = () => {};

  private d: TutorDeps;
  private pipeline: SpeechPipeline;
  private inflight: AbortController | null = null;
  private genId = 0;
  private speakingEntry: Entry | null = null;

  constructor(d: TutorDeps) {
    this.d = d;
    this.length = d.settings().replyLength;
    this.pipeline = new SpeechPipeline(d.tts, d.stage, {
      onSpeakingStart: () => this.setState("speaking"),
      onDone: () => this.speakingDone(),
      onError: (m) => this.say("warn", m),
      onWaiting: (w) => { if (this.waitingForVoice !== w) { this.waitingForVoice = w; this.onChange(); } },
    });
  }

  /** Events from the face on this page (audio started, finished, nothing left to play). */
  stageEvent(m: FromStage) {
    if (m.t === "idle") this.pipeline.stageIdle();
  }

  get settings() { return this.d.settings(); }
  get busy() { return this.state === "thinking" || this.state === "speaking"; }

  say(level: "info" | "warn" | "error", text: string) { this.notice = { level, text }; this.onChange(); }
  clearNotice() { this.notice = null; this.onChange(); }
  private setState(s: TState) { this.state = s; this.onChange(); }

  setMode(m: ModeId) { this.mode = m; this.onChange(); }
  setTopic(id: string) { this.topic = id; this.onChange(); }

  listeningStarted() { this.setState("listening"); this.d.stage.send({ t: "state", state: "listening", gaze: "student" }); }
  listeningStopped() { if (this.state === "listening") { this.setState("idle"); this.d.stage.send({ t: "state", state: "idle" }); } }

  /** Budget mode keeps spoken answers short on a slow device: the wait grows with the length. */
  private effectiveLength(): ReplyLength {
    // Marking an exam answer needs room: the estimate, what earned credit, how to improve, and a short plan.
    if (this.mode === "exam") return "long";
    return this.settings.performance === "budget" && this.d.voiceOn() && this.length === "long" ? "normal" : this.length;
  }

  private info(length: ReplyLength): TurnInfo {
    return { mode: this.mode, topic: this.topic, length, spoken: this.d.voiceOn() };
  }

  // ───────── a typed or spoken question ─────────
  async submit(raw: string, opts: { fromSpeech?: boolean } = {}) {
    const heard = raw.trim();
    if (!heard) return;
    if (this.busy) this.stop();
    this.notice = null;
    const text = opts.fromSpeech ? correctNames(heard, content.names) : heard;
    this.d.session.add({ kind: "student", text, mode: this.mode, topic: this.topic });
    // A possible safeguarding concern is never sent to Claude: the page shows who to talk to instead.
    if (looksLikeSafeguardConcern(text)) return this.handleSafeguard("keywords");
    await this.generate(userTurnText(text), this.effectiveLength(), 1);
  }

  /** "Quiz me" or "Exam practice" chosen: the guide asks the first question without waiting to be typed to. */
  async startMode(mode: "quiz" | "exam") {
    if (this.busy) this.stop();
    this.mode = mode;
    if (mode === "quiz") {
      this.d.session.add({ kind: "note", text: "Quiz started." });
      await this.generate("(The student pressed Quiz me. Ask the first question.)", "short", 1);
    } else {
      this.d.session.add({ kind: "note", text: "Exam practice started." });
      await this.generate("(The student pressed Exam practice. Set one exam-style question, in the correct format with its marks, on the chosen topic, or on any topic if none is chosen. Introduce it naturally, like a teacher (for example: Let's begin with a Paper 1, part (c) question, a six-marker.), give the question, then a natural instruction such as: Remember to write your answer in your notes or a document first, then paste it into this chat for me to have a look.)", "short", 1);
    }
  }

  // ───────── generation ─────────
  private async generate(userContent: string, length: ReplyLength, attempt: 1 | 2): Promise<void> {
    const s = this.settings;
    const llm = this.d.llm();
    const myGen = ++this.genId;
    const ac = new AbortController();
    this.inflight = ac;
    const speak = this.d.voiceOn();
    this.setState("thinking");
    this.d.stage.send({ t: "state", state: "thinking", gaze: "aside" });

    const directive = buildDirective(this.info(length));
    const messages: ChatTurn[] = [...this.d.session.history, { role: "user", content: userContent }, { role: "system", content: directive }];
    const call: ChatCall = { system: content.systemPrompt, messages, model: s.model, maxTokens: this.mode === "exam" ? Math.max(s.maxTokens[length], s.maxTokens.long) : s.maxTokens[length], effort: s.effort, thinking: s.thinking };

    let tag: ReplyTag = { ...DEFAULT_TAG };
    const entry = this.d.session.add({ kind: "guide", text: "", streaming: true, mode: this.mode, topic: this.topic });
    this.speakingEntry = entry;
    const splitter = new SentenceSplitter();
    let raw = "", emitted = 0, tagResolved = false, firstTokenAt = 0, stopForSafeguard = false, timedOut = false;
    const ft = window.setTimeout(() => { if (!firstTokenAt) { timedOut = true; ac.abort(); } }, s.firstTokenTimeoutMs);
    if (speak) this.pipeline.begin();

    const onSentence = (sentence: string) => {
      const clean = stripTags(sentence);
      if (!clean) return;
      if (speak) this.pipeline.add(clean, tag);
    };
    const process = () => {
      const head = parseHead(raw, tag);
      if (!head.resolved) return;
      if (!tagResolved) {
        tagResolved = true;
        tag = head.tag;
        if (tag.safeguard) { stopForSafeguard = true; ac.abort(); return; }
        this.d.stage.send({ t: "look", mood: tag.mood, gaze: tag.gaze });
      }
      const body = head.rest;
      const delta = body.slice(emitted);
      emitted = body.length;
      this.d.session.update(entry.id, { text: stripTags(body), tag });
      for (const s2 of splitter.push(delta)) onSentence(s2);
    };

    try {
      const res = await llm.stream(call, (chunk) => {
        if (myGen !== this.genId) return;
        if (!firstTokenAt) { firstTokenAt = performance.now(); window.clearTimeout(ft); }
        raw += chunk;
        process();
      }, ac.signal);
      window.clearTimeout(ft);
      if (myGen !== this.genId) return;
      if (stopForSafeguard || tag.safeguard) { this.d.session.remove(entry.id); return this.handleSafeguard("model"); }
      process();
      for (const s2 of splitter.flush()) onSentence(s2);
      const text = stripTags(parseHead(raw, tag).rest).trim();
      if (res.stop === "refusal") { this.d.session.remove(entry.id); this.pipeline.reset(); return this.setLine("refused"); }
      if (!text) { this.d.session.remove(entry.id); this.pipeline.reset(); return this.fail(userContent, length, attempt, "The reply came back empty.", true); }

      const tagText = `[[mood:${tag.mood} gaze:${tag.gaze}${tag.flags.map((f) => ` flag:${f}`).join("")}]]`;
      this.d.session.commit([{ role: "user", content: userContent }, { role: "system", content: directive }, { role: "assistant", content: `${tagText} ${text}` }]);
      this.d.session.update(entry.id, { text, tag, flags: tag.flags, streaming: false, usage: res.usage });
      if (speak) this.pipeline.finish();
      else { this.d.stage.send({ t: "react", text }); this.speakingDone(); }
    } catch (err) {
      window.clearTimeout(ft);
      if (myGen !== this.genId) return;
      if (stopForSafeguard) { this.d.session.remove(entry.id); return this.handleSafeguard("model"); }
      const aborted = (err as Error).name === "AbortError";
      if (aborted && !timedOut) return; // stopped by the student
      this.d.session.remove(entry.id);
      this.pipeline.reset();
      const ce = err instanceof ChatError ? err : new ChatError(timedOut ? "timeout" : "network", timedOut ? "The guide was too slow to start." : "Could not reach the guide.", true);
      return this.fail(userContent, length, attempt, friendlyError(ce), ce.retryable || timedOut);
    }
  }

  private async fail(userContent: string, length: ReplyLength, attempt: 1 | 2, message: string, retryable: boolean) {
    if (attempt === 1 && retryable) return this.generate(userContent, length, 2);
    this.say("error", message);
    this.setState("idle");
    this.d.stage.send({ t: "state", state: "idle" });
  }

  /** Plays one of the fixed lines from content/setpieces.md (greeting, help, refused). */
  setLine(id: string, opts: { silent?: boolean } = {}) {
    const sp = content.setpieces.find((x) => x.id === id);
    if (!sp) return;
    if (this.busy) this.stop();
    const speak = this.d.voiceOn() && !opts.silent;
    const paras = sp.paragraphs.map((p) => parseHead(p, DEFAULT_TAG));
    const text = paras.map((h) => stripTags(h.rest)).join(" ");
    const first = paras[0]?.tag ?? DEFAULT_TAG;
    this.d.session.add({ kind: "guide", text, tag: first });
    this.d.stage.send({ t: "look", mood: first.mood, gaze: first.gaze });
    if (!speak) { this.d.stage.send({ t: "react", text }); this.setState("idle"); return; }
    this.pipeline.begin();
    for (const h of paras) for (const s of splitSentences(stripTags(h.rest))) this.pipeline.add(s, h.hadTag ? h.tag : first);
    this.pipeline.finish();
    this.setState("speaking");
  }

  private handleSafeguard(source: "model" | "keywords") {
    this.inflight?.abort(); this.genId++;
    this.pipeline.reset();
    this.d.stage.send({ t: "kill" });
    this.safeguard = { ts: Date.now(), source };
    this.setState("idle");
    this.d.stage.send({ t: "look", mood: "concerned", gaze: "student" });
    this.d.stage.send({ t: "state", state: "idle" });
  }
  dismissSafeguard() { this.safeguard = null; this.onChange(); }

  /** The Stop button: silence at once, keep what was written so far. */
  stop() {
    this.genId++;
    this.inflight?.abort();
    this.pipeline.reset();
    this.d.stage.send({ t: "kill" });
    const e = this.speakingEntry;
    if (e && e.streaming) this.d.session.update(e.id, { streaming: false, interrupted: true });
    this.speakingEntry = null;
    this.setState("idle");
    this.d.stage.send({ t: "state", state: "idle" });
  }

  private speakingDone() {
    this.speakingEntry = null;
    this.setState("idle");
    this.d.stage.send({ t: "state", state: "idle" });
  }
}

function friendlyError(e: ChatError): string {
  switch (e.code) {
    case "session_code": return "The class code is missing or wrong. Open Settings and type the code your teacher gave you.";
    case "rate_limited": return "Lots of questions very quickly! Wait a minute, then try again.";
    case "origin": return "This copy of the page is not allowed to use the guide.";
    case "not_configured": return "The guide is not set up yet. Tell your teacher.";
    case "timeout": return "The guide is taking too long to answer. Check your internet connection and try again.";
    case "network": return "Could not reach the guide. Check your internet connection and try again.";
    default: return `Something went wrong (${e.message}). Try again in a moment.`;
  }
}
