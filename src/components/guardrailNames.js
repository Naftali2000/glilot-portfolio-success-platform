// Plain names for the hold reasons, used by charts and tables.
export const HOLD_NAMES = {
  ACTIVE_PENDING_INTRO: 'Intro already in flight',
  STALE_PENDING: 'Old intro to chase first',
  MEETING_ALREADY_BOOKED: 'Meeting already booked',
  PRIOR_INTRO_CLOSED: 'Already introduced',
  PRIOR_DECLINE: 'Declined before',
  NOT_A_FIT_TOPIC: 'Said it is not a fit',
  INCUMBENT_LOCKED: 'Locked in with a vendor',
  TOPIC_HOLD: 'Topic on hold',
  OBERT_EXPORTED: 'Already in Obert',
  HARD_DNC: 'Do not contact',
  NON_COMMERCIAL_ONLY: 'Advice only, no sales',
  RECENT_ROLE_CHANGE: 'Just changed roles'
};

export function holdName(g) {
  return HOLD_NAMES[g.code] || g.label;
}

// Count block reasons across a list of blocked evaluations: [{ reason, count }].
export function countHoldReasons(blockedEvals) {
  const counts = new Map();
  for (const m of blockedEvals) {
    const seen = new Set();
    for (const g of m.guardrails) {
      if (g.severity !== 'BLOCK') continue;
      const name = holdName(g);
      if (seen.has(name)) continue;
      seen.add(name);
      counts.set(name, (counts.get(name) || 0) + 1);
    }
  }
  return [...counts.entries()].map(([reason, count]) => ({ reason, count })).sort((a, b) => b.count - a.count);
}
