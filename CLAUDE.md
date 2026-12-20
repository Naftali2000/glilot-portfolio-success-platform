# CLAUDE.md: Glilot+ Portfolio Success Platform

Prototype for the Glilot Capital "AI & Business Solutions Specialist" assignment, Option 3
(founder portal + internal Value Creation console). Deadline: Wednesday, December 23, 2026.

## Principles
- AI reads notes into structured signals (`src/engine/signals.js` schema); guardrails in
  `src/engine/matchingEngine.js` read only signals + engagement history. Never add rules that
  match specific sentences from the dataset.
- Every rule takes an `asOf` date through `makeContext(state, asOf)`; nothing uses a fixed date.
- Founders only ever receive `projectFounderView()` output from `api/founder.js`. The browser
  bundle must not import `server/seed.js`.
- Only the relationship owner approves outreach (`api/state.js`); the server re-checks guardrails.
- AI prompts are built server-side in `api/_lib/ai.js`; the browser sends IDs only.

## Commands
- `npm test` runs the trap-case, permission and render tests. Keep them green.
- `npm run build` builds the frontend.

## Environment
`SESSION_SECRET`, Upstash (`KV_REST_API_URL`, `KV_REST_API_TOKEN`), optional `GEMINI_API_KEY`
(billing-enabled) with `AI_PAID_TIER=true`. See `.env.example`.
