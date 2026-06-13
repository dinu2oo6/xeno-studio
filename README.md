# XENO Studio — an AI marketing employee (not a CRM with a chatbot)

A mini-CRM for **Vibe & Co.** (a fictional Indian fashion brand) built for the Xeno engineering take-home. Most submissions to this brief are "a CRM that also has an AI chat box." This one inverts that: it's an **autonomous marketing colleague** whose body happens to be a CRM.

**The thesis:** the AI does not *assist* the product — the AI *is* the product, and it operates through **one verified action layer**.

- It **proposes**, a human **approves with one click**, and only then does deterministic code **send**. The agent has no way to launch a campaign itself.
- It **watches** results as they stream in, and **autonomously pauses** a send that starts failing — before a human notices.
- It **attributes revenue** back to the campaign that drove each order.
- It **remembers** the brand voice and **learns** what worked, feeding that into the next proposal.

Every one of those actions — by the AI, by the safety watchdog, or by a human — flows through the same audited layer and shows up live in an **Activity** timeline. *There is nothing a human can do that the AI can't, and nothing the AI does that bypasses the system's rules.*

---

## The closed loop

```
  marketer states a goal ("win back lapsed Mumbai VIPs")
            │
            ▼
   ┌──────────────────┐   propose_campaign (NO send — drafts only)
   │  AI Copilot       │──────────────┐
   │  (Groq, tool-use) │              ▼
   └──────────────────┘     ┌───────────────────┐  real audience size +
            ▲               │  Proposal card     │  projected delivered/
            │               │  (human reviews)   │  opened/clicked
            │               └─────────┬─────────┘
   learnings + debrief                │ ONE CLICK approve  ◀── the only path to a send
   feed the next proposal             ▼
            │               ┌───────────────────┐
            │               │ launchCampaign()   │  deterministic, non-LLM
            │               │ (chunked fan-out)  │
            │               └─────────┬─────────┘
            │                         ▼
   ┌──────────────────┐     ┌───────────────────┐  simulated delivery,
   │  Debrief +        │◀────│ Channel service    │  async receipts
   │  attribution      │     │ (95/40/15, retries)│
   └──────────────────┘     └─────────┬─────────┘
            ▲                          │ delivered/opened/clicked/FAILED
            │                          ▼
            │               ┌───────────────────┐  idempotent receipts +
            └───────────────│  Watchdog          │  auto-pause on >20% failure
                            └───────────────────┘
```

---

## Architecture

```
┌──────────────────────┐   Google OAuth (Firebase Auth)
│  React Frontend      │   ID token on every API call
│  Vite + TS + Tailwind│   Activity feed + live campaigns via onSnapshot
└────────┬─────────────┘
         │ REST + SSE                 ┌─────────────────────┐
         ▼                            │  Firestore           │
┌──────────────────────┐  writes      │  customers, orders   │
│  CRM Backend :3001   │─────────────▶│  segments, campaigns │
│  Express + TS        │  onSnapshot  │  proposals           │
│  • /api/chat (agent) │◀── live ─────│  agent_activity      │
│  • /api/proposals    │   updates    │  learnings, settings │
│  • /api/campaigns    │              │  communications,     │
│  • /api/ingest  ◀────┼── x-api-key  │  comm_events         │
│  • /api/receipts ◀───┼──┐           └─────────────────────┘
└────────┬─────────────┘  │ delivery receipts (idempotent)
         │ POST /send      │ + watchdog auto-pause
         ▼                 │
┌──────────────────────┐  │  simulates a messaging vendor:
│ Channel Service :3002│──┘  95% delivered, 40% open, 15% click, 5% fail
│ in-memory job queue  │     • /control/pause · /control/resume
│ concurrency 10,      │     • /control/chaos  (failure-spike injector)
│ retry w/ backoff     │     • holds jobs for paused campaigns
└──────────────────────┘
```

Three independently deployable services. The channel service models the **full lifecycle of a communication** as a separate process that calls back into `/api/receipts` exactly like a real vendor webhook — the two-service, callback-driven loop the brief asks for.

## Stack

| Layer | Choice |
|---|---|
| Frontend | React 19, Vite, TypeScript, Tailwind v4, Framer Motion, Recharts |
| Auth | Firebase Authentication (Google OAuth) for humans; `x-api-key` for ingestion |
| AI | Groq — Llama 3.3 70B (function calling + JSON mode, streamed over SSE) |
| Database | Firebase Firestore (real-time `onSnapshot` UI) |
| Backend / Channel | Express + TypeScript ×2 |

## The agent's tools (its entire surface)

The agent acts **only** through these functions — the same operations the UI buttons call:

`preview_segment` · `create_segment` · **`propose_campaign`** · `get_campaign_stats` · `list_segments` · `list_campaigns` · `suggest_opportunities` · **`pause_campaign`** · **`update_brand_profile`**

Notably **there is no `launch_campaign`**. The agent can size an audience, draft a message, and propose — but the proposal must be approved by a human through `POST /api/proposals/:id/approve`, a route the LLM never touches. That single design choice is the safety story and the product story at once.

## What makes it AI-native (feature by feature)

1. **Approval gate.** `propose_campaign` writes a `proposals` doc with the real audience count and projected delivered/opened/clicked (computed from the simulator's known rates), rendered in chat as an editable **Proposal card**. One click launches; dismiss sends nothing. *(`services/proposals.ts`, `routes/proposals.ts`, `StrategyPanel.tsx`)*
2. **Autonomous anomaly watchdog.** Every `failed` receipt checks the running failure rate; past 20% (after ≥20 deliveries) it **auto-pauses** the campaign in a Firestore transaction (trips exactly once, no LLM, can't hallucinate) and writes its reasoning to the activity feed. *(`services/campaignControl.ts` → `maybeTripWatchdog`, wired in `routes/receipts.ts`)*
3. **Revenue attribution.** When an order is ingested, last-touch logic credits it to the customer's most-engaged recent communication and ticks `stats.converted` / `stats.revenue` — idempotent per communication. Directly answers the brief's "order came because of this communication." *(`services/attribution.ts`)*
4. **Memory.** A brand profile (voice / banned words / product context) and a `learnings` store are injected into every drafting call, so the agent stays on-brand and gets smarter. On completion the agent **debriefs itself** and distils a reusable learning for next time. *(`services/memory.ts`, `services/debrief.ts`)*
5. **A/B testing.** Supply a second variant and the launch runs a deterministic 50/50 split; per-variant click-through is tracked and the winner is surfaced in the campaign view and debrief. *(`services/launch.ts`, `variantStats` in `routes/receipts.ts`)*
6. **Activity feed.** One live, actor-coded audit timeline (Copilot / Watchdog / human) of every state change — the "watch the AI work" surface. *(`components/activity/ActivityFeed.tsx`)*
7. **NL → segment rules** and **3-tone message variants** (carried over and now brand-voice-aware). *(`routes/ai.ts`)*

## Design decisions & trade-offs (what I'd do at scale vs. here)

- **One verified action layer.** The agent's tools and the UI buttons invoke the *same* services. The agent isn't "given access" to modules — the modules only exist as callable actions, every one audited. This is why the agent is both powerful and safe.
- **Idempotent receipts.** `comm_events` doc id = `commId_eventType` (and `commId_converted` for attribution), so duplicate vendor callbacks and re-ingested orders can never double-count. This is what makes the agent's stats trustworthy enough to act on.
- **Watchdog as a transaction, not an LLM call.** Irreversible safety decisions must be deterministic. The watchdog reads stats and trips atomically — *at scale* this becomes a stream processor over the receipt topic; the decision logic is identical.
- **In-memory rule evaluation, cached customer set & in-memory delivery queue.** Segment rules (AND/OR trees) are evaluated in-process over the customer set, which is **cached for a short TTL and invalidated on ingest** (`db/segments.ts`) — so previews/launches cost ~0 extra Firestore reads instead of a full-collection scan each, keeping the app inside the Firestore free-tier daily caps. The channel queue is a concurrency-limited in-process queue with exponential-backoff retries. *At scale*: warehouse-backed segmentation + a shared cache / materialized view + SQS/BullMQ. *Here*: simpler, no extra infra, same observable behaviour. The design point I'm demonstrating is the **agent loop**, not raw throughput.
- **Pre-computed aggregates.** `totalSpent` / `orderCount` / `daysSinceLastOrder` are updated transactionally on order ingest, so segmentation never scans orders.
- **Two auth planes.** Humans use Google OAuth (verified server-side); machines use `x-api-key` for ingestion — matching how a CRM actually receives POS/e-commerce data.
- **Resilience.** A global unhandled-rejection handler keeps the server serving through a transient Firestore error (receipts are idempotent and the channel retries, so a dropped callback is recoverable) instead of crashing the process.

### Known scale note (and the honest version)
The customer set is cached in-process (above), so segmentation is cheap; each receipt still performs several Firestore ops. At 1k customers this runs comfortably on the **Firestore free (Spark) plan**; at 1M it isn't — that's the warehouse-segmentation + stream-processing answer above. Practical free-tier tips for a demo: seed once per day (the seed is ~6k writes), and keep demo campaigns to a few hundred recipients so the receipt-storm writes stay well under the 20k/day cap.

## What I deliberately did NOT build (scoping)

No multi-tenant orgs, no RBAC, no email/rich-template builder, no real messaging-provider integration, no analytics beyond campaign/segment/attribution stats. One channel modelled deeply (full lifecycle + retries + pause) beats four modelled shallowly. The A/B **auto-rollout** (test a slice, then promote the winner to the rest) is scoped out as a next step — the 50/50 split + winner reporting is shipped.

## Local setup

```bash
# 1. Firestore + seed (1,000 customers, 5,000 orders, demo segment, brand profile)
cd scripts && npm i && npx tsx seed.ts

# 2. Backend
cd backend && npm i && npm run dev        # :3001

# 3. Channel service
cd channel-service && npm i && npm run dev # :3002

# 4. Frontend
cd frontend && npm i && npm run dev        # :5173
```

Enable **Google** under Firebase Console → Authentication → Sign-in method. Secrets live in per-service `.env` files (see each `.env.example`); the Firebase admin key and all `.env`s are git-ignored.

### Environment

| File | Keys |
|---|---|
| `backend/.env` | `PORT`, `GROQ_API_KEY`, `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`, `CHANNEL_SERVICE_URL`, `INGEST_API_KEY` |
| `channel-service/.env` | `PORT`, `CRM_RECEIPT_URL` |
| `frontend/.env` | `VITE_BACKEND_URL`, `VITE_FIREBASE_*` (web config) |
| `scripts/.env` | Firebase admin credentials + `FIREBASE_WEB_API_KEY` |

## Demo script (the closed loop in ~2 minutes)

1. Open the **Strategy Panel**, type *"win back high-spending Mumbai customers who've gone quiet."* The agent previews the audience and returns a **Proposal card** with the real count and projected outcomes — nothing has sent.
2. Click **Approve & Launch**. The campaign appears in **Campaigns**, stats climbing live.
3. Inject a failure spike: `curl -X POST localhost:3002/control/chaos -d '{"failRate":0.6,"durationMs":30000}' -H 'Content-Type: application/json'`. The **watchdog auto-pauses** the send; the **Activity** feed shows its reasoning. Click **Resume** to finish.
4. Ingest an order for an engaged customer — the campaign's **Revenue attributed** card ticks up.
5. On completion the agent posts a **debrief** and stores a **learning** that informs the next proposal.

## Repo map

```
backend/src
  ai/            tools.ts · executor.ts · prompt.ts        ← the agent's action surface
  services/      proposals · campaignControl (+watchdog) · attribution · memory · debrief · activity · launch
  routes/        chat · proposals · campaigns · receipts · ingest · segments · ai · customers
channel-service/src
  workers/deliver.ts (queue + pause/hold) · simulator.ts (rates + chaos) · routes/{send,control}.ts
frontend/src
  components/strategy-panel (Proposal/Segment cards) · activity (feed) · campaigns (story + A/B + attribution)
  hooks/useLiveCampaign.ts (onSnapshot: campaigns, activity, ticker)
```

## Utility scripts

| Script | Purpose |
|---|---|
| `scripts/seed.ts` | Seed 1k customers + 5k orders + demo segment + brand profile |
| `scripts/cleanup.ts` | Wipe campaign run-state for a fresh demo |
| `scripts/get-test-token.ts` | Mint a Firebase ID token for curl-testing protected routes |
