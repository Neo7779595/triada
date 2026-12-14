/* probe_finownform — вклад и изъятие совладельца в форме видит только тот, кому видны совладельцы (2026-12-13).

   База (миграция 20261213050000) не записывает owner_in / owner_out тому, кому совладельцы не видны. Форма
   операции говорит то же самое заранее, а не сырым отказом после «Записать».
   «Правит финансы» (member, finance.edit без partners): в «Пришло» нет «Вклад собственника», в «Ушло» нет
   «Изъятие собственником»; остальные виды на месте: «Пришло» — Оплата клиента, Аванс вперёд, Вернули наш долг,
   Заём получен (4); «Ушло» — Расход, Возврат клиенту, Дали в долг, Платёж по займу (4).
   «Правит и видит совладельцев» (partners) и владелец — оба вида есть: «Пришло» 5, «Ушло» 5. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1400, height: 950 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1400);

  const U = await page.evaluate(async () => {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    window.FINX = { ready: true, accounts: [{ id: 'card', name: 'Карта', kind: 'card', opening_balance: 0 }], ops: [] };
    window.FINP = []; window.FINO = []; window.FINE = []; window.FINM = [];
    const kinds = async (me) => { window.__me = me; window.tMe = () => window.__me; window.ME = me;
      const r = {}; for (const g of ['in', 'out']) { finOpOpen(g === 'in' ? 'income' : 'expense'); await sleep(40);
        r[g] = Array.from(document.querySelectorAll('.fnx-kinds .fnv-ok')).map(x => x.textContent.trim()); finClose(); await sleep(20); }
      return r; };
    return {
      ed: await kinds({ id: 'u3', role: 'member', agency_id: 'AG', permissions: { finance: { view: true, edit: true } } }),
      pt: await kinds({ id: 'u7', role: 'member', agency_id: 'AG', permissions: { finance: { view: true, edit: true, partners: true } } }),
      ow: await kinds({ id: 'u1', role: 'agency_owner', agency_id: 'AG' }) };
  });

  ok('«Правит финансы»: в «Пришло» нет «Вклад собственника» — 4 вида', !U.ed.in.includes('Вклад собственника') && U.ed.in.length === 4, U.ed.in);
  ok('«Правит финансы»: в «Ушло» нет «Изъятие собственником» — 4 вида', !U.ed.out.includes('Изъятие собственником') && U.ed.out.length === 4, U.ed.out);
  ok('«Правит и видит совладельцев»: оба вида есть — 5 и 5',
    U.pt.in.includes('Вклад собственника') && U.pt.out.includes('Изъятие собственником') && U.pt.in.length === 5 && U.pt.out.length === 5, U.pt);
  ok('владелец: оба вида есть — 5 и 5', U.ow.in.length === 5 && U.ow.out.length === 5 && U.ow.in.includes('Вклад собственника'), U.ow);
  ok('без ошибок на странице', errs.length === 0, errs);
  console.log(`\nИТОГО ${pass} ok · ${fail} fail`);
  await b.close(); process.exit(fail ? 1 : 0);
})();
