import { test } from "node:test";
import assert from "node:assert/strict";
import { buildParams, validateChatRequest, ValidationError } from "../src/claude.ts";

const base = {
  model: "claude-haiku-5-5",
  system: "You are the Catholic Guide.",
  messages: [{ role: "user", content: "Hello" }],
  maxTokens: 500,
};

test("accepts a valid request and applies defaults", () => {
  const r = validateChatRequest(base);
  assert.equal(r.effort, "low");
  assert.equal(r.thinking, "off");
  assert.equal(r.maxTokens, 500);
  assert.equal(r.warm, false);
});

test("rejects models outside the allowlist", () => {
  assert.throws(() => validateChatRequest({ ...base, model: "claude-opus-4-1" }), ValidationError);
  assert.throws(() => validateChatRequest({ ...base, model: "claude-sonnet-5-5" }), ValidationError);
});

test("clamps max tokens to the cap", () => {
  assert.equal(validateChatRequest({ ...base, maxTokens: 99999 }).maxTokens, 1000);
  assert.equal(validateChatRequest({ ...base, maxTokens: 1 }).maxTokens, 16);
  assert.equal(validateChatRequest({ ...base, warm: true }).maxTokens, 0);
});

test("rejects conversations that start with the assistant or have bad roles", () => {
  assert.throws(() => validateChatRequest({ ...base, messages: [{ role: "assistant", content: "x" }] }), ValidationError);
  assert.throws(() => validateChatRequest({ ...base, messages: [{ role: "tool", content: "x" }] }), ValidationError);
});

test("Haiku 5.5: thinking disabled by default, adaptive on request, no fallbacks, low effort", () => {
  const p = buildParams(validateChatRequest(base));
  assert.deepEqual(p.thinking, { type: "disabled" });
  assert.deepEqual(p.output_config, { effort: "low" });
  assert.equal(p.fallbacks, undefined);
  assert.equal(p.betas, undefined);
  assert.equal((p as unknown as Record<string, unknown>).temperature, undefined);
  assert.deepEqual(buildParams(validateChatRequest({ ...base, thinking: "adaptive" })).thinking, { type: "adaptive" });
});

test("system prompt has a 1h cache breakpoint; tail uses automatic caching", () => {
  const p = buildParams(validateChatRequest(base));
  const sys = p.system as Array<{ cache_control?: { ttl?: string } }>;
  assert.equal(sys[0].cache_control?.ttl, "1h");
  assert.deepEqual(p.cache_control, { type: "ephemeral" });
});

test("empty user text is replaced so the API accepts it", () => {
  const p = buildParams(validateChatRequest({ ...base, messages: [{ role: "user", content: "  " }] }));
  assert.equal(p.messages[0].content, "(no words were heard)");
});

test("mid-conversation system directives pass through", () => {
  const p = buildParams(
    validateChatRequest({
      ...base,
      messages: [
        { role: "user", content: "Q" },
        { role: "system", content: "Mode: quiz." },
      ],
    }),
  );
  assert.equal(p.messages[1].role, "system");
});
