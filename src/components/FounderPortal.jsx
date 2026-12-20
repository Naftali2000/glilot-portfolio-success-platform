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
      {/* Scoped RBAC Banner */}
      <div className="bg-gradient-to-r from-sky-950 via-slate-900 to-glilot-navy text-white rounded-2xl p-6 shadow-sm border border-sky-900/50">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-sky-500/20 border border-sky-400/30 text-sky-200 text-xs font-medium">
              <Lock className="w-3.5 h-3.5" />
              External Founder View · Tenant Scoped to {company.Name} ({company['Portfolio ID']})
            </div>
            <h1 className="text-2xl font-bold tracking-tight">{company.Name} Value Creation Hub</h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              {company['Product And Use Case']}
            </p>
            <p className="text-xs text-slate-400">
              Target Buyer Profile: <span className="text-slate-200 font-medium">{company['Target Buyer']}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowRbacDrawer(!showRbacDrawer)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800/90 hover:bg-slate-700 border border-slate-600 text-xs font-medium text-slate-200 transition"
            >
              <Shield className="w-4 h-4 text-emerald-400" />
              {showRbacDrawer ? 'Hide RBAC Policy' : 'Inspect RBAC Shield'}
            </button>
            <button
              type="button"
              onClick={() => setShowWizard(!showWizard)}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs shadow transition"
            >
              <PlusCircle className="w-4 h-4" />
              New Value Creation Request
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
              Request <strong>{submittedBanner}</strong> submitted! The Glilot Value Creation team will see it in their queue right away.
            </span>
          </div>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <div className="text-xs text-slate-500 font-medium">Active Requests</div>
          <div className="text-2xl font-bold text-slate-900 mt-1">{requests.length}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">Scoped to {company.Name}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <div className="text-xs text-slate-500 font-medium">Vetted Network Matches</div>
          <div className="text-2xl font-bold text-emerald-700 mt-1">{totalVetted}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">Guardrail-cleared opportunities</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <div className="text-xs text-slate-500 font-medium">Awaiting Exec Opt-In</div>
          <div className="text-2xl font-bold text-amber-600 mt-1">{totalPending}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">Double opt-in in progress</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <div className="text-xs text-slate-500 font-medium">Confirmed Meetings</div>
          <div className="text-2xl font-bold text-sky-700 mt-1">{totalMeetings}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">Identity disclosed post-consent</div>
        </div>
      </div>

      {/* New Request Wizard */}
      {showWizard && (
        <form onSubmit={handleSubmit} className="bg-white rounded-2xl border-2 border-sky-200 shadow-sm p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Submit New Value Creation Request</h2>
              <p className="text-xs text-slate-500">
                Requests are immediately scored against Glilot&apos;s executive advisory network and routed to the optimal Partner.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowWizard(false)}
              className="text-xs text-slate-500 hover:text-slate-700"
            >
              Cancel
            </button>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Request Type</label>
              <select
                value={reqType}
                onChange={(e) => setReqType(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:ring-2 focus:ring-sky-500 focus:outline-none"
              >
                {REQUEST_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Desired Timing</label>
              <select
                value={desiredTiming}
                onChange={(e) => setDesiredTiming(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:ring-2 focus:ring-sky-500 focus:outline-none"
              >
                {TIMING_OPTIONS.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Target Executive Profile, Use Case & Constraints
            </label>
            <textarea
              rows={3}
              required
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder={`e.g., Find 2 enterprise ${company['Target Buyer'].split(',')[0]}s struggling with ${company['Product And Use Case'].slice(0, 70)}...`}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:ring-2 focus:ring-sky-500 focus:outline-none"
            />
          </div>

          {/* AI Intake Sharpener */}
          {aiReview && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-emerald-600" />
                  <span className="text-xs font-bold text-slate-800">
                    AI Intake Quality Check: {aiReview.clarityScore}/100 ({aiReview.verdict})
                  </span>
                </div>
                <span className="text-[11px] text-slate-500">{aiReview.source}</span>
              </div>
              <ul className="text-xs text-slate-700 space-y-1 list-disc list-inside">
                {aiReview.suggestions?.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
              {aiReview.improvedDraft && aiReview.improvedDraft !== details && (
                <div className="bg-white border border-emerald-200 rounded-lg p-3 text-xs space-y-2">
                  <div className="font-semibold text-emerald-800">Suggested Sharper Brief:</div>
                  <p className="text-slate-700">{aiReview.improvedDraft}</p>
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
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
              {reviewLoading ? 'Checking clarity...' : 'AI Check Request Clarity'}
            </button>

            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold shadow-sm"
            >
              <Send className="w-3.5 h-3.5" />
              Submit Request to Glilot
            </button>
          </div>
        </form>
      )}

      {/* Request Pipeline List */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">Your Value Creation Requests & Progress</h2>
          <span className="text-xs text-slate-500">
            Executive identities stay anonymized until double opt-in consent is confirmed.
          </span>
        </div>

        {requests.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
            No requests submitted yet for {company.Name}. Click &ldquo;New Value Creation Request&rdquo; above to get started.
          </div>
        ) : (
          requests.map((req) => (
            <div key={req.requestId} className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                      {req.requestId}
                    </span>
                    <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200">
                      {req.requestType}
                    </span>
                    <span className="text-xs text-slate-500">Target: {req.desiredTiming}</span>
                    <span className="text-xs text-slate-400">· Submitted {req.submittedDate}</span>
                  </div>
                  <p className="text-sm font-medium text-slate-900 pt-1">{req.details}</p>
                </div>

                <div className="text-right space-y-1">
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full ${
                      req.founderStage === 'Needs clarification'
                        ? 'bg-amber-50 text-amber-800 border border-amber-200'
                        : req.founderStage === 'Intros Scheduled' || req.founderStage === 'Outreach In Progress'
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : 'bg-slate-100 text-slate-700 border border-slate-200'
                    }`}
                  >
                    {req.founderStage === 'Needs clarification' ? (
                      <AlertCircle className="w-3.5 h-3.5" />
                    ) : (
                      <Clock className="w-3.5 h-3.5" />
                    )}
                    {req.founderStage}
                  </span>
                  <div className="text-[11px] text-slate-500">{req.assignedLead}</div>
                </div>
              </div>

              {req.glilotStatus === 'Needs clarification' && (
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-900 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <strong>Action Needed:</strong> Your Glilot Value Creation lead needs additional narrowing criteria (e.g., preferred industry, company size, or flexibility on timing) to expand vetted executive matches.
                  </div>
                </div>
              )}

              {/* Anonymized Opportunity Preview (RBAC-Safe) */}
              <div className="grid md:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                <div>
                  <div className="text-xs font-semibold text-slate-700 flex items-center gap-1.5 mb-2">
                    <Users className="w-3.5 h-3.5 text-emerald-600" />
                    Anonymized Vetted Network Matches ({req.vettedOpportunityCount})
                  </div>
                  {req.anonymizedCandidates.length === 0 ? (
                    <p className="text-xs text-slate-500 italic">
                      Active introductions are already in progress or Glilot is sourcing fresh executives matching your criteria.
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      {req.anonymizedCandidates.map((c, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                        >
                          <div>
                            <span className="font-semibold text-slate-800">{c.roleCategory}</span>
                            <span className="text-slate-400"> · {c.tier} Network</span>
                          </div>
                          <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                            {c.matchBand}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <div className="text-xs font-semibold text-slate-700 flex items-center gap-1.5 mb-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-sky-600" />
                    Confirmed Introductions ({req.confirmedIntros.length}) · Pending Opt-In ({req.pendingConsentCount})
                  </div>
                  {req.confirmedIntros.length === 0 ? (
                    <div className="text-xs text-slate-500 bg-slate-50 border border-dashed border-slate-200 rounded-lg p-3">
                      {req.pendingConsentCount > 0
                        ? `${req.pendingConsentCount} executive intro(s) awaiting double opt-in confirmation. Executive identity will unlock here automatically once booked.`
                        : 'No meetings booked yet. Your Glilot partner will request double opt-in from vetted executives.'}
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {req.confirmedIntros.map((ci) => (
                        <div
                          key={ci.id}
                          className="text-xs bg-sky-50 border border-sky-200 rounded-lg px-3 py-2 space-y-0.5"
                        >
                          <div className="font-semibold text-sky-950">{ci.displayTitle}</div>
                          <div className="text-[11px] text-sky-700">{ci.status} · {ci.date}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
