import { test } from "node:test";
import assert from "node:assert/strict";
import { hesitate, withBreath } from "../src/engine/tts/natural.ts";

const long = "The Catholic Church teaches that life is sacred from conception, because every person is made in the image of God.";

test("off by default: nothing changes", () => {
  assert.equal(hesitate(long, "off", true), long);
  assert.equal(hesitate(long, "breaths", true), long);
  const pcm = new Float32Array(1000).fill(0.5);
  const r = withBreath(pcm, 16000, long, "off", true);
  assert.equal(r.pcm, pcm); assert.equal(r.lead, 0);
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
    assert.equal(h.replace(/^(Well now|Well|Hmm|Ah|Now|So), /, "").replace(", um, ", ", ").toLowerCase(), s.toLowerCase());
  }
  assert.ok(changed > 5 && changed < 120, `changed ${changed}`);
});

test("a breath is quiet, comes first, and moves the speech later by the reported lead", () => {
  const sr = 16000, pcm = new Float32Array(sr).fill(0).map((_, i) => 0.6 * Math.sin(i / 5));
  const r = withBreath(pcm, sr, long, "breaths", true);
  assert.ok(r.lead > 0.3 && r.lead < 0.8, `lead ${r.lead}`);
  const n = Math.round(r.lead * sr);
  assert.equal(r.pcm.length, pcm.length + n);
  let bp = 0; for (let i = 0; i < n; i++) bp = Math.max(bp, Math.abs(r.pcm[i]));
  assert.ok(bp > 0.01 && bp < 0.1, `breath peak ${bp}`);
  assert.equal(r.pcm[n + 10], pcm[10]);
});
