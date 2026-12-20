// Compare the whole picture on two "as of" dates: what the rules say on date A
// versus date B, and exactly who changes. Pure function over the same engine,
// so it can never disagree with what each date shows on its own.
import { makeContext, matchRequestAgainstNetwork, computeNetworkInsights } from './matchingEngine.js';

function snapshot(state, asOf) {
  const ctx = makeContext(state, asOf);
  const open = state.portfolioRequests.filter((r) => r.Status !== 'Completed');
  const cleared = new Map(); // "R01|E13" -> { request, company, executive }
  for (const r of open) {
    const m = matchRequestAgainstNetwork(r, state, ctx);
    for (const e of m.eligible) {
      cleared.set(`${r['Request ID']}|${e.executive['Executive ID']}`, { request: r, company: m.company, executive: e.executive });
    }
  }
  const insights = computeNetworkInsights(state, ctx);
  const byExec = (list) => new Map(list.map((x) => [x.executive['Executive ID'], x]));
  return {
    asOf: ctx.asOf,
    cleared,
    holds: byExec(insights.dncHolds),
    overdue: byExec(insights.overdueFollowups),
    stale: new Map(insights.staleIntros.map((x) => [x.engagement['Engagement ID'], x]))
  };
}

const onlyIn = (a, b) => [...a.entries()].filter(([k]) => !b.has(k)).map(([, v]) => v);

export function compareDates(state, dateA, dateB) {
  const A = snapshot(state, dateA);
  const B = snapshot(state, dateB);
  const byReq = (a, b) => String(a.request['Request ID']).localeCompare(String(b.request['Request ID']));
  return {
    from: A.asOf,
    to: B.asOf,
    totals: {
      cleared: [A.cleared.size, B.cleared.size],
      holds: [A.holds.size, B.holds.size],
      overdue: [A.overdue.size, B.overdue.size],
      stale: [A.stale.size, B.stale.size]
    },
    newlyCleared: onlyIn(B.cleared, A.cleared).sort(byReq),
    noLongerCleared: onlyIn(A.cleared, B.cleared).sort(byReq),
    holdsEnding: onlyIn(A.holds, B.holds),
    holdsStarting: onlyIn(B.holds, A.holds),
    becomeOverdue: onlyIn(B.overdue, A.overdue),
    becomeStale: onlyIn(B.stale, A.stale)
  };
}
