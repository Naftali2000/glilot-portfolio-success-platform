import React, { useMemo } from 'react';
import { Clock, Calendar, Lightbulb, ShieldOff } from 'lucide-react';
import { computeNetworkInsights, makeContext } from '../engine/matchingEngine';

export default function NetworkInsights({ state, asOf }) {
  const insights = useMemo(() => computeNetworkInsights(state, makeContext(state, asOf)), [state, asOf]);

  return (
    <div className="space-y-5">
      {/* Unmet Portfolio / VC Sourcing Signal */}
      <div className="bg-linear-to-r from-indigo-950 to-glilot-navy text-white rounded-2xl p-6 shadow-xs space-y-3">
        <div className="flex items-center gap-2 text-amber-300 text-xs font-bold uppercase tracking-wider">
          <Lightbulb className="w-4 h-4" />
          Unmet demand: a need no portfolio company covers yet
        </div>
        {insights.unmetSignals.length === 0 ? (
          <p className="text-xs text-slate-300">No unmet whitespace signals detected in current notes.</p>
        ) : (
          insights.unmetSignals.map((sig) => (
            <div key={sig.executive['Executive ID']} className="bg-white/10 border border-white/15 rounded-xl p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-sm">{sig.signalTitle}</span>
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-400/20 text-amber-200 border border-amber-400/30">
                  {sig.executive['Executive ID']} · {sig.executive.Name} ({sig.executive.Role}, {sig.executive.Company})
                </span>
              </div>
              <p className="text-xs text-slate-200 leading-relaxed">{sig.whyItMatters}</p>
              <p className="text-xs text-emerald-300 italic">
                Evidence ({sig.latestNote['Note ID']}, {sig.latestNote.Date}): &ldquo;{sig.latestNote.Notes}&rdquo;
              </p>
            </div>
          ))
        )}
      </div>

      {/* Overdue & December Catch-Ups */}
      <div className="grid md:grid-cols-2 gap-5">
        <div className="bg-card rounded-xl border border-amber-200 shadow-xs p-5 space-y-3">
          <h3 className="text-sm font-bold text-amber-900 flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-amber-600" />
            Overdue follow-ups we promised ({insights.overdueFollowups.length})
          </h3>
          <div className="space-y-2.5">
            {insights.overdueFollowups.map((item) => (
              <div key={item.executive['Executive ID']} className="bg-amber-50/70 border border-amber-200 rounded-lg p-3 text-xs space-y-1">
                <div className="flex items-center justify-between font-bold text-foreground">
                  <span>{item.executive.Name} ({item.executive['Executive ID']})</span>
                  <span className="text-[11px] text-amber-800">{item.executive['Relationship Owner']} · due {item.followUpBy.slice(0, 7)} ({item.sourceNote})</span>
                </div>
                <div className="text-muted-foreground">{item.executive.Role}, {item.executive.Company}</div>
                <div className="text-foreground/90 italic">&ldquo;{item.latestNote.Notes}&rdquo; ({item.latestNote['Note ID']})</div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-card rounded-xl border border-sky-200 shadow-xs p-5 space-y-3">
          <h3 className="text-sm font-bold text-sky-900 flex items-center gap-1.5">
            <Calendar className="w-4 h-4 text-sky-600" />
            Follow-ups due this month ({insights.decemberCatchups.length})
          </h3>
          <div className="space-y-2.5">
            {insights.decemberCatchups.map((item) => (
              <div key={item.executive['Executive ID']} className="bg-sky-50/60 border border-sky-200 rounded-lg p-3 text-xs space-y-1">
                <div className="flex items-center justify-between font-bold text-foreground">
                  <span>{item.executive.Name} ({item.executive['Executive ID']})</span>
                  <span className="text-[11px] text-sky-800">{item.executive['Relationship Owner']} · {item.executive.Tier}</span>
                </div>
                <div className="text-muted-foreground">{item.executive.Role}, {item.executive.Company}</div>
                <div className="text-foreground/90 italic">&ldquo;{item.latestNote.Notes}&rdquo; ({item.latestNote['Note ID']})</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Stale pending intros: chase, don't re-introduce */}
      <div className="bg-card rounded-xl border border-border shadow-xs p-5 space-y-3">
        <h3 className="text-sm font-bold text-foreground flex items-center gap-1.5">
          <Clock className="w-4 h-4 text-muted-foreground" />
          Pending intros to chase ({insights.staleIntros.length})
        </h3>
        <p className="text-xs text-muted-foreground">No answer for more than 30 days. These stay blocked for new intros; the owner should nudge instead.</p>
        <div className="grid md:grid-cols-2 gap-3">
          {insights.staleIntros.map((item) => (
            <div key={item.engagement['Engagement ID']} className="bg-muted/50 border border-border rounded-lg p-3 text-xs space-y-1">
              <div className="font-bold text-foreground">
                {item.executive.Name} → {item.company?.Name} ({item.engagement['Engagement ID']})
              </div>
              <div className="text-foreground/80">
                Pending {item.age} days · owner {item.executive['Relationship Owner']} · {item.engagement.Notes}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Active DNC / Hold Protection List */}
      <div className="bg-card rounded-xl border border-border shadow-xs p-5 space-y-3">
        <h3 className="text-sm font-bold text-foreground flex items-center gap-1.5">
          <ShieldOff className="w-4 h-4 text-rose-600" />
          Do-not-contact and active holds ({insights.dncHolds.length})
        </h3>
        <div className="grid md:grid-cols-2 gap-3">
          {insights.dncHolds.map((item) => (
            <div key={item.executive['Executive ID']} className="bg-rose-50/50 border border-rose-200 rounded-lg p-3 text-xs space-y-1">
              <div className="font-bold text-foreground">
                {item.executive.Name} ({item.executive['Executive ID']}) — {item.executive.Company}
              </div>
              <div className="text-rose-800 font-semibold">
                {String(item.reason).replace(/_/g, ' ')}{item.until ? ` until ${item.until}` : ''}
              </div>
              <div className="text-rose-900">
                {item.latestNote.Notes} <span className="font-mono text-[10px]">[{item.latestNote['Note ID']}]</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
