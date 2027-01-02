/* probe_tmove — «Звук карточки»: перенос и создание задачи звучат каждый раз и сразу, у каждой колонки своя мелодия.
   Посчитано на бумаге: ожидание и новая задача — DTR SONG 7, в работе — 1, на утверждении — 6, готово — 3.
   База в пробе отвечает с задержкой 700 мс, realtime присылает на перенос два события (задача и её история):
   один перенос = один звук, и он раньше ответа базы. Подменены клиент Supabase, база Планёрки (op_fake) и проигрыватель. */
const { chromium } = require('playwright');
const { NOW, OP_FAKE } = require('./op_fake');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

const REC = () => { window.__snd = []; window.ntfPlay = k => { window.__snd.push(k); };
  localStorage.removeItem('ntf_snd_AG'); ntfSndLoad(); };

const setup = () => {
  window.LIVE = false; window.__toasts = []; window.toast = t => window.__toasts.push(String(t));
  window.tMe = () => ({ id: 'u1', full_name: 'Нур-Ислам', role: 'agency_owner', agency_id: 'AG' }); window.ME = window.tMe();
  window.__lag = 700; window.__deny = false; window.__rpc = [];
  const later = v => new Promise(r => setTimeout(() => r(v), window.__lag));
  window.SB.rpc = (fn, a) => { window.__rpc.push(fn); return later(window.__deny ? { data: null, error: { message: 'no_edit_permission' } } : { data: [], error: null }); };
  window.SB.from = t => { const q = {}; let ins = null;
    ['select', 'order', 'eq', 'in', 'gte', 'lte', 'gt', 'lt', 'limit', 'range', 'not', 'is', 'single', 'update'].forEach(k => { q[k] = () => q; });
    q.insert = r => { ins = r; return q; };
    q.then = (r, j) => later(window.__deny ? { data: null, error: { message: 'нет связи' } } : { data: ins && t === 'project_tasks' ? Object.assign({ id: 'new1', created_at: new Date().toISOString() }, ins) : [], error: null }).then(r, j);
    return q; };
  PROJECTS.length = 0;
  PROJECTS.push({ id: 'p1', name: 'DeTroyd Smart', status: 'active', _stages: [], _tasks: ['t1', 't2'].map(id => ({ id, project_id: 'p1', title: 'Съёмка ' + id, status: 'wait', assignee_id: 'u1', assignees: ['u1'], time_spent: 0 })) });
  pdIdx = 0; window.tLoadProjectWork = async () => {};
  NTF = []; NTF_READ = {}; _ntfStatus = { t1: 'wait', t2: 'wait' };
  let hist = Date.now();
  window.__rtU = (id, st) => _ntfTaskUpd({ eventType: 'UPDATE', new: { id, title: 'Съёмка ' + id, project_id: 'p1', status: st, assignee_id: 'u1' } });
  window.__rtH = (id, from, st, by) => { hist = Math.max(hist + 1, Date.now()); _ntfTaskHist({ eventType: 'INSERT', new: { task_id: id, project_id: 'p1', old_status: from, new_status: st, changed_by: by, created_at: new Date(hist).toISOString() } }); };
};

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, timezoneId: 'Asia/Tashkent' });
  const errs = [];
  const open = async () => { const p = await ctx.newPage(); p.on('pageerror', e => errs.push(String(e).slice(0, 200)));
    await p.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(1200); return p; };
  let page = await open();
  await page.evaluate(setup); await page.evaluate(REC);

  console.log('\n[A] доска проекта');
  const A = await page.evaluate(async () => { const out = {};
    const drop = st => { __snd.length = 0; _pkDrag = 't1'; pkDrop({ preventDefault() {}, target: { closest: () => null } }, st); return __snd.slice(); };
    const idle = () => new Promise(r => setTimeout(r, 800));
    out.active = drop('active'); out.t = __toasts.slice(-1)[0]; out.feed = NTF.filter(e => e.id === 't.st.t1.active').length; await idle();
    out.done = drop('done'); await idle(); out.wait = drop('wait'); await idle();
    out.again = drop('done'); await idle();
    __snd.length = 0; window.tTaskMove('t1', 'review', { review_kind: 'pm', review_by: 'u2' }); out.review = __snd.slice(); await idle();
    __snd.length = 0; window.tTaskMove('t1', 'active'); window.tTaskMove('t2', 'done'); out.two = __snd.slice(); await idle();
    return out; });
  ok('«В работе» звучит сразу, до ответа базы, — DTR SONG 1', A.active.join() === 'dtr1', A.active);
  ok('на экране — колонка и название: «В работе · Съёмка t1»', A.t === 'В работе · Съёмка t1', A.t);
  ok('в ленте событие есть сразу', A.feed === 1, A.feed);
  ok('«Готово» — DTR SONG 3', A.done.join() === 'dtr3', A.done);
  ok('«Ожидание» — DTR SONG 7', A.wait.join() === 'dtr7', A.wait);
  ok('второй раз в ту же колонку — звучит снова', A.again.join() === 'dtr3', A.again);
  ok('«На утверждении» — DTR SONG 6', A.review.join() === 'dtr6', A.review);
  ok('две карточки подряд — звучат обе', A.two.join() === 'dtr1,dtr3', A.two);

  console.log('\n[B] эхо сервера и чужие переносы');
  await page.evaluate(setup); await page.evaluate(() => { TMV.mk = []; TMV.last = {}; __snd.length = 0; });
  const B = await page.evaluate(async () => { const out = {}, take = () => { const x = __snd.slice(); __snd.length = 0; _ntfLastSnd = 0; return x.join(); }; __lag = 0;
    const seq = [['wait', 'active'], ['active', 'wait'], ['wait', 'active']];
    for (const [, st] of seq) await window.tTaskMove('t1', st);
    out.mine = take();
    for (const [f, st] of seq) { __rtU('t1', st); __rtH('t1', f, st, 'u1'); _ntfLastSnd = 0; }
    out.echo = take(); out.cards = NTF.length;
    __rtU('t1', 'done'); out.other = take(); __rtH('t1', 'active', 'done', 'u2'); out.otherH = take();
    out.who = NTF.find(e => e.id === 't.st.t1.done').roles[0].k; ntfRead('t.st.t1.done');
    __rtH('t1', 'done', 'wait', 'u2'); out.hFirst = take(); __rtU('t1', 'wait'); out.hThenU = take();
    __rtU('t1', 'done'); out.other2 = take(); out.unread = !NTF_READ['t.st.t1.done']; const n = NTF.filter(e => e.id === 't.st.t1.done').length; out.n = n;
    return out; });
  ok('три быстрых переноса — три звука', B.mine === 'dtr1,dtr7,dtr1', B.mine);
  ok('эхо сервера о них — ни одного лишнего', B.echo === '', B.echo);
  ok('в ленте по одной записи на колонку — две', B.cards === 2, B.cards);
  ok('перенёс коллега — звучит мелодия колонки, один раз', B.other === 'dtr3' && B.otherH === '', B);
  ok('история дописала, кто перенёс', B.who === 'Изменил', B.who);
  ok('история пришла раньше задачи — тоже один звук', B.hFirst === 'dtr7' && B.hThenU === '', B);
  ok('коллега перенёс туда же второй раз — звучит снова, запись одна и непрочитанная', B.other2 === 'dtr3' && B.unread && B.n === 1, B);

  console.log('\n[C] создание, отказ базы, настройки');
  await page.evaluate(setup); await page.evaluate(() => { TMV.mk = []; TMV.last = {}; __snd.length = 0; });
  const C = await page.evaluate(async () => { const out = {}; let q = window.tTaskAdd('p1', { title: 'Новая', status: 'wait' });
    out.now = __snd.join(); await q; const row = { id: 'new1', title: 'Новая', project_id: 'p1', status: 'wait', created_by: 'u1', created_at: new Date().toISOString() };
    _ntfLastSnd = 0; _ntfTaskNew({ eventType: 'INSERT', new: row }); out.echo = __snd.join(); out.feed = NTF.filter(e => e.id === 't.new.new1').length;
    _ntfTaskNew({ eventType: 'INSERT', new: Object.assign({}, row, { id: 'n2', created_by: 'u2' }) }); out.other = __snd.join();
    __deny = true; __lag = 0; await window.tTaskMove('t1', 'done'); out.gone = !NTF.some(e => e.id === 't.st.t1.done') && !TMV.mk.some(m => m.id === 't1'); __deny = false;
    __snd.length = 0; NTF_SND.on = false; await window.tTaskMove('t2', 'active'); out.off = __snd.length; NTF_SND.on = true;
    NTF_SND.kinds.task = false; await window.tTaskMove('t2', 'done'); out.kind = __snd.length; NTF_SND.kinds = {}; return out; });
  ok('создание звучит сразу — DTR SONG 7', C.now === 'dtr7', C);
  ok('эхо о созданной молчит, в ленте она одна', C.echo === 'dtr7' && C.feed === 1, C);
  ok('задачу создал коллега — звучит', C.other === 'dtr7,dtr7', C);
  ok('база отказала — записи о переносе в ленте нет', C.gone, C);
  ok('звук выключен целиком или для задач — тишина', C.off === 0 && C.kind === 0, C);

  console.log('\n[C2] отказы, гонки, перезагрузка');
  await page.evaluate(setup); await page.evaluate(() => { TMV.mk = []; TMV.last = {}; __snd.length = 0; });
  const F = await page.evaluate(async () => { const out = {}, take = () => { const x = __snd.join(); __snd.length = 0; _ntfLastSnd = 0; return x; }; __lag = 0;
    const T = PROJECTS[0]._tasks[0], ev = () => NTF.find(e => e.id === 't.st.t1.done');
    __rtH('t1', 'active', 'done', 'u2'); ntfRead('t.st.t1.done'); T.status = 'active'; take();
    __deny = true; await window.tTaskMove('t1', 'done'); __deny = false; out.kept = !!ev() && ev().actor === 'u2' && !!NTF_READ['t.st.t1.done']; take();
    T.status = 'wait'; await window.tTaskMove('t1', 'active'); TMV.mk = []; TMV.last = {}; ntfSave(); NTF = []; ntfLoad(); take(); __rtH('t1', 'wait', 'active', 'u1'); out.f5 = take();
    _ntfStatus = {}; T.status = 'wait'; await window.tTaskMove('t1', 'active'); take(); __rtU('t1', 'active'); __rtU('t1', 'wait'); take(); __rtU('t1', 'active'); out.old = take();
    const old = SB.rpc; SB.rpc = async () => { __rtU('t2', 'active'); return { data: { ok: true }, error: null }; };
    TMV.mk = []; TMV.last = {}; PROJECTS[0]._tasks[1].status = 'review'; _ntfStatus.t2 = 'review'; await pkReturnGo('t2', false); out.race = take(); SB.rpc = old;
    const mk = (id) => ({ id, title: id, project_id: 'p1', status: 'wait', created_by: 'u1', created_at: new Date().toISOString() });
    const a = tmvSay('', 'new'), b = tmvSay('', 'new'); take(); _ntfTaskNew({ eventType: 'INSERT', new: mk('A') }); tmvBorn(a, mk('A')); _ntfTaskNew({ eventType: 'INSERT', new: mk('B') }); tmvBorn(b, mk('B')); out.two = take();
    tmvSay('t1', 'wait', { force: true, project_id: 'p1' }); __snd.length = 0; ntfSound({ kind: 'task', sev: 'crit' }); out.crit = take();
    const h = (o, n, at) => _ntfTaskHist({ new: { task_id: 't9', project_id: 'p1', old_status: o, new_status: n, changed_by: 'u2', created_at: new Date(at).toISOString() } }), t0 = Date.now();
    _ntfStatus.t9 = 'wait'; __rtU('t9', 'active'); h('wait', 'active', t0); __rtU('t9', 'wait'); __rtU('t9', 'active'); take(); h('wait', 'active', t0); h('wait', 'active', t0 + 5); out.overlap = take();
    const three = async (deny) => { NTF = []; NTF_READ = {}; TMV.mk = []; TMV.last = {}; T.status = 'wait'; let n = 0; const o = SB.rpc;
      SB.rpc = async () => { const no = deny.indexOf(++n) >= 0; await new Promise(r => setTimeout(r, 20)); return no ? { data: null, error: { message: 'no_edit_permission' } } : { data: [], error: null }; };
      await Promise.all([window.tTaskMove('t1', 'active'), window.tTaskMove('t1', 'wait'), window.tTaskMove('t1', 'active')]); SB.rpc = o; take(); };
    await three([1]); __rtH('t1', 'wait', 'active', 'u1'); out.first = [take(), NTF.length]; await three([1, 2, 3]); out.none = NTF.length;
    const real = Date.now; NTF = []; Date.now = () => real() + 5000; await window.tTaskMove('t1', 'done'); await window.tTaskMove('t1', 'wait'); await window.tTaskMove('t1', 'done'); take();
    const h2 = (at, by) => _ntfTaskHist({ new: { task_id: 't1', project_id: 'p1', old_status: 'wait', new_status: 'done', changed_by: by, created_at: new Date(at).toISOString() } });
    h2(real(), 'u1'); h2(real() + 1, 'u1'); take(); h2(real() + 1000, 'u2'); out.skew = take(); Date.now = real; return out; });
  ok('база отказала — прежнее событие коллеги на месте, с автором и прочитанное', F.kept, F);
  ok('перенёс и перезагрузил страницу — история не звучит второй раз', F.f5 === '', F);
  ok('старая задача: своё эхо молчит, следующий перенос коллеги звучит', F.old === 'dtr1', F);
  ok('вернул с утверждения, эхо обогнало ответ базы — один звук', F.race === 'dtr1', F);
  ok('две задачи созданы подряд — эхо обеих молчит', F.two === '', F);
  ok('«Вас просят проверить» звучит и сразу после моего переноса', F.crit === 'dtr2', F);
  ok('старая строка истории, прочитанная опросом повторно, лишнего звука не даёт', F.overlap === '', F);
  ok('из трёх быстрых переносов база отвергла первый — запись третьего цела, его история молчит', F.first[0] === '' && F.first[1] === 2, F);
  ok('база отвергла все три — лента пуста', F.none === 0, F);
  ok('часы компьютера спешат на 5 с — перенос коллеги всё равно звучит', F.skew === 'dtr3', F);
  await page.close();

  console.log('\n[D] Планёрка');
  page = await open(); await page.evaluate(OP_FAKE, NOW); await page.waitForTimeout(500); await page.evaluate(REC);
  const D = await page.evaluate(async () => { const out = {}; let go; const hold = () => { __ioWait = __placeWait = new Promise(r => { go = r; }); };
    const mv = async (id, col) => { __snd.length = 0; __toasts = []; hold(); const p = opMove(id, col, null); await 0; const s = __snd.join(); go(); await p; return [s, __snd.join(), __toasts.join('|')]; };
    out.active = await mv('t1', 'c3'); out.done = await mv('t1', 'c5'); out.wait = await mv('t1', 'c1'); out.same = await mv('t1', 'c2'); out.again = await mv('t1', 'c5');
    out.proj = await mv('t4', 'c5');
    out.stay = await mv('t1', 'c5');
    __ioWait = __placeWait = null; __snd.length = 0; opRv = { id: 't2', col: 'c4', pos: 1, pid: '', was: 'c1' }; const p = opRvPick('t2', 'pm', 'u3'); out.review = __snd.join(); await p;
    __snd.length = 0; await opCreate({ kind: 'ag', title: 'Дело', col: 'c2', who: ['u1'] }); out.make = __snd.join();
    __snd.length = 0; await opCreate({ kind: 'pr', proj: 'p1', title: 'Задача', col: 'c1', who: ['u1'] }); out.makeP = __snd.join();
    __snd.length = 0; await opMove('t8', 'c1', null); out.no = __snd.join();
    _ntfTaskHist({ new: { task_id: 't4', project_id: 'p1', old_status: 'active', new_status: 'wait', changed_by: 'u2', created_at: new Date().toISOString() } }); __db.tasks.find(x => x.id === 't4').status = 'active'; await opLoad(true); __snd.length = 0;
    window.__placeFail = true; await opMove('t4', 'c2', null); window.__placeFail = false; out.half = [__snd.join(), NTF.some(e => e.id === 't.st.t4.wait')]; return out; });
  ok('дело агентства «В работе» — DTR SONG 1, до ответа базы и один раз', D.active[0] === 'dtr1' && D.active[1] === 'dtr1', D.active);
  ok('подсказка — имя колонки и дело: «В работе · Пакет документов к тендеру»', D.active[2] === 'В работе · Пакет документов к тендеру', D.active);
  ok('«Готово» — DTR SONG 3, ожидание — 7', D.done[0] === 'dtr3' && D.wait[0] === 'dtr7', D);
  ok('Inbox → «Сегодня» — статус тот же, но перенос звучит', D.same[0] === 'dtr7', D.same);
  ok('снова в «Готово» — звучит снова', D.again[0] === 'dtr3', D.again);
  ok('задача проекта с доски Планёрки — сразу и один раз', D.proj[0] === 'dtr3' && D.proj[1] === 'dtr3', D.proj);
  ok('поставили карточку на то же место — тишина', D.stay[1] === '', D.stay);
  ok('на проверку — DTR SONG 6', D.review === 'dtr6', D.review);
  ok('создали дело или задачу проекта — DTR SONG 7, один раз', D.make === 'dtr7' && D.makeP === 'dtr7', D);
  ok('статус база приняла, место — нет: уведомление остаётся', D.half[0] === 'dtr7' && D.half[1], D.half);
  ok('перенос не разрешён — звука нет', D.no === '', D.no);

  const S = await page.evaluate(() => { ntfMount(); ntfOpen(); ntfView('set'); ntfEvOpen('task'); return ['wait', 'active', 'review', 'done'].map(k => document.querySelector('.ntf-ev[data-ev="task.' + k + '"]')).map(x => x.querySelector('.nm').textContent + ' — ' + x.querySelector('select').selectedOptions[0].textContent); });
  ok('в настройках звука видно, какая колонка чем звучит', S.join('; ') === 'Ожидание — DTR SONG 7; В работе — DTR SONG 1; На утверждении — DTR SONG 6; Готово — DTR SONG 3', S);
  ok('ошибок на странице нет', errs.length === 0, errs);
  await b.close(); console.log(`\n${pass} ok · ${fail} fail`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
