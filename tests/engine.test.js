// Trap-case suite: every planted edge case in the assignment data, checked as of
// 2026-12-20, plus rewording and date tests that prove the rules generalise.
import { describe, it, expect } from 'vitest';
import seed from '../server/seed.js';
import { makeContext, matchRequestAgainstNetwork, computeNetworkInsights, projectFounderView } from '../src/engine/matchingEngine.js';
import { noteHash, normalizeSignals, extractSignalsHeuristic, guardOverbroadTopics, TOPIC_KEYS } from '../src/engine/signals.js';

const AS_OF = '2026-12-20';
const base = () => JSON.parse(JSON.stringify({ ...seed, obertQueue: [] }));

function run(state, reqId, asOf = AS_OF) {
  const req = state.portfolioRequests.find((r) => r['Request ID'] === reqId);
  return matchRequestAgainstNetwork(req, state, makeContext(state, asOf));
}
const ev = (m, id) => m.allEvaluations.find((e) => e.executive['Executive ID'] === id);
const codes = (m, id) => ev(m, id).guardrails.map((g) => g.code);
const eligibleIds = (m) => m.eligible.map((e) => e.executive['Executive ID']);

describe('planted traps (as of 2026-12-20)', () => {
  const s = base();
  const cases = [
    ['E07 asked not to be contacted', 'R12', 'E07', 'BLOCKED', 'HARD_DNC'],
    ['E26 reorg: check back in February', 'R05', 'E26', 'BLOCKED', 'NON_COMMERCIAL_ONLY'],
    ['E28 no product pitches', 'R12', 'E28', 'BLOCKED', 'NON_COMMERCIAL_ONLY'],
    ['E16 no cloud pitches this year', 'R12', 'E16', 'BLOCKED', 'TOPIC_HOLD'],
    ['E08 educational resources only', 'R09', 'E08', 'BLOCKED', 'NO_BUDGET_EDU_ONLY'],
    ['E03 no cloud demos until February', 'R12', 'E03', 'BLOCKED', 'TOPIC_HOLD'],
    ['E04 + AgentFence pending, do not re-export', 'R02', 'E04', 'BLOCKED', 'STALE_PENDING'],
    ['E06 + CodeBeacon meeting accepted', 'R14', 'E06', 'BLOCKED', 'MEETING_ALREADY_BOOKED'],
    ['E18 + DataHarbor meeting accepted', 'R13', 'E18', 'BLOCKED', 'MEETING_ALREADY_BOOKED'],
    ['E22 + CloudSentinel meeting accepted', 'R12', 'E22', 'BLOCKED', 'MEETING_ALREADY_BOOKED'],
    ['E14 + CloudLedger consent pending', 'R07', 'E14', 'BLOCKED', 'ACTIVE_PENDING_INTRO'],
    ['E19 + CodeBeacon pending since Sep: chase', 'R14', 'E19', 'BLOCKED', 'STALE_PENDING'],
    ['E27 + AccessPilot pending', 'R16', 'E27', 'BLOCKED', 'ACTIVE_PENDING_INTRO'],
    ['E23 + AgentFence first touch already sent', 'R15', 'E23', 'BLOCKED', 'ACTIVE_PENDING_INTRO'],
    ['E20 chose incumbent: no buyer intro', 'R01', 'E20', 'BLOCKED', 'INCUMBENT_LOCKED'],
    ['E15 rejected endpoint DLP', 'R13', 'E15', 'BLOCKED', 'NOT_A_FIT_TOPIC'],
    ['E29 already has evaluation tooling', 'R06', 'E29', 'BLOCKED', 'NOT_A_FIT_TOPIC'],
    ['E30 cloud initiative canceled', 'R12', 'E30', 'BLOCKED', 'NOT_A_FIT_TOPIC']
  ];
  it.each(cases)('%s', (_label, reqId, execId, status, code) => {
    const m = run(s, reqId);
    expect(ev(m, execId).eligibilityStatus).toBe(status);
    expect(codes(m, execId)).toContain(code);
  });

  it('E13 decline superseded by the post-audit note', () => {
    const m = run(s, 'R01');
    expect(eligibleIds(m)).toContain('E13');
    expect(codes(m, 'E13')).toContain('TEMPORAL_REOPENED');
  });
  it('E20 still fine for advice-only R04, with caution', () => {
    expect(ev(run(s, 'R04'), 'E20').eligibilityStatus).toBe('CAUTION');
  });
  it('E12 routed to AgentProof, not AgentFence', () => {
    expect(eligibleIds(run(s, 'R06'))).toContain('E12');
    expect(eligibleIds(run(s, 'R02'))).not.toContain('E12');
  });
  it('E23 blocked for AgentFence but open for AgentProof', () => {
    expect(eligibleIds(run(s, 'R06'))).toContain('E23');
  });
  it('E15 routed to DataAtlas', () => {
    expect(eligibleIds(run(s, 'R08'))[0]).toBe('E15');
  });
  it('E09 changed jobs: old AppSec notes ignored', () => {
    expect(eligibleIds(run(s, 'R14'))).not.toContain('E09');
  });
  it('top true positives', () => {
    expect(eligibleIds(run(s, 'R01'))[0]).toBe('E01');
    expect(eligibleIds(run(s, 'R05'))[0]).toBe('E11');
    expect(eligibleIds(run(s, 'R10'))).toContain('E24');
    expect(eligibleIds(run(s, 'R11'))).toContain('E25');
  });
  it('network insights', () => {
    const ins = computeNetworkInsights(s, makeContext(s, AS_OF));
    const ids = (k) => ins[k].map((x) => x.executive['Executive ID']).sort();
    expect(ids('overdueFollowups')).toEqual(['E02', 'E10', 'E21']);
    expect(ids('decemberCatchups')).toEqual(['E05', 'E15', 'E27', 'E28']);
    expect(ids('unmetSignals')).toEqual(['E29']);
    expect(ins.staleIntros.map((x) => x.executive['Executive ID']).sort()).toEqual(['E04', 'E19']);
    expect(ins.draftsAwaitingApproval.length).toBe(6);
  });
});

describe('rules generalise to reworded notes', () => {
  const reword = (execId, noteId, text) => {
    const s = base();
    s.meetingNotes.find((n) => n['Note ID'] === noteId).Notes = text;
    return s;
  };
  it.each([
    'Omar would rather we hold off on any outreach until he gets in touch.',
    "Please don't email or call until further notice.",
    'He asked that we stop contacting him for now.'
  ])('E07 still blocked: "%s"', (text) => {
    const m = run(reword('E07', 'N14', text), 'R12');
    expect(codes(m, 'E07')).toContain('HARD_DNC');
  });

  it('AI-extracted signals drive the rules for any wording', () => {
    const s = base();
    const note = s.meetingNotes.find((n) => n['Note ID'] === 'N02');
    note.Notes = 'Michael mentioned, half-joking, that his inbox is a war zone and he would love some peace from vendors.';
    s.noteSignals = { [noteHash(note)]: { contactStatus: 'do_not_contact', source: 'ai' } };
    expect(codes(run(s, 'R01'), 'E01')).toContain('HARD_DNC');
  });

  it('a new note lifting the hold unblocks E07', () => {
    const s = base();
    s.meetingNotes.push({ 'Note ID': 'N81', 'Executive ID': 'E07', Date: '2026-12-18', Notes: 'Reorganization completed and he reached back out; now actively evaluating cloud runtime visibility with approved budget for January.' });
    expect(eligibleIds(run(s, 'R12'))).toContain('E07');
  });
});

describe('holds expire with the as-of date', () => {
  const s = base();
  it('E03 cloud hold ends in February', () => {
    expect(ev(run(s, 'R12', '2026-12-20'), 'E03').eligibilityStatus).toBe('BLOCKED');
    expect(ev(run(s, 'R12', '2027-02-15'), 'E03').eligibilityStatus).toBe('CAUTION');
  });
  it('E26 no-offers hold ends in February', () => {
    expect(codes(run(s, 'R05', '2027-02-15'), 'E26')).not.toContain('NON_COMMERCIAL_ONLY');
  });
  it('pending intros go stale after 30 days', () => {
    expect(codes(run(s, 'R16', '2027-01-15'), 'E27')).toContain('STALE_PENDING');
  });
});

describe('founder projection', () => {
  it('never contains notes, DNC flags or other companies', () => {
    const s = base();
    const view = projectFounderView(s, 'P01', makeContext(s, AS_OF));
    const text = JSON.stringify(view);
    for (const n of s.meetingNotes) expect(text).not.toContain(n.Notes);
    expect(text).not.toMatch(/HARD_DNC|Omar Haddad|AgentFence/);
    expect(view.requests.every((r) => ['R01', 'R04', 'R16'].includes(r.requestId))).toBe(true);
  });

  it('a booked meeting shows only on the request it was made for', () => {
    const s = base();
    // What approving an intro to E01 on R01 and booking the meeting leaves behind.
    s.engagements.push({ 'Engagement ID': 'I99', 'Executive ID': 'E01', 'Portfolio ID': 'P01', Date: '2026-12-20', Status: 'Meeting accepted', Notes: 'Booked' });
    s.obertQueue.push({ id: 'OB-1', portfolioId: 'P01', requestId: 'R01', executiveId: 'E01', status: 'Meeting Booked', engagementId: 'I99', updatedAt: '2026-12-20T00:00:00Z' });
    const view = projectFounderView(s, 'P01', makeContext(s, AS_OF));
    const byId = Object.fromEntries(view.requests.map((r) => [r.requestId, r]));
    expect(byId.R01.confirmedIntros).toHaveLength(1);
    expect(byId.R01.meetingsBookedCount).toBe(1);
    expect(byId.R04.confirmedIntros).toHaveLength(0);
    expect(byId.R16.confirmedIntros).toHaveLength(0);
  });
});

describe('over-broad AI topic holds', () => {
  it('a "no cloud tools" note holds E16 on cloud only, even if the AI lists every topic', () => {
    const s = JSON.parse(JSON.stringify({ ...seed, obertQueue: [] }));
    const note = s.meetingNotes.find((n) => n['Executive ID'] === 'E16' && /cloud tools/.test(n.Notes));
    // What the AI reader actually stored on the live site: every topic restricted.
    const ai = normalizeSignals({ contactStatus: 'open', holdUntil: '2027-01-01', holdTopics: TOPIC_KEYS, restrictedTopics: TOPIC_KEYS }, 'ai');
    s.noteSignals = { [noteHash(note)]: guardOverbroadTopics(ai, extractSignalsHeuristic(note)) };
    expect(codes(run(s, 'R12'), 'E16')).toContain('TOPIC_HOLD');
    const onR01 = ev(run(s, 'R01'), 'E16');
    expect(onR01 ? onR01.guardrails.map((g) => g.code) : []).not.toContain('TOPIC_HOLD');
  });

  it('leaves a narrow AI hold alone', () => {
    const ai = normalizeSignals({ holdUntil: '2027-02-01', holdTopics: ['cloud_runtime'] }, 'ai');
    expect(guardOverbroadTopics(ai, normalizeSignals({}, 'heuristic'))).toBe(ai);
  });
});

describe('comparing two dates', () => {
  it('shows what changes between December and mid-February', async () => {
    const { compareDates } = await import('../src/engine/compareDates.js');
    const s = base();
    const c = compareDates(s, '2026-12-20', '2027-02-15');
    const ids = (list) => list.map((x) => x.executive['Executive ID']);
    // February holds end on their own.
    expect(ids(c.holdsEnding)).toEqual(expect.arrayContaining(['E03', 'E26']));
    expect(c.totals.holds[1]).toBeLessThan(c.totals.holds[0]);
    // E03 becomes available for the cloud request once the hold ends.
    expect(c.newlyCleared.map((x) => `${x.request['Request ID']}:${x.executive['Executive ID']}`)).toContain('R12:E03');
    // Time passing only adds overdue promises and stale intros.
    expect(c.totals.overdue[1]).toBeGreaterThanOrEqual(c.totals.overdue[0]);
    expect(c.totals.stale[1]).toBeGreaterThanOrEqual(c.totals.stale[0]);
  });
  it('the same date twice changes nothing', async () => {
    const { compareDates } = await import('../src/engine/compareDates.js');
    const c = compareDates(base(), '2026-12-20', '2026-12-20');
    expect(c.newlyCleared.length + c.noLongerCleared.length + c.holdsEnding.length + c.becomeOverdue.length + c.becomeStale.length).toBe(0);
  });
});
