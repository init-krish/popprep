require('dotenv').config();
const express  = require('express');
const cors     = require('cors');
const path     = require('path');
const fs       = require('fs');
const os       = require('os');
const multer   = require('multer');
const { OpenAI } = require('openai');
const crypto   = require('crypto');

const app = express();
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.static(path.join(__dirname, 'public')));

if (!process.env.OPENAI_API_KEY && !process.env.AI_BASE_URL) {
  console.error('❌  Missing OPENAI_API_KEY or AI_BASE_URL in .env');
  process.exit(1);
}

const openaiConfig = { apiKey: process.env.OPENAI_API_KEY || 'local-llm-dummy-key' };
if (process.env.AI_BASE_URL) openaiConfig.baseURL = process.env.AI_BASE_URL;

const openai   = new OpenAI(openaiConfig);
const MODEL    = process.env.MODEL || 'gpt-4o-mini';
const MAX_Q    = 6;
const sessions = {};
const upload   = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024 } });

const { PERSONAS, COMPANIES } = require('./config/personas');
const semantic = require('./utils/semantic');
semantic.initModel();

const FALLBACK_INTENTS = ["I don't know", "I am not sure", "can you repeat that", "skip this question", "no idea"];
let fallbackEmbeddings = [];
setTimeout(async () => {
  fallbackEmbeddings = await Promise.all(FALLBACK_INTENTS.map(i => semantic.getEmbedding(i)));
}, 2000);

let QUESTION_BANK = {};
try {
  QUESTION_BANK = require('./data/question_bank.json');
} catch (e) {
  console.log('No question bank found. Using default behavior.');
}

app.post('/api/session/start', async (req, res) => {
  try {
    const { name, role, interviewType, persona, about, company } = req.body;
    if (!role || !persona) return res.status(400).json({ error: 'role and persona required' });

    const sessionId   = crypto.randomUUID();
    const companyCtx  = COMPANIES[company] || '';
    const preAsked    = QUESTION_BANK[company];
    const preAskedCtx = preAsked && preAsked.length > 0 
      ? `CRITICAL INSTRUCTION: You MUST ask at least one of the following exact questions during this interview: ${JSON.stringify(preAsked)}.` 
      : '';
    const personaPrompt = PERSONAS[persona] || PERSONAS['Friendly HR'];
    
    const systemPrompt =
      `${personaPrompt} ` +
      `Candidate name: ${name || 'the candidate'}. Role applied for: ${role}. ` +
      `Interview focus: ${interviewType || 'Mixed'}. ` +
      (companyCtx ? `Company style: ${companyCtx} ` : '') +
      (preAskedCtx ? ` ${preAskedCtx} ` : '');

    // Phase 3: Resume RAG prep
    let resumeChunks = semantic.chunkText(about);
    let resumeEmbeddings = [];
    if (resumeChunks.length > 0) {
      resumeEmbeddings = await Promise.all(resumeChunks.map(c => semantic.getEmbedding(c)));
    }
    const initialRag = resumeChunks.length > 0 ? `Resume excerpt: ${resumeChunks[0]}` : '';

    const r = await openai.chat.completions.create({
      model: MODEL,
      max_tokens: 150,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: `${initialRag}\n\nBegin the interview. Ask question 1 only. Stay strictly in character. One question, max 2 sentences.` }
      ]
    });

    sessions[sessionId] = {
      name, role, interviewType, persona, company,
      systemPrompt, qa: [], lastQuestion: r.choices[0].message.content.trim(), createdAt: Date.now(),
      resumeChunks, resumeEmbeddings, violations: []
    };

    res.json({ sessionId, firstQuestion: sessions[sessionId].lastQuestion });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/session/answer', async (req, res) => {
  try {
    const { sessionId, answer } = req.body;
    const s = sessions[sessionId];
    if (!s) return res.status(400).json({ error: 'Session not found' });

    // Phase 2: Semantic Intent Routing
    if (answer.length < 60 && fallbackEmbeddings.length > 0) {
      const ansEmb = await semantic.getEmbedding(answer);
      let isFallback = false;
      for (const fEmb of fallbackEmbeddings) {
        if (semantic.cosineSimilarity(ansEmb, fEmb) > 0.85) { isFallback = true; break; }
      }
      if (isFallback) {
        s.qa.push({ question: s.lastQuestion, answer });
        const fallbacks = [
          "That's okay. Let's move on. Tell me about your most challenging project.",
          "No problem. We can skip that. What's a technology you've been excited to learn recently?",
          "Don't worry about it. Let's pivot: how do you handle disagreements in a team?"
        ];
        s.lastQuestion = fallbacks[Math.floor(Math.random()*fallbacks.length)];
        if (s.qa.length >= MAX_Q) return res.json({ done: true });
        return res.json({ done: false, nextQuestion: s.lastQuestion });
      }
    }

    s.qa.push({ question: s.lastQuestion, answer });
    if (s.qa.length >= MAX_Q) return res.json({ done: true });

    // Phase 3: Resume RAG Retrieval
    let bestChunk = "";
    if (s.resumeChunks && s.resumeChunks.length > 0) {
      const contextEmb = await semantic.getEmbedding(s.lastQuestion + " " + answer);
      let bestScore = -1, bestIdx = -1;
      for (let i = 0; i < s.resumeEmbeddings.length; i++) {
        const score = semantic.cosineSimilarity(contextEmb, s.resumeEmbeddings[i]);
        if (score > bestScore) { bestScore = score; bestIdx = i; }
      }
      if (bestScore > 0.3) bestChunk = s.resumeChunks[bestIdx];
    }

    const history = s.qa.slice(-3).flatMap(p => [
      { role: 'assistant', content: p.question },
      { role: 'user',      content: p.answer },
    ]);

    const ragContext = bestChunk ? `[RAG Retrieval - Candidate Resume Excerpt]: ${bestChunk}` : '';

    const r = await openai.chat.completions.create({
      model: MODEL,
      max_tokens: 150,
      messages: [
        { role: 'system', content: s.systemPrompt },
        ...history,
        { role: 'system', content: `${ragContext}\n\nThis is turn ${s.qa.length + 1} of ${MAX_Q}. Ask ONE question only, max 2 sentences.` }
      ]
    });

    s.lastQuestion = r.choices[0].message.content.trim();
    res.json({ done: false, nextQuestion: s.lastQuestion });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/session/violation', (req, res) => {
  try {
    const { sessionId, reason, image } = req.body;
    const s = sessions[sessionId];
    if (!s) return res.status(400).json({ error: 'Session not found' });

    const snapDir = path.join(__dirname, 'data', 'results', 'snapshots');
    if (!fs.existsSync(snapDir)) fs.mkdirSync(snapDir, { recursive: true });

    const snapName = `${sessionId}_${Date.now()}.jpg`;
    const snapPath = path.join(snapDir, snapName);
    
    if (image) {
      const base64Data = image.replace(/^data:image\/\w+;base64,/, '');
      fs.writeFileSync(snapPath, base64Data, 'base64');
      s.violations.push({ reason, timestamp: Date.now(), snapshotFile: snapName });
    }

    res.json({ success: true });
  } catch (e) {
    console.error('Snapshot save error:', e);
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/session/summary', async (req, res) => {
  try {
    const { sessionId } = req.body;
    const s = sessions[sessionId];
    if (!s) return res.status(400).json({ error: 'Session not found' });

    const transcript = s.qa.map((p, i) => `Q${i + 1}: ${p.question}\nA: ${p.answer}`).join('\n\n');

    const r = await openai.chat.completions.create({
      model: MODEL,
      messages: [
        { role: 'system', content:
            'You are a strict interview coach. Return ONLY valid JSON. ' +
            'Schema: {"overallScore":number,"subScores":{"communication":number,"depth":number,"confidence":number},' +
            '"questionBreakdown":[{"index":number,"score":number,"critique":"max 15 words","tag":"Strong|Average|Weak"}],' +
            '"strengths":["string","string"],"improvements":["string","string"]}. ' +
            'Scores 0-100.' },
        { role: 'user', content: `Persona:${s.persona}\nRole:${s.role}\n\n${transcript}` },
      ],
      response_format: { type: "json_object" }
    });

    const summary = JSON.parse(r.choices[0].message.content.trim());
    if (summary.questionBreakdown) {
      summary.questionBreakdown = summary.questionBreakdown.map((bd, i) => ({
        ...bd, question: s.qa[i]?.question || '', answer: s.qa[i]?.answer || '',
      }));
    }

    // Phase 3: Save to disk for college admins
    try {
      const resultData = { sessionInfo: s, summary, timestamp: Date.now() };
      const safeName = (s.name || 'unknown').replace(/[^a-z0-9]/gi, '_').toLowerCase();
      const fileName = path.join(__dirname, 'data', 'results', `${safeName}_${Date.now()}.json`);
      fs.writeFileSync(fileName, JSON.stringify(resultData, null, 2));
    } catch(err) {
      console.error('Failed to save interview result', err);
    }

    res.json(summary);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/session/model-answer', async (req, res) => {
  try {
    const { sessionId, questionIndex } = req.body;
    const s  = sessions[sessionId];
    const qa = s.qa[questionIndex];

    const r = await openai.chat.completions.create({
      model: MODEL,
      messages: [
        { role: 'system', content: 'Interview coach. Give exactly 3 numbered bullet points for a strong answer. Max 20 words each.' },
        { role: 'user', content: `Role: ${s.role}\nQuestion: ${qa.question}\nCandidate said: "${qa.answer}"\nGive 3 ideal answer bullets:` }
      ]
    });

    const bullets = r.choices[0].message.content.trim().split('\n').filter(l => l.trim())
      .map(l => l.replace(/^[\d.)\-•*\s]+/, '').trim()).filter(l => l.length > 5).slice(0, 3);
    res.json({ bullets });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/transcribe', upload.single('audio'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No audio received' });
  const mime = req.file.mimetype || 'audio/webm';
  const ext = mime.includes('ogg') ? '.ogg' : mime.includes('mp4') ? '.mp4' : '.webm';
  const tmpPath = path.join(os.tmpdir(), `vibe_${Date.now()}${ext}`);

  try {
    fs.writeFileSync(tmpPath, req.file.buffer);
    const t = await openai.audio.transcriptions.create({ file: fs.createReadStream(tmpPath), model: 'whisper-1' });
    res.json({ text: t.text });
  } catch (e) { res.status(500).json({ error: e.message }); } finally { try { fs.unlinkSync(tmpPath); } catch {} }
});

const PORT = process.env.PORT || 3002;
app.listen(PORT, () => console.log(`✅  Running → http://localhost:${PORT}\n`));