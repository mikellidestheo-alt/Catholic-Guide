import persona from "../../content/persona.md?raw";
import syllabus from "../../content/syllabus.md?raw";
import pack1 from "../../content/packs/u1s1-universe-creation-humans.md?raw";
import pack2 from "../../content/packs/u1s2-life-and-death.md?raw";
import pack3 from "../../content/packs/u1s3-peace-and-conflict.md?raw";
import pack4 from "../../content/packs/u1s4-rights-equality-justice.md?raw";
import pack5 from "../../content/packs/u2s1-origins-and-community.md?raw";
import pack6 from "../../content/packs/u2s2-celebration-and-pilgrimage.md?raw";
import pack7 from "../../content/packs/u2s3-worship-and-practice.md?raw";
import examPack from "../../content/packs/exam.md?raw";
import setpiecesMd from "../../content/setpieces.md?raw";
import fallbackMd from "../../content/fallback-lines.md?raw";
import pronunciations from "../../content/pronunciations.json";
import nameCorrections from "../../content/name-corrections.json";
import settingsJson from "../../content/settings.json";
import { buildSystemPrompt } from "./prompt.ts";
import { parseFallbacks, parseSetPieces } from "./parse.ts";
import { SECTIONS } from "./syllabus.ts";
import type { NameCorrections } from "./names.ts";

/** The character's name, from content/settings.json, fills every {{name}} in the content files. */
export const characterName: string = (settingsJson as { characterName?: string }).characterName || "the guide";
const named = (md: string) => md.replace(/\{\{name\}\}/g, characterName);

const packTexts = [pack1, pack2, pack3, pack4, pack5, pack6, pack7];
export const packs: Array<[string, string]> = [
  ...SECTIONS.map((s, i): [string, string] => [`Paper ${s.paper}: ${s.title}`, packTexts[i]]),
  ["Exam technique and marking", examPack],
];

/** Everything editable under content/, parsed once at start-up. */
export const content = {
  systemPrompt: buildSystemPrompt({ persona: named(persona), syllabus, packs }),
  setpieces: parseSetPieces(named(setpiecesMd)),
  fallbacks: parseFallbacks(fallbackMd),
  pronunciations: (pronunciations as { words: Record<string, string> }).words,
  pronunciationsKokoro: ((pronunciations as { kokoro?: Record<string, string> }).kokoro ?? {}) as Record<string, string>,
  pronunciationsAzure: ((pronunciations as { azure?: Record<string, string> }).azure ?? {}) as Record<string, string>,
  names: nameCorrections as unknown as NameCorrections,
};
