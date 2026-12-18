'use client';
import { useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, PolarAngleAxis, Pie, PieChart, RadialBar, RadialBarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api, Badge, Counter, hue, Shell, Spot, State, useApi } from './lib';
const ST = ['queued', 'delayed', 'active', 'completed', 'failed', 'cancelled'];
const tip = { contentStyle: { background: 'rgba(12,10,20,.92)', border: '1px solid rgba(255,255,255,.12)', borderRadius: 12 }, labelStyle: { color: '#a1a1aa' }, cursor: { stroke: 'rgba(255,255,255,.2)' } };
export default function Dashboard() {
  const st = useApi<any[]>('/stats', 2000), jobs = useApi<any[]>('/jobs?limit=100', 2000);
  const wk = useApi<any[]>('/admin/workers', 5000), qu = useApi<any>('/admin/queue', 5000);
  const [ms, setMs] = useState(1000), [fail, setFail] = useState(0), [delay, setDelay] = useState(0), [msg, setMsg] = useState('');
  const counts: Record<string, number> = Object.fromEntries((st.d ?? []).map(r => [r.status, r.count]));
  const total = ST.reduce((n, s) => n + (counts[s] ?? 0), 0), list = jobs.d ?? [], now = Date.now();
  const buckets = Array.from({ length: 15 }, (_, i) => { const t = now - (14 - i) * 60000; return { start: Math.floor(t / 60000), t: new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), completed: 0, failed: 0, other: 0 }; });
  for (const j of list) { const b = buckets.find(x => x.start === Math.floor(new Date(j.created_at).getTime() / 60000)); if (b) j.status === 'completed' ? b.completed++ : j.status === 'failed' ? b.failed++ : b.other++; }
  const finished = list.filter((j: any) => j.finished_at && ['completed', 'failed'].includes(j.status)).slice(0, 30).reverse().map((j: any) => ({ id: j.id.slice(0, 8), ms: new Date(j.finished_at).getTime() - new Date(j.created_at).getTime(), status: j.status }));
  const perMin = (buckets.reduce((n, b) => n + b.completed, 0) / 15).toFixed(1), sorted = finished.map((f: any) => f.ms).sort((a: number, b: number) => a - b);
  const avgMs = finished.length ? Math.round(sorted.reduce((n: number, x: number) => n + x, 0) / sorted.length) : null, p95 = sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * .95))] : null;
  const done = (counts.completed ?? 0) + (counts.failed ?? 0), rate = done ? Math.round(100 * (counts.completed ?? 0) / done) : null, healthy = (wk.d ?? []).filter((w: any) => w.healthy).length;
  const pie = ST.map(s => ({ name: s, value: counts[s] ?? 0 })).filter(x => x.value > 0);
  const refresh = () => { st.reload(); jobs.reload(); };
  const submit = async (type: string) => { const r = await api('/jobs', { type, payload: { ms, failTimes: fail }, ...(delay ? { runAt: new Date(Date.now() + delay * 1000).toISOString() } : {}) }); setMsg(r.ok ? 'Submitted ' + r.data.id.slice(0, 8) : r.data?.error?.code ?? 'error'); refresh(); };
  const burst = async () => { await Promise.all(Array.from({ length: 20 }, () => api('/jobs', { type: 'demo.sleep', payload: { ms: 300 + Math.floor(Math.random() * 2700) } }))); setMsg('Launched 20 jobs'); refresh(); };
  return <Shell title="Dashboard"><State loading={st.loading} err={st.err} />
    <Spot className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><p className="text-lg font-medium">{counts.active ?? 0} running · {counts.queued ?? 0} waiting · {counts.failed ?? 0} failed</p><p className="text-sm text-zinc-500">Everything below comes from your jobs in Postgres.</p></div>
      <span className="flex items-center gap-2 rounded-full border border-white/10 px-3 py-1 text-xs text-zinc-300"><i className="dot pulse" style={{ width: 7, height: 7, background: '#34d399', color: '#34d399' }} />Live, refreshing every 2 s</span></Spot>
    <div className="grid grid-cols-2 gap-3 md:grid-cols-6">{ST.map((s, i) => <motion.div key={s} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * .06 }}>
      <Spot><p className="flex items-center gap-2 text-xs uppercase tracking-wider text-zinc-400"><i className={`dot ${s === 'active' && counts[s] ? 'pulse' : ''}`} style={{ width: 7, height: 7, background: hue[s], color: hue[s] }} />{s}</p>
        <p className="mt-1 text-4xl font-semibold tabular-nums"><Counter to={counts[s] ?? 0} /></p></Spot></motion.div>)}</div>
    <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Spot><p className="text-xs uppercase tracking-wider text-zinc-400">Completed per minute</p><p className="mt-1 text-3xl font-semibold tabular-nums">{perMin}</p>
        <div className="h-10"><ResponsiveContainer width="100%" height="100%"><AreaChart data={buckets}><Area type="monotone" dataKey="completed" stroke={hue.completed} fill={hue.completed} fillOpacity={.2} strokeWidth={2} /></AreaChart></ResponsiveContainer></div></Spot>
      <Spot><p className="text-xs uppercase tracking-wider text-zinc-400">Avg time to finish</p><p className="mt-1 text-3xl font-semibold tabular-nums">{avgMs === null ? '—' : avgMs + ' ms'}</p>
        <p className="text-sm text-zinc-500">{p95 === null ? 'No finished jobs yet' : `p95 ${p95} ms, last ${finished.length} jobs`}</p></Spot>
      <Spot><p className="text-xs uppercase tracking-wider text-zinc-400">Success rate</p><div className="relative h-24"><ResponsiveContainer width="100%" height="100%"><RadialBarChart innerRadius="70%" outerRadius="100%" data={[{ v: rate ?? 0 }]} startAngle={210} endAngle={-30}><PolarAngleAxis type="number" domain={[0, 100]} tick={false} /><RadialBar dataKey="v" cornerRadius={10} fill={hue.completed} background={{ fill: 'rgba(255,255,255,.08)' }} /></RadialBarChart></ResponsiveContainer>
        <div className="absolute inset-0 flex items-center justify-center text-2xl font-semibold">{rate === null ? '—' : rate + '%'}</div></div></Spot>
      <Spot><p className="text-xs uppercase tracking-wider text-zinc-400">Fleet</p>{wk.err ? <p className="mt-2 text-sm text-zinc-500">Worker and queue stats are admin-only.</p> : <><p className="mt-1 text-3xl font-semibold tabular-nums">{healthy}<span className="text-base font-normal text-zinc-500"> / {(wk.d ?? []).length} workers healthy</span></p><p className="text-sm text-zinc-500">{qu.d?.waiting ?? 0} waiting in Redis</p></>}</Spot></div>
    <div className="mt-4 grid gap-4 lg:grid-cols-3">
      <Spot className="lg:col-span-2"><p className="mb-2 text-sm text-zinc-400">Jobs created per minute, last 15 minutes</p>
        <div className="h-60"><ResponsiveContainer width="100%" height="100%"><AreaChart data={buckets}><defs>{(['completed', 'failed', 'other'] as const).map(k => <linearGradient key={k} id={'g' + k} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={k === 'other' ? '#8b5cf6' : hue[k]} stopOpacity={.55} /><stop offset="100%" stopColor={k === 'other' ? '#8b5cf6' : hue[k]} stopOpacity={0} /></linearGradient>)}</defs>
          <CartesianGrid stroke="rgba(255,255,255,.06)" vertical={false} /><XAxis dataKey="t" stroke="#71717a" fontSize={11} /><YAxis allowDecimals={false} stroke="#71717a" fontSize={11} width={28} /><Tooltip {...tip} />
          <Area type="monotone" dataKey="other" stackId="1" stroke="#8b5cf6" fill="url(#gother)" /><Area type="monotone" dataKey="completed" stackId="1" stroke={hue.completed} fill="url(#gcompleted)" /><Area type="monotone" dataKey="failed" stackId="1" stroke={hue.failed} fill="url(#gfailed)" /></AreaChart></ResponsiveContainer></div></Spot>
      <Spot><p className="mb-2 text-sm text-zinc-400">Status mix</p><div className="relative h-60">
        {total === 0 ? <p className="pt-20 text-center text-sm text-zinc-500">No jobs yet.</p> : <><ResponsiveContainer width="100%" height="100%"><PieChart><Tooltip {...tip} /><Pie data={pie} dataKey="value" nameKey="name" innerRadius={62} outerRadius={88} paddingAngle={3} stroke="none">{pie.map(e => <Cell key={e.name} fill={hue[e.name]} />)}</Pie></PieChart></ResponsiveContainer>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"><span className="text-3xl font-semibold"><Counter to={total} /></span><span className="text-xs text-zinc-500">total jobs</span></div></>}</div></Spot></div>
    <Spot className="mt-4"><p className="mb-2 text-sm text-zinc-400">Time from submit to finish, last {finished.length} finished jobs (ms; includes queue wait)</p>
      {finished.length === 0 ? <p className="text-sm text-zinc-500">No finished jobs yet.</p> : <div className="h-52"><ResponsiveContainer width="100%" height="100%"><BarChart data={finished}><CartesianGrid stroke="rgba(255,255,255,.06)" vertical={false} /><XAxis dataKey="id" hide /><YAxis stroke="#71717a" fontSize={11} width={40} /><Tooltip {...tip} cursor={{ fill: 'rgba(255,255,255,.05)' }} />
        <Bar dataKey="ms" radius={[5, 5, 0, 0]}>{finished.map((f: any, i: number) => <Cell key={i} fill={hue[f.status]} />)}</Bar></BarChart></ResponsiveContainer></div>}</Spot>
    <Spot className="mt-4"><div className="mb-3 flex flex-wrap items-center justify-between gap-2"><p className="text-sm text-zinc-400">Last 100 jobs, newest first</p><div className="flex flex-wrap gap-3 text-xs text-zinc-500">{ST.map(s => <span key={s} className="flex items-center gap-1"><i className="dot" style={{ width: 8, height: 8, background: hue[s] }} />{s}</span>)}</div></div>
      {list.length === 0 ? <p className="text-sm text-zinc-500">Jobs you submit appear here as a live grid.</p> : <div className="grid grid-cols-[repeat(auto-fill,minmax(22px,1fr))] gap-1.5">{list.map((j: any, i: number) =>
        <motion.div key={j.id} title={`${j.type} · ${j.status} · ${j.id.slice(0, 8)}`} initial={{ opacity: 0, scale: .5 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: Math.min(i * .008, .6) }} whileHover={{ scale: 1.5 }}
          className={`h-[22px] rounded-md ${j.status === 'active' ? 'pulse' : ''}`} style={{ background: hue[j.status], color: hue[j.status] }}><Link href={`/jobs/${j.id}`} className="block h-full w-full" aria-label={`Job ${j.id.slice(0, 8)} ${j.status}`} /></motion.div>)}</div>}</Spot>
    <form className="card mt-4 flex flex-wrap items-end gap-3" onSubmit={e => e.preventDefault()}>
      {([['duration ms', ms, setMs], ['planned failures', fail, setFail], ['delay seconds', delay, setDelay]] as const).map(([l, v, f]) => <label key={l} className="text-xs text-zinc-400">{l}<input className="input mt-1 block w-32" type="number" min={0} value={v} onChange={e => f(+e.target.value)} /></label>)}
      <button className="btn" onClick={() => submit('demo.sleep')}>Submit sleep job</button><button className="btn-ghost" onClick={() => submit('demo.flaky')}>Submit flaky job</button><button className="btn-ghost" onClick={burst}>Launch 20 jobs</button>{msg && <span className="text-sm text-zinc-300">{msg}</span>}</form>
    <div className="card mt-4"><div className="mb-2 flex justify-between"><p className="text-sm text-zinc-400">Recent jobs</p><Link className="text-sm text-rose-300" href="/jobs">View all</Link></div>
      <State loading={jobs.loading} err={jobs.err} empty={jobs.d?.length === 0 ? 'No jobs yet. Submit one above.' : ''} />
      {list.slice(0, 6).map((j: any, i: number) => <motion.div key={j.id} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * .04 }}><Link href={`/jobs/${j.id}`} className="flex items-center justify-between border-t border-white/5 py-2 text-sm"><span>{j.type} <span className="text-zinc-500">{j.id.slice(0, 8)}</span></span><Badge s={j.status} /></Link></motion.div>)}</div></Shell>;
}
