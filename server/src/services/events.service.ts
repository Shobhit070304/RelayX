import { EventEmitter } from 'events';
import { redisClient } from '../config/redis';
import Redis from 'ioredis';

export interface JobStreamEvent {
    type: 'connected' | 'job:created' | 'job:processing' | 'job:completed' | 'job:failed' | 'job:dead_letter' | 'job:retried' | 'job:discarded';
    jobId?: string;
    data?: Record<string, unknown>;
    timestamp: string;
}

export const EVENT_CHANNEL = 'relayx:job_events';

// In-process event emitter bridging Redis Pub/Sub to HTTP SSE clients
const localEmitter = new EventEmitter();
localEmitter.setMaxListeners(200);

let subscriber: Redis | null = null;

try {
    subscriber = redisClient.duplicate();
    subscriber.on('error', (err) => {
        console.warn('[events] Redis subscriber warning:', err.message);
    });

    subscriber.subscribe(EVENT_CHANNEL, (err) => {
        if (err) {
            console.error('[events] Failed to subscribe to Redis Pub/Sub channel:', err.message);
        } else {
            console.log(`[events] Subscribed to Redis Pub/Sub channel: "${EVENT_CHANNEL}"`);
        }
    });

    subscriber.on('message', (channel, message) => {
        if (channel === EVENT_CHANNEL) {
            try {
                const event: JobStreamEvent = JSON.parse(message);
                localEmitter.emit('job_event', event);
            } catch (parseErr) {
                console.warn('[events] Could not parse Redis event payload:', parseErr);
            }
        }
    });
} catch (subErr) {
    console.warn('[events] Could not initialize Redis subscriber, using in-process events:', subErr);
}

/**
 * Broadcast an event across all API and worker instances via Redis Pub/Sub
 */
export async function publishJobEvent(event: JobStreamEvent): Promise<void> {
    const payload = JSON.stringify(event);

    try {
        await redisClient.publish(EVENT_CHANNEL, payload);
    } catch {
        // Fallback: emit locally if Redis is temporarily unreachable
        localEmitter.emit('job_event', event);
    }
}

/**
 * Register a listener for real-time job events
 * @returns unsubscribe cleanup function
 */
export function subscribeToJobEvents(listener: (event: JobStreamEvent) => void): () => void {
    localEmitter.on('job_event', listener);
    return () => {
        localEmitter.off('job_event', listener);
    };
}

/**
 * Gracefully close the Redis subscriber connection during shutdown
 */
export async function closeEventSubscriber(): Promise<void> {
    if (subscriber) {
        try {
            await subscriber.quit();
            console.log('[events] Redis subscriber connection closed cleanly');
        } catch (err) {
            console.warn('[events] Error closing Redis subscriber:', err);
        }
    }
}
