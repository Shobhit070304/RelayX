# RelayX - Distributed Job Processing Platform

RelayX is a production-grade background job processing engine built with **Node.js, Express, TypeScript, PostgreSQL, and Next.js**. 

It demonstrates how PostgreSQL row-level locking (`SELECT FOR UPDATE SKIP LOCKED`) powers a durable, ACID-safe distributed job queue with automatic retries, dead-letter queues, execution timeouts, and an interactive real-time management dashboard.

---

## 🚀 Key Features

- **PostgreSQL Queue Engine** — Submit jobs with custom types, arbitrary JSON payloads, delay intervals (`delay_seconds`), or scheduled timestamps (`available_at`).
- **Priority-Based Scheduling** — High-priority jobs (`priority: 0-100`) are claimed and processed first ahead of regular workloads.
- **Atomic Row Lock Claiming** — Concurrent workers safely claim pending jobs using `SELECT FOR UPDATE SKIP LOCKED` (zero lock contention or duplicate execution).
- **Execution Timeout Guard** — Automatic promise timeout on job handlers (`JOB_TIMEOUT_MS`) prevents hung API calls from starving worker concurrency slots.
- **Exponential Backoff & Retries** — Failed jobs retry automatically with increasing delay and randomized jitter to eliminate thundering herd problems.
- **Dead Letter Queue (DLQ)** — Poison-pill jobs exhausting max attempts transition to DLQ with full stack trace preservation, clean timestamp state hygiene, and 1-click re-queue / deletion.
- **Server-Side Queue Search** — Search across the entire queue database by Job ID, Type, or Error message with debounced instant querying.
- **Strict Idempotency** — Unique `idempotency_key` constraints prevent duplicate job creation upon network retries.
- **Interactive Next.js Dashboard** — Real-time telemetry console featuring live metrics, an interactive Dispatch Studio, a slide-over Job Inspector drawer, and DLQ management.
- **Neon & Serverless Resiliency** — Automatic LISTEN/NOTIFY fallback with graceful safety polling for transaction poolers.
- **Graceful SIGINT Draining** — Workers intercept shutdown signals, block new row claims, and drain active in-flight jobs before terminating.

---

## 🏗️ Architecture Overview

```
                      ┌─────────────────────────────────────────┐
    POST /api/jobs    │             Express API                 │    GET /api/stats
   ──────────────────▶│          (Backend Port: 5000)         │◀──────────────────
                      └────────────────────┬────────────────────┘
                                           │ INSERT
                                           ▼
                                  ┌─────────────────┐
                                  │   PostgreSQL    │
                                  │   jobs table    │
                                  │  ┌───────────┐  │
                                  │  │  pending  │  │
                                  │  │ processing│  │
                                  │  │ completed │  │
                                  │  │dead_letter│  │
                                  │  └───────────┘  │
                                  └────────┬────────┘
                                           │ SELECT FOR UPDATE SKIP LOCKED
                              ┌────────────┼────────────┐
                              ▼            ▼            ▼
                          Worker 1     Worker 2     Worker N
                        (stateless worker nodes polling PostgreSQL)
```

---

## ⚙️ Port Configuration

| Service | Host URL | Description |
|---|---|---|
| **Backend Express API** | `http://localhost:5000` | REST API Server (`PORT=5000`) |
| **Frontend Dashboard** | `http://localhost:3000` | Next.js Interactive Dashboard |
| **PostgreSQL Database** | `localhost:5432` | Storage Engine |

---

## 🛠️ Quick Start (Local Development)

### Option 1: Docker Compose (All-in-One Backend)

From the project root:

```bash
docker compose up --build
```

This starts:
- PostgreSQL 16 on `localhost:5432`
- Express API server on `http://localhost:5000`
- Distributed Worker process listening for jobs

Then run the Next.js frontend:

```bash
cd client
npm install
npm run dev
```

---

### Option 2: Native Development Setup

#### 1. Backend Server Setup (`port: 5000`)

```bash
# Navigate to server directory
cd server

# Install backend dependencies
npm install

# Copy environment variables template
cp .env.example .env

# Run database migrations
npm run migrate

# Start Express API Server (Terminal 1)
npm run dev

# Start Background Worker Process (Terminal 2)
npm run worker
```

#### 2. Frontend Client Setup (`port: 3000`)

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

Open `http://localhost:3000` in your browser to view the interactive RelayX console and live queue state.

---

## 📜 REST API Reference

### Jobs API (`/api/jobs`)

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/jobs` | Enqueue a new background job |
| `GET` | `/api/jobs?status=&search=&limit=&offset=` | List queue jobs (filterable by status and global search, paginated) |
| `GET` | `/api/jobs/:id` | Fetch single job metadata, payload, and error trace by UUID |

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
  "idempotency_key": "unique_tx_109283"
}
```

### Dead Letter Queue (DLQ) API

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/dead-letter?limit=&offset=` | List all dead-lettered jobs |
| `POST` | `/api/dead-letter/:id/retry` | Re-queue a DLQ job (clears errors, resets attempts to 0, sets status to pending) |
| `DELETE` | `/api/dead-letter/:id` | Permanently discard a DLQ job |

### Telemetry & Stats

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/stats` | Queue metrics, active counts, throughput, and success rates |
| `GET` | `/health` | Server health check (`{"status": "ok"}`) |

---

## 🔧 Environment Variables Reference

### Backend (`server/.env`)

| Variable | Default | Description |
|---|---|---|
| `DATABASE_URL` | - | PostgreSQL connection string |
| `PORT` | `5000` | Express HTTP server port |
| `WORKER_CONCURRENCY` | `5` | Maximum parallel jobs per worker process |
| `POLL_INTERVAL_MS` | `2000` | Fallback safety polling interval in ms |
| `JOB_TIMEOUT_MS` | `60000` | Max job execution timeout before forced rejection |
| `CORS_ORIGIN` | `http://localhost:3000` | Allowed frontend origin |

> **Note on Cloud Databases (Neon, Supabase):** For real-time `LISTEN / NOTIFY`, use a **direct PostgreSQL connection string** (port 5432, pooling off). If connecting through a transaction pooler (port 6543 / pgbouncer), RelayX will automatically fall back to resilient safety polling.

---

## 📄 License & Author

Created by [Shobhit070304](https://github.com/Shobhit070304). Open-source under the MIT License.
