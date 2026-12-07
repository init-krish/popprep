<p align="center">
  <a href="https://popprep.vercel.app"><img src="docs/images/home.jpg" alt="PopPrep home page: Pop the nerves. Land the offer." width="100%"></a>
</p>

# PopPrep

**Interview rehearsal buddy for campus placement — with a glow-up map that shows your skill gaps.**

| | |
|---|---|
| **Live demo** | [popprep.vercel.app](https://popprep.vercel.app) |
| **Course context** | IILM · Gen AI & Prompt Engineering · Topic 3 (employment skill-gap analysis) |
| **Team** | Unitron — Krishnan Madhuratnam, Adarsh Singh |
| **License** | [MIT](LICENSE) |

PopPrep walks you through a short mock interview in Tech, Business, or Law. You pick a role and company style, answer six questions by voice or keyboard, and get a **glow-up map**: strengths, conduct notes, skill gaps with a first step, study links, and a five-day plan. An animated interviewer speaks with server-side TTS (Edge). **Your camera never leaves the browser** — face and object checks use [MediaPipe](https://developers.google.com/mediapipe) on the device.

---

## Why PopPrep exists

Students often know they “did badly” in a mock interview but not **which skills** to fix before placement week. PopPrep ties every question to a role brief, scores the transcript with a small LLM, and returns actionable gaps instead of a single vague grade.

---

## Features

- **Four-step flow** — You → Interviewer → Room → Glow-up map  
- **Fields** — Technology, Business, Law (roles, courses, company briefs in `config/fields.js`)  
- **Voice** — Live captions in Chrome while you speak; optional Groq upload for a cleaner transcript  
- **Interviewer voice** — Edge TTS on the server (no extra key)  
- **Green room** — Webcam, mic, model load, “look at screen” before the strict room  
- **Integrity flags** — Missing face, extra face, phone / book / laptop, tab switch, paste, plus in-page cheating tools (injected panels, auto-filled answers, scripted clicks); strict mode adds full-screen sharing with snapshots for a person to review (practice mode can skip proctoring)  
- **Report** — Communication, depth, confidence, skill gaps, week plan, printable summary  

---

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI[index.html + app.js]
    Proctor[proctor.js MediaPipe]
    Voice[voice.js + Web Speech]
    UI --> Proctor
    UI --> Voice
  end
  subgraph Server
    API[Express server.js]
    TTS[Edge TTS]
    LLM[Groq chat, pool of keys]
    API --> TTS
    API --> LLM
  end
  UI -->|session /answer /summary| API
  Voice -->|optional audio| API
```

| Layer | What runs where |
|--------|------------------|
| Face & object detection | Browser (Face Landmarker + object detector, models cached) |
| Interview copy & report | Server: Groq (`openai/gpt-oss-120b`) through a pool of keys that fails over when one runs out |
| Speech synthesis | Server (`@andresaya/edge-tts`) |
| Sessions on Vercel | Stateless API; no local `data/results/` on serverless |

---

## Quick start (local)

```bash
git clone https://github.com/init-krish/popprep.git
cd popprep
npm install
cp .env.example .env   # add GROQ_API_KEYS
npm start              # http://localhost:3002
```

### Environment variables

| Variable | Required | Purpose |
|----------|----------|---------|
| `GROQ_API_KEYS` | Yes | One or more Groq keys, comma separated. Every call uses the key with the most quota left and moves to the next one when a key is rate limited. |
| `GROQ_MODEL` | No | Default `openai/gpt-oss-120b` (run with low reasoning effort) |
| `RATE_LIMIT` | No | Requests per visitor per minute, default 40 |
| `AI_DAILY_LIMIT` | No | AI calls per visitor per day, default 120 (an interview is about 10) |

**Never commit `.env`.** Use Vercel project secrets for production.

Optional: `bash scripts/push-keys.sh` copies keys from your local `.env` into Vercel (values are not echoed).

---

## Deploy (Vercel)

```bash
vercel env add GROQ_API_KEYS production   # paste the keys, comma separated
vercel --prod
```

The public site has no login. Set spending limits on your API keys.

### Anti-cheating limits
The interview room removes injected page panels and flags auto-filled answers, scripted clicks, shortcut keys, overridden focus checks and answers that repeat a hidden marker. Strict mode also asks for the entire screen to be shared and puts snapshots of it in the report for a person to review; it does not flag anything from the picture automatically. In strict mode questions are spoken and never written on screen, so tools that screenshot the question have nothing to read (a tool that records audio could still work). It also watches for known answer-tool shortcut keys and for the eyes going to the bottom-right corner right afterwards. It cannot see windows that hide themselves from screen capture, a second device or a determined tool that hides itself. For high-stakes exams use managed computers or a lockdown browser.

## Docker

```bash
docker compose up --build
```

---

## Project layout

```
config/fields.js      # Tech / Business / Law roles and briefs
config/personas.js    # Interviewer prompts
data/question_bank.json
public/
  index.html
  css/app.css
  js/app.js           # Flow and report UI
  js/proctor.js       # On-device checks
  js/guard.js         # Catches cheating tools inside the page
  js/screenwatch.js   # Strict mode: full-screen share and snapshots
  js/voice.js         # TTS playback + recording
  js/avatar.js        # Interviewer character
  js/resume.js        # PDF/TXT read in browser
server.js             # API routes
utils/                # Groq key pool, audio, conduct, resume helpers
```

---

## Customise content

Edit `config/fields.js` for new roles or companies, `data/question_bank.json` for question pools, and `config/personas.js` for interviewer tone.

---

## Related docs

- [`docs/AGENT_TECHNICAL.md`](docs/AGENT_TECHNICAL.md) — older agent notes (partially superseded; trust this README and `public/` for the current build)

---

## Acknowledgements

Face and object models from Google MediaPipe. Fonts: Bricolage Grotesque, DM Sans, Caveat.

Built by **Unitron** for open use. Issues and PRs welcome on GitHub.