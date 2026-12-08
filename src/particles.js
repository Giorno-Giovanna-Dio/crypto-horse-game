// Particle horse (3B): player dots plus fine dust swarm from their seats on the
// clock into the horse shape, hold, then fly back, each leaving a red streak.
// Plain 2D canvas, no libraries. The loop only runs while a swarm is playing
// (or while drawIdle is on), so an idle board costs nothing.
import { SHAPES } from './horse.js';

let cache = null;
function horsePoints() {
  if (cache) return cache;
  const c = document.createElement('canvas').getContext('2d');
  const body = new Path2D(SHAPES.BODY);
  const legs = [...SHAPES.LEGS.front, ...SHAPES.LEGS.hind].map((d) => new Path2D(d));
  const tail = SHAPES.TAIL.map((d) => new Path2D(d));
  const pts = [];
  for (let guard = 0; pts.length < 900 && guard < 60000; guard++) {
    const x = 40 + Math.random() * 260, y = 15 + Math.random() * 200;
    c.lineWidth = 7;
    let hit = c.isPointInPath(body, x, y) || legs.some((p) => c.isPointInStroke(p, x, y));
    if (!hit) {
      c.lineWidth = 3;
      hit = tail.some((p) => c.isPointInStroke(p, x, y));
    }
    if (hit) pts.push([x, y]);
  }
  return (cache = pts);
}

const GATHER = 1.8, HOLD = 2.4, RELEASE = 1.6, TOTAL = GATHER + HOLD + RELEASE;
const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const clamp = (x) => Math.max(0, Math.min(1, x));

/**
 * canvas   the canvas to draw on (sized by CSS)
 * homes()  returns current player seats: [{x, y, color}] in CSS px of the canvas
 * edges()  optional, returns [[i, j]] index pairs to draw as threads
 * trails   leave red streaks (3B) instead of clean dots (3A)
 * drawIdle keep drawing seats and threads when not swarming (lab demo)
 * bg       background colour used for the trail fade
 */
export function createSwarm(canvas, { homes, edges = () => [], trails = true, drawIdle = false, dust = 520, bg = '21,26,42', onPhase } = {}) {
  const ctx = canvas.getContext('2d');
  const pts = horsePoints();
  let W = 0, H = 0;
  const dusts = Array.from({ length: dust }, (_, i) => ({
    size: 0.9 + Math.random() * 0.8,
    seed: Math.random() * 1000,
    delay: Math.random() * 0.45,
    target: pts[(i * 7 + 3) % pts.length],
    ang: Math.random() * Math.PI * 2,
    rad: 0.55 + Math.random() * 0.75,
  }));
  const meta = []; // per-player random bits, grown as players join

  function resize() {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(2, devicePixelRatio || 1);
    W = r.width;
    H = r.height;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  new ResizeObserver(() => {
    resize();
    if (!running) kick();
  }).observe(canvas);
  resize();

  let playing = false, t0 = 0, running = false;

  function frame(now) {
    const el = playing ? (now - t0) / 1000 : 0;
    if (playing && el > TOTAL) {
      playing = false;
      onPhase?.('done');
    }
    const cx = W / 2, cy = H / 2, R = Math.min(W, H) * 0.4;
    const s = Math.min(W / 340, H / 260) * 0.95;
    const ox = cx - 170 * s, oy = cy - 118 * s;
    const seats = homes();
    while (meta.length < seats.length) meta.push({ seed: Math.random() * 1000, delay: Math.random() * 0.45, ti: Math.floor(Math.random() * pts.length) });

    const k = (delay) => {
      if (!playing) return 0;
      if (el < GATHER) return ease(clamp((el - delay) / (GATHER - 0.45)));
      if (el < GATHER + HOLD) return 1;
      return ease(1 - clamp((el - GATHER - HOLD - delay * 0.6) / (RELEASE - 0.4)));
    };
    const toward = (hx, hy, target, kk, seed, t) => {
      const tx = ox + target[0] * s + 1.2 * Math.sin(t * 1.7 + seed);
      const ty = oy + target[1] * s + Math.cos(t * 1.3 + seed);
      return [hx + (tx - hx) * kk, hy + (ty - hy) * kk];
    };

    if (trails && playing) {
      ctx.fillStyle = `rgba(${bg},0.16)`;
      ctx.fillRect(0, 0, W, H);
    } else ctx.clearRect(0, 0, W, H);

    const t = now / 1000;
    const players = seats.map((p, i) => {
      const m = meta[i];
      const kk = k(m.delay);
      const [x, y] = toward(p.x, p.y, pts[m.ti], kk, m.seed, t);
      return { x, y, kk, color: p.color };
    });
    const ringK = players.length ? Math.min(...players.map((p) => 1 - p.kk)) : 1;

    if (drawIdle || playing) {
      ctx.save();
      ctx.globalAlpha = drawIdle ? 0.35 + 0.65 * ringK : 0.5;
      if (drawIdle && !trails) {
        ctx.setLineDash([6, 6]);
        ctx.strokeStyle = 'rgba(200,49,42,0.7)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(cx, cy, R + 14, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.strokeStyle = 'rgba(200,49,42,0.55)';
      ctx.lineWidth = 1.2;
      edges().forEach(([a, b]) => {
        const A = players[a], B = players[b];
        if (!A || !B) return;
        ctx.beginPath();
        ctx.moveTo(A.x, A.y);
        ctx.quadraticCurveTo((A.x + cx) / 2, (A.y + cy) / 2, B.x, B.y);
        ctx.stroke();
      });
      ctx.restore();

      if (playing || drawIdle) {
        ctx.fillStyle = 'rgba(243,235,219,0.55)';
        dusts.forEach((d) => {
          const kk = k(d.delay);
          if (!drawIdle && kk === 0) return;
          const a = d.ang + t * 0.02;
          const [x, y] = toward(cx + Math.cos(a) * R * d.rad, cy + Math.sin(a) * R * d.rad, d.target, kk, d.seed, t);
          ctx.beginPath();
          ctx.arc(x, y, d.size, 0, Math.PI * 2);
          ctx.fill();
        });
      }
      players.forEach((p) => {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4.4, 0, Math.PI * 2);
        ctx.fill();
        if (trails) {
          ctx.strokeStyle = 'rgba(255,106,92,0.5)';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      });
    }

    if (playing || drawIdle) requestAnimationFrame(frame);
    else {
      ctx.clearRect(0, 0, W, H);
      running = false;
    }
  }
  function kick() {
    if (running) return;
    running = true;
    requestAnimationFrame(frame);
  }

  return {
    play() {
      if (playing || matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
      playing = true;
      t0 = performance.now();
      onPhase?.('start');
      kick();
      return true;
    },
    get playing() { return playing; },
  };
}
