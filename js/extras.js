/* Syrexio — extras: cursor, horizontal gallery, case-study motion, booking, Ask Syrexio */
(() => {
  'use strict';
  const CONFIG = {
    // Cal.com booking link, e.g. 'syrexio/intro-call'. Empty = the button emails you instead.
    calLink: '',
    chatEndpoint: '/api/chat',
  };

  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(pointer: fine)').matches;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const ss = {
    get(k) { try { return JSON.parse(sessionStorage.getItem(k)); } catch { return null; } },
    set(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch {} },
    del(k) { try { sessionStorage.removeItem(k); } catch {} },
  };

  /* ---------- logo cursor: the glass S replaces the arrow (mouse/trackpad only) ----------
     Sits exactly on the pointer, turns slowly, grows and glows over anything clickable, spins once on click.
     Over text fields it hides and the normal text cursor shows. */
  if (fine) {
    const cur = document.createElement('div'); cur.className = 'cur-s'; cur.setAttribute('aria-hidden', 'true');
    // essentials inline too, so the cursor still shows if an older stylesheet is cached
    Object.assign(cur.style, { position: 'fixed', left: '0', top: '0', zIndex: '300', width: '18px', height: '18px', pointerEvents: 'none',
      background: 'url(media/logo-cursor.png) center/contain no-repeat' });
    document.body.appendChild(cur);
    root.classList.add('has-cur', 'cur-off');
    let x = -100, y = -100, sc = 1, rot = 0, spin = 0, hov = false, down = false, last = 0, raf = 0;
    addEventListener('pointermove', e => {
      if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      x = e.clientX; y = e.clientY;
      const t = e.target && e.target.closest ? e.target : null;
      const text = !!(t && t.closest('input:not([type=button]):not([type=submit]):not([type=checkbox]):not([type=radio]),textarea,[contenteditable=true]'));
      hov = !text && !!(t && t.closest('a,button,label,select,summary,[role=button],[data-cursor],.bp,.cs-card'));
      root.classList.toggle('cur-off', text);
      if (!raf) { last = 0; raf = requestAnimationFrame(loop); }
    }, { passive: true });
    addEventListener('pointerdown', () => { down = true; if (!reduce) spin += 360; });
    addEventListener('pointerup', () => { down = false; });
    document.addEventListener('pointerleave', () => root.classList.add('cur-off'));
    document.addEventListener('pointerenter', () => root.classList.remove('cur-off'));
    const loop = (t) => {
      const dt = last ? Math.min(.05, (t - last) / 1000) : .016; last = t;
      sc += ((down ? .8 : hov ? 1.55 : 1) - sc) * Math.min(1, dt * 14);
      if (!reduce) { rot += dt * 25; spin += (0 - spin) * Math.min(1, dt * 5); }
      cur.style.transform = `translate3d(${x - 9}px,${y - 9}px,0) scale(${sc.toFixed(3)}) rotate(${(rot + spin).toFixed(1)}deg)`;
      cur.classList.toggle('hov', hov);
      raf = requestAnimationFrame(loop);
    };
    document.addEventListener('visibilitychange', () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } });
  }

  /* ---------- horizontal gallery ---------- */
  const hs = $('[data-hscroll]');
  if (hs) {
    const pin = $('.hs-pin', hs), track = $('.hs-track', hs), bar = $('.hs-bar', hs), num = $('[data-hs-i]', hs);
    const items = track.children.length - 1;
    let dist = 0, on = false;
    const size = () => {
      on = innerWidth > 900 && !reduce;
      if (!on) { hs.style.height = ''; track.style.transform = ''; return; }
      dist = Math.max(0, track.scrollWidth - innerWidth);
      hs.style.height = (pin.offsetHeight + dist + parseFloat(getComputedStyle(hs).paddingTop)) + 'px';
      tick();
    };
    const tick = () => {
      if (!on) return;
      const r = hs.getBoundingClientRect();
      const top = r.top + parseFloat(getComputedStyle(hs).paddingTop);
      const p = clamp(-top / Math.max(1, dist));
      track.style.transform = `translate3d(${-p * dist}px,0,0)`;
      if (bar) bar.style.setProperty('--p', p.toFixed(4));
      if (num) num.textContent = String(Math.min(items, Math.round(p * (items - 1)) + 1)).padStart(2, '0');
    };
    addEventListener('scroll', tick, { passive: true });
    addEventListener('resize', size);
    addEventListener('load', size);
    size();
  }

  /* ---------- case study motion ---------- */
  $$('[data-words]').forEach(el => {
    const words = el.textContent.trim().split(/\s+/);
    el.innerHTML = words.map(w => `<span class="w">${w.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]))}</span>`).join(' ');
  });
  const wordEls = $$('[data-words]'), steps = $('[data-steps]'), par = $('[data-parallax] img');
  if (wordEls.length || steps || par) {
    const run = () => {
      const vh = innerHeight;
      wordEls.forEach(el => {
        const r = el.getBoundingClientRect(), ws = $$('.w', el);
        const p = reduce ? 1 : clamp((vh * .85 - r.top) / (r.height + vh * .35));
        const n = Math.round(p * ws.length);
        ws.forEach((w, i) => w.classList.toggle('lit', i < n));
      });
      if (steps) {
        const ss2 = $$('.cs-step', steps);
        ss2.forEach(s => { const r = s.getBoundingClientRect(); s.classList.toggle('on', reduce || r.top < vh * .7); });
        const r = steps.getBoundingClientRect();
        const pr = steps.parentElement.querySelector('.cs-prog');
        if (pr) pr.style.setProperty('--p', clamp((vh * .7 - r.top) / r.height).toFixed(3));
      }
      if (par && !reduce) {
        const r = par.parentElement.getBoundingClientRect();
        par.style.setProperty('--py', `${clamp((vh - r.top) / (vh + r.height)) * -12}%`);
      }
    };
    addEventListener('scroll', run, { passive: true }); addEventListener('resize', run); run();
  }

  /* ---------- booking ---------- */
  $$('[data-book]').forEach(box => {
    const btn = $('[data-book-open]', box), frame = $('.book-frame', box);
    if (!CONFIG.calLink || !btn || !frame) return;
    btn.removeAttribute('href'); btn.setAttribute('role', 'button'); btn.tabIndex = 0;
    const open = () => {
      if (!frame.firstChild) {
        const f = document.createElement('iframe');
        const theme = root.dataset.theme === 'light' ? 'light' : 'dark';
        f.src = `https://cal.com/${CONFIG.calLink}?embed=true&layout=month_view&theme=${theme}`;
        f.title = 'Book an intro call'; f.loading = 'lazy';
        frame.appendChild(f);
      }
      frame.hidden = !frame.hidden;
      $('span', btn).textContent = frame.hidden ? 'See available times' : 'Hide calendar';
    };
    btn.addEventListener('click', open);
    btn.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
  });

  /* ---------- brief hand-off from the assistant ---------- */
  const applyBrief = (b) => {
    const f = $('[data-brief]'); if (!f || !b) return false;
    (b.needs || []).forEach(v => { const c = f.querySelector(`input[name="need"][value="${v}"]`); if (c) c.checked = true; });
    const set = (name, v) => {
      const el = f.querySelector(`[name="${name}"]`); if (!el || !v) return;
      if (el.tagName === 'SELECT') { const o = [...el.options].find(o => (o.value || o.text) === v || o.text === v); if (o) el.value = o.value || o.text; }
      else el.value = v;
      el.dispatchEvent(new Event('change', { bubbles: true }));
    };
    set('stage', b.stage); set('budget', b.budget); set('timeline', b.timeline); set('details', b.details);
    return true;
  };
  const pending = ss.get('syx-chatbrief');
  if (pending && $('[data-brief]')) {
    // wait a tick so main.js has wired the form (and applied any scoper prefill) first
    setTimeout(() => { applyBrief(pending); ss.del('syx-chatbrief'); }, 60);
  }

  /* ---------- Ask Syrexio ---------- */
  const chatLog = ss.get('syx-chat') || [];
  const startChat = () => {
    document.body.classList.add('has-ask');
    const launcher = document.createElement('button');
    launcher.className = 'ask-btn'; launcher.type = 'button';
    launcher.setAttribute('aria-haspopup', 'dialog');
    launcher.innerHTML = '<img src="media/logo-mark.webp" alt="" width="36" height="36"><span>Ask Syrexio</span>';
    launcher.setAttribute('aria-label', 'Ask Syrexio about your project');
    const box = document.createElement('div');
    box.className = 'ask'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Ask Syrexio');
    box.innerHTML = `
      <div class="ask-hd"><img src="media/logo-mark.webp" alt="" width="34" height="34"><div><b>Ask Syrexio</b><small><i></i>Scoping assistant · replies in seconds</small></div><button class="ask-x" type="button" aria-label="Close">×</button></div>
      <div class="ask-log" aria-live="polite"></div>
      <div class="ask-sug"></div>
      <form class="ask-f"><label class="sr-only" for="ask-in">Your message</label><textarea id="ask-in" rows="1" maxlength="1500" placeholder="Describe what you want to build…"></textarea><button type="submit" aria-label="Send"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button></form>
      <div class="ask-note">AI assistant. It can be wrong; an engineer reviews every brief.</div>`;
    document.body.append(launcher, box);
    const log = $('.ask-log', box), form = $('.ask-f', box), input = $('textarea', box), send = $('button[type=submit]', box), sug = $('.ask-sug', box);
    let busy = false, lastBrief = ss.get('syx-chat-brief');

    const bubble = (role, text, cls = '') => {
      const d = document.createElement('div'); d.className = `ask-m ${role === 'user' ? 'u' : 'a'} ${cls}`; d.textContent = text;
      log.appendChild(d); log.scrollTop = log.scrollHeight; return d;
    };
    const briefCard = (b) => {
      $$('.ask-brief', log).forEach(n => n.remove());
      const c = document.createElement('div'); c.className = 'ask-brief';
      c.innerHTML = '<b>Your brief is ready</b><p></p><button class="btn btn-p" type="button">Review &amp; send brief →</button>';
      $('p', c).textContent = b.details;
      $('button', c).addEventListener('click', () => {
        if ($('[data-brief]')) { applyBrief(b); close(); $('#brief').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' }); }
        else { ss.set('syx-chatbrief', b); location.href = 'contact.html#brief'; }
      });
      log.appendChild(c); log.scrollTop = log.scrollHeight;
    };
    const suggestions = ['I have an idea for a SaaS product', 'We want to add AI to our app', 'How long does an MVP take?', 'Our website needs a rebuild'];
    const renderSug = () => {
      sug.innerHTML = '';
      if (chatLog.length) return;
      suggestions.forEach(s => { const b = document.createElement('button'); b.type = 'button'; b.textContent = s; b.addEventListener('click', () => ask(s)); sug.appendChild(b); });
    };
    const greet = () => bubble('assistant', "Hi, I'm the Syrexio assistant. Tell me what you'd like to build and I'll help you shape it into a brief our engineers can act on.");
    greet(); chatLog.forEach(m => bubble(m.role, m.content)); if (lastBrief && lastBrief.ready) briefCard(lastBrief); renderSug();

    async function ask(text) {
      text = text.trim(); if (!text || busy) return;
      busy = true; send.disabled = true; sug.innerHTML = '';
      chatLog.push({ role: 'user', content: text }); bubble('user', text);
      input.value = ''; input.style.height = '';
      const typing = document.createElement('div'); typing.className = 'ask-m a ask-typing'; typing.innerHTML = '<i></i><i></i><i></i>'; log.appendChild(typing); log.scrollTop = log.scrollHeight;
      try {
        const r = await fetch(CONFIG.chatEndpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: chatLog.slice(-20) }) });
        const j = await r.json().catch(() => ({}));
        typing.remove();
        if (!r.ok || !j.ok) throw new Error(j.message || 'The assistant is unavailable right now.');
        chatLog.push({ role: 'assistant', content: j.reply }); bubble('assistant', j.reply);
        if (j.brief) { lastBrief = j.brief; ss.set('syx-chat-brief', j.brief); if (j.brief.ready && j.brief.details) briefCard(j.brief); }
        ss.set('syx-chat', chatLog);
      } catch (e) {
        typing.remove(); chatLog.pop();
        bubble('assistant', `${e.message} You can always send a brief or email hello@syrexio.com.`, 'err');
      } finally { busy = false; send.disabled = false; input.focus(); }
    }

    const open = () => { box.classList.add('on'); launcher.classList.add('hide'); setTimeout(() => input.focus(), 250); };
    const close = () => { box.classList.remove('on'); launcher.classList.remove('hide'); launcher.focus({ preventScroll: true }); };
    launcher.addEventListener('click', open);
    $('.ask-x', box).addEventListener('click', close);
    box.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
    form.addEventListener('submit', e => { e.preventDefault(); ask(input.value); });
    input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(input.value); } });
    input.addEventListener('input', () => { input.style.height = ''; input.style.height = Math.min(120, input.scrollHeight) + 'px'; });
    $$('[data-ask]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); open(); }));
  };

  const cached = ss.get('syx-chat-on');
  if (cached === true) startChat();
  else if (cached !== false) {
    fetch(CONFIG.chatEndpoint, { method: 'GET' })
      .then(r => r.ok ? r.json() : { enabled: false })
      .then(j => { ss.set('syx-chat-on', !!j.enabled); if (j.enabled) startChat(); })
      .catch(() => {});
  }
})();
