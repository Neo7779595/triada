/* Движок QR-кодов «Мониторинга»: рисунок, проверка читаемости, файлы PNG, JPG, SVG и PDF.
   Грузится, только когда открыли редактор (qrsLoad в index.html). Из страницы ничего не берёт: на входе текст и дизайн.

   Дизайн: { dot, eye: 'sq'|'rd'|'ci'|'lf', fg, fg2, ec, bg, logo, text, tb }
     fg, fg2 — цвет точек и второй цвет перехода; ec — свой цвет углов; bg — фон, '' — прозрачный;
     logo — картинка (data: или свой адрес), пусто — без логотипа; text — надпись на рамке, tb — цвет рамки.
   Всё рисуется из одного списка контуров, поэтому SVG и PDF — одинаковые и векторные. */
(function () {
  'use strict';
  const HEX = /^#[0-9a-f]{6}$/i, hex = (c, d) => HEX.test(c || '') ? c.toLowerCase() : d, PAD = 4, FR = 6.5, K = .5523;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const PRESETS = [
    { k: 'classic', t: 'Классика', d: { dot: 'sq', eye: 'sq', fg: '#0d1430' } },
    { k: 'soft', t: 'Мягкий', d: { dot: 'rd', eye: 'rd', fg: '#a3194f', fg2: '#5a2ea6' } },
    { k: 'dots', t: 'Точки', d: { dot: 'ci', eye: 'ci', fg: '#0b5d4b' } },
    { k: 'leaf', t: 'Листья', d: { dot: 'lf', eye: 'lf', fg: '#1b3fa8', fg2: '#0d1430' } },
    { k: 'duo', t: 'Два цвета', d: { dot: 'rd', eye: 'rd', fg: '#0d1430', ec: '#c2185b', bg: '#ffe9f0' } },
    { k: 'frame', t: 'С рамкой', d: { dot: 'rd', eye: 'rd', fg: '#0d1430', text: 'Наведите камеру' } }];
  /* логотип: картинка прямо в дизайне, файл своего хранилища или путь этого же сайта. Чужой сервер и «//сервер» — нет */
  const OWN = 'https://frotqycnpnrsgncdylbq.supabase.co/storage/v1/object/public/project-logos/', PIC = u => /^data:image\/(png|jpeg|webp|svg\+xml)[;,]/.test(u) || /^\/(?![\/\\])[^\\\s]*$/.test(u) || (u.startsWith(OWN) && /^([\w-]+(\.[\w-]+)*\/)*[\w-]+(\.[\w-]+)*(\?v=\d+)?$/.test(u.slice(OWN.length)));
  const pick = (v, d) => ['sq', 'rd', 'ci', 'lf'].includes(v) ? v : d;
  function norm(x) { x = x || {}; const fg = hex(x.fg, '#0d1430'); return { dot: pick(x.dot, 'sq'), eye: pick(x.eye, 'sq'), fg, fg2: hex(x.fg2, ''), ec: hex(x.ec, ''), bg: x.bg === '' ? '' : hex(x.bg, '#ffffff'),
    logo: typeof x.logo === 'string' && PIC(x.logo) ? x.logo : '', text: String(x.text || '').replace(/\s+/g, ' ').trim().slice(0, 28), tb: hex(x.tb, fg) }; }

  /* ── контуры: M, L, C, Z ── */
  const box = (x, y, w, h, a, b, c, d) => { const p = [['M', x + a, y], ['L', x + w - b, y]], arc = (r, x1, y1, cx1, cy1, cx2, cy2, x2, y2) => { if (r) p.push(['C', cx1, cy1, cx2, cy2, x2, y2]); }, q = 1 - K;   // скругления: верх-лево, верх-право, низ-право, низ-лево
    arc(b, 0, 0, x + w - b * q, y, x + w, y + b * q, x + w, y + b); p.push(['L', x + w, y + h - c]); arc(c, 0, 0, x + w, y + h - c * q, x + w - c * q, y + h, x + w - c, y + h); p.push(['L', x + d, y + h]);
    arc(d, 0, 0, x + d * q, y + h, x, y + h - d * q, x, y + h - d); p.push(['L', x, y + a]); arc(a, 0, 0, x, y + a * q, x + a * q, y, x + a, y); p.push(['Z']); return p; };
  /* рамка 7×7 (или 5×5 у малых меток) с просветом: внешний контур и внутренний, заливка «чёт-нечет» */
  const ring = (x, y, s, f, turn) => { const r = { sq: [0, 0, 0, 0], rd: [.29, .29, .29, .29], ci: [.5, .5, .5, .5] }[f] || [[.36, 0, .36, 0], [0, .36, 0, .36], [0, .36, 0, .36]][turn || 0], R = r.map(v => v * s), i = r.map(v => v ? Math.max(0, v * s - 1) : 0); return box(x, y, s, s, ...R).concat(box(x + 1, y + 1, s - 2, s - 2, ...i)); };
  const core = (x, y, s, f) => { const r = { sq: 0, rd: .3, ci: .5, lf: .3 }[f] * s; return box(x, y, s, s, r, r, r, r); };
  function aligns(n) { const v = (n - 17) / 4; if (v < 2) return []; const k = Math.floor(v / 7) + 2, st = v === 32 ? 26 : Math.floor((v * 4 + k * 2 + 1) / (k * 2 - 2)) * 2, P = [6]; for (let p = n - 7; P.length < k; p -= st) P.splice(1, 0, p);
    const L = []; P.forEach((r, i) => P.forEach((c, j) => { if (!((i === 0 && j === 0) || (i === 0 && j === k - 1) || (i === k - 1 && j === 0))) L.push([r, c]); })); return L; }

  function shape(text, design) {
    const o = norm(design), q = window.qrcode(0, o.logo ? 'H' : 'Q'); q.addData(unescape(encodeURIComponent(text)), 'Byte'); q.make();
    const n = q.getModuleCount(), S = n + PAD * 2, H = S + (o.text ? FR : 0), lz = o.logo ? Math.round(n * .22 / 2) * 2 + 1 : 0, m = n / 2;
    const eye = (r, c) => (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7), hole = (r, c) => lz && Math.abs(r + .5 - m) < lz / 2 + .6 && Math.abs(c + .5 - m) < lz / 2 + .6;
    /* малые метки рисуем целиком: из отдельных кружков их не узнаёт половина сканеров. Под логотипом их нет */
    const A = o.dot === 'sq' ? [] : aligns(n).filter(([r, c]) => !hole(r, c) && !hole(r - 2, c - 2) && !hole(r + 2, c + 2)), inA = (r, c) => A.some(a => Math.abs(a[0] - r) < 3 && Math.abs(a[1] - c) < 3);
    const on = (r, c) => r >= 0 && c >= 0 && r < n && c < n && q.isDark(r, c) && !eye(r, c) && !hole(r, c) && !inA(r, c), dots = [], marks = [], eyes = [], put = (L, p) => { for (const s of p) L.push(s); };
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) { if (!on(r, c)) continue; const x = c + PAD, y = r + PAD;
      if (o.dot === 'sq') { let w = 1; while (on(r, c + w)) w++; put(dots, box(x, y, w, 1.02, 0, 0, 0, 0)); c += w - 1; }
      else if (o.dot === 'ci') put(dots, box(x + .01, y + .01, .98, .98, .49, .49, .49, .49));
      else { const T = on(r - 1, c), B = on(r + 1, c), L = on(r, c - 1), R = on(r, c + 1), h = .5, lf = o.dot === 'lf', e = .02; put(dots, box(x - (L ? e : 0), y - (T ? e : 0), 1 + (L ? e : 0) + (R ? e : 0), 1 + (T ? e : 0) + (B ? e : 0), !T && !L ? h : 0, !T && !R && !lf ? h : 0, !B && !R ? h : 0, !B && !L && !lf ? h : 0)); } }
    const f = o.dot === 'lf' ? 'rd' : o.dot; A.forEach(([r, c]) => { put(marks, ring(c - 2 + PAD, r - 2 + PAD, 5, f)); put(marks, core(c + PAD, r + PAD, 1, f)); });
    [[0, 0], [0, n - 7], [n - 7, 0]].forEach(([r, c], i) => { put(eyes, ring(c + PAD, r + PAD, 7, o.eye, i)); put(eyes, core(c + PAD + 2, r + PAD + 2, 3, o.eye)); });
    return { o, n, S, H, dots, marks, eyes, lz, back: o.text ? [{ p: box(0, 0, S, H, 4, 4, 4, 4), c: o.tb }, { p: box(1, 1, S - 2, S - 2, 3.2, 3.2, 3.2, 3.2), c: o.bg || '#ffffff' }] : o.bg ? [{ p: box(0, 0, S, S, 3, 3, 3, 3), c: o.bg }] : [] };
  }

  /* ── SVG ── */
  const num = v => String(Math.round(v * 1000) / 1000), path = p => p.map(s => s[0] + s.slice(1).map(num).join(' ')).join('');
  const lum = c => { const v = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255).map(x => x <= .04045 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4)); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
  const ink = c => lum(c) > .42 ? '#0d1430' : '#ffffff'; let uid = 0;
  function svg(text, design, a) { a = a || {}; const s = a.shape || shape(text, design), o = s.o, id = 'qg' + (++uid), g = o.fg2 ? 'url(#' + id + ')' : o.fg, z = s.lz, lx = s.S / 2 - z / 2;
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + s.S + ' ' + num(s.H) + '"' + (a.w ? ' width="' + a.w + '" height="' + Math.round(a.w * s.H / s.S) + '"' : '') + (a.cls ? ' class="' + esc(a.cls) + '"' : '') + (a.title ? ' role="img" aria-label="' + esc(a.title) + '"' : '') + '>'
      + (o.fg2 ? '<defs><linearGradient id="' + id + '" gradientUnits="userSpaceOnUse" x1="' + PAD + '" y1="' + PAD + '" x2="' + (s.n + PAD) + '" y2="' + (s.n + PAD) + '"><stop stop-color="' + o.fg + '"/><stop offset="1" stop-color="' + o.fg2 + '"/></linearGradient></defs>' : '')
      + s.back.map(b => '<path d="' + path(b.p) + '" fill="' + b.c + '"/>').join('') + '<path d="' + path(s.dots) + '" fill="' + g + '"/>' + (s.marks.length ? '<path fill-rule="evenodd" d="' + path(s.marks) + '" fill="' + g + '"/>' : '') + '<path fill-rule="evenodd" d="' + path(s.eyes) + '" fill="' + (o.ec || g) + '"/>'
      + (z && !a.bare ? '<clipPath id="' + id + 'l"><path d="' + path(box(lx, lx, z, z, z * .22, z * .22, z * .22, z * .22)) + '"/></clipPath><image href="' + esc(o.logo) + '" x="' + num(lx) + '" y="' + num(lx) + '" width="' + z + '" height="' + z + '" preserveAspectRatio="xMidYMid slice" clip-path="url(#' + id + 'l)"/>' : '')
      + (o.text ? '<text x="' + num(s.S / 2) + '" y="' + num(s.S + 3.7) + '" text-anchor="middle" font-family="Onest,Manrope,Arial,sans-serif" font-weight="700" font-size="' + num(fit(o.text, s.S)) + '" fill="' + ink(o.tb) + '">' + esc(o.text) + '</text>' : '') + '</svg>'; }
  /* надпись всегда помещается на рамку */
  let mc; function wide(t, px) { mc = mc || document.createElement('canvas').getContext('2d'); mc.font = '700 ' + px + 'px Onest,Manrope,Arial,sans-serif'; return mc.measureText(t).width; }
  function fit(t, S) { return Math.min(3.9, 100 * (S - 5) / Math.max(1, wide(t, 100))); }

  /* ── картинка ── */
  const dataUrl = new Map(); async function inline(u) { if (!u || /^data:/.test(u)) return u; if (!dataUrl.has(u)) dataUrl.set(u, fetch(u, { mode: 'cors', credentials: 'omit' }).then(r => { if (!r.ok) throw new Error('logo'); return r.blob(); }).then(b => new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = no; f.readAsDataURL(b); })).catch(e => { dataUrl.delete(u); throw e; })); return dataUrl.get(u); }
  async function own(design) { const o = norm(design); if (o.logo) o.logo = await inline(o.logo); return o; }   // в файле логотип лежит внутри: он откроется и без интернета
  const open = async u => { const i = new Image(); i.src = u; await i.decode(); return i; }, drop = c => { c.width = c.height = 0; };   // drop: Safari держит память холста, пока у него есть размер, и на десятке больших кодов она кончается
  async function logo(u) { try { await open(await inline(u)); return true; } catch (_e) { return false; } }   // откроется ли логотип
  /* больше этого iPhone холст не рисует: выходит пустым. Где рисует — размер не трогаем */
  const AREA = 4096 * 4096, draws = (c, x) => { try { x.fillRect(c.width - 1, c.height - 1, 1, 1); const y = x.getImageData(c.width - 1, c.height - 1, 1, 1).data[3] > 0; x.clearRect(0, 0, c.width, c.height); return y; } catch (_e) { return false; } };
  /* логотип кладём на холст сами: внутри SVG-картинки Safari в первый раз его пропускает, и в середине кода остаётся дыра */
  async function canvas(text, design, w, back) { const o = await own(design), s = shape(text, o), L = s.lz ? await open(o.logo) : null, i = await open('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg(text, o, { w, bare: 1, shape: s }))), c = document.createElement('canvas'); c.width = i.width; c.height = i.height; let x = c.getContext('2d');
    if (c.width * c.height > AREA && !(x && draws(c, x))) { const k = Math.sqrt(AREA / (i.width * i.height)); c.width = Math.floor(i.width * k); c.height = Math.floor(i.height * k); x = c.getContext('2d'); }
    if (back) { x.fillStyle = back; x.fillRect(0, 0, c.width, c.height); } x.drawImage(i, 0, 0, c.width, c.height);
    if (L) { const z = s.lz, at = s.S / 2 - z / 2, k = c.width / s.S, a = L.width || 1, b = L.height || 1, r = Math.max(z / a, z / b); x.save(); x.scale(k, k); x.imageSmoothingQuality = 'high'; x.clip(new Path2D(path(box(at, at, z, z, z * .22, z * .22, z * .22, z * .22)))); x.drawImage(L, at + (z - a * r) / 2, at + (z - b * r) / 2, a * r, b * r); x.restore(); }
    return c; }
  const blob = (c, t, q) => new Promise((ok, no) => c.toBlob(b => { drop(c); b ? ok(b) : no(new Error('image')); }, t, q));

  /* ── читается ли ──
     Смотрим так, как видит камера: три размера, снимок чуть размыт. Отдельно контраст: код светлее фона часть телефонов не берёт. */
  async function check(text, design) { const o = norm(design), bg = lum(o.bg || '#ffffff'), C = [o.fg, o.fg2, o.ec].filter(Boolean).map(lum), worst = Math.max(...C);
    if (worst >= bg) return { ok: false, why: 'light' }; if ((bg + .05) / (worst + .05) < 3) return { ok: false, why: 'pale' };
    const big = await canvas(text, o, 720, '#ffffff'); let good = 0; const sizes = [170, 250, 340];
    for (const w of sizes) { const c = document.createElement('canvas'), p = Math.round(w * .08); c.width = w + p * 2; c.height = Math.round(w * big.height / big.width) + p * 2; const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#e9e9e9'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; x.filter = 'blur(.6px)'; x.drawImage(big, p, p, w, c.height - p * 2);
      const r = window.jsQR(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height, { inversionAttempts: 'dontInvert' }); drop(c); if (r && r.data === text) good++; }
    drop(big); return { ok: good === sizes.length, why: good === sizes.length ? '' : 'shape', good }; }

  /* ── PDF: контуры векторные, логотип и надписи — картинками высокой чёткости ── */
  const rgb = c => [1, 3, 5].map(i => num(parseInt(c.slice(i, i + 2), 16) / 255)).join(' ');
  async function jpg(draw, w, h) { const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h); draw(c.getContext('2d'), c.width, c.height); return { w: c.width, h: c.height, b: new Uint8Array(await (await blob(c, 'image/jpeg', .95)).arrayBuffer()) }; }
  /* items: [{ text, design, title, sub }]; o: { mm — сторона кода, sheet — лист A4 с подписями } */
  async function pdf(items, o) { o = o || {}; const MM = 72 / 25.4, parts = [], off = []; let len = 0; const te = new TextEncoder(), add = x => { const b = typeof x === 'string' ? te.encode(x) : x; parts.push(b); len += b.length; }, objs = []; const obj = x => { objs.push(x); return objs.length; };
    const pagesId = obj(null), pages = [], stream = (d, b) => ({ d, b });
    const image = im => obj(stream('/Type /XObject /Subtype /Image /Width ' + im.w + ' /Height ' + im.h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode', im.b));
    const draw = async (pg, it, X, Y, W) => { const d = await own(it.design), s = shape(it.text, d), k = W / s.S, fx = v => num(X + v * k), fy = v => num(Y - v * k), put = (p, op) => { let l = ''; for (const c of p) { if (c[0] === 'Z') l += 'h '; else { for (let i = 1; i < c.length; i += 2) l += fx(c[i]) + ' ' + fy(c[i + 1]) + ' '; l += { M: 'm ', L: 'l ', C: 'c ' }[c[0]]; } } return l + op + '\n'; };
      let t = ''; s.back.forEach(b => { t += rgb(b.c) + ' rg ' + put(b.p, 'f'); });
      const fill = (p, c, nz) => { if (!p.length) return; if (c) { t += rgb(c) + ' rg ' + put(p, nz ? 'f' : 'f*'); return; } const n = 'S' + (pg.sh.length + 1); pg.sh.push([n, obj('<< /ShadingType 2 /ColorSpace /DeviceRGB /Coords [' + [fx(PAD), fy(PAD), fx(s.n + PAD), fy(s.n + PAD)].join(' ') + '] /Extend [true true] /Function << /FunctionType 2 /Domain [0 1] /C0 [' + rgb(s.o.fg) + '] /C1 [' + rgb(s.o.fg2) + '] /N 1 >> >>')]); t += 'q ' + put(p, nz ? 'W n' : 'W* n') + '/' + n + ' sh Q\n'; };
      /* точки чуть находят друг на друга, чтобы не было швов: их заливаем целиком, «чёт-нечет» оставил бы просветы */
      fill(s.dots, s.o.fg2 ? '' : s.o.fg, true); fill(s.marks, s.o.fg2 ? '' : s.o.fg); fill(s.eyes, s.o.ec || (s.o.fg2 ? '' : s.o.fg));
      const pic = (im, x, y, w, h) => { const n = 'I' + (pg.im.length + 1); pg.im.push([n, image(im)]); t += 'q ' + [num(w * k), 0, 0, num(h * k), fx(x), num(Y - (y + h) * k)].join(' ') + ' cm /' + n + ' Do Q\n'; };
      if (s.lz) { const i = new Image(); i.src = d.logo; await i.decode(); const z = s.lz, px = 600; pic(await jpg((x, w) => { x.fillStyle = s.o.bg || '#ffffff'; x.fillRect(0, 0, w, w); x.beginPath(); x.roundRect(0, 0, w, w, w * .22); x.clip(); const a = i.width || 1, b = i.height || 1, r = Math.max(w / a, w / b); x.drawImage(i, (w - a * r) / 2, (w - b * r) / 2, a * r, b * r); }, px, px), s.S / 2 - z / 2, s.S / 2 - z / 2, z, z); }
      if (s.o.text) { const w = s.S - 5, h = 5, q = 60; pic(await jpg((x, W2, H2) => { x.fillStyle = s.o.tb; x.fillRect(0, 0, W2, H2); x.fillStyle = ink(s.o.tb); x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.font = '700 ' + fit(s.o.text, s.S) * q + 'px Onest,Manrope,Arial,sans-serif'; x.fillText(s.o.text, W2 / 2, 3.95 * q); }, w * q, h * q), 2.5, s.S - .25, w, h); }
      pg.t += t; return W * s.H / s.S; };
    const label = async (pg, str, X, Y, W, size, weight, color) => { if (!str) return; const q = 6, im = await jpg((x, w, h) => { x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, h); x.fillStyle = color; x.font = weight + ' ' + size * q + 'px Onest,Manrope,Arial,sans-serif'; x.textBaseline = 'middle'; let t = str; while (t.length > 3 && x.measureText(t).width > w) t = t.slice(0, -2).trimEnd() + '…'; x.fillText(t, 0, h / 2); }, W * q, size * 1.5 * q), n = 'I' + (pg.im.length + 1); pg.im.push([n, image(im)]); pg.t += 'q ' + [num(W), 0, 0, num(size * 1.5), num(X), num(Y - size * 1.5)].join(' ') + ' cm /' + n + ' Do Q\n'; };
    const page = (w, h) => { const p = { w, h, t: '', im: [], sh: [] }; pages.push(p); return p; };
    if (o.sheet) { const PW = 210 * MM, PH = 297 * MM, m = 14 * MM, col = 3, gap = 8 * MM, cw = (PW - m * 2 - gap * (col - 1)) / col; let pg = null, x = 0, y = 0, rowH = 0;
      for (const it of items) { const need = cw * 1.17 + 12 * MM; if (!pg || (x === 0 && y - need < m)) { pg = page(PW, PH); x = 0; y = PH - m; if (o.title && pages.length === 1) { await label(pg, o.title, m, y, PW - m * 2, 15, 700, '#0d1430'); y -= 11 * MM; } } const X = m + x * (cw + gap), h = await draw(pg, it, X, y, cw); await label(pg, it.title, X, y - h - 2 * MM, cw, 10.5, 700, '#0d1430'); await label(pg, it.sub, X, y - h - 7.4 * MM, cw, 8.5, 500, '#59617a'); rowH = Math.max(rowH, h + 16 * MM); if (++x === col) { x = 0; y -= rowH; rowH = 0; } } }
    else for (const it of items) { const W = (o.mm || 100) * MM, s = shape(it.text, it.design), pg = page(W, W * s.H / s.S); await draw(pg, it, 0, pg.h, W); }
    const kids = pages.map(p => { const c = obj(stream('', te.encode(p.t))); return obj('<< /Type /Page /Parent ' + pagesId + ' 0 R /MediaBox [0 0 ' + num(p.w) + ' ' + num(p.h) + '] /Resources << /XObject << ' + p.im.map(i => '/' + i[0] + ' ' + i[1] + ' 0 R').join(' ') + ' >> /Shading << ' + p.sh.map(i => '/' + i[0] + ' ' + i[1] + ' 0 R').join(' ') + ' >> >> /Contents ' + c + ' 0 R >>'); });
    objs[pagesId - 1] = '<< /Type /Pages /Count ' + kids.length + ' /Kids [' + kids.map(i => i + ' 0 R').join(' ') + '] >>'; const root = obj('<< /Type /Catalog /Pages ' + pagesId + ' 0 R >>');
    add('%PDF-1.4\n'); add(new Uint8Array([37, 226, 227, 207, 211, 10])); objs.forEach((x, i) => { off[i] = len; add((i + 1) + ' 0 obj\n'); if (typeof x === 'string') add(x); else { add('<< ' + x.d + ' /Length ' + x.b.length + ' >>\nstream\n'); add(x.b); add('\nendstream'); } add('\nendobj\n'); });
    const at = len; add('xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n' + off.map(v => String(v).padStart(10, '0') + ' 00000 n \n').join('') + 'trailer\n<< /Size ' + (objs.length + 1) + ' /Root ' + root + ' 0 R >>\nstartxref\n' + at + '\n%%EOF'); return new Blob(parts, { type: 'application/pdf' }); }

  async function file(fmt, text, design, o) { o = o || {}; if (fmt === 'svg') return new Blob([svg(text, await own(design), { w: o.px || 1000 })], { type: 'image/svg+xml' }); if (fmt === 'pdf') return pdf([{ text, design }], { mm: o.mm });
    const c = await canvas(text, design, o.px || 2000, fmt === 'jpg' ? (norm(design).bg || '#ffffff') : ''); return blob(c, fmt === 'jpg' ? 'image/jpeg' : 'image/png', .95); }
  /* архив без сжатия: картинки внутри уже сжаты. files: [[имя, Blob]] */
  let CT; const crc = b => { if (!CT) CT = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; }); let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CT[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  async function zip(files) { const te = new TextEncoder(), out = [], dir = []; let off = 0; const D = new Date(), tm = D.getHours() << 11 | D.getMinutes() << 5 | D.getSeconds() >> 1, dt = (D.getFullYear() - 1980) << 9 | (D.getMonth() + 1) << 5 | D.getDate(), rec = L => { const b = new Uint8Array(L.reduce((a, x) => a + x[1], 0)), v = new DataView(b.buffer); let p = 0; L.forEach(([n, s]) => { s === 2 ? v.setUint16(p, n, true) : v.setUint32(p, n, true); p += s; }); return b; };
    for (const [name, blob] of files) { const n = te.encode(name), b = new Uint8Array(await blob.arrayBuffer()), H = [[20, 2], [0x800, 2], [0, 2], [tm, 2], [dt, 2], [crc(b), 4], [b.length, 4], [b.length, 4], [n.length, 2], [0, 2]]; const h = rec([[0x04034b50, 4]].concat(H)); dir.push(rec([[0x02014b50, 4], [20, 2]].concat(H, [[0, 2], [0, 2], [0, 2], [0, 4], [off, 4]])), n); out.push(h, n, b); off += h.length + n.length + b.length; }
    const z = dir.reduce((a, x) => a + x.length, 0); return new Blob(out.concat(dir, [rec([[0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [z, 4], [off, 4], [0, 2]])]), { type: 'application/zip' }); }

  window.QRS = { PRESETS, norm, svg, check, file, pdf, zip, logo };
})();
