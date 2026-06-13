# XENO Studio — AI-Native Mini CRM

An AI-first CRM for **Vibe & Co.** (a fictional Indian fashion brand): segment customers with plain English or a visual rule builder, launch personalized campaigns across WhatsApp/SMS/Email, and watch delivery happen live — with an AI strategist that *executes* (creates segments, launches campaigns, reads real stats) instead of just chatting.

Built for the Xeno FDE internship assignment.

---

## Architecture

```
┌──────────────────────┐   Google OAuth (Firebase Auth)
│  React Frontend      │   ID token on every API call
│  Vite + TS + Tailwind│
└────────┬─────────────┘
         │ REST + SSE                 ┌─────────────────────┐
         ▼                            │  Firestore           │
┌──────────────────────┐  writes      │  customers (1k+)     │
│  CRM Backend :3001   │─────────────▶│  orders (5k+)        │
│  Express + TS        │              │  segments            │
│  • /api/chat (Groq   │  onSnapshot  │  campaigns           │
│    agent, tool use)  │◀── live ─────│  communications      │
│  • /api/segments     │   updates    │  comm_events         │
│  • /api/campaigns    │   to UI      └─────────────────────┘
│  • /api/ingest  ◀────┼── x-api-key (server-to-server)
│  • /api/receipts ◀───┼──┐
└────────┬─────────────┘  │ delivery receipts (idempotent)
         │ POST /send      │
         ▼                 │
┌──────────────────────┐  │
│ Channel Service :3002│──┘
│ in-memory job queue  │   simulates vendor delivery:
│ (concurrency 10,     │   95% delivered, 40% open,
│  retry w/ backoff)   │   15% click, 5% fail
└──────────────────────┘
```

Three independently deployable services. The channel service simulates a messaging vendor: per-message async delivery with realistic delays and rates, calling back to `/api/receipts` exactly like a real vendor webhook.

## Stack

| Layer | Choice |
|---|---|
| Frontend | React 19, Vite, TypeScript, Tailwind v4, Framer Motion, Recharts |
| Auth | Firebase Authentication (Google OAuth 2.0) |
| AI | Groq — Llama 3.3 70B (function calling + JSON mode, streamed over SSE) |
| Database | Firebase Firestore (real-time `onSnapshot` UI updates) |
| Backend / Channel | Express + TypeScript ×2 |

## AI Features

1. **Agentic Strategy Panel** — chat that *does things*: the model calls real tools (`create_segment`, `launch_campaign`, `get_campaign_stats`, `suggest_opportunities`, …) in an agentic loop; tool calls and results render in the conversation. Guard-railed against fabrication (must list campaigns before quoting stats) with automatic recovery from malformed tool calls.
2. **Natural language → segment rules** — type "Mumbai shoppers who spent over 10k but inactive 60 days" in the Rule Builder; Groq (JSON mode) fills editable AND/OR conditions with a live audience count.
3. **AI message variants** — the Launch modal generates 3 tone-distinct message suggestions (warm / urgent / exclusive), each with `{name}` personalization.
4. **Morning Brief opportunities** — AI scans the customer base and proposes 3 prioritized campaign ideas with real audience counts; one click hands the idea to the agent.
5. **Campaign debrief** — completed campaigns get a 2-sentence AI performance summary from live stats.

## Design decisions

- **Idempotent receipts**: `comm_events` doc ID = `commId_eventType`, so duplicate vendor callbacks can never double-count stats.
- **Chunked fan-out**: campaign launches write communications in batches of 400 (Firestore caps batched writes at 500) and hand off to the channel service 200 messages per request.
- **In-memory delivery queue**: the channel service uses a concurrency-limited in-process queue with exponential-backoff retries (1s/2s/4s) on receipt callbacks — same observable behavior as BullMQ + Redis without external infra (at production scale this becomes SQS/BullMQ; the interface wouldn't change).
- **In-memory rule evaluation**: segment conditions (AND/OR trees) are evaluated in process over the customer set — at 1k–100k customers this is faster and simpler than maintaining Firestore composite indexes per filter combination.
- **Pre-computed customer aggregates**: `totalSpent`, `orderCount`, `daysSinceLastOrder` are updated transactionally on order ingest so segmentation never scans orders.
- **Network resilience**: Firestore is accessed via REST (`preferRest`) on the backend and forced long polling on the web SDK — works on networks that block gRPC/WebChannel streaming.
- **Two auth planes**: humans use Google OAuth (Firebase ID tokens verified server-side); machines use an `x-api-key` for ingestion — matching how a CRM actually receives data from POS/e-commerce systems.

## Local setup

```bash
# 1. Firestore + seed (1,000 customers, 5,000 orders)
cd scripts && npm i && npx tsx seed.ts

# 2. Backend
cd backend && npm i && npm run dev        # :3001

# 3. Channel service
cd channel-service && npm i && npm run dev # :3002

# 4. Frontend
cd frontend && npm i && npm run dev        # :5173
```

Enable **Google** under Firebase Console → Authentication → Sign-in method.

### Environment

| File | Keys |
|---|---|
| `backend/.env` | `PORT`, `GROQ_API_KEY`, `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`, `CHANNEL_SERVICE_URL`, `INGEST_API_KEY` |
| `channel-service/.env` | `PORT`, `CRM_RECEIPT_URL` |
| `frontend/.env` | `VITE_BACKEND_URL`, `VITE_FIREBASE_*` (web config) |
| `scripts/.env` | Firebase admin credentials + `FIREBASE_WEB_API_KEY` |

## Ingestion API (secure REST)

```bash
# Customers — single object or array of up to 500, validated
curl -X POST http://localhost:3001/api/ingest/customers \
  -H "x-api-key: $INGEST_API_KEY" -H "Content-Type: application/json" \
  -d '{"name":"Asha Rao","email":"asha@example.com","phone":"+91 9876501234","city":"Pune","gender":"Female"}'
# → 201 {"ingested":1,"customerIds":["…"]}

# Orders — transactionally updates the customer's aggregates
curl -X POST http://localhost:3001/api/ingest/orders \
  -H "x-api-key: $INGEST_API_KEY" -H "Content-Type: application/json" \
  -d '{"customerId":"<id>","amount":2999,"items":["kurta"]}'
# → 201 {"ingested":1,"orderId":"…"}
```

Validation failures return `422` with per-record details; bad/missing key returns `401`.

## Utility scripts

| Script | Purpose |
|---|---|
| `scripts/seed.ts` | Seed 1k customers + 5k orders |
| `scripts/cleanup.ts` | Wipe campaign run-state (keeps customers/orders/segments) for a fresh demo |
| `scripts/get-test-token.ts` | Mint a Firebase ID token for curl-testing protected routes |
