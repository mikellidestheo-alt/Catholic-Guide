# Setting it up (about 30 minutes, once)

Everything here is done in a web browser. You never need a terminal.
You need three accounts:
- **GitHub**, which you already have.
- **Anthropic**, which provides the AI.
- **Cloudflare**, for a small go-between that keeps the AI key secret.

The voice (Phonon) needs **no account and no key**. It runs inside each student's browser.

**Where things live**

| Thing | Where | Address |
|---|---|---|
| The study page students open | GitHub Pages | `https://mikellidestheo-alt.github.io/Catholic-Guide/` |
| The go-between that keeps the key secret | Cloudflare Worker | `https://catholic-guide.<your-name>.workers.dev` (shown in step 3) |
| The AI (Claude Haiku 5.5) | Anthropic | nothing to visit after step 2 |

Until steps 2 to 4 are done, the page runs in **practice mode** with canned replies. That is enough to try the layout, the voice and the buttons.

---

## 1. Turn the website on

1. Merge the branch into `main` (GitHub → **Pull requests** → open the pull request → **Merge**).
2. Go to GitHub → **Settings** → **Pages**. Under **Build and deployment**, set **Source** to **GitHub Actions**.
3. Open the **Actions** tab and wait for *Deploy site to GitHub Pages* to show a green tick. This takes about three minutes.
4. Open `https://mikellidestheo-alt.github.io/Catholic-Guide/`. You should see the study page with the label **Practice mode**.

## 2. A new Anthropic key, separate from Socrates

1. Go to **console.anthropic.com**.
2. **Settings → Workspaces → Create workspace**. Name it `catholic-guide`. A separate workspace keeps this project's spending and key apart from Socrates.
3. In that workspace, open **Limits** and set a **monthly spend limit**, for example US$10. This is the hard ceiling on cost: when it is reached, replies stop until the next month.
4. In that workspace, open **API keys → Create key**, name it `catholic-guide` and **copy it now**. It starts with `sk-ant-` and is shown only once.

What it costs: Haiku 5.5 with prompt caching comes to roughly a tenth of a US cent per question. A class of 25 asking 40 questions each costs about US$1 to 2. These are estimates; check the real figure in the Console's **Usage** page after a pilot lesson.

## 3. Put the go-between on Cloudflare

1. In **dash.cloudflare.com**, go to **Workers & Pages → Create → Import a repository** and choose `Catholic-Guide`.
2. Fill in the form:
   - **Project name:** `catholic-guide` (exactly this).
   - **Build command:** leave it empty.
   - **Deploy command:** `npx wrangler deploy`
   - **Root directory** (under *Advanced*): `worker`
   - Leave the build variable boxes empty, because build variables appear in logs.
   - Press **Save and Deploy**.
3. Open the Worker → **Settings**. Use the top section, **Runtime variables and secrets**, and add two items of type **Secret**:
   - `ANTHROPIC_API_KEY`: the key from step 2.
   - `SESSION_CODE`: the **class code** students type in once on their device. Choose something not guessable (two words and a number). Change it each term or if it leaks. Never write it in a GitHub file.
   Then press **Deploy**.
4. Copy the Worker address, for example `https://catholic-guide.something.workers.dev`.
5. Open that address followed by `/health`. You should see `"ok":true,"chat":true`. `"chat":false` means the key is missing.

The Worker only accepts requests from `https://mikellidestheo-alt.github.io` (`ALLOWED_ORIGINS` in `worker/wrangler.toml`).

It also limits each browser to 12 questions a minute (`RATE_LIMIT_PER_MIN`). The limit is per browser rather than per address because a whole school shares one internet address.

The Worker stores no conversations.

## 4. Tell the website where the Worker is

1. On GitHub, open `content/settings.json` and press the pencil (**Edit**).
2. Set `"workerUrl"` to your Worker address, in quotes, with no slash at the end.
3. **Commit changes** to `main`. The site redeploys in about three minutes.
4. Open the study page and go to **Settings**. Type the class code and press **Save**. The **Practice mode** label should disappear.

## 5. Before students use it (required)

- [ ] **Safeguarding:** in `content/settings.json`, replace `TO BE FILLED IN BY THE SCHOOL` with your Designated Safeguarding Lead and how to reach them. Check that the helplines are right for your country.
- [ ] **Character name:** set `characterName` in `content/settings.json`. It is currently the placeholder "Brother Anselm".
- [ ] **Content review:** an RS teacher or the chaplain reads `content/persona.md` and the knowledge packs in `content/packs/`, and checks the evaluation results (below).
- [ ] **School policy:** confirm that using an AI study tool fits the school's AI and data policy. Tell students and parents:
  - typed questions go to Anthropic through the Worker;
  - the microphone sends audio to the browser maker (for example Google, in Chrome);
  - nothing is stored on the server, and the conversation stays on the student's device.
- [ ] The Anthropic workspace has a monthly spend limit.

## The voice

- The voice is **Phonon**, and it is free.
- The first time a student turns the voice on, the browser downloads about 44 MB. After that the voice is cached on the device.
- On an old phone or laptop it may be slow. Students can turn the voice off, or choose **Text only** in Settings.
- Listen to and compare voices on `voices.html` (the **Voice audition** page). The default is set in `content/settings.json` under `voice.phonon.voice`.
- **Words said wrongly?** Add them to `content/pronunciations.json`, or test respellings on the Voice audition page.

## Run the evaluation (how good are the answers?)

1. GitHub → **Settings → Secrets and variables → Actions → New repository secret**. Name it `ANTHROPIC_API_KEY`; you can use the key from step 2.
2. Go to **Actions → Run the Catholic Guide evaluation (manual) → Run workflow**.
   - It asks every question in `evals/questions.md` and grades each reply with a second AI call.
   - It costs well under a US dollar with Haiku.
3. Open the finished run. The summary is on the page, and the full results are in the **eval-results** download. An RS teacher should read them.

## Editing what the guide knows and says (no code)

On GitHub, open the file, press the pencil, edit, then press **Commit changes**. The site redeploys by itself.

| File | What it is |
|---|---|
| `content/persona.md` | Who the guide is and the rules it follows |
| `content/syllabus.md` | The spec wording for every topic |
| `content/packs/*.md` | Knowledge packs, one per section. Empty for now: see NEEDED.md |
| `content/setpieces.md` | Greeting, "how to use", "refused" lines |
| `content/fallback-lines.md` | Lines used when the connection fails |
| `content/pronunciations.json` | How words are spoken |
| `content/name-corrections.json` | Fixes when the microphone mishears a word |
| `content/settings.json` | Name, Worker address, voice, safeguarding contacts |

Keep the whole system prompt (persona plus syllabus plus packs) **under about 90,000 tokens**, roughly 65,000 words. Above 100,000 tokens Haiku's price rises fivefold. A test (`npm test`) fails if the prompt grows too large.

## Trying it on your own computer (optional)

```bash
npm install --ignore-scripts
```

```bash
ANTHROPIC_API_KEY=sk-ant-... npm run dev
```

Then open `http://localhost:5173/`. Keep the key out of every file.

## Safety checklist before sharing the repository

- [ ] No file contains `sk-ant-` (search GitHub for `sk-ant`).
- [ ] `.dev.vars` and `.env` are not in the repository (they are ignored).
- [ ] The class code is not written in any file.

## When something goes wrong

| What students see | What to do |
|---|---|
| *Practice mode* label stays on | `workerUrl` is empty, or the class code has not been entered in Settings |
| "The class code is missing or wrong" | Check `SESSION_CODE` on the Worker and the code given to students |
| "Lots of questions very quickly!" | The per-browser limit; wait a minute |
| Replies stop for everyone | The monthly spend limit was reached, or the key was removed. Check the Anthropic Console |
| Voice never loads | Old device or blocked download. Use **Text only** |
| Microphone does nothing | Only Chrome and Edge support it. Allow the microphone in the padlock menu, or type |
