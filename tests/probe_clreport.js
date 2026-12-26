/* probe_clreport — отчёт клиента на весь экран: живой дашборд. Числа придуманы.
   Охраняет: каждая цифра под любым выбором (месяц, показатель, группа, день показа) равна сумме строк файла, посчитанной
   отдельно от движка; клиенту уходит только отмеченное; старые отчёты и чужой мусор вместо отчёта открываются; пустот и
   сдвигов нет на компьютере, планшете и телефоне; показ по дням заканчивается сам и не живёт после закрытия. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
/* ноябрь и декабрь, 1–28 число: формат по кругу, охват i*10 (в декабре +50), лайки i, расход i*1000 */
const ROWS = []; for (const m of [11, 12]) for (let i = 1; i <= 28; i++) ROWS.push({ m, i, f: ['Reels', 'Пост', 'Сторис'][i % 3], p: ['Мираншах', 'Нур-Ислам'][i % 2], o: i * 10 + (m - 11) * 50, l: i, s: i * 1000 });
const d2 = i => ('0' + i).slice(-2), CSV = 'Дата;Формат;Менеджер;Охват;Лайки;Расход, сум\n' + ROWS.map(r => [d2(r.i) + '.' + r.m + '.2026', r.f, r.p, r.o, r.l, r.s].join(';')).join('\n') + '\n';
const sum = (k, q) => ROWS.filter(q || (() => 1)).reduce((a, r) => a + r[k], 0), N = x => String(Math.round(x)).replace(/\B(?=(\d{3})+$)/g, ' ');
(async () => {
  const b = await chromium.launch(), errs = [];
  const open = async (vp, light, touch) => {
    const c = await b.newContext({ viewport: vp, hasTouch: !!touch, isMobile: !!touch }), p = await c.newPage(); p.on('pageerror', e => errs.push(String(e).slice(0, 200)));
    await p.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(1200);
    await p.evaluate(async ([csv, light]) => {
      window.toast = () => { }; window.ADS_ON = true; window.LIVE = false; if (light) document.documentElement.setAttribute('data-theme', 'light'); const me = { id: 'u1', full_name: 'Нур-Ислам', role: 'agency_owner', agency_id: 'AG', agencyModules: { ads: true } }; window.tMe = () => me; window.ME = me; window.TEAM = []; window.agIsOwner = () => true; window.agCanEditProject = () => true;
      PROJECTS = [{ id: 'p1', client_id: 'c1', name: 'DTR SYSTEM', status: 'active', _stages: [], _tasks: [], _ads: { accounts: [], facts: [], imports: [] } }]; window.PROJECTS = PROJECTS; openProject(0);
      window.wait = ms => new Promise(r => setTimeout(r, ms)); window.n = s => String(s).replace(/[\u00a0\u202f]/g, ' '); window.box = () => n(document.getElementById('utr-box').innerText);
      window.head = () => n(document.querySelector('.ur-top h2').innerText); window.tile = t => { const e = [...document.querySelectorAll('.utr-t')].find(e => e.innerText.startsWith(t)); return e ? n(e.querySelector('b').textContent) : null; };
      window.vw = t => { const i = [...document.querySelectorAll('.utr-per button')].findIndex(e => e.textContent === t); utrSet('v', i); }; window.fi = t => UTR.p.x.g.find(g => g.v.includes(t)).v.indexOf(t);
      utOpen(); await utFile(new File([csv], 'Отчёт.csv')); UT.T.ask.slice().forEach(q => { if (!q.val) utAnswer(q.id, q.o[0][0]); }); utRep(); UT.rep.note = 'Команда довольна декабрём.'; window.PAY = JSON.parse(JSON.stringify(utSnap())); pd2Close(); utrOpen('Отчёт', '31 декабря 2026', PAY); await wait(1500);
    }, [CSV, light]); return p;
  };
  const p = await open({ width: 1500, height: 900 }), ev = (f, a) => p.evaluate(f, a), wait = ms => p.waitForTimeout(ms);
  console.log('\n[цифры]');
  const s = JSON.stringify(await ev(() => PAY)); ok('клиенту не уходят сотрудники и расход, пока их не включили', !/Мираншах|Менеджер|Расход|1000/.test(s.replace(/"d":"[^"]*"/g, '')), s.slice(0, 300));
  const per = await ev(() => [...document.querySelectorAll('.utr-per button')].map(e => e.textContent)); ok('периоды: месяцы и весь период', per.length === 3 && per.some(x => /Ноябрь/.test(x)) && per.some(x => /Декабрь/.test(x)) && per.includes('Весь период'), per);
  const bad = []; for (const t of per) { const q = /Ноябрь/.test(t) ? r => r.m === 11 : /Декабрь/.test(t) ? r => r.m === 12 : () => 1; await ev(t => { UTR.f = -1; vw(t); }, t); await wait(900);
    let g = await ev(() => [tile('Охват'), tile('Лайки')]); if (g[0] !== N(sum('o', q)) || g[1] !== N(sum('l', q))) bad.push([t, g]);
    for (const f of ['Reels', 'Пост', 'Сторис']) { await ev(f => { UTR.f = -1; utrSet('f', fi(f)); }, f); await wait(750); g = await ev(() => [tile('Охват'), tile('Лайки')]); if (g[0] !== N(sum('o', r => q(r) && r.f === f)) || g[1] !== N(sum('l', r => q(r) && r.f === f))) bad.push([t, f, g]); } }
  ok('охват и лайки сходятся с файлом во всех периодах и для каждого формата (12 сочетаний)', !bad.length, bad);
  await ev(t => { UTR.f = -1; UTR.m = 0; vw(t); }, per.find(x => /Декабрь/.test(x))); await wait(900); const pc = Math.round((sum('o', r => r.m === 12) / sum('o', r => r.m === 11) - 1) * 100), h = await ev(() => head()); ok('вывод сверху — рост к ноябрю, ' + pc + ' %', h.includes('на ' + pc + ' % больше, чем в ноябре'), h);
  ok('лучший день — 28 декабря, 330', /Лучший день — 28 декабря: 330/.test(await ev(() => box().replace(/\s+/g, ' '))), await ev(() => box().slice(0, 300)));
  const hov = await ev(() => { utrHov(9); return n(document.querySelector('.ur-hl').innerText).replace(/\s+/g, ' '); }); ok('подсказка дня: 10 декабря — 150', /10 декабря.* 150/.test(hov), hov);
  console.log('\n[показ по дням]');
  await ev(() => { utrHov(); window.before = box(); utrPlay(); }); await wait(2600); const mid = await ev(() => [UTR.day, head(), document.querySelector('.ur-play').innerText]); await ev(() => { clearInterval(UTR.tm); _utrDraw(0); }); const at = await ev(() => [UTR.day, head()]);
  ok('цифра в день показа равна сумме с 1-го числа', at[0] > 1 && at[1].includes(N(sum('o', r => r.m === 12 && r.i <= at[0] + 1))) && mid[2] === 'Остановить', [mid, at]);
  await ev(() => { utrPlay(); }); await wait(900); await ev(() => utrPlay()); await wait(13500); const end = await ev(() => [UTR.day, box() === before, box() === before ? '' : [before.slice(0, 200), box().slice(0, 200)]]); ok('показ заканчивается сам, и отчёт такой же, как до него', end[0] === -1 && end[1], end);
  await ev(() => { utrPlay(); pd2Close(); }); await wait(700); ok('закрыли посреди показа — ошибок нет, окна нет', !errs.length && await ev(() => !document.querySelector('.utr-modal')), errs);
  console.log('\n[ловушки]');
  const T = await ev(async () => { const o = {}, mk = async (t, all) => { utOpen(); await utFile(new File([t], 'a.csv')); UT.T.ask.slice().forEach(q => { if (!q.val) utAnswer(q.id, q.o[0][0]); }); if (all === 'dec') { UT.p = '2026-12'; } utRep(); if (all !== 0) { UT.T.metrics.forEach(m => UT.rep.m[m.key] = true); UT.T.dims.forEach(d => UT.rep.d[d.key] = true); } const p = JSON.parse(JSON.stringify(utSnap())); pd2Close(); return p; }, z = i => ('0' + i).slice(-2), days = (a, b, f) => { let t = ''; for (let i = a; i <= b; i++) t += f(i); return t; };
      /* Reels: по 100 в день весь ноябрь и только 1–10 декабря. 1000 против 3000 = −67 % */
      let P = await mk('Дата;Формат;Охват\n' + days(1, 30, i => z(i) + '.11.2026;Reels;100\n' + z(i) + '.11.2026;Пост;50\n') + days(1, 31, i => (i < 11 ? z(i) + '.12.2026;Reels;100\n' : '') + z(i) + '.12.2026;Пост;50\n')); utrOpen('a', '', P); await wait(200); UTR.v = P.views.findIndex(v => v.p === '2026-12'); utrSet('f', fi('Reels')); await wait(900); o.fall = head(); pd2Close();
      /* филиал был только в ноябре, а отправляют декабрь */
      P = await mk('Дата;Филиал;Охват\n' + days(1, 20, i => z(i) + '.11.2026;Секретный;100\n' + z(i) + '.12.2026;Центр;50\n' + z(i) + '.12.2026;Юг;40\n'), 'dec'); o.secret = [JSON.stringify(P).includes('Секретный'), P.views.map(v => v.p)];
      /* две валюты, CTR; Охват начинается с 5-го числа, Просмотры с 1-го */
      P = await mk('День;Валюта;Расход;Показы;Клики;CTR\n' + days(1, 20, i => z(i) + '.12.2026;USD;10;1000;20;2%\n' + z(i) + '.12.2026;UZS;100000;500;20;4%\n')); utrOpen('a', '', P); await wait(200); const k = P.m.findIndex(m => /Показы/.test(m.t)); utrSet('m', k); utrPlay(); await wait(700); clearInterval(UTR.tm); UTR.day = 4; _utrDraw(); await wait(900); o.cur = [tile('Расход'), tile('Показы'), tile('CTR')]; pd2Close();
      P = await mk('Дата;Охват;Просмотры\n' + days(1, 20, i => z(i) + '.12.2026;' + (i < 5 ? '' : 10) + ';100\n')); utrOpen('a', '', P); await wait(200); utrSet('m', P.m.findIndex(m => /Охват/.test(m.t))); utrPlay(); clearInterval(UTR.tm); UTR.day = 1; _utrDraw(); await wait(900); o.cum = [head(), tile('Просмотры')]; pd2Close();
      /* по строке в день: дни по группам отдаём только у одной группы, иначе строки таблицы собираются обратно */
      P = await mk('Дата;Формат;Рубрика;Охват\n' + days(1, 28, i => z(i) + '.12.2026;' + ['Reels', 'Пост'][i % 2] + ';' + ['Разбор', 'Кейсы', 'Советы'][i % 3] + ';' + (100 + i) + '\n')); o.rows = P.x.g.map(g => !!g.s);
      /* 14 месяцев: у отправленного месяца есть календарь и показ */
      let y = 'Дата;Охват\n'; for (let m = 0; m < 14; m++) for (let i = 1; i <= 28; i++) y += z(i) + '.' + z((m + 10) % 12 + 1) + '.' + (2025 + Math.floor((m + 10) / 12)) + ';10\n'; P = await mk(y); utrOpen('a', '', P); await wait(200); utrSet('v', P.views.findIndex(v => v.p === '2026-12')); await wait(300); o.long = [!!document.querySelector('.ur-cal'), !!document.querySelector('.ur-play')]; utrSet('v', P.views.findIndex(v => !v.p)); await wait(900); o.long.push(tile('Охват') || head()); pd2Close(); return o; });
  ok('группа перестала выходить — это −67 %, а не «столько же»', /на 67 % меньше, чем в ноябре/.test(T.fall), T.fall);
  ok('название филиала, которого нет в отправленном месяце, клиенту не уходит', !T.secret[0] && T.secret[1].join() === '2026-12', T.secret);
  ok('в показе валюты не складываются, доля не выдумывается: показы за 5 дней — 7 500', !/\d/.test(T.cur[0]) && T.cur[1] === '7 500' && T.cur[2] === '—', T.cur);
  ok('показ считает с начала месяца и те цифры, что начались раньше выбранной: к 6 декабря 600', /К 6 декабря: 20/.test(T.cum[0]) && T.cum[1] === '600', T.cum);
  ok('строки таблицы из данных клиента обратно не собрать', T.rows.filter(Boolean).length === 1, T.rows);
  ok('14 месяцев данных: у месяца есть календарь и показ, весь период 3 920', T.long[0] && T.long[1] && /3 920|3 360/.test(T.long[2]), T.long);
  console.log('\n[старые и испорченные отчёты]');
  const old = await ev(async () => { const q = JSON.parse(JSON.stringify(PAY)); delete q.x; utrOpen('Старый', '', q); await wait(1300); const r = [tile('Охват'), tile('Лайки'), document.querySelectorAll('.utr-per button').length]; pd2Close(); return r; }); ok('отчёт, отправленный до обновления, открывается с теми же цифрами', old[0] && old[1] && old[2] === 3 && [N(sum('o')), N(sum('o', r => r.m === 12)), N(sum('o', r => r.m === 11))].includes(old[0]), old);
  const junk = await ev(async () => { const X = '<img src=x onerror="window.__x=1">', out = [], J = [null, {}, { views: [] }, { views: [{}], m: [{}] }, { views: 'x', m: 5 }, Object.assign({}, PAY, { x: { f: 5, k: 'a', g: [null, { v: [X], k: [] }], t: {}, d: 'x' } }), Object.assign({}, PAY, { x: { f: [], k: [], c: 7, g: {}, t: [[1e400, 'a', null]], d: '2026-13-45' } })];
    const h = JSON.parse(JSON.stringify(PAY)); h.note = X; h.m.forEach(m => m.t = X); h.x.g.forEach(g => { g.t = X; g.v = g.v.map(() => X); }); h.x.f.forEach(f => f.u = X); J.push(h); const o1 = JSON.parse(JSON.stringify(PAY)); o1.x.f.forEach(f => f.d = -3); o1.m[0].t = { toString: 1 }; o1.x.g[0].t = { toString: 1 }; J.push(o1); const o2 = JSON.parse(JSON.stringify(PAY)); delete o2.x; o2.views.forEach(v => { v.p = { toString: 1 }; (v.ch || []).forEach(c => c && c.b && c.b.forEach(b => b[0] = '2026-99-99')); }); J.push(o2);
    for (const q of J) { try { utrOpen(X, X, q); await wait(300); const l = document.querySelectorAll('.utr-per button').length; for (let i = 0; i < l; i++) utrSet('v', i); utrSet('f', 0); utrSet('m', 1); utrHov(2); await wait(100); out.push(document.querySelectorAll('.utr-modal img').length); } catch (e) { out.push(String(e).slice(0, 120)); } pd2Close(); } return [out, window.__x || 0]; });
  ok('мусор и код вместо отчёта не ломают окно и не исполняются', junk[0].every(x => x === 0) && !junk[1] && !errs.length, [junk, errs]);
  console.log('\n[вид]');
  const look = async (p, n) => { const r = await p.evaluate(async () => { if (!document.querySelector('.utr-modal')) { utrOpen('Отчёт', '', PAY); } const out = [], W = innerWidth, l = document.querySelectorAll('.utr-per button').length, m = document.querySelector('.utr-modal'); 
      for (let i = 0; i < l; i++) { utrSet('v', i); await wait(700); document.getAnimations().forEach(a => { try { a.finish(); } catch (e) { } }); const box = document.querySelector('.utr'), B = box.getBoundingClientRect();
        const off = [...box.querySelectorAll('*')].filter(e => { const q = e.getBoundingClientRect(); return q.width && !e.closest('svg,.utr-per') && (q.right > W + 1 || q.left < -1); }).length; if (off) out.push(['за краем', i, off]);
        const C = [...box.querySelectorAll('.utr-t,.ur-c')].filter(e => !e.parentElement.closest('.ur-c')).map(e => e.getBoundingClientRect()), Y = [...new Set(C.map(c => Math.round(c.top)))]; Y.forEach(y => { const L = C.filter(c => c.top <= y + 2 && c.bottom > y + 2), w = L.reduce((a, c) => a + c.width, 0); if (w < B.width * .9 - 14 * L.length) out.push(['пустота', i, Math.round(w), Math.round(B.width)]); });
        const cut = [...box.querySelectorAll('b,h2')].filter(e => e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflowX === 'hidden').map(e => e.textContent); if (cut.length) out.push(['обрезано', i, cut]); }
      const q = m.getBoundingClientRect(); if (q.width < W - 1 || q.height < innerHeight - 1) out.push(['не весь экран', q.width, q.height]); if (document.documentElement.scrollWidth > W) out.push(['сдвиг']); return out; }); ok(n + ': во весь экран, без пустот, сдвигов и обрезанных цифр', !r.length, r); };
  await look(p, 'компьютер');
  const L = await open({ width: 1100, height: 800 }, 1); await look(L, 'небольшой экран, светлая тема'); const con = await L.evaluate(() => { const cs = e => getComputedStyle(e).color.match(/[\d.]+/g).map(Number); return [...document.querySelectorAll('.ur-top h2,.utr-t:not(.on) b')].map(e => Math.max(...cs(e).slice(0, 3))); }); ok('в светлой теме цифры тёмные', con.length && con.every(x => x < 110), con);
  const M = await open({ width: 390, height: 844 }, 0, 1); await look(M, 'телефон');
  const small = await M.evaluate(() => [...document.querySelectorAll('.utr-modal button')].filter(e => { const q = e.getBoundingClientRect(); return q.width && q.height < 34; }).map(e => e.className + ':' + Math.round(e.getBoundingClientRect().height))); ok('на телефоне кнопки достаточно крупные', !small.length, small);
  ok('ошибок на странице нет', !errs.length, errs.slice(0, 3));
  await b.close(); console.log('\n──────── ' + pass + ' ok · ' + fail + ' fail ────────'); process.exit(fail ? 1 : 0);
})();
