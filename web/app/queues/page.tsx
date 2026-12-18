'use client';
import { Shell, State, useApi } from '../lib';
export default function Queues() {
  const { d, err, loading } = useApi<Record<string, any>>('/admin/queue', 3000);
  return <Shell title="Queues"><State loading={loading} err={err === 'forbidden' ? 'Only TaskFlow administrators can view shared queue infrastructure. Ask your administrator for access.' : err} />
    {d && <><p className="mb-3 text-sm text-zinc-400">Redis queue counts across all users. Paused: {String(d.paused)}</p>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{Object.entries(d).filter(([, v]) => typeof v === 'number').map(([k, v]) => <div key={k} className="card"><p className="text-xs uppercase text-zinc-500">{k}</p><p className="text-3xl font-semibold">{v}</p></div>)}</div></>}</Shell>;
}
