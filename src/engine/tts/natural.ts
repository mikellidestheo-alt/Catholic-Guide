/**
 * "Hesitations": now and then a thinking word at the start of a sentence ("Well,", "Hmmm,", "Now,") and,
 * rarely, an "um" at a comma in a long sentence. Off by default. Only the spoken audio changes: the
 * conversation and the subtitles keep the words exactly as written. The same sentence is always treated
 * the same way.
 *
 * Everything lives in this file and the Settings choice "Hesitations"; to remove the feature, delete this
 * file and its call site in tts/index.ts, and the Settings option in index.html/main.ts.
 */

/** "full" = hesitations on (older saved settings may still say "breaths", which now means off) */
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

const OPENERS_FIRST = ["Well, ", "Hmmm, ", "Hmm, ", "Ah, ", "Well now, ", "Now, ", "Hmmm, well, "];
const OPENERS_LATER = ["Now, ", "So, ", "Well, ", "Hmmm, "];
// sentences that already open with a connective are left alone
const HAS_OPENER = /^(well|now|so|hmm+|ah|oh|yes|no|and|but|first|second|third|finally|also|however|then|indeed|of course)\b/i;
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
