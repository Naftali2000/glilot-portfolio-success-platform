import React, { useState } from 'react';
import {
  Send,
  CheckCircle2,
  Code2,
  ShieldAlert,
  ArrowRight,
  RefreshCw
} from 'lucide-react';

const STATUS_FLOW = ['Queued', 'Sent', 'Replied', 'Meeting Booked', 'Declined'];

export default function ObertTracker({ obertQueue, user, onDecide, onUpdateObertStatus }) {
  const [expandedPayloadId, setExpandedPayloadId] = useState(null);
  const [error, setError] = useState('');
  const run = async (fn) => {
    setError('');
    try {
      await fn();
    } catch (err) {
      setError(err.reasons?.length ? `${err.message}: ${err.reasons.join(' ')}` : err.message);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-card rounded-xl border border-border p-5 shadow-xs">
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
          <div className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-muted text-foreground/80">
            {obertQueue.length} item{obertQueue.length === 1 ? '' : 's'}
          </div>
        </div>
      </div>

      {error && <div className="bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-lg px-3 py-2">{error}</div>}

      {obertQueue.length === 0 ? (
        <div className="bg-card rounded-xl border border-dashed border-input p-10 text-center space-y-2">
          <ShieldAlert className="w-8 h-8 text-slate-400 mx-auto" />
          <div className="text-sm font-semibold text-foreground/80">Nothing queued yet</div>
          <p className="text-xs text-muted-foreground max-w-md mx-auto">
            Go to the <strong>Requests &amp; matching</strong> tab, select an eligible executive match, review the AI-generated outreach draft, and click <strong>Approve</strong> (or send it to the owner for approval).
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {obertQueue.map((item) => (
            <div key={item.id} className="bg-card rounded-xl border border-border shadow-xs p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-sm bg-slate-900 text-white">
                      {item.id}
                    </span>
                    <span className="text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-sm">
                      {item.portfolioName} ({item.requestId})
                    </span>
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
                    <span className={`text-[11px] font-semibold px-2 py-1 rounded-sm ${item.status === 'Rejected' ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-800'}`}>
                      {item.status === 'Rejected' ? 'Rejected by owner' : `Waiting for ${item.relationshipOwner}`}
                    </span>
                    {item.status === 'Awaiting approval' && user.partner === item.relationshipOwner && (
                      <>
                        <button type="button" onClick={() => run(() => onDecide(item.id, 'approve'))} className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-emerald-600 text-white">
                          Approve
                        </button>
                        <button type="button" onClick={() => run(() => onDecide(item.id, 'reject'))} className="px-2.5 py-1 rounded-md text-[11px] font-semibold border border-input text-foreground/80">
                          Reject
                        </button>
                      </>
                    )}
                  </div>
                ) : (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-muted-foreground mr-1 flex items-center gap-1">
                    <RefreshCw className="w-3 h-3" /> Simulate Callback:
                  </span>
                  {STATUS_FLOW.map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => run(() => onUpdateObertStatus(item.id, st))}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition border ${
                        item.status === st
                          ? st === 'Meeting Booked'
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : st === 'Declined'
                            ? 'bg-rose-600 text-white border-rose-600'
                            : 'bg-slate-900 text-white border-slate-900'
                          : 'bg-card text-muted-foreground border-border hover:bg-muted/50'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
                )}
              </div>

              <div className="bg-muted/50 border border-border rounded-lg p-3 text-xs space-y-1">
                <div className="font-semibold text-foreground/90">Subject: {item.subject}</div>
                <p className="text-muted-foreground whitespace-pre-line">{item.body}</p>
              </div>

              <div className="flex items-center justify-between pt-1">
                <div className="flex items-center gap-2 text-[11px] text-emerald-700">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>
                    Duplicate protection active for ({item.portfolioId}, {item.executiveId}).
                    {item.status === 'Meeting Booked' && ' Now visible to the founder.'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setExpandedPayloadId(expandedPayloadId === item.id ? null : item.id)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
                >
                  <Code2 className="w-3.5 h-3.5" />
                  {expandedPayloadId === item.id ? 'Hide JSON Payload' : 'Inspect Obert JSON Payload'}
                </button>
              </div>

              {expandedPayloadId === item.id && (
                <pre className="bg-slate-950 text-emerald-300 text-[11px] p-3.5 rounded-lg overflow-x-auto">
                  {JSON.stringify(item.webhookPayload, null, 2)}
                </pre>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
