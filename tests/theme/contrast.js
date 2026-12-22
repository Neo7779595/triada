/* Аудит читаемости в странице — выполняется через page.evaluate(auditDom, opts).
   Ищет на видимой части кабинета:
   — текст, контраст которого к фону под ним ниже нормы WCAG AA (и текст,
     закрашенный градиентом, — по каждому цвету градиента)
     (4,5:1; для крупного — от 24 px или от 18,7 px жирным — 3:1);
   — «тёмные острова» в светлой теме: непрозрачный тёмный серый фон площадью
     больше 400 px², который остался от тёмной темы (насыщенные заливки —
     кнопка акцента, метка ошибки — островами не считаются).
   Фон под текстом — смешение фонов предков снизу вверх с учётом прозрачности.
   Где фон — картинка или градиент, контраст не посчитать: такое место
   попадает в отдельный список «проверить глазами», а не в ошибки.
   Отключённые элементы (disabled) норма WCAG не касается — их пропускаем. */
function auditDom(opts) {
  opts = opts || {};
  const root = opts.root ? document.querySelector(opts.root) : document.body;
  const light = document.documentElement.getAttribute('data-theme') === 'light';
  const parse = (c) => { const m = /rgba?\(([^)]+)\)/.exec(c || ''); if (!m) return null;
    const p = m[1].split(/[\s,\/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const over = (top, bot) => { const a = top.a + bot.a * (1 - top.a); if (!a) return { r: 0, g: 0, b: 0, a: 0 };
    return { r: (top.r * top.a + bot.r * bot.a * (1 - top.a)) / a, g: (top.g * top.a + bot.g * bot.a * (1 - top.a)) / a, b: (top.b * top.a + bot.b * bot.a * (1 - top.a)) / a, a }; };
  const lum = (c) => { const f = x => { x /= 255; return x <= .03928 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4); }; return .2126 * f(c.r) + .7152 * f(c.g) + .0722 * f(c.b); };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  const hex = c => '#' + [c.r, c.g, c.b].map(x => Math.round(x).toString(16).padStart(2, '0')).join('');
  const name = (el) => { const parts = []; for (let e = el, i = 0; e && e !== document.body && i < 3; e = e.parentElement, i++) {
      let s = e.tagName.toLowerCase(); if (e.id) s += '#' + e.id; else if (typeof e.className === 'string' && e.className.trim()) s += '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.'); parts.unshift(s); }
    return parts.join(' > '); };
  const visible = (el) => { const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return false;
    if (r.bottom < 0 || r.right < 0 || r.top > innerHeight || r.left > innerWidth) return false;
    for (let e = el; e; e = e.parentElement) { const s = getComputedStyle(e); if (s.visibility === 'hidden' || s.display === 'none' || +s.opacity === 0) return false; }
    return true; };
  /* фон под элементом: от него вверх до корня, слои снизу вверх. Градиент
     раскладываем на его цвета и берём худший случай; картинку посчитать нельзя. */
  const stops = (img) => (img.match(/rgba?\([^)]+\)|oklab\([^)]+\)|color\([^)]+\)/g) || []).map(x => /^rgb/.test(x) ? parse(x) : null);
  const bgUnder = (el) => { const layers = []; let img = false, grads = null;
    /* «бегунок» переключателя — соседний абсолютный слой под кнопкой: если он под центром элемента, это его фон */
    { const r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      for (const sib of (el.parentElement ? el.parentElement.children : [])) { if (sib === el) break; const ss = getComputedStyle(sib);
        if (ss.position !== 'absolute') continue; const q = sib.getBoundingClientRect(); const c = parse(ss.backgroundColor);
        if (c && c.a > 0 && cx >= q.left && cx <= q.right && cy >= q.top && cy <= q.bottom) layers.push(c); } }
    for (let e = el; e; e = e.parentElement) {
      /* подложка-стекло на ::before/::after во весь блок (так рисуются окна .modal.glass) — слой над фоном самого блока */
      if (e !== el) for (const pe of ['::after', '::before']) { const q = getComputedStyle(e, pe);
        if (q.content === 'none' || q.position !== 'absolute' || parseFloat(q.width) < e.clientWidth * .9 || parseFloat(q.height) < e.clientHeight * .9 || +q.zIndex > 0) continue;
        const qb = q.backgroundImage || 'none'; if (qb !== 'none' && !grads && !/url\(/.test(qb)) { const st = stops(qb); if (!st.some(x => !x)) grads = { at: layers.length, st }; }
        const qc = parse(q.backgroundColor); if (qc && qc.a > 0) layers.push(qc); }
      const s = getComputedStyle(e); const bi = s.backgroundImage || 'none';
      if (bi !== 'none') { if (/url\(/.test(bi)) img = true; else if (!grads) { const st = stops(bi); if (st.some(x => !x)) img = true; else grads = { at: layers.length, st }; } }
      const c = parse(s.backgroundColor); if (c && c.a > 0) { layers.push(c); if (c.a >= 1) break; } }
    let base = parse(getComputedStyle(document.documentElement).backgroundColor); if (!base || base.a < 1) base = parse(getComputedStyle(document.body).backgroundColor) || { r: 255, g: 255, b: 255, a: 1 };
    if (base.a < 1) base = light ? { r: 245, g: 244, b: 240, a: 1 } : { r: 10, g: 11, b: 13, a: 1 };
    const build = (extra) => { let c = base; for (let i = layers.length - 1; i >= 0; i--) { c = over(layers[i], c); if (extra && i === extra.at) c = over(extra.c, c); }
      if (extra && extra.at >= layers.length) c = over(extra.c, c); return c; };
    const all = grads ? grads.st.map(c => build({ at: grads.at, c })) : [build(null)];
    return { all, img }; };
  const text = [], unsure = [], islands = [];
  const seen = new Set();
  for (const el of root.querySelectorAll('*')) {
    if (/^(SCRIPT|STYLE|OPTION|NOSCRIPT|TEMPLATE)$/.test(el.tagName) || el.closest('svg')) continue;   /* у SVG цвет текста — fill, не color */
    if (el.closest('[disabled],[aria-disabled="true"],.ppd-host,[data-th-skip]')) continue;
    const own = Array.from(el.childNodes).some(n => n.nodeType === 3 && n.textContent.trim().length);
    const s = getComputedStyle(el);
    if (light) { const c = parse(s.backgroundColor); if (c && c.a >= .5 && lum(c) < .2 && Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b) < 40 && visible(el)) { const r = el.getBoundingClientRect();
      if (r.width * r.height > 400 && Math.min(r.width, r.height) >= 16 && !el.closest('[data-th-dark]'))   /* полоса графика — не поверхность */ islands.push({ el: name(el), bg: hex(c), size: Math.round(r.width) + '×' + Math.round(r.height) }); } }
    if (!own || !visible(el)) continue;
    /* текст закрашен градиентом (марка DETROYD и т. п.): каждый цвет градиента — на каждом цвете фона под надписью */
    if (/text/.test(s.webkitBackgroundClip || s.backgroundClip || '')) {
      if (!visible(el)) continue;
      const st = stops(s.backgroundImage || ''), t2 = (el.textContent || '').trim().slice(0, 30), k2 = name(el) + '|grad';
      if (seen.has(k2)) continue; seen.add(k2);
      if (!st.length || st.some(x => !x)) { unsure.push({ el: name(el), text: t2, fg: '—', bg: '—', ratio: 0, need: 0, grad: true }); continue; }   /* oklab/color-mix — не посчитать */
      const { all: U, img: im } = bgUnder(el.parentElement), fs2 = parseFloat(s.fontSize), fw2 = +s.fontWeight || 400, need2 = fs2 >= 24 || (fs2 >= 18.66 && fw2 >= 700) ? 3 : 4.5;
      let worst = 99, wc = null, wb = null; for (const c of st) { if (!(c.a > 0)) continue; for (const u of U) { const r = ratio(over(c, u), u); if (r < worst) { worst = r; wc = over(c, u); wb = u; } } }
      if (wc && worst < need2) (im ? unsure : text).push({ el: name(el), text: t2, fg: hex(wc), bg: hex(wb), ratio: Math.round(worst * 100) / 100, need: need2, grad: true });
      continue; }
    if (parseFloat(s.fontSize) < 1) continue;   /* текст спрятан нулевым кеглем */
    const fg0 = parse(s.color); if (!fg0) continue;
    const { all, img } = bgUnder(el);
    let bg = all[0], cr = 99; for (const b of all) { const r = ratio(over(fg0, b), b); if (r < cr) { cr = r; bg = b; } }
    const fg = over(fg0, bg);
    const fs = parseFloat(s.fontSize), fw = +s.fontWeight || 400, big = fs >= 24 || (fs >= 18.66 && fw >= 700);
    const need = big ? 3 : 4.5;
    const t = Array.from(el.childNodes).filter(n => n.nodeType === 3).map(n => n.textContent.trim()).join(' ').slice(0, 30);
    const key = name(el) + '|' + hex(fg) + '|' + hex(bg);
    if (seen.has(key)) continue; seen.add(key);
    if (cr < need) (img ? unsure : text).push({ el: name(el), text: t, fg: hex(fg), bg: hex(bg), ratio: Math.round(cr * 100) / 100, need });
  }
  return { theme: light ? 'light' : 'dark', text, unsure, islands };
}
module.exports = { auditDom };
