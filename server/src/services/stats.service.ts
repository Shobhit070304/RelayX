import { queue } from './jobs.service';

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

    const oneHourAgo = Date.now() - 60 * 60 * 1000;
    const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;

    const completed_last_hour = completedJobs.filter((j) => j.finishedOn && j.finishedOn >= oneHourAgo).length;
    const completed_last_24h = completedJobs.filter((j) => j.finishedOn && j.finishedOn >= oneDayAgo).length;
    const failed_last_hour = failedJobs.filter((j) => j.finishedOn && j.finishedOn >= oneHourAgo).length;
    const failed_last_24h = failedJobs.filter((j) => j.finishedOn && j.finishedOn >= oneDayAgo).length;

    // Compute average duration across completed jobs
    let avg_processing_time_seconds: number | null = null;
    const completedWithDuration = completedJobs.filter((j) => j.processedOn && j.finishedOn && j.finishedOn >= j.processedOn);
    if (completedWithDuration.length > 0) {
        const totalDurationMs = completedWithDuration.reduce((acc, j) => acc + (j.finishedOn! - j.processedOn!), 0);
        avg_processing_time_seconds = parseFloat((totalDurationMs / completedWithDuration.length / 1000).toFixed(2));
    }

    const totalTerminal = completed + failed;
    const success_rate_percent = totalTerminal > 0
        ? parseFloat(((completed / totalTerminal) * 100).toFixed(1))
        : null;

    let oldest_dead_lettered_at: string | null = null;
    if (failedJobs.length > 0) {
        const timestamps = failedJobs.map((j) => j.finishedOn || j.timestamp).filter(Boolean);
        if (timestamps.length > 0) {
            oldest_dead_lettered_at = new Date(Math.min(...timestamps)).toISOString();
        }
    }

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
