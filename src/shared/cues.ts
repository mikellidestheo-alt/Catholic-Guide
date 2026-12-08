import type { Mood } from "./types.ts";

/**
 * Face cues read from what Brother Anselm is saying, one sentence at a time. They add to the mood and
 * gaze that Claude chose for the reply ([[mood:… gaze:…]]); they never replace it. Cheap rules only: no
 * extra model call, no cost, and the same sentence always gives the same face.
 */
export type CueKind =
  | "up"       // a brief look upwards: God, prayer, heaven
  | "aside"    // a glance aside with one brow raised: "however", "on the other hand", other views
  | "nod"      // a small beat nod: list items, "yes", stressed words
  | "brows";   // brows lift: a question, surprise, "imagine"

export interface CueEvent {
  /** where in the sentence it happens, 0..1 (by characters, which tracks speech time closely enough) */
  at: number;
  kind: CueKind;
  strength: number;
}

export interface Cue {
  /** a mood suggested by the words, or null to keep the reply's own */
  mood: Mood | null;
  /** 0..1: a smile in the speaking mouth (praise, good news, a joke) */
  smile: number;
  /** 0..1: a serious mouth and drawn brows (suffering, death, war, injustice) */
  grave: number;
  /** a question: the brows rise towards the end */
  question: boolean;
  /** 0..1: an exclamation or strong emphasis, bigger nods */
  emphasis: number;
  events: CueEvent[];
}

const W = (words: string[]) => new RegExp(`\\b(?:${words.join("|")})\\b`, "gi");

const SACRED = W(["God", "God's", "Lord", "heaven", "pray", "prays", "prayer", "prayers", "praying", "Holy Spirit", "Spirit", "Trinity", "Father", "grace", "eternal life", "resurrection", "risen", "Christ", "Jesus", "Eucharist", "sacred", "holy"]);
const CONTRAST = W(["however", "but", "although", "on the other hand", "whereas", "instead", "disagree", "disagrees", "differ", "differs", "differently", "some Christians", "Baptists?", "Quakers?", "humanists?", "atheists?", "non-religious", "others argue", "critics", "consider", "perhaps", "might"]);
const GRAVE = W(["suffering", "suffer", "suffers", "death", "die", "dies", "dying", "died", "war", "wars", "killing", "killed", "kill", "murder", "abortion", "euthanasia", "evil", "sin", "grief", "grieving", "poverty", "injustice", "violence", "terror", "terrorism", "genocide", "Darfur", "abuse", "persecution", "crucified", "crucifixion", "cross", "hurt", "pain", "sad", "sorry"]);
const WARM = W(["well done", "good", "great", "excellent", "exactly", "brilliant", "lovely", "wonderful", "joy", "joyful", "celebrate", "celebration", "Christmas", "Easter", "love", "loves", "hope", "glad", "happy", "yes", "right", "correct", "spot on", "nicely", "perfect"]);
const BEAT = W(["first", "firstly", "second", "secondly", "third", "thirdly", "finally", "also", "one", "two", "three", "four", "five", "six", "point", "because"]);
const WONDER = W(["imagine", "remarkable", "amazing", "astonishing", "surprising", "think about", "picture", "wow"]);

function scan(text: string, re: RegExp, kind: CueKind, strength: number, out: CueEvent[], max = 3) {
  re.lastIndex = 0;
  const n = Math.max(text.length, 1);
  let m: RegExpExecArray | null, k = 0;
  while ((m = re.exec(text)) && k < max) {
    out.push({ at: Math.min(0.95, m.index / n), kind, strength });
    k++;
  }
  return k;
}

const count = (text: string, re: RegExp) => { re.lastIndex = 0; return (text.match(re) ?? []).length; };

/** Cues for one spoken (or shown) sentence. */
export function cueFor(sentence: string): Cue {
  const text = sentence.trim();
  const events: CueEvent[] = [];
  const sacred = scan(text, SACRED, "up", 0.8, events, 1);
  const contrast = scan(text, CONTRAST, "aside", 0.7, events, 1);
  scan(text, BEAT, "nod", 0.6, events, 3);
  scan(text, WONDER, "brows", 0.7, events, 1);
  const grave = count(text, GRAVE), warm = count(text, WARM);
  const question = /\?\s*["'”’)]*\s*$/.test(text);
  const bang = /!\s*["'”’)]*\s*$/.test(text);
  if (question) events.push({ at: 0.75, kind: "brows", strength: 0.6 });
  events.sort((a, b) => a.at - b.at);
  // Two looks too close together read as a twitch: keep the stronger.
  const kept: CueEvent[] = [];
  for (const e of events) {
    const prev = kept[kept.length - 1];
    if (prev && e.at - prev.at < 0.12 && e.kind !== "nod" && prev.kind !== "nod") {
      if (e.strength > prev.strength) kept[kept.length - 1] = e;
      continue;
    }
    kept.push(e);
  }
  let mood: Mood | null = null;
  if (grave >= 2 || (grave >= 1 && warm === 0 && !question)) mood = "concerned";
  else if (warm >= 1 && grave === 0) mood = "warm";
  else if (contrast && !sacred) mood = "thoughtful";
  else if (question && /^\s*(?:what|why|how|can|could|would|do|does|is|are|which)\b/i.test(text)) mood = null;
  return {
    mood,
    smile: grave ? 0 : Math.min(1, warm * 0.45 + (bang ? 0.2 : 0)),
    grave: Math.min(1, grave * 0.4),
    question,
    emphasis: bang ? 1 : /\b(?:very|really|must|never|always|vital|key|crucial|important)\b/i.test(text) ? 0.5 : 0,
    events: kept,
  };
}

/** A cue for a whole reply that was only shown, not spoken: its first few sentences, condensed. */
export function cueForReply(text: string): Cue {
  const sentences = text.split(/(?<=[.!?])\s+/).filter(Boolean).slice(0, 3);
  const cues = sentences.map(cueFor);
  if (!cues.length) return cueFor("");
  const first = cues[0];
  return {
    mood: cues.find((c) => c.mood)?.mood ?? null,
    smile: Math.max(...cues.map((c) => c.smile)),
    grave: Math.max(...cues.map((c) => c.grave)),
    question: cues.some((c) => c.question),
    emphasis: Math.max(...cues.map((c) => c.emphasis)),
    events: first.events.filter((e) => e.kind !== "nod").slice(0, 2),
  };
}
