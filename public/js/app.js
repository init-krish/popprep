/* ═══════════════════════════════════════════════
   DOMAIN / DYNAMIC FORM LOGIC
═══════════════════════════════════════════════ */
const DYNAMICS = {
  Tech: {
    courses: ['B.Tech CS', 'B.Tech AI & ML', 'B.Tech ECE', 'B.Tech Robotics', 'M.Tech', 'BCA', 'MCA'],
    types: ['Mixed', 'Technical', 'Behavioral', 'System Design'],
    personas: [
      { id: 'Friendly HR', cls: 'persona-hr', icon: '👔', tag: 'Culture & Soft Skills', desc: 'Wants you to succeed. Focuses on journey and teamwork.', quote: 'Just take a deep breath and tell me about your background! 🌟' },
      { id: 'Apathetic Startup Founder', cls: 'persona-founder', icon: '🚀', tag: 'Impact & Speed', desc: 'Barely paying attention. Impress them fast or lose them forever.', quote: "Yeah hey. I've got VC meetings all day. Why should I care about your resume?" },
      { id: 'Brutal Tech Lead', cls: 'persona-techlead', icon: '🧑‍💻', tag: 'Precision & Depth', desc: 'Will roast your logic and question every architecture choice you\'ve made.', quote: 'Why use an array there? Walk me through the time complexity.' }
    ]
  },
  Business: {
    courses: ['BBA', 'MBA', 'B.Com', 'M.Com'],
    types: ['Mixed', 'Case Study', 'Behavioral', 'Market Sizing'],
    personas: [
      { id: 'Friendly HR', cls: 'persona-hr', icon: '👔', tag: 'Culture & Soft Skills', desc: 'Wants you to succeed. Focuses on journey and teamwork.', quote: 'Just take a deep breath and tell me about your background! 🌟' },
      { id: 'Fortune 500 Exec', cls: 'persona-founder', icon: '📈', tag: 'Strategy & Scale', desc: 'Pragmatic and ROI-focused. Cares about scale and bottom-line impact.', quote: 'That sounds nice, but how does this drive revenue globally?' },
      { id: 'Ruthless VC', cls: 'persona-techlead', icon: '💼', tag: 'Grill & Drill', desc: 'Aggressive and skeptical. Tears apart your business models and metrics.', quote: 'Your unit economics make absolutely no sense to me. Justify them.' }
    ]
  },
  Law: {
    courses: ['LLB', 'BBA LLB', 'BA LLB', 'LLM'],
    types: ['Mixed', 'Case Law Analysis', 'Behavioral', 'Moot Court Prep'],
    personas: [
      { id: 'Friendly HR', cls: 'persona-hr', icon: '👔', tag: 'Culture & Soft Skills', desc: 'Wants you to succeed. Focuses on journey and teamwork.', quote: 'Just take a deep breath and tell me about your background! 🌟' },
      { id: 'Senior Partner', cls: 'persona-founder', icon: '🏛️', tag: 'Detail & Billables', desc: 'Prestigious and demanding. Expects absolute perfection in legal reasoning.', quote: "Don't guess. Cite the exact precedent that supports your claim." },
      { id: 'Strict Judge', cls: 'persona-techlead', icon: '⚖️', tag: 'Rules of Evidence', desc: 'Intimidating, no-nonsense. Cuts you off if you waffle.', quote: "Counsel, get to the point. We are wasting the court's time." }
    ]
  }
};

function updateFormDynamics() {
  const domain = $('i-domain').value;
  const data = DYNAMICS[domain];
  $('i-course').innerHTML = data.courses.map(c => `<option value="${c}">${c}</option>`).join('');
  $('i-type').innerHTML = data.types.map(t => `<option value="${t}">${t}</option>`).join('');
  $('persona-grid-container').innerHTML = data.personas.map(p => `
    <div class="persona-card" data-persona="${p.id}" data-cls="${p.cls}" onclick="selectPersona(this)">
      <span class="p-emoji">${p.icon}</span>
      <div class="p-name">${p.id}</div>
      <div class="p-tag">${p.tag}</div>
      <div class="p-desc">${p.desc}</div>
      <div class="p-quote">"${p.quote}"</div>
    </div>
  `).join('');
  G.persona = null;
  $('btn-start').disabled = true;
}

window.addEventListener('DOMContentLoaded', () => {
  $('i-name').value = "Krishnan Madhuratnam";
  updateFormDynamics();
});

function handleResumeUpload(e) {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = evt => { $('i-about').value = evt.target.result; toast('Resume loaded!', 2000); };
  reader.readAsText(file);
}

/* ═══════════════════════════════════════════════
   STATE
═══════════════════════════════════════════════ */
const G = {
  name:'', role:'', type:'', company:'', domain:'', course:'',
  persona:null, theme:'persona-hr',
  sessionId:null, currentQ:0,
  fillers:{um:0,uh:0,like:0,basically:0,actually:0},
  sessionTick:null, sessionStart:null,
  ansTick:null, ansStart:null, done:false,
  recorder:null, chunks:[], recording:false, mimeType:'',
  camStream:null, faceTick:null, objectTick:null,
  modelsLoaded:false, pwCollapsed:false,
  interviewActive: false,
  procStats: { totalTicks:0, away:0, cheat:0, tabSwitches:0, lookLeft:0, lookRight:0 }
};
const circumference = 408.41;

// ── AI Models ──
let faceDetector = null;
let cocoModel    = null;

const $   = id => document.getElementById(id);
const esc = s  => { const d=document.createElement('div'); d.textContent=s; return d.innerHTML; };
const fmt = s  => `${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;

function showView(id) {
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  $(id).classList.add('active');
}
function loading(on, msg='Thinking…') { $('loading').classList.toggle('show',on); $('load-msg').textContent=msg; }
function toast(msg, d=3800) { const t=$('toast'); t.textContent=msg; t.style.display='block'; clearTimeout(t._t); t._t=setTimeout(()=>t.style.display='none',d); }

async function api(url, body) {
  const r = await fetch(url, {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)});
  const d = await r.json();
  if (!r.ok) throw new Error(d.error||'Server error');
  return d;
}

/* ═══════════════════════════════════════════════
   SETUP FORM
═══════════════════════════════════════════════ */
$('setup-form').addEventListener('submit', e => {
  e.preventDefault();
  G.name    = $('i-name').value.trim();
  G.domain  = $('i-domain').value;
  G.course  = $('i-course').value;
  G.role    = $('i-role').value.trim();
  G.type    = $('i-type').value;
  G.company = $('i-company').value;
  G.about   = $('i-about').value.trim();
  showView('view-persona');
});

function selectPersona(card) {
  document.querySelectorAll('.persona-card').forEach(c => c.classList.remove('selected'));
  card.classList.add('selected');
  G.persona = card.dataset.persona;
  G.theme   = card.dataset.cls;
  document.body.className = G.theme;
  $('btn-start').disabled = false;
}

/* ═══════════════════════════════════════════════
   START INTERVIEW
═══════════════════════════════════════════════ */
async function startInterview() {
  if (!G.persona) return;
  const ICONS = {'Friendly HR':'👔','Apathetic Startup Founder':'🚀','Brutal Tech Lead':'🧑‍💻','Fortune 500 Exec':'📈','Ruthless VC':'💼','Senior Partner':'🏛️','Strict Judge':'⚖️'};
  const icon  = ICONS[G.persona]||'🤖';

  $('trans-avatar').textContent = icon;
  $('trans-title').innerHTML = `Connecting to <span style="color:var(--accent)">${G.persona}</span>...`;
  showView('view-transition');

  try {
    const combinedRole = `${G.domain} Student in ${G.course} applying for ${G.role}`;
    const d = await api('/api/session/start', {
      name:G.name, role:combinedRole, interviewType:G.type,
      persona:G.persona, company:G.company, about:G.about
    });

    G.sessionId  = d.sessionId;
    G.currentQ   = 0;
    G.done       = false;
    G.fillers    = {um:0,uh:0,like:0,basically:0,actually:0};
    G.procStats  = {totalTicks:0, away:0, cheat:0, tabSwitches:0, lookLeft:0, lookRight:0};

    $('ch-icon').textContent = icon;
    $('ch-name').textContent = G.persona;
    $('ch-role').textContent = `${G.role} · ${G.course}`;
    $('msgs').innerHTML = '';
    updateFillers(); resetSTAR();

    setTimeout(() => {
      clearInterval(G.sessionTick);
      G.sessionStart = Date.now();
      G.sessionTick  = setInterval(() => $('st-timer').textContent = fmt(Math.floor((Date.now()-G.sessionStart)/1000)), 1000);
      showView('view-interview');
      G.interviewActive = true;
      lockExamProtocol();   // 🔒 Engage exam-grade lockdown
      startProctoring();    // 📷 Start camera + AI
      addQ(d.firstQuestion);
    }, 2500);

  } catch(e) { showView('view-setup'); toast(e.message); }
}

/* ═══════════════════════════════════════════════
   🔒 EXAM PROTOCOL — FULL LOCKDOWN
   No copy-paste, no right-click, no keyboard cheats,
   no tab switching, window blur detection.
═══════════════════════════════════════════════ */
let violationCount = 0;
let snapshotCount = 0;

async function captureViolationSnapshot(reason) {
  if (!G.interviewActive || G.done || snapshotCount >= 10 || !G.sessionId) return;
  snapshotCount++;

  const v = $('pw-video');
  const c = $('pw-canvas');
  if (!v || !c) return;

  const offC = document.createElement('canvas');
  offC.width = v.videoWidth || 320;
  offC.height = v.videoHeight || 240;
  const ctx = offC.getContext('2d');

  ctx.drawImage(v, 0, 0, offC.width, offC.height);
  ctx.drawImage(c, 0, 0, offC.width, offC.height);

  const b64 = offC.toDataURL('image/jpeg', 0.8);
  try {
    await api('/api/session/violation', { sessionId: G.sessionId, reason, image: b64 });
  } catch(e) { console.error('Snap error', e); }
}

function recordViolation(reason) {
  if (!G.interviewActive || G.done) return;
  violationCount++;
  G.procStats.tabSwitches++;
  G.procStats.cheat += 2;

  $('viol-counter').textContent = `Violation #${violationCount}`;
  $('cheat-overlay').classList.add('show');
  addAlert(`🚨 ${reason}`);
  setTimeout(() => $('cheat-overlay').classList.remove('show'), 2800);
  
  captureViolationSnapshot(reason);
}

/* ═══════════════════════════════════════════════
   CHAT LOGIC
═══════════════════════════════════════════════ */
function addQ(text) {
  G.currentQ++;
  const pct = (G.currentQ/6)*100;
  $('st-prog').textContent = `${G.currentQ} / 6`;
  $('pb-fill').style.width = pct+'%';
  $('q-pill').textContent  = `Q ${G.currentQ} of 6`;

  const m = $('msgs');
  const b = document.createElement('div');
  b.className = 'msg msg-ai';
  b.innerHTML = `<div class="q-num">Question ${G.currentQ} of 6</div>${esc(text)}`;
  m.appendChild(b); m.scrollTop = m.scrollHeight;

  G.ansStart = Date.now();
  clearInterval(G.ansTick);
  G.ansTick = setInterval(updateAnsTimer, 500);
  $('ans-input').disabled = false; $('send-btn').disabled = false;
  $('ans-input').focus();
}

function addA(text) {
  const m = $('msgs');
  const b = document.createElement('div');
  b.className = 'msg msg-user'; b.textContent = text;
  m.appendChild(b); m.scrollTop = m.scrollHeight;
}

function showTyping() {
  const m = $('msgs');
  const b = document.createElement('div');
  b.className = 'typing-wrap show'; b.id = 'typing';
  b.innerHTML = '<div class="dot"></div><div class="dot"></div><div class="dot"></div>';
  m.appendChild(b); m.scrollTop = m.scrollHeight;
}
function hideTyping() { $('typing')?.remove(); }

const FILL_WORDS = ['um','uh','like','basically','actually'];
function countFillers(t) {
  const l = t.toLowerCase();
  FILL_WORDS.forEach(w => { const m=l.match(new RegExp(`\\b${w}\\b`,'gi')); if(m) G.fillers[w]=(G.fillers[w]||0)+m.length; });
}
function updateFillers() {
  FILL_WORDS.forEach(w => { const n=G.fillers[w]||0; const e=$('fw-'+w); if(e){e.textContent=n;e.classList.toggle('hot',n>=3);} });
}

const STAR = {
  S:['situation','context','background','when i','at my','we were'],
  T:['task','goal','objective','responsible','needed to','had to','my job'],
  A:['action','i decided','i implemented','i built','i created','i led','i reached'],
  R:['result','outcome','impact','achieved','increased','reduced','improved','as a result'],
};
function detectSTAR(t) {
  const l = t.toLowerCase();
  Object.keys(STAR).forEach(k => $('sb-'+k).classList.toggle('lit', STAR[k].some(kw => l.includes(kw))));
}
function resetSTAR() { ['S','T','A','R'].forEach(k => $('sb-'+k).classList.remove('lit')); }

function updateAnsTimer() {
  if (!G.ansStart) return;
  const sec  = Math.floor((Date.now()-G.ansStart)/1000);
  const fill = $('ab-fill'), lbl = $('st-ans');
  if (sec < 20)      { fill.style.width=(sec/20*40)+'%'; fill.style.background='#ff5757'; lbl.textContent='Too Short'; lbl.className='sc-val d'; }
  else if (sec<=90)  { fill.style.width=(40+(sec-20)/70*50)+'%'; fill.style.background='var(--accent)'; lbl.textContent='Good ✓'; lbl.className='sc-val a'; }
  else               { fill.style.width='93%'; fill.style.background='#f5a623'; lbl.textContent='Too Long'; lbl.className='sc-val w'; }
}

async function sendAnswer() {
  if (G.done) return;
  const ta  = $('ans-input');
  const ans = ta.value.trim();
  if (!ans) return;

  ta.value=''; ta.disabled=true; $('send-btn').disabled=true;
  clearInterval(G.ansTick); G.ansStart=null;
  countFillers(ans); updateFillers(); detectSTAR(ans);
  addA(ans); showTyping();

  try {
    const d = await api('/api/session/answer', {sessionId:G.sessionId, answer:ans});
    hideTyping();
    if (d.done) {
      G.done=true; G.interviewActive=false;
      clearInterval(G.sessionTick);
      loading(true, 'Analysing your performance…');
      await doSummary();
      loading(false);
    } else {
      addQ(d.nextQuestion); resetSTAR();
    }
  } catch(e) { hideTyping(); ta.disabled=false; $('send-btn').disabled=false; toast(e.message); }
}

$('send-btn').addEventListener('click', sendAnswer);
$('ans-input').addEventListener('keydown', e => { if (e.key==='Enter' && e.ctrlKey) { e.preventDefault(); sendAnswer(); } });
$('ans-input').addEventListener('input', e => detectSTAR(e.target.value));

/* ── Mic / Voice ── */
function getBestMime() {
  return ['audio/webm;codecs=opus','audio/webm','audio/ogg;codecs=opus','audio/mp4','audio/wav']
    .find(t => MediaRecorder.isTypeSupported(t))||'';
}

$('mic-btn').addEventListener('click', async () => {
  if (G.recording) { G.recorder.stop(); return; }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({audio:true, video:false});
    G.mimeType=''; G.chunks=[];
    G.mimeType = getBestMime();
    G.recorder = new MediaRecorder(stream, G.mimeType?{mimeType:G.mimeType}:{});
    G.recorder.ondataavailable = e => { if(e.data&&e.data.size>0) G.chunks.push(e.data); };
    G.recorder.onstop = async () => {
      stream.getTracks().forEach(t=>t.stop());
      G.recording=false; setMicState('transcribing');
      const mime = G.mimeType||'audio/webm';
      const ext  = mime.includes('ogg')?'.ogg':mime.includes('mp4')?'.mp4':'.webm';
      const blob = new Blob(G.chunks, {type:mime});
      const form = new FormData(); form.append('audio', blob, 'recording'+ext);
      try {
        const r = await fetch('/api/transcribe', {method:'POST', body:form});
        const d = await r.json();
        if (d.text) { const ta=$('ans-input'); ta.value=(ta.value+' '+d.text).trim(); detectSTAR(ta.value); countFillers(d.text); updateFillers(); }
        else toast('No speech detected');
      } catch(e) { toast('Transcription failed: '+e.message); }
      setMicState('idle');
    };
    G.recorder.start(200); G.recording=true; setMicState('recording');
  } catch(e) { toast('Mic error: '+e.message); }
});

function setMicState(state) {
  const btn = $('mic-btn');
  btn.className = 'icon-btn'+(state==='recording'?' recording':state==='transcribing'?' transcribing':'');
  btn.textContent = state==='recording'?'⏹':state==='transcribing'?'⏳':'🎤';
}

/* ═══════════════════════════════════════════════
   📷 PROCTORING — FIXED FACE DETECTION ENGINE
   Uses @tensorflow-models/face-detection (MediaPipe)
   6 keypoints: rightEye, leftEye, noseTip,
                mouthCenter, rightEarTragion, leftEarTragion
   Nose deviation from ear midpoint → accurate head-turn detection
═══════════════════════════════════════════════ */
let proctorWorker = null;
let pwCanvasCtx = null;
let pwOffCanvas = null;
let proctorFrameId = 0;

async function startProctoring() {
  const pw = $('pw'); pw.classList.add('show');

  try {
    G.camStream = await navigator.mediaDevices.getUserMedia({video:{width:320,height:240,facingMode:'user'},audio:true});
    const v = $('pw-video'); v.srcObject = G.camStream;
    await v.play();
  } catch(e) {
    setLed('warn');
    $('pw-body').innerHTML = `<div class="pw-no-cam">📵 Camera access denied.<br>Grant permission.</div>`;
    return;
  }

  setupAudioProctoring(G.camStream);

  $('pw-stxt').textContent = 'Booting AI Worker…';
  proctorWorker = new Worker('js/proctorWorker.js');
  proctorWorker.onmessage = handleWorkerMessage;
  proctorWorker.postMessage({ type: 'INIT' });
}

function handleWorkerMessage(e) {
  const d = e.data;
  if (d.type === 'STATUS') {
    $('pw-stxt').textContent = d.msg;
  } else if (d.type === 'READY') {
    G.modelsLoaded = true;
    setLed('ok');
    $('pw-stxt').textContent = '✅ Proctoring Active (30 FPS)';
    G.faceTick = setInterval(sendFrameToWorker, 100);
  } else if (d.type === 'RESULT') {
    processWorkerResults(d.faces, d.objects);
  } else if (d.type === 'ERROR') {
    setLed('warn');
    $('pw-stxt').textContent = '⚠️ AI Worker Failed';
    G.faceTick = setInterval(runFaceTrackingFallback, 1500);
  }
}

function sendFrameToWorker() {
  if (!G.modelsLoaded || !proctorWorker) return;
  const v = $('pw-video');
  if (!v || v.readyState < 2) return;

  if (!pwOffCanvas) {
    pwOffCanvas = document.createElement('canvas');
    pwOffCanvas.width = v.videoWidth || 320;
    pwOffCanvas.height = v.videoHeight || 240;
    pwCanvasCtx = pwOffCanvas.getContext('2d', { willReadFrequently: true });
  }

  pwCanvasCtx.drawImage(v, 0, 0, pwOffCanvas.width, pwOffCanvas.height);
  const imgData = pwCanvasCtx.getImageData(0, 0, pwOffCanvas.width, pwOffCanvas.height);
  
  proctorFrameId++;
  proctorWorker.postMessage({ type: 'DETECT', imageData: imgData, frameId: proctorFrameId });
}

/* ── Face Tracking — 6-Keypoint Head Pose ── */
function processWorkerResults(faces, objects) {
  G.procStats.totalTicks++;
  const canvas = $('pw-canvas');
  const v = $('pw-video');
  if (!canvas || !v) return;
  
  const W = canvas.width = v.videoWidth || 320;
  const H = canvas.height = v.videoHeight || 240;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0,0,W,H);

  if (objects && objects.length) {
    const banned = ['cell phone','book','laptop','remote','keyboard'];
    const found = objects.find(o => banned.includes(o.class) && o.score > 0.55);
    if (found) {
      G.procStats.cheat++;
      const msg = `🚨 Prohibited item: ${found.class}`;
      setLed('danger'); $('pw-stxt').textContent = msg;
      addAlert(msg); captureViolationSnapshot(msg);
      ctx.strokeStyle = 'red'; ctx.lineWidth = 2;
      ctx.strokeRect(...found.bbox);
    }
  }

  if (!faces || faces.length === 0) {
    G.procStats.away++;
    setLed('warn'); $('pw-stxt').textContent = '⚠️ No face detected';
    if (G.procStats.away % 10 === 1) addAlert('⚠️ Face not visible');
    return;
  }

  if (faces.length > 1) {
    G.procStats.cheat++;
    setLed('danger'); $('pw-stxt').textContent = `🚨 Multiple faces (${faces.length})`;
    addAlert(`🚨 Multiple faces detected`);
    captureViolationSnapshot('Multiple faces detected');
    return;
  }

  const face = faces[0];
  if (!face.keypoints) return;
  
  ctx.fillStyle = '#00d4a8';
  face.keypoints.forEach(kp => { ctx.fillRect(kp.x, kp.y, 1.5, 1.5); });

  const noseTip = face.keypoints[1];
  const leftEar = face.keypoints[234];
  const rightEar = face.keypoints[454];

  if (noseTip && leftEar && rightEar) {
    const earMidX = (rightEar.x + leftEar.x) / 2;
    const faceWidth = Math.abs(rightEar.x - leftEar.x);
    if (faceWidth > 5) {
      const noseDev = (noseTip.x - earMidX) / faceWidth;
      const TURN_THRESH = 0.22;
      
      if (noseDev > TURN_THRESH) {
        G.procStats.away++; G.procStats.lookLeft++;
        setLed('warn'); $('pw-stxt').textContent = '⚠️ Looking LEFT';
        if(G.procStats.lookLeft % 10 === 1) captureViolationSnapshot('Looking LEFT');
        drawDirectionArrow(canvas, W, H, 'left');
        return;
      }
      if (noseDev < -TURN_THRESH) {
        G.procStats.away++; G.procStats.lookRight++;
        setLed('warn'); $('pw-stxt').textContent = '⚠️ Looking RIGHT';
        if(G.procStats.lookRight % 10 === 1) captureViolationSnapshot('Looking RIGHT');
        drawDirectionArrow(canvas, W, H, 'right');
        return;
      }
    }
  }

  setLed('ok');
  $('pw-stxt').textContent = '✅ Secure & Focused';
}

/* Draw direction arrow hint on canvas */
function drawDirectionArrow(canvas, W, H, dir) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgba(245,166,35,0.85)';
  ctx.font = `bold ${Math.round(H*0.18)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(dir==='left'?'← CENTRE':'→ CENTRE', W/2, H*0.15);
}

/* Fallback when AI models fail — just show green status */
function runFaceTrackingFallback() {
  G.procStats.totalTicks++;
  setLed('ok');
  $('pw-stxt').textContent = 'Basic mode (no AI model)';
}

/* ── Proctor UI Helpers ── */
function setLed(s) { $('pw-led').className='pw-led'+(s==='warn'?' warn':s==='danger'?' danger':''); }
function addAlert(msg) {
  const box = $('pw-alerts');
  const el  = document.createElement('div');
  el.className = 'pw-alert fresh';
  if (msg.includes('🚨')) el.classList.add('danger-txt');
  const ts = `${String(new Date().getMinutes()).padStart(2,'0')}:${String(new Date().getSeconds()).padStart(2,'0')}`;
  el.textContent = `${ts} ${msg}`;
  box.insertBefore(el, box.firstChild);
  while (box.children.length > 6) box.removeChild(box.lastChild);
  setTimeout(() => el.classList.remove('fresh'), 1400);
}

$('pw-coll').addEventListener('click', e => {
  e.stopPropagation();
  G.pwCollapsed = !G.pwCollapsed;
  $('pw-body').style.display  = G.pwCollapsed ? 'none' : 'block';
  $('pw-coll').textContent    = G.pwCollapsed ? '+' : '−';
});

let audioCtx = null;
let analyser = null;
let micSource = null;
let audioTick = null;

function setupAudioProctoring(stream) {
  try {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 512;
    analyser.smoothingTimeConstant = 0.8;
    micSource = audioCtx.createMediaStreamSource(stream);
    micSource.connect(analyser);

    audioTick = setInterval(() => {
      if (!G.interviewActive || G.done || G.recording) return;

      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      analyser.getByteFrequencyData(dataArray);
      const avg = dataArray.reduce((a,b)=>a+b,0) / dataArray.length;

      if (avg > 25) {
        G.procStats.cheat++;
        setLed('danger');
        $('pw-stxt').textContent = `🚨 Suspicious audio detected`;
        if (G.procStats.cheat % 6 === 1) {
          addAlert(`🚨 Unauthorized talking detected`);
          captureViolationSnapshot('Unauthorized Audio Detected');
        }
      }
    }, 1000);
  } catch(e) { console.error('Audio Proctoring failed', e); }
}

function stopProctoring() {
  clearInterval(G.faceTick); clearInterval(audioTick);
  G.faceTick=null; audioTick=null;
  if (proctorWorker) { proctorWorker.terminate(); proctorWorker = null; }
  if (audioCtx) { audioCtx.close(); audioCtx = null; }
  if (G.camStream) { G.camStream.getTracks().forEach(t=>t.stop()); G.camStream=null; }
  $('pw').classList.remove('show');
}

/* ═══════════════════════════════════════════════
   SUMMARY & VERDICT
═══════════════════════════════════════════════ */
async function doSummary() {
  stopProctoring();
  G.interviewActive = false;
  unlockExamProtocol();

  try {
    const d = await api('/api/session/summary', {sessionId:G.sessionId});

    // Penalty math
    const totalChecks = G.procStats.totalTicks || 1;
    const awayPct     = G.procStats.away / totalChecks;
    const focusPct    = Math.max(0, Math.round((1 - awayPct) * 100));
    const hasCheated  = G.procStats.cheat > 0 || G.procStats.tabSwitches > 0;

    let penalty = 0;
    if (G.procStats.cheat     > 0)  penalty += 25;
    if (G.procStats.tabSwitches > 0) penalty += 30;
    if (focusPct < 85) penalty += Math.floor((85-focusPct)/2);

    const finalScore = Math.max(0, d.overallScore - penalty);

    $('v-focus').textContent  = focusPct + '%';
    $('v-focus').style.color  = focusPct > 85 ? 'var(--accent)' : '#f5a623';

    let cheatStatus = 'Clean';
    if (G.procStats.tabSwitches > 0) cheatStatus = `${G.procStats.tabSwitches}× Tab Switch`;
    else if (G.procStats.cheat > 0)  cheatStatus = 'Item Detected';

    $('v-cheat').textContent  = cheatStatus;
    $('v-cheat').style.color  = hasCheated ? '#ff5757' : 'var(--accent)';
    $('v-penalty').textContent = `-${penalty}`;

    if (hasCheated) {
      $('v-msg').textContent = `⚠️ Critical integrity violation (${cheatStatus}). Heavy deduction applied.`;
      $('v-msg').style.color = '#ff5757';
    } else if (focusPct < 85) {
      $('v-msg').textContent = `⚠️ You looked away ${G.procStats.away} times. Maintain eye contact to improve your score.`;
      $('v-msg').style.color = '#f5a623';
    } else {
      $('v-msg').textContent = '✅ Excellent focus and integrity maintained throughout the interview.';
      $('v-msg').style.color = 'var(--muted)';
    }

    const totalFill = Object.values(G.fillers).reduce((a,b)=>a+b,0);
    $('sum-meta').textContent = `${G.persona} · ${G.role} · ${G.type}`;

    setTimeout(() => {
      $('score-ring').style.strokeDashoffset = circumference - (finalScore/100)*circumference;
      $('sum-score').textContent = finalScore;
    }, 120);

    const ss = d.subScores||{};
    $('sub-comm').textContent  = ss.communication||'–';
    $('sub-depth').textContent = ss.depth||'–';
    $('sub-conf').textContent  = ss.confidence||'–';
    $('nv-val').textContent    = Math.min(100, totalFill*8);
    $('nv-desc').textContent   = `Based on ${totalFill} filler words detected`;

    $('sum-str').innerHTML = (d.strengths||[]).map(s=>`<li>${esc(s)}</li>`).join('');
    $('sum-imp').innerHTML = (d.improvements||[]).map(s=>`<li>${esc(s)}</li>`).join('');

    const bl = $('bd-list'); bl.innerHTML='';
    (d.questionBreakdown||[]).forEach((bd,i) => {
      const el = document.createElement('div'); el.className='qa-item';
      el.innerHTML = `
        <div class="qa-head" onclick="this.parentElement.classList.toggle('open')">
          <div class="qa-num">Q${i+1}</div>
          <div class="qa-critique-short">${esc(bd.critique||'')}</div>
          <div class="qa-score-badge">${bd.score}</div>
          <span class="qa-tag tag-${bd.tag||'Average'}">${bd.tag||'Average'}</span>
          <span class="qa-chevron">▾</span>
        </div>
        <div class="qa-body">
          <div class="qa-qt">Q: ${esc(bd.question||'')}</div>
          <div class="qa-at">${esc(bd.answer||'')}</div>
          <button class="model-btn" onclick="loadMA(${i},this)">💡 What should I have said?</button>
          <div class="ma-buls" id="mab-${i}"></div>
        </div>`;
      bl.appendChild(el);
    });

    showView('view-summary');
  } catch(e) { toast(e.message); }
}

async function loadMA(idx, btn) {
  btn.disabled=true; btn.textContent='Loading…';
  try {
    const d = await api('/api/session/model-answer', {sessionId:G.sessionId, questionIndex:idx});
    $('mab-'+idx).innerHTML = (d.bullets||[]).map(b=>`<div class="ma-bul">• ${esc(b)}</div>`).join('');
    btn.style.display='none';
  } catch(e) { btn.disabled=false; btn.textContent='💡 What should I have said?'; toast(e.message); }
}

function resetApp() {
  clearInterval(G.sessionTick); clearInterval(G.ansTick);
  stopProctoring();
  G.interviewActive = false;
  unlockExamProtocol();
  violationCount = 0;
  Object.assign(G, {sessionId:null,currentQ:0,fillers:{um:0,uh:0,like:0,basically:0,actually:0},done:false});
  $('ans-input').value=''; $('ans-input').disabled=false; $('send-btn').disabled=false;
  document.querySelectorAll('.persona-card').forEach(c=>c.classList.remove('selected'));
  $('btn-start').disabled=true;
  updateFormDynamics();
  showView('view-setup');
}
