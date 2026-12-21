import React, { useMemo } from 'react';
import { Inbox, UserCheck, ShieldCheck, AlarmClock, Hourglass } from 'lucide-react';
import { matchRequestAgainstNetwork, computeNetworkInsights, makeContext } from '../engine/matchingEngine';

// At-a-glance status for the signed-in partner. Each tile jumps to the tab
// where the work is done.
export default function KpiStrip({ state, user, asOf, onGo }) {
  const k = useMemo(() => {
    const ctx = makeContext(state, asOf);
    const open = state.portfolioRequests.filter((r) => r.Status !== 'Completed');
    const cleared = open.reduce((n, r) => n + matchRequestAgainstNetwork(r, state, ctx).eligible.length, 0);
    const insights = computeNetworkInsights(state, ctx);
    const mine = (owner) => user.partner === 'Admin' || owner === user.partner;
    const approvals = (state.obertQueue || []).filter((q) => q.status === 'Awaiting approval' && mine(q.relationshipOwner)).length;
    return {
      open: open.length,
      cleared,
      approvals,
      overdue: insights.overdueFollowups.length,
      chase: insights.staleIntros.length
    };
  }, [state, user, asOf]);

  // Numbers stay neutral. A small dot marks only what needs someone to act:
  // amber for "do this soon", brick for "already late".
  const tiles = [
    { label: 'Open requests', value: k.open, icon: Inbox, tab: 'triage' },
    { label: 'Cleared matches', value: k.cleared, icon: ShieldCheck, tab: 'triage' },
    { label: user.partner === 'Admin' ? 'Awaiting approval' : 'Need your approval', value: k.approvals, icon: UserCheck, tab: 'obert', flag: k.approvals ? 'todo' : null },
    { label: 'Overdue follow-ups', value: k.overdue, icon: AlarmClock, tab: 'insights', flag: k.overdue ? 'late' : null },
    { label: 'Intros to chase', value: k.chase, icon: Hourglass, tab: 'insights', flag: k.chase ? 'todo' : null }
  ];
  const FLAG = {
    todo: { dot: 'bg-amber-500', text: 'Needs action' },
    late: { dot: 'bg-rose-500', text: 'Overdue' }
  };

  return (
    <section aria-label="Today at a glance" className="glass-bar grid grid-cols-2 lg:grid-cols-5 gap-y-4 border-y py-4 lg:divide-x divide-border">
      {tiles.map((t) => {
        const Icon = t.icon;
        const f = t.flag && FLAG[t.flag];
        return (
          <button
            key={t.label}
            type="button"
            onClick={() => onGo(t.tab)}
            className="group flex flex-col gap-1.5 last:col-span-2 lg:last:col-span-1 py-1 px-0 lg:px-5 lg:first:pl-0 text-left rounded-md hover:text-foreground transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Icon className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{t.label}</span>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-semibold tracking-tight tabular-nums group-hover:underline decoration-border underline-offset-4">{t.value}</span>
              {f && (
                <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                  <span className={`size-1.5 rounded-full ${f.dot}`} aria-hidden="true" />
                  {f.text}
                </span>
              )}
            </div>
          </button>
        );
      })}
    </section>
  );
}
