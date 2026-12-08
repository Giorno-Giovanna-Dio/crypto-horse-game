// Shared by the browser and the server. Every action is a plain text message
// signed with the player's own ECDSA P-256 key (WebCrypto, no wallet needed).
// Same idea as frogcrypto's PODs: data that carries its own proof.

export const PROTO = 'crypto-horse:v1';
export const GOAL = 12; // PIF12: twelve red threads
// Thread palettes. "original" (many colours, one per friend) is what the game uses;
// the warm ones stay as options in /lab.
export const PALETTES = {
  original: {
    name: '繽紛 Original',
    colors: ['#c8312a', '#c99b4e', '#2f4a7a', '#3f7a5c', '#7a3f6b', '#d9692b', '#2a7a7a', '#231f1c'],
    names: ['朱紅', '金', '靛藍', '翠綠', '紫', '橘', '青', '墨'],
  },
  vermilion: {
    name: '朱金 Vermilion & gold',
    colors: ['#8f1d17', '#c8312a', '#e0533c', '#d9692b', '#e5913f', '#c99b4e', '#a8742f', '#6e3a2a'],
    names: ['深朱', '朱紅', '珊瑚', '柿', '琥珀', '金', '赭', '栗'],
  },
  rouge: {
    name: '胭脂 Rouge & apricot',
    colors: ['#7c1a2a', '#a8293a', '#c94a48', '#de7562', '#eba184', '#d98f5c', '#b5634a', '#8a4a3c'],
    names: ['絳', '胭脂', '海棠', '珊瑚粉', '杏', '橘杏', '赤陶', '豆沙'],
  },
  earth: {
    name: '大地 Earth & clay',
    colors: ['#8c3326', '#b4553a', '#c98a52', '#bfa069', '#8f6b3e', '#6b4636', '#a65a4e', '#d4ab7c'],
    names: ['磚', '陶', '駝', '沙', '茶', '棕', '豆紅', '麥'],
  },
};
export const PALETTE = 'original';
export const COLORS = PALETTES[PALETTE].colors;
export const COLOR_NAMES = PALETTES[PALETTE].names;
// A colour from another palette keeps its slot (1st, 2nd, ...) in the current one.
export const fixColor = (c) => {
  if (COLORS.includes(c)) return c;
  for (const p of Object.values(PALETTES)) {
    const i = p.colors.indexOf(c);
    if (i >= 0) return COLORS[i];
  }
  return COLORS[0];
};

export const msg = (kind, ...parts) => [PROTO, kind, ...parts].join('|');

const subtle = globalThis.crypto.subtle;
const ALG = { name: 'ECDSA', namedCurve: 'P-256' };
const SIG = { name: 'ECDSA', hash: 'SHA-256' };

export const b64u = {
  enc(buf) {
    const bytes = new Uint8Array(buf);
    let s = '';
    for (const b of bytes) s += String.fromCharCode(b);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  },
  dec(str) {
    const s = atob(str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4));
    return Uint8Array.from(s, (c) => c.charCodeAt(0));
  },
};

// A player's id is a short hash of their public key, so nobody can claim
// someone else's id without their private key.
export async function idFromPub(pub) {
  const h = await subtle.digest('SHA-256', b64u.dec(pub));
  return b64u.enc(h).slice(0, 12);
}

export async function verify(pub, message, sig) {
  try {
    const key = await subtle.importKey('raw', b64u.dec(pub), ALG, false, ['verify']);
    return await subtle.verify(SIG, key, b64u.dec(sig), new TextEncoder().encode(message));
  } catch {
    return false;
  }
}

export async function newKeys() {
  const kp = await subtle.generateKey(ALG, true, ['sign', 'verify']);
  const pub = b64u.enc(await subtle.exportKey('raw', kp.publicKey));
  const jwk = await subtle.exportKey('jwk', kp.privateKey);
  return { pub, jwk, id: await idFromPub(pub) };
}

export async function sign(jwk, message) {
  const key = await subtle.importKey('jwk', jwk, ALG, false, ['sign']);
  return b64u.enc(await subtle.sign(SIG, key, new TextEncoder().encode(message)));
}
