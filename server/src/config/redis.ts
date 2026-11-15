import { ConnectionOptions } from 'bullmq';
import Redis from 'ioredis';
import { env } from './env';

const isTls = Boolean(env.REDIS_URL && env.REDIS_URL.startsWith('rediss://'));

export const redisConnectionOptions: ConnectionOptions = env.REDIS_URL
    ? {
        url: env.REDIS_URL,
        maxRetriesPerRequest: null,
        enableReadyCheck: false,
        tls: isTls ? { rejectUnauthorized: false } : undefined,
    }
    : {
        host: env.REDIS_HOST,
        port: env.REDIS_PORT,
        password: env.REDIS_PASSWORD,
        maxRetriesPerRequest: null,
        enableReadyCheck: false,
    };

// Shared standalone ioredis client for health checks / ping
export const redisClient = env.REDIS_URL
    ? new Redis(env.REDIS_URL, {
        maxRetriesPerRequest: null,
        enableReadyCheck: false,
        tls: isTls ? { rejectUnauthorized: false } : undefined,
    })
    : new Redis({
        host: env.REDIS_HOST,
        port: env.REDIS_PORT,
        password: env.REDIS_PASSWORD,
        maxRetriesPerRequest: null,
        enableReadyCheck: false,
    });

redisClient.on('error', (err) => {
    // Prevent unhandled error crashes if Redis is briefly reconnecting
    console.error('[redis] Connection error:', err.message);
});
