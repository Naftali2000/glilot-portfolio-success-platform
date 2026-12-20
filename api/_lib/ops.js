// Shared server operations: load state with signals, refresh AI signals for
// new or edited notes, and enforce guardrails again on the server before any
// outreach is queued or approved.

import { loadState, saveState, loadSignals, saveSignals } from './store.js';
import { aiConfigured, extractSignalsAI } from './ai.js';
import { noteHash, extractSignalsHeuristic } from '../../src/engine/signals.js';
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

// Read notes into signals with AI for any note not seen before.
// Bounded per call so a request never runs long; the rest is picked up next time.
export async function refreshSignals(state, { max = 80 } = {}) {
  const cache = await loadSignals();
  const missing = state.meetingNotes.filter((n) => !cache[noteHash(n)]);
  const status = { total: state.meetingNotes.length, ai: 0, pending: missing.length, error: null };
  if (aiConfigured && missing.length) {
    const batch = missing.slice(0, max);
    try {
      for (let i = 0; i < batch.length; i += 20) {
        const chunk = batch.slice(i, i + 20).map((n) => ({ ...n, hash: noteHash(n) }));
        const { signals } = await extractSignalsAI(chunk);
        await saveSignals(signals);
        Object.assign(cache, signals);
      }
    } catch (err) {
      status.error = err.message;
    }
  }
  const hashes = state.meetingNotes.map(noteHash);
  status.ai = hashes.filter((h) => cache[h]?.source === 'ai').length;
  status.pending = state.meetingNotes.length - status.ai;
  return { cache, status };
}

export async function loadWithSignals({ refresh = true } = {}) {
  const state = await loadState();
  const { cache, status } = refresh ? await refreshSignals(state) : { cache: await loadSignals(), status: null };
  // Only signals for current notes travel with the state.
  const noteSignals = {};
  for (const n of state.meetingNotes) {
    const h = noteHash(n);
    noteSignals[h] = cache[h] || extractSignalsHeuristic(n);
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
  state.auditLog = [{ at: new Date().toISOString(), by: user.email, action, detail }, ...(state.auditLog || [])].slice(0, 200);
}

export { saveState };
