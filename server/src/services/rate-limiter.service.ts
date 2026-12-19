import { redisClient } from '../config/redis';

export interface RateLimitConfig {
    max: number;
    windowSeconds: number;
    description: string;
}

/**
 * Per-job-type rate limit configurations.
 * Protects downstream third-party APIs and worker CPU from overload.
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
    send_webhook: {
        max: 10,
        windowSeconds: 1,
        description: '10 requests/sec — Protects webhook target endpoints from burst traffic',
    },
};

// Atomic fixed-window counter with guaranteed TTL via Redis Lua script (no INCR/EXPIRE race condition)
const RATE_LIMIT_LUA = `
local current = redis.call("INCR", KEYS[1])
local windowMs = tonumber(ARGV[1])
if current == 1 then
    redis.call("PEXPIRE", KEYS[1], windowMs)
end
local ttl = redis.call("PTTL", KEYS[1])
if ttl < 0 then
    redis.call("PEXPIRE", KEYS[1], windowMs)
    ttl = windowMs
end
return { current, ttl }
`;

export interface RateLimitResult {
    allowed: boolean;
    current: number;
    limit: number;
    retryAfterMs: number;
}

/**
 * Checks and increments the execution counter for the specified job type atomically in Redis.
 */
export async function consumeRateLimitToken(jobType: string): Promise<RateLimitResult> {
    const config = JOB_RATE_LIMITS[jobType];
    if (!config) {
        return { allowed: true, current: 0, limit: Infinity, retryAfterMs: 0 };
    }

    const key = `relayx:ratelimit:${jobType}`;
    const windowMs = config.windowSeconds * 1000;

    try {
        const result = (await redisClient.eval(RATE_LIMIT_LUA, 1, key, String(windowMs))) as [number, number];
        const current = Number(result[0]);
        const ttlMs = Number(result[1]);

        if (current > config.max) {
            return {
                allowed: false,
                current,
                limit: config.max,
                retryAfterMs: Math.max(100, ttlMs > 0 ? ttlMs : windowMs),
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
