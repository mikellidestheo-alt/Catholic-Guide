# What is still needed

## Done (thank you)
- **Safeguarding lead:** Elena Smilas. She is shown on screen whenever a student says something worrying.
- **Syllabus choices:**
  - Peace and conflict: the Iraq War, Afghanistan, and Sudan and Darfur; Pax Christi as the peace organisation.
  - Festivals: Christmas and Easter.
  - Pilgrimage: Jerusalem, the Vatican, Walsingham and Lourdes.
  - Leaders and authority: Jesus and the Pope, with the Catechism as an authority, and Martin Luther King as the divergent (Baptist) example.
  - Local church: none, so the guide uses a typical Catholic parish church, with St Peter's Basilica as the international building.
- **Exam material:** used to write `content/packs/exam.md` in our own words: both papers' formats, marks, timings and levels, the department's PEE and D-J-C-D-J methods, and about 50 original practice questions.
  - The papers, mark schemes and revision guides themselves are **not** in the repository, because they are copyright and the site is public.
- **Knowledge packs:** all seven are written (`content/packs/`).
- **Character name:** Brother Anselm.
- **Anthropic key:** created.

## Still needed

### 1. The portrait art
Use the master prompt in **ART-PROMPT.md** with the Gemini Flow agent (square 1:1).
- Upload the 24 images to `assets/original/`, or send them in the chat. I then process them and tune the animation.
- Until then, the page shows the Socrates bust as a placeholder.

### 2. Deploy the Worker (when you're ready)
Follow SETUP.md steps 1 to 4. Cloudflare needs nothing from me in advance; you need:
- your new Anthropic key, as the Worker secret `ANTHROPIC_API_KEY`;
- your class code, as the Worker secret `SESSION_CODE`. Type it only into Cloudflare and into the app on each iPad, never into a GitHub file;
- the Worker address. Tell me only if it is not `https://catholic-guide.mikellidestheo.workers.dev`.

### 3. A content review by an RS teacher
- Read the packs in `content/packs/`. Search for **REVIEW** first: those lines are details that may have changed or that I could not confirm, such as:
  - the current status of the UK assisted-dying bill;
  - the latest news from Sudan;
  - the number of recognised Lourdes cures.
- Check the persona (`content/persona.md`).
- Read the results of the live evaluation (SETUP.md, "Run the evaluation"). Paste the summary back to me and I'll fix whatever it shows.

### 4. On each iPad
Add to Home Screen, enter the class code, and turn the voice on once on Wi-Fi (SETUP.md step 5).
