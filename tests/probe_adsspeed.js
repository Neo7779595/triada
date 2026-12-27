/* probe_adsspeed — отчёты не тормозят. Секунды на разных машинах разные, поэтому проверяем не время, а лишнюю работу:
   нажатие не трогает таблицу строк, страница под отчётом не рисуется, невидимые анимации стоят, пересчёт карточек уступает человеку.
   И что ускорение ничего не портит: частичная перерисовка даёт то же, что полная. Числа придуманы. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
(async () => {
  const b = await chromium.launch(), page = await b.newPage({ viewport: { width: 1500, height: 900 } }), errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(1200);
  const R = await page.evaluate(async () => {
    window.toast = () => { }; window.ADS_ON = true; window.LIVE = false; const me = { id: 'u1', full_name: 'Нур-Ислам', role: 'agency_owner', agency_id: 'AG', agencyModules: { ads: true } }; window.tMe = () => me; window.ME = me; window.TEAM = []; window.agIsOwner = () => true; window.agCanEditProject = () => true;
    document.getElementById('page-login').classList.add('hidden'); document.getElementById('app-ag').classList.add('on');
    const o = {}, z = i => ('0' + i).slice(-2), $ = q => document.querySelector(q), A = q => [...document.querySelectorAll(q)], wait = ms => new Promise(r => setTimeout(r, ms));
    const dot = document.createElement('i'); dot.style.cssText = 'animation:dotPulse 2s infinite'; $('#app-ag').appendChild(dot); const run = () => getComputedStyle(dot).animationPlayState;
    PROJECTS = [{ id: 'p1', client_id: 'c1', name: 'DTR SYSTEM', status: 'active', _stages: [], _tasks: [], _ads: { accounts: [], facts: [], imports: [] } }]; window.PROJECTS = PROJECTS; o.anim = [run()]; openProject(0); await wait(60); o.anim.push(run());
    /* 11 показателей: на плитки помещается восемь, у остальных — список */
    const S = 'actions:offsite_conversion.fb_pixel_purchase'; let t = 'День;Название кампании;Регион;Сумма затрат (USD);Показы;Охват;Клики по ссылке;Результаты;Индикатор результата;Ценность конверсии покупок;ROAS (окупаемость инвестиций в рекламу) для покупок;Сохранения;Репосты;Комментарии;Просмотры\n';
    for (let i = 1; i <= 26; i++) for (const k of ['Каталог', 'Форма']) { const n = i % 5 + 1, s = 10 + i % 7; t += ['2026-12-' + z(i), k, i % 3 ? 'Ташкент' : 'Самарканд', s, 1000 + i, 700 + i, 20, n, S, n * 40, n * 40 / s, i, i + 1, i + 2, i * 9].join(';') + '\n'; }
    const bt = $('#pd-tabbar .pd-tab') || $('#ov-proj button'); bt.tabIndex = 0; bt.focus(); utOpen(); await utFile(new File([t], 'DTR.csv')); await wait(1900);
    o.under = [getComputedStyle($('#app-ag')).visibility, getComputedStyle($('#ov-proj')).contentVisibility];
    let hits = 0; const mo = new MutationObserver(l => { hits += l.length; }); mo.observe($('.ut-scr'), { childList: true, subtree: true, attributes: true, characterData: true }); const old = $('.ut-t tbody tr');
    A('.ut-tile')[1].click(); await wait(900); o.rows = [hits, $('.ut-t tbody tr') === old]; mo.disconnect();
    /* показатель из списка добавляется, а не вытесняет последнюю плитку */
    const names = () => A('.ut-tile .utd-th>span').map(x => x.textContent), was = names(), sel = $('.utd-more select'); o.more = [!!sel]; if (sel) { const h = sel.options[1].textContent; sel.value = sel.options[1].value; sel.dispatchEvent(new Event('change', { bubbles: true })); await wait(600); const now = names(); o.more.push(was.every(x => now.includes(x)), now.includes(h), now.length - was.length); }
    /* частичная перерисовка = полной */
    const ser = n => n.nodeType === 3 ? n.nodeValue : n.nodeType !== 1 || n.classList.contains('ddx-btn') ? '' : '<' + n.nodeName + [...n.attributes].filter(a => !(n.nodeName === 'SELECT' && a.name !== 'aria-label') && !/--i/.test(a.value)).map(a => ' ' + a.name + '=' + (a.name === 'class' ? a.value.replace(/\bin\b/, '').trim() : a.value)).sort().join('') + '>' + [...n.childNodes].map(ser).join('') + '/';
    let seed = 11, bad = 0, n = 0; o.diff = ''; const still = async () => { for (let i = 0; i < 100 && _utNum; i++) await wait(40); }; /* цифры добежали */ const rnd = m => (seed = seed * 16807 % 2147483647) % m;
    for (let i = 0; i < 24; i++) { const q = A('#ut-b :is(.ut-tile,.utd-o,.ut-br[onclick],.ut-all,th button,.ut-seg button,.utd-rs)'); q[rnd(q.length)].click(); await still(); const a = ser($('.utd')); UT.dG = -9; UT.rh = null; utRender(); await still(); const f = ser($('.utd')); if (f !== a) { bad++; let x = 0; while (a[x] === f[x]) x++; o.diff = o.diff || a.slice(Math.max(0, x - 60), x + 60) + ' ≠ ' + f.slice(Math.max(0, x - 60), x + 60); } n++; } o.same = [n, bad];
    pd2Close(); await wait(50); o.back = [getComputedStyle($('#app-ag')).visibility, getComputedStyle($('#ov-proj')).contentVisibility, document.activeElement === bt]; closeProject(); await wait(50); o.anim.push(run()); openProject(0);
    /* большая таблица без карточки: пока человек листает, пересчёт ждёт; перестал — досчитали */
    let big = 'Дата;Регион;Лиды;Расход\n'; for (let i = 0; i < 900; i++) big += '2026-12-' + z(1 + i % 28) + ';Район ' + i % 9 + ';' + (i % 7) + ';' + (i % 50 + 3) + '\n'; const pk = _utPack(utCsv(big, 'Лист')); let saved = 0;
    const from = () => { const q = { select: () => q, eq: () => q, order: () => q, limit: () => q, update: () => { saved++; return q; }, maybeSingle: async () => ({ data: { id: 'h', project_id: 'p1', title: 'Большой', data: pk, state: { tv: 2, gi: 0, ans: {} }, updated_at: '2026-12-20T10:00:00Z' }, error: null }), then: f => f({ data: [], error: null }) }; return q; };
    window.SB = { from, rpc: async () => ({ data: null, error: null }) }; const P = PROJECTS[0]; P._utTr = {}; P._utFl = 0; P._uts = { rows: [{ id: 'h', title: 'Большой', rows_total: 900, updated_at: '2026-12-20T10:00:00Z', card: null }], sent: [] };
    const poke = () => document.dispatchEvent(new WheelEvent('wheel', { bubbles: true })); poke(); pdTab('ads'); for (let i = 0; i < 12; i++) { poke(); await wait(120); } o.calm = [!!P._uts.rows[0].card]; for (let i = 0; i < 60 && !P._uts.rows[0].card; i++) await wait(100); o.calm.push(!!P._uts.rows[0].card);
    /* пока пересчёт ждал, отчёт сохранили заново — свежая карточка остаётся */
    P._utTr = {}; P._uts.rows[0].card = null; poke(); adsRerender(); await wait(300); poke(); const fresh = P._uts.rows[0].card = { v: UT_CV, n: 1, a: [] }; const s0 = saved; for (let i = 0; i < 40 && P._utFl; i++) await wait(100); await wait(200); o.race = [P._uts.rows[0].card === fresh, saved > s0];
    /* память разбора не меняет ответов */
    const L = ['1 234,5', '12.12.2026', 'Янв 25', '5 USD', 'Ёлка  А', '-', '03/04/2026', '12%']; o.memo = L.every(s => utKey(s) === utKey(s) && utNumStr(s) === utNumStr(s) && utDate(s) === adsDate(utLong(s)) && utDate(s, 1) === adsDate(utLong(s), 1)) && utDate('03/04/2026') !== utDate('03/04/2026', 1);
    return o;
  });
  ok('нажатие на плитку не трогает таблицу строк', R.rows[0] === 0 && R.rows[1], R.rows);
  ok('пока отчёт открыт, страница под ним не рисуется; закрыли — всё на месте, фокус вернулся', R.under.join() === 'hidden,hidden' && R.back.slice(0, 2).join() === 'visible,visible' && R.back[2], [R.under, R.back]);
  ok('под открытым проектом анимации кабинета стоят, потом идут снова', R.anim.join() === 'running,paused,running', R.anim);
  ok('показатель из списка добавляется к плиткам, прежние на месте', R.more[0] && R.more[1] && R.more[2] && R.more[3] === 1, R.more);
  ok('частичная перерисовка совпадает с полной после любых нажатий', R.same[0] === 24 && !R.same[1], [R.same, R.diff]);
  ok('тяжёлые карточки ждут, пока человек листает, и потом досчитываются', !R.calm[0] && R.calm[1], R.calm);
  ok('отчёт сохранили, пока пересчёт ждал, — свежие цифры на карточке остаются', R.race[0] && R.race[1], R.race);
  ok('память разбора даёт те же ответы, порядок день/месяц не путает', R.memo, R.memo);
  ok('ошибок страницы нет', !errs.length, errs.slice(0, 3));
  await b.close(); console.log(`\n${pass} ok · ${fail} fail`); process.exit(fail ? 1 : 0);
})();
