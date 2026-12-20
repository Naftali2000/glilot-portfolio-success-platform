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
    { label: 'Open requests', value: k.open, icon: Inbox, tab: 'triage', tone: 'text-slate-900' },
    { label: 'Cleared matches', value: k.cleared, icon: ShieldCheck, tab: 'triage', tone: 'text-emerald-600' },
    { label: user.partner === 'Admin' ? 'Awaiting approval' : 'Need your approval', value: k.approvals, icon: UserCheck, tab: 'obert', tone: k.approvals ? 'text-amber-600' : 'text-slate-900' },
    { label: 'Overdue follow-ups', value: k.overdue, icon: AlarmClock, tab: 'insights', tone: k.overdue ? 'text-rose-600' : 'text-slate-900' },
    { label: 'Intros to chase', value: k.chase, icon: Hourglass, tab: 'insights', tone: k.chase ? 'text-amber-600' : 'text-slate-900' }
  ];

  return (
    <section aria-label="Today at a glance" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
      {tiles.map((t) => {
        const Icon = t.icon;
        return (
          <button
            key={t.label}
            type="button"
            onClick={() => onGo(t.tab)}
            className="group text-left bg-white border border-slate-200 rounded-xl px-4 py-3 shadow-xs hover:border-slate-300 hover:shadow-sm transition"
          >
            <div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
              {t.label}
              <Icon className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-600" aria-hidden="true" />
            </div>
            <div className={`mt-1 text-2xl font-semibold tabular-nums ${t.tone}`}>{t.value}</div>
          </button>
        );
      })}
    </section>
  );
}
