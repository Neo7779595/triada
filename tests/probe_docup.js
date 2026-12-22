/* probe_docup — загруженный файл в кабинете клиента.

   Договоры и акты собирает платформа: они всегда PDF и всегда лежат на Диске.
   Загруженный файл ломает оба допущения — он любого формата и лежит в нашем
   хранилище. Из этого следуют вещи, каждая из которых тихо ломается:

   Первое — он вообще должен доехать. Список в кабинете собирался тремя
   группами по видам документа; файл с четвёртым видом не попадал ни в одну и
   исчезал с экрана при живой записи в базе и открытом доступе.

   Второе — подпись формата. «PDF» было напечатано в разметке буквой, а не
   взято из файла: архив и скан подписывались бы договорным форматом.

   Третье — показ. PDF читается в рамке, картинка показывается целиком, Word и
   таблицы разбираются прямо во вкладке, а архив показать нечем — там кнопка.

   Четвёртое — чужая разметка. Разобранный документ пришёл из файла, который
   принёс кто угодно. Он показывается в рамке с полным запретом и никогда не
   попадает в разметку кабинета.

   И сквозная вещь: путь к файлу в хранилище клиенту не уходит ни в запросе,
   ни в разметке. За файлом он ходит через функцию, которая каждый раз сверяет
   право заново — подписанная ссылка живёт минуту и не переживает вкладку. */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const FX = path.join(__dirname, 'fixtures') + path.sep;
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

const b64 = f => fs.readFileSync(FX + f).toString('base64');
const txt64 = t => Buffer.from(t, 'utf8').toString('base64');

/* Документы разного рода: собранный договор и семь загруженных файлов.
   Именно на разнице форматов и держится вся проверка. */
const DOCS = [
  { id: 'd1', kind: 'contract', number: '01', title: 'Договор оказания услуг', created_at: '2026-07-01T10:00:00Z', mime: null },
  { id: 'd2', kind: 'upload', number: null, title: 'Подписанный акт (скан)', created_at: '2026-07-10T10:00:00Z', mime: 'application/pdf' },
  { id: 'd3', kind: 'upload', number: null, title: 'Фото подписи', created_at: '2026-07-11T10:00:00Z', mime: 'image/jpeg' },
  { id: 'd4', kind: 'upload', number: null, title: 'Смета на квартал', created_at: '2026-07-12T10:00:00Z', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
  { id: 'd5', kind: 'upload', number: null, title: 'ДОГОВОР docx (2)', created_at: '2026-07-13T10:00:00Z', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
  { id: 'd6', kind: 'upload', number: null, title: 'Заметки по проекту', created_at: '2026-07-14T10:00:00Z', mime: 'text/plain' },
  { id: 'd7', kind: 'upload', number: null, title: 'Выгрузка охватов', created_at: '2026-07-15T10:00:00Z', mime: 'text/csv' },
  { id: 'd8', kind: 'upload', number: null, title: 'Архив материалов', created_at: '2026-07-16T10:00:00Z', mime: 'application/zip' },
];

const BYTES = {
  d2: txt64('%PDF-1.4 фиктивный'),
  d3: txt64('фиктивная картинка'),
  d4: b64('sheet_sample.xlsx'),
  d5: b64('doc_sample.docx'),
  d6: txt64('Заметка первая.\nЗаметка вторая — с <b>тегом</b> внутри.'),
  d7: txt64('Площадка,Охват\nInstagram,120500\nTelegram,43100'),
  d8: txt64('PK фиктивный архив'),
};

const SETUP = ({ DOCS, BYTES }) => {
  window.LIVE = false;
  window.__toasts = []; window.toast = t => window.__toasts.push(String(t));
  document.getElementById('page-login').classList.add('hidden');
  document.querySelectorAll('.app').forEach(a => a.classList.remove('on'));
  const cl = document.getElementById('app-cl'); if (cl) cl.classList.add('on');
  window.CLP = { id: 'p1', name: 'DeTroyd Smart', documents: DOCS.slice() };

  window.__blob = (id) => {
    const d = (window.CLP.documents || []).find(x => String(x.id) === String(id)) || {};
    const bin = atob(BYTES[id] || ''), arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: d.mime || '' });
  };
  /* Ответы серверной функции подменяем целиком: проба про поведение кабинета,
     а не про сеть. Записываем, к какой функции он пошёл и с чем. */
  window.__calls = []; window.__answer = null;
  window._giFetch = async (fn, params, body) => {
    window.__calls.push({ fn, params: params || {}, body: body || {} });
    if (window.__answer) return window.__answer;
    const id = String((body && body.doc_id) || '');
    const d = (window.CLP.documents || []).find(x => String(x.id) === id) || {};
    return fn === 'doc-file'
      ? { status: 200, data: { ok: true, url: 'https://signed.example/' + id, mime: d.mime, title: d.title, ttl: 60 } }
      : { status: 200, data: { ok: true, pdf: btoa('%PDF-1.4') } };
  };
  window.__fetched = [];
  window.fetch = async (u) => { window.__fetched.push(String(u));
    const id = String(u).split('/').pop();
    return { ok: true, status: 200, blob: async () => window.__blob(id) }; };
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

/* Состояние окна читалки одним снимком. Внутрь рамки не заходим намеренно:
   она в песочнице и своим содержимым до кабинета дотянуться не может —
   смотрим ровно то, что видит страница снаружи. */
const VIEW = () => {
  const v = document.getElementById('cdoc-view');
  const f = v.querySelector('iframe');
  return {
    рамка: !!v.querySelector('iframe.cdoc-frame:not(.cdoc-read)'),
    чтение: !!v.querySelector('iframe.cdoc-read'),
    картинка: !!v.querySelector('img.cdoc-img'),
    кнопка: !!v.querySelector('.cdoc-dl'),
    песочница: f ? f.getAttribute('sandbox') : null,
    лист: f ? (f.getAttribute('srcdoc') || '') : '',
    детей: v.children.length,
    текст: v.textContent.replace(/\s+/g, ' ').trim().slice(0, 110),
  };
};

/* VIEW живёт на стороне пробы, но зовём мы его изнутри страницы — кладём туда. */
const installView = p => p.evaluate(s => { window.__VIEW = eval('(' + s + ')'); }, VIEW.toString());

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1500, height: 1000 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1300);
  /* Разборщики форматов кладём на страницу заранее — теми же файлами, что
     приходят с CDN. Проба не должна зависеть от сети, а проверять надо на
     настоящей библиотеке: подделка проверила бы только наш переходник. */
  /* те же версии, что грузит кабинет (_CL_LIB), — из зависимостей тестов, с их лицензиями */
  await page.addScriptTag({ path: require.resolve('mammoth/mammoth.browser.min.js') });
  await page.addScriptTag({ path: require.resolve('xlsx/dist/xlsx.full.min.js') });
  await page.evaluate(SETUP, { DOCS, BYTES });
  await installView(page);

  console.log('[A] загруженный файл доезжает до кабинета');
  const A = await page.evaluate(RENDER);
  ok('на экране все документы, а не только собранные', A.карточек === 8, A.карточек);
  ok('у файлов своя группа', A.группы.indexOf('Файлы') >= 0, A.группы);
  ok('и группы договоров никуда не делись',
    A.группы.indexOf('Договоры') >= 0 && A.группы.length === 2, A.группы);
  ok('в плитках сверху посчитаны и файлы', A.плитки.some(t => /7\s*файлов/i.test(t)), A.плитки);
  ok('заголовок остался про договоры, пока договор есть', /Договоры/.test(A.заголовок || ''), A.заголовок);

  console.log('\n[B] формат подписан по файлу, а не буквой');
  ok('собранный документ — PDF', A.форматы[0] === 'PDF', A.форматы);
  ok('скан — тоже PDF', A.форматы[1] === 'PDF', A.форматы);
  ok('фотография — JPG, а не PDF', A.форматы[2] === 'JPG', A.форматы);
  ok('таблица — XLSX', A.форматы[3] === 'XLSX', A.форматы);
  ok('документ Word — DOCX', A.форматы[4] === 'DOCX', A.форматы);
  ok('архив — ZIP', A.форматы[7] === 'ZIP', A.форматы);
  ok('и вид файла назван «Файл», а не «Документ»',
    A.метки.filter(t => t === 'Файл').length === 7, A.метки);

  console.log('\n[C] путь к файлу в кабинет не попадает');
  ok('в разметке нет ни пути в хранилище, ни имени корзины',
    !/storage_path|project-docs/.test(A.разметка), A.разметка.length);
  const src = await fs.promises.readFile(path.join(__dirname, '..', 'index.html'), 'utf8');
  const i = src.indexOf("_shown('documents')");
  const запрос = src.slice(i, src.indexOf('Promise.resolve(null)', i));
  ok('клиентский запрос просит тип файла', /select\([^)]*\bmime\b/.test(запрос), запрос.slice(0, 200));
  ok('и не просит путь в хранилище', !/storage_path/.test(запрос), запрос.slice(0, 200));
  ok('и по-прежнему берёт только открытое клиенту',
    /client_visible['"]?\s*,\s*true/.test(запрос), запрос.slice(0, 220));
  /* Разборщики приходят со стороны. Подпись файла и запрет на передачу адреса
     страницы — единственное, что отделяет «подгрузили библиотеку» от «пустили
     чужой код в кабинет с договорами». */
  const libs = src.slice(src.indexOf('const _CL_LIB = {'), src.indexOf('const _clLibP'));
  ok('у каждого разборщика есть подпись файла',
    (libs.match(/sha384-/g) || []).length === 2, libs.slice(0, 120));
  ok('и он грузится без передачи адреса страницы',
    /crossOrigin\s*=\s*'anonymous'/.test(src) && /referrerPolicy\s*=\s*'no-referrer'/.test(src));

  console.log('\n[D] за файлом ходим в свою функцию, за документом — в прежнюю');
  const D = await page.evaluate(async () => {
    window.__calls.length = 0;
    await clDocOpen('d1'); await new Promise(r => setTimeout(r, 60));
    const собранный = window.__calls.slice();
    window.__calls.length = 0; window.__fetched.length = 0;
    await clDocOpen('d2'); await new Promise(r => setTimeout(r, 60));
    return { собранный, загруженный: window.__calls.slice(), скачано: window.__fetched.slice() };
  });
  ok('собранный документ идёт прежним путём', D.собранный.length === 1 && D.собранный[0].fn === 'google-docs', D.собранный);
  ok('загруженный — в функцию выдачи файла', D.загруженный.length === 1 && D.загруженный[0].fn === 'doc-file', D.загруженный);
  ok('и просит именно этот документ по номеру', D.загруженный[0].body.doc_id === 'd2', D.загруженный);
  ok('подписанную ссылку забираем сами, а не подставляем на экран',
    D.скачано.length === 1 && /signed\.example\/d2/.test(D.скачано[0]), D.скачано);

  console.log('\n[E] показ по типу файла');
  const E = await page.evaluate(async () => {
    const снять = () => window.__VIEW();
    const r = {};
    await clDocOpen('d2'); await new Promise(t => setTimeout(t, 80)); r.pdf = снять();
    await clDocOpen('d3'); await new Promise(t => setTimeout(t, 80)); r.картинка = снять();
    await clDocOpen('d8'); await new Promise(t => setTimeout(t, 80)); r.архив = снять();
    return r;
  }).catch(e => ({ ошибка: String(e) }));
  ok('PDF читается в рамке', E.pdf.рамка === true && E.pdf.чтение === false, E.pdf);
  ok('картинка показывается картинкой, а не рамкой',
    E.картинка.картинка === true && E.картинка.рамка === false, E.картинка);
  ok('архив не притворяется читаемым, а предлагает скачать',
    E.архив.рамка === false && E.архив.чтение === false && E.архив.кнопка === true, E.архив);
  ok('и в тексте назван настоящий формат', /ZIP/.test(E.архив.текст), E.архив.текст);

  console.log('\n[F] Word, таблицы и текст читаются прямо в окне');
  const F = await page.evaluate(async () => {
    const r = {};
    await clDocOpen('d5'); await new Promise(t => setTimeout(t, 600)); r.word = window.__VIEW();
    await clDocOpen('d4'); await new Promise(t => setTimeout(t, 600)); r.таблица = window.__VIEW();
    await clDocOpen('d6'); await new Promise(t => setTimeout(t, 300)); r.текст = window.__VIEW();
    await clDocOpen('d7'); await new Promise(t => setTimeout(t, 600)); r.csv = window.__VIEW();
    /* Имя для скачивания и подпись в шапке снимаем здесь: к этому моменту
       открыты файлы всех четырёх родов и кэш полон. */
    r.имена = ['d2', 'd3', 'd4', 'd5'].map(k => (CLDOC.cache[k] || {}).name);
    await clDocOpen('d4'); await new Promise(t => setTimeout(t, 200));
    r.шапка = (document.querySelector('.cdocv-t .k') || {}).textContent;
    return r;
  });
  ok('документ Word открывается листом, а не кнопкой',
    F.word.чтение === true && F.word.кнопка === false, F.word);
  ok('и на листе настоящий текст из файла',
    /ДОГОВОР № 14/.test(F.word.лист) && /ПРЕДМЕТ ДОГОВОРА/.test(F.word.лист), F.word.лист.slice(0, 200));
  ok('таблица внутри договора осталась таблицей',
    /<table/i.test(F.word.лист) && /Ведение соцсетей/.test(F.word.лист), F.word.лист.length);
  ok('таблица Excel открывается листом', F.таблица.чтение === true, F.таблица);
  ok('и показаны все листы книги, а не только первый',
    /Смета/.test(F.таблица.лист) && /Второй лист/.test(F.таблица.лист), F.таблица.лист.slice(0, 300));
  ok('числа из таблицы дошли до экрана', /4500000/.test(F.таблица.лист), F.таблица.лист.length);
  ok('простой текст показан как есть', F.текст.чтение === true && /Заметка вторая/.test(F.текст.лист), F.текст);
  ok('и переносы строк не склеились', /<pre/.test(F.текст.лист), F.текст.лист.slice(0, 160));
  ok('а разметка внутри текста показана буквами, а не применена',
    /&lt;b&gt;/.test(F.текст.лист) && !/<b>тегом/.test(F.текст.лист), F.текст.лист.slice(0, 200));
  ok('csv показан таблицей', F.csv.чтение === true && /Instagram/.test(F.csv.лист), F.csv.лист.slice(0, 200));
  ok('имя для скачивания получает расширение по типу файла',
    /\.pdf$/.test(F.имена[0]) && /\.jpg$/.test(F.имена[1])
    && /\.xlsx$/.test(F.имена[2]) && /\.docx$/.test(F.имена[3]), F.имена);
  ok('в шапке у файла вместо пустого номера стоит формат',
    /XLSX/.test(F.шапка || '') && !/№/.test(F.шапка || ''), F.шапка);

  console.log('\n[G] чужая разметка не попадает в кабинет');
  ok('лист живёт в рамке с полным запретом', F.word.песочница === '', F.word.песочница);
  ok('и в окне нет ничего, кроме этой рамки', F.word.детей === 1, F.word.детей);
  const XSS = await page.evaluate(async () => {
    /* Файл принёс кто угодно. Подсовываем документ, который пытается выполнить
       код и достать до кабинета: внутри запрета это не должно получиться. */
    window.__взлом = false;
    const яд = '<p>здравствуйте</p><script>parent.__взлом=true;<\/script>'
      + '<img src=x onerror="parent.__взлом=true">';
    const прежний = window.mammoth.convertToHtml;
    window.mammoth.convertToHtml = async () => ({ value: яд });
    CLDOC.cache = {};
    await clDocOpen('d5'); await new Promise(t => setTimeout(t, 700));
    window.mammoth.convertToHtml = прежний;
    const v = window.__VIEW();
    /* Разметка файла лежит значением атрибута рамки — это строка, а не узлы.
       Проверяем именно это: живым узлом в кабинете стала одна рамка и ничто
       больше, то есть ни один тег из файла страница не разобрала как свой. */
    const живые = [...document.getElementById('cdoc-view').querySelectorAll('*')].map(e => e.tagName);
    return { взлом: window.__взлом, песочница: v.песочница, в_листе: /parent\./.test(v.лист), живые };
  });
  ok('код из файла не выполнился и до кабинета не дотянулся', XSS.взлом === false, XSS);
  ok('и разметка из файла не стала узлами страницы — в окне одна рамка',
    XSS.живые.length === 1 && XSS.живые[0] === 'IFRAME', XSS.живые);
  ok('а внутри рамки она действительно есть — проверяли не пустоту', XSS.в_листе === true, XSS);

  const ПУСТО = await page.evaluate(async () => {
    /* Файл может не разобраться — например, повреждённый или пустой. Показать
       после этого чистый лист значит соврать: документа на нём нет. */
    const прежний = window.mammoth.convertToHtml;
    window.mammoth.convertToHtml = async () => ({ value: '   ' });
    CLDOC.cache = {};
    await clDocOpen('d5'); await new Promise(t => setTimeout(t, 500));
    window.mammoth.convertToHtml = прежний; CLDOC.cache = {};
    return window.__VIEW();
  });
  ok('нечитаемый файл не показывается пустым листом',
    ПУСТО.чтение === false && ПУСТО.кнопка === true, ПУСТО);
  ok('и причина названа: разобрать не вышло', /разобрать/i.test(ПУСТО.текст), ПУСТО.текст);

  console.log('\n[H] разбираем один раз, а не на каждое открытие');
  const H = await page.evaluate(async () => {
    let счёт = 0;
    const прежний = window.mammoth.convertToHtml;
    window.mammoth.convertToHtml = function (a) { счёт++; return прежний.call(this, a); };
    CLDOC.cache = {};
    await clDocOpen('d5'); await new Promise(t => setTimeout(t, 700));
    const первый = счёт;
    pd2Close();
    await clDocOpen('d5'); await new Promise(t => setTimeout(t, 120));
    const второй = счёт;
    window.mammoth.convertToHtml = прежний;
    return { первый, второй, читается: window.__VIEW().чтение };
  });
  ok('первое открытие разбирает файл', H.первый === 1, H);
  ok('второе берёт готовое и не разбирает заново', H.второй === 1, H);
  ok('и на экране всё так же лист', H.читается === true, H);

  console.log('\n[I] отказ объясняется словами, а не пустой рамкой');
  const I = await page.evaluate(async () => {
    const r = {};
    window.__answer = { status: 403, data: { error: 'forbidden' } };
    CLDOC.cache = {}; await clDocOpen('d4'); await new Promise(t => setTimeout(t, 60));
    r.запрет = window.__VIEW();
    window.__answer = { status: 401, data: { error: 'unauthorized' } };
    CLDOC.cache = {}; await clDocOpen('d4'); await new Promise(t => setTimeout(t, 60));
    r.сессия = window.__VIEW();
    window.__answer = { status: 200, data: { ok: true } };
    CLDOC.cache = {}; await clDocOpen('d4'); await new Promise(t => setTimeout(t, 60));
    r.пусто = window.__VIEW();
    window.__answer = null; CLDOC.cache = {};
    return r;
  });
  ok('403 объясняет, что доступ не открыт', /не открыт/i.test(I.запрет.текст) && !I.запрет.чтение, I.запрет);
  ok('401 говорит про сессию, а не про файл', /Сессия/i.test(I.сессия.текст) && !I.сессия.чтение, I.сессия);
  ok('пустой ответ не показывает пустое окно', /Не удалось получить файл/i.test(I.пусто.текст), I.пусто);

  console.log('\n[J] в агентстве карточка файла ведёт себя как файл');
  const G = await page.evaluate(() => {
    window.agCanDocs = () => true; window.agIsOwner = () => true;
    window.__me = { id: 'u1', role: 'agency_owner', agency_id: 'AG' }; window.tMe = () => window.__me;
    PDOC.tpl = [{ id: 't1', kind: 'contract', name: 'Договор', sort: 1 }];
    const p = { id: 'p1', name: 'DeTroyd Smart', _docs: [
      { id: 'd1', kind: 'contract', number: '01', title: 'Договор', url: 'https://docs.google.com/x', created_at: '2026-07-01T10:00:00Z', client_visible: true, storage_path: null, mime: null, size_bytes: null },
      { id: 'd4', kind: 'upload', number: null, title: 'Смета', url: null, created_at: '2026-07-12T10:00:00Z', client_visible: false, storage_path: 'AG/p1/1_x.xlsx', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', size_bytes: 1258291 },
    ] };
    const box = document.createElement('div'); box.innerHTML = _pdDocsHTML(p);
    const карточки = [...box.querySelectorAll('.pdoc-card')];
    return {
      действия: карточки.map(c => [...c.querySelectorAll('.pdoc-act')].map(x => x.getAttribute('onclick') || '')),
      сведения: карточки.map(c => (c.querySelector('.pdoc-meta') || {}).textContent.replace(/\s+/g, ' ').trim()),
      подсказки: карточки.map(c => c.getAttribute('title')),
      подпись: (box.querySelector('.pdoc-note') || {}).textContent.replace(/\s+/g, ' ').trim(),
      кнопкаЗагрузки: /pdDocUpload\(\)/.test(box.innerHTML),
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

  /* Владелец загрузил договор в Word и нажал на карточку. Было: ссылка на файл открывалась новой вкладкой —
     .docx браузер не показывает (вкладка пустая или файл просто скачивается), а вкладка, открытая после ожидания
     ссылки, ещё и блокируется. Стало: тот же просмотрщик, что у клиента, — окно платформы, Word листом. */
  console.log('\n[J2] в агентстве загруженный файл открывается в окне платформы');
  const AG = await page.evaluate(async ({ BYTES }) => {
    window.__opened = []; const _wo = window.open, _wf = window.fetch, _sb = Object.getOwnPropertyDescriptor(window, 'SB');
    window.open = (u) => { window.__opened.push(String(u)); return null; };
    const mk = (id, mime) => { const bin = atob(BYTES[id]), arr = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i); return new Blob([arr], { type: mime }); };
    window.__signed = [];
    const fake = { storage: { from: (bk) => ({ createSignedUrl: async (path) => { window.__signed.push(bk + ':' + path); return { data: { signedUrl: 'https://signed.example/' + path.split('/').pop().split('.')[0] }, error: null }; } }) } };
    Object.defineProperty(window, 'SB', { get: () => fake, set: () => {}, configurable: true });
    window.fetch = async (u) => { const k = String(u).split('/').pop(); return { ok: true, status: 200, blob: async () => k === 'w5' ? mk('d5', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') : mk('d4', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') }; };
    PROJECTS = [{ id: 'p1', name: 'DeTroyd Smart', _docs: [
      { id: 'a5', kind: 'upload', number: null, title: 'Договор_оказания_услуг', url: null, created_at: '2026-12-22T01:44:54Z', client_visible: false, storage_path: 'AG/p1/w5.docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', size_bytes: 13567 },
      { id: 'a4', kind: 'upload', number: null, title: 'Смета', url: null, created_at: '2026-12-21T10:00:00Z', client_visible: false, storage_path: 'AG/p1/x4.xlsx', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', size_bytes: 5545 }] }];
    window.PROJECTS = PROJECTS; window.pdIdx = 0; try { pdIdx = 0; } catch (_) {}
    CLDOC.cache = {};
    await pdDocOpenAny('a5'); await new Promise(t => setTimeout(t, 900));
    const word = window.__VIEW ? (document.getElementById('cdoc-view') ? window.__VIEW() : null) : null;
    const head = (document.querySelector('.cdocv-t') || {}).textContent || '';
    await pdDocOpenAny('a4'); await new Promise(t => setTimeout(t, 900));
    const sheet = document.getElementById('cdoc-view') ? window.__VIEW() : null;
    if (typeof pd2Close === 'function') pd2Close();
    /* Файл с типом text/html в хранилище, а в базе он «PDF». Тип объекта задаёт загрузивший — показывать по нему
       значит дать его коду работать с адреса кабинета. Ожидаем: код не выполнился ни у агентства, ни у клиента. */
    const evil = () => new Blob(['<script>parent.__x=(parent.__x||0)+1<\/script><img src=x onerror="parent.__x=(parent.__x||0)+1">'], { type: 'text/html' });
    window.__x = undefined; window.fetch = async () => ({ ok: true, status: 200, blob: async () => evil() });
    PROJECTS[0]._docs.push({ id: 'a9', kind: 'upload', title: 'Скан', url: null, created_at: '2026-12-22T01:00:00Z', client_visible: true, storage_path: 'AG/p1/e9.pdf', mime: 'application/pdf', size_bytes: 100 });
    CLDOC.cache = {}; await pdDocOpenAny('a9'); await new Promise(t => setTimeout(t, 900));
    const agX = window.__x; if (typeof pd2Close === 'function') pd2Close();
    window.CLP.documents.push({ id: 'c9', kind: 'upload', number: null, title: 'Скан', created_at: '2026-12-22T01:00:00Z', mime: 'application/pdf' });
    CLDOC.cache = {}; await clDocOpen('c9'); await new Promise(t => setTimeout(t, 900));
    const clX = window.__x; if (typeof pd2Close === 'function') pd2Close();
    window.CLP.documents = window.CLP.documents.filter(x => x.id !== 'c9'); CLDOC.cache = {};
    window.open = _wo; window.fetch = _wf; if (_sb) Object.defineProperty(window, 'SB', _sb); else delete window.SB;
    return { opened: window.__opened, signed: window.__signed, word, sheet, head: head.replace(/\s+/g, ' ').trim(), agX, clX };
  }, { BYTES });
  ok('файл не уходит в новую вкладку — открывается окно платформы', AG.opened.length === 0 && !!AG.word, AG.opened);
  ok('ссылку подписываем в закрытом хранилище документов, на этот файл', AG.signed[0] === 'project-docs:AG/p1/w5.docx', AG.signed);
  ok('договор в Word показан листом с текстом из файла', !!AG.word && AG.word.чтение === true && /ДОГОВОР № 14/.test(AG.word.лист), AG.word && AG.word.текст);
  ok('в шапке окна — название файла', /Договор_оказания_услуг/.test(AG.head), AG.head);
  ok('файл «PDF», который хранилище отдаёт как HTML со скриптом, у агентства код не выполняет', AG.agX === undefined, AG.agX);
  ok('и у клиента — тоже', AG.clX === undefined, AG.clX);
  ok('таблица Excel тоже открывается листом, со всеми листами', !!AG.sheet && AG.sheet.чтение === true && /Второй лист/.test(AG.sheet.лист), AG.sheet && AG.sheet.текст);
  ok('подсказка карточки не обещает Google там, где его нет',
    !/Google/.test(G.подсказки[1] || '') && /Google/.test(G.подсказки[0] || ''), G.подсказки);
  ok('подпись под списком объясняет оба хранилища',
    /Google Диске/.test(G.подпись) && /хранилищ/.test(G.подпись), G.подпись.slice(0, 120));
  await page.close();

  console.log('\n[K] не приехал просмотрщик — остаётся кнопка, а не пустое окно');
  const off = await b.newPage({ viewport: { width: 1400, height: 900 } });
  off.on('pageerror', e => errs.push('off: ' + String(e).slice(0, 150)));
  /* Ни одного разборщика на странице, и сеть до CDN закрыта: ровно то, что
     увидит человек за корпоративным фильтром. */
  await off.route('**cdn.jsdelivr.net/**', r => r.abort());
  await off.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await off.waitForTimeout(1300);
  await off.evaluate(SETUP, { DOCS, BYTES });
  await installView(off);
  const K = await off.evaluate(async () => {
    const r = {};
    await clDocOpen('d5'); await new Promise(t => setTimeout(t, 900)); r.word = window.__VIEW();
    await clDocOpen('d7'); await new Promise(t => setTimeout(t, 900)); r.csv = window.__VIEW();
    await clDocOpen('d6'); await new Promise(t => setTimeout(t, 300)); r.текст = window.__VIEW();
    return r;
  });
  ok('Word без просмотрщика даёт кнопку и объясняет причину',
    K.word.кнопка === true && K.word.чтение === false && /сеть/i.test(K.word.текст), K.word);
  ok('таблица из запятых всё равно показывается — она и так текст',
    K.csv.чтение === true, K.csv);
  ok('и простой текст не зависел от просмотрщика вовсе',
    K.текст.чтение === true, K.текст);
  await off.close();

  console.log(errs.length ? '\nОШИБКИ: ' + JSON.stringify(errs.slice(0, 3)) : '');
  ok('ни один экран не бросил ошибку', errs.length === 0, errs.slice(0, 3));
  await b.close();
  console.log(`\n${pass} ok · ${fail} fail`);
  process.exit(fail ? 1 : 0);
})();
