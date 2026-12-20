import React, { useState, useMemo, useEffect } from 'react';
import {
  Sparkles,
  ShieldAlert,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Send,
  FileText,
  ChevronDown,
  ChevronUp,
  UserCheck,
  Search,
  Copy
} from 'lucide-react';
import { matchRequestAgainstNetwork, buildDeterministicDraft, makeContext } from '../engine/matchingEngine';
import { api } from '../api';

const REQUEST_STATUSES = ['New', 'In review', 'Needs clarification', 'Matched', 'Completed'];
const OWNERS = ['Unassigned', 'Partner A', 'Partner B', 'Partner C'];

function StepBadge({ n }) {
  return (
    <span className="w-5 h-5 rounded-full bg-slate-900 text-white text-[11px] font-semibold flex items-center justify-center tabular-nums" aria-hidden="true">
      {n}
    </span>
  );
}

function StepLabel({ n, text }) {
  return (
    <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
      <StepBadge n={n} />
      {text}
    </div>
  );
}

export default function InternalConsole({
  state,
  user,
  asOf,
  onUpdateRequest,
  onSubmitOutreach,
  onTokenUsage
}) {
  const selectedPartner = user.partner === 'Admin' ? 'All' : user.partner;
  const [selectedReqId, setSelectedReqId] = useState(state.portfolioRequests[0]?.['Request ID'] || '');
  const [mineOnly, setMineOnly] = useState(false);
  const [submitResult, setSubmitResult] = useState(null);
  const [statusFilter, setStatusFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedExecId, setExpandedExecId] = useState(null);
  const [aiAnalysisMap, setAiAnalysisMap] = useState({});
  const [analyzingReq, setAnalyzingReq] = useState(false);

  // Outreach Composer State
  const [composerTarget, setComposerTarget] = useState(null); // evalItem
  const [draftTone, setDraftTone] = useState('Warm & Executive');
  const [draftData, setDraftData] = useState(null);
  const [draftLoading, setDraftLoading] = useState(false);
  const [draftSource, setDraftSource] = useState('');
  const [copiedToast, setCopiedToast] = useState(false);


  const enrichedRequests = useMemo(() => {
    const ctx = makeContext(state, asOf);
    return state.portfolioRequests.map((req) => matchRequestAgainstNetwork(req, state, ctx));
  }, [state, asOf]);

  const filteredRequests = useMemo(() => {
    return enrichedRequests.filter((item) => {
      const r = item.request;
      if (mineOnly && selectedPartner !== 'All' && r.Owner !== selectedPartner && r.Owner !== 'Unassigned') {
        return false;
      }
      if (statusFilter !== 'All' && r.Status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = `${r['Request ID']} ${item.company.Name} ${r['Request Type']} ${r.Details}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [enrichedRequests, selectedPartner, mineOnly, statusFilter, searchQuery]);

  const currentMatch =
    enrichedRequests.find((m) => m.request['Request ID'] === selectedReqId) || filteredRequests[0] || null;

  async function handleRunAiAnalysis() {
    if (!currentMatch) return;
    const reqId = currentMatch.request['Request ID'];
    setAnalyzingReq(true);

    let liveResp = { live: false, reason: 'AI unavailable' };
    try {
      liveResp = await api.ai('analyze', { requestId: reqId, asOf });
      if (liveResp.live) onTokenUsage?.({ modelUsed: liveResp.modelUsed, ...liveResp.usage });
    } catch (err) {
      liveResp = { live: false, reason: err.message };
    }
    if (liveResp.live && liveResp.result) {
      setAiAnalysisMap((prev) => ({
        ...prev,
        [reqId]: { ...liveResp.result, source: `AI (${liveResp.modelUsed}) · ${liveResp.latencyMs}ms` }
      }));
    } else {
      // Crisp deterministic fallback synthesis
      const top = currentMatch.eligible[0];
      const topBlocked = currentMatch.blockedRelevant[0];
      setAiAnalysisMap((prev) => ({
        ...prev,
        [reqId]: {
          source: `Rule-based summary (${liveResp.reason || 'AI off'})`,
          executiveSummary: top
            ? `Found ${currentMatch.eligible.length} guardrail-cleared executive(s) for ${currentMatch.company.Name}. Top match is ${top.executive.Name} (${top.executive.Role}, ${top.executive.Company}) via ${top.executive['Relationship Owner']}.`
            : `No fresh guardrail-cleared executives remain for ${currentMatch.company.Name}; ${currentMatch.inFlightCount} relevant introduction(s) are already in flight or blocked by network guardrails.`,
          intakeQuality: {
            status: currentMatch.eligible.length === 0 || currentMatch.request.Status === 'Needs clarification' ? 'Needs Clarification' : 'Clear',
            missingDetails:
              currentMatch.eligible.length === 0
                ? [
                    'Confirm whether founder is open to adjacent buyer titles or broader vertical scope.',
                    'Verify if existing pending/booked intros cover immediate timing needs.'
                  ]
                : []
          },
          candidateInsights: currentMatch.eligible.slice(0, 3).map((m) => ({
            executiveId: m.executive['Executive ID'],
            fitVerdict: m.score >= 85 ? 'Strong Match' : m.eligibilityStatus === 'CAUTION' ? 'Conditional' : 'Good Match',
            rationale: `${m.reasons.join('. ')}. Latest note (${m.latestNote['Note ID']}): "${m.latestNote.Notes}"`,
            recommendedAngle: `Lead via ${m.executive['Relationship Owner']} referencing ${m.latestNote['Note ID']} (${m.latestNote.Date}).`
          })),
          strategicWarning: topBlocked
            ? `Guardrail caught ${topBlocked.executive.Name} (${topBlocked.guardrails
                .filter((g) => g.severity === 'BLOCK')
                .map((g) => g.label)
                .join(', ')}) — prevented duplicate or unwanted outreach.`
            : 'No blocked high-relevance executives detected for this request.'
        }
      }));
    }
    setAnalyzingReq(false);
  }

  async function openComposer(evalItem, toneOverride) {
    if (!currentMatch) return;
    const tone = toneOverride || draftTone;
    setComposerTarget(evalItem);
    setDraftLoading(true);

    let liveResp = { live: false };
    try {
      liveResp = await api.ai('draft', { requestId: currentMatch.request['Request ID'], executiveId: evalItem.executive['Executive ID'], tone, asOf });
      if (liveResp.live) onTokenUsage?.({ modelUsed: liveResp.modelUsed, ...liveResp.usage });
    } catch (err) {
      liveResp = { live: false, reason: err.message };
    }
    setSubmitResult(null);

    if (liveResp.live && liveResp.result) {
      setDraftData(liveResp.result);
      setDraftSource(`AI draft (${liveResp.modelUsed}) · ${liveResp.latencyMs}ms`);
    } else {
      setDraftData(buildDeterministicDraft(currentMatch.request, currentMatch.company, evalItem, tone));
      setDraftSource(`Template draft${liveResp.reason ? ` (${liveResp.reason})` : ''}`);
    }
    setDraftLoading(false);
  }

  const isOwner = composerTarget && user.partner === composerTarget.executive['Relationship Owner'];

  async function handleApproveToObert() {
    if (!currentMatch || !composerTarget || !draftData) return;
    try {
      const out = await onSubmitOutreach({
        requestId: currentMatch.request['Request ID'],
        executiveId: composerTarget.executive['Executive ID'],
        subject: draftData.subject,
        body: draftData.body,
        citations: draftData.citationsUsed
      });
      setSubmitResult({ ok: true, status: out.item.status });
      setComposerTarget(null);
      setDraftData(null);
    } catch (err) {
      setSubmitResult({ ok: false, message: err.message, reasons: err.reasons });
    }
  }

  function handleCopyDraft() {
    if (!draftData) return;
    navigator.clipboard?.writeText(`Subject: ${draftData.subject}\n\n${draftData.body}`);
    setCopiedToast(true);
    setTimeout(() => setCopiedToast(false), 1800);
  }

  const activeAiAnalysis = currentMatch ? aiAnalysisMap[currentMatch.request['Request ID']] : null;

  return (
    <div className="grid lg:grid-cols-12 gap-5 items-start">
      {/* LEFT PANE: Portfolio Request Triage Queue */}
      <div className="lg:col-span-4 lg:sticky lg:top-20 bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 space-y-3 bg-slate-50/70">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">
              Founder Requests ({filteredRequests.length})
            </h2>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="text-xs border border-slate-300 rounded-md px-2 py-1 bg-white text-slate-700"
            >
              <option value="All">All Statuses</option>
              {REQUEST_STATUSES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
          {selectedPartner !== 'All' && (
            <label className="flex items-center gap-1.5 text-xs text-slate-600">
              <input type="checkbox" checked={mineOnly} onChange={(e) => setMineOnly(e.target.checked)} />
              Only requests owned by {selectedPartner} or unassigned
            </label>
          )}
          {submitResult?.ok && (
            <div className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5">
              {submitResult.status === 'Queued' ? 'Approved and queued to Obert.' : 'Sent to the relationship owner for approval.'}
            </div>
          )}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter by company, ID, or keyword..."
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-300 bg-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
            />
          </div>
        </div>

        <div className="divide-y divide-slate-100 max-h-[72vh] overflow-y-auto scrollbar-thin">
          {filteredRequests.map((item) => {
            const r = item.request;
            const isSelected = currentMatch?.request['Request ID'] === r['Request ID'];
            return (
              <button
                key={r['Request ID']}
                type="button"
                onClick={() => {
                  setSelectedReqId(r['Request ID']);
                  setComposerTarget(null);
                }}
                className={`w-full text-left p-3.5 transition ${
                  isSelected
                    ? 'bg-emerald-50/80 border-l-4 border-l-emerald-600'
                    : 'hover:bg-slate-50 border-l-4 border-l-transparent'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-[11px] font-bold text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded-sm">
                      {r['Request ID']}
                    </span>
                    <span className="text-xs font-bold text-slate-900">{item.company.Name}</span>
                  </div>
                  <span
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                      r.Status === 'Needs clarification'
                        ? 'bg-amber-100 text-amber-800'
                        : r.Status === 'New'
                        ? 'bg-sky-100 text-sky-800'
                        : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {r.Status}
                  </span>
                </div>
                <p className="text-xs text-slate-600 line-clamp-2 mt-1.5">{r.Details}</p>
                <div className="flex flex-wrap items-center justify-between gap-2 mt-2 text-[11px]">
                  <span className="text-slate-500">
                    {r['Request Type']} · {r['Desired Timing']}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded-sm border border-emerald-200">
                      {item.eligible.length} match{item.eligible.length === 1 ? '' : 'es'}
                    </span>
                    {item.blockedRelevant.length > 0 && (
                      <span className="font-semibold text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded-sm border border-rose-200">
                        {item.blockedRelevant.length} blocked
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* RIGHT PANE: Match Analysis, Guardrail Inspector & Outreach Composer */}
      <div className="lg:col-span-8 space-y-4">
        {!currentMatch ? (
          <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
            Select a portfolio request from the left queue to inspect matches and guardrails.
          </div>
        ) : (
          <>
            {/* Selected Request Control Header */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-4">
              <StepLabel n={1} text="What the founder asked for" />
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-sm bg-slate-900 text-white">
                      {currentMatch.request['Request ID']}
                    </span>
                    <span className="text-sm font-bold text-slate-900">
                      {currentMatch.company.Name} ({currentMatch.company['Portfolio ID']})
                    </span>
                    <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200">
                      {currentMatch.request['Request Type']}
                    </span>
                    <span className="text-xs text-slate-500">
                      Target: <strong>{currentMatch.request['Desired Timing']}</strong>
                    </span>
                  </div>
                  <p className="text-sm text-slate-800 font-medium pt-1">
                    {currentMatch.request.Details}
                  </p>
                  <p className="text-xs text-slate-500">
                    Product: {currentMatch.company['Product And Use Case']} · Ideal Buyer: {currentMatch.company['Target Buyer']}
                  </p>
                </div>

                {/* Live Triage Controls */}
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Update Request Status"
                    value={currentMatch.request.Status}
                    onChange={(e) =>
                      onUpdateRequest(currentMatch.request['Request ID'], { Status: e.target.value })
                    }
                    className="text-xs font-medium border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white"
                  >
                    {REQUEST_STATUSES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>

                  <select
                    aria-label="Assign Request Owner"
                    value={currentMatch.request.Owner}
                    onChange={(e) =>
                      onUpdateRequest(currentMatch.request['Request ID'], { Owner: e.target.value })
                    }
                    className="text-xs font-medium border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white"
                  >
                    {OWNERS.map((o) => (
                      <option key={o} value={o}>{o}</option>
                    ))}
                  </select>

                  <button
                    type="button"
                    disabled={analyzingReq}
                    onClick={handleRunAiAnalysis}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-glilot-navy hover:bg-slate-800 text-white text-xs font-semibold shadow-xs transition disabled:opacity-60"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                    {analyzingReq ? 'Analyzing…' : 'Analyze with AI'}
                  </button>
                </div>
              </div>

              {currentMatch.request.Owner === 'Unassigned' && (
                <div className="bg-sky-50 border border-sky-200 rounded-lg px-3 py-2 text-xs text-sky-900 flex items-center justify-between gap-2">
                  <span>
                    <UserCheck className="w-3.5 h-3.5 inline mr-1 text-sky-600" />
                    Auto-Routing Recommendation: Assign to <strong>{currentMatch.recommendedOwner}</strong> (owns top matched executive relationship).
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateRequest(currentMatch.request['Request ID'], {
                        Owner: currentMatch.recommendedOwner,
                        Status: 'In review'
                      })
                    }
                    className="font-semibold text-sky-800 hover:underline shrink-0"
                  >
                    Assign Now
                  </button>
                </div>
              )}

              {/* Gemini Strategic Analysis Output */}
              {activeAiAnalysis && (
                <div className="bg-linear-to-br from-emerald-50 to-slate-50 border border-emerald-200 rounded-xl p-4 space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-emerald-900 flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-emerald-600" />
                      AI Value Creation Synthesis
                    </span>
                    <span className="text-[11px] text-slate-500">{activeAiAnalysis.source}</span>
                  </div>
                  <p className="text-slate-800 leading-relaxed">{activeAiAnalysis.executiveSummary}</p>
                  {activeAiAnalysis.strategicWarning && (
                    <div className="bg-white/90 border border-amber-200 rounded-lg px-3 py-2 text-amber-900">
                      <strong>Guardrail Insight:</strong> {activeAiAnalysis.strategicWarning}
                    </div>
                  )}
                  {activeAiAnalysis.intakeQuality?.missingDetails?.length > 0 && (
                    <div className="bg-white/90 border border-sky-200 rounded-lg px-3 py-2 text-sky-900">
                      <strong>Founder Clarification Prompts:</strong>
                      <ul className="list-disc list-inside mt-1 space-y-0.5">
                        {activeAiAnalysis.intakeQuality.missingDetails.map((q, idx) => (
                          <li key={idx}>{q}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* ELIGIBLE & CAUTION MATCHES */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <StepBadge n={2} />
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  Who we can introduce ({currentMatch.eligible.length})
                </h3>
                <span className="text-[11px] text-slate-500">
                  Ranked by fit: recent notes, buyer role, industry and timing
                </span>
              </div>

              {currentMatch.eligible.length === 0 ? (
                <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-5 text-xs text-amber-950 space-y-1">
                  <div className="font-bold flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                    No executives are cleared for this request right now
                  </div>
                  <p>
                    All relevant executives in the current dataset are either already in flight (Pending / Meeting Booked), recently changed roles, or protected by commercial guardrails — see the <strong>Blocked / Suppressed Audit Log</strong> below. Recommend clarifying scope with the founder or sourcing net-new advisors.
                  </p>
                </div>
              ) : (
                currentMatch.eligible.map((m) => {
                  const ex = m.executive;
                  const isExpanded = expandedExecId === ex['Executive ID'];
                  const aiCard = activeAiAnalysis?.candidateInsights?.find(
                    (c) => c.executiveId === ex['Executive ID']
                  );
                  return (
                    <div
                      key={ex['Executive ID']}
                      className={`bg-white rounded-xl border shadow-xs p-4 space-y-3 ${
                        m.eligibilityStatus === 'CAUTION'
                          ? 'border-amber-300'
                          : 'border-slate-200'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-slate-900">{ex.Name}</span>
                            <span className="font-mono text-[11px] text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded-sm">
                              {ex['Executive ID']}
                            </span>
                            {ex.Tier === 'VIP' && (
                              <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                                VIP
                              </span>
                            )}
                            <span
                              className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                                m.eligibilityStatus === 'CAUTION'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-emerald-100 text-emerald-800'
                              }`}
                            >
                              {m.eligibilityStatus}
                            </span>
                          </div>
                          <div className="text-xs text-slate-600">
                            <strong>{ex.Role}</strong> at <strong>{ex.Company}</strong> · Owner:{' '}
                            <span className="font-medium text-slate-800">{ex['Relationship Owner']}</span> · Last touch: {ex['Last Interaction Date']}
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <div className="text-right">
                            <div className="text-lg font-extrabold text-emerald-700 leading-none">
                              {m.score}
                            </div>
                            <div className="text-[10px] text-slate-400 uppercase font-semibold">Fit Score</div>
                          </div>
                          <button
                            type="button"
                            onClick={() => openComposer(m)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs transition"
                          >
                            <Send className="w-3.5 h-3.5" />
                            Draft Outreach
                          </button>
                        </div>
                      </div>

                      {/* Guardrail Info / Caution Badges */}
                      {m.guardrails.length > 0 && (
                        <div className="space-y-1">
                          {m.guardrails.map((g, i) => (
                            <div
                              key={i}
                              className={`text-xs rounded-lg px-3 py-1.5 flex items-start gap-2 ${
                                g.severity === 'CAUTION'
                                  ? 'bg-amber-50 border border-amber-200 text-amber-900'
                                  : 'bg-sky-50 border border-sky-200 text-sky-900'
                              }`}
                            >
                              <span className="font-bold shrink-0">[{g.label}]</span>
                              <span>
                                {g.reason}{' '}
                                <span className="font-mono text-[10px] opacity-75">({g.citation})</span>
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Evidence & Citations */}
                      <div className="bg-slate-50 rounded-lg p-3 text-xs space-y-1.5 border border-slate-100">
                        <div className="text-slate-700">
                          <strong className="text-slate-900">Why Matched:</strong> {m.reasons.join(' · ')}
                        </div>
                        <div className="text-slate-600 italic">
                          Latest Note ({m.latestNote['Note ID']}, {m.latestNote.Date}): &ldquo;{m.latestNote.Notes}&rdquo;
                        </div>
                        {aiCard && (
                          <div className="pt-1.5 border-t border-slate-200 text-emerald-900">
                            <strong>Gemini Angle ({aiCard.fitVerdict}):</strong> {aiCard.recommendedAngle}
                          </div>
                        )}
                      </div>

                      {/* Expand Full Timeline */}
                      <button
                        type="button"
                        onClick={() => setExpandedExecId(isExpanded ? null : ex['Executive ID'])}
                        className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 inline-flex items-center gap-1"
                      >
                        <FileText className="w-3 h-3" />
                        {isExpanded ? 'Hide notes and history' : `Show ${m.execNotes.length} notes and history`}
                        {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                      </button>

                      {isExpanded && (
                        <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2 text-xs">
                          <div className="font-semibold text-slate-800">Chronological Meeting Notes</div>
                          {m.execNotes.map((n) => (
                            <div key={n['Note ID']} className="flex gap-2">
                              <span className="font-mono text-[11px] text-slate-500 shrink-0">
                                {n['Note ID']} ({n.Date}):
                              </span>
                              <span className="text-slate-700">{n.Notes}</span>
                            </div>
                          ))}
                          {m.samePortEngs.length > 0 && (
                            <div className="pt-2 border-t border-slate-200">
                              <div className="font-semibold text-slate-800 mb-1">
                                Prior Engagements with {currentMatch.company.Name}
                              </div>
                              {m.samePortEngs.map((e) => (
                                <div key={e['Engagement ID']} className="text-slate-700">
                                  <span className="font-mono text-[11px]">{e['Engagement ID']}</span> ({e.Date}) ·{' '}
                                  <strong>{e.Status}</strong>: {e.Notes}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* GUARDRAIL AUDIT LOG (SUPPRESSED / BLOCKED EXECUTIVES) */}
            {currentMatch.blockedRelevant.length > 0 && (
              <div className="bg-white rounded-xl border border-rose-200 shadow-xs overflow-hidden">
                <div className="bg-rose-50/80 px-4 py-3 border-b border-rose-200 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-rose-900 flex items-center gap-1.5">
                    <StepBadge n={3} />
                    <ShieldAlert className="w-4 h-4 text-rose-600" />
                    Held back, and why ({currentMatch.blockedRelevant.length})
                  </h3>
                  <span className="text-[11px] text-rose-700">
                    These rules always win over a high fit score
                  </span>
                </div>
                <div className="divide-y divide-rose-100">
                  {currentMatch.blockedRelevant.map((m) => (
                    <div key={m.executive['Executive ID']} className="p-3.5 text-xs space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-bold text-slate-900">{m.executive.Name}</span>{' '}
                          <span className="font-mono text-[11px] text-slate-500">({m.executive['Executive ID']})</span> ·{' '}
                          <span className="text-slate-600">
                            {m.executive.Role}, {m.executive.Company}
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-400">
                          Raw Signal Score: {m.score} (Suppressed)
                        </span>
                      </div>
                      <div className="space-y-1">
                        {m.guardrails
                          .filter((g) => g.severity === 'BLOCK')
                          .map((g, idx) => (
                            <div key={idx} className="text-rose-800 flex items-start gap-1.5">
                              <span className="font-semibold px-1.5 py-0.5 rounded-sm bg-rose-100 text-[10px] shrink-0">
                                {g.label}
                              </span>
                              <span>
                                {g.reason}{' '}
                                <span className="font-mono text-[10px] text-rose-600">[{g.citation}]</span>
                              </span>
                            </div>
                          ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* HUMAN-IN-THE-LOOP OUTREACH COMPOSER & OBERT APPROVAL */}
            {composerTarget && (
              <div className="bg-white rounded-2xl border-2 border-emerald-500 shadow-lg p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-emerald-600" />
                      Human-in-the-Loop Outreach Composer → Obert Queue
                    </h3>
                    <p className="text-xs text-slate-500">
                      From <strong>{composerTarget.executive['Relationship Owner']}</strong> to{' '}
                      <strong>{composerTarget.executive.Name}</strong> ({composerTarget.executive.Company}) ·{' '}
                      <span className="text-emerald-700 font-medium">{draftSource}</span>
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      value={draftTone}
                      onChange={(e) => {
                        setDraftTone(e.target.value);
                        openComposer(composerTarget, e.target.value);
                      }}
                      className="text-xs border border-slate-300 rounded-md px-2 py-1"
                    >
                      <option value="Warm & Executive">Tone: Warm &amp; Executive</option>
                      <option value="Concise & Direct">Tone: Concise &amp; Direct</option>
                      <option value="Technical Peer">Tone: Technical peer</option>
                      <option value="Non-commercial Check-in">Tone: Non-commercial check-in</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => setComposerTarget(null)}
                      className="text-xs text-slate-500 hover:text-slate-800 px-2 py-1"
                    >
                      Close
                    </button>
                  </div>
                </div>

                {draftLoading || !draftData ? (
                  <div className="py-8 text-center text-xs text-slate-500">
                    Generating relationship-aware outreach &amp; pre-meeting briefing...
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">Subject</label>
                      <input
                        type="text"
                        value={draftData.subject}
                        onChange={(e) => setDraftData({ ...draftData, subject: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Email Body (Editable before Approval)
                      </label>
                      <textarea
                        rows={7}
                        value={draftData.body}
                        onChange={(e) => setDraftData({ ...draftData, body: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs leading-relaxed"
                      />
                    </div>

                    {/* Pre-Meeting Briefing */}
                    {draftData.preMeetingBrief?.length > 0 && (
                      <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-xs space-y-1.5">
                        <div className="font-bold text-slate-800">
                          Auto-Generated Pre-Meeting Partner/Founder Brief (Citations:{' '}
                          {(draftData.citationsUsed || []).join(', ')})
                        </div>
                        <ul className="list-disc list-inside text-slate-700 space-y-1">
                          {draftData.preMeetingBrief.map((b, i) => (
                            <li key={i}>{b}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {submitResult && !submitResult.ok && (
                      <div className="bg-rose-50 border border-rose-200 rounded-lg p-2.5 text-xs text-rose-800">
                        {submitResult.message}
                        {submitResult.reasons?.length > 0 && <ul className="list-disc list-inside mt-1">{submitResult.reasons.map((r, i) => <li key={i}>{r}</li>)}</ul>}
                      </div>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                      <button
                        type="button"
                        onClick={handleCopyDraft}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        {copiedToast ? 'Copied!' : 'Copy Draft'}
                      </button>

                      <button
                        type="button"
                        onClick={handleApproveToObert}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        {isOwner ? 'Approve & queue to Obert (simulated)' : `Send to ${composerTarget.executive['Relationship Owner']} for approval`}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
