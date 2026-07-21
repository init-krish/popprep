# ⚡ Vibe Check v5 - Enterprise Edition

![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)
![Node.js](https://img.shields.io/badge/Node.js-20.x-green.svg)
![Local LLM Compatible](https://img.shields.io/badge/LLM-Local_&_OpenAI-blue.svg)
![TensorFlow.js](https://img.shields.io/badge/TensorFlow.js-Models-orange.svg)

Vibe Check v5 is a **Self-Hosted AI Mock Interview Platform** specifically designed for **Universities and Placement Cells**. 

Unlike generic B2C interview apps, Vibe Check empowers institutions to maintain 100% student data privacy using Local LLMs, run their own custom question banks based on visiting companies, and track student performance through persistent local logging.

---

## ✨ Enterprise Features

- **🔒 100% Data Privacy (Local LLM Support)**: Seamlessly point the backend to `Ollama`, `vLLM`, or `LM Studio` to run interviews entirely on your university's hardware. No student resumes or transcripts are sent to third parties.
- **📚 Custom Placement Curriculums**: Use the `data/question_bank.json` to define "Pre-Asked Questions" for specific companies (e.g., Google, Amazon, TCS). The AI is dynamically instructed to weave these into the student's interview.
- **📈 Student Analytics Logging**: Every completed interview generates a detailed JSON report in `data/results/`, capturing the full transcript, STAR method scores, and proctoring violations for placement cell review.
- **👁️ Exam-Grade Proctoring**: 
  - Real-time 6-Point Face Tracking.
  - Tab switching and window blur detection.
  - Cheat-prevention with automatic penalty scoring.

## 🚀 Quick Start (Docker)

Run the application seamlessly using Docker Compose.

```bash
# 1. Clone the repository
git clone https://github.com/krishnanmadhuratnam/vibe-check-v5.git
cd vibe-check-v5

# 2. Configure AI Backend
# For OpenAI:
export OPENAI_API_KEY="sk-proj-..."
# OR for Local LLM (e.g. Ollama):
export OPENAI_API_KEY="dummy"
export AI_BASE_URL="http://host.docker.internal:11434/v1"

# 3. Build and Start
docker compose up --build
```
> The app will be available at http://localhost:3002

## ⚙️ Configuration for Colleges

### Custom Question Banks
Edit `data/question_bank.json` to add or modify questions for visiting companies:
```json
{
  "Google/FAANG": [
    "Explain the Event Loop in detail",
    "Design a scalable URL shortener"
  ]
}
```

### Accessing Student Results
When a student finishes an interview, their detailed score breakdown and transcript are saved to the server. You can find them under:
`data/results/<student_name>_<timestamp>.json`

## 🏗️ Architecture & Stack

- **Frontend**: Vanilla JavaScript, CSS3 Variables, TensorFlow.js (`face-detection`, `coco-ssd`).
- **Backend**: Node.js, Express.js.
- **AI Integration**: OpenAI SDK (Compatible with any OpenAI API format).

## 📄 License
This project is licensed under the [MIT License](LICENSE).
