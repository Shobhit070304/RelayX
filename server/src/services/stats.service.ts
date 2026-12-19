import { queue } from './jobs.service';
import { isDatabaseConfigured, queryDb } from '../config/db';
import { redisClient } from '../config/redis';
import { env } from '../config/env';

export interface JobCounts {
    pending: number;
    processing: number;
    completed: number;
    failed: number;
    dead_letter: number;
    total: number;
}

export interface TimelineBucket {
    label: string;
    hour_iso: string;
    completed: number;
    failed: number;
    total: number;
}

export interface JobStats {
    counts: JobCounts;
    throughput: {
        completed_last_hour: number;
        completed_last_24h: number;
        failed_last_hour: number;
        failed_last_24h: number;
    };
    performance: {
        avg_processing_time_seconds: number | null;
        success_rate_percent: number | null;
    };
    dead_letter: {
        count: number;
        oldest_dead_lettered_at: string | null;
    };
    timeline: TimelineBucket[];
    workers: {
        active_workers: number;
        concurrency: number;
    };
}

async function countActiveWorkers(): Promise<number> {
    try {
        let cursor = '0';
        const keys = new Set<string>();
        do {
            const [nextCursor, batch] = await redisClient.scan(cursor, 'MATCH', 'relayx:worker:*', 'COUNT', 100);
            cursor = nextCursor;
            for (const k of batch) keys.add(k);
        } while (cursor !== '0');
        return keys.size;
    } catch {
        return 0;
    }
}

function buildEmptyTimeline(): TimelineBucket[] {
    const now = new Date();
    now.setMinutes(0, 0, 0);
    const buckets: TimelineBucket[] = [];
    for (let i = 7; i >= 0; i--) {
        const dt = new Date(now.getTime() - i * 3600_000);
        const label = i === 0 ? 'Now' : `-${i}h`;
        buckets.push({
            label,
            hour_iso: dt.toISOString(),
            completed: 0,
            failed: 0,
            total: 0,
        });
    }
    return buckets;
}

export async function getJobStats(): Promise<JobStats> {
    const activeWorkersPromise = countActiveWorkers();

    // Primary: Query PostgreSQL as the single source of truth so counts, throughput, and timeline never contradict.
    if (isDatabaseConfigured) {
        try {
            const [aggRes, timelineRes, activeWorkers] = await Promise.all([
                queryDb<{
                    pending: string;
                    processing: string;
                    completed: string;
                    dead_letter: string;
                    total: string;
                    completed_last_hour: string;
                    completed_last_24h: string;
                    failed_last_hour: string;
                    failed_last_24h: string;
                    avg_processing_time: string | null;
                    oldest_dead_lettered_at: string | null;
                }>(`
                    SELECT
                        COUNT(*) FILTER (WHERE status = 'pending') AS pending,
                        COUNT(*) FILTER (WHERE status = 'processing') AS processing,
                        COUNT(*) FILTER (WHERE status = 'completed') AS completed,
                        COUNT(*) FILTER (WHERE status = 'dead_letter') AS dead_letter,
                        COUNT(*) AS total,
                        COUNT(*) FILTER (WHERE status = 'completed' AND completed_at >= NOW() - INTERVAL '1 hour') AS completed_last_hour,
                        COUNT(*) FILTER (WHERE status = 'completed' AND completed_at >= NOW() - INTERVAL '24 hours') AS completed_last_24h,
                        COUNT(*) FILTER (WHERE status = 'dead_letter' AND dead_lettered_at >= NOW() - INTERVAL '1 hour') AS failed_last_hour,
                        COUNT(*) FILTER (WHERE status = 'dead_letter' AND dead_lettered_at >= NOW() - INTERVAL '24 hours') AS failed_last_24h,
                        AVG(EXTRACT(EPOCH FROM (completed_at - started_at))) FILTER (WHERE status = 'completed' AND completed_at IS NOT NULL AND started_at IS NOT NULL) AS avg_processing_time,
                        MIN(dead_lettered_at) FILTER (WHERE status = 'dead_letter') AS oldest_dead_lettered_at
                    FROM jobs
                `),
                queryDb<{
                    bucket: string;
                    completed: string;
                    failed: string;
                    total: string;
                }>(`
                    WITH hours AS (
                        SELECT generate_series(
                            date_trunc('hour', NOW()) - INTERVAL '7 hours',
                            date_trunc('hour', NOW()),
                            INTERVAL '1 hour'
                        ) AS bucket
                    )
                    SELECT
                        h.bucket,
                        COUNT(j.id) FILTER (WHERE j.status = 'completed') AS completed,
                        COUNT(j.id) FILTER (WHERE j.status = 'dead_letter') AS failed,
                        COUNT(j.id) AS total
                    FROM hours h
                    LEFT JOIN jobs j
                        ON j.created_at >= h.bucket
                        AND j.created_at < h.bucket + INTERVAL '1 hour'
                    GROUP BY h.bucket
                    ORDER BY h.bucket ASC
                `),
                activeWorkersPromise,
            ]);

            const row = aggRes.rows[0];
            const pending = parseInt(row?.pending || '0', 10);
            const processing = parseInt(row?.processing || '0', 10);
            const completed = parseInt(row?.completed || '0', 10);
            const dead_letter = parseInt(row?.dead_letter || '0', 10);
            const total = parseInt(row?.total || '0', 10);
            const totalTerminal = completed + dead_letter;

            const timeline: TimelineBucket[] = timelineRes.rows.map((r, idx, arr) => {
                const offsetHours = arr.length - 1 - idx;
                return {
                    label: offsetHours === 0 ? 'Now' : `-${offsetHours}h`,
                    hour_iso: new Date(r.bucket).toISOString(),
                    completed: parseInt(r.completed || '0', 10),
                    failed: parseInt(r.failed || '0', 10),
                    total: parseInt(r.total || '0', 10),
                };
            });

            return {
                counts: {
                    pending,
                    processing,
                    completed,
                    failed: dead_letter,
                    dead_letter,
                    total,
                },
                throughput: {
                    completed_last_hour: parseInt(row?.completed_last_hour || '0', 10),
                    completed_last_24h: parseInt(row?.completed_last_24h || '0', 10),
                    failed_last_hour: parseInt(row?.failed_last_hour || '0', 10),
                    failed_last_24h: parseInt(row?.failed_last_24h || '0', 10),
                },
                performance: {
                    avg_processing_time_seconds: row?.avg_processing_time
                        ? parseFloat(parseFloat(row.avg_processing_time).toFixed(2))
                        : null,
                    success_rate_percent: totalTerminal > 0
                        ? parseFloat(((completed / totalTerminal) * 100).toFixed(1))
                        : null,
                },
                dead_letter: {
                    count: dead_letter,
                    oldest_dead_lettered_at: row?.oldest_dead_lettered_at
                        ? new Date(row.oldest_dead_lettered_at).toISOString()
                        : null,
                },
                timeline: timeline.length > 0 ? timeline : buildEmptyTimeline(),
                workers: {
                    active_workers: activeWorkers,
                    concurrency: env.WORKER_CONCURRENCY,
                },
            };
        } catch (err) {
            console.warn('[stats] PostgreSQL query failed, falling back to BullMQ stats:', err instanceof Error ? err.message : String(err));
        }
    }

    // Fallback: BullMQ / Redis only when PostgreSQL is unavailable
    const [counts, completedJobs, failedJobs, activeWorkers] = await Promise.all([
        queue.getJobCounts('waiting', 'active', 'completed', 'failed', 'delayed', 'prioritized'),
        queue.getCompleted(0, 100),
        queue.getFailed(0, 100),
        activeWorkersPromise,
    ]);

    const pending = (counts.waiting || 0) + (counts.delayed || 0) + (counts.prioritized || 0);
    const processing = counts.active || 0;
    const completed = counts.completed || 0;
    const failed = counts.failed || 0;
    const dead_letter = failed;
    const total = pending + processing + completed + failed;

    const oneHourAgo = Date.now() - 60 * 60 * 1000;
    const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;

    const completed_last_hour = completedJobs.filter((j) => j.finishedOn && j.finishedOn >= oneHourAgo).length;
    const completed_last_24h = completedJobs.filter((j) => j.finishedOn && j.finishedOn >= oneDayAgo).length;
    const failed_last_hour = failedJobs.filter((j) => j.finishedOn && j.finishedOn >= oneHourAgo).length;
    const failed_last_24h = failedJobs.filter((j) => j.finishedOn && j.finishedOn >= oneDayAgo).length;

    let avg_processing_time_seconds: number | null = null;
    const completedWithDuration = completedJobs.filter((j) => j.processedOn && j.finishedOn && j.finishedOn >= j.processedOn);
    if (completedWithDuration.length > 0) {
        const totalDurationMs = completedWithDuration.reduce((acc, j) => acc + (j.finishedOn! - j.processedOn!), 0);
        avg_processing_time_seconds = parseFloat((totalDurationMs / completedWithDuration.length / 1000).toFixed(2));
    }

    let oldest_dead_lettered_at: string | null = null;
    if (failedJobs.length > 0) {
        const timestamps = failedJobs.map((j) => j.finishedOn || j.timestamp).filter(Boolean);
        if (timestamps.length > 0) {
            oldest_dead_lettered_at = new Date(Math.min(...timestamps)).toISOString();
        }
    }

    // Build real timeline buckets from available in-memory jobs
    const timeline = buildEmptyTimeline();
    const bucketStarts = timeline.map((b) => new Date(b.hour_iso).getTime());
    for (const j of completedJobs) {
        const ts = j.timestamp;
        for (let i = 0; i < bucketStarts.length; i++) {
            if (ts >= bucketStarts[i] && ts < bucketStarts[i] + 3600_000) {
                timeline[i].completed += 1;
                timeline[i].total += 1;
                break;
            }
        }
    }
    for (const j of failedJobs) {
        const ts = j.timestamp;
        for (let i = 0; i < bucketStarts.length; i++) {
            if (ts >= bucketStarts[i] && ts < bucketStarts[i] + 3600_000) {
                timeline[i].failed += 1;
                timeline[i].total += 1;
                break;
            }
        }
    }

    const totalTerminal = completed + failed;
    const success_rate_percent = totalTerminal > 0
        ? parseFloat(((completed / totalTerminal) * 100).toFixed(1))
        : null;

    return {
        counts: { pending, processing, completed, failed, dead_letter, total },
        throughput: { completed_last_hour, completed_last_24h, failed_last_hour, failed_last_24h },
        performance: { avg_processing_time_seconds, success_rate_percent },
        dead_letter: { count: dead_letter, oldest_dead_lettered_at },
        timeline,
        workers: {
            active_workers: activeWorkers,
            concurrency: env.WORKER_CONCURRENCY,
        },
    };
}
