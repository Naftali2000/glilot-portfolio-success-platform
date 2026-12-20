import { DEMO_USERS, DEMO_PASSWORD, login, logout, currentUser, publicUser } from './_lib/auth.js';
import { readJson } from './_lib/ops.js';
import { hit, storageMode, loadSignals, getFlag } from './_lib/store.js';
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
    return res.status(200).json({
      user: currentUser(req) ? publicUser(currentUser(req)) : null,
      demoAccounts: DEMO_USERS.map(publicUser),
      demoPasswordHint: process.env.DEMO_PASSWORD ? null : DEMO_PASSWORD,
      storage: storageMode,
      ai: await aiStatus()
    });
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const body = readJson(req);
  if (body.action === 'logout') {
    logout(res);
    return res.status(200).json({ ok: true });
  }
  const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'local';
  if ((await hit(`login:${ip}`, 60)) > 30) return res.status(429).json({ error: 'Too many sign-in attempts. Wait a minute.' });
  const user = login(res, body.email, body.password);
  if (!user) return res.status(401).json({ error: 'Unknown account or wrong password.' });
  return res.status(200).json({ user });
}
