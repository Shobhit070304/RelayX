# RelayX — Distributed Job Processing Platform

RelayX is a background job processing platform built with **Node.js, Express, TypeScript, BullMQ, Redis, PostgreSQL, and Next.js**.

It separates fast job execution from long-term persistence using two storage layers:

1. **BullMQ + Redis (Execution Queue):** Handles push-based worker claiming, priority ordering, delayed/cron scheduling, exponential backoff retries, and failed job isolation.
2. **PostgreSQL (Audit & History Ledger):** Stores every job record (`jobs` table), error traces, timestamps, and hourly volume metrics for SQL search, pagination, and reliable dashboard stats.

---

## Key Features

- **Real & Simulated Job Handlers** — Includes a live `send_webhook` handler (delivers HTTP `POST`/`PUT`/`PATCH`/`GET` requests with `AbortSignal` timeouts and retries on non-2xx responses) alongside simulated `send_email` and `resize_image` handlers.
- **Compensating Dual-Write & Idempotency** — Uses Redis `SETNX` (5-minute fast window) backed by PostgreSQL `UNIQUE(idempotency_key)` to prevent duplicate jobs. If Redis enqueueing fails after Postgres inserts, RelayX rolls back the Postgres row so no stuck `pending` records remain.
- **Atomic Rate Limiting (Redis Lua + `DelayedError`)** — Fixed-window per-job-type rate limits execute atomically in a single Redis Lua script and re-delay excess jobs via BullMQ `moveToDelayed` instead of blocking active worker slots with `sleep()`.
- **Cancellation-Aware Timeouts** — Worker timeouts use `AbortController` + `AbortSignal` so timed-out network requests are actively aborted.
- **Priority Scheduling & Recurring Cron** — Supports integer priorities (`0`–`100`), `delay_seconds` / `run_at` scheduling, and validated 5-field cron schedules via BullMQ Job Schedulers.
- **Guarded Dead Letter Queue (DLQ)** — Jobs that exhaust `max_attempts` move to `dead_letter` with full error traces. Retry and delete endpoints strictly enforce `dead_letter` state checks.
- **Real-Time SSE Updates** — Server-Sent Events (`GET /api/jobs/stream`) backed by Redis Pub/Sub push status transitions to the Next.js dashboard without polling.
- **Security Controls** — Optional `API_KEY` authentication (`x-api-key` or `Bearer` token), per-IP HTTP rate limiting, SSRF protocol/metadata checks on webhooks, configurable TLS certificate verification, and `100kb` JSON body limits.
- **Graceful Lifecycle** — Awaits database schema initialization before serving HTTP traffic and drains in-flight BullMQ worker jobs before closing Redis and PostgreSQL pools on `SIGINT`/`SIGTERM`.

---

## Architecture Overview

```
                      ┌─────────────────────────────────────────┐
     POST /api/jobs   │             Express API                 │    GET /api/jobs/stream (SSE)
    ─────────────────▶│          (Backend Port: 5000)           │◀──────────────────────────────
                      └────────────┬──────────────────┬─────────┘
                                   │                  │
                    1. Dual-Write  │                  │ 2. Audit Record
                   (SETNX + Rollback)                 │    (jobs table)
                                   ▼                  ▼
                         ┌──────────────────┐   ┌───────────────────────┐
                         │     Redis 7      │   │     PostgreSQL 16     │
                         │ (BullMQ Queues)  │   │  (Persistent Ledger)  │
                         │ ┌──────────────┐ │   │ ┌───────────────────┐ │
                         │ │ waiting/delay│ │   │ │ jobs table        │ │
                         │ │ active       │ │   │ │ status, attempts  │ │
                         │ │ completed    │ │   │ │ payloads, errors  │ │
                         │ │ failed (DLQ) │ │   │ │ hourly timeline   │ │
                         │ └──────────────┘ │   │ └───────────────────┘ │
                         │ ┌──────────────┐ │   └───────────▲───────────┘
                         │ │ Pub/Sub Bus  │ │               │
                         │ └──────┬───────┘ │               │
                         └────────┼─────────┘               │
                                  │                         │
                       3. Push to Worker                    │ 4. Lifecycle Sync
                     (Lua Limit / Timeout)                  │    (processing/done/err)
                                  ▼                         │
                      ┌──────────────────────┐              │
                      │   BullMQ Worker(s)   ├──────────────┘
                      │  (Stateless Node.js) │──────▶ Redis PUBLISH relayx:job_events
                      └──────────────────────┘
```

---

## Quick Start

### Option A: Run Everything Locally with Docker Compose

```bash
docker compose up --build
```

This starts PostgreSQL 16, Redis 7, the Express API (`http://localhost:5000`), a standalone BullMQ Worker, and the Next.js console (`http://localhost:3000`).

### Option B: Run Manually (Local or Cloud Neon + Upstash)

#### 1. Backend (`port: 5000`)

```bash
cd server
npm install
cp .env.example .env
# Add your DATABASE_URL and REDIS_URL (or local Redis/Postgres) in .env
npm run dev
```

*(With `START_WORKER=true` in `.env`, the worker runs inside the API process. To run a separate worker process, set `START_WORKER=false` and run `npm run worker`.)*

#### 2. Frontend (`port: 3000`)

```bash
cd client
npm install
cp .env.example .env.local
npm run dev
```

Open `http://localhost:3000` for the landing page, `/dashboard` for the Mission Control Console, and `/blogs` for the architecture write-ups.

#### 3. Seed Sample Jobs (Optional)

```bash
cd server
npm run seed
```

---

## Testing & Verification

### Backend Tests & Typecheck

```bash
cd server
npm run typecheck
npm test
npm run build
```

The test suite (`node:test`) covers cron validation, webhook delivery & `AbortSignal` timeouts, Express request validation, API key auth, HTTP rate limiting, atomic Redis Lua rate limiting, idempotent replay, compensating rollback on enqueue failures, and DLQ state guards.

### Frontend Checks

```bash
cd client
npx tsc --noEmit
npm run lint
npm run build
```

---

## REST API Reference

### Health

| Method | Endpoint  | Description                                               |
| ------ | --------- | --------------------------------------------------------- |
| `GET`  | `/health` | Checks Redis ping and PostgreSQL `SELECT 1` (`200`/`503`) |

### Jobs (`/api/jobs`)

| Method   | Endpoint                                   | Description                                                     |
| -------- | ------------------------------------------ | --------------------------------------------------------------- |
| `POST`   | `/api/jobs`                                | Enqueue a job (`send_email`, `resize_image`, or `send_webhook`) |
| `GET`    | `/api/jobs?status=&search=&limit=&offset=` | List jobs with status filtering, search, and pagination         |
| `GET`    | `/api/jobs/:id`                            | Fetch a single job by ID                                        |
| `GET`    | `/api/jobs/stream`                         | Server-Sent Events (SSE) stream of live job events              |
| `GET`    | `/api/jobs/recurring`                      | List active BullMQ cron schedulers                              |
| `DELETE` | `/api/jobs/recurring/:key`                 | Remove a recurring cron scheduler                               |

#### Dispatch Webhook Example

```http
POST /api/jobs
Content-Type: application/json
x-api-key: your-optional-api-key

{
  "type": "send_webhook",
  "payload": {
    "url": "https://httpbin.org/post",
    "method": "POST",
    "body": { "event": "invoice.paid" }
  },
  "priority": 10,
  "max_attempts": 3,
  "idempotency_key": "invoice_paid_109283"
}
```

### Dead Letter Queue (`/api/dead-letter`)

| Method   | Endpoint                          | Description                                                    |
| -------- | --------------------------------- | -------------------------------------------------------------- |
| `GET`    | `/api/dead-letter?limit=&offset=` | List dead-lettered jobs                                        |
| `POST`   | `/api/dead-letter/:id/retry`      | Re-queue a `dead_letter` job (returns `404` if not in DLQ)     |
| `DELETE` | `/api/dead-letter/:id`            | Permanently delete a `dead_letter` job (`404` if not in DLQ)   |

### Telemetry & Rate Limits

| Method | Endpoint           | Description                                                        |
| ------ | ------------------ | ------------------------------------------------------------------ |
| `GET`  | `/api/stats`       | Job counts, 1h/24h throughput, 8h hourly timeline, & worker status |
| `GET`  | `/api/rate-limits` | Configured per-job-type worker execution limits                    |

---

## Environment Variables

### Backend (`server/.env`)

| Variable                        | Default                 | Description                                                        |
| ------------------------------- | ----------------------- | ------------------------------------------------------------------ |
| `DATABASE_URL`                  | `""`                    | PostgreSQL connection string (optional; falls back to Redis-only)  |
| `DATABASE_SSL`                  | `false`                 | Force SSL for PostgreSQL                                           |
| `DB_TLS_REJECT_UNAUTHORIZED`    | `true`                  | Verify Postgres TLS certificate (`false` only for self-signed)     |
| `REDIS_URL`                     | -                       | Redis connection URL (overrides host/port/password)                |
| `REDIS_HOST`                    | `127.0.0.1`             | Redis host                                                         |
| `REDIS_PORT`                    | `6379`                  | Redis port                                                         |
| `REDIS_PASSWORD`                | -                       | Optional Redis password                                            |
| `REDIS_TLS_REJECT_UNAUTHORIZED` | `true`                  | Verify Redis TLS certificate (`false` only for self-signed)        |
| `PORT`                          | `5000`                  | Express HTTP port                                                  |
| `CORS_ORIGIN`                   | `http://localhost:3000` | Allowed frontend origin                                            |
| `API_KEY`                       | `""`                    | Optional API key required on `/api/*` when set                     |
| `API_RATE_LIMIT_MAX`            | `120`                   | Max HTTP API requests per IP per window                            |
| `API_RATE_LIMIT_WINDOW_MS`      | `60000`                 | HTTP rate limit window in milliseconds                             |
| `START_WORKER`                  | `false`                 | Set `true` to run the BullMQ worker inside the API process         |
| `WORKER_CONCURRENCY`            | `5`                     | Parallel jobs per worker process                                   |
| `JOB_TIMEOUT_MS`                | `60000`                 | Max execution time before aborting a job                           |

### Frontend (`client/.env.local`)

| Variable              | Default                 | Description                                               |
| --------------------- | ----------------------- | --------------------------------------------------------- |
| `NEXT_PUBLIC_API_URL` | `http://localhost:5000` | Backend API base URL                                      |
| `NEXT_PUBLIC_API_KEY` | `""`                    | Optional API key sent as `x-api-key` when auth is enabled |

---

## License & Author

Created by [Shobhit070304](https://github.com/Shobhit070304). Open-source under the MIT License.
