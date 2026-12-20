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
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle, EmptyDescription } from '@/components/ui/empty';
import StatusBadge, { requestStatusTone } from './StatusBadge';
import { Bar, BarChart, LabelList, XAxis, YAxis } from 'recharts';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { countHoldReasons } from './guardrailNames';
import { matchRequestAgainstNetwork, buildDeterministicDraft, makeContext } from '../engine/matchingEngine';
import { api } from '../api';

const REQUEST_STATUSES = ['New', 'In review', 'Needs clarification', 'Matched', 'Completed'];
const OWNERS = ['Unassigned', 'Partner A', 'Partner B', 'Partner C'];

function StepBadge({ n }) {
  return (
    <span className="size-5 rounded-full bg-primary text-primary-foreground text-[11px] font-semibold flex items-center justify-center tabular-nums" aria-hidden="true">
      {n}
    </span>
  );
}

function StepLabel({ n, text }) {
  return (
    <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
      <StepBadge n={n} />
      {text}
    </div>
  );
}

export function strengthBand(score) {
  if (score >= 85) return { label: 'Top match', tone: 'bg-emerald-500', text: 'text-emerald-700 dark:text-emerald-400' };
  if (score >= 65) return { label: 'Strong fit', tone: 'bg-emerald-400', text: 'text-emerald-700 dark:text-emerald-400' };
  if (score >= 45) return { label: 'Possible fit', tone: 'bg-sky-500', text: 'text-sky-700 dark:text-sky-400' };
  return { label: 'Weak fit', tone: 'bg-slate-400', text: 'text-muted-foreground' };
}

// A labelled bar for the 0-100 fit score, split into five segments.
function MatchStrength({ score, muted = false, className = '' }) {
  const band = strengthBand(score);
  const filled = Math.round(score / 20);
  return (
    <div className={`space-y-1 ${className}`} role="img" aria-label={`Fit score ${score} of 100${muted ? ', not used because a rule holds this person back' : `, ${band.label}`}`}>
      <div className="flex items-baseline justify-between gap-2 text-[11px]">
        <span className={muted ? 'text-muted-foreground' : `font-semibold ${band.text}`}>{muted ? 'Fit, not used' : band.label}</span>
        <span className={`tabular-nums font-semibold ${muted ? 'text-muted-foreground line-through' : 'text-foreground'}`}>{score}</span>
      </div>
      <div className="grid grid-cols-5 gap-0.5" aria-hidden="true">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className={`h-1.5 rounded-full ${i < filled ? (muted ? 'bg-muted-foreground/40' : band.tone) : 'bg-muted'}`} />
        ))}
      </div>
    </div>
  );
}

const holdChartConfig = { count: { label: 'People', color: 'var(--chart-4)' } };

// Why this request's relevant people are held back, as a small bar chart.
function HoldBreakdown({ blocked }) {
  const data = countHoldReasons(blocked);
  if (!data.length) return null;
  return (
    <div className="px-4 pt-3 pb-1 border-b border-border">
      <div className="text-[11px] font-medium text-muted-foreground mb-1">Reasons, by number of people</div>
      <ChartContainer config={holdChartConfig} className="w-full" style={{ height: Math.max(56, data.length * 30) }}>
        <BarChart data={data} layout="vertical" margin={{ left: 0, right: 24, top: 0, bottom: 0 }}>
          <XAxis type="number" hide allowDecimals={false} />
          <YAxis dataKey="reason" type="category" width={160} tickLine={false} axisLine={false} tick={{ fontSize: 11 }} />
          <ChartTooltip cursor={false} content={<ChartTooltipContent hideIndicator />} />
          <Bar dataKey="count" fill="var(--color-count)" radius={4} barSize={14} isAnimationActive={false}>
            <LabelList dataKey="count" position="right" className="fill-foreground" fontSize={11} />
          </Bar>
        </BarChart>
      </ChartContainer>
    </div>
  );
}

export default function InternalConsole({
  state,
  user,
  asOf,
  onUpdateRequest,
  onSubmitOutreach,
  onTokenUsage,
  focusRequestId
}) {
  const selectedPartner = user.partner === 'Admin' ? 'All' : user.partner;
  const [selectedReqId, setSelectedReqId] = useState(focusRequestId || state.portfolioRequests[0]?.['Request ID'] || '');
  useEffect(() => {
    if (focusRequestId) setSelectedReqId(focusRequestId);
  }, [focusRequestId]);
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
      <Card className="lg:col-span-4 lg:sticky lg:top-20 gap-0 py-0 overflow-hidden">
        <div className="p-4 border-b border-border space-y-3 bg-muted/40">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-foreground">
              Founder Requests ({filteredRequests.length})
            </h2>
            <NativeSelect size="sm" aria-label="Filter by status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <NativeSelectOption value="All">All statuses</NativeSelectOption>
              {REQUEST_STATUSES.map((s) => (
                <NativeSelectOption key={s} value={s}>{s}</NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
          {selectedPartner !== 'All' && (
            <div className="flex items-center gap-2">
              <Checkbox id="mine-only" checked={mineOnly} onCheckedChange={(v) => setMineOnly(Boolean(v))} />
              <Label htmlFor="mine-only" className="text-xs font-normal text-muted-foreground">
                Only mine ({selectedPartner}) or unassigned
              </Label>
            </div>
          )}
          {submitResult?.ok && (
            <StatusBadge tone="success" className="w-full justify-start py-1">
              {submitResult.status === 'Queued' ? 'Approved and queued to Obert.' : 'Sent to the relationship owner for approval.'}
            </StatusBadge>
          )}
          <div className="relative">
            <Search className="size-4 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
            <Input
              type="search"
              aria-label="Search requests"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search company, ID or keyword"
              className="pl-8 h-8 text-sm"
            />
          </div>
        </div>

        <div className="divide-y divide-border max-h-[45vh] lg:max-h-[72vh] overflow-y-auto scrollbar-thin">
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
                  // On phones the detail sits below the list: bring it into view.
                  if (typeof window !== 'undefined' && window.innerWidth < 1024) {
                    setTimeout(() => document.getElementById('request-detail')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0);
                  }
                }}
                className={`w-full text-left p-3.5 transition ${
                  isSelected
                    ? 'bg-accent border-l-4 border-l-emerald-600'
                    : 'hover:bg-accent/60 border-l-4 border-l-transparent'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-[11px] font-bold text-foreground/80 bg-muted px-1.5 py-0.5 rounded-sm">
                      {r['Request ID']}
                    </span>
                    <span className="text-xs font-bold text-foreground">{item.company.Name}</span>
                  </div>
                  <StatusBadge tone={requestStatusTone(r.Status)}>{r.Status}</StatusBadge>
                </div>
                <p className="text-xs text-muted-foreground line-clamp-2 mt-1.5">{r.Details}</p>
                <div className="flex flex-wrap items-center justify-between gap-2 mt-2 text-[11px]">
                  <span className="text-muted-foreground">
                    {r['Request Type']} · {r['Desired Timing']}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <StatusBadge tone={item.eligible.length ? 'success' : 'neutral'}>
                      {item.eligible.length} cleared
                    </StatusBadge>
                    {item.blockedRelevant.length > 0 && (
                      <StatusBadge tone="danger">{item.blockedRelevant.length} held back</StatusBadge>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </Card>

      {/* RIGHT PANE: Match Analysis, Guardrail Inspector & Outreach Composer */}
      <div id="request-detail" className="lg:col-span-8 space-y-4 scroll-mt-28 min-w-0">
        {!currentMatch ? (
          <Card>
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon"><Search /></EmptyMedia>
                <EmptyTitle>Pick a request</EmptyTitle>
                <EmptyDescription>Choose a founder request on the left to see who we can introduce.</EmptyDescription>
              </EmptyHeader>
            </Empty>
          </Card>
        ) : (
          <>
            {/* Selected Request Control Header */}
            <Card className="gap-4 p-5">
              <StepLabel n={1} text="What the founder asked for" />
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge className="font-mono">{currentMatch.request['Request ID']}</StatusBadge>
                    <span className="text-sm font-bold text-foreground">
                      {currentMatch.company.Name} ({currentMatch.company['Portfolio ID']})
                    </span>
                    <StatusBadge tone="info">{currentMatch.request['Request Type']}</StatusBadge>
                    <span className="text-xs text-muted-foreground">
                      Target: <strong>{currentMatch.request['Desired Timing']}</strong>
                    </span>
                  </div>
                  <p className="text-sm text-foreground/90 font-medium pt-1">
                    {currentMatch.request.Details}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Product: {currentMatch.company['Product And Use Case']} · Ideal Buyer: {currentMatch.company['Target Buyer']}
                  </p>
                </div>

                {/* Live Triage Controls */}
                <div className="flex flex-wrap items-center gap-2">
                  <NativeSelect
                    size="sm"
                    aria-label="Request status"
                    value={currentMatch.request.Status}
                    onChange={(e) => onUpdateRequest(currentMatch.request['Request ID'], { Status: e.target.value })}
                  >
                    {REQUEST_STATUSES.map((s) => (
                      <NativeSelectOption key={s} value={s}>{s}</NativeSelectOption>
                    ))}
                  </NativeSelect>

                  <NativeSelect
                    size="sm"
                    aria-label="Request owner"
                    value={currentMatch.request.Owner}
                    onChange={(e) => onUpdateRequest(currentMatch.request['Request ID'], { Owner: e.target.value })}
                  >
                    {OWNERS.map((o) => (
                      <NativeSelectOption key={o} value={o}>{o}</NativeSelectOption>
                    ))}
                  </NativeSelect>

                  <Button type="button" size="sm" disabled={analyzingReq} onClick={handleRunAiAnalysis}>
                    <Sparkles className={analyzingReq ? 'animate-pulse' : ''} />
                    {analyzingReq ? 'Analyzing…' : 'Analyze with AI'}
                  </Button>
                </div>
              </div>

              {currentMatch.request.Owner === 'Unassigned' && (
                <Alert className="border-sky-200 bg-sky-50/60 dark:border-sky-500/30 dark:bg-sky-500/10">
                  <UserCheck className="text-sky-600" />
                  <AlertDescription className="flex flex-wrap items-center justify-between gap-2 text-foreground/80">
                  <span>
                    Suggested owner: <strong>{currentMatch.recommendedOwner}</strong>, who owns the top match&apos;s relationship.
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    type="button"
                    onClick={() =>
                      onUpdateRequest(currentMatch.request['Request ID'], {
                        Owner: currentMatch.recommendedOwner,
                        Status: 'In review'
                      })
                    }
                  >
                    Assign {currentMatch.recommendedOwner}
                  </Button>
                  </AlertDescription>
                </Alert>
              )}

              {/* Gemini Strategic Analysis Output */}
              {activeAiAnalysis && (
                <div className="bg-linear-to-br from-emerald-50 to-slate-50 border border-emerald-200 rounded-xl p-4 space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-emerald-900 flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-emerald-600" />
                      AI summary
                    </span>
                    <span className="text-[11px] text-muted-foreground">{activeAiAnalysis.source}</span>
                  </div>
                  <p className="text-foreground/90 leading-relaxed">{activeAiAnalysis.executiveSummary}</p>
                  {activeAiAnalysis.strategicWarning && (
                    <div className="bg-card/90 border border-amber-200 rounded-lg px-3 py-2 text-amber-900 dark:border-amber-500/30 dark:text-amber-200">
                      <strong>Watch out:</strong> {activeAiAnalysis.strategicWarning}
                    </div>
                  )}
                  {activeAiAnalysis.intakeQuality?.missingDetails?.length > 0 && (
                    <div className="bg-card/90 border border-sky-200 rounded-lg px-3 py-2 text-sky-900 dark:border-sky-500/30 dark:text-sky-200">
                      <strong>Questions to ask the founder:</strong>
                      <ul className="list-disc list-inside mt-1 space-y-0.5">
                        {activeAiAnalysis.intakeQuality.missingDetails.map((q, idx) => (
                          <li key={idx}>{q}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </Card>

            {/* ELIGIBLE & CAUTION MATCHES */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-foreground flex items-center gap-1.5">
                  <StepBadge n={2} />
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  Who we can introduce ({currentMatch.eligible.length})
                </h3>
                <span className="text-[11px] text-muted-foreground">
                  Ranked by fit: recent notes, buyer role, industry and timing
                </span>
              </div>

              {currentMatch.eligible.length === 0 ? (
                <Alert className="border-amber-200 bg-amber-50/70 dark:border-amber-500/30 dark:bg-amber-500/10">
                  <AlertTriangle className="text-amber-600" />
                  <AlertTitle>No one is cleared for this request right now</AlertTitle>
                  <AlertDescription>
                    Everyone relevant is already in an intro, recently changed roles, or is protected by a hold. See step 3 below.
                    Ask the founder to widen the brief, or source new advisors.
                  </AlertDescription>
                </Alert>
              ) : (
                currentMatch.eligible.map((m) => {
                  const ex = m.executive;
                  const isExpanded = expandedExecId === ex['Executive ID'];
                  const aiCard = activeAiAnalysis?.candidateInsights?.find(
                    (c) => c.executiveId === ex['Executive ID']
                  );
                  return (
                    <Card
                      key={ex['Executive ID']}
                      className={`gap-3 p-4 ${m.eligibilityStatus === 'CAUTION' ? 'border-amber-300 dark:border-amber-500/40' : ''}`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-foreground">{ex.Name}</span>
                            <StatusBadge className="font-mono">{ex['Executive ID']}</StatusBadge>
                            {ex.Tier === 'VIP' && <StatusBadge tone="warning">VIP</StatusBadge>}
                            <StatusBadge tone={m.eligibilityStatus === 'CAUTION' ? 'warning' : 'success'}>
                              {m.eligibilityStatus === 'CAUTION' ? 'Check first' : 'Cleared'}
                            </StatusBadge>
                          </div>
                          <div className="text-xs text-muted-foreground">
                            <strong>{ex.Role}</strong> at <strong>{ex.Company}</strong> · Owner:{' '}
                            <span className="font-medium text-foreground/90">{ex['Relationship Owner']}</span> · Last touch: {ex['Last Interaction Date']}
                          </div>
                        </div>

                        <div className="flex items-center gap-3 w-full sm:w-auto">
                          <MatchStrength score={m.score} className="flex-1 sm:w-40 sm:flex-none" />
                          <Button type="button" size="sm" onClick={() => openComposer(m)} className="bg-emerald-600 hover:bg-emerald-700 text-white dark:bg-emerald-600 dark:hover:bg-emerald-500">
                            <Send />
                            Draft outreach
                          </Button>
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
                                  ? 'bg-amber-50 border border-amber-200 text-amber-900 dark:bg-amber-500/10 dark:border-amber-500/30 dark:text-amber-200'
                                  : 'bg-sky-50 border border-sky-200 text-sky-900 dark:bg-sky-500/10 dark:border-sky-500/30 dark:text-sky-200'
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
                      <div className="bg-muted/50 rounded-lg p-3 text-xs space-y-1.5 border border-border/60">
                        <div className="text-foreground/80">
                          <strong className="text-foreground">Why they fit:</strong> {m.reasons.join(' · ')}
                        </div>
                        <div className="text-muted-foreground italic">
                          Latest note ({m.latestNote['Note ID']}, {m.latestNote.Date}): &ldquo;{m.latestNote.Notes}&rdquo;
                        </div>
                        {aiCard && (
                          <div className="pt-1.5 border-t border-border text-emerald-900 dark:text-emerald-300">
                            <strong>AI suggested angle ({aiCard.fitVerdict}):</strong> {aiCard.recommendedAngle}
                          </div>
                        )}
                      </div>

                      {/* Expand Full Timeline */}
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        aria-expanded={isExpanded}
                        onClick={() => setExpandedExecId(isExpanded ? null : ex['Executive ID'])}
                        className="w-fit text-muted-foreground"
                      >
                        <FileText />
                        {isExpanded ? 'Hide notes and history' : `Show ${m.execNotes.length} notes and history`}
                        {isExpanded ? <ChevronUp /> : <ChevronDown />}
                      </Button>

                      {isExpanded && (
                        <div className="bg-muted/50 border border-border rounded-lg p-3 space-y-2 text-xs">
                          <div className="font-semibold text-foreground/90">Meeting notes, oldest first</div>
                          {m.execNotes.map((n) => (
                            <div key={n['Note ID']} className="flex gap-2">
                              <span className="font-mono text-[11px] text-muted-foreground shrink-0">
                                {n['Note ID']} ({n.Date}):
                              </span>
                              <span className="text-foreground/80">{n.Notes}</span>
                            </div>
                          ))}
                          {m.samePortEngs.length > 0 && (
                            <div className="pt-2 border-t border-border">
                              <div className="font-semibold text-foreground/90 mb-1">
                                Prior Engagements with {currentMatch.company.Name}
                              </div>
                              {m.samePortEngs.map((e) => (
                                <div key={e['Engagement ID']} className="text-foreground/80">
                                  <span className="font-mono text-[11px]">{e['Engagement ID']}</span> ({e.Date}) ·{' '}
                                  <strong>{e.Status}</strong>: {e.Notes}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </Card>
                  );
                })
              )}
            </div>

            {/* GUARDRAIL AUDIT LOG (SUPPRESSED / BLOCKED EXECUTIVES) */}
            {currentMatch.blockedRelevant.length > 0 && (
              <Card className="gap-0 py-0 overflow-hidden border-rose-200 dark:border-rose-500/30">
                <div className="bg-rose-50/80 dark:bg-rose-500/10 px-4 py-3 border-b border-rose-200 dark:border-rose-500/30 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-rose-900 dark:text-rose-200 flex items-center gap-1.5">
                    <StepBadge n={3} />
                    <ShieldAlert className="w-4 h-4 text-rose-600" />
                    Held back, and why ({currentMatch.blockedRelevant.length})
                  </h3>
                  <span className="text-[11px] text-rose-700 dark:text-rose-300">
                    These rules always win over a high fit score
                  </span>
                </div>
                <HoldBreakdown blocked={currentMatch.blockedRelevant} />
                <div className="divide-y divide-border">
                  {currentMatch.blockedRelevant.map((m) => (
                    <div key={m.executive['Executive ID']} className="p-3.5 text-xs space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-bold text-foreground">{m.executive.Name}</span>{' '}
                          <span className="font-mono text-[11px] text-muted-foreground">({m.executive['Executive ID']})</span> ·{' '}
                          <span className="text-muted-foreground">
                            {m.executive.Role}, {m.executive.Company}
                          </span>
                        </div>
                        <MatchStrength score={m.score} muted className="w-36" />
                      </div>
                      <div className="space-y-1">
                        {m.guardrails
                          .filter((g) => g.severity === 'BLOCK')
                          .map((g, idx) => (
                            <div key={idx} className="text-rose-800 dark:text-rose-300 flex flex-col sm:flex-row items-start gap-1 sm:gap-1.5">
                              <StatusBadge tone="danger" className="shrink-0 whitespace-normal text-left h-auto max-w-full">{g.label}</StatusBadge>
                              <span>
                                {g.reason}{' '}
                                <span className="font-mono text-[10px] opacity-75">[{g.citation}]</span>
                              </span>
                            </div>
                          ))}
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            )}

            {/* HUMAN-IN-THE-LOOP OUTREACH COMPOSER & OBERT APPROVAL */}
            <Dialog open={Boolean(composerTarget)} onOpenChange={(open) => !open && setComposerTarget(null)}>
              {composerTarget && (
                <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
                  <DialogHeader>
                    <DialogTitle className="flex items-center gap-1.5">
                      <Sparkles className="size-4 text-emerald-600" />
                      Outreach to {composerTarget.executive.Name}
                    </DialogTitle>
                    <DialogDescription>
                      From {composerTarget.executive['Relationship Owner']} to {composerTarget.executive.Name} ({composerTarget.executive.Company}).
                      Edit anything before you approve. <span className="text-emerald-700 dark:text-emerald-400 font-medium">{draftSource}</span>
                    </DialogDescription>
                  </DialogHeader>

                  <div className="grid gap-1.5">
                    <Label htmlFor="draft-tone">Tone</Label>
                    <NativeSelect
                      id="draft-tone"
                      size="sm"
                      value={draftTone}
                      onChange={(e) => {
                        setDraftTone(e.target.value);
                        openComposer(composerTarget, e.target.value);
                      }}
                    >
                      <NativeSelectOption value="Warm & Executive">Warm and executive</NativeSelectOption>
                      <NativeSelectOption value="Concise & Direct">Concise and direct</NativeSelectOption>
                      <NativeSelectOption value="Technical Peer">Technical peer</NativeSelectOption>
                      <NativeSelectOption value="Non-commercial Check-in">Non-commercial check-in</NativeSelectOption>
                    </NativeSelect>
                  </div>

                  {draftLoading || !draftData ? (
                    <div className="space-y-3" aria-busy="true" aria-label="Writing the draft">
                      <Skeleton className="h-9 w-full" />
                      <Skeleton className="h-40 w-full" />
                      <Skeleton className="h-20 w-full" />
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="grid gap-1.5">
                        <Label htmlFor="draft-subject">Subject</Label>
                        <Input
                          id="draft-subject"
                          value={draftData.subject}
                          onChange={(e) => setDraftData({ ...draftData, subject: e.target.value })}
                        />
                      </div>
                      <div className="grid gap-1.5">
                        <Label htmlFor="draft-body">Email</Label>
                        <Textarea
                          id="draft-body"
                          rows={8}
                          value={draftData.body}
                          onChange={(e) => setDraftData({ ...draftData, body: e.target.value })}
                          className="leading-relaxed"
                        />
                      </div>

                      {draftData.preMeetingBrief?.length > 0 && (
                        <div className="bg-muted/50 border rounded-lg p-3.5 text-sm space-y-1.5">
                          <div className="font-semibold">
                            Briefing for the meeting{' '}
                            <span className="font-normal text-muted-foreground">(sources: {(draftData.citationsUsed || []).join(', ')})</span>
                          </div>
                          <ul className="list-disc list-inside text-foreground/80 space-y-1">
                            {draftData.preMeetingBrief.map((b, i) => (
                              <li key={i}>{b}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {submitResult && !submitResult.ok && (
                        <Alert variant="destructive">
                          <AlertDescription>
                            {submitResult.message}
                            {submitResult.reasons?.length > 0 && (
                              <ul className="list-disc list-inside mt-1">{submitResult.reasons.map((r, i) => <li key={i}>{r}</li>)}</ul>
                            )}
                          </AlertDescription>
                        </Alert>
                      )}
                    </div>
                  )}

                  <DialogFooter className="sm:justify-between">
                    <Button type="button" variant="outline" onClick={handleCopyDraft} disabled={!draftData || draftLoading}>
                      <Copy />
                      {copiedToast ? 'Copied' : 'Copy draft'}
                    </Button>
                    <Button
                      type="button"
                      onClick={handleApproveToObert}
                      disabled={!draftData || draftLoading}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white dark:bg-emerald-600 dark:hover:bg-emerald-500"
                    >
                      <CheckCircle2 />
                      {isOwner ? 'Approve and queue for Obert' : `Send to ${composerTarget.executive['Relationship Owner']} for approval`}
                    </Button>
                  </DialogFooter>
                </DialogContent>
              )}
            </Dialog>
          </>
        )}
      </div>
    </div>
  );
}
