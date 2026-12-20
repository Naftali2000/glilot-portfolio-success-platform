# Glilot+ Portfolio Success Platform (Option 3 prototype)

A founder-facing portal plus an internal Glilot Value Creation console. Founders submit
requests for introductions, design partners, validation or advice and track progress.
The Glilot team triages them, matches them to the executive network, drafts outreach and
exports approved intros to a simulated Obert queue.

## How it decides who to contact

1. **AI reads every meeting note once** into structured signals: contact status, hold
   dates, topics they want or reject, budget, incumbent vendors, role changes. Results are
   cached by a hash of the note, so only new or edited notes cost tokens.
2. **Code decides.** Guardrails read only those signals plus the engagement history:
   do-not-contact, dated holds, incumbent locks, duplicate or in-flight intros, intros pending
   for more than 30 days (chase instead), wrong-topic matches. Every rule runs against an
   "as of" date (picker in the header), so holds expire on their own.
3. **The AI cannot override a block.** It only drafts for cleared executives, and the server
   re-checks every guardrail when an intro is submitted and again when it is approved.

Without an AI key the app still works: a rule-based reader produces the same signals for
common phrasings, and drafts come from templates.

## Access control

- Demo accounts with server-enforced roles (signed HttpOnly session cookies).
- Founder accounts reach only `/api/founder`, which builds their view on the server from
  their own company. Meeting notes, do-not-contact flags and other companies' data never
  reach a founder's browser; the browser bundle contains no dataset.
- Any partner can draft outreach; only the partner who owns the relationship can approve it.
  Approvals are recorded and written back to Engagement History.
- AI endpoint accepts IDs only and builds prompts on the server; rate limits live in Redis.

## Demo accounts

Password for all: `glilot-demo` (the login page also has one-click buttons).

| Account | Sees |
| --- | --- |
| admin@glilot.demo | Everything; can reset the demo data and upload a whole workbook |
| partner.a@glilot.demo, partner.b@..., partner.c@... | Everything; approves only their own relationships |
| founder@accesspilot.demo (one per portfolio company) | Their own company's requests and progress |

## Run locally

```bash
npm install
npm test          # 56 tests: every planted trap, reworded notes, expiring holds, permissions, uploads
npx vercel dev    # app + API (storage falls back to memory without Upstash)
```

## Deploy (Vercel)

1. Import the repo in Vercel (Vite is detected).
2. Add **Upstash Redis** from the Vercel Marketplace (Storage tab) and connect it to the project.
   This sets `KV_REST_API_URL` and `KV_REST_API_TOKEN`.
3. Set `SESSION_SECRET` (random string) and, optionally, `GEMINI_API_KEY` (billing-enabled)
   with `AI_PAID_TIER=true`.
4. Deploy.

## Layout

- `src/engine/signals.js`: signal schema, rule-based fallback reader, per-executive profile
- `src/engine/matchingEngine.js`: guardrails, scoring, founder projection, insights
- `api/auth.js`, `api/state.js`, `api/founder.js`, `api/ai.js`: server routes
- `api/_lib/`: sessions, Upstash storage, AI prompts, shared server operations
- `server/seed.js`: the five sheets of the provided workbook (server-side only)
- `tests/`: trap-case, permission and render tests
