/* Syrexio — fx: velocity type, decoding headings, stacking cards, hover-reveal services, curtain CTA */
(() => {
  'use strict';
  const $ = (s, c = document) => c.querySelector(s), $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(pointer: fine)').matches;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const seen = (el, cb, opts) => {
    const io = new IntersectionObserver(es => es.forEach(e => cb(e.isIntersecting, e)), opts);
    io.observe(el); return io;
  };

  /* ---------- velocity type: speeds up and leans with scroll speed ---------- */
  $$('[data-vm]').forEach(vm => {
    const rows = $$('.vm-row', vm), off = rows.map(() => 0);
    let on = false, vel = 0, lastY = scrollY, lastT = 0;
    const tick = (t) => {
      if (!on) return;
      const dt = lastT ? Math.min(50, t - lastT) / 1000 : 0; lastT = t;
      const dy = scrollY - lastY; lastY = scrollY;
      if (dt) vel += (dy / dt - vel) * .12;
      const boost = clamp(Math.abs(vel) / 900, 0, 6), skew = reduce ? 0 : clamp(vel / 120, -12, 12);
      rows.forEach((r, i) => {
        const dir = i % 2 ? 1 : -1, half = r.scrollWidth / 2;
        off[i] = (off[i] + dir * (reduce ? 20 : 60 + boost * 260) * dt) % half;
        if (dir > 0 && off[i] > 0) off[i] -= half;
        r.style.transform = `translate3d(${off[i].toFixed(1)}px,0,0) skewX(${(-skew).toFixed(2)}deg)`;
      });
      requestAnimationFrame(tick);
    };
    seen(vm, v => { const was = on; on = v; if (on && !was) { lastT = 0; lastY = scrollY; requestAnimationFrame(tick); } }, { rootMargin: '100px 0px' });
  });

  /* ---------- decoding headings: section titles resolve out of code characters ---------- */
  if (!reduce) {
    const GLYPHS = '!<>-_/[]{}=+*^?#01ABCDEFX';
    const decode = (el) => {
      const nodes = [];
      const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      while (walk.nextNode()) if (walk.currentNode.nodeValue.trim()) nodes.push(walk.currentNode);
      let idx = 0;
      const plan = nodes.map(n => {
        const text = n.nodeValue;
        return { n, text, q: [...text].map(ch => { const s = Math.floor(Math.random() * 14) + (idx++) * .55; return { ch, s, e: s + 6 + Math.floor(Math.random() * 12) }; }) };
      });
      el.style.minHeight = el.offsetHeight + 'px'; el.classList.add('dec-run');
      let f = 0;
      const run = () => {
        let left = 0;
        for (const p of plan) {
          let out = '';
          for (const o of p.q) {
            if (o.ch === ' ' || f >= o.e) out += o.ch;
            else { left++; out += f >= o.s ? GLYPHS[Math.random() * GLYPHS.length | 0] : ' '; }
          }
          p.n.nodeValue = out;
        }
        f++;
        if (left) requestAnimationFrame(run);
        else { plan.forEach(p => { p.n.nodeValue = p.text; }); el.style.minHeight = ''; el.classList.remove('dec-run'); }
      };
      run();
    };
    $$('main h2.h-l, main h2.h-xl').forEach(h => {
      h.setAttribute('data-dec', '');
      if (!h.getAttribute('aria-label')) h.setAttribute('aria-label', h.textContent.replace(/\s+/g, ' ').trim());
      const io = seen(h, v => { if (v) { io.disconnect(); decode(h); } }, { threshold: .6 });
    });
  }

  /* ---------- stacking process cards: covered cards shrink and dim ---------- */
  const stks = $$('.stk');
  const stack = () => {
    for (let i = 0; i < stks.length - 1; i++) {
      const c = stks[i], n = stks[i + 1];
      const p = clamp(1 - (n.getBoundingClientRect().top - c.getBoundingClientRect().top) / c.offsetHeight);
      c.style.transform = p ? `scale(${(1 - p * .06).toFixed(4)})` : '';
      c.style.filter = p ? `brightness(${(1 - p * .45).toFixed(3)})` : '';
    }
  };

  /* ---------- hover-reveal services list ---------- */
  const hl = $('[data-hl]'), card = $('.hl-card');
  if (hl && card && fine) {
    document.body.appendChild(card);   // a transformed ancestor would otherwise trap position:fixed
    let x = 0, y = 0, cx = 0, cy = 0, px = 0, run = false;
    const follow = () => {
      cx += (x - cx) * .14; cy += (y - cy) * .14; px += (x - px) * .2;
      card.style.translate = `${cx.toFixed(1)}px ${cy.toFixed(1)}px`; card.style.rotate = `${clamp((x - px) * .6, -14, 14).toFixed(2)}deg`;
      if (run) requestAnimationFrame(follow);
    };
    hl.addEventListener('pointermove', e => { x = e.clientX; y = e.clientY; });
    $$('a', hl).forEach(a => a.addEventListener('pointerenter', e => {
      if (!run) { cx = px = x = e.clientX; cy = y = e.clientY; run = true; requestAnimationFrame(follow); }
      card.style.setProperty('--c', a.dataset.c); $('.k', card).textContent = a.dataset.k; $('b', card).textContent = $('.t', a).textContent;
      card.classList.add('on');
    }));
    const hide = () => { card.classList.remove('on'); setTimeout(() => { if (!card.classList.contains('on')) run = false; }, 400); };
    hl.addEventListener('pointerleave', hide);
    addEventListener('scroll', () => { if (!hl.matches(':hover')) hide(); }, { passive: true });
  }

  /* ---------- curtain CTA + magnetic button ---------- */
  const cu = $('[data-curtain]');
  const curtain = () => {
    if (!cu || reduce) return;
    const b = cu.getBoundingClientRect();
    cu.style.setProperty('--p', clamp(-b.top / (b.height - innerHeight) * 1.25).toFixed(4));
  };
  const mag = $('[data-mag2]');
  if (mag && fine && !reduce) {
    mag.addEventListener('pointermove', e => {
      const b = mag.getBoundingClientRect(), dx = e.clientX - (b.left + b.width / 2), dy = e.clientY - (b.top + b.height / 2);
      mag.style.transform = `translate(${dx * .35}px,${dy * .35}px)`; mag.firstElementChild.style.transform = `translate(${dx * .15}px,${dy * .15}px)`;
    });
    mag.addEventListener('pointerleave', () => { mag.style.transform = ''; mag.firstElementChild.style.transform = ''; });
  }

  // footer height feeds the closing panel's size (css: --ftr-h)
  const ftr = $('.ftr');
  const ftrH = () => { if (ftr) document.documentElement.style.setProperty('--ftr-h', ftr.offsetHeight + 'px'); };
  ftrH(); addEventListener('resize', ftrH);

  let queued = false;
  const onScroll = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; stack(); curtain(); }); };
  addEventListener('scroll', onScroll, { passive: true }); addEventListener('resize', onScroll); onScroll();
})();
