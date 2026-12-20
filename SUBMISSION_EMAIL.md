Subject: AI & Business Solutions Specialist: Practical Assignment (Option 3), Naftali Zuckerman

Hi [Name],

Thank you for the opportunity. I chose **Option 3, the founder-facing Portfolio Success Platform**, and built **Glilot+**: a working prototype with a founder portal and an internal Value Creation console, running on all five sheets of the dataset you sent.

**Live prototype:** https://glilot-portfolio-success-platform.vercel.app
No setup is needed. The sign-in page has one-click buttons for every role. To sign in by email instead, the password for every demo account is `glilot-demo` (for example `partner.a@glilot.demo` or `founder@accesspilot.demo`).

Five screenshots are attached: sign-in, Overview, Requests & matching, the founder portal, and the phone layout.

---

### 1. A five-minute walkthrough

1. **Overview (Value Creation Lead).** One page shows every open request, who can be introduced, which intros are waiting for approval, and why people are held back (topic on hold, do-not-contact, a vendor just chosen, an intro already in flight). Click any row to open that request.
2. **Guardrails (Requests & matching).** Open `R01` for AccessPilot. `E13` is cleared again because her note says the audit is done, while `E20` is held back because he just chose an incumbent. Open `R04` (advice only) and `E20` comes back with a caution. Compare `R06` and `R02` for `E12` and `E23` to see the duplicate-intro rule.
3. **Reworded data (Data lab).** Use the preset that has `E01` ask for no contact in new wording, or type your own note. Each note is read into structured signals, so the hold appears without any sentence matching. Then move the **As of** date to February 2027 and watch the February holds on `E03` and `E26` lift.
4. **Approval (Outreach queue).** As Partner B, draft an intro to `E01` on `R01`. It goes to Partner A, who owns that relationship, for approval. Sign in as Partner A, approve it, and set the Obert callback to **Meeting Booked**.
5. **Founder view.** Sign in as AccessPilot. The founder sees a five-step timeline for each request, and the executive's name appears only once the meeting is booked. Notes, do-not-contact flags and other companies' requests are never sent to the founder's browser.

---

### 2. Approach and key decisions

* **AI reads, code decides.** Glilot's network is a high-trust asset: one duplicate intro (`E04`, `E23`) or one ignored do-not-contact (`E07`) costs relationship capital. So the AI reads each meeting note once into structured signals (contact status, hold dates, topics wanted or declined, budget, incumbents, role changes). Deterministic rules read only those signals and the engagement history, against an "as of" date, and the server checks them again when an intro is submitted and when it is approved. The AI drafts only for people the rules cleared, and it cannot override a hold.
* **Stack.** React, Vite, Tailwind and shadcn/ui; Vercel serverless functions; Upstash Redis for shared state, the AI-signal cache and rate limits; Gemini (`gemini-3.5-flash-lite`, falling back to `gemini-3.8-flash`). Without an AI key, a rule-based reader and templates keep everything working.
* **Who sees what.** Every role receives only the data it is allowed to see, enforced on the server for each request. Founders reach a separate founder API that builds their view on the server. Partners can approve intros only for relationships they own, and every action is written to an audit log.
* **Security.** Signed HttpOnly, Secure, SameSite session cookies with roles inside the signed token; rate limits on sign-in, founder requests, data changes and AI calls, plus one daily AI spending cap; caps on stored data and on any text that reaches a prompt, with founder and note text marked as data rather than instructions; prompts built only on the server from IDs, so the AI key never reaches the browser; and security headers (CSP, HSTS, frame blocking). `npm audit` is clean.
* **Cost.** Each note is read once and cached by content hash, and only the top six cleared candidates reach the analysis prompt. At 500 executives, 500 new notes and 100 requests a month, that is roughly USD 1 a month.
* **Reliability.** 47 automated tests cover every planted trap in the data, reworded notes, holds that expire by date, permissions, and the abuse limits.
* **Trade-offs.** One shared demo dataset (the Value Creation Lead can reset it) and demo accounts rather than SSO. The rule-based fallback reader covers common phrasings only, which is why the AI reader is the main path.

---

### 3. Integrations, metrics and next steps

* **Integrations.** I modeled **Affinity** as the CRM of record (profiles, owners, tiers and dated notes, synced by API or webhook) and **Obert** as the outbound layer: it receives idempotent JSON payloads (`obert_<Portfolio>_<Exec>_<Request>`) and sends back status callbacks (Sent, Replied, Meeting Booked).
* **Metrics.** Intro-to-meeting conversion, median time from request to intro (target under 48 hours), zero do-not-contact or duplicate-outreach violations, on-time VIP catch-ups, and founder portal use.
* **Limitations.** A shared demo dataset rather than per-tenant Postgres; demo accounts rather than SSO; no live email, calendar or job-change feeds (which would catch moves like `E09` automatically).
* **Next steps.** (1) Connect the Affinity API read-only, move to Postgres with row-level security, and add SSO. (2) Add semantic retrieval and incremental note processing for a network of 5,000+ executives. (3) Send partner approvals as a Slack digest and connect live Obert callbacks.

I'd be glad to walk you through it and go deeper on any part of the design.

Best regards,
Naftali Zuckerman
