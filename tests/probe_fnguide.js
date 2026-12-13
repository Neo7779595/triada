/* probe_fnguide — блок «что сделать по порядку» на дашборде финансов, когда месяц уже весь сделан.

   Посчитано на бумаге. Текущий месяц: оплата клиента 5 000 000, расход 1 000 000 (планов нет — должников
   нет), P&L проектов посмотрен, месяц распределён сегодня. Все пять шагов сделаны → вместо большого блока
   одна строка «<Месяц>: все пять шагов сделаны» с кнопкой «показать шаги», самих шагов не видно; нажали —
   пять шагов на месте. Подпись пятого шага — «Распределено <ДД.ММ>», а не «После окончания месяца».
   Не распределено (4 из 5) — блок целиком, как раньше. Дата — по местному времени (раннер — Asia/Tashkent):
   закрыто вчера в 20:30 UTC = сегодня 01:30 по Ташкенту → «Распределено <сегодня>». «Скрыть шаги» снова
   сворачивает в строку. Раскрыли текущий месяц — прошлый месяц, тоже сделанный 5 из 5, остаётся одной строкой. */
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
    const today = finToday(), d1 = today.slice(0, 8) + '01';
    PROJECTS.length = 0; window._FINOFF = 0; window._FN2TAB = 'dash'; window._FN2CUR = 'uzs';
    window.FINP = []; window.FINS = {}; window.FINO = []; window.FINE = []; window.FINEH = null; window.FINFX = [];
    window.FINANCE = { ready: true, projects: [], services: [], tariffs: [], snapshots: [] };
    window.FINX = { ready: true, accounts: [{ id: 'card', name: 'Карта', kind: 'card', opening_balance: 0 }], ops: [
      { id: '1', op_date: d1, kind: 'income', amount: 5000000, account_id: 'card', category: 'Абонплата' },
      { id: '2', op_date: d1, kind: 'expense', amount: 1000000, account_id: 'card', category: 'Софт и подписки' }] };
    try { localStorage.setItem(_fn2PlKey(_finMonth()), '1'); } catch (_) {}
    window.FINM = [{ id: 'm1', period: d1, closed_at: finPlus(today, -1) + 'T20:30:00Z', undone_at: null, distributed: { v: 2, base: 4000000, given: 0, active: 4000000, rows: [] } }];
    const r = document.getElementById('content-ag'), out = {};
    renderFinance();
    const g = r.querySelector('.fn2-guide');
    out.done = { cls: !!g && g.classList.contains('done'), txt: g ? g.textContent.replace(/\s+/g, ' ').trim() : '',
      steps: r.querySelectorAll('.fn2-guide .fn2-st').length, want: _fn2Cap(_finMonth().label) + ': все пять шагов сделаны' };
    const btn = g && Array.from(g.querySelectorAll('button')).find(x => /показать шаги/.test(x.textContent));
    if (btn) btn.click(); await sleep(30);
    const st = Array.from(r.querySelectorAll('.fn2-guide .fn2-st'));
    out.open = { n: st.length, s5: st[4] ? st[4].textContent.replace(/\s+/g, ' ') : '', want5: 'Распределено ' + today.slice(8, 10) + '.' + today.slice(5, 7) };
    // прошлый месяц тоже сделан 5 из 5 — раскрытие текущего его не раскрывает
    const pd1 = finPlus(d1, -1).slice(0, 8) + '01';
    window.FINX.ops.push({ id: '3', op_date: pd1, kind: 'income', amount: 1000, account_id: 'card', category: 'Абонплата' },
      { id: '4', op_date: pd1, kind: 'expense', amount: 500, account_id: 'card', category: 'Софт и подписки' });
    window.FINM.push({ id: 'm0', period: pd1, closed_at: pd1 + 'T10:00:00Z', undone_at: null, distributed: { v: 2, base: 500, given: 0, active: 500, rows: [] } });
    window._FINOFF = -1; try { localStorage.setItem(_fn2PlKey(_finMonth()), '1'); } catch (_) {}
    renderFinance();
    out.prev = { done: !!r.querySelector('.fn2-guide.done'), steps: r.querySelectorAll('.fn2-guide .fn2-st').length };
    window._FINOFF = 0; renderFinance();
    const hide = Array.from(r.querySelectorAll('.fn2-guide button')).find(x => /скрыть шаги/.test(x.textContent));
    if (hide) hide.click(); await sleep(30);
    out.hidden = { done: !!r.querySelector('.fn2-guide.done'), steps: r.querySelectorAll('.fn2-guide .fn2-st').length };
    window.FINM = window.FINM.filter(m => m.id !== 'm1'); renderFinance();
    const g2 = r.querySelector('.fn2-guide');
    out.notDone = { cls: !!g2 && g2.classList.contains('done'), steps: r.querySelectorAll('.fn2-guide .fn2-st').length, prog: (g2 && g2.querySelector('.fn2-prog') || {}).textContent || '' };
    return out;
  });
  ok('все пять шагов сделаны — одна строка «<Месяц>: все пять шагов сделаны», шагов не видно',
    U.done.cls && U.done.txt.indexOf(U.done.want) >= 0 && U.done.steps === 0, U.done);
  ok('«показать шаги» — пять шагов на месте; у пятого «Распределено <ДД.ММ>»', U.open.n === 5 && U.open.s5.indexOf(U.open.want5) >= 0 && !/После окончания месяца/.test(U.open.s5), U.open);
  ok('раскрыли текущий месяц — прошлый, тоже сделанный, остаётся одной строкой', U.prev.done && U.prev.steps === 0, U.prev);
  ok('«скрыть шаги» снова сворачивает в одну строку', U.hidden.done && U.hidden.steps === 0, U.hidden);
  ok('не распределено (4 из 5) — блок целиком, как раньше', !U.notDone.cls && U.notDone.steps === 5 && /4 из 5/.test(U.notDone.prog), U.notDone);
  ok('без ошибок на странице', errs.length === 0, errs);
  await b.close();
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
