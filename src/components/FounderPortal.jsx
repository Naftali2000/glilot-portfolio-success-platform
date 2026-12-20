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
  ChevronRight
} from 'lucide-react';
import { buildDeterministicIntakeReview } from '../engine/matchingEngine';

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

const STEPS = ['Request received', 'People found', 'Asking them', 'Meeting booked'];

function progressStep(req) {
  if (req.meetingsBookedCount > 0) return 3;
  if (req.pendingConsentCount > 0 || req.founderStage === 'Outreach In Progress') return 2;
  if (req.vettedOpportunityCount > 0) return 1;
  return 0;
}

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
    setTimeout(() => document.getElementById('new-request')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0);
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

      {submitError && <div className="bg-rose-50 border border-rose-200 text-rose-800 text-sm rounded-lg px-4 py-2">{submitError}</div>}

      {/* Confirmation Banner after Submitting */}
      {submittedBanner && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm text-emerald-900">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>
              Request <strong>{submittedBanner}</strong> sent. The Glilot team can see it now.
            </span>
          </div>
        </div>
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
                className="group text-left bg-card border border-border rounded-xl p-4 shadow-xs hover:border-emerald-300 hover:shadow-sm transition space-y-1.5"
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
      {showWizard && (
        <form id="new-request" onSubmit={handleSubmit} className="scroll-mt-20 bg-card rounded-2xl border-2 border-sky-200 shadow-xs p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-foreground">Ask Glilot for help</h2>
              <p className="text-xs text-muted-foreground">
                Your request goes straight to the Glilot team, who match it against our executive network.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowWizard(false)}
              className="text-xs text-muted-foreground hover:text-foreground/80"
            >
              Cancel
            </button>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-foreground/80 mb-1">Request Type</label>
              <select
                value={reqType}
                onChange={(e) => setReqType(e.target.value)}
                className="w-full rounded-lg border border-input px-3 py-2 text-sm focus:ring-2 focus:ring-sky-500 focus:outline-hidden"
              >
                {REQUEST_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-foreground/80 mb-1">Desired Timing</label>
              <select
                value={desiredTiming}
                onChange={(e) => setDesiredTiming(e.target.value)}
                className="w-full rounded-lg border border-input px-3 py-2 text-sm focus:ring-2 focus:ring-sky-500 focus:outline-hidden"
              >
                {TIMING_OPTIONS.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-foreground/80 mb-1">
              Who do you want to meet, and why?
            </label>
            <textarea
              rows={3}
              required
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder={`e.g., Find 2 enterprise ${company['Target Buyer'].split(',')[0]}s struggling with ${company['Product And Use Case'].slice(0, 70)}...`}
              className="w-full rounded-lg border border-input px-3 py-2 text-sm focus:ring-2 focus:ring-sky-500 focus:outline-hidden"
            />
          </div>

          {/* AI Intake Sharpener */}
          {aiReview && (
            <div className="bg-muted/50 border border-border rounded-xl p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-emerald-600" />
                  <span className="text-xs font-bold text-foreground/90">
                    AI Intake Quality Check: {aiReview.clarityScore}/100 ({aiReview.verdict})
                  </span>
                </div>
                <span className="text-[11px] text-muted-foreground">{aiReview.source}</span>
              </div>
              <ul className="text-xs text-foreground/80 space-y-1 list-disc list-inside">
                {aiReview.suggestions?.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
              {aiReview.improvedDraft && aiReview.improvedDraft !== details && (
                <div className="bg-card border border-emerald-200 rounded-lg p-3 text-xs space-y-2">
                  <div className="font-semibold text-emerald-800">Suggested Sharper Brief:</div>
                  <p className="text-foreground/80">{aiReview.improvedDraft}</p>
                  <button
                    type="button"
                    onClick={() => setDetails(aiReview.improvedDraft)}
                    className="text-xs font-semibold text-emerald-700 hover:underline"
                  >
                    Apply Suggested Brief
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button
              type="button"
              disabled={!details.trim() || reviewLoading}
              onClick={handleRunIntakeReview}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-input bg-muted/50 hover:bg-muted text-xs font-semibold text-foreground/80 disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
              {reviewLoading ? 'Checking…' : 'Check my request with AI'}
            </button>

            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold shadow-xs"
            >
              <Send className="w-3.5 h-3.5" />
              Send to Glilot
            </button>
          </div>
        </form>
      )}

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
          <div className="bg-card rounded-xl border border-border p-8 text-center text-sm text-muted-foreground">
            No requests yet. Pick one of the options above to ask for help.
          </div>
        ) : (
          requests.map((req) => {
            const step = progressStep(req);
            return (
              <article key={req.requestId} className="bg-card rounded-xl border border-border shadow-xs p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 max-w-3xl">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold px-2.5 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200">{req.requestType}</span>
                      <span className="text-muted-foreground">{req.desiredTiming === 'Flexible' ? 'Timing flexible' : `Wanted by ${req.desiredTiming}`}</span>
                      <span className="text-slate-400">· Sent {req.submittedDate} · {req.requestId}</span>
                    </div>
                    <h3 className="text-sm font-semibold text-foreground">{req.details}</h3>
                  </div>
                  <div className="text-[11px] text-muted-foreground">{req.assignedLead}</div>
                </div>

                {/* Progress */}
                <ol className="grid grid-cols-4 gap-1.5" aria-label="Progress">
                  {STEPS.map((label, i) => (
                    <li key={label} className="space-y-1">
                      <div className={`h-1.5 rounded-full ${i <= step ? 'bg-emerald-500' : 'bg-muted'}`} />
                      <div className={`text-[11px] ${i === step ? 'font-semibold text-foreground' : i < step ? 'text-muted-foreground' : 'text-slate-400'}`}>
                        {label}
                      </div>
                    </li>
                  ))}
                </ol>

                <p className="text-sm text-foreground/80">{statusSentence(req)}</p>

                {req.glilotStatus === 'Needs clarification' && (
                  <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-900 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <strong>We need a bit more from you.</strong> Tell your Glilot lead the industry, company size or timing you prefer, and we can find more people.
                    </div>
                  </div>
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
                              <span className="text-[11px] font-medium px-2 py-0.5 rounded-sm bg-emerald-100 text-emerald-800">{c.matchBand}</span>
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
                            <li key={ci.id} className="text-xs bg-sky-50 border border-sky-200 rounded-lg px-3 py-2 space-y-0.5">
                              <div className="font-semibold text-sky-950">{ci.displayTitle}</div>
                              <div className="text-[11px] text-sky-700">{ci.status} · {ci.date}</div>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })
        )}
      </section>
    </div>
  );
}
