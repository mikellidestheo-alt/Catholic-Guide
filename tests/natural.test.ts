import { test } from "node:test";
import assert from "node:assert/strict";
import { hesitate } from "../src/engine/tts/natural.ts";

const long = "The Catholic Church teaches that life is sacred from conception, because every person is made in the image of God.";

test("off by default: nothing changes", () => {
  assert.equal(hesitate(long, "off", true), long);
  assert.equal(hesitate(long, "breaths", true), long);
});

test("the same sentence is always treated the same way", () => {
  assert.equal(hesitate(long, "full", true), hesitate(long, "full", true));
});

test("hesitations only add words; the sentence itself is kept", () => {
  let changed = 0;
  for (let i = 0; i < 200; i++) {
    const s = `Sentence number ${i} explains, in some detail, what the Church teaches about this question today.`;
    const h = hesitate(s, "full", i % 3 === 0);
    if (h !== s) changed++;
    assert.equal(h.replace(/^(Hmmm, well|Well now|Now then|You see|Well|Hmmm|Hmm|Ah|Now|So|Right|Um), /, "").toLowerCase(), s.toLowerCase());
  }
  assert.ok(changed > 5 && changed < 120, `changed ${changed}`);
});

test("an \"um\" only ever opens the first sentence of a reply, and rarely", () => {
  let ums = 0;
  for (let i = 0; i < 400; i++) {
    const s = `Point ${i}: the Church teaches, as a rule, that this matters for everyone who believes.`;
    const later = hesitate(s, "full", false), first = hesitate(s, "full", true);
    assert.ok(!/\bum\b/i.test(later), later);
    assert.ok(!/.\bum\b/i.test(first), first);
    if (first.startsWith("Um, ")) ums++;
  }
  assert.ok(ums > 5 && ums < 70, `ums ${ums}`);
});
