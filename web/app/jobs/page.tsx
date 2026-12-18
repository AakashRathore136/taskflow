'use client';
import { useState } from 'react';
import Link from 'next/link';
import { api, Badge, Shell, State, useApi } from '../lib';
const PER = 15;
export default function Jobs() {
  const [q, setQ] = useState(''), [status, setStatus] = useState(''), [page, setPage] = useState(0);
  const [actionError, setActionError] = useState('');
  const { d, err, loading, reload } = useApi<any[]>(`/jobs?limit=${PER + 1}&offset=${page * PER}&q=${encodeURIComponent(q)}&status=${status}`, 2000);
  const rows = (d ?? []).slice(0, PER);
  return <Shell title="Jobs">
    <div className="mb-3 flex flex-wrap gap-2"><input className="input w-56" aria-label="search" placeholder="Search type or ID" value={q} onChange={e => { setQ(e.target.value); setPage(0); }} />
      <select className="input" aria-label="status filter" value={status} onChange={e => { setStatus(e.target.value); setPage(0); }}><option value="">all statuses</option>{['queued', 'delayed', 'active', 'completed', 'failed', 'cancelled'].map(s => <option key={s}>{s}</option>)}</select></div>
    <div className="card"><State loading={loading} err={err} empty={d && rows.length === 0 ? 'No jobs match.' : ''} />
      {actionError && <p className="mb-3 text-sm text-red-400" role="alert">Could not complete the job action: {actionError}</p>}
      {rows.length > 0 && <table className="w-full"><thead><tr><th className="th">ID</th><th className="th">Type</th><th className="th">Status</th><th className="th">Created</th><th className="th" /></tr></thead><tbody>
        {rows.map(j => <tr key={j.id}><td className="td"><Link className="text-violet-300" href={`/jobs/${j.id}`}>{j.id.slice(0, 8)}</Link></td><td className="td">{j.type}</td><td className="td"><Badge s={j.status} /></td><td className="td">{new Date(j.created_at).toLocaleString()}</td>
          <td className="td">{['queued', 'delayed', 'active'].includes(j.status) && <button className="btn-ghost" onClick={async () => { setActionError(''); const r = await api(`/jobs/${j.id}/cancel`, {}); if (r.ok) reload(); else setActionError(r.data?.error?.code ?? 'request_failed'); }}>Cancel</button>}
            {['failed', 'cancelled'].includes(j.status) && <button className="btn-ghost" onClick={async () => { setActionError(''); const r = await api(`/jobs/${j.id}/replay`, {}); if (r.ok) reload(); else setActionError(r.data?.error?.code ?? 'request_failed'); }}>Replay</button>}</td></tr>)}</tbody></table>}</div>
    <div className="mt-3 flex items-center gap-3"><button className="btn-ghost" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button><span className="text-sm text-zinc-400">Page {page + 1}</span><button className="btn-ghost" disabled={(d?.length ?? 0) <= PER} onClick={() => setPage(page + 1)}>Next</button></div></Shell>;
}
