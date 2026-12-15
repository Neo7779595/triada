/* probe_oppomo — новая Планёрка, этап 4б: помодоро, порядок плана и «убрать из плана» в «Моём дне» (артборд Pomo).

   База — op_fake.js: понедельник 14.12.2026 12:00 (Ташкент) = 07:00Z, вошёл Нур-Ислам (u1). Время двигаем OP.nowOverride.
   Посчитано на бумаге:
     план — «Съёмка рилс» (t4, срок сегодня) и «Запуск кампании» (t6, идёт обычный таймер с 10:35:50, в плане с 1024);
     «25» у запуска: сначала пауза обычного таймера (1:24:10 = 5050 с), потом помидор 25 мин с 07:00Z — в шапке 25:00;
     через 10 мин — 15:00; пауза — «осталось 15:00», время задачи проекта считает база (кабинет шлёт только остановку);
     ▶ — помидор на остаток: 15 мин; через 15 мин 1 с — помидор готов, перерыв 5 минут: в шапке 4:59, звук;
     «Ещё помидор» — снова 25:00; ■ — остановка без перерыва;
     помидор кончился, пока нас не было (через 30 мин) — без перерыва, «засчитано 25 мин»;
     дело агентства «Пакет документов» (t1): «+» в план (2048), «25» — «В работу» с помидором одной записью;
     порядок: у тендера ↑ — [съёмка, тендер, запуск]: позиции 1024 съёмке (её записи ещё не было) и 3072 запуску, тендер — на месте (2048). */
const { chromium } = require('playwright');
const { NOW, OP_FAKE } = require('./op_fake');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 }, timezoneId: 'Asia/Tashkent' });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(() => { try { localStorage.setItem('pl-ops-view:u1', 'day'); localStorage.removeItem('pl-ops-pomo:u1'); } catch (_) {} });
  await page.evaluate(OP_FAKE, NOW);
  await page.evaluate(() => { window.__snd = 0; window.plTimerSound = () => { window.__snd++; };
    OP_IO.moveProject = async (t, status) => { __calls.push(['moveProject', t.id, status]); const x = __db.tasks.find(y => y.id === t.id);
      x.status = status; x.board_column_id = __db.cols.find(c => c.status === status).id; x.timer_started = status === 'active' ? new Date(OP.nowOverride).toISOString() : null; if (!x.timer_started) x.timer_plan_sec = null;
      x.completed_at = status === 'done' ? new Date(OP.nowOverride).toISOString() : null; }; });
  await page.waitForTimeout(300);
  const calls = (k) => page.evaluate((k) => __calls.filter(c => c[0] === k), k);
  const seq = () => page.evaluate(() => __calls.map(x => x[0] + ':' + (x[1] && x[1].id || x[1] || '')).join());
  const reset = () => page.evaluate(() => { __calls.length = 0; window.__toasts = []; });
  const toasts = () => page.evaluate(() => window.__toasts || []);
  const at = (min, sec) => page.evaluate(([m, s]) => { OP.nowOverride = new Date(new Date('2026-12-14T07:00:00Z').getTime() + m * 60000 + (s || 0) * 1000).toISOString(); opTick(); }, [min, sec]);
  const P = () => page.evaluate(() => { const w = document.querySelector('#content-ag .op-wrap'); const tm = w && w.querySelector('.op-tmr');
    const t = e => { if (!e) return ''; const w2 = document.createTreeWalker(e, NodeFilter.SHOW_TEXT), out = []; let n; while ((n = w2.nextNode())) { const x = n.textContent.trim(); if (x) out.push(x); } return out.join(' '); };
    return { cls: tm ? tm.className : '', txt: t(tm), mq: !!(tm && tm.querySelector('.op-tmr-l.mq')),
      plan: Array.from(w.querySelectorAll('.op-day-plan .op-prow')).map(r => ({ id: r.dataset.tid, pomo: t(r.querySelector('.op-pomo')), play: t(r.querySelector('.op-play')), unplan: !!r.querySelector('.op-unplan'), grip: !!r.querySelector('button.op-grip') })) }; });
  const settle = () => page.waitForTimeout(200);

  console.log('[Р] строка плана');
  let d = await P();
  ok('у открытых строк — «25» и ▶; у идущего обычного таймера — «25» и ❚❚; ⋮⋮ нет — сроки разные (15:00 и 18:00), порядок задан ими', d.plan.map(r => r.id).join() === 't4,t6' && d.plan.every(r => !r.grip)
    && d.plan[0].pomo === '25' && d.plan[0].play === '▶' && d.plan[1].pomo === '25' && d.plan[1].play === '❚❚', d.plan);

  console.log('[П] помидор');
  await reset(); await page.click('.op-prow[data-tid="t6"] .op-pomo'); await settle(); d = await P();
  ok('«25» у запуска: пауза обычного таймера (5050 с в задачу и журнал), потом помидор 25 мин с 07:00Z',
    (await seq()) === 'taskTime:t6,projPatch:t6,logWork:[object Object],taskTime:t6,projPatch:t6'
    && JSON.stringify((await calls('projPatch')).map(x => x[2])) === JSON.stringify([{ time_spent: 5050, timer_started: null }, { timer_started: '2026-12-14T07:00:00.000Z', timer_plan_sec: 1500 }]), await seq());
  ok('в шапке помидор: только время 25:00 и задача, цвет помодоро; для диктора — «Помодоро, осталось»', /\bpomo\b/.test(d.cls) && d.txt === 'Помодоро, осталось 25:00 Запуск кампании «Новогоднее меню» ❚❚', d);
  ok('для диктора у помидора слышно и «Помодоро, осталось», и само время (цифры не скрыты)', await page.evaluate(() => { const n = document.querySelector('.op-tmr.pomo .num'); return !!n && !n.closest('[aria-hidden="true"]') && n.textContent === '25:00'; }));
  ok('в строке: «25» стала ❚❚ (пауза помидора), ▶ — ■ (остановить)', d.plan[1].pomo === '❚❚' && d.plan[1].play === '■', d.plan[1]);
  await at(10); d = await P();
  ok('через 10 минут — 15:00', /15:00/.test(d.txt), d.txt);
  await reset(); await page.click('.op-tmr .op-tmr-b'); await settle(); d = await P();
  ok('пауза помидора задачи проекта: кабинет шлёт только остановку — время и журнал считает база; «Сегодня» +600 с без записи в журнал', JSON.stringify((await calls('projPatch')).map(x => x[2])) === '[{"timer_started":null}]'
    && ((l) => l.length === 1 && l[0][1].sec === 600 && l[0][1].noInsert === true)(await calls('logWork')), [await calls('projPatch'), await calls('logWork')]);
  ok('в шапке — помидор на паузе: «осталось 15:00», «Сбросить» и ▶', /\bpp\b/.test(d.cls) && d.txt === 'Помидор на паузе, осталось 15:00 Запуск кампании «Новогоднее меню» Сбросить ▶', d);
  ok('пауза помидора запомнена у этого человека (pl-ops-pomo:u1)', (await page.evaluate(() => localStorage.getItem('pl-ops-pomo:u1'))) === '{"task_id":"t6","phase":"paused","left":900}');
  await reset(); await page.click('.op-tmr .op-tmr-b[data-act="resume"]'); await settle(); d = await P();
  ok('▶ — помидор ровно на остаток: 900 с', JSON.stringify((await calls('projPatch')).slice(-1)[0][2]) === '{"timer_started":"2026-12-14T07:10:00.000Z","timer_plan_sec":900}' && /15:00/.test(d.txt) && /\bpomo\b/.test(d.cls), [await calls('projPatch'), d.txt]);
  await reset(); await at(25, 1); await settle(); d = await P();
  ok('помидор кончился: остановлен тот же помидор (его старт ещё в базе), перерыв 5 минут — в шапке 4:59, звук и подсказка', JSON.stringify((await calls('stopIf')).map(x => x.slice(1))) === '[["t6","2026-12-14T07:10:00.000Z"]]'
    && /\bbrk\b/.test(d.cls) && d.txt === 'Перерыв, осталось 4:59 Запуск кампании «Новогоднее меню» Хватит Ещё помидор' && (await page.evaluate(() => window.__snd)) === 1
    && (await toasts()).indexOf('Помидор готов — перерыв 5 минут') >= 0, [d, await toasts()]);
  await reset(); await page.click('.op-tmr .op-tmr-b[data-act="again"]'); await settle(); d = await P();
  ok('«Ещё помидор» — снова 25:00', JSON.stringify((await calls('projPatch')).slice(-1)[0][2]) === '{"timer_started":"2026-12-14T07:25:01.000Z","timer_plan_sec":1500}' && /25:00/.test(d.txt), d.txt);
  await reset(); await page.click('.op-prow[data-tid="t6"] .op-play'); await settle(); d = await P();
  ok('■ — помидор остановлен без перерыва, шапка пустая', JSON.stringify((await calls('projPatch')).map(x => x[2])) === '[{"timer_started":null}]' && !d.cls, [await calls('projPatch'), d]);
  await page.click('.op-prow[data-tid="t6"] .op-pomo'); await settle(); await at(50, 2); await settle(); await at(55, 3); await settle(); d = await P();
  ok('перерыв кончился — звук, «Перерыв окончен», шапка пустая', (await toasts()).indexOf('Перерыв окончен — можно продолжать') >= 0 && !d.cls, [await toasts(), d]);
  await page.click('.op-prow[data-tid="t6"] .op-pomo'); await settle(); await reset(); await at(95); await settle(); d = await P();
  ok('помидор кончился, пока нас не было (прошло 35 мин), — без перерыва, «засчитано 25 мин»', (await toasts()).indexOf('Помидор закончился, пока вас не было — засчитано 25 мин') >= 0 && !d.cls, [await toasts(), d.cls]);

  console.log('[З] сделанная задача и сбой');
  await page.click('.op-prow[data-tid="t6"] .op-pomo'); await settle(); await at(120, 1); await settle(); d = await P();
  ok('помидор кончился — перерыв у «Запуска»', /\bbrk\b/.test(d.cls), d);
  await reset(); await page.click('.op-prow[data-tid="t6"] .op-chk'); await settle(); d = await P();
  ok('отметили «Запуск» сделанным — перерыв забыт, «Ещё помидор» не вернёт задачу в работу', !d.cls && (await page.evaluate(() => localStorage.getItem('pl-ops-pomo:u1'))) === null, d.cls);
  await page.click('.op-prow[data-tid="t6"] .op-chk'); await settle();
  await page.click('.op-prow[data-tid="t6"] .op-pomo'); await settle(); await reset();
  await page.evaluate(() => { window.__stopFail = 1; }); await at(146); await settle(); await at(146, 30); await settle(); await at(147); await settle();
  ok('остановка кончившегося помидора не удалась — одна попытка, без шквала подсказок и перезагрузок (остановит база)', (await calls('stopIf')).length === 1 && !(await calls('load')).length && !(await toasts()).some(t => /Не получилось|Помидор|Failed/.test(t)), [await calls('stopIf'), await toasts()]);   /* посторонние подсказки кабинета («Нажми ?…») не считаем */
  await page.evaluate(() => { window.__stopFail = 0; Object.assign(__db.tasks.find(x => x.id === 't6'), { timer_started: '2026-12-14T09:27:00.000Z' }); OP.pomoFail = ''; }); await reset(); await at(147, 10); await settle(); d = await P();
  ok('во второй вкладке уже пошёл новый помидор — кончившийся старый его не останавливает', (await calls('stopIf')).length === 1 && (await page.evaluate(() => !!__db.tasks.find(x => x.id === 't6').timer_started)) && !/\bbrk\b/.test(d.cls), [await calls('stopIf'), d.cls]);
  await page.evaluate(() => { Object.assign(__db.tasks.find(x => x.id === 't6'), { timer_started: null, timer_plan_sec: null }); OP.loaded = false; return opLoad(true).then(opPaint); });

  console.log('[А] дело агентства');
  await page.click('.op-trow:has-text("Пакет документов") .op-plus'); await settle();
  await reset(); await page.click('.op-prow[data-tid="t1"] .op-pomo'); await settle(); d = await P();
  ok('«25» у дела в «Ожидании» — «В работу» с помидором одной записью', JSON.stringify((await calls('updAgency')).map(x => x.slice(1))) === JSON.stringify([['t1', { board_column_id: 'c3', timer_started: '2026-12-14T09:27:10.000Z', timer_plan_sec: 1500 }]])
    && /\bpomo\b/.test(d.cls), await calls('updAgency'));
  await reset(); await page.click('.op-tmr .op-tmr-b'); await settle();
  ok('пауза помидора дела — одна запись «остановить», время считает база', JSON.stringify((await calls('updAgency')).map(x => x.slice(1))) === '[["t1",{"timer_started":null}]]', await calls('updAgency'));
  await page.click('.op-tmr .op-tmr-b[data-act="reset"]'); await settle();
  ok('«Сбросить» — помидор на паузе забыт', !(await P()).cls && (await page.evaluate(() => localStorage.getItem('pl-ops-pomo:u1'))) === null);

  console.log('[О] порядок и «убрать из плана»');
  /* запуск — на тот же срок, что съёмка (сегодня 15:00): с одинаковым сроком порядок задаёт человек */
  await page.evaluate(() => { __db.tasks.find(x => x.id === 't6').due_time = '15:00'; OP.loaded = false; return opLoad(true).then(opPaint); }); await settle();
  d = await P();
  ok('в плане: съёмка и запуск (оба сегодня 15:00), тендер (18 дек); ⋮⋮ — у съёмки и запуска, у тендера нет; «убрать из плана» — только у тендера', d.plan.map(r => r.id).join() === 't4,t6,t1'
    && d.plan.map(r => r.grip).join() === 'true,true,false' && d.plan.map(r => r.unplan).join() === 'false,false,true', d.plan);
  await reset(); await page.focus('.op-prow[data-tid="t6"] .op-grip'); await page.keyboard.press('ArrowUp'); await settle(); d = await P();
  ok('запуск ↑ с клавиатуры: запуск, съёмка, тендер — одна запись, только своей группы срока: съёмка 2048 (тендер с другим сроком не трогаем, у него 2048 с «+»)', d.plan.map(r => r.id).join() === 't6,t4,t1'
    && JSON.stringify((await calls('dayPutMany')).map(x => x[1])) === '[[["t4",2048]]]' && JSON.stringify(await page.evaluate(() => ['t6', 't4', 't1'].map(id => OP.day.find(x => x.task_id === id).pos))) === '[1024,2048,2048]', [d.plan.map(r => r.id), await calls('dayPutMany')]);
  ok('фокус остался на ⋮⋮ запуска', await page.evaluate(() => { const a = document.activeElement; return !!a && a.dataset.tid === 't6' && a.dataset.act === 'grip'; }));
  await reset(); await page.focus('.op-prow[data-tid="t4"] .op-grip'); await page.keyboard.press('ArrowDown'); await settle(); d = await P();
  ok('съёмка ↓ — ниже тендер с другим сроком: ничего не меняется, записей нет', d.plan.map(r => r.id).join() === 't6,t4,t1' && !(await calls('dayPutMany')).length, [d.plan.map(r => r.id), await calls('dayPutMany')]);
  await reset(); await page.locator('.op-prow[data-tid="t4"] .op-grip').dragTo(page.locator('.op-prow[data-tid="t6"]'), { targetPosition: { x: 200, y: 4 } }); await settle(); d = await P();
  ok('съёмку перетащили выше запуска: съёмка, запуск, тендер — одной записью (1024, 2048)', d.plan.map(r => r.id).join() === 't4,t6,t1' && JSON.stringify((await calls('dayPutMany')).map(x => x[1])) === '[[["t4",1024],["t6",2048]]]', [d.plan.map(r => r.id), await calls('dayPutMany')]);
  await reset(); await page.locator('.op-prow[data-tid="t6"] .op-grip').dragTo(page.locator('.op-prow[data-tid="t1"]'), { targetPosition: { x: 200, y: 40 } }); await settle(); d = await P();
  ok('запуск на тендер (другой срок) — не встаёт, записей нет', d.plan.map(r => r.id).join() === 't4,t6,t1' && !(await calls('dayPutMany')).length, [d.plan.map(r => r.id), await calls('dayPutMany')]);
  await reset(); await page.click('.op-prow[data-tid="t1"] .op-unplan'); await settle(); d = await P();
  ok('«убрать из плана» — тендер ушёл из плана и вернулся в «Можно взять»', JSON.stringify((await calls('dayDel')).map(x => x[1])) === '["t1"]' && d.plan.map(r => r.id).join() === 't4,t6'
    && (await page.evaluate(() => !!Array.from(document.querySelectorAll('.op-day-side .op-trow')).find(r => /Пакет документов/.test(r.textContent)))), [await calls('dayDel'), d.plan.map(r => r.id)]);
  await page.evaluate(() => { __db.tasks.find(x => x.id === 't6').due_time = '18:00'; OP.loaded = false; return opLoad(true).then(opPaint); }); await settle();

  console.log('[Б] бегущая строка');
  await page.evaluate(() => { __db.tasks.find(x => x.id === 't6').title = 'Запуск кампании «Новогоднее меню» для DeTroyd Smart и DTR SYSTEM — второй поток'; OP.loaded = false; return opLoad(true).then(opPaint); });
  await page.click('.op-prow[data-tid="t6"] .op-pomo'); await page.waitForTimeout(300); d = await P();
  ok('длинное название в шапке бежит строкой', d.mq, d);
  await page.evaluate(() => { __db.tasks.find(x => x.id === 't6').title = 'Запуск'; OP.loaded = false; return opLoad(true).then(opPaint); }); await page.waitForTimeout(300); d = await P();
  ok('короткое — стоит на месте', !d.mq && /Запуск/.test(d.txt), d);

  ok('без ошибок на странице', errs.length === 0, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close(); process.exit(fail ? 1 : 0);
})();
