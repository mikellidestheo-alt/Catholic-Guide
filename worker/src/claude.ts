/**
 * Builds the Anthropic Messages request for one turn of the Catholic Guide.
 *
 * Pure function, no I/O: shared by the Cloudflare Worker, the local dev proxy
 * and the evaluation runner, so all three send byte-identical requests.
 *
 * Caching layout (see DECISIONS.md D14, D16):
 *   system   = persona + syllabus + knowledge packs, one block, explicit 1-hour cache breakpoint
 *   messages = append-only conversation; per-turn directives arrive as
 *              mid-conversation `system` messages after each user turn
 *   top-level automatic cache_control (5 min) covers the growing tail
 */
import type {
  BetaMessageParam,
  MessageCreateParamsStreaming as CreateParams,
} from "@anthropic-ai/sdk/resources/beta/messages/messages";

/** Haiku 5.5 only: cheap, fast, and the model the content was tested on. Add others here deliberately. */
export const ALLOWED_MODELS = ["claude-haiku-5-5"] as const;
export type AllowedModel = (typeof ALLOWED_MODELS)[number];

export type Effort = "low" | "medium" | "high";
export type ThinkingMode = "off" | "adaptive";

export interface ChatTurn {
  role: "user" | "assistant" | "system";
  content: string;
}

/** What the browser sends to POST /chat. */
export interface ChatRequest {
  model: string;
  /** The full, static system prompt (persona + syllabus + knowledge packs). Byte-identical for everyone. */
  system: string;
  /** Conversation so far, ending with the new user turn and (optionally) its directive system turn. */
  messages: ChatTurn[];
  maxTokens: number;
  effort?: Effort;
  thinking?: ThinkingMode;
  /** Pre-warm the prompt cache: max_tokens 0, non-streaming, nothing generated. */
  warm?: boolean;
}

export interface Limits {
  maxTokensCap: number;
  maxSystemChars: number;
  maxMessages: number;
  maxMessageChars: number;
}

export const DEFAULT_LIMITS: Limits = {
  maxTokensCap: 1000,
  maxSystemChars: 400_000,
  maxMessages: 400,
  maxMessageChars: 12_000,
};

export class ValidationError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

function isAllowedModel(m: string): m is AllowedModel {
  return (ALLOWED_MODELS as readonly string[]).includes(m);
}

/** Validates an untrusted request body. Throws ValidationError. */
export function validateChatRequest(body: unknown, limits: Limits = DEFAULT_LIMITS): ChatRequest {
  if (!body || typeof body !== "object") throw new ValidationError("bad_body", "Body must be a JSON object.");
  const b = body as Record<string, unknown>;

  if (typeof b.model !== "string" || !isAllowedModel(b.model)) {
    throw new ValidationError("model_not_allowed", `Model must be one of ${ALLOWED_MODELS.join(", ")}.`);
  }
  if (typeof b.system !== "string" || b.system.length === 0) {
    throw new ValidationError("bad_system", "system must be a non-empty string.");
  }
  if (b.system.length > limits.maxSystemChars) {
    throw new ValidationError("system_too_long", "System prompt is too long.");
  }
  if (!Array.isArray(b.messages) || b.messages.length === 0) {
    throw new ValidationError("bad_messages", "messages must be a non-empty array.");
  }
  if (b.messages.length > limits.maxMessages) {
    throw new ValidationError("too_many_messages", "Conversation is too long; start a new session.");
  }
  const messages: ChatTurn[] = b.messages.map((m, i) => {
    if (!m || typeof m !== "object") throw new ValidationError("bad_message", `messages[${i}] is not an object.`);
    const { role, content } = m as Record<string, unknown>;
    if (role !== "user" && role !== "assistant" && role !== "system") {
      throw new ValidationError("bad_role", `messages[${i}].role is invalid.`);
    }
    if (typeof content !== "string") throw new ValidationError("bad_content", `messages[${i}].content must be text.`);
    if (content.length > limits.maxMessageChars) {
      throw new ValidationError("message_too_long", `messages[${i}] is too long.`);
    }
    return { role, content };
  });
  if (messages[0].role !== "user") {
    throw new ValidationError("bad_order", "The conversation must start with a user turn.");
  }

  const warm = b.warm === true;
  const rawMax = typeof b.maxTokens === "number" && Number.isFinite(b.maxTokens) ? Math.floor(b.maxTokens) : 500;
  const maxTokens = warm ? 0 : Math.max(16, Math.min(rawMax, limits.maxTokensCap));

  const effort: Effort = b.effort === "medium" || b.effort === "high" ? b.effort : "low";
  const thinking: ThinkingMode = b.thinking === "adaptive" ? "adaptive" : "off";

  return { model: b.model, system: b.system, messages, maxTokens, effort, thinking, warm };
}

/**
 * The Anthropic API rejects empty text content. An empty transcript (silence)
 * is replaced by a visible marker so the guide can ask the student to try again.
 */
function nonEmpty(text: string): string {
  return text.trim().length > 0 ? text : "(no words were heard)";
}

/**
 * Turns a validated ChatRequest into Anthropic beta Messages params.
 *
 * Haiku 5.5: thinking "off" -> {type: "disabled"} (valid at effort high or below); "adaptive" passes through.
 * No temperature/top_p/top_k: current models reject non-default sampling.
 * No server-side refusal fallback: Haiku 5.5 does not support it; a refusal is shown as a polite line.
 */
export function buildParams(req: ChatRequest): CreateParams {
  const messages: BetaMessageParam[] = req.messages.map((m) => ({
    role: m.role,
    content: nonEmpty(m.content),
  })) as BetaMessageParam[];

  return {
    model: req.model,
    max_tokens: req.maxTokens,
    stream: true,
    system: [
      {
        type: "text",
        text: req.system,
        cache_control: { type: "ephemeral", ttl: "1h" },
      },
    ],
    messages,
    // Automatic caching of the growing conversation tail (5-minute TTL).
    cache_control: { type: "ephemeral" },
    output_config: { effort: req.effort ?? "low" },
    thinking: req.thinking === "adaptive" ? { type: "adaptive" } : { type: "disabled" },
  };
}
