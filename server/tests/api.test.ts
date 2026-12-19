import './setup';
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { AddressInfo } from 'node:net';

import app from '../src/app';
import { env } from '../src/config/env';
import { redisClient } from '../src/config/redis';
import { queue } from '../src/services/jobs.service';
import { resetApiRateLimiterForTests } from '../src/middleware/rate-limit';

after(async () => {
    await queue.close().catch(() => {});
    redisClient.disconnect();
});

async function withTestServer(fn: (baseUrl: string) => Promise<void>): Promise<void> {
    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const { port } = server.address() as AddressInfo;
    try {
        await fn(`http://127.0.0.1:${port}`);
    } finally {
        await new Promise<void>((resolve) => server.close(() => resolve()));
    }
}

test('GET /health reports Redis and Postgres status', async (t) => {
    t.mock.method(redisClient, 'ping', async () => 'PONG');

    await withTestServer(async (baseUrl) => {
        const res = await fetch(`${baseUrl}/health`);
        assert.equal(res.status, 200);
        const body = (await res.json()) as Record<string, unknown>;
        assert.equal(body.status, 'ok');
        assert.equal(body.redis, 'connected');
        assert.equal(body.postgres, 'not_configured');
    });
});

test('POST /api/jobs validates inputs and returns 400 with clear errors', async () => {
    resetApiRateLimiterForTests();

    await withTestServer(async (baseUrl) => {
        const cases: Array<{ body: Record<string, unknown>; match: RegExp }> = [
            { body: {}, match: /"type" is required/ },
            { body: { type: 'unknown_job' }, match: /not registered/ },
            { body: { type: 'send_email', payload: {} }, match: /payload\.to is required/ },
            { body: { type: 'send_email', payload: { to: 'a@b.com' }, max_attempts: 99 }, match: /cannot exceed 25/ },
            { body: { type: 'send_email', payload: { to: 'a@b.com' }, delay_seconds: 5, run_at: new Date(Date.now() + 60000).toISOString() }, match: /not both/ },
            { body: { type: 'send_email', payload: { to: 'a@b.com' }, cron: 'invalid cron' }, match: /exactly 5 fields/ },
            { body: { type: 'send_webhook', payload: { url: 'ftp://bad' } }, match: /http:\/\/ or https:\/\// },
        ];

        for (const c of cases) {
            const res = await fetch(`${baseUrl}/api/jobs`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(c.body),
            });
            assert.equal(res.status, 400);
            const json = (await res.json()) as { error: string };
            assert.match(json.error, c.match);
        }
    });
});

test('API key middleware protects /api endpoints when API_KEY is configured', async () => {
    resetApiRateLimiterForTests();
    const prevKey = env.API_KEY;
    env.API_KEY = 'secret-test-key';

    try {
        await withTestServer(async (baseUrl) => {
            const unauth = await fetch(`${baseUrl}/api/rate-limits`);
            assert.equal(unauth.status, 401);

            const wrong = await fetch(`${baseUrl}/api/rate-limits`, {
                headers: { 'x-api-key': 'wrong' },
            });
            assert.equal(wrong.status, 401);

            const okHeader = await fetch(`${baseUrl}/api/rate-limits`, {
                headers: { 'x-api-key': 'secret-test-key' },
            });
            assert.equal(okHeader.status, 200);

            const okBearer = await fetch(`${baseUrl}/api/rate-limits`, {
                headers: { Authorization: 'Bearer secret-test-key' },
            });
            assert.equal(okBearer.status, 200);
        });
    } finally {
        env.API_KEY = prevKey;
    }
});

test('API rate limiter returns 429 when request limit is exceeded', async () => {
    resetApiRateLimiterForTests();
    const prevMax = env.API_RATE_LIMIT_MAX;
    env.API_RATE_LIMIT_MAX = 2;

    try {
        await withTestServer(async (baseUrl) => {
            const r1 = await fetch(`${baseUrl}/api/rate-limits`);
            const r2 = await fetch(`${baseUrl}/api/rate-limits`);
            const r3 = await fetch(`${baseUrl}/api/rate-limits`);

            assert.equal(r1.status, 200);
            assert.equal(r2.status, 200);
            assert.equal(r3.status, 429);
            assert.ok(r3.headers.get('retry-after'));
        });
    } finally {
        env.API_RATE_LIMIT_MAX = prevMax;
        resetApiRateLimiterForTests();
    }
});
