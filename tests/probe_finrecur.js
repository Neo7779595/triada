/* probe_finrecur — регулярные платежи бывают раз в месяц, раз в квартал и раз в год, и у них может быть конец.

   Посчитано на бумаге.
   [A] Раз в квартал, первый платёж 31.01.2027, 31-го: в 2027 году — 31.01, 30.04 (в апреле 30 дней), 31.07, 31.10.
       До первого платежа (октябрь–декабрь 2026) — ни одной даты.
   [B] Раз в год, первый платёж 15.03.2026, последний не позже 31.12.2028: с 2026 по 2029 — 15.03.2026, 15.03.2027,
       15.03.2028; в 2029-м платежа нет (договор закончился).
   [C] Раз в месяц, 10-го, последний не позже 10.03.2027: январь–июнь 2027 — 10.01, 10.02, 10.03.
   [D] Форма: «Раз в квартал», первый платёж 31.01.2027, «Последний платёж» 31.12.2027 → записывается
       every=quarter, starts_on=2027-01-31, day_of_month=31, ends_on=2027-12-31, due_date нет.
   [E] Форма: «Каждый месяц», 5-го, последний 05.06.2027 → every=month, day_of_month=5, ends_on=2027-06-05.
   [F] Форма: «Раз в год», первый платёж 15.03.2027, последний 01.01.2027 (раньше первого) — не записывается.
   [G] Список планов: квартальный — «раз в квартал» и «до 31 дек 2027»; закончившийся месячный (последний —
       10.01.2025) — «закончился».
   [H] Вкладка «Приход», проект с договором 5 000 000 в месяц и квартальным платежом 15 000 000, первый — в
       следующем месяце: в этом месяце платежа по плану нет → ждём 0 (а не «≈ 5 000 000» по договору), в строке —
       дата следующего платежа.
   [I] «Что повторится» на следующий месяц: месячный план «Аренда» есть, квартальный, у которого платёж через
       два месяца, — нет. */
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
    const out = {};
    const q = { id: 'q', flow: 'in', title: 'Квартал', amount: 15000000, every: 'quarter', day_of_month: 31, starts_on: '2027-01-31' };
    out.A = finPlanDates(q, '2027-01-01', '2027-12-31').join(',');
    out.A0 = finPlanDates(q, '2026-10-01', '2026-12-31').join(',');
    out.B = finPlanDates({ id: 'y', flow: 'out', title: 'Домен', amount: 100, every: 'year', day_of_month: 15, starts_on: '2026-03-15', ends_on: '2028-12-31' },
      '2026-01-01', '2029-12-31').join(',');
    out.C = finPlanDates({ id: 'm', flow: 'out', title: 'Аренда', amount: 100, every: 'month', day_of_month: 10, ends_on: '2027-03-10' },
      '2027-01-01', '2027-06-30').join(',');

    // форма
    window.FINX = { ready: true, accounts: [{ id: 'card', name: 'Карта', kind: 'card', opening_balance: 0 }], ops: [] };
    window.FINP = []; window._finReload = () => Promise.resolve();
    let saved = null; window.tFinSavePlan = async row => { saved = row; };
    const setD = (id, v) => { const e = document.getElementById(id); if (e) e.value = v; return !!e; };
    finPlanEdit(''); await sleep(80);
    document.getElementById('fnx-p-ti').value = 'Квартал'; document.getElementById('fnx-p-am').value = '15 000 000';
    _finFill('fnx-p-ev', 'quarter'); await sleep(30);
    out.Dfields = setD('fnx-p-st', '2027-01-31') && setD('fnx-p-en', '2027-12-31');
    finPlanSave(''); await sleep(50);
    out.D = saved && { every: saved.every, st: saved.starts_on, day: saved.day_of_month, en: saved.ends_on, due: saved.due_date || null };
    saved = null;
    finPlanEdit(''); await sleep(80);
    document.getElementById('fnx-p-ti').value = 'Аренда'; document.getElementById('fnx-p-am').value = '1 000 000';
    _finFill('fnx-p-dm', '5'); setD('fnx-p-en', '2027-06-05');
    finPlanSave(''); await sleep(50);
    out.E = saved && { every: saved.every, day: saved.day_of_month, en: saved.ends_on };
    saved = null;
    finPlanEdit(''); await sleep(80);
    document.getElementById('fnx-p-ti').value = 'Домен'; document.getElementById('fnx-p-am').value = '100 000';
    _finFill('fnx-p-ev', 'year'); await sleep(30);
    setD('fnx-p-st', '2027-03-15'); setD('fnx-p-en', '2027-01-01');
    finPlanSave(''); await sleep(50);
    out.F = saved;
    finClose();

    // список
    window.FINP = [Object.assign({ ends_on: '2027-12-31' }, q),
      { id: 'old', flow: 'out', title: 'Старая аренда', amount: 100, every: 'month', day_of_month: 10, ends_on: '2025-01-10' }];
    finPlanList(); await sleep(60);
    const rows = Array.from(document.querySelectorAll('.fnx-row')).map(r => r.textContent.replace(/\s+/g, ' '));
    out.Gq = rows.filter(t => t.includes('Квартал'))[0] || '';
    out.Gold = rows.filter(t => t.includes('Старая аренда'))[0] || '';
    finClose();

    // вкладка «Приход»
    const today = finToday(), y = +today.slice(0, 4), m = +today.slice(5, 7);
    const mon = k => { const t = (y * 12 + (m - 1)) + k; return Math.floor(t / 12) + '-' + String(t % 12 + 1).padStart(2, '0'); };
    const n1 = mon(1) + '-05', n2 = mon(2) + '-05';
    out.n1 = n1;
    PROJECTS.length = 0; PROJECTS.push({ id: 'P1', name: 'Клиент Квартал', status: 'active', mrr: 5000000 });
    window.FINP = [{ id: 'pq', flow: 'in', title: 'Клиент Квартал', amount: 15000000, every: 'quarter', day_of_month: 5, starts_on: n1, project_id: 'P1' }];
    window.FINX = { ready: true, accounts: [{ id: 'card', name: 'Карта', kind: 'card', opening_balance: 0 }], ops: [] };
    window.FINE = []; window.FINM = []; window.FINS = {}; window.FINEH = null; window.FINFX = []; window._FN2CUR = 'uzs';
    window.FINANCE = { ready: true, projects: [], services: [], tariffs: [], snapshots: [] };
    document.getElementById('app-ag').classList.add('on');
    document.querySelectorAll('#app-ag .nav-i').forEach(n => n.classList.toggle('on', n.dataset.m === 'finance'));
    window._FINOFF = 0; window._FN2TAB = 'in'; renderFinance(); await sleep(60);
    const head = ((document.querySelector('#content-ag #fn2-panel') || {}).textContent || '').replace(/\s+/g, ' ');
    const w = head.match(/ждём ([\d ]+)/); out.Hwait = w ? w[1].trim() : '';
    out.Hrow = Array.from(document.querySelectorAll('#content-ag #fn2-panel tr')).map(r => r.textContent.replace(/\s+/g, ' '))
      .filter(t => t.includes('Клиент Квартал'))[0] || '';
    out.Hday = _finDay(n1);

    // «Что повторится»
    window.FINP = [{ id: 'ar', flow: 'out', title: 'Аренда', amount: 1000000, every: 'month', day_of_month: 10 },
      { id: 'kv', flow: 'out', title: 'Налог за квартал', amount: 2000000, every: 'quarter', day_of_month: 5, starts_on: n2 }];
    finNextOpen(); await sleep(40);
    out.I = ((window._FINNEXT && window._FINNEXT.rows) || []).map(r => r.title).join(',');
    finClose();
    return out;
  });
  ok('[A] раз в квартал с 31.01.2027: 31.01, 30.04, 31.07, 31.10; до первого платежа — ни одной даты',
    U.A === '2027-01-31,2027-04-30,2027-07-31,2027-10-31' && U.A0 === '', [U.A, U.A0]);
  ok('[B] раз в год с 15.03.2026 до конца 2028: 15.03.2026, 15.03.2027, 15.03.2028 — в 2029-м нет',
    U.B === '2026-03-15,2027-03-15,2028-03-15', U.B);
  ok('[C] каждый месяц 10-го до 10.03.2027: январь, февраль, март', U.C === '2027-01-10,2027-02-10,2027-03-10', U.C);
  ok('[D] форма «Раз в квартал»: первый платёж и последний записываются (quarter, 2027-01-31, 31-го, до 2027-12-31)',
    U.Dfields && U.D && U.D.every === 'quarter' && U.D.st === '2027-01-31' && U.D.day === 31 && U.D.en === '2027-12-31' && U.D.due === null, [U.Dfields, U.D]);
  ok('[E] форма «Каждый месяц» 5-го с последним платежом 05.06.2027', U.E && U.E.every === 'month' && U.E.day === 5 && U.E.en === '2027-06-05', U.E);
  ok('[F] последний платёж раньше первого — не записывается', U.F === null, U.F);
  ok('[G] в списке: «раз в квартал» и «до 31 дек 2027»; закончившийся — «закончился»',
    /раз в квартал/.test(U.Gq) && /до 31 дек 2027/.test(U.Gq) && /закончился/.test(U.Gold), [U.Gq, U.Gold]);
  ok('[H] «Приход»: квартальный платёж в следующем месяце — в этом ждём 0, в строке — дата следующего платежа',
    U.Hwait === '0' && U.Hrow.includes(U.Hday), [U.Hwait, U.Hrow, U.Hday]);
  ok('[I] «Что повторится» в следующем месяце: аренда — да, квартальный налог через два месяца — нет', U.I === 'Аренда', U.I);
  ok('без ошибок на странице', errs.length === 0, errs);
  await b.close();
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
