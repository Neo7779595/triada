/* probe_dsrxss — html досье из базы и из буфера не исполняет код.

   Досье чистится белым списком (dsrClean), но разбор шёл в элементе основного
   документа: браузер начинал грузить <img> и вызывал его onerror ещё до
   чистки. Значит, <img src=x onerror=…> в досье срабатывал у каждого, кто
   открыл карточку проекта или досье. Теперь разбор — в «мёртвом» документе.
   Чтобы проба не позеленела от медленной сети, сначала ждём, что контрольный
   <img onerror> в живом документе срабатывает, и только потом смотрим.
   Подменены сохранение досье и загрузка работ проекта. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const EVIL = '<p onclick="window.__x=2">Текст <b>важно</b><img src=x onerror="window.__x=1"></p><script>window.__x=3</script>'
  + '<noscript><p title="</noscript><img src=x onerror=window.__x=4>"></p></noscript>';

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1400, height: 900 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);

  const A = await page.evaluate(async (EVIL) => {
    window.dsrSave = async () => {}; window.tLoadProjectWork = async () => {};
    PROJECTS.length = 0;
    PROJECTS.push({ id: 'p1', name: 'P', status: 'active', _team: [], _stages: [], _tasks: [], dossier: { html: EVIL } });
    const r = {};
    /* положительный контроль: в живом документе onerror срабатывает — значит, ждём достаточно */
    const ctl = async () => { window.__ctl = 0; const d = document.createElement('div'); d.innerHTML = '<img src=x onerror="window.__ctl=1">';
      for (let i = 0; i < 50 && !window.__ctl; i++) await new Promise(z => setTimeout(z, 40)); return window.__ctl; };
    r.ctl = await ctl();
    window.__x = 0; r.has = dsrHas(PROJECTS[0]); await ctl(); r.xHas = window.__x;
    window.__x = 0; dsrOpen('p1'); await ctl();
    r.xRead = window.__x; r.html = (document.getElementById('dsr-doc') || {}).innerHTML;
    window.agCanEditProject = () => true;
    window.__x = 0; dsrEdit(); await ctl();
    r.xEdit = window.__x;
    const ed = document.getElementById('dsr-ed'); ed.innerHTML = '<p><br></p>'; ed.focus();
    const dt = new DataTransfer(); dt.setData('text/html', '<img src=y onerror="window.__x=6"><p>Вставка</p>'); dt.setData('text/plain', 'Вставка');
    window.__x = 0; ed.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    await ctl(); r.xPaste = window.__x; r.paste = /Вставка/.test(ed.innerHTML) && !/<img/i.test(ed.innerHTML);
    return r;
  }, EVIL);
  ok('контроль: в живом документе такой <img onerror> срабатывает — ожидания хватает', A.ctl === 1, A.ctl);
  ok('проверка «есть ли досье» не исполняет код из html', A.has === true && A.xHas === 0, A);
  ok('досье открывается на чтение без исполнения кода', A.xRead === 0, A.xRead);
  ok('досье на чтение показывает текст без опасной разметки', /^<p>Текст <b>важно<\/b><\/p>/.test(A.html || '') && !/<img|<script|onclick|onerror/i.test(A.html || ''), A.html);
  ok('в правке — тоже без исполнения кода', A.xEdit === 0, A.xEdit);
  ok('вставка с <img onerror> не исполняет код и вставляет текст', A.xPaste === 0 && A.paste, A);
  ok('ошибок страницы нет', errs.length === 0, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
