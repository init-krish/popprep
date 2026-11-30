# Vibe Check v5 — Technical reference (for external agents)

> **Outdated since 2026-12-01:** the app was rebuilt (PopPrep UI, stateless API for Vercel, no embeddings). Trust `README.md`, `server.js` and `public/` over the sections below.

**Repo path (Kynvox project):** `/Users/krishnanmadhuratnam/vibe-check-v5/vibe-check-v5`  
**Kynvox project id:** `0eac58e3-08c9-4a5b-abeb-ab830234f673`  
**Default URL:** `http://localhost:3002` (`PORT` env, default `3002`)

This document is for AI agents (Cursor, Claude Code, Kynvox MCP, etc.) that need to run, extend, or demo the app without reading every source file.

---

## 1. What it is for

**Vibe Check v5** is a **self-hosted mock interview platform** aimed at **universities and placement cells**, not a generic consumer chat app.

| Audience | Purpose |
|----------|---------|
| Students | Practice timed mock interviews with strict personas before campus placements |
| Placement / faculty | Company-specific question banks, local result JSON logs, integrity snapshots |
| Institutions | Optional **local LLM** (Ollama, vLLM, LM Studio) so resumes and transcripts never leave campus hardware |

Core loop: **6 questions** per session → LLM interviewer in character → optional **voice answers (Whisper)** → **proctoring** (camera + tab focus) → **JSON score report** + disk export.

---

## 2. Tech stack

| Layer | Technology | Notes |
|-------|------------|--------|
| Runtime | Node.js 20.x | `package.json` scripts: `start`, `dev` (nodemon) |
| HTTP | Express 4 | REST JSON API + static `public/` |
| LLM client | `openai` npm SDK | OpenAI-compatible API; `AI_BASE_URL` for local servers |
| Speech → text | OpenAI `whisper-1` | `POST /api/transcribe`, multipart audio |
| Server embeddings | `@xenova/transformers` | **Xenova/all-MiniLM-L6-v2** (ONNX, runs in Node) |
| Browser ML | TensorFlow.js (CDN) | WebGL backend in a **Web Worker** |
| Face / gaze | `@tensorflow-models/face-landmarks-detection` | MediaPipe Face Mesh, `refineLandmarks: true` (iris) |
| Object cheat | `@tensorflow-models/coco-ssd` | Phones, laptops, books, etc. (every 10th frame) |
| Frontend | Vanilla JS + CSS | No React; domain-specific personas in `public/js/app.js` |
| Deploy | Docker + docker-compose | Port 3002, env for keys |

**Not in stack:** database, Redis, auth, WebSockets — sessions live in an in-memory `sessions` object on the Node process (lost on restart).

---

## 3. AI models (by role)

### 3.1 Interview brain (cloud or local)

| Setting | Env var | Default |
|---------|---------|---------|
| Chat model | `MODEL` | `gpt-4o-mini` |
| API key | `OPENAI_API_KEY` | Required unless `AI_BASE_URL` is set |
| Base URL | `AI_BASE_URL` | Optional (e.g. `http://localhost:11434/v1` for Ollama) |

**Uses:**

- `POST /api/session/start` — first question (max 150 tokens)
- `POST /api/session/answer` — follow-up questions (rolling last 3 Q/A turns)
- `POST /api/session/summary` — structured JSON rubric (`response_format: json_object`)
- `POST /api/session/model-answer` — 3 coaching bullets per question
- `POST /api/transcribe` — `whisper-1` on uploaded audio

### 3.2 Resume RAG (local, no API cost)

File: `utils/semantic.js`

1. Resume text chunked by paragraphs (`chunkText`).
2. Each chunk embedded with **all-MiniLM-L6-v2** (384-dim, mean-pooled, normalized).
3. On each answer turn, embed `lastQuestion + answer` and pick best chunk if cosine similarity **> 0.3**.
4. Best excerpt injected into the next LLM turn as `[RAG Retrieval - Candidate Resume Excerpt]`.

### 3.3 “I don’t know” routing (local)

Predefined fallback phrases embedded at server start (`FALLBACK_INTENTS`). Short answers (< 60 chars) compared to fallbacks; similarity **> 0.85** skips normal LLM follow-up and uses a canned recovery question.

### 3.4 Proctoring (browser only)

| Model | Where | Role |
|-------|--------|------|
| MediaPipe Face Mesh (TF.js) | `public/js/proctorWorker.js` | Face present, multi-face, head yaw via nose vs ear keypoints |
| COCO-SSD | Same worker | Detect banned objects (threshold 0.55) |
| Web Audio API | `app.js` | Background speech while not recording |

Violations call `POST /api/session/violation` with optional JPEG snapshot (base64) → `data/results/snapshots/`.

---

## 4. Session & API contract

All session routes expect JSON unless noted.

| Method | Path | Purpose |
|--------|------|---------|
| `POST` | `/api/session/start` | `{ name, role, interviewType, persona, about, company }` → `{ sessionId, firstQuestion }` |
| `POST` | `/api/session/answer` | `{ sessionId, answer }` → `{ done, nextQuestion? }` (stops at **6** answers) |
| `POST` | `/api/session/violation` | `{ sessionId, reason, image? }` |
| `POST` | `/api/session/summary` | `{ sessionId }` → score JSON + writes `data/results/<name>_<ts>.json` |
| `POST` | `/api/session/model-answer` | `{ sessionId, questionIndex }` → `{ bullets[] }` |
| `POST` | `/api/transcribe` | `multipart/form-data` field `audio` |

**Personas** (server: `config/personas.js`, UI: `DYNAMICS` in `app.js`):  
`Friendly HR`, `Apathetic Startup Founder`, `Brutal Tech Lead`, `Fortune 500 Exec`, `Ruthless VC`, `Senior Partner`, `Strict Judge`.

**Company styles** adjust system prompt (`COMPANIES` + optional `data/question_bank.json` keys matching company dropdown).

---

## 5. Placement customization

**`data/question_bank.json`** — map company label → array of strings. If the student picks that company, the system prompt includes a **CRITICAL INSTRUCTION** to ask at least one listed question.

**Results:**

- Transcript + summary: `data/results/<safe_name>_<timestamp>.json`
- Proctor snapshots: `data/results/snapshots/<sessionId>_<timestamp>.jpg`

---

## 6. Frontend flow (for demos)

1. **Setup** — domain (Tech / Business / Law), course, role, focus, company, resume text or `.txt` upload.
2. **Persona** — pick interviewer card (themes via CSS variables).
3. **Interview** — 6 questions; text or mic; STAR hints and filler-word counters client-side.
4. **Proctoring panel** — camera required for full experience; exam lockdown (blur/tab/copy).
5. **Summary** — LLM scores merged with **integrity penalty** (tab switch, cheat events, focus %).

---

## 7. How to run (agents)

```bash
cd /Users/krishnanmadhuratnam/vibe-check-v5/vibe-check-v5
# .env must define OPENAI_API_KEY and/or AI_BASE_URL
npm run start
# → http://localhost:3002
```

Docker: `docker compose up --build` (see `docker-compose.yml`).

**Demo tips:** Chrome, grant camera + microphone; fill **Target Role**; choose persona; avoid alt-tabbing during interview (tab-switch violations are intentional for the teacher demo).

---

## 8. Security & limits (honest)

- No authentication; anyone on the network can hit APIs if the port is exposed.
- Sessions are **process memory only** — not suitable for multi-instance load balancing without redesign.
- Proctoring is **heuristic** (not exam-industry certified); good for training and awareness, not legal proctoring claims.
- Secrets belong in `.env` only — never commit keys.

---

## 9. Key files map

| File | Responsibility |
|------|----------------|
| `server.js` | Express app, sessions, OpenAI calls, violation storage |
| `config/personas.js` | Interviewer system-prompt personas + company blurbs |
| `utils/semantic.js` | MiniLM embeddings, cosine similarity, resume chunks |
| `data/question_bank.json` | Placement-driven mandatory questions |
| `public/index.html` | UI shell, TF.js script tags |
| `public/js/app.js` | UX, API client, proctoring orchestration, scoring UI |
| `public/js/proctorWorker.js` | TF.js models off main thread |
| `README.md` | User-facing quick start |
| `docs/AGENT_TECHNICAL.md` | This file |

---

## 10. Relation to Kynvox / Kyra

Registered in Kynvox as project **vibe-check-v5** (JavaScript). Brain note **“Start VibeCheck v5 for Cursor”** documents demo intent for agents. This app is **separate from** the Kynvox desktop app (`devshelf`); agents should use this repo path when editing or running Vibe Check, not `Downloads/devshelf`.

---

*Last updated: 2026-11-17. Maintainer: project owner; agents should verify `package.json` and `server.js` if this doc drifts.*