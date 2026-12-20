// Internal (Glilot team) API. Founders get 403 here.
import { requireInternal } from './_lib/auth.js';
import { loadWithSignals, readJson, asOfFrom, saveState, audit, evaluatePair } from './_lib/ops.js';
import { loadState, seedState, storageMode } from './_lib/store.js';
import { aiConfigured, aiPaidTier } from './_lib/ai.js';
import { buildObertPayload } from '../src/engine/matchingEngine.js';
import { clientIp, overLimit, cleanSheet, LIMITS } from './_lib/security.js';

const OBERT_TO_ENGAGEMENT = { Queued: 'Exported', Sent: 'Sent', Replied: 'Replied', 'Meeting Booked': 'Meeting accepted', Declined: 'Declined' };
const REQUEST_STATUSES = ['New', 'In review', 'Needs clarification', 'Matched', 'Completed'];
const OWNERS = ['Unassigned', 'Partner A', 'Partner B', 'Partner C'];

function nextId(list, field, prefix) {
  const max = list.reduce((m, x) => Math.max(m, Number(String(x[field]).replace(/\D/g, '')) || 0), 0);
  return `${prefix}${String(max + 1).padStart(2, '0')}`;
}

function canApprove(user, item) {
  return user.partner === item.relationshipOwner;
}

function writeEngagement(state, item, status, note) {
  if (item.engagementId) {
    const e = state.engagements.find((x) => x['Engagement ID'] === item.engagementId);
    if (e) {
      e.Status = status;
      e.Date = new Date().toISOString().slice(0, 10);
      e.Notes = note;
      return;
    }
  }
  const id = nextId(state.engagements, 'Engagement ID', 'I');
  state.engagements.push({
    'Engagement ID': id,
    'Executive ID': item.executiveId,
    'Portfolio ID': item.portfolioId,
    Date: new Date().toISOString().slice(0, 10),
    Status: status,
    Notes: note
  });
  item.engagementId = id;
}

export default async function handler(req, res) {
  const user = requireInternal(req, res);
  if (!user) return;

  if (req.method === 'GET') {
    // Fast path: never wait on the model here. The browser asks for
    // 'refreshSignals' in the background when notes are still unread.
    const { state, signalStatus } = await loadWithSignals({ refresh: false });
    return res.status(200).json({ user, state, signalStatus, storageMode, aiConfigured, aiPaidTier });
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const ip = clientIp(req);
  if (await overLimit(res, `state-post:${ip}`, 60, 60)) return;
  const body = readJson(req);
  const asOf = asOfFrom(req);
  const state = await loadState();
  const now = new Date().toISOString();

  switch (body.action) {
    case 'refreshSignals': {
      if (await overLimit(res, `refresh:${ip}`, 6, 60)) return;
      const { signalStatus } = await loadWithSignals({ refresh: true });
      return res.status(200).json({ signalStatus });
    }
    case 'addNote': {
      const exec = state.executives.find((e) => e['Executive ID'] === body.executiveId);
      const notes = String(body.notes || '').trim().slice(0, 1000);
      const date = /^\d{4}-\d{2}-\d{2}$/.test(body.date || '') ? body.date : now.slice(0, 10);
      if (!exec || notes.length < 5) return res.status(400).json({ error: 'Pick an executive and write a note.' });
      if (state.meetingNotes.length >= LIMITS.meetingNotes) return res.status(507).json({ error: 'The demo has reached its note limit. Reset the demo data to add more.' });
      if (await overLimit(res, `note:${ip}`, 10, 60, 'Too many notes in a minute. Please wait.')) return;
      const note = { 'Note ID': nextId(state.meetingNotes, 'Note ID', 'N'), 'Executive ID': exec['Executive ID'], Date: date, Notes: notes };
      state.meetingNotes.push(note);
      if (date >= exec['Last Interaction Date']) exec['Last Interaction Date'] = date;
      audit(state, user, 'note.added', note['Note ID']);
      await saveState(state);
      return res.status(200).json({ ok: true, note });
    }

    case 'replaceDataset': {
      const d = body.dataset || {};
      const sheets = ['executives', 'portfolioCompanies', 'meetingNotes', 'engagements', 'portfolioRequests'];
      if (user.partner !== 'Admin') return res.status(403).json({ error: 'Only the Value Creation lead can replace the whole dataset. Partners can add meeting notes.' });
      if (!sheets.every((k) => Array.isArray(d[k]))) return res.status(400).json({ error: 'Workbook is missing sheets.' });
      if (!d.executives.length || !d.portfolioCompanies.length || !d.portfolioRequests.length) {
        return res.status(400).json({ error: 'The workbook has no executives, companies or requests. Nothing was changed.' });
      }
      if (await overLimit(res, `replace:${ip}`, 5, 600, 'Too many uploads. Please wait a few minutes.')) return;
      if (JSON.stringify(d).length > 2_000_000) return res.status(413).json({ error: 'Workbook too large for the demo.' });
      const next = { ...seedState(), sourceFile: String(d.sourceFile || 'Uploaded workbook').slice(0, 120) };
      sheets.forEach((k) => (next[k] = cleanSheet(d[k])));
      next.meetingNotes = next.meetingNotes.slice(0, LIMITS.meetingNotes);
      next.portfolioRequests = next.portfolioRequests.slice(0, LIMITS.requests);
      next.auditLog = state.auditLog || [];
      audit(next, user, 'dataset.replaced', next.sourceFile);
      await saveState(next);
      return res.status(200).json({ ok: true });
    }

    case 'reset': {
      if (user.partner !== 'Admin') return res.status(403).json({ error: 'Only the Value Creation lead can reset the demo.' });
      const fresh = seedState();
      audit(fresh, user, 'dataset.reset', 'seed');
      await saveState(fresh);
      return res.status(200).json({ ok: true });
    }

    case 'updateRequest': {
      const r = state.portfolioRequests.find((x) => x['Request ID'] === body.requestId);
      if (!r) return res.status(404).json({ error: 'Unknown request' });
      const patch = body.patch || {};
      if (patch.Status && REQUEST_STATUSES.includes(patch.Status)) r.Status = patch.Status;
      if (patch.Owner && OWNERS.includes(patch.Owner)) r.Owner = patch.Owner;
      audit(state, user, 'request.updated', `${r['Request ID']} ${JSON.stringify(patch)}`);
      await saveState(state);
      return res.status(200).json({ ok: true });
    }

    case 'submitOutreach': {
      // Guardrails are re-checked here, on the server, whatever the browser shows.
      const { state: full } = await loadWithSignals({ refresh: false });
      const { error, match, evalItem } = evaluatePair(full, body.requestId, body.executiveId, asOf);
      if (error) return res.status(404).json({ error });
      if (evalItem.eligibilityStatus === 'BLOCKED') {
        return res.status(409).json({ error: 'Blocked by guardrails', reasons: evalItem.guardrails.filter((g) => g.severity === 'BLOCK').map((g) => g.reason) });
      }
      const draft = {
        subject: String(body.subject || '').slice(0, 140),
        body: String(body.body || '').slice(0, 4000),
        citationsUsed: Array.isArray(body.citations) ? body.citations.slice(0, 20).map(String) : evalItem.citations
      };
      if (!draft.subject || draft.body.length < 20) return res.status(400).json({ error: 'The draft needs a subject and a body.' });
      const item = buildObertPayload(match.request, match.company, evalItem, draft);
      if (state.obertQueue.some((q) => q.idempotencyKey === item.idempotencyKey && !['Rejected', 'Canceled'].includes(q.status))) {
        return res.status(409).json({ error: 'Already in the Obert workflow (same idempotency key).' });
      }
      if (state.obertQueue.length >= LIMITS.obertQueue) return res.status(507).json({ error: 'The outreach queue is full for the demo. Reset the demo data to continue.' });
      item.requestedBy = user.email;
      if (canApprove(user, item)) {
        item.status = 'Queued';
        item.approvedBy = user.email;
        item.approvedAt = now;
        writeEngagement(state, item, 'Exported', `Approved by ${user.name}; exported to Obert (${item.idempotencyKey}).`);
      } else {
        item.status = 'Awaiting approval';
      }
      state.obertQueue = [item, ...state.obertQueue];
      const r = state.portfolioRequests.find((x) => x['Request ID'] === body.requestId);
      if (r && r.Status === 'New') r.Status = 'In review';
      audit(state, user, item.status === 'Queued' ? 'outreach.approved' : 'outreach.submitted', item.idempotencyKey);
      await saveState(state);
      return res.status(200).json({ ok: true, item });
    }

    case 'approve':
    case 'reject': {
      const item = state.obertQueue.find((q) => q.id === body.obertId);
      if (!item) return res.status(404).json({ error: 'Unknown item' });
      if (item.status !== 'Awaiting approval') return res.status(409).json({ error: `Item is ${item.status}.` });
      if (!canApprove(user, item)) return res.status(403).json({ error: `Only ${item.relationshipOwner}, who owns this relationship, can decide.` });
      if (body.action === 'reject') {
        item.status = 'Rejected';
        item.rejectedBy = user.email;
        audit(state, user, 'outreach.rejected', item.idempotencyKey);
      } else {
        const { state: full } = await loadWithSignals({ refresh: false });
        full.obertQueue = full.obertQueue.filter((q) => q.id !== item.id);
        const { evalItem } = evaluatePair(full, item.requestId, item.executiveId, asOf);
        if (evalItem?.eligibilityStatus === 'BLOCKED') {
          return res.status(409).json({ error: 'Blocked by guardrails since it was drafted', reasons: evalItem.guardrails.filter((g) => g.severity === 'BLOCK').map((g) => g.reason) });
        }
        item.status = 'Queued';
        item.approvedBy = user.email;
        item.approvedAt = now;
        writeEngagement(state, item, 'Exported', `Approved by ${user.name}; exported to Obert (${item.idempotencyKey}).`);
        audit(state, user, 'outreach.approved', item.idempotencyKey);
      }
      item.updatedAt = now;
      await saveState(state);
      return res.status(200).json({ ok: true, item });
    }

    case 'obertStatus': {
      const item = state.obertQueue.find((q) => q.id === body.obertId);
      if (!item) return res.status(404).json({ error: 'Unknown item' });
      if (!OBERT_TO_ENGAGEMENT[body.status] || ['Awaiting approval', 'Rejected'].includes(item.status)) {
        return res.status(400).json({ error: 'Not a valid status change.' });
      }
      item.status = body.status;
      item.updatedAt = now;
      writeEngagement(state, item, OBERT_TO_ENGAGEMENT[body.status], `Obert callback: ${body.status} (${item.idempotencyKey}).`);
      audit(state, user, 'obert.status', `${item.idempotencyKey} -> ${body.status}`);
      await saveState(state);
      return res.status(200).json({ ok: true, item });
    }

    default:
      return res.status(400).json({ error: 'Unknown action' });
  }
}
