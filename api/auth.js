import { DEMO_USERS, DEMO_PASSWORD, login, logout, currentUser, publicUser } from './_lib/auth.js';
import { readJson } from './_lib/ops.js';
import { storageMode, loadSignals, getFlag } from './_lib/store.js';
import { clientIp, overLimit } from './_lib/security.js';
import { aiConfigured } from './_lib/ai.js';

// Public health line for the login page and smoke tests: no data, only counts.
async function aiStatus() {
  try {
    const cache = await loadSignals();
    const readByAI = Object.values(cache).filter((v) => v?.source === 'ai').length;
    return { configured: aiConfigured, notesReadByAI: readByAI, lastError: aiConfigured ? await getFlag('ai-cooldown') : null };
  } catch (err) {
    return { configured: aiConfigured, error: 'storage unavailable' };
  }
}

export default async function handler(req, res) {
  if (req.method === 'GET') {
    const user = currentUser(req);
    const out = {
      user: user ? publicUser(user) : null,
      // The demo accounts and password are public on purpose: the sign-in page lists them.
      demoAccounts: DEMO_USERS.map(publicUser),
      demoPasswordHint: process.env.DEMO_PASSWORD ? null : DEMO_PASSWORD
    };
    // Storage and AI health are for the Glilot team only, not anonymous visitors.
    if (user?.role === 'internal') Object.assign(out, { storage: storageMode, ai: await aiStatus() });
    return res.status(200).json(out);
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const body = readJson(req);
  if (body.action === 'logout') {
    logout(res);
    return res.status(200).json({ ok: true });
  }
  const ip = clientIp(req);
  const email = String(body.email || '').trim().toLowerCase().slice(0, 120);
  const msg = 'Too many sign-in attempts. Wait a minute.';
  if (await overLimit(res, `login:${ip}`, 40, 60, msg)) return;
  if (await overLimit(res, `login:${ip}:${email}`, 10, 60, msg)) return;
  const user = login(res, email, body.password);
  if (!user) return res.status(401).json({ error: 'Unknown account or wrong password.' });
  return res.status(200).json({ user });
}
