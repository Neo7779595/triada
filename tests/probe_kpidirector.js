/* probe_kpidirector — директор управляет KPI агентства так же, как владелец (решение владельца 2026-12-13).

   В кабинете это кнопки: ставить цели и вести риски агентства, закрывать периоды, раздавать права на KPI,
   сохранять снимки и поднимать оповещения. Раньше всё это было только у владельца. Защита — в базе
   (миграция 20261213100000_kpi_directors, tests/db/test_sync_kpi_directors.sql); здесь — что экран совпадает.

   [K] kpiCan: владелец и директор — да на всё уровня агентства; директор в архиве, сотрудник, ПМ — нет;
       сотрудник с выданным правом «ставить цели» — только цели.
   [S] Экран «Права» в настройках KPI: директору — таблица прав, сотруднику — «Только владелец или директор».
   Кто вошёл — через window.tMe (как в кабинете: tMe() отдаёт ME), дверь наружу — клиент Supabase (window.SB.from). */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1400, height: 900 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1400);

  const R = await page.evaluate(async () => {
    const AG = 'ag-1';
    const who = {
      owner:   { id: 'u-own', role: 'agency_owner', agency_id: AG },
      dir:     { id: 'u-dir', role: 'member', is_director: true, agency_id: AG },
      dirArch: { id: 'u-dra', role: 'member', is_director: true, agency_id: AG, archived_at: '2026-12-01' },
      mem:     { id: 'u-mem', role: 'member', agency_id: AG },
      pm:      { id: 'u-pm',  role: 'member', is_pm: true, agency_id: AG },
    };
    const acts = ['set_target', 'edit_risks', 'close_period'];
    const out = {};
    for (const [k, me] of Object.entries(who)) {
      window.tMe = () => me; window.MY_KPI_PERMS = [];
      out[k] = acts.map(a => kpiCan(a, 'agency', null)).join(',');
    }
    window.tMe = () => who.mem; window.MY_KPI_PERMS = [{ scope_kind: null, scope_id: null, actions: { set_target: true } }];
    out.memGranted = acts.map(a => kpiCan(a, 'agency', null)).join(',');
    window.MY_KPI_PERMS = [];

    /* экран «Права»: дверь наружу — только клиент Supabase */
    const q = () => { const b = { select() { return b; }, eq() { return b; }, is() { return b; }, limit() { return b; },
      then(res) { return Promise.resolve({ data: [], error: null }).then(res); } }; return b; };
    if (window.SB) window.SB.from = q; else window.SB = { from: q };
    const host = document.createElement('div'); host.id = 'kpi-set-content'; document.body.appendChild(host);
    window.tMe = () => who.dir; await _kpiSetRenderPermissions(); out.screenDir = host.innerHTML;
    window.tMe = () => who.mem; await _kpiSetRenderPermissions(); out.screenMem = host.innerHTML;
    return out;
  });

  console.log('[K] кто управляет KPI агентства');
  ok('[K] владелец — ставить цели, вести риски, закрывать периоды', R.owner === 'true,true,true', R.owner);
  ok('[K] директор — так же, как владелец', R.dir === 'true,true,true', R.dir);
  ok('[K] директор в архиве, сотрудник, ПМ — нет', R.dirArch === 'false,false,false' && R.mem === 'false,false,false' && R.pm === 'false,false,false', [R.dirArch, R.mem, R.pm]);
  ok('[K] сотрудник с выданным правом «ставить цели» — только цели', R.memGranted === 'true,false,false', R.memGranted);
  console.log('[S] экран «Права» в настройках KPI');
  ok('[S] директору — таблица прав сотрудников', /kpi-table/.test(R.screenDir) && !/Только владелец/.test(R.screenDir));
  ok('[S] сотруднику — «Только владелец или директор»', /Только владелец или директор/.test(R.screenMem) && !/kpi-table/.test(R.screenMem));
  ok('кабинет без ошибок на странице', errs.length === 0, errs);
  await b.close();
  console.log(`\n${pass} ok · ${fail} fail`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
