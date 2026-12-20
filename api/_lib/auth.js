// Demo sign-in with server-enforced roles.
// Sessions are HMAC-signed, HttpOnly cookies. The role and (for founders) the
// portfolio company live inside the signed token, so a founder cannot reach
// internal data by editing anything in the browser.

import crypto from 'node:crypto';
import seed from '../../server/seed.js';

const COOKIE = 'glilot_session';
const MAX_AGE = 60 * 60 * 8; // 8 hours
const SECRET = process.env.SESSION_SECRET || (globalThis.__glilotSecret ||= crypto.randomBytes(32).toString('hex'));
export const DEMO_PASSWORD = process.env.DEMO_PASSWORD || 'glilot-demo';

function slug(name) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '');
}

export const DEMO_USERS = [
  { email: 'admin@glilot.demo', name: 'Value Creation Lead', role: 'internal', partner: 'Admin' },
  { email: 'partner.a@glilot.demo', name: 'Partner A', role: 'internal', partner: 'Partner A' },
  { email: 'partner.b@glilot.demo', name: 'Partner B', role: 'internal', partner: 'Partner B' },
  { email: 'partner.c@glilot.demo', name: 'Partner C', role: 'internal', partner: 'Partner C' },
  ...seed.portfolioCompanies.map((c) => ({
    email: `founder@${slug(c.Name)}.demo`,
    name: `${c.Name} founder`,
    role: 'founder',
    portfolioId: c['Portfolio ID'],
    company: c.Name
  }))
];

function b64(buf) {
  return Buffer.from(buf).toString('base64url');
}

function sign(payload) {
  const body = b64(JSON.stringify(payload));
  const sig = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verify(token) {
  if (!token || !token.includes('.')) return null;
  const [body, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString());
    if (!payload.exp || payload.exp < Date.now() / 1000) return null;
    return payload;
  } catch {
    return null;
  }
}

function readCookie(req, name) {
  const header = req.headers.cookie || '';
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return null;
}

export function publicUser(u) {
  if (!u) return null;
  const { email, name, role, partner, portfolioId, company } = u;
  return { email, name, role, partner, portfolioId, company };
}

export function login(res, email, password) {
  const user = DEMO_USERS.find((u) => u.email === String(email || '').trim().toLowerCase());
  const given = Buffer.from(String(password || ''));
  const want = Buffer.from(DEMO_PASSWORD);
  if (!user || given.length !== want.length || !crypto.timingSafeEqual(given, want)) return null;
  const token = sign({ ...publicUser(user), exp: Math.floor(Date.now() / 1000) + MAX_AGE });
  const secure = process.env.VERCEL ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${MAX_AGE}${secure}`);
  return publicUser(user);
}

export function logout(res) {
  const secure = process.env.VERCEL ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`);
}

export function currentUser(req) {
  return verify(readCookie(req, COOKIE));
}

// Guards. Each returns the user, or sends an error and returns null.
export function requireUser(req, res) {
  const u = currentUser(req);
  if (!u) {
    res.status(401).json({ error: 'Please sign in.' });
    return null;
  }
  return u;
}

export function requireInternal(req, res) {
  const u = requireUser(req, res);
  if (!u) return null;
  if (u.role !== 'internal') {
    res.status(403).json({ error: 'Glilot team only.' });
    return null;
  }
  return u;
}

export function requireFounder(req, res) {
  const u = requireUser(req, res);
  if (!u) return null;
  if (u.role !== 'founder' || !u.portfolioId) {
    res.status(403).json({ error: 'Founder accounts only.' });
    return null;
  }
  return u;
}
