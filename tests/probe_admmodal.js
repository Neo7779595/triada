/* probe_admmodal — окна агентства в кабинете администратора: правка по вкладкам, удаление с подтверждением.

   Подменяется только дверь наружу: клиент Supabase (window.SB). Экран 1280×800. Агентства: DeTroyd Smart (a0, работает,
   адрес detroyd-0), DTR SYSTEM (a1, заморожено, detroyd-1), DeTroyd System (a2, своё).

   На бумаге:
   правка a1 — «Редактировать агентство», вкладки Основное · Владелец · Разделы, видна одна панель; поля пароля нет
   (правка его не пишет), есть пояснение; окно целиком на экране (не выше 800 − 2·48 = 704 px);
   новое агентство — вкладки «Разделы» нет, тариф по умолчанию — первый продаваемый (DTR STARTER), а не «пробный», поле пароля есть, «Придумать» даёт пароль из 12 знаков;
   в шапке — первая буква названия и выбранный цвет;
   удаление a0 — кнопка «Удалить навсегда» неактивна, пока не введён адрес «detroyd-0»; «Заморозить вместо» есть;
   у замороженного a1 его нет; неверный адрес — удаления нет; верный — агентств 3 − 1 = 2;
   «Заморозить вместо» у a2 — окно заморозки, «Заморозить» → admin_agency_status(a2, suspended), a2 заморожено;
   фокус при открытии — в поле «Название», при удалении — в поле адреса; Enter с верным адресом удаляет;
   новое агентство без пароля — открывается вкладка «Владелец», фокус в поле пароля;
   телефон 390 px: страница не шире 390, вкладки помещаются, поля по одному в строке. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(() => {
    const q = () => { const api = { select() { return api; }, eq() { return api; }, in() { return api; }, gte() { return api; }, order() { return api; }, limit() { return api; }, or() { return api; }, lt() { return api; }, gt() { return api; },
      maybeSingle() { return api; }, single() { return api; }, then(res) { return Promise.resolve({ data: [], error: null }).then(res); } }; return api; };
    const fake = { from: q, rpc: async () => ({ data: null }), channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel() {}, functions: { invoke: async () => ({}) },
      auth: { getSession: async () => ({ data: { session: null } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) } };
    Object.defineProperty(window, 'SB', { get: () => fake, set: () => {}, configurable: true });
    window.PLATFORM_SETTINGS = { pay_card: '8600 1234 5678 9012' };
    TARIFFS.length = 0; [['STARTER', 159000], ['CORE', 249000], ['EMPIRE', 749000]].forEach(([n, p], i) => TARIFFS.push(buFillQuarter({ key: 'dtr_' + n.toLowerCase(), name: 'DTR ' + n, price: p, price_usd: 20, per: 'мес', sort: i, pop: false, limits: { projects: 5 }, feats: [[1, 'Все модули']] })));
    AGENCIES.length = 0;
    [['DeTroyd Smart', 'dtr_starter', 'active', false], ['DTR SYSTEM', 'dtr_core', 'suspended', false], ['DeTroyd System', 'dtr_empire', 'active', true]].forEach(([name, plan, status, own], i) =>
      AGENCIES.push({ id: 'a' + i, name, slug: 'detroyd-' + i, plan, status, isOwn: own, mrr: 0, vertical: 'SMM и контент', accent: '#37E6C8', owner: 'Нур-Ислам', employees: 6, clients: 2, projects: 4, modules: {}, active: 'сегодня', lastSeenTs: Date.now() }));
    document.getElementById('page-login')?.classList.add('hidden'); document.getElementById('app').classList.add('on');
  });

  await page.evaluate(async () => { window.LIVE = false; window.__rpc = []; window.SB.rpc = async (fn, args) => { __rpc.push([fn, args]); return { data: null, error: null }; };
    await window.genNav('agencies'); });
  await page.waitForTimeout(400);
  const vis = sel => page.evaluate(s => { const e = document.querySelector(s); return !!e && !e.hidden && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().height > 0; }, sel);

  console.log('[П] правка агентства');
  await page.evaluate(() => openAgency('a1')); await page.waitForTimeout(400);
  let P = await page.evaluate(() => { const m = document.querySelector('#ov-agency .modal'), r = m.getBoundingClientRect();
    return { title: document.getElementById('m-title').textContent, tabs: [...document.querySelectorAll('#ov-agency .agx-tab')].filter(t => !t.hidden).map(t => t.textContent),
      panels: [...document.querySelectorAll('#ov-agency .agx-p.on')].map(p => p.dataset.p), h: Math.round(r.height), top: Math.round(r.top) }; });
  ok('фокус — в поле «Название»', (await page.evaluate(() => document.activeElement && document.activeElement.id)) === 'f-name');
  ok('«Редактировать агентство», вкладки Основное · Владелец · Разделы, открыта одна — «Основное»',
    P.title === 'Редактировать агентство' && P.tabs.join('·') === 'Основное·Владелец·Разделы' && P.panels.join() === 'main', P);
  ok('окно целиком на экране: не выше 704 px', P.h <= 704, P);
  await page.click('#ov-agency .agx-tab[data-t="owner"]');
  ok('«Владелец» у существующего агентства: поля пароля нет (правка его не пишет), есть пояснение',
    !(await vis('#f-pass')) && (await vis('#f-pass-note')) && (await page.evaluate(() => [...document.querySelectorAll('#ov-agency .agx-p.on')].map(p => p.dataset.p).join())) === 'owner');
  await page.click('#ov-agency .agx-tab[data-t="mods"]');
  ok('«Разделы» — переключатели разделов', await vis('#f-mods'));
  await page.evaluate(() => closeAgency());

  console.log('\n[Н] новое агентство');
  await page.evaluate(() => openAgency()); await page.waitForTimeout(300);
  ok('вкладки «Разделы» нет', !(await vis('#agx-tab-mods')));
  /* бесплатного тарифа нет — по умолчанию первый продаваемый: DTR STARTER (sort 0, 159 000) */
  ok('тариф по умолчанию — DTR STARTER, а не «пробный»', (await page.evaluate(() => document.getElementById('f-plan').value)) === 'dtr_starter',
    await page.evaluate(() => document.getElementById('f-plan').value));
  await page.fill('#f-name', 'Мираншах'); await page.click('#f-swatches .sw:nth-child(2)'); await page.waitForTimeout(400);   /* цвет шапки меняется плавно, 0,2 с */
  const A = await page.evaluate(() => { const av = document.getElementById('agx-av'), sw = document.querySelector('#f-swatches .sw:nth-child(2)');
    return { letter: av.textContent.trim(), same: getComputedStyle(av).backgroundColor === getComputedStyle(sw).backgroundColor }; });
  ok('в шапке — «М» и выбранный цвет', A.letter === 'М' && A.same, A);
  await page.click('#ov-agency .agx-tab[data-t="owner"]'); await page.click('#f-pass-fld .btn-ghost');
  const pw = await page.evaluate(() => document.getElementById('f-pass').value);
  ok('поле пароля есть, «Придумать» — 12 знаков', (await vis('#f-pass')) && pw.length === 12, pw);
  await page.fill('#f-pass', ''); await page.fill('#f-owner', 'miranshah'); await page.click('#ov-agency .agx-tab[data-t="main"]');
  await page.click('#m-save'); await page.waitForTimeout(150);
  const E = await page.evaluate(() => ({ tab: document.querySelector('#ov-agency .agx-p.on').dataset.p, focus: document.activeElement.id, toast: document.getElementById('toast-msg').textContent, n: AGENCIES.length }));
  ok('без пароля «Создать» — вкладка «Владелец», фокус в поле пароля, подсказка, агентство не создано',
    E.tab === 'owner' && E.focus === 'f-pass' && /минимум 8/.test(E.toast) && E.n === 3, E);
  await page.evaluate(() => closeAgency());

  console.log('\n[У] удаление');
  await page.evaluate(() => askDel('a0')); await page.waitForTimeout(200);
  const dis = () => page.evaluate(() => document.getElementById('del-go').disabled);
  ok('«Удалить навсегда» неактивна, «Заморозить вместо» есть, адрес — detroyd-0',
    (await dis()) && (await vis('#del-alt')) && (await page.evaluate(() => document.getElementById('del-slug').textContent)) === 'detroyd-0');
  await page.fill('#del-confirm', 'detroyd'); 
  await page.evaluate(() => confirmDel());
  ok('неверный адрес — кнопка неактивна, удаления нет (3 агентства)', (await dis()) && (await page.evaluate(() => AGENCIES.length)) === 3);
  ok('фокус — в поле адреса', (await page.evaluate(() => document.activeElement && document.activeElement.id)) === 'del-confirm');
  await page.fill('#del-confirm', 'detroyd-0'); await page.press('#del-confirm', 'Enter'); await page.waitForTimeout(200);
  ok('верный адрес и Enter — удалено: агентств 2', (await page.evaluate(() => AGENCIES.length)) === 2);
  await page.evaluate(() => askDel('a2')); await page.waitForTimeout(150);
  await page.click('#del-alt .btn-ghost'); await page.waitForTimeout(300);
  const Z = await page.evaluate(() => { const m = document.querySelector('#ov-pd2.on .ab-modal'); return m ? m.querySelector('h3').textContent : null; });
  await page.click('#ov-pd2.on .ab-modal .btn-add'); await page.waitForTimeout(300);
  const Z2 = await page.evaluate(() => ({ rpc: __rpc.map(r => [r[0], r[1].p_agency, r[1].p_status]), st: AGENCIES.find(a => a.id === 'a2').status, del: document.getElementById('ov-del').classList.contains('on') }));
  ok('«Заморозить вместо» — окно «Заморозить DeTroyd System?», «Заморозить» → admin_agency_status(a2, suspended), a2 заморожено',
    Z === 'Заморозить DeTroyd System?' && JSON.stringify(Z2.rpc) === '[["admin_agency_status","a2","suspended"]]' && Z2.st === 'suspended' && !Z2.del, [Z, Z2]);
  await page.evaluate(() => askDel('a1')); await page.waitForTimeout(150);
  ok('у замороженного «Заморозить вместо» нет', !(await vis('#del-alt')));
  await page.evaluate(() => closeDel());

  console.log('\n[Т] телефон 390 px');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => openAgency('a1')); await page.waitForTimeout(400);
  const T = await page.evaluate(() => { const tabs = document.querySelector('#ov-agency .agx-tabs'), g = document.querySelector('#ov-agency .agx-p.on .fld2');
    return { w: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth), tabsFit: tabs.scrollWidth <= tabs.clientWidth + 1,
      cols: getComputedStyle(g).gridTemplateColumns.split(' ').length }; });
  ok('страница не шире 390, вкладки помещаются, поля по одному в строке', T.w <= 390 && T.tabsFit && T.cols === 1, T);
  await page.evaluate(() => closeAgency());

  ok('страница без ошибок', !errs.length, errs);
  await b.close();
  console.log(`\n${pass} ok · ${fail} fail`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
