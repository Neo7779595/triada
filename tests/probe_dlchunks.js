/* probe_dlchunks — «Дедлайны» большого агентства открываются сразу, а не через секунды.

   4400 строк рисовались разом: 114 тыс. узлов и 7,8 с зависания при процессоре ×4.
   Теперь группа сразу показывает первые 60 строк, хвост дорисовывается сам, когда
   до него остаётся 1200 px прокрутки, а кнопка «Показать ещё N» — для клавиатуры.
   Короткий хвост (до 20) не откладывается. Строка вне экрана не верстается
   (content-visibility:auto).
   Что здесь ломается:
   — группа снова рисуется целиком (строк больше, чем 60 на группу);
   — число в заголовке группы считает только показанное, а не всю группу;
   — хвост теряет строки, задваивает их или путает порядок по сроку;
   — кнопка уводит фокус в никуда; хвост не грузится при прокрутке или, наоборот,
     грузится весь сразу (на телефоне раздел растёт вместе со списком, а листается
     страница — «прокрутчик» без границы считал всё видимым);
   — перерисовка с другим фильтром оставляет хвост от прежней, а перерисовка
     с теми же фильтрами (правка коллеги в реальном времени) укорачивает список
     и сбивает прокрутку;
   — наблюдатель срабатывает, пока на кнопке фокус, и фокус пропадает.
   Подменён только клиент Supabase: таблицы — записями в памяти, как в probe_bootpar.js. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

/* Задачи по корзинам (на бумаге):
   просрочено 200 (сроки −1…−10 дн), сегодня 30, на неделе 100 (+2…+6 дн),
   будущие 70 (+10…+39 дн), выполнено 299 задач + 1 этап = 300. Всего 700. */
const setup = () => {
  window.toast = () => {}; window.LIVE = false;
  window.tMe = () => ({ id: 'u1', full_name: 'Нур-Ислам', role: 'agency_owner', agency_id: 'AG' });
  window.ME = window.tMe(); window.agIsOwner = () => true;
  const D = n => new Date(Date.now() - n * 86400000).toISOString();
  const day = n => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const tasks = []; let x = 0;
  const add = (n, due, status) => { for (let i = 0; i < n; i++, x++) tasks.push({ id: 't' + x, project_id: 'p1', stage_id: 's1', title: 'Задача ' + x, status, due_date: due(i), due_time: null, assignee_id: 'm1', time_spent: 0, timer_started: null, completed_at: status === 'done' ? D(1 + i % 20) : null, created_at: D(40), difficulty: 1, priority: 1, review_by: null, review_kind: null }); };
  add(200, i => day(-1 - i % 10), 'active');
  add(30, () => day(0), 'active');
  add(100, i => day(2 + i % 5), 'wait');
  add(70, i => day(10 + i % 30), 'active');
  add(299, i => day(-20 - i % 30), 'done');
  const T = {
    projects: [{ id: 'p1', name: 'DeTroyd Smart', status: 'active', agency_id: 'AG', created_at: D(60), closed_at: null, mrr: 0, cost: 0, service: 'SMM', category: 'Ритейл', tariff: 'pro' }],
    profiles: [{ id: 'm1', role: 'member', full_name: 'Мираншах', agency_id: 'AG', created_at: D(90), permissions: {} }],
    stage_templates: [],
    project_stages: [{ id: 's1', project_id: 'p1', name: 'Съёмка', status: 'done', due_date: day(-30), due_time: null, completed_at: D(29) }],
    project_tasks: tasks, stage_history: [], task_history: [], project_members: [{ project_id: 'p1', member_id: 'm1' }],
    project_contracts: [], project_cycles: [], fin_accounts: [], fin_ops: [], fin_plans: [], fin_owners: [], fin_settings: [], fin_months: [], fin_snapshots: [],
    project_services: [], tariffs: [], tariff_templates: [], project_tags: [], tools: [], kb_materials: [], task_approvals: [], time_logs: [], bookings: [], booking_members: [],
  };
  const chain = (t) => {
    let a = 0, b = Infinity, one = false, notNull = null;
    const q = {};
    q.select = () => q;
    ['order', 'eq', 'neq', 'in', 'gt', 'gte', 'lt', 'lte', 'is', 'or', 'filter', 'match', 'contains'].forEach(k => { q[k] = () => q; });
    q.not = (col, op, v) => { if (op === 'is' && v === null) notNull = col; return q; };
    q.range = (x, y) => { a = x; b = y; return q; };
    q.limit = (n) => { b = a + n - 1; return q; };
    q.single = q.maybeSingle = () => { one = true; return q; };
    q.then = (res, rej) => Promise.resolve().then(() => {
      let rows = (T[t] || []).map(r => Object.assign({}, r));
      if (notNull) rows = rows.filter(r => r[notNull] != null);
      rows = rows.slice(a, b === Infinity ? undefined : b + 1);
      return { data: one ? (rows[0] || null) : rows, error: null };
    }).then(res, rej);
    return q;
  };
  window.SB.from = (t) => chain(t);
  window.SB.rpc = () => Promise.resolve({ data: null, error: null });
  PROJECTS.length = 0; TEAM.length = 0;
  document.querySelectorAll('.app').forEach(e => e.classList.remove('on'));
  document.getElementById('app-ag').classList.add('on');
};

/* Состояние раздела: строки и кнопки по группам. */
const state = () => [...document.querySelectorAll('#content-ag .dl-sec')].map(sec => ({
  h: (sec.querySelector('.dl-glbl,.gnm') || {}).textContent,
  ct: (sec.querySelector('.dl-group-h .ct') || {}).textContent || null,
  sub: (sec.querySelector('.gsub') || {}).textContent || null,
  rows: sec.querySelectorAll('.dlx').length,
  more: [...sec.querySelectorAll('.dl-more')].map(b => b.textContent),
}));
const frames = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 80))));

(async () => {
  const b = await chromium.launch();
  const errs = [];
  const open = async (w) => {
    const ctx = await b.newContext({ viewport: { width: w, height: 900 } });
    await ctx.route(u => !/^http:\/\/127\.0\.0\.1[:/]/.test(String(u)), r => r.abort());
    const page = await ctx.newPage();
    page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
    await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1200);
    await page.evaluate(setup);
    await page.evaluate(() => window.tLoadAll('agency_owner'));
    return { ctx, page };
  };
  const S = (page) => page.evaluate(`(${state.toString()})()`);
  const F = (page) => page.evaluate(`(${frames.toString()})()`);

  console.log('[A] открытие: по 60 строк в длинной группе, короткие — целиком');
  const { ctx, page } = await open(1440);
  await page.evaluate(() => { agDlFilter = 'all'; agDlGroup = 'urgency'; agNav('deadlines'); });
  await F(page);
  const A = await S(page);
  ok('группы и полные числа в заголовках: 200 · 30 · 100 · 70 · 300',
    JSON.stringify(A.map(g => g.ct)) === '["200","30","100","70","300"]', A);
  ok('строк сразу: 60 · 30 · 60 · 70 · 60 = 280 (а не все 700)',
    JSON.stringify(A.map(g => g.rows)) === '[60,30,60,70,60]', A.map(g => g.rows));
  ok('кнопки: «Показать ещё 140» у просроченных, «ещё 40» на неделе, «ещё 240» у выполненных; у коротких групп кнопок нет',
    JSON.stringify(A.map(g => g.more)) === '[["Показать ещё 140"],[],["Показать ещё 40"],[],["Показать ещё 240"]]', A.map(g => g.more));
  const nodes = await page.evaluate(() => document.getElementById('content-ag').getElementsByTagName('*').length);
  ok('в разделе меньше 10 000 узлов (700 строк целиком — около 18 000)', nodes < 10000, nodes);
  const cv = await page.evaluate(() => getComputedStyle(document.querySelector('#content-ag .dlx')).contentVisibility);
  ok('строка вне экрана не верстается: content-visibility:auto', cv === 'auto', cv);

  console.log('\n[B] прокрутка подгружает хвост сама, но только когда до него близко');
  await page.waitForTimeout(400);
  const B0 = (await S(page))[0].rows;
  ok('пока до кнопки далеко, хвост просроченных не грузится (60)', B0 === 60, B0);
  await page.evaluate(() => {
    const sc = document.getElementById('dl-scr'), btn = sc.querySelector('.dl-more');
    sc.scrollTop += btn.getBoundingClientRect().top - sc.getBoundingClientRect().top - sc.clientHeight - 1000;   // кнопка в 1000 px под краем
  });
  await F(page); await F(page);
  const B1 = await S(page);
  ok('кнопка в 1000 px под экраном — хвост 140 (≤ 120 + 20) дорисован целиком: 200 строк, кнопки нет',
    B1[0].rows === 200 && B1[0].more.length === 0, B1[0]);
  const order = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('#content-ag .dl-sec')[0].querySelectorAll('.dlx')];
    const ids = rows.map(r => (r.getAttribute('onclick') || '').match(/'task','(t\d+)'/)).map(m => m && m[1]);
    const dates = rows.map(r => r.querySelector('.dlx-d b').textContent);
    return { n: ids.length, uniq: new Set(ids).size, nulls: ids.filter(x => !x).length, firstDate: dates[0], lastDate: dates[dates.length - 1] };
  });
  ok('200 разных задач, без повторов и пропусков', order.n === 200 && order.uniq === 200 && order.nulls === 0, order);
  const exp = await page.evaluate(() => { const f = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.getDate() + ' ' + ['янв','фев','мар','апр','май','июн','июл','авг','сен','окт','ноя','дек'][d.getMonth()]; }; return [f(-10), f(-1)]; });
  ok('порядок по сроку сохранён: сначала −10 дней, в конце −1 день', order.firstDate === exp[0] && order.lastDate === exp[1], { order, exp });

  console.log('\n[C] кнопка с клавиатуры: порция 120, потом остаток, фокус — на первой новой строке');
  const C = await page.evaluate(async () => {
    const sec = document.querySelectorAll('#content-ag .dl-sec')[4], btn = sec.querySelector('.dl-more');
    btn.focus(); btn.click();
    const r1 = { rows: sec.querySelectorAll('.dlx').length, more: [...sec.querySelectorAll('.dl-more')].map(b => b.textContent),
      focusIdx: [...sec.querySelectorAll('.dlx')].indexOf(document.activeElement) };
    sec.querySelector('.dl-more').click();
    const r2 = { rows: sec.querySelectorAll('.dlx').length, more: sec.querySelectorAll('.dl-more').length,
      focusIdx: [...sec.querySelectorAll('.dlx')].indexOf(document.activeElement) };
    return { r1, r2 };
  });
  ok('выполненные: 60 → 180, кнопка «Показать ещё 120»', C.r1.rows === 180 && JSON.stringify(C.r1.more) === '["Показать ещё 120"]', C.r1);
  ok('фокус на 61-й строке (первой из новых)', C.r1.focusIdx === 60, C.r1.focusIdx);
  ok('второе нажатие: остаток 120 целиком — 300 строк, кнопка исчезла, фокус на 181-й', C.r2.rows === 300 && C.r2.more === 0 && C.r2.focusIdx === 180, C.r2);

  console.log('\n[D] перерисовка начинает заново, без хвоста от прежней');
  /* Наверх: перерисовка сохраняет прокрутку, и строки у того места, где стоит
     взгляд, дорисовываются сразу — это правильно, но здесь считаем «с начала». */
  const top = () => page.evaluate(() => { document.getElementById('dl-scr').scrollTop = 0; });
  await top(); await page.evaluate(() => setDlFilter('done')); await F(page);
  const D1 = await S(page);
  ok('фильтр «Выполненные»: одна группа, 60 строк и «Показать ещё 240»', D1.length === 1 && D1[0].rows === 60 && JSON.stringify(D1[0].more) === '["Показать ещё 240"]', D1);
  await top(); await page.evaluate(() => { agDlFilter = 'all'; agDlGroup = 'project'; renderDeadlines(); }); await F(page);
  const D2 = await S(page);
  ok('по проектам: одна группа «700 дедлайнов», 60 строк и «Показать ещё 640»',
    D2.length === 1 && /^700 дедлайнов/.test(D2[0].sub || '') && D2[0].rows === 60 && JSON.stringify(D2[0].more) === '["Показать ещё 640"]', D2);
  await top(); await page.evaluate(() => { agDlGroup = 'urgency'; renderDeadlines(); }); await F(page);
  const D3 = await S(page);
  ok('обратно по срочности — снова 60 · 30 · 60 · 70 · 60', JSON.stringify(D3.map(g => g.rows)) === '[60,30,60,70,60]', D3.map(g => g.rows));

  console.log('\n[F] перерисовка без смены фильтров (правка коллеги) — список и место не теряются');
  const F1 = await page.evaluate(async (frSrc) => {
    const fr = (0, eval)('(' + frSrc + ')');
    const sc = document.getElementById('dl-scr'), secs = () => document.querySelectorAll('#content-ag .dl-sec');
    secs()[4].querySelector('.dl-more').click();                       // выполненные: 60 → 180
    const row = secs()[4].querySelectorAll('.dlx')[100];
    sc.scrollTop += row.getBoundingClientRect().top - sc.getBoundingClientRect().top;   // 151-я строка — у верхнего края
    await fr();
    const id = r => (r.getAttribute('onclick') || '').match(/'task','(t\d+)'/)[1];
    const before = { id: id(row), top: Math.round(row.getBoundingClientRect().top - sc.getBoundingClientRect().top) };
    renderDeadlines(); await fr();
    const row2 = secs()[4].querySelectorAll('.dlx')[100];
    const after = { rows: secs()[4].querySelectorAll('.dlx').length, more: [...secs()[4].querySelectorAll('.dl-more')].map(b => b.textContent),
      id: row2 && id(row2), top: row2 && Math.round(row2.getBoundingClientRect().top - document.getElementById('dl-scr').getBoundingClientRect().top), overdue: secs()[0].querySelectorAll('.dlx').length };
    return { before, after };
  }, frames.toString());
  /* Просроченных 60: фильтр в [D] сменился, и с ним — начало с начала. */
  ok('выполненных по-прежнему 180 и «Показать ещё 120», просроченные — как были (60)',
    F1.after.rows === 180 && JSON.stringify(F1.after.more) === '["Показать ещё 120"]' && F1.after.overdue === 60, F1);
  /* Пиксель в пиксель не выйдет: строки за экраном до первого показа стоят по
     оценке высоты (122 px против настоящих 121), и за 150 строк набегает
     немного. Без порций список укоротился бы до 60 строк — на 120 строк вверх. */
  ok('у верхнего края та же задача, сдвиг меньше полстроки (61 px)', F1.after.id === F1.before.id && Math.abs(F1.after.top - F1.before.top) < 61, F1);
  const F2 = await page.evaluate(async (frSrc) => {
    const fr = (0, eval)('(' + frSrc + ')');
    agNav('team'); await fr(); agNav('deadlines'); await fr();
    return [...document.querySelectorAll('#content-ag .dl-sec')].map(s => s.querySelectorAll('.dlx').length);
  }, frames.toString());
  ok('новый вход в раздел начинает с начала: 60 · 30 · 60 · 70 · 60', JSON.stringify(F2) === '[60,30,60,70,60]', F2);
  const F3 = await page.evaluate(() => {
    const sec = document.querySelectorAll('#content-ag .dl-sec')[2], btn = sec.querySelector('.dl-more');
    btn.focus(); dlmMore(btn, false);                                    // как будто сработал наблюдатель
    return { rows: sec.querySelectorAll('.dlx').length, focusIdx: [...sec.querySelectorAll('.dlx')].indexOf(document.activeElement) };
  });
  ok('наблюдатель сработал, пока на кнопке фокус: «ещё 40» целиком (100 строк), фокус на 61-й строке', F3.rows === 100 && F3.focusIdx === 60, F3);
  await ctx.close();

  console.log('\n[E] телефон: листается страница, а не раздел');
  const M = await open(390);
  await M.page.evaluate(() => { agDlFilter = 'all'; agDlGroup = 'urgency'; agNav('deadlines'); });
  await F(M.page); await M.page.waitForTimeout(400);
  const E0 = await S(M.page);
  ok('390 px: сразу те же 60 · 30 · 60 · 70 · 60 — хвосты не грузятся все разом', JSON.stringify(E0.map(g => g.rows)) === '[60,30,60,70,60]', E0.map(g => g.rows));
  await M.page.evaluate(() => { const btn = document.querySelector('#content-ag .dl-more'); window.scrollBy({ top: btn.getBoundingClientRect().top - innerHeight - 1000, behavior: 'instant' }); });   // у страницы плавная прокрутка — здесь она не нужна
  await F(M.page); await F(M.page);
  const E1 = await S(M.page);
  ok('390 px: страница докручена до 1000 px над кнопкой — просроченные дорисованы до 200', E1[0].rows === 200, E1[0]);
  /* плавность: стили не должны искать окна по всей странице (body:has) — иначе каждая смена текста заново оформляет сотни элементов; окна отмечает код, метками hs-… на body */
  const HS = await M.page.evaluate(async () => { const f = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0))), h = k => document.body.classList.contains(k);
    const bad = [...document.styleSheets].flatMap(s => { const w = L => [...L].flatMap(r => r.cssRules && r.cssRules.length ? [r.selectorText || '', ...w(r.cssRules)] : [r.selectorText || '']); try { return w(s.cssRules); } catch (e) { return []; } }).filter(x => /(^|[\s,(])(html|body)(:not\([^)]*\))*:has\(/.test(x));
    const a = h('hs-ov'), e = document.createElement('div'); e.className = 'ov on'; e.style.display = 'none'; document.body.append(e); await f(); const on = h('hs-ov'); e.classList.remove('on'); await f(); const off = h('hs-ov'); e.remove();
    const t = document.getElementById('toast'); t.classList.add('on'); await f(); const t1 = h('hs-toast'); t.classList.remove('on'); await f(); return { bad: bad.slice(0, 5), a, on, off, t1, t0: h('hs-toast') }; });
  ok('стили не ищут окна по всей странице; метки открытых окон ставятся и снимаются сами', !HS.bad.length && !HS.a && HS.on && !HS.off && HS.t1 && !HS.t0, HS);
  await M.ctx.close();

  ok('ошибок страницы нет', errs.length === 0, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
