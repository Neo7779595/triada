/* probe_finownload — «кто из совладельцев» приходит из отдельных таблиц и только тому, кому совладельцы видны
   (миграция 20261213060000_fin_owner_privacy, 2026-12-13).

   База отдаёт операции без owner_id и распределение со строкой «Совладельцам» 500 000 (split) вместо строки
   Мираншаха. Тому, кому совладельцы видны, она же отдаёт fin_op_owner (вклад o9 — Мираншах) и fin_month_owner
   (строка Мираншаха 500 000); остальным — пусто.
   [A] Видит совладельцев: у вклада o9 owner_id = Мираншах; у изъятия o8 «Кто» — «Нур-Ислам» (совладелец не
       выбран); в распределении — NUR 275 000 и строка конверта совладельца eA 500 000 (как её пишет кабинет —
       без имени) на своём месте по порядку конвертов, строки «Совладельцам» нет; карточка Мираншаха: «Внёс 5 000 000».
   [B] Не видит: owner_id пуст; в распределении NUR 275 000 и «Совладельцам» 500 000; во вкладке
       «Распределение» — строка «Совладельцам», имени «Мираншах» на экране нет.
   [C] До миграции таблиц нет (ошибка «таблицы нет») — загрузка не падает, операции и распределение — как пришли.
   [D] Любая другая ошибка базы на этих таблицах — не молчим: финансы не загружены (ready: false), а не «не разнесено». */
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
    const d = finToday(), pm = _fn2AddMon(d.slice(0, 8) + '01', -1);
    const T = {
      fin_accounts: [{ id: 'card', name: 'Карта', kind: 'card', opening_balance: 0, sort: 0 }, { id: 'nur', name: 'Баланс NUR', kind: 'card', purpose: 'charity', opening_balance: 0, sort: 1 }],
      fin_ops: [{ id: 'o9', op_date: d, kind: 'owner_in', amount: 5000000, account_id: 'card', owner_id: null },
        { id: 'o8', op_date: d, kind: 'owner_out', amount: 100, account_id: 'card', owner_id: null, counterparty: null },
        { id: 'o1', op_date: pm.slice(0, 8) + '10', kind: 'income', amount: 5000000, account_id: 'card' }],
      fin_plans: [], fin_owners: [], fin_settings: [], fin_envelopes: [{ id: 'eN', name: 'NUR', kind: 'account', pct: 10, account_id: 'nur', sort: 0 }, { id: 'eA', name: 'Мираншах', kind: 'owner', pct: 10, owner_id: 'ab', sort: 1 }],
      fin_fx_rates: [],
      fin_months: [{ id: 'm1', period: pm, rest: 2750000, closed_at: new Date().toISOString(), undone_at: null,
        distributed: { v: 2, base: 2750000, rows: [{ env: 'eN', kind: 'account', name: 'NUR', amount: 275000 }, { env: '__own', kind: 'owner', name: 'Совладельцам', amount: 500000, split: true }], given: 775000, active: 1975000 } }],
      fin_op_owner: [], fin_month_owner: [] };
    let missing = false, broken = false;
    window.SB.from = t => { const q = {}; let a = 0, z = Infinity;
      ['select', 'eq', 'order', 'in', 'gte', 'lt', 'is', 'limit'].forEach(k => { q[k] = () => q; });
      q.range = (x, y) => { a = x; z = y; return q; };
      q.then = (res, rej) => Promise.resolve(missing && /_owner$/.test(t) ? { data: null, error: { code: 'PGRST205', message: 'table not found' } }
        : broken && /_owner$/.test(t) ? { data: null, error: { code: '500', message: 'connection reset' } }
        : { data: JSON.parse(JSON.stringify(T[t] || [])).slice(a, z === Infinity ? undefined : z + 1), error: null }).then(res, rej);
      return q; };
    window.SB.rpc = () => Promise.resolve({ data: null, error: null });
    const load = async () => { await window.tLoadFin(); return { op: (window.FINX.ops.filter(o => o.id === 'o9')[0] || {}).owner_id || null,
      rows: ((window.FINM[0] || {}).distributed || {}).rows.map(r => (r.name || r.env) + ':' + r.amount).join(',') }; };
    const out = {};
    // [A]
    window.__me = { id: 'u1', role: 'agency_owner', agency_id: 'AG', agencyModules: { finance: true } }; window.tMe = () => window.__me; window.ME = window.__me;
    T.fin_owners = [{ id: 'ab', name: 'Мираншах', share_pct: 50, sort: 0 }];
    T.fin_op_owner = [{ op_id: 'o9', owner_id: 'ab' }, { op_id: 'o8', owner_id: null, who: 'Нур-Ислам' }];
    T.fin_month_owner = [{ month_id: 'm1', rows: [{ env: 'eA', kind: 'owner', amount: 500000 }] }];
    out.A = await load(); out.Awho = (window.FINX.ops.filter(o => o.id === 'o8')[0] || {}).counterparty || null;
    const h = document.createElement('div'); h.innerHTML = finOwnersBlock(); out.Acard = h.textContent.replace(/\s+/g, ' ');
    // [B]
    window.__me = { id: 'u2', role: 'member', agency_id: 'AG', permissions: { finance: { view: true } }, agencyModules: { finance: true } };
    T.fin_owners = []; T.fin_op_owner = []; T.fin_month_owner = [];
    T.fin_envelopes = T.fin_envelopes.filter(e => e.kind !== 'owner');   // конверты совладельцев база ему не отдаёт (RLS)
    out.B = await load();
    document.getElementById('app-ag').classList.add('on');
    window._FN2TAB = 'dist'; window._FINOFF = -1; window._FN2CUR = 'uzs'; window.FINANCE = { ready: true, projects: [], services: [], tariffs: [], snapshots: [] };
    renderFinance(); await sleep(40); window._FINOFF = 0;
    out.Btab = ((document.querySelector('#content-ag #fn2-panel') || {}).textContent || '').replace(/\s+/g, ' ');
    // [C]
    missing = true; out.C = await load(); out.Cready = window.FINX.ready;
    missing = false; broken = true; await window.tLoadFin(); out.Dready = window.FINX.ready; broken = false;
    return out;
  });

  ok('[A] видит совладельцев: у вклада owner_id — Мираншах', U.A.op === 'ab', U.A);
  ok('[A] в распределении NUR 275 000 и конверт совладельца 500 000 на своём месте, «Совладельцам» нет', U.A.rows === 'NUR:275000,eA:500000', U.A.rows);
  ok('[A] у изъятия без выбранного совладельца «Кто» — «Нур-Ислам»', U.Awho === 'Нур-Ислам', U.Awho);
  ok('[A] карточка Мираншаха: «Внёс 5 000 000»', /Мираншах.*Внёс\s*5 000 000/.test(U.Acard), U.Acard.slice(0, 200));
  ok('[B] не видит: owner_id пуст, в распределении «Совладельцам» 500 000', U.B.op === null && U.B.rows === 'NUR:275000,Совладельцам:500000', U.B);
  ok('[B] во вкладке «Распределение» — «Совладельцам», имени совладельца нет', /Совладельцам/.test(U.Btab) && !/Мираншах/.test(U.Btab), U.Btab.slice(0, 300));
  ok('[C] таблиц ещё нет — загрузка не падает, данные как пришли', U.Cready === true && U.C.op === null && /Совладельцам:500000/.test(U.C.rows), U.C);
  ok('[D] другая ошибка базы — финансы не загружены, а не молча «не разнесено»', U.Dready === false, U.Dready);
  ok('без ошибок на странице', errs.length === 0, errs);
  console.log(`\nИТОГО ${pass} ok · ${fail} fail`);
  await b.close(); process.exit(fail ? 1 : 0);
})();
