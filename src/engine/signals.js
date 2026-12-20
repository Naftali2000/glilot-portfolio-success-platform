// Structured relationship signals extracted from each meeting note.
//
// The AI extractor (api/_lib/ai.js) reads every note once and returns this exact
// shape; results are cached by a hash of the note, so unchanged notes are never
// re-read. When no AI key is configured (or the call fails), the heuristic
// extractor below produces the same shape so the guardrails keep working.
//
// Guardrails in matchingEngine.js only ever read these fields. They never look
// for specific sentences, so a reworded note is handled the same way.

export const EXTRACTOR_VERSION = 'v1';

export const TOPIC_KEYS = [
  'saas_offboarding',
  'cloud_runtime',
  'agent_runtime',
  'agent_eval',
  'insider_dlp',
  'data_discovery',
  'appsec_remediation',
  'vendor_jit',
  'k8s_finops',
  'browser_ai_gov',
  'soc_triage',
  'crypto_pqc',
  'agent_data_connectors'
];

export const CONTACT_STATUSES = ['open', 'do_not_contact', 'no_commercial', 'educational_only'];
export const BUDGET_STATUSES = ['approved', 'none', 'frozen', 'unknown'];

export function emptySignals() {
  return {
    contactStatus: 'open',
    holdUntil: null,
    holdTopics: [],
    followUpBy: null,
    budget: 'unknown',
    interestTopics: [],
    notInterestedTopics: [],
    restrictedTopics: [],
    incumbentLockedTopics: [],
    lockCurrentTopics: false,
    roleChange: false,
    designPartnerOpen: false,
    reopened: false,
    summary: '',
    source: 'heuristic'
  };
}

// Sanitize anything (AI output included) into the schema. Unknown values are dropped,
// so a malformed AI answer can never widen what the guardrails allow.
export function normalizeSignals(raw, source = 'ai') {
  const s = emptySignals();
  if (!raw || typeof raw !== 'object') return { ...s, source };
  const topics = (arr) => (Array.isArray(arr) ? arr.filter((t) => TOPIC_KEYS.includes(t)) : []);
  const date = (d) => (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null);
  return {
    contactStatus: CONTACT_STATUSES.includes(raw.contactStatus) ? raw.contactStatus : 'open',
    holdUntil: date(raw.holdUntil),
    holdTopics: topics(raw.holdTopics),
    followUpBy: date(raw.followUpBy),
    budget: BUDGET_STATUSES.includes(raw.budget) ? raw.budget : 'unknown',
    interestTopics: topics(raw.interestTopics),
    notInterestedTopics: topics(raw.notInterestedTopics),
    restrictedTopics: topics(raw.restrictedTopics),
    incumbentLockedTopics: topics(raw.incumbentLockedTopics),
    lockCurrentTopics: raw.lockCurrentTopics === true,
    roleChange: raw.roleChange === true,
    designPartnerOpen: raw.designPartnerOpen === true,
    reopened: raw.reopened === true,
    summary: typeof raw.summary === 'string' ? raw.summary.slice(0, 240) : '',
    source
  };
}

// A topic-specific hold that covers most of the portfolio is not topic-specific:
// it is the model reading a broad word ("cloud tools", "security products") as
// every topic. Full no-contact requests are carried by contactStatus or an empty
// holdTopics list, never by listing every topic. So when an AI reading puts more
// than half of all topics under a hold or restriction, keep the rule-based
// reader's topics for that note instead.
const OVERBROAD = Math.ceil(TOPIC_KEYS.length / 2);
export function guardOverbroadTopics(aiSig, heuristicSig) {
  if (!aiSig || aiSig.source !== 'ai') return aiSig;
  const out = { ...aiSig };
  let changed = false;
  for (const field of ['holdTopics', 'restrictedTopics']) {
    if ((out[field] || []).length > OVERBROAD) {
      out[field] = heuristicSig?.[field] || [];
      changed = true;
    }
  }
  return changed ? { ...out, guarded: true } : aiSig;
}

// Stable cache key for a note's extraction.
export function noteHash(note) {
  const str = `${EXTRACTOR_VERSION}|${note['Executive ID']}|${note.Date}|${note.Notes}`;
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `n_${(h >>> 0).toString(16)}`;
}

// ---------------------------------------------------------------------------
// Topic vocabulary (shared by the heuristic extractor and request matching)
// ---------------------------------------------------------------------------

export const TOPIC_PHRASES = {
  saas_offboarding: [
    'offboarding', 'onboarding', 'saas permission', 'saas access', 'access governance',
    'access review', 'non-sso', 'entra', 'identity lifecycle', 'identity consolidation',
    'iam infrastructure', 'identity infrastructure', 'identity provider', 'separate saas accounts'
  ],
  cloud_runtime: [
    'runtime cloud', 'cloud runtime', 'container runtime', 'kubernetes runtime', 'runtime visibility',
    'runtime detection', 'runtime coverage', 'runtime security vendor', 'runtime threat',
    'cloud exposure', 'cloud alert', 'cloud monitoring', 'active exploitation', 'cloud security platform',
    'cloud project', 'cloud initiative', 'cloud demos', 'cloud tools', 'aws cluster'
  ],
  agent_runtime: [
    'agent runtime', 'agent action', 'control agent', 'agent deployment', 'deploy agents',
    'auditable polic', 'policy enforcement', 'runtime polic', 'internal agent', 'ai assistant',
    'runtime control', 'runtime monitoring', 'monitoring tooling'
  ],
  agent_eval: [
    'regression test', 'agent evaluation', 'agent testing', 'incident reproduction', 'model update',
    'unreliable output', 'evaluation infrastructure', 'evaluation and monitoring', 'reliability', 'tool-calling', 'evaluation process'
  ],
  insider_dlp: [
    'insider risk', 'insider-risk', 'data loss prevention', 'dlp', 'exfiltration',
    'behavioral signal', 'employee movement'
  ],
  data_discovery: [
    'data discovery', 'classification', 'data-flow', 'data flow', 'sensitive dataset', 'data mapping'
  ],
  appsec_remediation: [
    'appsec', 'vulnerabilit', 'remediation', 'scanner', 'scanning', 'ci/cd',
    'slowing releases', 'application security', 'security testing'
  ],
  vendor_jit: [
    'third-party access', 'third-party vendor', 'third-party remote', 'vendor access',
    'privileged access', 'just-in-time', 'standing admin', 'standing vendor', 'manual approval',
    'manual expiration', 'vendor identit', 'vendor risk'
  ],
  k8s_finops: [
    'finops', 'cloud cost', 'cost attribution', 'rightsizing', 'wasted spend', 'wasted resource',
    'optimization pilot', 'cost specialist'
  ],
  browser_ai_gov: [
    'browser', 'managed endpoint', 'endpoint ai', 'employee ai', 'ai chat', 'ai governance',
    'ai tools'
  ],
  soc_triage: [
    'soc ', 'soc,', 'triage', 'incident analysis', 'repetitive investigation', 'siem',
    'case management', 'analyst approval', 'containment'
  ],
  crypto_pqc: ['cryptograph', 'post-quantum', 'certificate', 'pqc'],
  agent_data_connectors: [
    'governed connector', 'context retrieval', 'inconsistent schema', 'agent data access',
    'datasets available to ai agents'
  ]
};

export function topicsIn(text = '') {
  const low = ` ${String(text).toLowerCase()} `;
  return TOPIC_KEYS.filter((k) => TOPIC_PHRASES[k].some((p) => low.includes(p)));
}

// ---------------------------------------------------------------------------
// Date helpers: resolve "in January", "after October", "until February" relative
// to the note's own date.
// ---------------------------------------------------------------------------

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

function iso(y, m, d) {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

// First day of the next occurrence of `monthIdx` (0-11) strictly after the note month,
// or the same month if the note is earlier in that month's year.
export function nextMonthStart(noteDate, monthIdx) {
  const [y, m] = noteDate.split('-').map(Number);
  const year = monthIdx + 1 > m ? y : y + 1;
  return iso(year, monthIdx + 1, 1);
}

function monthAfter(isoDate) {
  const [y, m] = isoDate.split('-').map(Number);
  return m === 12 ? iso(y + 1, 1, 1) : iso(y, m + 1, 1);
}

function findMonth(text, words) {
  for (const w of words) {
    const re = new RegExp(`${w}\\s+(?:the\\s+)?(?:early\\s+|mid-?|late\\s+)?(${MONTHS.join('|')})`, 'i');
    const hit = text.match(re);
    if (hit) return MONTHS.indexOf(hit[1].toLowerCase());
  }
  return -1;
}

function quarterStart(text, noteDate) {
  const hit = text.match(/\bq([1-4])\b/i);
  if (!hit) return null;
  return nextMonthStart(noteDate, (Number(hit[1]) - 1) * 3);
}

// ---------------------------------------------------------------------------
// Heuristic extractor (offline fallback). Works on cue families per clause, not on
// exact sentences, so it tolerates rewording. The AI extractor is the primary path.
// ---------------------------------------------------------------------------

const AFTER_CUES = /\b(?:not|rather than|instead of|no longer|already (?:has|have|owns?|uses?)|not another)\b\s+([^.;,]+)/gi;
// Mentions of tools someone already owns are context, not a need.
const NEUTRAL = /\b(?:existing|current|incumbent|their|complements?|alongside)\s+(?:existing\s+|their\s+|incumbent\s+)?(?:[a-z]+\s+)?(?:dlp|tools?|tooling|vendor|provider|platform|stack|identity tools|iam infrastructure)\b/gi;
const BEFORE_CUES = /([^.;,]+?)\s+(?:is |are )?(?:handled by|owned by|belongs? to)\s+(?:another|a different|the [a-z ]+?) team/gi;

function sentences(text) {
  return String(text)
    .split(/(?<=[.;!?])\s+/)
    .map((x) => x.trim())
    .filter(Boolean);
}

function negativeTopics(text) {
  const out = new Set();
  for (const m of text.matchAll(AFTER_CUES)) topicsIn(m[1]).forEach((t) => out.add(t));
  for (const m of text.matchAll(BEFORE_CUES)) topicsIn(m[1]).forEach((t) => out.add(t));
  return out;
}

function stripNegatives(text) {
  return text.replace(AFTER_CUES, ' ').replace(BEFORE_CUES, ' ').replace(NEUTRAL, ' ');
}

// Topics a request or product description is actually asking for (drops "not X").
export function requestTopics(text = '') {
  return topicsIn(stripNegatives(String(text)));
}

const MONTH_RE = MONTHS.join('|');

export function extractSignalsHeuristic(note) {
  const text = String(note.Notes || '');
  const low = text.toLowerCase();
  const date = note.Date || '2026-01-01';
  const s = emptySignals();
  s.summary = text.slice(0, 240);

  // --- Contact status -------------------------------------------------------
  if (/\b(?:do not|don't|not to|stop|no longer|never)\s+(?:contact|reach(?:ing)? out|email|call)|until (?:they|she|he) (?:reach|get) (?:out|back|in touch)|hold off (?:on )?(?:any )?(?:contact|reaching|outreach)|no (?:further )?contact|not be contacted/.test(low)) {
    s.contactStatus = 'do_not_contact';
  } else if (/\bno (?:new )?(?:product |vendor |sales )?(?:pitch|pitches|offers|vendor introductions)\b|not to send (?:new )?(?:product |vendor )?(?:pitch|pitches|offers|introductions|vendor introductions)|non-commercial|rather than (?:send|sending) offers|not (?:send|sending) (?:offers|pitches)/.test(low)) {
    s.contactStatus = 'no_commercial';
  } else if (/educational (?:resources|content|material)s? only|only (?:wants|open to|interested in) (?:educational|education|learning)/.test(low)) {
    s.contactStatus = 'educational_only';
  }

  // --- Topic-scoped bans ----------------------------------------------------
  const restricted = new Set();
  for (const m of low.matchAll(/(?:do not|don't|no|not to)\s+(?:pitch|pitching|send|sending)\s+([^.;]+)/g)) topicsIn(m[1]).forEach((t) => restricted.add(t));
  for (const m of low.matchAll(/no (?:additional |new |more )?([a-z \-]+?)\s+(?:demos|pitches|evaluations)/g)) topicsIn(m[1]).forEach((t) => restricted.add(t));
  s.restrictedTopics = Array.from(restricted);

  // --- Per-sentence topic polarity ------------------------------------------
  const interest = new Set();
  const negative = new Set();
  const locked = new Set();
  let lockWithoutTopic = false;
  for (const sentence of sentences(text)) {
    const sl = sentence.toLowerCase();
    const neg = negativeTopics(sentence);
    neg.forEach((t) => negative.add(t));
    const pos = topicsIn(stripNegatives(sentence)).filter((t) => !neg.has(t));

    if (/\b(?:canceled|cancelled|unfunded|deferred|shelved|dropped)\b/.test(sl)) {
      topicsIn(sentence).forEach((t) => negative.add(t));
      continue;
    }
    if (/renew(?:al)? completed|\brenewed\b|chose (?:an? )?(?:incumbent|existing)|incumbent extension|already piloting|platform purchase|not planning a replacement|no replacement plans|selected (?:a|an|another) (?:vendor|provider|incumbent)/.test(sl)) {
      const t = topicsIn(sentence);
      if (t.length) t.forEach((x) => locked.add(x));
      else lockWithoutTopic = true;
      continue;
    }
    pos.forEach((t) => interest.add(t));
  }
  restricted.forEach((t) => interest.delete(t));
  s.interestTopics = Array.from(interest).filter((t) => !negative.has(t) && !locked.has(t));
  s.notInterestedTopics = Array.from(negative).filter((t) => !s.interestTopics.includes(t));
  s.incumbentLockedTopics = Array.from(locked);
  s.lockCurrentTopics = lockWithoutTopic;

  // --- Holds (do not approach before a date) --------------------------------
  const holdMonth = findMonth(low, ['until', 'before', 'check back in', 'back in', 'not until']);
  if (holdMonth >= 0) s.holdUntil = nextMonthStart(date, holdMonth);
  if (!s.holdUntil && /until (?:the )?renewal|at renewal|next renewal/.test(low)) {
    const [y, m, d] = date.split('-').map(Number);
    s.holdUntil = iso(y + 1, m, d); // renewal date unknown: assume 12 months
  }
  if (!s.holdUntil && /this year|rest of the year|for the year/.test(low) && (s.contactStatus !== 'open' || restricted.size)) {
    s.holdUntil = `${Number(date.slice(0, 4)) + 1}-01-01`;
  }
  if (s.holdUntil) {
    const scoped = new Set([...s.restrictedTopics, ...s.incumbentLockedTopics]);
    s.holdTopics = Array.from(scoped);
  }
  if (s.contactStatus === 'open' && /until (?:new )?ownership is confirmed|reorgani[sz]ation (?:is )?(?:still )?underway/.test(low)) {
    s.contactStatus = 'no_commercial';
  }

  // --- Follow-up the executive asked for ------------------------------------
  let fu = -1;
  let after = false;
  const lead = low.match(new RegExp(`\\b(${MONTH_RE})\\s+(?:\\w+\\s+)?(?:follow-up|follow up|briefing|evaluation|benchmark|catch-up|check-in|discussion|meeting)`));
  if (lead) fu = MONTHS.indexOf(lead[1]);
  if (fu < 0) {
    const afterHit = low.match(new RegExp(`\\bafter\\s+(${MONTH_RE})`));
    if (afterHit) {
      fu = MONTHS.indexOf(afterHit[1]);
      after = true;
    }
  }
  if (fu < 0) fu = findMonth(low, ['reconnect in', 'follow up in', 'follow-up in', 'catch-up in', 'check-in in', 'check back in', 'available in', 'in']);
  if (fu >= 0) {
    const start = nextMonthStart(date, fu);
    s.followUpBy = after ? monthAfter(start) : start;
  } else if (/after (?:the )?year[- ]end|next year/.test(low)) {
    s.followUpBy = `${Number(date.slice(0, 4)) + 1}-01-01`;
  } else {
    const q = quarterStart(low, date);
    if (q) s.followUpBy = q;
  }
  if (s.holdUntil && s.followUpBy && s.followUpBy < s.holdUntil && !s.holdTopics.length) s.followUpBy = s.holdUntil;

  // --- Budget ---------------------------------------------------------------
  if (/budget (?:is |was )?approved|approved budget|procurement is open|open to evaluating|granted permission/.test(low)) s.budget = 'approved';
  else if (/frozen|spending freeze|freeze/.test(low)) s.budget = 'frozen';
  else if (/no budget|unfunded|no active project|canceled|cancelled|paused|deferred|not approved|no active purchasing|no current project/.test(low)) s.budget = 'none';

  s.roleChange = /recently joined|just joined|new role|changed (?:jobs|companies|employer)|started at|moved to a new|former employer/.test(low) && !/at former employer/.test(low);
  s.designPartnerOpen = /design[- ]partner/.test(low);
  s.reopened = /\bnow open\b|re-?open|audit (?:is |was )?completed?\b|reorgani[sz]ation (?:is )?complete|reached back out|resumed|unfrozen|budget (?:is |was )?approved/.test(low);
  if (s.contactStatus === 'do_not_contact' && /reached back out|now open|now actively/.test(low)) s.contactStatus = 'open';
  return s;
}

// ---------------------------------------------------------------------------
// Fold an executive's notes (oldest -> newest) into one current profile.
// Newer notes override older ones; restrictions persist until a later note lifts
// them or their hold date passes (relative to the "as of" date).
// ---------------------------------------------------------------------------

export function buildExecutiveProfile(notes, signalsFor, asOf) {
  const sorted = [...notes].sort((a, b) => String(a.Date).localeCompare(String(b.Date)));
  const p = {
    contactStatus: 'open',
    contactNote: null,
    contactExpired: false,
    holds: [], // { until, topics: [] (empty = everything), note }
    followUpBy: null,
    followUpNote: null,
    budget: 'unknown',
    budgetNote: null,
    interest: new Map(), // topic -> note id
    notInterested: new Map(),
    locks: new Map(), // topic -> { note, until }
    roleChangeNote: null,
    designPartnerNote: null,
    reopenedNote: null,
    latest: sorted[sorted.length - 1] || null,
    latestSignals: null,
    activeNotes: sorted
  };

  sorted.forEach((note, idx) => {
    const sig = signalsFor(note);
    const id = note['Note ID'];
    if (idx === sorted.length - 1) p.latestSignals = sig;

    if (sig.roleChange) {
      p.interest.clear();
      p.notInterested.clear();
      p.locks.clear();
      p.holds = [];
      p.roleChangeNote = id;
      p.activeNotes = sorted.slice(idx);
    }
    if (sig.reopened) {
      p.holds = [];
      p.reopenedNote = id;
    }

    p.contactStatus = sig.contactStatus;
    p.contactNote = id;
    p.contactHold = sig.holdUntil && !sig.holdTopics.length ? sig.holdUntil : null;

    if (sig.holdUntil) {
      const kind = sig.restrictedTopics.length ? 'restriction' : sig.incumbentLockedTopics.length || sig.lockCurrentTopics ? 'lock' : 'general';
      p.holds.push({ until: sig.holdUntil, topics: sig.holdTopics, note: id, kind });
    }
    for (const t of sig.restrictedTopics) {
      if (!sig.holdUntil) p.holds.push({ until: null, topics: [t], note: id, kind: 'restriction' });
    }
    if (sig.followUpBy) {
      p.followUpBy = sig.followUpBy;
      p.followUpNote = id;
    }
    if (sig.budget !== 'unknown') {
      p.budget = sig.budget;
      p.budgetNote = id;
    }

    for (const t of sig.interestTopics) {
      p.interest.set(t, id);
      p.notInterested.delete(t);
      if (sig.reopened || sig.budget === 'approved') p.locks.delete(t);
    }
    for (const t of sig.notInterestedTopics) {
      p.notInterested.set(t, id);
      p.interest.delete(t);
    }
    const lockTopics = sig.lockCurrentTopics ? Array.from(p.interest.keys()) : sig.incumbentLockedTopics;
    const lockUntil = sig.holdUntil && (sig.lockCurrentTopics || sig.holdTopics.length) ? sig.holdUntil : null;
    for (const t of lockTopics) {
      p.locks.set(t, { note: id, until: lockUntil });
      p.interest.delete(t);
    }
    if (sig.lockCurrentTopics && sig.holdUntil) {
      // the hold belongs to the locked topics, not to the whole relationship
      const h = p.holds.find((x) => x.note === id);
      if (h) h.topics = lockTopics;
    }
    if (sig.designPartnerOpen) p.designPartnerNote = id;
  });

  const active = (until) => !until || (asOf && until > asOf);
  p.activeHolds = p.holds.filter((h) => active(h.until));
  p.expiredHolds = p.holds.filter((h) => !active(h.until));
  p.activeLocks = new Map([...p.locks].filter(([, v]) => active(v.until)));
  // A lock with an end date that has passed returns the topic to the open pipeline.
  for (const [t, v] of p.locks) if (!active(v.until) && !p.notInterested.has(t)) p.interest.set(t, v.note);
  p.contactExpired = Boolean(p.contactStatus !== 'open' && p.contactHold && asOf && p.contactHold <= asOf);
  return p;
}
