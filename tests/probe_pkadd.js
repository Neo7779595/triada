/* probe_pkadd — на доске задачу добавляют только в «Ожидание».

   Новая задача начинается с ожидания, поэтому кнопки «+ Задача» (в шапке
   колонки и внизу) есть только у колонки «Ожидание». В «В работе»,
   «На утверждении» и «Готово» их нет — туда задачу переносят. Без права правки
   задач кнопок нет и в «Ожидании». Шапки колонок одной высоты — карточки
   начинаются вровень.
   Подменена только загрузка работ проекта. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1600, height: 1000 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  const R = await page.evaluate(async () => {
    window.tLoadProjectWork = async () => {}; window.agCanEditTasks = () => true;
    PROJECTS.length = 0;
    PROJECTS.push({ id: 'p1', name: 'P', status: 'active', _team: [], _stages: [{ id: 's1', name: 'Бриф', status: 'active', idx: 0 }],
      _tasks: ['wait', 'active', 'review', 'done'].map((st, i) => ({ id: 't' + i, project_id: 'p1', stage_id: 's1', title: 'T' + i, status: st, assignees: [], subtasks: [], attachments: [] })) });
    window._pdProj = 'p1'; pdIdx = 0;
    openProject(0); pdTab('kanban'); await new Promise(r => setTimeout(r, 300));
    const out = {};
    for (const st of ['wait', 'active', 'review', 'done']) {
      const col = document.querySelector('.pk-col[data-st="' + st + '"]');
      out[st] = col ? { head: !!col.querySelector('.pk-hadd'), foot: !!col.querySelector('.pk-addbtn'), cards: col.querySelectorAll('.pk-card').length } : null;
    }
    const btn = document.querySelector('.pk-col[data-st="wait"] .pk-addbtn');
    if (btn) { btn.click(); await new Promise(r => setTimeout(r, 200)); }
    out.heads = ['wait', 'active', 'review', 'done'].map(st => Math.round(document.querySelector('.pk-col[data-st="' + st + '"] .pk-col-h').getBoundingClientRect().height));
    out.tops = ['wait', 'active', 'review', 'done'].map(st => Math.round(document.querySelector('.pk-col[data-st="' + st + '"] .pk-card').getBoundingClientRect().top));
    out.form = !!document.getElementById('pd2-ttl');
    pd2Close();
    /* без права правки задач */
    window.agCanEditTasks = () => false; pdTab('kanban'); await new Promise(r => setTimeout(r, 300));
    const w = document.querySelector('.pk-col[data-st="wait"]');
    out.ro = { head: !!w.querySelector('.pk-hadd'), foot: !!w.querySelector('.pk-addbtn') };
    return out;
  });
  ok('в «Ожидании» есть «+ Задача» в шапке и внизу', R.wait && R.wait.head && R.wait.foot, R.wait);
  ok('и она открывает окно новой задачи', R.form, R.form);
  ok('в «В работе» кнопок добавления нет', R.active && !R.active.head && !R.active.foot, R.active);
  ok('в «На утверждении» — тоже', R.review && !R.review.head && !R.review.foot, R.review);
  ok('в «Готово» — тоже', R.done && !R.done.head && !R.done.foot, R.done);
  ok('без права правки задач кнопок добавления нет и в «Ожидании»', R.ro && !R.ro.head && !R.ro.foot, R.ro);
  ok('шапки колонок одной высоты', new Set(R.heads).size === 1, R.heads);
  ok('первые карточки в колонках начинаются вровень', new Set(R.tops).size === 1, R.tops);
  ok('карточки во всех колонках на месте', ['wait', 'active', 'review', 'done'].every(st => R[st] && R[st].cards === 1), R);
  ok('ошибок страницы нет', errs.length === 0, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
