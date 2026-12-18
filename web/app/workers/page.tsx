'use client';
import { Shell, State, useApi } from '../lib';
export default function Workers() {
  const { d, err, loading } = useApi<any[]>('/admin/workers', 3000);
  return <Shell title="Workers"><div className="card"><State loading={loading} err={err === 'forbidden' ? 'Only TaskFlow administrators can view shared worker infrastructure. Ask your administrator for access.' : err} empty={d?.length === 0 ? 'No workers have reported a heartbeat.' : ''} />
    {d && d.length > 0 && <table className="w-full"><thead><tr><th className="th">Health</th><th className="th">Host</th><th className="th">Concurrency</th><th className="th">Last heartbeat</th></tr></thead><tbody>
      {d.map(w => <tr key={w.id}><td className="td"><span className={w.healthy ? 'text-emerald-400' : 'text-red-400'}>● {w.healthy ? 'healthy' : 'stale'}</span></td><td className="td">{w.hostname}</td><td className="td">{w.concurrency}</td><td className="td">{new Date(w.last_heartbeat).toLocaleTimeString()}</td></tr>)}</tbody></table>}</div></Shell>;
}
