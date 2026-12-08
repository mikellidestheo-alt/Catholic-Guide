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
    assert.equal(h.replace(/^(Hmmm, well|Well now|Well|Hmmm|Hmm|Ah|Now|So), /, "").replace(", um, ", ", ").toLowerCase(), s.toLowerCase());
  }
  assert.ok(changed > 5 && changed < 120, `changed ${changed}`);
});
