/* probe_cpext — своя таблица Google по ссылке во вкладке «Контент план».

   Платформа видит в Google только то, что создала сама (drive.file), поэтому
   свою таблицу агентство подключает ссылкой: она открывается окном внутри
   платформы и ведётся в Google. Что здесь ломается:
   — разбор ссылки: из неё берём только id и номер вкладки, адрес собираем сами;
   — своя таблица не должна попадать в выгрузку/загрузку/раздачу доступа —
     сервер о ней не знает и завёл бы вместо неё новый документ;
   — показ клиенту без серверного вызова, но с подсказкой про доступ по ссылке;
   — таблица платформы рядом работает как раньше. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

const ID = '1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-ab';

const setup = () => {
  window.LIVE = true;
  window.__toasts = []; window.toast = t => window.__toasts.push(String(t));
  window.__gi = []; window._giFetch = async (fn, params, body) => { window.__gi.push({ fn, action: params && params.action, body }); return { status: 200, data: { ok: true } }; };
  /* Клиент Supabase подменён записью: что ушло в content_shares — то клиент и увидит. */
  window.__ops = [];
  const chain = (t) => { let cur = null; const q = { select: () => q, in: () => q, order: () => q, limit: () => q, update: () => q, insert: () => q,
    eq: (k, v) => { if (cur) cur.eq[k] = v; return q; },
    upsert: (row) => { window.__ops.push({ t, op: 'upsert', row: JSON.parse(JSON.stringify(row)) }); return q; },
    delete: () => { cur = { t, op: 'delete', eq: {} }; window.__ops.push(cur); return q; },
    maybeSingle: () => Promise.resolve({ data: null, error: null }), single: () => Promise.resolve({ data: null, error: null }),
    then: (r, j) => Promise.resolve({ data: [], error: null }).then(r, j) }; return q; };
  window.SB = { from: chain, rpc: () => Promise.resolve({ data: null, error: null }) };
  window.tMe = () => ({ id: 'u1', full_name: 'DTR', role: 'agency_owner', agency_id: 'AG' });
  window.ME = window.tMe(); window.TEAM = [];
  window.agIsOwner = () => true; window.agCanEditProject = () => true; window.agIsPM = () => true; window.agCanEdit = () => true;
  window.giEnsureStatus = async () => ({ status: 'inactive' });
  window.tLoadProjectWork = null; window.tLoadProjectToday = null; window.cpLoadServer = async () => { };
  document.getElementById('page-login').classList.add('hidden');
  document.querySelectorAll('.app').forEach(a => a.classList.remove('on'));
  document.getElementById('app-ag').classList.add('on');
  /* Таблица платформы уже связана со своим документом — так автосоздание не
     вмешивается, и видно, что у неё кнопки остались на месте. */
  PROJECTS = [{
    id: 'p1', name: 'MATRAS PREMIER', status: 'active', agency_id: 'AG', _stages: [], _tasks: [], _appr: [], _reports: [], _team: [],
    _cpReady: 1,   /* план уже пришёл из базы */
    _cp: {
      books: [{ id: 'bk1', name: 'Контент-план', color: 'teal', gs: { id: 'PLATFORMDOC0000000000000000', at: '2026-12-09T06:19:00Z' } }],
      activeBook: 'bk1', active: 'sh1',
      sheets: [{ id: 'sh1', book: 'bk1', name: 'Декабрь', color: 'teal', hidden: false,
        cols: [{ id: 'c1', name: 'Дата', type: 'date' }], rows: [{ id: 'r1', c: { c1: '2026-12-01' } }] }],
    },
  }];
  window.PROJECTS = PROJECTS;
  openProject(0);
  pdTab('content');
};

const FRAME = () => {
  const w = document.querySelector('#pd-body .cp-gswrap');
  if (!w) return null;
  const btns = [...w.querySelectorAll('button')].map(b => b.getAttribute('onclick') || '');
  const fr = w.querySelector('iframe.cp-gsfr');
  return { src: fr && fr.getAttribute('src'), sub: (w.querySelector('.cp-gsttl i') || {}).textContent,
    name: (w.querySelector('.cp-gsttl b') || {}).textContent,
    pull: btns.some(o => /cpGSPull/.test(o)), team: btns.some(o => /cpGSTeam/.test(o)), hide: btns.some(o => /cpGSHide/.test(o)),
    clientSw: (w.querySelector('.pd-bd-sw') || { getAttribute: () => '' }).getAttribute('onclick') };
};

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1500, height: 1000 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(setup);
  await page.waitForTimeout(300);

  console.log('[A] где подключать');
  const A = await page.evaluate(async () => {
    cpBookList(); document.querySelector('.cp-pop .cp-bookadd').click(); await new Promise(r => setTimeout(r, 50));
    document.getElementById('cp-bookname').value = 'План 2027';
    const alt = document.querySelector('.cpx-alt:not([data-k])');
    const r = { кнопка: !!alt, текст: alt && alt.textContent.replace(/\s+/g, ' ').trim() };
    if (alt) alt.click();
    await new Promise(res => setTimeout(res, 60));
    r.поле = !!document.getElementById('cpx-url');
    r.название = (document.getElementById('cp-bookname') || {}).value;
    return r;
  });
  ok('в «Новая таблица» есть путь «своя таблица в Google»', A.кнопка && /своя таблица/i.test(A.текст || ''), A);
  ok('он ведёт к полю для ссылки', A.поле, A);
  ok('название, начатое в «Новая таблица», переносится, не теряется', A.название === 'План 2027', A);

  console.log('\n[B] разбор ссылки');
  const B = await page.evaluate((ID) => ({
    полная: cpxParse('https://docs.google.com/spreadsheets/d/' + ID + '/edit#gid=12345'),
    аккаунт: cpxParse('https://docs.google.com/spreadsheets/u/1/d/' + ID + '/edit?gid=7#gid=7'),
    голыйId: cpxParse(ID),
    опубликованная: cpxParse('https://docs.google.com/spreadsheets/d/e/2PACX-1vQabcdefghijklmnopqrstuvwxyz/pubhtml'),
    документ: cpxParse('https://docs.google.com/document/d/' + ID + '/edit'),
    мусор: cpxParse('привет'),
    скрипт: cpxParse('javascript:alert(1)//docs.google.com/spreadsheets/d/'),
    пусто: cpxParse('   '),
    домен: cpxParse('https://docs.google.com/a/detroyd.com/spreadsheets/d/' + ID + '/edit'),
    чужойХост: cpxParse('https://evil.example/docs.google.com/spreadsheets/d/' + ID + '/edit'),
    слово: cpxParse('ОченьДлинноеСловоБезЦифр'.replace(/./g, 'a')),
  }), ID);
  ok('из полной ссылки — id и номер вкладки 12345', B.полная.id === ID && B.полная.gid === 12345, B.полная);
  ok('ссылка с номером аккаунта /u/1/ тоже понимается', B.аккаунт.id === ID && B.аккаунт.gid === 7, B.аккаунт);
  ok('можно вставить просто id', B.голыйId.id === ID && B.голыйId.gid === null, B.голыйId);
  ok('опубликованная копия — понятный отказ', /опубликованн/i.test(B.опубликованная.err || ''), B.опубликованная);
  ok('ссылка на документ, а не таблицу — отказ «это не таблица»', /не таблица/i.test(B.документ.err || ''), B.документ);
  ok('не ссылка — отказ', !!B.мусор.err && !!B.скрипт.err && !!B.пусто.err, [B.мусор, B.скрипт, B.пусто]);
  ok('ссылка из рабочего Google-аккаунта /a/<домен>/ понимается', B.домен.id === ID, B.домен);
  ok('адрес не с docs.google.com не принимается, даже если внутри есть путь таблицы', !!B.чужойХост.err, B.чужойХост);
  ok('длинное слово без цифр — не id', !!B.слово.err, B.слово);

  console.log('\n[C] подключение');
  const C = await page.evaluate(async (ID) => {
    window.__gi = []; window.__toasts = [];
    document.getElementById('cpx-url').value = 'https://docs.google.com/spreadsheets/d/' + ID + '/edit#gid=12345';
    document.getElementById('cp-bookname').value = '<img src=x onerror="window.__xss=1">План 2027';
    document.getElementById('cpx-url').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await new Promise(r => setTimeout(r, 120));
    const d = cpData(cpP()), bk = cpBook(d), sh = cpSheet();
    cpBookList();
    const names = [...document.querySelectorAll('.cp-pop .cp-bki .nm')].map(e => e.textContent), imgs = document.querySelectorAll('#pd-body .cp-books img, .cp-pop img').length;
    cpCloseFloat();
    return { книг: d.books.length, активна: bk && bk.name, gs: bk && bk.gs, gid: sh && sh.gid, лист: sh && sh.book === bk.id,
      вкладки: names, картинок: imgs,
      лист1: sh && sh.name, gi: window.__gi.map(g => g.action), toast: window.__toasts.join(' | ') };
  }, ID);
  ok('таблица добавилась второй в списке таблиц и стала открытой', C.книг === 2 && /План 2027/.test(C.активна || ''), C);
  ok('связь помечена как своя, с id из ссылки, клиенту пока не показана', C.gs && C.gs.ext === true && C.gs.id === ID && C.gs.cl === false, C.gs);
  ok('Enter в поле ссылки подключает таблицу', C.книг === 2, C);
  ok('номер вкладки из ссылки запомнен', C.gid === 12345 && C.лист, C);
  ok('служебный лист назван как таблица — это имя клиент увидит при отправке', /План 2027/.test(C.лист1 || ''), C.лист1);
  ok('название из поля — текстом, разметка не исполнилась', C.картинок === 0 && C.вкладки.some(t => t.indexOf('<img') === 0), C.вкладки);
  ok('в Google ничего не отправлялось: ни выгрузки, ни создания документа', C.gi.length === 0, C.gi);

  const F = await page.evaluate(FRAME);
  ok('таблица открыта окном Google внутри платформы', !!F && /^https:\/\/docs\.google\.com\/spreadsheets\/d\/1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-ab\/edit/.test(F.src || ''), F);
  ok('и сразу на нужной вкладке', /#gid=12345$/.test(F.src || ''), F && F.src);
  ok('подписано, что это своя таблица по ссылке', /своя таблица/i.test(F.sub || ''), F.sub);
  ok('кнопок, которым нужен доступ платформы к файлу, нет', !F.pull && !F.team && !F.hide, F);

  const C2 = await page.evaluate(async (ID) => {
    window.__toasts = []; const n = cpData(cpP()).books.length;
    cpBookLink(); await new Promise(r => setTimeout(r, 30));
    document.getElementById('cpx-url').value = ID; cpBookLinkGo(); await new Promise(r => setTimeout(r, 60));
    const r = { было: n, стало: cpData(cpP()).books.length, toast: window.__toasts.join(' | ') }; pd2Close(); return r;
  }, ID);
  ok('та же таблица второй раз не подключается', C2.стало === C2.было && /уже есть/.test(C2.toast), C2);
  const C4 = await page.evaluate(async () => {
    window.__toasts = []; const n = cpData(cpP()).books.length;
    cpBookLink(); await new Promise(r => setTimeout(r, 30));
    document.getElementById('cpx-url').value = 'https://docs.google.com/spreadsheets/d/PLATFORMDOC0000000000000000/edit'; cpBookLinkGo(); await new Promise(r => setTimeout(r, 60));
    const r = { было: n, стало: cpData(cpP()).books.length, toast: window.__toasts.join(' | ') }; pd2Close(); return r;
  });
  ok('документ, который уже ведёт таблица платформы, второй раз «своим» не подключается', C4.стало === C4.было && /уже есть/.test(C4.toast), C4);

  const C3 = await page.evaluate(async () => {
    window.__toasts = []; const n = cpData(cpP()).books.length;
    cpBookLink(); await new Promise(r => setTimeout(r, 30));
    document.getElementById('cpx-url').value = 'https://example.com/table'; cpBookLinkGo(); await new Promise(r => setTimeout(r, 60));
    const r = { было: n, стало: cpData(cpP()).books.length, окно: (document.getElementById('cpx-url') || {}).value, toast: window.__toasts.join(' | ') }; pd2Close(); return r;
  });
  ok('чужая ссылка не подключается, окно остаётся с введённым', C3.стало === C3.было && C3.окно === 'https://example.com/table' && /Google Таблиц/.test(C3.toast), C3);

  console.log('\n[D] своя таблица всегда окном');
  const D = await page.evaluate(async () => { cpGSView = 'own'; cpRerender(); await new Promise(r => setTimeout(r, 60));
    const r = { окно: !!document.querySelector('#pd-body .cp-gswrap iframe') }; cpGSView = 'gs'; cpRerender(); return r; });
  ok('даже в режиме «наша таблица» своя открывается окном Google — своей сетки у неё нет', D.окно, D);

  console.log('\n[E] показ клиенту — что уходит в его кабинет');
  const E = await page.evaluate(async (ID) => {
    window.__gi = []; window.__ops = [];
    const p = cpP(), shId = cpSheet().id;
    document.querySelector('#pd-body .cp-gswrap .pd-bd-sw').click(); await new Promise(r => setTimeout(r, 80));
    const bk = cpBook(cpData(p)); const how = document.querySelector('.cpx-how');
    const r = { cl: bk.gs.cl, gi: window.__gi.map(g => g.action), подсказка: how && how.textContent.replace(/\s+/g, ' '),
      отправить: !!(how && how.querySelector('button[onclick*="cpSendAsk"]')) };
    pd2Close();
    /* Отправка клиенту штатным путём. */
    window.__ops = [];
    await cpSendSheet(); await new Promise(res => setTimeout(res, 80));
    const up = window.__ops.filter(o => o.t === 'content_shares' && o.op === 'upsert');
    r.отправлено = up.map(o => o.row.data && o.row.data.gs); r.gi1 = window.__gi.map(g => g.action);
    /* Скрываем. */
    window.__ops = [];
    document.querySelector('#pd-body .cp-gswrap .pd-bd-sw').click(); await new Promise(res => setTimeout(res, 120));
    r.выкл = cpBook(cpData(p)).gs.cl;
    r.удалено = window.__ops.some(o => o.t === 'content_shares' && o.op === 'delete' && o.eq.sheet_id === shId);
    r.послеВыкл = window.__ops.filter(o => o.t === 'content_shares' && o.op === 'upsert').map(o => ({ sid: o.row.sheet_id, gs: !!(o.row.data && o.row.data.gs) }));
    r.отправленЛи = !!(p._cpShared && p._cpShared[shId]);
    r.решенияЦелы = !window.__ops.some(o => o.t === 'content_approvals' && o.op === 'delete');
    r.gi2 = window.__gi.map(g => g.action);
    return r;
  }, ID);
  ok('включение показа не вызывает сервер — доступа к файлу у него нет', E.gi.length === 0 && E.cl === true, E);
  ok('и объясняет, где включить доступ по ссылке', /Все, у кого есть ссылка/.test(E.подсказка || '') && /Читатель/.test(E.подсказка || ''), E.подсказка);
  ok('раз клиенту ещё ничего не отправлено — предлагает отправить', E.отправить, E);
  ok('клиенту уходит адрес таблицы и вкладка 12345', E.отправлено.length === 1 && E.отправлено[0] && E.отправлено[0].id === ID && E.отправлено[0].gid === 12345, E.отправлено);
  ok('отправка своей таблицы тоже обходится без сервера Google', E.gi1.length === 0, E.gi1);
  ok('«Скрыть от клиента» забирает таблицу из его кабинета', E.выкл === false && E.удалено && !E.отправленЛи, E);
  ok('и не подсовывает ему пустую сетку вместо неё', E.послеВыкл.length === 0, E.послеВыкл);
  ok('решения клиента при этом не стираются', E.решенияЦелы, E);
  ok('сервер Google при скрытии не трогаем', E.gi2.length === 0, E.gi2);

  const E2 = await page.evaluate(async (ID) => {
    /* Отправка листа, когда показ выключен: отправить — значит показать. */
    window.__gi = []; window.__ops = [];
    await cpSendSheet(); await new Promise(r => setTimeout(r, 80));
    const up = window.__ops.filter(o => o.t === 'content_shares' && o.op === 'upsert');
    return { cl: cpBook(cpData(cpP())).gs.cl, gi: window.__gi.map(g => g.action), gs: up.map(o => o.row.data && o.row.data.gs && o.row.data.gs.id) };
  }, ID);
  ok('отправка при выключенном показе включает его без сервера, и клиенту уходит таблица, а не пустой лист', E2.cl === true && E2.gi.length === 0 && E2.gs.length === 1 && E2.gs[0] === ID, E2);

  console.log('\n[F] меню таблицы («⋯» в списке таблиц) и удаление');
  const G = await page.evaluate(async () => {
    window.__gi = []; window.__toasts = []; window.__ops = [];
    cpBookList(); document.querySelector('.cp-pop .cp-bki.on .cp-bki-more').click(); await new Promise(r => setTimeout(r, 60));
    const items = [...document.querySelectorAll('.cp-popi')].map(e => e.textContent.trim());
    cpCloseFloat();
    /* Защита на случай, если кнопки выгрузки откроют откуда-то ещё. */
    cpGSPush(); await cpGSPull(); await cpGSTeam();
    await new Promise(r => setTimeout(r, 60));
    const guard = { gi: window.__gi.map(g => g.action), toasts: window.__toasts.slice() };
    /* Удаляем через меню. */
    cpBookList(); document.querySelector('.cp-pop .cp-bki.on .cp-bki-more').click(); await new Promise(r => setTimeout(r, 60));
    const del = [...document.querySelectorAll('.cp-popi')].find(b => /Удалить таблицу/.test(b.textContent));
    if (del) del.click(); await new Promise(r => setTimeout(r, 60));
    const dlg = document.querySelector('button[onclick^="cpBookDelGo"]'); const note = dlg ? dlg.closest('.modal').textContent : '';
    if (dlg) dlg.click();
    await new Promise(r => setTimeout(r, 120));
    const d = cpData(cpP());
    return { items, guard, книг: d.books.length, осталась: d.books.map(b => b.id), gi: window.__gi.map(g => g.action),
      снято: window.__ops.some(o => o.t === 'content_shares' && o.op === 'delete'), note };
  });
  ok('в меню своей таблицы — открыть в Google, показ клиенту и удаление', G.items.includes('Открыть в Google') && G.items.some(t => /клиент/i.test(t)) && G.items.includes('Удалить таблицу'), G.items);
  ok('выгрузка, загрузка и раздача доступа своей таблицы не уходят на сервер', G.guard.gi.length === 0, G.guard);
  ok('и человеку сказано почему', G.guard.toasts.length >= 3 && G.guard.toasts.every(t => /ваша таблица|своей таблиц|в самом Google/i.test(t)), G.guard.toasts);
  ok('«Удалить таблицу» убирает её из проекта', G.книг === 1 && G.осталась[0] === 'bk1', G);
  ok('окно удаления говорит, что таблица останется у вас в Google', /останется у вас в Google/.test(G.note || ''), G.note);
  ok('удаление своей таблицы не отправляет на сервер Google ни её id, ни «отвязать»', G.gi.length === 0, G.gi);

  console.log('\n[G] клиентский кабинет и ссылки — только Google');
  const K = await page.evaluate(() => ({
    точки: clCpGS({ gs: { id: '..' } }),
    кавычка: clCpGS({ gs: { id: 'abc"onload="x' } }),
    вкладка: (clCpGS({ gs: { id: '1AbCdEfGhIjKlMnOpQrStUvWxYz', gid: '1#x' } }) || {}).gid,
    норм: (clCpGS({ gs: { id: '1AbCdEfGhIjKlMnOpQrStUvWxYz', gid: 5 } }) || {}).gid,
    url: cpGSUrl({ id: '1AbCdEfGhIjKlMnOpQrStUvWxYz', url: 'javascript:alert(1)' }),
    urlСвоей: cpGSUrl({ id: '1AbCdEfGhIjKlMnOpQrStUvWxYz', ext: true, url: 'https://docs.google.com/evil' }),
  }));
  ok('клиент не открывает таблицу с id не по образцу Google', K.точки === null && K.кавычка === null, K);
  ok('кривой номер вкладки отбрасывается, нормальный остаётся', K.вкладка === null && K.норм === 5, K);
  ok('«Открыть в Google» не идёт по записанному в план не-Google адресу', /^https:\/\/docs\.google\.com\/spreadsheets\/d\/1AbCdEfGhIjKlMnOpQrStUvWxYz\/edit$/.test(K.url), K.url);
  ok('у своей таблицы адрес собирается только из id', /\/d\/1AbCdEfGhIjKlMnOpQrStUvWxYz\/edit$/.test(K.urlСвоей), K.urlСвоей);

  console.log('\n[H] таблица платформы как раньше');
  const H = await page.evaluate(async () => { cpBookPick('bk1'); await new Promise(r => setTimeout(r, 80));
    const w = document.querySelector('#pd-body .cp-gswrap'); const btns = w ? [...w.querySelectorAll('button')].map(b => b.getAttribute('onclick') || '') : [];
    return { окно: !!w, pull: btns.some(o => /cpGSPull/.test(o)), team: btns.some(o => /cpGSTeam/.test(o)), sw: (w.querySelector('.pd-bd-sw') || { getAttribute: () => '' }).getAttribute('onclick'),
      src: (w.querySelector('iframe') || { getAttribute: () => '' }).getAttribute('src') }; });
  ok('у таблицы платформы окно, загрузка из Google и доступ команде на месте', H.окно && H.pull && H.team, H);
  ok('и её показ клиенту по-прежнему через сервер', /cpGSClient/.test(H.sw || ''), H.sw);
  ok('открыт её документ, а не подключённый', /PLATFORMDOC0000000000000000/.test(H.src || ''), H.src);

  ok('разметка из названия не исполнилась', await page.evaluate(() => !window.__xss));
  ok('без ошибок на странице', errs.length === 0, errs);
  await b.close();
  console.log('\n──────── ' + pass + ' ok · ' + fail + ' fail ────────');
  process.exit(fail ? 1 : 0);
})();
