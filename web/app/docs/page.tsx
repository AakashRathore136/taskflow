'use client';
import { Shell } from '../lib';
const rows = [['POST', '/auth/register, /auth/login, /auth/logout'], ['POST', '/jobs  (type, payload, priority, maxAttempts, timeoutMs, runAt; Idempotency-Key header)'], ['GET', '/jobs?status=&q=&limit=&offset='], ['GET', '/jobs/:id, /jobs/:id/logs'], ['POST', '/jobs/:id/cancel, /jobs/:id/replay'], ['GET', '/stats'], ['GET POST DELETE', '/keys (session only)'], ['GET', '/admin/queue, /admin/workers (admin only)'], ['GET', '/health/live, /health/ready']];
export default function Docs() {
  return <Shell title="API documentation"><p className="mb-3 text-sm text-zinc-400">Base path /api/v1. Authenticate with the x-api-key header or the session cookie. Errors look like {'{ "error": { "code" } }'}.</p>
    <div className="card"><table className="w-full"><tbody>{rows.map(([m, p]) => <tr key={p}><td className="td font-mono text-violet-300">{m}</td><td className="td font-mono">{p}</td></tr>)}</tbody></table></div>
    <pre className="card mt-4 text-xs">{`curl -X POST $HOST/api/v1/jobs \\\n  -H "x-api-key: tf_..." -H "content-type: application/json" \\\n  -H "Idempotency-Key: order-42" \\\n  -d '{"type":"demo.sleep","payload":{"ms":1000}}'`}</pre></Shell>;
}
