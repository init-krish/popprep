// Screen flow, interview state and the buddy report.
const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
const clock = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private window */ } }
};

const FIELDS = window.FIELDS;   // loaded from /api/fields.js, shared with the server
const CAST = {
  'Friendly HR': { name: 'Neha', voice: 'en-IN-NeerjaExpressiveNeural', gender: 'f', spice: 1, quote: 'Take a breath. Tell me your story.' },
  'Apathetic Startup Founder': { name: 'Chris', voice: 'en-US-BrianMultilingualNeural', gender: 'm', spice: 2, quote: 'I have five minutes. Why you?' },
  'Brutal Tech Lead': { name: 'Guy', voice: 'en-US-AndrewMultilingualNeural', gender: 'm', spice: 3, quote: 'Why an array? Walk me through it.' },
  'Fortune 500 Exec': { name: 'Eric', voice: 'en-AU-WilliamMultilingualNeural', gender: 'm', spice: 2, quote: 'Nice. How does it drive revenue?' },
  'Ruthless VC': { name: 'Sterling', voice: 'en-IN-PrabhatNeural', gender: 'm', spice: 3, quote: 'Your unit economics worry me.' },
  'Senior Partner': { name: 'Ryan', voice: 'en-GB-RyanNeural', gender: 'm', spice: 2, quote: 'Do not guess. Cite the precedent.' },
  'Strict Judge': { name: 'Sonia', voice: 'en-US-EmmaMultilingualNeural', gender: 'f', spice: 3, quote: 'Counsel, get to the point.' }
};
const MAX_Q = 6;

const profile = { name: '', field: 'Tech', course: 'B.Tech CS', role: '', focus: 'Mixed', company: 'None', persona: '', about: '' };
let S = null;            // the interview in progress
let recorder = null;
let setupStep = 0;
let roomFace = null;

/* ── Small UI helpers ── */
function toast(msg, ms = 3600) {
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('show'), ms);
}
function loading(msg) { $('loader').className = 'loader show'; $('load-msg').textContent = msg; $('load-retry').hidden = true; }
function loadingDone() { $('loader').className = 'loader'; }
function loadingFailed(msg, retry) {
  $('loader').className = 'loader show failed'; $('load-msg').textContent = msg;
  $('load-retry').hidden = false; $('load-retry').onclick = retry;
}
async function api(url, body) {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 45000);
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ctl.signal });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || 'Server error');
    return d;
  } catch (e) {
    if (e.name === 'AbortError' || e instanceof TypeError) throw new Error('Connection trouble. Check your internet and try again.');
    throw e;
  } finally { clearTimeout(timer); }
}

const TRAIL = { setup: 0, cast: 1, ready: 2, room: 2, report: 3 };
function show(id, instant) {
  const swap = () => {
    document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id === id));
    document.querySelectorAll('#trail li').forEach((li, i) => { li.className = i === TRAIL[id] ? 'on' : i < TRAIL[id] ? 'done' : ''; });
    $('trail').style.visibility = id === 'home' ? 'hidden' : 'visible';
    document.body.classList.toggle('in-room', id === 'room');
    scrollTo({ top: 0, behavior: 'instant' });
  };
  instant ? swap() : FX.tear(swap);
}

function chips(box, items, current, pick) {
  box.replaceChildren(...items.map(item => {
    const [value, label, icon] = Array.isArray(item) ? item : [item, item];
    const b = el('button', 'chip'); b.type = 'button';
    if (icon) b.append(el('span', '', icon));
    b.append(label);
    b.setAttribute('aria-pressed', value === current);
    b.onclick = () => {
      [...box.children].forEach(c => c.setAttribute('aria-pressed', c === b));
      pick(value);
    };
    return b;
  }));
}

let warnedBackup = false;
function backupVoice() {
  if (warnedBackup) return;
  warnedBackup = true;
  toast('The studio voice is busy, so your browser voice is filling in.', 5000);
}

/* ── Setup ── */
function drawSetup() {
  const f = FIELDS[profile.field];
  chips($('c-field'), Object.entries(FIELDS).map(([k, v]) => [k, v.label, v.icon]), profile.field, v => {
    if (v === profile.field) return;
    // nothing chosen for the old field carries over
    Object.assign(profile, { field: v, course: FIELDS[v].courses[0], focus: 'Mixed', company: 'None', persona: '', role: '' });
    $('i-role').value = '';
    drawSetup();
  });
  chips($('c-role'), f.roles, null, v => { $('i-role').value = v; });
  chips($('c-course'), f.courses, profile.course, v => { profile.course = v; });
  chips($('c-focus'), f.focus, profile.focus, v => { profile.focus = v; });
  chips($('c-company'), f.companies.map(c => [c.id, c.label]), profile.company, v => { profile.company = v; });
  $('i-role').placeholder = f.rolePlaceholder;
}
function setStep(n) {
  setupStep = n;
  document.querySelectorAll('.step').forEach(s => s.classList.toggle('active', Number(s.dataset.step) === n));
  document.querySelectorAll('#dots i').forEach((d, i) => d.classList.toggle('on', i === n));
  $('s-next').querySelector('span').textContent = n === 2 ? 'Pick interviewer' : 'Next';
}
$('setup-form').addEventListener('submit', e => {
  e.preventDefault();
  profile.name = $('i-name').value.trim();
  profile.role = $('i-role').value.trim();
  profile.about = $('i-about').value.trim();
  const missing = setupStep === 0 && !profile.name ? $('i-name') : setupStep === 1 && !profile.role ? $('i-role') : null;
  if (missing) {
    missing.classList.remove('shake'); void missing.offsetWidth; missing.classList.add('shake'); missing.focus();
    return toast(missing.id === 'i-name' ? 'Tell us your name first 🙂' : 'Which role are you going for?');
  }
  if (setupStep < 2) return setStep(setupStep + 1);
  drawCast(); show('cast');
});
$('s-back').onclick = () => setupStep ? setStep(setupStep - 1) : show('home');
async function takeResume(file) {
  const box = $('drop'), set = (icon, title, sub, state) => {
    $('drop-ico').textContent = icon; $('drop-title').textContent = title; $('drop-sub').textContent = sub;
    box.className = 'drop ' + state;
  };
  set('🫧', 'Reading your resume…', file.name, 'busy');
  try {
    const r = await Resume.read(file);
    $('i-about').value = r.text;
    set('✅', file.name, `${r.pages ? `${r.pages} page${r.pages > 1 ? 's' : ''} · ` : ''}${r.text.length} characters added${r.trimmed ? ' (long resume, trimmed)' : ''} · tap to change`, 'done');
    const at = box.getBoundingClientRect(); FX.burst(at.x + 40, at.y + at.height / 2, 14, 70); FX.blip(600, 1300, 0.14);
  } catch (e) {
    set('⚠️', 'Try another file', e.message, 'bad');
    toast(e.message, 5000);
  }
}
$('i-file').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) takeResume(f); });
['dragenter', 'dragover'].forEach(t => $('drop').addEventListener(t, e => { e.preventDefault(); $('drop').classList.add('over'); }));
$('drop').addEventListener('dragleave', () => $('drop').classList.remove('over'));
$('drop').addEventListener('drop', e => { e.preventDefault(); $('drop').classList.remove('over'); const f = e.dataTransfer.files[0]; if (f) takeResume(f); });
// a file dropped just outside the box must not replace the page
['dragover', 'drop'].forEach(t => addEventListener(t, e => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); }));

/* ── Interviewer cast ── */
function drawCast() {
  const keys = FIELDS[profile.field].cast;
  if (!keys.includes(profile.persona)) profile.persona = '';
  $('c-next').disabled = !profile.persona;
  $('cast-grid').replaceChildren(...keys.map((key, i) => {
    const c = CAST[key], card = el('div', 'card paper'), faceBox = el('div', 'face');
    card.tabIndex = 0; card.setAttribute('role', 'button'); card.setAttribute('aria-pressed', key === profile.persona);
    card.style.animationDelay = i * 0.12 + 's';
    const hear = el('button', 'mini', '🔊 hear me'); hear.type = 'button';
    card.append(faceBox, el('h3', '', c.name), el('div', 'role', key), el('q', '', c.quote), el('div', 'spice', `Heat: ${'🌶️'.repeat(c.spice)}`), hear);
    const face = Avatar.create(faceBox, key);
    const pick = () => {
      profile.persona = key;
      [...$('cast-grid').children].forEach(x => x.setAttribute('aria-pressed', x === card));
      $('c-next').disabled = false;
    };
    card.onclick = pick;
    card.onkeydown = e => { if ((e.key === 'Enter' || e.key === ' ') && e.target === card) { e.preventDefault(); pick(); } };
    hear.onclick = e => { e.stopPropagation(); Voice.speak(c.quote, c, face, null, backupVoice); };
    return card;
  }));
}
$('c-next').onclick = () => {
  Voice.hush();
  Avatar.create($('ready-face'), profile.persona);
  resetChecks();
  show('ready');
  Proctor.preload();
};

/* ── Green room: permissions and calibration happen before the strict part ── */
let proctored = true;
function resetChecks() {
  Proctor.close(); ScreenWatch.stop(); screenNote(false, '');
  $('k-screen').className = ''; $('k-share').disabled = false;
  $('k-corner').className = ''; $('k-corner-t').textContent = '';
  ['camera', 'mic', 'model', 'calibrate'].forEach(k => { $('k-' + k).className = ''; });
  $('k-ms').textContent = ''; $('k-pct').textContent = '';
  $('k-start').disabled = true; $('k-check').disabled = false;
  $('k-check').querySelector('span').textContent = 'Turn on camera';
  clearInterval(gateTimer);
  gateTimer = setInterval(gate, 1000);
  setTimeout(gate, 700);
}
// Start unlocks only when the camera is calibrated AND the page is free of outside tools.
let gateTimer = 0;
function gate() {
  if (!$('ready').classList.contains('active')) return;
  const problems = Guard.scan();
  $('k-clean').className = problems.length ? 'no' : 'ok';
  $('k-clean-t').textContent = problems[0] || '';
  $('k-start').disabled = !(Proctor.ready() && ScreenWatch.ready() && !problems.length);
}
function screenNote(ok, text) {
  $('k-screen').className = ok ? 'ok' : text ? 'no' : '';
  $('k-screen-t').textContent = text;
  $('k-share').textContent = ok ? 'Screen shared ✓' : 'Share entire screen';
}
$('k-share').onclick = async () => {
  FX.audio();
  if (!ScreenWatch.supported()) return screenNote(false, 'This browser cannot share the screen. Use Chrome on a computer.');
  try {
    await ScreenWatch.share(() => { screenNote(false, 'Sharing stopped. Share again.'); $('k-share').disabled = false; gate(); });
    screenNote(true, ''); $('k-share').disabled = true; FX.blip(600, 1200); gate();
  } catch (e) {
    screenNote(false, e.name === 'NotAllowedError' ? 'Sharing was cancelled or blocked. On a Mac, allow Chrome under Screen Recording in System Settings.' : e.message);
  }
};
function checkStep(key, ok, extra) {
  if (key === 'calibrate') $('k-pct').textContent = ok ? '' : `${extra}%`;
  if (ok === null) { if (key === 'model') $('k-ms').textContent = `${extra}%`; return; }
  const li = $('k-' + key), was = li.className;
  li.className = ok ? 'ok' : 'no';
  if (key === 'model' && ok) $('k-ms').textContent = `(${(extra / 1000).toFixed(1)}s)`;
  if (ok && was !== 'ok') FX.blip(600, 1200);
  if (key === 'corner' && ok) { $('k-corner-t').textContent = extra === 'off' ? '(could not measure, skipped)' : ''; gate(); }
  if (key === 'corner' && ok) { const r = $('k-start').getBoundingClientRect(); FX.burst(r.x + r.width / 2, r.y, 20, 90); }
  if (!ok && key !== 'mic') {
    $('k-check').disabled = false; $('k-check').querySelector('span').textContent = 'Try again';
    toast(key === 'camera' ? 'Camera is blocked. Allow it in the address bar, then try again.' : 'The focus model did not load. Check your internet.', 6000);
  }
}
$('k-check').onclick = async () => {
  FX.audio();
  $('k-check').disabled = true; $('k-check').querySelector('span').textContent = 'Checking…';
  if (await Proctor.open($('ready-cam'), { step: checkStep })) $('k-check').querySelector('span').textContent = 'Camera on ✓';
};
$('k-back').onclick = () => { Voice.hush(); Proctor.close(); ScreenWatch.stop(); clearInterval(gateTimer); show('cast'); };
$('k-start').onclick = () => { gate(); if (Proctor.ready() && ScreenWatch.ready() && !Guard.scan().length) begin(true); };
$('k-skip').onclick = () => {
  if (!confirm('Practise without proctoring? Your report will say it was not proctored.')) return;
  Proctor.close(); ScreenWatch.stop(); begin(false);
};

/* ── Interview ── */
async function begin(withProctor) {
  proctored = withProctor; FX.audio();
  clearInterval(gateTimer); Guard.reset();
  $('k-start').disabled = true;
  if (proctored) document.documentElement.requestFullscreen?.().catch(() => {});
  loading(`${CAST[profile.persona].name} is walking in…`);
  try {
    const d = await api('/api/session/start', { profile });
    S = { id: d.sessionId, qa: [], asides: [], clarified: false, reaction: '', ended: false, question: '', started: Date.now(), qStarted: 0, fillers: 0, violations: [], tabSwitches: 0, busy: false, over: false, lastAway: 0, grace: Infinity };
    loadingDone();
    $('r-name').textContent = `${CAST[profile.persona].name} · ${profile.persona}`;
    roomFace = Avatar.create($('room-face'), profile.persona);
    $('r-history').replaceChildren(); Guard.setAnswer($('r-answer'), ''); $('r-fill').textContent = '0'; $('r-live').textContent = '';
    drawStrikes(); clearFlags(); setMood('neutral'); showReaction('');
    show('room');
    S.timer = setInterval(tickRoom, 500);
    const mine = S;
    setTimeout(async () => {
      if (S !== mine || S.over) return;
      if (proctored) {
        Proctor.mount($('room-cam'));
      }
      ask(d.firstQuestion);
      // the rules switch on only once the room is on screen
      setTimeout(() => {
        if (S !== mine || S.over) return;
        S.grace = Date.now();
        if (proctored) {
          S.wasFull = Boolean(document.fullscreenElement);
          Proctor.arm({ flag: onFlag, warn: onWarn });
          Guard.arm($('r-answer'), onTool, Proctor.watchCorner);
          ScreenWatch.arm(onScreen);
        }
      }, 2000);
    }, 1200);
  } catch (e) {
    loadingDone(); toast(e.message);
    $('k-start').disabled = !(Proctor.ready() && ScreenWatch.ready());
  }
}

function tickRoom() {
  if (!S) return;
  $('r-time').textContent = clock(Math.floor((Date.now() - S.started) / 1000));
  const sec = (Date.now() - S.qStarted) / 1000;
  $('r-pace').textContent = !S.qStarted || S.busy ? '–' : sec < 20 ? 'think' : sec <= 100 ? 'good' : 'wrap up';
}
function progress(n) {
  $('r-progress').replaceChildren(...Array.from({ length: MAX_Q }, (_, i) => el('i', i < n ? 'done' : i === n ? 'now' : '', i < n ? '✓' : String(i + 1))));
}
function say() {
  $('r-state').textContent = 'speaking…';
  Voice.speak(`${S.reaction} ${S.question}`.trim(), CAST[profile.persona], roomFace, () => { $('r-state').textContent = 'listening 👂'; }, backupVoice);
}
function lockDock(locked) {
  S.busy = locked;
  $('r-answer').disabled = locked; $('r-send').disabled = locked; $('r-mic').disabled = locked;
}
const MOOD_TAGS = { pleased: '😊 impressed', neutral: '😐 neutral', annoyed: '😒 unimpressed', angry: '😠 upset', puzzled: '🤨 puzzled' };
function setMood(name) {
  const mood = MOOD_TAGS[name] ? name : 'neutral';
  roomFace.mood(mood);
  $('r-mood').textContent = MOOD_TAGS[mood];
  $('r-mood').className = 'mood ' + mood;
  document.querySelector('.stage').dataset.mood = mood;
}
function showReaction(text, mood) {
  const quote = $('r-reaction');
  // in strict mode the interviewer's words are only heard, so nothing quotable lands on screen
  quote.textContent = text; quote.hidden = !text || proctored; quote.className = mood || '';
}
function ask(q, reaction = '') {
  S.question = q; S.reaction = reaction; S.qStarted = Date.now();
  progress(S.qa.length);
  $('r-qnum').textContent = `Question ${S.qa.length + 1} of ${MAX_Q}`;
  // strict mode never writes the question on screen, so a screenshot has nothing to read
  if (proctored) showSpoken(); else $('r-question').textContent = q;
  const box = $('r-question').parentElement;
  box.classList.remove('fresh'); void box.offsetWidth; box.classList.add('fresh');
  detectStar(''); lockDock(false); say();
}
$('r-replay').onclick = () => S && !S.over && !recorder && say();

function showSpoken() {
  const card = el('span', 'spoken'), bars = el('span', 'spoken-bars');
  bars.append(...Array.from({ length: 9 }, () => el('i')));
  const reveal = el('button', 'link', "I can't hear it: show the text (once only, adds a flag)");
  reveal.type = 'button';
  reveal.hidden = Boolean(S.revealed);
  reveal.onclick = () => {
    if (!S || S.over || S.revealed) return;
    S.revealed = true; reveal.remove();
    $('r-question').textContent = S.question;
    Guard.trap($('r-question'));
    onFlag({ type: 'textshown', reason: 'The question text was revealed on screen', image: Proctor.snapshot() });
  };
  card.append(bars, el('span', 'spoken-line', '🎧 Listen carefully. This question is spoken, not written.'), reveal);
  $('r-question').replaceChildren(card);
}

const STAR = {
  S: /\b(situation|context|background|when i|at my|we were)\b/i, T: /\b(task|goal|objective|responsible|needed to|had to|my job)\b/i,
  A: /\b(action|i decided|i implemented|i built|i created|i led|i added|i used)\b/i, R: /\b(result|outcome|impact|achieved|increased|reduced|improved)\b/i
};
function detectStar(t) { document.querySelectorAll('.star span').forEach(s => s.classList.toggle('lit', STAR[s.dataset.s].test(t))); }
$('r-answer').addEventListener('input', e => detectStar(e.target.value));
$('r-answer').addEventListener('guard-restored', e => detectStar(e.target.value));
$('r-answer').addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); send(); } });
$('r-send').onclick = () => send();

async function send() {
  if (!S || S.busy || S.over || recorder) return;
  const answer = $('r-answer').value.trim();
  if (!answer) return toast('Say or type something first.');
  const mine = S;
  Voice.hush(); lockDock(true);
  $('r-state').textContent = 'thinking…';
  const entry = { question: S.question, answer };
  if (proctored && !S.over && Guard.loneZ(answer)) onFlag({ type: 'stray', reason: 'A Z was left on its own in the answer', image: Proctor.snapshot() });
  if (proctored && !S.over && Guard.trapped(answer)) onFlag({ type: 'ai', reason: 'The answer used a hidden phrase only an AI reading the page would see', image: Proctor.snapshot() });
  try {
    const d = await api('/api/session/answer', { profile, qa: [...S.qa, entry], asides: S.asides, clarified: S.clarified });
    if (S !== mine) return;
    entry.behaviour = d.behaviour;
    (d.repeat ? S.asides : S.qa).push(entry);
    S.clarified = d.repeat;
    S.fillers += (answer.match(/\b(um+|uh+|basically|actually|you know)\b/gi) || []).length;
    $('r-fill').textContent = S.fillers;
    $('r-history').prepend(el('p', '', `Q${d.repeat ? S.qa.length + 1 : S.qa.length}. ${proctored ? '(spoken question)' : entry.question} — You: ${answer}`));
    Guard.setAnswer($('r-answer'), ''); $('r-live').textContent = '';
    setMood(d.mood);
    showReaction(d.reaction, d.mood);
    if (d.behaviour === 'abusive') conductAlert(d);
    else if (d.behaviour === 'dismissive') toast('😒 Watch your tone. It goes in your report.');
    else FX.blip(500, 1100, 0.15);
    if (!d.done) return ask(d.nextQuestion, d.reaction);
    wrapUpInterview(d);
  } catch (e) {
    if (S !== mine) return;
    lockDock(false); $('r-state').textContent = 'listening 👂';
    toast(e.message);
  }
}

function conductAlert(d) {
  buzz();
  const alarm = $('alarm'); alarm.classList.remove('run'); void alarm.offsetWidth; alarm.classList.add('run');
  const left = d.maxWarnings - d.warnings;
  popCard('🤬', d.ended ? 'INTERVIEW ENDED' : `CONDUCT WARNING ${d.warnings}`,
    d.ended ? 'Repeated abusive language.' : left === 1 ? 'Final warning. Once more ends the interview.' : 'Abusive language is on the record.');
}

// The interviewer gets the last word before the report opens.
function wrapUpInterview(d) {
  const mine = S;
  S.over = true; S.ended = d.ended; Proctor.disarm(); Guard.disarm(); ScreenWatch.disarm(); clearInterval(S.timer);
  $('warn').classList.remove('show'); $('nudge').classList.remove('show');
  progress(S.qa.length);
  let left = false;
  const go = () => { if (left || S !== mine) return; left = true; $('over').classList.remove('show'); finish(); };
  if (d.ended) {
    $('o-title').textContent = `${CAST[profile.persona].name} ended the interview`;
    $('o-text').textContent = d.reaction;
    $('over').classList.add('show');
    $('o-ok').onclick = go;
    Voice.speak(d.reaction, CAST[profile.persona], roomFace, null, backupVoice);
  } else if (d.reaction) {
    $('r-question').textContent = 'That was the last question.';
    $('r-state').textContent = 'speaking…';
    Voice.speak(d.reaction, CAST[profile.persona], roomFace, () => setTimeout(go, 700), backupVoice);
    setTimeout(go, 12000);
  } else go();
}

/* ── Mic with animation ── */
const wave = $('r-wave');
wave.replaceChildren(...Array.from({ length: 22 }, () => el('i')));
function micUI(state) {
  const mic = $('r-mic');
  mic.className = 'mic' + (state === 'rec' ? ' rec' : state === 'busy' ? ' busy' : '');
  mic.querySelector('.mic-ico').textContent = state === 'rec' ? '⏹' : state === 'busy' ? '🫧' : '🎤';
  mic.setAttribute('aria-label', state === 'rec' ? 'Stop recording' : 'Start recording');
  $('r-mic-label').textContent = state === 'rec' ? 'tap to finish' : state === 'busy' ? 'writing it down…' : 'tap to talk';
  wave.classList.toggle('on', state === 'rec');
  mic.style.setProperty('--level', 0);
}
function drawLevel(bins) {
  let total = 0;
  [...wave.children].forEach((bar, i) => { const v = bins[2 + i * 2] / 255; total += v; bar.style.height = 5 + v * 38 + 'px'; });
  $('r-mic').style.setProperty('--level', (total / 22).toFixed(2));
}
let starting = false;
$('r-mic').onclick = async () => {
  if (!S || S.busy || S.over || starting) return;
  if (recorder) return stopRecording();
  starting = true; if (S.grace !== Infinity) S.grace = Math.max(S.grace, Date.now() + 1500);
  const mine = S;
  try {
    const r = await Voice.record({ onLevel: drawLevel, onLive: t => { $('r-live').textContent = '“' + t.slice(-110) + '”'; } });
    if (S !== mine || S.over) return r.cancel();
    recorder = r;
    micUI('rec'); $('r-send').disabled = true; $('r-state').textContent = 'listening 👂';
    $('r-live').textContent = 'I am listening…'; FX.blip(300, 700);
    r.limit = setTimeout(() => { if (recorder === r) stopRecording(); }, 120000);
  } catch (e) {
    toast(e.name === 'NotAllowedError' ? 'Mic is blocked. Allow it in the address bar, or type.' : e.message);
  } finally { starting = false; }
};
async function stopRecording() {
  const r = recorder, mine = S;
  if (!r) return;
  clearTimeout(r.limit);
  recorder = null; micUI('busy'); lockDock(true);
  try {
    const { text } = await r.stop();
    if (S !== mine) return;
    if (!text) toast('I did not catch any words. Try once more.');
    else {
      Guard.setAnswer($('r-answer'), `${$('r-answer').value} ${text}`.trim().slice(0, 3000));
      detectStar($('r-answer').value); FX.blip(700, 1200);
    }
  } catch (e) { toast(e.message); }
  finally {
    if (S === mine) { $('r-live').textContent = $('r-answer').value ? 'Check it, fix anything, then send.' : ''; lockDock(false); }
    micUI('idle');
  }
}

/* ── Strict room: lockdown and focus events ── */
const inRoom = () => S && !S.over && document.body.classList.contains('in-room');
['copy', 'cut', 'paste', 'contextmenu', 'drop'].forEach(type => document.addEventListener(type, e => {
  if (!inRoom()) return;
  e.preventDefault();
  if (type !== 'paste' && type !== 'drop') return;
  if (proctored) onFlag({ type: 'paste', reason: 'Tried to paste an answer', image: Proctor.snapshot() });
  else toast('Pasting is off in the interview room 🚫');
}, true));

const FLAG_ICONS = { left: '🚪', fullscreen: '🖥️', item: '📱', missing: '🫥', crowd: '👥', away: '👀', covered: '🙈', paste: '📋', injected: '🧩', typed: '🤖', script: '🕹️', hotkey: '⌨️', overlay: '🪟', shrink: '📐', tamper: '🛠️', ai: '🧠', cover: '🖼️', share: '📴', stray: '🔤', glance: '👁️', textshown: '📝', swipe: '👆' };
const TOOL_FLAGS = ['injected', 'typed', 'tamper', 'ai', 'cover', 'share', 'glance'];
const MAX_STRIKES = 5;
function drawStrikes() {
  const n = S ? S.violations.length : 0;
  $('r-flags').replaceChildren(
    el('small', '', !proctored ? 'not proctored' : n ? `${n} flag${n > 1 ? 's' : ''}${n >= MAX_STRIKES ? ' · marked for review' : ''}` : 'clean so far'),
    ...(proctored ? Array.from({ length: MAX_STRIKES }, (_, i) => el('i', i < n ? 'hit' : '', i < n ? '🚩' : '')) : [])
  );
}
function buzz() { FX.blip(260, 90, 0.22, 0.12); setTimeout(() => FX.blip(220, 70, 0.28, 0.12), 150); if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(180); }
function clearFlags() { $('flags').replaceChildren(); $('warn').classList.remove('show'); $('alarm').classList.remove('run'); }
function onWarn(text) {
  if (!inRoom() || !text) return $('warn').classList.remove('show');
  $('warn').textContent = `⚠️ ${text}. Fix it before it is flagged.`;
  $('warn').classList.add('show');
}
function onFlag({ type, reason, image }) {
  if (!inRoom()) return;
  const entry = { type, reason, timestamp: Date.now(), at: Math.floor((Date.now() - S.started) / 1000), image };
  if (proctored) entry.screen = ScreenWatch.snapshot();
  S.violations.push(entry);
  if (image) api('/api/session/violation', { sessionId: S.id, image }).then(d => { entry.snapshotFile = d.snapshotFile; }).catch(() => {});
  drawStrikes(); buzz();
  $('warn').classList.remove('show');
  const alarm = $('alarm'); alarm.classList.remove('run'); void alarm.offsetWidth; alarm.classList.add('run');
  popCard(FLAG_ICONS[type] || '🚩', `FLAG #${S.violations.length}`, reason);
}
function popCard(icon, title, text) {
  const card = el('div', 'flag paper');
  const words = el('div');
  words.append(el('strong', '', title), el('p', '', text));
  card.append(el('span', 'flag-ico', icon), words);
  $('flags').prepend(card);
  while ($('flags').children.length > 3) $('flags').lastChild.remove();
  setTimeout(() => { card.classList.add('rip'); setTimeout(() => card.remove(), 600); }, 3600);
  const box = card.getBoundingClientRect(); FX.burst(box.x + box.width / 2, box.y + 60, 16, 90);
}
function fullStop(type, reason, text) {
  onFlag({ type, reason, image: Proctor.snapshot() });
  $('n-stamp').textContent = `FLAG #${S.violations.length}`;
  $('n-text').textContent = text;
  $('nudge').classList.add('show');
}
// Outside tools get a full stop; smaller signs get a flag card.
function onTool({ type, reason }) {
  if (!inRoom()) return;
  if (['injected', 'tamper'].includes(type) && !$('nudge').classList.contains('show')) {
    return fullStop(type, reason, 'An outside tool was detected and recorded. Close it completely before you continue.');
  }
  onFlag({ type, reason, image: Proctor.snapshot() });
}
function onScreen({ type, reason }) {
  if (!inRoom()) return;
  onFlag({ type, reason, image: Proctor.snapshot() });
  if ($('nudge').classList.contains('show')) return;
  $('n-stamp').textContent = `FLAG #${S.violations.length}`;
  $('n-text').textContent = 'Screen sharing stopped. It is on the record, and this round is marked for review.';
  $('nudge').classList.add('show');
}
// reaching for Chrome's sharing bar takes focus from the page for a moment; that is not leaving
let pointer = { x: -1, y: -1, at: 0 };
addEventListener('mousemove', e => { pointer = { x: e.clientX, y: e.clientY, at: Date.now() }; }, true);
const usingShareBar = () => ScreenWatch.ready() && Date.now() - pointer.at < 2500 && ScreenWatch.inShareBar(pointer.x, pointer.y);
function leftRoom() {
  if (!inRoom() || !proctored || Date.now() < S.grace) return;
  if (!document.hidden && usingShareBar()) return;
  const mine = S;
  // wait a moment: browser popups blur the page for an instant and should not count
  setTimeout(() => {
    if (S !== mine || !inRoom() || Date.now() < S.grace || Date.now() - S.lastAway < 3000) return;
    if (!document.hidden && document.hasFocus()) return;
    S.lastAway = Date.now(); S.tabSwitches++;
    fullStop('left', 'Left the interview window', 'You stepped out of the interview. It is on the record. Come back and finish strong.');
  }, 450);
}
document.addEventListener('visibilitychange', () => { if (document.hidden) leftRoom(); });
addEventListener('blur', leftRoom);
document.addEventListener('fullscreenchange', () => {
  if (!inRoom() || !proctored) return;
  if (document.fullscreenElement) { S.wasFull = true; return; }
  if (!S.wasFull || Date.now() < S.grace) return;
  S.wasFull = false; S.lastAway = Date.now();
  fullStop('fullscreen', 'Left full screen', 'Full screen is part of the room rules. Jump back in.');
});
$('n-ok').onclick = () => {
  $('nudge').classList.remove('show');
  if (!S) return;
  S.lastAway = Date.now();
  if (proctored && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
};

function closeRoom() {
  if (S) { S.over = true; clearInterval(S.timer); }
  recorder?.cancel(); recorder = null; micUI('idle');
  Voice.hush(); Proctor.close(); Guard.disarm(); ScreenWatch.stop(); clearInterval(gateTimer); clearFlags();
  $('nudge').classList.remove('show'); $('over').classList.remove('show');
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
}
$('r-leave').onclick = () => {
  S.grace = Infinity;   // the confirm box itself must not count as leaving
  if (!confirm('Leave this interview? Your answers will not be saved.')) {
    S.grace = Date.now() + 1500;
    if (proctored && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
    return;
  }
  closeRoom(); S = null; show('home');
};

/* ── Report ── */
async function finish() {
  progress(S.qa.length);
  const stats = Proctor.stats(), mine = S;
  mine.screens = ScreenWatch.log();
  closeRoom();
  const body = { sessionId: mine.id, profile, qa: mine.qa, asides: mine.asides, ended: mine.ended, integrity: { ...stats, proctored, tabSwitches: mine.tabSwitches, violations: mine.violations.map(({ image, screen, ...v }) => v) } };
  const attempt = async () => {
    loading('Your buddy is reading your answers…');
    try {
      const report = await api('/api/session/summary', body);
      loadingDone(); drawReport(report, mine); show('report');
      setTimeout(() => {
        $('p-arc').style.strokeDashoffset = 326.7 * (1 - report.finalScore / 100);
        countUp($('p-score'), report.finalScore);
        document.querySelectorAll('.bar i').forEach(b => { b.style.width = b.dataset.w + '%'; });
        if (report.conduct.rating === 'Professional') FX.rain();
      }, 800);
    } catch (e) { loadingFailed(e.message, attempt); }
  };
  attempt();
}
function countUp(node, to) {
  const t0 = performance.now();
  const step = t => { const k = Math.min(1, (t - t0) / 1300); node.textContent = Math.round(to * (1 - (1 - k) ** 3)); if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
  setTimeout(() => { node.textContent = to; }, 1500);
}
const LINKS = {
  video: ['▶️', q => `https://www.youtube.com/results?search_query=${q}`, 'YouTube'],
  read: ['📖', q => `https://www.google.com/search?q=${q}`, 'Google'],
  practice: ['🛠️', q => `https://www.google.com/search?q=${q}+practice+exercises`, 'Practice'],
  course: ['🎓', q => `https://www.coursera.org/search?query=${q}`, 'Coursera']
};
function screenShot(src, caption) {
  const item = el('figure', 'shot screen'), img = el('img');
  img.src = src; img.alt = caption;
  item.append(img, el('figcaption', '', caption));
  return item;
}
function drawConduct(c) {
  const box = $('p-conduct'), tone = c.rating === 'Professional' ? 'good' : c.rating === 'Needs polish' ? 'mid' : 'bad';
  box.className = `conduct paper ${tone}`;
  const counts = [c.abusive && `${c.abusive} abusive`, c.dismissive && `${c.dismissive} dismissive`, c.confused && `${c.confused} asked to clarify`].filter(Boolean).join(' · ');
  box.replaceChildren(el('h3', '', '🤝 How you came across'), el('span', 'rating', c.rating), el('p', '', c.note));
  if (counts) box.append(el('p', 'counts', counts + (c.ended ? ' · interview ended early' : '')));
  c.moments.forEach(m => {
    const row = el('div', 'moment');
    row.append(el('b', '', `Q${m.question}: ${m.what}`), el('span', '', `Try instead: ${m.betterWay}`));
    box.append(row);
  });
}
function drawReport(r, session) {
  const buddy = Avatar.create($('buddy-face'), 'buddy');
  $('p-headline').textContent = r.headline;
  $('p-note').textContent = r.buddyNote;
  $('p-score').textContent = '0';
  $('p-arc').style.strokeDashoffset = 326.7;

  $('p-subs').replaceChildren(...[['🗣️ Communication', r.subScores.communication, '#35dcc8'], ['🧠 Depth', r.subScores.depth, '#6c3bff'], ['⚡ Confidence', r.subScores.confidence, '#ff5fa8']].map(([label, v, color]) => {
    const box = el('div', 'sub paper'), bar = el('div', 'bar'), fill = el('i');
    fill.dataset.w = v; fill.style.setProperty('--c', color); bar.append(fill);
    box.append(el('small', '', label), el('b', '', String(v)), bar);
    return box;
  }));
  $('p-wins').replaceChildren(...r.strengths.map(s => el('div', 'win', '✨ ' + s)));
  $('p-wins-title').hidden = !r.strengths.length;
  drawConduct(r.conduct);
  buddy.mood(r.conduct.rating === 'Professional' ? 'pleased' : 'puzzled');

  $('p-gaps').replaceChildren(...r.skillGaps.map((g, i) => {
    const card = el('article', `gap paper ${i % 2 ? 'tilt-r' : 'tilt-l'}`);
    const level = el('span', 'level ' + (g.level === 'Just starting' ? 'l0' : g.level === 'Almost there' ? 'l2' : ''), g.level);
    card.append(level, el('h4', '', g.skill), el('p', '', g.why), el('p', 'first', '👉 First step: ' + g.firstStep));
    g.resources.forEach(res => {
      const [icon, url, site] = LINKS[res.type];
      const a = el('a', 'res'); a.href = url(encodeURIComponent(res.query)); a.target = '_blank'; a.rel = 'noopener';
      a.append(el('span', '', icon), el('span', '', res.label), el('em', '', site + ' ↗'));
      card.append(a);
    });
    return card;
  }));

  $('p-plan').replaceChildren(...r.weekPlan.map((task, i) => {
    const li = el('li'), label = el('label'), box = el('input');
    box.type = 'checkbox';
    box.onchange = () => { if (box.checked) { const b = box.getBoundingClientRect(); FX.burst(b.x + 12, b.y + 12); FX.blip(500, 1300); } };
    label.append(box, el('span', '', task.replace(/^day\s*\d+\s*[:\-–]\s*/i, `Day ${i + 1}: `)));
    li.append(label);
    return li;
  }));

  $('p-answers').replaceChildren(...r.questions.map((q, i) => {
    const d = el('details', 'answer paper'), s = el('summary'), body = el('div');
    s.append(el('b', '', String(q.score)), el('span', '', `Q${i + 1}. ${q.question}`));
    const better = el('button', 'mini no-print', '💡 Show me a strong answer'), out = el('div');
    better.onclick = async () => {
      better.disabled = true; better.textContent = 'Thinking…';
      try {
        const m = await api('/api/session/model-answer', { profile, question: q.question, answer: q.answer });
        out.replaceChildren(...m.bullets.map(b => el('p', '', '• ' + b))); better.remove();
      } catch (e) { better.disabled = false; better.textContent = '💡 Show me a strong answer'; toast(e.message); }
    };
    body.append(el('p', 'you', 'You said: ' + q.answer), el('p', '', '✅ What worked: ' + q.whatWorked), el('p', '', '🔧 Try this: ' + q.tryThis), better, out);
    d.append(s, body);
    return d;
  }));

  const it = r.integrity, lines = [];
  if (!it.proctored) lines.push('This round was practice only: not proctored.');
  else {
    lines.push(it.focusPct === null ? 'Camera focus: not measured this round.' : `Eyes on the screen: ${it.focusPct}% of the time.`);
    if (session.violations.some(v => TOOL_FLAGS.includes(v.type))) lines.push('⚠️ Signs of an outside tool or AI help were recorded. This round is marked for review.');
    lines.push(session.violations.length ? `${session.violations.length} flag${session.violations.length > 1 ? 's' : ''} raised${session.violations.length >= MAX_STRIKES ? ', so this round is marked for review' : ''}.` : 'Zero flags. Clean round. 👏');
  }
  const cuts = [it.deduction && `${it.deduction} for focus`, r.conduct.deduction && `${r.conduct.deduction} for conduct`].filter(Boolean);
  lines.push(cuts.length ? `Skill score ${r.skillScore}, minus ${cuts.join(' and ')} = ${r.finalScore}. Easy points to win back next time.` : 'No points taken off.');
  lines.push(`Filler words: ${session.fillers}.`);
  const timeline = el('div', 'timeline');
  session.violations.forEach((v, i) => {
    const item = el('figure', 'shot');
    if (v.image) { const img = el('img'); img.src = v.image; img.alt = `Snapshot for flag ${i + 1}`; item.append(img); }
    item.append(el('figcaption', '', `${FLAG_ICONS[v.type] || '🚩'} ${clock(v.at)} · ${v.reason}`));
    timeline.append(item);
    if (v.screen) timeline.append(screenShot(v.screen, `Screen at flag ${i + 1} · ${clock(v.at)}`));
  });
  $('p-focus').replaceChildren(el('h3', '', '🎯 Focus check'), ...lines.map(l => el('p', '', l)), timeline);
  if (session.screens?.length) {
    const record = el('details', 'screen-record'), grid = el('div', 'timeline');
    grid.append(...session.screens.map(x => screenShot(x.image, `Screen at ${clock(x.at)}`)));
    record.append(el('summary', '', `🖥️ Screen record (${session.screens.length} snapshots)`), grid);
    $('p-focus').append(record);
  }

  store.set('popprep-last', { score: r.finalScore, role: profile.role, at: Date.now() });
}
$('p-print').onclick = () => {
  document.querySelectorAll('#report details').forEach(d => { d.open = true; });
  print();
};
$('p-again').onclick = () => { S = null; drawCast(); show('cast'); };

/* ── Boot ── */
document.querySelectorAll('[data-go]').forEach(b => { b.onclick = () => { Voice.hush(); show(b.dataset.go); }; });
function home() {
  const last = store.get('popprep-last');
  $('last').hidden = !last;
  if (last) $('last').textContent = `Last round: ${last.score} for ${last.role}. Beat it? 🏁`;
}
$('go').onclick = () => { FX.audio(); setStep(0); show('setup'); Proctor.preload(); };
$('logo').onclick = () => { if (inRoom() || $('loader').classList.contains('show')) return; Voice.hush(); Proctor.close(); ScreenWatch.stop(); home(); show('home'); };
$('sound').onclick = () => {
  FX.setMuted(!FX.isMuted());
  $('sound').textContent = FX.isMuted() ? '🔇' : '🔊';
  $('sound').setAttribute('aria-pressed', !FX.isMuted());
};
const heroFace = Avatar.create($('hero-face'), 'buddy');
$('hero-face').onclick = () => Voice.speak('Hey! I am your prep buddy. Let us pop those nerves.', { voice: 'en-US-AvaMultilingualNeural', gender: 'f' }, heroFace, null, backupVoice);
drawSetup(); home(); show('home', true);
// start fetching the focus model as soon as the page is idle (skipped on data saver)
if (!navigator.connection?.saveData) (window.requestIdleCallback || setTimeout)(() => Proctor.preload());
fetch('/api/config').then(r => r.json()).then(c => { if (!c.ready) toast('Server has no AI key yet. Add GROQ_API_KEYS.', 8000); }).catch(() => {});
