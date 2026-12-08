/**
 * "Hesitations": now and then a thinking word or a short transitional at the start of a sentence ("Well,",
 * "Hmmm,", "Now,", "You see,"), and rarely an "Um," at the very start of a reply (never mid-sentence). Off by default. Only the spoken audio changes: the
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

// The opening of a reply: a thinking word, a short transitional, or (rarely) an "Um,".
const OPENERS_FIRST = ["Well, ", "Hmmm, ", "Hmm, ", "Ah, ", "Well now, ", "Now, ", "Hmmm, well, ", "Right, ", "Now then, "];
// Later sentences: short, neutral transitionals only, which never change what the sentence means. One or two
// words each, and rare, so they add almost nothing to the time the voice takes to make each sentence.
const OPENERS_LATER = ["Now, ", "So, ", "Well, ", "Hmmm, ", "You see, ", "Right, "];
const UM_CHANCE = 0.08; // of the first sentence of a reply only
// sentences that already open with a connective are left alone
const HAS_OPENER = /^(well|now|so|hmm+|ah|oh|um|right|yes|no|and|but|first|second|third|finally|also|however|then|indeed|of course|you see)\b/i;
const COMMON_FIRST = /^(The|This|That|These|Those|It|It's|There|There's|We|You|A|An|In|On|For|When|If|Some|Many|Most|One|Let's|Let|What|Why|How|Here|Think|Remember)\b/;

/** The words to say: the written sentence, now and then with a thinking word or transitional in front. */
export function hesitate(text: string, level: NaturalLevel, first: boolean): string {
  if (level !== "full") return text;
  const t = text.trim();
  if (t.length < 20 || HAS_OPENER.test(t)) return text;
  const r = rng(hash(t));
  const rest = COMMON_FIRST.test(t) ? t[0].toLowerCase() + t.slice(1) : t;
  if (first) {
    const x = r();
    if (x < UM_CHANCE) return "Um, " + rest;
    if (x < 0.35) return OPENERS_FIRST[Math.floor(r() * OPENERS_FIRST.length)] + rest;
    return t;
  }
  if (t.length < 40) return t;
  if (r() < (t.length > 80 ? 0.13 : 0.08)) return OPENERS_LATER[Math.floor(r() * OPENERS_LATER.length)] + rest;
  return t;
}
