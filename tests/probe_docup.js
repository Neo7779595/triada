/* probe_docup — загруженный файл в кабинете клиента.

   Договоры и акты собирает платформа: они всегда PDF и всегда лежат на Диске.
   Загруженный файл ломает оба допущения — он любого формата и лежит в нашем
   хранилище. Из этого следуют три вещи, каждая из которых тихо ломается:

   Первое — он вообще должен доехать. Список в кабинете собирался тремя
   группами по видам документа; файл с четвёртым видом не попадал ни в одну и
   исчезал с экрана при живой записи в базе и открытом доступе.

   Второе — подпись формата. «PDF» было напечатано в разметке буквой, а не
   взято из файла: архив и скан подписывались бы договорным форматом.

   Третье — показ. PDF читается в рамке, картинка показывается целиком, а
   таблица в рамке даёт белый прямоугольник. Три поведения — одно правило.

   И сквозная вещь: путь к файлу в хранилище клиенту не уходит ни в запросе,
   ни в разметке. За файлом он ходит через функцию, которая каждый раз сверяет
   право заново — подписанная ссылка живёт минуту и не переживает вкладку. */
const { chromium } = require('/home/claude/.npm-global/lib/node_modules/playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

/* Четыре документа: собранный договор и три загруженных файла разного рода.
   Именно на разнице форматов и держится вся проверка. */
const DOCS = [
  { id: 'd1', kind: 'contract', number: '01', title: 'Договор оказания услуг', created_at: '2026-07-01T10:00:00Z', shared_at: '2026-07-02T10:00:00Z', mime: null },
  { id: 'd2', kind: 'upload', number: null, title: 'Подписанный акт (скан)', created_at: '2026-07-10T10:00:00Z', shared_at: '2026-07-10T11:00:00Z', mime: 'application/pdf' },
  { id: 'd3', kind: 'upload', number: null, title: 'Фото подписи', created_at: '2026-07-11T10:00:00Z', shared_at: '2026-07-11T11:00:00Z', mime: 'image/jpeg' },
  { id: 'd4', kind: 'upload', number: null, title: 'Смета на квартал', created_at: '2026-07-12T10:00:00Z', shared_at: '2026-07-12T11:00:00Z', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
];

const SETUP = (DOCS) => {
  window.LIVE = false;
  window.__toasts = []; window.toast = t => window.__toasts.push(String(t));
  document.getElementById('page-login').classList.add('hidden');
  document.querySelectorAll('.app').forEach(a => a.classList.remove('on'));
  const cl = document.getElementById('app-cl'); if (cl) cl.classList.add('on');
  window.CLP = { id: 'p1', name: 'TRIA SMART CORP', documents: DOCS.slice() };
  /* Ответы серверной функции подменяем целиком: проба про поведение кабинета,
     а не про сеть. Записываем, к какой функции он пошёл и с чем. */
  window.__calls = [];
  window.__answer = null;
  window._giFetch = async (fn, params, body) => {
    window.__calls.push({ fn, params: params || {}, body: body || {} });
    if (window.__answer) return window.__answer;
    const id = String((body && body.doc_id) || '');
    const d = (window.CLP.documents || []).find(x => String(x.id) === id) || {};
    return fn === 'doc-file'
      ? { status: 200, data: { ok: true, url: 'https://signed.example/' + id, mime: d.mime, title: d.title, ttl: 60 } }
      : { status: 200, data: { ok: true, pdf: btoa('%PDF-1.4 фиктивный') } };
  };
  /* Скачивание подписанной ссылки: отдаём пустое тело нужного типа. */
  window.__fetched = [];
  window.fetch = async (u) => { window.__fetched.push(String(u));
    const id = String(u).split('/').pop();
    const d = (window.CLP.documents || []).find(x => String(x.id) === id) || {};
    return { ok: true, status: 200, blob: async () => new Blob(['x'], { type: d.mime || '' }) }; };
};

const RENDER = () => {
  renderClDocs();
  const host = document.getElementById('content-cl');
  return {
    карточек: host.querySelectorAll('.cdoc').length,
    группы: [...host.querySelectorAll('.cdoc-sec span')].map(e => e.textContent.trim()),
    форматы: [...host.querySelectorAll('.cdoc-fmt')].map(e => e.textContent.trim()),
    метки: [...host.querySelectorAll('.cdoc-kind')].map(e => e.textContent.trim()),
    заголовок: (host.querySelector('.cdoc-hero h2') || {}).textContent,
    плитки: [...host.querySelectorAll('.cdoc-stat')].map(e => e.textContent.replace(/\s+/g, ' ').trim()),
    разметка: host.innerHTML,
  };
};

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1500, height: 1000 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1300);
  await page.evaluate(SETUP, DOCS);

  console.log('[A] загруженный файл доезжает до кабинета');
  const A = await page.evaluate(RENDER);
  ok('на экране все четыре документа, а не только собранные', A.карточек === 4, A.карточек);
  ok('у файлов своя группа', A.группы.indexOf('Файлы') >= 0, A.группы);
  ok('и группы договоров никуда не делись',
    A.группы.indexOf('Договоры') >= 0 && A.группы.length === 2, A.группы);
  ok('в плитках сверху посчитаны и файлы',
    A.плитки.some(t => /3\s*файла/i.test(t)), A.плитки);
  ok('заголовок остался про договоры, пока договор есть', /Договоры/.test(A.заголовок || ''), A.заголовок);

  console.log('\n[B] формат подписан по файлу, а не буквой');
  ok('собранный документ — PDF', A.форматы[0] === 'PDF', A.форматы);
  ok('скан — тоже PDF', A.форматы[1] === 'PDF', A.форматы);
  ok('фотография — JPG, а не PDF', A.форматы[2] === 'JPG', A.форматы);
  ok('таблица — XLSX, а не PDF', A.форматы[3] === 'XLSX', A.форматы);
  ok('и вид файла назван «Файл», а не «Документ»',
    A.метки.filter(t => t === 'Файл').length === 3, A.метки);

  console.log('\n[C] путь к файлу в кабинет не попадает');
  ok('в разметке нет ни пути в хранилище, ни имени корзины',
    !/storage_path|project-docs/.test(A.разметка), A.разметка.length);
  /* Запрос клиента читаем из самого файла: поле storage_path не должно быть
     даже запрошено — то, что не пришло, невозможно случайно напечатать. */
  const src = await require('fs').promises.readFile('/home/claude/triada/index.html', 'utf8');
  const i = src.indexOf("_shown('documents')");
  const запрос = src.slice(i, src.indexOf('Promise.resolve(null)', i));
  ok('клиентский запрос просит тип файла', /select\([^)]*\bmime\b/.test(запрос), запрос.slice(0, 200));
  ok('и не просит путь в хранилище', !/storage_path/.test(запрос), запрос.slice(0, 200));
  ok('и по-прежнему берёт только открытое клиенту',
    /client_visible['"]?\s*,\s*true/.test(запрос), запрос.slice(0, 220));

  console.log('\n[D] за файлом ходим в свою функцию, за документом — в прежнюю');
  const D = await page.evaluate(async () => {
    window.__calls.length = 0;
    await clDocOpen('d1'); await new Promise(r => setTimeout(r, 60));
    const собранный = window.__calls.slice();
    window.__calls.length = 0;
    await clDocOpen('d2'); await new Promise(r => setTimeout(r, 60));
    return { собранный, загруженный: window.__calls.slice(), скачано: window.__fetched.slice() };
  });
  ok('собранный документ идёт прежним путём', D.собранный.length === 1 && D.собранный[0].fn === 'google-docs', D.собранный);
  ok('загруженный — в функцию выдачи файла', D.загруженный.length === 1 && D.загруженный[0].fn === 'doc-file', D.загруженный);
  ok('и просит именно этот документ по номеру', D.загруженный[0].body.doc_id === 'd2', D.загруженный);
  ok('подписанную ссылку забираем сами, а не подставляем на экран',
    D.скачано.length === 1 && /signed\.example\/d2/.test(D.скачано[0]), D.скачано);

  console.log('\n[E] три способа показать: рамка, картинка, кнопка');
  const E = await page.evaluate(async () => {
    const снять = () => { const v = document.getElementById('cdoc-view');
      return { рамка: !!v.querySelector('iframe.cdoc-frame'), картинка: !!v.querySelector('img.cdoc-img'),
        кнопка: !!v.querySelector('.cdoc-dl'), текст: v.textContent.replace(/\s+/g, ' ').trim().slice(0, 90) }; };
    const r = {};
    await clDocOpen('d2'); await new Promise(t => setTimeout(t, 60)); r.pdf = снять();
    await clDocOpen('d3'); await new Promise(t => setTimeout(t, 60)); r.картинка = снять();
    await clDocOpen('d4'); await new Promise(t => setTimeout(t, 60)); r.таблица = снять();
    r.имена = ['d2', 'd3', 'd4'].map(k => (CLDOC.cache[k] || {}).name);
    r.шапка = (document.querySelector('.cdocv-t .k') || {}).textContent;
    return r;
  });
  ok('PDF читается в рамке', E.pdf.рамка === true && E.pdf.картинка === false, E.pdf);
  ok('картинка показывается картинкой, а не рамкой',
    E.картинка.картинка === true && E.картинка.рамка === false, E.картинка);
  ok('таблица не притворяется читаемой, а предлагает скачать',
    E.таблица.рамка === false && E.таблица.картинка === false && E.таблица.кнопка === true, E.таблица);
  ok('и в тексте назван настоящий формат', /XLSX/.test(E.таблица.текст), E.таблица.текст);
  ok('имя для скачивания получает расширение по типу файла',
    /\.pdf$/.test(E.имена[0]) && /\.jpg$/.test(E.имена[1]) && /\.xlsx$/.test(E.имена[2]), E.имена);
  ok('в шапке у файла вместо пустого номера стоит формат',
    /XLSX/.test(E.шапка || '') && !/№/.test(E.шапка || ''), E.шапка);

  console.log('\n[F] отказ объясняется словами, а не пустой рамкой');
  const F = await page.evaluate(async () => {
    const текст = () => document.getElementById('cdoc-view').textContent.replace(/\s+/g, ' ').trim();
    const рамка = () => !!document.getElementById('cdoc-view').querySelector('iframe,img');
    const r = {};
    window.__answer = { status: 403, data: { error: 'forbidden', message: 'нет' } };
    CLDOC.cache = {}; await clDocOpen('d4'); await new Promise(t => setTimeout(t, 40));
    r.запрет = { t: текст().slice(0, 60), рамка: рамка() };
    window.__answer = { status: 401, data: { error: 'unauthorized' } };
    CLDOC.cache = {}; await clDocOpen('d4'); await new Promise(t => setTimeout(t, 40));
    r.сессия = { t: текст().slice(0, 60), рамка: рамка() };
    window.__answer = { status: 200, data: { ok: true } };      // ссылки нет
    CLDOC.cache = {}; await clDocOpen('d4'); await new Promise(t => setTimeout(t, 40));
    r.пусто = { t: текст().slice(0, 60), рамка: рамка() };
    window.__answer = null;
    return r;
  });
  ok('403 объясняет, что доступ не открыт', /не открыт/i.test(F.запрет.t) && !F.запрет.рамка, F.запрет);
  ok('401 говорит про сессию, а не про файл', /Сессия/i.test(F.сессия.t) && !F.сессия.рамка, F.сессия);
  ok('пустой ответ не показывает пустое окно', /Не удалось получить файл/i.test(F.пусто.t), F.пусто);

  console.log('\n[G] в агентстве карточка файла ведёт себя как файл');
  const G = await page.evaluate(() => {
    window.agCanDocs = () => true; window.agIsOwner = () => true;
    window.__me = { id: 'u1', role: 'agency_owner', agency_id: 'AG' }; window.tMe = () => window.__me;
    PDOC.tpl = [{ id: 't1', kind: 'contract', name: 'Договор', sort: 1 }];
    const p = { id: 'p1', name: 'TRIA', _docs: [
      { id: 'd1', kind: 'contract', number: '01', title: 'Договор', url: 'https://docs.google.com/x', created_at: '2026-07-01T10:00:00Z', client_visible: true, storage_path: null, mime: null, size_bytes: null },
      { id: 'd4', kind: 'upload', number: null, title: 'Смета', url: null, created_at: '2026-07-12T10:00:00Z', client_visible: false, storage_path: 'AG/p1/1_x.xlsx', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', size_bytes: 1258291 },
    ] };
    const html = _pdDocsHTML(p);
    const box = document.createElement('div'); box.innerHTML = html;
    const карточки = [...box.querySelectorAll('.pdoc-card')];
    return {
      карточек: карточки.length,
      действия: карточки.map(c => [...c.querySelectorAll('.pdoc-act')].map(x => x.getAttribute('onclick') || '')),
      сведения: карточки.map(c => (c.querySelector('.pdoc-meta') || {}).textContent.replace(/\s+/g, ' ').trim()),
      подсказки: карточки.map(c => c.getAttribute('title')),
      подпись: (box.querySelector('.pdoc-note') || {}).textContent.replace(/\s+/g, ' ').trim(),
      кнопкаЗагрузки: /pdDocUpload\(\)/.test(html),
    };
  });
  ok('кнопка загрузки на месте', G.кнопкаЗагрузки === true, G.кнопкаЗагрузки);
  ok('у файла кнопка открытия не ведёт на пустую ссылку Google',
    /pdDocOpenAny/.test(G.действия[1][1]) && !/pdDocOpen\('null'\)/.test(G.действия[1][1]), G.действия[1]);
  ok('а у собранного документа она по-прежнему ведёт на Google',
    /pdDocOpen\('https/.test(G.действия[0][1]), G.действия[0]);
  ok('вместо пустого номера у файла показан вес', /1[.,]2 МБ/.test(G.сведения[1]), G.сведения);
  ok('и он назван файлом, а не документом', /^Файл/.test(G.сведения[1]), G.сведения);
  ok('у собранного документа номер остался', /№ 01/.test(G.сведения[0]), G.сведения);
  ok('подсказка карточки не обещает Google там, где его нет',
    !/Google/.test(G.подсказки[1] || '') && /Google/.test(G.подсказки[0] || ''), G.подсказки);
  ok('подпись под списком объясняет оба хранилища',
    /Google Диске/.test(G.подпись) && /хранилищ/.test(G.подпись), G.подпись.slice(0, 120));

  console.log(errs.length ? '\nОШИБКИ: ' + JSON.stringify(errs.slice(0, 3)) : '');
  ok('ни один экран не бросил ошибку', errs.length === 0, errs.slice(0, 3));
  await b.close();
  console.log(`\n${pass} ok · ${fail} fail`);
  process.exit(fail ? 1 : 0);
})();
