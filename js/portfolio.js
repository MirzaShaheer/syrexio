(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Pointer glow on each screen
  document.querySelectorAll('.pf-card').forEach(c => {
    const s = c.querySelector('.pf-screen');
    c.addEventListener('pointermove', e => {
      const r = s.getBoundingClientRect();
      c.style.setProperty('--mx', (e.clientX - r.left) + 'px');
      c.style.setProperty('--my', (e.clientY - r.top) + 'px');
    });
  });

  document.querySelectorAll('[data-pf]').forEach(root => {
    const btns = [...root.querySelectorAll('.pf-f')];
    const cards = [...root.querySelectorAll('.pf-card')];
    const ind = root.querySelector('.pf-ind');
    const count = root.querySelector('[data-pf-count]');
    const bar = root.querySelector('.pf-filters');
    let shown = cards.length, raf = 0;

    const place = () => {
      const b = btns.find(x => x.getAttribute('aria-pressed') === 'true');
      if (!b || !ind) return;
      ind.style.width = b.offsetWidth + 'px';
      ind.style.transform = `translateX(${b.offsetLeft}px)`;
    };

    const tick = to => {
      cancelAnimationFrame(raf);
      if (reduce) { count.textContent = to; shown = to; return; }
      const from = shown, t0 = performance.now();
      const step = t => {
        const k = Math.min(1, (t - t0) / 500);
        count.textContent = Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3)));
        if (k < 1) raf = requestAnimationFrame(step); else shown = to;
      };
      raf = requestAnimationFrame(step);
    };

    const apply = f => {
      btns.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.f === f)));
      place();
      let n = 0;
      cards.forEach(c => {
        const on = f === 'all' || c.dataset.cat === f;
        c.classList.remove('in');
        c.classList.toggle('out', !on);
        if (on) { c.style.setProperty('--d', Math.min(n, 8)); n++; }
      });
      void root.offsetWidth;
      cards.forEach(c => { if (!c.classList.contains('out')) c.classList.add('in'); });
      tick(n);
      window.lenis && window.lenis.resize && window.lenis.resize();
      const b = btns.find(x => x.dataset.f === f);
      if (b && bar.scrollWidth > bar.clientWidth) b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: reduce ? 'auto' : 'smooth' });
    };

    btns.forEach(b => b.addEventListener('click', () => apply(b.dataset.f)));
    place();
    addEventListener('resize', place);
    document.fonts && document.fonts.ready.then(place);
  });
})();
