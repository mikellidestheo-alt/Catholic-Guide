import { MODES, type ModeId, type ReplyLength } from "./types.ts";
import { topicById, topicLabel } from "./syllabus.ts";
import { stripComments } from "./parse.ts";

export interface PromptSources {
  persona: string;
  syllabus: string;
  /** knowledge packs, in syllabus order: [title, markdown] */
  packs: Array<[string, string]>;
}

/**
 * The static system prompt: persona, the syllabus, then the knowledge packs. It must be byte-identical
 * for every student and every turn so the prompt cache keeps hitting. Everything that changes per turn
 * (topic, mode, length) goes in the turn directive instead. Keep the whole thing under about 90K tokens:
 * Haiku 5.5 charges five times as much for prompts over 100K.
 */
export function buildSystemPrompt(src: PromptSources): string {
  const parts = [stripComments(src.persona).trim(), "\n\n# The syllabus\n\n", stripComments(src.syllabus).trim()];
  const packs = src.packs.filter(([, md]) => stripComments(md).trim());
  if (packs.length) {
    parts.push(
      "\n\n# Knowledge packs\n\nThese notes were prepared for the school's RS department. Prefer them to your own memory. " +
        "A note marked REVIEW is a detail still to be confirmed: present it cautiously (e.g. \"check the latest figure with your teacher\"). " +
        "When they give a source (a Bible reference, a Catechism paragraph, a Church document), you may cite it. " +
        "Never invent a reference or a quotation that is not here and that you are not sure of.\n",
    );
    for (const [title, md] of packs) parts.push(`\n## ${title}\n\n${stripComments(md).trim()}\n`);
  }
  return parts.join("") + "\n";
}

const LENGTH_TEXT: Record<ReplyLength, string> = {
  short: "short: one to three sentences",
  normal: "normal: three to six sentences",
  long: "long: up to about twelve sentences, for a full explanation",
};

export interface TurnInfo {
  mode: ModeId;
  /** a topic id from syllabus.ts, or "" when the student has not chosen one */
  topic: string;
  length: ReplyLength;
  /** false when the answer is shown as text only (no voice): light formatting such as short lists is allowed */
  spoken: boolean;
}

/** Per-turn instructions, sent as a mid-conversation system message after the student's turn. */
export function buildDirective(t: TurnInfo): string {
  const mode = MODES.find((m) => m.id === t.mode) ?? MODES[0];
  const topic = t.topic ? topicById(t.topic) : undefined;
  const lines = [
    "[Turn instructions]",
    `Mode: ${mode.instruction}`,
    topic
      ? `Topic chosen by the student: ${topicLabel(topic)}. Stay close to it, but answer a question on another syllabus topic if that is what they asked.`
      : "Topic: none chosen. Work out the topic from the question; if it is unclear, ask which part of the syllabus they mean.",
    `Reply length: ${LENGTH_TEXT[t.length]}.`,
    t.spoken
      ? "Output: your words are spoken aloud and shown as subtitles. Plain sentences only: no lists, headings, bullet points, bold or emojis. Say references in words a listener can follow, for example \"the Catechism, paragraph 2258\"."
      : "Output: your words are shown as text only. You may use a short list when it really helps, but no headings or tables.",
    "Begin your reply with the reply tag.",
  ];
  return lines.join("\n");
}

/** What the user turn says. */
export function userTurnText(input: string): string {
  return input.trim();
}
