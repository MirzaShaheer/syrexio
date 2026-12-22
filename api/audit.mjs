// Vercel serverless function: POST /api/audit {url}
import { runAudit, rateLimited } from '../server/audit-core.mjs';
export const config = { maxDuration: 30 };
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ success: false, message: 'Use POST.' });
  const ip = (req.headers['x-forwarded-for'] || '').split(',')[0] || 'anon';
  if (rateLimited(ip)) return res.status(429).json({ success: false, message: 'Too many scans. Try again in a minute.' });
  let body = req.body || {};
  if (typeof body === 'string') { try { body = JSON.parse(body || '{}'); } catch { body = {}; } }
  const out = await runAudit(body.url);
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json(out);
}
