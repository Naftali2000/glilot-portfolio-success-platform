import React, { useMemo } from 'react';
import { Lightbulb, ShieldOff, Hourglass } from 'lucide-react';
import { computeNetworkInsights, makeContext } from '../engine/matchingEngine';

// One quiet section style for every list on this page. Color appears only as
// a small marker where it means something (overdue, on hold).
function Section({ icon: Icon, title, count, description, marker, children }) {
  return (
    <section className="glass-panel min-w-0 border-t pt-4">
      <header className="flex items-start gap-2.5 pb-2">
        <Icon className="size-4 mt-0.5 text-muted-foreground shrink-0" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold flex items-center gap-2">
            {title}
            <span className="text-xs font-normal text-muted-foreground tabular-nums">{count}</span>
            {marker}
          </h2>
          {description && <p className="text-xs text-muted-foreground mt-0.5">{description}</p>}
        </div>
      </header>
      {children}
    </section>
  );
}

function Row({ title, meta, children }) {
  return (
    <li className="py-3 space-y-1">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <span className="text-sm font-medium">{title}</span>
        {meta && <span className="text-xs text-muted-foreground">{meta}</span>}
      </div>
      {children}
    </li>
  );
}

const Quote = ({ text, id }) => (
  <p className="text-xs text-muted-foreground leading-relaxed border-l-2 border-border pl-2.5">
    {text} <span className="font-mono text-[10px] text-muted-foreground/80">{id}</span>
  </p>
);

const Empty = ({ children }) => <p className="py-4 text-sm text-muted-foreground">{children}</p>;

export default function NetworkInsights({ state, asOf }) {
  const insights = useMemo(() => computeNetworkInsights(state, makeContext(state, asOf)), [state, asOf]);
  const exec = (e) => `${e.Name} · ${e.Role}, ${e.Company}`;

  return (
    <div className="space-y-10">
      <Section
        icon={Lightbulb}
        title="Unmet demand"
        count={insights.unmetSignals.length}
        description="Needs an executive raised that no portfolio company covers yet. A sourcing signal for the investment team."
      >
        {insights.unmetSignals.length === 0 ? (
          <Empty>No unmet needs in the current notes.</Empty>
        ) : (
          <ul className="divide-y">
            {insights.unmetSignals.map((sig) => (
              <Row key={sig.executive['Executive ID']} title={sig.signalTitle} meta={`${exec(sig.executive)} (${sig.executive['Executive ID']})`}>
                <p className="text-sm text-foreground/80">{sig.whyItMatters}</p>
                <Quote text={`“${sig.latestNote.Notes}”`} id={`${sig.latestNote['Note ID']} · ${sig.latestNote.Date}`} />
              </Row>
            ))}
          </ul>
        )}
      </Section>

      <div className="grid lg:grid-cols-2 gap-x-10 gap-y-10 items-start">
      <Section
        icon={Hourglass}
        title="Pending intros to chase"
        count={insights.staleIntros.length}
        description="No answer for more than 30 days. These stay blocked for new intros; the owner should nudge instead."
      >
        {insights.staleIntros.length === 0 ? (
          <Empty>No stale intros.</Empty>
        ) : (
          <ul className="divide-y">
            {insights.staleIntros.map((item) => (
              <Row
                key={item.engagement['Engagement ID']}
                title={`${item.executive.Name} → ${item.company?.Name}`}
                meta={`${item.age} days · owner ${item.executive['Relationship Owner']} · ${item.engagement['Engagement ID']}`}
              >
                <p className="text-xs text-muted-foreground">{item.engagement.Notes}</p>
              </Row>
            ))}
          </ul>
        )}
      </Section>

      <Section
        icon={ShieldOff}
        title="Do-not-contact and active holds"
        count={insights.dncHolds.length}
        description="Nobody on this list is offered for an intro until the hold ends."
      >
        {insights.dncHolds.length === 0 ? (
          <Empty>No active holds.</Empty>
        ) : (
          <ul className="divide-y">
            {insights.dncHolds.map((item) => (
              <Row
                key={item.executive['Executive ID']}
                title={`${item.executive.Name} · ${item.executive.Company}`}
                meta={item.until ? `until ${item.until}` : 'no end date'}
              >
                <div className="flex items-start gap-1.5 text-xs text-foreground/80">
                  <span className="size-1.5 mt-1.5 shrink-0 rounded-full bg-slate-400" aria-hidden="true" />
                  <span className="first-letter:uppercase">{String(item.reason).replace(/_/g, ' ')}</span>
                </div>
                <Quote text={item.latestNote.Notes} id={item.latestNote['Note ID']} />
              </Row>
            ))}
          </ul>
        )}
      </Section>
      </div>
    </div>
  );
}
