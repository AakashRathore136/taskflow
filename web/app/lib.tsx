'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { animate, motion, useMotionValue } from 'framer-motion';
export async function api(path: string, body?: unknown, method = body === undefined ? 'GET' : 'POST') {
  let r: Response;
  try {
    r = await fetch('/api/v1' + path, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    return { ok: false, status: 0, data: { error: { code: 'network_error' } } };
  }
  return { ok: r.ok, status: r.status, data: await r.json().catch(() => null) };
}
export function useApi<T = any>(path: string, ms = 0) {
  const [d, setD] = useState<T | null>(null), [err, setErr] = useState(''), [loading, setL] = useState(true);
  const load = useCallback(async () => {
    const r = await api(path);
    if (r.status === 401) { location.href = '/login'; return; }
    if (r.ok) { setD(r.data); setErr(''); } else setErr(r.data?.error?.code ?? 'error');
    setL(false);
  }, [path]);
  useEffect(() => { load(); if (!ms) return; const t = setInterval(load, ms); return () => clearInterval(t); }, [load, ms]);
  return { d, err, loading, reload: load };
}
export const hue: Record<string, string> = { completed: '#34d399', failed: '#f87171', active: '#38bdf8', delayed: '#fbbf24', queued: '#c4b5fd', cancelled: '#a1a1aa' };
export const Badge = ({ s }: { s: string }) => { const c = hue[s] ?? '#a1a1aa';
  return <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium" style={{ color: c, background: c + '1a', border: `1px solid ${c}40` }}>
    <i className={`dot ${s === 'active' ? 'pulse' : ''}`} style={{ background: c, color: c, width: 6, height: 6 }} />{s}</span>; };
export const State = ({ loading, err, empty }: { loading: boolean; err: string; empty?: string }) =>
  loading ? <p className="text-zinc-500">Loading…</p> : err ? <p className="text-red-400">Error: {err}</p> : empty ? <p className="text-zinc-500">{empty}</p> : null;
export const Aurora = () => <div className="aurora" aria-hidden><i /><i /><i /></div>;
export function Counter({ to }: { to: number }) {
  const mv = useMotionValue(0), [v, setV] = useState(0);
  useEffect(() => { const c = animate(mv, to, { duration: .8, ease: 'easeOut', onUpdate: x => setV(Math.round(x)) }); return () => c.stop(); }, [to, mv]);
  return <>{v}</>;
}
export function Spot({ className = '', children }: { className?: string; children: React.ReactNode }) {
  return <motion.div whileHover={{ y: -3 }} transition={{ type: 'spring', stiffness: 300, damping: 20 }} className={`card spot ${className}`}
    onMouseMove={e => { const r = e.currentTarget.getBoundingClientRect(); e.currentTarget.style.setProperty('--x', `${e.clientX - r.left}px`); e.currentTarget.style.setProperty('--y', `${e.clientY - r.top}px`); }}>{children}</motion.div>;
}
export const Brand = () => <b className="flex items-center gap-2 text-lg tracking-tight"><span className="h-6 w-6 rounded-lg" style={{ background: 'conic-gradient(from 180deg,#f43f5e,#8b5cf6,#22d3ee,#f43f5e)' }} />TaskFlow</b>;
const nav = [['/', 'Dashboard'], ['/jobs', 'Jobs'], ['/workers', 'Workers'], ['/queues', 'Queues'], ['/keys', 'API keys'], ['/docs', 'API docs']];
export function Shell({ title, children }: { title: string; children: React.ReactNode }) {
  const p = usePathname(), [open, setOpen] = useState(false);
  return <div className="min-h-screen md:flex"><Aurora />
    <header className="flex items-center justify-between p-3 md:hidden"><Brand /><button aria-label="Toggle menu" className="btn-ghost" onClick={() => setOpen(!open)}>Menu</button></header>
    <aside className={`${open ? 'block' : 'hidden'} w-full shrink-0 p-4 md:sticky md:top-0 md:block md:h-screen md:w-60`}>
      <div className="mb-6 hidden md:block"><Brand /></div>
      <nav className="flex flex-col gap-1">{nav.map(([h, l]) => <Link key={h} href={h} onClick={() => setOpen(false)} className="relative rounded-xl px-3 py-2 text-sm">
        {p === h && <motion.span layoutId="pill" className="absolute inset-0 rounded-xl border border-white/10 bg-white/10" transition={{ type: 'spring', stiffness: 400, damping: 32 }} />}
        <span className={`relative ${p === h ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'}`}>{l}</span></Link>)}
        <button className="mt-4 rounded-xl px-3 py-2 text-left text-sm text-zinc-500 hover:text-zinc-300" onClick={async () => { await api('/auth/logout', {}); location.href = '/login'; }}>Log out</button></nav>
    </aside>
    <motion.main key={p} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .3 }} className="mx-auto w-full min-w-0 max-w-6xl p-5 md:p-8">
      <h1 className="grad-text mb-6 text-3xl font-semibold tracking-tight">{title}</h1>{children}</motion.main></div>;
}
