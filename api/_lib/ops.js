// Shared server operations: load state with signals, refresh AI signals for
// new or edited notes, and enforce guardrails again on the server before any
// outreach is queued or approved.

import { loadState, saveState, loadSignals, saveSignals, getFlag, setFlag } from './store.js';
import { aiConfigured, extractSignalsAI, overDailyCap } from './ai.js';
import { noteHash, extractSignalsHeuristic, guardOverbroadTopics } from '../../src/engine/signals.js';
import { makeContext, matchRequestAgainstNetwork } from '../../src/engine/matchingEngine.js';

export function readJson(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  try {
    return JSON.parse(req.body || '{}');
  } catch {
    return {};
  }
}

export function asOfFrom(req) {
  const v = (req.query?.asOf || readJson(req).asOf || '').toString();
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined;
}

function summarize(state, cache, error = null) {
  const ai = state.meetingNotes.filter((n) => cache[noteHash(n)]?.source === 'ai').length;
  return { total: state.meetingNotes.length, ai, pending: state.meetingNotes.length - ai, error };
}

// Read notes into signals with AI for any note not seen before. Chunks run in
// parallel so a cold start takes one model round trip, not four. After a
// failure the server waits a few minutes before trying again, so a bad key or
// an outage never slows every page load.
export async function refreshSignals(state, { max = 80 } = {}) {
  const cache = await loadSignals();
  const missing = state.meetingNotes.filter((n) => !cache[noteHash(n)]);
  let error = null;
  if (aiConfigured && missing.length) {
    const cooldown = await getFlag('ai-cooldown');
    if (cooldown) {
      error = cooldown;
    } else if (await overDailyCap()) {
      error = 'Daily AI budget for the demo is used up; the rule-based fallback is active.';
    } else {
      const batch = missing.slice(0, max).map((n) => ({ ...n, hash: noteHash(n) }));
      const chunks = [];
      for (let i = 0; i < batch.length; i += 20) chunks.push(batch.slice(i, i + 20));
      const results = await Promise.allSettled(chunks.map((c) => extractSignalsAI(c)));
      const merged = {};
      for (const r of results) {
        if (r.status === 'fulfilled') Object.assign(merged, r.value.signals);
        else error = r.reason?.message || String(r.reason);
      }
      await saveSignals(merged);
      Object.assign(cache, merged);
      if (error) {
        console.error('[signals] AI extraction failed:', error);
        await setFlag('ai-cooldown', error, 300);
      }
    }
  }
  return { cache, status: summarize(state, cache, error) };
}

export async function loadWithSignals({ refresh = true } = {}) {
  const state = await loadState();
  let cache, status;
  if (refresh) ({ cache, status } = await refreshSignals(state));
  else {
    cache = await loadSignals();
    status = summarize(state, cache, aiConfigured ? await getFlag('ai-cooldown') : null);
  }
  // Only signals for current notes travel with the state.
  const noteSignals = {};
  for (const n of state.meetingNotes) {
    const h = noteHash(n);
    noteSignals[h] = cache[h] ? guardOverbroadTopics(cache[h], extractSignalsHeuristic(n)) : extractSignalsHeuristic(n);
  }
  return { state: { ...state, noteSignals }, signalStatus: status };
}

export function evaluatePair(fullState, requestId, executiveId, asOf) {
  const request = fullState.portfolioRequests.find((r) => r['Request ID'] === requestId);
  if (!request) return { error: 'Unknown request' };
  const ctx = makeContext(fullState, asOf);
  const match = matchRequestAgainstNetwork(request, fullState, ctx);
  const evalItem = match.allEvaluations.find((e) => e.executive['Executive ID'] === executiveId);
  if (!evalItem) return { error: 'Unknown executive' };
  return { match, evalItem, ctx };
}

export function audit(state, user, action, detail) {
  state.auditLog = [{ at: new Date().toISOString(), by: user.email, action, detail: String(detail ?? '').slice(0, 200) }, ...(state.auditLog || [])].slice(0, 200);
}

export { saveState };
