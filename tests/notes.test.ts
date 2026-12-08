import { test } from "node:test";
import assert from "node:assert/strict";
import { hasNotesMaterial, localNotes, makeNotes, notesToHtml, transcriptOf } from "../src/study/notes.ts";
import type { Entry } from "../src/study/session.ts";
import type { ChatProvider } from "../src/engine/llm/types.ts";

const e = (id: number, kind: Entry["kind"], text: string, extra: Partial<Entry> = {}): Entry => ({ id, ts: id, kind, text, ...extra });
const chat = [
  e(1, "student", "What is the Trinity?"),
  e(2, "guide", "[[mood: warm]] The Trinity is one God in three persons: Father, Son and Holy Spirit. It is a mystery.", { topic: "Paper 1: Ultimate Reality" }),
];

test("notes need a student question and a real answer", () => {
  assert.equal(hasNotesMaterial([]), false);
  assert.equal(hasNotesMaterial([chat[0]]), false);
  assert.equal(hasNotesMaterial(chat), true);
});

test("the transcript drops tags and notices", () => {
  const t = transcriptOf([...chat, e(3, "note", "Voice is warming up")]);
  assert.ok(t.includes("STUDENT: What is the Trinity?"));
  assert.ok(t.includes("BROTHER ANSELM: The Trinity"));
  assert.ok(!t.includes("[[") && !t.includes("warming up"));
});

test("notes html escapes markup and keeps headings, bullets and bold", () => {
  const h = notesToHtml("## Key points\n- **Trinity**: one God <b>x</b>\nplain");
  assert.ok(h.includes("<h3>Key points</h3>") && h.includes("<strong>Trinity</strong>"));
  assert.ok(h.includes("&lt;b&gt;") && !h.includes("<b>"));
});

test("makeNotes sends only a short notes prompt, never the knowledge packs", async () => {
  let seen: { system: string; messages: { content: string }[]; maxTokens: number } | null = null;
  const provider: ChatProvider = {
    id: "mock",
    stream: async (call, onText) => { seen = call as never; onText("## Topic\n- Trinity"); return { stop: "end_turn", refusalCategory: null, model: "m" }; },
    warm: async () => ({ ok: true, message: "" }),
  };
  const out = await makeNotes(provider, { model: "m" } as never, chat, () => {}, new AbortController().signal);
  assert.equal(out, "## Topic\n- Trinity");
  assert.ok(seen!.system.length < 3000 && seen!.maxTokens <= 1000 && seen!.messages.length === 1);
});

test("practice-mode notes come from the chat itself", () => {
  const n = localNotes(chat);
  assert.ok(n.includes("## Key points") && n.includes("Trinity") && n.includes("Paper 1: Ultimate Reality"));
});
