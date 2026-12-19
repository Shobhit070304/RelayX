import crypto from 'crypto';
import { Request, Response, NextFunction } from 'express';
import { env } from '../config/env';

function constantTimeMatch(a: string, b: string): boolean {
    const bufA = Buffer.from(a);
    const bufB = Buffer.from(b);
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Optional API key authentication middleware.
 * When API_KEY is unset, requests pass through for frictionless local development.
 * When API_KEY is configured, callers must provide x-api-key or Authorization: Bearer <key>
 * (or ?api_key= on the SSE stream endpoint, where EventSource cannot send custom headers).
 */
export function apiKeyAuth(req: Request, res: Response, next: NextFunction) {
    if (!env.API_KEY) {
        return next();
    }

    const headerKey = req.header('x-api-key');
    const authHeader = req.header('authorization');
    const bearerKey = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined;
    const isStreamEndpoint = req.path === '/jobs/stream' && req.method === 'GET';
    const queryKey = isStreamEndpoint && typeof req.query.api_key === 'string' ? req.query.api_key : undefined;

    const provided = headerKey || bearerKey || queryKey || '';
    if (!provided || !constantTimeMatch(provided, env.API_KEY)) {
        return res.status(401).json({ error: 'Unauthorized: missing or invalid API key' });
    }

    return next();
}
