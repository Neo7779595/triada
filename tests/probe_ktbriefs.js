/* probe_ktbriefs — сводки Нусайбы: окно на компьютере (список, настройка, пример, «Пришли»), реплика в шапке и текст в Telegram.
   База подменена (kn_fake.js): права, расписание и сам состав сводок проверяет tests/db/test_task_kitten_briefs.sql.
   Охраняет: сотрудник не видит настроек о команде; в базу уходит ровно то, что отмечено; пример считает база, старый ответ новый не
   перебивает; чужой текст не исполняется; окно не выпускает клавиатуру и возвращает фокус; на телефоне его нет. */
const path = require('path'); const { pathToFileURL } = require('url');
const { chromium } = require('playwright'); const { NOW, OP_FAKE } = require('./op_fake'); const { setup } = require('./_fake_agency'); const { KN_FAKE } = require('./kn_fake');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const KS = { fish: 12, xp: 3, level: 1, look: { house: 'felt', food: 'dry', toy: 'ball', wear: 'none', coat: 'auto' }, freq: 'mid', got: 0, items: [], today: { closed: 1, wait: 1, cap: 5, news: 1, news_ok: false, feed: true, play: false, done: false, gift: false }, week: { n: 3, ready: false }, goal: { n: 4, target: 20 } };
(async () => {
  const b = await chromium.launch(), errs = [];
  const open = async (o = {}) => { const p = await (await b.newContext({ viewport: { width: o.w || 1440, height: 900 }, timezoneId: 'Asia/Tashkent' })).newPage(); p.on('pageerror', e => errs.push(String(e).slice(0, 200)));
    await p.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(1000); await p.evaluate(setup, { projects: 3, tasks: 2, ops: 10 });
    await p.evaluate(S => { localStorage.clear(); SB.rpc = async f => ({ data: /^kitten_(home|freq)/.test(f) ? S : null, error: null }); document.getElementById('page-login').classList.add('hidden'); window.wait = ms => new Promise(r => setTimeout(r, ms)); }, KS);
    await p.evaluate(OP_FAKE, NOW); await p.evaluate(KN_FAKE, o); await p.evaluate(async o => { if (o.fail) __KS.fail = 1; OP.loaded = false; const me = window.ME; window.tMe = () => me; agNav('planner'); if (!o.say) KT.told('sum'); KT.home(); if (!o.enter) await KN.load(); }, o); await p.waitForTimeout(400); return p; };
  const last = (p, f) => p.evaluate(f => (__kn.filter(x => x[0] === f).pop() || [])[1], f), T = (p, q) => p.evaluate(q => (document.querySelector('#kn ' + q) || {}).innerText || '', q);

  console.log('[1] руководитель');
  let p = await open({ mgr: 1, linked: 1 }); await p.click('#kt-btn'); await p.waitForTimeout(400);
  ok('в панели Нусайбы — вход в сводки и чем они заняты', /Мои сводки\s*План на день: будни, 09:00 и ещё 1/.test(await p.evaluate(() => document.querySelector('.kt-kn').innerText)), await p.evaluate(() => document.querySelector('.kt-kn').innerText));
  await p.click('.kt-kn'); await p.waitForTimeout(700);
  ok('окно открылось, панель свернулась, фокус внутри', await p.evaluate(() => !!document.getElementById('kn') && !document.querySelector('.kt-pan.on') && document.getElementById('kn').contains(document.activeElement)));
  ok('слева две сводки, справа пример с разделами по важности', /План на день\s*Будни, 09:00, Telegram\s*Загрузка команды\s*Пн, 09:30/.test(await T(p, '.kn-l')) && /План на 14 декабря\s*Просрочено\s*Созвон с юристом по аренде\s*срок был 13 декабря\s*Срочно и важно\s*Съёмка рилс, 3 ролика\s*DeTroyd Smart · в 15:00 · сложная\s*Остальное на сегодня/.test(await T(p, '.kn-r')), [await T(p, '.kn-l'), await T(p, '.kn-r')]);
  ok('название с разметкой показано как текст', await p.evaluate(() => /Макеты сторис <b>/.test(document.querySelector('#kn .kn-r').innerText) && !document.querySelector('#kn .kn-r b b')));
  await p.click('#kn [data-k=days][data-v="1"]'); await p.click('#kn [data-k=days][data-v="6"]'); await p.click('#kn [data-k=show][data-v=diff]'); await p.click('#kn [data-k=who][data-v=pick]'); await p.click('#kn [data-k=people][data-v=u2]'); await p.selectOption('#kn [data-hh]', '14'); await p.selectOption('#kn [data-mm]', '35'); await p.click('#kn [data-save]'); await p.waitForTimeout(300);
  const SV = await last(p, 'kitten_brief_save'); ok('в базу ушло ровно отмеченное: вт–сб, 14:35, выбран Мираншах, со сложностью', SV && SV.p_id === 'b1' && JSON.stringify([SV.p.days, SV.p.at, SV.p.who, SV.p.people, SV.p.show]) === '[[2,3,4,5,6],"14:35","pick",["u2"],["over","today","prio","diff"]]', SV);
  ok('сказано, когда придёт следующая; список слева обновился', /Сохранено\. Следующая — 15 декабря, 09:00/.test(await T(p, '.kn-m')) && /Вт, Ср, Чт, Пт, Сб, 14:35/.test(await T(p, '.kn-l')), [await T(p, '.kn-m'), await T(p, '.kn-l')]);
  await p.focus('#kn [data-save]'); await p.keyboard.press('Enter'); await p.waitForTimeout(300); ok('сохранил с клавиатуры — фокус остался на кнопке, Esc и Tab работают', await p.evaluate(() => document.activeElement === document.querySelector('#kn [data-save]')));
  await p.click('#kn [data-k=at][data-v="09:00"]'); await p.selectOption('#kn [data-hh]', '09'); await p.selectOption('#kn [data-mm]', '30'); await p.click('#kn [data-save]'); await p.waitForTimeout(200); ok('09:30 выбирается сразу: другой час 09, минуты 30', (await last(p, 'kitten_brief_save')).p.at === '09:30' && /09:30/.test(await T(p, '.kn-l')), await T(p, '.kn-l'));
  ok('медленное сохранение не уводит с другой сводки', await p.evaluate(async () => { const r0 = SB.rpc; SB.rpc = async (f, a) => { if (f === 'kitten_brief_save') await wait(400); return r0(f, a); }; document.querySelector('#kn [data-save]').click(); await wait(50); document.querySelector('#kn [data-b=b2]').click(); await wait(20); document.querySelector('#kn [data-k=days][data-v="5"]').click(); await wait(700); SB.rpc = r0;
    const r = document.querySelector('#kn .kn-i.on [data-b]').dataset.b === 'b2' && document.querySelector('#kn [data-k=days][data-v="5"]').getAttribute('aria-pressed') === 'true'; document.querySelector('#kn [data-b=b1]').click(); await wait(300); return r; }));
  for (const d of [2, 3, 4, 5, 6]) await p.click(`#kn [data-k=days][data-v="${d}"]`); await p.click('#kn [data-save]'); await p.waitForTimeout(200);
  ok('без дней не сохраняется и понятно почему', (await T(p, '.kn-m')) === 'Выберите хотя бы один день.');
  await p.click('#kn [data-b=b2]'); await p.waitForTimeout(500); const LD = await T(p, '.kn-r');
  ok('загрузка: люди от тяжёлого к лёгкому, полосы по сложности, свободный назван', /Мираншах\s*4 задачи\s*Просрочено: 1 · На сегодня: 2\s*Нур-Ислам\s*3 задачи[\s\S]*Стажёр\s*2 задачи[\s\S]*Режиссёр\s*0 задач\s*Свободен/.test(LD) && await p.evaluate(() => { const w = [...document.querySelectorAll('#kn .kn-p')].map(e => [...e.querySelectorAll('u')].map(u => u.className + parseFloat(u.style.width))); return JSON.stringify(w) === '[["hard50","mid25","easy25"],["hard25","easy25","none25"],["easy50"],[]]'; }), LD);
  await p.click('#kn [data-sw=b2]'); await p.waitForTimeout(200); ok('выключатель в списке выключает только эту сводку', (await last(p, 'kitten_brief_save')).p.on === false && await p.evaluate(() => __KS.list.map(b => b.on).join() === 'true,false'));
  await p.click('#kn [data-new]'); await p.click('#kn [data-k=kind][data-v=busy]'); await p.waitForTimeout(500);
  ok('новая «Кто чем занят»: у кого что в работе, лишних настроек нет', /Съёмка рилс, 3 ролика\s*DeTroyd Smart · идёт таймер/.test(await T(p, '.kn-r')) && !(await p.$('#kn [data-k=show]')) && !(await p.$('#kn [data-k=who][data-v=me]')), await T(p, '.kn-r'));
  await p.click('#kn [data-save]'); await p.waitForTimeout(200); ok('новая добавилась третьей', await p.evaluate(() => __KS.list.length === 3 && __KS.list[2].kind === 'busy' && __KS.list[2].who === 'team'));
  await p.click('#kn [data-del]'); await p.waitForTimeout(100); const q1 = await p.evaluate(() => [__KS.list.length, document.querySelector('#kn [data-del]').innerText]); await p.click('#kn [data-del]'); await p.waitForTimeout(200);
  ok('удаление — со второго нажатия', q1.join() === '3,Точно удалить?' && await p.evaluate(() => __KS.list.length === 2), q1);
  await p.click('#kn [data-b=b1]'); await p.waitForTimeout(200); await p.click('#kn [data-k=days][data-v="1"]'); await p.click('#kn [data-send]'); await p.waitForTimeout(300);
  ok('«Прислать сейчас»: ушла одна, видна в «Пришли», про Telegram сказано честно', (await last(p, 'kitten_brief_try')).p_send === true && /Пришли в кабинет\s*План на день\s*Сегодня, /.test(await T(p, '.kn-l')) && /В Telegram придёт в течение 5 минут/.test(await T(p, '.kn-m')), [await T(p, '.kn-l'), await T(p, '.kn-m')]);
  await p.click('#kn [data-k=tg]'); await p.click('#kn [data-send]'); await p.waitForTimeout(300); const M1 = await T(p, '.kn-m'); await p.click('#kn [data-k=tg]');
  ok('Telegram не отмечен — сказано, что сводка только в кабинете и как получить её в Telegram', /в кабинете, в списке слева\. Нужна и в Telegram\? Отметьте его/.test(M1) && (await last(p, 'kitten_brief_try')).p.tg !== undefined, M1);
  /* пример: медленный старый ответ не должен затереть новый */
  const RC = await p.evaluate(async () => { const r0 = SB.rpc; let n = 0; SB.rpc = async (f, a) => { if (f === 'kitten_brief_try') { const k = ++n; await wait(k === 1 ? 900 : 50); return { data: { data: { kind: 'plan', day: '2026-12-14', who: 'me', n: 1, sec: [{ k: 'today', n: 1, items: [{ id: 'z', t: 'Ответ ' + k }] }] } }, error: null }; } return r0(f, a); };
    document.querySelector('#kn [data-k=show][data-v=stale]').click(); await wait(350); document.querySelector('#kn [data-k=show][data-v=stale]').click(); await wait(1300); SB.rpc = r0; return document.querySelector('#kn .kn-r').innerText; });
  ok('старый медленный ответ новый пример не затирает', /Ответ 2/.test(RC) && !/Ответ 1/.test(RC), RC);
  const TB = await p.evaluate(async () => { const f = [...document.querySelectorAll('#kn button:not(:disabled),#kn select')].filter(b => b.getClientRects().length); f[f.length - 1].focus(); return f.length; }); await p.keyboard.press('Tab');
  ok('Tab из окна не выходит', TB > 10 && await p.evaluate(() => document.getElementById('kn').contains(document.activeElement)));
  await p.keyboard.press('Escape'); await p.waitForTimeout(100); ok('Esc закрывает окно', await p.evaluate(() => !document.getElementById('kn')));
  await p.evaluate(() => KN.open()); await p.waitForTimeout(600); await p.click('#kn [data-task=t4]'); await p.waitForTimeout(900);
  ok('нажали на задачу в примере — открылась она, окно закрыто', await p.evaluate(() => !document.getElementById('kn') && !!document.querySelector('.ov.on,#ov-op.on,.op-ov.on,[role=dialog]')), await p.evaluate(() => [...document.querySelectorAll('.ov.on,[role=dialog]')].map(e => e.id)));
  await p.context().close();

  p = await open({ mgr: 1, linked: 1, off: 1 }); await p.evaluate(() => KN.open()); await p.waitForTimeout(600); ok('согласия на Telegram нет — не обещаем, что придёт', /Начнёт приходить в личный чат с ботом, когда сохраните/.test(await T(p, '.kn-f')), await T(p, '.kn-f')); await p.context().close();

  console.log('[2] сотрудник и сбой');
  p = await open({}); await p.evaluate(() => KN.open()); await p.waitForTimeout(600);
  ok('сотруднику — только его план: ни команды, ни выбора людей', !(await p.$('#kn [data-k=kind]')) && !(await p.$('#kn [data-k=who]')) && !!(await p.$('#kn [data-k=show]')));
  ok('Telegram не подключён — кнопка неактивна и сказано, что делать', await p.evaluate(() => document.querySelector('#kn [data-k=tg]').disabled) && /Telegram не подключён\. Подключите его в профиле/.test(await T(p, '.kn-f')));
  await p.evaluate(() => { __KS.fail = 1; }); await p.click('#kn [data-save]'); await p.waitForTimeout(200); ok('база не ответила — настройки на месте, сказано попробовать ещё', /Не получилось\. Проверьте интернет/.test(await T(p, '.kn-m')) && !!(await p.$('#kn [data-save]:not(:disabled)'))); await p.context().close();
  p = await open({ fail: 1 }); await p.click('#kt-btn'); await p.waitForTimeout(400); ok('сводки не загрузились — вход на месте и говорит об этом, панель работает', /Не загрузились\. Нажмите, чтобы повторить/.test(await p.evaluate(() => (document.querySelector('.kt-kn') || {}).innerText || '')) && !!(await p.$('.kt-pan.on')));
  await p.evaluate(() => { __KS.fail = 0; }); await p.click('.kt-kn'); await p.waitForTimeout(500); ok('нажали — загрузились', /План на день/.test(await T(p, '.kn-l'))); await p.context().close();
  /* вход в кабинет: сводки спрашиваем сразу, карточка стоит с первого открытия, ответ дописывает строку сам */
  p = await open({ mgr: 1, slow: 900, enter: 1 }); const EN = await p.evaluate(async () => { const a = document.getElementById('app-ag'); a.classList.remove('on'); await wait(100); __kn.length = 0; a.classList.add('on'); await wait(60); const asked = __kn.filter(x => x[0] === 'kitten_briefs_home').length; document.querySelector('#kt-btn').click(); await wait(100); const t = () => (document.querySelector('.kt-kn') || {}).innerText || '', a1 = t(); await wait(1300); return { asked, a1, a2: t(), n: __kn.filter(x => x[0] === 'kitten_briefs_home').length }; });
  ok('вошёл и сразу открыл Нусайбу: «Мои сводки» уже есть, через миг сами дописали расписание; запрос один', EN.asked === 1 && EN.n === 1 && /Мои сводки\s*Загружаются…/.test(EN.a1) && /План на день: будни, 09:00/.test(EN.a2), EN); await p.context().close();
  p = await open({ enter: 1 }); ok('связь пропала на входе — повторяет сама, без нажатий', await p.evaluate(async () => { const a = document.getElementById('app-ag'); a.classList.remove('on'); await wait(100); __KS.fail = 1; a.classList.add('on'); await wait(300); __KS.fail = 0; document.querySelector('#kt-btn').click(); const b = (document.querySelector('.kt-kn') || {}).innerText; await wait(2600); return /Не загрузились/.test(b) && /План на день/.test(document.querySelector('.kt-kn').innerText); })); await p.context().close();
  p = await open({ mgr: 1, w: 800 }); ok('на узком экране окна и входа в него нет', await p.evaluate(async () => { await KN.open(); KT.panel('news'); await wait(300); const e = document.querySelector('.kt-kn'); return !document.getElementById('kn') && (!e || !e.getClientRects().length); })); await p.context().close();

  console.log('[3] Нусайба говорит сама');
  p = await open({ say: 1, runs: [{ id: 'r1', brief: 'b1', at: new Date().toISOString(), seen: false, data: { kind: 'plan', day: '2026-12-14', who: 'me', n: 5, sec: [{ k: 'over', n: 2, items: [] }, { k: 'urgent_important', n: 1, items: [] }] } }] });
  await p.waitForFunction(() => /План на день: 5 задач/.test((document.querySelector('.kt-talk') || {}).textContent || ''), null, { timeout: 15000 }).catch(() => {}); const SY = await p.evaluate(() => (document.querySelector('.kt-talk') || {}).textContent || '');
  ok('вышла новая сводка — говорит коротко: сколько задач, просрочено, срочно и важно', SY === 'План на день: 5 задачПросрочено: 2.Срочно и важно: 1.Открыть', SY);
  await p.evaluate(() => { const x = [...document.querySelectorAll('.kt-talk button')].find(b => b.textContent === 'Открыть'); if (x) x.click(); }); await p.waitForTimeout(500);
  ok('«Открыть» показывает именно её, она отмечена прочитанной', /Пришла: сегодня, /.test(await T(p, '.kn-r')) && await p.evaluate(() => __kn.some(x => x[0] === 'kitten_brief_seen' && x[1].p_ids[0] === 'r1')), await T(p, '.kn-r'));
  await p.keyboard.press('Escape'); ok('второй раз ту же не повторяет', await p.evaluate(() => KN.fresh() === null)); await p.context().close();

  console.log('[4] Telegram');
  const C = await import(pathToFileURL(path.join(__dirname, '../supabase/functions/tg-planner/card.mjs')).href), X = t => t.replace(/<[^>]+>/g, '');
  const t1 = C.briefText({ kind: 'plan', day: '2026-12-28', who: 'me', n: 12, sec: [{ k: 'over', n: 1, items: [{ t: 'Аренда <b>', d: '2026-12-27' }] }, { k: 'urgent_important', n: 1, items: [{ t: 'Съёмка', tm: '15:00', d: '2026-12-28', p: 'DeTroyd Smart', df: 'hard' }] }, { k: 'neither', n: 10, items: [{ t: 'Звонок', d: '2026-12-28' }] }] });
  ok('план: просрочено со сроком, время впереди, сложность, «…и ещё 9»; разметка из названия экранирована', X(t1).includes('План на 28 декабря') && t1.includes('Аренда &lt;b&gt; — <i>27 декабря</i>') && t1.includes('<b>15:00</b>  Съёмка <i>· DeTroyd Smart</i> — <i>сложная</i>') && t1.includes('…и ещё 9'), t1);
  const t2 = C.briefText({ kind: 'load', day: '2026-12-28', people: [{ nm: 'Мираншах', n: 6, hard: 1, mid: 1, easy: 1, none: 3, over: 1 }, { nm: 'Шеф', n: 0 }] });
  ok('загрузка: «6 задач (сложных 1, средних 1, простых 1, без сложности 3), просрочено 1», свободен', X(t2).includes('Мираншах: 6 задач (сложных 1, средних 1, простых 1, без сложности 3), просрочено 1') && X(t2).includes('Шеф: свободен'), t2);
  const t3 = C.briefText({ kind: 'busy', day: '2026-12-28', people: [{ nm: 'Стажёр', n: 2, now: [{ t: 'КП', run: true }] }, { nm: 'Мираншах', n: 1, now: [] }] }); ok('кто чем занят', X(t3).includes('Стажёр: КП (идёт таймер)') && X(t3).includes('Мираншах: в работе ничего, открыто 1 задача'), t3);
  const big = C.briefText({ kind: 'plan', day: '2026-12-28', who: 'team', sec: ['over', 'urgent_important', 'important', 'urgent', 'neither', 'soon', 'stale'].map(k => ({ k, n: 40, items: Array.from({ length: 8 }, () => ({ t: 'Я&'.repeat(50), d: '2026-12-27', days: 9, w: ['Мираншах', 'Нур-Ислам'] })) })) });
  ok('огромная сводка влезает в сообщение, теги закрыты', big && big.length <= 4096 && (big.match(/<blockquote>/g) || []).length === (big.match(/<\/blockquote>/g) || []).length, big && big.length);
  ok('пустая и битая сводка не отправляется; в журнал — только числа', C.briefText(null) === null && C.briefText({ kind: 'plan', sec: [] }) === null && C.buildText({ kind: 'brief', data: { kind: 'x' } }) === null && JSON.stringify(C.logRow({ kind: 'brief', profile_id: 'u', chat_id: '1', data: { kind: 'plan', n: 5, sec: [{ k: 'over', items: [{ t: 'Тайна' }] }] } }, { ok: true }).payload) === '{"profile_id":"u","day":null,"brief":"plan","tasks":5}');
  ok('бот: сводки — каждые 5 минут, прежняя утренняя — раз в час', JSON.stringify([1, 6, 11, 56].map(m => C.briefFns(m).length)) === '[1,2,1,1]' && C.briefFns(5).length === 2);
  ok('ошибок страницы нет', !errs.length, errs.slice(0, 3));
  await b.close(); console.log('\n──────── ' + pass + ' ok · ' + fail + ' fail ────────'); process.exit(fail ? 1 : 0);
})();
