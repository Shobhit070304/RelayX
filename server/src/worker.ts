import { Worker, Job as BullJob, DelayedError } from 'bullmq';
import { v4 } from 'uuid';
import { env, validateEnv } from './config/env';
import { redisConnectionOptions, redisClient } from './config/redis';
import { closeDatabase, initDatabase } from './config/db';
import {
    QUEUE_NAME,
    dbMarkJobProcessing,
    dbMarkJobCompleted,
    dbMarkJobFailed,
} from './services/jobs.service';
import { publishJobEvent } from './services/events.service';
import { consumeRateLimitToken } from './services/rate-limiter.service';
import { getHandler } from './workers/handlers';
import { Job } from './models/job.types';

let activeWorker: Worker | null = null;
let heartbeatTimer: NodeJS.Timeout | null = null;
const workerInstanceId = v4().slice(0, 8);
const workerHeartbeatKey = `relayx:worker:${workerInstanceId}`;

export async function executeWithTimeout<T>(
    task: (signal: AbortSignal) => Promise<T>,
    timeoutMs: number,
    jobId: string,
    parentSignal?: AbortSignal
): Promise<T> {
    const timeoutController = new AbortController();
    const combinedSignal = parentSignal
        ? AbortSignal.any([parentSignal, timeoutController.signal])
        : timeoutController.signal;

    let timeoutId: NodeJS.Timeout;
    const timeoutPromise = new Promise<never>((_, reject) => {
        timeoutId = setTimeout(() => {
            const err = new Error(`Job ${jobId} timed out after ${timeoutMs}ms`);
            timeoutController.abort(err);
            reject(err);
        }, timeoutMs);
    });

    try {
        return await Promise.race([task(combinedSignal), timeoutPromise]);
    } finally {
        clearTimeout(timeoutId!);
    }
}

async function refreshWorkerHeartbeat(): Promise<void> {
    try {
        await redisClient.set(workerHeartbeatKey, String(env.WORKER_CONCURRENCY), 'EX', 15);
    } catch {
        // Ignore transient Redis heartbeat errors
    }
}

export function startWorker(): Worker {
    if (activeWorker) {
        return activeWorker;
    }

    console.log(`[worker] Starting BullMQ Worker (${workerInstanceId}) for queue: "${QUEUE_NAME}"`);
    console.log(`[worker] Concurrency limit: ${env.WORKER_CONCURRENCY} parallel jobs, Timeout: ${env.JOB_TIMEOUT_MS}ms`);

    const worker = new Worker(
        QUEUE_NAME,
        async (bullJob: BullJob, token?: string, signal?: AbortSignal) => {
            const handler = getHandler(bullJob.name);
            if (!handler) {
                throw new Error(`No handler registered for job type: "${bullJob.name}"`);
            }

            // Enforce per-job-type rate limit BEFORE marking active or holding a slot.
            // Uses BullMQ's DelayedError + moveToDelayed so the worker slot frees immediately.
            const rateCheck = await consumeRateLimitToken(bullJob.name);
            if (!rateCheck.allowed) {
                console.warn(
                    `[rate-limiter] Limit exceeded for "${bullJob.name}" ` +
                    `(${rateCheck.current}/${rateCheck.limit}). Re-delaying job ${bullJob.id} by ${rateCheck.retryAfterMs}ms.`
                );
                publishJobEvent({
                    type: 'job:processing',
                    jobId: String(bullJob.id),
                    data: {
                        status: 'pending',
                        rateLimited: true,
                        throttledMs: rateCheck.retryAfterMs,
                        jobType: bullJob.name,
                    },
                    timestamp: new Date().toISOString(),
                }).catch(() => {});

                await bullJob.moveToDelayed(Date.now() + rateCheck.retryAfterMs, token);
                throw new DelayedError();
            }

            const attempts = bullJob.attemptsMade + 1;
            const maxAttempts = bullJob.opts.attempts || 3;
            const priority = bullJob.opts.priority || 0;
            const cronExpression = (bullJob.opts as { repeat?: { pattern?: string } }).repeat?.pattern || bullJob.repeatJobKey || null;

            await dbMarkJobProcessing(
                String(bullJob.id),
                attempts,
                bullJob.name,
                (bullJob.data as Record<string, unknown>) || {},
                { maxAttempts, priority, cronExpression }
            );

            const relayJob: Job = {
                id: String(bullJob.id),
                type: bullJob.name,
                payload: (bullJob.data as Record<string, unknown>) || {},
                status: 'processing',
                attempts,
                max_attempts: maxAttempts,
                available_at: new Date(bullJob.timestamp),
                last_error: bullJob.failedReason || null,
                started_at: bullJob.processedOn ? new Date(bullJob.processedOn) : new Date(),
                created_at: new Date(bullJob.timestamp),
                updated_at: new Date(),
                priority,
                cron_expression: cronExpression,
            };

            console.log(`[worker] Claimed job ${bullJob.id} (${bullJob.name}, attempt ${attempts}/${maxAttempts})`);

            await executeWithTimeout(
                (abortSignal) => handler(relayJob, abortSignal),
                env.JOB_TIMEOUT_MS,
                String(bullJob.id),
                signal
            );
            await dbMarkJobCompleted(String(bullJob.id));
        },
        {
            connection: redisConnectionOptions,
            concurrency: env.WORKER_CONCURRENCY,
        }
    );

    worker.on('completed', (bullJob) => {
        console.log(`[worker] Job ${bullJob.id} (${bullJob.name}) completed successfully.`);
    });

    worker.on('failed', async (bullJob, err) => {
        const attempts = bullJob?.attemptsMade || 0;
        const maxAttempts = bullJob?.opts.attempts || 3;

        if (bullJob?.id) {
            await dbMarkJobFailed(String(bullJob.id), attempts, maxAttempts, err.message);
        }

        if (attempts >= maxAttempts) {
            console.error(`[worker] Job ${bullJob?.id} (${bullJob?.name}) exhausted all ${maxAttempts} attempts -> quarantined in DLQ. Error: ${err.message}`);
        } else {
            console.warn(`[worker] Job ${bullJob?.id} (${bullJob?.name}) failed (attempt ${attempts}/${maxAttempts}). Exponential backoff scheduled. Error: ${err.message}`);
        }
    });

    worker.on('error', (err) => {
        console.error('[worker] Worker engine error:', err);
    });

    refreshWorkerHeartbeat();
    heartbeatTimer = setInterval(refreshWorkerHeartbeat, 5000);
    heartbeatTimer.unref();

    activeWorker = worker;
    return worker;
}

export async function stopWorker(): Promise<void> {
    if (heartbeatTimer) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
    }

    await redisClient.del(workerHeartbeatKey).catch(() => {});

    if (activeWorker) {
        await activeWorker.close();
        activeWorker = null;
        console.log('[worker] BullMQ worker drained and closed cleanly');
    }
}

async function runStandalone(): Promise<void> {
    validateEnv();
    await initDatabase();
    startWorker();

    const shutdown = async (signal: string) => {
        console.log(`[worker] ${signal} received — closing standalone BullMQ worker gracefully`);
        try {
            await stopWorker();
            await redisClient.quit();
            await closeDatabase();
            console.log('[worker] All in-flight jobs drained, pools closed cleanly');
        } catch (err) {
            console.error('[worker] Error during standalone worker shutdown:', err);
        }
        process.exit(0);
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
}

if (require.main === module) {
    runStandalone().catch((err) => {
        console.error('[worker] Fatal startup error:', err);
        process.exit(1);
    });
}
