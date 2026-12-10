/* probe_attlink — ссылка из материалов задачи не исполняет код.

   Материалы задачи (attachments) пишутся через RPC, и в обход окна задачи
   туда можно положить что угодно: javascript:-адрес или адрес с кавычкой.
   — в окне материалов адрес не попадает в разметку обработчика: кавычка в
     адресе не превращается в код;
   — javascript:-ссылка не открывается ни из окна материалов, ни из окна задачи,
     а в окне задачи показывается простым текстом, не ссылкой;
   — до клиента (окно «Что показать клиенту?» и кабинет клиента) такая ссылка
     не доходит;
   — обычная https-ссылка открывается как раньше.
   Подменены только window.open и запись задачи. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

const setup = () => {
  window.toast = t => (window.__toasts = (window.__toasts || [])).push(t);
  window.__open = []; window.__x = 0;
  window.open = (u) => { window.__open.push(String(u)); return null; };
  window.tTaskUpdate = async () => {}; window.tLoadProjectWork = async () => {};
  PROJECTS.length = 0;
  PROJECTS.push({ id: 'p1', name: 'P', status: 'active', _team: [], _stages: [],
    _tasks: [{ id: 't1', project_id: 'p1', stage_id: null, title: 'T', status: 'wait', assignees: [], subtasks: [],
      attachments: [
        { type: 'link', name: 'Злая', url: 'javascript:window.__x=1' },
        { type: 'link', name: 'Кавычка', url: "https://a.b/'+(window.__x=2)+'" },
        { type: 'link', name: 'Нормальная', url: 'https://example.com/doc' }] }] });
  window._pdProj = 'p1'; pdIdx = 0;
};

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1400, height: 900 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(setup);

  console.log('[A] окно материалов');
  const A = await page.evaluate(async () => {
    pkMatOpen('t1'); await new Promise(r => setTimeout(r, 100));
    const its = [...document.querySelectorAll('.pkmat-it')];
    const attrs = its.map(e => e.getAttribute('onclick') || '');
    for (const e of its) { e.click(); await new Promise(r => setTimeout(r, 30)); }
    return { n: its.length, attrs, open: window.__open.slice(), x: window.__x, toasts: (window.__toasts || []).slice() };
  });
  ok('три материала на месте', A.n === 3, A.n);
  ok('адреса нет в разметке обработчика', A.attrs.every(s => !/https?:|javascript:/.test(s)), A.attrs);
  ok('кавычка в адресе не исполнилась, javascript: — тоже', A.x === 0, A.x);
  ok('javascript:-ссылка не открывается, остальные — открываются', JSON.stringify(A.open) === JSON.stringify(["https://a.b/'+(window.__x=2)+'", 'https://example.com/doc']), A.open);
  ok('про неоткрытую ссылку сказано словами', A.toasts.includes('Такую ссылку открыть нельзя'), A.toasts);

  console.log('\n[B] окно задачи');
  const B = await page.evaluate(async () => {
    pd2Close(); window.__open = [];
    await pdTaskEdit('t1'); await new Promise(r => setTimeout(r, 150));
    const items = [...document.querySelectorAll('#pd2-att-list .sch-attitem')];
    return items.map(it => { const a = it.querySelector('a.an'); return { link: !!a, href: a ? a.getAttribute('href') : null, text: (it.querySelector('.an') || it).textContent.trim() }; });
  });
  ok('javascript:-адрес показан текстом, не ссылкой', B[0] && B[0].link === false && /Злая/.test(B[0].text), B[0]);
  ok('https-ссылки остаются ссылками', B[1] && B[1].link && B[2] && B[2].href === 'https://example.com/doc', B);

  console.log('\n[C] путь к клиенту');
  const C = await page.evaluate(() => {
    const t = PROJECTS[0]._tasks[0];
    const offer = _pkClAtt(t).map(a => a.url);
    const box = document.createElement('div');
    box.innerHTML = _clApprItems({ items: [{ type: 'link', name: 'Злая', url: 'javascript:window.__x=9' }, { type: 'link', name: 'Нормальная', url: 'https://example.com/doc' }] });
    return { offer, hrefs: [...box.querySelectorAll('a')].map(a => a.getAttribute('href')) };
  });
  ok('в окне «Что показать клиенту?» javascript:-ссылки нет', !C.offer.some(u => /^javascript:/i.test(u)) && C.offer.includes('https://example.com/doc'), C.offer);
  ok('в кабинете клиента javascript:-ссылка из согласования не выводится, обычная — выводится', JSON.stringify(C.hrefs) === '["https://example.com/doc"]', C.hrefs);
  ok('ошибок страницы нет', errs.length === 0, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
