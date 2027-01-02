/* probe_mbsect — разделы кабинета на телефоне: Сводка, Циклы, Финансы, KPI, Лидерборд, Контент, Команда, База знаний,
   Инструменты, Калькулятор, Интеграции (этап 3).

   На бумаге:
   • «Сводка»: 7 столбцов; проект — заголовок карточки, остальные 6 — с подписями. Проектов 4 → 4 карточки.
   • «Команда»: 9 столбцов, «#» и имя — в заголовке, с подписями 7. Сотрудников в образце 20 → 20 карточек.
   • «Приход» (стенд _finactions_lib): 3 проекта — DeTroyd Smart, DeTroyd System, DTR SYSTEM; план DeTroyd Smart 15 000 000.
     Поиск «smart» оставляет одну карточку проекта. «Расходы»: статьи «Софт и подписки» и «Подрядчики» → 2.
   • ничего не выезжает за правый край экрана, кроме рядов, которые листаются вбок сами.
   Подменяется только дверь наружу: клиент базы и финансовые данные. */
const { chromium } = require('playwright');
const { setup } = require('./_fake_agency');
const { seed } = require('./_finactions_lib');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

(async () => {
  const b = await chromium.launch(), errs = [];
  let p;
  /* стенд денег — с проектами из правил репозитория */
  const money = async () => { await seed(p, 'full'); await p.evaluate(() => { const N = { MP: 'DeTroyd Smart', CH: 'DeTroyd System', AP: 'DTR SYSTEM' }; PROJECTS.forEach(x => { x.name = N[x.id]; }); FINP.forEach(x => { if (x.flow === 'in') x.title = N[x.project_id]; }); }); };
  const open = async () => { const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, timezoneId: 'Asia/Tashkent' }); p = await c.newPage(); p.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await p.clock.setFixedTime(new Date('2026-12-14T12:00:00+05:00')); await p.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(1000);
  await p.evaluate(setup, { projects: 4, tasks: 2, ops: 20 });
  await p.evaluate(async () => { localStorage.clear(); document.getElementById('page-login').classList.add('hidden'); window.tMe().agencyModules = { finance: true };
    __T.projects.forEach((x, i) => { x.name = ['DeTroyd Smart', 'DeTroyd System', 'DTR SYSTEM', 'DeTroyd Smart'][i]; });
    __T.project_tasks.forEach((x, i) => { x.review_spent = i % 3 ? 0 : 7200; });
    __T.tools = ['Дизайн-система', 'Карта продукта'].map((x, i) => ({ id: 'tl' + i, agency_id: 'AG', category: 'Доски', name: x, url: 'https://example.com/' + i, type: 'Figma', created_at: '2026-10-01T10:00:00Z' }));
    __T.kb_materials = ['Сценарии рилс на январь и февраль', 'Доступы'].map((x, i) => ({ id: 'k' + i, agency_id: 'AG', project_id: 'p0', title: x, name: x, url: 'https://example.com/k' + i, type: 'Docs', created_at: '2026-11-01T10:00:00Z' }));
    const mk = (t, r, n) => ({ title: t, rubric: r, cover: '', link: 'https://example.com/p' + n, views: 2000 + n * 900, reach: 1500 + n * 600, likes: 50 + n * 17, comments: 10 + n, saves: 5 + n * 4, shares: 5 + n, gain: 2 + n });
    __T.reports = [0, 1, 2, 3].map(k => ({ id: 'r' + k, project_id: 'p' + k, kind: 'SMM', title: 'Отчёт', published_at: '2026-11-28T10:00:00Z', payload: { period: 'НОЯБРЬ', posts: [0, 1, 2].map(n => mk('Публикация ' + n, ['Польза', 'Кейсы', 'Экспертный'][n], n + k)), reels: [0, 1, 2].map(n => mk('Ролик ' + n, 'Закулисье', n * 2 + k)), stories: [], metrics: { er: 4.2 + k, total_reach: 24000, total_views: 51000, followers: 120 } } }));
    await window.tLoadAll('agency_owner'); window._kpiMembers = __T.profiles.filter(x => x.role !== 'client'); window.dispatchEvent(new Event('resize')); }); };
  await open();
  const go = async m => { await p.evaluate(m => agNav(m), m); await p.waitForTimeout(1300); };
  /* что подошло к правому краю ближе 8 px или вылезло за него (на сервере шрифт чуть шире): ряды, которые листаются вбок, — не в счёт */
  const cut = () => p.evaluate(() => { const o = []; if (document.documentElement.scrollWidth > innerWidth) o.push('страница вбок');
    const inScroll = e => { for (let x = e.parentElement; x && x.id !== 'content-ag'; x = x.parentElement) { const v = getComputedStyle(x); if (/auto|scroll/.test(v.overflowX) && x.scrollWidth > x.clientWidth + 1) return true; } return false; };
    document.querySelectorAll('#content-ag *').forEach(e => { if (e.closest('svg') || !e.getClientRects().length || getComputedStyle(e).position === 'absolute' && e.closest('thead')) return; if (e.closest('thead')) return; const r = e.getBoundingClientRect(); if (r.right > innerWidth - 8 && r.width < innerWidth - 20 && !inScroll(e)) o.push((e.className || e.tagName) + ' ' + Math.round(r.right)); }); return [...new Set(o)].slice(0, 6); });
  const cards = () => p.evaluate(() => { const T = [...document.querySelectorAll('#content-ag table.mb-tc')][0]; if (!T) return null; const R = [...T.tBodies[0].rows].filter(x => x.getClientRects().length && x.dataset.mb === 'r'), f = R[0]; return { n: R.length, h: f.querySelector('[data-mb=h]').innerText.split('\n')[0], l: [...f.querySelectorAll('[data-l]')].map(x => x.dataset.l), all: [...f.cells].length, w: Math.round(f.getBoundingClientRect().width), gap: R[1] ? Math.round(R[1].getBoundingClientRect().top - f.getBoundingClientRect().bottom) : 8 }; });

  console.log('[1] ни один раздел не обрезан');
  const bad = {};
  for (const m of ['overview', 'cycles', 'kpi', 'leaderboard', 'content', 'team', 'kb', 'tools', 'calc', 'integrations', 'finance']) { await go(m); if (m === 'finance') { await money(); await p.evaluate(() => renderFinance()); await p.waitForTimeout(400); } const x = await cut(); if (x.length) bad[m] = x; }
  ok('11 разделов: ничего не выезжает за экран 390 px', !Object.keys(bad).length, bad);
  await open(); await go('team'); for (const t of ['workload', 'depts']) { await p.evaluate(t => setTeamTab(t), t); await p.waitForTimeout(500); const x = await cut(); if (x.length) bad['team ' + t] = x; }
  await go('leaderboard'); await p.evaluate(() => setLbTab('ops')); await p.waitForTimeout(600); const lx = await cut(); if (lx.length) bad.ops = lx;
  ok('вкладки «Нагрузка», «Команды», «Операционная эффективность» — тоже', !Object.keys(bad).length, bad);

  console.log('[2] таблицы стали карточками');
  await go('overview'); let C = await cards();
  ok('«Сводка»: 4 карточки проектов, шесть подписанных значений, между карточками 8 px', C && C.n === 4 && C.l.join() === 'Категория,Прогресс,Этапы,Здоровье,Ближайший дедлайн,Активность' && C.gap === 8, C);
  await p.evaluate(() => setTeamTab('employees')); await go('team'); C = await cards();
  ok('«Команда»: 20 карточек, имя — заголовок, остальные семь столбцов подписаны', C && C.n === 20 && C.l.length === 7 && C.l[0] === 'TPI' && !C.l.includes('#'), C);
  await p.fill('.ti-search input', 'zzz'); await p.waitForTimeout(500);
  ok('поиск без совпадений — «Никого не нашли по фильтру», карточек нет', await p.evaluate(() => /Никого не нашли/.test(document.querySelector('.ti-tbl').innerText) && !document.querySelector('.ti-tbl tr[data-mb=r]')));
  await p.evaluate(() => resetTeamFilters()); await p.waitForTimeout(400);
  await go('leaderboard'); await p.evaluate(() => setLbTab('smm')); await p.waitForTimeout(600);
  const L = await p.evaluate(() => { const r = document.querySelector('.ld-i'); if (!r) return { l: document.getElementById('ld').innerText.slice(0, 300), cut: true }; const n = r.querySelector('.am-p1 b'), on = q => { const x = r.querySelector(q); return !!(x && x.getClientRects().length && x.textContent.trim()); }; return { l: [['.p b', 'место'], ['.am-p1 small', 'подпись'], ['.vl', 'значение']].filter(x => on(x[0])).map(x => x[1]).join(), cut: n.scrollWidth > n.clientWidth + 1 }; });
  ok('Лидерборд: имя проекта целиком, видны место, подпись и значение', L.l === 'место,подпись,значение' && !L.cut, L);

  console.log('[3] Финансы');
  await go('finance'); await money(); const fin = async t => { await p.evaluate(t => { fn2Tab(t); renderFinance(); }, t); await p.waitForTimeout(500); };
  await fin('in'); C = await cards();
  ok('«Приход»: 3 проекта карточками; план, пришло, ждём и последняя оплата подписаны', C && C.n === 3 && C.l.join() === 'План на месяц,Пришло,Ждём,Последняя оплата', C);
  ok('план DeTroyd Smart виден целиком: 15 000 000', await p.evaluate(() => { const r = [...document.querySelectorAll('.mb-tc tr[data-mb=r]')].find(x => /DeTroyd Smart/.test(x.textContent)), e = r.querySelector('[data-l="План на месяц"] .fnv-n'); return e.textContent.replace(/\s/g, '') === '15000000' && e.getBoundingClientRect().right < innerWidth - 20; }));
  await p.evaluate(() => { const i = [...document.querySelectorAll('#content-ag input')].find(x => /Найти проект/.test(x.placeholder)); i.value = 'smart'; i.dispatchEvent(new Event('input', { bubbles: true })); }); await p.waitForTimeout(400);
  ok('поиск «smart» оставляет одну карточку, «Ничего не найдено» не показано', await p.evaluate(() => { const T = document.querySelector('table.mb-tc'); return [...T.tBodies[0].rows].filter(x => x.getClientRects().length).length === 1; }));
  const fb = {}; for (const t of ['dash', 'pl', 'out', 'dist']) { await fin(t); const x = await cut(); if (x.length) fb[t] = x; if (t === 'out') C = await cards(); }
  ok('остальные вкладки денег не обрезаны', !Object.keys(fb).length, fb);
  /* «Затраты» — две строки: прямые и команда с часами. Мираншах: зарплата 1 000 000, 10 часов на DeTroyd Smart → «≈ 1 000 000 · 10 ч»; вторая мерка — суммы ×10 */
  const sp = async k => { await p.evaluate(k => { if (k === 1) { TEAM.push({ _id: 'm1', name: 'Мираншах' }); FINX.ops.push({ id: 's1', op_date: '2026-12-05', kind: 'expense', amount: 1000000, account_id: 'card', member_id: 'm1', category: 'Зарплаты', created_at: '2026-12-05T06:00:00Z' }); FN2H['AG|' + _finMonthOff(0).ym] = { at: Date.now(), rows: [{ member_id: 'm1', project_id: 'MP', seconds: 36000, started_at: '2026-12-03T05:00:00Z', kind: 'work' }] }; } else FINX.ops.forEach(o => { o.amount *= k; }); }, k); await fin('pl');
    return p.evaluate(() => [...document.querySelectorAll('#content-ag .fnv-plt .fnv-sp>span')].filter(e => e.getClientRects().length).map(e => { const g = document.createRange(); g.selectNodeContents(e); let lim = innerWidth; for (let x = e; x.id !== 'content-ag'; x = x.parentElement) if (getComputedStyle(x).overflowX !== 'visible') lim = Math.min(lim, x.getBoundingClientRect().right); return { t: e.textContent.replace(/\s+/g, ' ').trim(), over: Math.round(g.getBoundingClientRect().right - lim) }; })); };
  for (const k of [1, 10]) { const r = await sp(k); ok('P&L, суммы ×' + k + ': «команда ≈ ' + k + ' 000 000 · 10 ч» и прямые затраты видны целиком', r.filter(x => x.t === 'команда ≈ ' + k + ' 000 000 · 10 ч').length === 2 && r.every(x => x.over <= 0), r); }
  ok('«Расходы»: 2 статьи карточками, у каждой план, потрачено и осталось', C && C.n === 2 && C.l.join() === 'Чей расход,План,Потрачено,Осталось', C);

  await open(); console.log('[4] кнопки и фильтры');
  await go('team');
  ok('«Команда»: «Добавить сотрудника» ушла под «+», все вкладки — в одной строке', await p.evaluate(() => { const a = document.querySelector('.tabs-row>.btn-add'), t = [...document.querySelectorAll('.team-tab')].map(x => Math.round(x.getBoundingClientRect().top)); return !a.getClientRects().length && document.body.classList.contains('mb-add') && new Set(t).size === 1; }));
  ok('для экранного диктора таблица остаётся таблицей: 20 строк, у каждой заголовок и ячейки', await p.evaluate(() => { const t = document.querySelector('.ti-tbl'), R = [...t.tBodies[0].rows]; return t.getAttribute('role') === 'table' && R.length === 20 && R.every(r => /^(row|button)$/.test(r.getAttribute('role')) && r.querySelector('[role=rowheader]') && r.querySelectorAll('[role=cell]').length === 8); }));
  await p.click('#mb-fab'); await p.waitForTimeout(600);
  ok('«+» сразу открывает окно нового сотрудника, без промежуточного листа', await p.evaluate(() => !document.querySelector('#mb-fs') && !!document.querySelector('.ov.on')));
  await p.evaluate(() => closeEmp()); await p.waitForTimeout(300); await p.evaluate(() => { CYN.old = true; }); await go('cycles');
  ok('«Циклы»: у обеих карточек с фильтрами своя кнопка', await p.evaluate(() => [...document.querySelectorAll('.cyc-filters')].map(x => x.querySelectorAll('.mb-fb').length + '/' + [...x.querySelectorAll('.dd')].filter(d => d.getClientRects().length).length).join()) === '1/0,1/0', await p.evaluate(() => document.querySelectorAll('.cyc-filters').length));
  await p.click('.cyc-filters .mb-fb'); await p.waitForTimeout(400);
  ok('«Циклы»: четыре списка — в листе фильтров, в разделе одна строка с поиском', await p.evaluate(() => document.querySelectorAll('#mb-fs .dd').length === 4 && document.querySelector('.cyc-filters').getBoundingClientRect().height < 60), await p.evaluate(() => document.querySelectorAll('#mb-fs .dd').length));
  await p.evaluate(() => [...document.querySelectorAll('#mb-fs .dd-item, #mb-fs [class*=dd-] *')].find(x => x.textContent.trim() === '30 дней').click()); await p.waitForTimeout(500); await p.evaluate(() => mbSheetClose(true)); await p.setViewportSize({ width: 360, height: 740 }); await p.waitForTimeout(400);
  const cy = await p.evaluate(() => { const b = document.querySelector('.cyc-filters .mb-fb'), r = b.getBoundingClientRect(), q = document.querySelector('.cyc-filters').getBoundingClientRect(), s = document.querySelector('.cyc-search-wrap').getBoundingClientRect(); return { t: b.textContent.trim(), fit: r.right <= q.right + 1 && s.width > 120 && s.right <= r.left, clr: !!document.querySelector('.cyc-filters .pk-fclear') && document.querySelector('.cyc-filters .pk-fclear').getClientRects().length }; });
  ok('выбран период на экране 360: кнопка видна целиком и говорит «30 дней», «Сбросить» — в листе', cy.t === '30 дней' && cy.fit && cy.clr === 0, cy);
  await p.setViewportSize({ width: 390, height: 844 }); await go('tools');
  ok('«Инструменты»: категория — один ряд карточек с обложкой, копировать, править и удалить — на месте, под палец', await p.evaluate(() => { const t = document.querySelector('.tool-card'); const a = [...t.querySelectorAll('.tc-act')].filter(x => x.getClientRects().length), r = [...t.parentElement.children].map(x => Math.round(x.getBoundingClientRect().top)); return new Set(r).size === 1 && t.querySelector('.tc-art').offsetHeight > 100 && a.length === 3 && a.every(x => x.offsetHeight >= 36 && x.offsetWidth >= 36); }));
  await go('kb');
  ok('«База знаний»: название материала видно целиком', await p.evaluate(() => [...document.querySelectorAll('.kb-mi .mt')].length === 2 && [...document.querySelectorAll('.kb-mi .mt')].every(e => e.scrollWidth <= e.clientWidth + 1)));
  const ax0 = await p.evaluate(() => { const v = AX.view; AX.view = 'posts'; return v; }); await go('content');   // экран публикаций теперь открывается из раздела SMM
  ok('«Контент»: публикация — строка не выше 230 px, числа по два в ряд', await p.evaluate(() => { const a = document.querySelector('.cfx-cardu').getBoundingClientRect(), k = [...document.querySelectorAll('.cfx-kpi')].map(x => Math.round(x.getBoundingClientRect().top)); return a.height > 0 && a.height <= 230 && k[0] === k[1]; }), await p.evaluate(() => document.querySelector('.cfx-cardu').getBoundingClientRect().height));

  console.log('[5] ширина 360 и компьютер');
  await p.setViewportSize({ width: 360, height: 740 }); const nb = {};
  for (const m of ['overview', 'finance', 'team', 'leaderboard', 'content', 'tools']) { await go(m); const x = await cut(); if (x.length) nb[m] = x; }
  await p.evaluate(v => { AX.view = v; }, ax0); await go('content'); { const x = await cut(); if (x.length) nb.panel = x; }   // и сама новая панель
  ok('360 px: разделы не обрезаны', !Object.keys(nb).length, nb);
  await go('overview'); await p.setViewportSize({ width: 1440, height: 900 }); await p.waitForTimeout(700);
  ok('на компьютере таблица остаётся таблицей с шапкой', await p.evaluate(() => { const t = document.querySelector('.ov-grid'); return getComputedStyle(t).display === 'table' && getComputedStyle(t.tBodies[0].rows[0]).display === 'table-row' && t.tHead.getBoundingClientRect().height > 20; }));
  await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(500); await p.evaluate(() => { const m = Object.assign(window.tMe(), { role: 'member' }); window.tMe = () => m; }); await go('team');
  ok('без права добавлять сотрудников «+» в «Команде» нет', await p.evaluate(() => !document.querySelector('.tabs-row>.btn-add') && !document.body.classList.contains('mb-add') && getComputedStyle(document.getElementById('mb-fab')).display === 'none'));
  ok('ошибок в консоли нет', !errs.length, errs);
  await b.close(); console.log(`\n${pass} ok · ${fail} fail`); process.exit(fail ? 1 : 0);
})();
