// Netlify function: served at /api/audit via netlify.toml redirect
import { runAudit, rateLimited } from '../../server/audit-core.mjs';
export default async (req, context) => {
  if (req.method !== 'POST') return Response.json({ success: false, message: 'Use POST.' }, { status: 405 });
  if (rateLimited(context.ip || 'anon')) return Response.json({ success: false, message: 'Too many scans. Try again in a minute.' }, { status: 429 });
  const body = await req.json().catch(() => ({}));
  return Response.json(await runAudit(body.url), { headers: { 'Cache-Control': 'no-store' } });
};
export const config = { path: '/api/audit' };
