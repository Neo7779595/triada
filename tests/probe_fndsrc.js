/* probe_fndsrc — с какого счёта идут деньги при распределении прибыли (случай из продакшена 2026-12-13).

   Посчитано на бумаге. Счета (все с одинаковым порядком, «Наличные» в списке первыми): Наличные 0,
   Операционная карта, РЕЗЕРВНЫЙ СЧЕТ (резерв), Баланс NUR (благотворительность). В декабре на карту пришло
   5 000 000, с карты ушло 1 350 000 и 900 000 → прибыль 2 750 000, на карте 2 750 000, в наличных 0.
   Конверт NUR — 10% на счёт «Баланс NUR» → перевод 275 000.
   В окне распределения источник по умолчанию — оборотный счёт, где больше всего денег: «Операционная карта»
   (в подписи 2 750 000); в выборе только оборотные (Наличные, Операционная карта), без резерва и фонда.
   «Записать» — перевод 275 000 с карты на «Баланс NUR». Выбрали «Наличные» (0) — предупреждение
   «На счёте «Наличные» 0», и записать нельзя. Новый счёт получает следующий порядковый номер (1 при всех 0).
   Сложнее: ещё конверты «Копилка» 10% на оборотный счёт «Копилка» (там 5 000 000 — больше всех), выплата
   совладельцу 20% и «Садака» 5% (отдаётся). «Копилка» — цель конверта, поэтому не источник: источники —
   Наличные и карта, по умолчанию карта. Отмечаем выплату и садаку, переключаемся на наличные и обратно —
   отметки на месте. «Записать» — всё с карты: NUR 275 000 и «Копилка» 275 000 переводами, выплата
   550 000 (20% от 2 750 000), садака 137 500 (5%). */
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
    const z = v => String(v).padStart(2, '0'), n = new Date(), d1 = n.getFullYear() + '-' + z(n.getMonth() + 1) + '-01';
    PROJECTS.length = 0; window._FINOFF = 0; window._FN2TAB = 'dist'; window._FN2CUR = 'uzs';
    window.FINP = []; window.FINS = {}; window.FINM = []; window.FINO = []; window.FINEH = null; window.FINFX = [];
    window.FINANCE = { ready: true, projects: [], services: [], tariffs: [], snapshots: [] };
    window.FINX = { ready: true, accounts: [
      { id: 'cash', name: 'Наличные', kind: 'cash', opening_balance: 0, sort: 0 },
      { id: 'card', name: 'Операционная карта', kind: 'card', opening_balance: 0, sort: 0 },
      { id: 'res', name: 'РЕЗЕРВНЫЙ СЧЕТ', kind: 'card', purpose: 'reserve', is_reserve: true, opening_balance: 0, sort: 0 },
      { id: 'nur', name: 'Баланс NUR', kind: 'card', purpose: 'charity', opening_balance: 0, sort: 0 }], ops: [
      { id: '1', op_date: d1, kind: 'income', amount: 5000000, account_id: 'card', category: 'Абонплата' },
      { id: '2', op_date: d1, kind: 'expense', amount: 1350000, account_id: 'card', category: 'Софт и подписки' },
      { id: '3', op_date: d1, kind: 'expense', amount: 900000, account_id: 'card', category: 'Софт и подписки' }] };
    window.FINE = [{ id: 'e', name: 'NUR', kind: 'account', pct: 10, fixed: null, account_id: 'nur', sort: 0 }];
    window._finReload = () => Promise.resolve();
    const out = {}, saved = { month: null, ops: [] };
    window.tFinSaveMonth = async row => { saved.month = row; return 'm1'; };
    window.tFinSaveOp = async row => { saved.ops.push(row); };
    fn2DistOpen();
    await sleep(50);
    const lbl = (document.getElementById('seldd-fn2-ds-src') || {}).textContent || '';
    out.src = { val: (document.getElementById('fn2-ds-src') || {}).value, lbl: lbl.replace(/\s+/g, ' '),
      opts: Array.from(document.querySelectorAll('#seldd-fn2-ds-src .dd-opt')).map(o => o.dataset.v).join(',') };
    out.line = (window._FN2DIST.lines[0] || {}).amount;
    await fn2DistGo();
    out.saved = saved.ops.map(o => o.kind + ':' + o.amount + ':' + o.account_id + '>' + o.account_to).join(',');
    // источник — наличные
    saved.ops = []; saved.month = null;
    fn2DistOpen(); await sleep(50);
    fn2DistSrc('cash'); await sleep(30);
    const body = (document.getElementById('fn2-dist-b') || {}).textContent || '';
    out.cash = { warn: /На счёте «Наличные» 0/.test(body.replace(/\s+/g, ' ')), src: window._FN2DIST && window._FN2DIST.src };
    await fn2DistGo();
    out.cashSaved = saved.ops.length + (saved.month ? 1 : 0);
    finClose();
    // конверт на оборотный счёт, выплата совладельцу и «отдаётся»
    window.FINX.accounts.push({ id: 'sav', name: 'Копилка', kind: 'card', opening_balance: 5000000, sort: 0 });
    window.FINO = [{ id: 'own1', name: 'Нур-Ислам', share_pct: 100 }];
    window.FINE = [{ id: 'e', name: 'NUR', kind: 'account', pct: 10, fixed: null, account_id: 'nur', sort: 0 },
      { id: 'k', name: 'Копилка', kind: 'account', pct: 10, fixed: null, account_id: 'sav', sort: 1 },
      { id: 'o', name: 'Нур-Ислам', kind: 'owner', pct: 20, fixed: null, owner_id: 'own1', sort: 2 },
      { id: 'g', name: 'Садака', kind: 'give', pct: 5, fixed: null, sort: 3 }];
    saved.ops = []; saved.month = null;
    fn2DistOpen(); await sleep(50);
    out.k = { src: window._FN2DIST.src, srcs: window._FN2DIST.srcs.map(x => x.id).sort().join(',') };
    fn2DistToggle('env:o'); fn2DistToggle('env:g');
    fn2DistSrc('cash'); fn2DistSrc('card');
    out.k.kept = !!(window._FN2DIST.on['env:o'] && window._FN2DIST.on['env:g']);
    await fn2DistGo();
    out.k.saved = saved.ops.map(o => o.kind + ':' + o.amount + ':' + o.account_id + '>' + (o.account_to || '-')).join(',');
    // порядковый номер нового счёта
    let row = null; window.tFinSaveAcc = async r => { row = r; };
    finAccEdit(''); document.getElementById('fnx-a-nm').value = 'Payme';
    finAccSave(''); await sleep(30);
    out.sort = row && row.sort;
    finClose();
    return out;
  });
  ok('источник по умолчанию — оборотный счёт, где больше всего денег: «Операционная карта» (2 750 000)',
    U.src.val === 'card' && /Операционная карта · 2 750 000/.test(U.src.lbl), U.src);
  ok('в выборе только оборотные счета — без резерва и фонда', U.src.opts.split(',').sort().join(',') === 'card,cash', U.src.opts);
  ok('NUR 10% от 2 750 000 = 275 000 — переводом с карты на «Баланс NUR»', U.line === 275000 && U.saved === 'transfer:275000:card>nur', U);
  ok('выбрали «Наличные» (0) — «На счёте «Наличные» 0», записать нельзя', U.cash.warn && U.cash.src === 'cash' && U.cashSaved === 0, U);
  ok('новый счёт получает следующий порядковый номер: 1 при всех 0', U.sort === 1, U.sort);
  ok('счёт, на который копит конверт («Копилка», 5 000 000), — не источник; по умолчанию карта', U.k.src === 'card' && U.k.srcs === 'card,cash', U.k);
  ok('смена источника туда-обратно не снимает отметок у выплаты и садаки', U.k.kept === true, U.k);
  ok('всё — с выбранной карты: NUR и «Копилка» по 275 000 переводами, выплата 550 000, садака 137 500',
    U.k.saved === 'transfer:275000:card>nur,transfer:275000:card>sav,owner_out:550000:card>-,expense:137500:card>-', U.k.saved);
  ok('без ошибок на странице', errs.length === 0, errs);
  await b.close();
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
