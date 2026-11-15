import dotenv from 'dotenv';
dotenv.config();

import { env, validateEnv } from './config/env';
validateEnv();

import { Worker, Job as BullJob } from 'bullmq';
import { redisConnectionOptions, redisClient } from './config/redis';
import { pool } from './config/db';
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

console.log(`[worker] Starting BullMQ Worker for queue: "${QUEUE_NAME}"`);
console.log(`[worker] Concurrency limit: ${env.WORKER_CONCURRENCY} parallel jobs`);
console.log(`[worker] Execution timeout: ${env.JOB_TIMEOUT_MS}ms`);

function sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

function executeWithTimeout<T>(promise: Promise<T>, timeoutMs: number, jobId: string): Promise<T> {
    let timeoutId: NodeJS.Timeout;
    const timeoutPromise = new Promise<never>((_, reject) => {
        timeoutId = setTimeout(() => {
            reject(new Error(`Job ${jobId} timed out after ${timeoutMs}ms`));
        }, timeoutMs);
    });
    return Promise.race([promise, timeoutPromise]).finally(() => {
        clearTimeout(timeoutId);
    });
}

const worker = new Worker(
    QUEUE_NAME,
    async (bullJob: BullJob) => {
        const handler = getHandler(bullJob.name);
        if (!handler) {
            throw new Error(`No handler registered for job type: "${bullJob.name}"`);
        }

        const attempts = bullJob.attemptsMade + 1;
        await dbMarkJobProcessing(String(bullJob.id), attempts, bullJob.name, (bullJob.data as Record<string, unknown>) || {});

        const relayJob: Job = {
            id: String(bullJob.id),
            type: bullJob.name,
            payload: (bullJob.data as Record<string, unknown>) || {},
            status: 'processing',
            attempts,
            max_attempts: bullJob.opts.attempts || 3,
            available_at: new Date(bullJob.timestamp),
            last_error: bullJob.failedReason || null,
            started_at: bullJob.processedOn ? new Date(bullJob.processedOn) : new Date(),
            created_at: new Date(bullJob.timestamp),
            updated_at: new Date(),
            priority: bullJob.opts.priority || 0,
        };

        // Enforce Per-Job-Type Token-Bucket Rate Limiter (protects 3rd-party APIs from 429 throttling)
        const rateCheck = await consumeRateLimitToken(bullJob.name);
        if (!rateCheck.allowed) {
            console.warn(
                `[rate-limiter] Rate limit exceeded for "${bullJob.name}" ` +
                `(${rateCheck.current}/${rateCheck.limit} in 1s). Throttling execution for ${rateCheck.retryAfterMs}ms...`
            );
            publishJobEvent({
                type: 'job:processing',
                jobId: relayJob.id,
                data: {
                    status: 'processing',
                    rateLimited: true,
                    throttledMs: rateCheck.retryAfterMs,
                    jobType: bullJob.name,
                },
                timestamp: new Date().toISOString(),
            }).catch(() => {});
            await sleep(rateCheck.retryAfterMs);
        }

        console.log(`[worker] Claimed job ${bullJob.id} (${bullJob.name}, attempt ${attempts}/${bullJob.opts.attempts || 3})`);

        await executeWithTimeout(handler(relayJob), env.JOB_TIMEOUT_MS, String(bullJob.id));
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

async function shutdown(signal: string) {
    console.log(`[worker] ${signal} received — closing BullMQ worker gracefully`);
    try {
        await worker.close();
        await redisClient.quit();
        await pool.end();
        console.log('[worker] All in-flight jobs drained, pools closed cleanly');
    } catch (err) {
        console.error('[worker] Error during worker shutdown:', err);
    }
    process.exit(0);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
