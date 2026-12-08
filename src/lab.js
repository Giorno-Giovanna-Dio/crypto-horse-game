import './lab.css';
import { COLORS, PALETTE, PALETTES } from '../shared/proto.js';
import { horseSVG, setupUnravel } from './horse.js';
import { holdToTie } from './hold.js';
import { createSwarm } from './particles.js';

const NAMES = ['Jason', 'Mei', 'Ken', 'Amy', 'Sora', '小林', 'Wei', 'Yuki', '阿哲', 'Lin', 'Nora', '岳熹'];
const twelve = (colors) => NAMES.map((_, i) => colors[i % colors.length]);

// ---------- 0. Palette ----------
const palBox = document.getElementById('palettes');
Object.entries(PALETTES).forEach(([key, p], n) => {
  const fig = document.createElement('figure');
  fig.className = 'demo paper' + (key === PALETTE ? ' current' : '');
  fig.innerHTML = `
    <figcaption><b>0${'ABCD'[n]} ${p.name.split(' ')[0]}</b> ${p.name.split(' ').slice(1).join(' ')}${key === PALETTE ? ' <em>· 遊戲目前使用</em>' : ''}</figcaption>
    <div class="stage-box">${horseSVG(twelve(p.colors), { uid: 'pal' + n })}</div>
    <div class="chips">${p.colors.map((c, i) => `<span style="--c:${c}" title="${p.names[i]}"><i></i>${p.names[i]}</span>`).join('')}</div>`;
  palBox.appendChild(fig);
});

// ---------- 1. Thread unravel ----------
document.querySelectorAll('[data-unravel]').forEach((fig, n) => {
  const box = fig.querySelector('.stage-box');
  const colors = twelve(COLORS);
  box.innerHTML = horseSVG(colors, { uid: 'lab' + n });
  const toggle = setupUnravel(box.querySelector('svg'), { names: NAMES, colors, mode: fig.dataset.unravel });
  box.querySelector('svg').addEventListener('click', toggle);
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
    const ox = e.clientX - r.left - r.width / 2, oy = e.clientY - r.top - r.height / 2;
    const d = Math.hypot(ox, oy), max = 70;
    const s = d > max ? max / d : 1; // stretch, but stay attached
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
    if (label.classList.toggle('done')) {
      for (let i = 0; i < 7; i++) {
        const d = document.createElement('span');
        d.className = 'goo-drop';
        const a = (i / 7) * Math.PI * 2 + Math.random() * 0.4, dist = 46 + Math.random() * 30;
        d.style.setProperty('--x', Math.cos(a) * dist + 'px');
        d.style.setProperty('--y', Math.sin(a) * dist * 0.6 + 'px');
        d.style.setProperty('--s', (0.5 + Math.random() * 0.6).toFixed(2));
        layer.appendChild(d);
        setTimeout(() => d.remove(), 1100);
      }
      label.textContent = '綁上了 ✓';
    } else label.textContent = '綁上';
  });
}

// ---------- 2B. Hold to tie (same code as the game) ----------
{
  const btn = document.getElementById('hold');
  holdToTie(btn, () => setTimeout(() => {
    btn.classList.remove('done');
    btn.querySelector('span').textContent = '按住綁上';
  }, 1800), { doneLabel: '綁上了' });
}

// ---------- 3. Particle horse (same code as the board) ----------
document.querySelectorAll('.pcanvas').forEach((canvas) => {
  const N = 36;
  const edges = Array.from({ length: 34 }, () => [Math.floor(Math.random() * N), Math.floor(Math.random() * N)]).filter(([a, b]) => a !== b);
  const swarm = createSwarm(canvas, {
    trails: canvas.dataset.trails === '1',
    drawIdle: true,
    homes() {
      const r = canvas.getBoundingClientRect();
      const R = Math.min(r.width, r.height) * 0.4;
      return Array.from({ length: N }, (_, i) => {
        const a = (i / N) * Math.PI * 2 - Math.PI / 2;
        return { x: r.width / 2 + Math.cos(a) * R, y: r.height / 2 + Math.sin(a) * R, color: COLORS[i % COLORS.length] };
      });
    },
    edges: () => edges,
  });
  const play = () => swarm.play();
  canvas.addEventListener('click', play);
  canvas.parentElement.querySelector('button').addEventListener('click', play);
  setTimeout(play, 900);
  setInterval(play, 9000);
});
