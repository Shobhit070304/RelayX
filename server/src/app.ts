import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import jobsRouter from './routes/jobs.routes';
import deadLetterRouter from './routes/dead-letter.routes';
import statsRouter from './routes/stats.routes';
import { env } from './config/env';
import { redisClient } from './config/redis';
import { isDatabaseConfigured, queryDb } from './config/db';
import { apiKeyAuth } from './middleware/auth';
import { apiRateLimiter } from './middleware/rate-limit';

const app = express();

app.use(cors({
    origin: env.CORS_ORIGIN,
    exposedHeaders: ['Idempotent-Replay'],
}));
app.use(express.json({ limit: '100kb' }));

app.get('/health', async (_req, res) => {
    let redisStatus: 'connected' | 'disconnected' = 'disconnected';
    let postgresStatus: 'connected' | 'disconnected' | 'not_configured' = isDatabaseConfigured
        ? 'disconnected'
        : 'not_configured';

    try {
        await redisClient.ping();
        redisStatus = 'connected';
    } catch {
        redisStatus = 'disconnected';
    }

    if (isDatabaseConfigured) {
        try {
            await queryDb('SELECT 1');
            postgresStatus = 'connected';
        } catch {
            postgresStatus = 'disconnected';
        }
    }

    const healthy = redisStatus === 'connected' && (!isDatabaseConfigured || postgresStatus === 'connected');

    return res.status(healthy ? 200 : 503).json({
        status: healthy ? 'ok' : 'degraded',
        engine: 'BullMQ + Redis',
        redis: redisStatus,
        postgres: postgresStatus,
        auth_enabled: Boolean(env.API_KEY),
    });
});

app.use('/api', apiRateLimiter, apiKeyAuth, jobsRouter);
app.use('/api', apiRateLimiter, apiKeyAuth, deadLetterRouter);
app.use('/api', apiRateLimiter, apiKeyAuth, statsRouter);

app.use((_req, res) => {
    res.status(404).json({ error: 'Endpoint not found' });
});

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('[api] Unhandled request error:', err);
    res.status(500).json({ error: 'Internal server error' });
});

export default app;
