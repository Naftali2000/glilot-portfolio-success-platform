// Internal AI actions. The browser sends only IDs; prompts are built from stored data.
import { requireInternal } from './_lib/auth.js';
import { loadWithSignals, readJson, asOfFrom, evaluatePair } from './_lib/ops.js';
import { aiConfigured, checkAiBudget, analyzeRequestAI, draftOutreachAI } from './_lib/ai.js';
import { makeContext, matchRequestAgainstNetwork } from '../src/engine/matchingEngine.js';

const TONES = ['Warm & Executive', 'Concise & Direct', 'Technical Peer', 'Non-commercial Check-in'];

export default async function handler(req, res) {
  const user = requireInternal(req, res);
  if (!user) return;
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!aiConfigured) return res.status(200).json({ live: false, reason: 'No AI key configured; using the rule-based fallback.' });
  const limited = await checkAiBudget(req);
  if (limited) return res.status(200).json({ live: false, reason: limited });

  const body = readJson(req);
  const asOf = asOfFrom(req);
  const { state } = await loadWithSignals({ refresh: false });
  try {
    if (body.action === 'analyze') {
      const request = state.portfolioRequests.find((r) => r['Request ID'] === body.requestId);
      if (!request) return res.status(404).json({ error: 'Unknown request' });
      const match = matchRequestAgainstNetwork(request, state, makeContext(state, asOf));
      const out = await analyzeRequestAI(match);
      return res.status(200).json({ live: true, ...out });
    }
    if (body.action === 'draft') {
      const { error, match, evalItem } = evaluatePair(state, body.requestId, body.executiveId, asOf);
      if (error) return res.status(404).json({ error });
      if (evalItem.eligibilityStatus === 'BLOCKED') return res.status(409).json({ error: 'Blocked by guardrails; no draft.' });
      const tone = TONES.includes(body.tone) ? body.tone : TONES[0];
      const out = await draftOutreachAI({ request: match.request, company: match.company, evalItem, tone, asOf: match.asOf });
      return res.status(200).json({ live: true, ...out });
    }
    return res.status(400).json({ error: 'Unknown action' });
  } catch (err) {
    return res.status(200).json({ live: false, reason: err.message });
  }
}
