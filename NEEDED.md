# What is needed from the school

The engine, study page and Worker are built. The items below have to come from you before students use the guide. They are listed in order of importance.

## 1. Safeguarding (needed before any student uses it)

- **Who students should contact.** The name and contact route of your Designated Safeguarding Lead, or the exact wording to show on screen. This goes in `content/settings.json` → `safeguarding`.
- **Helplines.** Check which ones to list for your country. Childline and 999/112 are there now.
- **Policy.** The school's position on:
  - students using an AI study tool;
  - parental consent;
  - the fact that typed questions go to Anthropic. The Worker stores nothing.
- **A reviewer.** An RS teacher or chaplain to sign off the persona, the knowledge packs and the evaluation results.

How safeguarding works now:
- A browser check catches first-person disclosures, such as "my dad hits me" or "I want to die". Those messages are **never sent to the AI**.
- The AI can also raise a `[[safeguard]]` tag itself.
- Either way, the student sees a calm panel with the contacts above. Nothing is reported automatically to anyone. Decide whether that is acceptable, or whether you want something more.

## 2. Your centre's syllabus choices

The specification leaves these choices to the school. Without them the guide falls back on common examples and says so.

| Topic | Choice needed | Pack file |
|---|---|---|
| Paper 1, 3.1 | The **three current conflicts** you study | `u1s3-peace-and-conflict.md` |
| Paper 1, 3.2 | The **religious peace organisation**, e.g. Pax Christi or CAFOD | `u1s3-peace-and-conflict.md` |
| Paper 1, 4.1–4.5 | Any local or named examples you want used | `u1s4-rights-equality-justice.md` |
| Paper 2, 1.2 | Which **leaders or figures** you teach, e.g. St Peter, St Paul, St Francis, St Teresa of Calcutta, St Óscar Romero | `u2s1-origins-and-community.md` |
| Paper 2, 2.1 | Which **festivals** you teach | `u2s2-celebration-and-pilgrimage.md` |
| Paper 2, 2.2 | The **two pilgrimage sites**, e.g. Lourdes and Rome, or Walsingham, or Jerusalem | `u2s2-celebration-and-pilgrimage.md` |
| Paper 2, 3.1 | Your **local church**, and the **national or international building** (e.g. St Peter's Basilica) | `u2s3-worship-and-practice.md` |

## 3. Exam material

- **Sample assessment materials and mark schemes.** Add one or two recent papers too.
  - With these, the guide can coach the real question types, command words and mark bands in **Exam practice** mode.
  - Without them it gives general advice only and does not invent a format.
- **Your department's teaching notes or revision sheets,** if you have them. Send your own material, not copied textbook chapters.

Once items 2 and 3 arrive, I write the seven knowledge packs (`content/packs/`). The RS reviewer then checks them.

## 4. The portrait: one character, 23 images

Until these arrive, the page shows the Socrates bust as a placeholder.

### Rules for the whole set

- Make all 23 images at **1024×1024**.
- Make them in **one tool**, for example Google Flow, as **edits of a single base image**.
- Framing, lighting, pose and background must stay pixel-identical. Only the named feature may change. If the head or camera moves between images, the set cannot be used.

### The base image

- **Character:** a fictional friar or priest of about 45–60. He must **not** look like any real person, pope or saint.
- **Framing:** head and shoulders, facing the camera, mouth closed, with a kind, neutral expression.
- **Background:** a plain, smooth, dark-charcoal gradient.
- **Face:** the mouth and lips must be fully visible, so a short beard at most and no hand near the face. No glasses.
- **Clothing:** hood down; a plain habit or clerical collar. A simple wooden cross is fine.
- **Position:** eyes at about y≈353 px and the mouth at about y≈562 px, with the face about as large as in the Socrates set. I can supply a guide overlay.

### The edits

| Group | Images |
|---|---|
| Base | `base` |
| Mouth (11) | `mouth_eh`, `mouth_ah`, `mouth_fv`, `mouth_ee`, `mouth_oo`, `mouth_rest_open`, `mouth_mid`, `mouth_o_soft`, `talk_smile`, `talk_stern` (a concerned, serious mouth), `smile_wry` (a gentle warm smile) |
| Eyes (6) | `eyes_half`, `eyes_closed`, `eyes_look_left`, `eyes_look_right`, `eyes_look_up`, `eyes_look_down` |
| Brows (4) | `brows_raised`, `brows_furrowed`, `brow_raise_left`, `brow_raise_right` |
| Mood (1) | `stern`: concerned or serious |
| Backdrop | A softly lit chapel, cloister or study at **16:9**, low detail. It is shown blurred. |

If it helps, I can write the exact prompt for each image.

## 5. Accounts and names

- **A new Anthropic Console workspace and key with a monthly spend limit.** Steps are in SETUP.md, step 2.
- **Your Cloudflare account** for the new `catholic-guide` Worker (SETUP.md, step 3).
- **A class code**, stored as the Worker secret `SESSION_CODE`.
- **The character's name.** "Brother Anselm" is a placeholder (`content/settings.json` → `characterName`).
- **Voice.** Phonon needs **no** key or account. Pick the voice on `voices.html`; the default is Hugh.
