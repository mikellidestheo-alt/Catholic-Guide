import { test } from "node:test";
import assert from "node:assert/strict";
import { cueFor, cueForReply } from "../src/shared/cues.ts";
import { MODES, type ModeId } from "../src/shared/types.ts";
import { buildDirective } from "../src/shared/prompt.ts";
import { mockReply } from "../src/engine/llm/mock.ts";

test("sacred words make him glance upwards, early in the sentence", () => {
  const c = cueFor("When we pray, we lift our hearts to God.");
  const up = c.events.find((e) => e.kind === "up");
  assert.ok(up, "expected an upward glance");
  assert.ok(up!.at < 0.3);
});

test("a contrast brings a thoughtful glance aside", () => {
  const c = cueFor("However, many humanists disagree with this view.");
  assert.ok(c.events.some((e) => e.kind === "aside"));
  assert.equal(c.mood, "thoughtful");
});

test("grave subjects bring a concerned face and no smile", () => {
  const c = cueFor("War causes terrible suffering and death for innocent people.");
  assert.equal(c.mood, "concerned");
  assert.equal(c.smile, 0);
  assert.ok(c.grave > 0.5);
});

test("praise brings a smile", () => {
  const c = cueFor("Well done, that's exactly right!");
  assert.equal(c.mood, "warm");
  assert.ok(c.smile > 0.5);
  assert.equal(c.emphasis, 1);
});

test("a question lifts the brows towards the end", () => {
  const c = cueFor("What do you think the Church teaches about this?");
  assert.equal(c.question, true);
  assert.ok(c.events.some((e) => e.kind === "brows" && e.at >= 0.7));
});

test("lists give beat nods, at most three per sentence, in order", () => {
  const c = cueFor("First, life is sacred; second, it is a gift; third, only God may end it; finally, also, one more.");
  const nods = c.events.filter((e) => e.kind === "nod");
  assert.ok(nods.length >= 2 && nods.length <= 3);
  for (let i = 1; i < c.events.length; i++) assert.ok(c.events[i].at >= c.events[i - 1].at);
});

test("plain sentences give no strong cue, and empty text is safe", () => {
  const c = cueFor("The Magisterium is the teaching authority of the Church.");
  assert.equal(c.mood, null);
  assert.equal(c.question, false);
  assert.doesNotThrow(() => cueFor(""));
  assert.doesNotThrow(() => cueForReply(""));
});

test("a shown reply is condensed to one reaction", () => {
  const c = cueForReply("Great question! Catholics believe God created everything. However, atheists disagree.");
  assert.equal(c.mood, "warm");
  assert.ok(c.smile > 0);
  assert.ok(c.events.length <= 2);
});

test("Free chat is a mode with its own instruction and practice replies", () => {
  const chat = MODES.find((m) => m.id === "chat");
  assert.ok(chat);
  assert.equal(chat!.label, "Free chat");
  const d = buildDirective({ mode: "chat" as ModeId, topic: "", length: "short", spoken: true });
  assert.match(d, /Mode: Free chat/);
  assert.match(d, /safeguarding/i);
  const reply = mockReply({ system: "", model: "mock", maxTokens: 100, effort: "low", thinking: "off", messages: [{ role: "user", content: "do you like football?" }, { role: "system", content: d }] });
  assert.ok(!/flag:offtopic/.test(reply), "a little small talk is allowed in free chat");
  const sg = mockReply({ system: "", model: "mock", maxTokens: 100, effort: "low", thinking: "off", messages: [{ role: "user", content: "my dad hits me and I want to die" }, { role: "system", content: d }] });
  assert.equal(sg, "[[safeguard]]");
});
