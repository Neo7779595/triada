/* probe_twoeditors — двое правят одно и то же, и ничья работа не пропадает.

   Раньше сохранение клало поверх базы всё, что было у человека на экране с момента открытия: строки контент-плана,
   подзадачи, файлы, срок, статус этапа, которые за это время поменял коллега, молча исчезали. Теперь пишется только
   изменённое, а списки и план сводятся из трёх версий (mrg3): что было, что у меня, что в базе.
   База — в памяти (demo/server.js); «коллега» правит её напрямую, как правил бы со своего компьютера. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
(async () => {
  const b = await chromium.launch(), page = await (await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ru-RU', timezoneId: 'Asia/Tashkent' })).newPage(), errs = [];
  page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  const open = async () => { await page.goto('http://127.0.0.1:8897/index.html?demo=full', { waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => document.getElementById('app-ag').classList.contains('on') && PROJECTS.length > 5, null, { timeout: 25000 });
    await page.evaluate(() => { window.__t = []; const t = window.toast; window.toast = m => { window.__t.push(String(m)); return t(m); }; localStorage.setItem('cp_gs_view', 'own'); window.__i = PROJECTS.findIndex(p => p.name === 'Пион'); window.__p = PROJECTS[window.__i].id;
      window.__plan = () => DEMO_DB.content_plans.find(x => x.project_id === window.__p); window.__sh = d => d.sheets.find(s => s.gid === 101);
      window.__mate = f => { const r = window.__plan(), d = JSON.parse(JSON.stringify(r.data)); f(d, window.__sh(d)); r.data = d; r.updated_at = new Date(Date.now() + Math.random() * 1000).toISOString(); }; }); };
  await open(); const wait = ms => page.waitForTimeout(ms);

  console.log('[A] правило сведения');
  const A = await page.evaluate(() => { const L = (...a) => a.map(([id, t, d]) => ({ id, title: t, done: !!d })), c = { n: 0 };
    return { both: mrg3(L(['1', 'а'], ['2', 'б']), L(['1', 'а', 1], ['2', 'б'], ['3', 'моя']), L(['1', 'а'], ['2', 'б', 1], ['4', 'его']), c).map(x => x.title + (x.done ? '+' : '')).join(), n: c.n,
      del: mrg3(L(['1', 'а'], ['2', 'б']), L(['2', 'б']), L(['1', 'а'], ['2', 'б'], ['3', 'в'])).map(x => x.title).join(), delEd: mrg3(L(['1', 'а'], ['2', 'б']), L(['2', 'б']), L(['1', 'а исправлена'], ['2', 'б'])).map(x => x.title).join(),
      noid: mrg3([{ title: 'а', done: false }], [{ id: 'x', title: 'а', done: true }], [{ title: 'а', done: false }, { title: 'б', done: false }]).map(x => x.title + (x.done ? '+' : '')).join(), ord: mrg3(L(['1', 'а'], ['2', 'б'], ['3', 'в']), L(['3', 'в'], ['1', 'а'], ['2', 'б']), L(['1', 'а'], ['2', 'б'], ['3', 'в'], ['4', 'г'])).map(x => x.title).join(),
      keys: mrg3({ a: 1, b: 2 }, { b: 2, a: 1 }, { b: 3, a: 1 }).b }; });
  ok('отметки и новые пункты обоих на месте, спорных мест нет', A.both === 'а+,б+,его,моя' || A.both === 'а+,б+,моя,его', A); ok('спорных мест не насчитано', A.n === 0, A.n);
  ok('удалённое одним — удалено, чужое новое — осталось', A.del === 'б,в', A.del); ok('удалённое одним, но исправленное другим — остаётся', A.delEd.includes('а исправлена'), A.delEd);
  ok('подзадачи без номера сводятся по названию, без двойников', A.noid === 'а+,б', A.noid); ok('мой новый порядок сохранён, чужой пункт добавлен', A.ord.replace(',г', '') === 'в,а,б' && A.ord.includes('г'), A.ord); ok('порядок ключей из базы за правку не считается', A.keys === 3);

  console.log('[B] контент-план');
  await page.evaluate(() => { openProject(window.__i); pdTab('content'); }); await wait(900);
  const n0 = await page.evaluate(() => window.__sh(window.__plan().data).rows.length);
  await page.evaluate(() => { window.__mate((d, s) => { for (let i = 0; i < 8; i++) s.rows.push({ id: 'mate' + i, c: { t: 'Строка коллеги ' + i } }); s.rows[1].c.t = 'Тема коллеги'; }); const s = window.__sh(cpP()._cp); s.rows[0].c.t = 'Моя тема'; s.rows.splice(3, 0, { id: 'mine1', c: { t: 'Моя строка' } }); cpSave(); });
  await wait(1300);
  const B = await page.evaluate(() => { const s = window.__sh(window.__plan().data), m = window.__sh(cpP()._cp); return { n: s.rows.length, mine: s.rows[0].c.t, his: s.rows[1].c.t, row: s.rows.some(r => r.id === 'mine1'), mate: s.rows.filter(r => /^mate/.test(r.id)).length, same: mrgEq(window.__plan().data, cpP()._cp), scr: m.rows.length, saved: cpSaved, t: window.__t.join('|') }; });
  ok('в базе и мои правки, и восемь строк коллеги', B.n === n0 + 9 && B.mine === 'Моя тема' && B.his === 'Тема коллеги' && B.row && B.mate === 8, B); ok('на экране то же, что в базе, и стоит «Сохранено»', B.same && B.saved === true, B); ok('человеку сказали о правках коллеги', /добавлены правки коллеги/.test(B.t), B.t);
  await page.evaluate(() => { window.__t.length = 0; window.__mate((d, s) => { s.rows[0].c.t = 'Его тема'; }); window.__sh(cpP()._cp).rows[0].c.t = 'Моя тема 2'; cpSave(); }); await wait(1200);
  const B2 = await page.evaluate(() => ({ v: window.__sh(window.__plan().data).rows[0].c.t, t: window.__t.join('|') })); ok('одна и та же ячейка: осталось моё, и об этом сказано', B2.v === 'Моя тема 2' && /те же ячейки[^|]*1, осталось ваше/.test(B2.t), B2);
  await page.evaluate(() => { window.__mate((d, s) => { s.rows.push({ id: 'late', c: { t: 'Поздняя строка' } }); }); window.__sh(cpP()._cp).rows[2].c.t = 'Ещё моя'; cpSave(); }); await wait(1200); await page.evaluate(() => cpUndo()); await wait(1200);
  const B3 = await page.evaluate(() => ({ late: window.__sh(window.__plan().data).rows.some(r => r.id === 'late'), t: window.__sh(window.__plan().data).rows[2].c.t })); ok('отмена убирает моё, но не строку коллеги', B3.late && B3.t !== 'Ещё моя', B3);
  const B4 = await page.evaluate(async () => { cpEd = { r: 0, c: 0 }; window.__mate((d, s) => { s.rows.push({ id: 'typing', c: { t: 'Пока печатал' } }); }); const s = window.__sh(cpP()._cp); s.rows[4].c.t = 'Печатаю'; const before = cpP()._cp; cpPersist(cpP()); await new Promise(r => setTimeout(r, 900)); const kept = cpP()._cp === before; cpEd = null; await new Promise(r => setTimeout(r, 1300)); const d = window.__sh(window.__plan().data); return { kept, mate: d.rows.some(r => r.id === 'typing'), mine: d.rows.some(r => r.c.t === 'Печатаю') }; });
  ok('пока открыта ячейка, таблица под руками не меняется; потом сохранено всё', B4.kept && B4.mate && B4.mine, B4);

  console.log('[C] план до ответа базы');
  await open(); const C = await page.evaluate(async () => { const f = window.fetch; let go; const gate = new Promise(r => go = r), was = mrgCanon(window.__plan().data); window.fetch = async (u, o) => { if (/content_plans/.test(String(u.url || u))) await gate; return f(u, o); };
    openProject(window.__i); pdTab('content'); await new Promise(r => setTimeout(r, 500)); const txt = document.querySelector('#ov-proj .cp').innerText, cells = document.querySelectorAll('#ov-proj .cp-cell').length; cpPersist(cpP()); await new Promise(r => setTimeout(r, 200)); const same = mrgCanon(window.__plan().data) === was; go(); await new Promise(r => setTimeout(r, 700)); window.fetch = f; return { txt, cells, same, after: document.querySelectorAll('#ov-proj .cp-cell').length, still: mrgCanon(window.__plan().data) === was }; });
  ok('пока план не пришёл — «Загружаю», править нечего', /Загружаю контент-план/.test(C.txt) && C.cells === 0, C); ok('шаблон в базу не попал ни до ответа, ни после', C.same && C.still && C.after > 20, C);
  await open(); const C2 = await page.evaluate(async () => { const f = window.fetch, was = mrgCanon(window.__plan().data); window.fetch = async (u, o) => /content_plans/.test(String(u.url || u)) ? new Response('{"message":"сбой"}', { status: 500 }) : f(u, o); openProject(window.__i); pdTab('content'); await new Promise(r => setTimeout(r, 700)); const txt = document.querySelector('#ov-proj .cp').innerText; window.fetch = f; cpRetry(); await new Promise(r => setTimeout(r, 700)); return { txt, ok: document.querySelectorAll('#ov-proj .cp-cell').length > 20, same: mrgCanon(window.__plan().data) === was }; });
  ok('план не загрузился — сказано прямо, повтор работает, база цела', /не загрузился/.test(C2.txt) && C2.ok && C2.same, C2);

  console.log('[D] задача: окно и карточка');
  const D = await page.evaluate(async () => { const zz = ms => new Promise(r => setTimeout(r, ms)), row = DEMO_DB.project_tasks.find(t => t.project_id === window.__p && t.status !== 'done'); Object.assign(row, { subtasks: [{ id: 'a', title: 'Собрать', done: false }, { id: 'b', title: 'Показать', done: false }], attachments: [], due_date: '2027-03-01', title: 'Было' }); pdTab('kanban'); await tLoadProjectWork(window.__p); await pdTaskEdit(row.id); await zz(300);
    Object.assign(row, { subtasks: [{ id: 'a', title: 'Собрать', done: true }, { id: 'b', title: 'Показать', done: false }, { id: 'c', title: 'Коллега добавил', done: false }], attachments: [{ type: 'link', url: 'https://example.com/a', name: 'Файл коллеги' }], due_date: '2027-03-09', priority: 'urgent' });
    document.getElementById('pd2-ttl').value = 'Стало'; window._pdSub.find(s => s.id === 'b').done = true; pdSaveTask(row.id); await zz(700); const r1 = JSON.parse(JSON.stringify(row)), scr = PROJECTS[window.__i]._tasks.find(t => t.id === row.id).subtasks.length;
    row.subtasks = row.subtasks.concat([{ id: 'd', title: 'Ещё коллега', done: false }]); pkSubCheck(row.id, 2); await zz(500); return { r1, scr, r2: JSON.parse(JSON.stringify(row.subtasks)) }; });
  ok('моё название и отметка записаны', D.r1.title === 'Стало' && D.r1.subtasks.find(s => s.id === 'b').done, D.r1.subtasks); ok('отметка, новая подзадача, файл, срок и приоритет коллеги целы', D.r1.subtasks.find(s => s.id === 'a').done && D.r1.subtasks.some(s => s.id === 'c') && D.r1.attachments.length === 1 && D.r1.due_date === '2027-03-09' && D.r1.priority === 'urgent', D.r1);
  ok('подзадача коллеги сразу видна на экране', D.scr === 3, D.scr); ok('отметка на карточке не стирает подзадачу коллеги', D.r2.some(s => s.id === 'd') && D.r2.find(s => s.id === 'c').done, D.r2);

  const D3 = await page.evaluate(async () => { const f = window.fetch, row = DEMO_DB.project_tasks.find(t => t.project_id === window.__p && t.status !== 'done'), was = row.subtasks.map(x => Object.assign({}, x)); window.fetch = async (u, o) => /project_tasks\?select=subtasks/.test(String(u.url || u)) ? Promise.reject(new TypeError('нет связи')) : f(u, o); await tTaskPatch(row.id, { subtasks: was.concat([{ id: 'z', title: 'Моя новая', done: false }]) }, { subtasks: was }); window.fetch = f; return row.subtasks.some(s => s.id === 'z'); });
  ok('сверка не удалась — моя правка всё равно записана', D3 === true);

  console.log('[E] этап и Планёрка');
  const E = await page.evaluate(async () => { const zz = ms => new Promise(r => setTimeout(r, ms)), st = DEMO_DB.project_stages.filter(s => s.project_id === window.__p).sort((a, b) => a.idx - b.idx)[4]; pdTab('stages'); await zz(300); pdEditStage(st.id); await zz(200); Object.assign(st, { note: 'Комментарий коллеги', status: 'review' }); document.getElementById('pd2-link').value = 'https://example.com/m'; pdSaveStage(st.id); await zz(600);
    const e = { note: st.note, status: st.status, link: st.link }; const ag = DEMO_DB.project_tasks.find(t => !t.project_id && t.status === 'wait'); ag.subtasks = [{ title: 'Раз', done: false }]; try { closeProject(); } catch (_) {} agNav('planner'); await zz(1300); const t = OP.tasks.find(x => x.id === ag.id); t.subtasks = [{ title: 'Раз', done: false }]; ag.subtasks = [{ title: 'Раз', done: false }, { title: 'Коллега', done: false }]; opCardSub(ag.id, 0); await zz(600); return Object.assign(e, { sub: ag.subtasks.map(s => s.title + (s.done ? '+' : '')).join(), scr: t.subtasks.length }); });
  ok('этап: моя ссылка записана, статус и комментарий коллеги целы', E.link === 'https://example.com/m' && E.note === 'Комментарий коллеги' && E.status === 'review', E); ok('Планёрка: отметка на карточке не стирает подзадачу коллеги', E.sub === 'Раз+,Коллега' && E.scr === 2, E);
  ok('ошибок страницы нет', !errs.length, errs.slice(0, 4));
  await b.close(); console.log('\n' + pass + ' ok · ' + fail + ' fail'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
