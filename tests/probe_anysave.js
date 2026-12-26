/* probe_anysave — дашборд из любой таблицы сохраняется в проекте и открывается с теми же цифрами. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
(async () => {
  const b = await chromium.launch(), page = await b.newPage({ viewport: { width: 1500, height: 1000 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  const R = await page.evaluate(async () => {
    const say = []; window.toast = t => say.push(String(t)); window.ADS_ON = true; window.LIVE = false;
    const me = { id: 'u1', full_name: 'Нур-Ислам', role: 'agency_owner', agency_id: 'AG', agencyModules: { ads: true } }; window.tMe = () => me; window.ME = me; window.TEAM = [];
    window.agIsOwner = () => me.role === 'agency_owner'; window.agCanEditProject = () => true; window.giEnsureStatus = async () => ({ status: 'inactive' }); window.tLoadProjectWork = null; window.tLoadProjectToday = null;
    const DB = [], log = []; let broken = null, lost = false;
    /* База в памяти: ровно те вызовы, которые делает экран. */
    const from = t => { const q = { op: 'select', f: [] }; const run = async () => {
      log.push(t + ':' + q.op); if (t !== 'project_tables') return { data: [], error: null }; if (broken) return { data: null, error: broken };
      const hit = r => q.f.every(([k, v]) => r[k] === v), copy = x => JSON.parse(JSON.stringify(x));
      if (q.op === 'upsert') { if (!DB.some(r => r.id === q.v.id)) DB.push(copy(q.v)); if (lost) { lost = false; return { data: null, error: { code: '', message: 'Failed to fetch' } }; } return { data: null, error: null }; }
      if (q.op === 'update') { const l = DB.filter(hit); l.forEach(r => Object.assign(r, copy(q.v))); return { data: copy(l), error: null }; }
      if (q.op === 'delete') { const l = DB.filter(hit); l.forEach(r => DB.splice(DB.indexOf(r), 1)); return { data: l, error: null }; }
      const l = copy(DB.filter(hit)); return { data: q.one ? l[0] || null : l, error: null }; };
      const o = { select: () => o, order: () => o, limit: () => o, in: () => o, range: () => o, eq: (k, v) => (q.f.push([k, v]), o), maybeSingle: () => (q.one = 1, o),
        upsert: v => (q.op = 'upsert', q.v = v, o), update: v => (q.op = 'update', q.v = v, o), delete: () => (q.op = 'delete', o), then: (a, z) => run().then(a, z) }; return o; };
    window.SB = { from }; PROJECTS = [{ id: 'p1', name: 'DeTroyd Smart', status: 'active', _stages: [], _tasks: [], _appr: [], _reports: [], _ads: { accounts: [], facts: [], imports: [] } }]; window.PROJECTS = PROJECTS;
    pdTabCur = 'ads'; openProject(0); pdTab('ads');
    const nums = () => UT.T.metrics.map(c => c.h + '=' + _utVal(c, utAgg(utPick(), c))).join('; '), btn = () => document.getElementById('ut-save'), o = {}, wait = ms => new Promise(r => setTimeout(r, ms));
    const csv = 'Дата;Формат;Цена продажи;Стоимость;Охват;Лайки\n01.12.2026;Reels;10,5;100;1 000;50\n02.12.2026;Пост;20;200;500;10\n03.12.2026;Reels;30;300;2 000;90\n04.12.2026;Пост;;400;н/д;\nИтого;;;1000;3 500;150\n';
    utOpen(); await utFile(new File([csv], 'Отчёт <b>.csv'));
    o.first = [btn().hidden, btn().textContent, btn().disabled];
    utAnswer('sum:стоимость', 'sum'); utSet('m', UT.T.metrics.findIndex(c => c.h === 'Лайки')); const d = UT.T.dims.find(x => x.h === 'Формат'); utFilter(d.i, 'Reels'); utSet('avg', 1); o.before = nums();
    utSave(); utSave(); await wait(60); o.rows = DB.length; o.afterBtn = [btn().textContent, btn().disabled]; o.say = say.join();
    o.proj = DB[0] && [DB[0].project_id, DB[0].title, DB[0].rows_total];
    utSet('avg', 0); o.dirty = btn().textContent; utSave(); await wait(60); o.upd = [DB.length, DB[0].state.avg]; utSet('avg', 1); utSave(); await wait(60);
    pd2Close(); await utList(PROJECTS[0]); o.list = document.querySelector('.ut-list') && document.querySelector('.ut-list').innerText; o.xss = document.querySelectorAll('.ut-list b b').length;
    await utOpenSaved(DB[0].id); o.after = nums(); o.same = [UT.T.metrics[UT.m].h, UT.avg, Object.values(UT.f).join(), btn().textContent, UT.T.ask.map(q => q.val).join()];
    // xlsx-ячейки: доли, даты, валюта, скрытый лист, пустые
    const sh = [{ name: 'А', merges: [[0, 1, 1, 1]], errs: 2, hid: 1, rows: [{ n: 3, c: [{ k: 's', v: 'Дата' }, , { k: 's', v: '7' }] }, { n: 9, c: [{ k: 'd', v: '2026-12-01' }, { k: 'p', v: .25 }, { k: 'n', v: 5, cur: 'USD' }, null, { k: 'n', v: 0 }] }] }, { name: 'Б', hidden: true, rows: [], merges: [] }];
    const un = _utUnpack(JSON.parse(JSON.stringify(_utPack(sh)))); o.pack = JSON.stringify(un) === JSON.stringify([{ name: 'А', merges: sh[0].merges, errs: 2, hid: 1, rows: sh[0].rows.map(r => ({ n: r.n, c: Array.from(r.c, x => x || null) })) }, { name: 'Б', hidden: true, rows: [], merges: [] }]);
    // удаление — через вопрос
    pd2Close(); utDelAsk(DB[0].id); o.ask = /Удалить дашборд/.test(document.getElementById('ov-pd2').innerText) && DB.length === 1; await utDel(DB[0].id); await wait(30); o.del = [DB.length, !!document.querySelector('.ut-list')];
    // базы ещё нет, сеть упала, файл огромный
    const fresh = async () => { utOpen(); await utFile(new File([csv], 'a.csv')); say.length = 0; };
    broken = { code: 'PGRST205', message: "Could not find the table 'public.project_tables' in the schema cache" }; await fresh(); await utSave(); o.off = say.join(); await utList(PROJECTS[0]); o.offList = [!!document.querySelector('.ut-list'), /Не удалось загрузить/.test(document.body.innerText)];
    broken = { code: '', message: 'Failed to fetch' }; await fresh(); await utSave(); const nid = UT.nid; o.net = say.join(); o.keep = !!UT.T && btn().textContent; broken = null; await utSave(); o.retry = [DB.length, DB[0].id === nid];
    let big = 'Товар;Сумма\n'; for (let i = 0; i < 130000; i++) big += 'Товар с длинным названием ' + i + ';' + i + '\n'; utOpen(); await utFile(new File([big], 'big.csv')); say.length = 0; await utSave(); o.big = [say.join(), DB.length];
    // два проекта подряд: медленный файл первого клиента не попадает ко второму
    PROJECTS.push({ id: 'p2', name: 'DTR SYSTEM', status: 'active', _stages: [], _tasks: [], _appr: [], _reports: [], _ads: { accounts: [], facts: [], imports: [] } });
    const slow = (n, ms, v) => { const f = new File(['Товар;Сумма\nА;' + v + '\nБ;' + v + '\nВ;' + v + '\n'], n), g = f.arrayBuffer.bind(f); f.arrayBuffer = async () => { await wait(ms); return g(); }; return f; };
    DB.length = 0; pdIdx = 0; utOpen(); const s1 = utFile(slow('client1.csv', 120, 1)); pd2Close(); pdIdx = 1; utOpen(); await utFile(slow('client2.csv', 10, 2)); await s1; await utSave(); o.race = [UT.file, DB.map(r => r.title + '>' + r.project_id).join()];
    const s2 = utFile(slow('a.csv', 120, 1)); await utFile(slow('b.csv', 10, 2)); await s2; const s3 = UT.file; const s4 = utFile(slow('c.csv', 120, 1)); await utOpenSaved(DB[0].id); await s4; o.race2 = [s3, UT.title]; pdIdx = 0;
    // ответ сервера потерялся, а человек успел ответить на вопрос
    DB.length = 0; await fresh(); lost = true; await utSave(); utAnswer('sum:стоимость', 'sum'); await utSave(); o.lost = [DB.length, DB[0].state.ans['sum:стоимость'], btn().textContent];
    // то же открыли в другом окне и изменили
    DB[0].updated_at = 'другое'; utSet('avg', 1); say.length = 0; await utSave(); o.clash = [say.join(), DB[0].state.avg];
    broken = { code: '23514', message: 'check' }; await fresh(); await utSave(); o.chk = say.join(); broken = null;
    // только смотрит
    me.role = 'member'; me.permissions = { projects: { view: true, edit: false } }; await utList(PROJECTS[0]); o.view = [...document.querySelectorAll('.ut-list button')].map(x => x.textContent.trim().slice(0, 7)).join(); await utOpenSaved(DB[0].id); o.viewBtn = btn().hidden; say.length = 0; await utSave(); o.deny = say.join();
    return o;
  });
  ok('кнопка «Сохранить» появляется после чтения файла', R.first[0] === false && R.first[1] === 'Сохранить' && !R.first[2], R.first);
  ok('двойное нажатие сохраняет один раз, в свой проект', R.rows === 1 && R.proj[0] === 'p1' && R.proj[2] === 4, [R.rows, R.proj]);
  ok('после сохранения кнопка гаснет, изменили вид — предлагает сохранить изменения', R.afterBtn[0] === 'Сохранено' && R.afterBtn[1] && R.dirty === 'Сохранить изменения', [R.afterBtn, R.dirty]);
  ok('изменения пишутся в ту же запись', R.upd[0] === 1 && R.upd[1] === 0, R.upd);
  ok('открытый заново дашборд показывает те же цифры', R.after === R.before && /Лайки=140/.test(R.before) && /Стоимость=400/.test(R.before), [R.before, R.after]);
  ok('помнит показатель, режим, фильтр и ответ на вопрос', R.same.join('|') === 'Лайки|1|Reels|Сохранено|sum', R.same);
  ok('даты, доли, валюта и скрытые листы переживают сохранение', R.pack === true);
  ok('в проекте виден список; название из файла не исполняется', /Отчёт <b>/.test(R.list || '') && R.xss === 0, R.list);
  ok('удаляет только после подтверждения', R.ask === true && R.del[0] === 0 && R.del[1] === false, [R.ask, R.del]);
  ok('таблицы в базе ещё нет — «Сохранение ещё не включено», без красной ошибки в проекте', R.off === 'Сохранение ещё не включено' && !R.offList[0] && !R.offList[1], [R.off, R.offList]);
  ok('связь оборвалась — дашборд на месте, повтор не заводит вторую копию', /Не удалось сохранить/.test(R.net) && R.keep === 'Сохранить' && R.retry[0] === 1 && R.retry[1], [R.net, R.keep, R.retry]);
  ok('слишком большую таблицу не сохраняет и объясняет почему', /слишком большая/.test(R.big[0]) && R.big[1] === 1, R.big);
  ok('медленный файл одного клиента не попадает в проект другого', R.race.join('|') === 'client2.csv|client2>p2', R.race);
  ok('побеждает последний выбранный файл или открытый дашборд', R.race2.join('|') === 'b.csv|client2', R.race2);
  ok('ответ сервера потерялся — повтор досылает новые ответы', R.lost.join('|') === '1|sum|Сохранено', R.lost);
  ok('изменили в другом окне — не затирает, а говорит', /в другом окне/.test(R.clash[0]) && R.clash[1] === 0, R.clash);
  ok('база отказала из-за размера — так и сказано, а не «проверьте интернет»', /слишком большая/.test(R.chk), R.chk);
  ok('кто может только смотреть — открывает, но не меняет и не удаляет', !/Удалить/.test(R.view) && R.viewBtn === true && /Нет права/.test(R.deny), [R.view, R.viewBtn, R.deny]);
  const bad = errs.filter(x => /SyntaxError|is not defined|Cannot read|Cannot set|is not a function/.test(x));
  ok('нет ошибок исполнения', bad.length === 0, bad.slice(0, 3));
  console.log('\n──────── ' + pass + ' ok · ' + fail + ' fail ────────');
  await b.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('  ✗ проба рухнула → ' + String(e).slice(0, 600)); process.exit(1); });
