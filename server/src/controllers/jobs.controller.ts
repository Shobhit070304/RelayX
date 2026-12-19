import { Request, Response } from 'express';
import { createJob, getJobById, listJobs, listRecurringJobs, removeRecurringJob } from '../services/jobs.service';
import { getHandler, validatePayload } from '../workers/handlers/index';
import { subscribeToJobEvents } from '../services/events.service';
import { getRateLimits } from '../services/rate-limiter.service';
import { validateCronExpression } from '../utils/cron';

const MAX_ATTEMPTS_LIMIT = 25;

export async function createJobHandler(req: Request, res: Response) {
    try {
        const { type, payload, max_attempts, delay_seconds, run_at, idempotency_key, priority, cron } = req.body;

        if (!type || typeof type !== 'string') {
            return res.status(400).json({ error: '"type" is required and must be a string' });
        }

        if (!getHandler(type)) {
            return res.status(400).json({ error: `Job type "${type}" is not registered. No handler found.` });
        }

        if (max_attempts !== undefined) {
            if (typeof max_attempts !== 'number' || !Number.isInteger(max_attempts) || max_attempts < 1) {
                return res.status(400).json({ error: 'max_attempts must be a positive integer greater than or equal to 1' });
            }
            if (max_attempts > MAX_ATTEMPTS_LIMIT) {
                return res.status(400).json({ error: `max_attempts cannot exceed ${MAX_ATTEMPTS_LIMIT}` });
            }
        }

        if (delay_seconds !== undefined && run_at !== undefined) {
            return res.status(400).json({ error: 'Provide either delay_seconds or run_at, not both' });
        }

        if (delay_seconds !== undefined && (typeof delay_seconds !== 'number' || !Number.isFinite(delay_seconds) || delay_seconds < 0)) {
            return res.status(400).json({ error: 'delay_seconds must be a non-negative number' });
        }

        if (run_at !== undefined) {
            const parsed = new Date(run_at);
            if (isNaN(parsed.getTime()) || parsed.getTime() <= Date.now()) {
                return res.status(400).json({ error: 'run_at must be a valid date string in the future' });
            }
        }

        if (priority !== undefined) {
            if (typeof priority !== 'number' || !Number.isInteger(priority) || priority < 0) {
                return res.status(400).json({ error: 'priority must be a non-negative integer (>= 0)' });
            }
        }

        if (payload !== undefined && (typeof payload !== 'object' || payload === null || Array.isArray(payload))) {
            return res.status(400).json({ error: 'payload must be a JSON object' });
        }

        const normalizedPayload: Record<string, unknown> = (payload && typeof payload === 'object') ? payload : {};
        const payloadError = validatePayload(type, normalizedPayload);
        if (payloadError) {
            return res.status(400).json({ error: payloadError });
        }

        if (idempotency_key !== undefined && (typeof idempotency_key !== 'string' || idempotency_key.trim() === '')) {
            return res.status(400).json({ error: 'idempotency_key must be a non-empty string' });
        }

        if (cron !== undefined) {
            if (typeof cron !== 'string') {
                return res.status(400).json({ error: 'cron must be a valid cron expression string' });
            }
            const cronError = validateCronExpression(cron);
            if (cronError) {
                return res.status(400).json({ error: cronError });
            }
        }

        const { job, isDuplicate } = await createJob({
            type,
            payload: normalizedPayload,
            max_attempts,
            delay_seconds,
            run_at,
            idempotency_key,
            priority,
            cron,
        });

        if (isDuplicate) {
            res.setHeader('Idempotent-Replay', 'true');
            return res.status(200).json(job);
        }

        return res.status(201).json(job);
    } catch (err) {
        console.error('Error creating job:', err);
        return res.status(500).json({ error: 'Internal server error' });
    }
}

const VALID_JOB_STATUSES = ['pending', 'processing', 'completed', 'dead_letter'] as const;

export async function listJobsHandler(req: Request, res: Response) {
    try {
        const rawLimit = req.query.limit !== undefined ? parseInt(req.query.limit as string, 10) : 10;
        const rawOffset = req.query.offset !== undefined ? parseInt(req.query.offset as string, 10) : 0;
        const status = typeof req.query.status === 'string' && req.query.status.trim() !== '' ? req.query.status.trim() : undefined;
        const search = typeof req.query.search === 'string' && req.query.search.trim() !== '' ? req.query.search.trim() : undefined;

        if (status && !VALID_JOB_STATUSES.includes(status as typeof VALID_JOB_STATUSES[number])) {
            return res.status(400).json({
                error: `Invalid status "${status}". Must be one of: ${VALID_JOB_STATUSES.join(', ')}`,
            });
        }

        if (isNaN(rawLimit) || rawLimit < 1 || rawLimit > 100) {
            return res.status(400).json({ error: '"limit" must be between 1 and 100' });
        }

        if (isNaN(rawOffset) || rawOffset < 0) {
            return res.status(400).json({ error: '"offset" must be a non-negative integer' });
        }

        const { jobs, total } = await listJobs({ status, search, limit: rawLimit, offset: rawOffset });

        return res.status(200).json({
            data: jobs,
            pagination: {
                total,
                limit: rawLimit,
                offset: rawOffset,
                has_more: rawOffset + jobs.length < total,
            },
        });
    } catch (err) {
        console.error('Error listing jobs:', err);
        return res.status(500).json({ error: 'Internal server error' });
    }
}

export async function getJobHandler(req: Request, res: Response) {
    try {
        const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
        if (!id || typeof id !== 'string' || id.trim() === '') {
            return res.status(400).json({ error: 'Invalid or missing job ID.' });
        }
        const job = await getJobById(id);
        if (!job) {
            return res.status(404).json({ error: 'Job not found' });
        }
        return res.status(200).json(job);
    } catch (err) {
        console.error('Error fetching job:', err);
        return res.status(500).json({ error: 'Internal server error' });
    }
}

/**
 * Server-Sent Events (SSE) endpoint: streams real-time job state transitions
 * backed by Redis Pub/Sub directly to the dashboard with zero polling.
 */
export function streamJobsHandler(req: Request, res: Response) {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const safeWrite = (chunk: string) => {
        if (!res.writableEnded && !res.destroyed) {
            res.write(chunk);
        }
    };

    safeWrite(`id: ${Date.now()}\ndata: ${JSON.stringify({ type: 'connected', timestamp: new Date().toISOString() })}\n\n`);

    const unsubscribe = subscribeToJobEvents((event) => {
        safeWrite(`id: ${Date.now()}\ndata: ${JSON.stringify(event)}\n\n`);
    });

    const pingInterval = setInterval(() => {
        safeWrite(`: ping\n\n`);
    }, 15000);

    req.on('close', () => {
        clearInterval(pingInterval);
        unsubscribe();
    });
}

export async function listRecurringJobsHandler(_req: Request, res: Response) {
    try {
        const recurring = await listRecurringJobs();
        return res.status(200).json({ data: recurring });
    } catch (err) {
        console.error('Error fetching recurring jobs:', err);
        return res.status(500).json({ error: 'Internal server error' });
    }
}

export async function removeRecurringJobHandler(req: Request, res: Response) {
    try {
        const rawKey = req.params.key || (req.params as Record<string, string | string[]>)[0];
        const key = Array.isArray(rawKey) ? rawKey.join('/') : String(rawKey || '');
        if (!key) {
            return res.status(400).json({ error: 'Missing repeatable job key' });
        }
        const success = await removeRecurringJob(key);
        return res.status(200).json({ success });
    } catch (err) {
        console.error('Error removing recurring job:', err);
        return res.status(500).json({ error: 'Internal server error' });
    }
}

export async function getRateLimitsHandler(_req: Request, res: Response) {
    try {
        return res.status(200).json({ data: getRateLimits() });
    } catch (err) {
        console.error('Error fetching rate limits:', err);
        return res.status(500).json({ error: 'Internal server error' });
    }
}
