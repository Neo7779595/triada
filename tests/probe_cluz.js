/* probe_cluz — кабинет клиента на узбекском.

   Что охраняет:
   — ни на одном экране, окне, пустом состоянии и в подсказках не остаётся русских подписей платформы;
   — выводы полного отчёта переведены при любых цифрах, числа не теряются;
   — слова людей (темы, комментарии, вопросы и ответы анкеты) не переводятся, ответ сохраняется тем же, чем был;
   — ничего не вылезает за край на 320, 390, 1024 и 1440;
   — выбор помнится; обратно на русский — экран тот же, что был; у агентства и на входе всегда русский. */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '\n      → ' + JSON.stringify(x) : '')); } };
const prs = fs.readFileSync(path.join(__dirname, 'probe_prs.js'), 'utf8'), mob = fs.readFileSync(path.join(__dirname, 'probe_clmob.js'), 'utf8');
const FAKE_SRC = prs.slice(prs.indexOf('const FAKE = (seed) => {') + 'const FAKE = '.length, prs.indexOf('\n};\n\nconst AGENCY') + 2);
const SETUP = '(' + mob.slice(mob.indexOf('const SETUP = ') + 'const SETUP = '.length, mob.indexOf('\n};\n/* Что не так с видом') + 2) + ')';

/* Кириллица на экране, в подсказках и в подписях из CSS. Слова людей из заготовки — не в счёт. */
const LEFT = () => {
  const R = /[А-Яа-яЁё]/, o = new Set(), own = /^(@\S+ )?(Н|Нур-Ислам|Сценарий рилс|Посмотрите|Как устроен DTR SYSTEM|Итоги года <img.*|Стратегия, зима|Три ошибки в карточке товара|Один день команды|Русский|Русский язык)$/;
  const add = v => { v = v.replace(/\s+/g, ' ').trim(); if (R.test(v) && !own.test(v)) o.add(v); };
  document.querySelectorAll('#app-cl,.ov,#m-tabbar,#m-more,.toast,.cmdk.on').forEach(r => { if (r.classList.contains('ov') && !r.classList.contains('on')) return; [r, ...r.querySelectorAll('*')].forEach(e => {
    if (e.closest('script,style')) return;
    ['title', 'placeholder', 'aria-label', 'alt', 'data-l', 'data-tip'].forEach(a => { const v = e.getAttribute(a); if (v) add('@' + a + ' ' + v); });
    e.childNodes.forEach(n => n.nodeType === 3 && add(n.data));
    if (e.getClientRects().length) ['::before', '::after'].forEach(p => add(getComputedStyle(e, p).content)); }); });
  return [...o];
};
const LOOK = () => { const W = innerWidth, out = []; const root = document.querySelector('.ov.on') || document.querySelector('#m-more.on') || document.querySelector('#app-cl');
  const scrolls = e => { for (let q = e.parentElement; q && q !== document.body; q = q.parentElement) if (/auto|scroll|hidden|clip/.test(getComputedStyle(q).overflowX) && q.getBoundingClientRect().right <= W + 1) return true; return false; };
  root.querySelectorAll('*').forEach(e => { const r = e.getBoundingClientRect(); if (!r.width || !r.height || e.closest('svg')) return; if ((r.right > W + 1 || r.left < -1) && !scrolls(e)) out.push(String(e.className).slice(0, 30) + ':' + Math.round(r.right));
    if (/^(BUTTON|SPAN|B)$/.test(e.tagName) && r.width > 8 && e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflowX === 'visible' && getComputedStyle(e).display !== 'inline' && e.textContent.trim().length > 1) out.push('тесно ' + String(e.className).slice(0, 30) + ':' + e.textContent.trim().slice(0, 24)); });
  return out.slice(0, 6); };
/* Анкета: слова из словаря стоят там, где писали люди. */
const FORM = ans => { const F = [{ id: 's1', type: 'section', label: 'Контент' }, { id: 'q', type: 'short', label: 'Видео' }, { id: 'r', type: 'radio', label: 'Статус', help: 'Дата', options: ['Готово', 'Пусто'] }, { id: 's', type: 'select', label: 'Тема', options: ['Видео', 'Пост'] }];
  const d = briefDoc('p1'); d.loaded = true; d.cur = 'b1'; d.briefs = [{ id: 'b1', name: 'Бриф проекта', title: 'Бриф проекта', description: '', fields: F, answers: ans, visible: true }];
  window.briefReloadStructure = briefReloadStructure = (pid, cb) => cb && cb(); clNav('passport'); };

(async () => {
  const b = await chromium.launch();
  const open = async (o, lang) => {
    const ctx = await b.newContext(o), page = await ctx.newPage(); page.errs = []; page.dict = 0; page.on('pageerror', e => page.errs.push(String(e).slice(0, 200)));
    page.on('request', r => { if (/lang\/cl-uz\.js/.test(r.url())) page.dict++; });
    await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.fulfill({ status: 200, contentType: 'text/html', body: '<body>SHEET</body>' }));
    if (lang) await page.addInitScript(l => { try { if (!localStorage.getItem('triada-cl-lang')) localStorage.setItem('triada-cl-lang', l); } catch (_e) { } }, lang);
    await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(1200);
    page.login = await page.evaluate(() => [document.documentElement.lang, document.getElementById('page-login').innerText]);
    await page.evaluate(([src, arg]) => { eval(src)(arg); CLP.cl_hidden = []; }, [SETUP, { FAKE_SRC, b64: '' }]); await page.waitForTimeout(600);
    return page;
  };
  const MODS = ['overview', 'stages', 'updates', 'content', 'reports', 'documents', 'board', 'passport'];
  const text = async p => { await p.waitForTimeout(1700); return p.evaluate(() => document.querySelector('#content-cl').innerText.replace(/\s+/g, ' ')); };

  console.log('\n[A] русский — как был');
  const ru = await open({ viewport: { width: 1440, height: 900 }, locale: 'ru-RU' });
  ok('без выбора — русский, словарь не качается', ru.dict === 0 && await ru.evaluate(() => document.documentElement.lang === 'ru' && document.querySelector('#content-cl').innerText.includes('Ход проекта')), ru.dict);
  const was = {}; for (const m of MODS) { await ru.evaluate(m => clNav(m), m); await ru.waitForTimeout(m === 'content' ? 700 : 300); was[m] = await text(ru); }
  await ru.evaluate(() => clNav('overview')); await ru.click('#cl-lang'); await ru.waitForTimeout(500);
  ok('кнопка UZ переводит открытый экран сразу', /Loyihaning borishi/.test(await text(ru)) && await ru.evaluate(() => document.documentElement.lang === 'uz' && document.getElementById('cl-lang').textContent === 'RU'));
  await ru.click('#cl-lang'); await ru.waitForTimeout(300);
  ok('обратно на русский — экран слово в слово прежний', await text(ru) === was.overview, await text(ru));
  const diff = []; for (const m of MODS) { await ru.evaluate(m => { clLangSet('uz'); clNav(m); }, m); await ru.waitForTimeout(1800); await ru.evaluate(() => clLangSet('ru')); const t = await text(ru); if (t !== was[m]) { let i = 0; while (t[i] === was[m][i]) i++; diff.push(m + ': …' + t.slice(Math.max(0, i - 20), i + 40)); } }
  ok('так в каждом разделе', !diff.length, diff);
  await ru.context().close();

  for (const [n, o] of [['компьютер', { viewport: { width: 1440, height: 900 } }], ['телефон', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }]]) {
    console.log('\n[' + n + '] на узбекском'); const mob = !!o.isMobile, p = await open(o, 'uz'), wait = ms => p.waitForTimeout(ms);
    const see = async (what) => { const L = await p.evaluate(LEFT); ok(what + ' — русских подписей нет', !L.length, L.slice(0, 12)); const k = await p.evaluate(LOOK); ok(what + ' — всё помещается', !k.length, k); };
    ok('вход остаётся на русском', p.login[0] === 'ru' && /[А-Яа-я]{4}/.test(p.login[1]));
    for (const m of MODS) { await p.evaluate(m => clNav(m), m); await wait(m === 'content' ? 700 : 350); await see(m); }
    await p.evaluate(() => clNav('overview')); await wait(300); const H = await text(p);
    ok('числа и смысл на месте: 33%, 6 bosqichdan 2 tasi, 28 vazifadan 14 tasi', /33%.*6 bosqichdan 2 tasi.*28 vazifadan 14 tasi/.test(H), H.slice(0, 300));
    ok('разметка из данных не выполняется', await p.evaluate(() => !window.__xss));
    await p.evaluate(() => { document.querySelector('.clap-fix').click(); }); await wait(200); await see('правки к материалу');
    await p.evaluate(() => clClockModal()); await wait(600); await see('часы и календарь'); await p.evaluate(() => pd2Close());
    await p.evaluate(() => clOpenReport('m1')); await wait(900);
    if (mob) for (let i = 0; i < 5; i++) { await p.evaluate(i => clmReportTo(i), i); await wait(300); await see('отчёт, часть ' + (i + 1)); } else await see('полный отчёт');
    await p.evaluate(() => { smmClose(); clOpenReport('f1'); }); await wait(600); await see('короткий отчёт'); await p.evaluate(() => document.querySelectorAll('.ov.on').forEach(x => x.classList.remove('on')));
    await p.evaluate(() => clDocOpen('d1')); await wait(900); await see('окно договора'); await p.evaluate(() => document.querySelectorAll('.ov.on').forEach(x => x.classList.remove('on')));
    if (mob) { await p.evaluate(() => mMoreToggle(true)); await wait(300); await see('«Ещё»');
      ok('в «Ещё» выбран узбекский', await p.evaluate(() => document.querySelector('.clm-lang [aria-pressed="true"]').textContent) === 'O‘zbekcha'); await p.evaluate(() => mMoreToggle(false)); }
    const Fm = await p.evaluate(async src => { eval(src)({}); await new Promise(r => setTimeout(r, 400)); const t = document.querySelector('#content-cl').innerText; document.querySelector('#content-cl input[type=radio][value="Готово"]').click(); await new Promise(r => setTimeout(r, 100)); return { t, a: (briefGet('p1').answers || {}).r }; }, '(' + FORM + ')');
    ok('вопросы и варианты анкеты — как написало агентство', ['Видео', 'Статус', 'Готово', 'Пусто', 'Контент'].every(x => Fm.t.includes(x)), Fm.t);
    ok('подписи самой анкеты — на узбекском', /Loyiha brifi/.test(Fm.t) && /Javoblar o‘zi saqlanadi/.test(Fm.t) && !/Автосохранение|вопрос/i.test(Fm.t), Fm.t);
    ok('ответ уходит в базу тем же словом', Fm.a === 'Готово', Fm.a);
    /* Текст из базы, который раньше сбивал перевод: цепочка «до …, 10:00», метки <9>, слова решения в названии. */
    const Q = await p.evaluate(async () => { const t0 = performance.now(); clTr('до '.repeat(14) + 'яяя' + ', 10:00'.repeat(14)); clTr('до '.repeat(3000)); const ms = performance.now() - t0;
      const h = document.createElement('div'); h.innerHTML = '<p>Рубрика «&lt;9&gt;z&lt;/9&gt;» ведёт по ER (<b>1%</b>)</p><u>Готово</u><div class="clap-t">Согласовано · не публиковать</div><div class="cp-cell cl-read"><span>Правки</span></div><div class="cp-cell"><span>Опубликовано</span></div>';
      document.getElementById('content-cl').appendChild(h); await new Promise(r => setTimeout(r, 60)); const t = [...h.children].map(e => e.textContent); h.remove(); return { ms, t }; });
    ok('текст с цепочкой «до …, 10:00» не подвешивает вкладку', Q.ms < 200, Q.ms);
    ok('метка в данных не ломает перевод соседей, слова агентства в названии и ячейке целы', Q.t[0].includes('<9>z</9>') && Q.t[1] === 'Tayyor' && Q.t[2] === 'Согласовано · не публиковать' && Q.t[3] === 'Правки' && Q.t[4] === 'Nashr qilindi', Q.t);
    ok('имя проекта и файла не переводится, даже если это слово из словаря', await p.evaluate(async () => { const n = CLP.name; CLP.name = 'Маркетинг'; clNav('stages'); renderClShell(); window.dispatchEvent(new Event('resize')); await new Promise(r => setTimeout(r, 300));
      const t = [document.querySelector('.cl-brand .nm'), document.querySelector('#clm-id b')].map(e => e && e.textContent); CLP.name = n; renderClShell(); return t.every(x => !x || x === 'Маркетинг'); }));
    if (mob) { const bar = () => p.evaluate(() => document.querySelector('#m-tabbar').innerText.replace(/\s+/g, ' ').trim());
      ok('нижняя панель — на узбекском', await bar() === 'Asosiy Bosqichlar Reja Hisobotlar Yana', await bar());
      await p.evaluate(() => mMoreToggle(true)); await wait(200); await p.evaluate(() => clLangSet('ru')); await wait(300);
      ok('переключили на русский в «Ещё» — панель и лист целиком русские', await bar() === 'Обзор Этапы План Отчёты Ещё' && !(await p.evaluate(() => /[a-z]{3}/i.test(document.querySelector('#m-more .clm-tiles').innerText))), [await bar(), await p.evaluate(() => document.querySelector('#m-more .clm-tiles').innerText)]);
      await p.evaluate(() => { clLangSet('uz'); mMoreToggle(false); }); await wait(300); }
    ok('живое обновление рисует экран сразу на узбекском', await p.evaluate(async () => { clNav('stages'); CLP.stages[2].status = 'done'; renderClStages(); await Promise.resolve(); await new Promise(r => requestAnimationFrame(r)); return /Yakunlandi/.test(document.querySelector('#content-cl').innerText) && !/Завершён|Ожидает/.test(document.querySelector('#content-cl').innerText); }));
    ok('уведомления — на узбекском', await p.evaluate(async () => { toast('Паспорт проекта сохранён'); await new Promise(r => setTimeout(r, 50)); return document.querySelector('#toast-msg').textContent; }) === 'Loyiha pasporti saqlandi');
    await p.evaluate(() => { const d = briefDoc('p1'); d.briefs = []; d.cur = null; Object.assign(CLP, { stages: [], reports: [], documents: [], presentations: [], feed: [], approvals: [], history: [] }); __T.content_shares.length = 0; });
    for (const m of MODS) { await p.evaluate(m => clNav(m), m); await wait(m === 'content' ? 600 : 250); await see('пусто · ' + m); }
    for (const w of mob ? [320] : [1024]) { await p.setViewportSize({ width: w, height: 760 }); await wait(400); await p.evaluate(() => { clNav('documents'); CLP.documents = [{ id: 'd1', kind: 'act', number: '3', title: 'Акт', created_at: new Date().toISOString() }]; clNav('documents'); }); await wait(500);
      ok(w + ' · № и дата документа видны и не налезают', await p.evaluate(() => { const q = x => { const r = document.createRange(); r.selectNodeContents(document.querySelector('#content-cl ' + x)); return r.getBoundingClientRect(); }, n = q('.cdoc-num'), d = q('.cdoc-meta'); return n.width > 10 && d.width > 10 && (n.right <= d.left + .5 || n.bottom <= d.top + .5) && q('.cdoc-title').bottom <= n.top + 1; })); }
    ok('без ошибок на странице, словарь загружен один раз', !p.errs.length && p.dict === 1, [p.errs, p.dict]);
    if (!mob) {
      const ag = await p.evaluate(async () => { document.getElementById('app-cl').classList.remove('on'); document.getElementById('app-ag').classList.add('on'); window.dispatchEvent(new Event('resize')); await new Promise(r => setTimeout(r, 500)); return [document.documentElement.lang, document.querySelector('#app-ag .nav').innerText]; });
      ok('в кабинете агентства — русский, даже если клиент выбирал узбекский', ag[0] === 'ru' && /Проекты/.test(ag[1]), ag); }
    await p.context().close();
  }

  console.log('\n[выводы] 120 разных отчётов');
  const f = await open({ viewport: { width: 1280, height: 900 } }, 'uz');
  const X = await f.evaluate(async () => {
    let s = 7; const R = () => (s = s * 16807 % 2147483647) / 2147483647, I = (a, b) => Math.round(a + R() * (b - a)), D = (a, b) => +(a + R() * (b - a)).toFixed(2), may = (p, v) => R() < p ? v : null, bad = new Set(), kinds = new Set(); let lost = 0, n = 0;
    const M = () => ({ stories_count: may(.8, I(1, 60)), posts_count: may(.5, I(1, 30)), total_reach: may(.9, I(1000, 90000)), total_views: I(2000, 200000), reels_views: may(.9, I(100, 100000)), stories_views: may(.9, I(100, 100000)), frequency: D(.9, 4), subscribers_current: may(.9, I(500, 60000)), followers: may(.9, I(-200, 4000)), er: may(.9, D(.3, 9)), lr: may(.8, D(.1, 8)), tr: may(.8, D(.01, 3)), shr: may(.8, D(.01, 4)), sr: may(.8, D(.01, 6)) });
    const nums = e => { const w = document.createTreeWalker(e, 4), o = []; while (w.nextNode()) o.push(w.currentNode.data); return (o.join('|').replace(/(\d)[\s\u00a0\u202f](?=\d{3})/g, '$1').match(/\d+(?:[.,]\d+)?/g) || []).sort().join(); };
    for (let i = 0; i < 120; i++) {
      CLP.reports[0].payload = { period: '1–30 ноября', metrics: M(), prev: may(.7, M()) || {}, goals: may(.7, { er: may(.6, I(1, 6)), lr: may(.5, I(1, 6)), tr: may(.5, 1), shr: may(.5, 1), sr: may(.5, 2), followers: may(.4, I(10, 2000)) }) || {},
        rubrics: ['QA', 'QB', 'QC'].slice(0, I(0, 3)).map(x => ({ name: x, reach: I(100, 90000), views: I(100, 90000), er: D(.2, 9), posts: I(1, 9) })),
        reels: Array.from({ length: I(0, 7) }, (_, k) => ({ title: 'Q' + k, format: ['reels', 'post', 'carousel'][k % 3], rubric: 'QA', reach: I(100, 30000), views: R() < .2 ? I(50000, 300000) : I(100, 30000), likes: I(0, R() < .5 ? 30 : 3000), comments: I(0, R() < .5 ? 5 : 900), saves: I(0, R() < .5 ? 5 : 900), shares: I(0, R() < .5 ? 5 : 900) })), posts: [] };
      clOpenReport('m1'); const src = document.createElement('div'); src.innerHTML = smmConclusionsBlockHTML(); await new Promise(r => setTimeout(r, 0)); await new Promise(r => setTimeout(r, 0));
      const live = [...document.querySelectorAll('#ov-smm .smm-cn')], orig = [...src.querySelectorAll('.smm-cn')];
      live.forEach((e, k) => { n++; kinds.add(orig[k].textContent.replace(/[\d\s.,]+/g, '').slice(0, 60)); if (nums(e) !== nums(orig[k])) { lost++; bad.add('числа: ' + e.textContent.slice(0, 160)); } });
      document.querySelectorAll('#ov-smm *').forEach(e => e.childNodes.forEach(t => { if (t.nodeType === 3 && /[А-Яа-яЁё]/.test(t.data)) bad.add(t.data.trim().slice(0, 120)); })); smmClose();
    }
    return { n, kinds: kinds.size, lost, bad: [...bad].slice(0, 10) };
  });
  ok('каждый вывод переведён целиком (не меньше 30 разных)', X.kinds >= 30 && !X.bad.filter(x => !/^числа/.test(x)).length, X);
  ok('все числа вывода остались в переводе', X.lost === 0 && X.n > 500, X);

  /* новые надписи отчёта по таблице: период, итог, выводы, сравнение групп */
  const N = await f.evaluate(() => ['1–30 ноября 2026', 'Отправлен 27 дек 2026', '25 ноября – 3 декабря 2026', 'по цене', 'выгоднее всего', 'дороже всего', 'больше всего и дешевле среднего', 'дешевле среднего', 'дороже среднего', 'расход на них', 'самая заметная строка', 'По месяцам', 'Июнь – июль 2024', 'Декабрь 2025 – Январь 2026', 'Сравнение', 'По дням', 'так было в октябре'].map(x => clTr(x)));
  ok('заголовок и блоки отчёта по таблице — на узбекском', N.every(x => x && !/[А-Яа-яЁё]/.test(x)) && N[0] === '2026-yil 1–30-noyabr' && /27/.test(N[1]) && N[2] === '2026-yil 25-noyabr – 3-dekabr', N);

  await b.close();
  console.log('\n' + pass + ' ok · ' + fail + ' fail'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('CRASH', e.message); process.exit(2); });
