/* probe_opprtask — задачу проекта правят прямо в окне Планёрки, не уходя в проект.

   Нажали задачу проекта — открывается окно Планёрки «Задача», вид «Задача
   проекта»: проект (не меняется), этап проекта, название, описание,
   подзадачи, ответственные, срок, приоритет, сложность, колонка. Уходит
   только изменённое — одной записью путём проекта (update_project_task);
   колонка — сменой статуса проекта; «На проверке» — тем же окном «Кто
   проверит работу?». Файлы, комментарии и историю — кнопкой «Открыть в
   проекте». Что можно — как у базы: руководитель, ведущий проекта или право
   «Проекты · правка» — всё; ответственный — подзадачи и колонку; остальные —
   только смотрят. Удалять задачу проекта из Планёрки нельзя.
   База — op_fake.js: 14.12.2026, вошёл Нур-Ислам (владелец, u1). DeTroyd Smart
   (p1) ведёт Стажёр (u3); его этапы — «Контент · январь» (идёт) и «Бриф» (сдан).
   t3 «Контент-план на январь» — p1, Стажёр, срок 20.12, 4 подзадачи, Inbox;
   t4 «Съёмка рилс — 3 ролика» — p1, Нур-Ислам и Мираншах, «Сегодня». */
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
  await page.evaluate(OP_FAKE, NOW);
  await page.evaluate(() => { window.agCanEdit = () => false; });   /* права «Проекты · правка» нет ни у кого — решают роль и ведение проекта */
  await page.waitForTimeout(300);
  const calls = (k) => page.evaluate((k) => __calls.filter(c => c[0] === k), k);
  const reset = () => page.evaluate(() => { __calls.length = 0; window.__toasts = []; });
  const as = (me) => page.evaluate((me) => { window.__me = me; OP.loaded = false; return opLoad(true).then(opPaint); }, me);
  const open = async (id) => { await page.evaluate((id) => opTwOpen(id), id); await page.waitForTimeout(150); };
  const tw = () => page.evaluate(() => { const m = document.getElementById('op-tw'); if (!m) return null; const t = e => e ? e.textContent.replace(/\s+/g, ' ').trim() : '';
    const dis = s => { const e = m.querySelector(s); return e ? !!e.disabled : null; };
    return { h: t(m.querySelector('.op-tw-h h3')), kind: t(m.querySelector('[aria-label="Чья задача"] .op-btn[aria-pressed="true"]')),
      title: (m.querySelector('#op-tw-title') || {}).value, proj: t(m.querySelector('#op-tw-proj option:checked')), projDis: dis('#op-tw-proj'),
      stage: (m.querySelector('#op-tw-stage') || {}).value, stageOpts: Array.from(m.querySelectorAll('#op-tw-stage option')).map(t), stageDis: dis('#op-tw-stage'),
      titleDis: dis('#op-tw-title'), descDis: (e => !e || !e.isContentEditable)(m.querySelector('#op-tw-desc')), priDis: dis('#op-tw-pri'), colDis: dis('#op-tw-col'), subDis: dis('.op-tw-ck'),
      due: t(m.querySelector('#dpw-op-tw-due .dp-val')) || t(m.querySelector('.op-tw-dt .op-tw-fld')), more: !!m.querySelector('.op-tw-more'),
      ok: t(m.querySelector('.op-tw-ok')), rvb: Array.from(m.querySelectorAll('.op-tw-rvbox .op-btn')).map(t), btns: Array.from(m.querySelectorAll('.op-tw-foot .op-btn')).map(t), tg: !!m.querySelector('#op-tw-tg'),
      rec: !!m.querySelector('#op-tw-rec'), vis: !!m.querySelector('[aria-label="Кто видит"]'), dir: !!m.querySelector('#op-tw-dir'),
      addSub: !!m.querySelector('.op-tw-add'), atts: Array.from(m.querySelectorAll('.op-tw-att')).map(t), addAtt: !!m.querySelector('.op-tw-attb'), notes: Array.from(m.querySelectorAll('.op-tw-note')).map(t) }; });
  const toasts = () => page.evaluate(() => (window.__toasts || []).join('|'));

  console.log('[A] владелец открыл задачу проекта');
  await reset();
  await page.click('.op-card[data-tid="t3"] .op-ct'); await page.waitForTimeout(200);
  let w = await tw();
  ok('нажали t3 — окно Планёрки «Задача», вид «Задача проекта», в проект не уводит', w && w.h === 'Задача' && w.kind === 'Задача проекта' && (await page.evaluate(() => __dl.length)) === 0, w);
  ok('проект — DeTroyd Smart, сменить нельзя; этапы — «Без этапа» и «Контент · январь» (сданный «Бриф» не предлагаем)',
    w && w.proj === 'DeTroyd Smart' && w.projDis === true && w.stage === '' && w.stageOpts.join('|') === 'Без этапа|Контент · январь' && w.stageDis === false, w);
  ok('владельцу можно всё: название, описание, приоритет, колонка, подзадачи, ответственные', w && !w.titleDis && !w.descDis && !w.priDis && !w.colDis && !w.subDis && w.more, w);
  ok('у задачи проекта нет повтора, «Кто видит», направления, Telegram-галки и «Удалить»; есть «Открыть в проекте» и «Сохранить»',
    w && !w.rec && !w.vis && !w.dir && !w.tg && w.btns.indexOf('Удалить') < 0 && w.btns.indexOf('Открыть в проекте') >= 0 && w.ok === 'Сохранить', w);
  ok('файлы — в проекте: добавить здесь нельзя', w && !w.addAtt, w);

  console.log('\n[B] правка уходит одной записью путём проекта — только изменённое');
  await page.fill('#op-tw-title', 'Контент-план на январь и февраль');
  await page.evaluate(() => { opTwSet('due', '2026-12-22'); OP.tw.pri = 'urgent_important'; OP.tw.stage = 's1'; opTwWho('u2'); });
  await page.click('#op-tw .op-tw-ck >> nth=0');
  await reset(); await page.click('#op-tw .op-tw-ok'); await page.waitForTimeout(250);
  const pp = await calls('projPatch'), ua = await calls('updAgency');
  const P = pp[0] && pp[0][2];
  ok('одна запись projPatch по t3, в дела агентства — ничего', pp.length === 1 && pp[0][1] === 't3' && ua.length === 0, { pp, ua });
  ok('в записи ровно: название, подзадачи, ответственные (Стажёр, Мираншах), срок 22.12, приоритет, этап s1',
    P && JSON.stringify(Object.keys(P).sort()) === '["assignee_id","assignees","due_date","priority","stage_id","subtasks","title"]'
    && P.title === 'Контент-план на январь и февраль' && P.assignee_id === 'u3' && JSON.stringify(P.assignees) === '["u3","u2"]' && P.due_date === '2026-12-22'
    && P.priority === 'urgent_important' && P.stage_id === 's1' && P.subtasks.length === 4 && P.subtasks[0].done === true && P.subtasks.filter(x => x.done).length === 1, P);
  ok('окно закрылось, «Сохранено», на карточке новое название', !(await tw()) && (await toasts()) === 'Сохранено'
    && (await page.evaluate(() => document.querySelector('.op-card[data-tid="t3"] .op-ct').textContent.trim())) === 'Контент-план на январь и февраль', await toasts());

  console.log('\n[C] ничего не меняли — ничего не пишем');
  await open('t3'); await reset(); await page.click('#op-tw .op-tw-ok'); await page.waitForTimeout(200);
  ok('«Сохранить» без правок — ни projPatch, ни переноса', (await calls('projPatch')).length === 0 && (await calls('moveProject')).length === 0 && !(await tw()));

  console.log('\n[D] колонка в окне — смена статуса проекта');
  await open('t3'); await page.selectOption('#op-tw-col', 'c3'); await reset(); await page.click('#op-tw .op-tw-ok'); await page.waitForTimeout(250);
  const mv = await calls('moveProject');
  ok('«В работе» — путь проекта: t3 → active, полей не пишем', JSON.stringify(mv.map(c => c.slice(1))) === '[["t3","active"]]' && (await calls('projPatch')).length === 0, mv);
  ok('карточка в «В работе»', (await page.evaluate(() => document.querySelector('.op-card[data-tid="t3"]').closest('.op-lane').dataset.cid)) === 'c3');

  console.log('\n[E] «На проверке» в окне — сначала «Кто проверит работу?»');
  await page.evaluate(() => { PROJECTS.length = 0; PROJECTS.push({ id: 'p1', name: 'DeTroyd Smart', leads: [], _stages: [], _tasks: [{ id: 't3', project_id: 'p1', title: 'Контент-план на январь и февраль', status: 'active', attachments: [] }] }); });
  await open('t3'); await page.selectOption('#op-tw-col', 'c4'); await reset(); await page.click('#op-tw .op-tw-ok'); await page.waitForTimeout(250);
  const rv = await page.evaluate(() => { const m = document.querySelector('#ov-pd2.on .modal.pkrv'); return m && m.querySelector('.pkrv-sub').textContent.trim(); });
  ok('окно задачи закрылось, открылось «Кто проверит работу?» по t3; до выбора — ни записи, ни переноса',
    !(await tw()) && rv === 'Контент-план на январь и февраль · DeTroyd Smart' && (await calls('moveProject')).length === 0 && (await calls('projPatch')).length === 0, rv);
  await page.evaluate(() => pd2Close()); await page.waitForTimeout(150);

  console.log('\n[F] «Открыть в проекте» — файлы, комментарии, история');
  await open('t3'); await page.click('#op-tw .op-tw-foot .op-btn:has-text("Открыть в проекте")'); await page.waitForTimeout(150);
  ok('ведёт в задачу в проекте, окно Планёрки закрыто', JSON.stringify(await page.evaluate(() => __dl.slice(-1)[0])) === '["p1","task","t3"]' && !(await tw()));

  console.log('\n[G] ответственный без прав на проект — только подзадачи и колонка');
  await as({ id: 'u2', full_name: 'Мираншах', role: 'member', agency_id: 'AG' });
  await open('t4'); w = await tw();
  ok('Мираншах в t4: название, описание, приоритет, этап — только смотреть; подзадачи и колонка — можно; «Сохранить» есть',
    w && w.titleDis && w.descDis && w.priDis && w.stageDis && !w.subDis && !w.colDis && !w.more && w.ok === 'Сохранить', w);
  await page.click('#op-tw .op-tw-ck >> nth=1');
  await reset(); await page.click('#op-tw .op-tw-ok'); await page.waitForTimeout(250);
  const g = await calls('projPatch');
  ok('уходит только подзадачи (2 из 3 сделаны) — то, что база разрешает ответственному', g.length === 1 && JSON.stringify(Object.keys(g[0][2])) === '["subtasks"]' && g[0][2].subtasks.filter(x => x.done).length === 2, g);
  /* база отказала — окно остаётся, понятная причина, на карточке ничего не поменялось */
  await page.evaluate(() => { window.__pp0 = OP_IO.projPatch; OP_IO.projPatch = async () => { throw new Error('assignee_can_only_change_status_and_timers'); }; });
  await open('t4'); await page.click('#op-tw .op-tw-ck >> nth=2'); await reset(); await page.click('#op-tw .op-tw-ok'); await page.waitForTimeout(250);
  w = await tw();
  ok('база не приняла — окно открыто, «Сохранить» снова доступна, подсказка «Вам можно менять подзадачи и колонку…»',
    w && w.ok === 'Сохранить' && !(await page.evaluate(() => document.querySelector('#op-tw .op-tw-ok').disabled)) && (await toasts()) === 'Вам можно менять подзадачи и колонку — остальное правит ведущий проекта', { w, t: await toasts() });
  ok('в задаче остались 2 из 3 сделанных', (await page.evaluate(() => opTaskById('t4').subtasks.filter(x => x.done).length)) === 2);
  await page.evaluate(() => { OP_IO.projPatch = window.__pp0; opTwClose(); });

  console.log('\n[H] чужая задача — только смотреть');
  /* t6 — DeTroyd System, ответственный Нур-Ислам; Мираншах в ней не участвует (в t3 его добавили в [B]) */
  await open('t6'); w = await tw();
  ok('Мираншах в t6 (не его, проект не ведёт): всё выключено, «Закрыть» вместо «Сохранить», «Открыть в проекте» есть',
    w && w.titleDis && !w.ok && !w.addSub && w.colDis && w.btns.indexOf('Закрыть') >= 0 && w.btns.indexOf('Открыть в проекте') >= 0, w);
  await page.evaluate(() => opTwClose());

  console.log('\n[I] ведущий проекта — всё');
  await as({ id: 'u3', full_name: 'Стажёр', role: 'member', is_pm: true, agency_id: 'AG' });
  await open('t4'); w = await tw();
  ok('Стажёр ведёт DeTroyd Smart — в t4 (не его) правит название, этап, ответственных', w && !w.titleDis && !w.stageDis && w.more && w.ok === 'Сохранить', w);
  await page.evaluate(() => opTwClose());
  await open('t8'); w = await tw();
  ok('Стажёр — PM и ведёт DeTroyd Smart: по t8 на проверке решает сам', w && JSON.stringify(w.rvb) === '["Вернуть в работу","Утвердить"]', w && w.rvb);
  await page.evaluate(() => opTwClose());
  await as({ id: 'u3', full_name: 'Стажёр', role: 'member', agency_id: 'AG' });
  await open('t8'); w = await tw();
  ok('ведёт проект, но не PM — решения нет (review_decide не пустит), только подсказка', w && w.rvb.length === 0 && w.notes.some(n => /Статус меняет/.test(n)), w);
  await page.evaluate(() => opTwClose());

  console.log('\n[J] на утверждении — решение в окне, как у дела агентства');
  await as({ id: 'u1', full_name: 'Нур-Ислам', role: 'agency_owner', agency_id: 'AG' });
  await open('t8'); w = await tw();
  ok('t8 на проверке (проект): «Утвердить» и «Вернуть в работу» у владельца', w && JSON.stringify(w.rvb) === '["Вернуть в работу","Утвердить"]', w && w.rvb);
  await reset(); await page.click('#op-tw .op-tw-rvbox .op-btn:has-text("Утвердить")'); await page.waitForTimeout(250);
  ok('«Утвердить» — review_decide по t8', JSON.stringify((await calls('decide')).map(c => c.slice(1, 3))) === '[["t8","approve"]]');
  const nv = (await calls('notify')).map(c => [c[1], c[2], c[3].project_name, c[3].status]);
  ok('Мираншаху (ответственный t8) — решение с названием проекта «DeTroyd Smart»', JSON.stringify(nv) === '[["u2","review_verdict","DeTroyd Smart","approved"]]', nv);

  console.log('\n[L] право «Проекты · правка» — всё, как у ведущего');
  await as({ id: 'u2', full_name: 'Мираншах', role: 'member', agency_id: 'AG' });
  await page.evaluate(() => { window.agCanEdit = (m) => m === 'projects'; });
  await open('t6'); w = await tw();
  ok('Мираншах с правом на проекты — в t6 (DeTroyd System, не его) правит название и ответственных', w && !w.titleDis && w.more && w.ok === 'Сохранить', w);
  await page.evaluate(() => { opTwClose(); window.agCanEdit = () => false; });
  await as({ id: 'u1', full_name: 'Нур-Ислам', role: 'agency_owner', agency_id: 'AG' });

  console.log('\n[K] завершённый проект — только смотреть');
  /* t11 — проект p4 в архиве, ответственный Нур-Ислам */
  await open('t11'); w = await tw();
  ok('t11 (проект в архиве): у владельца всё выключено, «Закрыть», «Открыть в проекте» есть', w && w.titleDis && !w.ok && w.colDis && w.btns.indexOf('Закрыть') >= 0 && w.btns.indexOf('Открыть в проекте') >= 0, w);
  await page.evaluate(() => opTwClose());

  ok('ошибок страницы нет', errs.length === 0, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
