/* a CRM-be mindig magyar jegyzet megy; idegen nyelvű oldalról jelezzük az ügyfél nyelvét */
const LANGNOTE = (document.documentElement.lang || 'hu') === 'hu' ? '' : ' – az ügyfél ' + ({ en: 'angol', de: 'német' }[document.documentElement.lang] || document.documentElement.lang.toUpperCase()) + ' nyelvű oldalon kért ajánlatot';
/* Velnor weboldal – ajánlatkérés és visszahívás → egyenesen a Velnor CRM-be (crm-web függvény).
   A kérés a CRM „Beérkezett megkeresések” közé kerül, „Weboldal” jelöléssel. E-mail nem megy ki. */
(() => {
  const V = window.VELNOR || {};
  const qs = new URLSearchParams(location.search);
  const val = (f, n) => ((f.elements[n] && f.elements[n].value) || '').trim();
  const digits = (s) => s.replace(/\D/g, '');
  const okPhone = (s) => digits(s).length >= 8;
  const okMail = (s) => s === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);

  function textBody(lines) { return lines.filter((l) => l !== null && l !== undefined).join('\n'); }

  async function shrink(file) {
    // a fotók legfeljebb 1600 px-esek, JPEG-ben – így a CRM-be is beférnek
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
      const k = Math.min(1, 1600 / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      return { nev: file.name.replace(/\.[^.]+$/, '') + '.jpg', tipus: 'image/jpeg', adat: c.toDataURL('image/jpeg', 0.82).split(',')[1] };
    } finally { URL.revokeObjectURL(url); }
  }

  // live = the site runs on its own address; anywhere else (e.g. the Claude preview) the browser blocks sending out
  const live = () => (V.liveHosts || []).includes(location.hostname) || /\.velnor-web\.pages\.dev$/.test(location.hostname);
  async function send(payload, files) {
    if (!live()) return 'preview';
    if (!V.crmEndpoint || !V.formOpen) throw Object.assign(new Error('Online-Anfragen sind bald möglich. Bis dahin rufen Sie uns an: ' + V.phone + ', oder schreiben Sie an: ' + V.email + '.'), { user: true });
    if (files && files.length) payload.fotok = await Promise.all([...files].slice(0, 4).map(shrink));
    let r;
    try { r = await fetch(V.crmEndpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }); }
    catch (_) { throw Object.assign(new Error('Unser System ist gerade nicht erreichbar. Bitte versuchen Sie es in ein paar Minuten erneut.'), { user: true }); }
    if (r.ok) return 'crm';
    const m = await r.json().catch(() => ({}));
    throw Object.assign(new Error(m.error || 'Das Senden hat gerade nicht geklappt.'), { user: true });
  }

  function showDone(box, p, how) {
    const first = (p.ugyfel.nev || '').trim().split(/\s+/).pop();
    box.innerHTML = '';
    const h = document.createElement('h3'); h.textContent = first ? 'Vielen Dank, ' + first + '.' : 'Vielen Dank.';
    const t = document.createElement('p');
    t.textContent = p.tipus === 'visszahivas' ? 'Wir haben Ihre Nachricht erhalten und melden uns in Kürze unter den angegebenen Kontaktdaten.' : 'Wir haben Ihre Angebotsanfrage erhalten. Wir melden uns in Kürze, um das Aufmaß vor Ort zu vereinbaren.';
    box.append(h, t);
    if (how === 'preview') {   // the visitor of the live site never sees this
      h.textContent = 'Testversand abgeschlossen.';
      t.textContent = 'Dies ist die Vorschau, hier kann die Website keine Daten senden, daher wurde die Anfrage nicht verschickt. Auf der Live-Website landet sie direkt im Posteingang des Velnor-CRM, und der Besucher sieht Folgendes:';
      const n = document.createElement('p'); n.className = 'pv';
      n.textContent = '„Vielen Dank' + (first ? ', ' + first : '') + '. ' + (p.tipus === 'visszahivas' ? 'Wir haben Ihre Nachricht erhalten und melden uns in Kürze unter den angegebenen Kontaktdaten.“' : 'Wir haben Ihre Angebotsanfrage erhalten. Wir melden uns in Kürze, um das Aufmaß vor Ort zu vereinbaren.“');
      box.append(n);
    }
    box.hidden = false; box.setAttribute('tabindex', '-1'); box.focus({ preventScroll: true });
    box.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  // ---------- quick callback (home) ----------
  const qf = document.getElementById('quickForm');
  if (qf) qf.addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = qf.querySelector('.ferr');
    if (val(qf, 'web')) return; // honeypot
    const bad = [];
    const mark = (n, b) => { qf.elements[n].setAttribute('aria-invalid', b ? 'true' : 'false'); if (b) bad.push(n); };
    mark('nev', val(qf, 'nev').length < 2); mark('telefon', !okPhone(val(qf, 'telefon'))); mark('telepules', val(qf, 'telepules').length < 2);
    if (bad.length || !qf.elements.adatkezeles.checked) { err.textContent = bad.length ? 'Bitte geben Sie Name, Telefonnummer und Ort an.' : 'Bitte akzeptieren Sie für den Rückruf die Datenschutzerklärung.'; err.hidden = false; (qf.elements[bad[0]] || qf.elements.adatkezeles).focus(); return; }
    err.hidden = true;
    const p = {
      forras: 'weboldal', tipus: 'visszahivas', letrehozva: new Date().toISOString(), oldal: location.pathname,
      ugyfel: { nev: val(qf, 'nev'), telefon: val(qf, 'telefon'), email: null },
      projekt: { telepitesi_cim: { telepules: val(qf, 'telepules') } }, adatkezeles: true
    };
    p.targy = 'Weboldal – visszahívás kérése – ' + p.ugyfel.nev;
    p.szoveg = textBody(['Visszahívást kér a weboldalról.', '', 'Név: ' + p.ugyfel.nev, 'Telefon: ' + p.ugyfel.telefon, 'Telepítési cím: ' + p.projekt.telepitesi_cim.telepules, '', 'Forrás: Velnor weboldal (gyors visszahívás)' + LANGNOTE]);
    const btn = qf.querySelector('[type=submit]'); btn.disabled = true;
    try { const how = await send(p); qf.hidden = true; showDone(document.getElementById('quickDone'), p, how); }
    catch (x) { err.textContent = (x && x.user ? x.message + ' ' : 'Das Senden hat gerade nicht geklappt. ') + 'Rufen Sie uns an: ' + (V.phone || ''); err.hidden = false; btn.disabled = false; }
  });

  // ---------- wizard (ajanlatkeres.html) ----------
  const wz = document.getElementById('wizard');
  if (!wz) return;
  const steps = [...wz.querySelectorAll('.wstep')];
  const prog = document.querySelector('.wprog i'), stepNo = document.querySelector('.wno b'), stepName = document.querySelector('.wno span');
  const back = wz.querySelector('[data-back]'), next = wz.querySelector('[data-next]'), submit = wz.querySelector('[data-submit]');
  const err = wz.querySelector('.ferr');
  let at = 0;
  const skip = new Set();
  const act = () => steps.filter((s) => !skip.has(s));
  const stepBy = (t) => steps.find((s) => s.dataset.key === t);   // nyelvfüggetlen lépésazonosító

  // prefill from the link (package card, showroom, gate page)
  // what the visitor already chose (package card, showroom, gate page) is not asked again
  const pre = qs.get('csomag'); if (pre) { const r = wz.querySelector('input[name=csomag][value="' + CSS.escape(pre) + '"]'); if (r) { r.checked = true; skip.add(stepBy('stilus')); } }
  const tip = qs.get('igeny'); if (tip) { const r = wz.querySelector('input[name=igeny][value="' + CSS.escape(tip) + '"]'); if (r) { r.checked = true; skip.add(stepBy('igeny')); } }
  const kapu = qs.get('kapu'); if (kapu) kapu.split(',').forEach((k) => { const r = wz.querySelector('input[name=kapu][value="' + CSS.escape(k) + '"]'); if (r) r.checked = true; });
  const front = qs.get('front'); if (front && wz.elements.elem) { wz.elements.elem.value = front; skip.add(stepBy('stilus')); }
  const konf = qs.get('konfig');
  if (konf) { const box = document.getElementById('konfig'); box.hidden = false; box.querySelector('p').textContent = konf; wz.elements.konfig.value = konf; }

  // a front on its own (or infill for an existing fence): chips that fill the hidden "elem" field
  const fps = [...wz.querySelectorAll('[data-front]')];
  const markFront = () => fps.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.front === wz.elements.elem.value)));
  fps.forEach((b) => b.addEventListener('click', () => {
    const on = wz.elements.elem.value !== b.dataset.front; wz.elements.elem.value = on ? b.dataset.front : '';
    if (on) wz.querySelectorAll('input[name=csomag]').forEach((r) => { r.checked = false; });
    markFront(); wz.dispatchEvent(new Event('change'));
  }));
  wz.addEventListener('change', (e) => { if (e.target && e.target.name === 'csomag' && e.target.checked) { wz.elements.elem.value = ''; markFront(); } });
  markFront();
  const vBox = document.getElementById('variantBox'), eBox = document.getElementById('egyediBox');
  function boxes() { const c = (wz.querySelector('input[name=csomag]:checked') || {}).value || ''; if (vBox) vBox.hidden = !(c === 'Velnor Variant' && !wz.elements.konfig.value); if (eBox) eBox.hidden = c !== 'Egyedi elképzelés'; }
  wz.addEventListener('change', boxes); boxes();
  const len = wz.elements.hossz, lenR = wz.elements.hossz_r;
  if (len && lenR) { lenR.addEventListener('input', () => { len.value = lenR.value; summary(); }); len.addEventListener('input', () => { if (Number(len.value) > 0) lenR.value = Math.min(120, Number(len.value)); }); }

  const radio = (n) => { const r = wz.querySelector('input[name=' + n + ']:checked'); return r ? r.value : ''; };
  const checks = (n) => [...wz.querySelectorAll('input[name=' + n + ']:checked')].map((r) => r.value);
  // a látogatónak a választás felirata jelenik meg (a saját nyelvén); a CRM-be az érték megy (magyarul)
  const labelOf = (r) => { const l = r.closest('label'); const t = l && (l.querySelector('.t') || l.querySelector('span')); return t ? t.textContent.trim() : r.value; };
  const radioL = (n) => { const r = wz.querySelector('input[name=' + n + ']:checked'); return r ? labelOf(r) : ''; };
  const checksL = (n) => [...wz.querySelectorAll('input[name=' + n + ']:checked')].map(labelOf);

  // the picture: the house with an empty plot first, then the fence the visitor is asking for
  const BYPKG = { 'Velnor Classic': 'v-classic', 'Velnor Plus': 'v-plus', 'Velnor Prémium': 'v-premium', 'Velnor Exclusive': 'v-exclusive' };
  const BYFRONT = [[/léc|U\+C/i, 'v-classic'], [/függőleges/i, 'v-plus'], [/vízszintes/i, 'v-premium'], [/lézer/i, 'v-exclusive'], [/trapéz/i, 'v-trapez'], [/3D/i, 'v-3dpanel']];
  function pic() {
    const pk = radio('csomag'); if (BYPKG[pk]) return BYPKG[pk];
    const t = [val(wz, 'elem'), pk === 'Velnor Variant' ? val(wz, 'konfig').split('\n').find((l) => /^Front/.test(l)) || '' : ''].join(' ');
    for (const [re, im] of BYFRONT) if (re.test(t)) return im;
    if (radio('igeny') === 'Csak kapu') return 'c16';
    if (radio('igeny') === 'Kitöltés meglévő kerítésbe') return 'c10';
    return 'c00';
  }
  let shown = 'c00';
  function paint(name) {
    const box = document.querySelector('#wsum .wpic'); if (!box || name === shown) return;
    const [a, b] = box.querySelectorAll('img'); const front = box.classList.contains('flip') ? a : b;
    front.onload = () => { box.classList.toggle('flip'); front.onload = null; };
    front.src = '../img/' + name + '.jpg'; shown = name;
  }
  function frontL() { const v = val(wz, 'elem'); const b = fps.find((x) => x.dataset.front === v); return b ? b.textContent.trim() : v; }
  function summary() {
    const s = document.getElementById('wsum'); if (!s) return;
    const rows = [
      ['Anliegen', radioL('igeny')], ['Paket', radioL('csomag')], ['Füllung', frontL()], ['Länge', val(wz, 'hossz') ? val(wz, 'hossz') + ' m' : ''],
      ['Höhe', radioL('magassag')], ['Tor', checksL('kapu').join(', ')], ['Abriss', radioL('bontas')],
      ['Standort', [val(wz, 'irsz'), val(wz, 'telepules')].filter(Boolean).join(' ')], ['Wann', radioL('mikor')]
    ];
    const dl = s.querySelector('dl'); dl.innerHTML = '';
    rows.forEach(([k, v]) => { const d = document.createElement('div'); const dt = document.createElement('dt'); dt.textContent = k; const dd = document.createElement('dd'); dd.textContent = v || '–'; if (!v) dd.className = 'none'; d.append(dt, dd); dl.append(d); });
    paint(pic());
  }
  wz.addEventListener('change', summary); wz.addEventListener('input', (e) => { if (e.target.name !== 'hossz_r') summary(); });

  function validate(i) {
    const st = act()[i]; const bad = [];
    const mark = (n, b) => { const el = wz.elements[n]; if (el && el.setAttribute) el.setAttribute('aria-invalid', b ? 'true' : 'false'); if (b) bad.push(n); };
    if (st.dataset.need === 'igeny' && !radio('igeny')) return 'Bitte wählen Sie, wobei wir helfen können.';
    if (st.dataset.need === 'hely') { mark('telepules', val(wz, 'telepules').length < 2); mark('irsz', val(wz, 'irsz') !== '' && !/^\d{4}$/.test(val(wz, 'irsz'))); if (bad.length) { wz.elements[bad[0]].focus(); return 'Bitte geben Sie den Ort an (und, falls bekannt, die 4-stellige Postleitzahl).'; } }
    if (st.dataset.need === 'kapcsolat') {
      mark('nev', val(wz, 'nev').length < 2); mark('telefon', !okPhone(val(wz, 'telefon'))); mark('email', !okMail(val(wz, 'email')));
      if (bad.length) { wz.elements[bad[0]].focus(); return 'Bitte prüfen Sie die rot markierten Felder: Name und Telefonnummer sind erforderlich.'; }
      if (!wz.elements.adatkezeles.checked) { wz.elements.adatkezeles.focus(); return 'Bitte akzeptieren Sie für die Angebotsanfrage die Datenschutzerklärung.'; }
    }
    return '';
  }
  function go(i) {
    const A = act();
    at = Math.max(0, Math.min(A.length - 1, i));
    steps.forEach((s) => { s.hidden = s !== A[at]; });
    prog.style.width = ((at + 1) / A.length * 100) + '%';
    stepNo.textContent = String(at + 1).padStart(2, '0') + ' / ' + String(A.length).padStart(2, '0');
    stepName.textContent = A[at].dataset.title || '';
    back.hidden = at === 0; next.hidden = at === A.length - 1; submit.hidden = at !== A.length - 1;
    err.hidden = true;
    preNote();
    const h = A[at].querySelector('h2'); if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
    const top = wz.getBoundingClientRect().top + window.scrollY - 100; if (window.scrollY > top) window.scrollTo({ top, behavior: 'smooth' });
    summary();
  }
  // a short line on top of the form: what was already chosen, with a way to change it
  function preNote() {
    const box = document.getElementById('preNote'); if (!box) return;
    const parts = [];
    if (skip.has(stepBy('igeny'))) parts.push(['Anliegen', radioL('igeny'), 'igeny']);
    if (skip.has(stepBy('stilus'))) parts.push(val(wz, 'elem') ? ['Füllung', val(wz, 'elem'), 'stilus'] : ['Paket', radioL('csomag'), 'stilus']);
    box.innerHTML = ''; box.hidden = !parts.length;
    parts.forEach(([k, v, t]) => {
      const d = document.createElement('div'); const sp = document.createElement('span'); sp.textContent = k + ': '; const b = document.createElement('b'); b.textContent = k === 'Füllung' ? frontL() : v;
      const c = document.createElement('button'); c.type = 'button'; c.className = 'link'; c.textContent = 'Ändern';
      c.addEventListener('click', () => { skip.delete(stepBy(t)); go(act().indexOf(stepBy(t))); });
      d.append(sp, b, c); box.append(d);
    });
  }
  next.addEventListener('click', () => { const m = validate(at); if (m) { err.textContent = m; err.hidden = false; return; } go(at + 1); });
  back.addEventListener('click', () => go(at - 1));
  // picking a card on a one-choice step moves on by itself
  wz.querySelectorAll('.wstep[data-auto] input[type=radio]').forEach((r) => r.addEventListener('click', () => setTimeout(() => { if (r.value === 'Egyedi elképzelés' || (r.value === 'Velnor Variant' && !wz.elements.konfig.value)) return; if (!act()[at].contains(r)) return; next.click(); }, 260)));
  wz.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT' && e.target.type !== 'checkbox' && at < act().length - 1) { e.preventDefault(); next.click(); } });

  wz.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (val(wz, 'web')) return;
    const m = validate(at); if (m) { err.textContent = m; err.hidden = false; return; }
    const cim = { irsz: val(wz, 'irsz'), telepules: val(wz, 'telepules'), utca: val(wz, 'utca') };
    const cimTxt = [cim.irsz, cim.telepules].filter(Boolean).join(' ') + (cim.utca ? ', ' + cim.utca : '');
    const p = {
      forras: 'weboldal', tipus: 'ajanlatkeres', letrehozva: new Date().toISOString(), oldal: location.pathname, hivatkozo: document.referrer || null,
      ugyfel: { nev: val(wz, 'nev'), telefon: val(wz, 'telefon'), email: val(wz, 'email') || null, hivhato: radio('hivhato') || null },
      projekt: {
        igeny: radio('igeny'), csomag: radio('csomag') || null, front: val(wz, 'elem') || null, elkepzeles: val(wz, 'elkepzeles') || null, konfiguracio: val(wz, 'konfig') || null,
        hossz_fm: val(wz, 'hossz') ? Number(val(wz, 'hossz').replace(',', '.')) : null, magassag: radio('magassag') || null,
        kapu: checks('kapu'), bontas: radio('bontas') || null, mikorra: radio('mikor') || null, telepitesi_cim: cim
      },
      megjegyzes: val(wz, 'megjegyzes') || null, adatkezeles: true
    };
    const files = [...(wz.elements.fotok ? wz.elements.fotok.files : []), ...(wz.elements.minta ? wz.elements.minta.files : [])];
    p.targy = 'Weboldal – ajánlatkérés – ' + p.ugyfel.nev + (p.projekt.csomag ? ' – ' + p.projekt.csomag : (p.projekt.front ? ' – front: ' + p.projekt.front : ''));
    p.szoveg = textBody([
      'Ajánlatkérés a Velnor weboldalról.', '',
      'Név: ' + p.ugyfel.nev, 'Telefon: ' + p.ugyfel.telefon, 'E-mail: ' + (p.ugyfel.email || '–'), 'Telepítési cím: ' + cimTxt,
      p.ugyfel.hivhato ? 'Mikor hívható: ' + p.ugyfel.hivhato : null, '',
      'Igény: ' + p.projekt.igeny, 'Csomag: ' + (p.projekt.csomag || (p.projekt.front ? 'csak front' : 'még nem tudja')),
      p.projekt.front ? 'Kért front: ' + p.projekt.front : null, p.projekt.elkepzeles ? 'Elképzelés: ' + p.projekt.elkepzeles : null,
      p.projekt.konfiguracio ? 'Showroom-összeállítás: ' + p.projekt.konfiguracio : null,
      'Kerítés hossza: ' + (p.projekt.hossz_fm ? p.projekt.hossz_fm + ' lfm' : '–'), 'Magasság: ' + (p.projekt.magassag || '–'),
      'Kapu: ' + (p.projekt.kapu.length ? p.projekt.kapu.join(', ') : 'nem kér'), 'Régi kerítés bontása: ' + (p.projekt.bontas || '–'),
      'Mikorra: ' + (p.projekt.mikorra || '–'), '',
      'Megjegyzés: ' + (p.megjegyzes || '–'), files && files.length ? 'Fotók: ' + files.length + ' db' : null, '',
      'Forrás: Velnor weboldal (ajánlatkérő)' + LANGNOTE
    ]);
    submit.disabled = true; submit.textContent = 'Wird gesendet…';
    try {
      const how = await send(p, files);
      wz.hidden = true; document.querySelector('.wside') && (document.querySelector('.wside').hidden = true);
      showDone(document.getElementById('wizDone'), p, how);
    } catch (x) {
      err.textContent = (x && x.user ? x.message + ' ' : 'Das Senden hat gerade nicht geklappt. Bitte versuchen Sie es erneut oder ') + 'rufen Sie uns an: ' + (V.phone || ''); err.hidden = false;
      submit.disabled = false; submit.textContent = 'Angebot anfordern';
    }
  });
  go(0);
})();
