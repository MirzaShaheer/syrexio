// Syrexio site audit engine. Zero dependencies, Node 18+.
// runAudit(url) -> { success, report } | { success:false, message }
import dns from 'node:dns/promises';
import net from 'node:net';

const UA = 'Mozilla/5.0 (compatible; SyrexioAudit/1.0; +https://www.syrexio.com/audit.html)';
const MAX_BYTES = 3 * 1024 * 1024;
const TIMEOUT = 12000;

/* ---------- safety: only public hosts ---------- */
function isPrivateIp(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    const c = +ip.split('.')[2];
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224 ||
      (a === 192 && b === 0 && (c === 0 || c === 2)) || (a === 198 && (b === 18 || b === 19)) ||
      (a === 198 && b === 51 && c === 100) || (a === 203 && b === 0 && c === 113);
  }
  const v = ip.toLowerCase();
  if (v.startsWith('::ffff:')) return isPrivateIp(v.slice(7));
  if (v.startsWith('64:ff9b:')) return true;                       // NAT64 can reach IPv4 private space
  return v === '::1' || v === '::' || v.startsWith('fc') || v.startsWith('fd') || /^fe[89ab]/.test(v) || v.startsWith('fec') ||
    v.startsWith('2001:db8') || v.startsWith('ff');
}
async function assertPublic(u) {
  if (!/^https?:$/.test(u.protocol)) throw new Error('Only http and https addresses can be scanned.');
  if (u.port && !['80', '443'].includes(u.port)) throw new Error('Only standard web ports can be scanned.');
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) throw new Error('That address is not publicly reachable.');
  const addrs = net.isIP(host) ? [{ address: host }] : await dns.lookup(host, { all: true }).catch(() => { throw new Error(`Could not find ${host}. Check the spelling.`); });
  if (!addrs.length || addrs.some(a => isPrivateIp(a.address))) throw new Error('That address is not publicly reachable.');
}

export function normaliseUrl(input) {
  let v = String(input || '').trim();
  if (!v || v.length > 2048) return null;
  if (/[\s<>"'`]/.test(v)) return null;
  if (!/^https?:\/\//i.test(v)) v = 'https://' + v;
  try { const u = new URL(v); return u.hostname.includes('.') ? u : null; } catch { return null; }
}

async function readCapped(res) {
  const reader = res.body.getReader(); const chunks = []; let n = 0;
  for (;;) {
    const { done, value } = await reader.read(); if (done) break;
    n += value.length; chunks.push(value);
    if (n > MAX_BYTES) { reader.cancel(); break; }
  }
  return new TextDecoder().decode(Buffer.concat(chunks));
}

async function fetchFollow(start) {
  let u = start, redirects = 0, httpsUpgradeFailed = false;
  const t0 = performance.now();
  for (;;) {
    await assertPublic(u);
    let res;
    try {
      res = await fetch(u, { redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT), headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml', 'Accept-Encoding': 'br, gzip, deflate' } });
    } catch (e) {
      // https:// guessed by us but site only serves http
      if (u.protocol === 'https:' && redirects === 0 && !httpsUpgradeFailed) { httpsUpgradeFailed = true; u = new URL(u.href.replace(/^https:/, 'http:')); continue; }
      throw new Error(e.name === 'TimeoutError' ? 'The site took too long to respond.' : 'Could not connect to that site.');
    }
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
      if (++redirects > 6) throw new Error('Too many redirects.');
      u = new URL(res.headers.get('location'), u); continue;
    }
    const ttfb = performance.now() - t0;
    const html = await readCapped(res);
    return { res, url: u, html, ttfb, total: performance.now() - t0, redirects };
  }
}

async function probe(u) {
  try { const r = await fetch(u, { signal: AbortSignal.timeout(5000), headers: { 'User-Agent': UA } }); const t = r.ok ? (await r.text()).slice(0, 2000) : ''; return { ok: r.ok, text: t }; }
  catch { return { ok: false, text: '' }; }
}

/* ---------- tiny HTML helpers ---------- */
const attrs = (tag) => {
  const o = {}; const re = /([^\s=<>\/"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g; let m;
  const inner = tag.replace(/^<\s*[\w-]+/, '').replace(/\/?>$/, '');
  while ((m = re.exec(inner))) o[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? '';
  return o;
};
const tags = (html, name) => (html.match(new RegExp(`<${name}\\b[^>]*>`, 'gi')) || []).map(t => ({ raw: t, a: attrs(t) }));
const text = (s) => s.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
const kb = (b) => b < 1024 ? `${b} B` : `${Math.round(b / 1024)} KB`;

const C = (id, label, state, detail, fix, impact) => ({ id, label, state, detail, fix, impact });

/* ---------- the audit ---------- */
export async function runAudit(input) {
  const start = normaliseUrl(input);
  if (!start) return { success: false, message: 'Enter a valid website address, like yourcompany.com.' };
  let page;
  try { page = await fetchFollow(start); } catch (e) { return { success: false, message: e.message }; }
  const { res, url, ttfb, total, redirects } = page;
  const h = (k) => res.headers.get(k) || '';
  const ct = h('content-type');
  if (res.status >= 400) return { success: false, message: `The site answered with an error (HTTP ${res.status}).` };
  if (ct && !/html/i.test(ct)) return { success: false, message: 'That address does not return a web page.' };

  const raw = page.html;
  const html = raw.replace(/<!--[\s\S]*?-->/g, '');
  const noScript = html.replace(/<script\b[\s\S]*?<\/script>/gi, '').replace(/<style\b[\s\S]*?<\/style>/gi, '');
  const headEnd = html.search(/<\/head>/i);
  const head = headEnd > 0 ? html.slice(0, headEnd) : html.slice(0, 20000);
  const htmlBytes = Buffer.byteLength(raw);
  const isHttps = url.protocol === 'https:';

  const scripts = tags(html, 'script'), links = tags(html, 'link'), metas = tags(html, 'meta'), imgs = tags(noScript, 'img');
  const meta = (n) => metas.find(m => (m.a.name || m.a.property || '').toLowerCase() === n)?.a.content ?? null;
  const extScripts = scripts.filter(s => s.a.src), styles = links.filter(l => /stylesheet/i.test(l.a.rel || ''));
  const headScripts = tags(head, 'script').filter(s => s.a.src && !('async' in s.a) && !('defer' in s.a) && (s.a.type || '') !== 'module');
  const enc = h('content-encoding');
  const cache = h('cache-control');

  const [robots, sitemap] = await Promise.all([probe(new URL('/robots.txt', url)), probe(new URL('/sitemap.xml', url))]);

  /* SPEED */
  const speed = [];
  speed.push(C('ttfb', 'Server response time', ttfb < 600 ? 'pass' : ttfb < 1500 ? 'warn' : 'fail', `First byte arrived in ${Math.round(ttfb)} ms.`, 'Add a CDN or edge caching and reduce server work before the first byte.', 3));
  speed.push(C('compression', 'Text compression', enc ? 'pass' : htmlBytes < 2048 ? 'pass' : 'fail', enc ? `Served with ${enc}.` : 'HTML is sent uncompressed.', 'Turn on Brotli or gzip at the server or CDN.', 2));
  speed.push(C('html-size', 'Lean HTML document', htmlBytes < 120e3 ? 'pass' : htmlBytes < 350e3 ? 'warn' : 'fail', `HTML weighs ${kb(htmlBytes)} before assets.`, 'Move inline data, SVG sprites and unused markup out of the initial document.', 1));
  speed.push(C('blocking', 'No render-blocking scripts', headScripts.length === 0 ? 'pass' : headScripts.length <= 2 ? 'warn' : 'fail', headScripts.length ? `${headScripts.length} script${headScripts.length > 1 ? 's' : ''} in <head> block rendering.` : 'Head scripts load without blocking paint.', 'Add async or defer to scripts in the head.', 2));
  const reqs = extScripts.length + styles.length;
  speed.push(C('requests', 'Asset request count', reqs <= 15 ? 'pass' : reqs <= 35 ? 'warn' : 'fail', `${extScripts.length} scripts and ${styles.length} stylesheets requested.`, 'Bundle files and remove unused plugins and third-party tags.', 1));
  const lazyable = imgs.slice(2);
  const lazyOk = lazyable.filter(i => (i.a.loading || '').toLowerCase() === 'lazy').length;
  speed.push(C('lazy', 'Lazy-loaded images', lazyable.length === 0 ? 'pass' : lazyOk / lazyable.length >= .6 ? 'pass' : lazyOk > 0 ? 'warn' : 'fail', lazyable.length ? `${lazyOk} of ${lazyable.length} below-the-fold images are lazy-loaded.` : 'Few images in the initial HTML.', 'Add loading="lazy" to images below the fold.', 1));
  speed.push(C('cache', 'Caching headers', cache ? 'pass' : 'warn', cache ? `Cache-Control: ${cache.slice(0, 60)}` : 'No Cache-Control header on the page.', 'Set Cache-Control so browsers and CDNs can reuse responses.', 1));
  speed.push(C('redirects', 'Redirect chain', redirects === 0 ? 'pass' : redirects === 1 ? 'pass' : redirects === 2 ? 'warn' : 'fail', redirects ? `${redirects} redirect${redirects > 1 ? 's' : ''} before the page loaded.` : 'No redirects.', 'Link straight to the final URL to avoid extra round trips.', 1));

  /* SEO */
  const seo = [];
  const title = text((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [, ''])[1]);
  seo.push(C('title', 'Page title', !title ? 'fail' : title.length >= 15 && title.length <= 65 ? 'pass' : 'warn', title ? `"${title.slice(0, 70)}" (${title.length} chars)` : 'No <title> found.', 'Write a unique 30 to 60 character title with your main keyword.', 3));
  const desc = meta('description');
  seo.push(C('description', 'Meta description', !desc ? 'fail' : desc.length >= 70 && desc.length <= 170 ? 'pass' : 'warn', desc ? `${desc.length} characters.` : 'No meta description found.', 'Add a 120 to 160 character description that earns the click.', 2));
  const h1s = (noScript.match(/<h1\b/gi) || []).length;
  seo.push(C('h1', 'Single H1 heading', h1s === 1 ? 'pass' : h1s === 0 ? 'fail' : 'warn', `${h1s} H1 heading${h1s === 1 ? '' : 's'} on the page.`, 'Use exactly one H1 that says what the page is about.', 2));
  const canonical = links.find(l => (l.a.rel || '').toLowerCase() === 'canonical');
  seo.push(C('canonical', 'Canonical URL', canonical ? 'pass' : 'warn', canonical ? 'Canonical link tag found.' : 'No canonical link tag.', 'Add a canonical tag so search engines index the right URL.', 1));
  const og = meta('og:title') && meta('og:image');
  seo.push(C('social', 'Social share preview', og ? 'pass' : meta('og:title') || meta('og:image') ? 'warn' : 'fail', og ? 'Open Graph title and image set.' : 'Missing Open Graph title or image.', 'Add og:title, og:description and og:image so shared links look professional.', 1));
  const robotsMeta = (meta('robots') || '') + ' ' + h('x-robots-tag');
  seo.push(C('indexable', 'Indexable by search engines', /noindex/i.test(robotsMeta) ? 'fail' : 'pass', /noindex/i.test(robotsMeta) ? 'A noindex directive hides this page from search.' : 'No noindex directive found.', 'Remove noindex from pages you want to rank.', 3));
  seo.push(C('schema', 'Structured data', /application\/ld\+json/i.test(html) ? 'pass' : 'warn', /application\/ld\+json/i.test(html) ? 'JSON-LD structured data found.' : 'No JSON-LD structured data.', 'Add schema.org markup to qualify for rich results.', 1));
  seo.push(C('robots', 'robots.txt', robots.ok && !/<html/i.test(robots.text) ? 'pass' : 'warn', robots.ok ? 'robots.txt is present.' : 'No robots.txt found.', 'Publish a robots.txt that points crawlers to your sitemap.', 1));
  seo.push(C('sitemap', 'XML sitemap', (sitemap.ok && /<(urlset|sitemapindex)/i.test(sitemap.text)) || /sitemap:/i.test(robots.text) ? 'pass' : 'warn', sitemap.ok || /sitemap:/i.test(robots.text) ? 'Sitemap found.' : 'No sitemap.xml found.', 'Generate an XML sitemap and submit it in Google Search Console.', 1));

  /* ACCESSIBILITY */
  const a11y = [];
  const htmlTag = tags(html, 'html')[0];
  a11y.push(C('lang', 'Document language', htmlTag?.a.lang ? 'pass' : 'fail', htmlTag?.a.lang ? `lang="${htmlTag.a.lang}"` : 'No lang attribute on <html>.', 'Set the lang attribute so screen readers use the right voice.', 2));
  const noAlt = imgs.filter(i => !('alt' in i.a)).length;
  a11y.push(C('alt', 'Image alt text', imgs.length === 0 || noAlt === 0 ? 'pass' : noAlt / imgs.length < .2 ? 'warn' : 'fail', imgs.length ? `${imgs.length - noAlt} of ${imgs.length} images have alt text.` : 'No images in the initial HTML.', 'Describe every meaningful image with alt text; use alt="" for decorative ones.', 3));
  const vp = meta('viewport');
  a11y.push(C('viewport', 'Mobile viewport', vp && /width=device-width/i.test(vp) ? 'pass' : 'fail', vp ? 'Responsive viewport tag found.' : 'No responsive viewport tag.', 'Add <meta name="viewport" content="width=device-width, initial-scale=1">.', 2));
  const noZoom = vp && (/user-scalable\s*=\s*(no|0)/i.test(vp) || /maximum-scale\s*=\s*1(\.0)?\b/i.test(vp));
  a11y.push(C('zoom', 'Pinch-to-zoom allowed', noZoom ? 'fail' : 'pass', noZoom ? 'Zooming is disabled.' : 'Visitors can zoom freely.', 'Remove user-scalable=no and maximum-scale=1 so low-vision visitors can zoom.', 2));
  const hasMain = /<main\b|role=["']main["']/i.test(noScript);
  a11y.push(C('landmark', 'Main landmark', hasMain ? 'pass' : 'warn', hasMain ? '<main> landmark found.' : 'No <main> landmark found.', 'Wrap primary content in <main> so assistive tech can jump to it.', 1));
  const noDim = imgs.filter(i => !(i.a.width && i.a.height) && !/aspect-ratio|width/i.test(i.a.style || '')).length;
  a11y.push(C('dimensions', 'Images reserve their space', imgs.length === 0 || noDim === 0 ? 'pass' : noDim / imgs.length < .3 ? 'warn' : 'fail', imgs.length ? `${imgs.length - noDim} of ${imgs.length} images declare width and height.` : 'No images in the initial HTML.', 'Give images width and height to stop the layout jumping while loading.', 1));
  const inputs = tags(noScript, 'input').filter(i => !/hidden|submit|button|image|reset/i.test(i.a.type || '')).concat(tags(noScript, 'textarea'), tags(noScript, 'select'));
  const labelFor = new Set(tags(noScript, 'label').map(l => l.a.for).filter(Boolean));
  const unlabelled = inputs.filter(i => !i.a['aria-label'] && !i.a['aria-labelledby'] && !(i.a.id && labelFor.has(i.a.id)) && !i.a.title).length;
  a11y.push(C('labels', 'Form fields have labels', inputs.length === 0 || unlabelled === 0 ? 'pass' : unlabelled <= 1 ? 'warn' : 'fail', inputs.length ? `${inputs.length - unlabelled} of ${inputs.length} fields are labelled.` : 'No form fields in the initial HTML.', 'Connect every field to a <label> or give it an aria-label.', 2));
  const anchors = (noScript.match(/<a\b[^>]*>[\s\S]*?<\/a>/gi) || []);
  const emptyLinks = anchors.filter(a => !text(a) && !/aria-label|title=|<img[^>]+alt=["'][^"']+/i.test(a)).length;
  a11y.push(C('links', 'Links have discernible text', emptyLinks === 0 ? 'pass' : emptyLinks <= 2 ? 'warn' : 'fail', anchors.length ? `${emptyLinks} of ${anchors.length} links have no readable text.` : 'No links in the initial HTML.', 'Give icon-only links an aria-label describing where they go.', 1));

  /* SECURITY */
  const sec = [];
  sec.push(C('https', 'Served over HTTPS', isHttps ? 'pass' : 'fail', isHttps ? 'Connection is encrypted.' : 'The page loads over plain HTTP.', 'Install a TLS certificate and redirect all HTTP traffic to HTTPS.', 3));
  sec.push(C('hsts', 'Strict Transport Security', h('strict-transport-security') ? 'pass' : 'warn', h('strict-transport-security') ? 'HSTS header set.' : 'No HSTS header.', 'Send Strict-Transport-Security so browsers always use HTTPS.', 2));
  const csp = h('content-security-policy');
  sec.push(C('csp', 'Content Security Policy', csp ? 'pass' : 'warn', csp ? 'CSP header set.' : 'No Content-Security-Policy header.', 'Add a CSP to limit where scripts can load from and block injection.', 2));
  sec.push(C('nosniff', 'MIME sniffing protection', /nosniff/i.test(h('x-content-type-options')) ? 'pass' : 'warn', /nosniff/i.test(h('x-content-type-options')) ? 'X-Content-Type-Options: nosniff' : 'Missing X-Content-Type-Options.', 'Send X-Content-Type-Options: nosniff.', 1));
  const framing = h('x-frame-options') || /frame-ancestors/i.test(csp);
  sec.push(C('framing', 'Clickjacking protection', framing ? 'pass' : 'warn', framing ? 'Framing is restricted.' : 'The page can be embedded by any site.', 'Send X-Frame-Options: SAMEORIGIN or a CSP frame-ancestors rule.', 1));
  sec.push(C('referrer', 'Referrer policy', h('referrer-policy') || meta('referrer') ? 'pass' : 'warn', h('referrer-policy') ? `Referrer-Policy: ${h('referrer-policy')}` : 'No referrer policy set.', 'Send Referrer-Policy: strict-origin-when-cross-origin.', 1));
  const mixed = isHttps ? (html.match(/<(?:script|img|iframe|link|source|video|audio)\b[^>]+(?:src|href)=["']http:\/\//gi) || []).length : 0;
  sec.push(C('mixed', 'No mixed content', mixed === 0 ? 'pass' : 'fail', mixed ? `${mixed} resource${mixed > 1 ? 's' : ''} load over insecure HTTP.` : 'All resources load securely.', 'Load every script, image and stylesheet over HTTPS.', 2));
  const leak = [h('server'), h('x-powered-by')].filter(v => /\d/.test(v));
  sec.push(C('leak', 'Server version hidden', leak.length ? 'warn' : 'pass', leak.length ? `Headers reveal: ${leak.join(', ').slice(0, 60)}` : 'No software versions exposed.', 'Hide version numbers in Server and X-Powered-By headers.', 1));

  const score = (checks) => {
    const w = checks.reduce((s, c) => s + c.impact, 0);
    const got = checks.reduce((s, c) => s + c.impact * (c.state === 'pass' ? 1 : c.state === 'warn' ? .5 : 0), 0);
    return Math.round((got / w) * 100);
  };
  const categories = [
    { id: 'speed', label: 'Speed', checks: speed }, { id: 'seo', label: 'SEO', checks: seo },
    { id: 'a11y', label: 'Accessibility', checks: a11y }, { id: 'security', label: 'Security', checks: sec }
  ].map(c => ({ ...c, score: score(c.checks) }));
  const overall = Math.round(categories.reduce((s, c) => s + c.score, 0) / categories.length);

  return {
    success: true,
    report: {
      url: url.href, host: url.hostname, status: res.status, overall,
      metrics: { ttfb: Math.round(ttfb), total: Math.round(total), htmlBytes, scripts: extScripts.length, stylesheets: styles.length, images: imgs.length, redirects },
      categories, scannedAt: new Date().toISOString()
    }
  };
}

/* simple per-IP rate limit (per warm instance) */
const hits = new Map();
export function rateLimited(ip, max = 12, windowMs = 60_000) {
  const now = Date.now(); const arr = (hits.get(ip) || []).filter(t => now - t < windowMs);
  arr.push(now); hits.set(ip, arr);
  if (hits.size > 5000) hits.clear();
  return arr.length > max;
}
