/* probe_admnav — кабинет администратора: семь разделов, только рабочие настройки, полный экран, свёрнутая панель, CSV.

   Подменяется только дверь наружу: клиент Supabase (window.SB). Запись настроек идёт настоящим клиентом —
   её POST в /rest/v1/platform_settings перехватывается и отвечает «201».

   На бумаге.
   Меню: Обзор, Рост, Клиенты, Агентства, Платежи, Подписки, Настройки — 7 пунктов, «Аналитики» нет («Рост агентств» — по просьбе владельца).
   Настройки: нет 2FA, тайм-аута, API-ключей, «RLS», лимита агентств, Powered by, часового пояса, алертов;
   есть «Страница входа», «Оплата», «Обучение», «Данные». Сохранение пишет ссылку «О нас» и не стирает реквизиты
   pay_card, которых на этой странице нет.
   Тарифы: таблицы «Сравнение тарифов» (Trial/Basic/Pro/Enterprise) больше нет; на кнопке карточки — «Изменить».
   Панель: 248 px; «Свернуть панель» → 68 px, подписи пунктов скрыты, в браузере запомнено «1»;
   после перезагрузки страницы — снова 68 px. Ctrl+B в поле ввода панель не трогает.
   Полный экран: кнопка «Экран» просит полный экран у всего документа; когда браузер в нём —
   у кабинета класс gx-fs, на кнопке «Свернуть».
   CSV агентств: 6 записей (заголовок + 5 агентств), разделитель «;», в начале метка UTF-8;
   название «=HYPERLINK("x")» выгружено как «'=HYPERLINK(""x"")» в кавычках — Excel не выполнит его как формулу;
   «@…» и «+…» — тоже с «'»; название с «;» и переводом строки — в кавычках целиком.
   На телефоне (390 px) кнопок «Экран» и «Свернуть панель» нет: там панель выезжает, а полный экран спрятал бы содержимое.
   Цели NRR в настройках нет: Обзор считает настоящие деньги, без NRR (этап 4). */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

const T = [['STARTER', 159000], ['CORE', 249000]].map(([n, p], i) => ({ key: 'dtr_' + n.toLowerCase(), name: 'DTR ' + n, price: p, per: 'мес', sort: i, pop: false,
  limits: { projects: 5 }, feats: [[1, 'Все модули']] }));
const AG = [['a1', 'DeTroyd Smart', 'dtr_starter', 'active', false], ['a2', '=HYPERLINK("x")', 'dtr_core', 'active', false],
  ['a3', 'DTR SYSTEM; отдел\nпродаж', 'dtr_core', 'active', false], ['a4', '@DeTroyd System', 'dtr_core', 'active', false], ['a5', '+DTR', 'dtr_core', 'active', false]]
  .map(([id, name, plan, status, own]) => ({ id, name, slug: id, plan, status, isOwn: own, mrr: 0, vertical: '—', accent: '#37E6C8', owner: 'Нур-Ислам',
    employees: 2, clients: 1, projects: 1, modules: {}, active: 'сегодня', lastSeenTs: Date.now() }));

async function boot(page, T, AG) {
  await page.evaluate(([T, AG]) => {
    const q = () => { const api = { select() { return api; }, eq() { return api; }, lt() { return api; }, order() { return api; }, in() { return api; }, limit() { return api; },
      gt() { return api; }, gte() { return api; }, single() { return api; }, maybeSingle() { return api; }, update() { return api; },
      then(res) { return Promise.resolve({ data: [], error: null }).then(res); } }; return api; };
    const fake = { from: q, rpc: () => Promise.resolve({ data: null, error: null }), channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel() {},
      functions: { invoke: async () => ({ data: null, error: null }) },
      auth: { getSession: async () => ({ data: { session: null } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) } };
    Object.defineProperty(window, 'SB', { get: () => fake, set: () => {}, configurable: true });
    window.PLATFORM_SETTINGS = { pay_card: '8600 1234 5678 9012', pay_admin_chat: '1', about_url: '' };
    window.toast = m => { window.__toast = m; };
    TARIFFS.length = 0; T.forEach(t => TARIFFS.push({ ...t }));
    AGENCIES.length = 0; AG.forEach(a => AGENCIES.push({ ...a }));
    document.getElementById('page-login')?.classList.add('hidden');
    document.getElementById('app').classList.add('on');
  }, [T, AG]);
}

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e) + (process.env.DBG ? ' ' + e.stack : '')));
  const saved = [];
  await page.route(/\/rest\/v1\/platform_settings/, async (r) => {
    if (r.request().method() === 'POST') { const x = r.request().postDataJSON(); saved.push((Array.isArray(x) ? x[0] : x).data); }
    await r.fulfill({ status: 201, contentType: 'application/json', body: '[]' });
  });
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await boot(page, T, AG);

  console.log('[М] меню');
  const nav = await page.evaluate(async () => { await window.genNav('pulse'); await new Promise(r => setTimeout(r, 300));
    return Array.from(document.querySelectorAll('#nav-general .nav-i')).map(n => (n.querySelector('.lbl') || n).textContent.trim()); });
  ok('в меню 7 разделов: Обзор, Рост, Клиенты, Агентства, Платежи, Подписки, Настройки', JSON.stringify(nav) === JSON.stringify(['Обзор', 'Рост', 'Клиенты', 'Агентства', 'Платежи', 'Подписки', 'Настройки']), nav);

  console.log('\n[Н] настройки');
  const st = await page.evaluate(async () => { await window.genNav('settings'); await new Promise(r => setTimeout(r, 200));
    const t = document.getElementById('content').textContent;
    return { t, cards: Array.from(document.querySelectorAll('#content .card .card-h .t')).map(x => x.textContent.trim()) }; });
  const junk = ['2FA', 'Тайм-аут', 'API-ключи', 'RLS', 'Лимит агентств', 'Powered by', 'Часовой пояс', 'Алерт', 'Дайджест', 'Корневой домен', 'Email администратора', 'Акцентный цвет'];
  const left = junk.filter(w => st.t.includes(w));
  ok('на странице нет переключателей, которые ни на что не влияют', left.length === 0, left);
  ok('остались рабочие разделы: Страница входа, Оплата, Обучение, Данные', ['Страница входа', 'Оплата', 'Обучение · ссылки по модулям', 'Данные'].every(c => st.cards.includes(c)), st.cards);
  const sv = await page.evaluate(async () => { window.LIVE = true; document.getElementById('set-abouturl').value = 'https://detroyd.com'; saveSettings(); await new Promise(r => setTimeout(r, 400)); window.LIVE = false; return true; });
  ok('сохранение пишет «О нас» и не стирает реквизиты pay_card; цели NRR больше нет', sv && saved.length === 1 && saved[0].about_url === 'https://detroyd.com' && !('nrr_target' in saved[0]) && saved[0].pay_card === '8600 1234 5678 9012', saved);

  console.log('\n[Т] тарифы');
  const tr = await page.evaluate(async () => { await window.genNav('tariffs'); await new Promise(r => setTimeout(r, 200));
    return { cmp: /Сравнение тарифов|Enterprise/.test(document.getElementById('content').textContent), rows: document.querySelectorAll('#content .tt-t tbody tr[onclick^="tariffEdit("]').length }; });
  ok('нет таблицы «Сравнение тарифов» со старыми Trial/Basic/Pro/Enterprise; каждая строка тарифа открывает редактор', !tr.cmp && tr.rows === 2, tr);

  console.log('\n[П] панель');
  const w0 = await page.evaluate(() => Math.round(document.querySelector('#app .side').getBoundingClientRect().width));
  const c1 = await page.evaluate(async () => { document.getElementById('gx-side-btn').click(); await new Promise(r => setTimeout(r, 450));
    const side = document.querySelector('#app .side'), lbl = side.querySelector('.nav-i .lbl');
    return { w: Math.round(side.getBoundingClientRect().width), lbl: lbl ? getComputedStyle(lbl).display : '?', ls: localStorage.getItem('genSideCompact'), title: side.querySelector('.nav-i[data-gm="tariffs"]').title }; });
  ok('панель 248 px; «Свернуть панель» → 68 px, подписи скрыты, у пункта подсказка «Подписки», запомнено «1»',
    w0 === 248 && c1.w === 68 && c1.lbl === 'none' && c1.title === 'Подписки' && c1.ls === '1', { w0, ...c1 });
  await page.reload({ waitUntil: 'domcontentloaded' }); await page.waitForTimeout(1200);
  await boot(page, T, AG);
  const w2 = await page.evaluate(async () => { await window.genNav('agencies'); await new Promise(r => setTimeout(r, 450)); return Math.round(document.querySelector('#app .side').getBoundingClientRect().width); });
  ok('после перезагрузки панель осталась свёрнутой — 68 px', w2 === 68, w2);
  const kb = await page.evaluate(async () => {
    const inp = document.createElement('input'); document.getElementById('content').appendChild(inp); inp.focus();
    inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'b', code: 'KeyB', ctrlKey: true, bubbles: true }));
    const inField = document.querySelector('#app .side').classList.contains('side-compact');
    inp.blur(); document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'и', code: 'KeyB', ctrlKey: true, bubbles: true }));
    const outside = document.querySelector('#app .side').classList.contains('side-compact');
    return { inField, outside };
  });
  ok('Ctrl+B в поле ввода панель не трогает; вне поля (и в русской раскладке) — разворачивает', kb.inField === true && kb.outside === false, kb);

  console.log('\n[Э] полный экран');
  const fs = await page.evaluate(async () => {
    let asked = null;
    Element.prototype.requestFullscreen = function () { asked = this === document.documentElement; return Promise.resolve(); };
    document.getElementById('gx-fs-btn').click();
    Object.defineProperty(document, 'fullscreenElement', { get: () => document.documentElement, configurable: true });
    document.dispatchEvent(new Event('fullscreenchange'));
    const on = { asked, cls: document.getElementById('app').classList.contains('gx-fs'), lbl: document.getElementById('gx-fs-lbl').textContent, btn: document.getElementById('gx-fs-btn').classList.contains('on') };
    Object.defineProperty(document, 'fullscreenElement', { get: () => null, configurable: true });
    document.dispatchEvent(new Event('fullscreenchange'));
    on.after = document.getElementById('app').classList.contains('gx-fs') + '/' + document.getElementById('gx-fs-lbl').textContent;
    return on;
  });
  ok('«Экран» просит полный экран у всего документа; в полном экране — класс gx-fs и «Свернуть»; вышли — «Экран»',
    fs.asked === true && fs.cls && fs.btn && fs.lbl === 'Свернуть' && fs.after === 'false/Экран', fs);

  console.log('\n[C] выгрузка CSV');
  const csv = await page.evaluate(async () => {
    let txt = null, name = null;
    const origCreate = URL.createObjectURL;
    URL.createObjectURL = blob => { blob.arrayBuffer().then(buf => { txt = new TextDecoder('utf-8', { ignoreBOM: true }).decode(buf); }); return origCreate.call(URL, blob); };   /* text() снял бы метку UTF-8 */
    const origClick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () { name = this.download; };
    window.LIVE = false; await gxExportCsv('agencies');
    await new Promise(r => setTimeout(r, 200));
    HTMLAnchorElement.prototype.click = origClick;
    return { txt, name };
  });
  const lines = (csv.txt || '').split('\r\n');
  ok('CSV агентств: метка UTF-8, 6 записей, разделитель «;», имя файла detroyd_agencies_…csv',
    csv.txt && csv.txt.charCodeAt(0) === 0xFEFF && lines.length === 6 && lines[0].split(';')[0] === '\ufeffАгентство' && /^detroyd_agencies_\d{4}-\d\d-\d\d\.csv$/.test(csv.name), { lines, name: csv.name });
  ok('название «=HYPERLINK("x")» выгружено как текст, а не формула', lines[2] && lines[2].startsWith('"\'=HYPERLINK(""x"")"'), lines[2]);
  ok('«;» и перевод строки — внутри кавычек одной ячейки; «@…» и «+…» — с «\'»',
    lines[3].startsWith('"DTR SYSTEM; отдел\nпродаж";a3;') && lines[4].startsWith("'@DeTroyd System;") && lines[5].startsWith("'+DTR;"), lines.slice(3));
  const ph = await page.evaluate(async () => { await new Promise(r => setTimeout(r, 50)); return 1; });
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(300);
  const mob = await page.evaluate(() => ['gx-fs-btn', 'gx-side-btn'].map(id => getComputedStyle(document.getElementById(id)).display));
  ok('на телефоне нет кнопок «Экран» и «Свернуть панель», и страница не падает', ph && mob.every(d => d === 'none'), mob);
  ok('страница без ошибок', !errs.length, errs);
  await b.close();
  console.log(`\n${pass} ok · ${fail} fail`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
