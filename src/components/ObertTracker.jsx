import React, { useState } from 'react';
import {
  Send,
  CheckCircle2,
  Code2,
  ShieldAlert,
  ArrowRight,
  RefreshCw
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle, EmptyDescription } from '@/components/ui/empty';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import StatusBadge from './StatusBadge';
import { Table, TableBody, TableCell, TableHeader, TableRow } from '@/components/ui/table';
import { useSortable, SortHead } from './sortable';

const OBERT_GETTERS = {
  id: (q) => q.id,
  company: (q) => q.portfolioName,
  exec: (q) => q.executiveName,
  owner: (q) => q.relationshipOwner,
  status: (q) => q.status,
  updated: (q) => q.updatedAt || q.createdAt || ''
};

function obertTone(st) {
  if (st === 'Meeting Booked') return 'success';
  if (st === 'Awaiting approval' || st === 'Replied') return 'warning';
  if (st === 'Rejected' || st === 'Declined') return 'danger';
  if (st === 'Queued' || st === 'Sent') return 'info';
  return 'neutral';
}

const STATUS_FLOW = ['Queued', 'Sent', 'Replied', 'Meeting Booked', 'Declined'];

export default function ObertTracker({ obertQueue, user, onDecide, onUpdateObertStatus, onGoToTriage }) {
  const [expandedPayloadId, setExpandedPayloadId] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const { sorted, sort, toggle } = useSortable(obertQueue, OBERT_GETTERS, { key: 'updated', dir: 'desc' });
  const selected = obertQueue.find((q) => q.id === selectedId) || sorted[0] || null;
  const [error, setError] = useState('');
  const run = async (fn) => {
    setError('');
    try {
      await fn();
    } catch (err) {
      setError(err.reasons?.length ? `${err.message}: ${err.reasons.join(' ')}` : err.message);
    }
  };

  const renderItem = (item) => (
            <Card key={item.id} className="gap-3 p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge className="font-mono">{item.id}</StatusBadge>
                    <StatusBadge tone="success">
                      {item.portfolioName} ({item.requestId})
                    </StatusBadge>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                    <span className="text-sm font-bold text-foreground">
                      {item.executiveName}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      ({item.executiveRole}, {item.executiveCompany})
                    </span>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    Owner: <strong>{item.relationshipOwner}</strong>
                    {item.approvedBy && <> · Approved by {item.approvedBy}</>}
                    {item.engagementId && <> · Engagement {item.engagementId}</>} · Idempotency Key:{' '}
                    <code className="bg-muted px-1.5 py-0.5 rounded-sm text-[11px] text-foreground/80">
                      {item.idempotencyKey}
                    </code>
                  </div>
                </div>

                {item.status === 'Awaiting approval' || item.status === 'Rejected' ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <StatusBadge tone={item.status === 'Rejected' ? 'danger' : 'warning'}>
                      {item.status === 'Rejected' ? 'Rejected by owner' : `Waiting for ${item.relationshipOwner}`}
                    </StatusBadge>
                    {item.status === 'Awaiting approval' && user.partner === item.relationshipOwner && (
                      <>
                        <Button type="button" size="sm" onClick={() => run(() => onDecide(item.id, 'approve'))}>
                          Approve
                        </Button>
                        <Button type="button" size="sm" variant="outline" onClick={() => run(() => onDecide(item.id, 'reject'))}>
                          Reject
                        </Button>
                      </>
                    )}
                  </div>
                ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-muted-foreground flex items-center gap-1">
                    <RefreshCw className="size-3" /> Simulate Obert reply:
                  </span>
                  <ToggleGroup
                    type="single"
                    variant="outline"
                    size="sm"
                    value={item.status}
                    onValueChange={(st) => st && st !== item.status && run(() => onUpdateObertStatus(item.id, st))}
                    aria-label="Obert status"
                    className="flex-wrap"
                  >
                    {STATUS_FLOW.map((st) => (
                      <ToggleGroupItem
                        key={st}
                        value={st}
                        className={
                          st === 'Meeting Booked'
                            ? 'data-[state=on]:bg-primary data-[state=on]:text-primary-foreground'
                            : st === 'Declined'
                            ? 'data-[state=on]:bg-muted data-[state=on]:text-foreground'
                            : 'data-[state=on]:bg-primary data-[state=on]:text-primary-foreground'
                        }
                      >
                        {st}
                      </ToggleGroupItem>
                    ))}
                  </ToggleGroup>
                </div>
                )}
              </div>

              <div className="bg-muted/50 border border-border rounded-lg p-3 text-xs space-y-1">
                <div className="font-semibold text-foreground/90">Subject: {item.subject}</div>
                <p className="text-muted-foreground whitespace-pre-line">{item.body}</p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-2 text-[11px] text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>
                    Duplicate protection active for ({item.portfolioId}, {item.executiveId}).
                    {item.status === 'Meeting Booked' && ' Now visible to the founder.'}
                  </span>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  aria-expanded={expandedPayloadId === item.id}
                  onClick={() => setExpandedPayloadId(expandedPayloadId === item.id ? null : item.id)}
                  className="text-muted-foreground"
                >
                  <Code2 />
                  {expandedPayloadId === item.id ? 'Hide Obert payload' : item.status === 'Awaiting approval' ? 'Preview Obert payload (sent on approval)' : 'Show Obert payload'}
                </Button>
              </div>

              {expandedPayloadId === item.id && (
                <pre className="bg-slate-950 text-emerald-300 text-[11px] p-3.5 rounded-lg overflow-x-auto">
                  {JSON.stringify(item.webhookPayload, null, 2)}
                </pre>
              )}
            </Card>
  );

  return (
    <div className="space-y-4">
      <Card className="p-5 gap-0">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-foreground flex items-center gap-2">
              <Send className="w-4 h-4 text-emerald-600" />
              Outreach queue (simulated Obert export)
            </h2>
            <p className="text-xs text-muted-foreground mt-1 max-w-3xl">
              No real emails are sent. Only the partner who owns the relationship can approve an intro; the server re-checks every guardrail at approval time. Each approved intro gets an <strong>idempotency key</strong> and an Engagement History row, so it can never be exported twice. Marking an item <strong>Meeting Booked</strong> reveals the executive to the founder.
            </p>
          </div>
          <StatusBadge className="text-sm px-3 py-1">
            {obertQueue.length} item{obertQueue.length === 1 ? '' : 's'}
          </StatusBadge>
        </div>
      </Card>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {obertQueue.length === 0 ? (
        <Card className="border-dashed">
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon"><Send /></EmptyMedia>
              <EmptyTitle>No intros drafted yet</EmptyTitle>
              <EmptyDescription>
                This queue fills as the team works. Every intro drafted in <strong>Requests &amp; matching</strong> waits here for the
                partner who owns the relationship, then goes out through Obert.
              </EmptyDescription>
            </EmptyHeader>
            <ol className="text-left text-xs text-muted-foreground space-y-1 list-decimal list-inside max-w-sm">
              <li>As <strong className="text-foreground font-medium">Partner B</strong>, open <span className="font-mono">R01</span> and draft an intro to <span className="font-mono">E01</span>.</li>
              <li>Sign in as <strong className="text-foreground font-medium">Partner A</strong>, who owns that relationship, and approve it.</li>
              <li>Mark the reply <strong className="text-foreground font-medium">Meeting Booked</strong>. AccessPilot now sees the name.</li>
            </ol>
            {onGoToTriage && (
              <Button type="button" variant="outline" size="sm" onClick={onGoToTriage}>Open Requests &amp; matching</Button>
            )}
          </Empty>
        </Card>
      ) : (
        <div className="space-y-3">
          <Card className="hidden md:flex gap-0 py-0 overflow-hidden">
            <Table>
              <TableHeader className="bg-muted/40">
                <TableRow>
                  <SortHead label="Item" col="id" sort={sort} onSort={toggle} className="pl-5" />
                  <SortHead label="Company" col="company" sort={sort} onSort={toggle} />
                  <SortHead label="Executive" col="exec" sort={sort} onSort={toggle} />
                  <SortHead label="Owner" col="owner" sort={sort} onSort={toggle} />
                  <SortHead label="Status" col="status" sort={sort} onSort={toggle} />
                  <SortHead label="Updated" col="updated" sort={sort} onSort={toggle} className="hidden lg:table-cell" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {sorted.map((item) => (
                  <TableRow
                    key={item.id}
                    tabIndex={0}
                    aria-selected={selected?.id === item.id}
                    data-state={selected?.id === item.id ? 'selected' : undefined}
                    onClick={() => setSelectedId(item.id)}
                    onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), setSelectedId(item.id))}
                    className="cursor-pointer focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    <TableCell className="pl-5 font-mono text-xs">{item.id}</TableCell>
                    <TableCell>
                      <div className="font-medium">{item.portfolioName}</div>
                      <div className="text-[11px] text-muted-foreground">{item.requestId}</div>
                    </TableCell>
                    <TableCell>
                      <div className="font-medium">{item.executiveName}</div>
                      <div className="text-[11px] text-muted-foreground truncate max-w-56">{item.executiveRole}, {item.executiveCompany}</div>
                    </TableCell>
                    <TableCell className="text-muted-foreground">{item.relationshipOwner}</TableCell>
                    <TableCell><StatusBadge tone={obertTone(item.status)}>{item.status}</StatusBadge></TableCell>
                    <TableCell className="hidden lg:table-cell text-xs text-muted-foreground tabular-nums">{(item.updatedAt || item.createdAt || '').slice(0, 10)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
          {selected && <div className="hidden md:block">{renderItem(selected)}</div>}
          <div className="md:hidden space-y-3">{obertQueue.map((item) => renderItem(item))}</div>
        </div>
      )}
    </div>
  );
}
