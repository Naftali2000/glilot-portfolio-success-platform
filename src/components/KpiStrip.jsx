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

  const tiles = [
    { label: 'Open requests', value: k.open, icon: Inbox, tab: 'triage', tone: 'text-foreground' },
    { label: 'Cleared matches', value: k.cleared, icon: ShieldCheck, tab: 'triage', tone: 'text-emerald-600' },
    { label: user.partner === 'Admin' ? 'Awaiting approval' : 'Need your approval', value: k.approvals, icon: UserCheck, tab: 'obert', tone: k.approvals ? 'text-amber-600' : 'text-foreground' },
    { label: 'Overdue follow-ups', value: k.overdue, icon: AlarmClock, tab: 'insights', tone: k.overdue ? 'text-rose-600' : 'text-foreground' },
    { label: 'Intros to chase', value: k.chase, icon: Hourglass, tab: 'insights', tone: k.chase ? 'text-amber-600' : 'text-foreground' }
  ];

  return (
    <section aria-label="Today at a glance" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
      {tiles.map((t) => {
        const Icon = t.icon;
        return (
          <button
            key={t.label}
            type="button"
            data-slot="card"
            onClick={() => onGo(t.tab)}
            className="group flex flex-col gap-1 last:col-span-2 sm:last:col-span-1 rounded-xl border bg-card text-card-foreground shadow-sm py-3 px-4 text-left hover:border-input hover:shadow-md transition outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            <div className="flex items-center justify-between text-[11px] font-medium text-muted-foreground">
              {t.label}
              <Icon className="w-3.5 h-3.5 text-slate-400 group-hover:text-muted-foreground" aria-hidden="true" />
            </div>
            <div className={`text-2xl font-semibold tabular-nums ${t.tone}`}>{t.value}</div>
          </button>
        );
      })}
    </section>
  );
}
