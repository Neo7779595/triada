/* probe_ctpeople — несколько контактных лиц у клиента.

   Было: в «Контактах клиента» одно контактное лицо (contacts.person). Сохранение перезаписывало весь JSON
   контактов и теряло реквизиты клиента (contacts.legal), записанные из «Документов».
   Стало: список contacts.people — сколько угодно людей; contacts.person остаётся равным первому (его читают
   сводка проекта и старые места); сохранение не трогает чужие поля (legal). Старые данные с одним person
   показываются как список из одного.

   Подменяется только дверь наружу: window.SB (запись в projects). Люди — Нур-Ислам и Мираншах, третий — «Ассистент».
   На бумаге:
     старые данные: person = Нур-Ислам → в окне одна карточка;
     сохранили трёх: Нур-Ислам, Мираншах, Ассистент → people.length = 3, person = Нур-Ислам, legal.inn = '123456789' на месте;
     удалили второго (Мираншах) и сохранили → people = [Нур-Ислам, Ассистент];
     пустую карточку (все поля пустые) не сохраняем → из 3 строк, одна пустая, сохраняется 2;
     сводка проекта (_kbPeople) видит всех контактных лиц клиента: 2. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1400, height: 950 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1300);

  await page.evaluate(() => {
    window.__upd = [];
    const fake = { from: (t) => ({ update: (v) => ({ eq: async () => { window.__upd.push({ t, v: JSON.parse(JSON.stringify(v)) }); return { error: null }; } }) }) };
    Object.defineProperty(window, 'SB', { get: () => fake, set: () => {}, configurable: true });
    window.toast = () => {};
    PROJECTS = [{ id: 'p1', name: 'DeTroyd Smart', contacts: { person: { name: 'Нур-Ислам', role: 'Директор', phone: '+998 90 000 00 01', tg: '@nur' },
      legal: { inn: '123456789' }, channels: { instagram: '@detroyd' } } }];
    window.PROJECTS = PROJECTS; try { pdIdx = 0; } catch (_) {}
    window.renderPd = () => {};
  });

  console.log('[О] окно контактов');
  const A = await page.evaluate(() => { contactsOpen(); const m = document.querySelector('#ov-pd2 .ct-modal');
    return { cards: m.querySelectorAll('.ct-person').length, names: [...m.querySelectorAll('.ct-pp-nm')].map(e => e.textContent), head: [...m.querySelectorAll('.ct-sec-h')].map(e => e.textContent.trim())[0] }; });
  ok('старые данные (одно лицо) показываются одной карточкой', A.cards === 1 && A.names[0] === 'Нур-Ислам', A);

  console.log('[Р] редактирование: добавить, заполнить, удалить');
  const B = await page.evaluate(async () => {
    contactsEdit();
    const rows = () => [...document.querySelectorAll('#ct-people .ct-pers-ed')];
    const r0 = rows().length;
    contactsAddPerson(); contactsAddPerson(); contactsAddPerson();
    const set = (i, k, v) => { rows()[i].querySelector('[data-f="' + k + '"]').value = v; };
    set(1, 'name', 'Мираншах'); set(1, 'role', 'Маркетолог'); set(1, 'phone', '+998 90 000 00 02');
    set(2, 'name', 'Ассистент'); set(2, 'tg', '@assist');
    const r1 = rows().length;   /* 4: Нур-Ислам, Мираншах, Ассистент, пустая */
    await contactsSave();
    const u1 = window.__upd[window.__upd.length - 1].v.contacts;
    contactsEdit();
    const iMir = rows().findIndex(r => r.querySelector('[data-f="name"]').value === 'Мираншах');
    contactsDelPerson(iMir);
    const r2 = rows().length;
    await contactsSave();
    const u2 = window.__upd[window.__upd.length - 1].v.contacts;
    contactsOpen();
    const cards = [...document.querySelectorAll('#ov-pd2 .ct-pp-nm')].map(e => e.textContent);
    return { r0, r1, r2, n1: u1.people.map(x => x.name), person1: u1.person && u1.person.name, legal1: u1.legal && u1.legal.inn, ch1: u1.channels && u1.channels.instagram,
      n2: u2.people.map(x => x.name), person2: u2.person && u2.person.name, cards };
  });
  ok('в редакторе — карточка на каждое лицо и кнопка «добавить»: было 1, добавили 3 — стало 4', B.r0 === 1 && B.r1 === 4, B);
  ok('пустая карточка не сохраняется: из 4 строк в базу ушли трое — Нур-Ислам, Мираншах, Ассистент', B.n1.join() === 'Нур-Ислам,Мираншах,Ассистент', B.n1);
  ok('первое лицо остаётся и в прежнем поле person — его читают сводка и старые места', B.person1 === 'Нур-Ислам', B);
  ok('сохранение контактов не стирает реквизиты клиента (legal) и каналы', B.legal1 === '123456789' && B.ch1 === '@detroyd', B);
  ok('удалили Мираншаха — осталось двое: Нур-Ислам и Ассистент', B.r2 === 2 && B.n2.join() === 'Нур-Ислам,Ассистент' && B.person2 === 'Нур-Ислам', B);
  ok('в окне контактов — две карточки', B.cards.join() === 'Нур-Ислам,Ассистент', B.cards);

  console.log('[С] сводка проекта');
  const K = await page.evaluate(() => _kbPeople(PROJECTS[0], {}).map(x => x.n));
  ok('сводка проекта видит всех контактных лиц клиента: Нур-Ислам и Ассистент', K.join() === 'Нур-Ислам,Ассистент', K);
  const KS = await page.evaluate(() => { const h = _kbSecContacts(PROJECTS[0], {}, true); const d = document.createElement('div'); d.innerHTML = typeof h === 'string' ? h : '';
    const kv = [...d.querySelectorAll('.kb-kv')].map(e => e.textContent).join(' | ');
    return { all: d.textContent, kv, cards: (d.textContent.match(/Нур-Ислам/g) || []).length + (d.textContent.match(/Ассистент/g) || []).length }; });
  /* по одному разу каждое имя: карточкой, а не ещё и строкой «people name: …» в «Прочем» */
  ok('в блоке «Контакты» сводки — оба, каждый ровно один раз (карточкой)', KS.cards === 2, KS.all.slice(0, 300));
  ok('сводка не выводит список лиц сырым текстом в «Прочем»', !/people|name:/.test(KS.kv), KS.kv);

  ok('без ошибок на странице', errs.length === 0, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
