/* Звук сообщения сотрудника: звучит входящее, молчит своё, прочитанное и старое; слушается настроек */
const { chromium } = require('playwright'); let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x).slice(0, 600) : '')); } };
(async () => {
  const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: 1440, height: 900 }, timezoneId: 'Asia/Tashkent' })).newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://127.0.0.1:8897/?demo', { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => typeof DM !== 'undefined' && DM.on && DM.loaded && DM.people.length > 2, null, { timeout: 40000 }); await p.waitForTimeout(800); await p.keyboard.press('Shift');  await p.mouse.click(720, 3);   /* звук браузер пускает только после жеста */
  const R = await p.evaluate(async () => {
    const me = String(dmMe().id), A = String(DM.people.find(x => String(x.id) !== me).id), P = [], o = {}; window.ntfPlay = (k, v) => P.push([k, v == null ? null : +v.toFixed(3)]);
    const mk = x => Object.assign({ id: crypto.randomUUID(), from_id: A, to_id: me, kind: 'msg', body: 'Макет готов', place: null, reply_to: null, via: 'app', tg_state: 'sent', created_at: new Date().toISOString(), read_at: null, ack_at: null }, x);
    const go = (k, f) => { DM.snd = 0; localStorage.removeItem('dm-snd'); P.length = 0; f(); o[k] = JSON.stringify(P); };
    DM.wins = []; dmClose(); NTF_SND = { on: true, vol: .5, tone: 'dtr1', critTone: 'dtr2', critOnly: false, quiet: '', ev: {}, kinds: {} };
    let m = mk(); go('in', () => dmLive({ new: m })); go('same', () => dmLive({ new: Object.assign({}, m, { tg_state: 'seen' }) })); go('tg', () => dmLive({ new: mk({ via: 'tg' }) }));
    go('mine', () => dmLive({ new: mk({ from_id: me, to_id: A }) })); go('read', () => dmLive({ new: mk({ read_at: new Date().toISOString() }) })); go('old', () => dmLive({ new: mk({ created_at: new Date(Date.now() - 36e5).toISOString() }) }));
    go('pack', () => { for (let i = 0; i < 4; i++) dmLive({ new: mk() }); }); go('tab', () => { const t = mk(); localStorage.setItem('dm-snd', t.id + '|0'); dmLive({ new: t }); }); go('tab2', () => { localStorage.setItem('dm-snd', 'x|' + Date.now()); dmLive({ new: mk() }); });
    NTF_SND.ev.msg = ''; go('kind', () => dmLive({ new: mk() })); delete NTF_SND.ev.msg; NTF_SND.on = false; go('off', () => dmLive({ new: mk() })); NTF_SND.on = true; NTF_SND.critOnly = true; go('crit', () => dmLive({ new: mk() })); NTF_SND.critOnly = false;
    { const H = new Date().getHours(); NTF_QUIET.zz = 'zz'; NTF_SND.quiet = H + '-' + (H + 1); go('quiet', () => dmLive({ new: mk() })); NTF_SND.quiet = ''; } NTF_SND.ev.msg = 'dtr7'; go('tone', () => dmLive({ new: mk() })); dmOpen(A); await new Promise(r => setTimeout(r, 200)); go('here', () => dmLive({ new: mk() })); o.foc = document.hasFocus(); dmClose(); delete NTF_SND.ev.msg;
    /* живая связь пропала: сообщение принёс опрос */
    const row = mk(), from = SB.from; SB.from = () => ({ select: () => ({ order: () => ({ limit: async () => ({ data: [row], error: null }) }) }) }); DM.snd = 0; localStorage.removeItem('dm-snd'); P.length = 0; await dmLoad(); await dmLoad(); SB.from = from; o.poll = JSON.stringify(P); return o;
  });
  ok('коллега написал — звучит один раз', R.in === '[["dtr2",0.5]]', R.in); ok('обновление того же сообщения не звучит', R.same === '[]', R.same); ok('ответ из Telegram тоже звучит', R.tg === '[["dtr2",0.5]]', R.tg);
  ok('своё, прочитанное и старое молчат', R.mine === '[]' && R.read === '[]' && R.old === '[]', R); ok('пачка сообщений — один звук', R.pack === '[["dtr2",0.5]]', R.pack); ok('прозвучало в другой вкладке — здесь тихо', R.tab === '[]' && R.tab2 === '[]', [R.tab, R.tab2]);
  ok('выключатели: свой, общий, «только важные» и тихие часы', R.quiet === '[]' && R.kind === '[]' && R.off === '[]' && R.crit === '[]', R); ok('своя мелодия', R.tone === '[["dtr7",0.5]]', R.tone); ok('разговор открыт — вполголоса', R.here === (R.foc ? '[["dtr7",0.25]]' : '[["dtr7",0.5]]'), [R.here, R.foc]);
  ok('пришло без живой связи, опросом, — звучит один раз', R.poll === '[["dtr2",0.5]]', R.poll);
  /* настройки: у каждого события своя мелодия */
  const S = await p.evaluate(async () => {
    const P = [], w = () => new Promise(r => setTimeout(r, 120)), q = k => document.querySelector('#ntf-panel .ntf-ev[data-ev="' + k + '"]'), sel = k => q(k).querySelector('select'), pick = (k, v) => { const s = sel(k); s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); }, o = {};
    window.ntfPlay = k => P.push(k); ntfMount(); ntfOpen(); ntfView('set'); await w(); const rows = () => [...document.querySelectorAll('#ntf-panel .ntf-evl .ntf-ev')].map(e => e.dataset.ev);
    o.rows = rows().join(); o.mix = [sel('task').value, sel('pub').value, sel('stage').value]; o.dd = [...document.querySelectorAll('#ntf-panel .ntf-ev select')].every(s => s.nextElementSibling && s.nextElementSibling.classList.contains('ddx-btn'));
    ntfEvOpen('task'); o.sub = rows().filter(k => /^task\./.test(k)).length; P.length = 0; pick('task.review', 'dtr5'); o.one = [P.join(), _ntfToneFor({ kind: 'task', st: 'review', sev: 'info' }), _ntfToneFor({ kind: 'task', st: 'done', sev: 'info' })]; o.foc = !!(document.activeElement && document.activeElement.closest('[data-ev="task.review"]'));
    pick('task', 'dtr4'); o.all = [...new Set(ntfEvKeys('task').map(ntfTone))].join(); pick('task.done', ''); o.no = [ntfSndAllowed({ kind: 'task', st: 'done', sev: 'info', self: 1 }), ntfSndAllowed({ kind: 'task', st: 'active', sev: 'info', self: 1 }), ntfSndAllowed({ kind: 'task', st: 'done', sev: 'crit' })]; o.mix2 = sel('task').value;
    const sv = JSON.parse(localStorage.getItem(_ntfK('snd'))); ntfSndLoad(); o.saved = JSON.stringify(sv.ev) === JSON.stringify(NTF_SND.ev) && NTF_SND.ev['task.done'] === '';
    pick('stage.create' && 'member', 'dtr1'); o.each = NTF_EVG.flatMap(g => ntfEvKeys(g[0])).every((k, i) => { const v = 'dtr' + (i % 7 + 1); ntfEvSet(k, v); return ntfTone(k) === v; });
    o.kinds = [['stage', 'create'], ['stage', 'status'], ['stage', 'done'], ['project', 'create'], ['project', 'status'], ['project', 'done'], ['report', 'publish'], ['content', 'publish'], ['brief', 'publish'], ['member', 'person'], ['task', 'status'], ['task', 'create']].map(([k, e]) => ntfEvOf({ kind: k, evt: e, sev: 'info' })).join();
    ntfEvReset(); pick('stage', 'dtr1'); pick('def', 'dtr5'); o.keep = ntfTone('stage.create') + ntfTone('project.create'); { const k = _ntfK('snd'), v = localStorage.getItem(k); NTF_SND.quiet = '22-8'; localStorage.removeItem(k); ntfSndLoad(); o.fresh = NTF_SND.quiet + Object.keys(NTF_SND.ev).length + ntfTone('def'); localStorage.setItem(k, v); ntfSndLoad(); }
    ntfEvReset(); o.back = ntfTone('task.done') + ntfTone('stage.create') + ntfTone('crit') + Object.keys(NTF_SND.ev).length; o.link = !document.querySelector('.ntf-evh button');
    ntfSndMode('crit'); o.crit = rows().join() + NTF_SND.critOnly; ntfSndMode('off'); o.off = rows().length + '' + NTF_SND.on; ntfSndMode('all'); o.on = NTF_SND.on && !NTF_SND.critOnly;
    NTF_SND.quiet = '22-8'; const at = h => ntfQuiet(new Date(2027, 0, 2, h, 30)); o.q = [21, 22, 3, 7, 8, 12].map(at).join(); NTF_SND.quiet = '';
    localStorage.setItem(_ntfK('snd'), JSON.stringify({ on: true, vol: .4, tone: 'dtr6', critTone: 'dtr2', critOnly: false, kinds: { stage: false, brief: false, task: true } })); ntfSndLoad(); o.old = [ntfTone('stage.create'), ntfTone('pub.brief'), ntfTone('pub.report'), ntfTone('task.active'), ntfTone('project.create'), ntfTone('def')].join('|'); return o; });
  ok('коротко: десять строк, группы с разными мелодиями так и подписаны', S.rows === 'msg,task,stage,project,pub,client,member,timer,crit,def' && S.mix.join() === '*,dtr4,*' && S.dd, S);
  ok('группа раскрывается, одному событию — своя мелодия, её сразу слышно', S.sub === 5 && S.one.join() === 'dtr5,dtr5,dtr3' && S.foc, S);
  ok('выбор у группы — для всех её событий; «Без звука» молчит, важное всё равно звучит', S.all === 'dtr4' && S.no.join() === 'false,true,true' && S.mix2 === '*' && S.saved, S);
  ok('свою мелодию можно поставить каждому событию', S.each && S.kinds === 'stage.create,stage.status,stage.done,project.create,project.status,project.done,pub.report,pub.content,pub.brief,member,client,task.new', S);
  ok('выбранное не меняется вслед за «Остальным»; новому человеку чужие настройки не достаются', S.keep === 'dtr1dtr5' && S.fresh === '0dtr1', [S.keep, S.fresh]);
  ok('«Вернуть стандартные» возвращает задуманное', S.back === 'dtr3dtr1dtr20' && S.link, S); ok('режимы: только важные — одна строка, выключен — ни одной', S.crit === 'crittrue' && S.off === '0false' && S.on, S);
  ok('тихие часы через полночь', S.q === 'false,true,true,true,false,false', S.q); ok('прежние настройки сохранились: выключенные типы молчат, своя основная мелодия осталась', S.old === '||dtr4|dtr1|dtr6|dtr6', S.old);
  if (process.env.SHOT) { await p.evaluate(() => { ntfEvReset(); NTF_SND.vol = .5; ntfEvOpen('task'); }); await p.waitForTimeout(500); await p.screenshot({ path: process.env.SHOT, clip: { x: 960, y: 0, width: 480, height: 900 } }); }
  ok('ошибок страницы нет', !errs.length, errs.slice(0, 3)); console.log('\n' + pass + ' ok · ' + fail + ' fail'); await b.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('CRASH ' + e.message.slice(0, 300)); process.exit(1); });
