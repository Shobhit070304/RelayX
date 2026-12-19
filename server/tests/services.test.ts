import './setup';
import test, { after } from 'node:test';
import assert from 'node:assert/strict';

import { redisClient } from '../src/config/redis';
import { consumeRateLimitToken } from '../src/services/rate-limiter.service';
import {
    queue,
    createJob,
    retryDeadLetterJob,
    discardDeadLetterJob,
} from '../src/services/jobs.service';

after(async () => {
    await queue.close().catch(() => {});
    redisClient.disconnect();
});

test('consumeRateLimitToken uses atomic Lua eval and throttles above limit', async (t) => {
    let calls = 0;
    t.mock.method(redisClient, 'eval', async () => {
        calls += 1;
        return calls <= 5 ? [calls, 900] : [calls, 650];
    });

    for (let i = 1; i <= 5; i++) {
        const res = await consumeRateLimitToken('send_email');
        assert.equal(res.allowed, true);
        assert.equal(res.current, i);
    }

    const blocked = await consumeRateLimitToken('send_email');
    assert.equal(blocked.allowed, false);
    assert.equal(blocked.retryAfterMs, 650);
});

test('createJob returns idempotent replay when Redis SETNX lock already exists', async (t) => {
    const existingBullJob = {
        id: 'order-123',
        name: 'send_email',
        data: { to: 'user@example.com' },
        attemptsMade: 0,
        opts: { attempts: 3, priority: 10, jobId: 'order-123' },
        timestamp: Date.now(),
        getState: async () => 'waiting',
    };

    t.mock.method(redisClient, 'set', async () => null);
    t.mock.method(redisClient, 'get', async () => 'order-123');
    t.mock.method(queue, 'getJob', async () => existingBullJob as never);

    const result = await createJob({
        type: 'send_email',
        payload: { to: 'user@example.com' },
        idempotency_key: 'order-123',
    });

    assert.equal(result.isDuplicate, true);
    assert.equal(result.job.id, 'order-123');
    assert.equal(result.job.status, 'pending');
});

test('createJob cleans up Redis lock when BullMQ enqueue fails', async (t) => {
    let deletedKey = '';
    t.mock.method(redisClient, 'set', async () => 'OK');
    t.mock.method(redisClient, 'del', async (key: string) => {
        deletedKey = key;
        return 1;
    });
    t.mock.method(queue, 'add', async () => {
        throw new Error('Redis OOM');
    });

    await assert.rejects(
        () => createJob({
            type: 'send_email',
            payload: { to: 'user@example.com' },
            idempotency_key: 'fail-key-1',
        }),
        /Redis OOM/
    );

    assert.equal(deletedKey, 'relayx:idempotency:fail-key-1');
});

test('retryDeadLetterJob and discardDeadLetterJob reject jobs not in dead_letter/failed state', async (t) => {
    const completedJob = {
        id: 'job-done',
        getState: async () => 'completed',
        retry: async () => { throw new Error('should not retry completed job'); },
        remove: async () => { throw new Error('should not remove completed job'); },
    };

    t.mock.method(queue, 'getJob', async () => completedJob as never);

    const retryResult = await retryDeadLetterJob('job-done');
    assert.equal(retryResult, null);

    const discardResult = await discardDeadLetterJob('job-done');
    assert.equal(discardResult, false);
});
