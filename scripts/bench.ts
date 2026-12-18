// Usage: API and at least one worker running; JOBS=200 JOB_MS=50 npm run bench
import os from 'node:os';
import { setTimeout as sleep } from 'node:timers/promises';
import { db } from '../src/core.js';
const N = Number(process.env.JOBS ?? 200), ms = Number(process.env.JOB_MS ?? 50), base = process.env.API_URL ?? 'http://localhost:4000/api/v1';
if (N > 280) throw new Error('JOBS must stay under the 300 requests/minute API rate limit');
const email = `bench${Date.now()}@x.io`;
const reg = await (await fetch(base + '/auth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'long-password-1' }) })).json() as { apiKey: string };
const h = { 'content-type': 'application/json', 'x-api-key': reg.apiKey };
const t0 = Date.now();
await Promise.all(Array.from({ length: N }, () => fetch(base + '/jobs', { method: 'POST', headers: h, body: JSON.stringify({ type: 'demo.sleep', payload: { ms } }) })));
const uid = (await db.query('select id from users where email=$1', [email])).rows[0].id;
for (;;) {
  const r = await db.query(`select count(*)::int n from jobs where user_id=$1 and status in('completed','failed')`, [uid]);
  if (r.rows[0].n >= N) break;
  if (Date.now() - t0 > 600000) throw new Error('benchmark timed out');
  await sleep(100);
}
const secs = (Date.now() - t0) / 1000;
const q = (await db.query(`select count(*) filter(where j.status='failed')::int failed, count(distinct j.id)::int jobs, count(*)::int attempts,
  percentile_cont(.5) within group(order by extract(epoch from a.started_at-j.created_at)*1000) p50,
  percentile_cont(.95) within group(order by extract(epoch from a.started_at-j.created_at)*1000) p95,
  avg(extract(epoch from a.finished_at-a.started_at)*1000) exec_ms from jobs j join attempts a on a.job_id=j.id where j.user_id=$1`, [uid])).rows[0];
console.log(JSON.stringify({ machine: { cpus: os.cpus().length, node: process.version }, jobs: N, jobMs: ms, seconds: +secs.toFixed(2), throughputPerSec: +(N / secs).toFixed(1),
  queueLatencyMs: { p50: +q.p50.toFixed(0), p95: +q.p95.toFixed(0) }, avgExecMs: +Number(q.exec_ms).toFixed(0), failed: q.failed, retriesPerJob: +((q.attempts - q.jobs) / q.jobs).toFixed(2) }, null, 1));
process.exit(0);
