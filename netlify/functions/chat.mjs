// Netlify function: served at /api/chat
import { runChat, chatEnabled } from '../../server/chat-core.mjs';
import { rateLimited } from '../../server/audit-core.mjs';
export default async (req, context) => {
  const h = { 'Cache-Control': 'no-store' };
  if (req.method === 'GET') return Response.json({ enabled: chatEnabled() }, { headers: h });
  if (req.method !== 'POST') return Response.json({ ok: false, message: 'Use POST.' }, { status: 405 });
  if (rateLimited('chat:' + (context.ip || 'anon'), 20)) return Response.json({ ok: false, message: 'Too many messages. Try again in a minute.' }, { status: 429 });
  const body = await req.json().catch(() => ({}));
  const out = await runChat(body.messages);
  return Response.json(out.body, { status: out.status, headers: h });
};
export const config = { path: '/api/chat' };
