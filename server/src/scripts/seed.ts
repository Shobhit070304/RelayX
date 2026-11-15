import { createJob } from '../services/jobs.service';
import { initDatabase, pool } from '../config/db';
import { redisClient } from '../config/redis';

interface SeedJobDef {
    type: string;
    payload: Record<string, unknown>;
    priority: number;
    max_attempts: number;
    delay_seconds?: number;
    idempotency_key?: string;
}

const EMAIL_DOMAINS = ['stripe.com', 'acme.corp', 'github.com', 'vercel.app', 'relayx.io', 'billing.net'];
const FIRST_NAMES = ['alex', 'sarah', 'devon', 'elena', 'marcus', 'priya', 'jordan', 'chen', 'taylor', 'sam'];
const ACTIONS = ['welcome', 'invoice_oct', 'reset_password', 'order_receipt', 'weekly_digest', 'security_alert'];

const IMAGE_PATHS = [
    'avatars/user_4091.jpg',
    'banners/hero_2026.png',
    'thumbnails/vid_9918.webp',
    'receipts/scan_8812.png',
    'uploads/doc_page_1.png',
    'photos/event_nyc.jpg',
];

function generateJobs(count: number): SeedJobDef[] {
    const jobs: SeedJobDef[] = [];

    for (let i = 1; i <= count; i++) {
        const isEmail = i % 3 !== 0; // 66% email, 33% image
        const isFailure = i % 12 === 0; // ~8% fail intentionally to demonstrate retries and DLQ
        const isDelayed = i % 15 === 0; // ~7% delayed
        const hasIdempotency = i % 20 === 0;

        // Assign realistic priority: 0 (normal), 20 (standard), 50 (high), 80-95 (urgent)
        let priority = 0;
        if (i % 10 === 0) priority = 90;
        else if (i % 5 === 0) priority = 50;
        else if (i % 2 === 0) priority = 20;

        const maxAttempts = isFailure ? 2 : 3;

        if (isEmail) {
            const name = FIRST_NAMES[i % FIRST_NAMES.length];
            const domain = EMAIL_DOMAINS[i % EMAIL_DOMAINS.length];
            const action = ACTIONS[i % ACTIONS.length];
            const email = `${name}.${action}_${i}@${domain}`;

            jobs.push({
                type: 'send_email',
                payload: {
                    to: email,
                    subject: `System notification #${i}`,
                    ...(isFailure ? { simulateFailure: true } : {}),
                },
                priority,
                max_attempts: maxAttempts,
                delay_seconds: isDelayed ? (i % 4 + 1) * 10 : undefined,
                idempotency_key: hasIdempotency ? `seed_email_tx_${i}` : undefined,
            });
        } else {
            const path = IMAGE_PATHS[i % IMAGE_PATHS.length];
            const url = `https://storage.relayx.io/assets/${i}_${path}`;

            jobs.push({
                type: 'resize_image',
                payload: {
                    url,
                    format: 'webp',
                    width: 800,
                    height: 600,
                    ...(isFailure ? { simulateFailure: true } : {}),
                },
                priority,
                max_attempts: maxAttempts,
                delay_seconds: isDelayed ? (i % 3 + 1) * 15 : undefined,
                idempotency_key: hasIdempotency ? `seed_image_tx_${i}` : undefined,
            });
        }
    }

    return jobs;
}

async function run() {
    console.log('───────────────────────────────────────────────────────');
    console.log('  RelayX Dual-Layer Seeder: Generating 450 Jobs');
    console.log('───────────────────────────────────────────────────────');

    const totalToSeed = 450;
    const seedJobs = generateJobs(totalToSeed);

    // Check if API is accessible via HTTP on port 5000
    let useHttp = false;
    try {
        const res = await fetch('http://localhost:5000/health');
        if (res.ok) {
            useHttp = true;
            console.log('✔ RelayX API Server detected at http://localhost:5000. Dispatching via REST API...');
        }
    } catch {
        console.log('ℹ RelayX API Server not running. Connecting directly to PostgreSQL & Redis...');
    }

    if (!useHttp) {
        // Initialize PostgreSQL Schema directly
        await initDatabase();
    }

    const batchSize = 25;
    let completed = 0;
    let failureCount = 0;
    const startTime = Date.now();

    for (let i = 0; i < seedJobs.length; i += batchSize) {
        const batch = seedJobs.slice(i, i + batchSize);

        await Promise.all(
            batch.map(async (jobDef) => {
                try {
                    if (useHttp) {
                        const res = await fetch('http://localhost:5000/api/jobs', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify(jobDef),
                        });
                        if (!res.ok) {
                            failureCount++;
                        }
                    } else {
                        await createJob(jobDef);
                    }
                    completed++;
                } catch (err: unknown) {
                    failureCount++;
                }
            })
        );

        const pct = Math.round((completed / totalToSeed) * 100);
        process.stdout.write(`\r  [Progress] Enqueued ${completed}/${totalToSeed} jobs (${pct}%)...`);
    }

    const elapsedSec = ((Date.now() - startTime) / 1000).toFixed(2);
    console.log(`\n\n✔ Successfully enqueued ${completed} jobs in ${elapsedSec}s!`);
    if (failureCount > 0) {
        console.log(`  (Note: ${failureCount} jobs failed to enqueue due to connection errors)`);
    }

    console.log('───────────────────────────────────────────────────────');
    console.log('  Job Distribution Summary:');
    console.log('    • send_email jobs:    ~300');
    console.log('    • resize_image jobs:  ~150');
    console.log('    • Priority range:     0 to 90');
    console.log('    • Simulated failures: ~37 (destined for retries / DLQ)');
    console.log('    • Delayed jobs:       ~30 (scheduled for future runs)');
    console.log('───────────────────────────────────────────────────────');
    console.log('  Data is now available in both PostgreSQL & Redis!');
    console.log('  Open http://localhost:3000/dashboard to view live stats.\n');

    if (!useHttp) {
        // Cleanly close pool and redis connection
        try {
            await pool.end();
            redisClient.disconnect();
        } catch {
            // Ignore
        }
    }

    process.exit(0);
}

run().catch((err) => {
    console.error('[seed] Fatal error during seeding:', err);
    process.exit(1);
});
