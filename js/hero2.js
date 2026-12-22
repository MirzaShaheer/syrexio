/* =========================================================
   Hero v2 — particle emblem, pinned story, statement, time-on-site
   ========================================================= */
(() => {
  'use strict';
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const ease = (t) => 1 - Math.pow(1 - t, 3);

  /* ---------- particle emblem ---------- */
  const hero = $('.h2'), cv = $('.h2-canvas');
  if (hero && cv) {
    const ctx = cv.getContext('2d');
    const img = new Image(); img.src = 'media/emblem.webp';
    const mobile = innerWidth < 760;
    const COUNT = mobile ? 2400 : 5600;
    let W, H, dpr, P = [], B = [], G = [], cx, cy, size, t0 = performance.now(), running = true;
    let mx = .5, my = .5, tmx = .5, tmy = .5, px = -9999, py = -9999;

    const resize = () => {
      dpr = Math.min(2, devicePixelRatio || 1);
      W = hero.clientWidth; H = hero.clientHeight;
      cv.width = W * dpr; cv.height = H * dpr;
      cx = W / 2; cy = H * (mobile ? .42 : .45);
      size = Math.min(H * 1.02, W * (mobile ? 1.05 : .7));
    };

    const sample = () => {
      const S = 220, oc = document.createElement('canvas'); oc.width = oc.height = S;
      const o = oc.getContext('2d', { willReadFrequently: true }); o.drawImage(img, 0, 0, S, S);
      const d = o.getImageData(0, 0, S, S).data, pts = [];
      for (let y = 0; y < S; y += 1) for (let x = 0; x < S; x += 1) {
        const k = (y * S + x) * 4, r = d[k], g = d[k + 1], b = d[k + 2];
        const lum = .3 * r + .55 * g + .15 * b;
        const rx = x / S - .5, ry = y / S - .5;
        if (lum > 62 && b > 70 && rx * rx + ry * ry < .2) pts.push([rx, ry, r, g, b, lum]);
      }
      // random subset
      for (let i = pts.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [pts[i], pts[j]] = [pts[j], pts[i]]; }
      return pts.slice(0, COUNT);
    };

    const q = (v) => Math.min(255, Math.round(v / 32) * 32) | 0;
    const build = () => {
      const pts = sample();
      P = pts.map(([rx, ry, r, g, b, lum]) => {
        const ang = Math.random() * Math.PI * 2, dist = 300 + Math.random() * 1100;
        const boost = 1.25;
        return {
          rx, ry, z: (lum / 255 - .5) * 120 + (Math.random() - .5) * 30,
          x: cx + (Math.random() - .5) * W * 1.4, y: cy + (Math.random() - .5) * H * 1.4, vx: 0, vy: 0,
          sx: Math.cos(ang) * dist, sy: Math.sin(ang) * dist - 200,
          c: `rgb(${q(r * boost)},${q(g * boost)},${q(b * boost + 20)})`,
          cl: `rgb(${q(r * .3)},${q(g * .45)},${q(Math.min(255, b * .85 + 30))})`,
          a: Math.round((.55 + (lum / 255) * .45) * 4) / 4, s: 1.1 + Math.random() * 1.5, ph: Math.random() * 6.28, g: Math.random() < .07, sz: 0
        };
      });
      const map = new Map();
      P.forEach((p, i) => { const k = p.c + '|' + p.a; if (!map.has(k)) map.set(k, { c: p.c, cl: p.cl, a: p.a, idx: [] }); map.get(k).idx.push(i); });
      B = [...map.values()]; G = P.map((p, i) => i).filter(i => P[i].g);
      if (reduce) P.forEach(p => { p.x = cx + p.rx * size; p.y = cy + p.ry * size; });
    };

    const frame = (now) => {
      if (!running) return;
      const t = (now - t0) / 1000;
      mx += (tmx - mx) * .06; my += (tmy - my) * .06;
      const sc = clamp(scrollY / (H * .85)), se = ease(sc) * ease(sc);
      const a = (mx - .5) * .9 + Math.sin(t * .35) * .16, b = (my - .5) * -.5 + Math.cos(t * .27) * .06;
      const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
      const k = reduce ? 1 : Math.min(.075, .012 + t * .03), damp = .84;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
      const light = document.documentElement.dataset.theme === 'light';
      ctx.globalCompositeOperation = light ? 'source-over' : 'lighter';
      const R = 110, R2 = R * R;
      for (let i = 0; i < P.length; i++) {
        const p = P[i];
        const dx = p.rx * size, dy = p.ry * size, z = p.z;
        const x1 = dx * ca + z * sa, z1 = -dx * sa + z * ca;
        const y1 = dy * cb - z1 * sb, z2 = dy * sb + z1 * cb;
        const persp = 900 / (900 - z2);
        const wob = Math.sin(t * 1.3 + p.ph) * 1.4;
        let tx = cx + x1 * persp + p.sx * se, ty = cy + y1 * persp + wob + p.sy * se;
        if (!reduce) {
          p.vx += (tx - p.x) * k; p.vy += (ty - p.y) * k;
          const ex = p.x - px, ey = p.y - py, d2 = ex * ex + ey * ey;
          if (d2 < R2) { const f = (1 - d2 / R2) * 9 / Math.sqrt(d2 + 1); p.vx += ex * f; p.vy += ey * f; }
          p.vx *= damp; p.vy *= damp; p.x += p.vx; p.y += p.vy;
        } else { p.x = tx; p.y = ty; }
        p.sz = p.s * persp;
      }
      const fade = 1 - sc * .85;
      if (fade > .01) {
        for (const bk of B) {
          ctx.globalAlpha = bk.a * fade * (light ? .85 : 1); ctx.fillStyle = light ? bk.cl : bk.c;
          for (const i of bk.idx) { const p = P[i], s = p.sz; ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s); }
        }
        ctx.globalAlpha = (light ? .06 : .1) * fade; ctx.fillStyle = light ? '#1458c8' : '#4f9cff';
        for (const i of G) { const p = P[i], g = p.sz * 5; ctx.fillRect(p.x - g / 2, p.y - g / 2, g, g); }
      }
      ctx.globalAlpha = 1;
      requestAnimationFrame(frame);
    };

    addEventListener('pointermove', e => {
      const r = cv.getBoundingClientRect();
      tmx = e.clientX / innerWidth; tmy = e.clientY / innerHeight;
      px = e.clientX - r.left; py = e.clientY - r.top;
    }, { passive: true });
    hero.addEventListener('pointerleave', () => { px = py = -9999; tmx = tmy = .5; });
    addEventListener('resize', () => { resize(); });
    new IntersectionObserver(([e]) => { const was = running; running = e.isIntersecting; if (running && !was) requestAnimationFrame(frame); }).observe(hero);
    img.onload = () => { resize(); build(); requestAnimationFrame(frame); };
  }

  /* ---------- pinned story ---------- */
  const story = $('[data-story]');
  if (story) {
    const panels = $$('.panel', story), segs = $$('.seg', story), nodes = $$('.node', story), lbls = $$('.lbl', story);
    const bars = $$('.story-bar b', story), pct = $('.pct', story);
    panels.forEach(pn => {
      const p = $('p', pn); const strong = p.querySelector('strong');
      const lead = strong ? strong.textContent.trim().split(/\s+/) : [];
      const rest = p.textContent.replace(strong ? strong.textContent : '', '').trim().split(/\s+/);
      p.innerHTML = lead.map(w => `<span class="w">${w}</span>`).concat(rest.map(w => `<span class="w mu">${w}</span>`)).join(' ');
    });
    const N = panels.length;
    const SEG = 22, ROT = [-84.6, 5.4, 95.4, 185.4], SC = ['#6ef0ff', '#4f9cff', '#9a6bff', '#ff7ae0'];
    const NAMES = lbls.map(l => l.textContent), tip = $('.tip', story), lab = pct;
    // Auto-plays once the section is on screen: no long scroll needed. Pauses when scrolled away, resumes on return.
    const STEP = 2.2; // seconds per stage
    // hold the idle auto-scroll (js/boot.js) at this section until every stage has played, plus a beat to read the last one
    const holds = innerWidth > 1100 && !reduce;
    if (holds) story.dataset.autoscrollHold = 'true';
    const release = () => setTimeout(() => { story.dataset.autoscrollHold = 'false'; }, 700);
    let prog = 0, playing = false, lastT = 0;
    const upd = () => {
      if (innerWidth <= 1100) { segs.forEach(s => { s.setAttribute('stroke-dasharray', SEG + ' 100'); s.classList.remove('off'); }); if (tip) tip.classList.add('off'); $$('.w', story).forEach(w => w.classList.add('lit')); nodes.forEach(n => n.classList.add('on')); lbls.forEach(l => l.classList.add('on')); return; }
      let p = reduce ? Math.min(1, Math.ceil(prog * N - 1e-6) / N) : prog;
      const cur = Math.min(N - 1, Math.floor(p * N));
      // the arc sweeps in during the first ~45% of each stage, then holds while the text finishes
      const raw = p;
      p = p >= 1 ? 1 : (cur + ease(clamp((raw * N - cur) / .45))) / N;
      panels.forEach((pn, i) => { pn.classList.toggle('on', i === cur); pn.classList.toggle('past', i < cur); });
      segs.forEach((s, i) => { const f = clamp(p * N - i); s.setAttribute('stroke-dasharray', `${(f * SEG).toFixed(2)} 100`); s.classList.toggle('off', f < .004); });
      story.style.setProperty('--sc', SC[cur]);
      if (lab) lab.innerHTML = `<b>0${cur + 1}</b> ${NAMES[cur]} <span>${String(Math.round(p * 100)).padStart(3, '0')} / 100</span>`;
      if (tip) {
        const f = clamp(p * N - cur), a = (ROT[cur] + f * SEG * 3.6) * Math.PI / 180;
        tip.setAttribute('cx', (200 + 130 * Math.cos(a)).toFixed(1)); tip.setAttribute('cy', (200 + 130 * Math.sin(a)).toFixed(1));
        tip.classList.toggle('off', p <= .002 || p >= .998);
      }
      nodes.forEach((n, i) => n.classList.toggle('on', p * N >= i + .02));
      lbls.forEach((n, i) => n.classList.toggle('on', i === cur));
      bars.forEach((b, i) => b.style.transform = `scaleX(${clamp(p * N - i)})`);
      const local = clamp(raw * N - cur) * 1.6;
      const ws = $$('.w', panels[cur]); const n = Math.round(clamp(local) * ws.length);
      ws.forEach((w, i) => w.classList.toggle('lit', i < n));
    };
    // progress = progress at last (re)start + wall-clock time since then, so slow frames never slow it down
    let from = 0, visible = false;
    const tickStory = () => {
      if (!playing) return;
      prog = Math.min(1, from + (performance.now() - lastT) / 1000 / (STEP * N));
      upd();
      if (prog < 1) requestAnimationFrame(tickStory); else { playing = false; release(); }
    };
    const play = () => { if (playing || prog >= 1 || !visible || document.hidden) return; playing = true; from = prog; lastT = performance.now(); requestAnimationFrame(tickStory); };
    const pause = () => { playing = false; };
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; visible ? play() : pause(); }, { threshold: .55 }).observe(story);
    document.addEventListener('visibilitychange', () => document.hidden ? pause() : play());
    // click a progress bar to jump to that stage
    bars.forEach((b, i) => b.parentElement.addEventListener('click', () => { pause(); prog = i / N + .001; upd(); play(); }));
    addEventListener('resize', upd); upd();
  }

  /* ---------- statement beam ---------- */
  const st = $('[data-stmt]');
  if (st) {
    const upd = () => {
      const r = st.getBoundingClientRect();
      const p = clamp((innerHeight - r.top) / (r.height + innerHeight));
      st.style.setProperty('--x', ease(clamp((p - .2) / .6)).toFixed(3));
      st.style.setProperty('--b', ease(clamp((p - .25) / .5)).toFixed(3));
    };
    addEventListener('scroll', upd, { passive: true }); upd();
  }

  /* ---------- time on site ---------- */
  const num = $('[data-tos]');
  if (num) {
    let vis = false;
    const tick = () => { if (!vis) return; num.textContent = (performance.now() / 1000).toFixed(4); requestAnimationFrame(tick); };
    new IntersectionObserver(([e]) => { const was = vis; vis = e.isIntersecting; if (vis && !was) requestAnimationFrame(tick); }).observe(num);
  }
})();
