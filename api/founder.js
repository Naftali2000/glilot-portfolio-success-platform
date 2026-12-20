// Founder API. Everything is scoped to the portfolio company inside the signed
// session; the request body can never choose another company.
import { requireFounder } from './_lib/auth.js';
import { loadWithSignals, readJson, asOfFrom, saveState, audit } from './_lib/ops.js';
import { loadState } from './_lib/store.js';
import { makeContext, projectFounderView, buildDeterministicIntakeReview } from '../src/engine/matchingEngine.js';
import { aiConfigured, checkAiBudget, intakeReviewAI } from './_lib/ai.js';
import { clientIp, overLimit, LIMITS } from './_lib/security.js';

const TYPES = ['Buyer introduction', 'Design partner', 'Market validation', 'Strategic advice'];

export default async function handler(req, res) {
  const user = requireFounder(req, res);
  if (!user) return;

  if (req.method === 'GET') {
    const { state } = await loadWithSignals({ refresh: false });
    const view = projectFounderView(state, user.portfolioId, makeContext(state, asOfFrom(req)));
    return res.status(200).json({ user, view });
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  if (await overLimit(res, `founder-post:${clientIp(req)}`, 30, 60)) return;
  const body = readJson(req);
  const details = String(body.details || '').trim().slice(0, 1500);
  const requestType = TYPES.includes(body.requestType) ? body.requestType : 'Buyer introduction';
  const desiredTiming = String(body.desiredTiming || 'Flexible').slice(0, 40);

  if (body.action === 'intakeReview') {
    const state = await loadState();
    const company = state.portfolioCompanies.find((c) => c['Portfolio ID'] === user.portfolioId);
    const fallback = () => ({ live: false, result: buildDeterministicIntakeReview(company, requestType, desiredTiming, details) });
    if (!aiConfigured) return res.status(200).json(fallback());
    const limited = await checkAiBudget(req);
    if (limited) return res.status(200).json({ ...fallback(), reason: limited });
    try {
      const out = await intakeReviewAI({ company, requestType, desiredTiming, details });
      return res.status(200).json({ live: true, ...out });
    } catch (err) {
      return res.status(200).json({ ...fallback(), reason: err.message });
    }
  }

  if (body.action === 'submitRequest') {
    if (details.length < 10) return res.status(400).json({ error: 'Please describe the request.' });
    // Spam limits: per company, then a ceiling on the whole shared demo.
    const spam = 'You have sent several requests in a short time. Please wait before sending another.';
    if (await overLimit(res, `submit:${user.portfolioId}`, 5, 600, spam)) return;
    if (await overLimit(res, `submit-day:${user.portfolioId}`, 20, 86400, spam)) return;
    const state = await loadState();
    if (state.portfolioRequests.length >= LIMITS.requests) {
      return res.status(507).json({ error: 'The demo has reached its request limit. Ask the Glilot team to reset it.' });
    }
    const max = state.portfolioRequests.reduce((m, r) => Math.max(m, Number(String(r['Request ID']).replace(/\D/g, '')) || 0), 0);
    const newReq = {
      'Request ID': `R${String(max + 1).padStart(2, '0')}`,
      'Portfolio ID': user.portfolioId,
      'Submitted Date': new Date().toISOString().slice(0, 10),
      'Request Type': requestType,
      Details: details,
      'Desired Timing': desiredTiming,
      Status: 'New',
      Owner: 'Unassigned'
    };
    state.portfolioRequests = [newReq, ...state.portfolioRequests];
    audit(state, user, 'request.submitted', newReq['Request ID']);
    await saveState(state);
    return res.status(200).json({ ok: true, request: { requestId: newReq['Request ID'] } });
  }

  return res.status(400).json({ error: 'Unknown action' });
}
