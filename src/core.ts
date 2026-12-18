import pg from 'pg';
import { Queue } from 'bullmq';
export const db = new pg.Pool({ connectionString: process.env.DATABASE_URL ?? 'postgres://tf:tf@localhost:5432/tf' });
export const redis = { url: process.env.REDIS_URL ?? 'redis://localhost:6379' };
export const QUEUE = process.env.QUEUE ?? 'jobs';
export const queue = new Queue(QUEUE, { connection: { ...redis, enableOfflineQueue: false, maxRetriesPerRequest: 1 } });
queue.on('error', e => console.error(JSON.stringify({ level: 'error', msg: e.message })));
export async function publish(j: { id: string; priority: number; max_attempts: number; run_at?: Date | string | null }) {
  await queue.add('job', {}, { jobId: j.id, delay: Math.max(0, new Date(j.run_at ?? 0).getTime() - Date.now()), priority: j.priority, attempts: j.max_attempts, backoff: { type: 'exponential', delay: 500 } });
  await db.query('update jobs set enqueued_at=now() where id=$1', [j.id]);
}
