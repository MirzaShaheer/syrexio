/* =========================================================
   Syrexio — site behaviour
   ========================================================= */
(() => {
  'use strict';

  /* ---------- CONFIG: edit these before going live ---------- */
  const CONFIG = {
    email: 'hello@syrexio.com',
    // POST endpoint for leads (Formspree, Web3Forms, Basin, your own API...).
    // Leave empty to fall back to opening the visitor's email app with the brief pre-filled.
    formEndpoint: '',
    // Site scanner endpoint (server/audit-core.mjs; runs on Vercel, Netlify or `node server.mjs`).
    auditEndpoint: '/api/audit'
  };

  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- background: warp drive ----------
     Stars stream toward the viewer; the mouse steers (fine pointers), scrolling speeds the ship up.
     Each section brings one fly-by, alternating comet / nebula, never more than one on screen. */
  (() => {
    const cv = document.createElement('canvas');
    cv.className = 'starfield'; cv.setAttribute('aria-hidden', 'true');
    document.body.prepend(cv);
    const ctx = cv.getContext('2d');
    const steer = matchMedia('(pointer: fine)').matches;
    const rnd = (a, b) => a + Math.random() * (b - a), clamp = (v) => Math.max(0, Math.min(1, v));
    let W, H, dpr, f, stars = [], speed = .12, boost = 0, mx = 0, my = 0, tmx = 0, tmy = 0, raf = 0, last = 0, lastY = scrollY;
    const spawn = (any) => { const sx = W / f * .62, sy = H / f * .62; return { x: rnd(-sx, sx), y: rnd(-sy, sy), z: any ? rnd(.04, 1) : rnd(.9, 1), c: Math.random() }; };
    const make = () => {
      dpr = Math.min(devicePixelRatio || 1, 1.5); W = innerWidth; H = innerHeight;
      cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      f = Math.min(W, H) * .55;
      stars = Array.from({ length: Math.round(Math.min(W < 760 ? 500 : 1100, W * H / 1500)) }, () => spawn(true));
    };
    const glow = (x, y, r, col) => { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); };

    // nebula sprite: built once, on first use
    let NEB = null;
    const buildNebula = () => {
      const S = 200, c = document.createElement('canvas'); c.width = c.height = S;
      const g = c.getContext('2d'), img = g.createImageData(S, S);
      let seed = 31; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      const oct = []; for (let o = 0; o < 5; o++) { const n = 3 << o, gr = new Float32Array(n * n); for (let i = 0; i < n * n; i++) gr[i] = R(); oct.push([n, gr]); }
      const sm = t => t * t * (3 - 2 * t);
      const noise = (u, v, sh) => {
        let val = 0, amp = .5, tot = 0;
        for (const [n, gr] of oct) {
          const fx = (u + sh) * n, fy = (v + sh * .7) * n, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = sm(fx - x0), ty = sm(fy - y0);
          const X0 = x0 % n, Y0 = y0 % n, X1 = (X0 + 1) % n, Y1 = (Y0 + 1) % n;
          val += amp * ((gr[Y0 * n + X0] * (1 - tx) + gr[Y0 * n + X1] * tx) * (1 - ty) + (gr[Y1 * n + X0] * (1 - tx) + gr[Y1 * n + X1] * tx) * ty);
          tot += amp; amp *= .5;
        }
        return val / tot;
      };
      const L = [[[130, 90, 255], 0, .42, 2.4], [[60, 175, 255], .37, .46, 2.6], [[255, 100, 205], .71, .52, 3]];
      for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
        const u = i / S, v = j / S, d = Math.hypot(u - .5, v - .5) * 2, fall = clamp(1 - d * d * 1.1);
        let r = 0, gg = 0, b = 0, a = 0;
        for (const [rgb, sh, lo, con] of L) { const n = clamp((noise(u, v, sh) - lo) * con) * fall; r += rgb[0] * n; gg += rgb[1] * n; b += rgb[2] * n; a += n; }
        const k = (j * S + i) * 4, m = Math.max(a, .001);
        img.data[k] = r / m; img.data[k + 1] = gg / m; img.data[k + 2] = b / m; img.data[k + 3] = clamp(a * .9) * 255;
      }
      g.putImageData(img, 0, 0); NEB = c;
    };

    // one fly-by at a time, with a pause between them
    let fly = null, nextOk = 0;
    const launch = (type) => {
      const now = performance.now();
      if (fly || now < nextOk || reduce || document.hidden) return false;
      if (type === 'nebula') {
        if (!NEB) buildNebula();
        const s = Math.random() < .5 ? -1 : 1;
        fly = { type, x: s * rnd(.15, .35) * Math.max(1, W / H), y: rnd(-.1, .1), z: 2.6 };
      } else {
        const s = Math.random() < .5 ? 1 : -1;
        fly = { type: 'comet', sx: s > 0 ? -.08 : 1.08, sy: rnd(.06, .26), ex: s > 0 ? 1.12 : -.12, ey: rnd(.36, .58), t: 0, dur: 3.4 };
      }
      return true;
    };
    const drawFly = (dt, cx, cy) => {
      const o = fly; if (!o) return;
      ctx.globalCompositeOperation = 'lighter';
      if (o.type === 'comet') {
        o.t += dt * (1 + speed * .5); const p = o.t / o.dur;
        if (p >= 1) { fly = null; nextOk = performance.now() + 5000; return; }
        const x = (o.sx + (o.ex - o.sx) * p) * W, y = (o.sy + (o.ey - o.sy) * p) * H;
        const ang = Math.atan2((o.ey - o.sy) * H, (o.ex - o.sx) * W), L = Math.min(W, H) * .3, a = Math.sin(p * Math.PI) * .85;
        const tx = x - Math.cos(ang) * L, ty = y - Math.sin(ang) * L;
        const tg = ctx.createLinearGradient(x, y, tx, ty); tg.addColorStop(0, 'rgba(200,235,255,.9)'); tg.addColorStop(.3, 'rgba(120,180,255,.35)'); tg.addColorStop(1, 'rgba(150,110,255,0)');
        ctx.globalAlpha = a; ctx.strokeStyle = tg; ctx.lineCap = 'round';
        for (let i = 0; i < 3; i++) { ctx.lineWidth = 5 - i * 1.6; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(tx + Math.sin(ang) * (i - 1) * 12, ty - Math.cos(ang) * (i - 1) * 12); ctx.stroke(); }
        glow(x, y, 28, 'rgba(210,240,255,.85)'); glow(x, y, 80, 'rgba(120,180,255,.16)');
      } else {
        o.z -= .2 * dt * (1 + speed * 1.2);
        if (o.z < .12) { fly = null; nextOk = performance.now() + 5000; return; }
        const sx = cx + o.x / o.z * f, sy = cy + o.y / o.z * f, r = 1.5 / o.z * f;
        const a = clamp((2.6 - o.z) / .5) * clamp((o.z - .12) / .25);
        ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = a * .7;
        ctx.drawImage(NEB, sx - r, sy - r, r * 2, r * 2);
        const wash = clamp((1 - o.z) / .7) * clamp((o.z - .12) / .3);
        if (wash > 0) { ctx.globalAlpha = wash * .3; glow(W / 2, H / 2, Math.max(W, H) * .8, 'rgba(140,100,255,.6)'); }
      }
      ctx.globalAlpha = 1;
    };

    const draw = (dt) => {
      ctx.clearRect(0, 0, W, H);
      mx += (tmx - mx) * Math.min(1, dt * 3); my += (tmy - my) * Math.min(1, dt * 3);
      const target = reduce ? 0 : .12 + boost * .6;   // scrolling adds at most ~2.5x cruise speed
      speed += (target - speed) * Math.min(1, dt * 1.2); boost *= Math.pow(.35, dt);
      const cx = W / 2 - mx * W * .08, cy = H / 2 - my * H * .08;
      drawFly(dt, cx, cy);
      ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
      for (let i = 0; i < stars.length; i++) {
        const s = stars[i], pz = s.z; s.z -= speed * dt * .45;
        if (s.z <= .03) { stars[i] = spawn(false); continue; }
        const sx = cx + s.x / s.z * f, sy = cy + s.y / s.z * f;
        if (sx < -80 || sx > W + 80 || sy < -80 || sy > H + 80) { stars[i] = spawn(false); continue; }
        const px = cx + s.x / pz * f, py = cy + s.y / pz * f, k = 1 + speed * 7, a = Math.min(1, (1 - s.z) * 1.5);
        ctx.strokeStyle = s.c < .12 ? `rgba(205,170,255,${a})` : s.c < .2 ? `rgba(140,230,255,${a})` : `rgba(215,232,255,${a})`;
        ctx.lineWidth = Math.max(.6, (1 - s.z) * 2.2);
        ctx.beginPath(); ctx.moveTo(sx - (sx - px) * k - .01, sy - (sy - py) * k); ctx.lineTo(sx, sy); ctx.stroke();
      }
      ctx.globalCompositeOperation = 'source-over';
    };
    const loop = (t) => { const dt = last ? Math.min(.05, (t - last) / 1000) : .016; last = t; draw(dt); raf = requestAnimationFrame(loop); };
    make();
    if (reduce) { draw(.016); }
    else {
      raf = requestAnimationFrame(loop);
      document.addEventListener('visibilitychange', () => { cancelAnimationFrame(raf); last = 0; if (!document.hidden) raf = requestAnimationFrame(loop); });
      if (steer) addEventListener('pointermove', (e) => { tmx = e.clientX / W * 2 - 1; tmy = e.clientY / H * 2 - 1; }, { passive: true });
      addEventListener('scroll', () => { boost = Math.min(.3, boost + Math.abs(scrollY - lastY) / 4000); lastY = scrollY; }, { passive: true });
      // sections alternate comet / nebula; each fires when you arrive (retries briefly if another is still on screen)
      const secs = [...document.querySelectorAll('main > section, body > section')].filter(sc => sc.offsetHeight > 200);
      secs.forEach((sec, i) => {
        const type = i % 2 ? 'nebula' : 'comet'; let tries = 0, timer = 0;
        const attempt = () => { if (launch(type)) return; if (++tries < 6) timer = setTimeout(attempt, 1500); };
        new IntersectionObserver(([e]) => {
          clearTimeout(timer);
          if (e.isIntersecting) { tries = 0; timer = setTimeout(attempt, 600); }
        }, { threshold: Math.min(.4, innerHeight / sec.offsetHeight * .4) }).observe(sec);
      });
    }
    let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { make(); if (reduce) draw(.016); }, 150); });
  })();
  const fine = matchMedia('(pointer: fine)').matches;
  const store = {
    get(k){ try { return JSON.parse(sessionStorage.getItem(k)); } catch { return null; } },
    set(k,v){ try { sessionStorage.setItem(k, JSON.stringify(v)); } catch {} }
  };

  /* ---------- toast ---------- */
  const toast = (msg) => {
    let t = $('.toast');
    if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role','status'); document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('on');
    clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 4200);
  };

  /* ---------- lead delivery ---------- */
  async function sendLead(kind, data) {
    const payload = { kind, page: location.pathname, submittedAt: new Date().toISOString(), ...data };
    if (CONFIG.formEndpoint) {
      const r = await fetch(CONFIG.formEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ _subject: `Syrexio · ${kind}`, ...payload })
      });
      if (!r.ok) throw new Error('send failed');
      return 'sent';
    }
    const body = Object.entries(data).filter(([,v]) => v && String(v).trim())
      .map(([k,v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : v}`).join('\n');
    location.href = `mailto:${CONFIG.email}?subject=${encodeURIComponent('Syrexio · ' + kind)}&body=${encodeURIComponent(body)}`;
    return 'mailto';
  }
  const validEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());

  /* ---------- load, year ---------- */
  (window.sxReady || Promise.resolve()).then(() => requestAnimationFrame(() => setTimeout(() => document.documentElement.classList.add('loaded'), 60)));
  $$('form[data-nosubmit]').forEach(f => f.addEventListener('submit', e => e.preventDefault()));
  $$('[data-year]').forEach(el => el.textContent = new Date().getFullYear());

  /* ---------- header, progress, to-top, fab ---------- */
  const hdr = $('.hdr'), prog = $('.progress'), totop = $('.totop'), fab = $('.fab');
  let lastY = 0, travel = 0;
  const onScroll = () => {
    const y = scrollY, h = document.documentElement.scrollHeight - innerHeight;
    hdr && hdr.classList.toggle('scrolled', y > 20);
    // hide/show only after a clear run in one direction, so slow or auto scrolling (a few px per frame) can't flicker it
    const d = y - lastY;
    if (d && Math.sign(d) !== Math.sign(travel)) travel = 0;
    travel += d;
    if (hdr) {
      if (y <= 500 || travel < -24 || document.body.classList.contains('menu-open')) hdr.classList.remove('hide');
      else if (travel > 24) hdr.classList.add('hide');
    }
    lastY = y;
    if (prog) prog.style.width = (h > 0 ? (y / h) * 100 : 0) + '%';
    totop && totop.classList.toggle('on', y > 900);
    if (fab) {
      const brief = $('#brief');
      const nearBrief = brief && brief.getBoundingClientRect().top < innerHeight && brief.getBoundingClientRect().bottom > 0;
      fab.classList.toggle('on', y > 600 && !nearBrief);
    }
  };
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
  totop && totop.addEventListener('click', () => scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' }));

  /* ---------- mobile menu ---------- */
  const burger = $('.burger');
  if (burger) {
    const set = (open) => {
      document.body.classList.toggle('menu-open', open);
      burger.setAttribute('aria-expanded', open);
      document.body.style.overflow = open ? 'hidden' : '';
    };
    burger.addEventListener('click', () => set(!document.body.classList.contains('menu-open')));
    $$('.mnav a').forEach(a => a.addEventListener('click', () => set(false)));
    addEventListener('keydown', e => e.key === 'Escape' && set(false));
  }

  /* ---------- reveal ---------- */
  const io = new IntersectionObserver((ents) => ents.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }), { rootMargin: '0px 0px -8% 0px', threshold: .08 });
  $$('.rv').forEach(el => io.observe(el));
  // stagger children
  $$('[data-stagger]').forEach(p => [...p.children].forEach((c, i) => { c.classList.add('rv'); c.style.setProperty('--d', (i * 0.08) + 's'); io.observe(c); }));

  /* ---------- counters ---------- */
  const cio = new IntersectionObserver((ents) => ents.forEach(e => {
    if (!e.isIntersecting) return;
    const el = e.target, to = +el.dataset.count, dur = reduce ? 0 : 1600, t0 = performance.now();
    const tick = (t) => {
      const p = dur ? Math.min(1, (t - t0) / dur) : 1;
      el.textContent = Math.round(to * (1 - Math.pow(1 - p, 4)));
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick); cio.unobserve(el);
  }), { threshold: .5 });
  $$('[data-count]').forEach(el => cio.observe(el));

  /* ---------- spotlight cards, magnetic buttons, cursor glow ---------- */
  if (fine && !reduce) {
    $$('.spot').forEach(c => c.addEventListener('pointermove', e => {
      const r = c.getBoundingClientRect();
      c.style.setProperty('--mx', (e.clientX - r.left) + 'px');
      c.style.setProperty('--my', (e.clientY - r.top) + 'px');
    }));
    $$('.mag').forEach(b => {
      b.addEventListener('pointermove', e => {
        const r = b.getBoundingClientRect();
        b.style.setProperty('--bx', ((e.clientX - r.left - r.width / 2) * .18) + 'px');
        b.style.setProperty('--by', ((e.clientY - r.top - r.height / 2) * .28) + 'px');
      });
      b.addEventListener('pointerleave', () => { b.style.setProperty('--bx', '0px'); b.style.setProperty('--by', '0px'); });
    });
    const g = document.createElement('div'); g.className = 'glow'; document.body.appendChild(g);
    let gx = innerWidth / 2, gy = innerHeight / 2, tx = gx, ty = gy;
    addEventListener('pointermove', e => { tx = e.clientX; ty = e.clientY; g.classList.add('on'); }, { passive: true });
    document.addEventListener('pointerleave', () => g.classList.remove('on'));
    (function loop(){ gx += (tx - gx) * .12; gy += (ty - gy) * .12; g.style.transform = `translate(${gx - 250}px,${gy - 250}px)`; requestAnimationFrame(loop); })();
  }

  /* ---------- hero video: respect reduced motion / save data ---------- */
  const hv = $('.hero-media video');
  if (hv) {
    const saveData = navigator.connection && navigator.connection.saveData;
    if (reduce || saveData) { hv.removeAttribute('autoplay'); hv.pause(); }
    else {
      new IntersectionObserver(([e]) => e.isIntersecting ? hv.play().catch(()=>{}) : hv.pause()).observe(hv);
    }
  }

  /* ---------- terminal ---------- */
  const term = $('[data-term]');
  if (term) {
    const lines = $$('.term-line', term);
    if (reduce) lines.forEach(l => l.classList.add('on'));
    else lines.forEach((l, i) => setTimeout(() => l.classList.add('on'), 700 + i * 520));
  }

  /* ---------- services explorer ---------- */
  $$('[data-svx]').forEach(root => {
    const items = $$('.svx-item', root), panes = $$('.svx-pane', root);
    const show = (i) => {
      items.forEach((b, j) => { b.classList.toggle('on', i === j); b.setAttribute('aria-selected', i === j); b.tabIndex = i === j ? 0 : -1; });
      panes.forEach((p, j) => { p.classList.toggle('on', i === j); p.hidden = i !== j; });
    };
    items.forEach((b, i) => {
      b.addEventListener('click', () => {
        show(i);
        if (innerWidth <= 1100) $('.svx-panel', root).scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      });
      if (fine) b.addEventListener('mouseenter', () => show(i));
      b.addEventListener('keydown', e => {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          const n = (i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
          show(n); items[n].focus();
        }
      });
    });
    show(0);
  });

  /* ---------- process line ---------- */
  const proc = $('[data-proc]');
  if (proc) {
    const steps = $$('.step', proc), line = $('.proc-line', proc);
    const upd = () => {
      const r = proc.getBoundingClientRect();
      const p = Math.max(0, Math.min(1, (innerHeight * .75 - r.top) / (r.height || 1)));
      line.style.setProperty('--p', (p * 100) + '%');
      steps.forEach((s, i) => s.classList.toggle('lit', p >= (i / steps.length) + .02));
    };
    addEventListener('scroll', upd, { passive: true }); addEventListener('resize', upd); upd();
  }

  /* ---------- manifesto word lighting ---------- */
  const man = $('[data-manifesto]');
  if (man) {
    const words = man.textContent.trim().split(/\s+/);
    man.innerHTML = words.map(w => `<span class="dim">${w}</span>`).join(' ');
    const spans = $$('span', man);
    const upd = () => {
      const r = man.getBoundingClientRect();
      const p = Math.max(0, Math.min(1, (innerHeight * .85 - r.top) / (r.height + innerHeight * .35)));
      const n = Math.round(p * spans.length);
      spans.forEach((s, i) => s.classList.toggle('lit', i < n));
    };
    addEventListener('scroll', upd, { passive: true }); upd();
  }

  /* ---------- FAQ: one open at a time ---------- */
  $$('.faq-list').forEach(list => {
    const ds = $$('details', list);
    ds.forEach(d => d.addEventListener('toggle', () => { if (d.open) ds.forEach(o => o !== d && (o.open = false)); }));
  });

  /* ---------- free site scan (own engine at /api/audit) ---------- */
  $$('[data-audit]').forEach(root => {
    const form = $('.audit-form', root), input = $('input', form), log = $('.audit-log', root);
    const rings = $$('.audit-out .ring', root), status = $('[data-audit-status]', root);
    const rep = $('.audit-report', root), list = $('.issues', rep), more = $('.ar-more', rep), gate = $('.audit-gate', rep);
    const bigRing = $('.ring.big', rep);
    let report = null, filter = 'all', expanded = false, runId = 0;
    const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const line = (cls, txt) => {
      const d = document.createElement('div'); d.className = 'term-line';
      d.innerHTML = `<span class="${cls}">${cls === 'k' ? '✓' : cls === 'w' ? '!' : cls === 'p' ? '$' : cls === 'x' ? '✕' : '›'}</span><span class="t"></span>`;
      d.lastChild.textContent = txt; log.appendChild(d);
      while (log.children.length > 7) log.removeChild(log.firstChild);
      return d;
    };
    const color = (v) => v >= 90 ? 'var(--ok)' : v >= 50 ? 'var(--warn)' : 'var(--bad)';
    const animateNum = (el, to) => {
      const t0 = performance.now(), d = reduce ? 0 : 1300;
      const f = (t) => { const p = d ? Math.min(1, (t - t0) / d) : 1; el.textContent = Math.round(to * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(f); };
      requestAnimationFrame(f);
    };
    const setRing = (r, v) => { r.style.setProperty('--c', color(v)); r.style.setProperty('--v', v); animateNum($('b', r), v); };
    const resetRing = (r) => { r.style.setProperty('--v', 0); $('b', r).textContent = '–'; };
    const sleep = (ms) => new Promise(r => setTimeout(r, ms));
    const prefill = new URLSearchParams(location.search).get('url');
    if (prefill) input.value = prefill;
    $$('[data-try]', root).forEach(b => b.addEventListener('click', () => { input.value = b.dataset.try; form.requestSubmit(); }));

    const renderIssues = () => {
      if (!report) return;
      const items = report.categories.filter(c => filter === 'all' || c.id === filter)
        .flatMap(c => c.checks.filter(x => x.state !== 'pass').map(x => ({ ...x, cat: c.label })))
        .sort((a, b) => a.state === b.state ? b.impact - a.impact : a.state === 'fail' ? -1 : 1);
      const show = expanded ? items : items.slice(0, 6);
      list.innerHTML = items.length ? show.map(x => `
        <li class="issue ${x.state}">
          <span class="st" aria-label="${x.state === 'fail' ? 'Fail' : 'Warning'}"></span>
          <div class="ib"><div class="it"><b>${esc(x.label)}</b><span class="chip">${esc(x.cat)}</span>${x.impact >= 3 ? '<span class="chip hi">High impact</span>' : ''}</div>
          <p class="id">${esc(x.detail)}</p><p class="fx"><span>Fix</span>${esc(x.fix)}</p></div>
        </li>`).join('') : `<li class="issue none"><span class="st"></span><div class="ib"><b>No issues here.</b><p class="id">Every check in this category passed.</p></div></li>`;
      more.hidden = items.length <= 6;
      more.textContent = expanded ? 'Show fewer' : `Show all ${items.length} issues`;
    };
    $$('.ar-tabs button', rep).forEach(b => b.addEventListener('click', () => {
      $$('.ar-tabs button', rep).forEach(x => x.classList.toggle('on', x === b)); filter = b.dataset.f; expanded = false; renderIssues();
    }));
    more.addEventListener('click', () => { expanded = !expanded; renderIssues(); });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const raw = input.value.trim();
      if (!raw) { input.focus(); toast('Enter a website address, like yourcompany.com'); return; }
      const host = raw.replace(/^[a-z]+:\/\//i, '').split(/[/?#]/)[0];
      const id = ++runId;
      const btn = $('button', form); btn.disabled = true; btn.querySelector('span').textContent = 'Scanning…';
      log.innerHTML = ''; rings.forEach(resetRing); $$('[data-m]', root).forEach(m => m.textContent = '…');
      status.textContent = 'Scanning'; status.dataset.s = 'run';
      const steps = [`resolve ${host}`, 'open secure connection', 'measure time to first byte', 'download document', 'parse head and meta tags', 'audit headings, images and forms', 'inspect security headers', 'score results'];
      line('p', `syrexio scan ${host}`);
      let si = 0; const tick = setInterval(() => { if (si < steps.length - 1) line('d', steps[si++]); }, 420);
      let j;
      try {
        const r = await fetch(CONFIG.auditEndpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: raw }) });
        j = await r.json();
      } catch { j = { success: false, message: 'The scanner is not reachable right now. Try again in a moment.' }; }
      clearInterval(tick);
      if (id !== runId) return;
      btn.disabled = false; btn.querySelector('span').textContent = 'Run free scan';
      if (!j.success || !j.report) {
        line('x', j.message || 'Something went wrong while scanning.');
        status.textContent = 'Error'; status.dataset.s = 'err';
        $$('[data-m]', root).forEach(m => m.textContent = '–');
        return;
      }
      while (si < steps.length) { line('d', steps[si++]); await sleep(110); }
      report = j.report; filter = 'all'; expanded = false;
      $$('.ar-tabs button', rep).forEach(x => x.classList.toggle('on', x.dataset.f === 'all'));
      report.categories.forEach((c, i) => rings[i] && setRing(rings[i], c.score));
      const m = report.metrics;
      $('[data-m=ttfb]', root).textContent = m.ttfb + ' ms';
      $('[data-m=weight]', root).textContent = m.htmlBytes < 1024 ? m.htmlBytes + ' B' : Math.round(m.htmlBytes / 1024) + ' KB';
      $('[data-m=req]', root).textContent = (m.scripts + m.stylesheets) + ' files';
      const all = report.categories.flatMap(c => c.checks), passed = all.filter(c => c.state === 'pass').length;
      const fails = all.filter(c => c.state === 'fail').length, warns = all.length - passed - fails;
      line(report.overall >= 90 ? 'k' : 'w', `${passed}/${all.length} checks passed · ${all.length - passed} to fix`);
      status.textContent = 'Complete'; status.dataset.s = 'ok';
      $('[data-r=host]', rep).textContent = report.host;
      $('[data-r=summary]', rep).textContent = `${passed} of ${all.length} checks passed. ${fails} critical issue${fails === 1 ? '' : 's'} and ${warns} warning${warns === 1 ? '' : 's'}.`;
      setRing(bigRing, report.overall);
      renderIssues();
      rep.hidden = false; gate.classList.add('on');
      requestAnimationFrame(() => rep.classList.add('in'));
      if (innerWidth > 760) setTimeout(() => rep.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' }), 900);
    });

    const gf = $('form', gate);
    gf.addEventListener('submit', async (e) => {
      e.preventDefault();
      const em = $('input', gf);
      if (!validEmail(em.value)) { em.focus(); toast('Please enter a valid email address.'); return; }
      const issues = report ? report.categories.flatMap(c => c.checks.filter(x => x.state !== 'pass').map(x => `[${x.state}] ${c.label}: ${x.label}`)) : [];
      const data = { Email: em.value, Website: report ? report.url : input.value, Scores: report ? `overall ${report.overall} · ` + report.categories.map(c => `${c.label} ${c.score}`).join(' · ') : '', Issues: issues.join('\n') };
      try {
        const how = await sendLead('Free site scan: fix plan request', data);
        gate.innerHTML = `<div><h4>✓ ${how === 'sent' ? 'Request received.' : 'Almost there.'}</h4><p>${how === 'sent' ? 'Your prioritised fix plan is on its way.' : 'Your email app has opened with the request ready to send.'}</p></div>`;
      } catch { toast(`Something went wrong. Email us at ${CONFIG.email}`); }
    });
  });

  /* ---------- project scoper ---------- */
  const est = $('[data-est]');
  if (est) {
    const BASE = { website: 2, webapp: 4, mobile: 5, saas: 5, ai: 2 };
    const LABEL = { website: 'Website / platform', webapp: 'Web application', mobile: 'Mobile app', saas: 'SaaS product', ai: 'AI integration' };
    const FEAT = { accounts: .5, payments: 1, ai: 1.5, admin: 1, integrations: .75, realtime: 1, cms: .5, i18n: .5 };
    const STAGE = { idea: 1, designs: -.5, existing: -.5 };
    const DESIGN = { existing: 0, full: 1, system: 1.5 };
    const out = {
      range: $('[data-o=range]', est), proto: $('[data-o=proto]', est), team: $('[data-o=team]', est),
      model: $('[data-o=model]', est), bar: $('.est-bar', est)
    };
    const calc = () => {
      const fd = new FormData($('form', est));
      const type = fd.get('type') || 'webapp';
      const feats = fd.getAll('feat'), plats = fd.getAll('plat');
      let w = BASE[type] + (STAGE[fd.get('stage')] || 0) + (DESIGN[fd.get('design')] || 0);
      feats.forEach(f => w += FEAT[f] || 0);
      if (plats.length > 1) w += (plats.length - 1) * 1;
      w = Math.max(1.5, w);
      const lo = Math.max(1, Math.round(w * .8)), hi = Math.max(2, Math.round(w * 1.15));
      out.range.innerHTML = `${lo}–${hi}<small> weeks</small>`;
      const pd = Math.max(3, Math.round(w * .25 * 5));
      out.proto.textContent = pd < 10 ? `~${pd} working days` : `~${Math.round(pd / 5)} weeks`;
      const team = ['Product lead', 'Designer', 'Engineer' + (w > 6 ? 's ×2' : '')];
      if (feats.includes('ai') || type === 'ai') team.push('AI engineer');
      if (plats.includes('ios') || plats.includes('android') || type === 'mobile') team.push('Mobile engineer');
      out.team.textContent = team.join(' · ');
      out.model.textContent = w <= 4 ? 'Fixed-scope build' : w <= 9 ? 'Phased build, MVP first' : 'Dedicated product team';
      const ph = [['Discover', .12, 'var(--ice)'], ['Design', .22, '#6aa8ff'], ['Engineer', .52, 'var(--el)'], ['Launch', .14, 'var(--ok)']];
      out.bar.innerHTML = ph.map(p => `<i style="flex-grow:${p[1]};background:${p[2]}"></i>`).join('');
      store.set('syx-scope', {
        Project: LABEL[type], Stage: $(`input[name=stage]:checked+label`, est)?.textContent || '',
        Platforms: plats.join(', '), Features: feats.map(f => $(`input[value="${f}"]+label`, est).textContent).join(', '),
        Design: $(`input[name=design]:checked+label`, est)?.textContent || '', Estimate: `${lo}–${hi} weeks`
      });
    };
    est.addEventListener('change', calc); calc();
    const go = $('[data-scope-send]', est);
    go && go.addEventListener('click', (e) => {
      calc();
      const brief = $('#brief');
      if (brief) { e.preventDefault(); applyScope(); brief.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' }); }
    });
  }

  /* ---------- multi-step brief ---------- */
  function applyScope() {
    const s = store.get('syx-scope'); const f = $('[data-brief]'); if (!s || !f) return;
    const ta = $('textarea[name=details]', f);
    if (ta && !ta.value.trim()) ta.value = `Scoped with the project estimator:\n• ${s.Project}${s.Platforms ? ' (' + s.Platforms + ')' : ''}\n• Stage: ${s.Stage}\n• Features: ${s.Features || 'core only'}\n• Design: ${s.Design}\n• Indicative timeline: ${s.Estimate}\n\n`;
    const map = { 'Website / platform': 'web', 'Web application': 'app', 'Mobile app': 'app', 'SaaS product': 'saas', 'AI integration': 'ai' };
    const v = map[s.Project]; const cb = v && $(`input[name=need][value=${v}]`, f); if (cb) cb.checked = true;
  }
  const brief = $('[data-brief]');
  if (brief) {
    const steps = $$('.fstep', brief), bars = $$('.steps-nav span', brief);
    const back = $('.back', brief), next = $('[data-next]', brief), done = $('.form-done', brief.parentElement);
    let cur = 0;
    const q = new URLSearchParams(location.search);
    const svc = q.get('service'); if (svc) { const c = $(`input[name=need][value=${svc}]`, brief); c && (c.checked = true); }
    if (location.hash === '#brief' || q.has('scope')) applyScope();
    const show = (i) => {
      cur = i; steps.forEach((s, j) => s.classList.toggle('on', j === i));
      bars.forEach((b, j) => b.classList.toggle('done', j <= i));
      back.hidden = i === 0;
      next.querySelector('span').textContent = i === steps.length - 1 ? 'Send brief' : 'Continue';
    };
    const validate = (i) => {
      let ok = true;
      $$('[required]', steps[i]).forEach(el => {
        const fld = el.closest('.fld'); let bad = !el.value.trim();
        if (el.type === 'email') bad = !validEmail(el.value);
        if (el.type === 'checkbox') { bad = !el.checked; if (bad && ok) toast('Please tick the consent box so we can reply.'); }
        fld && fld.classList.toggle('err', bad); if (bad && ok) { el.focus(); ok = false; }
      });
      const need = $('[data-need-req]', steps[i]);
      if (need && !$$('input[name=need]:checked', brief).length) { toast('Pick at least one thing you need help with.'); ok = false; }
      return ok;
    };
    $$('input,textarea,select', brief).forEach(el => el.addEventListener('input', () => el.closest('.fld')?.classList.remove('err')));
    back.addEventListener('click', () => show(Math.max(0, cur - 1)));
    brief.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!validate(cur)) return;
      if (cur < steps.length - 1) { show(cur + 1); return; }
      if ($('.hp input', brief).value) return; // bot
      const fd = new FormData(brief);
      const data = {
        Name: fd.get('name'), Email: fd.get('email'), Company: fd.get('company'), Phone: fd.get('phone'),
        Needs: fd.getAll('need').map(v => $(`input[name=need][value=${v}]+label`, brief).textContent.trim()),
        Budget: fd.get('budget'), Timeline: fd.get('timeline'), Stage: fd.get('stage'), Details: fd.get('details'), Source: fd.get('source')
      };
      next.disabled = true; next.querySelector('span').textContent = 'Sending…';
      try {
        const how = await sendLead('New project brief', data);
        brief.hidden = true;
        $('[data-done-msg]', done).textContent = how === 'sent'
          ? `Thanks ${String(data.Name).split(' ')[0]}. An engineer will read your brief and reply to ${data.Email} with next steps and a few clarifying questions.`
          : 'Your email app has opened with the brief pre-filled. Hit send and we will take it from there.';
        $('.summary', done).innerHTML = [['Needs', data.Needs.join(', ')], ['Budget', data.Budget], ['Timeline', data.Timeline]]
          .filter(r => r[1]).map(r => `<div><span>${r[0]}</span><b>${r[1]}</b></div>`).join('');
        done.classList.add('on'); done.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
      } catch {
        toast(`Could not send. Please email ${CONFIG.email} directly.`);
      } finally { next.disabled = false; next.querySelector('span').textContent = 'Send brief'; }
    });
    show(0);
  }

  /* ---------- newsletter ---------- */
  $$('[data-news]').forEach(f => f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const i = $('input', f), ok = f.nextElementSibling;
    if (!validEmail(i.value)) { toast('Please enter a valid email address.'); i.focus(); return; }
    try { await sendLead('Newsletter signup', { Email: i.value }); ok.textContent = '✓ You are on the list.'; i.value = ''; }
    catch { toast('Could not subscribe right now.'); }
  }));
})();
