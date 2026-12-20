# Handoff: Glilot+ Portfolio Success Platform

Glilot Capital assignment, Option 3. Due **Wed Dec 23, 2026**.
Live: https://glilot-portfolio-success-platform.vercel.app (every push to `main` deploys on Vercel).
Read `CLAUDE.md` first for the design rules.

## Run locally

```bash
npm install
cp .env.example .env.local   # set SESSION_SECRET at minimum
npm test                     # vitest: trap cases, permissions, screen renders (44 tests)
npm run build
npx vercel dev               # frontend + /api functions together (needs the Vercel CLI, linked to the project)
```

Environment variables (production values are already set in Vercel; pull them with `vercel env pull` if you want them locally):

| Var | Needed | Notes |
|---|---|---|
| `SESSION_SECRET` | yes | Long random string. Signs the session cookie. |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | for persistence | Upstash Redis. Without them, state lives in memory and resets. |
| `GEMINI_API_KEY` | optional | Without it, the rule-based reader and templates are used. |
| `AI_PAID_TIER` | optional | `true` once the Gemini key is on a billing-enabled project. Not set in prod yet. |
| `AI_TIMEOUT_MS` | optional | Total AI budget per call, default 40000. |
| `DEMO_PASSWORD` | optional | Default `glilot-demo`. |

Demo accounts: `admin@glilot.demo`, `partner.a|b|c@glilot.demo`, `founder@<company>.demo` (e.g. `founder@accesspilot.demo`). The password is `glilot-demo`.

## Done

- Must-fix list from the Gemini audit: signals-based guardrails, `asOf` dates, server-side roles, tests, deployed.
- Background AI note reading with a cooldown; per-call AI deadlines (fixes the 504).
- Light/dark mode; Tailwind v4 + shadcn/ui (new-york-v4) across all screens; tidy sign-in; phone layout.
- This last pass (Dec 20):
  - **Left sidebar** (shadcn Sidebar). It collapses to icons on desktop and becomes a slide-in sheet on phones (`src/components/AppSidebar.jsx`).
  - **Overview page with charts** (shadcn Chart + recharts 3): requests by status, why people are held back, unmet demand, cleared vs held back by company, and intro outcomes (`src/components/Overview.jsx`).
  - **Sortable tables**: all requests on the Overview (a row opens it in Requests & matching), and the Outreach queue on desktop. Phones keep cards. Helper: `src/components/sortable.jsx`.
  - **Match-strength bars** on advisor cards and a **held-back reasons chart** in step 3 (`InternalConsole.jsx`). Plain names for holds are in `src/components/guardrailNames.js`.
  - **Founder request timelines**: 5 steps, vertical on phones and horizontal from tablet width (`FounderPortal.jsx`).
  - Header is now a light/dark bar inside the content area (`TopNav.jsx`).
  - Tests and build pass, and there's no horizontal scroll at 390px or 1440px. **Not yet verified on the live deploy after this push.**

- Dec 20, on Naftali's computer:
  - Live deploy checked: the sidebar, Overview charts and tables are live; no API key in the bundle.
  - **Glilot logo** from glilotcapital.com (`src/components/GlilotLogo.jsx`): mark in the header and sidebar, wordmark on sign-in, favicon.
  - **Security pass** done (`api/_lib/security.js`): per-IP and per-account login limits; founder request spam limits and caps; write limits and data caps on the internal API; uploads sanitized; one daily AI cap that also covers background note reading; prompt inputs clipped and founder text fenced as data; `/api/auth` GET shows storage and AI health only to the Glilot team; CSP, HSTS and other headers in `vercel.json` (theme script moved to `public/theme-init.js`); `xlsx` upgraded to SheetJS 0.20.3, so `npm audit` is clean. 47 tests.
  - **Submission email** rewritten; screenshots in `docs/screenshots/`.

## Pending

1. Check the live deploy on a real phone (iPhone + Android).
2. ~~Glilot logo~~ done.
3. ~~Security audit~~ done (original checklist kept below for reference):
   - rate limiting and spam on `/api/auth` (login brute force), `/api/founder` (submitRequest) and `/api/ai` (Gemini cost abuse);
   - auth and role checks on every endpoint in `api/`;
   - the API key never reaches the browser (check the built bundle for `GEMINI`);
   - prompt injection through meeting notes and founder request text (`api/_lib/ai.js`). The AI output is only advisory and the guardrails are code, but cap input sizes;
   - security headers in `vercel.json` (CSP, X-Frame-Options, Referrer-Policy, HSTS);
   - cookie flags (HttpOnly, Secure, SameSite) in `api/_lib/auth.js`;
   - the public `/api/auth` GET health info (storage mode, AI status). Decide whether it should stay public;
   - `npm audit` (the `xlsx` package has known advisories; parsing happens in the browser only);
   - the size of the Data lab upload and dataset replace.
4. **Findings/insights view** (parked by Naftali): blocked counts and reasons, strongest and unmatched requests. The Overview charts cover part of this; consider a presentation slide.
5. ~~Submission email polish~~ done.
6. Optional: code-split recharts (the bundle is over 500 kB), and finish converting `NetworkInsights.jsx` and `ArchitectureTab.jsx` to shadcn Card/Badge.
