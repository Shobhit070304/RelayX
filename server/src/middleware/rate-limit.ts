import { Request, Response, NextFunction } from 'express';
import { env } from '../config/env';

interface WindowEntry {
    count: number;
    resetAt: number;
}

const ipBuckets = new Map<string, WindowEntry>();

// Periodically prune expired IP buckets so memory stays bounded
const cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [ip, entry] of ipBuckets.entries()) {
        if (entry.resetAt <= now) {
            ipBuckets.delete(ip);
        }
    }
}, 60_000);
cleanupTimer.unref();

/**
 * Lightweight fixed-window HTTP rate limiter to protect API endpoints from request floods.
 */
export function apiRateLimiter(req: Request, res: Response, next: NextFunction) {
    // Allow SSE reconnects or skip during unit tests if disabled
    if (req.path === '/jobs/stream') {
        return next();
    }

    const maxRequests = env.API_RATE_LIMIT_MAX;
    const windowMs = env.API_RATE_LIMIT_WINDOW_MS;
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();

    let entry = ipBuckets.get(clientIp);
    if (!entry || entry.resetAt <= now) {
        entry = { count: 0, resetAt: now + windowMs };
        ipBuckets.set(clientIp, entry);
    }

    entry.count += 1;

    const remaining = Math.max(0, maxRequests - entry.count);
    res.setHeader('X-RateLimit-Limit', String(maxRequests));
    res.setHeader('X-RateLimit-Remaining', String(remaining));
    res.setHeader('X-RateLimit-Reset', String(Math.ceil(entry.resetAt / 1000)));

    if (entry.count > maxRequests) {
        const retryAfterSeconds = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
        res.setHeader('Retry-After', String(retryAfterSeconds));
        return res.status(429).json({
            error: `Too many requests. Limit is ${maxRequests} requests per ${Math.round(windowMs / 1000)}s.`,
        });
    }

    return next();
}

export function resetApiRateLimiterForTests(): void {
    ipBuckets.clear();
}
