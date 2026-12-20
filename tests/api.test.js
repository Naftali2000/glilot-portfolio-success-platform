// Server permission tests: run the real API handlers against in-memory storage.
import { describe, it, expect, beforeEach } from 'vitest';
import auth from '../api/auth.js';
import stateApi from '../api/state.js';
import founderApi from '../api/founder.js';

function call(handler, { method = 'GET', body, cookie, query = {}, ip } = {}) {
  return new Promise((resolve) => {
    const headers = {};
    const res = {
      statusCode: 200,
      setHeader: (k, v) => (headers[k.toLowerCase()] = v),
      getHeader: (k) => headers[k.toLowerCase()],
      status(c) { this.statusCode = c; return this; },
      json(data) { resolve({ status: this.statusCode, data, headers }); }
    };
    handler({ method, body: body || {}, query, headers: { cookie: cookie || '', ...(ip ? { 'x-real-ip': ip } : {}) } }, res);
  });
}

async function signIn(email, ip) {
  const r = await call(auth, { method: 'POST', body: { email, password: 'glilot-demo' }, ip });
  expect(r.status).toBe(200);
  return r.headers['set-cookie'].split(';')[0];
}

let admin, partnerA, partnerB, founder;
beforeEach(async () => {
  // Sign in once: sessions last hours, and signing in before every test would
  // trip the app's own sign-in rate limit as the suite grows.
  if (!admin) {
    admin = await signIn('admin@glilot.demo');
    partnerA = await signIn('partner.a@glilot.demo');
    partnerB = await signIn('partner.b@glilot.demo');
    founder = await signIn('founder@accesspilot.demo');
  }
  await call(stateApi, { method: 'POST', cookie: admin, body: { action: 'reset' } });
});

describe('access control', () => {
  it('rejects anonymous and founders on internal data', async () => {
    expect((await call(stateApi)).status).toBe(401);
    expect((await call(stateApi, { cookie: founder })).status).toBe(403);
  });
  it('rejects a tampered session', async () => {
    const forged = founder.replace(/=([^.]+)\./, (m, body) => `=${Buffer.from(JSON.stringify({ role: 'internal', partner: 'Admin', exp: 9e9 })).toString('base64url')}.`);
    expect((await call(stateApi, { cookie: forged })).status).toBe(401);
  });
  it('founder sees only their own company, without notes', async () => {
    const r = await call(founderApi, { cookie: founder, query: { asOf: '2026-12-20', portfolioId: 'P03' } });
    expect(r.status).toBe(200);
    expect(r.data.view.company['Portfolio ID']).toBe('P01');
    expect(JSON.stringify(r.data)).not.toMatch(/Entra ID is working well|Do Not Contact/i);
  });
  it('only admin can reset', async () => {
    expect((await call(stateApi, { method: 'POST', cookie: partnerA, body: { action: 'reset' } })).status).toBe(403);
  });
  it('only admin can replace the dataset, and never with an empty workbook', async () => {
    const empty = { executives: [], portfolioCompanies: [], meetingNotes: [], engagements: [], portfolioRequests: [] };
    expect((await call(stateApi, { method: 'POST', cookie: partnerA, body: { action: 'replaceDataset', dataset: empty } })).status).toBe(403);
    expect((await call(stateApi, { method: 'POST', cookie: admin, body: { action: 'replaceDataset', dataset: empty } })).status).toBe(400);
    const r = await call(stateApi, { cookie: admin });
    expect(r.data.state.portfolioRequests.length).toBeGreaterThan(0);
  });
});

describe('outreach workflow', () => {
  const draft = { subject: 'AccessPilot intro', body: 'Hi Michael, following up on offboarding as promised in our November chat.' };

  it('server refuses a blocked pair even if the browser asks', async () => {
    const r = await call(stateApi, { method: 'POST', cookie: partnerA, body: { action: 'submitOutreach', requestId: 'R12', executiveId: 'E07', asOf: '2026-12-20', ...draft } });
    expect(r.status).toBe(409);
  });

  it('non-owner submits for approval; only the owner approves; engagement is written; duplicates blocked', async () => {
    const sub = await call(stateApi, { method: 'POST', cookie: partnerB, body: { action: 'submitOutreach', requestId: 'R01', executiveId: 'E01', asOf: '2026-12-20', ...draft } });
    expect(sub.status).toBe(200);
    expect(sub.data.item.status).toBe('Awaiting approval');

    const wrong = await call(stateApi, { method: 'POST', cookie: partnerB, body: { action: 'approve', obertId: sub.data.item.id, asOf: '2026-12-20' } });
    expect(wrong.status).toBe(403);
    const ok = await call(stateApi, { method: 'POST', cookie: partnerA, body: { action: 'approve', obertId: sub.data.item.id, asOf: '2026-12-20' } });
    expect(ok.status).toBe(200);
    expect(ok.data.item.approvedBy).toBe('partner.a@glilot.demo');

    const st = await call(stateApi, { cookie: partnerA });
    const eng = st.data.state.engagements.find((e) => e['Engagement ID'] === ok.data.item.engagementId);
    expect(eng.Status).toBe('Exported');

    const dup = await call(stateApi, { method: 'POST', cookie: partnerA, body: { action: 'submitOutreach', requestId: 'R16', executiveId: 'E01', asOf: '2026-12-20', ...draft } });
    expect(dup.status).toBe(409);

    const booked = await call(stateApi, { method: 'POST', cookie: partnerA, body: { action: 'obertStatus', obertId: ok.data.item.id, status: 'Meeting Booked' } });
    expect(booked.status).toBe(200);
    const fv = await call(founderApi, { cookie: founder, query: { asOf: '2026-12-20' } });
    const r01 = fv.data.view.requests.find((r) => r.requestId === 'R01');
    expect(r01.confirmedIntros.some((c) => c.displayTitle.includes('Michael Reed'))).toBe(true);
  });

  it('founder submits a request scoped to their own company', async () => {
    const r = await call(founderApi, { method: 'POST', cookie: founder, body: { action: 'submitRequest', requestType: 'Buyer introduction', desiredTiming: 'Q1 2027', details: 'Two IT ops leaders running Entra ID with contractor offboarding pain.', portfolioId: 'P05' } });
    expect(r.status).toBe(200);
    const st = await call(stateApi, { cookie: admin });
    const created = st.data.state.portfolioRequests.find((x) => x['Request ID'] === r.data.request.requestId);
    expect(created['Portfolio ID']).toBe('P01');
  });
});

describe('abuse limits', () => {
  it('hides storage and AI health from anonymous visitors', async () => {
    const anon = await call(auth);
    expect(anon.data.demoAccounts.length).toBeGreaterThan(0);
    expect(anon.data).not.toHaveProperty('storage');
    expect(anon.data).not.toHaveProperty('ai');
    const internal = await call(auth, { cookie: admin });
    expect(internal.data).toHaveProperty('storage');
  });

  it('locks out repeated wrong passwords for one account', async () => {
    let last;
    for (let i = 0; i < 11; i++) last = await call(auth, { method: 'POST', body: { email: 'partner.c@glilot.demo', password: 'wrong' }, ip: '10.0.0.9' });
    expect(last.status).toBe(429);
  });

  it('stops a founder from spamming requests', async () => {
    const founder2 = await signIn('founder@codebeacon.demo', '10.0.0.10');
    const statuses = [];
    for (let i = 0; i < 6; i++) {
      const r = await call(founderApi, { method: 'POST', cookie: founder2, body: { action: 'submitRequest', details: `Spam request number ${i} with enough text.` } });
      statuses.push(r.status);
    }
    expect(statuses.slice(0, 5).every((s) => s === 200)).toBe(true);
    expect(statuses[5]).toBe(429);
  });
});

describe('founder clarification loop', () => {
  it('founder answers a "Needs clarification" request and it goes back to review', async () => {
    await call(stateApi, { method: 'POST', cookie: partnerA, body: { action: 'updateRequest', requestId: 'R01', patch: { Status: 'Needs clarification' } } });
    const r = await call(founderApi, { method: 'POST', cookie: founder, body: { action: 'addDetail', requestId: 'R01', text: 'Mid-size banks, CISO or Head of IAM, January.' } });
    expect(r.status).toBe(200);
    const st = await call(stateApi, { cookie: admin });
    const req = st.data.state.portfolioRequests.find((x) => x['Request ID'] === 'R01');
    expect(req.Status).toBe('In review');
    expect(req.Details).toMatch(/Founder update .*Mid-size banks/);
  });
  it('founder cannot add detail to another company or to a request that does not need it', async () => {
    await call(stateApi, { method: 'POST', cookie: partnerA, body: { action: 'updateRequest', requestId: 'R03', patch: { Status: 'Needs clarification' } } });
    expect((await call(founderApi, { method: 'POST', cookie: founder, body: { action: 'addDetail', requestId: 'R03', text: 'Trying to edit someone else' } })).status).toBe(404);
    expect((await call(founderApi, { method: 'POST', cookie: founder, body: { action: 'addDetail', requestId: 'R04', text: 'Not asked for anything' } })).status).toBe(409);
  });
});
