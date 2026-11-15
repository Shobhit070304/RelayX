# RelayX - Distributed Job Processing Platform (Dual-Layer Engine)

RelayX is a high-performance background job processing platform built with **Node.js, Express, TypeScript, BullMQ, Redis, PostgreSQL, and Next.js**.

It uses a **Dual-Layer Architecture**:

1. **BullMQ + Redis (In-Memory Processing Layer)**: Delivers sub-millisecond atomic task dispatch, zero-polling push socket workers, priority scheduling, exponential backoff retries, and native dead-letter queues (DLQ).
2. **PostgreSQL (Persistent Audit & State Ledger)**: Every job is tracked durably in SQL (`jobs` table with UUID correlation, timestamps, error traces, and JSONB payloads) guaranteeing full history preservation, SQL searchability, and zero risk of ephemeral data loss.

---

## 🚀 Key Features

- **Dual-Layer Queue Architecture** — Fast push-based in-memory execution via Redis coupled with durable audit tracking in PostgreSQL.
- **Sub-2ms Dispatch Velocity** — Worker TCP socket push eliminates SQL polling CPU churn and table lock contention.
- **Priority-Based Scheduling** — High-priority jobs are claimed and processed first ahead of regular workloads.
- **Atomic Concurrency Control** — Distributed worker fleet scales horizontally with configurable concurrency limits (`WORKER_CONCURRENCY`).
- **Execution Timeout Guard** — Automatic promise timeout on job handlers (`JOB_TIMEOUT_MS`) prevents stalled API calls from starving worker slots.
- **Exponential Backoff & Retries** — Failed jobs retry automatically with increasing delay ($2^a \times 1000\text{ms}$) and randomized jitter.
- **Native Dead Letter Queue (DLQ)** — Poison-pill jobs exhausting max attempts quarantine into DLQ with full stack trace preservation and 1-click re-queue / deletion.
- **Distributed Idempotency (Redis SETNX Locks)** — Atomic in-memory distributed locks (`SET key val EX 300 NX`) guarantee exactly-once enqueue semantics, eliminate race conditions under concurrent burst traffic, and reject duplicate tasks in < 0.5ms with zero database load.
- **Real-Time Job Streaming (SSE & Redis Pub/Sub)** — Server-Sent Events stream live status transitions (`pending` → `processing` → `completed` / `dead_letter`) from distributed workers directly to the dashboard with zero polling overhead.
- **Token-Bucket Rate Limiting (Redis Counter)** — Sliding-window atomic rate limits (e.g. 5 req/s for emails) protect downstream third-party APIs from HTTP 429 quota exhaustion.
- **Recurring Cron Schedulers (Redis ZSET)** — BullMQ Job Schedulers powered by Redis Sorted Sets execute recurring cron patterns (`*/5 * * * *`) without external cron daemons.
- **Full-Text SQL Search & Pagination** — Search across all active, pending, completed, and DLQ jobs by Job ID, Type, or Error message with indexed SQL pagination.
- **Redesigned Modern Dark UI** — Ambient glowing hero section, orbital concentric rings, transparent-to-foggy scroll navigation, and Highseat-style throughput charts.
- **Interactive Technical Blogs** — Built-in engineering articles under `/blogs` detailing the old PostgreSQL flow, new BullMQ flow, and migration trade-offs.
- **Graceful SIGINT / SIGTERM Draining** — Workers intercept shutdown signals, finish active in-flight jobs, and cleanly close Redis and PostgreSQL pools.

---

## 🏗️ Architecture Overview

```
                      ┌─────────────────────────────────────────┐
     POST /api/jobs   │             Express API                 │    GET /api/jobs/stream (SSE)
    ─────────────────▶│          (Backend Port: 5000)         │◀───────────────────────────────
                      └────────────┬──────────────────┬─────────┘
                                   │                  │
                1. Dual-Write Push │                  │ 2. Audit Tracking Record
                   (SETNX Guard)   │                  │    (Indexed SQL Ledger)
                                   ▼                  ▼
                         ┌──────────────────┐   ┌───────────────────────┐
                         │   Redis 7.0      │   │     PostgreSQL 16     │
                         │ (BullMQ Queues)  │   │  (Persistent Ledger)  │
                         │ ┌──────────────┐ │   │ ┌───────────────────┐ │
                         │ │   waiting    │ │   │ │ jobs table        │ │
                         │ │   active     │ │   │ │ status, attempts  │ │
                         │ │  completed   │ │   │ │ payloads, errors  │ │
                         │ │    failed    │ │   │ │ indexes & history │ │
                         │ └──────────────┘ │   │ └───────────────────┘ │
                         │ ┌──────────────┐ │   └───────────▲───────────┘
                         │ │ Pub/Sub Bus  │ │               │
                         │ └──────┬───────┘ │               │
                         └────────┼─────────┘               │
                                  │                         │
                       3. Push to Free Worker               │ 4. Lifecycle Sync Hooks
                          (Token Bucket Check)              │    (processing/done/err)
                                  ▼                         │
                      ┌──────────────────────┐              │
                      │   BullMQ Worker(s)   ├──────────────┘
                      │  (Stateless Node.js) │──────▶ Redis PUBLISH relayx:events (SSE)
                      └──────────────────────┘
```

---

## 📚 Technical Articles (`/blogs`)

RelayX includes 3 in-depth engineering guides accessible directly in the web app under `/blogs`:

1. **[How the Old Flow Worked](/blogs/old-postgresql-flow)** — PostgreSQL row-level locks, `SELECT ... FOR UPDATE SKIP LOCKED`, heartbeats, dead tuple bloat, and why SQL queues struggle at scale.
2. **[How the New BullMQ Flow Works](/blogs/new-bullmq-redis-flow)** — Redis Sorted Sets, Lua script atomicity, BRPOPLPUSH push sockets, and sub-millisecond worker claiming.
3. **[Migrating to the Dual-Layer Engine](/blogs/migrating-old-to-new-queue-engine)** — The hybrid pattern: pairing Redis velocity with PostgreSQL audit durability, idempotency guarantees, and production trade-offs.

---

## ⚙️ Cloud Infrastructure Configuration (Neon + Upstash)

RelayX is fully cloud-native and zero-docker:

| Service | Provider | Configuration | Description |
|---|---|---|---|
| **Persistent SQL Ledger** | [Neon](https://neon.tech) | `DATABASE_URL` | Serverless PostgreSQL with auto-scaling & SSL |
| **In-Memory Message Broker** | [Upstash](https://upstash.com) | `REDIS_URL` | Serverless Redis with sub-millisecond BullMQ push sockets |
| **Backend Express API** | Node.js / Render | `PORT=5000` | REST API + embedded BullMQ Worker |
| **Frontend Web Console** | Next.js / Vercel | `PORT=3000` | Real-time Mission Control Console |

---

## 🛠️ Quick Start (Simple & Zero Docker)

### 1. Set Up Free Cloud Keys (Neon & Upstash)

1. **Neon PostgreSQL:** Create a free project at [neon.tech](https://neon.tech) and copy your connection string (`postgresql://...`).
2. **Upstash Redis:** Create a free database at [upstash.com](https://upstash.com) and copy your Redis URL (`rediss://...`).

### 2. Start Backend Server (`port: 5000`)

```bash
# Navigate to server directory
cd server

# Install backend dependencies
npm install

# Copy environment template
cp .env.example .env
# Open .env and paste your DATABASE_URL (Neon) and REDIS_URL (Upstash)

# Start API Server with embedded worker
npm run dev
```

*(Note: With `START_WORKER=true` in `.env`, the BullMQ worker runs directly inside the API process — no second terminal needed!)*

---

### 3. Start Frontend Client (`port: 3000`)

```bash
# Navigate to client directory
cd client

# Install client dependencies
npm install

# Copy environment setup
cp .env.example .env.local

# Start Next.js Development Server (Terminal 3)
npm run dev
```

Open `http://localhost:3000` in your browser to access the RelayX landing page, the Mission Control Console, and the Engineering Blogs.

---

### 4. Seed 450 Background Jobs (Optional)

To populate the dashboard with realistic data across all queue states (pending, processing, completed, and dead_letter):

```bash
cd server
npm run seed
```

This dispatches 450 curated tasks:

- ~300 `send_email` jobs (notifications, billing receipts, security alerts)
- ~150 `resize_image` jobs (avatars, document scans, thumbnails)
- Priorities ranging from `0` to `90`
- ~37 simulated failures to demonstrate automatic retries and Dead Letter Queue (DLQ) quarantine
- ~30 scheduled jobs with execution delays

---

## 📜 REST API Reference

### Jobs API (`/api/jobs`)

| Method   | Endpoint                                   | Description                                                         |
| -------- | ------------------------------------------ | ------------------------------------------------------------------- |
| `POST`   | `/api/jobs`                                | Enqueue a new background job (supports SETNX idempotency & cron)    |
| `GET`    | `/api/jobs?status=&search=&limit=&offset=` | List queue jobs (filterable by status and global search, paginated) |
| `GET`    | `/api/jobs/:id`                            | Fetch single job metadata, payload, and error trace by ID           |
| `GET`    | `/api/jobs/stream`                         | Real-time Server-Sent Events (SSE) job status streaming endpoint    |
| `GET`    | `/api/jobs/recurring`                      | List active BullMQ recurring (Cron) schedulers from Redis           |
| `DELETE` | `/api/jobs/recurring/:key`                 | Unschedule and remove an active BullMQ cron scheduler               |

#### Dispatch Job Example:

```http
POST /api/jobs
Content-Type: application/json

{
  "type": "send_email",
  "payload": { "to": "user@example.com" },
  "priority": 10,
  "max_attempts": 3,
  "delay_seconds": 10,
  "idempotency_key": "unique_tx_109283",
  "cron": "*/5 * * * *"
}
```

### Dead Letter Queue (DLQ) API

| Method   | Endpoint                          | Description                                                    |
| -------- | --------------------------------- | -------------------------------------------------------------- |
| `GET`    | `/api/dead-letter?limit=&offset=` | List all dead-lettered (failed) jobs                           |
| `POST`   | `/api/dead-letter/:id/retry`      | Re-queue a DLQ job (resets attempts and moves back to waiting) |
| `DELETE` | `/api/dead-letter/:id`            | Permanently discard a DLQ job from Redis                       |

### Telemetry & Rate Limiting

| Method | Endpoint            | Description                                                              |
| ------ | ------------------- | ------------------------------------------------------------------------ |
| `GET`  | `/api/stats`        | System metrics: active counts, throughput aggregations, and success rate |
| `GET`  | `/api/rate-limits`  | Configured token-bucket limits per job type                              |
| `GET`  | `/health`           | Server and Redis health check (`{"status": "ok", "redis": "connected"}`) |

---

## 🔧 Environment Variables Reference

### Backend (`server/.env`)

| Variable             | Default                 | Description                                                   |
| -------------------- | ----------------------- | ------------------------------------------------------------- |
| `REDIS_HOST`         | `127.0.0.1`             | Redis host address                                            |
| `REDIS_PORT`         | `6379`                  | Redis port                                                    |
| `REDIS_PASSWORD`     | -                       | Optional Redis auth password                                  |
| `REDIS_URL`          | -                       | Optional Redis connection URL (e.g. `redis://localhost:6379`) |
| `PORT`               | `5000`                  | Express HTTP server port                                      |
| `WORKER_CONCURRENCY` | `5`                     | Maximum parallel jobs per worker process                      |
| `JOB_TIMEOUT_MS`     | `60000`                 | Max job execution timeout before forced rejection             |
| `CORS_ORIGIN`        | `http://localhost:3000` | Allowed frontend origin                                       |

---

## 📄 License & Author

Created by [Shobhit070304](https://github.com/Shobhit070304). Open-source under the MIT License.
