// Vercel serverless function: GET /api/chat -> {enabled}, POST /api/chat {messages}
import { runChat, chatEnabled } from '../server/chat-core.mjs';
import { rateLimited } from '../server/audit-core.mjs';
export const config = { maxDuration: 60 };
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'GET') return res.status(200).json({ enabled: chatEnabled() });
  if (req.method !== 'POST') return res.status(405).json({ ok: false, message: 'Use POST.' });
  const ip = (req.headers['x-forwarded-for'] || '').split(',')[0] || 'anon';
  if (rateLimited('chat:' + ip, 20)) return res.status(429).json({ ok: false, message: 'Too many messages. Try again in a minute.' });
  let body = req.body || {};
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = {}; } }
  const out = await runChat(body.messages);
  res.status(out.status).json(out.body);
}
