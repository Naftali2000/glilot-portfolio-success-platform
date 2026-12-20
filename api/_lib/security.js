// Shared abuse limits. The demo password is public on purpose, so anyone can
// sign in: these limits are what stop spam, storage bloat and AI cost abuse.
import { hit } from './store.js';

// Vercel sets x-real-ip and x-vercel-forwarded-for itself and overwrites any
// client-sent value, so they cannot be spoofed to dodge a limit.
export function clientIp(req) {
  const h = req.headers || {};
  return (
    String(h['x-real-ip'] || h['x-vercel-forwarded-for'] || h['x-forwarded-for'] || '')
      .split(',')[0]
      .trim() || 'local'
  );
}

// Fixed-window limit. Sends 429 and returns true when the caller is over it.
export async function overLimit(res, bucket, max, windowSeconds, message) {
  const n = await hit(bucket, windowSeconds);
  if (n > max) {
    res.setHeader('Retry-After', String(windowSeconds));
    res.status(429).json({ error: message || 'Too many requests. Please wait a moment.' });
    return true;
  }
  return false;
}

// Caps on stored data, so the shared demo state cannot be inflated.
export const LIMITS = {
  requests: 300,
  meetingNotes: 500,
  obertQueue: 300,
  rowsPerSheet: 1000,
  cellChars: 2000
};

// Trim every string cell of an uploaded sheet and cap the row count.
export function cleanSheet(rows) {
  return rows.slice(0, LIMITS.rowsPerSheet).map((row) => {
    if (!row || typeof row !== 'object' || Array.isArray(row)) return {};
    const out = {};
    for (const [k, v] of Object.entries(row).slice(0, 40)) {
      const key = String(k).slice(0, 80);
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
      out[key] = typeof v === 'string' ? v.slice(0, LIMITS.cellChars) : typeof v === 'number' || typeof v === 'boolean' || v === null ? v : String(v).slice(0, LIMITS.cellChars);
    }
    return out;
  });
}
