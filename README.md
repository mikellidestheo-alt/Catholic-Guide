# Catholic Guide

A talking-head revision companion for **Edexcel International GCSE Religious Studies (Modular), Issue 1 (2023)**. Students open it on their own devices and ask a friendly, fictional friar about the **Catholic view** on any topic in:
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
- **Exam practice:** coaching on how to plan and improve an answer. The guide will not write the essay for the student.
- **Speak or type.** The voice can be turned off, or the page set to text only.

**Safety:** first-person disclosures (abuse, self-harm and the like) are caught in the browser and never sent to the AI. Both the browser and the AI can show a safeguarding panel with the school's contacts.

The conversation is kept only on the student's device. The Worker stores nothing.

## Status

| Part | State |
|---|---|
| Study page, voice, lip-sync, modes, safeguarding panel | Built and tested |
| Worker (class code, per-browser rate limit, Haiku only) | Built and tested; needs deploying (SETUP.md) |
| Persona and syllabus map (all 32 sub-topics) | Drafted; needs RS review |
| Knowledge packs (`content/packs/`) | **Empty**: waiting for the centre's choices (NEEDED.md) |
| Portrait | **Placeholder** (Socrates bust): waiting for the art (NEEDED.md) |
| Evaluation set | Starter set of 52 items; grow it to about 100 |

## Documents

- **SETUP.md:** how to deploy, in a browser, with no terminal.
- **NEEDED.md:** what the school needs to supply (safeguarding, syllabus choices, art, accounts).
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
