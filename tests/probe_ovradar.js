/* probe_ovradar — радар дедлайнов в «Сводке» у большого агентства не тормозит и выглядит как прежде.

   Радар — окошко с прокруткой, в нём все просроченные, сегодняшние и недельные
   сроки: у большого агентства тысячи строк, а видно десяток. Строки за краем
   окошка не верстаются (content-visibility:auto): 2,9 с → 0,4 с при процессоре ×4.
   Что здесь ломается:
   — строки снова рисуются все (сдерживание сняли или перебили);
   — сдерживание меняет вид: что-то обрезалось, строки и их части стоят не там,
     прокрутка окошка показывает не то. Сравниваем с той же страницей, где
     сдерживание выключено с самого начала.
   Подменён только клиент Supabase — как в probe_dlchunks.js. */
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


(async () => {
  const b = await chromium.launch();
  const errs = [];
  /* Одна и та же страница дважды: как есть и со сдерживанием, выключенным с
     самого начала. Выключать на лету нельзя: смена стиля у сотен строк сама
     даёт промежуточные кадры. */
  const open = async (cvOff) => {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });   // без движения: кадры не на полпути анимации
    await ctx.route(u => !/^http:\/\/127\.0\.0\.1[:/]/.test(String(u)), r => r.abort());
    if (cvOff) await ctx.addInitScript(() => document.addEventListener('DOMContentLoaded', () => {
      const st = document.createElement('style'); st.textContent = '.rd-row{content-visibility:visible!important}'; document.head.appendChild(st); }));
    const page = await ctx.newPage();
    page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
    await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1200);
    await page.evaluate(setup);
    await page.evaluate(() => window.tLoadAll('agency_owner'));
    await page.evaluate(() => agNav('overview'));
    await page.waitForTimeout(1000);
    /* Радар ниже первого экрана: прокручиваем к нему страницу, иначе все
       строки за экраном и сравнивать нечего — у пропущенных строк высота
       берётся из оценки, а не из содержимого. */
    await page.evaluate(() => document.querySelector('#content-ag .rd-scroll').scrollIntoView({ block: 'center', behavior: 'instant' }));
    await page.waitForTimeout(300);
    return { ctx, page };
  };
  /* Кадр сравниваем разметкой, а не снимком: headless рисует программно и
     длинный слой без сдерживания не успевает дорисовать к снимку — это
     различие отрисовщика, а не вида. Для каждой строки в окошке — её место
     в окошке, места и размеры всех её частей и текст. */
  const geo = async (page, pos) => {
    const out = [];
    for (const st of pos) {
      out.push(await page.evaluate(async st => {
        const sc = document.querySelector('#content-ag .rd-scroll'); sc.scrollTop = st;
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        const box = sc.getBoundingClientRect(), R = e => { const r = e.getBoundingClientRect(); return [Math.round(r.left - box.left), Math.round(r.top - box.top), Math.round(r.width), Math.round(r.height)]; };
        const rows = [...sc.querySelectorAll('.rd-row')].filter(r => { const q = r.getBoundingClientRect(); return q.bottom > box.top && q.top < box.bottom; });
        return { first: rows[0] && rows[0].querySelector('.rd-stage').textContent, last: rows.length && rows[rows.length - 1].querySelector('.rd-stage').textContent,
          rows: rows.map(r => { const o = r.getBoundingClientRect(), Q = e => { const q = e.getBoundingClientRect(); return [q.left - o.left, q.top - o.top, q.width, q.height]; };
            return { at: R(r), text: r.textContent.replace(/\s+/g, ' ').trim(), parts: [...r.querySelectorAll('*')].map(Q) }; }) };
      }, st));
    }
    return out;
  };
  const X = await open(false);

  console.log('[A] строки за краем окошка не верстаются');
  const A = await X.page.evaluate(() => {
    const rows = document.querySelectorAll('#content-ag .rd-row');
    return { n: rows.length, cv: rows.length ? getComputedStyle(rows[0]).contentVisibility : null };
  });
  /* На бумаге: просрочено 200 + сегодня 30 + неделя 100 = 330 (будущие и выполненные в радар не идут). */
  ok('в радаре 330 строк: 200 просроченных, 30 сегодня, 100 на неделе', A.n === 330, A.n);
  /* Что нарисовано, а что пропущено, — по самим строкам (checkVisibility с
     contentVisibilityAuto говорит, отрисовано ли содержимое). Окошко ≈ 9 строк. */
  const vis = (st) => X.page.evaluate(async st => {
    const sc = document.querySelector('#content-ag .rd-scroll'); sc.scrollTop = st;
    /* Видимость пересчитывается при отрисовке кадра — даём пройти нескольким. */
    for (let k = 0; k < 4; k++) await new Promise(r => requestAnimationFrame(() => setTimeout(r, 50)));
    const rows = sc.querySelectorAll('.rd-row'), v = i => rows[i].querySelector('.rd-stage').checkVisibility({ contentVisibilityAuto: true });
    return [v(0), v(5), v(300), v(329)];
  }, st);
  const V0 = await vis(0), V1 = await vis(1e7);
  ok('окошко сверху: 1-я и 6-я строки нарисованы, 301-я и 330-я — нет', JSON.stringify(V0) === '[true,true,false,false]', V0);
  ok('окошко в конце: нарисована 330-я, 1-я и 6-я — нет', V1[3] === true && V1[0] === false && V1[1] === false, V1);
  await X.page.evaluate(() => { document.querySelector('#content-ag .rd-scroll').scrollTop = 0; });

  console.log('\n[B] вид не изменился: кадр радара тот же, что без сдерживания');
  /* Позиции прокрутки: начало, ~120-я строка (64,4 + 8 ≈ 72 px на строку), конец. */
  const pos = [0, 72 * 120, 1e7];
  const g1 = await geo(X.page, pos);
  const Y = await open(true);
  const g2 = await geo(Y.page, pos);
  /* Строка изнутри та же: те же части на тех же местах внутри строки и тех же
     размеров (±1 px — округление координат). */
  const same = (x, y) => x.text === y.text && x.at[2] === y.at[2] && x.at[3] === y.at[3] && x.parts.length === y.parts.length
    && x.parts.every((p, j) => p.every((v, t) => Math.abs(v - y.parts[j][t]) <= 1));
  const byText = g => { const m = {}; g.rows.forEach(r => { m[r.text] = r; }); return m; };
  ['сверху', 'на 120-й строке', 'в конце'].forEach((k, i) => {
    const b2 = byText(g2[i]), common = g1[i].rows.filter(r => b2[r.text]);
    ok('окошко ' + k + ' (' + g1[i].first + ' … ' + g1[i].last + '): строки изнутри те же, что без сдерживания',
      g1[i].rows.length > 5 && common.length >= 5 && common.every(r => same(r, b2[r.text])), { on: [g1[i].first, g1[i].last], off: [g2[i].first, g2[i].last], common: common.length });
  });
  /* Сверху и в конце окошко показывает те же строки на тех же местах (±1 px —
     округление координат до целого). */
  [0, 2].forEach(i => {
    const A1 = g1[i].rows, A2 = g2[i].rows;
    ok('окошко ' + (i ? 'в конце' : 'сверху') + ': те же строки на тех же местах',
      A1.length === A2.length && A1.every((r, j) => r.text === A2[j].text && r.at.every((v, t) => Math.abs(v - A2[j].at[t]) <= 1)),
      { on: A1.map(r => r.at), off: A2.map(r => r.at) });
  });
  /* Конец списка — последняя недельная задача: 200 + 30 + 100 подряд, номера 0…329. */
  ok('в конце окошка — последняя строка радара, «Задача 329»', g1[2].last === 'Задача 329', g1[2].last);
  await X.ctx.close(); await Y.ctx.close();

  ok('ошибок страницы нет', errs.length === 0, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
