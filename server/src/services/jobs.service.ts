import { Queue, Job as BullJob } from 'bullmq';
import { v4 } from 'uuid';
import { redisConnectionOptions, redisClient } from '../config/redis';
import { isDatabaseConfigured, queryDb } from '../config/db';
import { Job, JobStatus, CreateJobInput } from '../models/job.types';
import { publishJobEvent } from './events.service';

export const QUEUE_NAME = 'relayx-jobs';

export const queue = new Queue(QUEUE_NAME, {
    connection: redisConnectionOptions,
});

if (process.env.NODE_ENV === 'test') {
    queue.on('error', () => {});
}

function isUniqueViolation(err: unknown): boolean {
    return typeof err === 'object' && err !== null && (err as { code?: string }).code === '23505';
}

export async function mapBullJobToJob(bullJob: BullJob): Promise<Job> {
    const state = await bullJob.getState();
    let status: JobStatus = 'pending';
    if (state === 'active') {
        status = 'processing';
    } else if (state === 'completed') {
        status = 'completed';
    } else if (state === 'failed') {
        status = 'dead_letter';
    } else {
        status = 'pending';
    }

    const createdAt = new Date(bullJob.timestamp);
    const startedAt = bullJob.processedOn ? new Date(bullJob.processedOn) : null;
    const finishedAt = bullJob.finishedOn ? new Date(bullJob.finishedOn) : null;

    let availableAt: Date | null = createdAt;
    if (bullJob.opts.delay && bullJob.opts.delay > 0) {
        availableAt = new Date(bullJob.timestamp + bullJob.opts.delay);
    }

    return {
        id: String(bullJob.id),
        type: bullJob.name,
        payload: (bullJob.data as Record<string, unknown>) || {},
        status,
        attempts: bullJob.attemptsMade,
        max_attempts: bullJob.opts.attempts || 3,
        available_at: availableAt,
        last_error: bullJob.failedReason || null,
        started_at: startedAt,
        dead_lettered_at: status === 'dead_letter' ? finishedAt : null,
        idempotency_key: bullJob.opts.jobId ? String(bullJob.opts.jobId) : null,
        cron_expression: (bullJob.opts as { repeat?: { pattern?: string } }).repeat?.pattern || bullJob.repeatJobKey || null,
        priority: bullJob.opts.priority || 0,
        created_at: createdAt,
        updated_at: finishedAt || startedAt || createdAt,
    };
}

async function findExistingByIdempotencyKey(cleanKey: string): Promise<Job | null> {
    if (!isDatabaseConfigured) return null;
    try {
        const res = await queryDb<Job>(
            `SELECT * FROM jobs WHERE idempotency_key = $1 LIMIT 1`,
            [cleanKey]
        );
        return res.rows[0] || null;
    } catch {
        return null;
    }
}

export async function createJob(input: CreateJobInput): Promise<{ job: Job; isDuplicate: boolean }> {
    const cleanIdempotencyKey = input.idempotency_key ? input.idempotency_key.trim() : null;
    const jobId = cleanIdempotencyKey || v4();
    const maxAttempts = input.max_attempts || 3;
    const priority = input.priority !== undefined && input.priority > 0 ? input.priority : 0;
    const payload = input.payload || {};
    const cronPattern = input.cron ? input.cron.trim() : null;

    let delaySeconds: number | null = null;
    let delayMs = 0;
    let availableAt = new Date();

    if (input.delay_seconds !== undefined && input.delay_seconds !== null && input.delay_seconds > 0) {
        delaySeconds = Math.round(input.delay_seconds);
        delayMs = delaySeconds * 1000;
        availableAt = new Date(Date.now() + delayMs);
    } else if (input.run_at) {
        availableAt = new Date(input.run_at);
        delayMs = Math.max(0, availableAt.getTime() - Date.now());
        delaySeconds = Math.round(delayMs / 1000);
    }

    // 1. Distributed Atomic Idempotency via Redis SETNX (5-minute fast memory lock)
    let redisLockKey: string | null = null;
    if (cleanIdempotencyKey) {
        redisLockKey = `relayx:idempotency:${cleanIdempotencyKey}`;
        try {
            const lockAcquired = await redisClient.set(redisLockKey, jobId, 'EX', 300, 'NX');
            if (!lockAcquired) {
                const existingJobId = await redisClient.get(redisLockKey);
                if (existingJobId) {
                    const existingJob = await getJobById(existingJobId);
                    if (existingJob) {
                        return { job: existingJob, isDuplicate: true };
                    }
                }
                const dbExisting = await findExistingByIdempotencyKey(cleanIdempotencyKey);
                if (dbExisting) {
                    return { job: dbExisting, isDuplicate: true };
                }
            }
        } catch (lockErr) {
            console.warn('[jobs] Redis SETNX lock check failed, falling back to DB lookup:', lockErr);
            const dbExisting = await findExistingByIdempotencyKey(cleanIdempotencyKey);
            if (dbExisting) {
                return { job: dbExisting, isDuplicate: true };
            }
        }
    }

    // 2. Recurring Cron Scheduler (no placeholder row in `jobs`; actual ticks are logged by the worker)
    if (cronPattern) {
        const schedulerId = `cron:${input.type}:${jobId.slice(0, 8)}`;
        const bullJob = await queue.upsertJobScheduler(
            schedulerId,
            { pattern: cronPattern },
            {
                name: input.type,
                data: payload,
                opts: {
                    attempts: maxAttempts,
                    priority: priority > 0 ? priority : undefined,
                    backoff: { type: 'exponential', delay: 1000 },
                    removeOnComplete: { count: 1000 },
                    removeOnFail: false,
                },
            }
        );

        const mapped = await mapBullJobToJob(bullJob);
        mapped.cron_expression = cronPattern;

        publishJobEvent({
            type: 'job:created',
            jobId: mapped.id,
            data: mapped as unknown as Record<string, unknown>,
            timestamp: new Date().toISOString(),
        }).catch(() => {});

        return { job: mapped, isDuplicate: false };
    }

    // 3. Persist one-off/delayed job to PostgreSQL (System of Record).
    // UNIQUE(idempotency_key) handles duplicates older than the 5-minute Redis lock TTL in a single query.
    let savedJob: Job | null = null;
    if (isDatabaseConfigured) {
        try {
            const insertRes = await queryDb<Job>(
                `INSERT INTO jobs (
                    id, type, queue, payload, status, attempts, max_attempts,
                    priority, delay_seconds, available_at, idempotency_key, cron_expression, created_at, updated_at
                ) VALUES ($1, $2, $3, $4, 'pending', 0, $5, $6, $7, $8, $9, NULL, NOW(), NOW())
                RETURNING *`,
                [
                    jobId,
                    input.type,
                    'default',
                    JSON.stringify(payload),
                    maxAttempts,
                    priority,
                    delaySeconds,
                    availableAt,
                    cleanIdempotencyKey,
                ]
            );
            savedJob = insertRes.rows[0];
        } catch (err: unknown) {
            if (isUniqueViolation(err) && cleanIdempotencyKey) {
                const existing = await findExistingByIdempotencyKey(cleanIdempotencyKey);
                if (existing) {
                    if (redisLockKey) {
                        await redisClient.set(redisLockKey, existing.id, 'EX', 300).catch(() => {});
                    }
                    return { job: existing, isDuplicate: true };
                }
            }
            console.warn('[jobs] Could not write to DB table, queueing directly in Redis:', err instanceof Error ? err.message : String(err));
        }
    }

    // 4. Push to BullMQ for In-Memory Execution (with compensating rollback if Redis fails)
    let bullJob: BullJob;
    try {
        bullJob = await queue.add(input.type, payload, {
            jobId,
            priority: priority > 0 ? priority : undefined,
            attempts: maxAttempts,
            delay: delayMs > 0 ? delayMs : undefined,
            backoff: {
                type: 'exponential',
                delay: 1000,
            },
            removeOnComplete: { count: 1000 },
            removeOnFail: false,
        });
    } catch (bullErr) {
        if (redisLockKey) {
            await redisClient.del(redisLockKey).catch(() => {});
        }
        if (savedJob && isDatabaseConfigured) {
            await queryDb(`DELETE FROM jobs WHERE id = $1`, [savedJob.id]).catch((delErr) => {
                console.error('[jobs] Failed compensating DB cleanup after BullMQ enqueue error:', delErr);
            });
        }
        throw bullErr;
    }

    const finalJob = savedJob || (await mapBullJobToJob(bullJob));

    publishJobEvent({
        type: 'job:created',
        jobId: finalJob.id,
        data: finalJob as unknown as Record<string, unknown>,
        timestamp: new Date().toISOString(),
    }).catch(() => {});

    return {
        job: finalJob,
        isDuplicate: false,
    };
}

export interface ListJobsOptions {
    status?: string;
    search?: string;
    limit?: number;
    offset?: number;
}

export async function listJobs(options: ListJobsOptions = {}): Promise<{ jobs: Job[]; total: number }> {
    const limit = Math.min(options.limit ?? 10, 100);
    const offset = options.offset ?? 0;

    if (isDatabaseConfigured) {
        try {
            const conditions: string[] = [];
            const values: unknown[] = [];

            if (options.status) {
                values.push(options.status);
                conditions.push(`status = $${values.length}`);
            }

            if (options.search && options.search.trim()) {
                values.push(`%${options.search.trim()}%`);
                const pIndex = values.length;
                conditions.push(`(id ILIKE $${pIndex} OR type ILIKE $${pIndex} OR last_error ILIKE $${pIndex} OR COALESCE(idempotency_key, '') ILIKE $${pIndex})`);
            }

            const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

            const [dataRes, countRes] = await Promise.all([
                queryDb<Job>(
                    `SELECT * FROM jobs ${whereClause} ORDER BY created_at DESC LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
                    [...values, limit, offset]
                ),
                queryDb<{ count: string }>(
                    `SELECT COUNT(*) as count FROM jobs ${whereClause}`,
                    values
                ),
            ]);

            return {
                jobs: dataRes.rows,
                total: parseInt(countRes.rows[0]?.count || '0', 10),
            };
        } catch (err) {
            console.warn('[jobs] DB listJobs failed, falling back to BullMQ:', err instanceof Error ? err.message : String(err));
        }
    }

    type StateType = 'waiting' | 'active' | 'completed' | 'failed' | 'delayed' | 'prioritized';
    let states: StateType[];

    if (options.status === 'pending') {
        states = ['waiting', 'delayed', 'prioritized'];
    } else if (options.status === 'processing') {
        states = ['active'];
    } else if (options.status === 'completed') {
        states = ['completed'];
    } else if (options.status === 'dead_letter') {
        states = ['failed'];
    } else {
        states = ['waiting', 'active', 'completed', 'failed', 'delayed', 'prioritized'];
    }

    const searchLower = options.search?.trim().toLowerCase();
    if (searchLower) {
        const bullJobs = await queue.getJobs(states, 0, 499, false);
        const mapped = await Promise.all(bullJobs.map(mapBullJobToJob));
        const filtered = mapped.filter(
            (j) =>
                j.id.toLowerCase().includes(searchLower) ||
                j.type.toLowerCase().includes(searchLower) ||
                (j.last_error || '').toLowerCase().includes(searchLower)
        );
        return {
            jobs: filtered.slice(offset, offset + limit),
            total: filtered.length,
        };
    }

    const counts = await queue.getJobCounts(...states);
    const totalCount = Object.values(counts).reduce((a, b) => a + (b || 0), 0);
    const bullJobs = await queue.getJobs(states, offset, offset + limit - 1, false);
    const jobs = await Promise.all(bullJobs.map(mapBullJobToJob));

    return { jobs, total: totalCount };
}

export async function getJobById(id: string): Promise<Job | null> {
    if (isDatabaseConfigured) {
        try {
            const res = await queryDb<Job>(`SELECT * FROM jobs WHERE id = $1`, [id]);
            if (res.rows.length > 0) return res.rows[0];
        } catch {
            // Fallback to BullMQ
        }
    }

    const bullJob = await queue.getJob(id);
    if (!bullJob) return null;
    return mapBullJobToJob(bullJob);
}

export interface DeadLetterListOptions {
    limit?: number;
    offset?: number;
}

export async function getDeadLetterJobs(options: DeadLetterListOptions = {}): Promise<{ jobs: Job[]; total: number }> {
    const limit = Math.min(options.limit ?? 20, 100);
    const offset = options.offset ?? 0;

    if (isDatabaseConfigured) {
        try {
            const [dataRes, countRes] = await Promise.all([
                queryDb<Job>(
                    `SELECT * FROM jobs WHERE status = 'dead_letter' ORDER BY dead_lettered_at DESC NULLS LAST LIMIT $1 OFFSET $2`,
                    [limit, offset]
                ),
                queryDb<{ count: string }>(`SELECT COUNT(*) as count FROM jobs WHERE status = 'dead_letter'`),
            ]);

            return {
                jobs: dataRes.rows,
                total: parseInt(countRes.rows[0]?.count || '0', 10),
            };
        } catch {
            // Fallback to BullMQ
        }
    }

    const [failedJobs, counts] = await Promise.all([
        queue.getFailed(offset, offset + limit - 1),
        queue.getJobCounts('failed'),
    ]);
    const jobs = await Promise.all(failedJobs.map(mapBullJobToJob));
    return { jobs, total: counts.failed || 0 };
}

export async function retryDeadLetterJob(id: string): Promise<Job | null> {
    let updatedJob: Job | null = null;

    if (isDatabaseConfigured) {
        try {
            const res = await queryDb<Job>(
                `UPDATE jobs
                 SET status = 'pending', attempts = 0, last_error = NULL, dead_lettered_at = NULL, available_at = NOW(), updated_at = NOW()
                 WHERE id = $1 AND status = 'dead_letter'
                 RETURNING *`,
                [id]
            );
            updatedJob = res.rows[0] || null;
            if (!updatedJob) {
                return null;
            }
        } catch (err) {
            console.warn('[jobs] Could not update job in DB for retry:', err);
        }
    }

    const bullJob = await queue.getJob(id);
    if (bullJob) {
        const state = await bullJob.getState();
        if (state === 'failed') {
            await bullJob.retry();
            if (!updatedJob) updatedJob = await mapBullJobToJob(bullJob);
        } else if (!updatedJob) {
            return null;
        }
    } else if (updatedJob) {
        await queue.add(updatedJob.type, updatedJob.payload, {
            jobId: updatedJob.id,
            priority: updatedJob.priority && updatedJob.priority > 0 ? updatedJob.priority : undefined,
            attempts: updatedJob.max_attempts,
            backoff: { type: 'exponential', delay: 1000 },
            removeOnComplete: { count: 1000 },
            removeOnFail: false,
        });
    } else {
        return null;
    }

    publishJobEvent({
        type: 'job:retried',
        jobId: updatedJob.id,
        data: updatedJob as unknown as Record<string, unknown>,
        timestamp: new Date().toISOString(),
    }).catch(() => {});

    return updatedJob;
}

export async function discardDeadLetterJob(id: string): Promise<boolean> {
    let deletedFromDb = false;

    if (isDatabaseConfigured) {
        try {
            const res = await queryDb<{ id: string }>(
                `DELETE FROM jobs WHERE id = $1 AND status = 'dead_letter' RETURNING id`,
                [id]
            );
            deletedFromDb = (res.rowCount ?? 0) > 0;
        } catch (err) {
            console.warn('[jobs] Could not delete DLQ job from DB:', err);
        }
    }

    let removedFromQueue = false;
    const bullJob = await queue.getJob(id);
    if (bullJob) {
        const state = await bullJob.getState();
        if (state === 'failed') {
            await bullJob.remove();
            removedFromQueue = true;
        }
    }

    if (!deletedFromDb && !removedFromQueue) {
        return false;
    }

    publishJobEvent({
        type: 'job:discarded',
        jobId: id,
        timestamp: new Date().toISOString(),
    }).catch(() => {});

    return true;
}

// ── Database Tracking Hook Helpers for Worker ───────────────────────────────
export async function dbMarkJobProcessing(
    jobId: string,
    attempts: number,
    jobName = 'unknown',
    payload: Record<string, unknown> = {},
    opts: { maxAttempts?: number; priority?: number; cronExpression?: string | null } = {}
): Promise<void> {
    if (isDatabaseConfigured) {
        const maxAttempts = opts.maxAttempts ?? 3;
        const priority = opts.priority ?? 0;
        const cronExpression = opts.cronExpression ?? null;
        try {
            await queryDb(
                `INSERT INTO jobs (id, type, queue, payload, status, attempts, max_attempts, priority, cron_expression, started_at, updated_at)
                 VALUES ($1, $2, 'default', $3, 'processing', $4, $5, $6, $7, NOW(), NOW())
                 ON CONFLICT (id) DO UPDATE
                 SET status = 'processing', attempts = EXCLUDED.attempts, started_at = NOW(), updated_at = NOW()`,
                [jobId, jobName, JSON.stringify(payload), attempts, maxAttempts, priority, cronExpression]
            );
        } catch (err) {
            console.warn(`[jobs] dbMarkJobProcessing failed for ${jobId}:`, err instanceof Error ? err.message : String(err));
        }
    }

    publishJobEvent({
        type: 'job:processing',
        jobId,
        data: { status: 'processing', attempts },
        timestamp: new Date().toISOString(),
    }).catch(() => {});
}

export async function dbMarkJobCompleted(jobId: string): Promise<void> {
    if (isDatabaseConfigured) {
        try {
            await queryDb(
                `UPDATE jobs SET status = 'completed', completed_at = NOW(), updated_at = NOW() WHERE id = $1`,
                [jobId]
            );
        } catch (err) {
            console.warn(`[jobs] dbMarkJobCompleted failed for ${jobId}:`, err instanceof Error ? err.message : String(err));
        }
    }

    publishJobEvent({
        type: 'job:completed',
        jobId,
        data: { status: 'completed' },
        timestamp: new Date().toISOString(),
    }).catch(() => {});
}

export async function dbMarkJobFailed(jobId: string, attempts: number, maxAttempts: number, errorMsg: string): Promise<void> {
    const isTerminal = attempts >= maxAttempts;
    if (isDatabaseConfigured) {
        try {
            if (isTerminal) {
                await queryDb(
                    `UPDATE jobs
                     SET status = 'dead_letter', attempts = $1, last_error = $2, dead_lettered_at = NOW(), updated_at = NOW()
                     WHERE id = $3`,
                    [attempts, errorMsg, jobId]
                );
            } else {
                await queryDb(
                    `UPDATE jobs
                     SET status = 'pending', attempts = $1, last_error = $2, updated_at = NOW()
                     WHERE id = $3`,
                    [attempts, errorMsg, jobId]
                );
            }
        } catch (err) {
            console.warn(`[jobs] dbMarkJobFailed failed for ${jobId}:`, err instanceof Error ? err.message : String(err));
        }
    }

    publishJobEvent({
        type: isTerminal ? 'job:dead_letter' : 'job:failed',
        jobId,
        data: {
            status: isTerminal ? 'dead_letter' : 'pending',
            attempts,
            max_attempts: maxAttempts,
            last_error: errorMsg,
        },
        timestamp: new Date().toISOString(),
    }).catch(() => {});
}

export interface RecurringJobInfo {
    key: string;
    name: string;
    id: string;
    pattern: string;
    next: number | null;
}

export async function listRecurringJobs(): Promise<RecurringJobInfo[]> {
    try {
        const schedulers = await queue.getJobSchedulers();
        return schedulers.map((s) => ({
            key: s.key,
            name: s.name,
            id: s.id || s.key,
            pattern: s.pattern || (s.every ? `every:${s.every}ms` : ''),
            next: s.next || null,
        }));
    } catch (err) {
        console.warn('[jobs] Failed to retrieve repeatable job schedulers from BullMQ:', err);
        return [];
    }
}

export async function removeRecurringJob(key: string): Promise<boolean> {
    try {
        return await queue.removeJobScheduler(key);
    } catch (err) {
        console.warn('[jobs] Failed to remove repeatable job scheduler:', err);
        return false;
    }
}
