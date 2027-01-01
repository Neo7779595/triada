/* probe_clmob — кабинет клиента на телефоне.

   Экран 390×844 с касаниями. Данные и расчёты у телефона и компьютера одни,
   поэтому проверяем то, что на телефоне своё:
   — все открытые клиенту разделы достижимы: панель и лист «Ещё», скрытых нет;
   — контент-план и полные отчёты открываются, а не отсылают к компьютеру;
   — решения уходят в базу теми же полями;
   — ничего не вылезает за край, текст не мельче 12px, кнопки не ниже 44px;
   — новые данные приходят сами и не стирают набранное;
   — на компьютере телефонного вида нет. */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const prsSrc = fs.readFileSync(path.join(__dirname, 'probe_prs.js'), 'utf8');
const FAKE_SRC = prsSrc.slice(prsSrc.indexOf('const FAKE = (seed) => {') + 'const FAKE = '.length, prsSrc.indexOf('\n};\n\nconst AGENCY') + 2);

/* Готовит кабинет: 6 этапов (2 готовы, третий в работе), два отчёта, договор. */
const SETUP = ({ FAKE_SRC, b64 }) => {
  eval('(' + FAKE_SRC + ')')({}); window.__pdf = b64;
  const day = n => new Date(Date.now() + n * 864e5).toISOString(), d = n => day(n).slice(0, 10);
  const cols = [{ id: 'd', name: 'Дата публикации', type: 'date' }, { id: 'k', name: 'Тип', type: 'select', opts: [{ v: 'Reels', c: 'green' }] }, { id: 't', name: 'Тема публикации', type: 'text' }, { id: 'x', name: 'Локация', type: 'text' }];
  const rows = [['r1', d(1), 'Reels', 'Как устроен DTR SYSTEM', ''], ['r2', d(3), 'Reels', 'Итоги года <img src=x onerror=window.__xss=1>', '']].map(r => ({ id: r[0], c: { d: r[1], k: r[2], t: r[3], x: r[4] } }));
  const T = window.__T = { content_shares: [{ sheet_id: 's1', name: 'Декабрь', shared_at: day(-1), data: { cols, rows } }], content_approvals: [{ sheet_id: 's1', row_id: 'r1', status: 'approved', comment: '' }] };
  const W = window.__W = [], from0 = window.SB.from.bind(window.SB);
  window.SB.from = t => {
    if (!T[t] && t !== 'task_approvals') return from0(t);
    const q = {}; ['select', 'eq', 'order', 'limit', 'in'].forEach(k => q[k] = () => q);
    q.range = () => Promise.resolve({ data: T[t] || [], error: null });
    q.upsert = v => { W.push([t, v]); return Promise.resolve({ error: null }); };
    q.update = v => { W.push([t, v]); return q; };
    q.maybeSingle = () => Promise.resolve({ data: { sent_by: null, task_assignee: null }, error: null });
    q.then = (r, j) => Promise.resolve({ data: T[t] || [], error: null }).then(r, j); return q; };
  const reel = (title, rubric, reach, views, likes, comments, saves, shares) => ({ title, rubric, reach, views, likes, comments, saves, shares });
  const smm = { period: '1–30 ноября', metrics: { stories_count: 24, total_reach: 184000, total_views: 320000, reels_views: 193000, stories_views: 110000, frequency: 1.7, subscribers_current: 24600, followers: 1240, er: 4.2 },
    prev: { er: 3.8 }, goals: { er: 4 }, reels: [reel('Три ошибки в карточке товара', 'Польза', 62000, 98000, 2200, 180, 420, 260), reel('Один день команды', 'Команда', 21000, 34000, 700, 60, 60, 50)], posts: [] };
  window.LIVE = true; window.tMe = () => ({ id: 'c1', role: 'client', full_name: 'Нур-Ислам' });
  window.CLP = { id: 'p1', name: 'DTR SYSTEM <i>', cl_hidden: ['documents'], views: { strategy: 'pdf' }, tgChat: '-1001234567890',
    stages: [['Аудит', 'done', 4, 4], ['Стратегия', 'done', 5, 5], ['Контент-план', 'active', 8, 5, 4], ['Съёмка', 'wait', 6, 0], ['Запуск', 'wait', 3, 0], ['Отчёт', 'wait', 2, 0]].map((s, i) => ({ id: i, name: s[0], status: s[1], taskTotal: s[2], taskDone: s[3], due_date: s[4] ? d(s[4]) : null, completed_at: s[1] === 'done' ? day(-9) : null })),
    reports: [{ id: 'm1', kind: 'SMM', title: 'SMM · ноябрь', published_at: day(-14), payload: smm }, { id: 'f1', kind: 'PERF', title: 'Performance за ноябрь', published_at: day(-12), payload: { period: '1–30 ноября', rost: '↑ 12%', traf: '↑ 9%', chek: '↓ 2%', fakt: '412 млн сум', baza: '368 млн сум' } }],
    documents: [{ id: 'd1', kind: 'contract', number: '14', title: 'Договор', created_at: day(-40) }], board: null,
    presentations: [{ id: 's1', section: 'strategy', title: 'Стратегия, зима', period: '2026-12-01', storage_path: 'AG/p1/strategy/1.pdf', created_at: day(-9) }],
    history: [1], feed: [{ k: 'start', txt: 'Команда начала работу над этапом', t: '8 дн назад', tag: 'Контент-план' }],
    approvals: [{ id: 'a1', title: 'Сценарий рилс', status: 'pending', stage_name: 'Контент-план', round: 2, note: 'Посмотрите', items: [{ type: 'link', url: 'https://example.com', name: 'Сценарий' }] }] };
  document.getElementById('page-login').classList.add('hidden');
  document.querySelectorAll('.app').forEach(a => a.classList.remove('on'));
  document.getElementById('app-cl').classList.add('on');
  clNav('overview'); window.dispatchEvent(new Event('resize'));
};
/* Что не так с видом: вылезло за край, мельче 12px, кнопка ниже 44px. */
const LOOK = () => {
  const W = innerWidth, out = [], tiny = [], low = [];
  const root = document.querySelector('.ov.on') || (document.querySelector('#m-more.on')) || document.querySelector('#app-cl .main');
  const scrolls = e => { for (let q = e.parentElement; q && q !== document.body; q = q.parentElement) { if (/auto|scroll|hidden|clip/.test(getComputedStyle(q).overflowX) && q.getBoundingClientRect().right <= W + 1) return true; } return false; };
  root.querySelectorAll('*').forEach(e => {
    const r = e.getBoundingClientRect(); if (!r.width || !r.height) return; const s = getComputedStyle(e); if (s.visibility === 'hidden') return;
    const nm = String(e.className.baseVal !== undefined ? e.tagName : e.className || e.tagName).slice(0, 30);
    if (r.right > W + 1 && !scrolls(e)) out.push(nm + ':' + Math.round(r.right));
    if ([...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && +s.fontSize.replace('px', '') < 12 && +s.fontSize.replace('px', '') > 0) tiny.push(nm + ':' + s.fontSize);
    if (/^(BUTTON|TEXTAREA)$/.test(e.tagName) && r.height < 43.5) low.push(nm + ':' + Math.round(r.height));
  });
  return { out: out.slice(0, 5), tiny: [...new Set(tiny)].slice(0, 5), low: [...new Set(low)].slice(0, 5) };
};

(async () => {
  const b = await chromium.launch();
  const gen = await b.newPage();
  await gen.setContent('<style>@page{size:1600px 900px;margin:0}body{margin:0}div{height:900px;font:120px sans-serif;page-break-after:always}</style><div>1</div><div>2</div><div>3</div>');
  const PDF = (await gen.pdf({ width: '1600px', height: '900px' })).toString('base64');
  await gen.setContent('<style>@page{size:A4;margin:20mm}p{font:11pt serif}section{page-break-after:always}section:last-child{page-break-after:auto}</style>' + Array.from({ length: 12 }, (_, i) => '<section><h3>Договор, лист ' + (i + 1) + '</h3>' + '<p>Исполнитель DeTroyd Smart обязуется оказать услуги, а Заказчик DTR SYSTEM — принять их и оплатить в срок, указанный в приложении к договору.</p>'.repeat(9) + '</section>').join(''));
  const DOC = (await gen.pdf({ format: 'A4' })).toString('base64'); await gen.close();
  const page = await b.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.fulfill({ status: 200, contentType: 'text/html', body: '<body>SHEET</body>' }));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(SETUP, { FAKE_SRC, b64: PDF });
  const wait = ms => page.waitForTimeout(ms), text = s => page.evaluate(s => (document.querySelector(s) || {}).innerText || '', s);
  const look = async n => { const L = await page.evaluate(LOOK); ok(n + ': ничего не вылезает за край', !L.out.length, L.out); ok(n + ': текст не мельче 12px', !L.tiny.length, L.tiny); ok(n + ': кнопки не ниже 44px', !L.low.length, L.low); };
  const shot = n => process.env.SHOT ? page.screenshot({ path: process.env.SHOT + '/' + n + '.png' }) : null;
  await wait(500);

  console.log('[A] панель и «Ещё»');
  const tabs = await page.evaluate(() => [...document.querySelectorAll('#m-tabbar .m-tab')].map(t => t.innerText.trim()));
  ok('в панели пять кнопок: Обзор, Этапы, План, Отчёты, Ещё', tabs.join() === 'Обзор,Этапы,План,Отчёты,Ещё', tabs);
  await page.tap('.m-tab-more'); await wait(300);
  const more = await page.evaluate(() => [...document.querySelectorAll('#m-more .clm-tile')].map(t => t.getAttribute('data-m')));
  ok('в «Ещё» — все разделы, кроме скрытых агентством документов', more.join() === 'overview,stages,passport,board,content,reports,updates', more);
  ok('в «Ещё» — имя, прогресс «2 из 6 этапов», выход', /Нур-Ислам/.test(await text('#m-more')) && /33%[\s\S]*2 из 6 этапов/.test(await text('#m-more')) && /Выйти/.test(await text('#m-more')));
  ok('подсвечена одна вкладка — «Ещё»', await page.evaluate(() => [...document.querySelectorAll('.m-tab.on')].map(x => x.innerText.trim()).join()) === 'Ещё');
  await look('«Ещё»');
  ok('раздел с событиями называется «Активность», прежнего имени у клиента нет', await page.evaluate(() => document.querySelector('.clm-tile[data-m="updates"]').textContent.trim().startsWith('Активность') && !/Обновлени/.test([...document.querySelectorAll('#app-cl .nav-i,.clm-tile')].map(e => e.textContent).join(' '))));
  await page.tap('.clm-tile[data-m="updates"]'); await wait(300);
  ok('плитка открывает раздел и закрывает лист', /Команда начала работу/.test(await text('#content-cl')) && !(await page.evaluate(() => document.querySelector('#m-more').classList.contains('on'))));
  await page.tap('.clm-back'); await wait(200);
  ok('«Назад» возвращает в «Ещё»', await page.evaluate(() => document.querySelector('#m-more').classList.contains('on')));
  await page.evaluate(() => { CLP.cl_hidden = []; clNav('overview'); }); await wait(300);
  await page.tap('.m-tab-more'); await wait(200);
  ok('агентство открыло документы — плитка появилась', await page.evaluate(() => !!document.querySelector('.clm-tile[data-m="documents"]')));
  await page.evaluate(() => { CLP.cl_hidden = ['reports']; clNav('overview'); }); await wait(300);
  ok('скрыли отчёты — их нет в панели', await page.evaluate(() => !document.querySelector('.m-tab[data-m="reports"]') && !!document.querySelector('.m-tab-more')));
  await page.evaluate(() => { CLP.cl_hidden = []; mMoreToggle(false); clNav('overview'); }); await wait(1600);

  console.log('\n[B] обзор и согласование');
  ok('цифры те же, что на компьютере: 33%, 2 из 6 этапов, 14 из 28 задач', /↑ 12%[\s\S]*33%[\s\S]*2 из 6 этапов[\s\S]*14 из 28 задач/.test(await text('#content-cl')), (await text('#content-cl')).slice(0, 300));
  ok('название проекта экранировано', await page.evaluate(() => document.querySelector('#clm-id b').textContent === 'DTR SYSTEM <i>' && !document.querySelector('#clm-id b i')));
  await look('обзор'); await shot('home');
  await page.tap('.clap-fix'); await page.tap('.clap-send'); await wait(100);
  ok('пустые правки не уходят', await page.evaluate(() => __W.length === 0));
  await page.fill('.clap-cm textarea', 'Короче начало');
  await page.evaluate(() => { window._rtSubscribedAt = 0; window.__loads = 0; window.tLoadClient = async () => { __loads++; }; onClLive(); }); await wait(700);
  ok('пришли новые данные, пока клиент печатает, — текст на месте', await page.evaluate(() => (document.querySelector('.clap-cm textarea') || {}).value) === 'Короче начало');
  await page.evaluate(() => { document.activeElement.blur(); clearTimeout(window.__t); onClLive(); }); await wait(700);
  ok('клавиатуру убрал, правки не отправил — текст всё равно на месте', await page.evaluate(() => (document.querySelector('.clap-cm textarea') || {}).value) === 'Короче начало');
  await page.tap('.clap-send'); await wait(200);
  ok('правки ушли в базу с комментарием', await page.evaluate(() => JSON.stringify(__W[0])) === '["task_approvals",{"status":"changes","comment":"Короче начало"}]', await page.evaluate(() => __W));
  await wait(3200); ok('дописал — данные перечитаны', await page.evaluate(() => __loads >= 1), await page.evaluate(() => __loads));

  console.log('\n[C] этапы, часы');
  await page.tap('.m-tab[data-m="stages"]'); await wait(200);
  ok('шесть этапов, один в работе', await page.evaluate(() => document.querySelectorAll('.cls-row').length === 6 && document.querySelectorAll('.cls-row.active').length === 1)); await look('этапы');
  await page.evaluate(() => clClockModal()); await wait(600); await look('часы'); await shot('clock'); await page.evaluate(() => pd2Close());

  console.log('\n[D] контент-план');
  await page.tap('.m-tab[data-m="content"]'); await wait(700);
  const C = await page.evaluate(() => ({ t: document.querySelector('#content-cl').innerText, rows: document.querySelectorAll('.clcp-grid .cp-row').length, lbl: getComputedStyle(document.querySelector('.clcp-grid .cp-cell'), '::before').content,
    empty: [...document.querySelectorAll('.cp-row .cp-cell[data-l="Локация"]')].filter(e => e.getBoundingClientRect().height).length }));
  ok('раздел открывается, а не отсылает к компьютеру', C.rows === 2 && !/веб-версии|компьютер/i.test(C.t), C);
  ok('значения подписаны названием колонки', C.lbl === '"Дата публикации"', C.lbl);
  ok('пустые колонки места не занимают', C.empty === 0, C.empty);
  await look('контент-план'); await shot('plan');
  await page.evaluate(() => { __W.length = 0; });
  await page.tap('.cp-row:nth-child(3) .clcp-opt.ch'); await wait(400);
  ok('уведомление не закрывает кнопки решения', await page.evaluate(() => { const t = document.querySelector('.toast').getBoundingClientRect(); return document.querySelector('.toast').classList.contains('on') && t.bottom < 120; }));
  await page.fill('.cp-row:nth-child(3) .clcp-cm2', 'Другая обложка'); await page.evaluate(() => document.activeElement.blur()); await wait(150);
  ok('«Правки» с комментарием сохранены по строке', await page.evaluate(() => { const w = __W[__W.length - 1]; return w && w[0] === 'content_approvals' && w[1].row_id === 'r2' && w[1].status === 'changes' && w[1].comment === 'Другая обложка'; }), await page.evaluate(() => __W));
  ok('разметка из таблицы не выполняется', await page.evaluate(() => !window.__xss));
  /* База отвечает медленно, а клиент решает, пока ответ едет. */
  await page.evaluate(() => { const f = window.SB.from; window.SB.from = t => { const q = f(t); if (t === 'content_approvals') { const old = JSON.parse(JSON.stringify(__T.content_approvals)); q.range = () => new Promise(x => setTimeout(() => x({ data: old, error: null }), 900)); } return q; };
    renderClContent(true); setTimeout(() => clCpSet('r2', 'approved'), 300); setTimeout(() => { window.SB.from = f; }, 1000); }); await wait(1800);
  ok('решение, принятое во время обновления, не откатывается', await page.evaluate(() => !!document.querySelector('.cp-row:nth-child(3) .clcp-opt.ok.on')));
  await page.evaluate(() => { __T.content_approvals = [{ sheet_id: 's1', row_id: 'r1', status: 'changes', comment: 'с компьютера' }, { sheet_id: 's1', row_id: 'r2', status: 'approved', comment: '' }]; onClPlan({ new: { sheet_id: 's1', row_id: 'r1', status: 'changes', comment: 'с компьютера', decided_by: 'c1' } }); }); await wait(1500);
  ok('своё решение с другого устройства появляется здесь', await page.evaluate(() => (document.querySelector('.cp-row:nth-child(2) .clcp-cm2') || {}).value) === 'с компьютера');
  ok('номер строки из таблицы не выходит за onclick', await page.evaluate(() => { const d = document.createElement('div'); d.innerHTML = clCpSeg("x');window.__xss=2;//\" onfocus=\"window.__xss=3", {}); return d.querySelectorAll('button').length === 2 && !d.querySelector('[onfocus]'); }));
  await page.evaluate(() => { __T.content_shares[0].data.gs = { id: '1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', gid: '0', book: 'План' }; __T.content_shares[0].shared_at = new Date().toISOString(); onClPlan({ new: {} }); }); await wait(1500);
  const G = await page.evaluate(() => { const f = document.querySelector('.clcp-gscard iframe'), r = f && f.getBoundingClientRect(), a = document.querySelector('.clcp-gsappr').getBoundingClientRect(), t = document.querySelector('#m-tabbar').getBoundingClientRect(); return { src: f && f.src, h: r && r.height, above: a.bottom <= t.top }; });
  ok('агентство прислало таблицу — она появилась сама', /docs\.google\.com/.test(G.src || ''), G);
  ok('таблице отдано больше половины экрана, решение — над нижней панелью', G.h > 422 && G.above, G); await look('таблица Google'); await shot('gs');

  console.log('\n[E] отчёты');
  await page.tap('.m-tab[data-m="reports"]'); await wait(300); await look('отчёты'); await shot('reports');
  const words = () => page.evaluate(() => ((document.querySelector('.ov.on') || document.querySelector('#content-cl')).innerText.match(/SMM|СММ|PERF\w*|Перформанс/gi) || []));
  ok('отчёт — просто отчёт: ни SMM, ни Performance в списке', (await words()).length === 0, await words());
  ok('оба отчёта в одном списке, без переключателя', await page.evaluate(() => document.querySelectorAll('#content-cl .crep-r').length === 2 && !document.querySelector('#content-cl .prs-smmsw')), await page.evaluate(() => document.querySelector('#content-cl').innerText));
  await page.evaluate(() => clNav('overview')); await wait(200);
  ok('на главной тоже просто отчёты', (await words()).length === 0, await words());
  /* Пять отчётов платформы и три PDF: на сводке три и один. */
  const Bl = await page.evaluate(() => { const rep = CLP.reports, pr = CLP.presentations;
    CLP.reports = rep.concat([1, 2, 3].map(i => Object.assign({}, rep[0], { id: 'x' + i, title: 'SMM · копия ' + i }))); CLP.reports[4].title = 'SMM · копия';
    CLP.presentations = pr.concat([1, 2, 3].map(i => ({ id: 'z' + i, section: 'smm', title: i === 1 ? 'Отчёт <b>для</b> руководства' : 'Файл ' + i, period: '2026-11-01', storage_path: 'AG/p1/smm/' + i + '.pdf', created_at: new Date(Date.now() - i * 1e6).toISOString() })));
    CLP.views.smm = 'both'; clNav('overview'); const c = document.querySelector('.cl-repcard'), rows = [...c.querySelectorAll('.cl-rep-row')].filter(e => e.offsetHeight), box = rows.map(e => e.getBoundingClientRect());
    return { подписи: rows.map(e => e.querySelector('.rsrc').innerText.trim()).join(' '), лишнее: [...c.querySelector('.cl-rep-list').children].filter(e => !e.classList.contains('cl-rep-row')).length,
      зазор: Math.min(...box.slice(1).map((b, i) => b.top - box[i].bottom)), фон: rows.map(e => getComputedStyle(e).backgroundColor).every(x => x !== 'rgba(0, 0, 0, 0)'), подложка: getComputedStyle(c).backgroundColor, жирный: !!c.querySelector('.rt b'), _b: [rep.length, pr.length] }; });
  ok('источник подписан на самой карточке: «Платформа» или «PDF», заголовков между карточками нет', Bl.подписи === 'Платформа Платформа Платформа PDF' && Bl.лишнее === 0, Bl);
  ok('каждый отчёт — отдельная карточка с промежутком, общей подложки нет', Bl.зазор >= 10 && Bl.фон && Bl.подложка === 'rgba(0, 0, 0, 0)', Bl);
  ok('название файла выводится текстом', !Bl.жирный, Bl); await look('обзор, отчёты');
  await page.evaluate(() => document.querySelector('.cl-repcard').scrollIntoView({ block: 'start' })); await wait(400); await shot('blocks'); await page.evaluate(() => document.querySelector('.cl-rep-list').lastElementChild.scrollIntoView({ block: 'center' })); await wait(300); await shot('blocks2');
  await page.setViewportSize({ width: 1280, height: 900 }); await wait(500); await page.evaluate(() => document.querySelector('.cl-repcard').scrollIntoView({ block: 'center' })); await wait(300);
  ok('на компьютере те же карточки, видны все 8 (3 PDF и 5 отчётов), последняя долистывается внутри блока, ничего не вылезает', await page.evaluate(() => { const c = document.querySelector('.cl-repcard'), b = c.querySelector('.card-body'); b.scrollTop = 1e5; return [...c.querySelectorAll('.rsrc')].filter(e => e.offsetHeight).length === 8 && b.scrollWidth <= b.clientWidth && [...c.querySelectorAll('.cl-rep-row')].pop().getBoundingClientRect().bottom <= b.getBoundingClientRect().bottom; })); await shot('blocks-pc');
  await page.setViewportSize({ width: 390, height: 844 }); await wait(400);
  await page.evaluate(() => { document.querySelector('.cl-rep-row').scrollIntoView({ block: 'start' }); document.querySelector('.cl-rep-row').click(); }); await wait(200);
  ok('с карточки отчёта раздел открывается с начала', await page.evaluate(() => { const b = document.querySelector('.prs-smmsw button.on'), y = document.getElementById('content-cl').scrollTop; return b.dataset.k === 'report' && y === 0; }), await page.evaluate(() => document.getElementById('content-cl').scrollTop));
  await page.evaluate(() => { clNav('overview'); document.querySelector('.cl-rep-list').lastElementChild.click(); }); await wait(200);
  ok('с карточки PDF попадаем на PDF, а не на отчёты платформы', await page.evaluate(() => (document.querySelector('.prs-smmsw button.on') || {}).dataset?.k === 'pdf' && !!document.querySelector('.prs-crep')));
  await page.evaluate(n => { CLP.reports = CLP.reports.slice(0, n[0]); CLP.presentations = CLP.presentations.slice(0, n[1]); delete CLP.views.smm; clNav('overview'); }, Bl._b); await wait(150);
  ok('PDF нет — остались два отчёта платформы', await page.evaluate(() => [...document.querySelectorAll('.cl-rep-row .rsrc')].map(e => e.innerText.trim()).join() === 'Платформа,Платформа'));
  await page.evaluate(() => clNav('reports')); await wait(200);
  /* в отчёте нет рубрик — пустой части клиенту не показываем */
  ok('рубрик в отчёте нет — частей четыре, и среди них нет пустой', await page.evaluate(async () => { clOpenReport('m1'); await new Promise(r => setTimeout(r, 300)); const n = document.querySelectorAll('.clm-parts button').length, E = [...document.querySelectorAll('#ov-smm .smm-rsec')], bad = E.filter(e => !e.classList.contains('smr-none') && !e.innerText.trim() && !e.hidden).length, hint = /во вкладке «Данные»/.test(document.querySelector('#ov-smm').textContent); smmClose(); return n === 4 && !bad && !hint; }));
  await page.evaluate(() => { window.__rub0 = CLP.reports[0].payload.rubrics; CLP.reports[0].payload.rubrics = [{ name: 'Польза', reach: 62000, views: 98000, er: 4.9, posts: 1 }, { name: 'Команда', reach: 21000, views: 34000, er: 4.1, posts: 1 }]; });
  await page.evaluate(() => { [...document.querySelectorAll('.crep')].find(c => /Отчёт · ноябрь/.test(c.innerText)).querySelector('.crep-open').click(); }); await wait(700);
  const parts = await page.evaluate(() => ({ n: document.querySelectorAll('.clm-parts button').length, vis: [...document.querySelectorAll('#ov-smm .smm-rsec')].filter(s => !s.hidden).length }));
  ok('в открытом отчёте подпись «SMM» не показывается', await page.evaluate(() => !document.querySelector('#ov-smm .smm-badge') && !/SMM/.test(document.querySelector('#ov-smm .smm-top').textContent)));
  ok('отчёт открывается целиком: пять частей, на экране одна', parts.n === 5 && parts.vis === 1, parts);
  for (let i = 1; i <= 5; i++) { await page.tap('.clm-parts button:nth-child(' + i + ')'); await wait(1300); await shot('smm' + i); const L = await page.evaluate(LOOK); ok('часть ' + i + ': влезает и читается', !L.out.length && !L.tiny.length && !L.low.length, L); }
  const cn = await page.evaluate(() => { const c = [...document.querySelectorAll('.smm-cn')]; const s = c.filter(x => x.classList.contains('shut')).length; c[2].click(); return { n: c.length, s, open: !c[2].classList.contains('shut') }; });
  ok('первые два вывода раскрыты, остальные — по нажатию', cn.n > 2 && cn.s === cn.n - 2 && cn.open, cn);
  await page.setViewportSize({ width: 844, height: 390 }); await wait(400);
  ok('телефон повернули — отчёт показан целиком, без номеров частей', await page.evaluate(() => !document.querySelector('.clm-parts') && [...document.querySelectorAll('#ov-smm .smm-rsec')].every(x => !x.hidden)));
  await page.setViewportSize({ width: 390, height: 844 }); await wait(400);
  ok('повернули обратно — снова по частям', await page.evaluate(() => document.querySelectorAll('.clm-parts').length === 1 && [...document.querySelectorAll('#ov-smm .smm-rsec')].filter(x => !x.hidden).length === 1));
  await page.evaluate(() => smmClose()); await wait(200);
  await page.evaluate(() => { const p = CLP.reports[0].payload; window.__rub = p.rubrics; p.rubrics = [{ name: 'Польза', reach: 1000, views: 2000, er: 4, posts: '<img src=x onerror=window.__xss=5>' }]; clOpenReport('m1'); clmReportTo(4); }); await wait(500);
  ok('разметка в числе постов рубрики не выполняется', await page.evaluate(() => { const r = !window.__xss && !document.querySelector('#smm-rub-grid-sec img') && document.querySelectorAll('.smm-rc3').length === 1; CLP.reports[0].payload.rubrics = window.__rub; smmClose(); return r; }), await text('#smm-rub-grid-sec').catch(() => ''));
  await page.evaluate(() => { CLP.reports[1].payload.baza = '<img src=x onerror=window.__xss=4>'; clOpenReport('f1'); }); await wait(400);
  ok('разметка в цифрах отчёта не выполняется', await page.evaluate(() => !window.__xss && !document.querySelector('#ov-pd2 .rv-grid img')));
  ok('отчёт с выручкой открывается', /412 млн сум/.test(await text('#ov-pd2')) && !/performance/i.test(await text('#ov-pd2')), await text('#ov-pd2')); await look('отчёт с выручкой'); await shot('perf');
  ok('кнопки без файла за ней нет', await page.evaluate(() => ![...document.querySelectorAll('#ov-pd2 button')].some(x => /PDF/.test(x.innerText) && x.offsetHeight))); await page.evaluate(() => pd2Close());

  console.log('\n[F] документы, стратегия, паспорт');
  await page.evaluate(() => clNav('documents')); await wait(200); ok('договор виден', /Договор/.test(await text('#content-cl'))); await look('документы');
  /* Договор на 12 листов А4: 595×842 пункта. Окно 390 пикселей, экран одинарной плотности. */
  await page.evaluate(b64 => { window.__gi = []; window._giFetch = async (fn, q, body) => { __gi.push([fn, (q || {}).action, body.doc_id || body.file_id]);
    window.__pdf = b64; return fn === 'doc-file' ? { status: 200, data: { ok: true, url: 'data:application/pdf;base64,' + b64, mime: 'application/pdf' } } : { status: 200, data: { ok: true, pdf: b64 } }; }; }, DOC);
  const paper = async () => { await page.waitForFunction(() => document.querySelector('#cdoc-view .clpg-p canvas'), null, { timeout: 15000 }).catch(() => { }); await wait(500);
    return page.evaluate(() => { const v = document.getElementById('cdoc-view'), c = v.querySelector('.clpg-p canvas'), m = v.closest('.modal').getBoundingClientRect();
      const ink = c ? [...c.getContext('2d').getImageData(0, 0, c.width, c.height).data].filter((x, i) => i % 4 === 0 && x < 200).length : 0;      // «текст есть», а не «текст чёрный»: в Ubuntu 26.04 тот же шрифт тоньше и серее, пустой лист даёт ноль
      return { листов: v.querySelectorAll('.clpg-p').length, холстов: v.querySelectorAll('canvas').length, ширина: c && Math.round(c.getBoundingClientRect().width), доля: c && +(c.getBoundingClientRect().height / c.getBoundingClientRect().width).toFixed(2), чернила: ink > 200, счёт: (document.querySelector('.clpg-n') || {}).textContent, верх: m.top >= 0, низ: m.bottom <= innerHeight, кнопка: /Открыть документ|Открыть сценарий/.test(v.innerText) }; }); };
  await page.tap('#content-cl .cdoc'); const K = await paper();
  ok('договор читается прямо в окне: 12 листов, текст нарисован', K.листов === 12 && K.чернила && !K.кнопка, K);
  ok('лист во всю ширину и в своих пропорциях', K.ширина > 330 && K.доля >= 1.41 && K.доля <= 1.42, K);
  ok('в памяти только листы рядом с экраном', K.холстов >= 1 && K.холстов <= 4, K);
  ok('окно договора целиком на экране', K.верх && K.низ, K); await look('договор'); await shot('contract');
  await page.evaluate(() => { const v = document.getElementById('cdoc-view'); v.scrollTop = v.scrollHeight; }); await wait(700);
  const K2 = await page.evaluate(() => ({ счёт: document.querySelector('.clpg-n').textContent, последний: !!document.querySelector('.clpg-p:last-child canvas'), первый: !!document.querySelector('.clpg-p canvas') && !!document.querySelector('.clpg-p:first-child canvas') }));
  ok('долистали до конца — «12 из 12», последний лист нарисован, первый отпущен', K2.счёт === '12 из 12' && K2.последний && !K2.первый, K2);
  const wide = () => page.evaluate(() => { const v = document.getElementById('cdoc-view'), c = v.querySelector('.clpg-p:last-child canvas'); return { w: Math.round(v.querySelector('.clpg').offsetWidth), cv: c && c.width, vis: v.clientWidth, n: document.querySelector('.clpg-n').textContent }; });
  const w1 = await wide(); await page.tap('.clpg-z'); await wait(900); const w2 = await wide();
  ok('«Крупнее» — лист в 1,6 раза шире, перерисован чётко, страница та же', Math.abs(w2.w - w1.w * 1.6) <= 1 && Math.abs(w2.cv - w1.cv * 1.6) <= 1 && w2.n === '12 из 12', { w1, w2 }); await shot('contract-big');
  await page.tap('.clpg-z'); await wait(300);
  ok('«Скачать» отдаёт сам файл', await page.evaluate(() => { let n = ''; const f = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { n = this.download; }; document.querySelector('#cdoc-act .cdoc-dl').click(); HTMLAnchorElement.prototype.click = f; return n; }) === 'Договор.pdf');
  ok('закрыли — память освобождена', await page.evaluate(() => { const c = CLPG.cur.pages.map(p => p.cv).filter(Boolean); pd2Close(); return CLPG.cur === null && c.length > 0 && c.every(x => x.width === 0); }));
  await page.evaluate(() => { CLP.documents.push({ id: 'd2', kind: 'upload', title: 'Счёт', mime: 'application/pdf', created_at: new Date().toISOString() }); clDocOpen('d2'); });
  const U = await paper(); ok('загруженный PDF открывается так же', U.листов === 12 && U.чернила && (await page.evaluate(() => __gi[__gi.length - 1][0])) === 'doc-file', U);
  await page.addScriptTag({ path: require.resolve('mammoth/mammoth.browser.min.js') });
  await page.evaluate(b64 => { window.__pdf = b64; CLP.documents.push({ id: 'd3', kind: 'upload', title: 'Договор Word', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', created_at: new Date().toISOString() });
    const f = window._giFetch; window._giFetch = async (n, q, b) => b.doc_id === 'd3' ? { status: 200, data: { ok: true, url: 'data:,x', mime: CLP.documents.find(d => d.id === 'd3').mime } } : f(n, q, b); clDocOpen('d3'); }, fs.readFileSync(path.join(__dirname, 'fixtures', 'doc_sample.docx')).toString('base64')); await wait(1500);
  const Wd = await page.evaluate(() => { const f = document.querySelector('#cdoc-view iframe.cdoc-read'), r = f && f.getBoundingClientRect(); return { есть: !!f, w: r && Math.round(r.width), h: r && Math.round(r.height), низ: r && r.bottom <= innerHeight, текст: f && f.srcdoc.replace(/<style[\s\S]*?<\/style>|<[^>]+>/g, ' ').trim().length }; });
  ok('договор в Word читается в окне во всю ширину', Wd.есть && Wd.w > 330 && Wd.h > 400 && Wd.низ && Wd.текст > 50, Wd); await shot('word');
  await page.evaluate(() => clCpDoc('f1')); const Sc = await paper(); ok('сценарий из контент-плана открывается так же', Sc.листов === 12 && Sc.чернила, Sc);
  await page.evaluate(() => { clDocOpen('d1'); pd2Close(); clDocOpen('d2'); }); const Q = await paper(); ok('быстро открыли другой документ — листы одного, без наложения', Q.листов === 12 && await page.evaluate(() => document.querySelectorAll('.clpg').length === 1 && document.querySelectorAll('.clpg-bar').length === 1), Q);
  /* Ответы приходят поздно: сценарий и тот же договор второй раз. */
  const slow = (ms) => page.evaluate(ms => { pd2Close(); CLDOC.cache = {}; CLCPDOC.cache = {}; const f = window.__gf = window.__gf || window._giFetch; window._giFetch = async (n, q, b) => { const r = await f(n, q, b); await new Promise(x => setTimeout(x, b.file_id ? ms[1] : ms[0])); return r; }; }, ms);
  const win = () => page.evaluate(() => ({ имя: document.querySelector('.cdocv-t .n').textContent, качает: document.querySelector('#cdoc-act .cdoc-dl').getAttribute('onclick'), панелей: document.querySelectorAll('.clpg-bar').length, листов: document.querySelectorAll('.clpg-p').length }));
  await slow([100, 1200]); await page.evaluate(() => { clCpDoc('f1'); setTimeout(() => { pd2Close(); clDocOpen('d1'); }, 100); }); await wait(2600);
  const L1 = await win(); ok('поздний сценарий не рисуется в окне договора', L1.имя === 'Договор' && /^clDocSave/.test(L1.качает) && L1.панелей === 1 && L1.листов === 12, L1);
  await slow([700, 0]); await page.evaluate(() => { clDocOpen('d1'); setTimeout(() => { pd2Close(); clDocOpen('d1'); }, 300); }); await wait(2600);
  const L2 = await win(); ok('договор открыли дважды подряд — одна панель и одни листы', L2.панелей === 1 && L2.листов === 12, L2);
  await slow([600, 600]); ok('вышли, пока файл шёл, — следующему вошедшему он не достанется', await page.evaluate(async () => { clDocOpen('d1'); clCpDoc('f1'); await new Promise(x => setTimeout(x, 100)); _clDocRelease(); await new Promise(x => setTimeout(x, 1200)); return Object.keys(CLDOC.cache).length + Object.keys(CLCPDOC.cache).length; }) === 0);
  await page.evaluate(() => { pd2Close(); window._giFetch = __gf; });
  /* Поворот и планшет. Девятый лист остаётся девятым, низ окна — на экране. */
  await page.evaluate(() => clDocOpen('d1')); await paper();
  await page.evaluate(() => { const v = document.getElementById('cdoc-view'), p = v.querySelectorAll('.clpg-p')[8]; v.scrollTop += p.getBoundingClientRect().top - v.getBoundingClientRect().top; }); await wait(500);
  const where = () => page.evaluate(() => { const v = document.getElementById('cdoc-view').getBoundingClientRect(), y = v.top + v.height / 2; const i = [...document.querySelectorAll('.clpg-p')].findIndex(p => { const r = p.getBoundingClientRect(); return r.top <= y && r.bottom >= y; }); const b = document.querySelector('.clpg-z').getBoundingClientRect(), m = document.querySelector('.cdocv').getBoundingClientRect(), o = document.getElementById('ov-pd2'); return { лист: i + 1, счёт: document.querySelector('.clpg-n').textContent, видно: b.bottom <= innerHeight && m.bottom <= innerHeight && m.top >= 0, лишняя: o.scrollHeight - o.clientHeight, холстов: document.querySelectorAll('.clpg canvas').length, подЛист: Math.round(v.height) }; });
  const good = w => w.лист === 9 && w.счёт === '9 из 12' && w.видно && w.лишняя <= 0 && w.холстов >= 1 && w.холстов <= 5;
  for (const [n, w, h] of [['телефон повёрнут', 844, 390], ['снова прямо', 390, 844], ['планшет', 820, 1180], ['планшет боком', 1180, 820]]) { await page.setViewportSize({ width: w, height: h }); await wait(1200); const W = await where(); ok(n + ': тот же лист, кнопка и низ окна на экране', good(W), W); if (w === 820) await shot('tablet'); if (h === 390) await shot('land'); }
  await page.setViewportSize({ width: 390, height: 844 }); await wait(500); await page.evaluate(() => pd2Close());
  /* Кабинет агентства открывает свой файл тем же окном. */
  await page.evaluate(b64 => { const a = Uint8Array.from(atob(b64), c => c.charCodeAt(0)); clDocOpen('a1', { doc: { id: 'a1', kind: 'upload', title: 'Договор агентства', mime: 'application/pdf', created_at: new Date().toISOString() }, fetch: async () => { const blob = new Blob([a], { type: 'application/pdf' }); return { url: URL.createObjectURL(blob), mime: 'application/pdf', blob, name: 'Договор агентства.pdf' }; } }); }, DOC);
  const Ag = await paper(); ok('у агентства на телефоне файл открывается так же', Ag.листов === 12 && Ag.чернила && Ag.низ, Ag);
  /* Файл сам пишет, сколько в нём листов. Здесь написано 3 000 000. */
  const BOMB = Buffer.from(['%PDF-1.4', '1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj', '2 0 obj<</Type/Pages/Count 3000000/Kids[3 0 R 4 0 R 5 0 R]>>endobj', '3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]>>endobj', '4 0 obj<</Type/Pages/Parent 2 0 R/Count 2999998/Kids[]>>endobj', '5 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]>>endobj', 'trailer<</Root 1 0 R/Size 6>>', '%%EOF'].join('\n')).toString('base64');
  await page.evaluate(b64 => { pd2Close(); CLDOC.cache = {}; window._giFetch = async () => ({ status: 200, data: { ok: true, pdf: b64 } }); clDocOpen('d1'); }, BOMB); await wait(2500);
  const Bm = await page.evaluate(() => ({ n: document.querySelectorAll('.clpg-p').length, t: document.getElementById('cdoc-view').innerText.slice(-120) }));
  ok('файл с выдуманными миллионами листов не вешает кабинет', Bm.n <= 300 && /Показаны первые 300|Не получилось показать/.test(Bm.t), Bm);
  await page.evaluate(() => { pd2Close(); CLDOC.cache = {}; window._giFetch = async () => ({ status: 200, data: { ok: true, pdf: btoa('не PDF'.replace(/[^ -~]/g, 'x')) } }); clDocOpen('d1'); }); await wait(1500);
  ok('битый файл — честные слова и кнопка «Открыть документ»', /Не получилось показать документ здесь/.test(await text('#cdoc-view')) && /Открыть документ/.test(await text('#cdoc-view')), await text('#cdoc-view')); await look('битый PDF');
  await page.evaluate(b64 => { pd2Close(); window.__pdf = b64; }, PDF);
  await page.evaluate(() => clNav('board'));
  await page.waitForFunction(() => document.querySelector('#content-cl .prs-deck .prs-cv'), null, { timeout: 15000 }).catch(() => { }); await wait(400);
  const D = await page.evaluate(() => { const c = document.querySelector('.prs-cv').getBoundingClientRect(), bar = document.querySelector('.prs-dbar').getBoundingClientRect(), t = document.querySelector('#m-tabbar').getBoundingClientRect(); return { w: c.width, bar: bar.bottom <= t.top, }; });
  ok('слайд — во всю ширину экрана, кнопки над панелью', D.w > 330 && D.bar, D); await look('презентация'); await shot('deck');
  await page.tap('.prs-tg'); await wait(500);
  ok('миниатюры открываются лентой под слайдом', await page.evaluate(() => { const t = document.querySelector('.prs-thumbs').getBoundingClientRect(), s = document.querySelector('.prs-stage').getBoundingClientRect(); return document.querySelectorAll('.prs-th').length === 3 && t.top >= s.bottom - 1 && t.height > 50; })); await shot('thumbs');
  await page.evaluate(() => PRS_VIEW.deck.go(3)); await wait(300);
  await page.evaluate(() => { window.tLoadClient = async () => { CLP.presentations.push({ id: 'q1', section: 'smm', title: 'Отчёт', period: '2026-11-01', storage_path: 'AG/p1/smm/2.pdf', created_at: new Date().toISOString() }); }; window._rtSubscribedAt = 0; onClLive(); }); await wait(900);
  ok('пришёл PDF другого раздела — открытая страница стратегии не сбросилась', await page.evaluate(() => PRS_VIEW.deck && PRS_VIEW.deck.el.dataset.page) === '3');
  await page.evaluate(() => { window.tLoadClient = async () => { CLP.presentations.push({ id: 's2', section: 'strategy', title: 'Стратегия, весна', period: '2027-03-01', storage_path: 'AG/p1/strategy/3.pdf', created_at: new Date().toISOString() }); }; onClLive(); }); await wait(1500);
  ok('новая стратегия появилась в списке файлов', await page.evaluate(() => /весна/.test((document.querySelector('.prs-dsel') || {}).innerText || '')));
  await page.evaluate(() => { window.tLoadClient = async () => { CLP.documents.push({ id: 'd2', kind: 'act', number: '3', title: 'Акт за ноябрь', created_at: new Date().toISOString() }); }; clNav('documents'); onClLive(); }); await wait(900);
  ok('новый документ появился без перезагрузки', /Акт за ноябрь/.test(await text('#content-cl')));

  await page.evaluate(() => { window.__n = 0; const o = renderClDocs; window.renderClDocs = function () { __n++; return o.apply(this, arguments); }; window.tLoadClient = async () => { }; onClLive(); }); await wait(700);
  ok('ничего не изменилось — экран не перерисовывается', await page.evaluate(() => __n === 0));
  await page.setViewportSize({ width: 390, height: 520 }); await page.evaluate(() => mMoreToggle(true)); await wait(300);
  const sheet = await page.evaluate(() => { const m = document.querySelector('#m-more'), t = document.querySelector('.m-more-panel'); m.scrollTop = 200; const ev = (n, y) => t.dispatchEvent(new TouchEvent(n, { bubbles: true, touches: n === 'touchend' ? [] : [new Touch({ identifier: 1, target: t, clientY: y })] })); ev('touchstart', 100); ev('touchmove', 300); ev('touchend', 300); return { on: m.classList.contains('on'), top: m.scrollTop }; });
  ok('«Ещё» прокрутили вниз и обратно — лист не закрылся', sheet.on && sheet.top > 0, sheet);
  await page.evaluate(() => mMoreToggle(false)); await page.setViewportSize({ width: 390, height: 844 });

  console.log('\n[G] светлая тема, узкий экран, компьютер');
  await page.evaluate(() => { thSet('light'); clNav('overview'); }); await wait(400); await shot('light');
  const cr = await page.evaluate(() => { const c = document.createElement('canvas').getContext('2d'); const L = v => { c.fillStyle = v; c.fillRect(0, 0, 1, 1); const [r, g, b] = [...c.getImageData(0, 0, 1, 1).data].map(x => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
    const s = getComputedStyle(document.body), a = L(s.getPropertyValue('--bg').trim()), f = L(s.getPropertyValue('--txt-3').trim()); return (Math.max(a, f) + .05) / (Math.min(a, f) + .05); });
  ok('в светлой теме второстепенный текст контрастный (≥ 4,5)', cr >= 4.5, cr);
  await page.setViewportSize({ width: 320, height: 640 }); await wait(400); await look('экран 320px');
  await page.setViewportSize({ width: 1440, height: 900 }); await page.evaluate(() => window.dispatchEvent(new Event('resize'))); await wait(500);
  const PC = await page.evaluate(() => ({ cl: document.body.classList.contains('m-cl'), bar: getComputedStyle(document.querySelector('#m-tabbar')).display, id: getComputedStyle(document.querySelector('#clm-id')).display, bg: getComputedStyle(document.body).getPropertyValue('--bg').trim().toLowerCase() }));
  ok('на компьютере те же цвета, но без телефонной шапки и нижней панели', !PC.cl && PC.bar === 'none' && PC.id === 'none' && PC.bg === '#e3ecee', PC);
  ok('ошибок на странице нет', !errs.length, errs);

  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close();
})();
