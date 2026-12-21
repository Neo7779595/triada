/* probe_fnenvspend — отложенное в конверты не делится совладельцам, а трата из конверта не расход (продакшен 2026-12-13).

   Посчитано на бумаге. Прошлый месяц: оплата клиента 5 000 000, расходы 1 350 000 и 900 000 → прибыль 2 750 000.
   Его распределили сегодня в 11:30 по Ташкенту (06:30 UTC): конверт NUR (копится на счёте «Баланс NUR», фонд благотворительности) 10% = 275 000,
   перевод с карты. Первое распределение отменено (undone) — его 275 000 не в счёт. Мираншах внёс 5 000 000.
   Отложенное покрывает траты, сделанные после распределения (в тот же день — по времени записи): траты ниже —
   сегодня в 12:00 по Ташкенту, в текущем месяце.
   [A] Совладельцам делится 2 750 000 − 275 000 = 2 475 000 → по 1 237 500 (а не по 1 375 000: вместе с
       NUR это было бы 3 025 000 — больше прибыли). Мираншах может взять 5 000 000 + 1 237 500 = 6 237 500.
       В шапке «прибыль к разделу 2 475 000 · за вычетом конвертов 275 000». Прибыль прошлого месяца — 2 750 000.
   [B] Из NUR потратили 100 000 на благотворительность: прибыль текущего месяца 0 (это не расход), прошлого —
       по-прежнему 2 750 000, доли — по 1 237 500; на дашборде «Из конвертов потрачено 100 000»; во вкладке
       «Расходы» строки этой траты нет.
   [C] Из NUR потратили 400 000 — больше отложенного: 275 000 покрыто конвертом, 125 000 — обычный расход.
       Прибыль текущего месяца −125 000; совладельцам 2 750 000 − 125 000 − 275 000 = 2 350 000 → по 1 175 000.
   [D] Ещё конверт «Развитие» на обороте (статья «Развитие») 275 000 в том же распределении, потратили
       150 000 по статье «Развитие» с карты: прибыль текущего месяца 0; совладельцам 2 750 000 − 550 000 =
       2 200 000 → по 1 100 000.
   [E] Выплата совладельцу конвертом — его доля, а не отложенное: строка owner 500 000 Мираншаху (изъятие
       500 000 с month_close_id) базу не уменьшает: по 1 237 500; Мираншах взял 500 000 → может ещё взять
       5 000 000 + 1 237 500 − 500 000 = 5 737 500.
   [F] Убыток: в прошлом месяце оплатили ещё «Видео» 4 000 000 → прибыль −1 250 000; совладельцам
       −1 250 000 − 275 000 = −1 525 000 → «убыток к разделу 1 525 000», по −762 500.
   [G] При фонде благотворительности строка денег называется «без резерва и фондов».
   [H] Два конверта на одном счёте NUR: NUR 275 000 и «Садака» 100 000 (отложено 375 000); с NUR потратили
       300 000 — покрыто 300 000 один раз, а не 275 000 + 100 000: прибыль текущего месяца 0; совладельцам
       2 750 000 − 375 000 = 2 375 000 → по 1 187 500.
   [I] Трата с NUR 100 000 вчера — раньше дня распределения (оно сегодня): конверт ещё пуст, это обычный
       расход. Совладельцам (2 750 000 − 100 000) − 275 000 = 2 375 000 → по 1 187 500.
   [J] Конверт «Развитие» на обороте в архиве: отложено 275 000, до архива потратили 150 000 — совладельцам
       остаток возвращается: 2 750 000 − 275 000 (NUR) − 150 000 = 2 325 000 → по 1 162 500.
   [K] Регулярный платёж «Помощь» 100 000, оплаченный с NUR без отметки плана, — оплачен: осталось 0.
   [L] Конверт привязали к карте, куда приходят оплаты клиента: трата 100 000 с неё — обычный расход, прибыль
       текущего месяца −100 000.
   [M] На счёт фонда NUR записали пожертвование приходом 50 000 — фонд от этого рабочим не становится:
       трата 100 000 с него по-прежнему из конверта. Прибыль текущего месяца 50 000; совладельцам
       2 750 000 + 50 000 − 275 000 = 2 525 000 → по 1 262 500.
   [N] Текущий месяц распределили досрочно. Трата из NUR 100 000, записанная до распределения, вошла в его базу
       расходом и расходом остаётся: 5 000 000 − 2 250 000 − 100 000 = 2 650 000 (распределено с этой же базой —
       иначе распределение меняло бы прибыль своего месяца, и «Пересчитать» ходило бы по кругу).
       [N2] Та же трата, записанная после распределения (база была 2 750 000), — из конверта: прибыль 2 750 000,
       совладельцам 2 750 000 − 275 000 = 2 475 000 → по 1 237 500, без двойного вычета. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1400, height: 950 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1400);

  const U = await page.evaluate(async () => {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    window.__me = { id: 'u1', role: 'agency_owner', agency_id: 'AG', agencyModules: { finance: true } };
    window.tMe = () => window.__me; window.ME = window.__me;
    const today = finToday(), m0 = today.slice(0, 8) + '01', d = today, y = finPlus(today, -1);
    const pm = _fn2AddMon(m0, -1), d9 = pm.slice(0, 8) + '10';   // прошлый месяц и день в нём
    const closedAt = new Date().toISOString(), closeT = d + 'T06:30:00Z';   // распределено сегодня в 11:30 по Ташкенту
    PROJECTS.length = 0; PROJECTS.push({ id: 'MP', name: 'MATRAS PREMIER', status: 'active', mrr: 15000000 });
    const accounts = [
      { id: 'cash', name: 'Наличные', kind: 'cash', opening_balance: 0 },
      { id: 'card', name: 'Операционная карта', kind: 'card', opening_balance: 0 },
      { id: 'res', name: 'Резерв', kind: 'card', is_reserve: true, purpose: 'reserve', opening_balance: 0 },
      { id: 'nur', name: 'Баланс NUR', kind: 'card', purpose: 'charity', opening_balance: 0 }];
    const nur = { id: 'eN', name: 'NUR', kind: 'account', pct: 10, account_id: 'nur', category: 'NUR', sort: 0, created_at: pm + 'T00:00:00Z' };
    const dev = { id: 'eD', name: 'Развитие', kind: 'keep', pct: 10, category: 'Развитие', sort: 1, created_at: pm + 'T00:00:00Z' };
    const own = { id: 'eA', name: 'Мираншах', kind: 'owner', fixed: 500000, owner_id: 'ab', sort: 2, created_at: pm + 'T00:00:00Z' };
    const month = (id, rows, undone, per) => ({ id, period: per || pm, income: 5000000, expense: 2250000, rest: 2750000, closed_at: closeT, undone_at: undone ? closedAt : null,
      distributed: { v: 2, base: 2750000, rows, given: rows.reduce((s, r) => s + r.amount, 0), active: 2750000 - rows.reduce((s, r) => s + r.amount, 0) } });
    const rN = { env: 'eN', kind: 'account', name: 'NUR', amount: 275000 }, rD = { env: 'eD', kind: 'keep', name: 'Развитие', amount: 275000 },
      rA = { env: 'eA', kind: 'owner', name: 'Мираншах', amount: 500000 };
    const base = () => [
      { id: '1', op_date: d9, kind: 'income', amount: 5000000, account_id: 'card', project_id: 'MP', created_at: d9 + 'T06:00:00Z' },
      { id: '2', op_date: d9, kind: 'expense', amount: 1350000, account_id: 'card', category: 'Софт и подписки', created_at: d + 'T06:01:00Z' },
      { id: '3', op_date: d9, kind: 'expense', amount: 900000, account_id: 'card', category: 'Софт и подписки', created_at: d + 'T06:02:00Z' },
      { id: '4', op_date: d, kind: 'transfer', amount: 275000, account_id: 'card', account_to: 'nur', month_close_id: 'm2', created_at: d + 'T06:03:00Z' },
      { id: '4x', op_date: d, kind: 'transfer', amount: 275000, account_id: 'cash', account_to: 'nur', month_close_id: 'm1', voided_at: closedAt, created_at: d + 'T06:00:30Z' },
      { id: '5', op_date: d, kind: 'owner_in', amount: 5000000, account_id: 'cash', owner_id: 'ab', created_at: d + 'T06:04:00Z' }];
    const set = (ops, envs, months) => {
      window.FINX = { ready: true, accounts, ops }; window.FINE = envs; window.FINM = months;
      window.FINO = [{ id: 'ab', name: 'Мираншах Нур-Ислам', share_pct: 50, sort: 0 }, { id: 'nu', name: 'Нур-Ислам Мираншах', share_pct: 50, sort: 1 }];
      window.FINP = []; window.FINS = {}; window.FINEH = null; window.FINFX = []; window._FN2CUR = 'uzs'; window._FINOFF = 0;
      window.FINANCE = { ready: true, projects: [], services: [], tariffs: [], snapshots: [] };
    };
    const owners = () => { const h = document.createElement('div'); h.innerHTML = finOwnersBlock(); document.body.appendChild(h);
      const c = Array.from(h.querySelectorAll('.fnx-ow')).map(x => ({ due: ((x.querySelectorAll('.fnx-ow-g b')[1] || {}).textContent || '').replace(/\s+/g, ' ').trim(),
        val: ((x.querySelector('.fnx-ow-s b') || {}).textContent || '').replace(/\s+/g, ' ').trim() }));
      const head = ((h.querySelector('.fnx-pl-s') || {}).textContent || '').replace(/\s+/g, ' ').trim(); h.remove(); return { c, head }; };
    const tab = async (t, off) => { window._FN2TAB = t; window._FINOFF = off || 0; renderFinance(); await sleep(40); window._FINOFF = 0;
      return ((document.querySelector('#content-ag #fn2-panel') || {}).textContent || '').replace(/\s+/g, ' '); };
    const prof = async off => { await tab('dash', off); const k = Array.from(document.querySelectorAll('#fn2-panel .fn2-k'))
      .filter(x => ((x.querySelector('.fn2-lb') || {}).textContent || '').trim() === 'Чистая прибыль')[0];
      return k ? (k.querySelector('.fn2-big') || {}).textContent.replace(/\s+/g, ' ').trim() : null; };   // число плитки, без соседних подписей
    const num = (txt, label) => { const m = txt.match(new RegExp(label + '\\s*([−-]?[\\d ]+)')); return m ? m[1].trim() : null; };
    const out = {};
    const months = [month('m2', [rN]), month('m1', [rN], true)];
    // [A]
    set(base(), [nur], months); out.A = owners();
    out.Aprofit = await prof(-1); const dashA = await tab('dash'); out.Amoney = /без резерва и фондов/.test(dashA);
    // [B]
    set(base().concat([{ id: 'b1', op_date: d, kind: 'expense', amount: 100000, account_id: 'nur', category: 'Помощь', created_at: d + 'T07:00:00Z' }]), [nur], months);
    out.B = owners(); const dashB = await tab('dash');
    out.Bprofit = await prof(0); out.Bprev = await prof(-1); out.Bnote = (dashB.match(/Из конвертов потрачено [\d ]+/) || [''])[0].trim();
    const outB = await tab('out'); out.Bcat = /Помощь/.test(outB);
    // [C]
    set(base().concat([{ id: 'c1', op_date: d, kind: 'expense', amount: 400000, account_id: 'nur', category: 'Помощь', created_at: d + 'T07:00:00Z' }]), [nur], months);
    out.C = owners(); out.Cprofit = await prof(0);
    // [D]
    set(base().concat([{ id: 'd1', op_date: d, kind: 'expense', amount: 150000, account_id: 'card', category: 'Развитие', created_at: d + 'T07:00:00Z' }]),
      [nur, dev], [month('m2', [rN, rD]), month('m1', [rN], true)]);
    out.D = owners(); out.Dprofit = await prof(0);
    // [E]
    set(base().concat([{ id: 'e1', op_date: d, kind: 'owner_out', amount: 500000, account_id: 'card', owner_id: 'ab', month_close_id: 'm2', created_at: d + 'T06:05:00Z' }]),
      [nur, own], [month('m2', [rN, rA]), month('m1', [rN], true)]);
    out.E = owners();
    // [F]
    set(base().concat([{ id: 'f1', op_date: d9, kind: 'expense', amount: 4000000, account_id: 'card', category: 'Подрядчики', created_at: d + 'T07:00:00Z' }]), [nur], months);
    out.F = owners();
    // [H]
    const sad = { id: 'eS', name: 'Садака', kind: 'account', pct: 0, fixed: 100000, account_id: 'nur', category: 'Садака', sort: 3, created_at: m0 + 'T00:00:00Z' };
    set(base().concat([{ id: 'h1', op_date: d, kind: 'expense', amount: 300000, account_id: 'nur', category: 'Помощь', created_at: d + 'T07:00:00Z' }]),
      [nur, sad], [month('m2', [rN, { env: 'eS', kind: 'account', name: 'Садака', amount: 100000 }]), month('m1', [rN], true)]);
    out.H = owners(); out.Hprofit = await prof(0);
    // [I]
    set(base().concat([{ id: 'i1', op_date: y, kind: 'expense', amount: 100000, account_id: 'nur', category: 'Помощь', created_at: y + 'T07:00:00Z' }]), [nur], months);
    out.I = owners();
    // [J]
    set(base().concat([{ id: 'j1', op_date: d, kind: 'expense', amount: 150000, account_id: 'card', category: 'Развитие', created_at: d + 'T07:00:00Z' }]),
      [nur, Object.assign({}, dev, { archived_at: closedAt })], [month('m2', [rN, rD]), month('m1', [rN], true)]);
    out.J = owners();
    // [K]
    set(base().concat([{ id: 'k1', op_date: d, kind: 'expense', amount: 100000, account_id: 'nur', category: 'Помощь', created_at: d + 'T07:00:00Z' }]), [nur], months);
    const pk = { id: 'pK', title: 'Помощь', flow: 'out', amount: 100000, every: 'month', day_of_month: 1, category: 'Помощь', starts_on: m0 };
    out.K = fn2Plans([pk], window.FINX.ops, { from: m0, to: _fn2MonEnd(m0) }, today).map(i => i.title + ':' + i.left).join(',');
    // [L]
    set(base().concat([{ id: 'l1', op_date: d, kind: 'expense', amount: 100000, account_id: 'card', category: 'Софт и подписки', created_at: d + 'T07:00:00Z' }]),
      [Object.assign({}, nur, { account_id: 'card' })], months);
    out.Lprofit = await prof(0);
    // [M]
    set(base().concat([{ id: 'n1', op_date: d, kind: 'income', amount: 50000, account_id: 'nur', created_at: d + 'T06:30:00Z' },
      { id: 'n2', op_date: d, kind: 'expense', amount: 100000, account_id: 'nur', category: 'Помощь', created_at: d + 'T07:00:00Z' }]), [nur], months);
    out.M = owners(); out.Mprofit = await prof(0);
    // [N] текущий месяц распределён досрочно, трата из NUR в нём же
    set([{ id: 'q1', op_date: d, kind: 'income', amount: 5000000, account_id: 'card', project_id: 'MP', created_at: d + 'T06:00:00Z' },
      { id: 'q2', op_date: d, kind: 'expense', amount: 2250000, account_id: 'card', category: 'Софт и подписки', created_at: d + 'T06:01:00Z' },
      { id: 'q3', op_date: d, kind: 'transfer', amount: 265000, account_id: 'card', account_to: 'nur', month_close_id: 'mq', created_at: d + 'T06:03:00Z' },
      { id: 'q4', op_date: d, kind: 'expense', amount: 100000, account_id: 'nur', category: 'Помощь', created_at: d + 'T06:10:00Z' }], [nur],
      [month('mq', [{ env: 'eN', kind: 'account', name: 'NUR', amount: 265000 }], false, m0)]);
    out.Nprofit = await prof(0);
    set([{ id: 'q1', op_date: d, kind: 'income', amount: 5000000, account_id: 'card', project_id: 'MP', created_at: d + 'T06:00:00Z' },
      { id: 'q2', op_date: d, kind: 'expense', amount: 2250000, account_id: 'card', category: 'Софт и подписки', created_at: d + 'T06:01:00Z' },
      { id: 'q3', op_date: d, kind: 'transfer', amount: 275000, account_id: 'card', account_to: 'nur', month_close_id: 'mq', created_at: d + 'T06:03:00Z' },
      { id: 'q4', op_date: d, kind: 'expense', amount: 100000, account_id: 'nur', category: 'Помощь', created_at: d + 'T07:00:00Z' }], [nur],
      [month('mq', [rN], false, m0)]);
    out.N2profit = await prof(0); out.N2 = owners();
    return out;
  });

  const n = s => String(s || '').replace(/[^\d−-]/g, '').replace('−', '-');
  ok('[A] совладельцам делится прибыль за вычетом конверта: по 1 237 500, а не по 1 375 000', n(U.A.c[0] && U.A.c[0].due) === '1237500', U.A);
  ok('[A] и у второго — 1 237 500; Мираншах может взять 5 000 000 + 1 237 500 = 6 237 500',
    n(U.A.c[1] && U.A.c[1].due) === '1237500' && n(U.A.c[0] && U.A.c[0].val) === '6237500', U.A);
  ok('[A] в шапке — «прибыль к разделу 2 475 000 · за вычетом конвертов 275 000»', /прибыль к разделу 2 475 000 · за вычетом конвертов 275 000/.test(U.A.head), U.A.head);
  ok('[A] чистая прибыль прошлого месяца на дашборде — 2 750 000 (распределение её не меняет)', n(U.Aprofit) === '2750000', U.Aprofit);
  ok('[G] строка денег называется «без резерва и фондов»', U.Amoney === true);
  ok('[B] трата 100 000 из NUR — не расход: прибыль текущего месяца 0, прошлого — по-прежнему 2 750 000', n(U.Bprofit) === '0' && n(U.Bprev) === '2750000', [U.Bprofit, U.Bprev]);
  ok('[B] доли не уменьшились — по 1 237 500', n(U.B.c[0] && U.B.c[0].due) === '1237500' && n(U.B.c[1] && U.B.c[1].due) === '1237500', U.B);
  ok('[B] на дашборде сказано «Из конвертов потрачено 100 000»', U.Bnote === 'Из конвертов потрачено 100 000', U.Bnote);
  ok('[B] во вкладке «Расходы» этой траты нет: строки «Помощь» нет', U.Bcat === false, U.Bcat);
  ok('[C] перерасход конверта — обычный расход: прибыль текущего месяца −125 000, доли по 1 175 000',
    n(U.Cprofit) === '-125000' && n(U.C.c[0] && U.C.c[0].due) === '1175000', [U.Cprofit, U.C]);
  ok('[D] конверт на обороте: трата его статьи — не расход (прибыль текущего месяца 0), совладельцам по 1 100 000',
    n(U.Dprofit) === '0' && n(U.D.c[0] && U.D.c[0].due) === '1100000' && /за вычетом конвертов 550 000/.test(U.D.head), [U.Dprofit, U.D]);
  ok('[E] выплата совладельцу конвертом базу не уменьшает: доля 1 237 500, может ещё взять 5 737 500',
    n(U.E.c[0] && U.E.c[0].due) === '1237500' && n(U.E.c[0] && U.E.c[0].val) === '5737500', U.E);
  ok('[F] убыток с минусом словами: «убыток к разделу 1 525 000», по −762 500',
    /убыток к разделу 1 525 000/.test(U.F.head) && n(U.F.c[0] && U.F.c[0].due) === '-762500', U.F);
  ok('[H] два конверта на одном счёте покрывают трату один раз: прибыль текущего месяца 0, совладельцам по 1 187 500',
    n(U.Hprofit) === '0' && n(U.H.c[0] && U.H.c[0].due) === '1187500', [U.Hprofit, U.H]);
  ok('[I] трата раньше дня распределения — обычный расход: совладельцам по 1 187 500', n(U.I.c[0] && U.I.c[0].due) === '1187500', U.I);
  ok('[J] конверт на обороте в архиве: неистраченный остаток снова делится — по 1 162 500', n(U.J.c[0] && U.J.c[0].due) === '1162500', U.J);
  ok('[K] регулярный платёж, оплаченный из конверта, — оплачен: осталось 0', U.K === 'Помощь:0', U.K);
  ok('[L] конверт на карте, куда приходят оплаты, не прячет обычные расходы: прибыль текущего месяца −100 000', n(U.Lprofit) === '-100000', U.Lprofit);
  ok('[M] приход на счёт фонда не делает его рабочим: трата из NUR — из конверта, прибыль текущего месяца 50 000, по 1 262 500',
    n(U.Mprofit) === '50000' && n(U.M.c[0] && U.M.c[0].due) === '1262500', [U.Mprofit, U.M]);
  ok('[N] трата из NUR до досрочного распределения — расход, вошедший в его базу: прибыль 2 650 000', n(U.Nprofit) === '2650000', U.Nprofit);
  ok('[N2] та же трата после распределения — из конверта: прибыль 2 750 000, совладельцам по 1 237 500 (без двойного вычета)',
    n(U.N2profit) === '2750000' && n(U.N2.c[0] && U.N2.c[0].due) === '1237500', [U.N2profit, U.N2]);
  ok('без ошибок на странице', errs.length === 0, errs);
  console.log(`\nИТОГО ${pass} ok · ${fail} fail`);
  await b.close(); process.exit(fail ? 1 : 0);
})();
