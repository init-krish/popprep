// Interviewer speech (with lip-sync) and microphone answers (live preview + accurate transcript).
const Voice = (() => {
  let turn = 0, source = null, raf = 0, face = null, abort = null;
  const cache = new Map();

  function hush() {
    turn++;
    abort?.abort(); abort = null;
    if (source) { source.onended = null; try { source.stop(); } catch { /* already stopped */ } source = null; }
    window.speechSynthesis?.cancel();
    cancelAnimationFrame(raf);
    face?.talk(0); face = null;
  }

  async function fetchAudio(text, voice, signal) {
    const key = voice + text;
    if (!cache.has(key)) {
      const ask = () => fetch('/api/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ input: text, voice }), signal });
      let res = await ask();
      if (res.status >= 500) { await new Promise(r => setTimeout(r, 900)); res = await ask(); }
      if (!res.ok) throw new Error('tts');
      cache.set(key, await res.arrayBuffer());
    }
    return cache.get(key).slice(0);
  }

  // Last resort: the most natural English voice this browser has, matched to the interviewer.
  function bestLocalVoice(gender) {
    const female = /female|samantha|aria|jenny|ava|emma|sonia|neerja|zira|karen|moira|tessa|veena/i;
    const male = /\bmale\b|daniel|guy|andrew|brian|ryan|david|mark|alex|rishi|prabhat|aaron/i;
    const score = v => (/natural|neural|premium|enhanced|siri/i.test(v.name) ? 8 : 0) + (/google/i.test(v.name) ? 4 : 0)
      + ((gender === 'm' ? male : female).test(v.name) ? 3 : 0) + (/en[-_]IN/i.test(v.lang) ? 2 : /en[-_](GB|US)/i.test(v.lang) ? 1 : 0);
    return speechSynthesis.getVoices().filter(v => /^en/i.test(v.lang)).sort((a, b) => score(b) - score(a))[0];
  }
  window.speechSynthesis?.getVoices();

  async function speak(text, who, avatar, onDone, onBackup) {
    hush();
    const mine = turn;
    face = avatar;
    abort = new AbortController();
    const done = () => { if (mine !== turn) return; cancelAnimationFrame(raf); avatar?.talk(0); onDone?.(); };
    try {
      const ac = FX.audio();
      const data = await fetchAudio(text, who.voice, abort.signal);
      const buffer = await ac.decodeAudioData(data);
      if (mine !== turn) return;
      await Promise.race([ac.resume(), new Promise(r => setTimeout(r, 600))]);
      if (ac.state !== 'running') throw new Error('audio locked');
      const analyser = ac.createAnalyser(); analyser.fftSize = 512;
      const bytes = new Uint8Array(analyser.fftSize);
      source = ac.createBufferSource(); source.buffer = buffer;
      source.connect(analyser); analyser.connect(ac.destination);
      source.onended = done; source.start();
      const move = () => {
        if (mine !== turn) return;
        analyser.getByteTimeDomainData(bytes);
        const rms = Math.sqrt(bytes.reduce((s, v) => s + ((v - 128) / 128) ** 2, 0) / bytes.length);
        avatar?.talk(Math.min(1, rms * 5));
        raf = requestAnimationFrame(move);
      };
      move();
    } catch (e) {
      if (mine !== turn) return;
      console.warn('using browser voice:', e.message);
      if (!window.speechSynthesis) return done();
      onBackup?.();
      const u = new SpeechSynthesisUtterance(text);
      const local = bestLocalVoice(who.gender);
      if (local) { u.voice = local; u.lang = local.lang; } else u.lang = 'en-IN';
      const timer = setInterval(() => { if (mine !== turn) return clearInterval(timer); avatar?.talk(Math.random() * 0.7); }, 110);
      u.onend = u.onerror = () => { clearInterval(timer); done(); };
      speechSynthesis.speak(u);
    }
  }

  /* ── Recording ── */
  const mimeType = () => ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']
    .find(t => window.MediaRecorder?.isTypeSupported(t)) || '';

  async function record({ onLevel, onLive }) {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) throw new Error('This browser cannot record. Type your answer instead.');
    hush();
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    const ac = FX.audio();
    const node = ac.createMediaStreamSource(stream), analyser = ac.createAnalyser();
    analyser.fftSize = 256; node.connect(analyser);
    const bins = new Uint8Array(analyser.frequencyBinCount);
    let frameId = 0;
    const meter = () => {
      analyser.getByteFrequencyData(bins);
      onLevel?.(bins);
      frameId = requestAnimationFrame(meter);
    };
    meter();

    const type = mimeType(), chunks = [];
    const rec = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 32000 } : {});
    rec.ondataavailable = e => { if (e.data?.size) chunks.push(e.data); };
    rec.start(250);

    // Live preview while talking (Chrome). A fresh recogniser per recording, so old words never come back.
    let live = '', recog = null, active = true;
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SR) {
      let committed = '';
      const begin = () => {
        recog = new SR(); recog.continuous = true; recog.interimResults = true; recog.lang = 'en-IN';
        let finals = '';
        recog.onresult = e => {
          if (!active) return;
          let interim = ''; finals = '';
          for (const r of e.results) { if (r.isFinal) finals += r[0].transcript + ' '; else interim += r[0].transcript; }
          live = (committed + finals + interim).trim();
          onLive?.(live);
        };
        recog.onerror = e => { if (e.error !== 'no-speech') active && (recog.onend = null); };
        recog.onend = () => { committed += finals; if (active) { try { begin(); } catch { /* preview only */ } } };
        recog.start();
      };
      try { begin(); } catch { /* preview only */ }
    }

    function release() {
      active = false;
      try { recog?.stop(); } catch { /* noop */ }
      cancelAnimationFrame(frameId);
      node.disconnect();
      stream.getTracks().forEach(t => t.stop());
    }

    return {
      cancel() { try { rec.stop(); } catch { /* noop */ } release(); },
      async stop() {
        await new Promise(resolve => { rec.onstop = resolve; rec.stop(); });
        const preview = live;
        release();
        const blob = new Blob(chunks, { type: type || 'audio/webm' });
        const form = new FormData();
        form.append('audio', blob, 'answer');
        const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 15000);
        try {
          const res = await fetch('/api/transcribe', { method: 'POST', body: form, signal: ctl.signal });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error);
          return { text: (data.text || '').trim(), engine: data.engine };
        } catch (e) {
          if (preview) return { text: preview, engine: 'browser' };
          throw new Error('Could not turn that into text. Try again or type it.');
        } finally { clearTimeout(timer); }
      }
    };
  }

  return { speak, hush, record };
})();
