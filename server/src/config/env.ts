import dotenv from 'dotenv';
dotenv.config();

export const env = {
    NODE_ENV: process.env.NODE_ENV || 'development',
    PORT: Number(process.env.PORT) || 5000,
    DATABASE_URL: process.env.DATABASE_URL || '',
    DATABASE_SSL: process.env.DATABASE_SSL === 'true',
    REDIS_HOST: process.env.REDIS_HOST || '127.0.0.1',
    REDIS_PORT: Number(process.env.REDIS_PORT) || 6379,
    REDIS_PASSWORD: process.env.REDIS_PASSWORD || undefined,
    REDIS_URL: process.env.REDIS_URL || undefined,
    CORS_ORIGIN: process.env.CORS_ORIGIN || 'http://localhost:3000',
    WORKER_CONCURRENCY: Number(process.env.WORKER_CONCURRENCY) || 5,
    JOB_TIMEOUT_MS: Number(process.env.JOB_TIMEOUT_MS) || 60000,
    START_WORKER: process.env.START_WORKER === 'true',
};

export function validateEnv() {
    if (isNaN(env.PORT) || env.PORT < 1 || env.PORT > 65535) {
        throw new Error(`Invalid PORT: ${process.env.PORT}`);
    }
    if (!env.REDIS_URL && (isNaN(env.REDIS_PORT) || env.REDIS_PORT < 1 || env.REDIS_PORT > 65535)) {
        throw new Error(`Invalid REDIS_PORT: ${process.env.REDIS_PORT}`);
    }
}
