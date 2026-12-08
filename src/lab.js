import './lab.css';
import { COLORS } from '../shared/proto.js';
import { horseSVG, SHAPES } from './horse.js';

const NAMES = ['Jason', 'Mei', 'Ken', 'Amy', 'Sora', '小林', 'Wei', 'Yuki', '阿哲', 'Lin', 'Nora', '岳熹'];
const FRIEND_COLORS = NAMES.map((_, i) => COLORS[i % COLORS.length]);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- 1. Thread unravel ----------
document.querySelectorAll('[data-unravel]').forEach((fig, n) => {
  const mode = fig.dataset.unravel;
  const box = fig.querySelector('.stage-box');
  box.innerHTML = horseSVG(FRIEND_COLORS, { uid: 'lab' + n });
  const svg = box.querySelector('svg');
  svg.classList.add('unravel', 'mode-' + mode);
  svg.setAttribute('viewBox', '-30 -30 380 300');
  const labels = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  labels.setAttribute('class', 'labels');
  svg.appendChild(labels);

  svg.querySelectorAll('.band').forEach((g) => {
    const i = +g.dataset.i, slot = +g.dataset.slot, cx = +g.dataset.cx;
    const up = slot % 2 === 0;
    let dx, dy, r, lx, ly, rot;
    if (mode === 'explode') {
      // Spread the slices apart along x, like an exploded product diagram.
      dx = (slot - 5.5) * 9;
      dy = up ? -6 : 6;
      r = 0;
      lx = cx + dx;
      ly = up ? -14 : 238;
      rot = 0;
    } else {
      // Peel: strips float up and tilt, staggered in the order friends were met.
      dx = (slot - 5.5) * 4;
      dy = -70 - (slot % 3) * 14;
      r = (slot - 5.5) * 2.2;
      lx = cx + dx;
      ly = 226; // names in a slanted row under the horse, each under its strip
      rot = 40;
    }
    g.style.setProperty('--dx', dx + 'px');
    g.style.setProperty('--dy', dy + 'px');
    g.style.setProperty('--r', r + 'deg');
    g.style.setProperty('--k', i);
    const lineY1 = up ? 30 + dy : 150 + dy;
    labels.insertAdjacentHTML(
      'beforeend',
      `<g class="label" style="--k:${i}">
        ${mode === 'explode' ? `<line x1="${lx}" y1="${lineY1}" x2="${lx}" y2="${up ? ly + 4 : ly - 14}"/>` : ''}
        <text x="${lx}" y="${ly}" fill="${FRIEND_COLORS[i]}" ${rot ? `transform="rotate(${rot} ${lx} ${ly})" text-anchor="start"` : 'text-anchor="middle"'}>${NAMES[i]}</text>
      </g>`
    );
  });

  const toggle = () => svg.classList.toggle('open');
  svg.addEventListener('click', toggle);
  fig.querySelector('button').addEventListener('click', toggle);
});

// ---------- 2A. Gooey button ----------
{
  const area = document.getElementById('goo');
  const blob = area.querySelector('.goo-blob');
  const layer = area.querySelector('.goo-layer');
  const label = area.querySelector('.goo-label');
  let tx = 0, ty = 0, x = 0, y = 0, active = false;

  area.addEventListener('pointermove', (e) => {
    const r = area.getBoundingClientRect();
    // Offset from the button centre, capped so the blob stretches but stays attached.
    const ox = e.clientX - r.left - r.width / 2, oy = e.clientY - r.top - r.height / 2;
    const d = Math.hypot(ox, oy), max = 70;
    const s = d > max ? max / d : 1;
    tx = ox * s;
    ty = oy * s;
    active = true;
  });
  area.addEventListener('pointerleave', () => { tx = ty = 0; active = false; });

  const loop = () => {
    x += (tx - x) * 0.16;
    y += (ty - y) * 0.16;
    blob.style.transform = `translate(calc(-50% + ${x}px), calc(-50% + ${y}px)) scale(${active ? 1 : 0.6})`;
    requestAnimationFrame(loop);
  };
  loop();

  label.addEventListener('click', () => {
    if (label.classList.contains('done')) {
      label.classList.remove('done');
      label.textContent = '綁上';
      return;
    }
    // Splash: a few drops fly out, then the goo pulls them back in.
    for (let i = 0; i < 7; i++) {
      const d = document.createElement('span');
      d.className = 'goo-drop';
      const a = (i / 7) * Math.PI * 2 + Math.random() * 0.4;
      const dist = 46 + Math.random() * 30;
      d.style.setProperty('--x', Math.cos(a) * dist + 'px');
      d.style.setProperty('--y', Math.sin(a) * dist * 0.6 + 'px');
      d.style.setProperty('--s', (0.5 + Math.random() * 0.6).toFixed(2));
      layer.appendChild(d);
      setTimeout(() => d.remove(), 1100);
    }
    navigator.vibrate?.(20);
    label.classList.add('done');
    label.textContent = '綁上了 ✓';
  });
}

// ---------- 2B. Hold to tie ----------
{
  const btn = document.getElementById('hold');
  const text = btn.querySelector('span');
  let timer;
  const start = (e) => {
    e.preventDefault();
    if (btn.classList.contains('done')) return reset();
    btn.classList.add('holding');
    timer = setTimeout(() => {
      btn.classList.remove('holding');
      btn.classList.add('done');
      text.textContent = '綁上了';
      navigator.vibrate?.([15, 40, 25]);
    }, reduce ? 10 : 950);
  };
  const cancel = () => {
    clearTimeout(timer);
    btn.classList.remove('holding');
  };
  const reset = () => {
    btn.classList.remove('done');
    text.textContent = '按住綁上';
  };
  btn.addEventListener('pointerdown', start);
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => btn.addEventListener(ev, cancel));
}

// ---------- 3. Particle horse ----------
// Sample points inside the horse shape once, in horse coordinates (320x240).
const horsePoints = (() => {
  const c = document.createElement('canvas').getContext('2d');
  const body = new Path2D(SHAPES.BODY);
  const legs = [...SHAPES.LEGS.front, ...SHAPES.LEGS.hind].map((d) => new Path2D(d));
  const tail = SHAPES.TAIL.map((d) => new Path2D(d));
  const pts = [];
  let guard = 0;
  while (pts.length < 900 && guard++ < 60000) {
    const x = 40 + Math.random() * 260, y = 15 + Math.random() * 200;
    c.lineWidth = 7;
    let hit = c.isPointInPath(body, x, y) || legs.some((p) => c.isPointInStroke(p, x, y));
    if (!hit) {
      c.lineWidth = 3;
      hit = tail.some((p) => c.isPointInStroke(p, x, y));
    }
    if (hit) pts.push([x, y]);
  }
  return pts;
})();

document.querySelectorAll('.pcanvas').forEach((canvas) => {
  const trails = canvas.dataset.trails === '1';
  const ctx = canvas.getContext('2d');
  const btn = canvas.parentElement.querySelector('button');
  let W = 0, H = 0, dpr = 1;
  const PLAYERS = 36, DUST = 520;
  const parts = [];
  const edges = Array.from({ length: 34 }, () => [Math.floor(Math.random() * PLAYERS), Math.floor(Math.random() * PLAYERS)]).filter(([a, b]) => a !== b);

  for (let i = 0; i < PLAYERS + DUST; i++) {
    const player = i < PLAYERS;
    parts.push({
      player,
      color: player ? COLORS[i % COLORS.length] : 'rgba(243,235,219,0.55)',
      size: player ? 3.2 + Math.random() * 2.2 : 0.9 + Math.random() * 0.8,
      seed: Math.random() * 1000,
      delay: Math.random() * 0.45,
      target: horsePoints[(i * 7) % horsePoints.length],
      ang: player ? (i / PLAYERS) * Math.PI * 2 - Math.PI / 2 : Math.random() * Math.PI * 2,
      rad: player ? 1 : 0.55 + Math.random() * 0.75,
      x: 0, y: 0,
    });
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    dpr = Math.min(2, devicePixelRatio || 1);
    W = r.width; H = r.height;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  // Timeline: 0 = clock ring, 1 = horse. Gather 1.8s, hold 2.4s, release 1.6s.
  let phase = 'idle', t0 = 0;
  const trigger = () => { if (phase === 'idle') { phase = 'run'; t0 = performance.now(); } };
  btn.addEventListener('click', trigger);
  canvas.addEventListener('click', trigger);
  setTimeout(trigger, 900);
  setInterval(trigger, 9000);

  const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  const clamp = (x) => Math.max(0, Math.min(1, x));

  function frame(now) {
    const cx = W / 2, cy = H / 2, R = Math.min(W, H) * 0.4;
    const s = Math.min(W / 340, H / 260) * 0.95;
    const ox = cx - 170 * s, oy = cy - 118 * s;
    let el = phase === 'run' ? (now - t0) / 1000 : 0;
    if (el > 5.8) { phase = 'idle'; el = 0; }

    if (trails) {
      ctx.fillStyle = 'rgba(21,26,42,0.16)';
      ctx.fillRect(0, 0, W, H);
    } else ctx.clearRect(0, 0, W, H);

    let ringAlpha = 1;
    parts.forEach((p) => {
      let k;
      if (el < 1.8) k = clamp((el - p.delay) / (1.8 - 0.45));
      else if (el < 4.2) k = 1;
      else k = 1 - clamp((el - 4.2 - p.delay * 0.6) / 1.2);
      k = ease(k);
      if (p.player) ringAlpha = Math.min(ringAlpha, 1 - k);
      const drift = now / 1000 + p.seed;
      const hx = cx + Math.cos(p.ang + (p.player ? 0 : drift * 0.02)) * R * p.rad;
      const hy = cy + Math.sin(p.ang + (p.player ? 0 : drift * 0.02)) * R * p.rad;
      const wob = 1.2 * Math.sin(drift * 1.7);
      const tx = ox + p.target[0] * s + wob, ty = oy + p.target[1] * s + Math.cos(drift * 1.3);
      p.x = hx + (tx - hx) * k;
      p.y = hy + (ty - hy) * k;
    });

    // Clock ring and red threads between players.
    ctx.save();
    ctx.globalAlpha = 0.35 + 0.65 * ringAlpha;
    if (!trails) {
      ctx.setLineDash([6, 6]);
      ctx.strokeStyle = 'rgba(200,49,42,0.7)';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(cx, cy, R + 14, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.strokeStyle = 'rgba(200,49,42,0.55)';
    ctx.lineWidth = 1.2;
    ctx.globalAlpha *= 0.4 + 0.6 * ringAlpha;
    edges.forEach(([a, b]) => {
      const A = parts[a], B = parts[b];
      ctx.beginPath();
      ctx.moveTo(A.x, A.y);
      ctx.quadraticCurveTo((A.x + cx) / 2, (A.y + cy) / 2, B.x, B.y);
      ctx.stroke();
    });
    ctx.restore();

    parts.forEach((p) => {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      if (p.player && trails) {
        ctx.strokeStyle = 'rgba(255,106,92,0.5)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    });
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
});
