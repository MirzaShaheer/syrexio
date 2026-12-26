(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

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
    const more = root.querySelector('.pf-more'), moreBtn = root.querySelector('[data-pf-more]');
    const phone = matchMedia('(max-width: 760px)'), LIMIT = 6;
    let shown = cards.length, raf = 0, cur = 'all', expanded = false;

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

    const apply = (f, onlyNew) => {
      cur = f;
      btns.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.f === f)));
      place();
      const cap = phone.matches && f === 'all' && !expanded ? LIMIT : Infinity;
      let n = 0, d = 0;
      const fresh = [];
      cards.forEach(c => {
        const match = f === 'all' || c.dataset.cat === f, on = match && n < cap, was = !c.classList.contains('out');
        if (match) n++;
        if (!onlyNew) c.classList.remove('in');
        c.classList.toggle('out', !on);
        if (on && (!onlyNew || !was)) { c.style.setProperty('--d', Math.min(d++, 8)); fresh.push(c); }
      });
      if (more) more.hidden = !(cap < n);
      void root.offsetWidth;
      fresh.forEach(c => c.classList.add('in'));
      tick(n);
      window.lenis && window.lenis.resize && window.lenis.resize();
      const b = btns.find(x => x.dataset.f === f);
      if (!onlyNew && b && bar.scrollWidth > bar.clientWidth) b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: reduce ? 'auto' : 'smooth' });
    };

    btns.forEach(b => b.addEventListener('click', () => apply(b.dataset.f)));
    moreBtn && moreBtn.addEventListener('click', () => { expanded = true; apply(cur, true); });
    phone.addEventListener('change', () => apply(cur, true));
    apply('all', true);
    place();
    addEventListener('resize', place);
    document.fonts && document.fonts.ready.then(place);
  });
})();
