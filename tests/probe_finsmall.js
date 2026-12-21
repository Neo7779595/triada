/* probe_finsmall — мелочи финансов, из-за которых люди переспрашивали (аудит 2026-12-13).

   Посчитано на бумаге.
   [7]  В списке платежей видно, кому: два регулярных «Разработка» — «Разработка · Claude» и «Разработка · Vercel»,
        «Видео · Оператор Умар».
   [8]  План «Видео» 4 000 000 на проект MATRAS ещё не оплачен: в «Чей расход» — «проекты · регулярный», а не «агентство».
        Разовый «Монтаж» той же статьи без проекта, но в следующем месяце, этот месяц не меняет.
   [9]  Счета загружаются по sort, а при одинаковом sort — по дате заведения: запрос упорядочен order('sort'), order('created_at').
   [10] Набор по клавише: «1500,50» → на экране «1 500,50», сумма 1 501; «1.5» → «1,5», 2; «5,000» → «5 000», 5 000.
        Сумма, вставленная в поле (событие ввода, как у человека): «1 350 000,00» из выписки банка → 1 350 000
        (а не 135 000 000), «1500,50» → 1 501, «5,000,000» → 5 000 000, «1.5» → 2; расход, вставленный как
        «1 350 000,00», записывается суммой 1 350 000. Разбор значения без поля: «5.000.000» → 5 000 000,
        «1.234.567,89» → 1 234 568, «1e3» и «abc» → 0.
   [11] Набрали сумму 5 000 000, комментарий «за декабрь», проект MATRAS и сменили «Пришло» на «Ушло»: сумма,
        комментарий и проект на месте. Расход сотруднику Акустику (кому = Акустик, сотрудник m7) переключили на
        «Возврат клиенту» и обратно — и имя, и сотрудник на месте (иначе зарплата ушла бы без сотрудника); на
        «Платёж по займу» имя в «Кому должны» не переносится, а вернулись к расходу — снова Акустик и m7.
        Расход с «Наличных» переключили на перевод: «Откуда» — Наличные, «Куда» — другой счёт, не они же.
   [12] Распределение в 02:30 по Ташкенту (21:30 UTC накануне) показано сегодняшним числом: 2026-12-13T21:30:00Z → «14.12.2026». */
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
    const d = finToday(), m0 = d.slice(0, 8) + '01';
    PROJECTS.length = 0; PROJECTS.push({ id: 'MP', name: 'MATRAS PREMIER', status: 'active', mrr: 15000000 });
    const accounts = [{ id: 'card', name: 'Операционная карта', kind: 'card', opening_balance: 0 }, { id: 'cash', name: 'Наличные', kind: 'cash', opening_balance: 0 }];
    window.FINX = { ready: true, accounts, ops: [] }; window.FINE = []; window.FINM = []; window.FINO = []; window.FINS = {};
    window.FINEH = null; window.FINFX = []; window._FN2CUR = 'uzs'; window._FINOFF = 0;
    window.FINANCE = { ready: true, projects: [], services: [], tariffs: [], snapshots: [] };
    window.FINP = [
      { id: 'c', title: 'Разработка', flow: 'out', amount: 1350000, every: 'month', day_of_month: 28, category: 'Софт и подписки', counterparty: 'Claude', project_id: 'MP', starts_on: m0 },
      { id: 'v', title: 'Разработка', flow: 'out', amount: 900000, every: 'month', day_of_month: 28, category: 'Софт и подписки', counterparty: 'Vercel', project_id: 'MP', starts_on: m0 },
      { id: 'w', title: 'Видео', flow: 'out', amount: 4000000, every: 'month', day_of_month: 28, category: 'Подрядчики', counterparty: 'Оператор Умар', project_id: 'MP', starts_on: m0 },
      { id: 'o', title: 'Монтаж', flow: 'out', amount: 1000000, every: 'once', due_date: _fn2AddMon(m0, 1).slice(0, 8) + '10', category: 'Подрядчики' }];
    const out = {};
    window._FN2TAB = 'out'; renderFinance(); await sleep(40);
    const panel = document.querySelector('#content-ag #fn2-panel');
    // новый вид (docs/design/finance-redesign.md 3.4): платежи — .fnv-pay, «чей расход» — метка и «регулярный» во второй колонке
    out.pays = Array.from(panel.querySelectorAll('.fnv-pay .fnv-pay-t')).map(x => x.textContent.trim());
    out.who = Array.from(panel.querySelectorAll('.fnv-out tbody tr[data-k]')).map(tr => tr.querySelector('.fnv-pn').textContent.trim() + ':' + Array.from(tr.children[1].querySelectorAll('.fnv-c2 > *')).map(e => e.textContent.trim()).join(' · '));
    // [9]
    const calls = []; const SBo = window.SB.from;
    window.SB.from = t => { const q = {}; const rec = [];
      ['select', 'eq', 'limit', 'range', 'in', 'gte', 'lt'].forEach(k => { q[k] = () => q; });
      q.order = (c) => { rec.push(c); return q; };
      q.then = (res, rej) => Promise.resolve({ data: [], error: null }).then(res, rej);
      if (t === 'fin_accounts') calls.push(rec); return q; };
    const SBr = window.SB.rpc; window.SB.rpc = () => Promise.resolve({ data: null, error: null });
    try { await window.tLoadFin(); } catch (e) { out.loadErr = String(e); }
    window.SB.from = SBo; window.SB.rpc = SBr;
    out.order = calls[0] || null;
    // [10] — как человек: вставили в поле, сработал его oninput
    const pasteAmt = v => { const e = document.getElementById('fnx-o-am'); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); return _finAmt('fnx-o-am'); };
    /* набор по клавише: каждый символ — в конец поля и событие ввода, как при печати */
    const typeAmt = v => { const e = document.getElementById('fnx-o-am'); e.value = ''; for (const ch of v) { e.value += ch; e.dispatchEvent(new Event('input', { bubbles: true })); }
      return { shown: e.value, amt: _finAmt('fnx-o-am') }; };
    window.FINX = { ready: true, accounts, ops: [] };
    let saved = null; window.tFinSaveOp = async row => { saved = row; }; window._finReload = () => Promise.resolve();
    finOpOpen('expense'); await sleep(80);
    out.typed = ['1 350 000,00', '1500,50', '5,000,000', '1.5'].map(pasteAmt);
    out.keys = ['1500,50', '1.5', '5,000'].map(typeAmt);
    pasteAmt('1 350 000,00'); finOpSave(); await sleep(40); out.saved = saved && saved.amount; finClose(); await sleep(30);
    out.parse = typeof _finParseAmt === 'function' ? ['5.000.000', '1.234.567,89', '1e3', 'abc'].map(_finParseAmt) : null;
    // [11]
    finOpOpen('income'); await sleep(80);
    document.getElementById('fnx-o-am').value = '5 000 000'; document.getElementById('fnx-o-nt').value = 'за декабрь'; _finFill('fnx-o-pj', 'MP');
    finOpGrp('out'); await sleep(40);
    out.kept = { am: _finV('fnx-o-am'), nt: _finV('fnx-o-nt'), pj: _finV('fnx-o-pj'), kind: FIN_OP.kind };
    const cp = document.getElementById('fnx-o-cp'), mid = document.getElementById('fnx-o-cp-mid');
    if (cp) cp.value = 'Акустик'; if (mid) mid.value = 'm7';
    finOpKind('refund_out'); await sleep(30); finOpKind('expense'); await sleep(30);
    out.payee = { cp: _finV('fnx-o-cp'), mid: _finV('fnx-o-cp-mid'), had: !!(cp && mid) };
    finOpKind('loan_repay'); await sleep(30); out.loanCp = _finV('fnx-o-cp');
    document.getElementById('fnx-o-cp').value = 'Банк'; finOpGrp('in'); finOpKind('owner_in'); await sleep(30);
    out.ownCp = document.getElementById('fnx-o-cp') ? _finV('fnx-o-cp') : null; finOpGrp('out'); finOpKind('expense'); await sleep(30);
    finOpKind('expense'); await sleep(30); out.payee2 = { cp: _finV('fnx-o-cp'), mid: _finV('fnx-o-cp-mid') };
    _finFill('fnx-o-ac', 'cash'); finOpGrp('mv'); await sleep(30); out.tr = { from: _finV('fnx-o-ac'), to: _finV('fnx-o-a2') };
    finClose();
    // [12]
    out.day = typeof _finDayDot === 'function' ? _finDayDot('2026-12-13T21:30:00Z') : String('2026-12-13T21:30:00Z').slice(0, 10).split('-').reverse().join('.');   // старый код брал дату по UTC
    return out;
  });

  ok('[7] две «Разработки» различимы: «Разработка · Claude» и «Разработка · Vercel»',
    U.pays.includes('Разработка · Claude') && U.pays.includes('Разработка · Vercel') && U.pays.includes('Видео · Оператор Умар'), U.pays);
  ok('[8] неоплаченный план на проект — «Подрядчики: на проекты · регулярный»', U.who.includes('Подрядчики:на проекты · регулярный'), U.who);
  ok('[9] счета — по sort, а при равном sort — по дате заведения', JSON.stringify(U.order) === '["sort","created_at"]', [U.order, U.loadErr]);
  ok('[10] вставка в поле: «1 350 000,00» → 1 350 000 (не 135 000 000), «1500,50» → 1 501, «5,000,000» → 5 000 000, «1.5» → 2',
    JSON.stringify(U.typed) === '[1350000,1501,5000000,2]', U.typed);
  ok('[10] набор по клавише: «1500,50» → «1 500,50» = 1 501, «1.5» → «1,5» = 2, «5,000» → «5 000» = 5 000',
    JSON.stringify(U.keys) === JSON.stringify([{ shown: '1 500,50', amt: 1501 }, { shown: '1,5', amt: 2 }, { shown: '5 000', amt: 5000 }]), U.keys);
  ok('[10] расход, вставленный как «1 350 000,00», записан суммой 1 350 000', U.saved === 1350000, U.saved);
  ok('[10] разбор значения: «5.000.000» → 5 000 000, «1.234.567,89» → 1 234 568, «1e3» и «abc» — не суммы',
    JSON.stringify(U.parse) === '[5000000,1234568,0,0]', U.parse);
  ok('[11] после смены «Пришло» на «Ушло» сумма, комментарий и проект на месте',
    U.kept.kind === 'expense' && U.kept.am === '5 000 000' && U.kept.nt === 'за декабрь' && U.kept.pj === 'MP', U.kept);
  ok('[11] кому и сотрудник переживают смену вида: «Акустик», m7', U.payee.had && U.payee.cp === 'Акустик' && U.payee.mid === 'm7', U.payee);
  ok('[11] в «Кому должны» займа имя расхода не переносится, а вернулись к расходу — снова Акустик и m7',
    U.loanCp === '' && U.payee2.cp === 'Акустик' && U.payee2.mid === 'm7', [U.loanCp, U.payee2]);
  ok('[11] кредитор займа «Банк» не переносится во вклад собственника', U.ownCp === null || U.ownCp === '', U.ownCp);
  ok('[11] перевод после расхода с Наличных: «Откуда» — Наличные, «Куда» — другой счёт', U.tr.from === 'cash' && U.tr.to && U.tr.to !== 'cash', U.tr);
  ok('[12] распределение в 02:30 по Ташкенту — «14.12.2026», а не вчерашним числом по UTC', U.day === '14.12.2026', U.day);
  ok('без ошибок на странице', errs.length === 0, errs);
  console.log(`\nИТОГО ${pass} ok · ${fail} fail`);
  await b.close(); process.exit(fail ? 1 : 0);
})();
