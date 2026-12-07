// Screen record for the strict room. The candidate shares their ENTIRE screen and the page keeps
// a snapshot at the start, every 30 seconds and with each flag, for whoever reads the report.
// Nothing is drawn over the interview and nothing is flagged automatically from the picture.
// Snapshots stay in this browser tab. Windows that hide themselves from capture will not appear.
const ScreenWatch = (() => {
  const EVERY = 30000, KEEP = 24;
  let stream = null, video = null, report = null, timer = 0, started = 0, shots = [];
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const supported = () => Boolean(navigator.mediaDevices?.getDisplayMedia);
  // Chrome's own "is sharing your screen" bar sits at the bottom centre, so reaching for it is allowed.
  const inShareBar = (x, y) => Math.abs(x - innerWidth / 2) < 360 && y > innerHeight - 160;

  // Must be called from a click.
  async function share(onEnded) {
    stop();
    const s = await navigator.mediaDevices.getDisplayMedia({
      video: { displaySurface: 'monitor', frameRate: 4 }, audio: false,
      monitorTypeSurfaces: 'include', surfaceSwitching: 'exclude'
    });
    const track = s.getVideoTracks()[0];
    const surface = track.getSettings().displaySurface;
    if (surface && surface !== 'monitor') {
      s.getTracks().forEach(t => t.stop());
      throw new Error('Choose “Entire screen”, not a window or a tab.');
    }
    const view = document.createElement('video');
    view.muted = true; view.playsInline = true; view.srcObject = s;
    try { await Promise.race([view.play(), wait(5000).then(() => { throw new Error('no picture'); })]); }
    catch {
      s.getTracks().forEach(t => t.stop());
      throw new Error('The shared screen sent no picture. Try sharing again.');
    }
    stream = s; video = view;
    track.onended = () => {
      const armed = Boolean(timer);
      if (armed) report?.({ type: 'share', reason: 'Screen sharing was stopped during the interview' });
      stop();
      onEnded?.();
    };
  }

  function snapshot() {
    if (!video || video.readyState < 2 || !video.videoWidth) return null;
    const c = document.createElement('canvas');
    c.width = 720; c.height = Math.round(video.videoHeight * 720 / video.videoWidth);
    c.getContext('2d').drawImage(video, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.6);
  }
  function keep() {
    const image = snapshot();
    if (!image) return;
    shots.push({ at: Math.floor((Date.now() - started) / 1000), image });
    if (shots.length > KEEP) shots.splice(1, 1);   // always keep the first one
  }

  function arm(onIssue) {
    disarm();
    if (!stream) return;
    report = onIssue; started = Date.now(); shots = [];
    keep();
    timer = setInterval(keep, EVERY);
  }
  function disarm() { clearInterval(timer); timer = 0; }
  function stop() {
    disarm();
    stream?.getTracks().forEach(t => { t.onended = null; t.stop(); });
    stream = null; video = null;
  }

  return { inShareBar, supported, share, snapshot, arm, disarm, stop, log: () => shots.slice(), ready: () => Boolean(stream) };
})();
