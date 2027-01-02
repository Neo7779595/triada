/* probe_agglass — третья тема «Стекло» в кабинете агентства.

   Что здесь может сломаться:
   — тёмная и светлая темы изменились вместе с новой (их вид обязан остаться прежним);
   — тема не выбирается, не запоминается, приходит со вспышкой или не доходит до другой вкладки;
   — «Стекло» просочилось в кабинеты клиента и администратора — у них свой вид;
   — окно, список или поиск остались прозрачными, и сквозь них читается страница;
   — на стекле остался тёмный «остров» от тёмной темы, нечитаемый текст или подпись заглавными буквами;
   — сетка разделов поехала: поля страницы 26 px, шапка 60 px, вбок ничего не вылезает.
   Наружу ничего не уходит: все запросы не к 127.0.0.1 обрываются. */
const { chromium } = require('playwright');
const { setup } = require('./_fake_agency');
const { auditDom } = require('./theme/contrast');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const URL = 'http://127.0.0.1:8897/index.html';

(async () => {
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, timezoneId: 'Asia/Tashkent' });
  await ctx.route(u => !/^http:\/\/127\.0\.0\.1[:/]/.test(String(u)), r => r.abort());
  await ctx.addInitScript(() => { new MutationObserver((ms, o) => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeName === 'STYLE') { window.__skinAtStyle = document.documentElement.getAttribute('data-skin'); o.disconnect(); return; } }).observe(document, { childList: true, subtree: true }); });
  const errs = [], open = async q => { const p = await ctx.newPage(); p.on('pageerror', e => errs.push(String(e).slice(0, 160))); await p.goto(URL + (q || ''), { waitUntil: 'load' }); return p; };
  const enter = async (p, N) => { await p.evaluate(setup, N || { projects: 4, tasks: 2, ops: 60 }); await p.evaluate(() => { document.getElementById('page-login').classList.add('hidden'); return window.tLoadAll('agency_owner'); }); await p.waitForTimeout(700); };
  const st = p => p.evaluate(() => { const c = getComputedStyle(document.body), v = k => c.getPropertyValue(k).trim(); return { th: thGet(), pref: thPref(), glass: document.body.classList.contains('ag-cl'), bg: v('--bg'), bg1: v('--bg-1'), txt: v('--txt'), accent: v('--accent'), r: v('--r'), font: v('--font').slice(0, 7) }; });
  const p = await open('?theme=dark'); await enter(p);

  console.log('[1] выбор темы');
  const D = await st(p); ok('тёмная — прежняя: фон #0A0B0D, карточка #0F1116, мята #37E6C8, скругление 12 px', !D.glass && D.bg === '#0A0B0D' && D.bg1 === '#0F1116' && D.accent === '#37E6C8' && D.r === '12px', D);
  const closeSet = async () => { await p.evaluate(() => pd2Close()); await p.mouse.move(1200, 20); await p.waitForTimeout(350); };   /* указатель — обратно в шапку: иначе он подсвечивает строку под закрытым окном */
  await p.click('#app-ag .sd-who'); await p.click('#sd-w .sd-mi:has-text("Настройки")'); await p.click('#ov-pd2 [data-s=th]'); await p.waitForTimeout(600);
  const M = await p.evaluate(() => ({ items: [...document.querySelectorAll('#ov-pd2 [data-th-opt]')].map(x => (x.querySelector('b') || x).textContent.trim() + (x.getAttribute('aria-checked') === 'true' ? '*' : '')), lbl: document.querySelector('#app-ag .side-profile-inner').title }));
  ok('настройки открываются профилем внизу слева, темы: Тёмная (выбрана) · Светлая · Стекло · Как в системе', M.items.join() === 'Тёмная*,Светлая,Стекло,Как в системе' && /^Настройки/.test(M.lbl), M);
  await p.keyboard.press('Escape'); await p.waitForTimeout(400); ok('Esc закрывает настройки', await p.evaluate(() => !document.querySelector('#ov-pd2.on')));
  await p.click('#app-ag .sd-who'); await p.click('#sd-w .sd-mi:has-text("Настройки")'); await p.click('#ov-pd2 [data-s=th]'); await p.waitForTimeout(500); await p.click('#ov-pd2 [data-th-opt="light"]'); await closeSet(); const L = await st(p);
  ok('светлая — прежний «Фарфор»: фон #F5F4F0, карточка #FFFFFF, акцент #076A5A', L.th === 'light' && !L.glass && L.bg === '#F5F4F0' && L.bg1 === '#FFFFFF' && L.accent === '#076A5A', L);
  const p2 = await open(); await enter(p2, { projects: 2, tasks: 1, ops: 10 });
  await p.click('#app-ag .sd-who'); await p.click('#sd-w .sd-mi:has-text("Настройки")'); await p.click('#ov-pd2 [data-s=th]'); await p.waitForTimeout(500); await p.click('#ov-pd2 [data-th-opt="glass"]'); await closeSet(); const G = await st(p);
  ok('«Стекло» — цвета кабинетов клиента и администратора: фон #070a12, карточка — синеватая плёнка (белая выглядела бледно), мята #5fe6cb; выбор запомнен', G.glass && G.pref === 'glass' && G.th === 'dark' && G.bg === '#070a12' && G.bg1 === 'rgb(134 160 222 / .095)' && G.accent === '#5fe6cb' && await p.evaluate(() => localStorage.getItem('dt-theme')) === 'glass', G);
  ok('другая открытая вкладка переключилась сама', (await st(p2)).glass); await p2.close();
  const p3 = await open(); ok('после перезагрузки «Стекло» — с первого кадра', await p3.evaluate(() => window.__skinAtStyle === 'glass' && thPref() === 'glass'));
  const O = await p3.evaluate(async () => { const r = {}; for (const id of ['app', 'app-cl', 'app-ag']) { document.querySelectorAll('.app').forEach(a => a.classList.remove('on')); document.getElementById('page-login').classList.add('hidden'); document.getElementById(id).classList.add('on'); await new Promise(r => setTimeout(r, 120)); r[id] = [...document.body.classList].filter(c => /^(ag|d|g|m)-cl$/.test(c)).sort().join(); } return r; });
  ok('в кабинетах клиента и администратора — их собственный вид, «Стекло» агентства к ним не примешивается', O.app === 'd-cl,g-cl' && O['app-cl'] === 'd-cl' && O['app-ag'] === 'ag-cl', O); await p3.close();
  const q = await open('?theme=light'); await enter(q, { projects: 2, tasks: 1, ops: 10 }); await q.evaluate(() => thSet('glass')); await q.waitForTimeout(250); const s1 = await st(q); await q.evaluate(() => thSet('dark')); await q.waitForTimeout(250); const s2 = await st(q);
  ok('переключение туда и обратно без перезагрузки не оставляет следов: тёмная снова #0F1116', s1.glass && !s2.glass && s2.bg1 === '#0F1116' && s2.r === '12px', [s1.glass, s2]); await q.evaluate(() => thSet('glass')); await q.close();

  console.log('[2] все разделы, вкладки проекта и окна');
  await p.evaluate(() => thSet('glass'));
  const bad = { text: [], islands: [], caps: [], grid: [], side: [] };
  const look = async (n, sec) => { const a = await p.evaluate(auditDom, {}); a.text.filter(x => x.ratio < 4.2).forEach(x => bad.text.push(n + ' ' + x.ratio + ' ' + x.el.split(' > ').pop() + ' «' + x.text + '»'));
    const r = await p.evaluate(sec => { const vis = e => { const q = e.getBoundingClientRect(); return q.width > 24 && q.height > 8 && q.bottom > 0 && q.top < innerHeight; }, o = { isl: [], caps: [] };
      document.querySelectorAll('#content-ag *, .ov.on .modal *').forEach(e => { if (!vis(e) || e.closest('.cp-scroll,.pjh-tile,svg')) return; const s = getComputedStyle(e), m = s.backgroundColor.match(/[\d.]+/g).map(Number), al = m.length > 3 ? m[3] : 1;
        if (/^rgb/.test(s.backgroundColor) && al > .8 && m[0] + m[1] + m[2] < 100 && !(m[0] === 20 && m[1] === 28) && !(m[0] === 11 && m[1] === 17)) o.isl.push(e.className);
        if (s.textTransform === 'uppercase' && !e.closest('#pd-tabbar') && [...e.childNodes].some(t => t.nodeType === 3 && /[а-яa-z]{4}/.test(t.nodeValue))) o.caps.push(String(e.className) + ' «' + e.textContent.trim().slice(0, 20) + '»'); });
      if (sec) { const c = document.getElementById('content-ag'), f = [...c.children].find(x => x.offsetHeight > 0), cr = c.getBoundingClientRect(); o.grid = [getComputedStyle(c).paddingLeft, document.querySelector('#app-ag .topbar2').offsetHeight, document.documentElement.scrollWidth - innerWidth]; } return o; }, sec);
    r.isl.forEach(x => bad.islands.push(n + ' ' + x)); r.caps.forEach(x => bad.caps.push(n + ' ' + x)); return r.grid; };
  const mods = await p.evaluate(() => Object.keys(AG_MODULES)), G2 = {};
  for (const m of mods) { await p.evaluate(m => agNav(m), m); await p.waitForTimeout(450); G2[m] = await look('раздел ' + m, true); }
  await p.evaluate(() => agNav('finance')); await p.waitForTimeout(500);
  for (const t of await p.evaluate(() => [...document.querySelectorAll('#app-ag [role="tab"]')].map(x => x.id))) { await p.evaluate(id => document.getElementById(id).click(), t); await p.waitForTimeout(350); await look('финансы ' + t); }
  await p.evaluate(() => { agNav('projects'); openProject(0); }); await p.waitForTimeout(700);
  { const q = await p.evaluate(() => { const g = () => [...document.querySelectorAll('#pd-tabbar .pd-tab,.pd-tabact .pd-chip')].map(e => { const c = getComputedStyle(e); return [c.textTransform, c.fontSize, c.fontWeight, c.letterSpacing].join(' '); }); const a = g(); document.body.classList.remove('ag-cl'); const b = g(); document.body.classList.add('ag-cl'); return [a, b]; });
    ok('вкладки проекта — заглавными, как в других темах (решение владельца)', q[0].length > 5 && q[0].every(x => /^uppercase/.test(x)) && q[0].join() === q[1].join(), q); }
  for (const t of await p.evaluate(() => [...document.querySelectorAll('[onclick^="pdTab("]')].map(x => x.getAttribute('onclick')))) { await p.evaluate(js => (0, eval)(js), t); await p.waitForTimeout(400); await look('проект ' + t); }
  const close = () => p.evaluate(() => { try { pd2Close(); } catch (e) {} document.querySelectorAll('.ov.on').forEach(o => o.classList.remove('on')); });
  const solid = {}; await close();
  for (const f of ['_clk3Open', 'openNewProject', 'openTemplatesSettings', 'cmdkOpen', 'myProfileOpen', 'opTwOpen', 'finAccOpen', 'finLogOpen', 'finNextOpen', 'openTeamCompose', 'tgTeamModal']) {
    await p.evaluate(() => agNav('projects')); await p.waitForTimeout(200); await p.evaluate(async f => { try { await window[f](); } catch (e) {} }, f); await p.waitForTimeout(550); await look('окно ' + f);
    solid[f] = await p.evaluate(() => { const m = [...document.querySelectorAll('.ov.on .modal, .ov.on .cmdk-box, #ov-fin.on')].filter(e => e.offsetWidth).map(e => { const v = getComputedStyle(e).backgroundColor.match(/[\d.]+/g).map(Number); return v.length > 3 ? v[3] : 1; }); return Math.max(0, ...m); }); await close(); }
  ok('сетка прежняя: поля 26 px, шапка 60 px, страница вбок не едет — во всех ' + mods.length + ' разделах', mods.length >= 13 && mods.every(m => G2[m] && G2[m][2] <= 0 && G2[m][1] === 60 && (G2[m][0] === '26px')), G2);
  ok('нечитаемого текста нет даже там, где свечение ярче всего', !bad.text.length, bad.text.slice(0, 8));
  ok('тёмных «островов» прежней темы на стекле нет', !bad.islands.length, [...new Set(bad.islands)].slice(0, 8));
  ok('подписи обычным шрифтом, не заглавными', !bad.caps.length, [...new Set(bad.caps)].slice(0, 8));
  /* закрытие: гаснет копия окна в теневом слое — она того же вида, а не прежней темы */
  const gh = await p.evaluate(async () => { opTwOpen(); await new Promise(r => setTimeout(r, 1500)); const m = document.querySelector('#ov-pd2 .modal'), a = getComputedStyle(m).backgroundColor, x = getComputedStyle(m).getPropertyValue('--pl-acc').trim(); pd2Close(); const g = document.querySelector('.mv-ghost'), q = g && g.shadowRoot.querySelector('.modal'); return q ? [a === getComputedStyle(q).backgroundColor, x === getComputedStyle(q).getPropertyValue('--pl-acc').trim(), a, x] : null; });
  ok('гаснущее окно — тоже в «Стекле»: фон и акцент те же', !!gh && gh[0] && gh[1] && gh[2] === 'rgb(22, 28, 44)' && gh[3] === '#5fe6cb', gh);
  /* окно — тот же живой фон, что под страницей: свечение на плотной подложке; шапка, меню и низ не заливаются вторым слоем, заголовок блока без серой полосы */
  const WN = await p.evaluate(async () => { const o = {}; for (const [k, f, pre] of [['проект', () => openNewProject(), 'npw'], ['шаблоны', () => openTemplatesSettings(), 'npw'], ['сотрудник', () => openEmp(), 'empw']]) { f(); await new Promise(r => setTimeout(r, 900)); const m = [...document.querySelectorAll('.ov.on .modal')].find(e => e.offsetWidth), cs = e => getComputedStyle(e);
      const clear = ['-top', '-nav', '-foot', '-sec-h'].every(x => { const e = m.querySelector('.' + pre + x); return e && cs(e).backgroundColor === 'rgba(0, 0, 0, 0)'; }), i = m.querySelector('input:not([type=checkbox])'); i.focus(); await new Promise(r => setTimeout(r, 350));
      o[k] = [/gradient/.test(cs(m).backgroundImage), cs(m).backgroundColor === 'rgb(22, 28, 44)', clear, cs(i).outlineStyle === 'none']; try { pd2Close(); } catch (e) {} document.querySelectorAll('.ov.on').forEach(x => x.classList.remove('on')); await new Promise(r => setTimeout(r, 300)); } return o; });
  ok('окна проекта, шаблонов и сотрудника: живой фон, без серых слоёв, у поля в работе одна рамка, а не две', Object.keys(WN).length === 3 && Object.values(WN).every(a => a.every(Boolean)), WN);
  /* пустое название: поле красное и пока в нём курсор; рамка открытого списка видна; поле нового этапа не растворяется */
  const ER = await p.evaluate(async () => { const w = t => new Promise(r => setTimeout(r, t)), cs = e => getComputedStyle(e); openNewProject(); await w(900); const i = document.getElementById('np-name'); i.value = ''; [...document.querySelectorAll('#ov-pd2 .npw-foot button')].pop().click(); await w(500);
    const f = i.closest('.fld'), neg = 'rgb(255, 138, 149)', st = document.getElementById('np-st-new'); i.focus(); await w(350); const r = { err: !!f && f.classList.contains('err'), focus: document.activeElement === i, ring: cs(i).boxShadow.includes(neg), border: cs(i).borderTopColor === neg, stage: !st || cs(st).backgroundColor !== 'rgba(0, 0, 0, 0)' }; pd2Close(); await w(300); return r; });
  ok('незаполненное название остаётся красным, пока в поле курсор; поле «Новый этап» видно', ER.err && ER.focus && ER.ring && ER.border && ER.stage, ER);
  ok('окна и поиск плотные — страница сквозь них не читается', Object.keys(solid).length === 11 && Object.values(solid).every(a => a >= .95), solid);
  const nav = await p.evaluate(() => [...document.querySelectorAll('#app-ag .nav-i .lbl')].filter(e => e.scrollWidth > e.clientWidth).map(e => e.textContent)); ok('названия разделов в меню помещаются целиком', !nav.length, nav);
  /* состояния: выбранное и «перетащили сюда» залиты иначе, чем обычное, — как в тёмной */
  const S = await p.evaluate(() => { const h = document.createElement('div'), r = {}; document.body.appendChild(h); const t = (n, html, q, on) => { h.innerHTML = html; const e = h.querySelector(q); e.style.transition = 'none'; const f = () => getComputedStyle(e).backgroundColor + getComputedStyle(e).backgroundImage, a = f(); e.classList.add(on); r[n] = a !== f(); };
    t('статус', '<div class="st-seg"><button>a</button></div>', 'button', 'on'); t('право', '<div class="pm-toggle">a</div>', '.pm-toggle', 'on'); t('файл', '<div class="ads-drop">a</div>', '.ads-drop', 'over'); t('итог', '<div class="pdt-tile">a</div>', '.pdt-tile', 'is-total'); h.remove(); return r; });
  ok('выбранный статус, включённое право, перетаскивание файла и плитка итога залиты — видно, что выбрано', Object.values(S).length === 4 && Object.values(S).every(Boolean), S);
  /* правый край последней кнопки шапки: на 1100 и шире — внутри экрана, уже — не дальше, чем в тёмной */
  const edge = async th => { await p.evaluate(t => { thSet(t); agNav('team'); }, th); const o = {}; for (const w of [800, 900, 1024, 1100, 1280]) { await p.setViewportSize({ width: w, height: 800 }); await p.waitForTimeout(250); o[w] = await p.evaluate(() => Math.round(Math.max(...[...document.querySelectorAll('#app-ag .topbar2 > *')].filter(e => e.offsetWidth && !e.classList.contains('flex1')).map(e => e.getBoundingClientRect().right)) - innerWidth)); } return o; };
  const eD = await edge('dark'), eG = await edge('glass'); ok('шапка помещается не хуже, чем в тёмной, на ширинах 800–1280', Object.keys(eG).every(w => eG[w] <= 0 || eG[w] <= eD[w]), { тёмная: eD, стекло: eG });
  await p.setViewportSize({ width: 1440, height: 900 }); await p.evaluate(() => _sideToggleCompact()); await p.waitForTimeout(500);
  const cw = await p.evaluate(() => { const s = document.querySelector('#app-ag .side'), i = [...s.querySelectorAll('.nav-i')].filter(e => e.offsetHeight).map(e => Math.round(e.getBoundingClientRect().width)); return [s.offsetWidth, Math.min(...i)]; });
  ok('свёрнутое меню: панель 82 px, пункты не уже прежних 51 px', cw[0] === 82 && cw[1] >= 51, cw);
  /* быстрая кнопка на экране входа и у клиента: со «Стекла» на светлую и обратно — снова «Стекло» */
  const TG = await p.evaluate(() => { thSet('glass'); thToggle(); const a = thPref(); thToggle(); const b = thPref(); thSet('dark'); thToggle(); thToggle(); return [a, b, thPref()]; });
  ok('быстрая кнопка солнце/луна не стирает выбор «Стекло»; без него возвращает обычную тёмную', TG.join() === 'light,glass,dark', TG);
  await p.close();

  console.log('[3] телефон');
  const c4 = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, timezoneId: 'Asia/Tashkent' }); await c4.route(u => !/^http:\/\/127\.0\.0\.1[:/]/.test(String(u)), r => r.abort());
  const m = await c4.newPage(); m.on('pageerror', e => errs.push(String(e).slice(0, 160))); await m.goto(URL + '?theme=glass', { waitUntil: 'load' }); await enter(m, { projects: 4, tasks: 2, ops: 20 });
  const T = {}; for (const s of ['projects', 'planner', 'deadlines', 'calendar', 'kpi']) { await m.evaluate(s => agNav(s), s); await m.waitForTimeout(450); T[s] = await m.evaluate(() => document.documentElement.scrollWidth - innerWidth); }
  const tb = await m.evaluate(() => { const r = document.getElementById('m-tabbar').getBoundingClientRect(); return [r.left, innerWidth - r.right, Math.round(innerHeight - r.bottom), r.height]; });
  ok('пять разделов телефона: вбок ничего не вылезает', Object.values(T).every(x => x <= 0), T);
  ok('панель вкладок парит, как у клиента: по 16 px от краёв и снизу, высота 66 px', tb.join() === '16,16,16,66', tb);
  await m.evaluate(() => mProfileSheet()); await m.waitForTimeout(400); const pf = await m.evaluate(() => [...document.querySelectorAll('#m-prof [data-th-opt]')].map(x => x.textContent + (x.classList.contains('on') ? '*' : '')));
  ok('в профиле на телефоне тот же выбор: Тёмная · Светлая · Стекло* · Как в системе', pf.join() === 'Тёмная,Светлая,Стекло*,Как в системе', pf);
  /* все плавающие панели стилей (position absolute/fixed, слой от 5): каждую собираем из её же селектора и смотрим фон.
     Прозрачными вправе быть затемнения страницы, полоска вкладок и кнопки-кружки — они перечислены */
  const pf2 = await open('?theme=glass'); await enter(pf2);
  const FL = await pf2.evaluate(() => { const out = [], seen = new Set();
    const may = /scrim|^\.(ssw|ov|smm-mov|pd-bdask(\.fx)?|bf-prev-ov|hk-ov|fz-lock|ag-ro-overlay|tf-close|kn-o)$|^#(ov-cpdoc|cmdk-fab|tgx-dlg)$|side-toggle$/;
    const split = x => { const o = []; let d = 0, c = ''; for (const h of x) { if ('(['.includes(h)) d++; if (')]'.includes(h)) d--; if (h === ',' && !d) { o.push(c.trim()); c = ''; } else c += h; } return o.concat(c.trim()); };
    const walk = rs => { for (const r of rs) { if (!r.selectorText) { if (r.cssRules && !(r.media && !matchMedia(r.media.mediaText).matches)) walk(r.cssRules); continue; }
      if (!/absolute|fixed/.test(r.style.position) || !(+r.style.zIndex >= 5)) continue;
      for (const s of split(r.selectorText)) { if (/::|:before|:after|#app-cl|#app-ad|:is|:where|:not|:has/.test(s) || seen.has(s) || may.test(s)) continue; seen.add(s);
        let par = document.getElementById('content-ag'), root = null, el = null;
        for (const q of s.replace(/:[\w-]+(\([^)]*\))?/g, '').replace(/[>+~]/g, ' ').trim().split(/\s+/)) { if (/^(html|body)/.test(q)) continue;
          el = document.createElement((q.match(/^[a-z]\w*/) || ['div'])[0]); const id = q.match(/#([\w-]+)/); if (id) el.id = id[1]; (q.match(/\.[\w-]+/g) || []).forEach(c => el.classList.add(c.slice(1))); par.appendChild(el); root = root || el; par = el; }
        if (!el) continue; const c = getComputedStyle(el), m = c.backgroundColor.match(/[\d.]+/g).map(Number), a = m[3] === undefined ? 1 : m[3];
        if (a < .97 && (a > 0 || c.backgroundImage !== 'none')) out.push(s + ' ' + a); root.remove(); } } };
    for (const s of document.styleSheets) { try { walk(s.cssRules); } catch (_) {} } return { out, n: seen.size, adv: seen.has('#app-ag .toolbar .tb-adv') }; });
  ok('ни одна плавающая панель не просвечивает: фильтры, меню графиков и KPI, списки', FL.n > 50 && FL.adv && !FL.out.length, FL);
  const KW = await pf2.evaluate(() => { const o = document.createElement('div'); o.className = 'kn-o on'; o.innerHTML = '<section class="kn-w"></section>'; document.body.append(o); const m = getComputedStyle(o.firstChild).backgroundColor.match(/[\d.]+/g).map(Number); o.remove(); return m[3] === undefined ? 1 : m[3]; });
  ok('окно Нусайбы в стеклянной теме не просвечивает', KW >= .97, KW);
  /* шапка калькулятора приклеена: на любой прокрутке она выглядит одинаково — карточки под ней не видны */
  const qc = await open('?theme=glass'); await enter(qc, { projects: 2, tasks: 1, ops: 5 }); await qc.evaluate(() => agNav('calc')); await qc.mouse.move(700, 20); await qc.waitForTimeout(1200);
  const at = async y => { await qc.evaluate(y => { let e = document.querySelector('.mk-qhead'); while (e && !(e.scrollHeight > e.clientHeight + 50 && /auto|scroll/.test(getComputedStyle(e).overflowY))) e = e.parentElement; e.scrollTop = y; }, y); await qc.waitForTimeout(500);
    const r = await qc.evaluate(() => { const b = document.querySelector('.mk-qhead').getBoundingClientRect(); return { x: b.left + 4, y: Math.max(b.top, 62) + 2, width: b.width - 30, height: b.bottom - Math.max(b.top, 62) - 6 }; }); return [Math.round(r.height), (await qc.screenshot({ clip: r })).toString('base64')]; };
  const h1 = await at(250), h2 = await at(330), h3 = await at(415);
  ok('шапка калькулятора не просвечивает: на трёх прокрутках она одна и та же', h1[0] > 80 && h1[1] === h2[1] && h2[1] === h3[1], [h1[0], h1[1] === h2[1], h2[1] === h3[1]]);
  console.log('[Т] внутри Telegram');
  const tg = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, timezoneId: 'Asia/Tashkent' }); await tg.route(u => !/^http:\/\/127\.0\.0\.1[:/]/.test(String(u)), r => r.abort());
  const noPick = () => { try { if (!sessionStorage.getItem('raw')) { sessionStorage.setItem('raw', '1'); localStorage.removeItem('dt-theme'); } } catch (_) { } };   /* выбор тёмной, который ставит _dark.js, здесь снят */
  await tg.addInitScript(noPick); await tg.addInitScript(() => { window.TelegramWebviewProxy = { postEvent() {} }; });
  const tp = await tg.newPage(); tp.on('pageerror', e => errs.push(String(e).slice(0, 160))); await tp.goto(URL, { waitUntil: 'load' });
  const T0 = await tp.evaluate(() => ({ login: document.body.classList.contains('ag-cl'), saved: localStorage.getItem('dt-theme'), skin: document.documentElement.getAttribute('data-skin') })); await enter(tp); const T1 = await st(tp);
  ok('человек тему не выбирал — в кабинете «Стекло», она же отмечена в профиле; вход прежний, выбор за человека не записан', T1.glass && T1.pref === 'glass' && T0.skin === 'glass' && !T0.login && !T0.saved, [T0, T1]);
  await tp.evaluate(() => thSet('dark')); await tp.reload({ waitUntil: 'load' }); await enter(tp); const T2 = await st(tp);
  ok('выбрал тёмную — после перезагрузки она и осталась', !T2.glass && T2.pref === 'dark' && T2.bg1 === '#0F1116', T2); await tg.close();
  const wc = await b.newContext(); await wc.addInitScript(noPick); const wp = await wc.newPage(); await wp.goto(URL, { waitUntil: 'load' }); ok('в обычном браузере без выбора — «Стекло», выбор за человека не записан', await wp.evaluate(() => thPref() === 'glass' && thSkin() === 'glass' && !localStorage.getItem('dt-theme')));
  await enter(wp); const WD = await st(wp); await wp.evaluate(() => thSet('dark')); await wp.reload({ waitUntil: 'load' }); await enter(wp); const WB = await st(wp); ok('в кабинете стекло сразу; выбрал тёмную — она и осталась', WD.glass && !WB.glass && WB.pref === 'dark', [WD, WB]); await wc.close();
  ok('страницы без ошибок', !errs.length, errs.slice(0, 4));
  await b.close(); console.log(`\n${pass} ok · ${fail} fail`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
