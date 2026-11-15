import { queue } from './jobs.service';
import { pool } from '../config/db';

export interface JobCounts {
    pending: number;
    processing: number;
    completed: number;
    failed: number;
    dead_letter: number;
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
}

export async function getJobStats(): Promise<JobStats> {
    const [counts, completedJobs, failedJobs] = await Promise.all([
        queue.getJobCounts('waiting', 'active', 'completed', 'failed', 'delayed', 'prioritized'),
        queue.getCompleted(0, 50),
        queue.getFailed(0, 50),
    ]);

    const pending = (counts.waiting || 0) + (counts.delayed || 0) + (counts.prioritized || 0);
    const processing = counts.active || 0;
    const completed = counts.completed || 0;
    const failed = counts.failed || 0;
    const dead_letter = failed;
    const total = pending + processing + completed + failed;

    // 1. Query PostgreSQL for true, uncapped historical throughput across the entire ledger
    let completed_last_hour = 0;
    let completed_last_24h = 0;
    let failed_last_hour = 0;
    let failed_last_24h = 0;
    let avg_processing_time_seconds: number | null = null;
    let oldest_dead_lettered_at: string | null = null;
    let hasDbStats = false;

    try {
        const dbRes = await pool.query<{
            completed_last_hour: string;
            completed_last_24h: string;
            failed_last_hour: string;
            failed_last_24h: string;
            avg_processing_time: string | null;
            oldest_dead_lettered_at: string | null;
        }>(`
            SELECT
                COUNT(*) FILTER (WHERE status = 'completed' AND completed_at >= NOW() - INTERVAL '1 hour') AS completed_last_hour,
                COUNT(*) FILTER (WHERE status = 'completed' AND completed_at >= NOW() - INTERVAL '24 hours') AS completed_last_24h,
                COUNT(*) FILTER (WHERE status = 'dead_letter' AND dead_lettered_at >= NOW() - INTERVAL '1 hour') AS failed_last_hour,
                COUNT(*) FILTER (WHERE status = 'dead_letter' AND dead_lettered_at >= NOW() - INTERVAL '24 hours') AS failed_last_24h,
                AVG(EXTRACT(EPOCH FROM (completed_at - started_at))) FILTER (WHERE status = 'completed' AND completed_at IS NOT NULL AND started_at IS NOT NULL) AS avg_processing_time,
                MIN(dead_lettered_at) FILTER (WHERE status = 'dead_letter') AS oldest_dead_lettered_at
            FROM jobs
        `);

        if (dbRes.rows.length > 0) {
            const row = dbRes.rows[0];
            completed_last_hour = parseInt(row.completed_last_hour || '0', 10);
            completed_last_24h = parseInt(row.completed_last_24h || '0', 10);
            failed_last_hour = parseInt(row.failed_last_hour || '0', 10);
            failed_last_24h = parseInt(row.failed_last_24h || '0', 10);
            avg_processing_time_seconds = row.avg_processing_time ? parseFloat(parseFloat(row.avg_processing_time).toFixed(2)) : null;
            oldest_dead_lettered_at = row.oldest_dead_lettered_at ? new Date(row.oldest_dead_lettered_at).toISOString() : null;
            hasDbStats = true;
        }
    } catch {
        // Fallback to in-memory BullMQ calculation if DB is temporarily unreachable
    }

    // 2. In-memory fallback if PostgreSQL query did not run
    if (!hasDbStats) {
        const oneHourAgo = Date.now() - 60 * 60 * 1000;
        const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;

        completed_last_hour = completedJobs.filter((j) => j.finishedOn && j.finishedOn >= oneHourAgo).length;
        completed_last_24h = completedJobs.filter((j) => j.finishedOn && j.finishedOn >= oneDayAgo).length;
        failed_last_hour = failedJobs.filter((j) => j.finishedOn && j.finishedOn >= oneHourAgo).length;
        failed_last_24h = failedJobs.filter((j) => j.finishedOn && j.finishedOn >= oneDayAgo).length;

        const completedWithDuration = completedJobs.filter((j) => j.processedOn && j.finishedOn && j.finishedOn >= j.processedOn);
        if (completedWithDuration.length > 0) {
            const totalDurationMs = completedWithDuration.reduce((acc, j) => acc + (j.finishedOn! - j.processedOn!), 0);
            avg_processing_time_seconds = parseFloat((totalDurationMs / completedWithDuration.length / 1000).toFixed(2));
        }

        if (failedJobs.length > 0) {
            const timestamps = failedJobs.map((j) => j.finishedOn || j.timestamp).filter(Boolean);
            if (timestamps.length > 0) {
                oldest_dead_lettered_at = new Date(Math.min(...timestamps)).toISOString();
            }
        }
    }

    const totalTerminal = completed + failed;
    const success_rate_percent = totalTerminal > 0
        ? parseFloat(((completed / totalTerminal) * 100).toFixed(1))
        : null;

    return {
        counts: {
            pending,
            processing,
            completed,
            failed,
            dead_letter,
            total,
        },
        throughput: {
            completed_last_hour,
            completed_last_24h,
            failed_last_hour,
            failed_last_24h,
        },
        performance: {
            avg_processing_time_seconds,
            success_rate_percent,
        },
        dead_letter: {
            count: dead_letter,
            oldest_dead_lettered_at,
        },
    };
}
