// Hold-to-tie button: press and hold while a red thread winds around it.
// Letting go early unwinds it, so a stray tap never accepts by accident.
// Keyboard users (Enter / Space) accept right away.
export const HOLD_MS = 950;

export function holdButton(label) {
  return `<button class="hold-btn" type="button">
    <svg viewBox="0 0 220 64" preserveAspectRatio="none" aria-hidden="true"><rect x="2" y="2" width="216" height="60" rx="30" pathLength="1"/></svg>
    <span>${label}</span>
  </button>`;
}

export function holdToTie(btn, onDone, { doneLabel } = {}) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let timer;
  const finish = () => {
    btn.classList.remove('holding');
    btn.classList.add('done');
    if (doneLabel) btn.querySelector('span').textContent = doneLabel;
    navigator.vibrate?.([15, 40, 25]);
    onDone();
  };
  btn.addEventListener('pointerdown', (e) => {
    if (btn.classList.contains('done') || btn.disabled) return;
    e.preventDefault();
    btn.classList.add('holding');
    timer = setTimeout(finish, reduce ? 10 : HOLD_MS);
  });
  const cancel = () => {
    clearTimeout(timer);
    btn.classList.remove('holding');
  };
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => btn.addEventListener(ev, cancel));
  btn.addEventListener('click', (e) => {
    if (e.detail === 0 && !btn.classList.contains('done')) finish(); // keyboard
  });
  btn.addEventListener('contextmenu', (e) => e.preventDefault()); // long-press menu on phones
}
