/* probe_aglang — кабинет агентства на трёх языках и кнопка «Настройки».

   Что охраняет:
   — в шапке одна кнопка «Настройки»: язык, тема и профиль в одном окне; выбор помнится и приходит в другую вкладку;
   — ни в одном разделе, вкладке, окне и подсказке на узбекском и английском не остаётся русских подписей кабинета;
   — слова людей (названия, комментарии, имена) не переводятся, даже когда такое слово есть в словаре;
   — ничего не вылезает за край на компьютере и телефоне; кабинет не зацикливается и не тормозит;
   — обратно на русский — экран слово в слово прежний; вход и кабинет клиента языка агентства не знают;
   — словари собраны из tools/lang-ag.tsv, у каждой фразы есть оба перевода, подстановки не потеряны. */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const { setup } = require('./_fake_agency');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '\n      → ' + JSON.stringify(x) : '')); } };
const URL = 'http://127.0.0.1:8897/index.html', DUMP = process.env.LANG_DUMP;

/* Русское, что осталось на экране. Слова людей вычитаем: всё, что лежит в таблицах заготовки. */
const LEFT = () => {
  const R = /[А-Яа-яЁё]/, o = new Set(), own = window.__own || (window.__own = (() => { const s = new Set(['Нур-Ислам', 'Мираншах', 'Стажёр', 'Русский', 'Агентство мечты']); const w = v => { if (typeof v === 'string') { if (R.test(v)) s.add(v); } else if (v && typeof v === 'object') Object.values(v).forEach(w); }; Object.entries(window.__T).forEach(([k, v]) => { if (!/tariffs|settings/.test(k)) w(v); }); return [...s].sort((a, b) => b.length - a.length); })());
  const add = (v, e) => { v = v.replace(/\s+/g, ' ').trim(); if (!R.test(v)) return; let q = v; for (const x of own) if (q.indexOf(x) >= 0) q = q.split(x).join(''); q = q.replace(/(^|[^А-Яа-яёЁ])[А-ЯЁ]{1,2}\d?(?![А-Яа-яё])/g, '$1'); if (R.test(q)) o.add(v + ' ‹' + (e.getAttribute('class') || e.id || e.tagName).slice(0, 40) + '›'); };
  document.querySelectorAll('#app-ag,.ov.on,#kt-pan,#m-tabbar,#m-more,.cmdk.on,.dd-menu,.dd-pop,.ctx,.mb-sheet.on').forEach(r => [r, ...r.querySelectorAll('*')].forEach(e => {
    if (e.closest('script,style,textarea,[data-nt],[contenteditable="true"]')) return;
    ['title', 'placeholder', 'aria-label', 'alt', 'data-l', 'data-tip'].forEach(a => { const v = e.getAttribute(a); if (v) add('@' + v, e); });
    if (e.matches(LG_OWN)) return;
    e.childNodes.forEach(n => n.nodeType === 3 && add(n.data, e));
    if (e.getClientRects().length) ['::before', '::after'].forEach(p => { const c = getComputedStyle(e, p).content; if (R.test(c)) add('css ' + c, e); }); }));
  return [...o];
};
/* Слова людей, которые кабинет перевёл: в заготовке все проекты, задачи, этапы, люди, счета и съёмки названы словами из словаря. */
const OWN = () => { const W = new Set(['Маркетинг', 'Съёмка', 'Монтаж', 'Дизайнер', 'Реклама', 'Интервью']), o = new Set(); document.querySelectorAll('#app-ag *,.ov.on *,#m-more *').forEach(e => e.childNodes.forEach(n => { if (n.nodeType !== 3) return; const r = clRuText(n).trim(); if (W.has(r) && n.data.trim() !== r) o.add(r + ' ‹' + (e.getAttribute('class') || e.tagName) + ' < ' + (e.parentElement.getAttribute('class') || '') + '›'); })); return [...o]; };
/* Что вылезло вправо или не поместилось в кнопку. */
const LOOK = () => { const W = innerWidth, out = [], root = [...document.querySelectorAll('.ov.on,#kt-pan.on')].pop() || document.querySelector('#app-ag');
  const scrolls = e => { for (let q = e.parentElement; q && q !== document.body; q = q.parentElement) if (/auto|scroll|hidden|clip/.test(getComputedStyle(q).overflowX) && q.getBoundingClientRect().right <= W + 1) return true; return false; };
  root.querySelectorAll('*').forEach(e => { const r = e.getBoundingClientRect(); if (!r.width || !r.height || e.closest('svg') || (W < 900 && e.closest('.side'))) return;   /* боковое меню на телефоне спрятано за краем */ if ((r.right > W + 1 || r.left < -1) && !scrolls(e)) out.push(String(e.className).slice(0, 30) + ':' + Math.round(r.right));
    if (/^(BUTTON|SPAN|B)$/.test(e.tagName) && r.width > 8 && e.scrollWidth > e.clientWidth + 3 && getComputedStyle(e).overflowX === 'visible' && getComputedStyle(e).display !== 'inline' && e.textContent.trim().length > 1) out.push('тесно ' + String(e.className).slice(0, 30) + ':' + e.textContent.trim().slice(0, 30)); });
  /* текст внутри кнопки, вкладки или пилюли не выходит за её край (обрезанный многоточием — не выходит) */
  root.querySelectorAll('button,[role="tab"],[role="button"],a[class]').forEach(b => { const q = b.getBoundingClientRect(); if (q.width < 20 || q.height < 8 || q.right < 0 || q.left > W || (W < 900 && b.closest('.side')) || getComputedStyle(b).display === 'inline') return;
    const w = document.createTreeWalker(b, 4); for (let n; (n = w.nextNode());) { if (!n.data.trim() || n.parentElement.closest('svg')) continue; let cut = false; for (let e = n.parentElement; e && e !== b.parentElement; e = e.parentElement) if (/hidden|clip|auto|scroll/.test(getComputedStyle(e).overflowX)) cut = true; if (cut) continue;
      const g = document.createRange(); g.selectNodeContents(n); const t = g.getBoundingClientRect(); if (t.width && (t.right > q.right + 1 || t.left < q.left - 1)) out.push('за кнопкой ' + String(b.className).slice(0, 26) + ' «' + n.data.trim().slice(0, 28) + '» на ' + Math.round(Math.max(t.right - q.right, q.left - t.left)) + 'px'); } });
  if (document.documentElement.scrollWidth > W) out.push('страница едет вбок ' + document.documentElement.scrollWidth); return [...new Set(out)]; };

const all = ok;
(async () => {
  console.log('\n[словарь]');
  const rows = fs.readFileSync(path.join(__dirname, '../tools/lang-ag.tsv'), 'utf8').split('\n').filter(x => x && x[0] !== '#').map(x => x.split('\t')), tag = x => (x.match(/§\d+§|<\/?\d>/g) || []).sort().join();
  const bad = rows.filter(r => r.length !== 3 || !r[1].trim() || !r[2].trim() || tag(r[0]) !== tag(r[1]) || tag(r[0]) !== tag(r[2]) || /[А-Яа-яЁё]/.test(r[1] + r[2]) || /['`ʻʼ]/.test(r[1]));
  ok('больше 9000 фраз, у каждой узбекский и английский, числа и имена на местах, русских букв в переводе нет', rows.length > 9000 && !bad.length, [rows.length, bad.slice(0, 5)]);
  global.window = {}; for (const l of ['uz', 'en']) require('../lang/ag-' + l + '.js'); const A = window.LANG_AG; delete global.window;
  const miss = rows.filter(r => r[0].indexOf('§') < 0 && (A['ag-uz'].t[r[0]] !== r[1] || A['ag-en'].t[r[0]] !== r[2])); ok('словари на сайте собраны из этой таблицы', !miss.length, miss.slice(0, 3));

  const b = await chromium.launch();
  const open = async (o, lang) => {
    const ctx = await b.newContext(Object.assign({ timezoneId: 'Asia/Tashkent' }, o)); await ctx.route(u => !/^http:\/\/127\.0\.0\.1[:/]/.test(String(u)), r => r.abort());
    if (lang) await ctx.addInitScript(l => { try { if (!localStorage.getItem('triada-ag-lang')) localStorage.setItem('triada-ag-lang', l); } catch (_e) { } }, lang);
    const p = await ctx.newPage(); p.errs = []; p.dict = 0; p.on('pageerror', e => p.errs.push(String(e).slice(0, 200))); p.on('request', r => { if (/lang\/ag-/.test(r.url())) p.dict++; });
    await p.goto(URL, { waitUntil: 'load' }); await p.waitForTimeout(500); p.login = await p.evaluate(() => [document.documentElement.lang, document.getElementById('page-login').innerText]);
    await p.evaluate(setup, { projects: 3, tasks: 1, ops: 40 });
    /* слова из словаря — там, где пишут люди */
    await p.evaluate(() => { const T = window.__T; T.projects.forEach(x => { x.name = 'Маркетинг'; }); T.project_tasks.forEach(x => { x.title = 'Съёмка'; }); T.project_stages.forEach(x => { x.name = 'Монтаж'; }); T.profiles.forEach(x => { x.full_name = 'Дизайнер'; }); T.fin_accounts[0].name = 'Реклама'; T.fin_owners[0].name = 'Дизайнер'; T.bookings.forEach(x => { x.title = 'Интервью'; }); const d = new Date(), day = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); T.project_tasks.slice(0, 8).forEach((x, i) => { x.due_date = day; x.status = ['active', 'wait', 'review', 'done'][i % 4]; });   /* в любой час суток на экранах «Сегодня» есть задачи */ });
    await p.evaluate(() => { document.getElementById('page-login').classList.add('hidden'); return window.tLoadAll('agency_owner'); }); await p.waitForTimeout(900);
    return p;
  };
  const close = p => p.evaluate(() => { try { pd2Close(); } catch (e) { } document.querySelectorAll('.ov.on').forEach(o => o.classList.remove('on')); document.querySelectorAll('.dd-menu').forEach(x => x.remove()); });
  const text = async p => { await p.waitForTimeout(1100);   /* числа доезжают 0,85 с */ return p.evaluate(() => (document.querySelector('#app-ag .side').innerText + ' ' + document.querySelector('#content-ag').innerText).replace(/\d\d:\d\d(:\d\d)?/g, '').replace(/\d+ (дн|час)[а-я]*/gi, '').replace(/\s+/g, ' ')); };

  console.log('\n[русский и кнопка «Настройки»]');
  const ru = await open({ viewport: { width: 1440, height: 900 } }), mods = await ru.evaluate(() => Object.keys(AG_MODULES));
  ok('по умолчанию русский, словарь не качается', ru.dict === 0 && await ru.evaluate(() => document.documentElement.lang === 'ru'), ru.dict);
  const was = {}; for (const m of mods) { await ru.evaluate(m => agNav(m), m); await ru.waitForTimeout(500); was[m] = await text(ru); }
  await ru.click('#app-ag .sd-who'); await ru.click('#sd-w .sd-mi:has-text("Настройки")'); await ru.click('#ov-pd2 [data-s=th]'); await ru.waitForTimeout(700);
  const S = await ru.evaluate(() => ({ lbl: document.querySelector('#app-ag .side-profile-inner').title, lg: [...document.querySelectorAll('#ov-pd2 [data-lg]')].map(x => x.textContent + (x.getAttribute('aria-checked') === 'true' ? '*' : '')), th: document.querySelectorAll('#ov-pd2 [data-th-opt]').length, nav: [...document.querySelectorAll('#ov-pd2 .pm3-i .lb')].map(x => x.textContent) }));
  ok('профиль внизу слева открывает настройки: язык (Русский выбран, O‘zbekcha, English), 4 темы и разделы профиля', /^Настройки/.test(S.lbl) && S.lg.join() === 'Русский*,O‘zbekcha,English' && S.th === 4 && S.nav.includes('Язык и тема') && S.nav.length >= 4, S);
  await ru.click('#ov-pd2 [data-lg="uz"]'); await ru.waitForTimeout(1200);
  ok('нажали O‘zbekcha — окно и кабинет под ним сразу на узбекском', await ru.evaluate(() => document.documentElement.lang === 'uz' && /Til va mavzu/.test(document.getElementById('ov-pd2').innerText) && /Loyihalar/.test(document.querySelector('#app-ag').innerText) && document.querySelector('#ov-pd2 [data-lg="uz"]').getAttribute('aria-checked') === 'true'));
  await ru.click('#ov-pd2 [data-lg="ru"]'); await ru.waitForTimeout(500); await close(ru);
  const diff = []; for (const m of mods) { await ru.evaluate(m => { lgSet('en'); agNav(m); }, m); await ru.waitForTimeout(600); await ru.evaluate(() => lgSet('ru')); const t = await text(ru); if (t !== was[m]) { let i = 0; while (t[i] === was[m][i]) i++; diff.push(m + ': было «' + was[m].slice(Math.max(0, i - 20), i + 40) + '», стало «' + t.slice(Math.max(0, i - 20), i + 40) + '»'); } }
  ok('обратно на русский — все ' + mods.length + ' разделов слово в слово прежние', !diff.length, diff);
  const two = await ru.context().newPage(); await two.goto(URL, { waitUntil: 'load' }); await ru.evaluate(() => lgSet('en')); await ru.waitForTimeout(300); ok('выбор помнится на устройстве', await two.evaluate(() => lgAg()) === 'en');
  /* окна браузера и фразы с чужими словами внутри */
  const Q = await ru.evaluate(() => { const o = [], c = window.confirm; const say = t => { const e = document.createElement('div'); e.innerHTML = t; document.getElementById('content-ag').appendChild(e); _clTrTree(e); const r = e.textContent; e.remove(); return r; };
    _lgNmT = 0; return { rich: say('Ответственный: <b>Дизайнер</b>'), tail: lgTr('Пауза: Съёмка', 0), quote: lgTr('Открыть этап «Монтаж»', 0), ui: lgTr('Монтаж', 0), del: lgTr('Удалить «Договор» из категории «Документы»?', 0) }; });
  ok('чужое слово внутри фразы остаётся: «Owner: Дизайнер», «Pause: Съёмка», “Монтаж”; само по себе «Монтаж» — подпись, переводится', /^\S[^:]*: Дизайнер$/.test(Q.rich) && !/Ответств/.test(Q.rich) && /: Съёмка$/.test(Q.tail) && /“Монтаж”/.test(Q.quote) && !/[А-Яа-я]/.test(Q.ui) && /“Договор”/.test(Q.del), Q);
  const ord = await ru.evaluate(async () => { lgSet('uz'); await new Promise(r => setTimeout(r, 900)); const r = [lgTr('<0>Artel</0> Этап просрочен на 118 дней', 0), lgTr('Просрочена на 2 дня, осталось 3 подзадачи.', 0), lgTr('Июнь копия', 0)]; lgSet('en'); await new Promise(r => setTimeout(r, 300)); return r; });
  ok('название проекта перед фразой не ломает порядок слов: «Artel · Bosqich 118 kun kechikdi»', ord[0] === '<0>Artel</0> Bosqich 118 kun kechikdi' && ord[1] === 'Muddati o‘tganiga 2 kun bo‘ldi, 3 ta kichik vazifa qoldi.' && ord[2] === 'Iyun nusxasi', ord);
  /* неделя на стыке месяцев и годов: подпись календаря зависит от сегодняшней даты, поэтому проверяем её отдельно */
  const wk = await ru.evaluate(async () => { const W = ['28 дек 2026 – 3 янв 2027', '28 января – 3 февраля', '14 – 20 декабря'], o = {}; for (const g of ['uz', 'en']) { lgSet(g); await new Promise(r => setTimeout(r, 900)); o[g] = W.map(s => lgTr(s, 0)).join('|'); } return o; });
  ok('неделя на стыке месяцев и годов переведена', wk.uz === '28-dek, 2026 – 3-yan, 2027|28-yanvar – 3-fevral|14–20-dekabr' && wk.en === 'Dec 28, 2026 – Jan 3, 2027|January 28 – February 3|December 14–20', wk);
  const cf = async () => { let t = ''; ru.once('dialog', d => { t = d.message(); d.dismiss(); }); await ru.evaluate(() => confirm('Удалить бриф?')); return t; };
  const c1 = await cf(); await ru.evaluate(() => lgSet('ru')); const c2 = await cf(); ok('вопросы браузера — на выбранном языке, после возврата снова по-русски', !/[А-Яа-я]/.test(c1) && c2 === 'Удалить бриф?', [c1, c2]); await ru.evaluate(() => lgSet('en'));
  await ru.evaluate(() => { document.getElementById('app-ag').classList.remove('on'); document.getElementById('app-cl').classList.add('on'); clLangSync(); }); await ru.waitForTimeout(200);
  ok('кабинет клиента от языка агентства не зависит', await ru.evaluate(() => document.documentElement.lang === 'ru' && CLL.on === '')); ok('ошибок на странице нет', !ru.errs.length, ru.errs); await ru.context().close();

  const dump = {};
  /* узбекский и английский — рядом, иначе проба идёт дольше десяти минут */
  for (const [n, o] of [['компьютер', { viewport: { width: 1440, height: 900 } }], ['телефон', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }]]) await Promise.all(['uz', 'en'].map(async l => {
    const res = [], ok = (a, c, x) => res.push([a, c, x]), mob = !!o.isMobile, p = await open(o, l), L = [], K = [];
    const O = [], see = async (what, ms) => { await p.waitForTimeout(ms || 350); (await p.evaluate(LEFT)).forEach(x => { L.push(what + ': ' + x); (dump[x] = dump[x] || []).push(what); }); (await p.evaluate(LOOK)).forEach(x => K.push(what + ': ' + x)); (await p.evaluate(OWN)).forEach(x => O.push(what + ': ' + x)); };
    ok('вход остаётся на русском', p.login[0] === 'ru' && /[А-Яа-я]{4}/.test(p.login[1]));
    for (const m of mods) { await p.evaluate(m => agNav(m), m); await see('раздел ' + m); }
    await p.evaluate(() => agNav('finance')); await p.waitForTimeout(400);
    for (const t of await p.evaluate(() => [...document.querySelectorAll('#app-ag [role="tab"]')].map(x => x.id).filter(Boolean))) { await p.evaluate(id => { const e = document.getElementById(id); e && e.click(); }, t); await see('финансы ' + t); }
    await p.evaluate(() => { agNav('projects'); openProject(1); }); await p.waitForTimeout(700);
    for (const t of await p.evaluate(() => [...document.querySelectorAll('[onclick^="pdTab("]')].map(x => x.getAttribute('onclick')))) { await p.evaluate(js => (0, eval)(js), t); await see('проект ' + t); }
    const shut = []; for (const f of ['_clk3Open', 'openNewProject', 'openTemplatesSettings', 'cmdkOpen', 'myProfileOpen', 'opTwOpen', 'finAccOpen', 'finLogOpen', 'finNextOpen', 'openTeamCompose', 'tgTeamModal', 'openEmp']) {
      await p.evaluate(() => agNav('projects')); await p.evaluate(async f => { try { await window[f](); } catch (e) { } }, f); await see('окно ' + f, 700); if (!await p.evaluate(() => !!document.querySelector('.ov.on,.cmdk.on'))) shut.push(f);
      if (f === 'myProfileOpen') for (const s of await p.evaluate(() => [...document.querySelectorAll('#ov-pd2 .pm3-i')].map((x, i) => i))) { await p.evaluate(i => document.querySelectorAll('#ov-pd2 .pm3-i')[i].click(), s); await see('профиль, раздел ' + (s + 1)); }
      await close(p); }
    ok('все проверенные окна действительно открылись', !shut.length, shut);
    /* панель Нусайбы: уход, новости, маркет, задания, навыки */
    await p.evaluate(() => { const S = { fish: 45, xp: 172, level: 5, look: { house: 'felt', food: 'dry', toy: 'ball', wear: 'none', coat: 'auto' }, freq: 'mid', got: 0, items: ['bow'], today: { closed: 1, wait: 1, cap: 5, news: 1, news_ok: false, feed: false, play: false, done: false, gift: false }, week: { n: 3, ready: false }, goal: { n: 4, target: 20 } };
      const old = SB.rpc; SB.rpc = async (f, a) => /^kitten_/.test(f) ? { data: JSON.parse(JSON.stringify(S)), error: null } : old.call(SB, f, a); agNav('planner'); KT.home(); });
    await p.waitForTimeout(900); await p.evaluate(() => KT.panel('news')); await p.waitForTimeout(1200);   /* панель выезжает */ for (const t of ['news', 'shop', 'skills']) { await p.evaluate(t => KT.panel(t), t); await see('Нусайба ' + t, 600); } ok('панель Нусайбы с плитками ухода открылась', await p.evaluate(() => { KT.panel('news'); return document.querySelectorAll('#kt-pan [data-do]').length === 2; }));
    await p.evaluate(() => { document.querySelector('#kt-pan [data-x]').click(); agNav('projects'); }); await p.waitForTimeout(400);
    if (mob) { await p.evaluate(() => mMoreToggle(true)); await see('«Ещё»'); await p.evaluate(() => mMoreToggle(false)); await p.evaluate(() => mProfileSheet && mProfileSheet()); await see('профиль на телефоне'); ok('в профиле на телефоне выбран этот язык', await p.evaluate(l => (document.querySelector('.m-prof-lg [aria-checked="true"]') || {}).dataset?.lg === l, l)); }
    ok('русских подписей нет: ' + mods.length + ' разделов, вкладки и окна', !L.length, [L.length, L.slice(0, 25)]);
    await p.waitForFunction(() => /Маркетинг/.test(document.querySelector('#app-ag').innerText), null, { timeout: 8000 }).catch(() => {});   /* карточки рисуются, когда до них дошёл кадр: на занятой машине позже */
    ok('названия проектов, задач, этапов, имена людей, счета — слово в слово, как их написали', !O.length && await p.evaluate(() => { openProject(1); return /Маркетинг/.test(document.querySelector('#app-ag').innerText); }), O.slice(0, 12));
    ok('всё помещается', !K.length, [K.length, K.slice(0, 40)]);
    await close(p); const T = await p.evaluate(async () => { agNav('deadlines'); await new Promise(r => setTimeout(r, 1500)); let n = 0; const o = new MutationObserver(m => { n += m.length; }); o.observe(document.body, { subtree: true, childList: true, characterData: true }); await new Promise(r => setTimeout(r, 2000)); o.disconnect(); const t0 = performance.now(); agNav('projects'); await new Promise(r => setTimeout(r, 0)); return [n, Math.round(performance.now() - t0)]; });
    ok('открытый раздел стоит спокойно, переход быстрее 1,5 с', T[0] < 60 && T[1] < 1500, T); ok('ошибок на странице нет', !p.errs.length, p.errs); await p.context().close();
    console.log('\n[' + l + ' · ' + n + ']'); res.forEach(x => all(...x));
  }));
  if (DUMP) fs.writeFileSync(DUMP, Object.entries(dump).map(([k, v]) => k + '\t' + v[0]).join('\n'));
  await b.close(); console.log('\n' + pass + ' ok · ' + fail + ' fail'); process.exit(fail ? 1 : 0);
})();
