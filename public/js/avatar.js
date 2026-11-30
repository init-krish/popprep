// Hand-drawn SVG interviewers. No external service: eyes blink, mouth follows the voice.
const Avatar = (() => {
  const ink = '#1d1533';
  const LOOKS = {
    'Friendly HR': { bg: '#35dcc8', skin: '#e8ad85', hair: '#3a2140', style: 'bob', brow: 0, extra: 'blush', top: '#ff5fa8' },
    'Apathetic Startup Founder': { bg: '#ffd23f', skin: '#f2c29b', hair: '#8a4b24', style: 'messy', brow: 3, extra: 'headset', top: '#2b2b44', lids: true },
    'Brutal Tech Lead': { bg: '#6c3bff', skin: '#b97a56', hair: '#18121f', style: 'short', brow: 9, extra: 'glasses', top: '#c9f535' },
    'Fortune 500 Exec': { bg: '#ff7a2f', skin: '#d79a72', hair: '#555064', style: 'slick', brow: 3, extra: 'tie', top: '#25305c' },
    'Ruthless VC': { bg: '#ff5fa8', skin: '#f0bb95', hair: '#141018', style: 'bun', brow: 10, extra: 'glasses', top: '#17102b' },
    'Senior Partner': { bg: '#c9f535', skin: '#c68a64', hair: '#e8e4ee', style: 'slick', brow: 4, extra: 'tie', top: '#4a2d52' },
    'Strict Judge': { bg: '#35a7ff', skin: '#9d6447', hair: '#f4f1ea', style: 'wig', brow: 8, extra: 'collar', top: '#141018' },
    buddy: { bg: '#c9f535', skin: '#ffb38a', hair: '#6c3bff', style: 'tuft', brow: 0, extra: 'blush', top: '#ff5fa8' }
  };
  const HAIR = {
    bob: 'M52 100C44 38 156 38 148 100L154 138Q138 142 134 124L136 90Q108 82 90 62Q82 84 64 90L66 124Q60 142 46 138Z',
    messy: 'M56 92Q48 62 70 58Q66 38 92 48Q104 28 118 46Q146 36 140 62Q158 70 144 94Q132 68 112 72Q94 60 82 76Q68 70 56 92Z',
    short: 'M58 88Q56 44 100 44Q146 44 142 88Q134 66 120 66L74 68Q64 72 58 88Z',
    slick: 'M58 90Q50 44 104 42Q150 42 143 92Q136 60 96 66Q74 68 58 90Z',
    bun: 'M58 94Q54 50 88 48Q80 20 112 24Q136 30 116 50Q146 56 142 94Q130 62 100 62Q70 62 58 94Z',
    wig: 'M50 108Q26 96 48 82Q30 60 58 56Q60 28 100 34Q142 28 142 56Q170 60 152 82Q174 96 150 108Q164 130 138 128L142 84Q124 58 100 62Q76 58 58 84L62 128Q36 130 50 108Z',
    tuft: 'M62 82Q60 54 92 56Q82 30 108 28Q100 44 124 50Q144 60 138 84Q120 62 100 66Q78 62 62 82Z'
  };

  const SMILE = 'M85 127Q100 143 115 127', FROWN = 'M86 138Q100 122 114 138', WAVY = 'M87 134q7 -7 13 0t13 -2';

  function create(el, key) {
    const k = LOOKS[key] || LOOKS.buddy;
    const extra = {
      glasses: `<g fill="rgba(255,255,255,.25)" stroke="${ink}" stroke-width="3.5"><rect x="66" y="87" width="30" height="24" rx="8"/><rect x="104" y="87" width="30" height="24" rx="8"/><path d="M96 96h8" fill="none"/></g>`,
      headset: `<g stroke="${ink}" stroke-width="5" fill="none"><path d="M54 104C48 28 152 28 146 104"/><rect x="44" y="94" width="14" height="28" rx="6" fill="#6c3bff"/><rect x="142" y="94" width="14" height="28" rx="6" fill="#6c3bff"/><path d="M150 118Q148 146 120 140" stroke-width="3.5"/></g>`,
      tie: `<path d="M92 162h16l-4 10 8 24-12 6-12-6 8-24z" fill="#ff5fa8" stroke="${ink}" stroke-width="2.5"/>`,
      collar: `<path d="M84 156l16 14 16-14 4 38-14-10-6 16-6-16-14 10z" fill="#fff" stroke="${ink}" stroke-width="2.5"/>`,
      blush: '<g fill="#ff5f7e" opacity=".4"><circle cx="70" cy="116" r="8"/><circle cx="130" cy="116" r="8"/></g>'
    }[k.extra] || '';
    el.innerHTML = `
<svg class="av" viewBox="0 0 200 200" role="img" aria-label="${key === 'buddy' ? 'Study buddy' : 'Interviewer'}" style="width:100%;height:100%;overflow:visible">
  <circle class="av-halo" cx="100" cy="100" r="96" fill="${k.bg}" opacity=".35"/>
  <circle cx="100" cy="100" r="88" fill="${k.bg}" stroke="${ink}" stroke-width="3.5"/>
  <g class="av-body">
    <path d="M48 178Q54 144 100 144T152 178Q130 190 100 189T48 178Z" fill="${k.top}" stroke="${ink}" stroke-width="3.5"/>
    ${k.extra === 'tie' || k.extra === 'collar' ? extra : ''}
    <g class="av-head">
      <ellipse cx="100" cy="102" rx="43" ry="49" fill="${k.skin}" stroke="${ink}" stroke-width="3.5"/>
      <path d="${HAIR[k.style]}" fill="${k.hair}" stroke="${ink}" stroke-width="3.5" stroke-linejoin="round"/>
      <g class="av-eyes" fill="${ink}"><ellipse cx="82" cy="99" rx="5" ry="${k.lids ? 3 : 6.5}"/><ellipse cx="118" cy="99" rx="5" ry="${k.lids ? 3 : 6.5}"/></g>
      <g stroke="${ink}" stroke-width="4" stroke-linecap="round"><path class="av-brow-l" d="M72 ${84 - k.brow / 2}L92 ${84 + k.brow / 2}"/><path class="av-brow-r" d="M128 ${84 - k.brow / 2}L108 ${84 + k.brow / 2}"/></g>
      <path d="M100 106q6 10-3 12" fill="none" stroke="${ink}" stroke-width="2.5" stroke-linecap="round"/>
      <ellipse class="av-mouth" cx="100" cy="132" rx="13" ry="2.5" fill="#7a1f3d" stroke="${ink}" stroke-width="3" ${k.brow === 0 ? 'opacity="0"' : ''}/>
      <path class="av-expr" d="${SMILE}" fill="none" stroke="${ink}" stroke-width="4" stroke-linecap="round" ${k.brow === 0 ? '' : 'opacity="0"'}/>
      ${k.extra === 'tie' || k.extra === 'collar' ? '' : extra}
    </g>
  </g>
</svg>`;
    const q = s => el.querySelector(s);
    const mouth = q('.av-mouth'), eyes = q('.av-eyes'), halo = q('.av-halo'), head = q('.av-head');
    eyes.style.transformOrigin = '100px 99px'; halo.style.transformOrigin = head.style.transformOrigin = '100px 140px';
    eyes.animate([{ transform: 'scaleY(1)', offset: 0 }, { transform: 'scaleY(1)', offset: .94 }, { transform: 'scaleY(.08)', offset: .97 }, { transform: 'scaleY(1)', offset: 1 }],
      { duration: 3400 + Math.random() * 1800, iterations: Infinity });
    head.animate([{ transform: 'rotate(-1.8deg)' }, { transform: 'rotate(1.8deg)' }], { duration: 2800, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' });
    const expr = q('.av-expr'), browL = q('.av-brow-l'), browR = q('.av-brow-r'), ring = halo.nextElementSibling;
    const usual = k.brow === 0 ? SMILE : '';
    let shape = usual;
    const face = {
      mood(name) {
        const look = {
          pleased: [-4, -4, SMILE], annoyed: [10, 10, 'M87 134L113 132'], angry: [18, 18, FROWN],
          puzzled: [-14, 6, WAVY], neutral: [k.brow, k.brow, usual]
        }[name] || [k.brow, k.brow, usual];
        browL.setAttribute('d', `M72 ${84 - look[0] / 2}L92 ${84 + look[0] / 2}`);
        browR.setAttribute('d', `M128 ${84 - look[1] / 2}L108 ${84 + look[1] / 2}`);
        shape = look[2];
        const tint = name === 'angry' ? '#ff3b5c' : name === 'annoyed' ? '#ff7a2f' : k.bg;
        halo.setAttribute('fill', tint); ring.setAttribute('fill', tint);
        face.talk(0);
        if (name === 'angry' || name === 'annoyed') el.animate(
          [0, -9, 8, -6, 4, 0].map(x => ({ transform: `translateX(${x}px)` })), { duration: 520 });
      },
      talk(level) {
        const open = level > 0.08 || !shape;
        if (shape) expr.setAttribute('d', shape);
        expr.setAttribute('opacity', open ? 0 : 1); mouth.setAttribute('opacity', open ? 1 : 0);
        mouth.setAttribute('ry', (2.5 + level * 14).toFixed(1));
        mouth.setAttribute('rx', (13 - level * 3).toFixed(1));
        halo.style.transform = `scale(${1 + level * 0.14})`;
      }
    };
    return face;
  }
  return { create };
})();
