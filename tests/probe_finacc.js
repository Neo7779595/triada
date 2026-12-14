/* probe_finacc — первый шаг финансов: заведение счетов и переход дальше без перезагрузки страницы.

   Посчитано на бумаге.
   Открыт раздел «Финансы» (как в кабинете: подсвечен пункт меню, никакой отдельной переменной раздела),
   счетов нет → мастер «Начнём с того, где лежат деньги». Человек заводит счёт «Наличные» с остатком
   5 000 000 → база отвечает, данные перезагружаются → мастер сам исчезает, открыт дашборд, в «Деньгах»
   5 000 000. В окне счетов «изменить» и «сверить» — заметные кнопки (с рамкой), в шапке — «Готово» (новый вид, раздел 4);
   «Готово» закрывает окно и оставляет на экране дашборд. Перезагрузка после сохранения, когда открыт
   другой раздел, финансы туда не рисует. Загрузка из базы медленная (400 мс): окно счетов после сохранения
   открывается, когда данные пришли, — в нём «Наличные» и «Готово», а не «Счетов пока нет». */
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
    try { delete window.agModule; } catch (_) { window.agModule = undefined; }
    PROJECTS.length = 0; window._FINOFF = 0; window._FN2TAB = 'dash'; window._FN2CUR = 'uzs';
    window.FINP = []; window.FINS = {}; window.FINM = []; window.FINO = []; window.FINE = []; window.FINEH = null; window.FINFX = [];
    window.FINANCE = { ready: true, projects: [], services: [], tariffs: [], snapshots: [] };
    window.FINX = { ready: true, accounts: [], ops: [] };
    // кабинет агентства открыт (как после входа), раздел — по подсвеченному пункту меню
    document.getElementById('app-ag').classList.add('on');
    const onFin = m => document.querySelectorAll('#app-ag .nav-i').forEach(n => n.classList.toggle('on', n.dataset.m === m));
    onFin('finance');
    const r = document.getElementById('content-ag'), out = {};
    renderFinance();
    out.wizard0 = !!r.querySelector('.fn2-wz');
    // база: сохранение и перезагрузка
    let db = [];
    window.tFinSaveAcc = async row => { db.push(Object.assign({ id: 'a' + (db.length + 1), sort: db.length + 1 }, row)); };
    // загрузка из базы — не мгновенная (из Ташкента ~0,4 с)
    window.tLoadFin = async () => { await sleep(400); window.FINX = { ready: true, accounts: db.slice(), ops: [] }; };
    finAccEdit('');
    document.getElementById('fnx-a-nm').value = 'Наличные';
    document.getElementById('fnx-a-ob').value = '5 000 000';
    finAccSave('');
    await sleep(300);
    out.early = !!document.querySelector('.fnx-log');   // окно не открывается раньше, чем пришли данные
    await sleep(500);
    const lg = document.querySelector('.fnx-log');
    out.modal = { open: !!lg, acc: !!lg && /Наличные/.test(lg.textContent), none: !!lg && /Счетов пока нет/.test(lg.textContent),
      done: !!lg && !!Array.from(lg.querySelectorAll('.fnv-mh-a button')).find(x => /Готово/.test(x.textContent)) };   // новый вид: кнопки окна — в шапке
    out.wizard1 = !!r.querySelector('.fn2-wz');
    out.tabs1 = !!r.querySelector('.fn2-tab');
    const money = Array.from(r.querySelectorAll('.fn2-card')).find(c => /Деньги/.test(c.textContent));
    out.money = money ? (money.querySelector('.fn2-big') || {}).textContent : null;
    // окно счетов
    finAccOpen();
    const ov = document.querySelector('.fnx-log') || document;
    const edit = Array.from(ov.querySelectorAll('button')).find(x => /изменить/i.test(x.textContent));
    const cs = edit ? getComputedStyle(edit) : null;
    out.editBtn = cs ? { bw: cs.borderTopWidth, pad: cs.paddingLeft } : null;
    const done = Array.from(ov.querySelectorAll('.fnv-mh-a button')).find(x => /Готово/.test(x.textContent));
    out.done = !!done;   // новый вид (раздел 4): главная кнопка шапки — «+ Новый счёт», «Готово» — рядом, обычная
    // экран спрятан за «финансами»: сначала испортим его, «Готово» должно нарисовать заново
    r.innerHTML = '<p id="stale">старое</p>';
    if (done) done.click();
    await sleep(50);
    out.afterDone = { closed: !document.querySelector('.fnx-log'), dash: !!r.querySelector('.fn2-tab'), stale: !!r.querySelector('#stale') };
    // другой раздел открыт — перезагрузка финансов его не трогает
    onFin('projects'); r.innerHTML = '<p id="proj">проекты</p>';
    _finReload(); await sleep(300);
    out.other = !!r.querySelector('#proj') && !r.querySelector('.fn2');
    onFin('finance');
    return out;
  });
  ok('пустые финансы — мастер «Начнём с того, где лежат деньги»', U.wizard0 === true, U);
  ok('заведён счёт «Наличные» 5 000 000 — мастер сам исчез, открыт дашборд, без перезагрузки страницы', U.wizard1 === false && U.tabs1 === true, U);
  ok('в «Деньгах» — 5 000 000', U.money === '5 000 000', U.money);
  ok('окно счетов после сохранения открывается, когда пришли данные: в нём «Наличные» и «Готово», а не «Счетов пока нет»',
    U.early === false && U.modal.open && U.modal.acc && !U.modal.none && U.modal.done, U.modal);
  ok('в окне счетов «изменить» — заметная кнопка с рамкой', !!U.editBtn && U.editBtn.bw !== '0px' && U.editBtn.pad !== '0px', U.editBtn);
  ok('в шапке окна счетов — «Готово»; закрывает окно и оставляет на экране свежий дашборд',
    U.done && U.afterDone.closed && U.afterDone.dash && !U.afterDone.stale, U);
  ok('открыт другой раздел — перезагрузка финансов его не перерисовывает', U.other === true, U.other);
  ok('без ошибок на странице', errs.length === 0, errs);
  await b.close();
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
