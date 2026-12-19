export interface BlogPost {
  slug: string;
  title: string;
  subtitle: string;
  summary: string;
  readTime: string;
  date: string;
  category: string;
  content: {
    overview: string;
    diagram?: string;
    sections: {
      heading: string;
      body: string[];
      codeSnippet?: {
        language: string;
        code: string;
        caption?: string;
      };
    }[];
    pros: string[];
    cons: string[];
    conclusion: string;
  };
}

export const BLOGS: BlogPost[] = [
  {
    slug: "how-the-old-flow-works",
    title: "Why We Started With PostgreSQL Queues (SKIP LOCKED) — And Where They Break",
    subtitle: "How to run background jobs using only a relational database, and why it slows down at high volume.",
    summary:
      "A plain-English walkthrough of how RelayX originally ran background jobs inside PostgreSQL using row locks, heartbeats, and crash recovery—plus the exact limits that pushed us toward Redis.",
    readTime: "7 min read",
    date: "Apr 5, 2026",
    category: "Relational Queues",
    content: {
      overview:
        "When a user signs up or pays an invoice, your API should not make them wait two seconds while an email or webhook finishes sending. You save the work as a background job and let another process handle it. Early on, we asked a natural question: we already have PostgreSQL—why add another server like Redis? Here is how RelayX originally used PostgreSQL itself as the job queue, how workers stayed safe when running in parallel, and why that design eventually hit a wall.",
      diagram: `
+---------------------------------------------------------------+
|               ORIGINAL POSTGRESQL-ONLY QUEUE                  |
+---------------------------------------------------------------+

  Client  ──(POST /api/jobs)──▶  Express API
                                      │
                                      ▼  INSERT (status = 'pending')
                            +-------------------+
                            |  PostgreSQL Table |
                            +-------------------+
                                      ▲
          SELECT ... FOR UPDATE       │  UPDATE status = 'completed'
          SKIP LOCKED (every 1-2s)    │
                                      ▼
                            +-------------------+
                            |   Worker Fleet    |
                            |  W1   |  W2  | W3 |
                            +-------------------+
`,
      sections: [
        {
          heading: "1. Why a normal SELECT query fails with multiple workers",
          body: [
            "Suppose three worker processes are running at the same time and each runs: SELECT * FROM jobs WHERE status = 'pending' LIMIT 1.",
            "All three workers read the same pending row before any of them can update it. As a result, the same email or webhook gets sent three times. Even worse, if you add a regular FOR UPDATE lock without skipping locked rows, Worker 2 and Worker 3 sit completely idle waiting for Worker 1 to finish.",
            "PostgreSQL solves this race with a feature called SKIP LOCKED."
          ]
        },
        {
          heading: "2. How SELECT FOR UPDATE SKIP LOCKED claims jobs safely",
          body: [
            "SKIP LOCKED tells PostgreSQL: 'Lock the first available row for me. If another worker already locked a row, do not wait—just skip over it and give me the next unlocked one.'",
            "Inside a single SQL statement, each worker atomically finds one ready job (where available_at <= NOW()), marks it as 'processing', and returns it. Worker 1 gets Job A, Worker 2 skips Job A and gets Job B, and nobody runs the same job twice.",
            "A big benefit here is simplicity: if your app creates an order in PostgreSQL, it can insert the order and the receipt-email job in the exact same database transaction. Either both save, or neither saves."
          ],
          codeSnippet: {
            language: "sql",
            caption: "Claiming one job atomically without blocking other workers",
            code: `WITH next_job AS (
  SELECT id
  FROM jobs
  WHERE status = 'pending'
    AND available_at <= NOW()
  ORDER BY priority DESC, available_at ASC, created_at ASC
  LIMIT 1
  FOR UPDATE SKIP LOCKED
)
UPDATE jobs
SET status = 'processing',
    started_at = NOW(),
    updated_at = NOW()
FROM next_job
WHERE jobs.id = next_job.id
RETURNING jobs.*;`
          }
        },
        {
          heading: "3. Recovering when a worker crashes mid-job",
          body: [
            "What happens if a worker server loses power while running a job? That row would stay stuck as 'processing' forever unless something notices.",
            "To recover from crashes, a SQL queue needs two extra loops:",
            "First, a Heartbeat: while a worker is busy, it updates updated_at = NOW() every couple of minutes to prove it is still alive.",
            "Second, an Orphan Reaper: a cleanup timer runs every few minutes looking for rows stuck in 'processing' whose updated_at is older than 10 minutes, and resets them back to 'pending' so another worker can retry them."
          ]
        },
        {
          heading: "4. Where PostgreSQL queues start hurting at scale",
          body: [
            "For small or moderate workloads, PostgreSQL queues work great. But as job volume grows, three practical problems show up:",
            "First, Dead Rows (MVCC Bloat): PostgreSQL does not overwrite a row in place when you update its status from 'pending' to 'processing' to 'completed'. Instead, it writes a brand-new copy of the row and marks the old copy as dead. At thousands of jobs per minute, the table fills with dead copies, forcing PostgreSQL's background cleanup (autovacuum) to burn heavy disk I/O.",
            "Second, Polling Waste: Even when the queue is empty, workers keep asking PostgreSQL 'any new jobs yet?' every second or two. That burns database CPU and adds a 1–2 second delay before a new job starts. (PostgreSQL's LISTEN/NOTIFY helps, but cloud connection poolers often close long-lived listeners.)",
            "Third, Connection Limits: PostgreSQL connections are expensive. Giving 20 workers dedicated connections leaves fewer connections for your actual user-facing API."
          ]
        }
      ],
      pros: [
        "Only one database to run and back up—no extra Redis server needed.",
        "Jobs can be inserted inside the same SQL transaction as business data.",
        "Easy to inspect, filter, and search with plain SQL queries.",
        "Data is written safely to disk via PostgreSQL's write-ahead log."
      ],
      cons: [
        "Status updates create dead row versions (bloat) and heavy disk writes.",
        "Polling adds 1–2 seconds of pickup delay and wastes database CPU when idle.",
        "Workers consume limited PostgreSQL connections.",
        "Rate limiting and recurring schedules require custom SQL locking logic."
      ],
      conclusion:
        "PostgreSQL with SKIP LOCKED is a smart starting point when traffic is modest and you want minimal infrastructure. Once you need instant pickup, high throughput, or frequent retries, moving fast queue state into memory (Redis) removes the load from your database."
    }
  },
  {
    slug: "how-the-new-flow-works",
    title: "How BullMQ and Redis Process Jobs in Memory Without Polling",
    subtitle: "Inside Redis lists, sorted sets, atomic Lua scripts, and push-based workers.",
    summary:
      "Learn how BullMQ coordinates waiting, delayed, active, and failed jobs in memory, why Lua scripts prevent race conditions, and how workers avoid starving slots during rate limits.",
    readTime: "8 min read",
    date: "Mar 28, 2026",
    category: "In-Memory Queues",
    content: {
      overview:
        "To solve database polling delays and disk bloat, RelayX moved active job scheduling into Redis using BullMQ. Redis stores its data in RAM, which makes reading and moving jobs take around a millisecond instead of waiting on disk writes. Here is what happens inside Redis from the moment a job is added until a worker finishes it.",
      diagram: `
+---------------------------------------------------------------+
|                BULLMQ + REDIS IN-MEMORY FLOW                  |
+---------------------------------------------------------------+

  Express API  ──queue.add() (Lua script)──▶  Redis RAM
                                               ├─ wait    (List)
                                               ├─ delayed (Sorted Set)
                                               ├─ active  (Running)
                                               └─ failed  (Dead Letter)
                                                    │
                    Open Push Socket (no polling)   │
                                                    ▼
                                            BullMQ Worker Pool
                                            ├─ Lua Rate Limiter
                                            ├─ AbortSignal Timeout
                                            └─ Auto Lock Renewal
`,
      sections: [
        {
          heading: "1. Four simple buckets inside Redis",
          body: [
            "Instead of keeping every job in one big SQL table and scanning it with WHERE clauses, BullMQ splits jobs into small, specialized Redis structures:",
            "1. Wait List: jobs ready to run right now, picked up in order (or ordered by priority).",
            "2. Delayed Sorted Set: scheduled jobs and retries waiting for a future timestamp. Redis sorts them automatically by the exact millisecond they should run.",
            "3. Active Set: jobs currently being processed by workers.",
            "4. Failed Set (Dead Letter Queue): jobs that failed all allowed attempts and are saved with their error message for manual review."
          ]
        },
        {
          heading: "2. Why BullMQ uses Lua scripts for every state change",
          body: [
            "Moving a job from 'wait' to 'active' takes multiple steps: pop the job ID, record it in the active set, and give the worker a lock token. If a worker crashed halfway between separate commands, the job would disappear or get stuck.",
            "Redis solves this with Lua scripts. Redis runs each Lua script from start to finish in a single step with nothing else interrupting it. Either the entire transition happens cleanly, or none of it does."
          ],
          codeSnippet: {
            language: "typescript",
            caption: "Adding a job to BullMQ with priority and exponential backoff",
            code: `const bullJob = await queue.add('send_webhook', payload, {
  jobId,
  priority: priority > 0 ? priority : undefined,
  attempts: maxAttempts,
  delay: delayMs > 0 ? delayMs : undefined,
  backoff: {
    type: 'exponential', // 1s, 2s, 4s...
    delay: 1000,
  },
  removeOnComplete: { count: 1000 },
  removeOnFail: false, // keep failed jobs in DLQ
});`
          }
        },
        {
          heading: "3. Push sockets instead of polling, plus automatic crash detection",
          body: [
            "BullMQ workers keep an open connection to Redis using blocking commands. When the queue is empty, workers use almost zero CPU and make zero repeated queries. As soon as a job arrives, Redis wakes up an available worker immediately.",
            "While a job runs, BullMQ automatically renews a short-lived lock in Redis. If a worker process crashes or runs out of memory, the lock expires on its own, and another healthy worker automatically picks up the stalled job—no custom reaper cron required."
          ]
        },
        {
          heading: "4. Rate limiting without blocking worker slots",
          body: [
            "A common mistake in job workers is calling sleep() when a third-party API rate limit is reached. Sleeping inside a worker holds onto that concurrency slot and starves other unrelated jobs.",
            "In RelayX, the worker runs a single atomic Redis Lua script to check the per-job-type limit (for example, 5 emails per second). If the limit is exceeded, the worker calls bullJob.moveToDelayed(...) and throws BullMQ's DelayedError. That frees the worker slot immediately for other job types and puts the throttled job cleanly back into Redis's delayed sorted set."
          ]
        }
      ],
      pros: [
        "Very fast job dispatch (~1–2ms in memory) with zero SQL polling.",
        "Workers sit idle with near-zero CPU usage when queues are empty.",
        "Built-in exponential backoff, priority ordering, cron schedulers, and stalled-job recovery.",
        "Clean rate limiting via atomic Lua counters and DelayedError re-queueing."
      ],
      cons: [
        "Redis memory is more expensive than disk, so keeping millions of old jobs in RAM is impractical.",
        "Redis does not support flexible SQL searches across payloads and error messages.",
        "If Redis loses data without persistence (AOF/RDB), in-flight queue state can be lost."
      ],
      conclusion:
        "BullMQ and Redis excel at moving jobs quickly and safely between workers. Their weakness is long-term history and flexible search—which is why pairing Redis with PostgreSQL gives you a much stronger system."
    }
  },
  {
    slug: "how-we-migrated-from-old-to-new-method",
    title: "The Dual-Layer Pattern: Pairing Redis Speed With PostgreSQL Truth",
    subtitle: "How RelayX combines BullMQ execution with a durable SQL audit ledger—and handles edge cases honestly.",
    summary:
      "A complete guide to RelayX's dual-layer architecture: how one job ID ties Redis and PostgreSQL together, how idempotency and compensating rollbacks work, and how SSE streams live updates.",
    readTime: "8 min read",
    date: "Mar 16, 2026",
    category: "System Design",
    content: {
      overview:
        "Choosing only PostgreSQL meant slow polling and dead-row bloat. Choosing only Redis meant losing searchable job history once Redis trimmed completed jobs from memory. RelayX uses both together: BullMQ and Redis run the live queue, while PostgreSQL stores the permanent audit record, search index, and hourly analytics.",
      diagram: `
+---------------------------------------------------------------+
|               RELAYX DUAL-LAYER ARCHITECTURE                  |
+---------------------------------------------------------------+

  POST /api/jobs ──▶ Redis SETNX (5m fast lock)
                         │
                         ▼
                   PostgreSQL INSERT (UNIQUE idempotency_key)
                         │
                         ▼  (on error: rollback DB row + Redis lock)
                   BullMQ queue.add()
                         │
                         ▼
                   Worker executes handler (AbortSignal timeout)
                         │
            ┌────────────┴────────────┐
            ▼                         ▼
     Update PostgreSQL         Publish to Redis Pub/Sub
     (status, errors,          ──▶ Express SSE Stream
      timestamps, stats)       ──▶ Next.js Dashboard
`,
      sections: [
        {
          heading: "1. Clear division of responsibility",
          body: [
            "Instead of forcing one database to do everything, each layer does what it is best at:",
            "Redis + BullMQ own active scheduling: waiting lists, delayed retries, priority ordering, cron triggers, rate-limit counters, and worker heartbeats.",
            "PostgreSQL owns permanent records: full JSONB payloads, attempt counts, error traces, start/completion timestamps, text search, and 8-hour throughput charts. Even after BullMQ trims old completed jobs from Redis (at 1,000 items), PostgreSQL keeps the full count and history."
          ]
        },
        {
          heading: "2. Keeping both layers consistent with compensating rollbacks",
          body: [
            "Whenever you write to two systems (PostgreSQL and Redis), one of them can fail halfway through. RelayX handles this carefully:",
            "First, when a one-off job arrives, RelayX inserts the row into PostgreSQL with a shared UUID (or the idempotency key) and status 'pending'.",
            "Second, it pushes the job to BullMQ with that exact same ID. If BullMQ fails (for example, Redis is unreachable), RelayX immediately deletes the newly inserted PostgreSQL row and clears the Redis lock so no stuck 'pending' ghost row is left behind.",
            "For recurring cron jobs, RelayX does not create a fake pending row upfront—instead, the worker inserts a real row each time BullMQ triggers a scheduled run."
          ],
          codeSnippet: {
            language: "typescript",
            caption: "Dual-write with compensating cleanup on Redis failure",
            code: `// 1. Insert durable audit row in PostgreSQL (UNIQUE handles old duplicates)
const savedJob = await insertJobIntoPostgres(jobId, input);

// 2. Push to BullMQ; roll back Postgres row + Redis lock if Redis fails
try {
  await queue.add(input.type, payload, { jobId, attempts: maxAttempts });
} catch (err) {
  if (redisLockKey) await redisClient.del(redisLockKey);
  if (savedJob) await deleteJobFromPostgres(savedJob.id);
  throw err;
}`
          }
        },
        {
          heading: "3. Two-layer idempotency (fast lock + permanent uniqueness)",
          body: [
            "Network retries happen all the time. If a payment service sends the same POST /api/jobs request twice with idempotency_key = 'order_42', RelayX must not send the webhook twice.",
            "Step 1: Redis runs SET relayx:idempotency:order_42 <id> EX 300 NX. Under heavy concurrent bursts, duplicates are caught in memory in under a millisecond and return HTTP 200 with the Idempotent-Replay: true header.",
            "Step 2: What if the same key arrives 2 hours later after the 5-minute Redis lock expired? PostgreSQL's UNIQUE(idempotency_key) constraint rejects the duplicate insert (error code 23505), fetches the original job, and returns it safely without queueing a second run."
          ]
        },
        {
          heading: "4. Real-time dashboard updates with Pub/Sub + SSE",
          body: [
            "Instead of making the browser poll GET /api/jobs every 2 seconds, workers publish lightweight JSON events ('job:processing', 'job:completed', 'job:dead_letter') to a Redis Pub/Sub channel.",
            "The Express API subscribes to that channel and forwards events over a single persistent Server-Sent Events (SSE) connection (GET /api/jobs/stream) to the Next.js dashboard, updating job rows in place as workers finish them."
          ]
        }
      ],
      pros: [
        "Fast Redis worker pickup paired with permanent, searchable PostgreSQL history.",
        "Dashboard totals and hourly charts stay accurate even after Redis trims completed jobs.",
        "Idempotency works both under 1ms bursts (Redis) and hours later (Postgres UNIQUE).",
        "Compensating cleanup prevents stuck pending rows if Redis fails during enqueue."
      ],
      cons: [
        "Requires running both Redis and PostgreSQL (automated locally via docker-compose.yml).",
        "If PostgreSQL goes offline briefly, workers still run jobs in Redis, though SQL audit updates for those runs will miss until Postgres recovers."
      ],
      conclusion:
        "You do not have to choose between speed and auditability. By letting Redis coordinate active execution and PostgreSQL store permanent truth—while honestly handling failure rollbacks and single-source stats—RelayX stays fast, searchable, and easy to debug."
    }
  }
];

export function getBlogPost(slug: string): BlogPost | undefined {
  if (slug === "old-postgresql-flow" || slug === "how-the-old-flow-works") {
    return BLOGS[0];
  }
  if (slug === "new-bullmq-redis-flow" || slug === "how-the-new-flow-works") {
    return BLOGS[1];
  }
  if (
    slug === "migrating-old-to-new-queue-engine" ||
    slug === "how-we-migrated-from-old-to-new-method"
  ) {
    return BLOGS[2];
  }
  return BLOGS.find((b) => b.slug === slug);
}
