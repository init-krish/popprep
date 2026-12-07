// Bubbles, pops, confetti, paper-tear transitions and tiny sounds.
const FX = (() => {
  const COLORS = ['#6c3bff', '#c9f535', '#ff5fa8', '#ff7a2f', '#35dcc8', '#ffd23f'];
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let ctx = null, muted = false;

  function audio() {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }
  function blip(from = 420, to = 900, len = 0.09, vol = 0.07) {
    if (muted) return;
    try {
      const a = audio(), o = a.createOscillator(), g = a.createGain(), t = a.currentTime;
      o.frequency.setValueAtTime(from, t);
      o.frequency.exponentialRampToValueAtTime(to, t + len);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + len);
      o.connect(g).connect(a.destination);
      o.start(t); o.stop(t + len);
    } catch { /* sound is optional */ }
  }

  function burst(x, y, n = 12, spread = 80) {
    if (calm) return;
    for (let i = 0; i < n; i++) {
      const d = document.createElement('i'), size = 6 + Math.random() * 9;
      d.className = 'confetti'; Guard.own(d);
      Object.assign(d.style, {
        left: x + 'px', top: y + 'px', width: size + 'px', height: size + 'px',
        background: COLORS[i % COLORS.length], borderRadius: i % 3 ? '50%' : '2px'
      });
      document.body.appendChild(d);
      const angle = Math.random() * Math.PI * 2, dist = spread * (0.4 + Math.random());
      d.animate([
        { transform: 'translate(0,0) scale(1)', opacity: 1 },
        { transform: `translate(${Math.cos(angle) * dist}px,${Math.sin(angle) * dist + 40}px) rotate(${Math.random() * 360}deg) scale(.3)`, opacity: 0 }
      ], { duration: 650 + Math.random() * 400, easing: 'cubic-bezier(.2,.8,.4,1)' }).onfinish = () => d.remove();
    }
  }
  function rain() {
    for (let i = 0; i < 7; i++) setTimeout(() => burst(Math.random() * innerWidth, 80 + Math.random() * 220, 18, 130), i * 160);
    blip(500, 1300, 0.25);
  }

  // Paper tear: two sheets slam shut, we swap the screen, then they rip apart.
  function tear(swap) {
    const el = document.getElementById('tear');
    if (calm) return swap();
    el.style.setProperty('--c', COLORS[[0, 2, 3, 4][Math.floor(Math.random() * 4)]]);
    const edge = side => {
      const pts = [];
      for (let i = 0; i <= 24; i++) {
        const y = (i / 24) * 100, x = 90 + (i % 2) * 6 + Math.random() * 4;
        pts.push(`${side === 'left' ? x : 100 - x}% ${y}%`);
      }
      return side === 'left' ? `polygon(0 0,${pts.join(',')},0 100%)` : `polygon(100% 0,${pts.join(',')},100% 100%)`;
    };
    el.querySelector('.left').style.clipPath = edge('left');
    el.querySelector('.right').style.clipPath = edge('right');
    el.classList.remove('run'); void el.offsetWidth; el.classList.add('run');
    blip(900, 140, 0.18, 0.05);
    setTimeout(swap, 480);
    setTimeout(() => el.classList.remove('run'), 1050);
  }

  // Floating bubbles you can pop by tapping empty space.
  const canvas = document.getElementById('bubbles'), g = canvas.getContext('2d');
  let bubbles = [];
  const spawn = (anywhere) => ({
    x: Math.random() * innerWidth, y: anywhere ? Math.random() * innerHeight : innerHeight + 60,
    r: 10 + Math.random() * 34, v: 0.15 + Math.random() * 0.45, p: Math.random() * 6, c: COLORS[Math.floor(Math.random() * COLORS.length)]
  });
  function resize() {
    canvas.width = innerWidth; canvas.height = innerHeight;
    bubbles = Array.from({ length: innerWidth < 700 ? 10 : 22 }, () => spawn(true));
  }
  function frame() {
    g.clearRect(0, 0, canvas.width, canvas.height);
    bubbles.forEach((b, i) => {
      if (!calm) { b.y -= b.v; b.p += 0.012; b.x += Math.sin(b.p) * 0.3; }
      g.globalAlpha = 0.3; g.fillStyle = b.c;
      g.beginPath(); g.arc(b.x, b.y, b.r, 0, 7); g.fill();
      g.globalAlpha = 0.55; g.strokeStyle = '#1d1533'; g.lineWidth = 1.4; g.stroke();
      g.strokeStyle = '#fff'; g.lineWidth = 3;
      g.beginPath(); g.arc(b.x, b.y, b.r * 0.65, 3.5, 4.5); g.stroke();
      if (b.y < -60) bubbles[i] = spawn(false);
    });
    requestAnimationFrame(frame);
  }
  addEventListener('resize', resize);
  addEventListener('pointerdown', e => {
    if (document.body.classList.contains('in-room')) return;
    if (e.target.closest('button,a,input,textarea,label,summary,.paper,.speech')) {
      if (e.target.closest('button,.chip,.card')) blip();
      if (e.target.closest('.btn-pop,.chip')) burst(e.clientX, e.clientY, 9, 55);
      return;
    }
    const i = bubbles.findIndex(b => Math.hypot(b.x - e.clientX, b.y - e.clientY) < b.r + 8);
    if (i >= 0) { burst(e.clientX, e.clientY, 14, 70); blip(300, 1200); bubbles[i] = spawn(false); }
  });
  resize(); frame();

  return { audio, blip, burst, rain, tear, setMuted: v => { muted = v; }, isMuted: () => muted };
})();
