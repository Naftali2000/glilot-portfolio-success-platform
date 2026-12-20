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
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Send className="w-4 h-4 text-emerald-600" />
              Simulated Obert Outbound Queue & Outcome Callbacks
            </h2>
            <p className="text-xs text-slate-500 mt-1 max-w-3xl">
              No real emails are sent. Only the partner who owns the relationship can approve an intro; the server re-checks every guardrail at approval time. Each approved intro gets an <strong>idempotency key</strong> and an Engagement History row, so it can never be exported twice. Marking an item <strong>Meeting Booked</strong> reveals the executive to the founder.
            </p>
          </div>
          <div className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700">
            {obertQueue.length} item{obertQueue.length === 1 ? '' : 's'}
          </div>
        </div>
      </div>

      {error && <div className="bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-lg px-3 py-2">{error}</div>}

      {obertQueue.length === 0 ? (
        <div className="bg-white rounded-xl border border-dashed border-slate-300 p-10 text-center space-y-2">
          <ShieldAlert className="w-8 h-8 text-slate-400 mx-auto" />
          <div className="text-sm font-semibold text-slate-700">Obert Export Queue is Empty</div>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Go to the <strong>Request Triage &amp; Matching</strong> tab, select an eligible executive match, review the AI-generated outreach draft, and click <strong>Approve</strong> (or send it to the owner for approval).
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {obertQueue.map((item) => (
            <div key={item.id} className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-900 text-white">
                      {item.id}
                    </span>
                    <span className="text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                      {item.portfolioName} ({item.requestId})
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                    <span className="text-sm font-bold text-slate-900">
                      {item.executiveName}
                    </span>
                    <span className="text-xs text-slate-500">
                      ({item.executiveRole}, {item.executiveCompany})
                    </span>
                  </div>
                  <div className="text-xs text-slate-500">
                    Owner: <strong>{item.relationshipOwner}</strong>
                    {item.approvedBy && <> · Approved by {item.approvedBy}</>}
                    {item.engagementId && <> · Engagement {item.engagementId}</>} · Idempotency Key:{' '}
                    <code className="bg-slate-100 px-1.5 py-0.5 rounded text-[11px] text-slate-700">
                      {item.idempotencyKey}
                    </code>
                  </div>
                </div>

                {item.status === 'Awaiting approval' || item.status === 'Rejected' ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={`text-[11px] font-semibold px-2 py-1 rounded ${item.status === 'Rejected' ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-800'}`}>
                      {item.status === 'Rejected' ? 'Rejected by owner' : `Waiting for ${item.relationshipOwner}`}
                    </span>
                    {item.status === 'Awaiting approval' && user.partner === item.relationshipOwner && (
                      <>
                        <button type="button" onClick={() => run(() => onDecide(item.id, 'approve'))} className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-emerald-600 text-white">
                          Approve
                        </button>
                        <button type="button" onClick={() => run(() => onDecide(item.id, 'reject'))} className="px-2.5 py-1 rounded-md text-[11px] font-semibold border border-slate-300 text-slate-700">
                          Reject
                        </button>
                      </>
                    )}
                  </div>
                ) : (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-slate-500 mr-1 flex items-center gap-1">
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
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
                )}
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs space-y-1">
                <div className="font-semibold text-slate-800">Subject: {item.subject}</div>
                <p className="text-slate-600 whitespace-pre-line">{item.body}</p>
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
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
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
