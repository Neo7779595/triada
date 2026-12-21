/* probe_admagency — карточка агентства в кабинете администратора: оплата, продление, заморозка, страна, история.

   Подменяется только дверь наружу: клиент Supabase (window.SB). Строка агентства, его заказы и журнал ручных
   действий отдаются из подмены; вызовы функций базы (rpc) записываются и отвечают, как ответила бы база.

   На бумаге (T — сегодня по Ташкенту):
   оплачено до T+3 → в карточке «через 3 дн.»;
   «+3 месяца» → admin_agency_extend(агентство, 90 дней) и в окне «T+3 → T+93» (от даты оплаты, как считает база);
   «Своя дата» T+20 → admin_agency_extend(агентство, дней нет, до T+20);
   сумма «159 000» → p_amount 159000 в валюте агентства UZS;
   заморозка с причиной «Просьба владельца» → admin_agency_status(агентство, suspended, «Просьба владельца»), агентство в списке заморожено;
   страна KZ — сначала вопрос «Сменить страну оплаты?», после «Сменить» → admin_agency_country(агентство, KZ);
   «Отмена» — в базу ничего, список снова «Узбекистан».
   Двойной клик по «Продлить» — один запрос, а не два. База ответила ошибкой — понятный текст, а не код.
   «Своя дата» T+2 при оплате до T+3 — не уходит в базу (продление срок не сокращает); сумма «−5» — тоже.
   После заморозки бейдж в шапке карточки — «Заморожено».
   Кабинет агентства со статусом «заморожен» — только чтение (agSubActive = false), даже если оплачено.
   История: 2 заказа из бота (подтверждён 159 000 сум; отклонён $21) и 1 ручное продление — 3 строки, новые сверху;
   ручное — с пометкой «вручную»; причина «<img src=x onerror=…>» показана текстом, картинки нет. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const T0 = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const add = (n) => { const d = new Date(T0 + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const ddmm = iso => iso.slice(8, 10) + '.' + iso.slice(5, 7);

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(([T3, Tm2, Tm10, Tm20]) => {
    window.__rpc = [];
    const D = {
      agencies: { paid_until: T3, status: 'active', billing_country: 'UZ', billing_currency: 'UZS', is_own: false },
      orders: [{ id: 'o1', created_at: Tm10 + 'T10:00:00Z', confirmed_at: Tm10 + 'T11:00:00Z', tariff_key: 'dtr_starter', tariff_name: 'DTR STARTER', months: 1, currency: 'UZS', base_amount: 159000, status: 'provisioned' },
        { id: 'o2', created_at: Tm20 + 'T10:00:00Z', tariff_key: 'dtr_core', tariff_name: 'DTR CORE', months: 1, currency: 'USD', base_amount: 21, status: 'rejected' },
        { id: 'o3', created_at: Tm2 + 'T10:00:00Z', tariff_key: 'dtr_core', months: 1, currency: 'UZS', base_amount: 1, status: 'pending' }],
      agency_billing_log: [{ at: Tm2 + 'T09:00:00Z', kind: 'extend', old_until: Tm2, new_until: T3, amount: null, currency: null, reason: '<img src=x onerror="window.__xss=1">' }]
    };
    const q = (table) => { const st = { or: null }; const api = { select() { return api; }, eq() { return api; }, or(v) { st.or = v; return api; }, lt() { return api; }, order() { return api; }, in() { return api; }, limit() { return api; },
      gt() { return api; }, gte() { return api; }, single() { st.one = 1; return api; }, maybeSingle() { st.one = 1; return api; }, update(v) { st.upd = v; return api; },
      then(res) { if (table === 'orders') window.__or = st.or; if (st.upd) (window.__upd = window.__upd || []).push([table, st.upd]); const d = D[table]; return Promise.resolve({ data: st.one ? (Array.isArray(d) ? d[0] : d) : (Array.isArray(d) ? d : []), error: null }).then(res); } }; return api; };
    const fake = { from: q, rpc: async (fn, args) => { window.__rpc.push([fn, args]); if (fn === 'admin_agency_status') D.agencies.status = args.p_status;   /* как база: статус в строке меняется */ return { data: fn === 'admin_agency_extend' ? (args.p_until || 'ok') : args.p_status || args.p_country, error: null }; },
      channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel() {}, functions: { invoke: async () => ({ data: null, error: null }) },
      auth: { getSession: async () => ({ data: { session: null } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) } };
    Object.defineProperty(window, 'SB', { get: () => fake, set: () => {}, configurable: true });
    window.toast = m => { window.__toast = m; };
    AGENCIES.length = 0;
    AGENCIES.push({ id: '0e7e7e7e-0000-4000-8000-0000000000a1', name: 'DeTroyd Smart', slug: 'detroyd-smart', plan: 'dtr_starter', status: 'active', isOwn: false, mrr: 0, vertical: '—', accent: '#37E6C8', owner: 'Нур-Ислам',
      employees: 2, clients: 1, projects: 1, modules: {}, active: 'сегодня', lastSeenTs: Date.now() });
    document.getElementById('page-login')?.classList.add('hidden'); document.getElementById('app').classList.add('on');
  }, [add(3), add(-2), add(-10), add(-20)]);
  await page.evaluate(async () => { await window.genNav('agencies'); openDrawer('0e7e7e7e-0000-4000-8000-0000000000a1'); await new Promise(r => setTimeout(r, 400)); });

  console.log('[О] оплата в карточке');
  const c = await page.evaluate(() => { const s = document.getElementById('ab-sec'); return { t: s.textContent.replace(/\s+/g, ' '), or: window.__or,
    rows: Array.from(s.querySelectorAll('.ab-h')).map(r => r.textContent.replace(/\s+/g, ' ').trim()), img: !!s.querySelector('.ab-hist img'), xss: window.__xss || 0 }; });
  ok('«Оплачено до» и «через 3 дн.» (оплачено до T+3)', /Оплачено до/.test(c.t) && /через 3 дн\./.test(c.t), c.t.slice(0, 120));
  ok('заказы агентства ищутся и по новому кабинету, и по продлению', c.or === 'agency_id.eq.0e7e7e7e-0000-4000-8000-0000000000a1,renew_agency_id.eq.0e7e7e7e-0000-4000-8000-0000000000a1', c.or);
  ok('история: 3 строки, новые сверху — ручное продление, подтверждённые 159 000 сум, отклонённые $21; заказ «ждёт оплаты» не показан',
    c.rows.length === 3 && /вручную/.test(c.rows[0]) && /159\s000 сум/.test(c.rows[1]) && /подтверждён/.test(c.rows[1]) && /\$21/.test(c.rows[2]) && /отклонён/.test(c.rows[2]), c.rows);
  ok('причина из журнала показана текстом: картинки нет, скрипт не выполнился', !c.img && !c.xss && /<img src=x/.test(c.rows[0]), c.rows[0]);

  console.log('\n[П] продление');
  const e1 = await page.evaluate(async () => {
    Array.from(document.querySelectorAll('#ab-sec button')).find(x => x.textContent.trim() === '+3 месяца').click();
    const prev = document.getElementById('ab-prev').textContent.replace(/\s+/g, ''), go = document.getElementById('ab-go').textContent;
    await abExtendGo(); await new Promise(r => setTimeout(r, 200));
    return { prev, go, rpc: window.__rpc.slice(-1)[0], open: document.getElementById('ov-pd2').classList.contains('on') };
  });
  ok('«+3 месяца»: в окне «T+3 → T+93», в базу — 90 дней без даты, причина по умолчанию, суммы нет; окно закрылось',
    e1.prev === `${ddmm(add(3))}→${ddmm(add(93))}` && e1.go === 'Продлить до ' + ddmm(add(93)) && e1.rpc && e1.rpc[0] === 'admin_agency_extend'
      && e1.rpc[1].p_agency === '0e7e7e7e-0000-4000-8000-0000000000a1' && e1.rpc[1].p_days === 90 && e1.rpc[1].p_until === null && e1.rpc[1].p_reason === 'Оплатил наличными или переводом'
      && e1.rpc[1].p_amount === null && e1.rpc[1].p_currency === null && !e1.open, e1);
  const e2 = await page.evaluate(async (T20) => {
    abExtendOpen(0);
    document.getElementById('ab-date').value = T20; document.getElementById('ab-date').dispatchEvent(new Event('input', { bubbles: true }));
    document.getElementById('ab-amt').value = '159 000'; document.getElementById('ab-why').value = 'Подарок';
    await abExtendGo(); await new Promise(r => setTimeout(r, 200));
    return window.__rpc.slice(-1)[0];
  }, add(20));
  ok('«Своя дата» T+20 и сумма «159 000» → до T+20, 159000 UZS, причина «Подарок»',
    e2 && e2[1].p_days === null && e2[1].p_until === add(20) && e2[1].p_amount === 159000 && e2[1].p_currency === 'UZS' && e2[1].p_reason === 'Подарок', e2);
  const e3 = await page.evaluate(async ([Tm1, T2, T30]) => {
    const n = window.__rpc.length, T = [];
    abExtendOpen(0); document.getElementById('ab-date').value = Tm1; await abExtendGo(); T.push(window.__toast);
    document.getElementById('ab-date').value = ''; await abExtendGo(); T.push(window.__toast);
    document.getElementById('ab-date').value = T2; await abExtendGo(); T.push(window.__toast);
    document.getElementById('ab-date').value = T30; document.getElementById('ab-amt').value = '-5'; await abExtendGo(); T.push(window.__toast);
    abClose();
    return { calls: window.__rpc.length - n, T };
  }, [add(-1), add(2), add(30)]);
  ok('в базу не уходят: вчерашняя дата, пустая дата, дата раньше оплаченной (T+2 < T+3), сумма −5',
    e3.calls === 0 && /от сегодня/.test(e3.T[0]) && /Выберите дату/.test(e3.T[1]) && /позже уже оплаченной/.test(e3.T[2]) && /положительное/.test(e3.T[3]), e3);
  const e4 = await page.evaluate(async () => {
    const n = window.__rpc.length; const orig = window.SB.rpc;
    abExtendOpen(30); const p1 = abExtendGo(), p2 = abExtendGo(); await Promise.all([p1, p2]); await new Promise(r => setTimeout(r, 100));
    const twice = window.__rpc.length - n;
    window.SB.rpc = async (fn, args) => { window.__rpc.push([fn, args]); return { data: null, error: { message: 'until_before_paid' } }; };
    abExtendOpen(0); document.getElementById('ab-date').value = abAddDays(abToday(), 40); await abExtendGo();
    const errT = window.__toast; window.SB.rpc = orig; abClose();
    return { twice, errT };
  });
  ok('двойной клик по «Продлить» — один запрос; ошибка базы — понятным текстом', e4.twice === 1 && /Дата должна быть позже уже оплаченной/.test(e4.errT || '') && !/until_/.test(e4.errT), e4);

  console.log('\n[З] заморозка и страна');
  const f = await page.evaluate(async () => {
    Array.from(document.querySelectorAll('#ab-sec button')).find(x => x.textContent.trim() === 'Заморозить').click();
    document.querySelectorAll('input[name="ab-fr"]')[1].checked = true;
    await abFreezeGo(); await new Promise(r => setTimeout(r, 200));
    const fr = window.__rpc.slice(-1)[0], badge = (document.getElementById('dr-st') || {}).textContent || '';
    const n = window.__rpc.length;
    let sel = document.querySelector('#ab-sec select'); sel.value = 'KZ'; sel.dispatchEvent(new Event('change', { bubbles: true }));
    const asked = /Сменить страну оплаты/.test(document.getElementById('ov-pd2').textContent);
    abCountryNo(); await new Promise(r => setTimeout(r, 50));
    const back = document.querySelector('#ab-sec select').value, noCall = window.__rpc.length === n;
    sel = document.querySelector('#ab-sec select'); sel.value = 'KZ'; sel.dispatchEvent(new Event('change', { bubbles: true }));
    document.getElementById('ab-go').click(); await new Promise(r => setTimeout(r, 300));
    return { fr, cc: window.__rpc.slice(-1)[0], st: AGENCIES[0].status, badge, asked, back, noCall };
  });
  ok('заморозка с причиной «Просьба владельца» → admin_agency_status(a1, suspended), в списке агентство заморожено',
    f.fr && f.fr[0] === 'admin_agency_status' && f.fr[1].p_status === 'suspended' && f.fr[1].p_reason === 'Просьба владельца' && f.st === 'suspended', f);
  ok('после заморозки бейдж в шапке карточки — «Заморожено»', /Заморожено/.test(f.badge), f.badge);
  ok('страна: сначала вопрос; «Отмена» — без запроса и список снова UZ; «Сменить» → admin_agency_country(a1, KZ)',
    f.asked && f.noCall && f.back === 'UZ' && f.cc && f.cc[0] === 'admin_agency_country' && f.cc[1].p_country === 'KZ' && f.cc[1].p_agency === '0e7e7e7e-0000-4000-8000-0000000000a1', f);
  const g = await page.evaluate(() => { const keep = window.tMe, me = { agencyPaidUntil: '2099-01-01', agencyStatus: 'active' };
    window.tMe = () => me; const a = agSubActive(); me.agencyStatus = 'suspended'; const b = agSubActive(); window.tMe = keep; return [a, b]; });
  ok('кабинет агентства: оплачено, но заморожен — только чтение', JSON.stringify(g) === '[true,false]', g);
  const fb = await page.evaluate(async () => {
    const orig = window.SB.rpc; window.__upd = [];
    window.SB.rpc = async (fn) => ({ data: null, error: { code: 'PGRST202', message: 'Could not find the function public.' + fn + ' in the schema cache' } });
    abExtendOpen(30); await abExtendGo(); await new Promise(r => setTimeout(r, 200));
    window.SB.rpc = orig; return { upd: window.__upd, toast: window.__toast };
  });
  ok('функций в базе ещё нет (миграция не применена) — продление пишется прямо в строку агентства: оплачено до T+33',
    fb.upd.length === 1 && fb.upd[0][0] === 'agencies' && fb.upd[0][1].paid_until === add(33) && /Оплачено до/.test(fb.toast || ''), fb);
  ok('страница без ошибок', !errs.length, errs);
  await b.close();
  console.log(`\n${pass} ok · ${fail} fail`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
