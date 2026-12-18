'use client';
import { useState } from 'react';
import { motion } from 'framer-motion';
import { api, Aurora, Brand, Spot } from '../lib';
const Node = ({ x, label, c }: { x: number; label: string; c: string }) => <g><rect x={x - 46} y={62} width={92} height={36} rx={12} fill="#120f20" stroke={c} strokeOpacity={.7} /><text x={x} y={85} textAnchor="middle" fontSize="12" fill="#e4e4e7">{label}</text></g>;
const Dot = ({ path, c, dur }: { path: string; c: string; dur: string }) => <circle r="4.5" fill={c}><animateMotion dur={dur} repeatCount="indefinite" path={path} /></circle>;
function Flow() {
  const a = 'M106 80 L184 80', b = 'M276 80 L354 80', r = 'M230 62 C 230 6, 60 6, 60 62';
  return <svg viewBox="0 0 440 120" className="w-full max-w-lg" role="img" aria-label="A job moves from queued to active to completed; failed attempts loop back for a retry">
    {[a, b].map(p => <path key={p} d={p} stroke="#52525b" strokeDasharray="4 5" fill="none" />)}<path d={r} stroke="#fb7185" strokeOpacity={.6} strokeDasharray="4 5" fill="none" />
    <Node x={60} label="queued" c="#c4b5fd" /><Node x={230} label="active" c="#38bdf8" /><Node x={400} label="completed" c="#34d399" />
    <text x={145} y={34} textAnchor="middle" fontSize="10" fill="#fda4af">failed → retry with backoff</text>
    <Dot path={a} c="#c4b5fd" dur="2.2s" /><Dot path={b} c="#34d399" dur="2.2s" /><Dot path={r} c="#fb7185" dur="3.4s" /></svg>;
}
const tech = ['Postgres', 'Redis', 'BullMQ', 'Node.js', 'Next.js', 'TypeScript', 'Docker', 'OpenAPI'];
const layers = [['Postgres', 'source of truth', '#8b5cf6'], ['Redis + BullMQ', 'delivery and delays', '#fb7185'], ['Workers', 'claim, run, record', '#22d3ee'], ['API', 'auth, validation, limits', '#34d399']];
const callouts = [['Attempt fencing', 'A stale or cancelled attempt cannot overwrite a newer result.'], ['Reconciler', 'Every 2 seconds, jobs missing from Redis are republished from Postgres.'], ['Idempotency keys', 'The same key and body returns the original job, never a duplicate.']];
const features = [['↻', 'Retries with backoff', 'Failed attempts retry with exponential delay, up to the limit you set.'], ['⏱', 'Scheduling', 'Run a job at a future time with runAt, or delay it from the dashboard.'], ['⏹', 'Cancel and replay', 'Stop queued or running jobs, and replay failed ones as new jobs.'],
  ['☰', 'Execution logs', 'Every attempt records what happened, with timestamps and errors.'], ['⌘', 'API keys', 'Create, use and revoke keys. Only hashes are stored.'], ['◎', 'Per-user isolation', 'You only see your own jobs. Worker and queue views are admin-only.']];
function Stack() {
  return <section className="mx-auto my-24 grid max-w-6xl items-center gap-10 p-6 md:grid-cols-2">
    <div><h2 className="grad-text text-4xl font-semibold tracking-tight">Four layers. One source of truth.</h2>
      <p className="mt-3 max-w-md text-zinc-400">Every job is written to Postgres first, then delivered through Redis. If Redis forgets something or a worker dies, the database knows what is unfinished and the system repairs itself.</p>
      <div className="mt-6 flex flex-col gap-3">{callouts.map(([t, d], i) => <motion.div key={t} initial={{ opacity: 0, x: -16 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ delay: i * .1 }}><Spot><b className="text-sm">{t}</b><p className="text-sm text-zinc-400">{d}</p></Spot></motion.div>)}</div></div>
    <div className="relative mx-auto h-[420px] w-full max-w-md" style={{ perspective: 1100 }}>
      <div className="absolute left-1/2 top-1/2 h-56 w-56" style={{ transformStyle: 'preserve-3d', transform: 'translate(-50%,-50%) rotateX(58deg) rotateZ(-38deg)' }}>
        {layers.map(([n, d, c], i) => <motion.div key={n} className="absolute inset-0 flex items-end rounded-3xl p-4" style={{ background: `linear-gradient(135deg,${c}55,${c}12)`, border: `1px solid ${c}88`, boxShadow: `0 0 40px ${c}33` }}
          animate={{ z: [i * 54, i * 54 + 18, i * 54] }} transition={{ duration: 4, repeat: Infinity, delay: i * .35, ease: 'easeInOut' }}><div><p className="font-semibold">{n}</p><p className="text-xs text-zinc-300">{d}</p></div></motion.div>)}</div></div></section>;
}
export default function Login() {
  const [email, setEmail] = useState(''), [password, setPassword] = useState(''), [err, setErr] = useState('');
  const go = async (reg: boolean) => {
    setErr('');
    if (reg) { const r = await api('/auth/register', { email, password }); if (!r.ok) return setErr(r.data?.error?.code ?? 'invalid_request'); }
    const l = await api('/auth/login', { email, password });
    l.ok ? (location.href = '/') : setErr(l.data?.error?.code ?? 'invalid_request');
  };
  return <div><Aurora />
    <main className="mx-auto grid min-h-screen max-w-6xl items-center gap-10 p-6 md:grid-cols-2">
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .6 }} className="flex flex-col gap-6">
        <Brand /><h1 className="grad-text text-5xl font-semibold leading-[1.05] tracking-tight md:text-6xl">Run the work.<br />Survive the failure.</h1>
        <p className="max-w-md text-zinc-400">Background jobs on Postgres, Redis and BullMQ, with retries, crash recovery and idempotent submission. Watch every attempt as it happens.</p>
        <div className="flex flex-wrap gap-2">{['At-least-once delivery', 'Crash recovery', 'Idempotent submission'].map(c => <span key={c} className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs text-zinc-300">{c}</span>)}</div><Flow /></motion.div>
      <motion.form initial={{ opacity: 0, scale: .96 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: .5, delay: .15 }} className="card flex flex-col gap-3 p-6" onSubmit={e => { e.preventDefault(); go(false); }}>
        <h2 className="text-lg font-semibold">Welcome back</h2>
        <input className="input" aria-label="email" placeholder="email" value={email} onChange={e => setEmail(e.target.value)} />
        <input className="input" aria-label="password" type="password" placeholder="password (10+ characters)" value={password} onChange={e => setPassword(e.target.value)} />
        <button className="btn">Log in</button><button type="button" className="btn-ghost" onClick={() => go(true)}>Create account</button>
        {err && <p role="alert" className="text-sm text-red-400">{err}</p>}</motion.form></main>
    <div className="marquee mx-auto max-w-6xl py-6 text-lg font-medium text-zinc-500"><div>{[...tech, ...tech].map((t, i) => <span key={i}>{t}</span>)}</div></div>
    <Stack />
    <section className="mx-auto max-w-6xl p-6"><h2 className="grad-text mb-6 text-4xl font-semibold tracking-tight">Built for the unhappy path</h2>
      <div className="grid gap-4 md:grid-cols-3">{features.map(([g, t, d], i) => <motion.div key={t} initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * .07 }}>
        <Spot className="h-full"><span className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl text-lg" style={{ background: 'linear-gradient(135deg,#f43f5e,#8b5cf6)' }}>{g}</span><b>{t}</b><p className="mt-1 text-sm text-zinc-400">{d}</p></Spot></motion.div>)}</div></section>
    <section className="mx-auto max-w-6xl p-6 pb-20"><div className="grid gap-4 md:grid-cols-3">{[['1', 'Submit', 'POST /jobs with an optional idempotency key.'], ['2', 'Run', 'A worker claims the job, runs it and records every attempt.'], ['3', 'Watch', 'The dashboard reads live state straight from the database.']].map(([n, t, d]) =>
      <div key={n} className="flex gap-4"><span className="grad-text text-5xl font-semibold">{n}</span><div><b>{t}</b><p className="text-sm text-zinc-400">{d}</p></div></div>)}</div>
      <p className="mt-12 text-center text-xs text-zinc-600">Delivery is at-least-once, not exactly-once: a job can occasionally run twice after a crash, so handlers must be safe to repeat.</p></section></div>;
}
