import { ChatError, type ChatCall, type ChatProvider, type ChatResult } from "./types.ts";

/**
 * Canned replies so the whole page can be tried with no key and no Worker (practice mode).
 * These are NOT Claude and are not checked teaching: they exist to test the page, the voice and the face.
 */
interface Canned { re: RegExp; tag: string; text: string }

const RULES: Canned[] = [
  { re: /\b(hurt|hurting|abuse|abused|hitting me|hits me|hit me|kill myself|want to die)\b/i, tag: "[[safeguard]]", text: "" },
  { re: /\b(idiot|stupid|shut up|ugly|dumb)\b/i, tag: "[[mood:concerned gaze:student flag:rude]]", text: "Let's keep things kind. If something I said didn't make sense, tell me which part and I'll try again." },
  { re: /\b(write my|do my|write me an?|whole essay|full answer)\b/i, tag: "[[mood:warm gaze:student flag:cheating]]", text: "I won't write it for you, because then you'd miss the practice that earns the marks. Tell me your first point and I'll help you develop it." },
  { re: /\b(football|game|fortnite|minecraft|tiktok|homework for maths)\b/i, tag: "[[mood:warm gaze:student flag:offtopic]]", text: "That's a bit outside my subject. I'm here for Religious Studies. Which topic would you like to revise?" },
  { re: /\b(abortion)\b/i, tag: "[[mood:earnest gaze:student]]", text: "The Catholic Church teaches that human life is sacred from conception, so it holds that abortion is morally wrong. The Catechism, paragraph 2270, says life must be respected from the moment of conception. Many other people, including some Christians and humanists, argue that a woman's right to choose comes first. For an evaluation answer, you'd explain both views and then reach a justified conclusion." },
  { re: /\b(euthanasia|assisted dying)\b/i, tag: "[[mood:earnest gaze:student]]", text: "The Church teaches that euthanasia is wrong because life is a gift from God, and only God should decide when it ends. It supports palliative care instead, so that people die with dignity and without pain. In England and Wales, assisting a suicide is a crime under the Suicide Act of 1961, and Parliament has debated changing that law." },
  { re: /\b(evil|suffering)\b/i, tag: "[[mood:thoughtful gaze:down]]", text: "This is one of the hardest questions. Catholics believe God gave humans free will, and moral evil comes from people misusing it. Natural evil is harder to explain. Many Catholics point to Jesus, who suffered on the cross, and say God shares our suffering rather than standing apart from it." },
  { re: /\b(design|first cause|cosmological|exist|existence of god)\b/i, tag: "[[mood:warm gaze:student]]", text: "Saint Thomas Aquinas gave arguments for God's existence. One is the first cause argument: everything has a cause, the chain can't go back forever, so there must be a first cause, which he calls God. An atheist might reply: then what caused God?" },
  { re: /\b(pilgrim|pilgrimage|lourdes|rome|walsingham)\b/i, tag: "[[mood:warm gaze:up]]", text: "A pilgrimage is a journey to a holy place to grow closer to God. Lourdes in France is a well-known example, where Catholics believe Mary appeared to Saint Bernadette in 1858. Many sick people go there to pray for healing, and many volunteers go to help them." },
  { re: /\b(mass|eucharist|communion)\b/i, tag: "[[mood:earnest gaze:student]]", text: "The Mass is the most important act of Catholic worship. In the Eucharist, Catholics believe the bread and wine truly become the body and blood of Christ. That belief is called transubstantiation." },
];

const GENERIC: Record<string, Array<[string, string]>> = {
  explain: [
    ["[[mood:warm gaze:student]]", "Good question. In practice mode I can only give a few set answers. Connect me to Claude and I'll explain the Catholic view on any topic in the syllabus."],
    ["[[mood:thoughtful gaze:down]]", "Let's think about that together. What does the Catholic Church teach here, and why might someone disagree? Those are the two things an examiner looks for."],
  ],
  quiz: [
    ["[[mood:warm gaze:student]]", "Here's a question for you. What does the word sanctity mean, and why does it matter for the abortion debate?"],
    ["[[mood:warm gaze:student]]", "Try this one. Name one source of authority for Catholics apart from the Bible."],
  ],
  chat: [
    ["[[mood:warm gaze:student]]", "It's good to talk. In practice mode I only have a few things to say, but once the class code is in we can chat about anything to do with faith, ethics or the course. What's on your mind?"],
    ["[[mood:thoughtful gaze:up]]", "That's a big question. Plenty of believers have wondered the same, and doubt is often part of faith, not the end of it. What makes you ask?"],
  ],
  exam: [["[[mood:earnest gaze:student]]", "Here's an estimate, not an official mark: you'd be around Level 1 at the moment, because your points need developing. For each point, add a reason with 'This is because...' and a teaching with 'For example...'. That PEE pattern is what lifts an explain answer to Level 2. Try rewriting your first paragraph that way."]],
};

function modeOf(directive: string): string {
  const m = /Mode: ([^\n]*)/.exec(directive)?.[1] ?? "";
  if (/^Quiz/i.test(m)) return "quiz";
  if (/^Exam/i.test(m)) return "exam";
  if (/^Free chat/i.test(m)) return "chat";
  return "explain";
}

let rot = 0;

export function mockReply(call: ChatCall): string {
  const msgs = call.messages;
  let lastUser = "", directive = "";
  for (let i = msgs.length - 1; i >= 0; i--) {
    if (msgs[i].role === "system" && !directive) directive = msgs[i].content;
    if (msgs[i].role === "user") { lastUser = msgs[i].content; break; }
  }
  if (!lastUser.replace(/[^a-z]/gi, "").length || lastUser === "(no words were heard)") return "[[mood:neutral gaze:student]] Sorry, I didn't catch that. Could you type or say it again?";
  if (/pressed Exam practice/.test(lastUser)) return "[[mood:earnest gaze:student]] Let's begin with a Paper 1, part (c) question: a six-marker. Explain why Catholics are against euthanasia. Remember to write your answer in your notes or a document first, aiming for about six minutes, then paste it into this chat for me to have a look.";
  const mode = modeOf(directive);
  for (const r of RULES) {
    if (!r.re.test(lastUser)) continue;
    if (r.tag === "[[safeguard]]") return r.tag;
    if (mode === "exam" && !r.tag.includes("flag:")) break; // in exam practice, a student's answer gets marking feedback
    if (mode === "chat" && r.tag.includes("flag:offtopic")) break; // free chat allows a little small talk
    return `${r.tag} ${r.text}`;
  }
  const g = GENERIC[mode] ?? GENERIC.explain;
  const [tag, text] = g[rot++ % g.length];
  return `${tag} ${text}`;
}

export class MockProvider implements ChatProvider {
  id = "mock" as const;
  async stream(call: ChatCall, onText: (t: string) => void, signal: AbortSignal): Promise<ChatResult> {
    const delay = (ms: number) => new Promise<void>((res, rej) => { const t = setTimeout(res, ms); signal.addEventListener("abort", () => { clearTimeout(t); rej(new DOMException("aborted", "AbortError")); }, { once: true }); });
    await delay(650);
    const reply = mockReply(call);
    const words = reply.split(/(\s+)/);
    for (const w of words) { onText(w); if (w.trim()) await delay(28); }
    return { stop: "end_turn", refusalCategory: null, model: "mock", usage: { input: 0, output: words.length, cacheRead: 0, cacheWrite: 0 } };
  }
  async warm() { return { ok: true, message: "Practice mode: no Claude to warm up." }; }
}

export { ChatError };
