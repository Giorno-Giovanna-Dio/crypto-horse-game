// End-to-end check of the game API with the in-memory store.
// Run: npm run test:flow
import assert from 'node:assert/strict';
import { GET, POST } from '../api/game.js';
import { msg, newKeys, sign } from '../shared/proto.js';

const post = async (body) => {
  const r = await POST(new Request('http://x/api/game', { method: 'POST', body: JSON.stringify(body) }));
  return { status: r.status, ...(await r.json()) };
};
const get = async (q) => (await GET(new Request('http://x/api/game?' + new URLSearchParams(q)))).json();

async function player(name) {
  const k = await newKeys();
  const ts = Date.now();
  const sig = await sign(k.jwk, msg('register', k.id, name, 'ask ' + name, '#c8312a', ts));
  const r = await post({ action: 'register', pub: k.pub, name, ask: 'ask ' + name, color: '#c8312a', ts, sig });
  assert.equal(r.status, 200, 'register ' + name);
  return { ...k, name };
}
async function request(a, b) {
  const ts = Date.now();
  return post({ action: 'request', from: a.id, to: b.id, ts, sig: await sign(a.jwk, msg('request', a.id, b.id, ts)) });
}
async function accept(from, to) {
  const { inbox } = await get({ a: 'me', id: to.id });
  const req = inbox.find((p) => p.id === from.id);
  const ts = Date.now();
  return post({ action: 'respond', from: from.id, to: to.id, accept: true, ts, sig: await sign(to.jwk, msg('accept', from.id, to.id, req.ts, ts)) });
}

const checks = [];
const ok = (label) => checks.push(label);

const david = await player('David');
const jason = await player('Jason');

// 0. Everyone gets a short number that finds them (plan B for typing by hand).
const dMe = (await get({ a: 'me', id: david.id })).me;
assert.match(dMe.code, /^\d{3,4}$/);
assert.equal((await get({ a: 'code', c: dMe.code })).player.id, david.id);
assert.equal((await get({ a: 'code', c: '0000' })).error, 'no horse with that number');
const jMe = (await get({ a: 'me', id: jason.id })).me;
assert.notEqual(jMe.code, dMe.code);
ok('short number codes are unique and look up the right horse');

// 1. Request -> pending, shows in Jason's inbox.
assert.equal((await request(david, jason)).status, 'pending');
assert.equal((await get({ a: 'me', id: jason.id })).inbox.length, 1);
ok('request lands in the other inbox');

// 2. Accept -> both have each other.
assert.equal((await accept(david, jason)).ok, true);
assert.deepEqual((await get({ a: 'me', id: david.id })).friends.map((f) => f.name), ['Jason']);
assert.deepEqual((await get({ a: 'me', id: jason.id })).friends.map((f) => f.name), ['David']);
ok('accept links both players');

// 3. Forged signature is rejected.
const amy = await player('Amy');
const forged = await post({ action: 'request', from: amy.id, to: david.id, ts: Date.now(), sig: await sign(jason.jwk, msg('request', amy.id, david.id, Date.now())) });
assert.equal(forged.status, 401);
ok('forged signature rejected (401)');

// 4. Old timestamp is rejected.
const oldTs = Date.now() - 60 * 60 * 1000;
const stale = await post({ action: 'request', from: amy.id, to: david.id, ts: oldTs, sig: await sign(amy.jwk, msg('request', amy.id, david.id, oldTs)) });
assert.equal(stale.status, 400);
ok('stale timestamp rejected');

// 5. Both scan each other -> instant link, no accept needed.
await request(amy, david);
assert.equal((await request(david, amy)).status, 'friends');
ok('mutual scan links instantly');

// 6. Self-request is refused.
assert.equal((await request(david, david)).status, 400);
ok('cannot befriend yourself');

// 7. Fill David up to 12 threads and check the board.
for (let i = 0; i < 10; i++) {
  const p = await player('P' + i);
  await request(p, david);
  await accept(p, david);
}
const board = await get({ a: 'board' });
const d = board.players.find((p) => p.id === david.id);
assert.equal(d.n, 12);
assert.equal(board.edges.length, 12);
ok('board counts 12 threads for David');

// 8. Version counter moves, so polling phones notice changes.
const v1 = (await get({ a: 'ver', id: david.id })).v;
await request(await player('Late'), david);
assert.ok((await get({ a: 'ver', id: david.id })).v > v1);
ok('version counter bumps on change');

console.log(checks.map((c) => '  ✓ ' + c).join('\n'));
console.log(`\n${checks.length}/${checks.length} checks passed (store: ${board.store})`);
