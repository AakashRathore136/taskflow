import test from 'node:test';
import assert from 'node:assert/strict';
import { Redis } from 'ioredis';
import { Queue } from 'bullmq';
import { spawn, execSync, type ChildProcess } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
const adminEmail = `admin${Date.now()}@x.io`;
const env = { ...process.env, ADMIN_EMAILS: adminEmail, PORT: '4111', QUEUE: 'test' + Date.now() };
const run = (f: string) => spawn('node', ['--import', 'tsx', f], { env, stdio: 'ignore' });
const base = 'http://localhost:4111/api/v1';
const call = async (path: string, key = '', body?: unknown, extra = {}) => {
  const r = await fetch(base + path, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', 'x-api-key': key, ...extra }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json() as any };
};
const until = async (id: string, key: string, status: string) => {
  for (let i = 0; i < 300; i++) { const j = (await call('/jobs/' + id, key)).body; if (j.status === status) return j; await sleep(100); }
  throw new Error('timed out waiting for ' + status);
};
test('job engine', async t => {
  const procs: ChildProcess[] = [run('src/api.ts')];
  t.after(() => procs.forEach(p => p.kill('SIGKILL')));
  await sleep(1500);
  const register = async (n: string) => (await call('/auth/register', '', { email: `${n}${Date.now()}@x.io`, password: 'long-password-1' })).body.apiKey;
  const a = await register('a'), b = await register('b');
  const submit = (body: object, headers = {}) => call('/jobs', a, { type: 'demo.sleep', payload: {}, ...body }, headers);
  const first = run('src/worker.ts'); procs.push(first);

  await t.test('executes; isolates users; rejects no key', async () => {
    const j = (await submit({})).body;
    await until(j.id, a, 'completed');
    assert.equal((await call('/jobs/' + j.id, b)).status, 404);
    assert.equal((await call('/jobs')).status, 401);
  });
  await t.test('50 concurrent duplicates create one job', async () => {
    const all = await Promise.all(Array.from({ length: 50 }, () => submit({}, { 'idempotency-key': 'same' })));
    assert.equal(new Set(all.map(r => r.body.id)).size, 1);
    assert.equal((await submit({ priority: 2 }, { 'idempotency-key': 'same' })).status, 409);
  });
  await t.test('retries, then fails when exhausted', async () => {
    const ok = (await submit({ type: 'demo.flaky', payload: { failTimes: 2 } })).body;
    assert.equal((await until(ok.id, a, 'completed')).attempts.length, 3);
    const bad = (await submit({ type: 'demo.flaky', payload: { failTimes: 9 }, maxAttempts: 2 })).body;
    assert.equal((await until(bad.id, a, 'failed')).attempts.length, 2);
  });
  await t.test('login cookie, cancel of an active job, timeout', async () => {
    const email = `c${Date.now()}@x.io`, password = 'long-password-1';
    await call('/auth/register', '', { email, password });
    const r = await fetch(base + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password }) });
    assert.equal((await fetch(base + '/stats', { headers: { cookie: r.headers.get('set-cookie')!.split(';')[0] } })).status, 200);
    const j = (await submit({ payload: { ms: 1500 } })).body;
    await until(j.id, a, 'active');
    assert.equal((await call(`/jobs/${j.id}/cancel`, a, {})).status, 200);
    await sleep(2000);
    assert.equal((await call('/jobs/' + j.id, a)).body.status, 'cancelled');
    const slow = (await submit({ payload: { ms: 2000 }, timeoutMs: 100, maxAttempts: 1 })).body;
    await until(slow.id, a, 'failed');
  });
  const login = async (email: string) => (await fetch(base + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'long-password-1' }) })).headers.get('set-cookie')!.split(';')[0];
  await t.test('schedule, logs, replay, search', async () => {
    const s = (await submit({ runAt: new Date(Date.now() + 1500).toISOString() })).body;
    assert.equal(s.status, 'delayed');
    await until(s.id, a, 'completed');
    assert.ok((await call(`/jobs/${s.id}/logs`, a)).body.length >= 2);
    const bad = (await submit({ type: 'demo.flaky', payload: { failTimes: 9 }, maxAttempts: 1 })).body;
    await until(bad.id, a, 'failed');
    const rp = await call(`/jobs/${bad.id}/replay`, a, {});
    assert.equal(rp.status, 201);
    await until(rp.body.id, a, 'failed');
    assert.equal((await call(`/jobs/${s.id}/replay`, a, {})).status, 409);
    assert.equal((await call(`/jobs/${bad.id}/replay`, b, {})).status, 409);
    assert.ok((await call('/jobs?q=demo&limit=2', a)).body.length <= 2);
  });
  await t.test('api keys and admin endpoints', async () => {
    const email = `k${Date.now()}@x.io`;
    const k0 = (await call('/auth/register', '', { email, password: 'long-password-1' })).body.apiKey;
    const cookie = await login(email);
    const wc = (path: string, method = 'GET', body?: unknown) => fetch(base + path, { method, headers: { cookie, 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    assert.equal((await call('/keys', k0, { name: 'x' })).status, 403);
    const made = await (await wc('/keys', 'POST', { name: 'ci' })).json() as any;
    assert.equal((await call('/stats', made.key)).status, 200);
    await wc('/keys/' + made.id, 'DELETE');
    assert.equal((await call('/stats', made.key)).status, 401);
    assert.equal((await call('/admin/workers', a)).status, 403);
    const adm = (await call('/auth/register', '', { email: adminEmail, password: 'long-password-1' })).body.apiKey;
    assert.ok((await call('/admin/workers', adm)).body.some((x: any) => x.healthy));
    assert.equal(typeof (await call('/admin/queue', adm)).body.waiting, 'number');
  });
  await t.test('recovers from Redis data loss', async () => {
    const j = (await submit({ runAt: new Date(Date.now() + 3500).toISOString() })).body;
    const r = new Redis(); await r.flushall(); r.disconnect();
    await until(j.id, a, 'completed');
  });
  await t.test('recovers a killed worker on a second worker', async () => {
    const j = (await submit({ payload: { ms: 4000 } })).body;
    await until(j.id, a, 'active');
    first.kill('SIGKILL');
    procs.push(run('src/worker.ts'));
    const done = await until(j.id, a, 'completed');
    assert.deepEqual(done.attempts.map((x: any) => x.status), ['lost', 'succeeded']);
  });
  await t.test('cancel racing completion never yields an inconsistent job', async () => {
    const jobs = await Promise.all(Array.from({ length: 10 }, async (_, i) => {
      const j = (await submit({ payload: { ms: 100 } })).body;
      await sleep(60 + i * 15);
      return { id: j.id, cancel: (await call(`/jobs/${j.id}/cancel`, a, {})).status };
    }));
    await sleep(2000);
    for (const x of jobs) {
      const j = (await call('/jobs/' + x.id, a)).body;
      assert.equal(j.status, x.cancel === 200 ? 'cancelled' : 'completed');
      if (j.status === 'cancelled') assert.ok(!j.attempts.some((t: any) => t.status === 'succeeded'));
    }
  });
  await t.test('duplicate delivery of a finished job does not re-execute it', async () => {
    const j = (await submit({})).body;
    await until(j.id, a, 'completed');
    const q = new Queue(env.QUEUE, { connection: new Redis({ maxRetriesPerRequest: null }) });
    await q.remove(j.id); await q.add('job', {}, { jobId: j.id });
    await sleep(2000);
    const after = (await call('/jobs/' + j.id, a)).body;
    assert.equal(after.status, 'completed'); assert.equal(after.attempts.length, 1);
    await q.close();
  });
  await t.test('API restart keeps jobs and serves again', async () => {
    const j = (await submit({ payload: { ms: 1500 } })).body;
    procs[0].kill('SIGKILL'); await sleep(500);
    procs[0] = run('src/api.ts'); await sleep(2000);
    await until(j.id, a, 'completed');
    assert.equal((await submit({})).status, 201);
  });
  await t.test('repeated stalls fail the job instead of looping', async () => {
    execSync("pkill -9 -f '[s]rc/worker.ts' || true");
    const j = (await submit({ payload: { ms: 30000 }, timeoutMs: 60000 })).body;
    procs.push(run('src/worker.ts')); await until(j.id, a, 'active');
    execSync("pkill -9 -f '[s]rc/worker.ts' || true");
    procs.push(run('src/worker.ts'));
    for (let i = 0; i < 300 && (await call('/jobs/' + j.id, a)).body.attempts.length < 2; i++) await sleep(100);
    execSync("pkill -9 -f '[s]rc/worker.ts' || true");
    procs.push(run('src/worker.ts'));
    const done = await until(j.id, a, 'failed');
    assert.deepEqual(done.attempts.map((x: any) => x.status), ['lost', 'lost']);
    assert.match(done.last_error, /stalled/);
  });
  await t.test('Redis outage and recovery', { skip: !process.env.REDIS_CONTROL }, async () => {
    try { execSync('redis-cli shutdown nosave'); } catch {}
    await sleep(1000);
    assert.equal((await submit({})).status, 503);
    spawn('redis-server', ['--daemonize', 'yes'], { stdio: 'ignore' }); await sleep(3000);
    const j = (await submit({})).body;
    await until(j.id, a, 'completed');
  });
});
