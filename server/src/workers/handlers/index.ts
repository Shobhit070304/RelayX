import { Job } from '../../models/job.types';

export type JobHandler = (job: Job, signal?: AbortSignal) => Promise<void>;

interface FieldRule {
    type: 'string';
    nonEmpty?: boolean;
}

// Per-handler payload schema: each entry defines required fields and their expected types.
const payloadSchema: Record<string, Record<string, FieldRule>> = {
    send_email: { to: { type: 'string', nonEmpty: true } },
    resize_image: { url: { type: 'string', nonEmpty: true } },
    send_webhook: { url: { type: 'string', nonEmpty: true } },
};

const ALLOWED_WEBHOOK_METHODS = new Set(['POST', 'PUT', 'PATCH', 'GET']);

function abortableSleep(ms: number, signal?: AbortSignal): Promise<void> {
    if (signal?.aborted) {
        return Promise.reject(new Error('Job execution aborted'));
    }

    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
            signal?.removeEventListener('abort', onAbort);
            resolve();
        }, ms);

        function onAbort() {
            clearTimeout(timer);
            reject(new Error('Job execution aborted'));
        }

        signal?.addEventListener('abort', onAbort, { once: true });
    });
}

function isValidHttpUrl(rawUrl: string): boolean {
    try {
        const parsed = new URL(rawUrl);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
            return false;
        }
        // Block cloud instance metadata endpoint to avoid accidental SSRF
        if (parsed.hostname === '169.254.169.254') {
            return false;
        }
        return true;
    } catch {
        return false;
    }
}

const handlers: Record<string, JobHandler> = {
    send_email: async (job, signal) => {
        if (job.payload.simulateFailure) {
            throw new Error('Simulated email provider outage');
        }
        console.log(`[handler:send_email] Sending email to ${job.payload.to} (job ${job.id})`);
        await abortableSleep(1000, signal);
        console.log(`[handler:send_email] Email sent for job ${job.id}`);
    },

    resize_image: async (job, signal) => {
        if (job.payload.simulateFailure) {
            throw new Error('Simulated resize failure');
        }
        console.log(`[handler:resize_image] Resizing image ${job.payload.url} (job ${job.id})`);
        await abortableSleep(1500, signal);
        console.log(`[handler:resize_image] Image resized for job ${job.id}`);
    },

    send_webhook: async (job, signal) => {
        if (job.payload.simulateFailure) {
            throw new Error('Simulated webhook target HTTP 503 Service Unavailable');
        }

        const url = String(job.payload.url);
        if (!isValidHttpUrl(url)) {
            throw new Error(`Invalid or disallowed webhook URL: "${url}"`);
        }

        const method = typeof job.payload.method === 'string'
            ? job.payload.method.toUpperCase()
            : 'POST';

        if (!ALLOWED_WEBHOOK_METHODS.has(method)) {
            throw new Error(`Unsupported HTTP method "${method}" for send_webhook`);
        }

        const customHeaders: Record<string, string> = {};
        if (job.payload.headers && typeof job.payload.headers === 'object' && !Array.isArray(job.payload.headers)) {
            for (const [k, v] of Object.entries(job.payload.headers as Record<string, unknown>)) {
                if (typeof v === 'string') {
                    customHeaders[k] = v;
                }
            }
        }

        const bodyPayload = job.payload.body !== undefined
            ? JSON.stringify(job.payload.body)
            : JSON.stringify({ event: 'relayx.webhook', jobId: job.id, timestamp: new Date().toISOString() });

        const response = await fetch(url, {
            method,
            headers: {
                'Content-Type': 'application/json',
                'User-Agent': 'RelayX-Worker/1.0',
                'X-RelayX-Job-Id': job.id,
                ...customHeaders,
            },
            body: method === 'GET' ? undefined : bodyPayload,
            signal,
        });

        if (!response.ok) {
            const responseText = await response.text().catch(() => '');
            const snippet = responseText.slice(0, 200);
            throw new Error(`Webhook returned HTTP ${response.status} ${response.statusText}${snippet ? `: ${snippet}` : ''}`);
        }

        console.log(`[handler:send_webhook] Delivered ${method} ${url} -> HTTP ${response.status} (job ${job.id})`);
    },
};

export function getHandler(type: string): JobHandler | undefined {
    return handlers[type];
}

export function validatePayload(type: string, payload: Record<string, unknown>): string | null {
    const schema = payloadSchema[type];
    if (!schema) return null;

    for (const [field, rule] of Object.entries(schema)) {
        const value = payload[field];
        if (value === undefined || value === null) {
            return `payload.${field} is required for job type "${type}"`;
        }
        if (typeof value !== rule.type) {
            return `payload.${field} must be a ${rule.type} for job type "${type}"`;
        }
        if (rule.nonEmpty && typeof value === 'string' && value.trim() === '') {
            return `payload.${field} must not be empty for job type "${type}"`;
        }
    }

    if (type === 'send_webhook') {
        const url = String(payload.url);
        if (!isValidHttpUrl(url)) {
            return 'payload.url must be a valid http:// or https:// URL';
        }
        if (payload.method !== undefined) {
            if (typeof payload.method !== 'string' || !ALLOWED_WEBHOOK_METHODS.has(payload.method.toUpperCase())) {
                return 'payload.method must be one of: POST, PUT, PATCH, GET';
            }
        }
    }

    return null;
}
