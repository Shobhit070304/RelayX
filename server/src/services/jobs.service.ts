import { Queue, Job as BullJob } from 'bullmq';
import { v4 } from 'uuid';
import { redisConnectionOptions, redisClient } from '../config/redis';
import { pool } from '../config/db';
import { Job, JobStatus, CreateJobInput } from '../models/job.types';
import { publishJobEvent } from './events.service';

export const QUEUE_NAME = 'relayx-jobs';

export const queue = new Queue(QUEUE_NAME, {
    connection: redisConnectionOptions,
});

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
        priority: bullJob.opts.priority || 0,
        created_at: createdAt,
        updated_at: finishedAt || startedAt || createdAt,
    };
}

export async function createJob(input: CreateJobInput): Promise<{ job: Job; isDuplicate: boolean }> {
    const jobId = input.idempotency_key ? input.idempotency_key.trim() : v4();
    const maxAttempts = input.max_attempts || 3;
    const priority = input.priority !== undefined && input.priority > 0 ? input.priority : 0;
    const payload = input.payload || {};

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

    // 1. Distributed Atomic Idempotency via Redis SETNX (Sub-millisecond memory lock)
    let redisLockKey: string | null = null;
    if (input.idempotency_key) {
        const cleanKey = input.idempotency_key.trim();
        redisLockKey = `relayx:idempotency:${cleanKey}`;
        try {
            // SET key jobId EX 300 NX (300-second / 5-minute atomic deduplication window)
            const lockAcquired = await redisClient.set(redisLockKey, jobId, 'EX', 300, 'NX');
            if (!lockAcquired) {
                // Lock already held by a prior or concurrent request within 300 seconds
                const existingJobId = await redisClient.get(redisLockKey);
                if (existingJobId) {
                    const existingJob = await getJobById(existingJobId);
                    if (existingJob) {
                        return { job: existingJob, isDuplicate: true };
                    }
                }
                // Fallback check against PostgreSQL
                const existingRes = await pool.query<Job>(
                    `SELECT * FROM jobs WHERE idempotency_key = $1 LIMIT 1`,
                    [cleanKey]
                );
                if (existingRes.rows.length > 0) {
                    return { job: existingRes.rows[0], isDuplicate: true };
                }
            } else {
                // Lock acquired. As a secondary check, verify if an older job already exists in Postgres
                const existingRes = await pool.query<Job>(
                    `SELECT * FROM jobs WHERE idempotency_key = $1 LIMIT 1`,
                    [cleanKey]
                );
                if (existingRes.rows.length > 0) {
                    await redisClient.set(redisLockKey, existingRes.rows[0].id, 'EX', 300);
                    return { job: existingRes.rows[0], isDuplicate: true };
                }
            }
        } catch (lockErr) {
            console.warn('[jobs] Redis SETNX lock check failed, falling back to DB query:', lockErr);
            const existingRes = await pool.query<Job>(
                `SELECT * FROM jobs WHERE idempotency_key = $1 LIMIT 1`,
                [cleanKey]
            );
            if (existingRes.rows.length > 0) {
                return { job: existingRes.rows[0], isDuplicate: true };
            }
        }
    }

    // 2. Dual-Layer: Persist Job to PostgreSQL (System of Record)
    const cronPattern = input.cron ? input.cron.trim() : null;
    let savedJob: Job | null = null;
    try {
        const insertRes = await pool.query<Job>(
            `INSERT INTO jobs (
                id, type, queue, payload, status, attempts, max_attempts,
                priority, delay_seconds, available_at, idempotency_key, cron_expression, created_at, updated_at
            ) VALUES ($1, $2, $3, $4, 'pending', 0, $5, $6, $7, $8, $9, $10, NOW(), NOW())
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
                input.idempotency_key ? input.idempotency_key.trim() : null,
                cronPattern,
            ]
        );
        savedJob = insertRes.rows[0];
    } catch (err: unknown) {
        console.warn('[jobs] Could not write to DB table, queueing directly in Redis:', err instanceof Error ? err.message : String(err));
    }

    // 3. Fast Push to BullMQ for In-Memory Execution
    let bullJob: BullJob;
    try {
        if (cronPattern) {
            const schedulerId = `cron:${input.type}:${jobId.slice(0, 8)}`;
            bullJob = await queue.upsertJobScheduler(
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
        } else {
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
        }
    } catch (bullErr) {
        // If queueing fails, release the Redis lock so client can retry
        if (redisLockKey) {
            await redisClient.del(redisLockKey).catch(() => {});
        }
        throw bullErr;
    }

    const finalJob = savedJob || await mapBullJobToJob(bullJob);

    // 4. Stream real-time creation event via Redis Pub/Sub & SSE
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

    // Try PostgreSQL primary read for rich SQL filtering & sorting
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
            conditions.push(`(id ILIKE $${pIndex} OR type ILIKE $${pIndex} OR last_error ILIKE $${pIndex})`);
        }

        const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

        const [dataRes, countRes] = await Promise.all([
            pool.query<Job>(
                `SELECT * FROM jobs ${whereClause} ORDER BY created_at DESC LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
                [...values, limit, offset]
            ),
            pool.query<{ count: string }>(
                `SELECT COUNT(*) as count FROM jobs ${whereClause}`,
                values
            ),
        ]);

        return {
            jobs: dataRes.rows,
            total: parseInt(countRes.rows[0]?.count || '0', 10),
        };
    } catch {
        // Fallback to BullMQ in-memory retrieval if DB is temporarily unreachable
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

        const counts = await queue.getJobCounts(...states);
        const totalCount = Object.values(counts).reduce((a, b) => a + (b || 0), 0);

        const bullJobs = await queue.getJobs(states, offset, offset + limit - 1, false);
        const jobs = await Promise.all(bullJobs.map(mapBullJobToJob));

        return { jobs, total: totalCount };
    }
}

export async function getJobById(id: string): Promise<Job | null> {
    try {
        const res = await pool.query<Job>(`SELECT * FROM jobs WHERE id = $1`, [id]);
        if (res.rows.length > 0) return res.rows[0];
    } catch {
        // Fallback to BullMQ
    }

    const bullJob = await queue.getJob(id);
    if (!bullJob) return null;
    return await mapBullJobToJob(bullJob);
}

export interface DeadLetterListOptions {
    limit?: number;
    offset?: number;
}

export async function getDeadLetterJobs(options: DeadLetterListOptions = {}): Promise<{ jobs: Job[]; total: number }> {
    const limit = Math.min(options.limit ?? 20, 100);
    const offset = options.offset ?? 0;

    try {
        const [dataRes, countRes] = await Promise.all([
            pool.query<Job>(
                `SELECT * FROM jobs WHERE status = 'dead_letter' ORDER BY dead_lettered_at DESC NULLS LAST LIMIT $1 OFFSET $2`,
                [limit, offset]
            ),
            pool.query<{ count: string }>(`SELECT COUNT(*) as count FROM jobs WHERE status = 'dead_letter'`),
        ]);

        return {
            jobs: dataRes.rows,
            total: parseInt(countRes.rows[0]?.count || '0', 10),
        };
    } catch {
        const [failedJobs, counts] = await Promise.all([
            queue.getFailed(offset, offset + limit - 1),
            queue.getJobCounts('failed'),
        ]);
        const jobs = await Promise.all(failedJobs.map(mapBullJobToJob));
        return { jobs, total: counts.failed || 0 };
    }
}

export async function retryDeadLetterJob(id: string): Promise<Job | null> {
    // 1. Update PostgreSQL state
    let updatedJob: Job | null = null;
    try {
        const res = await pool.query<Job>(
            `UPDATE jobs
             SET status = 'pending', attempts = 0, last_error = NULL, dead_lettered_at = NULL, available_at = NOW(), updated_at = NOW()
             WHERE id = $1
             RETURNING *`,
            [id]
        );
        updatedJob = res.rows[0] || null;
    } catch (err) {
        console.warn('[jobs] Could not update job in DB for retry:', err);
    }

    // 2. Retry or Re-queue in BullMQ
    const bullJob = await queue.getJob(id);
    if (bullJob) {
        await bullJob.retry();
        if (!updatedJob) updatedJob = await mapBullJobToJob(bullJob);
    } else if (updatedJob) {
        // Re-inject into BullMQ if removed from memory
        await queue.add(updatedJob.type, updatedJob.payload, {
            jobId: updatedJob.id,
            attempts: updatedJob.max_attempts,
            backoff: { type: 'exponential', delay: 1000 },
            removeOnComplete: { count: 1000 },
            removeOnFail: false,
        });
    }

    if (updatedJob) {
        publishJobEvent({
            type: 'job:retried',
            jobId: updatedJob.id,
            data: updatedJob as unknown as Record<string, unknown>,
            timestamp: new Date().toISOString(),
        }).catch(() => {});
    }

    return updatedJob;
}

export async function discardDeadLetterJob(id: string): Promise<boolean> {
    try {
        await pool.query(`DELETE FROM jobs WHERE id = $1`, [id]);
    } catch (err) {
        console.warn('[jobs] Could not delete job from DB:', err);
    }

    const bullJob = await queue.getJob(id);
    if (bullJob) {
        await bullJob.remove();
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
    payload: Record<string, unknown> = {}
): Promise<void> {
    try {
        await pool.query(
            `INSERT INTO jobs (id, type, queue, payload, status, attempts, started_at, updated_at)
             VALUES ($1, $2, 'default', $3, 'processing', $4, NOW(), NOW())
             ON CONFLICT (id) DO UPDATE
             SET status = 'processing', attempts = EXCLUDED.attempts, started_at = NOW(), updated_at = NOW()`,
            [jobId, jobName, JSON.stringify(payload), attempts]
        );
    } catch {
        try {
            await pool.query(
                `UPDATE jobs SET status = 'processing', attempts = $1, started_at = NOW(), updated_at = NOW() WHERE id = $2`,
                [attempts, jobId]
            );
        } catch {
            // Soft fail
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
    try {
        await pool.query(
            `UPDATE jobs SET status = 'completed', completed_at = NOW(), updated_at = NOW() WHERE id = $1`,
            [jobId]
        );
    } catch {
        // Soft fail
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
    try {
        if (isTerminal) {
            await pool.query(
                `UPDATE jobs
                 SET status = 'dead_letter', attempts = $1, last_error = $2, dead_lettered_at = NOW(), updated_at = NOW()
                 WHERE id = $3`,
                [attempts, errorMsg, jobId]
            );
        } else {
            await pool.query(
                `UPDATE jobs
                 SET status = 'pending', attempts = $1, last_error = $2, updated_at = NOW()
                 WHERE id = $3`,
                [attempts, errorMsg, jobId]
            );
        }
    } catch {
        // Soft fail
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
