/* probe_finlog — журнал операций: окно на весь экран, прокручивается только список.

   Посчитано на бумаге. Экран 1400×900, в журнале 60 операций (больше, чем помещается). Окно журнала —
   во всю высоту экрана за вычетом полей 18 + 18 = 864 px (макет, docs/design/finance-redesign.md, раздел 4);
   подложка сама не прокручивается; прокручивается
   список операций. После прокрутки списка на 600 px фильтры (счёт, вид, поиск) остаются наверху окна, а
   «+ Операция» — в шапке окна (новый вид, раздел 4), в пределах экрана. Открыли из журнала «+ Операция» — по макету тоже лист
   во весь экран (864 px); закрыли — оверлей сброшен. Поиск: набираем «Ста» по букве — поле не теряет
   фокус, курсор в конце (3). Смена фильтра — список с начала (прокрутка 0).
   Телефон 390×844: окно — нижняя шторка высотой 844 − 32 = 812, нижний край 844; подложка не прокручивается,
   прокручивается список, после прокрутки фильтры у верха списка. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1400, height: 900 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1400);

  const U = await page.evaluate(async () => {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    window.__me = { id: 'u1', role: 'agency_owner', agency_id: 'AG', agencyModules: { finance: true } };
    window.tMe = () => window.__me; window.ME = window.__me;
    const ops = []; for (let i = 0; i < 60; i++) ops.push({ id: 'o' + i, op_date: '2026-12-' + String(1 + (i % 28)).padStart(2, '0'),
      kind: i % 2 ? 'income' : 'expense', amount: 100000 + i, account_id: 'card', category: 'Статья ' + i, created_at: '2026-12-13T00:00:' + String(i % 60).padStart(2, '0') + 'Z' });
    window.FINX = { ready: true, accounts: [{ id: 'card', name: 'Карта', kind: 'card', opening_balance: 0 }], ops };
    finLogOpen(); await sleep(400);
    const ov = document.getElementById('ov-fin'), m = ov.querySelector('.modal'), body = ov.querySelector('.modal-b'); let body2;
    const out = { h: Math.round(m.getBoundingClientRect().height), ovScroll: ov.scrollHeight > ov.clientHeight + 1,
      inner: body.scrollHeight > body.clientHeight + 1 };
    body.scrollTop = 600; await sleep(50);
    const lf = ov.querySelector('.fnx-lf').getBoundingClientRect(), br = body.getBoundingClientRect();
    const add = Array.from(ov.querySelectorAll('.fnv-mh-a button')).find(x => /Операция/.test(x.textContent)).getBoundingClientRect();   // новый вид: кнопки окна — в шапке
    out.after = { scrolled: body.scrollTop > 0, filtersTop: Math.round(lf.top - br.top), addBottom: Math.round(add.bottom), listTop: Math.round(br.top) };   // кнопка — в шапке, выше списка
    const qi = document.getElementById('fnx-lf-q'); qi.focus();
    for (const ch of 'Ста') { const f = document.getElementById('fnx-lf-q'); f.value = (f.value || '') + ch; f.setSelectionRange(f.value.length, f.value.length); f.dispatchEvent(new Event('input', { bubbles: true })); }
    const qn = document.getElementById('fnx-lf-q');
    out.search = { focus: document.activeElement === qn, val: qn.value, caret: qn.selectionStart };
    body2 = ov.querySelector('.modal-b'); body2.scrollTop = 400; finLogSet('grp', 'in'); await sleep(30);
    out.reset = ov.querySelector('.modal-b').scrollTop;
    finLogSet('grp', ''); finLogSet('q', '');
    finOpOpen(); await sleep(300);
    const m2 = ov.querySelector('.modal');
    out.op = { full: ov.classList.contains('fnx-ovfull'), h: Math.round(m2.getBoundingClientRect().height) };
    finClose(); await sleep(50);
    out.closed = ov.classList.contains('fnx-ovfull');
    return out;
  });
  ok('журнал — во всю высоту экрана: 900 − 36 = 864 px', Math.abs(U.h - 864) <= 1, U.h);
  ok('подложка не прокручивается, прокручивается список операций', U.ovScroll === false && U.inner === true, U);
  ok('после прокрутки списка фильтры наверху окна, «+ Операция» — в шапке в пределах экрана',
    U.after.scrolled && Math.abs(U.after.filtersTop) <= 1 && U.after.addBottom <= U.after.listTop, U.after);
  ok('«+ Операция» из журнала — тоже лист во весь экран (864 px); после закрытия оверлей сброшен',
    Math.abs(U.op.h - 864) <= 1 && U.closed === false, U);
  ok('поиск: набрали «Ста» — поле не теряет фокус, курсор в конце (3)', U.search.focus && U.search.val === 'Ста' && U.search.caret === 3, U.search);
  ok('смена фильтра — список с начала', U.reset === 0, U.reset);

  await page.setViewportSize({ width: 390, height: 844 });
  const M = await page.evaluate(async () => {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    finLogOpen(); await sleep(400);
    const ov = document.getElementById('ov-fin'), m = ov.querySelector('.modal'), body = ov.querySelector('.modal-b'), r = m.getBoundingClientRect();
    const out = { h: Math.round(r.height), bottom: Math.round(r.bottom), ovScroll: ov.scrollHeight > ov.clientHeight + 1, inner: body.scrollHeight > body.clientHeight + 1 };
    body.scrollTop = 500; await sleep(50);
    out.filtersTop = Math.round(ov.querySelector('.fnx-lf').getBoundingClientRect().top - body.getBoundingClientRect().top);
    finClose(); return out;
  });
  ok('телефон 390×844: шторка 812 px до низа экрана (844), прокручивается только список, фильтры у верха',
    Math.abs(M.h - 812) <= 1 && Math.abs(M.bottom - 844) <= 1 && !M.ovScroll && M.inner && Math.abs(M.filtersTop) <= 1, M);
  ok('без ошибок на странице', errs.length === 0, errs);
  await b.close();
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
