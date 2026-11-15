import dotenv from 'dotenv';
dotenv.config();

import { env, validateEnv } from './config/env';
validateEnv();

import app from './app';
import { redisClient } from './config/redis';
import { pool, initDatabase } from './config/db';
import { queue } from './services/jobs.service';
import { closeEventSubscriber } from './services/events.service';

const PORT = env.PORT;

initDatabase().catch((err) => console.error('[postgres] Init error:', err));

const server = app.listen(PORT, () => {
    console.log(`[api] RelayX API server running on http://localhost:${PORT}`);
    console.log(`[api] Dual-Layer Engine: BullMQ (Processing) + PostgreSQL (Audit/Tracking)`);

    if (process.env.START_WORKER === 'true' || process.env.RUN_WORKER_IN_API === 'true') {
        import('./worker').then(() => {
            console.log('[api] Embedded BullMQ Worker started inside API process');
        }).catch((err) => {
            console.error('[api] Failed to start embedded worker:', err);
        });
    }
});

async function shutdown(signal: string): Promise<void> {
    console.log(`[api] ${signal} received — shutting down gracefully`);

    server.close(async () => {
        console.log('[api] HTTP server closed');
        try {
            await queue.close();
            await closeEventSubscriber();
            await redisClient.quit();
            await pool.end();
            console.log('[api] Connections closed cleanly — exiting');
        } catch (err) {
            console.error('[api] Error during disconnect:', err);
        }
        process.exit(0);
    });

    setTimeout(() => {
        console.error('[api] Forced shutdown after timeout');
        process.exit(1);
    }, 10_000);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
