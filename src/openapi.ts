const J = { 'application/json': { schema: { type: 'object' } } };
const ep = (summary: string, auth: string, body = false, params: string[] = []) => ({ summary, security: auth === 'none' ? [] : [{ [auth]: [] }],
  ...(body ? { requestBody: { content: J } } : {}), parameters: params.map(p => ({ name: p, in: p === 'id' ? 'path' : 'query', required: p === 'id', schema: { type: 'string' } })),
  responses: { '200': { description: 'OK', content: J }, '400': { description: 'invalid_request' }, '401': { description: 'unauthorized' }, '429': { description: 'rate_limited' } } });
export const spec = {
  openapi: '3.0.3', info: { title: 'TaskFlow API', version: '0.1.0', description: 'At-least-once background job processing. Errors: { "error": { "code" } }.' },
  servers: [{ url: '/api/v1' }],
  components: { securitySchemes: { apiKey: { type: 'apiKey', in: 'header', name: 'x-api-key' }, session: { type: 'apiKey', in: 'cookie', name: 'sid' } } },
  paths: {
    '/auth/register': { post: ep('Create account; returns an API key once', 'none', true) },
    '/auth/login': { post: ep('Start a session (sets the sid cookie)', 'none', true) },
    '/auth/logout': { post: ep('End the session', 'session') },
    '/jobs': { post: ep('Submit a job (Idempotency-Key header optional; runAt schedules)', 'apiKey', true), get: ep('List jobs (status, q, limit, offset)', 'apiKey', false, ['status', 'q', 'limit', 'offset']) },
    '/jobs/{id}': { get: ep('Job with attempts', 'apiKey', false, ['id']) },
    '/jobs/{id}/logs': { get: ep('Execution logs', 'apiKey', false, ['id']) },
    '/jobs/{id}/cancel': { post: ep('Cancel a queued, delayed or active job (409 otherwise)', 'apiKey', true, ['id']) },
    '/jobs/{id}/replay': { post: ep('Copy a failed or cancelled job into a new job', 'apiKey', true, ['id']) },
    '/stats': { get: ep('Job counts by status for the caller', 'apiKey') },
    '/keys': { get: ep('List API keys (session only)', 'session'), post: ep('Create an API key, shown once (session only)', 'session', true) },
    '/keys/{id}': { delete: ep('Revoke an API key (session only)', 'session', false, ['id']) },
    '/admin/queue': { get: ep('Queue counts (admin only)', 'apiKey') },
    '/admin/workers': { get: ep('Worker heartbeats (admin only)', 'apiKey') },
  },
};
