/* probe_msgrep — «Написать сотруднику» об отчёте из вкладки «Отчёты» (просьба владельца 29.12.2026):
   кнопка на карточке, в строке списка и в открытом отчёте; ссылка из сообщения открывает этот же отчёт. */
const { chromium } = require('playwright'); let pass = 0, fail = 0; const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x).slice(0, 600) : '')); } };
(async () => {
  const b = await chromium.launch(), errs = [];
  const open = async (w, h) => { const p = await (await b.newContext({ viewport: { width: w, height: h }, locale: 'ru-RU', timezoneId: 'Asia/Tashkent' })).newPage(); p.on('pageerror', e => errs.push(String(e).slice(0, 200))); await p.goto('http://127.0.0.1:8897/index.html?demo', { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => typeof DM !== 'undefined' && DM.on && PROJECTS.length > 5, null, { timeout: 25000 });
    await p.evaluate(() => { let c = 'Дата;Кампания;Расход;Заявки\n'; for (let i = 1; i <= 28; i++) c += (i < 10 ? '0' : '') + i + '.12.2026;' + ['Каталог', 'Продажи'][i % 2] + ';' + i * 10 + ';' + (i % 7 + 1) + '\n'; window.__csv = c; openProject(1); pdTab('ads'); }); return p; };
  const p = await open(1500, 900);
  const W = await p.evaluate(async () => { utOpen(); await utFile(new File([__csv], 'Кампании.csv')); const B = () => document.querySelector('#ov-pd2 .dm-utc'), v = () => !!B() && getComputedStyle(B()).display !== 'none', o = { fresh: v() }; await utSave(); o.saved = v(); o.pl = dmPlaceOf(B()); o.id = UT.id; o.pid = window._pdProj; utRep(); o.rep = v(); utRepOff(); o.back = v(); pd2Close(); return o; });
  ok('в открытом отчёте кнопка есть, как только он сохранён; у несохранённого и в окне «клиенту» её нет', !W.fresh && W.saved && !W.rep && W.back, W);
  ok('сообщение ведёт на этот отчёт и этот проект', W.pl && W.pl.k === 'report' && W.pl.id === W.id && W.pl.p === W.pid && W.pl.t === 'Кампании', W.pl);
  await p.waitForSelector('.utc .dm-utc'); await p.waitForTimeout(500);
  const hit = () => p.evaluate(() => [...document.querySelectorAll('.utc .dm-utc')].map(e => { e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(), t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2), c = e.closest('.utc').getBoundingClientRect(); return { w: r.width, h: r.height, rad: getComputedStyle(e).borderTopLeftRadius, top: !!t && !!t.closest('.dm-utc'), inside: r.left >= c.left && r.right <= c.right && r.bottom <= c.bottom }; }));
  const good = l => l.length === 1 && l.every(x => x.w === 44 && x.h === 44 && x.rad === '30%' && x.top && x.inside);
  const A = await hit(); ok('на карточке — квадрат 44 с мягкими углами, поверх «открыть»', good(A), A);
  await p.click('.utc .dm-utc'); await p.waitForTimeout(150); const C = await p.evaluate(() => ({ pl: DM.pop && DM.pop.place, win: !!document.querySelector('#ov-pd2.on .ut-modal') }));
  ok('нажатие открывает сообщение об отчёте, а не сам отчёт', C.pl && C.pl.id === W.id && C.pl.k === 'report' && !C.win, C);
  const G = await p.evaluate(async id => { dmPopClose(); const pid = String(window._pdProj); openProject(2); await tgoOpenAg({ p: pid, t: 'reports', r: id }); const o = { tab: pdTabCur, same: String(window._pdProj) === pid, id: UT && UT.id, t: UT && UT.title }; pd2Close(); return o; }, W.id);
  ok('ссылка из сообщения открывает именно этот отчёт, даже из другого проекта', G.tab === 'ads' && G.same && G.id === W.id && G.t === 'Кампании', G);
  const S = await p.evaluate(async () => { const x = PROJECTS.find(q => (q._reports || []).length) || PROJECTS[1]; openProject(PROJECTS.indexOf(x)); await tgoWait(() => (x._reports || []).length, 6000); const r = x._reports[0]; await dmOpenReport(x.id, r.id); return { tab: pdTabCur, want: r.kind === 'SMM' ? 'smm' : 'reports', ut: !!document.querySelector('#ov-pd2.on .ut-modal') }; });
  ok('обычный отчёт открывается как раньше', S.tab === S.want && !S.ut, S);
  const R = await p.evaluate(async pid => { pd2Close(); openProject(PROJECTS.findIndex(x => String(x.id) === String(pid))); pdTab('ads'); document.body.classList.remove('dm-able'); const e = document.querySelector('.utc .dm-utc'), o = !e || getComputedStyle(e).display === 'none'; document.body.classList.add('dm-able'); return o; }, W.pid);
  ok('кому чат закрыт, кнопки не видит', R, R); await p.close();
  const m = await open(390, 844); await m.evaluate(async () => { utOpen(); await utFile(new File([__csv], 'Кампании.csv')); await utSave(); pd2Close(); }); await m.waitForSelector('.utc .dm-utc'); await m.waitForTimeout(500);
  const M = await m.evaluate(() => [...document.querySelectorAll('.utc .dm-utc')].map(e => { e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(), t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2), c = e.closest('.utc').getBoundingClientRect(); return { w: r.width, top: !!t && !!t.closest('.dm-utc'), inside: r.left >= c.left && r.right <= c.right, page: document.documentElement.scrollWidth <= innerWidth }; }));
  ok('на телефоне кнопка в карточке и ничего не распирает', M.length === 1 && M.every(x => x.w === 44 && x.top && x.inside && x.page), M);
  ok('ошибок на странице нет', !errs.length, errs.slice(0, 3)); console.log('\n' + pass + ' ok · ' + fail + ' fail'); await b.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('CRASH', String(e).slice(0, 600)); process.exit(2); });
