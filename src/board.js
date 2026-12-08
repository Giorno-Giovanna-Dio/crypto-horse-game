import './board.css';
import QRCode from 'qrcode';
import { createSwarm } from './particles.js';

import { LANG, langButton, t, wireLang } from './i18n.js';

const $ = (s) => document.querySelector(s);
// Static board text lives in board.html (Chinese); swap it when the language is English.
if (LANG === 'en') {
  document.title = 'Red Thread Board · Crypto Horse';
  document.querySelectorAll('[data-t]').forEach((el) => (el.innerHTML = t(el.dataset.t)));
}
$('#langSlot').outerHTML = langButton('pill dark');
wireLang();
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// Names sit outside the clock, so keep them short enough to stay on screen.
const short = (n) => ([...n].length > 8 ? [...n].slice(0, 7).join('') + '…' : n);
const known = new Set(); // edges already drawn, so only new ones animate
let lastV = -1;
let first = true;

// 3B particle horse: on each new thread, everyone's dots swarm into a horse.
// Guard: shrink any name that would poke out of the frame, whatever its length or
// the screen's font size. Runs after each render and on resize.
function fitLabels() {
  document.querySelectorAll('#web .node text').forEach((t) => {
    t.style.fontSize = '';
    let size = parseFloat(getComputedStyle(t).fontSize);
    for (let b = t.getBBox(); (b.x < -496 || b.x + b.width > 496) && size > 12; b = t.getBBox()) {
      size *= 0.9;
      t.style.fontSize = size + 'px';
    }
  });
}
addEventListener('resize', fitLabels);

let seats = []; // [{x, y, color}] in SVG units (viewBox -500..500)
let seatEdges = []; // [[i, j]] into seats
const web = $('.web');
const canvas = document.createElement('canvas');
canvas.className = 'swarm';
web.appendChild(canvas);
web.addEventListener('click', () => swarm.play()); // tap to replay, handy for demos
const svgEl = $('#web');
const swarm = createSwarm(canvas, {
  trails: true,
  homes() {
    // SVG units -> canvas px (viewBox is 1000 wide, scaled to fit, centred).
    const c = canvas.getBoundingClientRect(), r = svgEl.getBoundingClientRect();
    const k = Math.min(r.width, r.height) / 1000;
    const ox = r.left - c.left + r.width / 2, oy = r.top - c.top + r.height / 2;
    return seats.map((p) => ({ x: ox + p.x * k, y: oy + p.y * k, color: p.color }));
  },
  edges: () => seatEdges,
  onPhase(phase) {
    if (phase === 'start') {
      svgEl.classList.add('swarming');
      setTimeout(() => svgEl.classList.remove('swarming'), 4200); // fade back in as the dots fly home
    }
  },
});

QRCode.toString(location.origin + '/', { type: 'svg', margin: 1, color: { dark: '#231f1cff', light: '#00000000' } }).then(
  (svg) => ($('#joinQR').innerHTML = svg)
);

function render({ players, edges }) {
  $('#nThreads').textContent = edges.length;
  $('#nHorses').textContent = players.length;

  // Players sit around a clock face, like the 12:12 scene in the invitation.
  const sorted = [...players].sort((a, b) => a.joined - b.joined);
  const R = 380;
  const pos = {};
  sorted.forEach((p, i) => {
    const a = (i / Math.max(sorted.length, 1)) * Math.PI * 2 - Math.PI / 2;
    pos[p.id] = { x: Math.cos(a) * R, y: Math.sin(a) * R, a, p };
  });
  const byId = Object.fromEntries(players.map((p) => [p.id, p]));
  seats = sorted.map((p) => ({ x: pos[p.id].x, y: pos[p.id].y, color: p.color }));
  const seatIndex = Object.fromEntries(sorted.map((p, i) => [p.id, i]));
  seatEdges = edges.filter(([x, y]) => x in seatIndex && y in seatIndex).map(([x, y]) => [seatIndex[x], seatIndex[y]]);

  const ticks = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    return `<line x1="${Math.cos(a) * 440}" y1="${Math.sin(a) * 440}" x2="${Math.cos(a) * 460}" y2="${Math.sin(a) * 460}" class="tick"/>`;
  }).join('');

  const fresh = [];
  const threads = edges
    .filter(([x, y]) => pos[x] && pos[y])
    .map(([x, y, at]) => {
      const k = x + y;
      const isNew = !known.has(k) && !first;
      known.add(k);
      if (isNew) fresh.push([x, y]);
      const A = pos[x], B = pos[y];
      const d = `M${A.x.toFixed(1)},${A.y.toFixed(1)} Q${((A.x + B.x) * 0.18).toFixed(1)},${((A.y + B.y) * 0.18).toFixed(1)} ${B.x.toFixed(1)},${B.y.toFixed(1)}`;
      return `<path d="${d}" class="thread${isNew ? ' new' : ''}" pathLength="1"/>`;
    })
    .join('');

  const max = Math.max(1, ...players.map((p) => p.n));
  const nodes = sorted
    .map((p) => {
      const { x, y, a } = pos[p.id];
      const r = 7 + (p.n / max) * 10;
      const lx = Math.cos(a) * (R + 26 + r), ly = Math.sin(a) * (R + 26 + r);
      const anchor = Math.abs(Math.cos(a)) < 0.3 ? 'middle' : Math.cos(a) > 0 ? 'start' : 'end';
      const hot = fresh.some(([u, v]) => u === p.id || v === p.id);
      return `<g class="node${hot ? ' hot' : ''}">
        <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="${p.color}"/>
        <text x="${lx.toFixed(1)}" y="${(ly + 6).toFixed(1)}" text-anchor="${anchor}">${esc(short(p.name))}<tspan dx="6" class="n">${p.n}</tspan></text>
      </g>`;
    })
    .join('');

  $('#web').innerHTML = `
    <circle r="460" class="rim"/><circle r="430" class="rim2"/>${ticks}
    <text y="-6" class="clock">${edges.length}</text><text y="34" class="clock-sub">${t('clockSub')}</text>
    ${threads}${nodes}`;
  fitLabels();

  $('#rank').innerHTML = [...players]
    .sort((a, b) => b.n - a.n || a.joined - b.joined)
    .slice(0, 10)
    .map((p) => `<li style="--c:${p.color}"><span>${esc(p.name)}</span><b>${p.n}</b></li>`)
    .join('');

  if (fresh.length) {
    const [x, y] = fresh[fresh.length - 1];
    const f = $('#feed');
    f.textContent = t('feedTied', { a: byId[x]?.name, b: byId[y]?.name });
    f.classList.remove('on');
    void f.offsetWidth;
    f.classList.add('on');
    // Let the new thread draw itself first, then the swarm.
    setTimeout(() => swarm.play(), 1500);
  }
  first = false;
}

async function tick() {
  try {
    const { b } = await (await fetch('/api/game?a=ver&id=board')).json();
    if (b !== lastV) {
      const data = await (await fetch('/api/game?a=board')).json();
      lastV = data.v;
      render(data);
    }
  } catch { /* keep trying */ }
  setTimeout(tick, 3000);
}
tick();
