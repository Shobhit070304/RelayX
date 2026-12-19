import { env, validateEnv } from './config/env';
import app from './app';
import { redisClient } from './config/redis';
import { closeDatabase, initDatabase } from './config/db';
import { queue } from './services/jobs.service';
import { closeEventSubscriber } from './services/events.service';
import { startWorker, stopWorker } from './worker';

let isShuttingDown = false;

async function bootstrap(): Promise<void> {
    validateEnv();
    await initDatabase();

    const server = app.listen(env.PORT, () => {
        console.log(`[api] RelayX API server running on http://localhost:${env.PORT}`);
        console.log(`[api] Dual-Layer Engine: BullMQ (Processing) + PostgreSQL (Audit/Tracking)`);

        if (env.START_WORKER) {
            startWorker();
            console.log('[api] Embedded BullMQ Worker started inside API process');
        }
    });

    const shutdown = async (signal: string) => {
        if (isShuttingDown) return;
        isShuttingDown = true;

        console.log(`[api] ${signal} received — shutting down gracefully`);

        const forceTimer = setTimeout(() => {
            console.error('[api] Forced shutdown after timeout');
            process.exit(1);
        }, 10_000);
        forceTimer.unref();

        server.close(async () => {
            console.log('[api] HTTP server closed');
            try {
                await stopWorker();
                await queue.close();
                await closeEventSubscriber();
                await redisClient.quit();
                await closeDatabase();
                console.log('[api] Connections closed cleanly — exiting');
            } catch (err) {
                console.error('[api] Error during disconnect:', err);
            }
            process.exit(0);
        });
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
}

bootstrap().catch((err) => {
    console.error('[api] Fatal startup error:', err);
    process.exit(1);
});
