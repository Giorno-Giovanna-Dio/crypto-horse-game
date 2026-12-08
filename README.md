# 紅線馬 Crypto Horse

An icebreaker game for the **PIF12 Year of the Horse gathering** (2026-12-12).
Scan someone's QR, they tap 綁上 (accept), and you are tied with a red thread.
Every friend wraps one band of their colour around your paper horse. After 12 threads it gallops.

The idea comes from FrogCrypto's "frog request" ([design notes](https://github.com/proofcarryingdata/frogcrypto/blob/main/apps/api/DESIGN.md#3-social-interaction-frog-requests-and-exchanges)).
The look follows Jason's PIF12 invitation: paper, ink, red thread and gold.

## How it plays

| Step | What happens |
| --- | --- |
| 1. Get a horse | Enter your name, an "ask me about…" line and a thread colour. The phone makes its own private key. |
| 2. Meet someone | Show **我的 QR**. They scan it with their phone camera or the in-game scanner. If the camera fails, they type your **3-digit number** (shown under your QR). |
| 3. Tie the thread | You see their request and **hold** 按住綁上 until the red thread winds round. Both phones celebrate and show the **same** conversation question. |
| Tap your horse | Its bands slide apart (exploded view) with each friend's name. |
| 4. Grow | 1 thread: first thread · 3: walks · 6: trots · 12: gallops (一馬當先) |
| Big screen | `/board` shows everyone on a clock face, every red thread between people, and a ranking. Each new thread makes all the dots swarm into a horse (tap the board to replay). |
| Motion lab | `/lab` compares design options side by side (palettes, unravel, button, particles). |

If two people scan each other, they are linked right away (two signed requests count as consent).

## "Crypto" without a blockchain

Each phone makes an ECDSA P-256 key with WebCrypto. Your id is a hash of your public key.
A request is signed by the person who scans. An accept is signed by the person who taps 綁上.
The server checks both signatures and stores them with the thread. Each phone checks them again (`✓ 雙方簽名`).
So nobody can fake a thread for someone else, and there are no wallets or gas fees.

## Run locally

```bash
npm install
npm run dev        # http://localhost:5173 (the API runs inside Vite, data kept in memory)
npm run test:flow  # end-to-end API check: 8 scenarios incl. forged signatures
```

## Deploy (Vercel + Upstash Redis)

1. Import this repo at <https://vercel.com/new> (Vite is detected; no settings needed).
2. In the project go to **Storage → Create → Upstash for Redis (free)** and connect it to the project.
   This adds `KV_REST_API_URL` and `KV_REST_API_TOKEN`.
3. Optional: add an `ADMIN_KEY` env var so you can wipe test data before the event:
   ```bash
   curl -X POST https://<your-site>/api/game -H 'content-type: application/json' -d '{"action":"reset","key":"<ADMIN_KEY>"}'
   ```
4. Redeploy. Without Redis the API falls back to memory and loses data between requests, so step 2 is required.

## Files

```
index.html, src/main.js   phone app (intro, sign-up, horse, QR, scanner, celebration)
src/horse.js              the SVG horse and its thread bands
board.html, src/board.js  big-screen live board
api/game.js               the whole API (one Vercel function)
api/_lib/store.js         Upstash Redis, or an in-memory map for dev
shared/proto.js           signing format shared by phone and server
scripts/flow-test.mjs     rerunnable API test
```
