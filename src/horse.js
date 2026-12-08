// The paper horse. Every friend wraps one band of thread (in their colour)
// around the body and adds one strand to the mane. 12 bands = fully wrapped.
import { GOAL } from '../shared/proto.js';

const BODY =
  'M100,92 C130,84 175,86 205,84 C215,70 228,52 240,38 L246,24 L253,36 C263,38 277,46 290,58 ' +
  'C297,64 294,73 285,72 C276,72 266,68 258,64 C252,72 246,86 242,100 C246,118 240,136 226,144 ' +
  'C200,150 150,152 116,146 C100,143 88,130 88,114 C88,104 92,96 100,92 Z';
const LEGS = {
  front: ['M226,138 C229,160 231,178 227,206', 'M212,144 C210,166 206,183 211,206'],
  hind: ['M114,140 C121,160 111,178 113,206', 'M132,145 C139,166 133,184 130,206'],
};
const TAIL = [
  'M92,98 C70,96 58,112 50,140',
  'M90,102 C68,108 62,130 60,158',
  'M90,106 C74,120 74,142 79,166',
  'M92,97 C76,88 62,94 54,112',
];
// Bands spread out from the middle of the body so early friends show up well.
const BAND_ORDER = [5, 6, 4, 7, 3, 8, 2, 9, 1, 10, 0, 11];
const X0 = 84, X1 = 300, STEP = 3.6;

export function stageOf(n) {
  if (n >= GOAL) return { key: 'gallop', name: '一馬當先', en: 'Galloping', next: null };
  if (n >= 6) return { key: 'trot', name: '小跑', en: 'Trotting', next: GOAL };
  if (n >= 3) return { key: 'walk', name: '起步', en: 'Walking', next: 6 };
  if (n >= 1) return { key: 'stand', name: '初繫', en: 'First thread', next: 3 };
  return { key: 'sketch', name: '紙馬', en: 'Paper horse', next: 1 };
}

// colors: one colour per friend in the order they were met.
// animate: index of the band to sew in with an animation (or -1).
export function horseSVG(colors, { animate = -1, uid = 'h' } = {}) {
  const n = colors.length;
  const stage = stageOf(n);
  const bandW = (X1 - X0) / GOAL;

  // Each friend's band is its own <g>, clipped to the body inside the group,
  // so a band can be moved out on its own (the "unravel" view) and keep its shape.
  const bands = colors.map((c, i) => {
    const band = BAND_ORDER[i % GOAL];
    const layer = Math.floor(i / GOAL); // after 12, wrap a second layer the other way
    const slant = layer % 2 ? -26 : 26;
    const lines = [];
    for (let x = X0 + band * bandW, k = 0; x < X0 + (band + 1) * bandW - 0.5; x += STEP, k++) {
      const lx = x + layer * 1.8;
      const anim = i === animate ? ` class="sew" style="animation-delay:${(k * 0.09 + 0.2).toFixed(2)}s"` : '';
      lines.push(
        `<line x1="${(lx + slant).toFixed(1)}" y1="18" x2="${(lx - slant).toFixed(1)}" y2="156" stroke="${c}" pathLength="1"${anim}/>`
      );
    }
    const cx = (X0 + (band + 0.5) * bandW).toFixed(1);
    return `<g class="band" data-i="${i}" data-slot="${band}" data-cx="${cx}"><g clip-path="url(#${uid}-clip)">${lines.join('')}</g></g>`;
  });

  // Mane: one strand per friend, faint sketch strands for the rest.
  const mane = [];
  for (let i = 0; i < GOAL; i++) {
    const t = i / (GOAL - 1);
    const px = 238 - t * 34, py = 42 + t * 42;
    const d = `M${px.toFixed(1)},${py.toFixed(1)} c-8,-6 -18,-4 -26,${(4 + t * 6).toFixed(1)}`;
    const c = colors[i];
    const anim = i === animate ? ' class="sew" style="animation-delay:.1s"' : '';
    mane.push(
      c
        ? `<path d="${d}" stroke="${c}" stroke-width="3.2" pathLength="1"${anim}/>`
        : `<path d="${d}" class="sketch" stroke-width="1.4"/>`
    );
  }

  const lead = colors[n - 1];
  const limb = (d, i) =>
    n ? `<path d="${d}" stroke="${colors[i % n]}" stroke-width="7"/>` : `<path d="${d}" class="sketch" stroke-width="6"/>`;
  const tail = TAIL.map((d, i) =>
    n ? `<path d="${d}" stroke="${colors[(n - 1 - i + n * 4) % n]}" stroke-width="3"/>` : `<path d="${d}" class="sketch" stroke-width="1.6"/>`
  ).join('');

  return `
<svg class="horse stage-${stage.key}" viewBox="0 0 320 240" role="img" aria-label="${stage.name}, ${n} threads">
  <defs><clipPath id="${uid}-clip"><path d="${BODY}"/></clipPath></defs>
  <ellipse class="shadow" cx="170" cy="210" rx="78" ry="6"/>
  <g class="bob">
    <g class="tail" fill="none" stroke-linecap="round">${tail}</g>
    <g class="legs hind" fill="none" stroke-linecap="round">${LEGS.hind.map(limb).join('')}</g>
    <g class="legs front" fill="none" stroke-linecap="round">${LEGS.front.map((d, i) => limb(d, i + 1)).join('')}</g>
    <path d="${BODY}" class="body-fill"/>
    <g class="bands" stroke-width="2.1" stroke-linecap="round">${bands.join('')}</g>
    <path d="${BODY}" class="${n ? 'outline' : 'sketch'}" fill="none" stroke-width="${n ? 1.4 : 1.8}"/>
    <g class="mane" fill="none" stroke-linecap="round">${mane.join('')}</g>
    <circle cx="268" cy="50" r="2.6" class="eye"/>
    ${n >= GOAL ? `<circle cx="268" cy="50" r="7" class="eye-glow"/>` : ''}
  </g>
  ${lead ? `<path class="lead" d="M227,150 C250,190 290,200 318,232" stroke="${lead}" pathLength="1"/>` : ''}
</svg>`;
}

// Shapes reused by the particle board.
export const SHAPES = { BODY, LEGS, TAIL };

// "Unravel": tap the horse and each friend's band slides out with their name.
// mode 'explode' = exploded diagram (used in the game), 'peel' = strips float up (lab only).
export function setupUnravel(svg, { names, colors, mode = 'explode', viewBox = '-30 -30 380 300' }) {
  svg.classList.add('unravel', 'mode-' + mode);
  svg.setAttribute('viewBox', viewBox);
  const NS = 'http://www.w3.org/2000/svg';
  const labels = document.createElementNS(NS, 'g');
  labels.setAttribute('class', 'labels');
  svg.appendChild(labels);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

  svg.querySelectorAll('.band').forEach((g) => {
    const i = +g.dataset.i, slot = +g.dataset.slot, cx = +g.dataset.cx;
    const up = slot % 2 === 0;
    const explode = mode === 'explode';
    const dx = explode ? (slot - 5.5) * 9 : (slot - 5.5) * 4;
    const dy = explode ? (up ? -6 : 6) : -70 - (slot % 3) * 14;
    const r = explode ? 0 : (slot - 5.5) * 2.2;
    g.style.setProperty('--dx', dx + 'px');
    g.style.setProperty('--dy', dy + 'px');
    g.style.setProperty('--r', r + 'deg');
    g.style.setProperty('--k', i % GOAL);
    if (i >= GOAL) return; // second-layer bands share a slot; label only the first wrap
    const lx = cx + dx;
    const ly = explode ? (up ? -14 : 238) : 226;
    const line = explode
      ? `<line x1="${lx}" y1="${up ? 30 + dy : 150 + dy}" x2="${lx}" y2="${up ? ly + 4 : ly - 14}"/>`
      : '';
    const text = explode
      ? `<text x="${lx}" y="${ly}" fill="${colors[i]}" text-anchor="middle">${esc(names[i])}</text>`
      : `<text x="${lx}" y="${ly}" fill="${colors[i]}" transform="rotate(40 ${lx} ${ly})">${esc(names[i])}</text>`;
    labels.insertAdjacentHTML('beforeend', `<g class="label" style="--k:${i}">${line}${text}</g>`);
  });
  return () => svg.classList.toggle('open');
}
