
(() => {
  'use strict';
  if (typeof Lenis === 'undefined' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const hdr = () => (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--hdr')) || 76) + 16;


  const exempt = () => document.querySelectorAll('.ask-log,.est-res,.hs-track,.mnav,[role=dialog]')
    .forEach(el => el.setAttribute('data-lenis-prevent', ''));
  exempt();

  const lenis = new Lenis({
    lerp: 0.085,
    wheelMultiplier: 0.95,
    smoothWheel: true,
    syncTouch: false,
    anchors: { offset: -hdr() }
  });
  window.lenis = lenis;

  const raf = (t) => { lenis.raf(t); requestAnimationFrame(raf); };
  requestAnimationFrame(raf);


  const sync = () => {
    const locked = document.body.classList.contains('menu-open') || document.body.style.overflow === 'hidden' ||
      document.documentElement.style.overflow === 'hidden';
    locked ? lenis.stop() : lenis.start();
  };
  new MutationObserver(sync).observe(document.body, { attributes: true, attributeFilter: ['class', 'style'] });
  new MutationObserver(sync).observe(document.documentElement, { attributes: true, attributeFilter: ['style'] });


  new MutationObserver(exempt).observe(document.body, { childList: true });


  document.addEventListener('click', e => {
    if (e.target.closest('.totop')) { e.stopImmediatePropagation(); e.preventDefault(); lenis.scrollTo(0, { duration: 1.4 }); }
  }, true);


  if (matchMedia('(pointer:fine)').matches) {
    const secs = () => [...document.querySelectorAll('main > section')];
    const hdrH = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--hdr')) || 76;
    let timer = 0, snapping = false, dir = 1, lastInput = -1e9;
    ['wheel', 'keydown', 'pointerdown', 'touchstart'].forEach(ev => addEventListener(ev, () => { lastInput = performance.now(); }, { passive: true, capture: true }));
    const settle = () => {
      if (snapping || lenis.isStopped || lenis.isScrolling) return;

      if (document.documentElement.classList.contains('autoscrolling') || performance.now() - lastInput > 2500) return;
      const a = document.activeElement;
      if (a && a.matches('input,textarea,select,[contenteditable]')) return;
      const vh = innerHeight, y = lenis.scroll;
      if (y + vh >= document.documentElement.scrollHeight - 4 || y < 4) return;
      let best = null;
      for (const el of secs()) {
        const r = el.getBoundingClientRect();
        const pad = parseFloat(getComputedStyle(el).paddingTop) || 0;
        const d = r.top - Math.max(0, hdrH() - pad);
        if (Math.abs(d) < 3) return;
        const ahead = Math.sign(d) === dir;
        if (Math.abs(d) > vh * (ahead ? .4 : .18)) continue;
        if (d < 0 && r.height > vh * 1.02) continue;
        if (!best || Math.abs(d) < Math.abs(best)) best = d;
      }
      if (best === null) return;
      snapping = true;
      lenis.scrollTo(y + best, { duration: .9, easing: t => 1 - Math.pow(1 - t, 3), onComplete: () => { snapping = false; } });
    };
    lenis.on('scroll', e => {
      if (snapping) return;
      if (e.direction) dir = e.direction;
      clearTimeout(timer); timer = setTimeout(settle, 160);
    });

    addEventListener('wheel', () => { snapping = false; }, { passive: true });
    addEventListener('keydown', () => { snapping = false; });
  }


  if ('ResizeObserver' in window) new ResizeObserver(() => lenis.resize()).observe(document.body);
})();
