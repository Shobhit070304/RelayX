import { ConnectionOptions } from 'bullmq';
import Redis from 'ioredis';
import { env } from './env';

const isTls = Boolean(env.REDIS_URL && env.REDIS_URL.startsWith('rediss://'));
const tlsOptions = isTls ? { rejectUnauthorized: env.REDIS_TLS_REJECT_UNAUTHORIZED } : undefined;
const isTestEnv = env.NODE_ENV === 'test';
const testRetryStrategy = isTestEnv ? () => null : undefined;

export const redisConnectionOptions: ConnectionOptions = env.REDIS_URL
    ? {
        url: env.REDIS_URL,
        maxRetriesPerRequest: null,
        enableReadyCheck: false,
        lazyConnect: isTestEnv,
        retryStrategy: testRetryStrategy,
        tls: tlsOptions,
    }
    : {
        host: env.REDIS_HOST,
        port: env.REDIS_PORT,
        password: env.REDIS_PASSWORD,
        maxRetriesPerRequest: null,
        enableReadyCheck: false,
        lazyConnect: isTestEnv,
        retryStrategy: testRetryStrategy,
    };

// Shared standalone ioredis client for health checks, rate limiting, and Pub/Sub publish
export const redisClient = env.REDIS_URL
    ? new Redis(env.REDIS_URL, {
        maxRetriesPerRequest: null,
        enableReadyCheck: false,
        lazyConnect: isTestEnv,
        retryStrategy: testRetryStrategy,
        tls: tlsOptions,
    })
    : new Redis({
        host: env.REDIS_HOST,
        port: env.REDIS_PORT,
        password: env.REDIS_PASSWORD,
        maxRetriesPerRequest: null,
        enableReadyCheck: false,
        lazyConnect: isTestEnv,
        retryStrategy: testRetryStrategy,
    });

redisClient.on('error', (err) => {
    if (!isTestEnv) {
        console.error('[redis] Connection error:', err.message);
    }
});
