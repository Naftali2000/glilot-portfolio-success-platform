# Handoff: Glilot+ Portfolio Success Platform

Glilot Capital assignment, Option 3. Due **Wed Dec 23, 2026**.
Live: https://glilot-portfolio-success-platform.vercel.app (every push to `main` deploys on Vercel).
Read `CLAUDE.md` first for the design rules.

## Run locally

```bash
npm install
cp .env.example .env.local   # set SESSION_SECRET at minimum
npm test                     # vitest: traps, permissions, uploads, founder loop, renders (56 tests)
npm run build
npx vercel dev               # frontend + /api functions together (needs the Vercel CLI, linked to the project)
```

Environment variables (production values are already set in Vercel; pull them with `vercel env pull` if you want them locally):

| Var | Needed | Notes |
|---|---|---|
| `SESSION_SECRET` | yes | Long random string. Signs the session cookie. |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | for persistence | Upstash Redis. Without them, state lives in memory and resets. |
| `GEMINI_API_KEY` | optional | Without it, the rule-based reader and templates are used. |
| `AI_PAID_TIER` | optional | `true` once the Gemini key is on a billing-enabled project. Not set in prod (free tier, by choice). |
| `AI_TIMEOUT_MS` | optional | Total AI budget per call, default 40000. |
| `AI_DAILY_CAP` | optional | AI calls per day across the demo, default 600. |
| `DEMO_PASSWORD` | optional | Default `glilot-demo`. |

Demo accounts: `admin@glilot.demo`, `partner.a|b|c@glilot.demo`, `founder@<company>.demo` (e.g. `founder@accesspilot.demo`). The password is `glilot-demo`.

## State as of Dec 21

Everything below is live and covered by tests.

- **Design:** night "glass" theme by default (Glilot-navy glow, glass panels, Glilot blue as the one accent), light mode still available; floating top toolbar instead of a sidebar; orb maps on Overview (portfolio) and Requests & matching (request → cleared / held back → executives); Geist font; phone layouts checked at 390 px.
- **Overview:** KPI strip; requests by status; why people are held back; unmet demand; who we can introduce by company; impact figures (intro-to-meeting rate, requests we can act on, days to first approved intro); intro outcomes. Clicking a status, hold reason or company filters the requests table. Ranked counts use one aligned list layout (`src/components/BarList.jsx`).
- **Founder portal:** five-step timeline per request; names only after Meeting Booked, and only on that request; founders can answer "Needs clarification" requests in place (`addDetail` in `api/founder.js`).
- **AI:** Gemini 3.5 Flash-Lite, fallback 3.8 Flash, rule-based fallback for everything. Prompts get today's date and the founder's timing. An AI hold covering more than half of all topics falls back to the rule-based reading (`guardOverbroadTopics` in `src/engine/signals.js`).
- **Security:** server-enforced roles, signed HttpOnly/Secure/SameSite cookie, rate limits, data caps, CSP/HSTS/frame headers, AI key server-side only. Only the Value Creation Lead can reset or upload a whole workbook; empty workbooks are refused.
- **Performance:** Overview and Data lab load on demand; first download about 480 KB.
- **Tried and reverted:** a From/To date comparison in the header (Naftali preferred the single As of date). It is in git history (commit e023d51) if it is ever wanted.

## Pending

1. **Submission email:** to be written from scratch when the build is final. It needs an Assumptions section and a "how I changed the dataset and why" section (outreach queue, audit log, cached AI note signals, rows written back). Old draft removed in commit 6d5a396.
2. **Screenshots:** `docs/screenshots/` shows the old design; retake before sending.
3. **Reset the demo data** (Value Creation Lead, reset button) right before sending, so reviewers start clean.
4. Check the live site on a real iPhone and Android phone.
5. Optional: a small "try these 3 things" strip on the sign-in page for reviewers (Naftali said not now).

Local-only material (not in git): `AUDIT.md` in this folder, and the study deck in `../Private study/`.
