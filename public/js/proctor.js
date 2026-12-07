// In-browser proctoring on MediaPipe Tasks (GPU when available). Video never leaves the device;
// only a small snapshot is sent when a flag is raised on an install that saves results.
const Proctor = (() => {
  const LIB = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35';
  const MODELS = 'https://storage.googleapis.com/mediapipe-models';
  const FACE_MODEL = `${MODELS}/face_landmarker/face_landmarker/float16/1/face_landmarker.task`;
  const OBJECT_MODEL = `${MODELS}/object_detector/efficientdet_lite0/float16/1/efficientdet_lite0.tflite`;
  // seconds a problem must last: first a gentle warning, then a flag
  const RULES = {
    missing: { warn: 1.0, flag: 3.5, text: 'Your face left the frame' },
    crowd: { warn: 0.5, flag: 1.8, text: 'Another person is in the frame' },
    away: { warn: 2.0, flag: 5.0, text: 'Looked away from the screen' },
    covered: { warn: 0.8, flag: 2.5, text: 'Camera is covered or too dark' }
  };
  const $ = id => document.getElementById(id);
  const video = () => $('pip-video'), canvas = () => $('pip-canvas');

  let loading = null, models = null, stream = null, loop = 0, run = 0, lastStamp = 0;
  let handlers = {}, armed = false, base = null, calib = [], calibStart = 0, typedAt = 0;
  // where this person's eyes and head go when they look at the bottom-right corner
  let corner = null, cornerStep = null, watchFrom = 0, watchUntil = 0, cornerSince = 0;
  let progress = 0;
  let since = {}, flagged = {}, itemHits = 0, itemAt = 0, objectsDue = 0, lightDue = 0, dark = false, items = [];
  let stats = blank();
  function blank() { return { cameraOn: false, totalTicks: 0, awayTicks: 0, itemsSeen: 0 }; }
  addEventListener('keydown', () => { typedAt = Date.now(); }, true);

  // Google serves model files with a one hour cache, so we keep our own copy in the browser.
  async function fetchModel(url, expected, onPart) {
    let cache = null;
    try {
      cache = await caches.open('popprep-models-v1');
      const hit = await cache.match(url);
      if (hit) { onPart?.(1); return new Uint8Array(await hit.arrayBuffer()); }
    } catch { /* private window: just download */ }
    const res = await fetch(url);
    if (!res.ok) throw new Error('model download failed');
    const total = Number(res.headers.get('content-length')) || expected, parts = [], reader = res.body.getReader();
    let got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value); got += value.length; onPart?.(Math.min(1, got / total));
    }
    const bytes = new Uint8Array(await new Blob(parts).arrayBuffer());
    cache?.put(url, new Response(bytes)).catch(() => {});
    return bytes;
  }
  async function make(v, files, Task, bytes, options) {
    const build = delegate => Task.createFromOptions(files, { ...options, baseOptions: { modelAssetBuffer: bytes.slice(), delegate } });
    try { return await build('GPU'); } catch { return build('CPU'); }
  }
  // Stage 1 (face) unlocks the Start button. Stage 2 (phones and books) follows in the background.
  function loadModels() {
    loading ||= (async () => {
      const t0 = performance.now();
      const v = await import(`${LIB}/vision_bundle.mjs`);
      percent(8);
      const files = await v.FilesetResolver.forVisionTasks(`${LIB}/wasm`);
      const bytes = await fetchModel(FACE_MODEL, 3758596, part => percent(8 + part * 84));
      const face = await make(v, files, v.FaceLandmarker, bytes, {
        runningMode: 'VIDEO', numFaces: 3, outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true
      });
      // first run is slow (shader setup), so spend it on a blank frame now
      const blank = Object.assign(document.createElement('canvas'), { width: 64, height: 48 });
      blank.getContext('2d').fillRect(0, 0, 64, 48);
      face.detectForVideo(blank, lastStamp = performance.now());
      percent(100);
      models = { face, objects: null, loadMs: Math.round(performance.now() - t0) };
      loadObjects(v, files);
      return models;
    })().catch(e => { loading = null; throw e; });
    return loading;
  }
  async function loadObjects(v, files, tries = 3) {
    try {
      const bytes = await fetchModel(OBJECT_MODEL, 7254339);
      models.objects = await make(v, files, v.ObjectDetector, bytes, {
        runningMode: 'VIDEO', scoreThreshold: 0.45, categoryAllowlist: ['cell phone', 'book', 'laptop']
      });
      models.allMs = Math.round(performance.now());
    } catch (e) {
      console.warn('object detector not ready', e.message);
      if (tries > 1) setTimeout(() => loadObjects(v, files, tries - 1), 3000);
    }
  }

  function percent(n) { progress = Math.round(n); handlers.step?.('model', null, progress); }

  function mount(target) {
    const cam = $('pip');
    if (cam.parentElement !== target) target.appendChild(cam);
    cam.classList.add('show');
    if (stream) video().play().catch(() => {});
  }
  function status(text, led = '') {
    if ($('pip-status').textContent !== text) $('pip-status').textContent = text;
    $('pip-led').className = led;
    $('pip').dataset.state = led;
  }
  function snapshot() {
    const v = video();
    if (!stream || v.readyState < 2) return null;
    const c = document.createElement('canvas'); c.width = 320; c.height = 240;
    c.getContext('2d').drawImage(v, 0, 0, 320, 240);
    return c.toDataURL('image/jpeg', 0.6);
  }

  // Asks for camera and mic together, up front, so no permission box appears during the interview.
  async function open(target, events = {}) {
    close();
    const mine = ++run;
    handlers = events; base = null; calib = []; corner = null; endCornerStep();
    mount(target);
    status('Allow camera and mic…');
    const media = navigator.mediaDevices;
    let s;
    try { s = await media.getUserMedia({ video: { width: 640, height: 480, facingMode: 'user' }, audio: true }); }
    catch {
      try { s = await media.getUserMedia({ video: { width: 640, height: 480, facingMode: 'user' } }); }
      catch { if (mine === run) { status('Camera blocked', 'bad'); handlers.step?.('camera', false); } return false; }
    }
    if (mine !== run) { s.getTracks().forEach(t => t.stop()); return false; }
    handlers.step?.('mic', s.getAudioTracks().length > 0);
    s.getAudioTracks().forEach(t => { t.stop(); s.removeTrack(t); });
    stream = s;
    s.getVideoTracks()[0].onended = () => { status('Camera stopped', 'bad'); raise('covered', 'Camera was turned off'); };
    video().srcObject = s;
    await video().play().catch(() => {});
    handlers.step?.('camera', true);
    status('Loading the focus model…');
    handlers.step?.('model', null, progress);
    try { await loadModels(); }
    catch { if (mine === run) { status('Model could not load', 'bad'); handlers.step?.('model', false); } return false; }
    if (mine !== run) return false;
    handlers.step?.('model', true, models.loadMs);
    status('Look at the screen');
    tick(mine);
    return true;
  }

  function pose(result) {
    const m = result.facialTransformationMatrixes?.[0]?.data;
    const shapes = Object.fromEntries((result.faceBlendshapes?.[0]?.categories || []).map(c => [c.categoryName, c.score]));
    const v = k => shapes[k] || 0;
    return {
      yaw: m ? Math.asin(Math.max(-1, Math.min(1, -m[2]))) * 57.3 : 0,
      pitch: m ? Math.atan2(m[6], m[10]) * 57.3 : 0,
      side: (v('eyeLookOutLeft') + v('eyeLookInRight') - v('eyeLookInLeft') - v('eyeLookOutRight')) / 2,
      down: (v('eyeLookDownLeft') + v('eyeLookDownRight')) / 2
    };
  }
  function isAway(p) {
    if (!base) return false;
    const typing = Date.now() - typedAt < 2500;
    const turned = Math.abs(p.yaw - base.yaw) > 30 || Math.abs(p.side - base.side) > 0.6;
    const nodded = Math.abs(p.pitch - base.pitch) > 26 || p.down - base.down > 0.55;
    return turned || (nodded && !typing);
  }

  const offsets = p => [p.side - base.side, p.down - base.down, (p.yaw - base.yaw) / 60, (p.pitch - base.pitch) / 60];
  const length = v => Math.hypot(...v);
  // true when the current look points the same way, and about as far, as the calibrated corner look
  function matches(now, target) {
    const dot = now.reduce((s, x, i) => s + x * target[i], 0), a = length(now), b = length(target);
    return a > 0 && dot / (a * b) > 0.8 && dot / (b * b) > 0.6 && dot / (b * b) < 1.8;
  }
  function endCornerStep() { cornerStep?.dot.remove(); cornerStep = null; }
  function learnCorner(p, now) {
    if (!cornerStep) {
      const dot = Guard.own(document.createElement('div'));
      dot.className = 'corner-dot'; dot.appendChild(Object.assign(document.createElement('span'), { textContent: 'Look at this dot 👀' }));
      document.body.appendChild(dot);
      cornerStep = { dot, from: now + 900, until: now + 2600, samples: [], tries: cornerStep?.tries || 0 };
      handlers.step?.('corner', null, 0);
    }
    if (p && now >= cornerStep.from) cornerStep.samples.push(offsets(p));
    if (now < cornerStep.until) return;
    const s = cornerStep.samples;
    const mean = s.length ? s[0].map((_, i) => s.reduce((a, x) => a + x[i], 0) / s.length) : null;
    if (mean && s.length >= 2 && length(mean) > 0.14) { corner = { v: mean }; endCornerStep(); return handlers.step?.('corner', true); }
    // the eyes barely moved: try once more, then carry on without this check
    if (cornerStep.tries < 1) { cornerStep.tries++; cornerStep.from = now + 700; cornerStep.until = now + 2600; cornerStep.samples = []; return; }
    corner = { v: null }; endCornerStep(); handlers.step?.('corner', true, 'off');
  }
  // called when a known answer-tool key is pressed: watch the corner for the next few seconds
  function watchCorner() { watchFrom = Date.now() + 250; watchUntil = Date.now() + 6000; cornerSince = 0; }
  function judgeCorner(p, now) {
    if (!corner?.v || now < watchFrom || now > watchUntil) return;
    if (!p || !matches(offsets(p), corner.v)) { cornerSince = 0; return; }
    cornerSince ||= now;
    if (now - cornerSince >= 450) { watchUntil = 0; raise('glance', 'Eyes went to the bottom-right corner just after a tool shortcut key'); }
  }

  function draw(faces, color) {
    const c = canvas(), v = video();
    if (c.width !== v.videoWidth) { c.width = v.videoWidth; c.height = v.videoHeight; }
    const g = c.getContext('2d');
    g.clearRect(0, 0, c.width, c.height);
    g.fillStyle = color;
    faces.forEach(points => { for (let i = 0; i < points.length; i += 6) g.fillRect(points[i].x * c.width - 1.5, points[i].y * c.height - 1.5, 3, 3); });
    g.strokeStyle = '#ff3b5c'; g.lineWidth = 5; g.font = 'bold 26px sans-serif';
    items.forEach(d => {
      const b = d.boundingBox;
      g.strokeRect(b.originX, b.originY, b.width, b.height);
    });
  }

  function light() {
    const c = light.c ||= Object.assign(document.createElement('canvas'), { width: 32, height: 24 });
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(video(), 0, 0, 32, 24);
    const d = g.getImageData(0, 0, 32, 24).data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2];
    return sum / (d.length / 4) / 3;
  }

  function raise(type, reason) {
    if (!armed) return;
    handlers.flag?.({ type, reason, image: snapshot() });
  }

  function judge(problem, now) {
    for (const key of Object.keys(RULES)) {
      if (key !== problem) { delete since[key]; flagged[key] = false; continue; }
      since[key] ||= now;
      const secs = (now - since[key]) / 1000, rule = RULES[key];
      if (secs >= rule.flag && !flagged[key]) { flagged[key] = true; raise(key, rule.text); }
      else if (secs >= rule.warn && !flagged[key] && armed) handlers.warn?.(rule.text);
      // a problem that keeps going is flagged again every 8 seconds
      if (secs >= rule.flag + 8) { since[key] = now - rule.flag * 1000; flagged[key] = false; }
    }
    if (!problem) handlers.warn?.('');
  }

  function tick(mine) {
    if (mine !== run) return;
    const v = video(), started = performance.now();
    if (v.readyState >= 2 && v.videoWidth) {
      try {
        const stamp = lastStamp = Math.max(lastStamp + 1, performance.now());
        const result = models.face.detectForVideo(v, stamp);
        const now = Date.now(), faces = result.faceLandmarks || [];
        if (now >= lightDue) { lightDue = now + 700; dark = light() < 22; }
        if (models.objects && now >= objectsDue) {
          objectsDue = now + 450;
          lastStamp += 1;
          items = models.objects.detectForVideo(v, lastStamp).detections || [];
          itemHits = items.length ? itemHits + 1 : 0;
          if (itemHits >= 2 && now - itemAt > 7000 && armed) {
            itemAt = now; stats.itemsSeen++;
            const name = items[0].categories[0].categoryName;
            raise('item', `A ${name} showed up`);
          }
        }
        let problem = '', look = null;
        if (dark) problem = 'covered';
        else if (!faces.length) problem = 'missing';
        else if (faces.length > 1) problem = 'crowd';
        else {
          const p = look = pose(result);
          if (!base) {
            // calibrate on 18 steady frames of the person looking at the screen
            calib = Math.abs(p.yaw) < 30 ? [...calib, p] : [];
            // done after 18 frames, or 1.5 seconds on a slower machine
            if (calib.length === 1) calibStart = now;
            const done = calib.length ? Math.max(calib.length / 18, Math.min(calib.length / 6, (now - calibStart) / 1500)) : 0;
            handlers.step?.('calibrate', null, Math.min(100, Math.round(done * 100)));
            if (done >= 1) {
              base = Object.fromEntries(['yaw', 'pitch', 'side', 'down'].map(k => [k, calib.reduce((a, x) => a + x[k], 0) / calib.length]));
              handlers.step?.('calibrate', true, 100);
            }
          } else if (!corner) learnCorner(p, now);
          else if (isAway(p)) problem = 'away';
        }
        if (base && !corner && !look) learnCorner(null, now);
        if (armed) judgeCorner(look, now);
        if (armed) { stats.totalTicks++; if (problem) stats.awayTicks++; judge(problem, now); }
        draw(faces, problem ? '#ff3b5c' : '#c9f535');
        status(problem ? RULES[problem].text : !base ? 'Hold still, look here' : !corner ? 'Now look at the corner dot' : items.length ? 'Put that away' : 'Focused',
          problem || items.length ? 'bad' : base ? 'ok' : '');
      } catch (e) { console.warn('focus frame skipped', e.message); }
    }
    loop = setTimeout(() => tick(mine), Math.max(15, 80 - (performance.now() - started)));
  }

  function arm(events) {
    handlers = events; since = {}; flagged = {}; itemHits = 0; itemAt = 0;
    stats = blank(); stats.cameraOn = Boolean(stream && models);
    armed = true;
  }
  function close() {
    run++; armed = false; clearTimeout(loop); items = []; dark = false; lightDue = 0;
    endCornerStep(); watchUntil = 0;
    stream?.getTracks().forEach(t => { t.onended = null; t.stop(); }); stream = null;
    $('pip').classList.remove('show');
    status('Camera off');
  }

  $('pip-min').addEventListener('click', () => $('pip').classList.toggle('min'));
  return {
    open, arm, close, mount, snapshot, status, watchCorner,
    disarm: () => { armed = false; },
    ready: () => Boolean(stream && models && base && corner),
    stats: () => ({ ...stats }),
    preload: () => loadModels().catch(() => {})
  };
})();
