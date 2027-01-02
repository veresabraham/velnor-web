/* Velnor weboldal – közös viselkedés: fejléc, menü, megjelenés görgetésre, képsorozatok, csúszka */
(() => {
  const V = window.VELNOR || {};
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (x) => Math.max(0, Math.min(1, x));
  const smooth = (t) => t * t * (3 - 2 * t);
  const root = document.documentElement;

  // intro: a logó lécei felállnak, amíg az első képek betöltenek (munkamenetenként egyszer)
  const intro = document.querySelector('.intro');
  if (intro) {
    let seen = false; try { seen = sessionStorage.getItem('vn-intro') === '1'; } catch (_) {}
    if (seen || reduce) intro.remove();
    else {
      const first = document.querySelector('.story img.f');
      const done = () => { intro.classList.add('done'); setTimeout(() => intro.remove(), 900); try { sessionStorage.setItem('vn-intro', '1'); } catch (_) {} };
      const t0 = performance.now();
      const go = () => setTimeout(done, Math.max(0, 1300 - (performance.now() - t0)));
      if (first && !first.complete) { first.addEventListener('load', go, { once: true }); first.addEventListener('error', go, { once: true }); setTimeout(done, 3500); } else go();
    }
  }

  // contact links from config
  document.querySelectorAll('[data-phone]').forEach((a) => { a.href = V.phoneHref || a.href; if (a.dataset.phone === 'text') a.textContent = V.phone || a.textContent; });
  document.querySelectorAll('[data-mail]').forEach((a) => { a.href = 'mailto:' + (V.email || ''); if (a.dataset.mail === 'text') a.textContent = V.email || a.textContent; });
  document.querySelectorAll('[data-wa]').forEach((a) => { if (V.whatsapp) a.href = V.whatsapp; });
  document.querySelectorAll('[data-messenger]').forEach((a) => { if (V.messenger) a.href = V.messenger; else a.href = 'ajanlatkeres.html'; });
  ['facebook', 'instagram', 'tiktok', 'youtube'].forEach((k) => document.querySelectorAll('[data-soc="' + k + '"]').forEach((a) => {
    if (V[k]) { a.href = V[k]; a.target = '_blank'; a.rel = 'noopener'; } else { a.setAttribute('aria-disabled', 'true'); a.title = 'Hamarosan'; a.addEventListener('click', (e) => e.preventDefault()); }
  }));

  // header: transparent over the hero, solid after it; mobile drawer
  const top = document.querySelector('.top');
  // the bar's own height is fixed in CSS (--bar); --hdr = bar + the phone's notch area, measured once per resize (never feeds back into itself)
  const setHdr = () => { if (top) root.style.setProperty('--hdr', Math.round(top.getBoundingClientRect().height) + 'px'); };
  const onHdr = () => { if (top && !top.classList.contains('always')) top.classList.toggle('solid', window.scrollY > 40); };
  const burger = document.querySelector('.burger');
  if (burger) burger.addEventListener('click', () => {
    const open = !document.body.classList.contains('nav-open');
    document.body.classList.toggle('nav-open', open);
    burger.setAttribute('aria-expanded', open ? 'true' : 'false');
    document.body.style.overflow = open ? 'hidden' : '';
  });
  // the logo (and „Kezdőlap”) always takes you to the very top of the home page; on the home page itself it scrolls up
  if (document.getElementById('nyito')) document.querySelectorAll('a[href="index.html"]').forEach((a) => a.addEventListener('click', (e) => {
    e.preventDefault();
    window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    if (location.hash) history.pushState(null, '', location.pathname + location.search);
  }));
  document.querySelectorAll('.drawer a').forEach((a) => a.addEventListener('click', () => { document.body.classList.remove('nav-open'); document.body.style.overflow = ''; if (burger) burger.setAttribute('aria-expanded', 'false'); }));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.body.classList.contains('nav-open')) burger.click(); });

  // reveal on scroll
  const io = new IntersectionObserver((es) => es.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } }), { rootMargin: '0px 0px -8% 0px' });
  document.querySelectorAll('.rv').forEach((el) => io.observe(el));

  // statement: split into words that light up as the block passes the middle of the screen
  const st = document.querySelector('.statement p[data-words]');
  let words = [];
  if (st) {
    const accent = new Set((st.dataset.words || '').split('|').filter(Boolean));
    const txt = st.textContent.trim().split(/\s+/);
    st.textContent = '';
    txt.forEach((w, i) => { const s = document.createElement('span'); s.className = 'w' + (accent.has(w.replace(/[.,]/g, '')) ? ' a' : ''); s.textContent = w; st.appendChild(s); if (i < txt.length - 1) st.appendChild(document.createTextNode(' ')); });
    words = [...st.querySelectorAll('.w')];
  }

  // mobile dock appears after the first screen
  const dk = document.querySelector('.dock');
  function dock() { if (dk) dk.classList.toggle('on', window.scrollY > window.innerHeight * 0.6); }

  // scroll stories: frames dissolve as you scroll; optional build log and zoom into the gate
  const stories = [...document.querySelectorAll('.story')].map((el) => ({
    el, stage: el.querySelector('.stage'), frames: [...el.querySelectorAll('.frames img.f')],
    fadeOut: el.querySelector('[data-fadeout]'), fadeIn: el.querySelector('[data-fadein]'),
    log: el.querySelector('.buildlog')
  }));
  function paintStory(s) {
    const r = s.el.getBoundingClientRect();
    const span = r.height - s.stage.offsetHeight;
    const p = span > 0 ? clamp(-r.top / span) : 0;
    const n = s.frames.length - 1;
    const endFrames = s.fadeIn ? 0.84 : 0.9;
    const ws = s.frames.map((im) => Number(im.dataset.w || 1));
    let total = 0; for (let i = 1; i <= n; i++) total += ws[i];
    const pos = clamp((p - (s.log ? 0.06 : 0)) / (endFrames - (s.log ? 0.06 : 0))) * total;
    let before = 0, current = 0;
    for (let i = 1; i <= n; i++) {
      const im = s.frames[i];
      const local = clamp((pos - before) / ws[i]);
      before += ws[i];
      if (local > 0.5) current = i;
      if (im.hasAttribute('data-cut')) { im.style.opacity = local >= 0.5 ? 1 : 0; continue; }
      if (im.hasAttribute('data-zoomto')) {
        const sc = 1 + 1.05 * smooth(local), cut = local >= 0.88;
        s.frames[i - 1].style.transform = 'scale(' + sc.toFixed(4) + ')';
        // a belépés képe sosem kisebb a keretnél, így nem látszik mögötte az előző kép széle
        im.style.transform = 'scale(' + Math.max(1, sc / 2.05).toFixed(4) + ')';
        im.style.opacity = cut ? 1 : 0;   // éles váltás, nincs két kép egymáson
        s.frames[i - 1].style.visibility = cut ? 'hidden' : '';
        continue;
      }
      const t = clamp((local - 0.25) / 0.75);
      im.style.opacity = reduce ? (local >= 0.5 ? 1 : 0) : smooth(t).toFixed(3);
    }
    if (s.fadeOut) { const o = 1 - clamp(p / 0.06); s.fadeOut.style.opacity = o.toFixed(3); s.fadeOut.style.transform = 'translateY(' + Math.round((1 - o) * -40) + 'px)'; s.fadeOut.style.visibility = o < 0.02 ? 'hidden' : ''; }
    if (s.fadeIn) { const o = clamp((p - 0.84) / 0.1); s.fadeIn.style.opacity = o.toFixed(3); s.fadeIn.style.pointerEvents = o > 0.5 ? 'auto' : 'none'; }
    if (s.log) {
      const portrait = window.matchMedia('(max-aspect-ratio: 4/5)').matches;
      const closingIn = s.fadeIn && p > 0.8;
      s.log.classList.toggle('on', !closingIn && (portrait ? (s.fadeOut ? p > 0.05 : true) : (s.fadeOut ? p > 0.04 && p < 0.97 : p < 0.8)));
      const steps = JSON.parse(s.log.dataset.steps || '[]');
      const grp = s.log.dataset.map ? JSON.parse(s.log.dataset.map) : null;
      const si = grp ? grp[current] : current;
      const cur = steps[si] || '';
      const stepEl = s.log.querySelector('.step');
      if (stepEl.textContent !== cur) stepEl.textContent = cur;
      const descEl = s.log.querySelector('.desc');
      if (descEl) { const ds = JSON.parse(s.log.dataset.desc || '[]'); if (descEl.textContent !== (ds[si] || '')) descEl.textContent = ds[si] || ''; }
      s.log.querySelector('.bar i').style.width = (n ? (pos / total) * 100 : 0).toFixed(1) + '%';
      s.log.querySelector('.n b').textContent = String(si + 1).padStart(2, '0');
      s.log.querySelectorAll('.slist li').forEach((li, k) => li.classList.toggle('on', k <= si));
    }
  }
  // lamps: at the "Lámpák" step the pillar lights switch on where the pointer comes near (on touch: one after another)
  const LAMPS = [[130, 548], [620, 540], [952, 535], [1101, 532], [1358, 528], [1486, 528], [1588, 525]];
  const IMG_W = 1600, IMG_H = 893;
  const lampStory = stories.find((s) => s.el.id === 'nyito');
  const lampImg = lampStory && lampStory.el.querySelector('img.lamps');
  const lampHint = lampStory && lampStory.el.querySelector('.lamphint');
  const lit = LAMPS.map(() => 0), want = LAMPS.map(() => 0);
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  let lampVis = 0, lampAnim = 0, waveDone = false;
  function lampGeo() {
    const box = lampImg.parentElement.getBoundingClientRect();
    const k = Math.max(box.width / IMG_W, box.height / IMG_H);
    return { box, k, ox: (box.width - IMG_W * k) / 2, oy: (box.height - IMG_H * k) / 2 };
  }
  function lampMask() {
    const g = lampGeo();
    const parts = LAMPS.map(([x, y], i) => 'radial-gradient(' + Math.round(80 * g.k) + 'px ' + Math.round(120 * g.k) + 'px at ' + Math.round(x * g.k + g.ox) + 'px ' + Math.round(y * g.k + g.oy) + 'px, rgba(0,0,0,' + lit[i].toFixed(3) + ') 0%, rgba(0,0,0,' + (lit[i] * 0.55).toFixed(3) + ') 45%, rgba(0,0,0,0) 100%)');
    lampImg.style.webkitMaskImage = lampImg.style.maskImage = parts.join(',');
  }
  function lampTick() {
    let moving = false;
    for (let i = 0; i < lit.length; i++) { const d = want[i] - lit[i]; if (Math.abs(d) > 0.01) { lit[i] += d * 0.18; moving = true; } else lit[i] = want[i]; }
    lampMask();
    lampAnim = moving ? requestAnimationFrame(lampTick) : 0;
  }
  const lampGo = () => { if (!lampAnim) lampAnim = requestAnimationFrame(lampTick); };
  if (lampImg) {
    lampStory.stage.addEventListener('pointermove', (e) => {
      if (lampVis < 0.3) return;
      const g = lampGeo();
      LAMPS.forEach(([x, y], i) => { const dx = e.clientX - (g.box.left + x * g.k + g.ox), dy = e.clientY - (g.box.top + y * g.k + g.oy); if (Math.hypot(dx, dy) < 190) want[i] = 1; });
      lampGo();
      if (lampHint && want.every((v) => v)) lampHint.classList.add('done');
    });
    window.addEventListener('resize', lampMask);
  }
  function paintLamps(p) {
    if (!lampImg) return;
    const f = lampStory.frames, o3 = Number(f[3].style.opacity || 0), o4 = Number(f[4].style.opacity || 0);
    lampVis = Math.max(0, o3 * (1 - o4));
    lampImg.style.opacity = lampVis.toFixed(3);
    if (lampHint) lampHint.classList.toggle('on', fine && lampVis > 0.6);
    // touch screens, keyboard or no pointer: light them in a wave the first time
    if (lampVis > 0.6 && !waveDone && (!fine || reduce)) { waveDone = true; LAMPS.forEach((_, i) => setTimeout(() => { want[i] = 1; lampGo(); }, reduce ? 0 : 220 * i)); }
    lampMask();
  }

  function paintWords() {
    if (!words.length) return;
    const r = st.getBoundingClientRect(), vh = window.innerHeight;
    const p = clamp((vh * 0.85 - r.top) / (r.height + vh * 0.35));
    const k = Math.round(p * words.length);
    words.forEach((w, i) => w.classList.toggle('on', i < k));
  }
  let queued = false;
  const paint = () => { queued = false; onHdr(); stories.forEach(paintStory); paintLamps(); paintWords(); dock(); };
  const onScroll = () => { if (!queued) { queued = true; requestAnimationFrame(paint); } };
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', () => { setHdr(); onScroll(); });
  setHdr(); paint();
  const warm = () => stories.forEach((s) => s.frames.forEach((im) => { im.decoding = 'async'; if (im.decode) im.decode().catch(() => {}); }));
  if ('requestIdleCallback' in window) requestIdleCallback(warm); else setTimeout(warm, 600);


  // before / after
  const cmp = document.getElementById('cmp');
  if (cmp) {
    const nw = document.getElementById('cmpNew'), bar = cmp.querySelector('.bar'), knob = cmp.querySelector('.knob');
    const set = (pct) => { pct = Math.max(2, Math.min(98, pct)); nw.style.clipPath = 'inset(0 ' + (100 - pct) + '% 0 0)'; bar.style.left = knob.style.left = pct + '%'; cmp.setAttribute('aria-valuenow', Math.round(pct)); };
    let drag = false;
    const fromEvt = (e) => { const r = cmp.getBoundingClientRect(); set((e.clientX - r.left) / r.width * 100); };
    cmp.addEventListener('pointerdown', (e) => { drag = true; cmp.setPointerCapture(e.pointerId); fromEvt(e); });
    cmp.addEventListener('pointermove', (e) => { if (drag || e.pointerType === 'mouse') fromEvt(e); });
    cmp.addEventListener('pointerup', () => { drag = false; });
    cmp.addEventListener('keydown', (e) => { const c = Number(cmp.getAttribute('aria-valuenow')); if (e.key === 'ArrowLeft') { set(c - 5); e.preventDefault(); } if (e.key === 'ArrowRight') { set(c + 5); e.preventDefault(); } });
    set(55);
    // a gentle sweep the first time it scrolls into view, so people see it can be dragged
    if (!reduce) new IntersectionObserver((es, o) => { if (es[0].isIntersecting) { o.disconnect(); let t0; const run = (t) => { t0 = t0 || t; const k = Math.min(1, (t - t0) / 1600); set(55 + Math.sin(k * Math.PI * 2) * 22 * (1 - k)); if (k < 1 && !drag) requestAnimationFrame(run); }; requestAnimationFrame(run); } }, { threshold: 0.6 }).observe(cmp);
    const chips = document.querySelectorAll('[data-cmp]');
    chips.forEach((b) => b.addEventListener('click', () => {
      chips.forEach((c) => c.setAttribute('aria-pressed', c === b ? 'true' : 'false'));
      nw.style.opacity = 0;
      setTimeout(() => { nw.src = b.dataset.cmp; nw.alt = 'Das Haus mit neuem Zaun: ' + b.dataset.name.toLowerCase() + ' front'; document.getElementById('cmpTag').textContent = 'Neu: ' + b.dataset.name; nw.onload = () => { nw.style.opacity = 1; }; }, 180);
      const ask = document.getElementById('cmpAsk'); if (ask) ask.href = 'ajanlatkeres.html?front=' + encodeURIComponent(b.dataset.name);
    }));
  }

  // gallery filter
  const gf = document.querySelectorAll('[data-filter]');
  gf.forEach((b) => b.addEventListener('click', () => {
    gf.forEach((c) => c.setAttribute('aria-pressed', c === b ? 'true' : 'false'));
    const k = b.dataset.filter;
    document.querySelectorAll('.gal figure').forEach((f) => { f.hidden = !(k === 'all' || (f.dataset.k || '').split(' ').includes(k)); });
  }));

  const y = document.getElementById('year'); if (y) y.textContent = new Date().getFullYear();
})();

/* csomagvideó: függőleges videó teljes képernyős nézetben */
(() => {
  const btns = document.querySelectorAll('.pkplay');
  if (!btns.length) return;
  const box = document.createElement('div');
  box.className = 'vbox'; box.hidden = true;
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Video');
  box.innerHTML = '<video playsinline controls preload="none"></video><button class="vclose" type="button" aria-label="Schließen">×</button>';
  document.body.appendChild(box);
  const v = box.querySelector('video'), x = box.querySelector('.vclose');
  let last = null;
  const close = () => { v.pause(); box.hidden = true; document.documentElement.classList.remove('vopen'); if (last) last.focus(); };
  btns.forEach((b) => b.addEventListener('click', (e) => {
    e.preventDefault(); last = b;
    if (v.getAttribute('src') !== b.dataset.video) { v.src = b.dataset.video; v.poster = b.dataset.poster || ''; }
    box.hidden = false; document.documentElement.classList.add('vopen'); x.focus();
    v.currentTime = 0; v.play().catch(() => {});
  }));
  x.addEventListener('click', close);
  box.addEventListener('click', (e) => { if (e.target === box) close(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !box.hidden) close(); });
  v.addEventListener('ended', close);
})();

/* nyelvválasztó: az elkészült nyelvek; az angol és a német legfelül, a lista kereshető */
(() => {
  const box = document.querySelector('[data-lang]');
  if (!box) return;
  const LANGS = [
    { c: 'en', n: 'English', h: 'angol english anglais englisch' },
    { c: 'de', n: 'Deutsch', h: 'német german deutsch allemand' },
    { c: 'hu', n: 'Magyar', h: 'magyar hungarian ungarisch' },
    // további európai nyelvek ide kerülnek, ahogy elkészülnek (pl. { c: 'sk', n: 'Slovenčina', h: 'szlovák slovak' })
  ];
  const cur = document.documentElement.lang || 'hu';
  const file = location.pathname.split('/').pop() || 'index.html';
  const url = (c) => (cur === 'hu' ? '' : '../') + (c === 'hu' ? '' : c + '/') + file + location.search + location.hash;
  const btn = box.querySelector('.langbtn'), pop = box.querySelector('.langpop'), q = box.querySelector('.langq'), ul = box.querySelector('.langlist');
  box.querySelector('.lc').textContent = cur.toUpperCase();
  const draw = () => {
    const s = q.value.trim().toLowerCase();
    ul.innerHTML = '';
    LANGS.filter((l) => !s || (l.n + ' ' + l.c + ' ' + l.h).toLowerCase().includes(s)).forEach((l) => {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.href = url(l.c); a.lang = l.c; a.setAttribute('role', 'option'); a.setAttribute('hreflang', l.c);
      if (l.c === cur) a.setAttribute('aria-selected', 'true');
      a.innerHTML = `<span>${l.n}</span><b>${l.c.toUpperCase()}</b>`;
      li.appendChild(a); ul.appendChild(li);
    });
  };
  const open = (v) => { pop.hidden = !v; btn.setAttribute('aria-expanded', String(v)); if (v) { q.value = ''; draw(); if (matchMedia('(hover:hover)').matches) q.focus(); } };
  btn.addEventListener('click', (e) => { e.stopPropagation(); open(pop.hidden); });
  q.addEventListener('input', draw);
  pop.addEventListener('click', (e) => e.stopPropagation());
  document.addEventListener('click', () => open(false));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !pop.hidden) { open(false); btn.focus(); } });
})();
