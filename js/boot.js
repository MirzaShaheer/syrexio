/* Syrexio — boot: intro loader, start-at-top on reload, auto-scroll when idle */
(() => {
  'use strict';
  const root = document.documentElement;
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pre = document.querySelector('.pre');
  const nav = (performance.getEntriesByType && performance.getEntriesByType('navigation')[0]) || {};
  const reload = nav.type === 'reload';

  /* ---------- start from the top on reload (anchor links from other pages still work) ---------- */
  const toTop = () => {
    if (window.lenis) window.lenis.scrollTo(0, { immediate: true, force: true });
    window.scrollTo(0, 0);
  };
  if (reload || !location.hash) {
    if (reload && location.hash) history.replaceState(null, '', location.pathname + location.search);
    toTop();
  }

  /* ---------- loader: hold the page until fonts and key images are ready ---------- */
  let firstVisit = true;
  try { firstVisit = !sessionStorage.getItem('sx-seen'); sessionStorage.setItem('sx-seen', '1'); } catch {}
  const MIN = firstVisit && !reduce ? 900 : 0, MAX = 3500, t0 = performance.now();
  const imgs = [...document.querySelectorAll('.pre-wait, .h2-canvas ~ * img, img[fetchpriority=high]')];
  const waitImg = (src) => new Promise(r => { const i = new Image(); i.onload = i.onerror = r; i.src = src; });
  const tasks = [
    document.fonts ? document.fonts.ready : Promise.resolve(),
    document.querySelector('.h2') ? waitImg('media/emblem.webp') : Promise.resolve(),
    ...imgs.map(i => i.complete ? null : new Promise(r => { i.onload = i.onerror = r; })),
  ].filter(Boolean);
  let done = 0;
  const num = pre && pre.querySelector('.pre-n'), bar = pre && pre.querySelector('.pre-bar i');
  let shown = 0, target = 0;
  tasks.forEach(p => Promise.resolve(p).then(() => { done++; target = done / tasks.length; }));
  const paint = () => {
    const elapsed = performance.now() - t0;
    const cap = MIN ? Math.min(1, elapsed / MIN) : 1;
    shown += (Math.min(target, cap) - shown) * .18;
    if (num) num.textContent = String(Math.round(shown * 100)).padStart(3, '0');
    if (bar) bar.style.transform = `scaleX(${shown})`;
    if (!finished) requestAnimationFrame(paint);
  };
  let finished = false;
  if (pre && MIN) requestAnimationFrame(paint);

  const ready = new Promise(res => {
    const finish = () => {
      if (finished) return; finished = true;
      if (num) num.textContent = '100'; if (bar) bar.style.transform = 'scaleX(1)';
      if (reload || !location.hash) toTop();
      root.classList.add('ready');
      if (pre) { pre.classList.add('out'); setTimeout(() => pre.remove(), 900); }
      res();
    };
    const minWait = new Promise(r => setTimeout(r, MIN));
    Promise.race([Promise.all([Promise.all(tasks), minWait]), new Promise(r => setTimeout(r, MAX))]).then(() => setTimeout(finish, MIN ? 180 : 0));
  });
  window.sxReady = ready;

  /* ---------- only animate decorative effects while they are on screen ---------- */
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(es => es.forEach(e => e.target.classList.toggle('inview', e.isIntersecting)), { rootMargin: '120px 0px' });
    document.querySelectorAll('.serif.grad, .marquee').forEach(el => io.observe(el));
  } else document.querySelectorAll('.serif.grad, .marquee').forEach(el => el.classList.add('inview'));

  /* ---------- auto-scroll: starts once the headline entrance has finished, resumes 4s after the last interaction ---------- */
  if (reduce) return;
  const mobile = matchMedia('(max-width: 768px)').matches;
  const SPEED = mobile ? 90 : 120;               // px per second
  const FIRST = 4200, AGAIN = 4000;   // FIRST waits out the hero headline (forward. settles ~3.7s)
  let fast = 1, running = false, raf = 0, timer = 0, pos = 0, last = 0, wrote = 0, ramp = 0, stopped = false;
  const max = () => document.documentElement.scrollHeight - innerHeight;
  const pill = document.createElement('button');
  pill.type = 'button'; pill.className = 'autoscroll-pill';
  pill.innerHTML = '<i></i><span>Auto-scrolling</span><b>Tap to stop</b>';
  pill.setAttribute('aria-label', 'Stop auto-scrolling');
  document.body.appendChild(pill);

  const blocked = () => {
    if (document.hidden) return true;
    const b = document.body;
    if (b.classList.contains('menu-open') || b.style.overflow === 'hidden' || root.style.overflow === 'hidden') return true;
    if (document.querySelector('.ask.on')) return true;
    const a = document.activeElement;
    if (a && (a.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(a.tagName))) return true;
    for (const el of document.querySelectorAll('[data-autoscroll-pause="true"]')) {
      const r = el.getBoundingClientRect(); if (r.bottom > 0 && r.top < innerHeight) return true;
    }
    return false;
  };
  const inGallery = () => {
    if (mobile) return false;
    const g = document.querySelector('[data-hscroll]'); if (!g) return false;
    const r = g.getBoundingClientRect(); return r.top <= 1 && r.bottom >= innerHeight - 1;
  };
  const write = (y) => {
    if (window.lenis) window.lenis.scrollTo(y, { immediate: true, force: true });
    else window.scrollTo(0, y);
    wrote = y;
  };
  const stop = () => { running = false; cancelAnimationFrame(raf); root.classList.remove('autoscrolling'); };
  const step = (t) => {
    if (!running) return;
    const dt = Math.min(.05, (t - last) / 1000); last = t;
    if (blocked()) { stop(); schedule(AGAIN); return; }
    if (Math.abs(scrollY - wrote) > 4) { stop(); schedule(AGAIN); return; }   // something else moved the page
    ramp = Math.min(1, ramp + dt / .9);                                       // ease in over ~1s
    const m = max();
    // filler sections marked data-autoscroll-speed="2" glide past faster while they hold the middle of the screen (eased, no jolt)
    let want = 1;
    for (const el of document.querySelectorAll('[data-autoscroll-speed]')) {
      const r = el.getBoundingClientRect();
      if (r.top < innerHeight / 2 && r.bottom > innerHeight / 2) { want = parseFloat(el.dataset.autoscrollSpeed) || 1; break; }
    }
    fast += (want - fast) * Math.min(1, dt * 2.5);
    let next = Math.min(m, pos + SPEED * fast * (inGallery() ? 3 : 1) * (ramp * ramp * (3 - 2 * ramp)) * dt);
    // sections marked data-autoscroll-hold="true" (e.g. the self-playing story) stop the glide flush at their top until they release
    for (const el of document.querySelectorAll('[data-autoscroll-hold="true"]')) {
      const top = el.getBoundingClientRect().top + scrollY;
      if (pos <= top + 1 && next >= top) { next = top; ramp = 0; break; }
    }
    pos = next;
    write(pos);
    if (pos >= m - 1) { stop(); return; }
    raf = requestAnimationFrame(step);
  };
  const start = () => {
    if (running || stopped) return;
    if (blocked()) { schedule(AGAIN); return; }
    if (scrollY >= max() - 2) return;
    running = true; ramp = 0; pos = wrote = scrollY; last = performance.now();
    root.classList.add('autoscrolling');
    raf = requestAnimationFrame(step);
  };
  function schedule(ms) { clearTimeout(timer); timer = setTimeout(start, ms); }
  const interact = () => { stop(); schedule(AGAIN); };
  ['pointerdown', 'touchstart', 'wheel', 'keydown'].forEach(ev => addEventListener(ev, interact, { passive: true, capture: true }));
  pill.addEventListener('click', () => { stop(); stopped = true; clearTimeout(timer); pill.remove(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); else schedule(AGAIN); });
  // landing on an anchor (e.g. contact.html#brief) means the visitor wants that spot: no auto-scroll on arrival
  ready.then(() => { if (!location.hash) schedule(FIRST); });
})();
