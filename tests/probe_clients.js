/* probe_clients — раздел «Клиенты» и новый вид кабинета администратора.

   Подменяется только дверь наружу: клиент Supabase (tests/_fake_admin.js — там же список людей).

   На бумаге. 8 владельцев (профили p1–p7, p9), кабинет a8 без профиля, 9 заказов.
   Нур-Ислам: p1 и p2 — один Telegram 1001 → один человек, 2 агентства (a1 до T+20, a2 до T+3) → «Скоро оплата».
   Мираншах: телефон профиля «90 111 22 33» = телефон заказа «+998901112233» → один человек, Telegram взят из заказа.
   Продление o2 оплатил Telegram 7777 — новым человеком он не становится.
   Итого 10 строк: 8 с агентством (Нур-Ислам, Мираншах, Стажёр, Ассистент, Шеф, Режиссёр, Монтажёр, Куратор) и 2 заявки (Логист, Оператор).
   Статусы: Просрочен 1, Скоро оплата 1, Активен 2 (Монтажёр T+12, Куратор T+60), Без срока 1, Триал 1, Заморожен 1, Свой кабинет 1, Заявка 1, Не оплатил 1.
   Плитки: 8 · 3 (2 активных + 1 скоро) · 3 (просрочен, заморожен, без срока) · 2.
   Оплаты Нур-Ислама: o1 и o2 по 249 000 = 498 000 сум; отклонённый o7 в сумму не входит. Куратор — $21. Свой кабинет Режиссёра (999 000) — не выручка.
   CSV: заголовок + 10 строк. */
const { chromium } = require('playwright');
const { ADMIN_FAKE } = require('./_fake_admin.js');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const S = ['growth', 'pulse', 'clients', 'agencies', 'payments', 'tariffs', 'settings'];
const rows = () => [...document.querySelectorAll('.cb-row')].map(r => ({ n: r.querySelector('.who b').textContent, tg: r.querySelector('.tg').textContent, ph: r.querySelector('.fn').textContent, cc: r.querySelector('.cc').textContent, ag: r.querySelector('.ag b').textContent, st: r.querySelector('.st').textContent }));
/* вылезло за экран, мельче 12px, подпись налезла на соседа */
const LOOK = () => { const W = innerWidth, out = [], tiny = [], over = [];
  const held = e => { for (let q = e.parentElement; q && q !== document.body; q = q.parentElement) if (/auto|scroll|hidden|clip/.test(getComputedStyle(q).overflowX) && q.getBoundingClientRect().right <= W + 1) return true; return false; };
  const txt = e => [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
  document.querySelectorAll('#app .main *').forEach(e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); if (!r.width || !r.height || s.visibility === 'hidden' || e.closest('svg,.gr-chart,[aria-hidden="true"]')) return; const nm = String(e.className || e.tagName).slice(0, 26);
    if (r.right > W + 1 && !held(e)) out.push(nm + ':' + Math.round(r.right)); if (txt(e) && parseFloat(s.fontSize) > 0 && parseFloat(s.fontSize) < 12) tiny.push(nm + ':' + s.fontSize); });
  document.querySelectorAll('#content :is(.gr-ch,.card-h,.gr-plan,.gr-k .r1,.set-row),#app .topbar2').forEach(h => { const k = [...h.children].filter(e => e.getBoundingClientRect().width && getComputedStyle(e).position !== 'absolute');
    k.forEach((a, i) => { const x = a.getBoundingClientRect(), y = k[i + 1] && k[i + 1].getBoundingClientRect(); const wide = a.scrollWidth > a.clientWidth + 2 && getComputedStyle(a).overflowX === 'visible' && a.clientWidth; const right = x.left + (wide ? a.scrollWidth : x.width); if (y && right > y.left + 2 && x.bottom > y.top + 2 && y.bottom > x.top + 2 && y.left >= x.left) over.push(a.textContent.trim().slice(0, 20) + ' ↔ ' + k[i + 1].textContent.trim().slice(0, 16)); }); });
  const c = document.getElementById('content'); if (c.scrollWidth > c.clientWidth + 1) out.push('раздел:' + c.scrollWidth + '>' + c.clientWidth);
  return { out: out.slice(0, 4), tiny: [...new Set(tiny)].slice(0, 5), over: over.slice(0, 4) }; };

(async () => {
  const b = await chromium.launch();
  const open = async (w, o) => { const c = await b.newContext(Object.assign({ viewport: { width: w, height: w <= 768 ? 844 : 900 }, isMobile: w <= 768, hasTouch: w <= 768, timezoneId: 'Asia/Tashkent', locale: 'ru-RU', acceptDownloads: true }, o)), p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(String(e).slice(0, 200)));
    await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort()); await p.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(1000);
    p.login = await p.evaluate(() => document.body.classList.contains('g-cl')); await p.evaluate(ADMIN_FAKE); await p.waitForTimeout(400); return p; };
  const p = await open(1440), wait = ms => p.waitForTimeout(ms);

  console.log('\n[К] кто клиент');
  await p.evaluate(() => genNav('clients')); await wait(500);
  const R = await p.evaluate(rows), by = n => R.find(r => r.n.startsWith(n)) || {};
  ok('10 человек: два агентства одного владельца — одна строка, продление чужим Telegram нового клиента не создаёт', R.length === 10 && R.filter(r => r.n === 'Нур-Ислам').length === 1, R.map(r => r.n));
  ok('Нур-Ислам: @detroyd_system, +998 90 123 45 67, Узбекистан, 2 агентства, «Скоро оплата»', same(by('Нур-Ислам'), { n: 'Нур-Ислам', tg: '@detroyd_system', ph: '+998 90 123 45 67', cc: 'Узбекистан', ag: '2', st: 'Скоро оплата' }), by('Нур-Ислам'));
  ok('Мираншах узнан по телефону: Telegram из первого заказа, «Просрочен»', by('Мираншах').tg === '@miranshah_test' && by('Мираншах').st === 'Просрочен' && by('Мираншах').ag === '1', by('Мираншах'));
  const st = R.reduce((o, r) => { o[r.n.split(' ')[0]] = r.st; return o; }, {});
  ok('статусы: Стажёр заморожен, Ассистент на триале, Шеф без срока, Режиссёр — свой кабинет, Монтажёр и Куратор активны, Логист — заявка, Оператор не оплатил',
    st['Стажёр'] === 'Заморожен' && st['Ассистент'] === 'Триал' && st['Шеф'] === 'Без срока' && st['Режиссёр'] === 'Свой кабинет' && st['Монтажёр'] === 'Активен' && st['Куратор'] === 'Активен' && st['Логист'] === 'Заявка' && st['Оператор'] === 'Не оплатил', st);
  ok('нет данных — так и написано: у Монтажёра Telegram и контакты «не указан»; страна Шефа — по коду телефона', by('Монтажёр').tg === 'не указан' && by('Монтажёр').ph === 'не указан' && by('Шеф').cc === 'Таджикистан', [by('Монтажёр'), by('Шеф')]);
  await wait(1500);   // числа в плитках досчитываются
  const T = await p.evaluate(() => [...document.querySelectorAll('.cb-tile .v')].map(x => x.textContent));
  ok('плитки: 8 клиентов с агентством, 3 активных, 3 требуют внимания, 2 заявки', same(T, ['8', '3', '3', '2']), T);
  ok('в меню у «Клиентов» — 10', await p.evaluate(() => document.getElementById('nav-cb-ct').textContent) === '10');
  const X = await p.evaluate(() => ({ b: document.querySelectorAll('.cb-row .who b b').length, xss: window.__xss, on: document.querySelectorAll('.cb-page [onmouseover]').length, bad: [...document.querySelectorAll('.cb-page a')].filter(a => !/^(https:\/\/t\.me\/[A-Za-z0-9_]+|tel:\+\d+)$/.test(a.getAttribute('href'))).length }));
  ok('имя с разметкой — текст; подделанный Telegram не показан; ссылки — только t.me и tel', !X.b && !X.xss && !X.on && !X.bad && by('Шеф').tg === 'не указан' && R.some(r => r.n === 'Ассистент <b>1</b>'), X);

  console.log('\n[П] поиск, фильтры, порядок');
  const names = () => p.evaluate(() => [...document.querySelectorAll('.cb-row .who b')].map(x => x.textContent)), q = async v => { await p.fill('.cb-q input', v); await wait(200); return names(); };
  ok('поиск по @telegram, по цифрам телефона и по названию агентства', same(await q('@detroyd'), ['Нур-Ислам']) && same(await q('111-22'), ['Мираншах']) && (await q('detroyd smart')).length === 3, await names());
  await q('нет такого'); ok('ничего не нашли — кнопка «Сбросить» возвращает всех', await p.evaluate(() => /Никого не нашли/.test(document.querySelector('.cb-list').textContent)));
  await p.click('[data-cbgo="reset"]'); ok('после сброса снова 10 и пустой поиск', (await names()).length === 10 && await p.inputValue('.cb-q input') === '');
  await p.click('[data-cbst="active"]'); await wait(100); ok('фильтр «Активен» — Куратор и Монтажёр', same((await names()).sort(), ['Куратор', 'Монтажёр']), await names());
  await p.click('[data-cbst="all"]'); await p.evaluate(() => { const s = document.querySelector('[data-cbsel="cc"]'); s.value = 'KG'; s.dispatchEvent(new Event('change', { bubbles: true })); });
  ok('страна Кыргызстан — Оператор и Стажёр', same((await names()).sort(), ['Оператор', 'Стажёр']), await names());
  await p.evaluate(() => { let s = document.querySelector('[data-cbsel="cc"]'); s.value = 'all'; s.dispatchEvent(new Event('change', { bubbles: true })); s = document.querySelector('[data-cbsel="sort"]'); s.value = 'ag'; s.dispatchEvent(new Event('change', { bubbles: true })); });
  ok('«Больше агентств» — первым Нур-Ислам', (await names())[0] === 'Нур-Ислам', await names());
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-cbgo="csv"]')]); const csv = require('fs').readFileSync(await dl.path(), 'utf8').replace(/^\uFEFF/, '').trim().split(/\r?\n/);
  ok('CSV: заголовок и 10 строк; у Нур-Ислама 2 агентства и 498000 сум', csv.length === 11 && csv.some(l => l.startsWith('Нур-Ислам;') && l.includes(';2;') && l.includes('498000')), csv.slice(0, 3));

  console.log('\n[О] карточка');
  await p.evaluate(() => [...document.querySelectorAll('.cb-row')].find(r => /Нур/.test(r.textContent)).click()); await wait(600);
  const C = await p.evaluate(() => { const d = document.getElementById('drawer'); return { on: d.classList.contains('on'), ag: d.querySelectorAll('.cb-ag').length, sum: [...d.querySelectorAll('h4')].pop().textContent.replace(/[\s\u00a0\u202f]/g, ' '), pay: d.querySelectorAll('.cb-pay').length, wr: d.querySelector('.cb-act a').getAttribute('href') }; });
  ok('карточка: 2 агентства, 3 заказа, оплачено 498 000 сум (отклонённый не в счёт), «Написать» ведёт в его Telegram', C.on && C.ag === 2 && C.pay === 3 && /498 000 сум/.test(C.sum) && C.wr === 'https://t.me/detroyd_system', C);
  await p.evaluate(() => closeDrawer()); const own = await p.evaluate(() => { cbCard(CB.rows.find(c => c.name === 'Режиссёр').id); const h = [...document.querySelectorAll('#drawer h4')].pop(), n = document.querySelectorAll('#drawer .cb-pay').length; closeDrawer(); return h.textContent === 'Оплаты' && n === 1; });
  ok('оплата своего кабинета в сумму клиента не попадает', own);
  await p.evaluate(() => { const r = document.querySelector('.cb-row'); r.focus(); }); await p.keyboard.press('Enter'); await wait(300);
  ok('строку можно открыть с клавиатуры', await p.evaluate(() => document.getElementById('drawer').classList.contains('on'))); await p.evaluate(() => closeDrawer());

  console.log('\n[Ж] живые данные');
  await wait(1500);
  const live = await p.evaluate(async () => { const el = document.querySelector('.cb-page'); el.querySelector('input').value; __DB.profiles.push({ id: 'p10', agency_id: 'a8', role: 'agency_owner', full_name: 'Монтажёр', phone: '+998 97 700 00 00', created_at: new Date().toISOString() }); await cbLoad(true); cbPaint(); return { same: el === document.querySelector('.cb-page'), fx: document.getElementById('content').classList.contains('cl-enter'), n: document.querySelectorAll('.cb-row').length, ph: [...document.querySelectorAll('.cb-row')].find(r => /Монтажёр/.test(r.textContent)).querySelector('.fn').textContent }; });
  ok('появился телефон — строка обновилась на месте: страница та же, анимация не повторяется, человек не раздвоился', live.same && !live.fx && live.n === 10 && live.ph === '+998 97 700 00 00', live);
  const er = await p.evaluate(async () => { window.__fail = 'profiles'; await cbLoad(true); cbPaint(); const keep = document.querySelectorAll('.cb-row').length; CB.rows = null; await cbOpen(true); const t = document.querySelector('.cb-list').textContent; window.__fail = ''; document.querySelector('[data-cbgo="retry"]').click(); await new Promise(r => setTimeout(r, 300)); return { keep, t, after: document.querySelectorAll('.cb-row').length }; });
  ok('связь пропала — прежний список остаётся; пустой раздел честно говорит об ошибке, «Повторить» загружает 10', er.keep === 10 && /Не удалось загрузить/.test(er.t) && er.after === 10, er);
  const cmd = await p.evaluate(() => { cmdkOpen(); const e = [...document.querySelectorAll('#cmdk .cmdk-it')].map(x => x.textContent); document.getElementById('cmdk-q').value = 'miranshah'; cmdkFilter(); const t = document.querySelector('#cmdk .cmdk-it').textContent; const bg = getComputedStyle(document.querySelector('#cmdk .cmdk-box')).backgroundColor; cmdkClose(); return { n: e.length, t, solid: !/rgba\(.*, 0(\.\d+)?\)$/.test(bg), bg }; });
  ok('поиск Ctrl+K: без запроса — 7 разделов, «miranshah» находит клиента; окно непрозрачное', cmd.n >= 7 && /Мираншах/.test(cmd.t) && cmd.solid, cmd);

  console.log('\n[В] вид');
  const V = await p.evaluate(async () => { document.querySelectorAll('.app').forEach(x => x.classList.remove('on')); document.getElementById('app-ag').classList.add('on'); window.dispatchEvent(new Event('resize')); await new Promise(r => setTimeout(r, 500)); const ag = document.body.className; document.getElementById('app-ag').classList.remove('on'); document.getElementById('app-cl').classList.add('on'); window.dispatchEvent(new Event('resize')); await new Promise(r => setTimeout(r, 500)); const cl = document.body.className; document.getElementById('app-cl').classList.remove('on'); document.getElementById('app').classList.add('on'); window.dispatchEvent(new Event('resize')); await new Promise(r => setTimeout(r, 500)); return { ag, cl, gen: document.body.className }; });
  ok('стекло администратора — только у него: на входе, у агентства и у клиента класса g-cl нет', !p.login && !/g-cl/.test(V.ag) && !/g-cl/.test(V.cl) && /g-cl/.test(V.gen), V);
  const act = await p.evaluate(async () => { const o = {}; for (const m of ['agencies', 'tariffs', 'settings', 'pulse']) { await genNav(m); await new Promise(r => setTimeout(r, 200)); o[m] = [...document.querySelectorAll('#app .ga-act button')].map(x => x.textContent.trim()); } return o; });
  ok('кнопка раздела — в шапке и только своя: «Новое агентство», «Новый тариф», «Сохранить», у «Обзора» её нет', same(act, { agencies: ['Новое агентство'], tariffs: ['Новый тариф'], settings: ['Сохранить'], pulse: [] }), act);
  await p.evaluate(() => genNav('agencies')); await wait(1600);
  ok('повторная отрисовка того же раздела анимацию не проигрывает', await p.evaluate(async () => { await genNav('agencies'); return !document.getElementById('content').classList.contains('cl-enter'); }));
  ok('ошибок JavaScript нет', p.errs.length === 0, p.errs);
  await p.context().close();

  for (const w of [320, 390, 768, 900, 1024, 1280, 1440, 1920]) { const x = await open(w), bad = [];
    for (const m of S) { await x.evaluate(m => genNav(m), m); await x.waitForTimeout(650); const l = await x.evaluate(LOOK); if (l.out.length || l.tiny.length || l.over.length) bad.push({ m, ...l }); }
    ok(w + ' px: во всех 7 разделах ничего не вылезает, не налезает и не мельче 12 px', !bad.length && !x.errs.length, bad.concat(x.errs));
    if (w === 390) { await x.evaluate(() => genNav('clients')); await x.waitForTimeout(400); await x.evaluate(() => document.querySelector('.cb-row').click()); await x.waitForTimeout(700);
      const t = await x.evaluate(() => { const d = document.getElementById('drawer'); return !!document.elementFromPoint(195, 420).closest('#drawer') && d.scrollWidth <= d.clientWidth; }); await x.tap('#drawer .x');
      ok('телефон: карточка клиента лежит поверх затемнения и закрывается касанием крестика', t && await x.evaluate(() => !document.getElementById('drawer').classList.contains('on'))); }
    await x.context().close(); }
  const rm = await open(1440, { reducedMotion: 'reduce' }); await rm.evaluate(() => genNav('clients')); await rm.waitForTimeout(100);
  ok('«Уменьшить движение»: строки появляются сразу', await rm.evaluate(() => [...document.querySelectorAll('.cb-row')].every(r => getComputedStyle(r).opacity === '1')));
  await b.close(); console.log('\n' + pass + ' ok · ' + fail + ' fail'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
