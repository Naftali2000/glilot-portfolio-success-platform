// Server-side storage. Uses Upstash Redis (REST) when configured through the
// Vercel Marketplace; falls back to process memory for local development.
// The browser never talks to storage directly: every read goes through an API
// route that checks the signed-in role first.

import seed from '../../server/seed.js';

const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '';
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';
const PREFIX = 'glilot:v2:';

export const storageMode = URL_ && TOKEN ? 'upstash' : 'memory';

const mem = globalThis.__glilotMem || (globalThis.__glilotMem = { kv: new Map(), hash: new Map() });

async function redis(command) {
  const res = await fetch(URL_, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(command)
  });
  const data = await res.json();
  if (!res.ok || data.error) throw new Error(`Storage error: ${data.error || res.status}`);
  return data.result;
}

async function get(key) {
  if (storageMode === 'memory') return mem.kv.get(key) ?? null;
  return redis(['GET', PREFIX + key]);
}

async function set(key, value) {
  if (storageMode === 'memory') return mem.kv.set(key, value);
  return redis(['SET', PREFIX + key, value]);
}

// Short-lived flags (e.g. an AI cooldown after a failed call).
export async function getFlag(name) {
  const key = `flag:${name}`;
  if (storageMode === 'memory') {
    const v = mem.kv.get(key);
    return v && v.until > Date.now() ? v.value : null;
  }
  return redis(['GET', PREFIX + key]);
}

export async function setFlag(name, value, ttlSeconds) {
  const key = `flag:${name}`;
  if (storageMode === 'memory') return mem.kv.set(key, { value, until: Date.now() + ttlSeconds * 1000 });
  return redis(['SET', PREFIX + key, String(value).slice(0, 300), 'EX', String(ttlSeconds)]);
}

export function seedState() {
  return {
    sourceFile: seed.metadata?.sourceFile || 'Glilot Assignment Data .xlsx',
    executives: seed.executives,
    portfolioCompanies: seed.portfolioCompanies,
    meetingNotes: seed.meetingNotes,
    engagements: seed.engagements,
    portfolioRequests: seed.portfolioRequests,
    obertQueue: [],
    auditLog: [],
    updatedAt: new Date().toISOString()
  };
}

export async function loadState() {
  const raw = await get('state');
  if (!raw) {
    const fresh = seedState();
    await set('state', JSON.stringify(fresh));
    return fresh;
  }
  return typeof raw === 'string' ? JSON.parse(raw) : raw;
}

export async function saveState(state) {
  state.updatedAt = new Date().toISOString();
  await set('state', JSON.stringify(state));
  return state;
}

// --- Cached AI note signals (keyed by note hash) ---------------------------

export async function loadSignals() {
  if (storageMode === 'memory') return Object.fromEntries(mem.hash);
  const flat = (await redis(['HGETALL', `${PREFIX}signals`])) || [];
  const out = {};
  for (let i = 0; i < flat.length; i += 2) {
    try {
      out[flat[i]] = JSON.parse(flat[i + 1]);
    } catch {
      // skip corrupt entry
    }
  }
  return out;
}

export async function saveSignals(map) {
  const entries = Object.entries(map);
  if (!entries.length) return;
  if (storageMode === 'memory') {
    entries.forEach(([k, v]) => mem.hash.set(k, v));
    return;
  }
  await redis(['HSET', `${PREFIX}signals`, ...entries.flatMap(([k, v]) => [k, JSON.stringify(v)])]);
}

// --- Rate limiting (fixed window counters, shared across serverless instances) ---

export async function hit(bucket, windowSeconds) {
  const key = `rl:${bucket}:${Math.floor(Date.now() / 1000 / windowSeconds)}`;
  if (storageMode === 'memory') {
    const n = (mem.kv.get(key) || 0) + 1;
    mem.kv.set(key, n);
    return n;
  }
  const n = await redis(['INCR', PREFIX + key]);
  if (n === 1) await redis(['EXPIRE', PREFIX + key, String(windowSeconds * 2)]);
  return n;
}
