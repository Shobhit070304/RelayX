import { redisClient } from '../config/redis';

export interface RateLimitConfig {
    max: number;
    windowSeconds: number;
    description: string;
}

/**
 * Per-job-type rate limit configurations
 * Protects downstream third-party APIs (e.g. SMTP/SendGrid, image processors) from rate-limit throttling (HTTP 429)
 */
export const JOB_RATE_LIMITS: Record<string, RateLimitConfig> = {
    send_email: {
        max: 5,
        windowSeconds: 1,
        description: '5 requests/sec — Prevents 3rd-party SMTP / SendGrid 429 quota exhaustion',
    },
    resize_image: {
        max: 10,
        windowSeconds: 1,
        description: '10 requests/sec — Prevents worker CPU saturation during parallel image resizing',
    },
};

/**
 * Sliding window token-bucket rate limiter implemented over Redis atomic primitives.
 * Checks and increments the execution counter for the specified job type.
 */
export async function consumeRateLimitToken(jobType: string): Promise<{
    allowed: boolean;
    current: number;
    limit: number;
    retryAfterMs: number;
}> {
    const config = JOB_RATE_LIMITS[jobType];
    if (!config) {
        return { allowed: true, current: 0, limit: Infinity, retryAfterMs: 0 };
    }

    const key = `relayx:ratelimit:${jobType}`;

    try {
        const current = await redisClient.incr(key);
        if (current === 1) {
            // First token consumed in this window: bind TTL
            await redisClient.expire(key, config.windowSeconds);
        }

        if (current > config.max) {
            const ttl = await redisClient.ttl(key);
            const retryAfterMs = Math.max(100, (ttl > 0 ? ttl : config.windowSeconds) * 1000);
            return {
                allowed: false,
                current,
                limit: config.max,
                retryAfterMs,
            };
        }

        return {
            allowed: true,
            current,
            limit: config.max,
            retryAfterMs: 0,
        };
    } catch (err) {
        console.warn('[rate-limiter] Redis counter unavailable, allowing task execution:', err);
        return { allowed: true, current: 0, limit: config.max, retryAfterMs: 0 };
    }
}

export function getRateLimits(): Record<string, RateLimitConfig> {
    return JOB_RATE_LIMITS;
}
