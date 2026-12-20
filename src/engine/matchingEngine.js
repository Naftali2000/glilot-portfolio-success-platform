// Hybrid guardrail & scoring engine.
//
// Layer 1 (this file): deterministic guardrails. They read only structured
// signals (see signals.js): contact status, hold dates, topics of interest,
// incumbent locks, budget, role changes, plus the engagement history.
// They never look for specific sentences, and every rule is evaluated against
// an "as of" date, so holds expire on their own.
// Layer 2 (api/_lib/ai.js): the AI reads notes into those signals and drafts
// outreach. It can never override a block raised here.

import {
  TOPIC_KEYS,
  requestTopics,
  topicsIn,
  noteHash,
  extractSignalsHeuristic,
  normalizeSignals,
  buildExecutiveProfile
} from './signals.js';

export const STALE_PENDING_DAYS = 30;

export function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

// The date the whole engine reasons from. Defaults to today.
export function makeContext(state, asOf) {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(asOf || '') ? asOf : todayISO();
  const cache = state.noteSignals || {};
  const memo = new Map();
  const signalsFor = (note) => {
    const key = noteHash(note);
    if (memo.has(key)) return memo.get(key);
    const cached = cache[key];
    const sig = cached ? normalizeSignals(cached, cached.source || 'ai') : extractSignalsHeuristic(note);
    memo.set(key, sig);
    return sig;
  };
  return { asOf: date, signalsFor };
}

const STOPWORDS = new Set([
  'the','and','for','with','that','this','from','have','are','was','were','not','but','has','had',
  'they','their','our','who','want','wants','need','needs','find','meet','seek','looking','get',
  'two','three','one','teams','team','leaders','leader','existing','new','other','after','before',
  'more','less','than','into','over','about','using','current','still','only','also','will','would',
  'could','should','may','can','all','any','some','very','too','just','now','how','what','when',
  'where','which','while','during','across','alongside','within','between','without','through',
  'enterprise','organizations','companies','company','tool','tools','tooling','platform','platforms',
  'solution','solutions','system','systems','process','processes','program','project','projects',
  'initiative','discussion','discussions','feedback','validate','validation','use','cases','case',
  'january','february','march','april','may','june','july','august','september','october','november','december',
  'q1','q2','q3','q4','2026','2027','year','month','cycle','budget','active','open','available','prefer',
  'security','data','cloud','internal','employee','employees','access','management'
]);


const CONCEPT_LABELS = {
  saas_offboarding: 'SaaS Access & Offboarding',
  cloud_runtime: 'Cloud Runtime Security',
  agent_runtime: 'AI Agent Runtime Governance',
  agent_eval: 'AI Agent Evaluation & Testing',
  insider_dlp: 'Insider Risk & DLP',
  data_discovery: 'Data Discovery & Classification',
  appsec_remediation: 'AppSec & Dev Remediation',
  vendor_jit: 'JIT Vendor / Privileged Access',
  k8s_finops: 'Kubernetes & Cloud FinOps',
  browser_ai_gov: 'Browser / Endpoint AI Governance',
  soc_triage: 'AI-Assisted SOC Triage',
  crypto_pqc: 'Cryptographic Inventory & PQC',
  agent_data_connectors: 'Governed Agent Data Connectors'
};

const INDUSTRY_MAP = {
  'financial services': ['bank', 'financial', 'payments', 'insurance'],
  healthcare: ['health', 'clinics', 'pharma'],
  retail: ['retail', 'commerce', 'foods'],
  media: ['media'],
  logistics: ['logistics', 'transport', 'airlines']
};

const ROLE_SIGNALS = {
  ciso: ['ciso', 'deputy ciso', 'vp security'],
  iam: ['iam', 'identity'],
  it_ops: ['it operations', 'cio', 'infrastructure'],
  cloud_sec: ['cloud security', 'security architecture'],
  ai_eng: ['ai engineering', 'ai & automation', 'ai platform'],
  appsec: ['appsec', 'product security', 'vp engineering'],
  data_sec: ['data security', 'data platforms'],
  soc: ['security operations', 'soc'],
  risk: ['risk']
};



export function extractConcepts(text = '') {
  return new Set(requestTopics(text));
}

export function formatConcept(key) {
  return CONCEPT_LABELS[key] || key;
}

export function daysBetween(dateStr, asOf = todayISO()) {
  const a = new Date(`${dateStr}T00:00:00Z`);
  const b = new Date(`${asOf}T00:00:00Z`);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return 0;
  return Math.floor((b - a) / 86400000);
}

const MONTH_NAMES = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

// Months (1-12) a request's "Desired Timing" covers. Empty = flexible.
function desiredMonths(timing = '') {
  const low = timing.toLowerCase();
  const out = new Set();
  MONTH_NAMES.forEach((m, i) => {
    if (low.includes(m)) out.add(i + 1);
  });
  const q = low.match(/q([1-4])/);
  if (q) {
    const start = (Number(q[1]) - 1) * 3 + 1;
    [start, start + 1, start + 2].forEach((m) => out.add(m));
  }
  return out;
}

const COMMERCIAL_TYPES = ['Buyer introduction', 'Design partner'];

export function evaluateExecutiveForRequest(request, company, executive, allNotes, allEngagements, obertQueue = [], ctx) {
  const { asOf, signalsFor } = ctx;
  const execNotes = allNotes
    .filter((n) => n['Executive ID'] === executive['Executive ID'])
    .sort((a, b) => String(a.Date).localeCompare(String(b.Date)));
  const execEngs = allEngagements
    .filter((e) => e['Executive ID'] === executive['Executive ID'])
    .sort((a, b) => String(a.Date).localeCompare(String(b.Date)));

  const profile = buildExecutiveProfile(execNotes, signalsFor, asOf);
  const noteDate = (nid) => execNotes.find((n) => n['Note ID'] === nid)?.Date || '1970-01-01';
  const latestNoteObj = profile.latest || { 'Note ID': 'N/A', Date: executive['Last Interaction Date'], Notes: '' };
  const latestId = latestNoteObj['Note ID'];

  const reqType = request['Request Type'] || 'Buyer introduction';
  const isCommercial = COMMERCIAL_TYPES.includes(reqType);
  const reqConcepts = new Set([
    ...requestTopics(request.Details || ''),
    ...requestTopics(company['Product And Use Case'] || '')
  ]);
  const hits = (topics) => [...topics].filter((t) => reqConcepts.has(t));
  const labelList = (topics) => topics.map(formatConcept).join(', ');

  const guardrails = []; // { severity: 'BLOCK'|'CAUTION'|'INFO', code, label, reason, citation }
  const add = (severity, code, label, reason, citation) => guardrails.push({ severity, code, label, reason, citation });

  // 0. Simulated Obert queue: never export the same executive/company pair twice.
  const activeObert = obertQueue.find(
    (q) => q.executiveId === executive['Executive ID'] && q.portfolioId === request['Portfolio ID'] && !['Canceled', 'Rejected'].includes(q.status)
  );
  if (activeObert) {
    add('BLOCK', 'OBERT_EXPORTED', `Obert: ${activeObert.status}`,
      `Already in the Obert workflow (${activeObert.idempotencyKey}) with status "${activeObert.status}". Duplicate prevented.`, activeObert.id);
  }

  // 1. Contact status from the latest note.
  if (profile.contactStatus !== 'open' && profile.contactExpired) {
    add('INFO', 'HOLD_EXPIRED', 'Hold expired',
      `The restriction in ${profile.contactNote} ran until ${profile.contactHold}. Reconfirm with the owner before outreach.`, profile.contactNote);
  } else if (profile.contactStatus === 'do_not_contact') {
    add('BLOCK', 'HARD_DNC', 'Do not contact', 'The executive asked not to be contacted until they reach out.', profile.contactNote);
  } else if (profile.contactStatus === 'no_commercial') {
    add(isCommercial ? 'BLOCK' : 'CAUTION', isCommercial ? 'NON_COMMERCIAL_ONLY' : 'NON_COMMERCIAL_PREF',
      isCommercial ? 'No commercial pitches' : 'Non-commercial only',
      isCommercial ? 'The executive asked for no product pitches or offers right now.' : 'Keep it a peer or advisory conversation; no product pitch.',
      profile.contactNote);
  } else if (profile.contactStatus === 'educational_only') {
    add(isCommercial ? 'BLOCK' : 'CAUTION', isCommercial ? 'NO_BUDGET_EDU_ONLY' : 'EDU_ONLY_SCOPE',
      isCommercial ? 'Educational only' : 'Educational only',
      'The executive asked for educational resources only, not commercial outreach.', profile.contactNote);
  }

  // 2. Holds: dated "not before" windows, either for everything or for specific topics.
  for (const h of profile.activeHolds) {
    const until = h.until ? ` until ${h.until}` : '';
    if (!h.topics.length) {
      if (profile.contactStatus === 'open' || profile.contactExpired) {
        add(isCommercial ? 'BLOCK' : 'CAUTION', 'TIMING_HOLD', `On hold${until}`,
          `The executive asked us not to approach them${until}.`, h.note);
      }
    } else {
      const overlap = hits(h.topics);
      if (overlap.length) {
        const sev = h.kind === 'lock' && !isCommercial ? 'CAUTION' : 'BLOCK';
        add(sev, 'TOPIC_HOLD', `${labelList(overlap)} on hold${until}`,
          `No ${labelList(overlap)} outreach${until} (asked in ${h.note}).`, h.note);
      }
    }
  }
  for (const h of profile.expiredHolds) {
    if (!h.topics.length || hits(h.topics).length) {
      add('INFO', 'HOLD_EXPIRED', `Hold ended ${h.until}`, `The hold from ${h.note} ended on ${h.until}; this executive is eligible again.`, h.note);
    }
  }

  // 3. Incumbent locks (renewed, chose incumbent, piloting another vendor).
  const locked = hits(profile.activeLocks.keys());
  if (locked.length) {
    const lock = profile.activeLocks.get(locked[0]);
    add(isCommercial ? 'BLOCK' : 'CAUTION', isCommercial ? 'INCUMBENT_LOCKED' : 'INCUMBENT_EDU_OK',
      isCommercial ? 'Incumbent in place' : 'Incumbent, advice only',
      `Committed to an existing vendor for ${labelList(locked)}${lock.until ? ` until about ${lock.until}` : ''}.`, lock.note);
  }

  // 4. Explicit disinterest / wrong owner / already covered.
  const notWanted = hits(profile.notInterested.keys()).filter((t) => !profile.interest.has(t));
  // For advice and validation requests, people who already bought in the space are still relevant.
  const wanted = Array.from(new Set([...hits(profile.interest.keys()), ...(isCommercial ? [] : locked)]));
  if (notWanted.length && !wanted.length) {
    const note = profile.notInterested.get(notWanted[0]);
    add('BLOCK', 'NOT_A_FIT_TOPIC', 'Not a fit',
      `${note} says ${labelList(notWanted)} is not what they need (covered, canceled, or owned by another team).`, note);
  }

  // 5. Role change: prior-employer context no longer applies.
  if (profile.roleChangeNote && profile.roleChangeNote === latestId) {
    add(isCommercial ? 'BLOCK' : 'CAUTION', 'RECENT_ROLE_CHANGE', 'New role',
      'Recently changed employer; older notes describe the previous company and no current need is confirmed.', latestId);
  }

  // 6. Engagement history with this portfolio company.
  const samePortEngs = execEngs.filter((e) => e['Portfolio ID'] === request['Portfolio ID']);
  let reopenedOverride = false;
  for (const e of samePortEngs) {
    const id = e['Engagement ID'];
    const age = daysBetween(e.Date, asOf);
    const newerNotes = profile.activeNotes.filter((n) => String(n.Date) > String(e.Date));
    const newerInterest = newerNotes.filter((n) => {
      const sig = signalsFor(n);
      return sig.interestTopics.some((t) => reqConcepts.has(t)) && (sig.reopened || sig.budget === 'approved');
    });

    if (e.Status === 'Pending') {
      if (age > STALE_PENDING_DAYS) {
        add('BLOCK', 'STALE_PENDING', `Chase pending intro (${age} days)`,
          `${id} has been pending for ${age} days with no answer. Chase it instead of starting a new intro.`, id);
      } else {
        add('BLOCK', 'ACTIVE_PENDING_INTRO', 'In flight (pending)', `${id} is already pending (${e.Notes}). Do not duplicate.`, id);
      }
    } else if (e.Status === 'Meeting accepted' || e.Status === 'Meeting Booked') {
      add('BLOCK', 'MEETING_ALREADY_BOOKED', 'Meeting booked', `${id}: meeting already agreed (${e.Notes}). Avoid a duplicate intro.`, id);
    } else if (e.Status === 'Exported' || e.Status === 'Sent' || e.Status === 'Replied') {
      add('BLOCK', 'ACTIVE_PENDING_INTRO', `In flight (${e.Status})`, `${id} is already in progress via Obert.`, id);
    } else if (e.Status === 'Introduced') {
      if (newerInterest.length) {
        add('CAUTION', 'PRIOR_INTRO', 'Introduced before', `Introduced on ${e.Date} (${e.Notes}); newer note ${newerInterest.at(-1)['Note ID']} shows fresh interest.`, id);
      } else {
        add('BLOCK', 'PRIOR_INTRO_CLOSED', 'Already introduced', `Already introduced on ${e.Date}: ${e.Notes}`, id);
      }
    } else if (e.Status === 'Declined') {
      if (newerInterest.length) {
        reopenedOverride = true;
        const n = newerInterest.at(-1);
        add('INFO', 'TEMPORAL_REOPENED', 'Re-opened', `Declined on ${e.Date} (${id}), but ${n['Note ID']} (${n.Date}) re-opens the topic.`, n['Note ID']);
      } else if (profile.expiredHolds.some((h) => Math.abs(daysBetween(noteDate(h.note), e.Date)) <= 30)) {
        const h = profile.expiredHolds.find((x) => Math.abs(daysBetween(noteDate(x.note), e.Date)) <= 30);
        add('CAUTION', 'DECLINE_WINDOW_PASSED', 'Timing decline has passed',
          `Declined on ${e.Date} for timing reasons (${e.Notes}); that window ended ${h.until}. Re-approach carefully.`, id);
      } else if (!isCommercial) {
        add('CAUTION', 'PRIOR_DECLINE_ADVICE', 'Declined to buy', `Declined ${company.Name} on ${e.Date} (${e.Notes}). An advisory conversation only.`, id);
      } else {
        add('BLOCK', 'PRIOR_DECLINE', 'Declined', `Declined ${company.Name} on ${e.Date}: ${e.Notes}`, id);
      }
    } else if (e.Status === 'Not sent') {
      add('INFO', 'EXISTING_DRAFT_READY', 'Draft waiting for approval', `Unsent draft ${id} (${e.Date}) is waiting for approval: ${e.Notes}`, id);
    }
  }

  // 7. Budget (buyer introductions only).
  if (reqType === 'Buyer introduction' && ['none', 'frozen'].includes(profile.budget) && !reopenedOverride) {
    add('CAUTION', 'NO_ACTIVE_BUDGET', profile.budget === 'frozen' ? 'Budget frozen' : 'No active budget',
      'Interest exists, but there is no approved budget or purchasing timeline yet.', profile.budgetNote);
  }

  // 8. Scoring.
  let score = 0;
  const reasons = [];
  const citations = new Set();
  const latestInterest = wanted.filter((t) => (profile.interest.get(t) || profile.activeLocks.get(t)?.note) === latestId);
  if (latestInterest.length) {
    score += 50;
    reasons.push(`Latest note (${latestId}) is about ${labelList(latestInterest)}`);
    citations.add(latestId);
  } else if (wanted.length) {
    score += 38;
    const nid = profile.interest.get(wanted[0]) || profile.activeLocks.get(wanted[0])?.note;
    reasons.push(`Meeting history (${nid}) shows interest in ${labelList(wanted)}`);
    citations.add(nid);
  }

  const reqTokens = Array.from(new Set(((request.Details || '').toLowerCase().match(/[a-z0-9/-]+/g) || []).filter((w) => w.length > 3 && !STOPWORDS.has(w))));
  const activeTextLow = profile.activeNotes.map((n) => n.Notes).join(' ').toLowerCase();
  const matchedKw = reqTokens.filter((w) => activeTextLow.includes(w));
  const kwScore = wanted.length ? Math.min(18, matchedKw.length * 6) : 0;
  score += kwScore;
  if (matchedKw.length && wanted.length) reasons.push(`Specific overlap: ${matchedKw.slice(0, 5).join(', ')}`);

  const execRoleLow = (executive.Role || '').toLowerCase();
  const targetText = `${request.Details || ''} ${company['Target Buyer'] || ''}`.toLowerCase();
  const roleHit = Object.values(ROLE_SIGNALS).some((terms) => terms.some((t) => targetText.includes(t)) && terms.some((t) => execRoleLow.includes(t)));
  if (roleHit) {
    score += wanted.length ? 15 : 8;
    if (wanted.length) reasons.push(`Target buyer match (${executive.Role})`);
  }

  const execCompLow = (executive.Company || '').toLowerCase();
  for (const [ind, words] of Object.entries(INDUSTRY_MAP)) {
    if ((request.Details || '').toLowerCase().includes(ind) && words.some((w) => execCompLow.includes(w))) {
      score += wanted.length ? 12 : 4;
      if (wanted.length) reasons.push(`Preferred sector (${executive.Company})`);
    }
  }

  if (wanted.length) {
    const months = desiredMonths(request['Desired Timing']);
    const fu = profile.followUpBy;
    if (fu) {
      const fuMonth = Number(fu.slice(5, 7));
      const overdue = fu.slice(0, 7) < asOf.slice(0, 7);
      if (months.has(fuMonth) || (overdue && months.size === 0) || overdue) {
        score += 10;
        reasons.push(overdue ? `Asked us to follow up by ${fu} (${profile.followUpNote}); that is now due` : `Timing fits: asked for ${fu.slice(0, 7)} (${profile.followUpNote})`);
        citations.add(profile.followUpNote);
      }
    }
    if (profile.designPartnerNote && reqType === 'Design partner') {
      score += 10;
      reasons.push(`Open to a design-partner discussion (${profile.designPartnerNote})`);
      citations.add(profile.designPartnerNote);
    }
    if (profile.budget === 'approved') {
      score += 6;
      reasons.push(`Budget or procurement approved (${profile.budgetNote})`);
    }
    if (executive.Tier === 'VIP') score += 5;
    if (reopenedOverride) {
      score += 8;
      reasons.push('Re-opened after an earlier decline');
    }
  }

  guardrails.forEach((g) => {
    if (g.citation && g.citation !== 'N/A') citations.add(g.citation);
  });

  score = Math.min(99, score);
  const hasBlock = guardrails.some((g) => g.severity === 'BLOCK');
  const hasCaution = guardrails.some((g) => g.severity === 'CAUTION');
  const eligibilityStatus = hasBlock ? 'BLOCKED' : hasCaution ? 'CAUTION' : 'ELIGIBLE';

  return {
    executive,
    execNotes,
    samePortEngs,
    score,
    eligibilityStatus,
    guardrails,
    reasons,
    citations: Array.from(citations).filter(Boolean),
    overlapConcepts: wanted.map(formatConcept),
    latestNote: latestNoteObj,
    signalSource: profile.latestSignals?.source || 'heuristic'
  };
}

const RELEVANT_BLOCKS = [
  'ACTIVE_PENDING_INTRO', 'STALE_PENDING', 'MEETING_ALREADY_BOOKED', 'PRIOR_DECLINE', 'PRIOR_INTRO_CLOSED',
  'NOT_A_FIT_TOPIC', 'INCUMBENT_LOCKED', 'TOPIC_HOLD', 'OBERT_EXPORTED', 'HARD_DNC', 'NON_COMMERCIAL_ONLY'
];

export function matchRequestAgainstNetwork(request, state, ctx = makeContext(state)) {
  const company = state.portfolioCompanies.find((p) => p['Portfolio ID'] === request['Portfolio ID']) || {
    'Portfolio ID': request['Portfolio ID'], Name: request['Portfolio ID'], 'Product And Use Case': '', 'Target Buyer': ''
  };
  const reqConcepts = new Set([...requestTopics(request.Details || ''), ...requestTopics(company['Product And Use Case'] || '')]);

  const evaluations = state.executives.map((exec) =>
    evaluateExecutiveForRequest(request, company, exec, state.meetingNotes, state.engagements, state.obertQueue || [], ctx)
  );

  const eligible = evaluations
    .filter((e) => e.eligibilityStatus !== 'BLOCKED' && e.score >= 45)
    .sort((a, b) => b.score - a.score);

  // A blocked executive is worth showing when the block is about this request's topic
  // or this company, not merely because they are blocked in general.
  const blockedRelevant = evaluations
    .filter((e) => e.eligibilityStatus === 'BLOCKED')
    .filter((e) => e.score >= 30 || e.samePortEngs.length > 0 || e.guardrails.some((g) => ['NOT_A_FIT_TOPIC', 'TOPIC_HOLD', 'INCUMBENT_LOCKED', 'OBERT_EXPORTED'].includes(g.code))
      || (e.guardrails.some((g) => RELEVANT_BLOCKS.includes(g.code)) && topicsIn(e.execNotes.map((n) => n.Notes).join(' ')).some((t) => reqConcepts.has(t))))
    .sort((a, b) => b.score - a.score);

  const recommendedOwner = request.Owner && request.Owner !== 'Unassigned'
    ? request.Owner
    : eligible[0]?.executive['Relationship Owner'] || blockedRelevant[0]?.executive['Relationship Owner'] || 'Partner A';

  const inFlightCount = evaluations.filter((e) =>
    e.guardrails.some((g) => ['ACTIVE_PENDING_INTRO', 'STALE_PENDING', 'MEETING_ALREADY_BOOKED', 'OBERT_EXPORTED'].includes(g.code))
  ).length;

  return { request, company, eligible, blockedRelevant, allEvaluations: evaluations, recommendedOwner, inFlightCount, asOf: ctx.asOf };
}

export function projectFounderView(state, portfolioId, ctx = makeContext(state)) {
  const company = state.portfolioCompanies.find((p) => p['Portfolio ID'] === portfolioId);
  const myRequests = state.portfolioRequests.filter((r) => r['Portfolio ID'] === portfolioId);

  const projectedRequests = myRequests.map((req) => {
    const matchSummary = matchRequestAgainstNetwork(req, state, ctx);
    // Obert items that already wrote an engagement row are counted through that row.
    const myObertItems = (state.obertQueue || []).filter(
      (q) => q.portfolioId === portfolioId && (q.requestId === req['Request ID'] || !q.requestId) && !q.engagementId
    );
    // Engagement rows carry no request ID, so count only the rows this request's
    // own approved intros wrote. Otherwise one booked meeting (or an older intro
    // from the spreadsheet) shows up on every request the company has.
    const linkedEngIds = new Set(
      (state.obertQueue || [])
        .filter((q) => q.portfolioId === portfolioId && q.requestId === req['Request ID'] && q.engagementId)
        .map((q) => q.engagementId)
    );
    const myEngs = state.engagements.filter((e) => e['Portfolio ID'] === portfolioId && linkedEngIds.has(e['Engagement ID']));

    const meetingsBooked =
      myEngs.filter((e) => e.Status === 'Meeting accepted').length +
      myObertItems.filter((q) => q.status === 'Meeting Booked').length;

    const pendingConsent =
      myEngs.filter((e) => ['Pending', 'Exported', 'Sent', 'Replied'].includes(e.Status)).length +
      myObertItems.filter((q) => ['Queued', 'Sent', 'Replied'].includes(q.status)).length;

    // Only disclose executive identity to founder AFTER explicit Meeting Booked / Consent confirmed!
    const confirmedIntros = [
      ...myEngs
        .filter((e) => e.Status === 'Meeting accepted')
        .map((e) => {
          const ex = state.executives.find((x) => x['Executive ID'] === e['Executive ID']);
          return {
            id: e['Engagement ID'],
            status: 'Meeting Confirmed',
            date: e.Date,
            displayTitle: ex ? `${ex.Name} — ${ex.Role}, ${ex.Company}` : 'Confirmed Enterprise Executive',
            note: 'Double opt-in confirmed. Coordinate scheduling with your Glilot Value Creation lead.'
          };
        }),
      ...myObertItems
        .filter((q) => q.status === 'Meeting Booked')
        .map((q) => ({
          id: q.id,
          status: 'Meeting Confirmed',
          date: q.updatedAt.slice(0, 10),
          displayTitle: `${q.executiveName} — ${q.executiveRole}, ${q.executiveCompany}`,
          note: 'Approved & confirmed via Glilot Value Creation workflow.'
        }))
    ];

    // Anonymized pipeline summary (zero PII!)
    const anonymizedCandidates = matchSummary.eligible.slice(0, 4).map((m, idx) => ({
      slot: `Candidate #${idx + 1}`,
      roleCategory: m.executive.Role,
      tier: m.executive.Tier,
      readiness: m.eligibilityStatus === 'ELIGIBLE' ? 'High Fit' : 'Timing / Scope Review',
      matchBand: m.score >= 85 ? 'Top Match' : m.score >= 65 ? 'Strong Fit' : 'Potential Fit'
    }));

    let founderStage = req.Status;
    if (meetingsBooked > 0 && req.Status === 'New') founderStage = 'Intros Scheduled';
    else if ((state.obertQueue || []).some((q) => q.requestId === req['Request ID'] && ['Queued', 'Sent', 'Replied'].includes(q.status))) founderStage = 'Outreach In Progress';

    return {
      requestId: req['Request ID'],
      submittedDate: req['Submitted Date'],
      requestType: req['Request Type'],
      details: req.Details,
      desiredTiming: req['Desired Timing'],
      glilotStatus: req.Status,
      founderStage,
      assignedLead: req.Owner === 'Unassigned' ? 'Assigning Value Creation Lead' : `Glilot ${req.Owner}`,
      vettedOpportunityCount: matchSummary.eligible.length,
      pendingConsentCount: pendingConsent,
      meetingsBookedCount: meetingsBooked,
      anonymizedCandidates,
      confirmedIntros
    };
  });

  return {
    company,
    requests: projectedRequests,
    rbacPolicy: {
      visibleToFounder: [
        'Own portfolio company requests & stage timeline',
        'Anonymized vetted opportunity counts & buyer persona bands',
        'Named executive details ONLY after explicit double opt-in / meeting confirmation'
      ],
      redactedFromFounder: [
        'Raw Affinity executive directory & contact PII',
        'Internal partner meeting notes & DNC / reorg flags',
        'Other Glilot portfolio companies\' requests & engagement histories',
        'Internal Obert drafts prior to partner approval'
      ]
    }
  };
}

// Deterministic Fallback Outreach & Analysis (works 100% offline / zero-cost if Gemini rate-limited or unconfigured)
export function buildDeterministicDraft(request, company, evalItem, tone = 'Warm & Executive') {
  const { executive, latestNote, citations, guardrails } = evalItem;
  const firstName = executive.Name.split(' ')[0];
  const isNonCommercial = guardrails.some((g) => ['EDU_ONLY_SCOPE', 'NON_COMMERCIAL_PREF', 'INCUMBENT_EDU_OK'].includes(g.code)) || request['Request Type'] === 'Strategic advice' || request['Request Type'] === 'Market validation';
  const timingRef = request['Desired Timing'] && request['Desired Timing'] !== 'Flexible' ? ` in ${request['Desired Timing']}` : '';

  const subject = isNonCommercial
    ? `Quick peer/founder exchange on ${company.Name}?`
    : `${company.Name} <> ${executive.Company} (${request['Request Type']})`;

  const opener =
    tone === 'Concise & Direct'
      ? `Hi ${firstName}, hoping all is well at ${executive.Company}.`
      : `Hi ${firstName}, great catching up recently — I kept our last conversation in mind as we looked ahead${timingRef}.`;

  const contextBridge = latestNote?.Notes
    ? `Given what you shared (${latestNote.Notes.replace(/\.$/, '')}), I immediately thought of ${company.Name}.`
    : `Given your focus as ${executive.Role} at ${executive.Company}, I thought of ${company.Name}.`;

  const askLine = isNonCommercial
    ? `No sales pitch at all — their founders are looking for candid ${request['Request Type'].toLowerCase()} from leaders with your perspective on ${company['Product And Use Case'].toLowerCase().replace(/\.$/, '')}.`
    : `They focus on ${company['Product And Use Case'].toLowerCase().replace(/\.$/, '')}, and this could be a strong fit for a lightweight ${request['Request Type'].toLowerCase()}${timingRef}.`;

  const body = `${opener}\n\n${contextBridge} ${askLine}\n\nWould you be open to a brief 20-minute double-opt-in intro${timingRef}? Totally fine to pass or defer if timing isn't right.\n\nBest,\n${executive['Relationship Owner']}\nGlilot Capital Partners`;

  const preMeetingBrief = [
    `Latest context (${latestNote?.['Note ID'] || 'Note'}, ${latestNote?.Date || ''}): ${latestNote?.Notes || 'Review Affinity notes.'}`,
    `Relationship owner: ${executive['Relationship Owner']} | Tier: ${executive.Tier} | Request goal: ${request['Request Type']} (${request['Desired Timing']}).`,
    guardrails.length > 0
      ? `Watchout / Constraint: ${guardrails.map((g) => `${g.label} — ${g.reason}`).join(' ')}`
      : `Clean guardrail check: No active conflicts, DNC holds, or duplicate intros detected for ${company.Name}.`
  ];

  return {
    subject,
    body,
    preMeetingBrief,
    citationsUsed: citations.length > 0 ? citations : [latestNote?.['Note ID']].filter(Boolean)
  };
}

export function buildDeterministicIntakeReview(company, requestType, desiredTiming, details) {
  const low = (details || '').toLowerCase();
  const strengths = [];
  const suggestions = [];
  let score = 55;

  if ((details || '').trim().length >= 45) {
    score += 15;
    strengths.push('Provides clear problem/context description');
  } else {
    suggestions.push('Add 1–2 specific pain points or technical requirements so Glilot can filter exact executive matches.');
  }

  if (/ciso|cio|iam|appsec|soc|finops|vp|director|head of|engineer|it operations/.test(low)) {
    score += 12;
    strengths.push('Specifies target executive buyer persona');
  } else {
    suggestions.push(`Specify target buyer title (e.g., ${company?.['Target Buyer'] || 'CISO, VP Security, or IAM Lead'}).`);
  }

  if (/financial|bank|health|retail|enterprise|entra|kubernetes|aws|siem|dlp|ci\/cd|incumbent/.test(low)) {
    score += 10;
    strengths.push('Includes helpful environment, vertical, or stack qualifiers');
  } else {
    suggestions.push('Mention key stack constraints (e.g., alongside incumbent tools vs replacement) or preferred vertical.');
  }

  if (desiredTiming && desiredTiming !== 'Flexible') {
    score += 8;
    strengths.push(`Target window set (${desiredTiming})`);
  }

  const finalScore = Math.min(98, score);
  return {
    clarityScore: finalScore,
    verdict: finalScore >= 80 ? 'Ready to send' : 'Could be clearer',
    strengths: strengths.length ? strengths : ['Request type selected'],
    suggestions: suggestions.length ? suggestions : ['Clear enough to send. The Glilot team can start matching it.'],
    improvedDraft:
      suggestions.length === 0
        ? details
        : `Seeking 2–3 ${company?.['Target Buyer']?.split(',')[0] || 'enterprise security'} leaders for ${requestType.toLowerCase()} (${desiredTiming}): ${details.trim().replace(/\.$/, '')}, prioritizing teams working alongside existing infrastructure.`
  };
}

// Network-Wide Executive Intelligence (Bonus Value Creation Signals!)
// Network-wide signals for the partners (overdue promises, holds, unmet demand).
export function computeNetworkInsights(state, ctx = makeContext(state)) {
  const { asOf, signalsFor } = ctx;
  const thisMonth = asOf.slice(0, 7);
  const covered = new Set(state.portfolioCompanies.flatMap((c) => requestTopics(c['Product And Use Case'] || '')));
  const overdueFollowups = [];
  const decemberCatchups = []; // "due now": follow-ups requested for the current month
  const upcoming = [];
  const dncHolds = [];
  const unmetSignals = [];
  const staleIntros = [];
  const draftsAwaitingApproval = [];

  for (const exec of state.executives) {
    const notes = state.meetingNotes.filter((n) => n['Executive ID'] === exec['Executive ID']);
    if (!notes.length) continue;
    const p = buildExecutiveProfile(notes, signalsFor, asOf);
    const latest = p.latest;
    const daysSince = daysBetween(exec['Last Interaction Date'], asOf);
    const blocked = p.contactStatus === 'do_not_contact';
    const touchedSince = p.followUpBy && exec['Last Interaction Date'] >= p.followUpBy;

    if (p.followUpBy && !blocked && !touchedSince) {
      const fuMonth = p.followUpBy.slice(0, 7);
      const item = { executive: exec, latestNote: latest, daysSince, followUpBy: p.followUpBy, sourceNote: p.followUpNote };
      if (fuMonth < thisMonth) overdueFollowups.push({ ...item, urgency: 'Overdue' });
      else if (fuMonth === thisMonth) decemberCatchups.push({ ...item, urgency: 'Due this month' });
      else if (daysBetween(asOf, p.followUpBy) <= 45) upcoming.push({ ...item, urgency: 'Prepare now' });
    }

    if (p.contactStatus !== 'open' && !p.contactExpired) {
      dncHolds.push({ executive: exec, latestNote: latest, daysSince, reason: p.contactStatus, until: p.contactHold });
    } else if (p.activeHolds.some((h) => h.until)) {
      const h = p.activeHolds.find((x) => x.until);
      dncHolds.push({ executive: exec, latestNote: latest, daysSince, reason: h.topics.length ? `hold on ${h.topics.map(formatConcept).join(', ')}` : 'hold', until: h.until });
    }

    const gap = [...p.interest.keys()].filter((t) => !covered.has(t) && p.interest.get(t) === latest['Note ID']);
    if (gap.length) {
      unmetSignals.push({
        executive: exec,
        latestNote: latest,
        signalTitle: gap.map(formatConcept).join(', '),
        whyItMatters: `${exec.Name} has a current need (${latest['Note ID']}) that no Glilot portfolio company covers. A sourcing signal for the investment team.`
      });
    }
  }

  for (const e of state.engagements) {
    const exec = state.executives.find((x) => x['Executive ID'] === e['Executive ID']);
    if (!exec) continue;
    const company = state.portfolioCompanies.find((c) => c['Portfolio ID'] === e['Portfolio ID']);
    const age = daysBetween(e.Date, asOf);
    if (e.Status === 'Pending' && age > STALE_PENDING_DAYS) staleIntros.push({ engagement: e, executive: exec, company, age });
    if (e.Status === 'Not sent') draftsAwaitingApproval.push({ engagement: e, executive: exec, company, age });
  }

  return { asOf, overdueFollowups, decemberCatchups, upcoming, dncHolds, unmetSignals, staleIntros, draftsAwaitingApproval };
}

export function buildObertPayload(request, company, evalItem, draft) {
  const idempotencyKey = `obert_${request['Portfolio ID']}_${evalItem.executive['Executive ID']}_${request['Request ID']}`;
  return {
    id: `OB-${Date.now().toString().slice(-5)}`,
    idempotencyKey,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    status: 'Queued', // Queued -> Sent -> Replied -> Meeting Booked | Declined
    requestId: request['Request ID'],
    portfolioId: request['Portfolio ID'],
    portfolioName: company.Name,
    executiveId: evalItem.executive['Executive ID'],
    executiveName: evalItem.executive.Name,
    executiveRole: evalItem.executive.Role,
    executiveCompany: evalItem.executive.Company,
    relationshipOwner: evalItem.executive['Relationship Owner'],
    requestType: request['Request Type'],
    subject: draft.subject,
    body: draft.body,
    citations: draft.citationsUsed || evalItem.citations,
    webhookPayload: {
      event: 'glilot.outreach.approved',
      idempotency_key: idempotencyKey,
      source_system: 'glilot_portfolio_success_platform',
      crm_reference: {
        affinity_owner: evalItem.executive['Relationship Owner'],
        executive_id: evalItem.executive['Executive ID'],
        tier: evalItem.executive.Tier
      },
      campaign: {
        portfolio_id: request['Portfolio ID'],
        request_id: request['Request ID'],
        request_type: request['Request Type'],
        double_opt_in_required: true,
        guardrails_verified: true,
        evidence_citations: draft.citationsUsed || evalItem.citations
      },
      message: {
        subject: draft.subject,
        body_preview: draft.body.slice(0, 140) + (draft.body.length > 140 ? '...' : '')
      }
    }
  };
}
