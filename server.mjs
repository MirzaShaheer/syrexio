// Local preview / any Node host: static files + POST /api/audit + /api/chat.
// Run: node server.mjs   (PORT env var optional, default 8765)
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runAudit, rateLimited } from './server/audit-core.mjs';
import { runChat, chatEnabled } from './server/chat-core.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = +process.env.PORT || 8765;
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.mp4': 'video/mp4', '.webm': 'video/webm', '.xml': 'application/xml', '.txt': 'text/plain', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.ico': 'image/x-icon' };
const BLOCK = /^\/(_src|server|api|netlify|node_modules|package\.json|server\.mjs)/;
// same security headers as production (vercel.json), so local testing catches policy problems early
const SEC = Object.fromEntries(JSON.parse(await fs.readFile(path.join(ROOT, 'vercel.json'), 'utf8')).headers.find(h => h.source === '/(.*)').headers.map(h => [h.key, h.value]));
delete SEC['Strict-Transport-Security']; SEC['Content-Security-Policy'] = SEC['Content-Security-Policy'].replace('; upgrade-insecure-requests', '');

http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/api/audit' && req.method === 'POST') {
    const ip = req.socket.remoteAddress || 'anon';
    if (rateLimited(ip, 30)) { res.writeHead(429, { 'Content-Type': 'application/json' }); return res.end('{"success":false,"message":"Too many scans."}'); }
    let b = ''; for await (const c of req) { b += c; if (b.length > 1e4) break; }
    let url; try { url = JSON.parse(b).url; } catch {}
    const out = await runAudit(url);
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify(out));
  }
  if (u.pathname === '/api/chat') {
    const send = (code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };
    if (req.method === 'GET') return send(200, { enabled: chatEnabled() });
    if (req.method !== 'POST') return send(405, { ok: false, message: 'Use POST.' });
    if (rateLimited('chat:' + (req.socket.remoteAddress || 'anon'), 20)) return send(429, { ok: false, message: 'Too many messages.' });
    let b = ''; for await (const c of req) { b += c; if (b.length > 1e5) break; }
    let msgs; try { msgs = JSON.parse(b).messages; } catch {}
    const out = await runChat(msgs);
    return send(out.status, out.body);
  }
  let p = decodeURIComponent(u.pathname); if (p.endsWith('/')) p += 'index.html';
  if (BLOCK.test(p)) p = '/404.html';
  const file = path.join(ROOT, path.normalize(p));
  if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  try {
    const data = await fs.readFile(file);
    res.writeHead(200, { ...SEC, 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' }); res.end(data);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(await fs.readFile(path.join(ROOT, '404.html')));
  }
}).listen(PORT, () => console.log(`Syrexio running at http://localhost:${PORT}`));
