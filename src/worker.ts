import { Worker } from 'bullmq';
import { setTimeout as sleep } from 'node:timers/promises';
import { randomUUID } from 'node:crypto';
import os from 'node:os';
const log = (job: string, attempt: string, level: string, message: string) => {
  console.log(JSON.stringify({ level, job, attempt, message }));
  return db.query('insert into job_logs(job_id,attempt_id,level,message) values($1,$2,$3,$4)', [job, attempt, level, message]).catch(() => {});
};
import { db, queue, redis, publish, QUEUE } from './core.js';
async function claim(id: string) {
  const c = await db.connect();
  try {
    await c.query('begin');
    const j = (await c.query('select * from jobs where id=$1 for update', [id])).rows[0];
    if (!j || ['completed', 'failed', 'cancelled'].includes(j.status)) { await c.query('commit'); return; }
    await c.query(`update attempts set status='lost',finished_at=now() where job_id=$1 and status='running'`, [id]);
    const a = (await c.query(`insert into attempts(job_id,status) values($1,'running') returning id`, [id])).rows[0].id;
    await c.query(`update jobs set status='active',current_attempt=$2 where id=$1`, [id, a]);
    await c.query('commit');
    return { job: j, attempt: a as string };
  } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); }
}
// One statement, fenced: a stale attempt changes nothing.
const finish = (id: string, attempt: string, status: string, result: string, error: string | null) => db.query(
  `with j as (update jobs set status=$3,last_error=$5,finished_at=case when $3 in('completed','failed') then now() end where id=$1 and current_attempt=$2 returning id)
   update attempts set status=$4,error=$5,finished_at=now() where id=$2 and job_id in(select id from j)`, [id, attempt, status, result, error]);
const worker = new Worker(QUEUE, async bull => {
  const got = await claim(bull.id!);
  if (!got) return;
  const { job, attempt } = got;
  await log(job.id, attempt, 'info', 'attempt started');
  try {
    await sleep(job.payload.ms, undefined, { signal: AbortSignal.timeout(job.timeout_ms) });
    if (job.type === 'demo.flaky' && bull.attemptsMade < job.payload.failTimes) throw new Error('planned failure');
  } catch (e) {
    const final = bull.attemptsMade + 1 >= job.max_attempts;
    await log(job.id, attempt, 'error', (e as Error).message);
    await finish(job.id, attempt, final ? 'failed' : 'delayed', 'failed', (e as Error).message);
    throw e;
  }
  await finish(job.id, attempt, 'completed', 'succeeded', null);
  await log(job.id, attempt, 'info', 'completed');
}, { connection: { ...redis, maxRetriesPerRequest: null }, concurrency: Number(process.env.CONCURRENCY ?? 5), lockDuration: 3000, stalledInterval: 1000 })
  .on('error', e => console.error(JSON.stringify({ level: 'error', msg: e.message })));
// Dispatcher and reconciler: repairs Postgres/Redis drift.
setInterval(async () => {
  try {
    const rows = (await db.query(`select * from jobs where status in('queued','delayed','active') and created_at < now()-interval '2 seconds' order by created_at limit 500`)).rows;
    for (const j of rows) {
      const q = await queue.getJob(j.id);
      if (!q) await publish(j);
      else if (await q.isFailed()) {
        await db.query(`update attempts set status='lost',finished_at=now() where job_id=$1 and status='running'`, [j.id]);
        await db.query(`update jobs set status='failed',last_error=$2,finished_at=now() where id=$1 and status in('queued','delayed','active')`, [j.id, q.failedReason]);
      }
    }
  } catch (e) { console.error(JSON.stringify({ level: 'error', msg: (e as Error).message })); }
}, 2000);
const wid = randomUUID(), conc = Number(process.env.CONCURRENCY ?? 5);
const beat = () => db.query('insert into workers values($1,$2,$3,now()) on conflict(id) do update set last_heartbeat=now()', [wid, os.hostname(), conc]).catch(() => {});
beat(); setInterval(beat, 5000);
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, async () => { await worker.close(); await db.query('delete from workers where id=$1', [wid]); process.exit(0); });
