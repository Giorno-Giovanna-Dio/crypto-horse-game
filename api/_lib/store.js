// Tiny key-value layer. Uses Upstash Redis on Vercel (env vars are added when
// you link an Upstash database), and an in-memory map for local dev.
import { Redis } from '@upstash/redis';

const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

function redisStore() {
  const r = new Redis({ url, token, automaticDeserialization: false });
  const obj = (x) => {
    if (!x) return {};
    if (Array.isArray(x)) {
      const o = {};
      for (let i = 0; i < x.length; i += 2) o[x[i]] = x[i + 1];
      return o;
    }
    return x;
  };
  return {
    kind: 'redis',
    get: (k) => r.get(k),
    set: (k, v) => r.set(k, v),
    setnx: async (k, v) => (await r.set(k, v, { nx: true })) === 'OK',
    mget: (keys) => (keys.length ? r.mget(...keys) : []),
    incr: (k) => r.incr(k),
    sadd: (k, m) => r.sadd(k, m),
    smembers: async (k) => (await r.smembers(k)) || [],
    hset: (k, f, v) => r.hset(k, { [f]: v }),
    hget: (k, f) => r.hget(k, f),
    hgetall: async (k) => obj(await r.hgetall(k)),
    hdel: (k, f) => r.hdel(k, f),
    flush: () => r.flushdb(),
  };
}

function memStore() {
  // Survives Vite's module reloads during dev.
  const m = (globalThis.__horseMem ??= new Map());
  const set = (k) => (m.has(k) ? m.get(k) : (m.set(k, new Set()), m.get(k)));
  const hash = (k) => (m.has(k) ? m.get(k) : (m.set(k, new Map()), m.get(k)));
  return {
    kind: 'memory',
    get: async (k) => m.get(k) ?? null,
    set: async (k, v) => void m.set(k, v),
    setnx: async (k, v) => (m.has(k) ? false : (m.set(k, v), true)),
    mget: async (keys) => keys.map((k) => m.get(k) ?? null),
    incr: async (k) => (m.set(k, (Number(m.get(k)) || 0) + 1), m.get(k)),
    sadd: async (k, v) => void set(k).add(v),
    smembers: async (k) => [...(m.get(k) ?? [])],
    hset: async (k, f, v) => void hash(k).set(f, v),
    hget: async (k, f) => m.get(k)?.get(f) ?? null,
    hgetall: async (k) => Object.fromEntries(m.get(k) ?? []),
    hdel: async (k, f) => void m.get(k)?.delete(f),
    flush: async () => m.clear(),
  };
}

export const store = url && token ? redisStore() : memStore();
