/* probe_once — одно нажатие, одна запись. Владелец 02.01.2027: окно нового проекта не закрылось, он нажал ещё раз, и проектов стало два.
   Стенд — демо-кабинет с медленной базой: пока первая запись идёт, жмём второй раз. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x).slice(0, 500) : '')); } };
(async () => {
  const b = await chromium.launch(), errs = [], p = await (await b.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'ru-RU', timezoneId: 'Asia/Tashkent' })).newPage();
  p.on('pageerror', e => errs.push(String(e).slice(0, 200))); p.setDefaultTimeout(9000); const wait = ms => p.waitForTimeout(ms);
  await p.goto('http://127.0.0.1:8897/index.html?demo', { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => document.getElementById('app-ag').classList.contains('on') && PROJECTS.length > 3 && TEAM.length > 3, null, { timeout: 25000 }); await wait(1000);
  await p.evaluate(() => { window.__t = []; const t0 = toast; toast = window.toast = m => { __t.push(String(m)); return t0(m); }; });

  console.log('[1] наш проект');
  await p.evaluate(() => { const f = SB.from.bind(SB); SB.from = t => { const q = f(t); if (t === 'projects') { const i = q.insert.bind(q); q.insert = r => { window.__ins = (window.__ins || 0) + 1; return i(r); }; } return q; };
    const all = tLoadAll; window.tLoadAll = tLoadAll = async r => { await new Promise(x => setTimeout(x, 900)); return all(r); }; });      // после записи кабинет ещё секунды перечитывает базу
  await p.evaluate(() => { openNewProject(); }); await wait(500);
  const own = await p.evaluate(() => { const e = document.getElementById('npw-own'); if (!e) return false; if (!window.NP_OWN) e.querySelectorAll('button')[1].click(); return !!window.NP_OWN; }); await wait(400);
  const n0 = await p.evaluate(() => DEMO_DB.projects.length);
  const now = await p.evaluate(() => { document.getElementById('np-name').value = 'DeTroyd Smart'; npSaveProject(); return { shut: !document.getElementById('ov-pd2').classList.contains('on'), said: __t.slice(-1)[0] }; });
  ok('отметка «Наш проект» включилась', own); ok('окно закрылось в тот же миг', now.shut); ok('сразу сказано, что проект создаётся', /Создаём проект/.test(now.said || ''), now);
  await p.evaluate(() => { tProvisionClient({ own: true, full_name: 'DeTroyd Smart', project: { name: 'DeTroyd Smart' } }); });
  await p.waitForFunction(() => __t.some(x => /Наш проект создан/.test(x)), null, { timeout: 20000 });
  const r = await p.evaluate(() => ({ n: DEMO_DB.projects.length, mine: DEMO_DB.projects.filter(x => x.name === 'DeTroyd Smart').length, ins: window.__ins, done: __t.filter(x => /Наш проект создан/.test(x)).length }));
  ok('проект один, хотя просили дважды', r.n === n0 + 1 && r.mine === 1 && r.ins === 1 && r.done === 1, r);
  await wait(300); ok('после создания замок снят: второй проект с другим именем заводится', await p.evaluate(async () => { const k = DEMO_DB.projects.length; await tProvisionClient({ own: true, full_name: 'DTR SYSTEM', project: { name: 'DTR SYSTEM' } }); return DEMO_DB.projects.length === k + 1; }));

  console.log('[2] остальные окна, где форма ждёт ответа');
  const twice = async (name, open, fill, save, fn) => { const o = await p.evaluate(async ([open, fill, save, fn]) => { const real = window[fn]; let k = 0; window[fn] = async () => { k++; await new Promise(r => setTimeout(r, 500)); return 'id1'; }; const E = s => (0, eval)('(async()=>{' + s + '})()');
      try { await E(open); await new Promise(r => setTimeout(r, 400)); await E(fill); await E(save); await E(save); await new Promise(r => setTimeout(r, 1200)); } finally { window[fn] = real; try { finClose(); } catch (e) { } try { pd2Close(); } catch (e) { } } return { k, t: __t.slice(-3) }; }, [open, fill, save, fn]); ok(name + ': два нажатия, одна запись', o.k === 1, o); };
  const set = (id, v) => `{const e=document.getElementById('${id}');if(e){e.value='${v}';}}`;
  await p.evaluate(() => agNav('finance')); await wait(1500);
  await twice('счёт', 'finAccEdit()', set('fnx-a-nm', 'Касса'), 'finAccSave()', 'tFinSaveAcc');
  await twice('партнёр', 'finOwnerEdit()', set('fnx-w-nm', 'Мираншах') + set('fnx-w-pc', '10'), 'finOwnerSave()', 'tFinSaveOwner');
  await twice('сверка остатка', 'finRecOpen((_FX().accounts||[])[0].id)', set('fnx-rc-am', '1234567') + set('fnx-rc-nt', 'пересчитали'), 'finRecSave()', 'tFinSaveOp');
  const pf = await p.evaluate(async () => { let k = 0; const f = SB.from; SB.from = t => { if (t === 'project_services') k++; return f(t); }; openProjFinance(PROJECTS[0].id); await new Promise(r => setTimeout(r, 400)); k = 0; const a = saveProjFinance(); const first = k; saveProjFinance(); saveProjFinance(); const n = k; await a; SB.from = f; return { first, n }; });
  ok('финансы проекта: услуги переписываются один раз', pf.first === 1 && pf.n === 1, pf);
  const one = await p.evaluate(async () => { let k = 0; const bad = () => { k++; return Promise.reject(new Error('x')); }; await oneGo('z', bad).catch(() => { }); await oneGo('z', bad).catch(() => { }); return k; });
  ok('запись не удалась — можно нажать ещё раз', one === 2, one);
  ok('ошибок на странице нет', !errs.length, errs); await b.close();
  console.log(`\n${pass} ok · ${fail} fail`); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('CRASH ' + e); process.exit(1); });
