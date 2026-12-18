'use client';
import { useState } from 'react';
import { api, Shell, State, useApi } from '../lib';
export default function Keys() {
  const { d, err, loading, reload } = useApi<any[]>('/keys');
  const [name, setName] = useState(''), [fresh, setFresh] = useState(''), [actionError, setActionError] = useState('');
  return <Shell title="API keys">
    <form className="card mb-4 flex flex-wrap gap-2" onSubmit={async e => { e.preventDefault(); setActionError(''); const r = await api('/keys', { name: name.trim() }); if (r.ok) { setFresh(r.data.key); setName(''); reload(); } else setActionError(r.data?.error?.code ?? 'request_failed'); }}>
      <input className="input" aria-label="key name" placeholder="Key name" value={name} onChange={e => setName(e.target.value)} /><button className="btn" disabled={!name.trim()}>Create key</button></form>
    {actionError && <p className="mb-4 text-sm text-red-400" role="alert">Could not complete the key action: {actionError}</p>}
    {fresh && <p className="card mb-4 break-all font-mono text-sm" role="status">Copy this key now; it is shown only once: {fresh}</p>}
    <div className="card"><State loading={loading} err={err} empty={d?.length === 0 ? 'No API keys yet. Create one above to authenticate API requests.' : ''} />
      {d && d.length > 0 && <table className="w-full"><tbody>{d.map(k => <tr key={k.id}><td className="td">{k.name}</td><td className="td font-mono">{k.prefix}…</td><td className="td">{k.revoked_at ? 'revoked' : 'active'}</td>
        <td className="td">{!k.revoked_at && <button className="btn-ghost" onClick={async () => { setActionError(''); const r = await api(`/keys/${k.id}`, undefined, 'DELETE'); if (r.ok) reload(); else setActionError(r.data?.error?.code ?? 'request_failed'); }}>Revoke</button>}</td></tr>)}</tbody></table>}</div></Shell>;
}
