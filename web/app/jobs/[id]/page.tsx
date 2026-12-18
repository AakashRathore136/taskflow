'use client';
import { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { api, Badge, Shell, State, useApi } from '../../lib';
export default function JobPage() {
  const { id } = useParams<{ id: string }>(), router = useRouter();
  const [actionError, setActionError] = useState('');
  const j = useApi<any>(`/jobs/${id}`, 2000), logs = useApi<any[]>(`/jobs/${id}/logs`, 2000);
  if (!j.d) return <Shell title="Job"><State loading={j.loading} err={j.err} /></Shell>;
  const job = j.d;
  return <Shell title={job.type}>
    <div className="mb-4 flex flex-wrap items-center gap-3"><Badge s={job.status} /><span className="text-sm text-zinc-500">{job.id} · priority {job.priority} · max attempts {job.max_attempts}</span>
      {['queued', 'delayed', 'active'].includes(job.status) && <button className="btn-ghost" onClick={async () => { setActionError(''); const r = await api(`/jobs/${id}/cancel`, {}); if (r.ok) j.reload(); else setActionError(r.data?.error?.code ?? 'request_failed'); }}>Cancel</button>}
      {['failed', 'cancelled'].includes(job.status) && <button className="btn-ghost" onClick={async () => { setActionError(''); const r = await api(`/jobs/${id}/replay`, {}); if (r.ok) router.push(`/jobs/${r.data.id}`); else setActionError(r.data?.error?.code ?? 'request_failed'); }}>Replay</button>}</div>
    {actionError && <p className="mb-3 text-sm text-red-400" role="alert">Could not complete the job action: {actionError}</p>}
    {job.last_error && <p className="mb-3 text-sm text-red-400">{job.last_error}</p>}
    <div className="card"><p className="mb-2 text-sm text-zinc-400">Attempts</p><table className="w-full"><thead><tr><th className="th">#</th><th className="th">Status</th><th className="th">Started</th><th className="th">Finished</th><th className="th">Error</th></tr></thead><tbody>
      {job.attempts.map((a: any, i: number) => <tr key={a.id}><td className="td">{i + 1}</td><td className="td"><Badge s={a.status === 'succeeded' ? 'completed' : a.status === 'running' ? 'active' : a.status === 'lost' ? 'delayed' : a.status} /></td><td className="td">{new Date(a.started_at).toLocaleTimeString()}</td><td className="td">{a.finished_at ? new Date(a.finished_at).toLocaleTimeString() : '—'}</td><td className="td">{a.error ?? ''}</td></tr>)}</tbody></table>
      {job.attempts.length === 0 && <p className="text-sm text-zinc-500">No attempts yet.</p>}</div>
    <div className="card mt-4 font-mono text-xs"><p className="mb-2 font-sans text-sm text-zinc-400">Execution log</p>
      <State loading={logs.loading} err={logs.err} />
      {logs.d?.length === 0 && <p className="text-zinc-500">No log lines yet.</p>}{logs.d?.map((l, i) => <p key={i}><span className="text-zinc-500">{new Date(l.at).toLocaleTimeString()}</span> <span className={l.level === 'error' ? 'text-red-400' : 'text-sky-300'}>{l.level}</span> {l.message}</p>)}</div></Shell>;
}
