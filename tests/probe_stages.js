/* probe_stages — вкладка «Этапы» проекта: список этапов и задачи выбранного.
   На бумаге: 14 этапов — 5 завершены, 1 в работе, 8 ожидают → 5/14 = 36 %; у «Съёмки» 20 задач, 7 готовы → «7 / 20».
   Сегодня 14.12.2026: «Съёмка» — 16 дек (через 2 дня — «скоро»), «Монтаж» — 10 дек (просрочен, он же ближайший срок), «Приёмка» — 30 дек. */
const { chromium } = require('playwright');
const { setup } = require('./_fake_agency');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

(async () => {
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 1440, height: 800 }, timezoneId: 'Asia/Tashkent' });
  await ctx.route(u => !/^http:\/\/127\.0\.0\.1[:/]/.test(String(u)), r => r.abort());
  const page = await ctx.newPage(), errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.clock.setFixedTime(new Date('2026-12-14T12:00:00+05:00'));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'load' });
  await page.evaluate(setup, { projects: 2, tasks: 1, ops: 5 });
  await page.evaluate(() => { document.getElementById('page-login').classList.add('hidden'); return window.tLoadAll('agency_owner'); });
  await page.evaluate(() => { const P = PROJECTS[0]; window.tLoadProjectWork = async () => {}; window.__ed = []; window.pdEditStage = id => __ed.push(id);
    TEAM[0].name = 'Нур-Ислам'; const S = (i, name, status, due, o) => Object.assign({ id: 's' + i, name, status, due_date: due, due_time: due ? '18:00' : null, assignee_id: null, idx: i, project_id: P.id }, o);
    P._stages = [1, 2, 3, 4, 5].map(i => S(i, 'Готовый ' + i, 'done', '2026-12-0' + i)).concat([S(6, 'Съёмка', 'active', '2026-12-16', { assignee_id: TEAM[0]._id, material_url: 'https://example.com/m' }), S(7, 'Монтаж', 'wait', '2026-12-10'), S(8, 'Приёмка', 'wait', '2026-12-30'),
      S(9, '<img src=x onerror=window.__xss=1>', 'wait', null)], [10, 11, 12, 13, 14].map(i => S(i, 'Этап ' + i, 'wait', null)));
    P._tasks = Array.from({ length: 20 }, (_, i) => ({ id: 't' + i, stage_id: 's6', project_id: P.id, title: i === 19 ? '<b>x</b>' : 'Задача ' + i, status: i < 7 ? 'done' : 'wait', time_spent: 0 })); openProject(0); });
  await page.waitForTimeout(500); await page.evaluate(() => { pdTab('stages'); renderPd(); }); await page.waitForTimeout(400);
  const G = () => page.evaluate(() => { const R = q => { const e = document.querySelector(q); if (!e) return null; const r = e.getBoundingClientRect(); return { t: Math.round(r.top), b: Math.round(r.bottom), over: e.scrollHeight - e.clientHeight, sc: Math.round(e.scrollTop) }; };
    const T = q => { const e = document.querySelector(q); return e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; };
    return { body: R('#pd-body'), list: R('.pd-stages'), pan: R('.stg-p'), box: R('.stg-box'), tl: R('.stg-tl'), head: T('.stg-h'), sel: [...document.querySelectorAll('.pd-st.sel')].map(x => x.dataset.stid).join(), pressed: document.querySelectorAll('.pd-st-nm[aria-pressed="true"]').length,
      name: T('.stg-p h3'), kv: [...document.querySelectorAll('.stg-kv>div')].map(x => x.textContent.replace(/\s+/g, ' ').trim()).join(' | '), tasks: document.querySelectorAll('.stg-t').length, rows: document.querySelectorAll('.pd-st').length }; });

  console.log('[1] что показано');
  let g = await G();
  ok('в шапке: 36 %, завершено 5, в работе 1, ожидают 8, ближайший срок — 10 дек', /^36%/.test(g.head) && /5завершено/.test(g.head) && /1в работе/.test(g.head) && /8ожидают/.test(g.head) && /ближайший срок10 дек/.test(g.head), g.head);
  ok('14 этапов — 14 отдельных блоков с зазором 8 px', g.rows === 14 && await page.evaluate(() => { const r = [...document.querySelectorAll('.pd-st')].map(x => x.getBoundingClientRect()); return r.slice(1).every((x, i) => Math.round(x.top - r[i].bottom) === 8); }), g.rows);
  ok('справа сразу открыт этап в работе: «Съёмка», 7 / 20, 16 дек 18:00, Нур-Ислам', g.sel === 's6' && g.pressed === 1 && g.name === 'Съёмка' && g.kv === '7 / 20задач готово | 16 дексрок, 18:00 | Нур-Исламответственный' && g.tasks === 20, g);
  ok('сроки: прошёл — красный (Монтаж), через 2 дня — янтарный (Съёмка), через 16 дней — обычный', await page.evaluate(() => { const c = i => document.querySelector('.pd-st[data-stid="s' + i + '"] .pd-st-date').className; return /stg-late/.test(c(7)) && /stg-soon/.test(c(6)) && !/stg-/.test(c(8)) && !/stg-/.test(c(1)); }));
  ok('текст из базы — текстом: ни картинки, ни жирного', await page.evaluate(() => !window.__xss && !document.querySelector('.stg img[src="x"],.stg-t b')));

  console.log('\n[2] панели стоят, прокрутка внутри');
  ok('страница вкладки не листается, обе панели — от верха до низа и одной высоты', g.body.over <= 0 && g.box.t === g.pan.t && g.box.b === g.pan.b && g.pan.b <= 800 && g.pan.b >= 770, g);
  ok('этапы и задачи листаются каждый в своей панели', g.list.over > 100 && g.tl.over > 100, [g.list, g.tl]);
  await page.evaluate(() => { document.querySelector('.pd-stages').scrollTop = 300; document.querySelector('.stg-tl').scrollTop = 200; }); const h = await G();
  ok('листаем список — шапка и правая панель на месте', h.box.t === g.box.t && h.pan.t === g.pan.t && h.list.sc === 300, h);
  await page.evaluate(() => renderPd()); g = await G();
  ok('данные обновились — прокрутка обеих панелей осталась (300 и 200)', g.list.sc === 300 && g.tl.sc === 200, [g.list, g.tl]);

  console.log('\n[3] выбор этапа');
  await page.click('.pd-st[data-stid="s8"]', { position: { x: 300, y: 10 } }); g = await G();
  ok('нажали блок «Приёмка» в любом месте — справа она, задач нет, список не прыгнул', g.sel === 's8' && g.name === 'Приёмка' && g.kv === '0задач | 30 дексрок, 18:00 | —не назначен' && g.tasks === 0 && g.list.sc === 300, g);
  ok('пустой этап говорит об этом словами', await page.evaluate(() => /задач пока нет/.test(document.querySelector('.stg-tl').textContent)));
  await page.evaluate(() => renderPd()); ok('после обновления данных выбран тот же этап', (await G()).sel === 's8');
  await page.click('.stg-p .pd-edit'); ok('«Изменить» открывает выбранный этап', await page.evaluate(() => __ed.join() === 's8'));
  await page.focus('.pd-st[data-stid="s7"] .pd-st-nm'); await page.keyboard.press('Enter'); g = await G();
  ok('с клавиатуры: Enter на этапе — он открыт, фокус на нём', g.name === 'Монтаж' && await page.evaluate(() => document.activeElement.closest('.pd-st').dataset.stid === 's7'), g.name);
  ok('материал этапа — ссылкой в новой вкладке, и нажатие на неё этап не переключает', await page.evaluate(() => { const a = document.querySelector('.pd-st[data-stid="s6"] .stg-mat'); a.addEventListener('click', e => e.preventDefault(), { once: true }); a.click(); return a.href === 'https://example.com/m' && a.target === '_blank' && document.querySelector('.pd-st.sel').dataset.stid === 's7'; }));
  await page.focus('.pd-st[data-stid="s7"] .pd-st-nm'); await page.evaluate(() => renderPd());
  ok('данные обновились — фокус остался на том же этапе', await page.evaluate(() => { const a = document.activeElement; return a.classList.contains('pd-st-nm') && a.closest('.pd-st').dataset.stid === 's7'; }));
  await page.evaluate(() => { stgPick('s6'); document.querySelector('.stg-tl').scrollTop = 200; STG_SEL[PROJECTS[0].id] = 's8'; PROJECTS[0]._tasks.forEach(t => { t.stage_id = 's8'; }); renderPd(); });
  ok('открылся другой этап — его задачи с начала, а не с чужой прокрутки', (await G()).tl.sc === 0); await page.evaluate(() => { PROJECTS[0]._tasks.forEach(t => { t.stage_id = 's6'; }); });
  ok('ссылка материала вида javascript: не выводится', await page.evaluate(() => { const s = PROJECTS[0]._stages.find(x => x.id === 's7'); s.material_url = 'javascript:window.__x=1'; STG_SEL[PROJECTS[0].id] = 's7'; renderPd(); const bad = document.querySelectorAll('.stg a[href^="javascript"]').length, n = document.querySelectorAll('.stg-mat').length; s.material_url = null; return !bad && n === 1; }));
  const TA = await page.evaluate(async () => { const o = SB.from; let go; const w = new Promise(r => { go = r; }); SB.from = t => t !== 'project_stages' ? o.call(SB, t) : { insert: r => ({ select: () => ({ single: async () => { await w; return { data: Object.assign({ id: 'real1' }, r), error: null }; } }) }) };
    const P = PROJECTS[0], q = window.tStageAdd(P.id, { name: 'Новый этап', status: 'wait' }); renderPd(); const tmp = P._stages[P._stages.length - 1].id; stgPick(tmp); go(); await q; renderPd(); SB.from = o; const r = [document.querySelector('.pd-st.sel').dataset.stid, document.querySelector('.stg-p h3').textContent]; P._stages.pop(); return r; });
  ok('открыли только что созданный этап — после сохранения открыт он же', TA.join() === 'real1,Новый этап', TA);
  await page.evaluate(() => dlGoto(PROJECTS[0].id, 'stage', 's13')); await page.waitForTimeout(900); g = await G();
  ok('перешли к этапу из «Дедлайнов» — он открыт справа и виден в списке', g.sel === 's13' && await page.evaluate(() => { const r = document.querySelector('.pd-st.sel').getBoundingClientRect(), l = document.querySelector('.pd-stages').getBoundingClientRect(); return r.top >= l.top - 1 && r.bottom <= l.bottom + 1; }), g.sel);

  console.log('\n[4] другие случаи');
  const long = 'Съёмка роликов и подготовка материалов для сторис на месяц'; await page.evaluate(l => { const s = PROJECTS[0]._stages.find(x => x.id === 's6'); s.name = l; STG_SEL[PROJECTS[0].id] = 's6'; renderPd(); }, long);
  await page.setViewportSize({ width: 1093, height: 520 }); await page.waitForTimeout(200);
  ok('низкое окно (ноутбук при масштабе 125 %): до последней задачи можно долистать', await page.evaluate(() => { const p = document.querySelector('.stg-tl'); p.scrollTop = 1e5; const r = [...document.querySelectorAll('.stg-t')].pop().getBoundingClientRect(), q = p.getBoundingClientRect(); return r.bottom <= q.bottom + 1 && r.top >= q.top && q.bottom <= innerHeight; }));
  const Pin = []; for (const h of [520, 640, 700, 900]) { await page.setViewportSize({ width: 1366, height: h }); await page.waitForTimeout(150); Pin.push(await page.evaluate(() => { const P = document.querySelector('.stg-p'), l = P.querySelector('.stg-tl'), y = () => ['.stg-ph', '.stg-kv', '.stg-th'].map(q => Math.round(P.querySelector(q).getBoundingClientRect().top)).join(); l.scrollTop = 0; P.scrollTop = 0; const a = y(); l.scrollTop = 1e5; P.scrollTop = 1e5; return [innerHeight, a === y(), l.scrollTop > 0, l.clientHeight]; })); } await page.setViewportSize({ width: 1093, height: 520 }); await page.waitForTimeout(150);
  ok('верх этапа (готово, срок, ответственный) стоит на любой высоте, листаются только задачи', Pin.every(x => x[1] && x[2] && x[3] >= 88), Pin);
  ok('статус слов не помещается — остаётся в разметке для программ чтения', await page.evaluate(() => { const e = document.querySelector('.pd-st[data-stid="s7"] .pd-st-status'); return e.textContent === 'Ожидает' && getComputedStyle(e).display !== 'none'; }));
  await page.setViewportSize({ width: 390, height: 800 }); await page.waitForTimeout(300);
  ok('ширина 390: длинное название — во всю строку (от 220 px), вбок ничего не вылезает', await page.evaluate(() => { const b = document.getElementById('pd-body'), n = document.querySelector('.pd-st[data-stid="s6"] .pd-st-nm').getBoundingClientRect(); return n.width >= 220 && b.scrollWidth <= b.clientWidth; }), await page.evaluate(() => document.querySelector('.pd-st[data-stid="s6"] .pd-st-nm').getBoundingClientRect().width));
  await page.setViewportSize({ width: 860, height: 800 }); await page.waitForTimeout(300);
  ok('узкое окно: панель раскрыта прямо под своим этапом, вбок ничего не вылезает', await page.evaluate(() => { const s = document.querySelector('.pd-st.sel'); return !!s && s.nextElementSibling.classList.contains('stg-p') && document.getElementById('pd-body').scrollWidth <= document.getElementById('pd-body').clientWidth; }));
  const OR = await page.evaluate(async () => { const got = []; const f = window.tStageReorder; window.tStageReorder = (p, ids) => { got.push(ids.slice(0, 3).join()); }; const box = document.querySelector('.pd-stages'), row = box.querySelector('.pd-st[data-stid="s1"]'), dt = new DataTransfer(), g = row.querySelector('.pd-grip');
    const vis = getComputedStyle(g).display !== 'none'; pdStGrip(g, 1); row.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: dt })); await new Promise(r => setTimeout(r, 30));
    const hid = getComputedStyle(document.querySelector('.stg-p')).display === 'none', t = box.querySelector('.pd-st[data-stid="s2"]').getBoundingClientRect(); box.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt, clientY: t.bottom - 2 })); row.dispatchEvent(new DragEvent('dragend', { bubbles: true, dataTransfer: dt })); window.tStageReorder = f; return [vis, hid, got.join('|')]; });
  ok('узкое окно: порядок меняется перетаскиванием — ручка на месте, раскрытая панель не мешает: s2, s1, s3', OR[0] && OR[1] && OR[2] === 's2,s1,s3', OR); await page.evaluate(() => renderPd());
  await page.setViewportSize({ width: 1440, height: 800 }); await page.waitForTimeout(300);
  ok('расширили обратно — панель снова справа', await page.evaluate(() => document.querySelector('.stg-p').parentElement.classList.contains('stg')));
  await page.evaluate(() => { PROJECTS[0].status = 'done'; renderPd(); });
  ok('проект завершён — ни «Изменить», ни «+ Этап», ни ручек', await page.evaluate(() => !document.querySelector('.stg .pd-edit,.stg .btn-add,.stg .pd-grip')));
  await page.evaluate(() => { PROJECTS[0].status = 'active'; PROJECTS[0].stages = '0 / 0'; PROJECTS[0]._stages = []; renderPd(); });
  ok('этапов нет — «Этапов пока нет» и кнопка создать, без пустых панелей', await page.evaluate(() => /Этапов пока нет/.test(document.getElementById('pd-body').textContent) && !document.querySelector('.stg') && !document.getElementById('pd-body').classList.contains('pd-stg')));
  ok('ошибок на странице нет', errs.length === 0, errs);
  await b.close(); console.log(`\n${pass} ok · ${fail} fail`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
