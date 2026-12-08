import type { ChatCall, ChatProvider } from "../engine/llm/types.ts";
import type { Entry } from "./session.ts";
import type { Settings } from "../shared/types.ts";
import { stripTags } from "../shared/tags.ts";

/** The student's own study notes, made on request from the conversation on this device. Nothing is stored or sent anywhere else. */

const NOTES_SYSTEM = `You write short revision notes for a student studying Edexcel International GCSE Religious Studies (4RS1), Catholic Christianity, from a conversation they had with their study guide, Brother Anselm.

Rules:
- Use ONLY what was actually discussed in the conversation. Do not add new topics, facts or quotes. Where the guide gave a name, a term or a quotation, keep it.
- Plain British English, short bullet points a student can revise from. No chat, no greetings, no questions.
- Use exactly this layout (skip a heading if there is nothing for it):
## Topic
## Key points
## Key terms
## Scholars, sources and examples
## Different views
## Exam tips
## To revise next
- "Topic": one line. Add the Edexcel 4RS1 paper and topic number (for example "Paper 1, 2.3 Matters of Life and Death") only when the conversation made the topic clear; this is where course links belong.
- "Key terms": one line each, "term: meaning". "Different views": religious and non-religious or other-Christian views that came up. "Exam tips": only tips the guide gave, or marks and feedback the student received. "To revise next": things the student found hard, got wrong, or asked about but did not finish.
- Do not use tables, emoji or markdown other than "##" headings, "-" bullets and **bold** for the key word in a bullet. Keep it under 450 words.`;

const MAX_TRANSCRIPT = 10500;

function clean(t: string): string { return stripTags(t).replace(/\s+/g, " ").trim(); }

/** The visible conversation as plain text, newest turns kept if it is long. */
export function transcriptOf(entries: Entry[]): string {
  const lines: string[] = [];
  for (const e of entries) {
    if (e.kind === "note" || e.streaming || !e.text.trim()) continue;
    lines.push((e.kind === "student" ? "STUDENT: " : "BROTHER ANSELM: ") + clean(e.text));
  }
  let out = lines.join("\n\n");
  if (out.length > MAX_TRANSCRIPT) { out = out.slice(out.length - MAX_TRANSCRIPT); out = out.slice(out.indexOf("\n\n") + 2); }
  return out;
}

export function hasNotesMaterial(entries: Entry[]): boolean {
  return entries.some((e) => e.kind === "guide" && !e.streaming && e.text.trim().length > 40)
    && entries.some((e) => e.kind === "student");
}

export function topicsOf(entries: Entry[]): string {
  const seen: string[] = [];
  for (const e of entries) if (e.topic && !seen.includes(e.topic) && e.topic !== "any" && e.topic !== "") seen.push(e.topic);
  return seen.join("; ");
}

/** Notes from Claude (through the Worker). Streams text as it arrives. */
export async function makeNotes(provider: ChatProvider, settings: Settings, entries: Entry[], onText: (t: string) => void, signal: AbortSignal): Promise<string> {
  const call: ChatCall = {
    system: NOTES_SYSTEM,
    messages: [{ role: "user", content: `Here is the conversation:\n\n${transcriptOf(entries)}\n\nWrite my revision notes.` }],
    model: settings.model,
    maxTokens: 950,
    effort: "low",
    thinking: "off",
  };
  let acc = "";
  await provider.stream(call, (t) => { acc += t; onText(acc); }, signal);
  return acc.trim();
}

/** Practice mode (no Claude): a plain record of the questions asked and the first lines of each answer. */
export function localNotes(entries: Entry[]): string {
  const out: string[] = ["## Topic", `- ${topicsOf(entries) || "Study session"}`, "## Key points"];
  for (const e of entries) {
    if (e.kind !== "guide" || e.streaming || !e.text.trim()) continue;
    const sentences = clean(e.text).split(/(?<=[.!?])\s+/).filter((s) => s.length > 25).slice(0, 2);
    if (sentences.length) out.push("- " + sentences.join(" "));
  }
  out.push("## To revise next", "- Ask Brother Anselm to explain anything above in more detail, then make your notes again.");
  return out.join("\n");
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The small markdown subset the notes use, as safe HTML. */
export function notesToHtml(md: string): string {
  const html: string[] = [];
  let inList = false;
  const closeList = () => { if (inList) { html.push("</ul>"); inList = false; } };
  const inline = (s: string) => esc(s).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  for (const raw of md.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    if (/^#{1,3}\s+/.test(line)) { closeList(); html.push(`<h3>${inline(line.replace(/^#{1,3}\s+/, ""))}</h3>`); }
    else if (/^[-*•]\s+/.test(line)) { if (!inList) { html.push("<ul>"); inList = true; } html.push(`<li>${inline(line.replace(/^[-*•]\s+/, ""))}</li>`); }
    else { closeList(); html.push(`<p>${inline(line)}</p>`); }
  }
  closeList();
  return html.join("");
}
