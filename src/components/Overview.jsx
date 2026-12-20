import React, { useMemo } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Label, LabelList, Pie, PieChart, XAxis, YAxis } from 'recharts';
import { ChevronRight } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { Table, TableBody, TableCell, TableHeader, TableRow } from '@/components/ui/table';
import StatusBadge, { requestStatusTone } from './StatusBadge';
import KpiStrip from './KpiStrip';
import { useSortable, SortHead } from './sortable';
import { countHoldReasons } from './guardrailNames';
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
  done: { label: 'Completed', color: 'oklch(0.5 0.12 163)' }
};

const clearedConfig = {
  cleared: { label: 'Cleared to introduce', color: 'var(--chart-1)' },
  held: { label: 'Held back', color: 'var(--chart-4)' }
};
const holdConfig = { count: { label: 'People held back', color: 'var(--chart-4)' } };
const demandConfig = { count: { label: 'Executives asking', color: 'var(--chart-3)' } };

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
const outcomeConfig = { count: { label: 'Intros' } };

const barHeight = (n) => Math.max(90, n * 28 + 16);

function ChartCard({ title, description, children, className }) {
  return (
    <Card className={`gap-3 min-w-0 ${className || ''}`}>
      <CardHeader className="gap-1">
        <CardTitle className="text-sm">{title}</CardTitle>
        {description && <CardDescription className="text-xs">{description}</CardDescription>}
      </CardHeader>
      <CardContent className="px-3 sm:px-6">{children}</CardContent>
    </Card>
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

export default function Overview({ state, user, asOf, onGo, onOpenRequest }) {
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
    return { matches, status, companies, holds, demand, outcome, asks };
  }, [state, asOf]);

  const { sorted, sort, toggle } = useSortable(data.matches, tableGetters, { key: 'id', dir: 'asc' });
  const total = state.portfolioRequests.length;
  const heldTotal = data.holds.reduce((n, h) => n + h.count, 0);

  return (
    <div className="space-y-5">
      <KpiStrip state={state} user={user} asOf={asOf} onGo={onGo} />

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3 *:min-w-0">
        <ChartCard title="Requests by status" description="Every founder request in the portfolio.">
          <ChartContainer config={statusConfig} className="mx-auto aspect-square h-[230px]">
            <PieChart>
              <ChartTooltip cursor={false} content={<ChartTooltipContent hideLabel nameKey="key" />} />
              <Pie data={data.status} dataKey="count" nameKey="key" innerRadius={62} outerRadius={92} strokeWidth={3} stroke="var(--card)">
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
              <ChartLegend content={<ChartLegendContent nameKey="key" />} className="flex-wrap gap-x-3 gap-y-1 text-xs" />
            </PieChart>
          </ChartContainer>
        </ChartCard>

        <ChartCard title="Why people are held back" description={`${heldTotal} hold${heldTotal === 1 ? '' : 's'} across all requests. The rules always win over a high fit score.`}>
          <ChartContainer config={holdConfig} className="w-full" style={{ height: barHeight(data.holds.length) }}>
            <BarChart data={data.holds} layout="vertical" margin={{ left: 4, right: 28 }}>
              <XAxis type="number" hide allowDecimals={false} />
              <YAxis dataKey="reason" type="category" width={150} tickLine={false} axisLine={false} tick={{ fontSize: 11 }} />
              <ChartTooltip cursor={false} content={<ChartTooltipContent hideIndicator />} />
              <Bar dataKey="count" fill="var(--color-count)" radius={4} barSize={16}>
                <LabelList dataKey="count" position="right" className="fill-foreground" fontSize={11} />
              </Bar>
            </BarChart>
          </ChartContainer>
        </ChartCard>

        <ChartCard
          title="Unmet demand"
          description="Topics executives asked about that no portfolio company covers yet. A sourcing signal."
          className="md:col-span-2 xl:col-span-1"
        >
          {data.demand.length === 0 ? (
            <p className="text-sm text-muted-foreground py-10 text-center">No unmet demand in the current notes.</p>
          ) : (
            <ChartContainer config={demandConfig} className="w-full" style={{ height: barHeight(data.demand.length) }}>
              <BarChart data={data.demand} layout="vertical" margin={{ left: 4, right: 28 }}>
                <XAxis type="number" hide allowDecimals={false} />
                <YAxis dataKey="topic" type="category" width={150} tickLine={false} axisLine={false} tick={{ fontSize: 11 }} />
                <ChartTooltip cursor={false} content={<ChartTooltipContent hideIndicator />} />
                <Bar dataKey="count" fill="var(--color-count)" radius={4} barSize={16}>
                  <LabelList dataKey="count" position="right" className="fill-foreground" fontSize={11} />
                </Bar>
              </BarChart>
            </ChartContainer>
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
          <ChartContainer config={clearedConfig} className="h-[300px] w-full">
            <BarChart data={data.companies} margin={{ top: 8, left: -18, right: 4 }}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="company" tickLine={false} axisLine={false} interval={0} angle={-35} textAnchor="end" height={64} tick={{ fontSize: 11 }} />
              <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 11 }} />
              <ChartTooltip cursor={{ fill: 'var(--muted)' }} content={<ChartTooltipContent />} />
              <ChartLegend content={<ChartLegendContent />} />
              <Bar dataKey="cleared" stackId="a" fill="var(--color-cleared)" />
              <Bar dataKey="held" stackId="a" fill="var(--color-held)" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ChartContainer>
        </ChartCard>

        <ChartCard title="Intro outcomes so far" description="From the engagement history, including intros approved here.">
          <ChartContainer config={outcomeConfig} className="w-full" style={{ height: barHeight(data.outcome.length) }}>
            <BarChart data={data.outcome} layout="vertical" margin={{ left: 4, right: 28 }}>
              <XAxis type="number" hide allowDecimals={false} />
              <YAxis dataKey="status" type="category" width={118} tickLine={false} axisLine={false} tick={{ fontSize: 11 }} />
              <ChartTooltip cursor={false} content={<ChartTooltipContent hideIndicator />} />
              <Bar dataKey="count" radius={4} barSize={16}>
                {data.outcome.map((o) => <Cell key={o.status} fill={o.fill} />)}
                <LabelList dataKey="count" position="right" className="fill-foreground" fontSize={11} />
              </Bar>
            </BarChart>
          </ChartContainer>
        </ChartCard>
      </div>

      <Card className="gap-0 py-0 overflow-hidden min-w-0">
        <div className="px-5 py-4 border-b border-border">
          <h2 className="text-sm font-semibold">All requests</h2>
          <p className="text-xs text-muted-foreground">Click a column to sort. Click a row to open it in Requests &amp; matching.</p>
        </div>
        <Table>
          <TableHeader className="bg-muted/40">
            <TableRow>
              <SortHead label="ID" col="id" sort={sort} onSort={toggle} className="pl-5" />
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
            {sorted.map((m) => {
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
                  <TableCell className="pl-5 font-mono text-xs">{r['Request ID']}</TableCell>
                  <TableCell className="font-medium">{m.company.Name}</TableCell>
                  <TableCell className="hidden md:table-cell text-muted-foreground">{r['Request Type']}</TableCell>
                  <TableCell><StatusBadge tone={requestStatusTone(r.Status)}>{r.Status}</StatusBadge></TableCell>
                  <TableCell className="hidden lg:table-cell text-muted-foreground">{r.Owner}</TableCell>
                  <TableCell className="text-right tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">{m.eligible.length}</TableCell>
                  <TableCell className="hidden sm:table-cell tabular-nums text-rose-700 dark:text-rose-400">{m.blockedRelevant.length}</TableCell>
                  <TableCell className="hidden md:table-cell">
                    <div className="flex items-center gap-2 min-w-28">
                      <div className="h-1.5 flex-1 rounded-full bg-muted overflow-hidden">
                        <div className="h-full rounded-full bg-emerald-500" style={{ width: `${best}%` }} />
                      </div>
                      <span className="text-xs tabular-nums text-muted-foreground w-6 text-right">{best || '–'}</span>
                    </div>
                  </TableCell>
                  <TableCell className="pr-3"><ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" /></TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
