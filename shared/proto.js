// Shared by the browser and the server. Every action is a plain text message
// signed with the player's own ECDSA P-256 key (WebCrypto, no wallet needed).
// Same idea as frogcrypto's PODs: data that carries its own proof.

export const PROTO = 'crypto-horse:v1';
export const GOAL = 12; // PIF12: twelve red threads
export const COLORS = ['#c8312a', '#c99b4e', '#2f4a7a', '#3f7a5c', '#7a3f6b', '#d9692b', '#2a7a7a', '#231f1c'];
export const COLOR_NAMES = ['朱紅', '金', '靛藍', '翠綠', '紫', '橘', '青', '墨'];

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
