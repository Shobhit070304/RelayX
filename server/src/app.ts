import express from 'express';
import jobsRouter from './routes/jobs.routes';
import deadLetterRouter from './routes/dead-letter.routes';
import statsRouter from './routes/stats.routes';
import cors from 'cors';
import { env } from './config/env';
import { redisClient } from './config/redis';

const app = express();

app.use(cors({
    origin: env.CORS_ORIGIN,
    exposedHeaders: ['Idempotent-Replay'],
}));
app.use(express.json({ limit: '100kb' }));

app.use('/api', jobsRouter);
app.use('/api', deadLetterRouter);
app.use('/api', statsRouter);

app.get('/health', async (_req, res) => {
    try {
        await redisClient.ping();
        return res.json({ status: 'ok', engine: 'BullMQ + Redis', redis: 'connected' });
    } catch {
        return res.status(503).json({ status: 'degraded', engine: 'BullMQ + Redis', redis: 'disconnected' });
    }
});

export default app;
