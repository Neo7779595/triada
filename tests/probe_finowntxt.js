/* probe_finowntxt — карточки совладельцев: один понятный ответ на карточку (случай из продакшена 2026-12-13).

   Посчитано на бумаге. Прибыль 5 000 000 − 1 350 000 − 900 000 = 2 750 000, доли 50/50 → по 1 375 000.
   Нур-Ислам взял 2 000 000, Мираншах — ничего.
   Мираншах: «Доля прибыли» 1 375 000, «Может ещё взять» 1 375 000, «Своё ещё не забирал».
   Нур-Ислам: «Взял сверх доли» 625 000 (1 375 000 − 2 000 000), «Вычтется из его будущей доли прибыли».
   Второго сравнения («доли изъятий», «взять ещё …» в плашке) на экране нет — у каждого одно число.
   Мираншах забрал свои 1 375 000 → «Может ещё взять» 0, «Забрал всё, что ему положено».
   Убыток: расход 1 000 000 без прихода, никто ничего не брал → доля прибыли −500 000 у каждого,
   «Доля убытка» 500 000, «Прибыли пока нет — брать нечего» (а не «взял сверх доли»).
   Убыток 1 000 000 и Мираншах взял 100 000 → «Взял сверх доли» 100 000 (а не 600 000), в подсказке
   «доля убытка 500 000». Вклад 200 000 при убытке и без изъятий → «Доля убытка» 500 000 (сама доля). */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1400, height: 950 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1400);

  const U = await page.evaluate(() => {
    window.__me = { id: 'u1', role: 'agency_owner', agency_id: 'AG', agencyModules: { finance: true } };
    window.tMe = () => window.__me; window.ME = window.__me;
    const d = finToday().slice(0, 8) + '09';
    window.FINO = [{ id: 'a', name: 'Мираншах Нур-Ислам', share_pct: 50, sort: 0 }, { id: 'n', name: 'Нур-Ислам Мираншах', share_pct: 50, sort: 1 }];
    const render = ops => {
      window.FINX = { ready: true, accounts: [{ id: 'card', name: 'Карта', kind: 'card', opening_balance: 0 }], ops };
      const host = document.createElement('div'); host.innerHTML = finOwnersBlock(); document.body.appendChild(host);
      const card = c => ({ due: ((c.querySelectorAll('.fnx-ow-g b')[1] || {}).textContent || '').trim(),
        lbl: (c.querySelector('.fnx-ow-s span') || {}).textContent || '', val: ((c.querySelector('.fnx-ow-s b') || {}).textContent || '').trim(),
        hint: ((c.querySelector('.fnx-ow-sk') || {}).textContent || '').trim() });
      const cards = Array.from(host.querySelectorAll('.fnx-ow')).map(card), txt = host.textContent.replace(/\s+/g, ' ');
      host.remove(); return { a: cards[0], n: cards[1], txt };
    };
    const base = [{ id: '1', op_date: d, kind: 'income', amount: 5000000, account_id: 'card' },
      { id: '2', op_date: d, kind: 'expense', amount: 1350000, account_id: 'card' },
      { id: '3', op_date: d, kind: 'expense', amount: 900000, account_id: 'card' },
      { id: '4', op_date: d, kind: 'owner_out', amount: 2000000, account_id: 'card', owner_id: 'n' }];
    const out = { main: render(base) };
    out.took = render(base.concat([{ id: '5', op_date: d, kind: 'owner_out', amount: 1375000, account_id: 'card', owner_id: 'a' }]));
    out.loss = render([{ id: '6', op_date: d, kind: 'expense', amount: 1000000, account_id: 'card' }]);
    out.lossTook = render([{ id: '6', op_date: d, kind: 'expense', amount: 1000000, account_id: 'card' },
      { id: '7', op_date: d, kind: 'owner_out', amount: 100000, account_id: 'card', owner_id: 'a' }]);
    out.lossIn = render([{ id: '6', op_date: d, kind: 'expense', amount: 1000000, account_id: 'card' },
      { id: '8', op_date: d, kind: 'owner_in', amount: 200000, account_id: 'card', owner_id: 'a' }]);
    return out;
  });
  const M = U.main;
  ok('Мираншах: доля 1 375 000 — «Может ещё взять» 1 375 000 — «Своё ещё не забирал»',
    M.a.due === '1 375 000' && M.a.lbl === 'Может ещё взять' && M.a.val === '1 375 000' && M.a.hint === 'Своё ещё не забирал', M.a);
  ok('Нур-Ислам: «Взял сверх доли» 625 000 — «Вычтется из его будущей доли прибыли»',
    M.n.lbl === 'Взял сверх доли' && M.n.val === '625 000' && M.n.hint === 'Вычтется из его будущей доли прибыли', M.n);
  ok('второго сравнения нет: ни «доли изъятий», ни «взять ещё», ни «Агентство должно»',
    !/доли изъятий/.test(M.txt) && !/взять ещё/.test(M.txt) && !/Агентство должно/.test(M.txt) && !/[Пп]ричитается/.test(M.txt), M.txt.slice(0, 300));
  ok('забрал свои 1 375 000 — «Может ещё взять» 0, «Забрал всё, что ему положено»',
    U.took.a.lbl === 'Может ещё взять' && U.took.a.val === '0' && U.took.a.hint === 'Забрал всё, что ему положено', U.took.a);
  ok('убыток −1 000 000, никто не брал: доля −500 000, «Доля убытка» 500 000, «Прибыли пока нет — брать нечего»',
    U.loss.a.due === '−500 000' && U.loss.a.lbl === 'Доля убытка' && U.loss.a.val === '500 000' && U.loss.a.hint === 'Прибыли пока нет — брать нечего'
    && !/сверх доли/.test(U.loss.txt), U.loss.a);
  ok('убыток и взял 100 000 — «Взял сверх доли» 100 000, а не 600 000; «доля убытка 500 000» подсказкой',
    U.lossTook.a.lbl === 'Взял сверх доли' && U.lossTook.a.val === '100 000' && /доля убытка 500 000/.test(U.lossTook.a.hint), U.lossTook.a);
  ok('убыток, вклад 200 000, ничего не брал — «Доля убытка» 500 000 (сама доля, без второго числа)',
    U.lossIn.a.lbl === 'Доля убытка' && U.lossIn.a.val === '500 000', U.lossIn.a);
  ok('без ошибок на странице', errs.length === 0, errs);
  await b.close();
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
