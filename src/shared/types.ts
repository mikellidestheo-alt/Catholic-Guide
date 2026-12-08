export const MOODS = ["neutral", "warm", "earnest", "thoughtful", "surprised", "concerned"] as const;
export type Mood = (typeof MOODS)[number];

/** Where the guide looks. "student" is straight out of the screen at the person using the page. */
export const GAZES = ["student", "down", "up", "aside"] as const;
export type Gaze = (typeof GAZES)[number];

/** offtopic: not about RS; rude: insulting or improper; cheating: asked to write graded work for them. */
export const FLAGS = ["offtopic", "rude", "cheating"] as const;
export type Flag = (typeof FLAGS)[number];

export interface ReplyTag {
  mood: Mood;
  gaze: Gaze;
  flags: Flag[];
  safeguard: boolean;
}

/** How the guide helps on this turn. Chosen by the student with the mode switch. */
export const MODES = [
  { id: "explain", label: "Explain", instruction: "Explain. Answer the student's question clearly: Catholic teaching first, with its sources, then differing views where they matter." },
  { id: "quiz", label: "Quiz me", instruction: "Quiz. Test the student on the chosen topic. Ask one short question at a time. When they answer, say briefly what was right, correct what was wrong, then ask the next question." },
  { id: "exam", label: "Exam practice", instruction: "Exam practice. If the student has not yet answered a question, set ONE exam-style question on the chosen topic in the correct format with its marks. When they answer, estimate the mark or level using the exam pack, say what earned credit and how to reach the next level, and offer a short plan. Never write a full answer for them to copy." },
  { id: "chat", label: "Free chat", instruction: "Free chat. An open, relaxed conversation with Brother Anselm about faith, belief, life's big questions, ethics, the Church, his life as a friar, or the course. Keep replies short and conversational, like talking, not lecturing; ask the student what they think. Do not quiz them or set exam questions unless they ask. A little friendly small talk is fine; steer gently back if it drifts far from anything to do with religion, ethics or their studies. All the usual rules still apply: safeguarding, no personal advice, never write graded work, honest about what you do not know." },
] as const;
export type ModeId = (typeof MODES)[number]["id"];

export type ReplyLength = "short" | "normal" | "long";

export interface SetPiece {
  id: string;
  label: string;
  paragraphs: string[]; // each may begin with a [[mood gaze]] tag
}

export interface FallbackLine {
  group: string;
  tag?: string;
  text: string;
}

export interface FallbackGroup {
  id: string;
  label: string;
  lines: FallbackLine[];
}

export interface Settings {
  /** The character's name, shown on the page and used in the greeting. */
  characterName: string;
  workerUrl: string;
  /** false = practice mode (canned replies) even when a Worker address is set. */
  useClaude: boolean;
  model: string;
  modelOptions: string[];
  effort: "low" | "medium" | "high";
  thinking: "off" | "adaptive";
  replyLength: ReplyLength;
  maxTokens: Record<ReplyLength, number>;
  firstTokenTimeoutMs: number;
  speech: { provider: "webspeech" | "whisper"; lang: string };
  voice: {
    /** "none" = text only: no voice is loaded and the face does not speak. */
    provider: "phonon" | "kokoro" | "kokorohosted" | "piper" | "browser" | "elevenlabs" | "azure" | "none";
    /** "Deeper, older voice": 0 off, 0.35 light, 0.65 medium, 1 strong (applied after synthesis) */
    older: number;
    /** faint unsteadiness of pitch, 0 or 0.5 */
    tremor: number;
    /** hesitations in the spoken voice (tts/natural.ts): "full" (default, on) or "off"; set in content/settings.json */
    natural?: "off" | "breaths" | "full";
    phonon: { voice: string; speed: number; backend?: "auto" | "webgpu" | "cpu" };
    piper: { voiceId: string };
    kokoro: { voice: string; speed: number; dtype: "auto" | "q8" | "q4" | "fp32"; device?: "wasm" | "webgpu" };
    browser: { voiceNameContains: string[]; rate: number; pitch: number };
    azure: { voice: string; lang: string; speed: number };
    elevenlabs: { voiceId: string; modelId: string; stability: number; similarityBoost: number; speed: number };
  };
  /** "fast": a recent computer. "budget": a phone or older laptop; shorter answers, lighter voice. */
  performance: "fast" | "budget";
  subtitles: boolean;
  /** quiet background ambience (study/ambience.ts); on by default; the student can turn it off */
  ambience?: boolean;
  /** 2 once the student has chosen for themselves (see loadSettings) */
  ambienceV?: number;
  stage: { quality: string; dust: boolean; parallax: boolean; lampFlicker: number; vignette: number; backdropBlur: number };
  /** Shown on screen when a student says something that may be a safeguarding concern. */
  safeguarding: { message: string; contacts: Array<{ name: string; detail: string }> };
}

export interface ChatTurn {
  role: "user" | "assistant" | "system";
  content: string;
}
