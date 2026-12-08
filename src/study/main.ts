import { Ambience } from "./ambience.ts";
import { hasNotesMaterial, localNotes, makeNotes, notesToHtml, topicsOf } from "./notes.ts";
import "../ui/base.css";
import "./study.css";
import { ensureIsolation } from "../ui/coi.ts";
import { characterName, content } from "../shared/content.ts";
import { loadSettings, saveSettings } from "../shared/settings.ts";
import { loadPronunciations } from "../shared/pronounce.ts";
import { SECTIONS, TOPICS, topicById } from "../shared/syllabus.ts";
import { MODES, type ModeId, type ReplyLength, type Settings } from "../shared/types.ts";
import type { FromStage, ToStage } from "../shared/bus.ts";
import { Stage } from "../stage/stage.ts";
import { TtsEngine } from "../engine/tts/index.ts";
import { LlmSelector, clientId, getSessionCode, setSessionCode } from "../engine/llm/index.ts";
import { WebSpeechStt } from "../engine/stt/webspeech.ts";
import { Session, type Entry } from "./session.ts";
import { Tutor } from "./tutor.ts";

void ensureIsolation();

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const VOICE_KEY = "cguide.voiceOn";
const PREFS_KEY = "cguide.prefs";

let settings: Settings = loadSettings();
const getSettings = () => settings;
// Phones with little memory start with the text only (the voice model is large); one tap turns it on.
const lowMemory = ((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8) <= 3;
const savedVoice = localStorage.getItem(VOICE_KEY);
let voiceOn = settings.voice.provider !== "none" && (savedVoice === null ? !lowMemory : savedVoice !== "0");

// ───────── core objects ─────────
let stage: Stage | null = null;
const sink = { send: (m: ToStage) => stage?.apply(m) };
const llm = new LlmSelector(getSettings);
const tts = new TtsEngine(settings, loadPronunciations(content.pronunciations), content.pronunciationsAzure,
  { url: () => llm.url(), code: () => getSessionCode() || "dev" }, content.pronunciationsKokoro);
const session = new Session(() => renderLog());
const tutor = new Tutor({ settings: getSettings, session, tts, stage: sink, llm: () => llm.provider(), voiceOn: () => voiceOn });
tutor.onChange = () => render();
void clientId();

// restore the student's last topic and mode
try {
  const p = JSON.parse(localStorage.getItem(PREFS_KEY) ?? "null") as { topic?: string; mode?: ModeId; length?: ReplyLength } | null;
  if (p?.topic && topicById(p.topic)) tutor.topic = p.topic;
  if (p?.mode && MODES.some((m) => m.id === p.mode)) tutor.mode = p.mode;
  if (p?.length) tutor.length = p.length;
} catch { /* none saved */ }
const savePrefs = () => localStorage.setItem(PREFS_KEY, JSON.stringify({ topic: tutor.topic, mode: tutor.mode, length: tutor.length }));

Object.assign(window, { __tutor: tutor, __session: session, __tts: tts, __llm: llm });

// ───────── the face ─────────
async function startStage() {
  try {
    stage = new Stage({
      canvas: $<HTMLCanvasElement>("stage"), subtitle: $("subtitle"), assetsUrl: import.meta.env.BASE_URL + "assets/",
      audio: true, emit: (m: FromStage) => tutor.stageEvent(m), settings: settings.stage, mirrorGaze: false,
    });
    await stage.init();
    stage.start();
    stage.apply({ t: "subtitles", on: settings.subtitles });
    (window as unknown as { __stage: Stage }).__stage = stage;
  } catch (e) {
    console.error("[stage]", e);
    $("stage").parentElement!.classList.add("no-face");
    stage = null;
  }
}
// A tap leaves the button focused, and some phones keep it shaded: let go of focus after a touch.
document.addEventListener("pointerup", (e) => {
  if (e.pointerType === "mouse") return;
  const b = (e.target as Element | null)?.closest?.("button");
  if (b) setTimeout(() => (b as HTMLButtonElement).blur(), 0);
});
const ambience = new Ambience();
document.addEventListener("visibilitychange", () => { if (!document.hidden) void ambience.nudge(); });
// Browsers only allow sound after the student has touched the page.
const unlock = () => { void stage?.unlockAudio().catch(() => {}); if (settings.ambience) void ambience.setOn(true); };
// Not "once": iPadOS suspends audio when the app is backgrounded, so every tap re-checks it (cheap when running).
// A drop-down is left alone: work done while its menu opens (starting audio, restyling the page) makes desktop
// browsers close the menu straight away, so it only stayed open while the button was held.
window.addEventListener("pointerdown", (e) => { if (!(e.target as Element | null)?.closest?.("select")) unlock(); });
document.addEventListener("change", (e) => { if ((e.target as Element).tagName === "SELECT") unlock(); });
window.addEventListener("keydown", unlock, { once: true });

// ───────── iPad: fit the page to the visible area (the keyboard shrinks it) ─────────
{
  const vv = window.visualViewport;
  // The tallest the screen has been in this orientation: Android shrinks the whole window for the keyboard
  // (interactive-widget=resizes-content), iOS only the visual viewport, so compare with that, not innerHeight.
  let tallest = 0, orient = "", lastH = -1;
  const fit = () => {
    const h = vv ? vv.height : window.innerHeight;
    if (Math.round(h) !== lastH) { lastH = Math.round(h); document.documentElement.style.setProperty("--vvh", `${lastH}px`); }
    const o = window.innerWidth > window.innerHeight + 140 ? "l" : "p";
    if (o !== orient) { orient = o; tallest = 0; }
    tallest = Math.max(tallest, window.innerHeight, h);
    const kb = tallest - h > 140 && document.activeElement?.tagName === "TEXTAREA";
    if (kb !== document.body.classList.contains("kb")) {
      document.body.classList.toggle("kb", kb);
      const log = document.getElementById("log");
      if (log) log.scrollTop = log.scrollHeight; // keep the latest message in view above the keyboard
    }
    if (vv && vv.offsetTop > 0) window.scrollTo(0, 0); // Safari scrolls the page up under the keyboard
  };
  vv?.addEventListener("resize", fit);
  vv?.addEventListener("scroll", fit);
  window.addEventListener("orientationchange", () => setTimeout(fit, 300));
  // Only typing fields bring up a keyboard; leave drop-downs and buttons alone while they are in use.
  const typing = (e: FocusEvent) => { if ((e.target as Element | null)?.tagName === "TEXTAREA") setTimeout(fit, 50); };
  document.addEventListener("focusin", typing);
  document.addEventListener("focusout", typing);
  fit();
}

// ───────── the voice ─────────
let voiceLoading = false;
async function loadVoice() {
  if (!voiceOn || tts.ready || voiceLoading || tts.active.kind !== "pcm") return;
  voiceLoading = true; render();
  const box = $("voiceLoad"), bar = $("voiceLoadBar"), txt = $("voiceLoadText");
  box.hidden = false;
  try {
    await tts.init((p) => { txt.textContent = p.status; bar.style.width = `${Math.round(p.pct ?? 0)}%`; });
    txt.textContent = "Warming up the voice…";
    await tts.warm();
    // Speed check (older iPads): how long does one sentence take to make, compared with how long it lasts?
    txt.textContent = "Checking the voice speed…";
    const t = await tts.prepare("Let us think about that together, carefully and calmly.");
    const audioMs = (t.pcm.length / t.sampleRate) * 1000;
    if (!t.cached && t.ms > audioMs * 1.5) {
      tutor.say("warn", "The voice is slow on this device, so answers may pause between sentences. If that is annoying, tap Voice off to read the answers instead.");
    }
  } catch (e) {
    tutor.say("warn", `The voice could not load on this device (${(e as Error).message}). Answers will be shown as text.`);
    voiceOn = false;
  } finally {
    voiceLoading = false; box.hidden = true; render();
  }
}

// ───────── asking ─────────
const input = $<HTMLTextAreaElement>("input");
async function ask(fromSpeech = false) {
  if (listening && !fromSpeech) { listening = false; stt.abort(); tutor.listeningStopped(); }
  const text = input.value.trim();
  if (!text) return;
  window.clearTimeout(typingTimer);
  input.value = "";
  input.style.height = "";
  unlock();
  void loadVoice();
  await tutor.submit(text, { fromSpeech });
}
$<HTMLFormElement>("ask").addEventListener("submit", (e) => { e.preventDefault(); void ask(); });
// While the student types, he looks at them attentively; a few seconds after they stop, he relaxes.
let typingTimer: number | undefined;
const relax = () => { window.clearTimeout(typingTimer); if (!tutor.busy && !listening) sink.send({ t: "state", state: "idle" }); };
input.addEventListener("input", () => {
  if (tutor.busy || listening || !input.value.trim()) return;
  sink.send({ t: "state", state: "listening", gaze: "student" });
  window.clearTimeout(typingTimer);
  typingTimer = window.setTimeout(relax, 3500);
});
input.addEventListener("blur", relax);
// The text box grows with what is typed (up to a few lines), then scrolls.
const grow = () => { input.style.height = "auto"; input.style.height = `${Math.min(input.scrollHeight + 2, 140)}px`; };
input.addEventListener("input", grow);
const narrow = window.matchMedia("(max-width: 599px), (max-height: 500px)");
const placeholder = () => { input.placeholder = narrow.matches ? "Ask a question…" : "Ask a question, e.g. What do Catholics believe about life after death?"; };
narrow.addEventListener("change", placeholder); placeholder();
// Pressing Enter (or the keyboard's Send key on a phone or iPad) sends; Shift+Enter starts a new line.
let shiftEnter = false;
input.addEventListener("keydown", (e) => {
  shiftEnter = e.key === "Enter" && e.shiftKey;
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); void ask(); }
});
// Some Android keyboards don't report the key itself, only the new line it would add: catch that too.
input.addEventListener("beforeinput", (e) => {
  if ((e.inputType === "insertLineBreak" || e.inputType === "insertParagraph") && !shiftEnter) { e.preventDefault(); void ask(); }
});
window.addEventListener("keydown", (e) => { if (e.key === "Escape" && tutor.busy) tutor.stop(); });

// microphone (Chrome, Edge and Safari on iPad; the iPad keyboard's own dictation key always works too)
let listening = false;
const stt = new WebSpeechStt(settings.speech.lang, {
  onInterim: (t) => { if (listening) input.value = t; },
  onError: (_kind, msg) => tutor.say("warn", msg),
  // The browser stopped listening by itself (a pause, or its time limit): send what was heard.
  onEnd: (text) => { if (listening) void finishListening(text); },
});
const micBtn = $<HTMLButtonElement>("micBtn");
async function finishListening(heard?: string) {
  listening = false;
  const text = heard ?? await stt.stop();
  stt.abort(); // make sure the microphone is really off before he answers
  tutor.listeningStopped(); render();
  if (!text.trim()) { tutor.say("info", "I didn't hear anything. Try again, or type your question."); return; }
  input.value = text;
  void ask(true);
}
// One button: the microphone to speak; while listening or while he is answering it shows a square, and
// pressing it then finishes the question or stops him.
micBtn.addEventListener("click", () => {
  unlock();
  if (listening) { void finishListening(); return; }
  if (tutor.busy) { tutor.stop(); return; }
  if (!stt.supported) { tutor.say("info", "Speaking isn't available in this browser. Use the microphone key on the keyboard, or type."); return; }
  if (!stt.start()) return;
  listening = true; input.value = ""; tutor.listeningStarted(); render();
});

// ───────── full screen, in two steps ─────────
// Step 1: Brother Anselm large, the conversation and text box under (or beside) him.
// Step 2 ("face only"): nothing but his face and the microphone button (which is also the stop button).
{
  const fullBtn = $<HTMLButtonElement>("fullBtn");
  const faceBtn = $<HTMLButtonElement>("faceBtn");
  const de = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };
  const doc = document as Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => Promise<void> | void };
  const fsEl = () => doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
  let viaApi = false;
  let step = 0; // 0 normal, 1 full screen, 2 face only
  const setStep = (n: number) => {
    step = n;
    document.body.classList.toggle("immersive", n >= 1);
    document.body.classList.toggle("face-only", n === 2);
    if (n === 2) input.blur();
    fullBtn.setAttribute("aria-pressed", String(n >= 1));
    const label = n === 0 ? "Full screen" : n === 1 ? "Leave full screen" : "Show the conversation again";
    fullBtn.setAttribute("aria-label", label); fullBtn.title = label;
    const log = document.getElementById("log"); if (log) requestAnimationFrame(() => { log.scrollTop = log.scrollHeight; });
  };
  // The browser's own full screen hides its address bar too (Android, iPad, laptops). iPhone Safari has none
  // for pages: there the layout alone fills the screen, and "Add to Home Screen" hides the address bar.
  const browserFull = async (on: boolean) => {
    try {
      if (on && !fsEl()) {
        const r = de.requestFullscreen ? de.requestFullscreen({ navigationUI: "hide" }) : de.webkitRequestFullscreen?.();
        viaApi = !!(de.requestFullscreen || de.webkitRequestFullscreen); await r;
      } else if (!on && fsEl()) { viaApi = false; await (doc.exitFullscreen ? doc.exitFullscreen() : doc.webkitExitFullscreen?.()); }
    } catch { viaApi = false; }
  };
  fullBtn.addEventListener("click", () => {
    unlock();
    if (step === 0) { setStep(1); void browserFull(true); }
    else if (step === 1) { setStep(0); void browserFull(false); }
    else setStep(1); // from face only, one step back
  });
  faceBtn.addEventListener("click", () => { unlock(); setStep(2); void browserFull(true); });
  // Leaving the browser's full screen (Esc, the back gesture) leaves both steps.
  const onFs = () => { if (!fsEl() && viaApi) { viaApi = false; setStep(0); } };
  document.addEventListener("fullscreenchange", onFs);
  document.addEventListener("webkitfullscreenchange", onFs);
}

// ───────── topic, mode, voice ─────────
const topicSel = $<HTMLSelectElement>("topic");
topicSel.innerHTML = `<option value="">Any topic</option>` + SECTIONS.map((s) =>
  `<optgroup label="Paper ${s.paper} · ${esc(s.title)}">` +
  TOPICS.filter((t) => t.section === s.id).map((t) => `<option value="${t.id}">${t.code} ${esc(t.title)}</option>`).join("") +
  `</optgroup>`).join("");
topicSel.value = tutor.topic;
topicSel.addEventListener("change", () => { tutor.setTopic(topicSel.value); savePrefs(); });

document.querySelectorAll<HTMLButtonElement>(".mode").forEach((b) => b.addEventListener("click", () => {
  const m = b.dataset.mode as ModeId;
  const was = tutor.mode;
  tutor.setMode(m); savePrefs();
  if ((m === "quiz" || m === "exam") && was !== m) { unlock(); void loadVoice(); void tutor.startMode(m); }
}));

$("voiceBtn").addEventListener("click", () => {
  if (settings.voice.provider === "none") { openSettings(); return; }
  voiceOn = !voiceOn;
  localStorage.setItem(VOICE_KEY, voiceOn ? "1" : "0");
  if (!voiceOn && tutor.state === "speaking") tutor.stop();
  unlock();
  void loadVoice();
  render();
});
$("helpBtn").addEventListener("click", () => { unlock(); void loadVoice(); tutor.setLine("help"); });
$("newBtn").addEventListener("click", () => {
  if (session.entries.length && !confirm("Start a new conversation? This one will be cleared from this device.")) return;
  tutor.stop(); session.clear(); tutor.setLine("greeting");
});

// ───────── my notes: printable revision notes made from this conversation ─────────
const notesDlg = $<HTMLDialogElement>("notesDlg");
const notesBody = $("notesBody"), notesStatus = $("notesStatus"), printSheet = $("printSheet");
let notesAbort: AbortController | null = null;
let notesMd = "";
const showNotes = (md: string) => { notesMd = md; notesBody.innerHTML = notesToHtml(md); };
$("notesBtn").addEventListener("click", async () => {
  unlock();
  if (!hasNotesMaterial(session.entries)) { tutor.say("info", "Chat with Brother Anselm for a little while first, then press My notes."); return; }
  notesAbort?.abort();
  const ac = new AbortController(); notesAbort = ac;
  notesBody.contentEditable = "false"; showNotes("");
  notesStatus.textContent = "Writing your notes…";
  ($("notesPrint") as HTMLButtonElement).disabled = true; ($("notesCopy") as HTMLButtonElement).disabled = true;
  if (!notesDlg.open) notesDlg.showModal();
  try {
    if (llm.practice) { showNotes(localNotes(session.entries)); notesStatus.textContent = "Practice mode: these are simple notes from your chat. With the class code, Brother Anselm writes fuller ones."; }
    else {
      const md = await makeNotes(llm.provider(), settings, session.entries, (t) => { if (!ac.signal.aborted) showNotes(t); }, ac.signal);
      showNotes(md || localNotes(session.entries));
      notesStatus.textContent = "Ready. Press Print / Save as PDF.";
    }
    notesBody.contentEditable = "true";
  } catch (e) {
    if ((e as Error).name === "AbortError") return;
    showNotes(localNotes(session.entries));
    notesBody.contentEditable = "true";
    notesStatus.textContent = "Brother Anselm could not write these just now, so here is a simple version from your chat. Try again in a moment for fuller notes.";
  } finally {
    ($("notesPrint") as HTMLButtonElement).disabled = false; ($("notesCopy") as HTMLButtonElement).disabled = false;
  }
});
$("notesClose").addEventListener("click", () => { notesAbort?.abort(); notesDlg.close(); });
notesDlg.addEventListener("close", () => notesAbort?.abort());
$("notesCopy").addEventListener("click", async () => {
  const text = notesBody.innerText.trim();
  try { await navigator.clipboard.writeText(text); notesStatus.textContent = "Copied. Paste it into your own notes."; }
  catch { notesStatus.textContent = "Could not copy here: select the text and copy it yourself."; }
});
$("notesPrint").addEventListener("click", () => {
  const d = new Date();
  const when = d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const topics = topicsOf(session.entries);
  printSheet.innerHTML = `<h1>Revision notes</h1><p class="ps-meta">Edexcel IGCSE Religious Studies (4RS1), Catholic Christianity · ${when}${topics ? " · " + topics.replace(/&/g, "&amp;").replace(/</g, "&lt;") : ""}</p>${notesBody.innerHTML}<p class="ps-foot">Made from a conversation with Brother Anselm. Check against your own notes and textbook.</p>`;
  document.body.classList.add("printing-notes");
  const done = () => { document.body.classList.remove("printing-notes"); printSheet.innerHTML = ""; window.removeEventListener("afterprint", done); };
  window.addEventListener("afterprint", done);
  window.setTimeout(() => window.print(), 50);
  window.setTimeout(done, 60000);
});

// ───────── settings ─────────
const dlg = $<HTMLDialogElement>("settings");
const voiceSel = $<HTMLSelectElement>("voiceSel");
const PHONON_VOICES = ["Hugh", "Spencer", "Edwin", "Teddy", "Toby", "Alfie", "Master Aldric"];
voiceSel.innerHTML = PHONON_VOICES.map((v) => `<option value="phonon:${v}">${v}</option>`).join("") + `<option value="none">No voice (text only)</option>`;
// Voice picker: choosing a voice (or pressing "Hear it") plays a short sample in that voice.
const PREVIEW_TEXT = "Choose me if you prefer this voice.";
const voiceHint = $("voiceHint");
let previewSrc: AudioBufferSourceNode | null = null, previewCtx: AudioContext | null = null, previewTimer: number | undefined, previewTok = 0;
const previewCache = new Map<string, { pcm: Float32Array; sr: number }>();
function stopPreview() { try { previewSrc?.stop(); } catch { /* already stopped */ } previewSrc = null; }
async function playPreview() {
  const v = voiceSel.value;
  stopPreview();
  if (!v.startsWith("phonon:")) { voiceHint.textContent = ""; return; }
  const voice = v.split(":")[1], tok = ++previewTok;
  try {
    let clip = previewCache.get(voice);
    if (!clip) {
      voiceHint.textContent = tts.phonon.ready ? "One moment…" : "Loading the voices (a one-off download)…";
      const r = await tts.phonon.preview(voice, PREVIEW_TEXT);
      clip = { pcm: tts.fx(r.pcm, r.sampleRate), sr: r.sampleRate };
      previewCache.set(voice, clip);
    }
    if (tok !== previewTok) return; // another voice was chosen meanwhile
    previewCtx ??= new AudioContext();
    if (previewCtx.state === "suspended") await previewCtx.resume();
    const buf = previewCtx.createBuffer(1, clip.pcm.length, clip.sr);
    buf.copyToChannel(clip.pcm as Float32Array<ArrayBuffer>, 0);
    const src = previewCtx.createBufferSource();
    src.buffer = buf; src.connect(previewCtx.destination); src.start();
    previewSrc = src; voiceHint.textContent = "";
  } catch (e) {
    if (tok === previewTok) voiceHint.textContent = `The voice sample could not play (${(e as Error).message}).`;
  }
}
voiceSel.addEventListener("change", () => { window.clearTimeout(previewTimer); previewTimer = window.setTimeout(() => void playPreview(), 250); });
$("voiceHear").addEventListener("click", () => void playPreview());
dlg.addEventListener("close", () => { previewTok++; stopPreview(); voiceHint.textContent = ""; });

function openSettings() {
  $<HTMLInputElement>("code").value = getSessionCode();
  voiceSel.value = settings.voice.provider === "none" ? "none" : `phonon:${settings.voice.phonon.voice}`;
  if (!voiceSel.value) voiceSel.value = "phonon:Master Aldric";
  $<HTMLSelectElement>("lengthSel").value = tutor.length;
  $<HTMLInputElement>("subsChk").checked = settings.subtitles;
  $<HTMLInputElement>("ambChk").checked = !!settings.ambience;
  $("settingsInfo").textContent = !llm.canUseClaude
    ? "Practice mode: this copy of the page is not connected to Claude yet, so the answers are canned examples."
    : llm.practice
      ? "Type the class code your teacher gave you and press Save. Until then the answers are canned practice examples."
      : "Connected to the guide. Your questions go to Claude (by Anthropic) through the school's server; nothing is stored there.";
  dlg.showModal();
}
$("settingsBtn").addEventListener("click", openSettings);
$("practiceChip").addEventListener("click", openSettings);
dlg.addEventListener("close", () => {
  if (dlg.returnValue !== "save") return;
  setSessionCode($<HTMLInputElement>("code").value);
  const v = voiceSel.value;
  const next: Settings = structuredClone(settings);
  if (v === "none") next.voice.provider = "none";
  else { next.voice.provider = "phonon"; next.voice.phonon.voice = v.split(":")[1]; }
  next.subtitles = $<HTMLInputElement>("subsChk").checked;
  next.ambience = $<HTMLInputElement>("ambChk").checked;
  next.ambienceV = 2;
  tutor.length = $<HTMLSelectElement>("lengthSel").value as ReplyLength; savePrefs();
  settings = next; saveSettings(settings); tts.update(settings);
  stage?.apply({ t: "subtitles", on: settings.subtitles });
  void ambience.setOn(!!settings.ambience); // Save is a tap, so the browser allows the sound
  voiceOn = settings.voice.provider !== "none";
  localStorage.setItem(VOICE_KEY, voiceOn ? "1" : "0");
  void loadVoice();
  render();
});

// ───────── safeguarding ─────────
const sg = $<HTMLDialogElement>("safeguard");
$("sgMessage").textContent = settings.safeguarding.message;
$("sgContacts").innerHTML = settings.safeguarding.contacts.map((c) => `<li><b>${esc(c.name)}</b><span>${esc(c.detail)}</span></li>`).join("");
$("sgClose").addEventListener("click", () => { sg.close(); tutor.dismissSafeguard(); });

// ───────── rendering ─────────
const log = $("log");
const MODE_LABEL: Record<string, string> = Object.fromEntries(MODES.map((m) => [m.id, m.label]));
function entryHtml(e: Entry): string {
  if (e.kind === "note") return `<li class="note">${esc(e.text)}</li>`;
  const who = e.kind === "student" ? "You" : characterName;
  const meta = e.kind === "student" && (e.topic || e.mode !== "explain")
    ? `<span class="meta">${[e.mode && e.mode !== "explain" ? MODE_LABEL[e.mode] : "", e.topic ? topicById(e.topic)?.code + " " + topicById(e.topic)?.title : ""].filter(Boolean).map(esc).join(" · ")}</span>` : "";
  const body = e.text ? paragraphs(e.text) : `<p class="typing" aria-label="${esc(characterName)} is writing"><span></span><span></span><span></span></p>`;
  const tail = e.interrupted ? `<p class="meta">Stopped.</p>` : "";
  return `<li class="msg ${e.kind}${e.streaming ? " streaming" : ""}"><span class="who">${esc(who)}</span>${meta}${body}${tail}</li>`;
}
let lastCount = -1;
function renderLog() {
  log.innerHTML = session.entries.map(entryHtml).join("");
  const nearBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 160;
  if (session.entries.length !== lastCount || nearBottom) log.scrollTop = log.scrollHeight;
  lastCount = session.entries.length;
}

const STATE_TEXT: Record<string, string> = { idle: "", listening: "Listening…", thinking: "Thinking…", speaking: "" };
function render() {
  $("charName").textContent = characterName;
  document.title = `${characterName} — IGCSE RS revision`;
  $("practiceChip").hidden = !llm.practice;
  document.querySelectorAll<HTMLButtonElement>(".mode").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.mode === tutor.mode)));
  const vb = $<HTMLButtonElement>("voiceBtn");
  vb.setAttribute("aria-pressed", String(voiceOn));
  vb.textContent = voiceLoading ? "Voice loading…" : voiceOn ? "Voice on" : "Voice off";
  if (listening && tutor.busy) { listening = false; stt.abort(); } // never listen while he is answering
  ambience.setSpeaking(tutor.state === "speaking");
  const stopper = listening || tutor.busy;
  micBtn.setAttribute("aria-pressed", String(listening));
  micBtn.classList.toggle("live", listening);
  micBtn.classList.toggle("stopper", stopper);
  const micLabel = listening ? "Finish speaking and send" : tutor.busy ? "Stop" : stt.supported ? "Speak your question" : "Speaking isn't available in this browser";
  micBtn.setAttribute("aria-label", micLabel); micBtn.title = micLabel;
  const badge = $("stateBadge");
  badge.textContent = tutor.waitingForVoice && tutor.state !== "idle" ? "Getting the voice ready…" : STATE_TEXT[tutor.state] ?? "";
  badge.hidden = !badge.textContent;
  const n = $("notice");
  n.hidden = !tutor.notice;
  if (tutor.notice) { n.textContent = tutor.notice.text; n.dataset.level = tutor.notice.level; }
  if (tutor.safeguard && !sg.open) sg.showModal();
}

function esc(s: string) { return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!); }
/** Plain text to paragraphs; a line starting with "- " becomes a list item (text-only answers may use short lists). */
function paragraphs(text: string): string {
  return text.split(/\n{2,}/).map((block) => {
    const lines = block.split("\n");
    if (lines.every((l) => /^\s*[-*•]\s+/.test(l))) return `<ul>${lines.map((l) => `<li>${inline(l.replace(/^\s*[-*•]\s+/, ""))}</li>`).join("")}</ul>`;
    return `<p>${lines.map(inline).join("<br>")}</p>`;
  }).join("");
}
function inline(s: string) { return esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>"); }

// ───────── start ─────────
async function main() {
  await llm.detectDevProxy();
  render();
  renderLog();
  await startStage();
  if (!session.entries.length) tutor.setLine("greeting", { silent: true });   // no sound before the student touches the page
  // Load the voice early only where it is likely cheap (not on a metered or slow connection).
  const conn = (navigator as unknown as { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if (voiceOn && !conn?.saveData && !/2g|3g/.test(conn?.effectiveType ?? "")) void loadVoice();
}
void main();
