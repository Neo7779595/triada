/* probe_opdirs — новая Планёрка, этап 6е: направления дел агентства (добавить, переименовать, цвет, убрать).
   База — op_fake.js (14.12.2026). Направления: Банк d1 (idx 0), Тендеры d2 (1), Юридическое d3 (2).
   Дела агентства с направлением: акт t2 — Банк, тендер t1 — Тендеры, созвон t5 — Юридическое: по одному делу.
   Посчитано на бумаге:
   · владелец: в фильтре «Направление» — Банк, Тендеры, Юридическое и внизу «Настроить направления»; сотрудник — без неё;
   · окно: три строки «Банк 1 дело · Тендеры 1 дело · Юридическое 1 дело»;
   · Банк → «Банк и бухгалтерия», цвет #F06292; Юридическое убрали; добавили «Маркетинг» (третья строка → цвет #8A8FFF):
     запросы по порядку — убрать d3 (archived_at), d1 {name, color #F06292, idx 0}, Тендеры без изменений — без запроса,
     новое {name «Маркетинг», color #8A8FFF, idx 2};
   · после: в фильтре Банк и бухгалтерия · Тендеры · Маркетинг; у созвона метка «Агентство · Юридическое» осталась.
   [Р] база как настоящая (op_fake: имя уникально без регистра среди действующих):
   · обмен Тендеры ↔ Маркетинг: d2 и d4 на временные «… d2», «… d4», потом d2 {Маркетинг, без цвета, 1}, d4 {Тендеры, #8A8FFF, 2};
   · дела остаются у своих направлений: тендер t1 (d2) теперь под «Маркетинг», у «Тендеры» (d4) дел нет;
   · добавили Реклама (4-я строка → #F06292) и HR (5-я → #6AA9FF), вторая запись упала → повтор шлёт только HR, idx 4;
   · Банк и бухгалтерия → «Банк» и пока запрос висит, строку убрали и добавили новую — в базу уходит только d1 «Банк»;
     окно закрыли и открыли новую задачу — по окончании сохранения окно задачи на месте;
   · Реклама (d5) ↔ HR (d6), вторая запись упала: d5 → «… d5» прошла, d6 → «… d6» — нет; d5 вернули «Реклама». */
const { chromium } = require('playwright');
const { NOW, OP_FAKE } = require('./op_fake');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, timezoneId: 'Asia/Tashkent' });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(() => { try { localStorage.removeItem('pl-ops-view:u1'); } catch (_) {} });
  await page.evaluate(OP_FAKE, NOW);
  await page.waitForTimeout(500);
  const calls = (k) => page.evaluate((k) => __calls.filter(c => c[0] === k), k);
  const reset = () => page.evaluate(() => { __calls.length = 0; window.__toasts = []; });
  const ddOpts = () => page.evaluate(() => Array.from(document.querySelectorAll('.op-dd .op-pop .op-pop-r')).map(x => x.textContent.replace(/\s+/g, ' ').trim()));
  const W = () => page.evaluate(() => { const m = document.getElementById('op-dw'); if (!m) return null;
    return { rows: Array.from(m.querySelectorAll('.op-dw-row')).map(r => (r.querySelector('input').value + ' ' + r.querySelector('.op-cw-n').textContent).trim()) }; });

  console.log('[Ф] вход из фильтра');
  await page.click('.op-dd button:has-text("Направление")'); await page.waitForTimeout(150);
  ok('владелец: в фильтре — Все, Банк, Тендеры, Юридическое и «Настроить направления»', (await ddOpts()).join('|') === 'Все|Банк|Тендеры|Юридическое|Настроить направления', await ddOpts());
  await page.click('.op-pop-set'); await page.waitForTimeout(200);
  let w = await W();
  ok('окно «Направления»: три строки по одному делу, фильтр закрыт', w && w.rows.join('|') === 'Банк 1 дело|Тендеры 1 дело|Юридическое 1 дело' && !(await page.$('.op-dd .op-pop')), w);

  console.log('[О] правки');
  await reset(); await page.click('#op-dw button:has-text("Сохранить")'); await page.waitForTimeout(200);
  ok('ничего не меняли — «Сохранить» без запросов, окно закрылось', !(await calls('dirUpd')).length && !(await calls('dirAdd')).length && !(await W()));
  await page.click('.op-dd button:has-text("Направление")'); await page.click('.op-pop-set'); await page.waitForTimeout(150);
  await page.fill('#op-dw [data-k="n0"]', 'Банк и бухгалтерия');
  await page.waitForFunction(() => document.getElementById('op-dw').getAnimations().length === 0, null, { timeout: 2000 }).catch(() => {});   /* окно доехало */
  const hd0 = await page.evaluate(() => Math.round(document.querySelector('#op-dw h3').getBoundingClientRect().top));
  await page.click('#op-dw [data-k="c0"]'); await page.waitForTimeout(250);
  /* палитра въезжает анимацией: на медленной машине за 250 мс она ещё в пути — меряем, когда доехала */
  await page.waitForFunction(() => { const p = document.querySelector('#op-dw .op-dw-pal'); return p && p.getAnimations().length === 0; }, null, { timeout: 2000 }).catch(() => {});
  const pal = await page.evaluate(() => Array.from(document.querySelectorAll('#op-dw .op-dw-pal button')).map(x => x.getAttribute('aria-label')).join(','));
  ok('цвет — свой список из 13 цветов с названиями', pal === 'Бирюзовый,Песочный,Лавандовый,Розовый,Голубой,Зелёный,Коралловый,Салатовый,Фиолетовый,Жёлтый,Циан,Красный,Серый', pal);
  const pl = await page.evaluate(() => { const p = document.querySelector('#op-dw .op-dw-pal'), b = document.querySelector('#op-dw [data-k="c0"]').getBoundingClientRect(), r = p.getBoundingClientRect();
    return { rows: new Set(Array.from(p.querySelectorAll('button')).map(x => Math.round(x.getBoundingClientRect().top))).size, gap: Math.round(r.top - b.bottom), left: Math.round(r.left - b.left),
      head: Math.round(document.querySelector('#op-dw h3').getBoundingClientRect().top), list: document.querySelector('#op-dw .op-cw-list').scrollTop, inside: r.right <= innerWidth && r.bottom <= innerHeight }; });
  ok('цвета в один ряд, в 6 px под кнопкой, с её левого края; шапка окна и список не сдвинулись', pl.rows === 1 && pl.gap === 6 && pl.left === 0 && pl.head === hd0 && pl.list === 0 && pl.inside, [pl, hd0]);
  await page.keyboard.press('Escape'); await page.waitForTimeout(100);
  ok('Esc закрыл цвета, окно на месте, название сохранилось', !(await page.$('#op-dw .op-dw-pal')) && (await page.inputValue('#op-dw [data-k="n0"]')) === 'Банк и бухгалтерия');
  await page.click('#op-dw [data-k="c0"]'); await page.click('#op-dw .op-dw-pal button[aria-label="Розовый"]');
  await page.click('#op-dw [data-k="d2"]');
  await page.click('#op-dw .op-dw-add'); await page.keyboard.type('Маркетинг');
  await reset(); await page.click('#op-dw button:has-text("Сохранить")'); await page.waitForTimeout(250);
  const up = await calls('dirUpd'), add = await calls('dirAdd');
  ok('запросы: убрать Юридическое, переименовать и перекрасить Банк, Тендеры без запроса, добавить Маркетинг (#8A8FFF, третьим)',
    up.length === 2 && up[0][1] === 'd3' && !!up[0][2].archived_at && JSON.stringify(up[1].slice(1)) === '["d1",{"name":"Банк и бухгалтерия","color":"#F06292","idx":0}]'
    && JSON.stringify(add) === '[["dirAdd",{"name":"Маркетинг","color":"#8A8FFF","idx":2}]]', [up, add]);
  await page.click('.op-dd button:has-text("Направление")'); await page.waitForTimeout(150);
  ok('после — в фильтре: Банк и бухгалтерия · Тендеры · Маркетинг', (await ddOpts()).join('|') === 'Все|Банк и бухгалтерия|Тендеры|Маркетинг|Настроить направления', await ddOpts());
  await page.keyboard.press('Escape');
  ok('у созвона направление осталось — «Агентство · Юридическое» (убранное — в архиве, не стёрто)',
    (await page.evaluate(() => document.querySelector('.op-card[data-tid="t5"] .op-ck').textContent.replace(/\s+/g, ' ').trim())) === 'Агентство · Юридическое');

  console.log('[П] проверки');
  await page.click('.op-dd button:has-text("Направление")'); await page.click('.op-pop-set'); await page.waitForTimeout(150);
  await page.fill('#op-dw [data-k="n2"]', ''); await reset(); await page.click('#op-dw button:has-text("Сохранить")'); await page.waitForTimeout(150);
  ok('пустое название — не сохраняем, просим назвать', !(await calls('dirUpd')).length && (await page.evaluate(() => window.__toasts)).indexOf('Назовите каждое направление') >= 0);
  await page.fill('#op-dw [data-k="n2"]', 'тендеры'); await reset(); await page.click('#op-dw button:has-text("Сохранить")'); await page.waitForTimeout(150);
  ok('«тендеры» и «Тендеры» — одно и то же: не сохраняем', !(await calls('dirUpd')).length && (await page.evaluate(() => window.__toasts)).indexOf('Названия направлений повторяются') >= 0);
  await page.fill('#op-dw [data-k="n2"]', 'Реклама'); await page.evaluate(() => { window.__dirFail = 'duplicate key value violates unique constraint "planner_directions_name_uq"'; });
  await reset(); await page.click('#op-dw button:has-text("Сохранить")'); await page.waitForTimeout(200);
  ok('база отказала — окно на месте, причина словами', !!(await W()) && (await page.evaluate(() => window.__toasts)).indexOf('Такое направление уже есть') >= 0, await page.evaluate(() => window.__toasts));
  await page.evaluate(() => { window.__dirFail = null; }); await page.keyboard.press('Escape'); await page.waitForTimeout(150);

  /* На бумаге после [О]: d1 «Банк и бухгалтерия» (#F06292, 0), d2 «Тендеры» (без цвета, 1), d4 «Маркетинг» (#8A8FFF, 2); d3 — в архиве. */
  console.log('[Р] сохранение надёжно');
  const openW = async () => { await page.evaluate(() => opDwOpen()); await page.waitForTimeout(150); };
  const save = async () => { await reset(); await page.evaluate(() => __dirReset()); await page.click('#op-dw button:has-text("Сохранить")'); await page.waitForTimeout(250); };
  const active = () => page.evaluate(() => __db.dirs.filter(d => !d.archived_at).map(d => d.name).join('|'));
  await openW(); await page.fill('#op-dw [data-k="n1"]', 'Маркетинг'); await page.fill('#op-dw [data-k="n2"]', 'Тендеры'); await save();
  const sw = (await calls('dirUpd')).map(c => c[1] + ':' + JSON.stringify(c[2])).join(' ');
  ok('Тендеры и Маркетинг поменяли местами: сначала обе на временные имена, потом на новые — база не отказала, окно закрыто, фокус на фильтре',
    sw === 'd2:{"name":"… d2"} d4:{"name":"… d4"} d2:{"name":"Маркетинг","color":null,"idx":1} d4:{"name":"Тендеры","color":"#8A8FFF","idx":2}'
    && !(await W()) && (await active()) === 'Банк и бухгалтерия|Маркетинг|Тендеры'
    && (await page.evaluate(() => document.activeElement && document.activeElement.dataset.act)) === 'dd-fDir', sw);
  await openW(); await page.click('#op-dw .op-dw-add'); await page.keyboard.type('Реклама'); await page.click('#op-dw .op-dw-add'); await page.keyboard.type('HR');
  await page.evaluate(() => { window.__dirFailAt = 2; }); await save();
  ok('вторая запись не прошла (Реклама записана, HR — нет): окно на месте, правки в нём', !!(await W()) && (await active()) === 'Банк и бухгалтерия|Маркетинг|Тендеры|Реклама'
    && (await W()).rows.join('|') === 'Банк и бухгалтерия 1 дело|Маркетинг 1 дело|Тендеры|Реклама|HR', await W());
  await page.evaluate(() => { window.__dirFailAt = null; }); await save();
  ok('повтор: уходит только HR (#6AA9FF, пятым) — Реклама не задвоилась', JSON.stringify(await calls('dirAdd')) === '[["dirAdd",{"name":"HR","color":"#6AA9FF","idx":4}]]'
    && !(await calls('dirUpd')).length && (await active()) === 'Банк и бухгалтерия|Маркетинг|Тендеры|Реклама|HR', [await calls('dirAdd'), await active()]);
  await openW(); await page.fill('#op-dw [data-k="n0"]', 'Банк');
  await page.evaluate(() => { window.__dirWait = new Promise(r => { window.__go = r; }); }); await reset(); await page.evaluate(() => __dirReset());
  await page.click('#op-dw button:has-text("Сохранить")'); await page.waitForTimeout(100);
  const bz = await page.evaluate(() => ({ inert: document.querySelector('#op-dw .op-cw-list').hasAttribute('inert'), save: document.querySelector('#op-dw .op-acc').disabled }));
  await page.evaluate(() => { opDwDel(0); opDwAdd(); }); /* даже вызовом — строки не те же, что ушли в базу, менять нечего */
  await page.click('#op-dw button:has-text("Отмена")'); await page.evaluate(() => opTwOpen()); await page.waitForTimeout(150);   /* закрыли, пока сохраняем, и открыли новую задачу */
  await page.evaluate(() => { window.__go(); window.__dirWait = null; }); await page.waitForTimeout(250);
  const bzc = (await calls('dirUpd')).map(c => c[1] + ':' + c[2].name).join(' ') + ' + ' + (await calls('dirAdd')).length;
  ok('пока сохраняем, список закрыт для правок; в базу ушло ровно то, что было на «Сохранить»: d1 → «Банк»', bz.inert && bz.save && bzc === 'd1:Банк + 0' && (await active()) === 'Банк|Маркетинг|Тендеры|Реклама|HR', [bz, bzc]);
  ok('окно закрыли до конца сохранения и открыли новую задачу — сохранение её не закрыло', !!(await page.$('#op-tw')));
  await page.evaluate(() => pd2Close()); await page.waitForTimeout(100);
  await openW(); await page.fill('#op-dw [data-k="n3"]', 'HR'); await page.fill('#op-dw [data-k="n4"]', 'Реклама');
  await page.evaluate(() => { window.__dirFailAt = 2; }); await save(); await page.evaluate(() => { window.__dirFailAt = null; });
  ok('Реклама ↔ HR: вторая запись не прошла — временное имя вернули, в базе прежние названия, окно с правками на месте',
    (await active()) === 'Банк|Маркетинг|Тендеры|Реклама|HR' && (await W()).rows.slice(3).join('|') === 'HR|Реклама', [await active(), await W()]);
  await page.click('#op-dw button:has-text("Отмена")'); await page.waitForTimeout(100);
  await page.evaluate(() => { opSet('fDir', 'd4'); }); await openW(); await page.click('#op-dw [data-k="d2"]'); await save();
  const fl = await page.evaluate(() => ({ f: OP.fDir, b: document.querySelector('.op-dd>.op-btn[data-act="dd-fDir"]').textContent.trim() }));
  ok('фильтр стоял на «Тендеры», их убрали — фильтр снят, на кнопке снова «Направление»', fl.f === '' && fl.b === 'Направление ▾', fl);
  await openW(); await page.click('#op-dw .op-dw-add'); await page.keyboard.type('"><img src=x onerror="window.__xss=1">'); await save();
  await page.click('.op-dd button:has-text("Направление")'); await page.waitForTimeout(150);
  ok('название с разметкой — просто текст: в фильтре как написано, ничего не выполнилось',
    (await ddOpts()).indexOf('"><img src=x onerror="window.__xss=1">') >= 0 && !(await page.evaluate(() => window.__xss)) && !(await page.$('.op-pop img')), await ddOpts());
  await page.keyboard.press('Escape');

  console.log('[Ц] цвет у нижней строки');
  await page.setViewportSize({ width: 1280, height: 640 });
  await openW(); await page.evaluate(() => { for (let k = 0; k < 10; k++) opDwAdd(); }); await page.waitForTimeout(100);
  const lastI = await page.evaluate(() => OP.dw.rows.length - 1);
  await page.evaluate((i) => { const l = document.querySelector('#op-dw .op-cw-list'); l.scrollTop = l.scrollHeight; }, lastI); await page.waitForTimeout(100);
  const st0 = await page.evaluate(() => ({ list: document.querySelector('#op-dw .op-cw-list').scrollTop, head: Math.round(document.querySelector('#op-dw h3').getBoundingClientRect().top) }));
  await page.click('#op-dw [data-k="c' + lastI + '"]'); await page.waitForTimeout(250);
  const pu = await page.evaluate((i) => { const p = document.querySelector('#op-dw .op-dw-pal'), b = document.querySelector('#op-dw [data-k="c' + i + '"]').getBoundingClientRect(); if (!p) return null; const r = p.getBoundingClientRect();
    const L = document.querySelector('#op-dw .op-cw-list').getBoundingClientRect();
    return { gap: Math.min(Math.abs(Math.round(b.top - r.bottom)), Math.abs(Math.round(r.top - b.bottom))), list: document.querySelector('#op-dw .op-cw-list').scrollTop,
      head: Math.round(document.querySelector('#op-dw h3').getBoundingClientRect().top), inList: r.top >= L.top && r.bottom <= L.bottom }; }, lastI);
  ok('1280×640, цвет у нижней строки: цвета в 6 px от кнопки и целиком в видимой части списка, список и шапка на месте', !!pu && pu.gap === 6 && pu.list === st0.list && pu.head === st0.head && pu.inList, [pu, st0]);
  if (pu) await page.keyboard.press('Escape'); const pre = lastI - 1;   /* палитры нет — Esc закрыл бы само окно */
  const ys = await page.evaluate((i) => { const l = document.querySelector('#op-dw .op-cw-list'); if (!l) return -1; const b = document.querySelector('#op-dw [data-k="c' + i + '"]').getBoundingClientRect();
    l.scrollTop += Math.round(b.bottom - l.getBoundingClientRect().bottom); return l.scrollTop; }, pre); await page.waitForTimeout(100);   /* предпоследняя строка — вплотную к низу списка */
  if (ys >= 0) { await page.click('#op-dw [data-k="c' + pre + '"]'); await page.waitForTimeout(250); }
  const pu2 = await page.evaluate((i) => { const p = document.querySelector('#op-dw .op-dw-pal'), b = document.querySelector('#op-dw [data-k="c' + i + '"]').getBoundingClientRect(); if (!p) return null; const r = p.getBoundingClientRect();
    return { above: Math.round(b.top - r.bottom), list: document.querySelector('#op-dw .op-cw-list').scrollTop }; }, pre);
  ok('строка вплотную к низу списка — цвета открываются над кнопкой (в 6 px), список не сдвинулся', !!pu2 && pu2.above === 6 && pu2.list === ys, [pu2, ys]);
  await page.evaluate(() => { const l = document.querySelector('#op-dw .op-cw-list'); if (l) l.scrollTop -= 80; }); await page.waitForTimeout(150);
  ok('список пролистали — цвета закрылись', !(await page.$('#op-dw .op-dw-pal')));
  await page.evaluate(() => opDwPal(0)); await page.waitForTimeout(100); await page.setViewportSize({ width: 1100, height: 640 }); await page.waitForTimeout(150);
  ok('окно сменило размер — цвета закрылись, не висят в стороне от кнопки', !(await page.$('#op-dw .op-dw-pal')) && !!(await page.$('#op-dw')));
  if (await page.$('#op-dw')) await page.click('#op-dw button:has-text("Отмена")'); await page.setViewportSize({ width: 1440, height: 900 }); await page.waitForTimeout(100);

  console.log('[С] сотрудник');
  await page.evaluate(() => { window.__me = { id: 'u2', full_name: 'Мираншах', role: 'member', agency_id: 'AG' }; OP.loaded = false; return opLoad(true).then(opPaint); });
  await page.waitForTimeout(300);
  await page.click('.op-dd button:has-text("Направление")'); await page.waitForTimeout(150);
  ok('сотруднику «Настроить направления» не показываем (менять может владелец или директор)', !(await page.$('.op-pop-set')) && (await ddOpts()).length > 1, await ddOpts());
  ok('окно сотруднику не открывается и вызовом', await page.evaluate(() => { opDwOpen(); return !document.getElementById('op-dw'); }));

  ok('ошибок на странице нет', errs.length === 0, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close(); process.exit(fail ? 1 : 0);
})();
