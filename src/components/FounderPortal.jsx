import React, { useState } from 'react';
import {
  Shield,
  Lock,
  PlusCircle,
  CheckCircle2,
  Clock,
  Sparkles,
  Users,
  EyeOff,
  Send,
  AlertCircle,
  ChevronRight,
  UserCheck,
  MessageSquare,
  CalendarCheck
} from 'lucide-react';
import { buildDeterministicIntakeReview } from '../engine/matchingEngine';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle, EmptyDescription } from '@/components/ui/empty';
import StatusBadge from './StatusBadge';

const REQUEST_TYPES = [
  'Buyer introduction',
  'Design partner',
  'Market validation',
  'Strategic advice'
];

const TIMING_OPTIONS = ['December', 'January', 'Q1 2027', 'Flexible'];

const OFFERS = [
  { type: 'Buyer introduction', icon: Users, blurb: 'Meet senior buyers who have the problem you solve, through a warm intro from Glilot.' },
  { type: 'Design partner', icon: Sparkles, blurb: 'Find a company willing to test an early product and give you structured feedback.' },
  { type: 'Market validation', icon: CheckCircle2, blurb: 'Short calls with practitioners to check a roadmap, pricing or positioning idea.' },
  { type: 'Strategic advice', icon: Shield, blurb: 'Candid input from experienced executives on go-to-market and competition.' }
];

function statusSentence(req) {
  const v = req.vettedOpportunityCount;
  const p = req.pendingConsentCount;
  const m = req.meetingsBookedCount;
  const people = (n) => `${n} ${n === 1 ? 'person' : 'people'}`;
  if (m > 0) return `You have ${m} meeting${m === 1 ? '' : 's'} booked. Names are shown below.`;
  if (p > 0 && v > 0) return `We found ${people(v)} who fit and have asked ${p} so far. We'll share names as soon as someone says yes.`;
  if (p > 0) return `We've asked ${people(p)} and are waiting for a yes.`;
  if (v > 0) return `We found ${people(v)} who fit. Your Glilot lead will ask them next.`;
  if (req.glilotStatus === 'Needs clarification') return 'We need a little more detail before we can find the right people.';
  return "We're still looking for the right people for this request.";
}

function timelineFor(req) {
  const v = req.vettedOpportunityCount;
  const p = req.pendingConsentCount;
  const m = req.meetingsBookedCount;
  const leadSet = !String(req.assignedLead).startsWith('Assigning');
  const firstMeeting = req.confirmedIntros.map((c) => c.date).filter(Boolean).sort()[0];
  const steps = [
    { icon: Send, label: 'Request sent', detail: req.submittedDate, done: true },
    { icon: UserCheck, label: 'Glilot team on it', detail: leadSet ? req.assignedLead.replace(/^Glilot /, '') : 'Value Creation team', done: leadSet || v + p + m > 0 },
    { icon: Users, label: v ? `${v} ${v === 1 ? 'person' : 'people'} found` : 'Finding people', detail: v ? 'Names hidden for now' : req.glilotStatus === 'Needs clarification' ? 'Need more detail' : 'Searching the network', done: v > 0 },
    { icon: MessageSquare, label: p || m ? `Asked ${p + m}` : 'Asking them', detail: p ? 'Waiting for a yes' : m ? 'Said yes' : 'Next step', done: p + m > 0 },
    { icon: CalendarCheck, label: m ? `${m} meeting${m === 1 ? '' : 's'} booked` : 'Meeting booked', detail: firstMeeting || 'Names shown here', done: m > 0 }
  ];
  const lastDone = steps.reduce((n, s, i) => (s.done ? i : n), -1);
  const current = lastDone + 1 < steps.length ? lastDone + 1 : -1;
  return steps.map((s, i) => ({ ...s, done: i <= lastDone, current: i === current }));
}

// Vertical on phones, horizontal from tablet width up.
function RequestTimeline({ req }) {
  const steps = timelineFor(req);
  return (
    <ol aria-label="Progress" className="relative grid gap-0 md:grid-cols-5 md:gap-2">
      {steps.map((s, i) => {
        const Icon = s.done ? CheckCircle2 : s.icon;
        const last = i === steps.length - 1;
        return (
          <li key={i} className="relative flex gap-3 pb-4 md:pb-0 md:flex-col md:gap-2" aria-current={s.current ? 'step' : undefined}>
            {!last && (
              <span
                aria-hidden="true"
                className={`absolute left-[15px] top-8 bottom-0 w-0.5 md:left-8 md:right-0 md:top-[15px] md:bottom-auto md:h-0.5 md:w-auto ${s.done ? 'bg-emerald-500' : 'bg-border'}`}
              />
            )}
            <span
              className={`relative z-10 size-8 shrink-0 rounded-full flex items-center justify-center border-2 ${
                s.done
                  ? 'bg-emerald-500 border-emerald-500 text-white'
                  : s.current
                  ? 'bg-card border-emerald-500 text-emerald-600 ring-4 ring-emerald-500/15'
                  : 'bg-card border-border text-muted-foreground'
              }`}
            >
              <Icon className="size-4" aria-hidden="true" />
            </span>
            <div className="min-w-0 pt-1 md:pt-0">
              <div className={`text-xs font-semibold ${s.done || s.current ? 'text-foreground' : 'text-muted-foreground'}`}>{s.label}</div>
              <div className="text-[11px] text-muted-foreground truncate">{s.detail}</div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export default function FounderPortal({
  projectedView,
  onSubmitNewRequest,
  onIntakeReview,
  onTokenUsage
}) {
  const { company, requests, rbacPolicy } = projectedView;
  const [showWizard, setShowWizard] = useState(false);
  const [showRbacDrawer, setShowRbacDrawer] = useState(false);
  const [reqType, setReqType] = useState('Buyer introduction');
  const [desiredTiming, setDesiredTiming] = useState('January');
  const [details, setDetails] = useState('');
  const [aiReview, setAiReview] = useState(null);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [submittedBanner, setSubmittedBanner] = useState(null);
  const [submitError, setSubmitError] = useState('');

  if (!company) return null;

  function openWizard(type) {
    if (type) setReqType(type);
    setShowWizard(true);
  }

  const totalMeetings = requests.reduce((sum, r) => sum + r.meetingsBookedCount, 0);
  const totalVetted = requests.reduce((sum, r) => sum + r.vettedOpportunityCount, 0);
  const totalPending = requests.reduce((sum, r) => sum + r.pendingConsentCount, 0);

  async function handleRunIntakeReview() {
    if (!details.trim()) return;
    setReviewLoading(true);
    let liveResp = { live: false };
    try {
      liveResp = await onIntakeReview({ requestType: reqType, desiredTiming, details });
    } catch {
      // fall through to the local advisor
    }
    if (liveResp.live && liveResp.result) {
      onTokenUsage?.({ modelUsed: liveResp.modelUsed, ...liveResp.usage });
      setAiReview({ ...liveResp.result, source: `AI review (${liveResp.modelUsed})` });
    } else {
      const fallback = liveResp.result || buildDeterministicIntakeReview(company, reqType, desiredTiming, details);
      setAiReview({ ...fallback, source: 'Rule-based intake advisor' });
    }
    setReviewLoading(false);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!details.trim()) return;
    try {
      const created = await onSubmitNewRequest({ requestType: reqType, desiredTiming, details: details.trim() });
      setSubmittedBanner(created.requestId);
      setSubmitError('');
      setDetails('');
      setAiReview(null);
      setShowWizard(false);
    } catch (err) {
      setSubmittedBanner(null);
      setSubmitError(err.message);
    }
  }

  return (
    <div className="space-y-6">
      {/* Hero: who this is for and what it offers */}
      <div className="bg-linear-to-r from-sky-950 via-slate-900 to-glilot-navy text-white rounded-2xl p-6 shadow-xs border border-sky-900/50">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-sky-500/20 border border-sky-400/30 text-sky-200 text-xs font-medium">
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
              Private to {company.Name} and the Glilot team
            </div>
            <h1 className="text-2xl font-bold tracking-tight">Glilot Value Creation for {company.Name}</h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Tell us what you need, such as buyers to talk to or design partners to test with. We find the right senior people
              in Glilot&apos;s network, ask them first, and share their names only once they agree to meet you.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowRbacDrawer(!showRbacDrawer)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800/90 hover:bg-slate-700 border border-slate-600 text-xs font-medium text-slate-200 transition"
            >
              <Shield className="w-4 h-4 text-emerald-400" aria-hidden="true" />
              {showRbacDrawer ? 'Hide access rules' : 'What I can see'}
            </button>
            <button
              type="button"
              onClick={() => openWizard()}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-foreground font-semibold text-xs shadow-sm transition"
            >
              <PlusCircle className="w-4 h-4" aria-hidden="true" />
              Ask for help
            </button>
          </div>
        </div>

        {/* RBAC Redaction Transparency Drawer */}
        {showRbacDrawer && (
          <div className="mt-5 pt-4 border-t border-slate-700/80 grid md:grid-cols-2 gap-4 text-xs">
            <div className="bg-emerald-950/40 border border-emerald-700/40 rounded-xl p-3.5">
              <div className="font-semibold text-emerald-300 flex items-center gap-1.5 mb-2">
                <CheckCircle2 className="w-4 h-4" /> What your account can see
              </div>
              <ul className="space-y-1 text-slate-200 list-disc list-inside">
                {rbacPolicy.visibleToFounder.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </div>
            <div className="bg-rose-950/40 border border-rose-700/40 rounded-xl p-3.5">
              <div className="font-semibold text-rose-300 flex items-center gap-1.5 mb-2">
                <EyeOff className="w-4 h-4" /> Never sent to your browser (filtered on the server)
              </div>
              <ul className="space-y-1 text-slate-200 list-disc list-inside">
                {rbacPolicy.redactedFromFounder.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>

      {submitError && (
        <Alert variant="destructive">
          <AlertCircle />
          <AlertDescription>{submitError}</AlertDescription>
        </Alert>
      )}

      {/* Confirmation Banner after Submitting */}
      {submittedBanner && (
        <Alert className="border-emerald-200 bg-emerald-50/70 dark:border-emerald-500/30 dark:bg-emerald-500/10">
          <CheckCircle2 className="text-emerald-600" />
          <AlertDescription>
            <span>Request <strong>{submittedBanner}</strong> sent. The Glilot team can see it now.</span>
          </AlertDescription>
        </Alert>
      )}

      {/* What we offer */}
      <section aria-labelledby="offers" className="space-y-3">
        <h2 id="offers" className="text-base font-bold text-foreground">What we can help with</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {OFFERS.map((o) => {
            const Icon = o.icon;
            return (
              <button
                key={o.type}
                type="button"
                onClick={() => openWizard(o.type)}
                data-slot="card"
                className="group text-left rounded-xl border bg-card text-card-foreground shadow-sm p-4 hover:border-emerald-300 dark:hover:border-emerald-500/50 hover:shadow-md transition space-y-1.5 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
              >
                <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <Icon className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                  {o.type}
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">{o.blurb}</p>
                <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-emerald-700 group-hover:underline">
                  Ask for this <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
              </button>
            );
          })}
        </div>
        <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          {['You ask', 'We find people who fit', 'We ask them first', 'You meet the ones who say yes'].map((step, i, all) => (
            <li key={step} className="flex items-center gap-2">
              <span className="w-5 h-5 rounded-full bg-muted text-foreground/80 font-semibold flex items-center justify-center tabular-nums">{i + 1}</span>
              {step}
              {i < all.length - 1 && <ChevronRight className="w-3.5 h-3.5 text-slate-300" aria-hidden="true" />}
            </li>
          ))}
        </ol>
      </section>

      {/* New Request Wizard */}
      <Dialog open={showWizard} onOpenChange={setShowWizard}>
        <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
          <form onSubmit={handleSubmit} className="space-y-4">
            <DialogHeader>
              <DialogTitle>Ask Glilot for help</DialogTitle>
              <DialogDescription>Your request goes straight to the Glilot team, who match it against the executive network.</DialogDescription>
            </DialogHeader>

            <div className="grid sm:grid-cols-2 gap-4">
              <div className="grid gap-1.5">
                <Label htmlFor="req-type">What kind of help</Label>
                <NativeSelect id="req-type" className="w-full" value={reqType} onChange={(e) => setReqType(e.target.value)}>
                  {REQUEST_TYPES.map((t) => (
                    <NativeSelectOption key={t} value={t}>{t}</NativeSelectOption>
                  ))}
                </NativeSelect>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="req-timing">By when</Label>
                <NativeSelect id="req-timing" className="w-full" value={desiredTiming} onChange={(e) => setDesiredTiming(e.target.value)}>
                  {TIMING_OPTIONS.map((t) => (
                    <NativeSelectOption key={t} value={t}>{t}</NativeSelectOption>
                  ))}
                </NativeSelect>
              </div>
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="req-details">Who do you want to meet, and why?</Label>
              <Textarea
                id="req-details"
                rows={4}
                required
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder={`For example: 2 ${company['Target Buyer'].split(',')[0]}s at mid-size banks who struggle with ${company['Product And Use Case'].split(';')[0].toLowerCase()}`}
              />
              <p className="text-xs text-muted-foreground">Mention the role, industry, company size and anything to avoid.</p>
            </div>

            {aiReview && (
              <Alert>
                <Sparkles className="text-emerald-600" />
                <AlertTitle className="flex flex-wrap items-center justify-between gap-2">
                  <span>Clarity {aiReview.clarityScore}/100: {aiReview.verdict}</span>
                  <span className="text-[11px] font-normal text-muted-foreground">{aiReview.source}</span>
                </AlertTitle>
                <AlertDescription className="space-y-2">
                  <ul className="list-disc list-inside space-y-0.5">
                    {aiReview.suggestions?.map((sug, i) => (
                      <li key={i}>{sug}</li>
                    ))}
                  </ul>
                  {aiReview.improvedDraft && aiReview.improvedDraft !== details && (
                    <div className="rounded-md border bg-muted/50 p-2.5 space-y-1.5">
                      <div className="font-medium text-foreground">Suggested wording</div>
                      <p>{aiReview.improvedDraft}</p>
                      <Button type="button" size="xs" variant="outline" onClick={() => setDetails(aiReview.improvedDraft)}>
                        Use this wording
                      </Button>
                    </div>
                  )}
                </AlertDescription>
              </Alert>
            )}

            <DialogFooter className="sm:justify-between">
              <Button type="button" variant="outline" disabled={!details.trim() || reviewLoading} onClick={handleRunIntakeReview}>
                <Sparkles className={reviewLoading ? 'animate-pulse' : ''} />
                {reviewLoading ? 'Checking…' : 'Check my request with AI'}
              </Button>
              <Button type="submit" disabled={!details.trim()}>
                <Send />
                Send to Glilot
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Your requests */}
      <section aria-labelledby="your-requests" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="your-requests" className="text-base font-bold text-foreground">Your requests</h2>
            <p className="text-xs text-muted-foreground">Where each request stands. Names appear once an executive agrees to meet.</p>
          </div>
          <dl className="flex items-center gap-4 text-xs">
            {[
              ['Open', requests.length, 'text-foreground'],
              ['People found', totalVetted, 'text-emerald-700'],
              ['Waiting for a yes', totalPending, 'text-amber-600'],
              ['Meetings', totalMeetings, 'text-sky-700']
            ].map(([label, value, tone]) => (
              <div key={label} className="text-right">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className={`text-lg font-bold tabular-nums ${tone}`}>{value}</dd>
              </div>
            ))}
          </dl>
        </div>

        {requests.length === 0 ? (
          <Card>
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon"><PlusCircle /></EmptyMedia>
                <EmptyTitle>No requests yet</EmptyTitle>
                <EmptyDescription>Pick one of the options above to ask for help.</EmptyDescription>
              </EmptyHeader>
            </Empty>
          </Card>
        ) : (
          requests.map((req) => {
            return (
              <Card key={req.requestId} className="gap-4 p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 max-w-3xl">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <StatusBadge tone="info">{req.requestType}</StatusBadge>
                      <span className="text-muted-foreground">{req.desiredTiming === 'Flexible' ? 'Timing flexible' : `Wanted by ${req.desiredTiming}`}</span>
                      <span className="text-slate-400">· Sent {req.submittedDate} · {req.requestId}</span>
                    </div>
                    <h3 className="text-sm font-semibold text-foreground">{req.details}</h3>
                  </div>
                  <div className="text-[11px] text-muted-foreground">{req.assignedLead}</div>
                </div>

                <RequestTimeline req={req} />

                <p className="text-sm text-foreground/80">{statusSentence(req)}</p>

                {req.glilotStatus === 'Needs clarification' && (
                  <Alert className="border-amber-200 bg-amber-50/70 dark:border-amber-500/30 dark:bg-amber-500/10">
                    <AlertCircle className="text-amber-600" />
                    <AlertTitle>We need a bit more from you</AlertTitle>
                    <AlertDescription>Tell your Glilot lead the industry, company size or timing you prefer, and we can find more people.</AlertDescription>
                  </Alert>
                )}

                {(req.anonymizedCandidates.length > 0 || req.confirmedIntros.length > 0) && (
                  <div className="grid md:grid-cols-2 gap-4 pt-3 border-t border-border/60">
                    {req.anonymizedCandidates.length > 0 && (
                      <div>
                        <div className="text-xs font-semibold text-foreground/80 flex items-center gap-1.5 mb-2">
                          <Users className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                          Who we found (names hidden until they agree)
                        </div>
                        <ul className="space-y-1.5">
                          {req.anonymizedCandidates.map((c, idx) => (
                            <li key={idx} className="flex items-center justify-between text-xs bg-muted/50 border border-border rounded-lg px-3 py-2">
                              <span>
                                <span className="font-semibold text-foreground/90">{c.roleCategory}</span>
                                {c.tier === 'VIP' && <span className="text-muted-foreground"> · senior network</span>}
                              </span>
                              <StatusBadge tone="success">{c.matchBand}</StatusBadge>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {req.confirmedIntros.length > 0 && (
                      <div>
                        <div className="text-xs font-semibold text-foreground/80 flex items-center gap-1.5 mb-2">
                          <CheckCircle2 className="w-3.5 h-3.5 text-sky-600" aria-hidden="true" />
                          Your meetings
                        </div>
                        <ul className="space-y-1.5">
                          {req.confirmedIntros.map((ci) => (
                            <li key={ci.id} className="text-xs bg-sky-50 border border-sky-200 dark:bg-sky-500/10 dark:border-sky-500/30 rounded-lg px-3 py-2 space-y-0.5">
                              <div className="font-semibold text-sky-950 dark:text-sky-100">{ci.displayTitle}</div>
                              <div className="text-[11px] text-sky-700 dark:text-sky-300">{ci.status} · {ci.date}</div>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </Card>
            );
          })
        )}
      </section>
    </div>
  );
}
