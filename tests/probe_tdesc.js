/* probe_tdesc — у задачи есть описание с тем же редактором, что у досье.

   — в окне задачи над подзадачами блок «Описание»: панель форматирования
     досье и поле с подсказкой;
   — жирный, список, ссылка из панели работают в поле описания, а не в досье;
   — вставка из буфера и html из базы чистятся тем же dsrClean: никаких
     <img onerror>, <script>, атрибутов-обработчиков — и код из них не
     выполняется ни при вставке, ни при открытии задачи;
   — пустое описание при создании не уходит вовсе; при правке описание уходит,
     только если его поменяли;
   — ⌘ + Enter в описании создаёт задачу; Tab вне списка уводит фокус дальше,
     внутри списка — делает отступ;
   — у задачи с описанием на доске значок «Есть описание», у пустой — нет;
   — досье после окна задачи работает как раньше — своим полем.
   Подменены запись задачи (tTaskAdd/tTaskUpdate) и сохранение досье — записью;
   в [H] сохранение досье настоящее. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

const EVIL = '<p onclick="window.__x=2">Старое <b>важное</b><img src=x onerror="window.__x=1"></p><script>window.__x=3</script>';

const setup = (EVIL) => {
  window.toast = t => (window.__toasts = (window.__toasts || [])).push(t);
  window.tMe = () => ({ id: 'u1', full_name: 'DTR', role: 'agency_owner', agency_id: 'AG' });
  window.__add = []; window.__upd = []; window.__x = 0;
  window.tTaskAdd = async (pid, row) => { window.__add.push({ pid, row }); if (typeof pd2Close === 'function') pd2Close(); };
  window.tTaskUpdate = async (id, patch) => { window.__upd.push({ id, patch }); };
  window.tLoadProjectWork = async () => {};
  window.__dsrSave = window.__dsrSave || dsrSave; window.dsrSave = async () => {};
  PROJECTS.length = 0;
  PROJECTS.push({ id: 'p1', name: 'MATRAS PREMIER', status: 'active', _team: [], dossier: { html: '<p>Досье</p>' },
    _stages: [{ id: 's2', name: 'Съёмка', status: 'active', idx: 0 }],
    _tasks: [
      { id: 't1', project_id: 'p1', stage_id: 's2', title: 'С описанием', status: 'wait', assignees: [], subtasks: [], attachments: [], description: EVIL },
      { id: 't2', project_id: 'p1', stage_id: 's2', title: 'Без описания', status: 'wait', assignees: [], subtasks: [], attachments: [], description: null },
      { id: 't3', project_id: 'p1', stage_id: 's2', title: 'Пустой абзац', status: 'wait', assignees: [], subtasks: [], attachments: [], description: '<p><br></p>' }] });
  window._pdProj = 'p1'; pdIdx = 0;
};
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1480, height: 1000 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(setup, EVIL);

  console.log('[A] блок «Описание» в новой задаче');
  const A = await page.evaluate(async () => {
    await pdNewTask('wait'); await new Promise(r => setTimeout(r, 150));
    const ed = document.getElementById('tdesc-ed'), tools = document.getElementById('tdesc-tools');
    const main = document.querySelector('#ov-pd2 .tskm-main');
    const labels = main ? [...main.querySelectorAll(':scope > .fld > label')].map(l => l.textContent.trim()) : [];
    return { ed: !!ed, ce: ed && ed.getAttribute('contenteditable'), btns: tools ? tools.querySelectorAll('.dsr-t').length : 0,
      dossierBtns: DSR_TOOLS.filter(t => t[0] !== 'sep').length,
      empty: ed && ed.classList.contains('is-empty'), ph: ed && ed.getAttribute('data-ph'), labels };
  });
  ok('над подзадачами — блок «Описание»', A.labels[0] === 'Описание' && A.labels[1] === 'Подзадачи', A.labels);
  ok('поле описания редактируемое', A.ed && A.ce === 'true', A);
  ok('панель форматирования — та же, что у досье', A.btns > 0 && A.btns === A.dossierBtns, A);
  ok('пустое поле показывает подсказку', A.empty && /Что нужно сделать/.test(A.ph || ''), A);
  const A2 = await page.evaluate(() => {
    const box = document.querySelector('.tdesc-box'), t = document.getElementById('tdesc-tools');
    const cb = getComputedStyle(box), ct = getComputedStyle(t);
    const r = parseFloat(cb.borderTopLeftRadius) - parseFloat(cb.borderTopWidth);
    return { r, tl: parseFloat(ct.borderTopLeftRadius), tr: parseFloat(ct.borderTopRightRadius),
      bf: ct.backdropFilter || ct.webkitBackdropFilter || 'none', bg: ct.backgroundColor };
  });
  /* слой с размытием фона браузер не обрезает по скруглению рамки — углы панели ложились поверх углов блока.
     Внутренний радиус блока: --r-md 12px − рамка 1px = 11px */
  ok('углы панели описания скруглены по рамке блока (11px), панель прозрачная и без размытия фона',
    A2.tl === 11 && A2.tr === 11 && A2.r === 11 && A2.bf === 'none' && /rgba\(0, 0, 0, 0\)|transparent/.test(A2.bg), A2);

  console.log('\n[B] форматирование и создание');
  await page.click('#tdesc-ed');
  await page.keyboard.type('Снять ролик');
  await page.keyboard.press('Shift+Home');
  await page.click('#tdesc-tools [data-k="c:bold"]');
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await page.click('#tdesc-tools [data-k="c:insertUnorderedList"]');
  await page.keyboard.type('Свет');
  const B0 = await page.evaluate(() => ({ html: document.getElementById('tdesc-ed').innerHTML, dsr: !!document.getElementById('dsr-ed'),
    empty: document.getElementById('tdesc-ed').classList.contains('is-empty'), onTool: !!document.querySelector('#tdesc-tools .dsr-t.on') }));
  ok('жирный и список легли в поле описания, текст после списка — в новом пункте', /<(b|strong)>Снять ролик<\/(b|strong)>/.test(B0.html) && /^<p><(b|strong)>Снять ролик<\/(b|strong)><\/p><ul><li>(<b>)?Свет(<\/b>)?<\/li><\/ul>$/.test(B0.html), B0.html);
  ok('подсказка пропала, когда появился текст', !B0.empty, B0);
  ok('кнопка списка подсвечена, пока курсор в списке', B0.onTool, B0);
  ok('Tab внутри списка — отступ (фокус остаётся в описании)', await page.evaluate(() => {
    const e = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    document.getElementById('tdesc-ed').dispatchEvent(e); return e.defaultPrevented;
  }));
  await page.evaluate(() => { document.getElementById('pd2-ttl').value = 'Ролик'; });
  await page.click('#tdesc-ed');
  await page.keyboard.press('Control+Enter');
  await page.waitForTimeout(80);
  const B = await page.evaluate(() => window.__add.slice());
  ok('⌘ + Enter в описании создаёт задачу', B.length === 1 && B[0].row.title === 'Ролик', B);
  ok('описание уходит в базу с форматированием', B[0] && /<(b|strong)>Снять ролик<\/(b|strong)>/.test(B[0].row.description || '') && /<li>(<b>)?Свет(<\/b>)?<\/li>/.test(B[0].row.description || ''), B[0] && B[0].row.description);

  console.log('\n[C] пустое описание и Tab вне списка');
  const C = await page.evaluate(async () => {
    window.__add = [];
    await pdNewTask('wait'); await new Promise(r => setTimeout(r, 150));
    const ed = document.getElementById('tdesc-ed');
    const e = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }); ed.dispatchEvent(e);
    document.getElementById('pd2-ttl').value = 'Без описания'; pdAddTask(); await new Promise(r => setTimeout(r, 50));
    return { tabPrevented: e.defaultPrevented, add: window.__add.slice() };
  });
  ok('Tab вне списка не держит фокус в описании', C.tabPrevented === false, C);
  ok('пустое описание при создании не отправляется', C.add.length === 1 && !('description' in C.add[0].row), C.add);

  console.log('\n[D] вставка из буфера');
  const D = await page.evaluate(async () => {
    window.__x = 0;
    await pdNewTask('wait'); await new Promise(r => setTimeout(r, 150));
    const ed = document.getElementById('tdesc-ed'); ed.focus();
    const dt = new DataTransfer();
    dt.setData('text/html', '<p style="color:red" onclick="window.__x=4">Вставка <a href="javascript:window.__x=5">ссылка</a></p><img src=y onerror="window.__x=6"><script>window.__x=7</script>');
    dt.setData('text/plain', 'Вставка ссылка');
    ed.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    await new Promise(r => setTimeout(r, 400));
    return { html: ed.innerHTML, x: window.__x };
  });
  ok('вставленный текст на месте', /Вставка/.test(D.html) && /ссылка/.test(D.html), D.html);
  ok('из вставки выброшены img, script, style, onclick и javascript:', !/<img|<script|style=|onclick|javascript:/i.test(D.html), D.html);
  ok('код из вставки не выполнился', D.x === 0, D.x);

  console.log('\n[E] открытие задачи с html из базы');
  const E = await page.evaluate(async () => {
    pd2Close(); window.__x = 0; window.__upd = [];
    await pdTaskEdit('t1'); await new Promise(r => setTimeout(r, 400));
    const ed = document.getElementById('tdesc-ed');
    const r = { html: ed.innerHTML, x: window.__x };
    pdSaveTask('t1'); await new Promise(r2 => setTimeout(r2, 50));
    r.upd1 = window.__upd.slice();
    return r;
  });
  ok('описание задачи показано с форматированием', E.html === '<p>Старое <b>важное</b></p>', E.html);
  ok('код из html задачи не выполнился ни через img, ни через script', E.x === 0, E.x);
  ok('сохранили, не трогая описание, — его в правке нет', E.upd1.length === 1 && !('description' in E.upd1[0].patch), E.upd1);
  await page.evaluate(async () => { pd2Close(); window.__upd = []; await pdTaskEdit('t2'); await new Promise(r => setTimeout(r, 150)); });
  await page.click('#tdesc-ed');
  await page.keyboard.type('Новое');
  const E2 = await page.evaluate(async () => { pdSaveTask('t2'); await new Promise(r => setTimeout(r, 50)); return window.__upd.slice(); });
  ok('поменяли описание — оно уходит в правке', E2.length === 1 && E2[0].patch.description === '<p>Новое</p>', E2);
  await page.evaluate(async () => { pd2Close(); window.__upd = []; await pdTaskEdit('t1'); await new Promise(r => setTimeout(r, 150)); });
  await page.click('#tdesc-ed'); await page.keyboard.press('Control+A'); await page.keyboard.press('Delete');
  const E3 = await page.evaluate(async () => { pdSaveTask('t1'); await new Promise(r => setTimeout(r, 50)); return window.__upd.slice(); });
  ok('стёрли описание целиком — уходит пустое, а не пустой абзац', E3.length === 1 && E3[0].patch.description === '', E3);

  console.log('\n[F] значок на карточке');
  const F = await page.evaluate(async () => {
    pd2Close(); PK_F_STAGE = 'all'; window.__x = 0;
    openProject(0); pdTab('kanban'); await new Promise(r => setTimeout(r, 300));
    const tag = t => { const c = document.querySelector('.pk-card[data-tkid="' + t + '"]'); return c ? !!c.querySelector('.pk-desc-tag') : null; };
    await new Promise(r => setTimeout(r, 300));
    return { t1: tag('t1'), t2: tag('t2'), t3: tag('t3'), x: window.__x };
  });
  ok('у задачи с описанием на карточке значок «Есть описание»', F.t1 === true, F);
  ok('у задачи без описания и с пустым абзацем значка нет', F.t2 === false && F.t3 === false, F);
  ok('проверка «есть ли описание» не исполняет код из html задачи', F.x === 0, F.x);

  console.log('\n[G] досье после окна задачи');
  const G = await page.evaluate(async () => {
    await pdTaskEdit('t2'); await new Promise(r => setTimeout(r, 150)); pd2Close();
    dsrOpen('p1'); await new Promise(r => setTimeout(r, 100));
    DSR.mode = 'edit'; dsrPaint(); await new Promise(r => setTimeout(r, 100));
    const ed = dsrEd();
    return { id: ed && ed.id, tools: !!document.getElementById('dsr-tools'), html: ed && ed.innerHTML };
  });
  ok('редактор досье снова работает со своим полем', G.id === 'dsr-ed' && G.tools && G.html === '<p>Досье</p>', G);
  await page.click('#dsr-ed');
  await page.keyboard.type(' плюс');
  const G2 = await page.evaluate(() => ({ dirty: DSR.dirty, html: document.getElementById('dsr-ed').innerHTML }));
  ok('правка досье помечает досье несохранённым', G2.dirty === true && /Досье плюс/.test(G2.html), G2);
  const G3 = await page.evaluate(async (EVIL) => {
    pd2Close(); window.__x = 0; PROJECTS[0].dossier = { html: EVIL };
    dsrOpen('p1'); await new Promise(r => setTimeout(r, 400));
    return { x: window.__x, html: (document.getElementById('dsr-doc') || {}).innerHTML };
  }, EVIL);
  ok('досье с <img onerror> из базы открывается без исполнения кода', G3.x === 0 && G3.html === '<p>Старое <b>важное</b></p>', G3);

  console.log('\n[H] досье не сохраняет текст из окна задачи');
  const H0 = await page.evaluate(async () => {
    pd2Close(); window.dsrSave = window.__dsrSave; window.agCanEditProject = () => true;
    PROJECTS[0].dossier = { html: '<p>Досье</p>' };
    dsrOpen('p1'); await new Promise(r => setTimeout(r, 100)); dsrEdit(); await new Promise(r => setTimeout(r, 100));
    return !!document.getElementById('dsr-ed');
  });
  await page.click('#dsr-ed'); await page.keyboard.type(' черновик');
  /* таймер автосохранения досье запущен; слой закрывают мимо сохранения досье и открывают задачу */
  await page.evaluate(async () => { pd2Close(); await pdTaskEdit('t2'); await new Promise(r => setTimeout(r, 150)); });
  await page.click('#tdesc-ed'); await page.keyboard.type('Секрет задачи');
  await page.waitForTimeout(1800);
  /* сохранение досье (по таймеру или следующее) берёт DSR.html — описания задачи там быть не должно */
  const H = await page.evaluate(async () => { await window.__dsrSave(true); const d = PROJECTS[0].dossier || {}; window.dsrSave = async () => {}; return String(d.html || '') + ' | ' + String(DSR.html || ''); });
  ok('автосохранение досье не уносит в досье текст описания задачи', H0 && !/Секрет задачи/.test(H), H);
  ok('ошибок страницы нет', errs.length === 0, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
