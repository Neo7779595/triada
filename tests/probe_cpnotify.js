/* probe_cpnotify — клиент решил по контент-плану: команда видит это в «Событиях», а отправивший план получает одно сообщение в Telegram.
   На бумаге: клиент одобрил строки r1, r2, r3, у r2 передумал — на правки «Сменить фото»; r3 снял. Итог: одобрено 1, на правки 1 — одно сообщение. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
(async () => {
  const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: 1300, height: 900 } })).newPage(), errs = []; p.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await p.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => typeof clCpSave === 'function' && typeof ntfPoll === 'function');

  console.log('[A] клиент отмечает строки');
  const A = await p.evaluate(async () => {
    window.__up = []; window.__tg = []; window.toast = () => {}; window.tMe = () => ({ id: 'c1' });
    window.SB = { from: () => ({ upsert: async r => { __up.push(r); return window.__err ? { error: { message: 'нет связи' } } : { error: null }; } }) };
    window.tgStaffNotify = async (id, ev, d) => { __tg.push([id, ev, d]); return { ok: true }; }; window.clCpPatchDOM = () => {};
    window.CLP = { id: 'p1', name: 'DeTroyd Smart' }; const sh = { sheet_id: 's1', name: 'Июль', shared_by: 'u1' }; window.CL_CP = { shares: [sh], cur: sh, appr: {} };
    await clCpSave('r1', { status: 'approved' }); await clCpSave('r2', { status: 'approved' }); await clCpSave('r3', { status: 'approved' });
    await clCpSave('r2', { status: 'changes' }); await clCpSave('r2', { comment: 'Сменить фото' }); await clCpSave('r3', { status: 'pending' });
    const early = __tg.length; clCpFlush(); clCpFlush(); return { early, tg: __tg.slice(), up: __up.length }; });
  ok('каждое решение сразу в базе', A.up === 6, A.up);
  ok('сообщение не на каждую отметку, а одно', A.early === 0 && A.tg.length === 1, A);
  const m = (A.tg[0] || [])[2] || {};
  ok('адресат — кто отправил план', (A.tg[0] || [])[0] === 'u1' && A.tg[0][1] === 'client_decision');
  ok('в нём итог: одобрено 1, на правки 1, текст правки', m.title === 'Контент-план «Июль»: одобрено строк: 1, на правки строк: 1' && m.status === 'changes' && m.comment === 'Сменить фото' && m.entity === 'content_plan' && /t=content$/.test(m.link), m);
  const B = await p.evaluate(async () => { __tg.length = 0; await clCpSave('__sheet__', { status: 'approved' });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); delete document.visibilityState; const one = __tg.slice();
    __tg.length = 0; await clCpSave('r9', { status: 'approved' }); await clCpSave('r9', { status: 'pending' }); clCpFlush(); const none = __tg.length;
    window.__err = 1; const ce = console.error; console.error = () => {}; await clCpSave('r5', { status: 'approved' }); console.error = ce; clCpFlush(); return { one, none, bad: __tg.length }; });
  ok('клиент ушёл со страницы — сообщение уходит сразу, весь лист', B.one.length === 1 && B.one[0][2].title === 'Контент-план «Июль»: весь лист одобрен' && B.one[0][2].status === 'approved', B.one);
  ok('отметил и снял — сообщения нет', B.none === 0);
  ok('решение не сохранилось — сообщения нет', B.bad === 0);

  console.log('[B] «События» у команды');
  const C = await p.evaluate(async () => {
    const now = Date.now(), at = m => new Date(now - m * 60000).toISOString();
    window.LIVE = true; window.tMe = () => ({ id: 'u1', role: 'agency_owner', agency_id: 'AG' }); window.ME = window.tMe(); TEAM = []; PROJECTS = [{ id: 'p1', name: 'DeTroyd Smart', status: 'active', _cp: { sheets: [{ id: 's1', name: 'Июль' }] } }];
    const R = (row_id, status, comment, m) => ({ id: row_id, project_id: 'p1', sheet_id: 's1', row_id, status, comment, decided_at: at(m) });
    window.__q = []; const db = { content_approvals: [R('r1', 'approved', '', 9), R('r2', 'changes', 'Сменить фото', 7), R('r3', 'pending', '', 5)] };
    const from = t => { let cols = ''; const o = new Proxy({}, { get: (_, k) => k === 'then' ? f => { __q.push(t); f({ data: db[t] || [], error: null }); } : () => o }); return o; };
    window.SB = { from, channel: () => ({ on(e, f, h) { (window.__on = window.__on || []).push([f.table, h]); return this; }, subscribe() { return this; } }) };
    ntfReset(); NTF_SND.on = false; _ntfSince = at(60); await ntfPoll(true); const list = NTF.filter(e => /^ca\./.test(e.id)).map(e => [e.title, e.obj, e.sev, e.roles[0].v, e.tab]);
    await ntfPoll(true); const again = NTF.filter(e => /^ca\./.test(e.id)).length;
    _ntfCpRt({ eventType: 'UPDATE', new: R('r1', 'approved', '', 1), old: {} }); const live = NTF.filter(e => /^ca\./.test(e.id)).length;
    _ntfCpRt({ eventType: 'INSERT', new: Object.assign(R('r1', 'approved', '', 0), { project_id: 'чужой' }) }); const other = NTF.filter(e => /^ca\./.test(e.id)).length;
    await ntfWeekLoad(true); const all = ntfAll().filter(e => /ca\./.test(e.id)).length; return { list, again, live, other, all }; }).catch(e => ({ err: String(e) }));
  ok('согласование и правки в ленте, «снято» — нет', JSON.stringify(C.list) === JSON.stringify([['Клиент просит правки', 'Июль', 'crit', 'Сменить фото', 'content'], ['Клиент согласовал', 'Июль', 'info', 'строка плана', 'content']]), C);
  ok('повторный опрос не двоит', C.again === 2, C.again);
  ok('новое решение приходит вживую, чужой проект — нет', C.live === 3 && C.other === 3, [C.live, C.other]);
  ok('лента и неделя из базы не двоят', C.all === 3, C.all);
  ok('ошибок страницы нет', !errs.length, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail'); await b.close(); process.exit(fail ? 1 : 0);
})();
