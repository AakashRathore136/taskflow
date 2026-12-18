import express, { type Request, type Response, type NextFunction } from 'express';
import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { db, redis, publish, queue } from './core.js';
import { spec } from './openapi.js';
import { Redis } from 'ioredis';
const rl = new Redis(redis.url, { enableOfflineQueue: true, maxRetriesPerRequest: 1 });
rl.on('error', () => {});
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const fail = (res: Response, status: number, code: string) => res.status(status).json({ error: { code } });
async function limit(key: string, max: number) {
  const r = rl;
  const k = `rl:${key}:${Math.floor(Date.now() / 60000)}`;
  const n = await r.incr(k);
  if (n === 1) await r.expire(k, 60);
  return n <= max;
}
const app = express();
app.use(express.json({ limit: '64kb' }));
app.post('/api/v1/auth/register', async (req, res) => {
  if (!await limit(`reg:${req.ip}`, 20)) return fail(res, 429, 'rate_limited');
  const b = z.object({ email: z.string().email(), password: z.string().min(10).max(200) }).parse(req.body);
  const salt = randomBytes(16);
  const apiKey = 'tf_' + randomBytes(32).toString('hex');
  const r = await db.query('insert into users(email,password_hash,key_hash) values($1,$2,$3) on conflict(email) do nothing returning id',
    [b.email.toLowerCase(), `${salt.toString('hex')}:${scryptSync(b.password, salt, 32).toString('hex')}`, sha(apiKey)]);
  if (!r.rowCount) return fail(res, 409, 'email_taken');
  res.status(201).json({ apiKey });
});
app.get('/api/v1/openapi.json', (_q, res) => { res.json(spec); });
const admins = (process.env.ADMIN_EMAILS ?? '').split(',').filter(Boolean);
app.get('/health/live', (_q, res) => { res.json({ ok: true }); });
app.get('/health/ready', async (_q, res) => {
  try { await db.query('select 1'); await queue.getJobCounts(); res.json({ ok: true }); } catch { fail(res, 503, 'not_ready'); }
});
const sid = (req: Request) => sha(/(?:^|; )sid=([a-f0-9]+)/.exec(req.headers.cookie ?? '')?.[1] ?? '');
app.post('/api/v1/auth/login', async (req, res) => {
  if (!await limit(`login:${req.ip}`, 30)) return fail(res, 429, 'rate_limited');
  const b = z.object({ email: z.string().max(200), password: z.string().max(200) }).parse(req.body);
  const u = (await db.query('select id,password_hash from users where email=$1', [b.email.toLowerCase()])).rows[0];
  const [salt, hash] = (u?.password_hash ?? '00:' + '0'.repeat(64)).split(':');
  if (!timingSafeEqual(scryptSync(b.password, Buffer.from(salt, 'hex'), 32), Buffer.from(hash, 'hex')) || !u) return fail(res, 401, 'bad_credentials');
  const token = randomBytes(32).toString('hex');
  await db.query(`insert into sessions values($1,$2,now()+interval '7 days')`, [sha(token), u.id]);
  res.cookie('sid', token, { httpOnly: true, sameSite: 'strict', secure: process.env.COOKIE_SECURE === 'true', maxAge: 6048e5 }).json({ ok: true });
});
app.post('/api/v1/auth/logout', async (req, res) => {
  await db.query('delete from sessions where token_hash=$1', [sid(req)]);
  res.clearCookie('sid').json({ ok: true });
});
app.use(async (req, res, next) => {
  const key = req.get('x-api-key');
  const u = key ? await db.query('select id,email from users where key_hash=$1 union select u.id,u.email from api_keys k join users u on u.id=k.user_id where k.key_hash=$1 and k.revoked_at is null', [sha(key)])
    : await db.query('select u.id,u.email from sessions s join users u on u.id=s.user_id where s.token_hash=$1 and s.expires_at>now()', [sid(req)]);
  if (!u.rowCount) return fail(res, 401, 'unauthorized');
  res.locals.user = u.rows[0].id; res.locals.viaKey = !!key; res.locals.admin = admins.includes(u.rows[0].email);
  if (!await limit(res.locals.user, 300)) return fail(res, 429, 'rate_limited');
  next();
});
const Job = z.object({
  type: z.enum(['demo.sleep', 'demo.flaky']),
  payload: z.object({ ms: z.number().int().min(0).max(60000).default(0), failTimes: z.number().int().min(0).max(10).default(0) }),
  priority: z.number().int().min(1).max(100).default(10),
  maxAttempts: z.number().int().min(1).max(10).default(3),
  timeoutMs: z.number().int().min(100).max(60000).default(30000),
  runAt: z.string().datetime().optional(),
});
app.post('/api/v1/jobs', async (req, res) => {
  const b = Job.parse(req.body), user = res.locals.user;
  const idem = req.get('idempotency-key') ?? null, hash = sha(JSON.stringify(b));
  const ins = await db.query(`insert into jobs(user_id,type,payload,status,priority,max_attempts,timeout_ms,idem_key,request_hash,run_at)
    values($1,$2,$3,$9,$4,$5,$6,$7,$8,$10) on conflict(user_id,idem_key) do nothing returning *`,
    [user, b.type, b.payload, b.priority, b.maxAttempts, b.timeoutMs, idem, hash, b.runAt && new Date(b.runAt) > new Date() ? 'delayed' : 'queued', b.runAt ?? null]);
  if (!ins.rowCount) {
    const old = (await db.query('select * from jobs where user_id=$1 and idem_key=$2', [user, idem])).rows[0];
    return old.request_hash === hash ? res.json(old) : fail(res, 409, 'idempotency_conflict');
  }
  publish(ins.rows[0]).catch(() => {}); // the dispatcher retries
  res.status(201).json(ins.rows[0]);
});
app.get('/api/v1/stats', async (_req, res) => {
  res.json((await db.query('select status, count(*)::int as count from jobs where user_id=$1 group by status', [res.locals.user])).rows);
});
app.post('/api/v1/jobs/:id/cancel', async (req, res) => {
  const id = z.string().uuid().parse(req.params.id);
  const c = await db.connect();
  try {
    await c.query('begin');
    const r = await c.query(`update jobs set status='cancelled',current_attempt=null,finished_at=now() where id=$1 and user_id=$2 and status in('queued','delayed','active')`, [id, res.locals.user]);
    if (r.rowCount) await c.query(`update attempts set status='cancelled',finished_at=now() where job_id=$1 and status='running'`, [id]);
    await c.query('commit');
    if (!r.rowCount) return fail(res, 409, 'not_cancellable');
    res.json({ ok: true });
  } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); }
});
app.get('/api/v1/jobs', async (req, res) => {
  const status = z.string().max(20).optional().parse(req.query.status) || null;
  const q = z.string().max(50).optional().parse(req.query.q), pat = q ? q + '%' : null;
  const lim = Math.min(Number(req.query.limit ?? 50) || 50, 100), off = Math.max(Number(req.query.offset ?? 0) || 0, 0);
  res.json((await db.query('select * from jobs where user_id=$1 and ($2::text is null or status=$2) and ($3::text is null or type ilike $3 or id::text like $3) order by created_at desc limit $4 offset $5', [res.locals.user, status, pat, lim, off])).rows);
});
app.get('/api/v1/jobs/:id', async (req, res) => {
  const id = z.string().uuid().parse(req.params.id);
  const job = (await db.query('select * from jobs where id=$1 and user_id=$2', [id, res.locals.user])).rows[0];
  if (!job) return fail(res, 404, 'not_found');
  job.attempts = (await db.query('select * from attempts where job_id=$1 order by started_at', [id])).rows;
  res.json(job);
});
app.post('/api/v1/jobs/:id/replay', async (req, res) => {
  const id = z.string().uuid().parse(req.params.id);
  const r = await db.query(`insert into jobs(user_id,type,payload,status,priority,max_attempts,timeout_ms,request_hash,replay_of)
    select user_id,type,payload,'queued',priority,max_attempts,timeout_ms,request_hash,id from jobs where id=$1 and user_id=$2 and status in('failed','cancelled') returning *`, [id, res.locals.user]);
  if (!r.rowCount) return fail(res, 409, 'not_replayable');
  publish(r.rows[0]).catch(() => {});
  res.status(201).json(r.rows[0]);
});
app.get('/api/v1/jobs/:id/logs', async (req, res) => {
  const id = z.string().uuid().parse(req.params.id);
  res.json((await db.query('select at,level,message,attempt_id from job_logs where job_id=$1 and exists(select 1 from jobs where id=$1 and user_id=$2) order by id', [id, res.locals.user])).rows);
});
const sessionOnly = (_q: Request, res: Response, next: NextFunction) => res.locals.viaKey ? fail(res, 403, 'session_required') : next();
app.get('/api/v1/keys', sessionOnly, async (_q, res) => {
  res.json((await db.query('select id,name,prefix,created_at,revoked_at from api_keys where user_id=$1 order by created_at desc', [res.locals.user])).rows);
});
app.post('/api/v1/keys', sessionOnly, async (req, res) => {
  const { name } = z.object({ name: z.string().min(1).max(60) }).parse(req.body);
  const key = 'tf_' + randomBytes(32).toString('hex');
  const r = await db.query('insert into api_keys(user_id,name,prefix,key_hash) values($1,$2,$3,$4) returning id', [res.locals.user, name, key.slice(0, 9), sha(key)]);
  res.status(201).json({ id: r.rows[0].id, key });
});
app.delete('/api/v1/keys/:id', sessionOnly, async (req, res) => {
  const id = z.string().uuid().parse(req.params.id);
  await db.query('update api_keys set revoked_at=now() where id=$1 and user_id=$2 and revoked_at is null', [id, res.locals.user]);
  res.json({ ok: true });
});
const adminOnly = (_q: Request, res: Response, next: NextFunction) => res.locals.admin ? next() : fail(res, 403, 'forbidden');
app.get('/api/v1/admin/queue', adminOnly, async (_q, res) => { res.json({ ...await queue.getJobCounts(), paused: await queue.isPaused() }); });
app.get('/api/v1/admin/workers', adminOnly, async (_q, res) => {
  res.json((await db.query(`select id,hostname,concurrency,last_heartbeat,last_heartbeat>now()-interval '15 seconds' as healthy from workers order by last_heartbeat desc`)).rows);
});
app.use((e: Error & { status?: number }, _req: Request, res: Response, _n: NextFunction) => {
  if (e instanceof z.ZodError) return fail(res, 400, 'invalid_request');
  console.error(JSON.stringify({ level: 'error', msg: e.message }));
  fail(res, e.status ?? 503, e.status ? 'bad_request' : 'unavailable');
});
app.listen(Number(process.env.PORT ?? 4000));
