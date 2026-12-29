/* probe_theme — светлая тема включается целиком, сразу и без вспышки.

   Что здесь ломается:
   — тема ставится после первого стиля: страница на миг тёмная и «мигает» в светлую;
   — выбор не запоминается или не доходит до другой открытой вкладки;
   — по умолчанию у всех включается не та тема (до открытия переключателя — тёмная);
   — токены светлой темы разъезжаются с утверждённым макетом «Фарфор»;
   — встроенные элементы браузера (календарь, прокрутка) остаются тёмными на светлом;
   — смена темы пускает плавную перекраску сотен элементов (рывок) и не сообщает
     графикам, что пора перерисоваться;
   — бумажные документы (PDF паспорта проекта) перекрашиваются вместе с темой;
   — переключатель не находится: кнопка в шапке кабинета клиента,
     основателя (на экране входа её нет — так решил владелец), «Оформление» в профиле, выбор в листе профиля
     на телефоне; «как в системе» не следует за настройкой устройства;
   — где-то в кабинете остался текст, нечитаемый на светлом (ниже 4,5:1 по WCAG,
     для крупного — 3:1), или тёмный «остров» от тёмной темы: разделы, вкладки
     карточки проекта и финансов, окна и телефон проверяются целиком;
   — подсветки, рамки и заливки, нарисованные полупрозрачным белым (на тёмном —
     «чуть светлее фона»), на светлом исчезают, а мятные и чёрные — режут глаз:
     в светлой теме их не должно остаться ни в одном разделе.
   Наружу ничего не уходит: все запросы не к 127.0.0.1 обрываются. */
const { chromium } = require('playwright');
const { setup } = require('./_fake_agency');
const { auditDom } = require('./theme/contrast');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const URL = 'http://127.0.0.1:8897/index.html';

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.route(u => !/^http:\/\/127\.0\.0\.1[:/]/.test(String(u)), r => r.abort());
  /* В каждый документ до его кода: запомнить тему на момент появления первого <style> */
  await ctx.addInitScript(() => {
    window.__thAtStyle = undefined;
    new MutationObserver((ms, o) => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeName === 'STYLE' && window.__thAtStyle === undefined) {
      window.__thAtStyle = document.documentElement.getAttribute('data-theme'); o.disconnect(); return; } })
      .observe(document, { childList: true, subtree: true });
  });
  const errs = [];
  const page = await ctx.newPage(); page.on('pageerror', e => errs.push(String(e).slice(0, 160)));
  const look = (p) => p.evaluate(() => {
    const cs = getComputedStyle(document.documentElement), bs = getComputedStyle(document.body);
    const v = k => cs.getPropertyValue(k).trim();
    return { th: document.documentElement.getAttribute('data-theme'), atStyle: window.__thAtStyle, body: bs.backgroundColor, txt: bs.color, scheme: cs.colorScheme,
      meta: document.querySelector('meta[name="theme-color"]').getAttribute('content'), url: location.search, stored: localStorage.getItem('dt-theme'),
      tok: { bg: v('--bg'), bg1: v('--bg-1'), bg2: v('--bg-2'), txt2: v('--txt-2'), txt3: v('--txt-3'), acc: v('--accent'), ink: v('--accent-ink'), pos: v('--pos'), neg: v('--neg'), warn: v('--warn'), fg: v('--fg-rgb'), shk: v('--sh-k') } };
  });

  console.log('[1] по умолчанию — тёмная, как сейчас у всех');
  await page.goto(URL, { waitUntil: 'load' });
  const D = await look(page);
  ok('без выбора тема тёмная: фон #0A0B0D, текст #EAECEF; схема документа прежняя (normal) — системные кнопки и поля не перекрашены', D.th === 'dark' && D.body === 'rgb(10, 11, 13)' && D.txt === 'rgb(234, 236, 239)' && D.scheme === 'normal', D);
  const DF = await page.evaluate(() => { const r = {}; for (const c of ['sch-inp', 'dinp', 'prs-dsel']) { const e = document.createElement(c === 'prs-dsel' ? 'select' : 'input'); e.className = c; document.body.appendChild(e); r[c] = getComputedStyle(e).colorScheme; e.remove(); } return r; });
  ok('поля с календарём и списком в тёмной теме — тёмные, как были', Object.values(DF).every(x => x === 'dark'), DF);
  ok('цвет строки браузера тёмный (#0A0B0D)', D.meta === '#0A0B0D', D.meta);

  console.log('[2] ссылка ?theme=light — светлая с первого кадра');
  await page.goto(URL + '?theme=light#x', { waitUntil: 'load' });
  const L = await look(page);
  ok('тема светлая уже к первому <style> — страница не мигает тёмной', L.atStyle === 'light', L.atStyle);
  ok('фон страницы #F5F4F0, текст #17181B', L.th === 'light' && L.body === 'rgb(245, 244, 240)' && L.txt === 'rgb(23, 24, 27)', L);
  ok('цвет строки браузера светлый (#F5F4F0)', L.meta === '#F5F4F0', L.meta);
  ok('выбор запомнен, параметр из адреса убран, якорь остался', L.stored === 'light' && L.url === '' && (await page.evaluate(() => location.hash)) === '#x', [L.stored, L.url]);
  /* экран входа: марка DETROYD и подписи градиентом — каждый цвет градиента читается на карточке */
  /* буквы марки въезжают анимацией (до ~1,4 с): пока буква прозрачна, аудит её не видит — ждём конца въезда */
  await page.evaluate(() => Promise.all([...document.querySelectorAll('.lc-word b')].flatMap(b => b.getAnimations().filter(a => a.effect && a.effect.getComputedTiming().iterations !== Infinity).map(a => a.finished.catch(() => {})))));
  const LG = await page.evaluate(auditDom, {});
  const LGn = await page.evaluate(() => document.querySelectorAll('.lc-word b').length);
  ok('экран входа в светлой теме читаем — и марка DETROYD (' + 7 + ' букв), и «SMART SYSTEM», и подвал', LGn === 7 && LG.text.length === 0, LG.text.map(x => x.ratio + ' ' + x.fg + ' ' + x.el.split(' > ').pop() + ' «' + x.text + '»'));
  /* значения — из утверждённого макета «Фарфор» */
  const T = L.tok;
  ok('токены «Фарфор»: фон, карточка, подложка', T.bg === '#F5F4F0' && T.bg1 === '#FFFFFF' && T.bg2 === '#EFEEE9', T);
  ok('токены «Фарфор»: второй текст #51565F, подписи #5D626B', T.txt2 === '#51565F' && T.txt3 === '#5D626B', T);
  ok('акцент — глубокий бирюзовый #076A5A, текст на нём белый', T.acc === '#076A5A' && T.ink === '#FFFFFF', T);
  ok('успех #106B3E, ошибка #A9381F, предупреждение #7E520A — читаемы и на своей тонированной заливке', T.pos === '#106B3E' && T.neg === '#A9381F' && T.warn === '#7E520A', T);
  ok('подсветка поверх фона — тёмными чернилами, тени мягче (0,45)', T.fg === '28 25 20' && T.shk === '.45', T);

  /* контраст считаем здесь же, по формуле WCAG: текст к белому, к подложкам и к своей «-dim» заливке */
  const CR = await page.evaluate(() => { const cs = getComputedStyle(document.documentElement), v = k => cs.getPropertyValue(k).trim();
    const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); const lum = c => c.map(x => { x /= 255; return x <= .03928 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4); }).reduce((s, x, i) => s + x * [.2126, .7152, .0722][i], 0);
    const cr = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
    const mix = (f, b, a) => f.map((x, i) => x * a + b[i] * (1 - a));
    const out = {}; for (const t of ['--txt-2', '--txt-3', '--accent', '--pos', '--neg', '--warn', '--violet']) { const c = rgb(v(t)); let m = 99;
      for (const bg of ['--bg-1', '--bg', '--bg-2', '--bg-3', '--bg-side']) m = Math.min(m, cr(c, rgb(v(bg))));
      if (t !== '--txt-2' && t !== '--txt-3') m = Math.min(m, cr(c, mix(c, rgb(v('--bg-1')), .10)));
      out[t] = Math.round(m * 100) / 100; } return out; });
  ok('каждый цвет текста ≥ 4,5:1 к карточке, фону, подложкам, меню и своей заливке 10%', Object.values(CR).every(x => x >= 4.5), CR);

  /* соседние параметры адреса остаются */
  const Q = {};
  for (const [q, want] of [['?a=1&theme=light&b=2', '?a=1&b=2'], ['?theme=light&a=1', '?a=1'], ['?a=1&theme=dark', '?a=1']]) {
    await page.goto(URL + q, { waitUntil: 'load' }); Q[q] = [await page.evaluate(() => location.search), await page.evaluate(() => thGet())]; Q[q].push(Q[q][0] === want); }
  ok('из адреса убирается только theme=…, остальные параметры на месте', Object.values(Q).every(x => x[2]), Q);
  ok('?…&theme=dark включает тёмную', Q['?a=1&theme=dark'][1] === 'dark', Q);
  await page.goto(URL + '?theme=light', { waitUntil: 'load' });

  console.log('[3] поля даты и выбора — в схеме темы');
  const F = await page.evaluate(() => { const r = {}; for (const c of ['sch-inp', 'dinp', 'prs-dsel']) { const e = document.createElement(c === 'prs-dsel' ? 'select' : 'input'); e.className = c; document.body.appendChild(e); r[c] = getComputedStyle(e).colorScheme; e.remove(); } return r; });
  ok('поля .sch-inp, .dinp, .prs-dsel рисуются светлыми, а не тёмными на светлом', Object.values(F).every(x => x === 'light'), F);

  console.log('[4] перезагрузка и переключение');
  await page.goto(URL, { waitUntil: 'load' });
  ok('после перезагрузки без параметра — снова светлая', (await look(page)).th === 'light');
  const S = await page.evaluate(async () => {
    let ev = 0; document.addEventListener('themechange', e => { ev++; window.__evTh = e.detail.theme; });
    thSet('dark'); const swapNow = document.documentElement.classList.contains('th-swap');
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))));
    const swapAfter = document.documentElement.classList.contains('th-swap');
    thSet('dark');   // повтор — ничего не делает
    return { th: thGet(), ev, evTh: window.__evTh, swapNow, swapAfter, stored: localStorage.getItem('dt-theme'), body: getComputedStyle(document.body).backgroundColor,
      meta: document.querySelector('meta[name="theme-color"]').getAttribute('content') };
  });
  ok('thSet("dark") — тёмная сразу, выбор сохранён, строка браузера тёмная', S.th === 'dark' && S.stored === 'dark' && S.body === 'rgb(10, 11, 13)' && S.meta === '#0A0B0D', S);
  ok('графикам сообщено ровно один раз (themechange, detail.theme = dark)', S.ev === 1 && S.evTh === 'dark', S);
  ok('на время смены плавные перекраски выключены и через два кадра включены обратно', S.swapNow && !S.swapAfter, S);

  console.log('[5] вторая вкладка подхватывает выбор');
  const p2 = await ctx.newPage(); await p2.goto(URL, { waitUntil: 'load' });
  await page.evaluate(() => thSet('light')); await p2.waitForTimeout(300);
  ok('выбрали светлую в одной вкладке — вторая тоже светлая', (await p2.evaluate(() => thGet())) === 'light');
  await p2.close();

  console.log('[6] бумага не перекрашивается');
  const P = await page.evaluate(() => { const h = document.createElement('div'); h.className = 'ppd-host'; document.body.appendChild(h);
    const r = [getComputedStyle(h).backgroundColor, getComputedStyle(h).color]; thSet('dark'); const r2 = [getComputedStyle(h).backgroundColor, getComputedStyle(h).color]; h.remove(); return [r, r2]; });
  ok('PDF паспорта проекта — белый лист с тёмным текстом в обеих темах', P[0][0] === 'rgb(255, 255, 255)' && P[0][0] === P[1][0] && P[0][1] === P[1][1], P);

  console.log('[7] полупрозрачные белый, чёрный и мята — переведены на каналы темы');
  /* кабинет владельца с агентством в памяти; обходим разделы в светлой теме */
  await page.evaluate(() => thSet('light'));
  await page.evaluate(setup, { projects: 4, tasks: 2, ops: 60 });
  await page.evaluate(() => { document.getElementById('page-login').classList.add('hidden'); return window.tLoadAll('agency_owner'); });
  const scan = () => { const bad = { white: [], black: [], mint: [] }; const P = ['backgroundColor', 'borderTopColor', 'borderBottomColor', 'borderLeftColor', 'borderRightColor'];
    const nm = e => e.tagName.toLowerCase() + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/)[0] : '');
    for (const el of document.querySelectorAll('#app-ag *')) { const s = getComputedStyle(el); if (s.display === 'none') continue;
      if (/rgba\(0, 0, 0, [\d.]+\)/.test(s.boxShadow) && !/inset/.test(s.boxShadow)) bad.black.push(nm(el) + '(тень)');
      for (const p of P) { if (p !== 'backgroundColor' && parseFloat(s[p.replace('Color', 'Width')]) === 0) continue;
        const m = /^rgba\((\d+), (\d+), (\d+), ([\d.]+)\)$/.exec(s[p]); if (!m || +m[4] === 0) continue; const c = m.slice(1, 4).join(',');
        if (c === '255,255,255' && +m[4] < .5) bad.white.push(nm(el)); else if (c === '0,0,0') bad.black.push(nm(el)); else if (c === '55,230,200') bad.mint.push(nm(el)); } }
    for (const k in bad) bad[k] = [...new Set(bad[k])].slice(0, 6); return bad; };
  const SC = {};
  for (const m of ['overview', 'projects', 'planner', 'finance', 'deadlines', 'team']) { await page.evaluate(m => agNav(m), m); await page.waitForTimeout(700); SC[m] = await page.evaluate(scan); }
  const flat = k => Object.entries(SC).filter(([, v]) => v[k].length).map(([m, v]) => m + ': ' + v[k].join(' '));
  ok('в светлой теме нет заливок и рамок полупрозрачным белым — на светлом они не видны (6 разделов)', flat('white').length === 0, flat('white'));
  ok('нет полупрозрачного чёрного — тени и затемнения тёплыми чернилами и мягче', flat('black').length === 0, flat('black'));
  ok('нет полупрозрачной мяты — оттенки акцента из глубокого бирюзового', flat('mint').length === 0, flat('mint'));

  console.log('[8] отдельные документы — без токенов кабинета, цвета свои');
  /* лист договора (srcdoc) и заставка вкладки собираются отдельными документами: там нет :root
     кабинета, и цвет «из канала темы» стал бы пустым — пропали бы тени листа и свечение заставки */
  const SD = await page.evaluate(async () => {
    const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;left:0;top:0;width:800px;height:400px'; document.body.appendChild(f);
    f.srcdoc = _clDocPage('<div class="sheet"><p>Договор DTR SYSTEM</p></div>');   /* лист — как его отдаёт разбор docx */ await new Promise(r => f.onload = r);
    const sh = f.contentDocument.querySelector('.sheet'); const r = { sheet: sh ? f.contentWindow.getComputedStyle(sh).boxShadow : 'нет листа' };
    const t = { document: f.contentDocument };   /* заставка пишет в «вкладку» — даём ей пустой документ рамки */
    f.contentDocument.open(); f.contentDocument.close(); _pdTabLoader(t, 'Отчёт', 'Готовим'); await new Promise(r => setTimeout(r, 150));
    const dot = f.contentDocument.querySelector('.s'); r.dot = dot ? f.contentWindow.getComputedStyle(dot).backgroundColor : 'нет точки';
    f.remove(); return r; });
  ok('лист договора отбрасывает тень (не none)', /rgba?\(/.test(SD.sheet) && SD.sheet !== 'none', SD);
  ok('точки заставки вкладки закрашены (не прозрачные)', SD.dot !== 'rgba(0, 0, 0, 0)' && /rgb/.test(SD.dot), SD);

  console.log('[9] весь кабинет в светлой теме читаем');
  await page.evaluate(() => thSet('light'));
  const AU = {};
  /* цвет-токен, склеенный с hex-прозрачностью («var(--accent)22»), — недействительный CSS: заливка пропадает в обеих темах */
  const BADV = {};
  const glued = () => page.evaluate(() => [...document.querySelectorAll('[style*="var(--"]')].map(e => e.getAttribute('style')).filter(st => /var\(--[\w-]+(?:,[^)]*\))?\)[0-9a-f]{2}\b/i.test(st)).slice(0, 3));
  const au = async (name) => { const g = await glued(); if (g.length) BADV[name] = g;
    const r = await page.evaluate(auditDom, {}); if (r.text.length || r.islands.length)
    AU[name] = r.text.map(x => x.ratio + ' ' + x.fg + '/' + x.bg + ' ' + x.el.split(' > ').pop() + ' «' + x.text + '»').concat(r.islands.map(x => 'остров ' + x.bg + ' ' + x.el.split(' > ').pop())).slice(0, 4); };
  const closeAll = () => page.evaluate(() => { try { pd2Close(); } catch (e) {} document.querySelectorAll('.ov.on').forEach(o => o.classList.remove('on')); });
  for (const m of await page.evaluate(() => Object.keys(AG_MODULES))) { await page.evaluate(m => agNav(m), m); await page.waitForTimeout(500); await au('раздел ' + m); }
  await page.evaluate(() => agNav('finance')); await page.waitForTimeout(500);
  for (const t of await page.evaluate(() => [...document.querySelectorAll('#app-ag [role="tab"]')].map(b => b.id))) {
    await page.evaluate(id => document.getElementById(id).click(), t); await page.waitForTimeout(400); await au('финансы · ' + t); }
  await page.evaluate(() => { agNav('projects'); openProject(0); }); await page.waitForTimeout(700);
  for (const t of await page.evaluate(() => [...document.querySelectorAll('[onclick^="pdTab("]')].map(b => b.getAttribute('onclick')))) {
    await page.evaluate(js => (0, eval)(js), t); await page.waitForTimeout(500); await au('проект · ' + t); }
  await closeAll();
  for (const f of ['_clk3Open', 'openNewProject', 'openTemplatesSettings', 'cmdkOpen', 'ntfOpen', 'myProfileOpen', 'opTwOpen', 'finAccOpen', 'finLogOpen', 'finNextOpen', 'openTeamCompose']) {
    await page.evaluate(() => agNav('projects')); await page.waitForTimeout(250);
    await page.evaluate(async f => { try { await window[f](); } catch (e) {} }, f); await page.waitForTimeout(600); await au('окно ' + f);
    await closeAll(); await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await page.waitForTimeout(250); }
  await page.setViewportSize({ width: 390, height: 844 });
  for (const m of ['projects', 'planner', 'finance', 'overview', 'team']) { await page.evaluate(m => agNav(m), m); await page.waitForTimeout(500); await au('телефон · ' + m); }
  await page.setViewportSize({ width: 1280, height: 800 });
  ok('светлая тема: во всех разделах, вкладках проекта и финансов, окнах и на телефоне нет нечитаемого текста и тёмных островов', Object.keys(AU).length === 0, AU);
  /* два места, где цвет из данных JS склеивают с альфой: люди в блоке Telegram базы знаний проекта и знак проекта в списках Финансов */
  const KB = await page.evaluate(() => { const out = [];
    try { out.push(_kbSecTg({ id: 'p1', name: 'DeTroyd Smart' }, { client: { full_name: 'Нур-Ислам' }, lead: { full_name: 'Мираншах' }, team: [] }, 1)); } catch (e) { out.push('ошибка ' + e); }
    return out.join(''); });
  const kbGl = (KB.match(/(?:background|color):\s*var\(--[\w-]+(?:,[^)]*\))?\)[0-9a-f]{2}\b/gi) || []);
  ok('люди в блоке Telegram базы знаний: подложка аватара — действительный цвет, не «var(--…)22»', !/^ошибка/.test(KB) && /kb-tgp/.test(KB) && kbGl.length === 0, kbGl.length ? kbGl : KB.slice(0, 120));
  ok('нигде цвет-токен не склеен с hex-прозрачностью (заливки не пропадают)', Object.keys(BADV).length === 0, BADV);

  console.log('[10] клиентский кабинет в светлой теме читаем');
  await page.goto(URL, { waitUntil: 'load' });
  await page.evaluate(() => {
    window.__me = { id: 'cl1', full_name: 'Нур-Ислам', role: 'client', agency_id: 'AG' }; window.tMe = () => window.__me; window.ME = window.__me; window.LIVE = false;
    const q = { then: (r) => Promise.resolve({ data: [], error: null }).then(r) }; const ch = () => new Proxy(q, { get: (t, k) => k === 'then' ? t.then : () => ch() });
    window.SB.from = () => ch(); window.SB.rpc = () => Promise.resolve({ data: null, error: null });
    window.CLP = { id: 'p1', name: 'DeTroyd Smart', logo: 'D', logoUrl: null, cl_hidden: [] }; window.PROJECTS = [window.CLP];
    document.getElementById('page-login').classList.add('hidden'); document.getElementById('app-cl').classList.add('on'); });
  const CA = {};
  for (const m of ['overview', 'stages', 'reports', 'updates', 'passport', 'documents', 'content', 'board']) {
    await page.evaluate(m => { try { clNav(m); } catch (e) {} }, m); await page.waitForTimeout(500);
    const r = await page.evaluate(auditDom, {}); if (r.text.length || r.islands.length) CA[m] = r.text.map(x => x.ratio + ' ' + x.el.split(' > ').pop() + ' «' + x.text + '»').concat(r.islands.map(x => 'остров ' + x.el)).slice(0, 4); }
  ok('клиентский кабинет: 8 разделов без нечитаемого текста и тёмных островов', Object.keys(CA).length === 0, CA);

  console.log('[11] переключатель темы');
  const sw = await ctx.newPage(); sw.on('pageerror', e => errs.push(String(e).slice(0, 160)));
  await sw.goto(URL + '?theme=dark', { waitUntil: 'load' });
  const B0 = await sw.evaluate(() => [...document.querySelectorAll('[data-th-btn]')].map(b => ({ in: (b.closest('#app,#app-ag,#app-cl,#page-login') || {}).id, p: b.getAttribute('aria-pressed'), l: b.getAttribute('aria-label') })));
  ok('кнопка темы есть в шапке кабинета клиента и основателя, на экране входа её нет; у агентства — в окне «Настройки» (probe_agglass)', ['app', 'app-cl'].every(id => B0.some(b => b.in === id)) && !B0.some(b => b.in === 'page-login') && await sw.evaluate(() => !!document.querySelector('#app-ag .side-profile-inner[title^="Настройки"]')), B0);
  ok('кнопка — переключатель «Светлая тема»: подпись постоянная, на тёмной не нажат', B0.every(b => b.p === 'false' && b.l === 'Светлая тема'), B0);
  await sw.evaluate(() => document.querySelector('#app-cl [data-th-btn]').click()); await sw.waitForTimeout(150);
  const B1 = await sw.evaluate(() => ({ th: thGet(), st: localStorage.getItem('dt-theme'), sb: document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]').content,
    btn: [...document.querySelectorAll('[data-th-btn]')].map(b => b.getAttribute('aria-pressed') + '|' + b.getAttribute('aria-label') + '|' + b.title) }));
  ok('нажатие в кабинете клиента — светлая, выбор запомнен, все кнопки нажаты, подсказка «Включить тёмную тему»', B1.th === 'light' && B1.st === 'light' && B1.btn.every(x => x === 'true|Светлая тема|Включить тёмную тему'), B1);
  ok('на светлой строка состояния iPhone — тёмным текстом (default), на тёмной — black-translucent', B1.sb === 'default' && (await sw.evaluate(() => { thToggle(); return document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]').content + '|' + thGet(); })) === 'black-translucent|dark');
  /* «как в системе» — следует за устройством и меняется вместе с ним */
  /* событие смены системной темы приходит с задержкой (до ~0,4 с под нагрузкой) — ждём состояние, а не время */
  await sw.emulateMedia({ colorScheme: 'light' }); await sw.evaluate(() => thSet('auto'));
  await sw.waitForFunction(() => thGet() === 'light', null, { timeout: 3000 }).catch(() => {});
  const A1 = await sw.evaluate(() => thGet()); await sw.emulateMedia({ colorScheme: 'dark' });
  await sw.waitForFunction(() => thGet() === 'dark', null, { timeout: 3000 }).catch(() => {});
  const A2 = await sw.evaluate(() => thGet());
  await sw.reload({ waitUntil: 'load' }); const A3 = await sw.evaluate(() => [thGet(), localStorage.getItem('dt-theme'), window.__thAtStyle]);
  await sw.emulateMedia({ colorScheme: 'light' }); await sw.reload({ waitUntil: 'load' }); const A4 = await sw.evaluate(() => [thGet(), window.__thAtStyle]);
  ok('«как в системе»: светлая при светлой системе, тёмная — когда система стала тёмной, без перезагрузки', A1 === 'light' && A2 === 'dark', [A1, A2]);
  ok('«как в системе» сохраняется и с первого кадра берёт тему устройства', A3[0] === 'dark' && A3[1] === 'auto' && A3[2] === 'dark' && A4[0] === 'light' && A4[1] === 'light', [A3, A4]);
  /* профиль: раздел «Оформление» */
  await sw.evaluate(() => thSet('dark'));
  await sw.evaluate(setup, { projects: 2, tasks: 1, ops: 10 });
  await sw.evaluate(() => { document.getElementById('page-login').classList.add('hidden'); return window.tLoadAll('agency_owner'); });
  await sw.evaluate(() => { myProfileOpen(); pm3Go('th'); }); await sw.waitForTimeout(600);
  const P0 = await sw.evaluate(() => [...document.querySelectorAll('#ov-pd2 [data-th-opt]')].map(b => b.getAttribute('data-th-opt') + (b.getAttribute('aria-checked') === 'true' ? '*' : '')));
  ok('в профиле «Оформление»: Тёмная (выбрана), Светлая, Стекло, Как в системе', P0.join() === 'dark*,light,glass,auto', P0);
  /* с клавиатуры: в группе один Tab-стоп (выбранный), стрелка вправо — следующий вариант */
  const KT = await sw.evaluate(() => [...document.querySelectorAll('#ov-pd2 [data-th-opt]')].map(b => b.tabIndex).join());
  await sw.focus('#ov-pd2 [data-th-opt="dark"]'); await sw.keyboard.press('ArrowRight'); await sw.waitForTimeout(150);
  const KR = await sw.evaluate(() => [thGet(), document.activeElement && document.activeElement.getAttribute('data-th-opt')]);
  ok('выбор темы с клавиатуры: Tab — только на выбранный, стрелка → «Светлая» и фокус на ней', KT === '0,-1,-1,-1' && KR[0] === 'light' && KR[1] === 'light', [KT, KR]);
  await sw.keyboard.press('ArrowLeft'); await sw.waitForTimeout(150);
  await sw.click('#ov-pd2 [data-th-opt="light"]'); await sw.waitForTimeout(200);
  const P1 = await sw.evaluate(() => [thGet(), [...document.querySelectorAll('#ov-pd2 [data-th-opt]')].map(b => b.getAttribute('aria-checked')).join()]);
  ok('выбор «Светлая» в профиле — тема светлая, отмечен именно он', P1[0] === 'light' && P1[1] === 'false,true,false,false', P1);
  const PA = await sw.evaluate(auditDom, {});
  ok('раздел «Оформление» в светлой теме читаем', PA.text.length === 0, PA.text.slice(0, 3));
  await sw.evaluate(() => pd2Close());
  /* шапка владельца со всеми кнопками («Услуги», «Telegram») на 1180 px помещается целиком */
  await sw.setViewportSize({ width: 1180, height: 800 });
  const TB = await sw.evaluate(async () => { agNav('team'); await new Promise(r => setTimeout(r, 300));
    ['ag-stpl-btn', 'ag-tg-btn'].forEach(id => { const b = document.getElementById(id); if (b) b.style.display = ''; });
    const h = document.querySelector('#app-ag .topbar2'), u = [...document.querySelectorAll('#app-ag .topbar2 > button')].filter(e => e.getClientRects().length).pop().getBoundingClientRect();
    return { sw: h.scrollWidth, cw: h.clientWidth, chip: Math.round(u.right), win: innerWidth }; });
  ok('шапка кабинета на 1180 px со всеми кнопками не вылезает за край (последняя кнопка видна целиком)', TB.sw <= TB.cw && TB.chip <= TB.win, TB);
  /* телефон: лист профиля */
  await sw.setViewportSize({ width: 390, height: 844 }); await sw.evaluate(() => mProfileSheet()); await sw.waitForTimeout(500);
  const M0 = await sw.evaluate(() => [...document.querySelectorAll('#m-prof [data-th-opt]')].map(b => b.textContent + (b.classList.contains('on') ? '*' : '')));
  ok('в листе профиля на телефоне: Тёмная · Светлая* · Стекло · Как в системе', M0.join() === 'Тёмная,Светлая*,Стекло,Как в системе', M0);
  await sw.click('#m-prof [data-th-opt="dark"]'); await sw.waitForTimeout(200);
  ok('выбор «Тёмная» на телефоне — тёмная', (await sw.evaluate(() => thGet())) === 'dark');
  await sw.close();
  /* экран входа на телефоне: кнопки темы нет, места под неё не осталось, карточка целиком в ширину экрана */
  const lp = await ctx.newPage(); await lp.setViewportSize({ width: 390, height: 844 }); await lp.goto(URL, { waitUntil: 'load' }); await lp.waitForTimeout(400);
  const LO = await lp.evaluate(() => { const c = document.querySelector('.login-card').getBoundingClientRect();
    return { btn: document.querySelectorAll('#page-login [data-th-btn]').length, l: Math.round(c.left), r: Math.round(c.right), t: Math.round(c.top), over: document.documentElement.scrollWidth - innerWidth }; });
  ok('вход на телефоне: без кнопки темы, карточка в экране', LO.btn === 0 && LO.l >= 0 && LO.r <= 390 && LO.t >= 0 && LO.over <= 0, LO);
  await lp.close();

  ok('ошибок страницы нет', errs.length === 0, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
