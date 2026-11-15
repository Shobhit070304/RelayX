import { Pool } from 'pg';
import { env } from './env';

const isNeon = env.DATABASE_URL.includes('neon.tech');
const isRender = env.DATABASE_URL.includes('render.com');
const requiresSsl =
    env.DATABASE_SSL ||
    isNeon ||
    isRender ||
    env.DATABASE_URL.includes('sslmode=require');

export const pool = new Pool(
    env.DATABASE_URL
        ? {
            connectionString: env.DATABASE_URL,
            ssl: requiresSsl ? { rejectUnauthorized: false } : false,
            max: 15,
            idleTimeoutMillis: 30000,
            connectionTimeoutMillis: 5000,
        }
        : undefined
);

pool.on('error', (err) => {
    console.error('[postgres] Unexpected client error:', err.message);
});

export async function initDatabase(): Promise<void> {
    if (!env.DATABASE_URL) {
        console.warn('[postgres] No DATABASE_URL configured in .env. Running in BullMQ in-memory mode.');
        return;
    }

    try {
        const client = await pool.connect();
        try {
            await client.query(`
                CREATE TABLE IF NOT EXISTS jobs (
                    id VARCHAR(128) PRIMARY KEY,
                    type VARCHAR(64) NOT NULL,
                    queue VARCHAR(64) NOT NULL DEFAULT 'default',
                    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
                    status VARCHAR(32) NOT NULL DEFAULT 'pending',
                    attempts INTEGER NOT NULL DEFAULT 0,
                    max_attempts INTEGER NOT NULL DEFAULT 3,
                    priority INTEGER NOT NULL DEFAULT 0,
                    delay_seconds INTEGER DEFAULT NULL,
                    available_at TIMESTAMPTZ DEFAULT NOW(),
                    started_at TIMESTAMPTZ DEFAULT NULL,
                    completed_at TIMESTAMPTZ DEFAULT NULL,
                    dead_lettered_at TIMESTAMPTZ DEFAULT NULL,
                    last_error TEXT DEFAULT NULL,
                    idempotency_key VARCHAR(128) UNIQUE DEFAULT NULL,
                    cron_expression VARCHAR(64) DEFAULT NULL,
                    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
                );

                ALTER TABLE jobs ADD COLUMN IF NOT EXISTS cron_expression VARCHAR(64) DEFAULT NULL;
                ALTER TABLE jobs ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ DEFAULT NULL;
                ALTER TABLE jobs ADD COLUMN IF NOT EXISTS dead_lettered_at TIMESTAMPTZ DEFAULT NULL;
                ALTER TABLE jobs ADD COLUMN IF NOT EXISTS idempotency_key VARCHAR(128) DEFAULT NULL;

                CREATE INDEX IF NOT EXISTS idx_jobs_status_created ON jobs(status, created_at DESC);
                CREATE INDEX IF NOT EXISTS idx_jobs_queue ON jobs(queue);
                CREATE INDEX IF NOT EXISTS idx_jobs_idempotency ON jobs(idempotency_key);
                CREATE INDEX IF NOT EXISTS idx_jobs_completed_at ON jobs(completed_at DESC);
                CREATE INDEX IF NOT EXISTS idx_jobs_dead_lettered_at ON jobs(dead_lettered_at DESC);
            `);
            console.log('[postgres] Database schema initialized successfully.');
        } finally {
            client.release();
        }
    } catch (err: unknown) {
        const errorMsg = err instanceof Error ? err.message : String(err);
        console.warn(`[postgres] Warning: Could not connect to PostgreSQL: ${errorMsg}. BullMQ will process in memory.`);
    }
}
