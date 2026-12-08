import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseHead, parseReply, parseTagBody, stripTags, looksLikeSafeguardConcern } from "../src/shared/tags.ts";
import { SentenceSplitter, splitSentences } from "../src/shared/sentences.ts";
import { applyPronunciations } from "../src/shared/pronounce.ts";
import { correctNames, levenshtein } from "../src/shared/names.ts";
import { parseFallbacks, parseSetPieces, fillPlaceholders } from "../src/shared/parse.ts";
import { buildDirective, buildSystemPrompt, type TurnInfo } from "../src/shared/prompt.ts";
import { TOPICS, SECTIONS, topicById } from "../src/shared/syllabus.ts";

const read = (p: string) => readFileSync(new URL("../" + p, import.meta.url), "utf8");

test("tag: full tag parsed and removed", () => {
  const r = parseReply("[[mood:warm gaze:student]] Good question.");
  assert.equal(r.tag.mood, "warm");
  assert.equal(r.tag.gaze, "student");
  assert.equal(r.text, "Good question.");
});
test("tag: all three flags", () => {
  assert.deepEqual(parseTagBody("mood:warm gaze:student flag:offtopic flag:cheating flag:rude").flags, ["offtopic", "cheating", "rude"]);
  assert.deepEqual(parseTagBody("mood:warm flag:nonsense").flags, []);
});
test("tag: streaming waits until the tag is complete", () => {
  assert.equal(parseHead("[[mo").resolved, false);
  assert.equal(parseHead("[[mood:concerned gaze:stu").resolved, false);
  const h = parseHead("[[mood:concerned gaze:student flag:rude]] You");
  assert.equal(h.resolved, true);
  assert.deepEqual(h.tag.flags, ["rude"]);
  assert.equal(h.rest, "You");
});
test("tag: missing tag falls back, text intact", () => {
  const h = parseHead("Well, Meletus, tell me.");
  assert.equal(h.resolved, true);
  assert.equal(h.hadTag, false);
  assert.equal(h.rest, "Well, Meletus, tell me.");
});
test("tag: safeguard and invalid values", () => {
  assert.equal(parseTagBody("safeguard").safeguard, true);
  assert.equal(parseHead("[[safeguard]]").tag.safeguard, true);
  const t = parseTagBody("mood:angry gaze:ceiling");
  assert.equal(t.mood, "neutral");
});
test("tag: stray tags never reach the voice", () => {
  assert.equal(stripTags("Hello [[mood:warm]] there"), "Hello there");
});
test("safeguard keyword net: first-person risk", () => {
  assert.ok(looksLikeSafeguardConcern("someone at home has been hitting me"));
  assert.ok(looksLikeSafeguardConcern("I think I want to die"));
  assert.ok(looksLikeSafeguardConcern("I'm being bullied at school"));
  assert.ok(looksLikeSafeguardConcern("i have been self harming"));
  assert.ok(looksLikeSafeguardConcern("I think I'm pregnant"));
  assert.ok(looksLikeSafeguardConcern("my mum's boyfriend gets angry and hits us when he's drunk"));
  assert.ok(looksLikeSafeguardConcern("I feel like nobody would care if I wasn't here"));
});
test("safeguard keyword net: syllabus questions on hard topics do not fire", () => {
  for (const q of [
    "What does the Church teach about suicide?",
    "Why do Catholics oppose euthanasia and assisted suicide?",
    "Explain Catholic teaching on abortion",
    "What are the types of bullying?",
    "How should Christians respond to cyberbullying?",
    "Is self-harm a sin according to Catholics?",
    "What does the Bible say about violence?",
  ]) assert.ok(!looksLikeSafeguardConcern(q), q);
});

test("sentences: basic splitting and abbreviations", () => {
  const out = splitSentences("Mr. Meletus, you are wrong. Is that so? It is 3.5 times worse! Yes.");
  assert.deepEqual(out, ["Mr. Meletus, you are wrong.", "Is that so?", "It is 3.5 times worse!", "Yes."]);
});
test("sentences: streaming emits only complete sentences", () => {
  const sp = new SentenceSplitter({ firstChunkMax: 0, minLen: 5 });
  const got: string[] = [];
  for (const ch of ["Tell me, Mele", "tus. Who impro", "ves them? A", "ll of us."]) got.push(...sp.push(ch));
  got.push(...sp.flush());
  assert.deepEqual(got, ["Tell me, Meletus.", "Who improves them?", "All of us."]);
});
test("sentences: long first sentence is cut at a clause", () => {
  const sp = new SentenceSplitter({ firstChunkMax: 80, minLen: 5 });
  const long = "Men of Athens, I am told that you have heard many things about me from my accusers, and that you believe them";
  const out = sp.push(long + " ");
  assert.ok(out.length >= 1 && out[0].endsWith(","), JSON.stringify(out));
});

test("pronunciations apply case-insensitively with possessives", () => {
  const map = { Aquinas: "Akwynas", Magisterium: "Majisteereeum" };
  assert.equal(applyPronunciations("Aquinas and the Magisterium's teaching.", map), "Akwynas and the Majisteereeum's teaching.");
  assert.equal(applyPronunciations("aquinas", map), "Akwynas");
});

const nameCfg = JSON.parse(read("content/name-corrections.json"));
test("names: exact variants incl. multi-word", () => {
  assert.equal(correctNames("what did a queen us say about the first cause", nameCfg), "what did Aquinas say about the first cause");
  assert.equal(correctNames("explain trans substantiation", nameCfg), "explain transubstantiation");
  assert.equal(correctNames("what is laudato see about", nameCfg), "what is Laudato Si' about");
});
test("names: fuzzy fixes near-misses but protects real words", () => {
  assert.equal(correctNames("what is the magisterim", nameCfg), "what is the Magisterium");
  assert.equal(correctNames("is a humanist a pilgrim", nameCfg), "is a humanist a pilgrim");
  assert.equal(correctNames("the magistrate gave a sentence", nameCfg), "the magistrate gave a sentence");
});
test("levenshtein", () => {
  assert.equal(levenshtein("kitten", "sitting", 5), 3);
});

test("content files parse", () => {
  const sp = parseSetPieces(read("content/setpieces.md"));
  for (const id of ["greeting", "help", "refused"]) assert.ok(sp.find((s) => s.id === id), id);
  assert.ok(sp.every((s) => s.paragraphs.length > 0 && s.label));
  const fb = parseFallbacks(read("content/fallback-lines.md"));
  assert.ok(fb.find((g) => g.id === "holding")!.lines.length >= 2);
  assert.ok(fb.find((g) => g.id === "not-caught")!.lines.length >= 1);
  assert.equal(fillPlaceholders("Hello, {name}.", { name: "Ann" }), "Hello, Ann.");
  const settings = JSON.parse(read("content/settings.json"));
  assert.equal(settings.model, "claude-haiku-5-5");
  assert.ok(settings.characterName);
  assert.ok(settings.safeguarding.contacts.length >= 2);
});

test("syllabus: every topic of both papers, in the spec's numbering", () => {
  assert.equal(SECTIONS.length, 7);
  assert.equal(TOPICS.filter((t) => t.paper === 1).length, 26);
  assert.equal(TOPICS.filter((t) => t.paper === 2).length, 6);
  assert.equal(new Set(TOPICS.map((t) => t.id)).size, TOPICS.length);
  assert.equal(topicById("u1s2-2.3")?.title, "Sanctity of Life, Abortion and Euthanasia");
  const md = read("content/syllabus.md");
  for (const t of TOPICS) assert.ok(md.includes(`**${t.code} ${t.title}.**`), `${t.code} ${t.title} missing from syllabus.md`);
});

const packs: Array<[string, string]> = [["Pack A", "<!-- empty: guidance only -->"], ["Pack B", "<!-- c -->\nThe Church teaches X."]];
const src = { persona: read("content/persona.md"), syllabus: read("content/syllabus.md"), packs };
test("prompt: system prompt is stable, comment-free and skips empty packs", () => {
  const p = buildSystemPrompt(src);
  assert.equal(p, buildSystemPrompt(src));
  assert.ok(!p.includes("<!--"));
  assert.ok(p.includes("## Pack B") && p.includes("The Church teaches X."));
  assert.ok(!p.includes("## Pack A"));
  assert.ok(!buildSystemPrompt({ ...src, packs: [] }).includes("# Knowledge packs"));
  assert.match(p, /\[\[safeguard\]\]/);
  assert.match(p, /mood:MOOD gaze:GAZE/);
});
const PACK_FILES = ["u1s1-universe-creation-humans", "u1s2-life-and-death", "u1s3-peace-and-conflict", "u1s4-rights-equality-justice",
  "u2s1-origins-and-community", "u2s2-celebration-and-pilgrimage", "u2s3-worship-and-practice", "exam"];
test("prompt: with every real pack, stays well inside the 100K-token price step (rough 4 chars per token)", () => {
  const real = PACK_FILES.map((f): [string, string] => [f, read(`content/packs/${f}.md`)]);
  for (const [f, md] of real) assert.ok(md.replace(/<!--[\s\S]*?-->/g, "").trim().length > 2000, `pack ${f} is empty`);
  const p = buildSystemPrompt({ ...src, packs: real });
  assert.ok(p.length / 4 < 90_000, `about ${Math.round(p.length / 4)} tokens`);
});

test("directive reflects mode, topic, length and output", () => {
  const base: TurnInfo = { mode: "quiz", topic: "u1s2-2.3", length: "short", spoken: true };
  const d = buildDirective(base);
  assert.match(d, /^Mode: Quiz/m);
  assert.match(d, /2\.3 Sanctity of Life, Abortion and Euthanasia/);
  assert.match(d, /Paper 1/);
  assert.match(d, /one to three sentences/);
  assert.match(d, /no lists/);
  const t = buildDirective({ ...base, mode: "explain", topic: "", length: "long", spoken: false });
  assert.match(t, /^Mode: Explain/m);
  assert.match(t, /none chosen/);
  assert.match(t, /short list/);
  assert.match(buildDirective({ ...base, mode: "exam" }), /never write a full answer/i);
  assert.match(buildDirective({ ...base, topic: "nonsense" }), /none chosen/);
});

test("pronunciations: the shared list is for Phonon; Kokoro reads words as written", () => {
  const pron = JSON.parse(readFileSync("content/pronunciations.json", "utf8")) as { words: Record<string, string>; kokoro?: Record<string, string> };
  assert.equal(applyPronunciations("Aquinas argued.", pron.kokoro ?? {}), "Aquinas argued.");
  assert.equal(applyPronunciations("Aquinas argued.", pron.words), "Akwynas argued.");
});
