/* probe_opperson — новая Планёрка: окно сотрудника из «Статистики» (артборд «Окно сотрудника», горизонтальное).

   База — op_fake.js (понедельник 14.12.2026 12:00, Ташкент; вошёл Нур-Ислам u1, владелец), данные — op_stats_data.js.
   Посчитано на бумаге для Нур-Ислама (u1): его задачи — s3 (агентство, «Банк», срок 13.12 10:00, закрыта 13.12 9:00, создана 12.12 9:00),
   s4 (агентство, «Тендеры», вместе с Худойберди, без срока, закрыта 11.12 18:00, создана 11.12 8:00),
   s10 (DeTroyd Smart, без срока, закрыта 07.12 23:00, создана 07.12 10:00), s8 (DeTroyd Smart, ждёт, срок 20.12);
   время — отрезок l3 1 ч 30 мин в агентстве (l6 — перерыв, не считается).
     7 дн (с 08.12): сделано 2 — проекты 0, агентство 2; вовремя 100%, 1 из 1 со сроком; просрочено 0; в работе 0;
       время 1 ч 30 мин — проекты «—», агентство 1 ч 30 мин; до выполнения — медиана (10 ч, 24 ч) = 17 ч;
     30 дн (с 15.11): сделано 3 — проекты 1, агентство 2; до выполнения — медиана (10 ч, 13 ч, 24 ч) = 13 ч;
     карта за полгода (26 недель с 22.06): закрыто 3.
   Календарь — «Период» с 1 по 14 декабря: закрыто 3 — проекты 1 (s10), агентство 2 (s3, s4); со сроком только s3, вовремя → 100%;
     по дням: «Вс, 13 дек · 1» s3 (Агентство · Банк, вовремя, 09:00), «Пт, 11 дек · 1» s4 (Агентство · Тендеры, 18:00),
     «Пн, 7 дек · 1» s10 (DeTroyd Smart, 23:00); 15–31 декабря — будущее, не выбираются; «›» на декабре закрыта.
     День 11.12 — 1 задача, вовремя «—» (у s4 нет срока); период 7–11 декабря — 2 (s10, s4); месяц — декабрь 3, ноябрь 0.
   Мираншах (u2), 7 дн: s1 (DeTroyd Smart, 14.12, вовремя) и s2 (DeTroyd Smart, 12.12 при сроке 11.12) — сделано 2, проекты 2;
     вовремя 50% (1 из 2); просрочено 1 (s7, срок 10.12); в работе 1 (s7). */
const { chromium } = require('playwright');
const { NOW, OP_FAKE } = require('./op_fake');
const { STATS_DATA } = require('./op_stats_data');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, timezoneId: 'Asia/Tashkent' });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(() => { try { localStorage.removeItem('pl-ops-view:u1'); } catch (_) {} });
  await page.evaluate(OP_FAKE, NOW);
  await page.evaluate(STATS_DATA);
  await page.evaluate(() => { OP.team.find(p => p.id === 'u3').role_title = 'Проджект-менеджер'; });
  await page.waitForTimeout(300);
  const settle = () => page.waitForTimeout(250);
  /* текст узла: куски текста через пробел (CSS-регистр не влияет) */
  const S = () => page.evaluate(() => { const m = document.getElementById('op-ps'); if (!m) return null;
    const t = e => { if (!e) return ''; const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT), out = []; let n; while ((n = w.nextNode())) { const x = n.textContent.replace(/\s+/g, ' ').trim(); if (x) out.push(x); } return out.join(' '); };
    return { head: t(m.querySelector('.op-ps-n')), kps: Array.from(m.querySelectorAll('.op-ps-kp')).map(t), heat: m.querySelector('.op-ps-heat').getAttribute('aria-label'),
      mon: t(m.querySelector('.op-ps-nav span')), sum: t(m.querySelector('.op-ps-sum')), hint: t(m.querySelector('.op-ps-hint')),
      title: t(m.querySelector('.op-ps-lc h4')), kind: Array.from(m.querySelectorAll('.op-ps-lc .op-seg .op-btn')).map(x => t(x) + (x.classList.contains('on') ? '*' : '')).join('|'),
      groups: Array.from(m.querySelectorAll('.op-ps-g')).map(g => Array.from(g.children).map(t)), empty: t(m.querySelector('.op-ps-list .op-empty')),
      next: m.querySelector('[data-k="next"]').disabled, inR: Array.from(m.querySelectorAll('.op-ps-d.in .num')).map(t).join(),
      fut: Array.from(m.querySelectorAll('.op-ps-d:disabled .num')).map(t).join(), d7: (m.querySelector('[data-k="d2026-12-07"]') || {}).ariaLabel || '' }; });
  const day = k => page.click('#op-ps [data-k="d' + k + '"]');

  console.log('[О] открыть');
  await page.click('.op-vseg .op-btn:has-text("Статистика")'); await settle();
  await page.click('.op-st-per .op-btn:has-text("7 дн")'); await settle();
  await page.click('.op-st-t tbody .op-st-pb >> text="Нур-Ислам"'); await settle();
  let d = await S();
  ok('нажали на сотрудника в «Команде» — открылось его окно, фокус на «Закрыть»', !!d && await page.evaluate(() => document.activeElement && document.activeElement.classList.contains('op-ps-x')));
  ok('шапка: Нур-Ислам, метка «владелец», период окна — как у статистики (7 дн)', d.head === 'Нур-Ислам владелец'
    && await page.evaluate(() => document.querySelector('#op-ps [data-k="per-7"]').getAttribute('aria-pressed') === 'true'), d.head);

  console.log('[Э] эффективность');
  ok('7 дн: сделано 2 (проекты 0, агентство 2); вовремя 100%, 1 из 1; просрочено 0; в работе 0', JSON.stringify(d.kps.slice(0, 4)) === JSON.stringify([
    'Сделано 2 проекты 0 агентство 2', 'Вовремя 100% 1 из 1 со сроком', 'Просрочено 0 открытых сейчас', 'В работе 0 задачи сейчас']), d.kps.slice(0, 4));
  ok('7 дн: время 1 ч 30 мин (проекты —, агентство 1 ч 30 мин), до выполнения 17 ч', JSON.stringify(d.kps.slice(4)) === JSON.stringify([
    'Время 1 ч 30 мин проекты — агентство 1 ч 30 мин', 'До выполнения 17 ч медиана']), d.kps.slice(4));
  ok('карта закрытых за полгода — 3 задачи', d.heat === 'За полгода закрыто 3', d.heat);
  await page.click('#op-ps [data-k="per-30"]'); await settle(); d = await S();
  ok('30 дн: сделано 3 (проекты 1, агентство 2), до выполнения 13 ч; фокус остался на «30 дн»', d.kps[0] === 'Сделано 3 проекты 1 агентство 2' && d.kps[5] === 'До выполнения 13 ч медиана'
    && await page.evaluate(() => document.activeElement && document.activeElement.dataset.k === 'per-30'), [d.kps[0], d.kps[5]]);
  ok('«Всё» в окне не предлагается — «Статистика» загрузила только год', await page.evaluate(() => !document.querySelector('#op-ps [data-k="per-all"]')));

  console.log('[К] календарь и список');
  ok('«Период» 1–14 декабря: закрыто 3 — проекты 1, агентство 2, вовремя 100%', d.mon === 'Декабрь 2026' && d.sum === '3 задачи закрыты проекты 1 агентство 2 100% вовремя'
    && d.inR === '1,2,3,4,5,6,7,8,9,10,11,12,13,14', [d.mon, d.sum, d.inR]);
  ok('список по дням, свежие сверху: 13 дек — s3 (Агентство · Банк, вовремя, 09:00), 11 дек — s4 (18:00), 7 дек — s10 (DeTroyd Smart, 23:00)', d.title === '1–14 дек · 3'
    && JSON.stringify(d.groups) === JSON.stringify([['Вс, 13 дек · 1', 's3 Агентство · Банк вовремя 09:00'], ['Пт, 11 дек · 1', 's4 Агентство · Тендеры 18:00'], ['Пн, 7 дек · 1', 's10 DeTroyd Smart 23:00']]), [d.title, d.groups]);
  ok('проекты и агентство разделены: «Проекты 1», «Агентство 2»; у дня 7 декабря — «закрыто 1»', d.kind === 'Все*|Проекты 1|Агентство 2' && d.d7 === '7 декабря, закрыто 1', [d.kind, d.d7]);
  ok('15–31 декабря — будущее, не выбираются; вперёд из декабря нельзя', d.fut === '15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31' && d.next === true, [d.fut, d.next]);
  await page.click('#op-ps [data-k="kind-proj"]'); await settle(); d = await S();
  ok('«Проекты» — только s10', JSON.stringify(d.groups) === JSON.stringify([['Пн, 7 дек · 1', 's10 DeTroyd Smart 23:00']]), d.groups);
  await page.click('#op-ps [data-k="kind-ag"]'); await settle(); d = await S();
  ok('«Агентство» — s3 и s4', d.groups.map(g => g[1].split(' ')[0]).join() === 's3,s4', d.groups);
  await page.click('#op-ps [data-k="kind-"]'); await settle();
  await page.click('#op-ps [data-k="mode-day"]'); await day('2026-12-11'); await settle(); d = await S();
  ok('«День» 11 декабря: 1 задача, срока нет — вовремя «—»', d.title === 'Пт, 11 дек · 1' && d.sum === '1 задача закрыта проекты 0 агентство 1 — вовремя' && d.inR === '11', [d.title, d.sum, d.inR]);
  await page.click('#op-ps [data-k="mode-period"]'); await day('2026-12-11'); await settle(); d = await S();
  ok('«Период», первое нажатие (11-е) — подсказка «Выберите конец периода»', d.hint === 'Выберите конец периода' && d.title === 'Пт, 11 дек · 1', [d.hint, d.title]);
  await day('2026-12-07'); await settle(); d = await S();
  ok('второе нажатие раньше первого (7-е) — период 7–11 декабря, 2 задачи', d.title === '7–11 дек · 2' && !d.hint && d.inR === '7,8,9,10,11', [d.title, d.hint, d.inR]);
  ok('фокус остался на нажатом дне', await page.evaluate(() => document.activeElement && document.activeElement.dataset.k === 'd2026-12-07'));
  await page.click('#op-ps [data-k="mode-month"]'); await settle(); d = await S();
  ok('«Месяц» — весь декабрь: 3', d.title === '1–31 дек · 3' && d.sum.startsWith('3 задачи закрыты'), [d.title, d.sum]);
  const h1 = await page.evaluate(() => Math.round(document.getElementById('op-ps').getBoundingClientRect().height));
  await page.click('#op-ps [data-k="prev"]'); await settle(); d = await S();
  ok('‹ — ноябрь: закрытых нет, «За выбранное закрытых задач нет»', d.mon === 'Ноябрь 2026' && d.title === '1–30 ноя · 0' && d.empty === 'За выбранное закрытых задач нет' && d.next === false, [d.mon, d.title, d.empty]);
  ok('окно не меняет высоту, когда список пуст', await page.evaluate(() => Math.round(document.getElementById('op-ps').getBoundingClientRect().height)) === h1);

  console.log('[С] список листается внутри');
  await page.evaluate(() => { for (let i = 0; i < 30; i++) window.__st.tasks.push({ id: 'm' + i, title: 'Задача ' + i, status: 'done', project_id: i % 2 ? 'p1' : null, projects: i % 2 ? { name: 'DeTroyd Smart' } : null,
    assignee_id: 'u1', assignees: [], due_date: null, due_time: null, completed_at: '2026-12-10T1' + (i % 10) + ':00:00+05:00', created_at: '2026-12-09T10:00:00+05:00', direction_id: null });
    window.__st.tasks.push({ id: 'x1', title: '<img src=x onerror="window.__xss=1">Отчёт', status: 'done', project_id: null, projects: null, assignee_id: 'u1', assignees: [], completed_at: '2026-12-09T10:00:00+05:00', created_at: '2026-12-09T09:00:00+05:00' });
    opPsClose(); OP.st = null; opPaint(); }); await page.waitForTimeout(500);
  await page.click('.op-st-t tbody .op-st-pb >> text="Нур-Ислам"'); await settle();
  const sc = await page.evaluate(() => { const m = document.getElementById('op-ps'), l = m.querySelector('.op-ps-list'), b0 = m.getBoundingClientRect(), c = m.querySelector('.op-ps-col').getBoundingClientRect();
    l.scrollTop = 400; const b1 = m.getBoundingClientRect(), c1 = m.querySelector('.op-ps-col').getBoundingClientRect();
    return { h: Math.round(b0.height), more: l.scrollHeight > l.clientHeight + 100, top: l.scrollTop, still: b0.top === b1.top && c.top === c1.top, page: document.scrollingElement.scrollHeight <= innerHeight + 1 }; });
  ok('32 задачи за период: окно той же высоты, список листается внутри, колонки и окно стоят', sc.h === h1 && sc.more && sc.top === 400 && sc.still, sc);
  d = await S();
  ok('при новом открытии — снова «Период» 1–14 декабря: 3 + 30 + 1 = 34; листание сохраняется при смене фильтра', d.title === '1–14 дек · 34', d.title);
  ok('название задачи с html — текстом', !(await page.evaluate(() => window.__xss)) && await page.evaluate(() => /<img/.test(document.querySelector('#op-ps .op-ps-list').textContent)));

  console.log('[Х] закрыть');
  await page.keyboard.press('Escape'); await settle();
  ok('Esc закрывает окно, фокус — на имени сотрудника в таблице', await page.evaluate(() => !document.getElementById('op-ps') && document.activeElement && document.activeElement.dataset.act === 'st-p-u1'));
  ok('«Статистика» под окном на месте', await page.evaluate(() => !!document.querySelector('#content-ag .op-st-t')));

  console.log('[Р] права и должность');
  await page.evaluate(STATS_DATA);
  await page.evaluate(() => { OP.st = null; opPaint(); }); await settle();
  await page.click('.op-st-t tbody .op-st-pb >> text="Худойберди"'); await settle(); d = await S();
  ok('у Худойберди — должность «Проджект-менеджер» и метка «PM»', d.head === 'Худойберди Проджект-менеджер PM', d.head);
  await page.evaluate(() => opPsClose()); await settle();
  await page.evaluate(() => { window.__me = { id: 'u2', full_name: 'Мираншах', role: 'member', agency_id: 'AG' }; window.tMe = () => window.__me; OP.uid = 'u2'; OP.st = null; opPaint(); }); await settle();
  const own = await page.evaluate(() => Array.from(document.querySelectorAll('.op-st-t tbody .op-st-pb')).map(x => x.textContent));
  await page.click('.op-st-t tbody .op-st-pb'); await settle(); d = await S();
  ok('сотрудник видит в таблице только себя и открывает своё окно', JSON.stringify(own) === '["МИМираншах"]' && d && d.head === 'Мираншах', [own, d && d.head]);
  ok('Мираншах, 7 дн: сделано 2 (проекты 2), вовремя 50% — 1 из 2, просрочено 1, в работе 1', JSON.stringify(d.kps.slice(0, 4)) === JSON.stringify([
    'Сделано 2 проекты 2 агентство 0', 'Вовремя 50% 1 из 2 со сроком', 'Просрочено 1 открытых сейчас', 'В работе 1 задачи сейчас']), d.kps.slice(0, 4));
  await page.evaluate(() => { opPsClose(); opPsOpen('u1'); }); await settle();
  ok('чужое окно сотрудник не откроет (в базе это отсекает RLS)', !(await page.evaluate(() => document.getElementById('op-ps'))));

  console.log('[М] 900 px');
  await page.evaluate(() => { window.__me = { id: 'u1', full_name: 'Нур-Ислам', role: 'agency_owner', agency_id: 'AG' }; window.tMe = () => window.__me; OP.uid = 'u1'; OP.st = null; opPaint(); }); await settle();
  await page.setViewportSize({ width: 900, height: 800 }); await settle();
  await page.click('.op-st-t tbody .op-st-pb >> text="Нур-Ислам"'); await settle();
  ok('узкий экран: колонки друг под другом, окно не шире экрана', await page.evaluate(() => { const m = document.getElementById('op-ps').getBoundingClientRect(), cs = Array.from(document.querySelectorAll('#op-ps .op-ps-col')).map(c => c.getBoundingClientRect());
    return m.right <= innerWidth && m.left >= 0 && cs[1].top > cs[0].top && cs[2].top > cs[1].top; }));
  ok('без ошибок на странице', errs.length === 0, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close(); process.exit(fail ? 1 : 0);
})();
