/* probe_admdelete — удаление агентства из кабинета администратора идёт через функцию базы admin_agency_delete.

   Прямое «delete from agencies» падало на orders_pay_intent_id_fkey, когда заказ ссылался и на агентство, и на его
   код оплаты (так не удалялось агентство Astoria). Функция сначала отвязывает заказы — это проверяет
   tests/db/test_tariffs_admin_delete.sql; здесь — что кабинет вызывает именно её.
   Запросы настоящего клиента Supabase перехватываются: POST /rest/v1/rpc/admin_agency_delete и DELETE /rest/v1/agencies.

   На бумаге:
   функция есть → один POST rpc/admin_agency_delete с p_agency = id агентства, прямого DELETE нет, «Агентство удалено»;
   функции ещё нет (PGRST202, миграция не применена) → после rpc идёт прямой DELETE агентства, как раньше;
   база отказала (not_allowed) → «Ошибка: not_allowed», прямого DELETE нет. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const ID = '0e7e7e7e-0000-4000-8000-0000000000d1';

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  let mode = 'ok'; const seen = [];
  await page.route(/\/rest\/v1\/rpc\/admin_agency_delete/, async (r) => {
    seen.push(['rpc', r.request().postDataJSON()]);
    if (mode === 'nofn') return r.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ code: 'PGRST202', message: 'Could not find the function public.admin_agency_delete(p_agency) in the schema cache' }) });
    if (mode === 'deny') return r.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ code: '42501', message: 'not_allowed' }) });
    return r.fulfill({ status: 204, body: '' });
  });
  await page.route(/\/rest\/v1\/agencies/, async (r) => {
    if (r.request().method() === 'DELETE') { seen.push(['delete', r.request().url()]); return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([{ id: ID }]) }); }
    return r.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
  });
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(() => { window.toast = m => { window.__toast = m; }; window.tLoadAll = async () => {}; window.renderGeneral = () => {}; });

  const run = async (m) => { mode = m; seen.length = 0; await page.evaluate(async (id) => { window.__toast = ''; await window.tDeleteAgency(id); }, ID); await page.waitForTimeout(200);
    return { seen: seen.map(x => x[0]), body: (seen.find(x => x[0] === 'rpc') || [])[1], del: (seen.find(x => x[0] === 'delete') || [])[1] || '', toast: await page.evaluate(() => window.__toast) }; };
  const r1 = await run('ok');
  ok('функция есть: один вызов admin_agency_delete с id агентства, прямого DELETE нет, «Агентство удалено»',
    JSON.stringify(r1.seen) === '["rpc"]' && r1.body && r1.body.p_agency === ID && /Агентство удалено/.test(r1.toast), r1);
  const r2 = await run('nofn');
  ok('функции ещё нет (PGRST202) — удаляет прямым DELETE этого агентства, как раньше',
    JSON.stringify(r2.seen) === '["rpc","delete"]' && r2.del.includes('id=eq.' + ID) && /Агентство удалено/.test(r2.toast), r2);
  const r3 = await run('deny');
  ok('база отказала — понятная ошибка, прямого DELETE в обход нет', JSON.stringify(r3.seen) === '["rpc"]' && /not_allowed/.test(r3.toast), r3);
  ok('страница без ошибок', !errs.length, errs);
  await b.close();
  console.log(`\n${pass} ok · ${fail} fail`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
