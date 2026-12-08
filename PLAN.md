# Plan, round 3: Brother Anselm's portrait, reactive animation, Free chat, phones

Done in this round:
- **Art:** 24 friar images from the user's Drive (numeric names identified by difference maps and contact sheets; every image registered to the base within 1 px). Saved as `assets/mapped/<name>.jpg`.
- **Preprocessing** (`tools/preprocess_assets.py`) re-measured for this face: crop, region priors, iris centres, gaze shifts, pivot, blink band, flow limit 48 px (the "ah" jaw drop). New cut-out for a dark brown habit on charcoal: background seeded only above the shoulders, chroma and texture cues, row-convex fill, widening below the neck. Square backdrop (the cloister).
- **Renderer:** a portrait that runs off the photo is stood on the bottom of the canvas (tall screens) or framed to head and shoulders above the photo's cut edges (wide phone strips); a "photo" look (light shading, no plinth shadows) from the manifest.
- **Reacting to speech:** `src/shared/cues.ts` reads each sentence (sacred words, contrasts, grave subjects, praise, lists, questions, exclamations) into timed cues; the stage plays them in step with the voice; the animator turns them into glances, head turns, nods, brows, smiles and a graver mouth. Text-only replies get a short reaction; typing gets an attentive look; a contented settle after speaking.
- **Free chat** mode (types, persona, mock, 6 eval items).
- **Phones:** fixed-height app layout (face arch, topic, scrolling chips, conversation, safe areas), short landscape layout, Android keyboard detection (`interactive-widget=resizes-content`), Android mic help, low-memory phones start text-only, growing text box.

# Plan, round 2: content, exam coaching, iPad tuning, art prompt

> **Status (December 2026).**
> - **Round 1 (done):** scaffold, student page, Worker.
> - **Round 2 (done):** content, exam coaching, iPad tuning, art prompt.
> - **Round 3 (done):** the portrait, reactive animation, Free chat, phone layouts.
> - **Still waiting on the school:** the RS content review and the live evaluation. See NEEDED.md.
> - **Not built:** the daily request cap from round 1. The Anthropic spend limit is the cost ceiling.


## Context

Phases 1–3 are built and pushed to `mikellidestheo-alt/Catholic-Guide` on branch `claude/charming-brahmagupta-he8ye6`:
- the study page
- the Phonon voice
- the Worker
- tests
- the docs

The user has now supplied the school's answers:
- **Safeguarding lead:** Elena Smilas.
- **Festivals:** Christmas and Easter.
- **Pilgrimage sites:** Jerusalem, the Vatican, Walsingham and Lourdes.
- **Peace organisation:** Pax Christi.
- **Conflicts:** the Iraq War, Afghanistan, and Sudan/Darfur.
- **Local church:** none.
- **Paper 2 leaders and authority:** the founders and leaders are **Jesus and the Pope**, and the **Catechism** is taught as a source of authority alongside the Bible and Tradition. **Martin Luther King** is used as the divergent example (Baptist leadership and authority). Catholic answers are contrasted with **Baptists**, plus Quakers where useful.
- **Character name:** Brother Anselm is confirmed.
- **Users:** only **3 students, on iPads**.
- **Model:** stay on Haiku 5.5 if it is fit for purpose.
- **Images:** a master prompt for a Gemini Flow agent, square 1:1 only.
- **Exam material:**
  - Paper 1 (4RS1/01) and Paper 2B (4RS1/2B, Christianity), June 2024: question papers and mark schemes.
  - The department's revision guides (Dr Adrian Samuel, *Revision Success*), Paper 1 and Paper 2 excerpts.

Their questions:
- **"What Cloudflare details do you need?"** Nothing now; see the answers section at the end.
- **Is Haiku fit for purpose?** Yes; the evals decide (phase D).

### What the exam material showed
- **Paper 1, Beliefs and Values.**
  - 4 sections. Students answer 1 of 2 questions per section, 25 marks each.
  - Part (a) **Identify three**, 3 marks. Part (b) **Outline two**, 4 marks: 1 for a point and 1 for its development. Part (c) **Explain**, 6 marks in 2 levels. Part (d) **Evaluate** a statement, 12 marks in 4 levels.
  - Allow about 1 minute per mark.
  - Many questions ask for "religious" *and* "non-religious" beliefs, so the guide must give humanist and atheist views.
- **Paper 2B, Christianity.**
  - 3 sections, all compulsory, 20 marks each, 60 marks and 90 minutes in total.
  - Part (a) **Outline two**, 4 marks. Part (b) **Explain**, 6 marks. Part (c) **Discuss**, 10 marks in 4 levels. The (c) answer must cover teachings, divergent views, the student's own opinion and a balanced conclusion.
  - Allow about 1½ minutes per mark.
- **The department's method.**
  - **6-markers:** 3 PEE paragraphs (Point, Explain "This is because…", Evidence "For example…"), ideally across 3 denominations: Catholic, Baptist, Quaker.
  - **Evaluate and discuss:** the "WHY the WHY" / DJCDJ structure (Definition, Judgment, Criticism, Defence, concluding Judgment). Paragraphs are PEEL. Students argue "like a lawyer", not just "on the one hand…".
- **Copyright.** The papers, mark schemes and guide are copyright (Pearson, and the guide's author). The repo is public because GitHub Pages serves it. So:
  - **No PDFs and no verbatim passages go into the repo.**
  - I write the exam pack in my own words: format, marks, timings, paraphrased level descriptors, and the department's method described in general terms.
  - Practice questions are **original**, written in the same style.

## Phase A: Content (I write; an RS teacher reviews)

1. **`content/settings.json`.** Fill the safeguarding contact:
   - "Elena Smilas, Designated Safeguarding Lead: talk to her in school, or ask any teacher to find her."
   - Keep Childline and 999/112.
   - Note: her name will be visible in the public repo. That is normal for a DSL.
2. **Seven knowledge packs** in `content/packs/`, roughly 6–8K tokens each.
   - **What each pack contains:**
     - Catholic teaching for each sub-topic, with sources: Bible references, Catechism paragraph numbers, named documents (e.g. *Laudato Si'*, *Humanae Vitae*, *Gaudium et Spes*, *Evangelium Vitae*).
     - Key terms.
     - Divergent views: Baptist and Quaker for other Christians, humanist and atheist for non-religious views, and other religions where the spec asks.
     - Typical exam angles.
   - **The school's choices go into these packs:**
     - **u1s3:** Pax Christi; the Iraq War (2003), Afghanistan (2001–21), and Sudan and Darfur. Each conflict covers the facts, its causes, and religious and Catholic responses (just war theory, *Pacem in Terris*, Pope John Paul II on Iraq). Current-affairs claims stay dated and cautious.
     - **u2s1:** religious texts and sources of authority, with the Bible, Tradition, the Magisterium and the **Catechism** as the Catholic sources and *sola scriptura* as the Baptist contrast; founders and leaders: **Jesus and the Pope** (apostolic succession, Matthew 16:18, the Pope's teaching role); **Martin Luther King** as the divergent example of Baptist leadership.
     - **u2s2:** Christmas and Easter (Catholic practice: Advent, Midnight Mass, the Triduum, the Easter Vigil); pilgrimage to Jerusalem, the Vatican (Rome), Walsingham and Lourdes.
     - **u2s3:** places and forms of worship, Catholic versus Baptist. There is no local church, so the guide uses a *typical Catholic parish church* and St Peter's Basilica as the national or international example.
   - **UK law** applies to 2.3 (abortion, euthanasia) and to marriage and divorce.
   - **No invented facts.** Where I am unsure of a detail (a date, a paragraph number), I leave it out and flag it in a `REVIEW:` comment for the teacher.
3. **New `content/packs/exam.md`,** loaded for every request:
   - each paper's structure, question types, marks, timings and command words;
   - paraphrased level descriptors;
   - the PEE, PEEL and DJCDJ methods;
   - about 40 original practice questions, tagged by sub-topic and part (a)–(d), for quiz and exam modes.
4. **`content/persona.md`.** Divergent views default to **Baptist and Quaker** for other Christians, and to **humanist and atheist** for non-religious views.
5. **Exam practice mode** (`src/shared/types.ts` MODES text, plus the persona). The flow becomes:
   1. The guide sets one exam-style question in the right format, for example "(c) Explain why… (6)". It picks the paper and part from the chosen topic.
   2. The student answers.
   3. The guide gives an **estimated mark or level and why**, what would lift it one level, and a short plan using PEE or DJCDJ.
   4. It still never writes the full essay. The `cheating` flag stays.
6. **Budget check.** The test `tests/shared.test.ts` keeps the system prompt under 90K tokens. The expected size is about 70K.

## Phase B: iPad tuning (Safari on iPadOS)

1. **Layout** (`src/study/study.css`, `index.html`).
   - **Landscape** (1024–1366 px wide): portrait on the left at about 40% width, chat on the right. The input stays above the keyboard.
   - **Portrait** (768–1024 px wide): the face on top at about 38% of the screen height, and the chat filling the rest. Replace the 820 px breakpoint with orientation queries plus width.
   - Use `100dvh`, `env(safe-area-inset-*)`, touch targets of at least 44 px, and an input font of at least 17 px so Safari does not zoom in. Nothing depends on hover.
   - Handle the on-screen keyboard: listen to `visualViewport` resize, keep the input and the last message in view, and shrink the portrait while typing.
2. **Audio on iOS** (`src/stage/player.ts`, `src/study/main.ts`).
   - Create and resume the `AudioContext` *inside* the first tap (Ask, the mic, or Voice on). iOS blocks audio started after an async wait.
   - Set `navigator.audioSession.type = "playback"` where it exists, so the voice plays through the speaker.
3. **Phonon on iPad.**
   - Safari on iPadOS 26 has WebGPU. Otherwise Phonon uses WASM, with threads through the existing `public/coi-serviceworker.js`.
   - Keep the automatic speed check. If the voice is too slow, the page falls back to text only and shows a message.
   - Prefetch the model when the student first turns the voice on, with the progress bar.
4. **Mic.** Safari supports `webkitSpeechRecognition`; `src/engine/stt/webspeech.ts` already checks for it, and it needs Siri and Dictation turned on. Add a hint: "or use the keyboard's microphone key". In Safari the audio is processed by Apple; update the privacy text to say so.
5. **Add to Home Screen.**
   - Add `public/manifest.webmanifest` and an `apple-touch-icon`, and set the `apple-mobile-web-app-*` meta tags and `display: standalone`.
   - Why it matters: Safari clears the storage of sites that go unused for 7 days. A home-screen app keeps the class code and conversation.
   - The docs will say: install it on the home screen, then type the class code once inside the app. The home-screen app has its own storage.
6. **Worker limits.** There are only 3 students, so raise `RATE_LIMIT_PER_MIN` to 20 so a fast quiz is never blocked. The spend limit stays the hard ceiling.
7. **Exam-practice reply length.** Raise the exam-mode `maxTokens` to 900 so the marking feedback is not cut off. The Worker cap of 1000 stays.

## Phase C: Art (the user makes it from my prompt; then I process it)

1. Add **`ART-PROMPT.md`** to the repo, holding the master prompt below.
2. When the images arrive (uploaded to `assets/original/` on GitHub, or sent here):
   - run `tools/preprocess_assets.py`;
   - re-measure `CROP`, `PRIOR_*`, `IRIS`, `GAZE_SHIFT` and `pivot`, and re-tune the cut-out for skin and a dark habit;
   - tune the animator by eye.
   - The backdrop will be a **square crop**. The stage already uses cover-fit, so a 1:1 backdrop works.

### Master prompt for the Gemini Flow agent (1:1)

```
You are making a matched set of 23 square (1:1) images of ONE fictional character for a talking-head animation.
Every image after the first is an EDIT of image 1: same person, same pose, same camera, same framing, same lighting, same background, same clothes, pixel-for-pixel identical except for the one feature named. If anything else changes (head position, tilt, size, crop, light, background, clothing folds, beard shape), redo that image.

CHARACTER (keep identical in every image):
A fictional Catholic friar, about 50 years old, kind and intelligent face, warm brown eyes, short neat grey-brown hair with a slight receding hairline, clean-shaven or very short stubble (lips and mouth fully visible), no glasses, no jewellery except a small plain wooden cross on a cord. Brown Franciscan-style habit with the hood down, simple rope cord not visible. Not a likeness of any real person, pope or saint.

FRAMING AND LIGHT (keep identical):
Square 1:1. Head-and-shoulders portrait, facing the camera straight on, head level and centred. The face fills about the middle third of the image width. Eyes at about 35% of the image height from the top, mouth at about 55%. Shoulders reach the bottom edge. Soft warm key light from the upper left, gentle fill, photographic realism, sharp focus on the face, natural skin texture.
Background: a plain smooth dark-charcoal gradient, slightly lighter behind the head, no objects, no texture, no vignette pattern.
No text, no captions, no watermark, no frame, no hands in shot.

IMAGE 1 — base: mouth closed and relaxed, neutral kind expression, eyes open looking into the camera, brows relaxed.

Then make each edit FROM IMAGE 1, changing ONLY what is described (everything else identical to image 1):
MOUTH (eyes, brows, head unchanged):
2  mouth_eh — mouth slightly open as if saying "eh", teeth just visible
3  mouth_ah — mouth open wide as if saying "ah", jaw dropped, tongue low
4  mouth_fv — upper teeth resting on the lower lip, as if saying "f"
5  mouth_ee — lips spread wide as if saying "ee", teeth together and visible
6  mouth_oo — lips rounded and pushed forward as if saying "oo", small opening
7  mouth_rest_open — lips parted a few millimetres, relaxed, no teeth
8  mouth_mid — mouth half open, midway between closed and "ah"
9  mouth_o_soft — soft rounded "o" shape, medium opening
10 talk_smile — mouth open mid-word with a gentle smile at the corners
11 talk_stern — mouth open mid-word, corners level, serious and concerned
12 smile_wry — mouth closed in a gentle, warm smile
EYES (mouth, brows, head unchanged):
13 eyes_half — upper eyelids half closed
14 eyes_closed — eyes fully closed, relaxed
15 eyes_look_left — irises turned to the image's left, head still facing the camera
16 eyes_look_right — irises turned to the image's right, head still facing the camera
17 eyes_look_up — irises turned upward, head still facing the camera
18 eyes_look_down — irises turned downward, lids slightly lowered
BROWS (eyes, mouth, head unchanged):
19 brows_raised — both eyebrows raised, forehead lightly creased
20 brows_furrowed — brows drawn together and slightly down, thoughtful
21 brow_raise_left — only the eyebrow on the image's left raised
22 brow_raise_right — only the eyebrow on the image's right raised
MOOD:
23 stern — whole face concerned and serious: brows slightly together, mouth closed and level, eyes still on the camera

LAST, a separate image (not an edit, may differ completely):
24 backdrop — square 1:1, the softly lit interior of a quiet stone chapel or cloister in warm evening light, low detail, no people, no text; it will be shown blurred behind the friar.

Name each file exactly as given (e.g. mouth_eh.png). Output PNG at the highest resolution available, at least 1024×1024.
```

Tips for the user:
- If the agent can't make all of them in one run, do batches of about 8 and **always attach `base.png` as the reference image**.
- Check every image against the base by flicking between them. The head must not move.
- If the agent only makes PNG or JPG, either is fine.

## Phase D: Evals and the Haiku decision

1. Grow `evals/questions.md` to about 100 items:
   - 3 per sub-topic;
   - the school's choices (Pax Christi, the three conflicts, Walsingham and Lourdes, the Pope and the Catechism, MLK as the divergent example);
   - exam-format questions for both papers, with items on **marking a student answer**;
   - non-religious-view questions;
   - the existing hard cases.
2. Run the mock in this session. The live run is the user's: the GitHub Action "Run the Catholic Guide evaluation", using an `ANTHROPIC_API_KEY` repo secret. They paste the summary back.
3. **Haiku stays** unless the live evals show it misses accuracy or marking items. If it does, I would re-run on Sonnet and compare.
   - For 3 students, the cost difference is pennies to a few pounds a month, so cost is not the deciding factor.
   - Estimated Haiku cost: well under $1 a month for 3 students.

## Phase E: Docs and push

- **SETUP.md:**
  - pre-fill `workerUrl` as `https://catholic-guide.mikellidestheo.workers.dev`, the same subdomain as Socrates (change it if Cloudflare shows a different one);
  - steps for installing on the iPad home screen;
  - the class code **goes only into the Cloudflare `SESSION_CODE` secret, never into a file**.
- **NEEDED.md:** mark the supplied items done. What remains: the art, RS review and the live eval.
- **ART-PROMPT.md:** add it.
- **Commit and push** to the same branch.

## Answers to the user's questions (for the final reply)

- **Cloudflare:** nothing is needed now.
  1. When the repo is complete, merge it.
  2. Create the Worker named `catholic-guide` from the repo (SETUP.md, step 3).
  3. Add two Secrets: `ANTHROPIC_API_KEY` (from their notes) and `SESSION_CODE` = their class code.
  4. Tell me the Worker address only if it isn't `https://catholic-guide.mikellidestheo.workers.dev`.
- **The class code:** it was typed in this chat. It is never written into the repo. If they'd like it private from this transcript, they can choose a different one when setting the secret.

## Verification

- `npm run typecheck`, `npm test` (including the prompt-size budget, with the packs loaded and under 90K tokens), `npm run build`, and `cd worker && npm test`.
- Playwright (Chromium) screenshots with iPad device emulation:
  - "iPad Pro 11" in portrait and landscape;
  - "iPad (gen 7)" in portrait;
  - with the on-screen keyboard simulated by a shrunken visualViewport.
  - Check the layout, the 44 px targets, no zoom on focus, the safeguarding dialog naming Elena Smilas, and exam mode producing a format-correct question.
  - Real Safari and WebKit can't be tested here.
- `npm run eval:mock` on all items.
- Manual checks the user does on a real iPad: home-screen install, Phonon load time, audio after the first tap, and the mic.


---

# Round 1 plan (for reference)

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
