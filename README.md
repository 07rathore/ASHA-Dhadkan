# ASHA-Dhadkan (आशा-धड़कन)

Voice-first heart-health triage and follow-up assistant for ASHA workers.
An ASHA speaks one sentence in Hindi / Hinglish / Bhojpuri / Maithili, for example
*"Kamla Devi, 58 saal, BP 160 by 100, chhati mein bharipan, saans phool rahi hai"*, and the app:

1. turns speech into text and extracts **name, age, BP, symptoms**
2. **reads the record back** in Hindi and asks only for what is missing or unclear
3. shows a **risk card** (low / medium / high) with a calm Hindi message
4. for high risk, prints a **PHC referral slip**
5. keeps a **follow-up list**, saved offline in the browser and synced when online

> Triage and paperwork assistant only. It never diagnoses, names medicines or gives doses.
> Every result carries: *"यह डॉक्टर की सलाह नहीं है। PHC में डॉक्टर से मिलें।"*

No build step, no backend, no API keys. Plain HTML/CSS/JS.

## Run locally
```bash
npm start            # or: python3 -m http.server 8000
# open http://localhost:8000 in Chrome
npm test             # parser, number words, dialect map, risk engine
```
The microphone only works on `https://` or `localhost`.

## Deploy (GitHub Pages, free HTTPS)
1. Push this folder to a **public** GitHub repo on branch `main`.
2. Repo **Settings → Pages → Source: GitHub Actions**.
3. The included workflow runs the tests, then publishes. Live link: `https://<user>.github.io/<repo>/`.

Any static host also works (Netlify/Vercel drag-and-drop of this folder).

## Using the mic
- Use **Chrome (desktop or Android)** for Hindi. Safari often returns no speech; Firefox has no speech recognition.
- Allow the microphone when asked. On macOS also check System Settings → Privacy & Security → Microphone → Chrome.
- Close other dictation apps (for example Wispr Flow) while testing; two apps cannot share the mic well.
- Browser speech recognition needs internet. If the mic fails, type in the text box or tap a demo button; the rest of the flow is identical.

## What is simulated in this prototype
- **PHC alert / referral is simulated.** The slip is printable and clearly labelled as a demo; nothing is sent to a real PHC.
- "Sync" is simulated with local storage; there is no server.
- **CardioSense AI** is a plug-in point (`runCardioSenseAI` in `js/risk.js`). It currently returns `null`, so the transparent rule-based triage is used.

## Triage rules (js/risk.js)
- High: BP ≥ 160 or ≥ 100 diastolic, **any chest pain/heaviness**, or breathlessness with raised BP or age > 50.
- Medium: BP ≥ 140/90, or breathlessness alone, or a combined score of 2+.
- Low: everything else.
These are demo rules for triage support, not clinical guidance; they should be reviewed by a clinician before real use.

## Third-party dependencies
| Dependency | Used for | Risk |
|---|---|---|
| Browser Web Speech API (Chrome) | Hindi speech to text, text to speech | Free, but Hindi accuracy varies, needs internet, Chrome-centric |
| GitHub Pages | Hosting | Free; no uptime guarantee |

## Structure
```
index.html  styles.css  manifest.json  sw.js
js/   dictionary.js  parser.js  risk.js  speech.js  storage.js  app.js
tests/test_logic.js
icons/
```
