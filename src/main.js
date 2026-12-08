import './style.css';
import QRCode from 'qrcode';
import { COLORS, COLOR_NAMES, GOAL, fixColor, msg, newKeys, sign, verify } from '../shared/proto.js';
import { horseSVG, setupUnravel, stageOf } from './horse.js';
import { holdButton, holdToTie } from './hold.js';
import { questionFor } from './questions.js';

// ---------- tiny helpers ----------
const $ = (s, r = document) => r.querySelector(s);
const app = $('#app');
const layer = $('#layer');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const LS = {
  get(k, d) {
    try { return JSON.parse(localStorage.getItem('horse.' + k)) ?? d; } catch { return d; }
  },
  set(k, v) {
    try { localStorage.setItem('horse.' + k, JSON.stringify(v)); } catch { /* private mode */ }
  },
};
const api = {
  async get(params) {
    const r = await fetch('/api/game?' + new URLSearchParams(params));
    const j = await r.json();
    if (!r.ok) throw Object.assign(new Error(j.error || r.status), { status: r.status });
    return j;
  },
  async post(body) {
    const r = await fetch('/api/game', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json();
    if (!r.ok) throw Object.assign(new Error(j.error || r.status), { status: r.status });
    return j;
  },
};
let toastTimer;
function toast(text) {
  const t = $('#toast');
  t.textContent = text;
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), 2600);
}
const hhmm = (ts) => new Date(ts).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', hour12: false });
const meetUrl = (id) => `${location.origin}/?m=${encodeURIComponent(id)}`;
const parseScan = (text) => {
  try {
    const u = new URL(text);
    return u.searchParams.get('m');
  } catch {
    return /^[\w-]{12}$/.test(text.trim()) ? text.trim() : null;
  }
};

// ---------- state ----------
let me = LS.get('me', null); // { id, pub, jwk, name, ask, color } — private key never leaves the phone
if (me && !COLORS.includes(me.color)) me.color = fixColor(me.color); // palette changed since sign-up
let state = null; // latest server view of me
let seen = new Set(LS.get('seen', []));
let lastVer = -1;
let waitingFor = null; // id we sent a request to and are waiting on
let sheet = null; // which sheet is open
let busy = false; // celebration on screen
const queue = [];
const dismissed = new Set();
let pollTimer;

// Opened from someone's QR with the phone camera: ?m=<their id>
const deepMeet = new URLSearchParams(location.search).get('m');
if (deepMeet) {
  LS.set('pendingMeet', deepMeet);
  history.replaceState(null, '', location.pathname);
}

// ---------- screens ----------
function renderIntro() {
  app.innerHTML = `
  <section class="intro">
    <article class="invite enter">
      <i class="dot tl"></i><i class="dot tr"></i><i class="dot bl"></i><i class="dot br"></i>
      <p class="eyebrow">PIF12 · 馬年聚會 · 破冰遊戲</p>
      <h1>紅線馬</h1>
      <p class="latin">Crypto Horse · a red-thread icebreaker</p>
      <svg class="rule" viewBox="0 0 300 12" preserveAspectRatio="none"><path d="M0,6 C60,6 90,6 150,6 S260,6 300,6" pathLength="1"/></svg>
      <div class="intro-horse">${horseSVG([], { uid: 'intro' })}</div>
      <p class="quote">他人即地獄？</p>
      <p class="sub">掃一個人，綁一條紅線。<br/>集滿十二條，你的紙馬就會奔起來。</p>
      <p class="sub en">Scan someone, tie a red thread. Twelve threads and your paper horse gallops.</p>
    </article>
    <button class="btn primary big" id="start">牽一匹馬</button>
    ${LS.get('pendingMeet') ? '<p class="note">有人邀你綁紅線，先牽一匹馬吧。</p>' : ''}
  </section>`;
  $('#start').onclick = renderOnboard;
}

function renderOnboard() {
  let color = COLORS[Math.floor(Math.random() * COLORS.length)];
  app.innerHTML = `
  <section class="onboard enter">
    <article class="paper">
      <p class="eyebrow">第一步 · Your horse</p>
      <h2 class="serif">替你的馬掛上名牌</h2>
      <form id="f">
        <label>名字 <span>Name</span>
          <input name="name" maxlength="20" required autocomplete="nickname" placeholder="大家怎麼叫你" />
        </label>
        <label>問我關於… <span>Ask me about</span>
          <input name="ask" maxlength="40" placeholder="AI 創業、潛水、我的貓" />
        </label>
        <fieldset>
          <legend>你的線 <span>Your thread colour</span></legend>
          <div class="swatches">
            ${COLORS.map((c, i) => `<button type="button" class="sw${c === color ? ' on' : ''}" data-c="${c}" style="--c:${c}" aria-label="${COLOR_NAMES[i]}"></button>`).join('')}
          </div>
        </fieldset>
        <button class="btn primary big" type="submit">產生鑰匙，開始</button>
        <p class="fine">我們會在這支手機上產生一把只屬於你的數位鑰匙，每一條紅線都由雙方簽名，無法偽造。<br/>
        <span class="en">A private key is created on this phone. Every thread is signed by both people.</span></p>
      </form>
    </article>
  </section>`;
  app.querySelectorAll('.sw').forEach((b) => {
    b.onclick = () => {
      color = b.dataset.c;
      app.querySelectorAll('.sw').forEach((x) => x.classList.toggle('on', x === b));
    };
  });
  $('#f').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const btn = e.target.querySelector('[type=submit]');
    btn.disabled = true;
    btn.textContent = '產生鑰匙中…';
    try {
      const keys = await newKeys();
      me = { ...keys, name: String(fd.get('name')).trim(), ask: String(fd.get('ask')).trim(), color };
      await register();
      LS.set('me', me);
      await loadState();
      schedule();
      const pending = LS.get('pendingMeet');
      if (pending) {
        LS.set('pendingMeet', null);
        sendRequest(pending);
      }
    } catch (err) {
      toast('出了點問題：' + err.message);
      btn.disabled = false;
      btn.textContent = '產生鑰匙，開始';
    }
  };
}

async function register() {
  const ts = Date.now();
  const sig = await sign(me.jwk, msg('register', me.id, me.name, me.ask, me.color, ts));
  await api.post({ action: 'register', pub: me.pub, name: me.name, ask: me.ask, color: me.color, ts, sig });
}

function renderHome(animate = -1) {
  if (!state) return;
  const friends = state.friends;
  const n = friends.length;
  const stage = stageOf(n);
  const left = stage.next ? stage.next - n : 0;
  const hint =
    n === 0 ? '找一個還不認識的人，請對方掃你的 QR。'
    : !stage.next ? '十二條紅線集滿！給 Jason 看你的馬。'
    : `再 ${left} 條紅線，你的馬就會${stageOf(stage.next).name}。`;
  const knots = Array.from({ length: GOAL }, (_, i) => {
    const f = friends[i];
    return `<i class="knot${f ? ' on' : ''}${i === animate ? ' pop' : ''}" style="${f ? `--c:${f.color}` : ''}"></i>`;
  }).join('');

  app.innerHTML = `
  <section class="home">
    <article class="paper stage">
      <div class="stage-top">
        <div><p class="eyebrow">${esc(state.me.name)} 的馬</p><h2 class="serif">${stage.name} <small>${stage.en}</small></h2></div>
        <p class="count"><b>${n}</b><span>/ ${GOAL}</span></p>
      </div>
      <div class="horse-wrap${n ? ' tappable' : ''}">${horseSVG(friends.map((f) => f.color), { animate, uid: 'me' })}</div>
      <div class="knots">${knots}</div>
      <p class="hint">${hint}</p>
      ${n ? '<p class="tap-hint">點一下馬，看看是誰的線 · Tap the horse to see whose threads</p>' : ''}
    </article>
    <div class="actions">
      <button class="btn primary" id="qr">我的 QR</button>
      <button class="btn" id="scan">掃描對方</button>
    </div>
    ${state.outgoing.length ? `<p class="note">已送出 ${state.outgoing.length} 個邀請，等對方按「綁上」。</p>` : ''}
    <h3 class="sec">紅線名冊 <span>Threads</span></h3>
    <ul class="friends">
      ${n === 0 ? '<li class="empty">還沒有紅線。第一條最難，也最值得。</li>' : ''}
      ${[...friends].reverse().map((f) => `
        <li class="friend" style="--c:${f.color}" data-id="${esc(f.id)}">
          <div class="who"><b class="serif">${esc(f.name)}</b><time>${hhmm(f.at)}</time></div>
          ${f.ask ? `<p>問我關於：${esc(f.ask)}</p>` : ''}
          <p class="proof" data-proof="${esc(f.id)}">驗證簽名中…</p>
        </li>`).join('')}
    </ul>
    <footer class="foot">
      <p>我的號碼 <b class="mycode">${esc(state.me.code || '—')}</b> · 相機不能用時，請對方輸入這個號碼</p>
      <p><a href="/board">看全場紅線牆 →</a></p>
    </footer>
  </section>`;
  $('#qr').onclick = openQR;
  $('#scan').onclick = openScan;
  if (n) {
    // 1A exploded view: tap the horse to see each friend's band with their name.
    const svg = app.querySelector('.horse-wrap svg');
    const toggle = setupUnravel(svg, {
      names: friends.map((f) => f.name),
      colors: friends.map((f) => f.color),
      viewBox: '-24 -24 368 280',
    });
    svg.addEventListener('click', toggle);
  }
  checkProofs();
}

// Re-check both signatures of every thread on this phone.
async function checkProofs() {
  for (const f of state.friends) {
    const el = app.querySelector(`[data-proof="${CSS.escape(f.id)}"]`);
    if (!el) continue;
    const e = f.proof;
    const key = (id) => (id === state.me.id ? state.me.key : f.key);
    let ok = false;
    if (e?.kind === 'request-accept') {
      ok = (await verify(key(e.from), msg('request', e.from, e.to, e.reqTs), e.reqSig)) &&
        (await verify(key(e.to), msg('accept', e.from, e.to, e.reqTs, e.accTs), e.accSig));
    } else if (e?.kind === 'mutual-request') {
      ok = (await verify(key(e.from), msg('request', e.from, e.to, e.reqTs), e.reqSig)) &&
        (await verify(key(e.to), msg('request', e.to, e.from, e.accTs), e.accSig));
    }
    el.textContent = ok ? `✓ 雙方簽名 · ${e.accSig.slice(0, 10)}` : '✗ 簽名不符';
    el.classList.toggle('bad', !ok);
  }
}

// ---------- sheets ----------
function openSheet(name, html, onClose) {
  closeSheet();
  sheet = name;
  layer.innerHTML = `<div class="scrim"></div><div class="sheet ${name}" role="dialog" aria-modal="true">${html}</div>`;
  requestAnimationFrame(() => layer.classList.add('open'));
  const close = () => {
    onClose?.();
    closeSheet();
  };
  layer.querySelector('.scrim').onclick = close;
  layer.querySelectorAll('[data-close]').forEach((b) => (b.onclick = close));
  schedule(400);
  return layer.querySelector('.sheet');
}
function closeSheet() {
  stopCamera();
  layer.classList.remove('open');
  layer.innerHTML = '';
  sheet = null;
}

async function openQR() {
  const el = openSheet('qr', `
    <p class="eyebrow">請對方掃這個 · Let them scan</p>
    <div class="qr-card" style="--c:${me.color}"><div id="qrbox"></div></div>
    <h3 class="serif">${esc(me.name)}</h3>
    ${me.ask ? `<p class="ask">問我關於：${esc(me.ask)}</p>` : ''}
    <p class="code-big"><span>我的號碼 · My number</span><b>${esc(state?.me.code || '—')}</b></p>
    <p class="fine">對方用手機相機或遊戲裡的「掃描」都可以。<br/>掃不到時，請對方在「掃描」裡輸入上面的號碼。</p>
    <button class="btn" data-close>關閉</button>`);
  el.querySelector('#qrbox').innerHTML = await QRCode.toString(meetUrl(me.id), {
    type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#231f1cff', light: '#00000000' },
  });
}

let stream = null;
let scanRAF = 0;
function stopCamera() {
  cancelAnimationFrame(scanRAF);
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
}
async function openScan() {
  const el = openSheet('scan', `
    <p class="eyebrow">對準對方的 QR · Point at their QR</p>
    <div class="viewfinder"><video playsinline muted></video><i class="c tl"></i><i class="c tr"></i><i class="c bl"></i><i class="c br"></i><p class="cam-msg">開啟相機中…</p></div>
    <form class="manual"><input name="code" inputmode="numeric" pattern="[0-9]*" maxlength="12" placeholder="掃不到？輸入對方的號碼" autocomplete="off" /><button class="btn">送出</button></form>
    <button class="btn ghost" data-close>取消</button>`);
  el.querySelector('.manual').onsubmit = async (e) => {
    e.preventDefault();
    const raw = String(new FormData(e.target).get('code') || '').trim();
    // Plan B: a short number someone read out loud. Old long codes still work.
    if (/^\d{3,4}$/.test(raw)) {
      try {
        const { player } = await api.get({ a: 'code', c: raw });
        return sendRequest(player.id);
      } catch {
        return toast(`找不到號碼 ${raw} 的馬，再確認一次`);
      }
    }
    const id = parseScan(raw);
    if (id) sendRequest(id);
    else toast('號碼是 3 到 4 位數字');
  };
  const video = el.querySelector('video');
  const camMsg = el.querySelector('.cam-msg');
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
    if (sheet !== 'scan') return stopCamera();
    video.srcObject = stream;
    await video.play();
    camMsg.remove();
  } catch {
    camMsg.textContent = '無法開啟相機。可以用手機內建相機掃，或輸入對方的號碼。';
    return;
  }
  let detect;
  if ('BarcodeDetector' in window && (await BarcodeDetector.getSupportedFormats?.())?.includes('qr_code')) {
    const bd = new BarcodeDetector({ formats: ['qr_code'] });
    detect = async () => (await bd.detect(video))[0]?.rawValue;
  } else {
    const { default: jsQR } = await import('jsqr');
    const c = document.createElement('canvas');
    const ctx = c.getContext('2d', { willReadFrequently: true });
    detect = async () => {
      const w = video.videoWidth, h = video.videoHeight;
      if (!w) return null;
      const s = Math.min(1, 640 / w);
      c.width = w * s; c.height = h * s;
      ctx.drawImage(video, 0, 0, c.width, c.height);
      return jsQR(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height)?.data;
    };
  }
  let last = 0;
  const loop = async (t) => {
    if (!stream) return;
    if (t - last > 180) {
      last = t;
      const text = await detect().catch(() => null);
      const id = text && parseScan(text);
      if (id) {
        navigator.vibrate?.(30);
        return sendRequest(id);
      }
    }
    scanRAF = requestAnimationFrame(loop);
  };
  scanRAF = requestAnimationFrame(loop);
}

async function sendRequest(to) {
  if (!me) return;
  if (to === me.id) return toast('這是你自己的馬 🙂');
  if (state?.friends.some((f) => f.id === to)) {
    closeSheet();
    return toast('你們已經綁過紅線了');
  }
  try {
    const ts = Date.now();
    const sig = await sign(me.jwk, msg('request', me.id, to, ts));
    const r = await api.post({ action: 'request', from: me.id, to, ts, sig });
    if (r.status === 'friends') {
      closeSheet();
      await loadState();
      return;
    }
    waitingFor = to;
    openSheet('wait', `
      <div class="wait-art" style="--c:${me.color}">
        <svg viewBox="0 0 200 120"><path class="dangle" d="M20,60 C60,20 80,100 100,60 S150,20 180,60" pathLength="1"/></svg>
      </div>
      <p class="eyebrow">紅線已拋出 · Sent</p>
      <h3 class="serif">請 ${esc(r.to.name)} 按「綁上」</h3>
      ${r.to.ask ? `<p class="ask">趁現在問問：${esc(r.to.ask)}</p>` : ''}
      <button class="btn ghost" data-close>先關掉，等等再看</button>`, () => (waitingFor = null));
    await loadState(false);
  } catch (err) {
    toast(err.status === 404 ? '找不到這匹馬，請對方重新整理' : '送出失敗：' + err.message);
  }
}

function showRequest(p) {
  openSheet('req', `
    <p class="eyebrow">有人拋來紅線 · Thread request</p>
    <div class="mini" style="--c:${p.color}"><b class="serif">${esc(p.name)}</b>${p.ask ? `<p>問我關於：${esc(p.ask)}</p>` : ''}</div>
    <p class="lead">想跟你綁一條紅線</p>
    <div class="row">
      <button class="btn ghost" id="later">先不要</button>
      ${holdButton('按住綁上')}
    </div>
    <p class="fine">按住，等紅線繞一圈 · Hold until the thread goes all the way round</p>`, () => dismissed.add(p.id));
  const tie = layer.querySelector('.hold-btn');
  tie.id = 'tie';
  holdToTie(tie, async () => {
    tie.disabled = true;
    try {
      const ts = Date.now();
      const sig = await sign(me.jwk, msg('accept', p.id, me.id, p.ts, ts));
      await Promise.all([
        api.post({ action: 'respond', from: p.id, to: me.id, accept: true, ts, sig }),
        new Promise((r) => setTimeout(r, 380)), // let the "tied" pop show before the sheet closes
      ]);
      closeSheet();
      await loadState();
    } catch (err) {
      tie.disabled = false;
      tie.classList.remove('done');
      toast('失敗：' + err.message);
    }
  });
  $('#later').onclick = async () => {
    dismissed.add(p.id);
    closeSheet();
    api.post({ action: 'respond', from: p.id, to: me.id, accept: false }).catch(() => {});
    setTimeout(maybeShowRequest, 400);
  };
}

// ---------- celebration ----------
function celebrate(friend, n) {
  busy = true;
  const [q, qen] = questionFor(me.id, friend.id);
  const wrap = document.createElement('div');
  wrap.className = 'celebrate';
  wrap.innerHTML = `
    <div class="pair">
      <div class="tag left" style="--c:${me.color}"><b class="serif">${esc(me.name)}</b></div>
      <svg class="tie" viewBox="0 0 200 80" aria-hidden="true">
        <path class="t1" d="M0,40 C40,10 70,70 100,40" pathLength="1"/>
        <path class="t2" d="M200,40 C160,70 130,10 100,40" pathLength="1"/>
        <g transform="translate(100 40) scale(1.5)"><g class="bow">
          <path d="M0,0 C-10,-14 -26,-10 -22,0 C-26,10 -10,14 0,0 Z"/>
          <path d="M0,0 C10,-14 26,-10 22,0 C26,10 10,14 0,0 Z"/>
          <path d="M0,0 L-8,20 M0,0 L9,19" class="tails"/>
          <circle r="4"/>
        </g></g>
      </svg>
      <div class="tag right" style="--c:${friend.color}"><b class="serif">${esc(friend.name)}</b></div>
    </div>
    <p class="eyebrow">第 ${n} 條紅線 · Thread #${n}</p>
    <h2 class="serif">你和 ${esc(friend.name)} 綁上了</h2>
    ${friend.ask ? `<p class="ask">問 ${esc(friend.name)} 關於：${esc(friend.ask)}</p>` : ''}
    <div class="q-card">
      <p class="eyebrow">一起聊 · Talk about this</p>
      <p class="q serif">${esc(q)}</p>
      <p class="q en">${esc(qen)}</p>
    </div>
    <button class="btn primary big">看我的馬</button>`;
  document.body.appendChild(wrap);
  navigator.vibrate?.([20, 60, 30]);
  requestAnimationFrame(() => wrap.classList.add('in'));
  wrap.querySelector('button').onclick = () => {
    wrap.classList.remove('in');
    wrap.classList.add('out');
    setTimeout(() => wrap.remove(), 450);
    busy = false;
    renderHome(n - 1);
    nextCelebration();
    // Let the horse finish sewing before the next request slides up.
    setTimeout(maybeShowRequest, 1600);
  };
}
function nextCelebration() {
  if (busy || !queue.length) return;
  const { friend, n } = queue.shift();
  celebrate(friend, n);
}

// ---------- sync ----------
async function loadState(render = true) {
  try {
    state = await api.get({ a: 'me', id: me.id });
  } catch (err) {
    if (err.status === 404) {
      // The server forgot us (e.g. dev restart). Our key still proves who we are.
      await register();
      state = await api.get({ a: 'me', id: me.id });
    } else throw err;
  }
  lastVer = state.v;
  let fresh = false;
  state.friends.forEach((f, i) => {
    if (!seen.has(f.id)) {
      seen.add(f.id);
      fresh = true;
      queue.push({ friend: f, n: i + 1 });
      if (f.id === waitingFor) {
        waitingFor = null;
        if (sheet === 'wait') closeSheet();
      }
    }
  });
  LS.set('seen', [...seen]);
  if (fresh && (sheet === 'qr' || sheet === 'scan')) closeSheet();
  if (render && !busy && !fresh) renderHome();
  if (fresh) {
    if (!busy) renderHome();
    nextCelebration();
  }
  const incoming = state.inbox.find((p) => !dismissed.has(p.id));
  maybeShowRequest();
}

// Show the next waiting request. Someone who just scanned my QR replaces the QR sheet.
function maybeShowRequest() {
  const incoming = state?.inbox.find((p) => !dismissed.has(p.id) && !seen.has(p.id));
  if (incoming && (!sheet || sheet === 'qr') && !busy && !queue.length) showRequest(incoming);
}

function schedule(ms) {
  clearTimeout(pollTimer);
  const fast = waitingFor || sheet === 'qr' || state?.outgoing.length;
  pollTimer = setTimeout(tick, ms ?? (fast ? 1500 : 4000));
}
async function tick() {
  if (me && !document.hidden) {
    try {
      const { v } = await api.get({ a: 'ver', id: me.id });
      if (v !== lastVer) await loadState(sheet !== 'req');
    } catch { /* offline for a moment; try again */ }
  }
  schedule();
}
document.addEventListener('visibilitychange', () => !document.hidden && schedule(100));

// ---------- boot ----------
(async function boot() {
  if (!me) return renderIntro();
  app.innerHTML = '<p class="loading">牽馬中…</p>';
  try {
    await loadState();
  } catch {
    app.innerHTML = '<p class="loading">連不上伺服器，稍後自動重試…</p>';
  }
  const pending = LS.get('pendingMeet');
  if (pending) {
    LS.set('pendingMeet', null);
    sendRequest(pending);
  }
  schedule();
})();
