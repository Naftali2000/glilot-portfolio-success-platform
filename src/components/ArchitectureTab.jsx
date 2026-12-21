import React from 'react';
import { Layers, Lock, DollarSign, BarChart3, GitBranch, AlertTriangle } from 'lucide-react';

export default function ArchitectureTab({ tokenStats, storageMode, aiConfigured, aiPaidTier }) {
  return (
    <div className="space-y-5">
      <div className="bg-card rounded-xl border border-border p-6 shadow-xs space-y-3">
        <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
          <Layers className="w-5 h-5 text-muted-foreground" />
          System Architecture, Security &amp; Operating Economics
        </h2>
        <p className="text-xs text-muted-foreground leading-relaxed max-w-4xl">
          Designed around one core VC operational truth: <strong>Glilot&apos;s CISO &amp; executive advisory network is a high-trust moat.</strong> One duplicate pitch or ignored Do-Not-Contact request burns relationship capital. Therefore, this platform splits the work in two. <strong>AI reads</strong> each meeting note once into structured signals (contact status, hold dates, topics, budget, incumbents) and drafts outreach. <strong>Code decides</strong>: every guardrail reads only those signals plus the engagement history, is evaluated against an "as of" date, and is checked again on the server before anything is approved. The AI can never override a block.
        </p>

        <div className="grid sm:grid-cols-2 2xl:grid-cols-4 gap-3 pt-2 text-xs">
          <div className="bg-muted/50 border border-border rounded-xl p-3.5 space-y-1">
            <div className="font-bold text-foreground">1. Data Ingestion</div>
            <p className="text-muted-foreground">Excel upload or note entry today (Affinity sync in production) + founder intake. Stored server-side in Upstash Redis.</p>
          </div>
          <div className="bg-muted/50 border border-border rounded-xl p-3.5 space-y-1">
            <div className="font-bold text-foreground">2. AI note reader → rules</div>
            <p className="text-muted-foreground">Notes become signals (cached by note hash, read once). Rules: do-not-contact, dated holds, incumbent locks, duplicates, stale pendings, wrong-topic.</p>
          </div>
          <div className="bg-muted/50 border border-border rounded-xl p-3.5 space-y-1">
            <div className="font-bold text-foreground">3. Tiered Gemini AI</div>
            <p className="text-muted-foreground">Server-built prompts on <code>gemini-3.5-flash-lite</code> (fallback <code>gemini-3.8-flash</code>) for note reading, synthesis and drafts. Rule-based fallback if AI is off.</p>
          </div>
          <div className="bg-muted/50 border border-border rounded-xl p-3.5 space-y-1">
            <div className="font-bold text-foreground">4. Approval → Obert</div>
            <p className="text-muted-foreground">Only the relationship owner approves. Idempotent Obert payload, engagement row written back, outcome callbacks update the founder view.</p>
          </div>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-5 items-start">
        {/* Security & RBAC */}
        <div className="bg-card rounded-xl border border-border p-5 shadow-xs space-y-3 text-xs">
          <h3 className="text-sm font-bold text-foreground flex items-center gap-1.5">
            <Lock className="w-4 h-4 text-muted-foreground" />
            Security, Privacy &amp; Access Control (RBAC)
          </h3>
          <ul className="space-y-2 text-foreground/80 list-disc list-inside">
            <li><strong>Real sign-in, server-enforced roles:</strong> HMAC-signed HttpOnly session cookies. Founder accounts can only call the founder API, which builds their view on the server from their own company; notes, do-not-contact flags and other companies' data never reach their browser.</li>
            <li><strong>Double opt-in identity reveal:</strong> founders see anonymised role/tier bands until an executive agrees to a meeting.</li>
            <li><strong>Owner-only approvals:</strong> any partner can draft, only the relationship owner can approve; approver and time are recorded in an audit log.</li>
            <li><strong>Closed AI endpoint:</strong> the browser sends IDs only; prompts are built on the server from stored data. Rate limits (per IP per minute, plus a daily cap) are kept in Redis so they hold across serverless instances. The key never reaches the browser.</li>
            <li><strong>Data use:</strong> {aiPaidTier ? 'Gemini paid tier (prompts are not used to train Google models).' : 'Use a billing-enabled Gemini key in production: on the free tier Google may use prompts to improve its products.'}</li>
            <li><strong>Status here:</strong> storage {storageMode === 'upstash' ? 'Upstash Redis' : 'in-memory (not connected)'} · AI {aiConfigured ? 'on' : 'off (rule-based fallback)'}.</li>
            <li><strong>Production path:</strong> SSO/OIDC instead of demo accounts, Postgres with row-level security, enterprise zero-data-retention AI terms.</li>
          </ul>
        </div>

        {/* Token Cost Economics */}
        <div className="bg-card rounded-xl border border-border p-5 shadow-xs space-y-3 text-xs">
          <h3 className="text-sm font-bold text-foreground flex items-center gap-1.5">
            <DollarSign className="w-4 h-4 text-muted-foreground" />
            Scalability &amp; Operating Cost Model
          </h3>
          <div className="bg-muted/50 border border-border rounded-lg p-3 space-y-1">
            <div className="font-semibold text-foreground/90">Current Session Telemetry</div>
            <div className="text-muted-foreground">
              Live LLM Calls: <strong>{tokenStats.calls}</strong> · Total Tokens: <strong>{tokenStats.totalTokens.toLocaleString()}</strong> · Estimated cost: <strong>${tokenStats.estimatedPaidUsd.toFixed(5)}</strong>
            </div>
          </div>
          <ul className="space-y-1.5 text-foreground/80 list-disc list-inside">
            <li><strong>Read each note once:</strong> signals are cached by a hash of the note, so only new or edited notes cost tokens (the whole 80-note dataset is about 4 calls).</li>
            <li><strong>Rules before AI:</strong> only the top 6 cleared candidates go to the synthesis prompt.</li>
            <li><strong>Scale math (500 execs, 500 new notes and 100 requests a month):</strong> roughly 1 USD a month on Gemini Flash-Lite paid tier.</li>
            <li><strong>At 5,000+ Execs:</strong> Add vector pre-retrieval (pgvector) + incremental delta-indexing triggered only when an Affinity note changes.</li>
          </ul>
        </div>

        {/* Integrations */}
        <div className="bg-card rounded-xl border border-border p-5 shadow-xs space-y-3 text-xs">
          <h3 className="text-sm font-bold text-foreground flex items-center gap-1.5">
            <GitBranch className="w-4 h-4 text-muted-foreground" />
            Production Integration Blueprint
          </h3>
          <ul className="space-y-1.5 text-foreground/80 list-disc list-inside">
            <li><strong>Affinity CRM (Inbound):</strong> Scheduled webhook/API sync pulling Person/Organization fields, Relationship Owner, Tier, and timestamped Notes.</li>
            <li><strong>Obert (Outbound + Callback):</strong> Approved drafts POST an idempotent JSON payload (<code>obert_Portfolio_Exec_Request</code>) to Obert; status webhooks (<code>Sent</code>, <code>Replied</code>, <code>Meeting Booked</code>) update both suppression rules and Founder visibility.</li>
            <li><strong>Slack / Email Digest:</strong> Weekly Partner A/B/C approval queue + nudges for intros with no answer.</li>
          </ul>
        </div>

        {/* KPIs & Honest Limitations */}
        <div className="bg-card rounded-xl border border-border p-5 shadow-xs space-y-3 text-xs">
          <h3 className="text-sm font-bold text-foreground flex items-center gap-1.5">
            <BarChart3 className="w-4 h-4 text-muted-foreground" />
            Success Metrics &amp; Honest Limitations
          </h3>
          <ul className="space-y-1.5 text-foreground/80 list-disc list-inside">
            <li><strong>Business KPIs:</strong> Intro-to-meeting acceptance rate, median request-to-intro turnaround time (target &lt;48h), 0% duplicate/DNC violations, founder NPS on Value Creation portal.</li>
            <li><strong>Limitations:</strong> one shared demo dataset for all reviewers (the admin can reset it); demo accounts instead of SSO; the rule-based fallback reader handles common phrasings but not every wording, which is why the AI reader is the primary path; no live email, calendar or job-change feeds (which would catch cases like E09 automatically).</li>
          </ul>
        </div>
      </div>

      <div className="bg-card border rounded-xl p-4 text-xs text-foreground/85 flex items-start gap-2.5">
        <AlertTriangle className="w-4 h-4 text-muted-foreground shrink-0 mt-0.5" />
        <div>
          <strong>Covered by the automated test suite (48 tests, run on every change):</strong> Hard DNC (E07), Reorg Hold (E26), Non-Commercial Only (E28), Educational-Only (E08), Cloud Pitch Opt-Out (E16), Job-Change Reset (E09), Temporal Re-Opening post-audit (E13), Incumbent Lock on Buying vs Educational Openness (E20 on R01 vs R04), Scope Disambiguation (E12 → AgentProof not AgentFence; E15 → DataAtlas not DataHarbor; E23 Blocked on AgentFence yet Open on AgentProof), Unmet Portfolio Whitespace (E29), stale pending intros (E04, E19), holds that expire with the as-of date (E03, E26), reworded notes, and the server's permission checks.
        </div>
      </div>
    </div>
  );
}
