import React, { useMemo, useRef, useState } from 'react';
import { Label, Pie, PieChart } from 'recharts';
import { ChevronRight, X } from 'lucide-react';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { Table, TableBody, TableCell, TableHeader, TableRow } from '@/components/ui/table';
import StatusBadge, { requestStatusTone } from './StatusBadge';
import KpiStrip from './KpiStrip';
import DateCompare from './DateCompare';
import { BarList, SplitBarList } from './BarList';
import { useSortable, SortHead } from './sortable';
import { countHoldReasons, holdName } from './guardrailNames';
import { matchRequestAgainstNetwork, computeNetworkInsights, makeContext } from '../engine/matchingEngine';

const STATUS_KEYS = {
  New: 'new',
  'In review': 'review',
  'Needs clarification': 'clarify',
  Matched: 'matched',
  Completed: 'done'
};
const statusConfig = {
  count: { label: 'Requests' },
  new: { label: 'New', color: 'var(--chart-2)' },
  review: { label: 'In review', color: 'var(--chart-5)' },
  clarify: { label: 'Needs clarification', color: 'var(--chart-3)' },
  matched: { label: 'Matched', color: 'var(--chart-1)' },
  done: { label: 'Completed', color: 'var(--success)' }
};


const OUTCOME_ORDER = ['Meeting accepted', 'Introduced', 'Replied', 'Sent', 'Exported', 'Pending', 'Not sent', 'Declined'];
const OUTCOME_COLOR = {
  'Meeting accepted': 'var(--chart-1)',
  Introduced: 'var(--chart-1)',
  Replied: 'var(--chart-2)',
  Sent: 'var(--chart-2)',
  Exported: 'var(--chart-2)',
  Pending: 'var(--chart-3)',
  'Not sent': 'var(--chart-5)',
  Declined: 'var(--chart-4)'
};


// An open section: a clear heading and a hairline above, no frame around it.
function ChartCard({ title, description, children, className }) {
  return (
    <section className={`min-w-0 border-t pt-4 space-y-4 ${className || ''}`}>
      <header className="space-y-0.5">
        <h2 className="text-sm font-semibold">{title}</h2>
        {description && <p className="text-xs text-muted-foreground">{description}</p>}
      </header>
      {children}
    </section>
  );
}

const tableGetters = {
  id: (r) => r.request['Request ID'],
  company: (r) => r.company.Name,
  type: (r) => r.request['Request Type'],
  status: (r) => r.request.Status,
  owner: (r) => r.request.Owner,
  cleared: (r) => r.eligible.length,
  held: (r) => r.blockedRelevant.length,
  fit: (r) => r.eligible[0]?.score || 0
};

export default function Overview({ state, user, asOf, compareTo, onGo, onOpenRequest }) {
  const data = useMemo(() => {
    const ctx = makeContext(state, asOf);
    const matches = state.portfolioRequests.map((r) => matchRequestAgainstNetwork(r, state, ctx));
    const insights = computeNetworkInsights(state, ctx);

    const byStatus = new Map();
    for (const r of state.portfolioRequests) byStatus.set(r.Status, (byStatus.get(r.Status) || 0) + 1);
    const status = [...byStatus.entries()].map(([s, count]) => {
      const key = STATUS_KEYS[s] || 'review';
      return { key, status: s, count, fill: `var(--color-${key})` };
    });

    const byCompany = new Map();
    for (const m of matches) {
      const name = m.company.Name;
      const row = byCompany.get(name) || { company: name, cleared: 0, held: 0 };
      row.cleared += m.eligible.length;
      row.held += m.blockedRelevant.length;
      byCompany.set(name, row);
    }
    const companies = [...byCompany.values()].sort((a, b) => b.cleared + b.held - (a.cleared + a.held));

    const holds = countHoldReasons(matches.flatMap((m) => m.blockedRelevant));

    const topics = new Map();
    for (const s of insights.unmetSignals) {
      for (const t of s.signalTitle.split(', ')) topics.set(t, (topics.get(t) || 0) + 1);
    }
    const demand = [...topics.entries()].map(([topic, count]) => ({ topic, count })).sort((a, b) => b.count - a.count).slice(0, 6);

    const outcomes = new Map();
    for (const e of state.engagements) outcomes.set(e.Status, (outcomes.get(e.Status) || 0) + 1);
    const outcome = OUTCOME_ORDER.filter((s) => outcomes.has(s)).map((s) => ({ status: s, count: outcomes.get(s), fill: OUTCOME_COLOR[s] }));

    const asks = insights.unmetSignals.slice(0, 4).map((u) => ({ id: u.executive['Executive ID'], topic: u.signalTitle, who: `${u.executive.Name}, ${u.executive.Role} at ${u.executive.Company}`, note: u.latestNote['Note ID'] }));
    // Business impact, from the same data. Each figure says how it is counted.
    const answered = ['Meeting accepted', 'Introduced', 'Declined'].reduce((n, k) => n + (outcomes.get(k) || 0), 0);
    const meetings = outcomes.get('Meeting accepted') || 0;
    const covered = matches.filter((m) => m.eligible.length > 0).length;
    const subDate = new Map(state.portfolioRequests.map((r) => [r['Request ID'], r['Submitted Date']]));
    const days = (state.obertQueue || [])
      .filter((q) => q.approvedAt && subDate.get(q.requestId))
      .map((q) => Math.max(0, Math.round((new Date(q.approvedAt) - new Date(subDate.get(q.requestId))) / 86400000)))
      .sort((a, b) => a - b);
    const impact = [
      { label: 'Intro to meeting rate', value: answered ? `${Math.round((meetings / answered) * 100)}%` : '–', hint: `${meetings} meetings from ${answered} intros that got an answer` },
      { label: 'Requests we can act on', value: `${covered} of ${matches.length}`, hint: 'Have at least one person cleared by every rule' },
      { label: 'Days to first approved intro', value: days.length ? String(days[Math.floor(days.length / 2)]) : '–', hint: days.length ? `Median over ${days.length} approved intro${days.length === 1 ? '' : 's'}` : 'Shows once an intro is approved' }
    ];
    return { matches, status, companies, holds, demand, outcome, asks, impact };
  }, [state, asOf]);

  const { sorted, sort, toggle } = useSortable(data.matches, tableGetters, { key: 'id', dir: 'asc' });

  // Clicking a bar or status filters the table below to the requests behind it.
  const [filter, setFilter] = useState(null); // { kind, value, label }
  const tableRef = useRef(null);
  const pick = (kind, value, label) => {
    const same = filter && filter.kind === kind && filter.value === value;
    setFilter(same ? null : { kind, value, label });
    if (!same) setTimeout(() => tableRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0);
  };
  const matchesFilter = (m) => {
    if (!filter) return true;
    if (filter.kind === 'status') return m.request.Status === filter.value;
    if (filter.kind === 'company') return m.company.Name === filter.value;
    if (filter.kind === 'hold') return m.blockedRelevant.some((b) => b.guardrails.some((g) => g.severity === 'BLOCK' && holdName(g) === filter.value));
    return true;
  };
  const rows = sorted.filter(matchesFilter);
  const sel = (kind) => (filter?.kind === kind ? filter.value : undefined);
  const total = state.portfolioRequests.length;
  const heldTotal = data.holds.reduce((n, h) => n + h.count, 0);

  return (
    <div className="space-y-10">
      <div className="space-y-3">
        <KpiStrip state={state} user={user} asOf={asOf} onGo={onGo} />
        <DateCompare state={state} asOf={asOf} compareTo={compareTo} />
      </div>

      <div className="grid gap-x-10 gap-y-10 md:grid-cols-2 xl:grid-cols-3 *:min-w-0">
        <ChartCard title="Requests by status" description="Every founder request in the portfolio.">
          <ChartContainer config={statusConfig} className="mx-auto aspect-square h-[230px]">
            <PieChart>
              <ChartTooltip cursor={false} content={<ChartTooltipContent hideLabel nameKey="key" />} />
              <Pie data={data.status} dataKey="count" nameKey="key" innerRadius={62} outerRadius={92} strokeWidth={3} stroke="var(--background)" className="cursor-pointer" onClick={(d) => d?.status && pick('status', d.status, d.status)}>
                <Label
                  content={({ viewBox }) =>
                    viewBox && 'cx' in viewBox ? (
                      <text x={viewBox.cx} y={viewBox.cy} textAnchor="middle" dominantBaseline="middle">
                        <tspan x={viewBox.cx} y={viewBox.cy} className="fill-foreground text-3xl font-bold">{total}</tspan>
                        <tspan x={viewBox.cx} y={(viewBox.cy || 0) + 22} className="fill-muted-foreground text-xs">requests</tspan>
                      </text>
                    ) : null
                  }
                />
              </Pie>
            </PieChart>
          </ChartContainer>
          <ul className="flex flex-wrap justify-center gap-1" aria-label="Filter requests by status">
            {data.status.map((st) => (
              <li key={st.status}>
                <button
                  type="button"
                  onClick={() => pick('status', st.status, st.status)}
                  aria-pressed={sel('status') === st.status}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs transition-colors ${sel('status') === st.status ? 'bg-accent text-foreground' : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground'}`}
                >
                  <span className="size-2 rounded-[2px]" style={{ background: st.fill }} aria-hidden="true" />
                  {st.status} <span className="tabular-nums text-foreground/80">{st.count}</span>
                </button>
              </li>
            ))}
          </ul>
        </ChartCard>

        <ChartCard title="Why people are held back" description={`${heldTotal} hold${heldTotal === 1 ? '' : 's'} across all requests. The rules always win over a high fit score.`}>
          <BarList items={data.holds.map((h) => ({ label: h.reason, value: h.count }))} color="var(--color-slate-400)" ariaLabel="Reasons people are held back" onSelect={(i) => pick('hold', i.label, `held back: ${i.label}`)} selected={sel('hold')} />
        </ChartCard>

        <ChartCard
          title="Unmet demand"
          description="Topics executives asked about that no portfolio company covers yet. Click one to see who asked, in Catch-ups & signals."
          className="md:col-span-2 xl:col-span-1"
        >
          {data.demand.length === 0 ? (
            <p className="text-sm text-muted-foreground py-10 text-center">No unmet demand in the current notes.</p>
          ) : (
            <BarList items={data.demand.map((d) => ({ label: d.topic, value: d.count }))} color="var(--chart-1)" ariaLabel="Unmet demand by topic" onSelect={() => onGo('insights')} />
          )}
          {data.asks.length > 0 && (
            <ul className="mt-3 space-y-2 border-t border-border pt-3">
              {data.asks.map((a) => (
                <li key={a.id} className="text-xs">
                  <div className="font-medium text-foreground">{a.topic}</div>
                  <div className="text-muted-foreground">Asked by {a.who} <span className="font-mono text-[10px]">({a.note})</span></div>
                </li>
              ))}
            </ul>
          )}
        </ChartCard>

        <ChartCard
          title="Who we can introduce, by company"
          description="Executives cleared by every rule versus those held back, summed over each company's requests."
          className="md:col-span-2"
        >
          <SplitBarList
            items={data.companies.map((c) => ({ label: c.company, cleared: c.cleared, held: c.held }))}
            parts={[
              { key: 'cleared', label: 'Cleared to introduce', short: 'cleared', color: 'var(--chart-1)' },
              { key: 'held', label: 'Held back', short: 'held', color: 'var(--chart-5)' }
            ]}
            ariaLabel="Cleared and held-back executives by company"
            onSelect={(i) => pick('company', i.label, i.label)}
            selected={sel('company')}
          />
        </ChartCard>

        <ChartCard title="Intro outcomes and impact" description="From the engagement history, including intros approved here.">
          <dl className="grid grid-cols-3 gap-3 pb-3 border-b">
            {data.impact.map((m) => (
              <div key={m.label} title={m.hint} className="min-w-0">
                <dt className="text-[11px] text-muted-foreground leading-tight">{m.label}</dt>
                <dd className="text-xl font-semibold tabular-nums mt-1">{m.value}</dd>
                <dd className="text-[11px] text-muted-foreground leading-tight">{m.hint}</dd>
              </div>
            ))}
          </dl>
          <BarList items={data.outcome.map((o) => ({ label: o.status, value: o.count, color: o.fill }))} ariaLabel="Intro outcomes" />
        </ChartCard>
      </div>

      <section ref={tableRef} className="min-w-0 border-t pt-4 space-y-3 scroll-mt-20">
        <header className="flex flex-wrap items-end justify-between gap-2">
          <div className="space-y-0.5">
            <h2 className="text-sm font-semibold">{filter ? `Requests: ${filter.label}` : 'All requests'} <span className="font-normal text-muted-foreground tabular-nums">{rows.length}</span></h2>
            <p className="text-xs text-muted-foreground">Click any bar above to filter this list. Click a row to open it in Requests &amp; matching.</p>
          </div>
          {filter && (
            <button type="button" onClick={() => setFilter(null)} className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs text-muted-foreground hover:bg-muted hover:text-foreground">
              <X className="size-3" aria-hidden="true" /> Show all requests
            </button>
          )}
        </header>
        <Table>
          <TableHeader>
            <TableRow>
              <SortHead label="ID" col="id" sort={sort} onSort={toggle} className="pl-0" />
              <SortHead label="Company" col="company" sort={sort} onSort={toggle} />
              <SortHead label="Type" col="type" sort={sort} onSort={toggle} className="hidden md:table-cell" />
              <SortHead label="Status" col="status" sort={sort} onSort={toggle} />
              <SortHead label="Owner" col="owner" sort={sort} onSort={toggle} className="hidden lg:table-cell" />
              <SortHead label="Cleared" col="cleared" sort={sort} onSort={toggle} className="text-right" />
              <SortHead label="Held back" col="held" sort={sort} onSort={toggle} className="hidden sm:table-cell" />
              <SortHead label="Best fit" col="fit" sort={sort} onSort={toggle} className="hidden md:table-cell" />
              <th className="w-8" aria-hidden="true" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((m) => {
              const r = m.request;
              const best = m.eligible[0]?.score || 0;
              return (
                <TableRow
                  key={r['Request ID']}
                  tabIndex={0}
                  role="link"
                  aria-label={`Open ${r['Request ID']} ${m.company.Name}`}
                  onClick={() => onOpenRequest(r['Request ID'])}
                  onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onOpenRequest(r['Request ID']))}
                  className="cursor-pointer focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <TableCell className="pl-0 font-mono text-xs">{r['Request ID']}</TableCell>
                  <TableCell className="font-medium">{m.company.Name}</TableCell>
                  <TableCell className="hidden md:table-cell text-muted-foreground">{r['Request Type']}</TableCell>
                  <TableCell><StatusBadge tone={requestStatusTone(r.Status)}>{r.Status}</StatusBadge></TableCell>
                  <TableCell className="hidden lg:table-cell text-muted-foreground">{r.Owner}</TableCell>
                  <TableCell className="text-right tabular-nums font-medium">{m.eligible.length}</TableCell>
                  <TableCell className="hidden sm:table-cell tabular-nums text-muted-foreground">{m.blockedRelevant.length}</TableCell>
                  <TableCell className="hidden md:table-cell">
                    <div className="flex items-center gap-2 min-w-28">
                      <div className="h-1.5 flex-1 rounded-full bg-muted overflow-hidden">
                        <div className="h-full rounded-full bg-chart-1" style={{ width: `${best}%` }} />
                      </div>
                      <span className="text-xs tabular-nums text-muted-foreground w-6 text-right">{best || '–'}</span>
                    </div>
                  </TableCell>
                  <TableCell className="pr-0"><ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" /></TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </section>
    </div>
  );
}
