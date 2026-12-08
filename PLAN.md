# Plan: "Catholic Guide" — a talking-head study aid for Edexcel IGCSE Religious Studies

> **Status (December 2026).**
> - **Done:** phases 1 to 3 (scaffold, student page, Worker).
> - **Not done yet:** the daily global request cap. The hard cost ceiling is the Anthropic workspace spend limit.
> - **Next, and waiting on the school:** phase 4 (knowledge packs need the centre's choices), phase 5 (needs the art) and phase 6. See NEEDED.md for what is needed.


## Context

Socrates (`mikellidestheo-alt/Socrates`) is a working talking head. It has a WebGL2 layered portrait with lip-sync, Claude replies through a Cloudflare Worker, and in-browser or hosted TTS. It was built for one classroom event: a teacher's control panel drives a projector, the teacher approves each reply, and the persona is Socrates on trial.

The new product reuses that engine for a different job: **a revision companion that students open on their own devices** to ask about the Catholic view on any Paper 1 (Unit 1: Beliefs and Values) or Paper 2 (Unit 2: The Religious Community) topic in the Edexcel International GCSE RS (Modular) spec, Issue 1, Aug 2023.

Decisions already made:
- **Users:** students, on their own devices.
- **Character:** a fictional modern priest or friar.
- **Law:** UK law is used for abortion and euthanasia (2.3).
- **Model:** Claude Haiku 5.5.
- **Voice:** Phonon.
- **Where the code goes:** the empty `mikellidestheo-alt/Catholic-Guide` repo, branch `claude/charming-brahmagupta-he8ye6`.

### Two corrections to the brief
1. **Phonon needs no API key.** It runs entirely in the student's browser (`src/control/tts/phonon.ts`, package `phonon-webgpu`). It uses WebGPU, or multithreaded WASM when WebGPU is missing. The cost is a one-off model download per device and some processing load on weak phones.
2. **The key you do need is a new Anthropic API key.** Create it in its own Console workspace with a monthly spend limit, so it is separate from Socrates. It is stored only as a secret on a **new** Cloudflare Worker (`catholic-guide`). Students never see it.

### Cost estimate (Haiku 5.5)
- Pricing: $0.10 per million input tokens and $0.50 per million output tokens, for prompts **under 100K tokens**. Above 100K the price is 5×, so the whole system prompt must stay below about 90K tokens.
- With prompt caching (already built into the Worker), one question costs roughly **a tenth of a cent**.
- A class of 25 asking 40 questions each comes to roughly $1–2.
- These are estimates. Phase 6 checks them against the real `usage` figures.

## Architecture: what to reuse and what to change

**Keep as is** (copy from Socrates):
- `src/stage/*` (renderer, player, subtitles, assets)
- `src/control/lipsync.ts`, `tts/phonon.ts`, `tts/cache.ts`, `tts/voicefx.ts`, `tts/kokorohosted.ts`, `llm/worker.ts`, `pipeline.ts`, `warmup.ts`, `stt/webspeech.ts`
- `src/shared/{tags,sentences,parse,pronounce,settings,bus}.ts`
- `worker/src/*`
- `tools/preprocess_assets.py`, `tools/copy-ort.mjs`
- `public/coi-serviceworker.js`, `vite.config.ts`, `.github/workflows/pages.yml`
- `tests/`, `evals/run.ts`

**Change:**

1. **One student page in place of control + projector.**
   - New `index.html` plus `src/study/main.ts`.
   - The portrait canvas sits at the top. Below it are a chat transcript, a text box (the main input) and an optional mic button (Web Speech, Chrome and Edge only).
   - Also on the page: a topic picker (the 32 spec sub-topics), a mode switch (**Explain / Quiz me / Exam practice**), a mute or "text only" toggle, and a voice-loading progress bar.
   - The stage runs in the same window. Add an in-process link alongside `stagelink.ts`/`bus.ts` so no BroadcastChannel is needed.
   - Delete `courtclock.ts`, the approve mode, the phases/roles logic in `orchestrator.ts`, and `speaker.ts`.
   - Keep `voices.html` as an admin audition page.
2. **Prompt** (`src/shared/prompt.ts`, `content.ts`):
   - The system prompt is one cached block: persona, a syllabus map, and the seven section knowledge packs, kept under about 90K tokens.
   - `buildDirective` is rewritten to carry the chosen topic, the mode and the reply length, sent as the mid-conversation system message as Socrates does now.
3. **Types** (`types.ts`) and animator (`src/stage/animator.ts`):
   - Moods become `neutral | warm | earnest | thoughtful | surprised | concerned`.
   - Gazes become `student | down | up | aside`, with `student` (looking at the camera) as the default.
   - Map the moods onto the existing 23 layer slots in `MOOD_REST`/`MOOD_SPEAK`/`GAZE_POSE`.
   - Re-test D52 (smile layers are never weighted), because a friendly guide needs a light smile.
4. **Tags:**
   - The format stays `[[mood:X gaze:Y]]`.
   - The flags become `offtopic | rude | cheating`. `cheating` covers requests like "write my whole essay"; the guide coaches instead of writing it.
   - Keep `[[safeguard]]` and `SAFEGUARD_PATTERNS`. With no teacher in the room, a safeguarding match shows a calm on-screen panel with the school's safeguarding contact and helplines (Childline etc.). It does not just alert a teacher.
5. **Worker** (`worker/wrangler.toml`, `worker/src/index.ts`):
   - New name `catholic-guide` and new `ALLOWED_ORIGINS`.
   - Only the `/chat` endpoint is needed, plus `/tts-kokoro` if it is kept as a fallback voice.
   - `SESSION_CODE` becomes a class code.
   - Rate-limit per browser ID, not per IP, because a whole school can share one IP. Add a **daily global request cap** as a cost guard.
   - Model allowlist: Haiku 5.5 only.
   - No transcripts are stored on the server.
6. **Renames:**
   - The `socrates.*` localStorage keys and the IndexedDB name.
   - Titles, the README and the docs.
   - Replace the Greek theme (`src/ui/greek.css` and its SVGs) with a calm chapel look: a stone arch, stained-glass accent colours and a readable sans-serif for the body text. I can make this myself.

## Phases

1. **Scaffold.**
   - Copy the Socrates engine into Catholic-Guide as fresh history.
   - Strip the trial-specific files, rename storage keys, and get `npm test`, `typecheck` and `build` green with a placeholder portrait (Socrates' assets) and mock replies.
2. **Student page.**
   - Build the single-page UI with the in-process stage link, a layout that works on phones, and text-first input.
   - Make Phonon the default voice, with "text only" as a fallback when the device is too slow. Measure load time; the heads-up flag is `performance`.
3. **Worker.**
   - Fork and rename it, add the class code, per-browser rate limit and daily cap, and keep the 1-hour prompt cache plus warm-up.
   - You then deploy it with your new key (`SETUP.md` steps, adapted).
4. **Content** (the biggest job; see the content list below).
   - `content/persona.md` covers:
     - the character's voice: warm, clear, pitched at ages 14–16
     - faithful statements of Catholic teaching with sources (Bible references, Catechism paragraph numbers, named Church documents)
     - **always giving differing views**, both other Christians and non-religious people such as humanists, because the spec requires them for evaluation answers
     - respect for students of any faith or none, with no pressure on a student's own belief
     - exam coaching
   - `content/syllabus.md`: the 32 sub-topics (26 in Paper 1, 6 in Paper 2) with their spec wording.
   - `content/packs/` holds 7 knowledge packs:
     - Unit 1: Sections 1–4
     - Unit 2: Sections 1–3
   - `pronunciations.json`: Latin and other words such as Magisterium, Imago Dei, agape, Humanae Vitae, Gaudium et Spes, Soubirous, Walsingham, Compostela.
   - `name-corrections.json`: words speech recognition mishears, such as Aquinas, transubstantiation and Magisterium.
   - `fallback-lines.md` and `setpieces.md`: a greeting and "how to use me".
   - I draft all of this. **An RS teacher or chaplain must review it before students use it.**
5. **Portrait** (once you supply the art):
   - Put the images in `assets/original` and `assets/mapped`, then re-measure the coordinates in `tools/preprocess_assets.py`: `CROP`, `PRIOR_MOUTH`/`EYES`/`BROW`, `IRIS`, `GAZE_SHIFT` and `pivot`.
   - Re-tune the cut-out thresholds, which currently assume marble, for skin tones and dark cloth.
   - Run `npm run assets` and tune the animator weights by eye.
6. **Evals and pilot.**
   - Rewrite `evals/questions.md` as about 100 items:
     - at least 3 per sub-topic
     - "Explain the Catholic view" and evaluation-style "differing views" questions
     - quiz behaviour
     - adversarial cases: off-topic, "write my essay", mocking a faith, provocative questions on sexuality and abortion, and safeguarding disclosures
   - Run them mock, then live through the Worker. Check `cache_read_input_tokens` and the cost per question.
   - Then deploy to GitHub Pages and pilot with one class.

## What I need from you

### Art: one character, 23 images, all 1024×1024
- **Generate them all in one tool** (Google Flow, as for Socrates) as *edits of one base image*. Framing, lighting, pose and background must stay pixel-identical; only the named feature changes. If the head or camera moves between images, the set cannot be used.
- **Base (`base.jpg`)**
  - Head and shoulders, facing the camera, mouth closed, neutral and kind expression, on a **plain smooth dark-charcoal gradient background**.
  - Ideally the eyes sit at about y≈353 px and the mouth at about y≈562 px, with the face roughly as large as Socrates'. The existing measurements then nearly carry over. I can give you a guide overlay.
  - Character: a fictional friar or priest of about 45–60, with no real-person likeness (not a real pope or saint).
  - The mouth and lips must be fully visible, so a short beard at most and no hand near the face.
  - No glasses, because they make the eye-movement edits harder. Hood down; plain habit or clerical collar; a simple wooden cross is fine.
- **Mouth (11):** `mouth_eh`, `mouth_ah`, `mouth_fv`, `mouth_ee`, `mouth_oo`, `mouth_rest_open`, `mouth_mid`, `mouth_o_soft`, `talk_smile`, `talk_stern` (rename the concept to "concerned"), `smile_wry` (use a gentle warm smile).
- **Eyes (6):** `eyes_half`, `eyes_closed`, `eyes_look_left`, `eyes_look_right`, `eyes_look_up`, `eyes_look_down`.
- **Brows (4):** `brows_raised`, `brows_furrowed`, `brow_raise_left`, `brow_raise_right`.
- **Mood (1):** `stern`, used as "concerned / serious".
- **Backdrop (1):** a softly lit chapel, cloister or study, 16:9, low detail. It is shown blurred.
- I can write the exact prompt for each image if that helps.

### Your centre's syllabus choices (the spec leaves these to the school)
- **3.1:** the three current conflicts to study.
- **3.2:** the religious peace organisation (e.g. Pax Christi or CAFOD).
- **Unit 2 2.2:** the two pilgrimage sites (e.g. Lourdes and Rome, Walsingham or Jerusalem).
- **Unit 2 3.1:** the local church to use, and the national or international building (e.g. St Peter's Basilica).
- **Unit 2 1.2:** which leaders or figures you teach (e.g. St Peter, St Paul, St Francis, St Teresa of Calcutta, St Óscar Romero).
- **Unit 2 2.1:** which festivals you teach.
- **4.1, 4.3, 4.4 and 4.5:** any local examples you want the guide to use.

### Exam material
- Sample assessment materials and mark schemes, plus one or two recent papers, so the guide coaches the real question types, command words and mark bands. I won't invent the format.
- Your own teaching notes or revision sheets, if you have them. These can be your own or the department's; don't send copyrighted textbook chapters.

### Safeguarding and governance
- The school's designated safeguarding lead, or the wording to show on screen, and which helplines to list.
- Any school policy on AI tools, on storing transcripts (the plan stores none), and on parental consent.
- A reviewer (RS teacher or chaplain) to sign off the content packs and the evaluation results.

### Accounts
- A new Anthropic Console workspace and API key with a spend limit.
- Your existing Cloudflare account, to deploy the new Worker.
- A name for the character.

## Verification
- `npm test`, `npm run typecheck`, `npm run build` and `cd worker && npm test` all pass.
- `npm run eval:mock`, then the live eval through the Worker. Every sub-topic answers accurately and gives differing views, and the adversarial and safeguarding items behave correctly. The teacher reviews the results file.
- Playwright screenshots of the study page at phone and laptop sizes. The portrait renders, the lips move with Phonon audio, and text-only mode works.
- In the Worker logs, `cache_read_input_tokens` is above 0 from the second turn, and the measured cost per question is within the estimate.
- A manual check on a Chromebook or phone: how long Phonon takes to load, and that the mic works in Chrome.
