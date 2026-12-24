/* probe_taskedit — окно задачи Планёрки: описание с оформлением, подзадачи без пустышек, ссылки — только настоящие, списки — всегда наши.

   База — память (op_fake), вошёл владелец Нур-Ислам (u1). На бумаге:
   описание — тот же редактор, что в окне задачи проекта; «# » в начале строки — заголовок 1, «- » — список, «/» — меню вставок,
     «/заг» — в меню 3 пункта (Заголовок 1, 2, 3); уходит разметка: <h1>План</h1><p>текст</p>…; старое описание простым текстом
     из двух строк видно двумя абзацами и без правки не переписывается; на карточке доски — первая строка словами, без тегов;
   три строки подзадач, написана одна — уходит одна, счётчик «0/1»; пустая строка исчезает, когда из неё ушли;
   «просто текст», «текст», «отчёт.docx», «javascript:alert(1)» — не ссылки; «docs.google.com/a», «https://t.me/x» — ссылки;
   нажатие на подпись «Приоритет» открывает наш список (#ddx-menu), а не системный. */
const { chromium } = require('playwright');
const { NOW, OP_FAKE } = require('./op_fake');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 }, timezoneId: 'Asia/Tashkent' });
  const page = await ctx.newPage(); page.setDefaultTimeout(4000);
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  let dialogs = 0; page.on('dialog', d => { dialogs++; d.dismiss(); });
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(OP_FAKE, NOW); await page.waitForTimeout(400);
  const step = async (n, f) => { try { await f(); } catch (e) { ok(n, false, String(e).slice(0, 160)); } };
  const fresh = async () => { await page.evaluate(() => { if (document.getElementById('op-tw')) opTwClose(); }); await page.waitForTimeout(350); await page.evaluate(() => { __calls.length = 0; window.__toasts = []; opTwOpen(); }); await page.waitForTimeout(350); };
  const html = () => page.evaluate(() => document.getElementById('op-tw-desc').innerHTML);
  const made = () => page.evaluate(() => (__calls.find(c => c[0] === 'addAgency') || [])[1] || null);
  const save = async (t) => { await page.fill('#op-tw-title', t); await page.click('.op-tw-ok'); await page.waitForTimeout(300); return made(); };

  console.log('[С] списки');
  await step('подпись списка', async () => { await fresh();
    await page.click('#op-tw .op-tw-f:has(#op-tw-pri) .op-tw-lb');
    const s = await page.evaluate(() => ({ menu: !!document.getElementById('ddx-menu'), on: !!(OP.tw && document.querySelector('#op-tw-pri').__btn.classList.contains('on')), nat: document.activeElement.id === 'op-tw-pri' }));
    ok('нажали на подпись «Приоритет» — открылся наш список, системный не вызван', s.menu && s.on && !s.nat, s);
    await page.click('#op-tw .op-tw-f:has(#op-tw-pri) .op-tw-lb');
    ok('нажали на подпись ещё раз — список закрылся', await page.evaluate(() => !document.getElementById('ddx-menu')));
    ok('до скрытого системного списка не дойти клавишей Tab', await page.evaluate(() => [...document.querySelectorAll('#op-tw select')].every(x => x.tabIndex === -1)));
    await page.evaluate(() => opTwPaint());
    ok('и после перерисовки окна тоже', await page.evaluate(() => [...document.querySelectorAll('#op-tw select')].every(x => x.tabIndex === -1))); });

  console.log('[О] описание');
  await step('панель', async () => { await fresh();
    ok('у описания панель оформления: заголовки, списки, начертания, ссылка', await page.evaluate(() => ['b:h1', 'b:h2', 'c:insertUnorderedList', 'c:insertOrderedList', 'c:bold', 'c:italic', 'link'].every(k => document.querySelector('#op-tw .dsr-t[data-k="' + k + '"]')))); });
  await step('быстрый ввод', async () => {
    await page.click('#op-tw-desc'); await page.keyboard.type('# План'); await page.keyboard.press('Enter'); await page.keyboard.type('- первое'); await page.keyboard.press('Enter'); await page.keyboard.type('второе');
    const h = await page.evaluate(() => dsrClean(document.getElementById('op-tw-desc').innerHTML));
    ok('«# » — заголовок, «- » — список: печатаем, не трогая панель', h === '<h1>План</h1><ul><li>первое</li><li>второе</li></ul>', h);
    await page.evaluate(() => { OP.tw.pri = 'urgent'; opTwPaint(); });
    ok('перерисовка окна описание не трогает', await page.evaluate(() => dsrClean(document.getElementById('op-tw-desc').innerHTML)) === h);
    const r = await save('С описанием');
    ok('в задачу ушло описание с оформлением', r && r.description === h, r && r.description); });
  await step('меню «/»', async () => { await fresh();
    await page.click('#op-tw-desc'); await page.keyboard.type('/заг');
    const m = await page.evaluate(() => [...document.querySelectorAll('.tde-menu [role=option]')].map(x => x.dataset.l));
    ok('«/заг» — меню: Заголовок 1, 2, 3', m.join('|') === 'Заголовок 1|Заголовок 2|Заголовок 3', m);
    await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter'); await page.keyboard.type('Итог');
    const h = await page.evaluate(() => dsrClean(document.getElementById('op-tw-desc').innerHTML));
    ok('↓ и Enter — строка стала заголовком 2, «/заг» убрано, меню закрыто', h === '<h2>Итог</h2>' && await page.evaluate(() => !document.querySelector('.tde-menu')), h);
    await page.keyboard.press('Enter'); await page.keyboard.type('и/или /');
    ok('«/» после пробела — меню, «и/или» — просто слова', await page.evaluate(() => !!document.querySelector('.tde-menu')));
    await page.keyboard.press('Escape');
    ok('Esc закрывает меню, а не окно задачи', await page.evaluate(() => !document.querySelector('.tde-menu') && !!document.getElementById('op-tw') && document.getElementById('ov-pd2').classList.contains('on'))); });
  await step('цитата', async () => { await fresh();
    await page.click('#op-tw-desc'); await page.keyboard.type('> Свет'); await page.keyboard.press('Enter'); await page.keyboard.press('Enter'); await page.keyboard.type('дальше');
    const h = await page.evaluate(() => dsrClean(document.getElementById('op-tw-desc').innerHTML));
    ok('Enter на пустой строке цитаты выводит из неё', h === '<blockquote>Свет</blockquote><p>дальше</p>', h);
    ok('панель оформления — в одну строку', await page.evaluate(() => { const t = [...document.querySelectorAll('#op-tw .dsr-t')].map(x => x.getBoundingClientRect()); const b = document.querySelector('#op-tw .tdesc-box').getBoundingClientRect(); return new Set(t.map(x => Math.round(x.top))).size === 1 && t[t.length - 1].right <= b.right; })); });
  await step('адрес в тексте', async () => { await fresh();
    await page.click('#op-tw-desc'); await page.keyboard.type('Макет https://figma.com/a готов --- нет');
    const h = await page.evaluate(() => dsrClean(document.getElementById('op-tw-desc').innerHTML));
    ok('набранный в тексте адрес становится ссылкой, слова вокруг — нет', /^<p>Макет <a [^>]*>https:\/\/figma\.com\/a<\/a>[ \u00a0]?(&nbsp;)?готов --- нет<\/p>$/.test(h) && /href="https:\/\/figma\.com\/a"/.test(h), h); });
  await step('разделитель', async () => { await fresh();
    await page.click('#op-tw-desc'); await page.keyboard.type('верх'); await page.keyboard.press('Enter'); await page.keyboard.type('---низ');
    const h = await page.evaluate(() => dsrClean(document.getElementById('op-tw-desc').innerHTML));
    ok('«---» — разделитель, печатаем дальше под ним', h === '<p>верх</p><hr><p>низ</p>', h); });
  await step('разделитель в середине', async () => { await fresh();
    await page.click('#op-tw-desc'); await page.keyboard.type('a'); await page.keyboard.press('Enter'); await page.keyboard.press('Enter'); await page.keyboard.type('b'); await page.keyboard.press('ArrowUp'); await page.keyboard.type('---mid');
    const h = await page.evaluate(() => dsrClean(document.getElementById('op-tw-desc').innerHTML));
    ok('«---» в середине текста — печатаем дальше в своём абзаце', h === '<p>a</p><hr><p>mid</p><p>b</p>', h); });
  await step('кнопка разделителя', async () => { await fresh();
    await page.click('#op-tw-desc'); await page.keyboard.type('abcd'); await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft'); await page.click('#op-tw .dsr-t[data-k="c:insertHorizontalRule"]'); await page.keyboard.type('Z');
    const h = await page.evaluate(() => dsrClean(document.getElementById('op-tw-desc').innerHTML));
    ok('кнопка «Разделитель» в середине строки — набор идёт в своём абзаце', h === '<p>ab</p><hr><p>Z</p><p>cd</p>', h); });
  await step('заголовок в списке', async () => { await fresh();
    await page.click('#op-tw-desc'); await page.keyboard.type('- пункт'); await page.keyboard.press('Enter'); await page.keyboard.type('/заг'); await page.keyboard.press('Enter'); await page.keyboard.type('Итог');
    const h = await page.evaluate(() => dsrClean(document.getElementById('op-tw-desc').innerHTML));
    ok('«/заголовок» в пункте списка — заголовок после списка, а не список в заголовке', h === '<ul><li>пункт</li></ul><h1>Итог</h1>', h); });
  await step('знаки у адреса', async () => { await fresh();
    await page.click('#op-tw-desc'); await page.keyboard.type('Смотри https://x.com/a, далее (https://y.com/b) всё');
    const v = await page.evaluate(() => [[...document.querySelectorAll('#op-tw-desc a')].map(a => a.getAttribute('href')).join(), document.getElementById('op-tw-desc').textContent.replace(/\u00a0/g, ' ')]);
    ok('запятая и скобка после адреса — не его часть', v[0] === 'https://x.com/a,https://y.com/b' && v[1] === 'Смотри https://x.com/a, далее (https://y.com/b) всё', v); });
  await step('адрес без «Готово»', async () => { await fresh();
    await page.click('#op-tw-desc'); await page.keyboard.type('Макет '); await page.click('#op-tw .dsr-t[data-k="link"]'); await page.fill('.tde-lk input', 'figma.com/x');
    const r = await save('С адресом');
    ok('адрес набран, «Готово» не нажато — при создании он не теряется', r && /href="https:\/\/figma\.com\/x"/.test(r.description), r && r.description); });
  await step('тяжёлое описание', async () => {
    const ms = await page.evaluate(() => ['<p '.repeat(66000), '<b N>'.repeat(500) + '<p>x'.repeat(49000)].map(v => { const a = performance.now(); tdescLine(v); return Math.round(performance.now() - a); }));
    ok('описание на 200 тысяч знаков карточку не тормозит: меньше 200 мс', ms.every(x => x < 200), ms); });
  await step('окно задачи проекта', async () => {
    const v = await page.evaluate(() => { const h = document.createElement('div'); h.innerHTML = tdescFldHtml(); document.body.append(h); tdescInit('Снять "рилс" для бара', () => {}); const r = dsrRte.start === tdescVal(); h.remove(); return r; });
    ok('старое описание с кавычками, которое не трогали, не считается изменённым', v); });
  await step('меню и прокрутка', async () => { await fresh();
    await page.click('#op-tw-desc'); for (let i = 0; i < 24; i++) { await page.keyboard.type('строка ' + i); await page.keyboard.press('Enter'); } await page.keyboard.type('/'); await page.waitForTimeout(250);
    const m = await page.evaluate(() => { const e = document.querySelector('.tde-menu'); if (!e) return null; const r = e.getBoundingClientRect(); return { n: e.querySelectorAll('[role=option]').length, in: r.top >= 0 && r.bottom <= innerHeight, sc: document.getElementById('op-tw-desc').scrollTop > 0 }; });
    ok('длинное описание прокрутилось к курсору — меню «/» осталось, целиком на экране, 9 пунктов', m && m.n === 9 && m.in && m.sc, m); });
  await step('ссылка в описании', async () => { await fresh();
    await page.click('#op-tw-desc'); await page.keyboard.type('Смотри макет'); await page.keyboard.down('Shift'); for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowLeft'); await page.keyboard.up('Shift');
    await page.click('#op-tw .dsr-t[data-k="link"]');
    ok('кнопка «Ссылка» — строка в самом редакторе, без системного окна', dialogs === 0 && await page.isVisible('.tde-lk input'), dialogs);
    await page.fill('.tde-lk input', 'просто текст'); await page.press('.tde-lk input', 'Enter');
    ok('«просто текст» вместо адреса не принимаем и говорим почему', await page.isVisible('.tde-lk .tde-er') && !/<a /.test(await html()));
    await page.fill('.tde-lk input', 'figma.com/file/1'); await page.press('.tde-lk input', 'Enter');
    ok('адрес — выделенное слово стало ссылкой', /Смотри <a [^>]*href="https:\/\/figma\.com\/file\/1"[^>]*>макет<\/a>/.test(await html()), await html()); });
  await step('старое описание', async () => {
    await page.evaluate(() => { opTwClose(); Object.assign(__db.tasks.find(x => x.id === 't1'), { description: 'Первая <строка>\nВторая' }); Object.assign(__db.tasks.find(x => x.id === 't2'), { description: '<h2>Сверка</h2><p>за <b>ноябрь</b></p>' }); OP.loaded = false; return opLoad(true).then(opPaint); });
    await page.waitForTimeout(350);
    const card = id => page.evaluate(id => document.querySelector('.op-card[data-tid="' + id + '"]').textContent, id);
    const c2 = await card('t2'), c1 = await card('t1');
    ok('на карточке — первая строка словами: «Сверка», без тегов', /Сверка/.test(c2) && !/<h2>|<p>/.test(c2), c2);
    ok('угловые скобки в простом тексте остаются как есть', /Первая <строка>/.test(c1), c1);
    await page.evaluate(() => { __calls.length = 0; opTwOpen('t1'); }); await page.waitForTimeout(300);
    ok('старое описание из двух строк — двумя абзацами', await html() === '<p>Первая &lt;строка&gt;</p><p>Вторая</p>', await html());
    await page.fill('#op-tw-title', 'Другое имя'); await page.click('.op-tw-ok'); await page.waitForTimeout(300);
    const u = await page.evaluate(() => (__calls.find(c => c[0] === 'updAgency') || [])[2]);
    ok('описание не трогали — уходит только название', JSON.stringify(u) === '{"title":"Другое имя"}', u); });

  console.log('[П] подзадачи');
  await step('пустые', async () => { await fresh();
    await page.click('.op-tw-add'); await page.keyboard.type('Снять рилс'); await page.keyboard.press('Enter');
    const lb = () => page.evaluate(() => (document.querySelector('#op-tw .op-tw-subs .op-tw-lb') || {}).textContent || '');
    ok('пустая строка в счётчик не идёт: «0/1»', /0\/1/.test(await lb()), await lb());
    await page.keyboard.press('Enter');
    ok('Enter в пустой строке новых пустых не плодит', await page.evaluate(() => document.querySelectorAll('#op-tw .op-tw-sub').length) === 2);
    await page.click('#op-tw-title'); await page.waitForTimeout(500);
    ok('ушли из пустой строки — она исчезла, написанная осталась', await page.evaluate(() => [...document.querySelectorAll('#op-tw .op-tw-sub input')].map(x => x.value).join('|')) === 'Снять рилс');
    await page.click('.op-tw-add'); await page.keyboard.type('   ');
    const r = await save('С подзадачей');
    ok('сохранилась одна подзадача — та, где есть текст', r && r.subtasks.length === 1 && r.subtasks[0].title === 'Снять рилс', r && r.subtasks); });
  await step('соседняя строка', async () => { await fresh();
    for (const t of ['One', 'Alpha', 'Beta']) { await page.click('.op-tw-add'); await page.keyboard.type(t); }
    await page.fill('#op-tw [data-k="sub0"]', ''); await page.click('#op-tw [data-k="sub1"]'); await page.keyboard.press('Home'); await page.keyboard.press('ArrowRight'); await page.waitForTimeout(500);
    const v = await page.evaluate(() => [[...document.querySelectorAll('#op-tw .op-tw-sub input')].map(x => x.value).join('|'), document.activeElement.value, document.activeElement.selectionStart]);
    ok('первую строку стёрли и ушли в соседнюю — тексты на местах, курсор там же', v.join() === 'Alpha|Beta,Alpha,1', v);
    await page.keyboard.type('!'); const r = await save('Соседи');
    ok('дописали соседнюю — сохранились обе, без подмены', r && r.subtasks.map(x => x.title).join('|') === 'A!lpha|Beta', r && r.subtasks);
    await fresh(); await page.click('.op-tw-add'); await page.keyboard.press('Tab'); await page.waitForTimeout(500);
    ok('Tab из пустой строки не роняет фокус из окна', await page.evaluate(() => document.getElementById('op-tw').contains(document.activeElement)));
    await fresh(); await page.click('.op-tw-add'); await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); await page.waitForTimeout(500);
    ok('ещё Tab — на «+ Подзадача», пустая строка исчезла, фокус на кнопке', await page.evaluate(() => document.activeElement.classList.contains('op-tw-add') && !document.querySelector('#op-tw .op-tw-sub'))); });
  await step('чужая правка', async () => {
    await page.evaluate(() => { opTwClose(); Object.assign(__db.tasks.find(x => x.id === 't2'), { subtasks: [{ title: '', done: false }, { title: 'Акт', done: false }] }); OP.loaded = false; return opLoad(true).then(opPaint); }); await page.waitForTimeout(350);
    await page.evaluate(() => { __calls.length = 0; opTwOpen('t2'); const t = OP.tasks.find(x => x.id === 't2'); t.subtasks = [{ title: '', done: false }, { title: 'Акт', done: true }, { title: 'Новая', done: false }]; }); await page.waitForTimeout(300);
    await page.fill('#op-tw-title', 'Акт сверки'); await page.click('.op-tw-ok'); await page.waitForTimeout(300);
    const u = await page.evaluate(() => (__calls.find(c => c[0] === 'updAgency') || [])[2]);
    ok('коллега за это время отметил и добавил подзадачи — его правки не затёрты, убраны только пустые', u && JSON.stringify(u.subtasks.map(x => [x.title, x.done])) === '[["Акт",true],["Новая",false]]', u); });
  await step('пустые в базе', async () => {
    await page.evaluate(() => { Object.assign(__db.tasks.find(x => x.id === 't2'), { subtasks: [null, { title: '', done: false }, { title: 'Акт', done: true }, { title: ' ', done: false }] }); OP.loaded = false; return opLoad(true).then(opPaint); });
    await page.waitForTimeout(300);
    const c = await page.evaluate(() => document.querySelector('.op-card[data-tid="t2"] .op-sb').textContent);
    ok('пустые, сохранённые раньше, на карточке не считаются: «Подзадачи 1/1»', /Подзадачи 1\/1/.test(c), c);
    await page.evaluate(() => { __calls.length = 0; opTwOpen('t2'); }); await page.waitForTimeout(300); await page.click('.op-tw-ok'); await page.waitForTimeout(300);
    const u = await page.evaluate(() => (__calls.find(c => c[0] === 'updAgency') || [])[2]);
    ok('сохранили задачу — старые пустые убраны и из базы', u && u.subtasks && u.subtasks.length === 1 && u.subtasks[0].title === 'Акт', u); });

  console.log('[Л] ссылки');
  await step('только ссылки', async () => { await fresh(); await page.click('#op-tw .op-tw-attb');
    const bad = [];
    for (const v of ['просто текст', 'текст', 'отчёт.docx', 'https://file.docx', 'отчёт.md', 'Готово.Afisha', 'photo.tiff', 'javascript:alert(1)', 'https://текст', 'a@mail.ru', '15.30']) { await page.fill('#op-tw-link', v); await page.press('#op-tw-link', 'Enter'); if (await page.evaluate(() => OP.tw.atts.length)) { bad.push(v); await page.evaluate(() => { OP.tw.atts = []; OP.tw.link = ''; opTwPaint(); }); } }
    ok('обычный текст, имя файла и чужие схемы ссылкой не становятся', !bad.length, bad);
    ok('под полем написано, что нужен адрес, а набранное не стёрлось', await page.isVisible('#op-tw .op-tw-lker') && await page.inputValue('#op-tw-link') === '15.30');
    for (const v of ['docs.google.com/a', 'https://t.me/x']) { if (!await page.$('#op-tw-link')) await page.click('#op-tw .op-tw-attb'); await page.fill('#op-tw-link', v); await page.press('#op-tw-link', 'Enter'); }
    const a = await page.evaluate(() => OP.tw.atts.map(x => x.url).join());
    ok('настоящие адреса — и без https:// — принимаются', a === 'https://docs.google.com/a,https://t.me/x', a);
    await page.click('#op-tw .op-tw-attb'); await page.fill('#op-tw-link', 'нет ссылки');
    ok('в поле остался текст — задача не создаётся, окно открыто', await save('Со ссылкой') === null && await page.evaluate(() => !!document.getElementById('op-tw')));
    await page.fill('#op-tw-link', 'detroyd.com'); const r = await save('Со ссылкой');
    ok('в поле остался адрес — он уходит в задачу, а не теряется', r && r.attachments.length === 3 && r.attachments[2].url === 'https://detroyd.com', r && r.attachments); });
  await step('адреса', async () => {
    const r = await page.evaluate(() => ['договор.pdf лежит тут', 'google.com', 'claude.ai', 'http://192.168.1.5/x', 'http://localhost:3000/', 'https://detroyd.com.', 'пример.рф', '//docs.google.com/a', 'https://a.com/\u202egpj', 'https://ru.wikipedia.org/wiki/A_(b)?x=1#y'].map(lnkNorm));
    ok('рабочие адреса не отвергаются: зона .ai, внутренний адрес, кириллица, скобки', r.join('|') === '|https://google.com|https://claude.ai|http://192.168.1.5/x|http://localhost:3000/|https://detroyd.com.|https://пример.рф|https://docs.google.com/a||https://ru.wikipedia.org/wiki/A_(b)?x=1#y', r); });
  await step('одно правило', async () => {
    const r = await page.evaluate(() => { const go = (id, f, n) => ['просто текст', 'google.com'].map(v => { let e = document.getElementById(id); if (!e) { e = document.createElement('input'); e.id = id; document.body.append(e); } e.value = v; f(); return n(); }).join('/');
      window._pdTaskAtt = []; window._pkCl = { items: [] }; _schAttach.length = 0;
      return [go('pd2-att-link', _pdTaskAttAddLink, () => window._pdTaskAtt.length), go('pkcl-link', () => { try { pkClAddLink(); } catch (_) {} }, () => window._pkCl.items.length), go('sch-link-i', () => { try { schAddLink(); } catch (_) {} }, () => _schAttach.length)]; });
    ok('то же правило в окне задачи проекта, на согласовании и в записи на встречу: текст — нет, адрес — да', r.join() === '0/1,0/1,0/1', r); });
  ok('страница без ошибок', !errs.length, errs);
  await b.close();
  console.log('\n' + pass + ' ok · ' + fail + ' fail'); process.exit(fail ? 1 : 0);
})();
