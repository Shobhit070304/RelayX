import './setup';
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { AddressInfo } from 'node:net';
import { getHandler, validatePayload } from '../src/workers/handlers';
import { executeWithTimeout } from '../src/worker';
import { Job } from '../src/models/job.types';

function makeJob(type: string, payload: Record<string, unknown>): Job {
    const now = new Date();
    return {
        id: 'test-job-123',
        type,
        payload,
        status: 'processing',
        attempts: 1,
        max_attempts: 3,
        available_at: now,
        created_at: now,
        updated_at: now,
    };
}

test('validatePayload enforces required fields and URL rules', () => {
    assert.ok(validatePayload('send_email', {}));
    assert.ok(validatePayload('send_email', { to: '   ' }));
    assert.equal(validatePayload('send_email', { to: 'user@example.com' }), null);

    assert.ok(validatePayload('resize_image', { url: 123 }));
    assert.equal(validatePayload('resize_image', { url: 'https://example.com/a.png' }), null);

    assert.ok(validatePayload('send_webhook', { url: 'ftp://example.com/hook' }));
    assert.ok(validatePayload('send_webhook', { url: 'http://169.254.169.254/latest/meta-data' }));
    assert.ok(validatePayload('send_webhook', { url: 'https://example.com/hook', method: 'DELETE' }));
    assert.equal(validatePayload('send_webhook', { url: 'https://example.com/hook', method: 'POST' }), null);
});

test('send_webhook delivers real HTTP request and throws on 500 response', async () => {
    let receivedHeaders: http.IncomingHttpHeaders = {};
    let receivedBody = '';
    let statusCodeToSend = 200;

    const server = http.createServer((req, res) => {
        receivedHeaders = req.headers;
        let body = '';
        req.on('data', (chunk) => { body += chunk; });
        req.on('end', () => {
            receivedBody = body;
            res.writeHead(statusCodeToSend, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: statusCodeToSend < 400 }));
        });
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const { port } = server.address() as AddressInfo;
    const handler = getHandler('send_webhook')!;

    try {
        await handler(makeJob('send_webhook', {
            url: `http://127.0.0.1:${port}/webhook`,
            body: { orderId: 42 },
        }));

        assert.equal(receivedHeaders['x-relayx-job-id'], 'test-job-123');
        assert.deepEqual(JSON.parse(receivedBody), { orderId: 42 });

        statusCodeToSend = 502;
        await assert.rejects(
            () => handler(makeJob('send_webhook', { url: `http://127.0.0.1:${port}/webhook` })),
            /Webhook returned HTTP 502/
        );
    } finally {
        await new Promise<void>((resolve) => server.close(() => resolve()));
    }
});

test('executeWithTimeout aborts slow webhook via AbortSignal', async () => {
    const server = http.createServer((_req, _res) => {
        // Intentionally never respond so timeout must abort the request
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const { port } = server.address() as AddressInfo;
    const handler = getHandler('send_webhook')!;

    try {
        await assert.rejects(
            () => executeWithTimeout(
                (signal) => handler(makeJob('send_webhook', { url: `http://127.0.0.1:${port}/hang` }), signal),
                120,
                'timeout-job'
            ),
            /timed out after 120ms/
        );
    } finally {
        server.closeAllConnections?.();
        await new Promise<void>((resolve) => server.close(() => resolve()));
    }
});
