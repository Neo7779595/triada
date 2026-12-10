/* probe_nostage — задачу можно создать и вести без этапа.

   Раньше окно задачи требовало этап («Выбери этап»), а в проекте без
   активных этапов задачу нельзя было создать вовсе. Теперь этап необязателен:
   — в списке этапов первым идёт «Без этапа»; по умолчанию — этап в работе;
   — в проекте без этапов окно открывается сразу с «Без этапа»;
   — у существующей задачи этап можно снять (в базу уходит пустой этап —
     update_project_task понимает его как «без этапа»);
   — на доске у такой задачи нет строки этапа, а в фильтре «Этап» есть
     пункт «Без этапа»;
   — быстрая задача тоже создаётся без этапа.
   Подменены только запись задачи (tTaskAdd/tTaskUpdate) — записью. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

const setup = () => {
  window.__origUpd = window.__origUpd || window.tTaskUpdate;                      // настоящая правка — для проверки отказов сервера
  window.toast = t => (window.__toasts = (window.__toasts || [])).push(t);
  window.tMe = () => ({ id: 'u1', full_name: 'DTR', role: 'agency_owner', agency_id: 'AG' });
  window.__add = []; window.__upd = [];
  window.tTaskAdd = async (pid, row) => { window.__add.push({ pid, row }); };
  window.tTaskUpdate = async (id, patch) => { window.__upd.push({ id, patch }); };
  window.tLoadProjectWork = async () => {};
  PROJECTS.length = 0;
  PROJECTS.push({ id: 'p1', name: 'MATRAS PREMIER', status: 'active', _team: [],
    _stages: [{ id: 's1', name: 'Бриф', status: 'done', idx: 0 }, { id: 's2', name: 'Съёмка', status: 'active', idx: 1 }],
    _tasks: [
      { id: 't1', project_id: 'p1', stage_id: 's2', title: 'Сценарий', status: 'wait', assignees: [], subtasks: [], attachments: [] },
      { id: 't2', project_id: 'p1', stage_id: null, title: 'Без этапа задача', status: 'wait', assignees: [], subtasks: [], attachments: [] }] });
  PROJECTS.push({ id: 'p2', name: 'Пустой', status: 'active', _team: [], _stages: [], _tasks: [] });
  window._pdProj = 'p1'; pdIdx = 0;
};
const opts = () => [...document.querySelectorAll('#seldd-pd2-stg .dd-opt')].map(o => o.dataset.l);
const cur = () => ({ v: (document.getElementById('pd2-stg') || {}).value, l: ((document.getElementById('pd2-stg-lbl') || {}).textContent || '').trim() });

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1480, height: 1000 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(setup);

  console.log('[A] новая задача в проекте с этапами');
  const A = await page.evaluate(async ([o, c]) => {
    await pdNewTask('wait'); await new Promise(r => setTimeout(r, 100));
    return { opts: (0, eval)('(' + o + ')')(), cur: (0, eval)('(' + c + ')')() };
  }, [opts.toString(), cur.toString()]);
  ok('первым пунктом — «Без этапа»', A.opts[0] === 'Без этапа', A.opts);
  ok('по умолчанию — этап в работе', A.cur.v === 's2' && /^Съёмка/.test(A.cur.l), A.cur);
  const A2 = await page.evaluate(async () => {
    document.getElementById('pd2-ttl').value = 'Новая без этапа';
    const o = [...document.querySelectorAll('.dd-opt')].find(x => x.dataset.l === 'Без этапа'); selPick('pd2-stg', o.dataset.v, o.dataset.l, o);
    window.__toasts = []; pdAddTask(); await new Promise(r => setTimeout(r, 50));
    return { add: window.__add.slice(), toasts: window.__toasts.slice() };
  });
  ok('выбрали «Без этапа» — задача создаётся, без «Выбери этап»', A2.add.length === 1 && !A2.toasts.some(t => /этап/i.test(t)), A2);
  ok('в базу уходит задача без этапа', A2.add[0] && A2.add[0].row.stage_id === null && A2.add[0].row.title === 'Новая без этапа', A2.add[0]);

  console.log('\n[B] проект без этапов');
  const B = await page.evaluate(async ([o, c]) => {
    pd2Close(); window._pdProj = 'p2'; pdIdx = 1; window.__add = [];
    await pdNewTask('wait'); await new Promise(r => setTimeout(r, 100));
    const form = !!document.getElementById('pd2-ttl');
    const r = { form, opts: (0, eval)('(' + o + ')')(), cur: (0, eval)('(' + c + ')')() };
    if (form) { document.getElementById('pd2-ttl').value = 'Первая'; pdAddTask(); await new Promise(rr => setTimeout(rr, 50)); }
    r.add = window.__add.slice();
    return r;
  }, [opts.toString(), cur.toString()]);
  ok('окно задачи открывается, а не «Нет активных этапов»', B.form, B);
  ok('этап сразу «Без этапа»', B.cur.v === '' && B.cur.l === 'Без этапа', B.cur);
  ok('и задача создаётся', B.add.length === 1 && B.add[0].row.stage_id === null, B.add);

  console.log('\n[C] снять этап у существующей задачи');
  const C = await page.evaluate(async () => {
    pd2Close(); window._pdProj = 'p1'; pdIdx = 0;
    await pdTaskEdit('t1'); await new Promise(r => setTimeout(r, 100));
    const o = [...document.querySelectorAll('.dd-opt')].find(x => x.dataset.l === 'Без этапа'); selPick('pd2-stg', o.dataset.v, o.dataset.l, o);
    pdSaveTask('t1'); await new Promise(r => setTimeout(r, 50));
    return window.__upd.slice();
  });
  ok('снятый этап уходит в базу как снятый (ключ есть, значение пустое)', C.length === 1 && ('stage_id' in C[0].patch) && C[0].patch.stage_id === null, C);

  console.log('\n[D] доска');
  const D = await page.evaluate(async () => {
    pd2Close(); PK_F_STAGE = 'all';
    openProject(0); pdTab('kanban'); await new Promise(r => setTimeout(r, 300));
    const card = t => { const c = document.querySelector('.pk-card[data-tkid="' + t + '"]'); return c ? !!c.querySelector('.pk-stage') : null; };
    const T = PROJECTS[0]._tasks;
    PK_F_STAGE = '_none'; const onlyNone = T.filter(_pkMatch).map(t => t.id);
    PK_F_STAGE = 's2'; const onlyS2 = T.filter(_pkMatch).map(t => t.id);
    const pop = document.getElementById('pk-fpop');
    const stg = pop ? [...pop.querySelectorAll('*')].filter(e => /pkSetStage\('_none'\)/.test(e.getAttribute('onclick') || '')) : [];
    const r = { t1: card('t1'), t2: card('t2'), onlyNone, onlyS2, filterOpt: stg.length > 0 && /Без этапа/.test(stg[0].textContent || '') };
    /* включили «Без этапа», а последней такой задаче поставили этап — пункт остаётся */
    const hasOpt = () => { const pp = document.getElementById('pk-fpop'); return !!pp && [...pp.querySelectorAll('*')].some(e => /pkSetStage\('_none'\)/.test(e.getAttribute('onclick') || '')); };
    PK_F_STAGE = '_none'; T[1].stage_id = 's2'; pdTab('kanban'); await new Promise(rr => setTimeout(rr, 200));
    r.keep = hasOpt();
    PK_F_STAGE = 'all'; pdTab('kanban'); await new Promise(rr => setTimeout(rr, 200));
    r.gone = !hasOpt();
    T[1].stage_id = null;
    return r;
  });
  ok('у задачи с этапом строка этапа на карточке есть, у задачи без этапа — нет', D.t1 === true && D.t2 === false, D);
  ok('фильтр «Без этапа» показывает только задачи без этапа', JSON.stringify(D.onlyNone) === '["t2"]', D.onlyNone);
  ok('фильтр по этапу их не показывает', JSON.stringify(D.onlyS2) === '["t1"]', D.onlyS2);
  ok('в фильтре «Этап» есть пункт «Без этапа»', D.filterOpt, D);
  ok('пока фильтр «Без этапа» включён, пункт не пропадает, даже если таких задач не осталось', D.keep, D);
  ok('выключен и задач без этапа нет — пункта нет', D.gone, D);

  console.log('\n[E] быстрая задача');
  const E = await page.evaluate(async () => {
    closeProject(); window.__add = [];
    await quickTaskOpen(); await new Promise(r => setTimeout(r, 100));
    document.getElementById('qt-proj').value = 'p2'; await _qtOnProject('p2'); await new Promise(r => setTimeout(r, 100));
    const cur = { v: document.getElementById('qt-stg') && document.getElementById('qt-stg').value, l: ((document.getElementById('qt-stg-lbl') || {}).textContent || '').trim() };
    const sub = ((document.querySelector('#ov-pd2 .modal-h p') || {}).textContent || '');
    const req = /Этап\s*\*/.test((document.querySelector('#qt-stage-wrap') || {}).parentElement ? document.querySelector('#qt-stage-wrap').parentElement.textContent : '');
    document.getElementById('qt-ttl').value = 'Быстрая без этапа';
    quickTaskCreate(); await new Promise(r => setTimeout(r, 50));
    return { cur, req, sub, add: window.__add.slice() };
  });
  ok('в проекте без этапов быстрая задача — сразу «Без этапа», не «Нет активных этапов»', E.cur.v === '' && E.cur.l === 'Без этапа', E.cur);
  ok('этап не помечен обязательным', !E.req, E);
  ok('и в подсказке окна не требуется', !/этап/i.test(E.sub), E.sub);
  ok('и создаётся без этапа', E.add.length === 1 && E.add[0].row.stage_id === null && E.add[0].pid === 'p2', E.add);

  console.log('\n[F] отказ сервера');
  const F = await page.evaluate(async (orig) => {
    const upd = window.__origUpd, out = [];
    for (const m of ['stage_wrong_project', 'assignee_wrong_agency', 'что-то иное']) {
      window.tTaskPatch = async () => { throw new Error(m); };
      window.__toasts = []; await upd('t1', { title: 'x' });
      out.push((window.__toasts.find(t => /^Ошибка/.test(t)) || '').replace(/^Ошибка:\s*/, ''));
    }
    return out;
  });
  ok('отказ «этап из другого проекта» показан словами, а не кодом', F[0] === 'Этот этап из другого проекта', F);
  ok('и «исполнитель не из команды» — тоже', F[1] === 'Исполнитель не из вашей команды', F);
  ok('незнакомая ошибка показывается как есть', F[2] === 'что-то иное', F);
  ok('ошибок страницы нет', errs.length === 0, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
