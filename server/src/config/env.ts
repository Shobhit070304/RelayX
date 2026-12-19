import dotenv from 'dotenv';
if (process.env.NODE_ENV !== 'test') {
    dotenv.config();
}

export const env = {
    NODE_ENV: process.env.NODE_ENV || 'development',
    PORT: Number(process.env.PORT) || 5000,
    DATABASE_URL: process.env.DATABASE_URL || '',
    DATABASE_SSL: process.env.DATABASE_SSL === 'true',
    DB_TLS_REJECT_UNAUTHORIZED: process.env.DB_TLS_REJECT_UNAUTHORIZED !== 'false',
    REDIS_HOST: process.env.REDIS_HOST || '127.0.0.1',
    REDIS_PORT: Number(process.env.REDIS_PORT) || 6379,
    REDIS_PASSWORD: process.env.REDIS_PASSWORD || undefined,
    REDIS_URL: process.env.REDIS_URL || undefined,
    REDIS_TLS_REJECT_UNAUTHORIZED: process.env.REDIS_TLS_REJECT_UNAUTHORIZED !== 'false',
    CORS_ORIGIN: process.env.CORS_ORIGIN || 'http://localhost:3000',
    API_KEY: (process.env.API_KEY || '').trim(),
    API_RATE_LIMIT_MAX: Number(process.env.API_RATE_LIMIT_MAX) || 120,
    API_RATE_LIMIT_WINDOW_MS: Number(process.env.API_RATE_LIMIT_WINDOW_MS) || 60_000,
    WORKER_CONCURRENCY: Number(process.env.WORKER_CONCURRENCY) || 5,
    JOB_TIMEOUT_MS: Number(process.env.JOB_TIMEOUT_MS) || 60_000,
    START_WORKER: process.env.START_WORKER === 'true' || process.env.RUN_WORKER_IN_API === 'true',
};

export function validateEnv(): void {
    if (isNaN(env.PORT) || env.PORT < 1 || env.PORT > 65535) {
        throw new Error(`Invalid PORT: ${process.env.PORT}`);
    }
    if (!env.REDIS_URL && (isNaN(env.REDIS_PORT) || env.REDIS_PORT < 1 || env.REDIS_PORT > 65535)) {
        throw new Error(`Invalid REDIS_PORT: ${process.env.REDIS_PORT}`);
    }
    if (isNaN(env.WORKER_CONCURRENCY) || env.WORKER_CONCURRENCY < 1) {
        throw new Error(`Invalid WORKER_CONCURRENCY: ${process.env.WORKER_CONCURRENCY}`);
    }
    if (isNaN(env.JOB_TIMEOUT_MS) || env.JOB_TIMEOUT_MS < 100) {
        throw new Error(`Invalid JOB_TIMEOUT_MS: ${process.env.JOB_TIMEOUT_MS}`);
    }
}
