/* Общий обход для описи действий модуля «Финансы» (probe_finactions.js и _finactions.js).

   Что считается действием: каждый вызов глобальной функции из обработчика на элементе
   (onclick, onchange, oninput, onkeydown, onblur, onsubmit) и каждое поле ввода со своим id.
   Подпись действия — имя функции и, если первый аргумент — короткая строка-константа
   (вкладка, вид операции, id поля), то и он: fn2Tab(in), finOpOpen(expense), _ddSelPick(fnx-lf-ac).

   Как обходим: стенд с данными, пять вкладок за текущий и за прошлый месяц, распределённый
   месяц, мастер первого запуска. На каждом экране нажимаем всё, что открывает окно, но
   ничего не сохраняет, и записываем действия окна; внутри окна — ещё один уровень.
   Запись в базу на стенде всё равно невозможна: все window.tFin… заменены пустышками. */

const DENY = /(Save|SaveClose|Go|GoNow|Del|Delete|Archive|Undo$|Done|Quick$|Set$|Pick$|Toggle$|Reset|Sync|Add$|Remove|Close$|selToggle|finClose|Render$)/;
const SKIP_NAMES = ['if', 'return', 'function', 'event', 'this', 'Number', 'String', 'parseInt', 'parseFloat',
  'Math', 'document', 'setTimeout', 'clearTimeout', 'encodeURIComponent', 'Boolean', 'Array', 'Object', 'JSON', 'Date'];

/* Стенд: даты — первое число месяца, планы — на первое: всё, что должно было случиться,
   уже случилось при любом сегодняшнем числе, — опись не зависит от дня прогона. */
async function seed(page, variant) {
  await page.evaluate(({ variant }) => {
    window.tLoadFin = async () => {}; window.tLoadFinance = async () => {};
    Object.keys(window).filter(k => /^tFin/.test(k) && typeof window[k] === 'function')
      .forEach(k => { window[k] = async () => ({}); });
    window._finReload = () => Promise.resolve();
    window.__me = { id: 'u1', role: 'agency_owner', agency_id: 'AG', agencyModules: { finance: true } };
    window.tMe = () => window.__me; window.ME = window.__me;
    document.getElementById('app-ag').classList.add('on');
    document.querySelectorAll('#app-ag .nav-i').forEach(n => n.classList.toggle('on', n.dataset.m === 'finance'));
    const d = finToday(), m0 = d.slice(0, 8) + '01', p0 = _fn2AddMon(m0, -1);
    PROJECTS.length = 0;
    PROJECTS.push({ id: 'MP', name: 'MATRAS PREMIER', status: 'active', mrr: 15000000 },
      { id: 'CH', name: 'Chaqqon.agency', status: 'active', mrr: 6000000 },
      { id: 'AP', name: 'APOLO', status: 'active', mrr: 8000000 });
    const accounts = [
      { id: 'cash', name: 'Наличные', kind: 'cash', opening_balance: 0, sort: 1 },
      { id: 'card', name: 'Операционная карта', kind: 'card', opening_balance: 0, sort: 2 },
      { id: 'res', name: 'Резервный счёт', kind: 'card', opening_balance: 0, sort: 3, is_reserve: true },
      { id: 'nur', name: 'Баланс NUR', kind: 'card', opening_balance: 0, sort: 4, purpose: 'charity' }];
    const plans = [
      { id: 'pM', title: 'MATRAS PREMIER', flow: 'in', amount: 15000000, every: 'month', day_of_month: 1, project_id: 'MP', starts_on: p0, category: 'Оплата клиента' },
      { id: 'pC', title: 'Chaqqon.agency', flow: 'in', amount: 6000000, every: 'month', day_of_month: 1, project_id: 'CH', starts_on: p0, category: 'Оплата клиента' },
      { id: 'pK', title: 'Разработка', flow: 'out', amount: 1350000, every: 'month', day_of_month: 1, category: 'Софт и подписки', project_id: 'MP', counterparty: 'Claude', starts_on: p0 },
      { id: 'pV', title: 'Разработка', flow: 'out', amount: 900000, every: 'month', day_of_month: 1, category: 'Софт и подписки', project_id: 'MP', counterparty: 'Vercel', starts_on: p0 },
      { id: 'pU', title: 'Видео', flow: 'out', amount: 4000000, every: 'month', day_of_month: 1, category: 'Подрядчики', project_id: 'MP', counterparty: 'Оператор Умар', starts_on: p0 }];
    const month = (m, pre) => [
      { id: pre + '1', op_date: m, kind: 'income', amount: 5000000, account_id: 'card', project_id: 'MP', plan_id: 'pM', plan_period: m, category: 'Оплата клиента', created_at: m + 'T06:00:00Z' },
      { id: pre + '2', op_date: m, kind: 'income', amount: 6000000, account_id: 'card', project_id: 'CH', plan_id: 'pC', plan_period: m, category: 'Оплата клиента', created_at: m + 'T06:01:00Z' },
      { id: pre + '3', op_date: m, kind: 'income', amount: 4000000, account_id: 'cash', project_id: 'AP', category: 'Оплата клиента', created_at: m + 'T06:02:00Z' },
      { id: pre + '4', op_date: m, kind: 'expense', amount: 1350000, account_id: 'card', project_id: 'MP', plan_id: 'pK', plan_period: m, category: 'Софт и подписки', created_at: m + 'T06:03:00Z' },
      { id: pre + '5', op_date: m, kind: 'expense', amount: 900000, account_id: 'card', project_id: 'MP', plan_id: 'pV', plan_period: m, category: 'Софт и подписки', created_at: m + 'T06:04:00Z' },
      { id: pre + '6', op_date: m, kind: 'owner_in', amount: 5000000, account_id: 'cash', created_at: m + 'T06:05:00Z' },
      { id: pre + '7', op_date: m, kind: 'expense', amount: 2000000, account_id: 'card', category: 'Аренда', voided_at: m + 'T07:00:00Z', void_reason: 'тест', created_at: m + 'T06:06:00Z' },
      { id: pre + '8', op_date: m, kind: 'prepay', amount: 1000000, account_id: 'cash', project_id: 'AP', category: 'Оплата клиента', created_at: m + 'T06:07:00Z' }];
    const ops = variant === 'empty' ? [] : month(m0, 'c').concat(month(p0, 'p'));
    const closedPrev = { id: 'mP', period: p0, income: 16000000, expense: 2250000, rest: 13750000, closed_at: p0 + 'T20:00:00Z', undone_at: null,
      distributed: { v: 2, base: 12750000, rows: [{ env: 'eN', kind: 'account', name: 'NUR', amount: 1275000 }], given: 1275000, active: 11475000 } };
    if (variant === 'closed') ops.push({ id: 'pT', op_date: p0, kind: 'transfer', amount: 1275000, account_id: 'card', account_to: 'nur', month_close_id: 'mP', created_at: p0 + 'T20:00:00Z' });
    window.FINX = { ready: true, accounts: variant === 'empty' ? [] : accounts, ops };
    window.FINP = variant === 'empty' ? [] : plans;
    window.FINO = [{ id: 'o1', name: 'Мираншах Нур-Ислам', share_pct: 50, sort: 1 }, { id: 'o2', name: 'Нур-Ислам Мираншах', share_pct: 50, sort: 2 }];
    window.FINE = [{ id: 'eN', name: 'NUR', kind: 'account', pct: 10, fixed: null, account_id: 'nur', category: 'NUR', sort: 0, created_at: p0 + 'T00:00:00Z' },
      { id: 'eT', name: 'Налоги', kind: 'keep', pct: 5, fixed: null, sort: 1, created_at: p0 + 'T00:00:00Z' }];
    window.FINM = variant === 'closed' ? [closedPrev] : [];
    window.FINS = {}; window.FINEH = null; window.FINFX = []; window._FN2CUR = 'uzs'; window._FINOFF = 0;
    /* Состояние окон — как сразу после загрузки страницы: окно операции помнит последний вид
       (FIN_OP), журнал — фильтры (FIN_LOG). Без сброса опись зависела бы от порядка обхода. */
    FIN_OP = { grp: 'out', kind: 'expense' }; FIN_LOG.acc = ''; FIN_LOG.grp = ''; FIN_LOG.q = ''; FIN_LOG.v = true;
    window.FINANCE = { ready: true, projects: [], services: [], tariffs: [], snapshots: [] };
  }, { variant });
}

/* Действия внутри корня: подписи вызовов и поля со своим id */
async function collect(page, sel) {
  return page.evaluate(({ sel, SKIP }) => {
    const root = document.querySelector(sel); if (!root) return null;
    const out = new Set();
    const attrs = ['onclick', 'onchange', 'oninput', 'onkeydown', 'onblur', 'onsubmit', 'onkeyup', 'onfocus'];
    root.querySelectorAll('*').forEach(el => {
      attrs.forEach(a => {
        const code = el.getAttribute(a); if (!code) return;
        const re = /([A-Za-z_$][\w$]*)\s*\(\s*(?:'([^']{0,60})'|"([^"]{0,60})")?(?:\s*,\s*'([^']{0,60})')?/g; let m;
        while ((m = re.exec(code))) {
          const name = m[1]; if (SKIP.indexOf(name) >= 0) continue;
          const pre = code.slice(Math.max(0, m.index - 1), m.index); if (pre === '.') continue;   // методы объектов
          if (typeof window[name] !== 'function') continue;
          const arg = m[2] != null ? m[2] : m[3], ok = v => v != null && /^[A-Za-z_][\w-]{1,40}$/.test(v);
          out.add(name + (ok(arg) ? '(' + arg + (ok(m[4]) ? ',' + m[4] : '') + ')' : ''));   // второй аргумент-слово: finOwnerOp(o1,owner_out) ≠ (o1,owner_in)
        }
      });
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && el.id && el.type !== 'hidden') out.add('#' + el.id);
      if (el.tagName === 'INPUT' && el.type === 'hidden' && el.id && el.closest('.ddsel')) out.add('#' + el.id);
    });
    return Array.from(out).sort();
  }, { sel, SKIP: SKIP_NAMES });
}

/* Кнопки корня, которые открывают окно и ничего не пишут: их код, чтобы нажать снова */
async function openers(page, sel) {
  return page.evaluate(({ sel, deny, SKIP }) => {
    const root = document.querySelector(sel); if (!root) return [];
    const D = new RegExp(deny), res = [], seen = new Set();
    root.querySelectorAll('[onclick]').forEach(el => {
      const code = el.getAttribute('onclick') || '';
      const m = /([A-Za-z_$][\w$]*)\s*\(\s*(?:'([^']{0,60})'|"([^"]{0,60})")?(?:\s*,\s*'([^']{0,60})')?/.exec(code.replace(/event\.stopPropagation\(\);?/g, ''));
      if (!m || SKIP.indexOf(m[1]) >= 0 || typeof window[m[1]] !== 'function' || D.test(m[1])) return;
      if (/^(fn2Tab|finStepMonth|fn2GuideShow)$/.test(m[1])) return;     // переключают экран, а не открывают окно
      const arg = m[2] != null ? m[2] : m[3], ok = v => v != null && /^[A-Za-z_][\w-]{1,40}$/.test(v);
      const sig = m[1] + (ok(arg) ? '(' + arg + (ok(m[4]) ? ',' + m[4] : '') + ')' : '');   // окна «внести» и «взять» — разные окна
      if (seen.has(sig)) return; seen.add(sig); res.push({ sig, code });
    });
    return res;
  }, { sel, deny: DENY.source, SKIP: SKIP_NAMES });
}

async function run(page, code) {
  await page.evaluate(code => { try { (new Function('event', code)).call(document.body, { stopPropagation() {}, preventDefault() {}, target: null }); } catch (e) { window.__crawlErr = String(e); } }, code);
  await page.waitForTimeout(140);
}
const ovOn = page => page.evaluate(() => { const o = document.getElementById('ov-fin'); return !!o && o.classList.contains('on') && o.innerHTML.length > 0; });

async function showTop(page, variant, off, tab) {
  await seed(page, variant);
  await page.evaluate(({ off, tab }) => { finClose(); window._FINOFF = off; window._FN2TAB = tab; renderFinance(); }, { off, tab });
  await page.waitForTimeout(80);
}

/* Полная опись: { "экран": [подписи], "экран>окно": [...], "экран>окно>окно": [...] } */
async function inventory(page) {
  /* страховка: любая запись в базу со стенда отклоняется, даже если обработчик пропустил подмену tFin… */
  await page.route(/supabase\.co\//, route => /^(POST|PATCH|PUT|DELETE)$/.test(route.request().method()) ? route.abort() : route.continue());
  const screens = [];
  for (const off of [0, -1]) for (const tab of ['dash', 'in', 'pl', 'out', 'dist']) screens.push({ variant: 'full', off, tab, key: (off ? 'прошлый' : 'текущий') + ':' + tab });
  screens.push({ variant: 'closed', off: -1, tab: 'dist', key: 'прошлый:dist:распределён' });
  screens.push({ variant: 'closed', off: -1, tab: 'dash', key: 'прошлый:dash:распределён' });
  screens.push({ variant: 'empty', off: 0, tab: 'dash', key: 'без счетов' });
  const inv = {}, done = new Set();
  /* Вкладки — каждая своя запись. Окно описываем один раз — там, где оно встретилось первым:
     одно и то же окно открывается с любой вкладки, и обходить его тринадцать раз незачем. */
  for (const S of screens) {
    await showTop(page, S.variant, S.off, S.tab);
    inv[S.key] = await collect(page, '#content-ag') || [];
    const lvl1 = await openers(page, '#content-ag');
    for (const o1 of lvl1) {
      const k1 = 'окно ' + o1.sig + (S.variant === 'full' ? '' : ' · ' + S.key);
      if (done.has(k1)) continue; done.add(k1);
      await showTop(page, S.variant, S.off, S.tab);
      await run(page, o1.code);
      if (!(await ovOn(page))) continue;
      inv[k1] = await collect(page, '#ov-fin') || [];
      const lvl2 = await openers(page, '#ov-fin');
      for (const o2 of lvl2) {
        const k2 = k1 + ' > ' + o2.sig;
        if (done.has(k2)) continue; done.add(k2);
        await showTop(page, S.variant, S.off, S.tab);
        await run(page, o1.code);
        if (!(await ovOn(page))) continue;
        const before = await page.evaluate(() => document.getElementById('ov-fin').innerHTML);
        await run(page, o2.code);
        const after = await page.evaluate(() => { const o = document.getElementById('ov-fin'); return o && o.classList.contains('on') ? o.innerHTML : ''; });
        if (!after || after === before) continue;
        inv[k2] = await collect(page, '#ov-fin') || [];
      }
    }
  }
  return inv;
}

module.exports = { inventory, seed };
