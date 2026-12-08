# Catholic Guide

A talking-head revision companion for **Edexcel International GCSE Religious Studies (Modular), Issue 1 (2023)**. Students open it on their **iPads** (it also works on laptops and phones) and ask Brother Anselm, a friendly, fictional friar, about the **Catholic view** on any topic in:
- **Paper 1** (Unit 1: Beliefs and Values), 26 sub-topics;
- **Paper 2** (Unit 2: The Religious Community), 6 sub-topics.

The guide always gives differing views as well, because evaluation questions need them.

It is built on the engine of the Socrates talking head:
- a WebGL portrait with lip-sync;
- Claude **Haiku 5.5** through a Cloudflare Worker that keeps the key secret;
- the free in-browser **Phonon** voice, which needs no key.

## What students can do

- **Pick a topic** (optional), or just ask.
- **Explain:** clear answers with sources (Bible, Catechism, Church documents) and differing views.
- **Quiz me:** one question at a time, with feedback on each answer.
- **Exam practice:** Brother Anselm sets a real-style exam question (Paper 1 parts (a)-(d), Paper 2 parts (a)-(c)), then gives an estimated mark or level, says what earned credit and how to reach the next level, and plans with the department's PEE and D-J-C-D-J methods. He will not write the essay for the student.
- **Speak or type.** The voice can be turned off, or the page set to text only.

**Safety:** first-person disclosures (abuse, self-harm and the like) are caught in the browser and never sent to the AI. Both the browser and the AI can show a safeguarding panel with the school's contacts.

The conversation is kept only on the student's device. The Worker stores nothing.

## Status

| Part | State |
|---|---|
| Study page, voice, lip-sync, modes, safeguarding panel | Built and tested; tuned for iPad (portrait and landscape, keyboard, home-screen app, audio unlock) |
| Worker (class code, per-browser rate limit, Haiku only) | Built and tested; needs deploying (SETUP.md) |
| Persona, syllabus map, seven knowledge packs, exam pack | Written with the school's choices; needs RS review (search for REVIEW) |
| Portrait | **Placeholder** (Socrates bust): waiting for the art (ART-PROMPT.md) |
| Evaluation set | 104 items; mock run done; live run after the key is added (SETUP.md) |

## Documents

- **SETUP.md:** how to deploy, in a browser, with no terminal.
- **NEEDED.md:** what is done and what is still needed.
- **ART-PROMPT.md:** the master prompt for making the portrait images.
- **PLAN.md:** the full plan and its phases.

## For developers

```bash
npm install --ignore-scripts
```

```bash
npm run dev
```

The dev server opens in practice mode. To talk to the real model locally, start it with `ANTHROPIC_API_KEY=... npm run dev` instead.

```bash
npm test && npm run typecheck && npm run build
```

```bash
cd worker && npm install && npm test
```

```bash
npm run eval:mock
```

`npm run eval:mock` runs the evaluation with canned replies. `npm run eval` runs it against the real model and needs `ANTHROPIC_API_KEY`.

| Folder | What it holds |
|---|---|
| `src/study/` | The student page (UI, turn handling, local conversation storage) |
| `src/stage/` | Portrait renderer and animator |
| `src/engine/` | Model link, voice (Phonon and others), lip-sync, speech pipeline |
| `src/shared/` | Syllabus, prompt building, tags, safeguarding patterns, settings |
| `content/` | Everything editable without code: persona, syllabus, packs, lines, settings |
| `worker/` | The Cloudflare Worker (`/chat`, `/health`) |
| `evals/` | Evaluation questions and runner |
