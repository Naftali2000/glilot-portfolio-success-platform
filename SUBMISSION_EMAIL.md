Subject: Re: AI & Business Solutions Specialist – Practical Assignment Submission (Naftali Zuckerman)

Hi [Recruiter / Hiring Team Name],

Thank you for the opportunity to work on this assignment. I selected **Option 3: External-Facing Portfolio Success Platform** and built a functional dual-interface prototype (**Glilot+ Portfolio Success**) using all five sheets of the provided dataset.

### 1. Working Prototype & 60-Second Guided Exploration
* **Live Prototype URL:** https://glilot-portfolio-success-platform.vercel.app
* **Access / Demo Credentials:** No purchase or API key needed. Sign in with one click from the login page, or use any account below with password `glilot-demo`:
  * **Glilot team:** `admin@glilot.demo`, `partner.a@glilot.demo`, `partner.b@glilot.demo`, `partner.c@glilot.demo`
  * **Founders:** `founder@accesspilot.demo`, `founder@agentfence.demo`, `founder@codebeacon.demo` (one per portfolio company)
* **Recommended 4-Step Test:**
  1. **Guardrails (Partner A):** Open `R01` (*AccessPilot*). `E13` is re-opened after her audit while `E20` is blocked because he chose an incumbent; open `R04` (advice only) and `E20` is allowed with a caution. Compare `R06` (*AgentProof*) and `R02` (*AgentFence*) for `E12` and `E23`.
  2. **Reworded data (Live Data Lab):** Use the preset that has `E01` ask for no contact in new wording, or write your own note in any phrasing. Each note is read into structured signals, so the block appears without any sentence-matching. Then move the **As of** date in the header to February 2027 and watch the February holds (`E03`, `E26`) lift.
  3. **Approval and Obert:** As Partner B, draft an intro for `E01` on `R01`: it goes to Partner A for approval. Sign in as Partner A, approve it in the **Obert Queue**, and set the callback to **Meeting Booked**.
  4. **Founder isolation:** Sign in as `founder@accesspilot.demo`. The confirmed intro now shows, while notes, do-not-contact flags and other companies' requests are never sent to the founder's browser.

---

### 2. Approach, Architecture & Key Trade-Offs
* **Core thesis: AI reads, code decides.** Glilot's executive network is a high-trust asset; one duplicate intro (`E04`, `E23`) or ignored do-not-contact (`E07`) costs relationship capital. The AI reads each meeting note once into structured signals (contact status, hold dates, topics wanted or rejected, budget, incumbents, role changes). Deterministic guardrails read only those signals plus engagement history, run against an "as of" date, and are re-checked on the server at submission and approval. The AI only drafts for cleared executives and cannot override a block.
* **Tech stack:** React + Vite + Tailwind; Vercel serverless functions; Upstash Redis for shared state, AI-signal cache and rate limits; Gemini API (`gemini-3.5-flash-lite`, falling back to `gemini-3.8-flash`). Without an AI key, a rule-based reader and templates keep everything working.
* **Security:** signed HttpOnly sessions with server-enforced roles; founders can only reach a founder API that builds their view server-side; owner-only approvals with an audit log; the AI endpoint takes IDs only and builds prompts server-side, with Redis-backed rate limits and a daily cap. Production would use a billing-enabled Gemini key (prompts not used for training) or an enterprise zero-retention agreement.
* **Cost:** each note is read once (cached by content hash), and only the top six cleared candidates reach the synthesis prompt; at 500 executives, 500 new notes and 100 requests a month that is roughly USD 1 a month.
* **Who sees what (say this in the demo):** every account only receives the data its role is allowed to see, and the server enforces it on every request, not the browser. A founder account gets a view built on the server with only its own company's requests and anonymized matches; executive names appear only after the executive agrees to meet. Partners can approve intros only for relationships they own. All demo accounts use the password `glilot-demo`, and the sign-in page has one-click buttons for each role.
* **Reliability:** 44 automated tests cover every planted trap, reworded notes, holds expiring by date, and the permission checks.
* **Trade-offs:** one shared demo dataset (the admin account can reset it); demo accounts rather than SSO; the rule-based fallback reader covers common phrasings only, which is why the AI reader is the primary path.

---

### 3. Integrations, Success Metrics, Limitations & Next Steps
* **Assumptions & Integrations:** Modeled **Affinity** as the inbound CRM system of record (profiles, owners, tiers, timestamped notes via API/webhook sync) and **Obert** as the outbound sequencing layer receiving idempotent JSON webhooks (`obert_<Portfolio>_<Exec>_<Request>`) and returning status callbacks (`Sent` → `Replied` → `Meeting Booked`).
* **Measurable Business KPIs:** Intro-to-meeting conversion rate, median request-to-intro turnaround time (target <48h), 0% DNC/duplicate outreach violations, overdue VIP catch-up SLA compliance, and founder portal engagement.
* **Limitations:** shared demo dataset rather than per-tenant Postgres; demo accounts rather than SSO; no live email, calendar or job-change feeds (which would flag transitions like `E09` automatically).
* **Recommended Next Steps:** (1) Connect the read-only Affinity API, move to Postgres with row-level security, and add SSO/OIDC; (2) add pgvector semantic pre-retrieval + incremental note-delta processing for 5,000+ executive scale; (3) enable Slack Partner approval digests and live Obert webhook callbacks.

Looking forward to walking through the solution and discussing the architecture in detail.

Best regards,
Naftali Zuckerman
