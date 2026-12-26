/* probe_kitten — Нусайба, личный котёнок сотрудника в шапке кабинета агентства (docs/design/kitten.md).

   Проверяется то, что обещано: живёт только в кабинете агентства; одна кнопка и панель из четырёх вкладок; новость
   появляется у своей карточки и открывает именно её; молчит, пока человек печатает, тянет карточку или открыл окно;
   не прокручивает страницу сама; после «Позже» не повторяется; перерисовка раздела её не сбивает и ею не ломается;
   рыбки и покупки — только ответ базы (функции kitten_*); цены, уровни и наборы в кабинете — те же, что в миграции;
   без ответа базы остаются котёнок и новости; при выключенных анимациях ничего не движется; на телефоне нет сдвига.

   Подменяется только дверь наружу: SB.rpc('kitten_…') и OP_IO (память). */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const { NOW, OP_FAKE } = require('./op_fake');
const { setup } = require('./_fake_agency');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const STATE = { fish: 45, xp: 172, level: 5, look: { house: 'felt', food: 'dry', toy: 'ball', wear: 'none', coat: 'auto' }, freq: 'mid', got: 0, items: ['bow'],
  today: { closed: 1, wait: 1, cap: 5, news: 1, news_ok: false, feed: true, play: false, done: false, gift: false }, week: { n: 3, ready: false }, goal: { n: 4, target: 20 } };

(async () => {
  const b = await chromium.launch();
  const errs = [];
  const open = async (o = {}) => {
    const ctx = await b.newContext({ viewport: { width: o.w || 1440, height: 900 }, timezoneId: 'Asia/Tashkent', reducedMotion: o.still ? 'reduce' : 'no-preference' });
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(String(e).slice(0, 200)));
    await p.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(1000);
    await p.evaluate(setup, { projects: 3, tasks: 2, ops: 10 });
    await p.evaluate(({ st, base }) => { localStorage.clear(); window.__S = JSON.parse(JSON.stringify(st)); window.__rpc = [];
      SB.rpc = async (f, a) => { if (!/^kitten_/.test(f)) return { data: null, error: null }; __rpc.push([f, a || {}]); if (!base) return { data: null, error: { message: 'function not found' } };
        const S = __S; if (f === 'kitten_freq') S.freq = a.p_freq;
        if (f === 'kitten_buy') { if (S.fish < 40) return { data: null, error: { message: 'kitten_poor' } }; S.fish -= 40; S.items.push(a.p_item); S.look.food = a.p_item; }
        return { data: JSON.parse(JSON.stringify(S)), error: null }; };
      document.getElementById('page-login').classList.add('hidden'); }, { st: Object.assign({}, STATE, o.st), base: o.base !== false });
    return p;
  };
  /* Планёрка с образцом задач: у владельца t4 «срок сегодня в 15:00», t6 «сегодня в 18:00» */
  const board = async (p, sum) => { await p.evaluate(OP_FAKE, NOW); await p.evaluate(() => { OP.loaded = false; if (window.agNav) window.ME = Object.assign({}, tMe(), { agencyModules: { finance: true } }); const me = window.ME; window.tMe = () => me; agNav('planner'); KT.home(); }); await p.waitForTimeout(700);
    /* сводка дня приходит первой при любом уровне; где проверяем новости, она уже показана */
    if (!sum) await p.evaluate(() => { if (__S.level < 4) KT.told('sum'); }); };
  const peek = p => p.evaluate(() => { const w = document.querySelector('.kt-peek'), h = document.querySelector('.kt-hot'), s = document.querySelector('.kt-say:not(.kt-talk)');
    return { n: document.querySelectorAll('.kt-peek').length, tid: h && h.dataset.tid, say: s && s.querySelector('span').textContent, btns: s ? [...s.querySelectorAll('button')].map(b => b.textContent) : [], before: !!(w && h && w.nextElementSibling === h) }; });

  console.log('[А] цены, уровни и наборы');
  const sql = fs.readFileSync(path.join(__dirname, '../supabase/migrations/20261223100000_kitten.sql'), 'utf8');
  const good = [...sql.slice(sql.indexOf('function public._kitten_goods'), sql.indexOf('function public._kitten_sets')).matchAll(/\('(\w+)','(\w+)',(\d+|null),(\d)\)/g)].map(m => [m[2], m[1], m[3] === 'null' ? -1 : +m[3], +m[4]].join()).sort();
  let p = await open();
  const cat = await p.evaluate(() => { const G = KT.goods(); return { l: Object.keys(G.shop).flatMap(k => G.shop[k].map(i => [k, i[0], i[2], i[4] || 1].join())).sort(), n: Object.keys(G.shop).map(k => G.shop[k].length), need: G.NEED, cap: G.CAP, sets: G.SETS.map(s => [s[0], s[2], s[4].map(x => x[1]).join('+')].join()) }; });
  ok('в маркете 9 домиков, 8 кормов, 8 игрушек, 9 нарядов с «без наряда» и 5 окрасов', cat.n.join() === '9,8,8,9,5', cat.n);
  ok('каждая цена и каждый уровень в кабинете — те же, что в базе (39 товаров)', good.length === 39 && good.join('|') === cat.l.join('|'), [good.filter(x => !cat.l.includes(x)), cat.l.filter(x => !good.includes(x))]);
  ok('пороги уровней 0, 10, 40, 90, 170, 300 и предел 5 рыбок в день — как в базе', cat.need.join() === '0,10,40,90,170,300' && /array\[0, 10, 40, 90, 170, 300\]/.test(sql) && cat.cap === 5, cat);
  ok('наборы: «Кочевник» даёт песочный окрас, «Новый год» — золотой, состав как в базе',
    cat.sets.join('|') === 'nomad,sand,yurt+milk+camel+doppi|ny,gold,snow+cake+jingle+santa' && sql.includes("('nomad', 'sand', array['yurt','milk','camel','doppi']), ('ny', 'gold', array['snow','cake','jingle','santa'])"), cat.sets);

  console.log('[Б] шапка');
  await board(p);
  const H = await p.evaluate(() => { const d = document.getElementById('kt-den'), r = d.getBoundingClientRect(), t = document.querySelector('#app-ag .topbar2').getBoundingClientRect(), B = document.getElementById('kt-btn');
    return { n: document.querySelectorAll('#kt-den').length, inb: r.bottom <= t.bottom + 1 && r.right <= B.getBoundingClientRect().left + 1, h: Math.round(t.height), parts: ['.kt-house svg', '.kt-bowl svg', '.kt-toy svg', '.kt-kit svg'].every(s => d.querySelector(s)), btns: document.querySelectorAll('#app-ag .topbar2 .kt-btn').length, txt: B.textContent.trim(), cnt: B.querySelectorAll('.kt-n').length, news: KT.live().length, own: KT.state().S.fish, w: document.documentElement.scrollWidth <= innerWidth }; });
  ok('в шапке агентства домик, миска, игрушка и одна Нусайба; кнопок шапки не закрывает, высота шапки прежняя (60)', H.n === 1 && H.parts && H.inb && H.h === 60 && H.w, H);
  ok('кнопка одна: котик и сколько новостей требуют внимания; рыбок на ней нет — они в панели', H.btns === 1 && H.cnt === 1 && H.txt === (H.news ? String(H.news) : '') && H.own === 45, H);
  const fur = t => p.evaluate(t => { thSet(t); return getComputedStyle(document.querySelector('#kt-den .kt-kit')).getPropertyValue('--kt-fur').trim() || getComputedStyle(document.getElementById('kt-den')).getPropertyValue('--kt-fur').trim(); }, t);
  const light = await fur('light'), dark = await fur('dark');
  ok('на светлой теме она тёмная, на тёмной — белая', light === '#1B1A1D' && dark === '#F4F1EC', { light, dark });

  console.log('[В] новость у своей карточки');
  /* t5 «Созвон с юристом»: ответственный u2 (Мираншах), срок 13.12, сегодня 14.12 — просрочена на 1 день */
  const OV = await p.evaluate(() => { const o = window.tMe, base = o(), t5 = OP.tasks.find(t => t.id === 't5'), cr = t5.created_by;
    const as = (x, by) => { t5.created_by = by; window.tMe = () => Object.assign({}, base, x); const n = KT.scan().planner.find(n => n.id === 'over:t5'); return n ? n.say : null; };
    const r = { owner: as({}, 'u9'), pm: as({ id: 'u3', role: 'member', is_pm: true }, 'u9'), author: as({ id: 'u3', role: 'member' }, 'u3'), other: as({ id: 'u3', role: 'member' }, 'u9') };
    t5.created_by = cr; window.tMe = o; KT.scan(); return r; });
  const late = 'Просрочена на 1 день. Ответственный: Мираншах.';
  ok('чужую просроченную задачу видят руководитель, PM и тот, кто её поставил, — с именем ответственного', OV.owner === late && OV.pm === late && OV.author === late, OV);
  ok('рядовому сотруднику чужая просрочка не показывается', OV.other === null, OV);
  const OR = await p.evaluate(() => { const t5 = OP.tasks.find(t => t.id === 't5'), was = Object.assign({}, t5), ids = () => KT.live().filter(n => n.u).map(n => n.id); GI.google = { status: 'expired' }; KT.scan(); const l = ids();
    const say = () => { KT.scan(); return KT.live().filter(n => /:t5$/.test(n.id)).map(n => n.id + ' ' + n.say); };
    t5.assignee_id = null; t5.assignees = []; const none = say(); t5.assignee_id = 'u2'; t5.assignees = ['u2', 'u3']; const two = say();
    t5.status = 'review'; t5.review_started = new Date(Date.now() - 3 * 864e5).toISOString(); const rev = say(); Object.assign(t5, was); t5.review_started = was.review_started; GI.google = null; KT.scan(); return { l, none, two, rev }; });
  ok('срочное по порядку: своя t4, своя t6, отключённый Google и только потом чужая просрочка t5', OR.l.filter(i => /^(due:t4|due:t6|gi:google|over:t5)$/.test(i)).join() === 'due:t4,due:t6,gi:google,over:t5', OR.l);
  ok('без ответственного — «Ответственного нет», двое — «Ответственные: Мираншах, Стажёр»', /Ответственного нет\.$/.test(OR.none[0]) && /Ответственные: Мираншах, Стажёр\.$/.test(OR.two[0]), OR);
  ok('просроченная чужая задача на проверке 3 дня — одна новость, «ждёт проверки»', OR.rev.length === 1 && /^rev:t5 Ждёт проверки уже 3 дня/.test(OR.rev[0]), OR.rev);
  await p.evaluate(() => { __S.level = 3; KT.told('sum'); KT.home(); });
  await p.evaluate(() => { window.__sc = document.getElementById('content-ag').scrollTop; });
  await p.waitForFunction(() => document.querySelector('.kt-peek.in'), null, { timeout: 12000 }).catch(() => {});
  let k = await peek(p);
  ok('сама выглядывает из-за срочной задачи владельца t4 и говорит срок', k.n === 1 && k.tid === 't4' && k.before && /^Срок сегодня в 15:00/.test(k.say || ''), k);
  ok('в реплике две кнопки: «Открыть задачу» и «Позже»', k.btns.join() === 'Открыть задачу,Позже', k.btns);
  const R = await p.evaluate(async () => { opPaint(); await new Promise(r => setTimeout(r, 60)); return { n: document.querySelectorAll('.kt-peek').length, say: document.querySelectorAll('.kt-say').length, tid: (document.querySelector('.kt-hot') || {}).dataset?.tid, cards: document.querySelectorAll('.op-card').length, ids: new Set([...document.querySelectorAll('.op-card')].map(e => e.dataset.tid)).size }; });
  ok('доску перерисовали — Нусайба на том же месте в одном экземпляре, карточки не задвоились', R.n === 1 && R.say === 1 && R.tid === 't4' && R.cards === R.ids && R.cards > 5, R);
  await p.evaluate(() => { window.__opened = []; window.opOpen = id => { __opened.push(id); }; });
  await p.click('.kt-say button:not(.g)'); await p.waitForTimeout(300);
  const O = await p.evaluate(() => ({ o: window.__opened, modal: !!document.querySelector('.ov.on'), n: document.querySelectorAll('.kt-peek').length, rpc: __rpc.filter(r => r[0] === 'kitten_act').map(r => r[1]) }));
  ok('«Открыть задачу» открывает именно t4 и засчитывает новость, Нусайба уходит', O.o.join() === 't4' && O.n === 0 && O.rpc.some(a => a.p_kind === 'news' && a.p_ref === 'due:t4'), O);
  ok('разобранная новость больше не показывается, следующая — t6', await p.evaluate(() => { const l = KT.live().filter(n => n.m === 'planner'); return !l.some(n => n.id === 'due:t4') && l[0].id === 'due:t6'; }));
  await p.evaluate(() => KT.visit('due:t6')); await p.waitForFunction(() => document.querySelector('.kt-peek.in'), null, { timeout: 9000 }).catch(() => {});
  k = await peek(p); const cardClicks = await p.evaluate(() => __opened.length);
  await p.click('.kt-say button.g'); await p.waitForTimeout(200);
  ok('клик по новости в панели ведёт к карточке t6; «Позже» убирает её до завтра и карточку не открывает', k.tid === 't6' && await p.evaluate(n => !KT.live().some(x => x.id === 'due:t6') && __opened.length === n && JSON.parse(localStorage.getItem('kt:u1')).off['t:t6'] === 2, cardClicks), k);

  console.log('[Г] не мешает работать');
  const fresh = async (before) => { const q = await open({ st: { level: 1 } }); await board(q); await q.evaluate(before); await q.waitForTimeout(6500); const n = await q.evaluate(() => document.querySelectorAll('.kt-peek,.kt-talk').length); return [q, n]; };
  let [q, n0] = await fresh(() => { const i = document.createElement('input'); i.id = 'zz'; document.getElementById('app-ag').append(i); i.focus(); });
  ok('курсор в поле — не появляется', n0 === 0, n0);
  await q.evaluate(() => document.getElementById('zz').remove()); await q.waitForFunction(() => document.querySelector('.kt-peek'), null, { timeout: 9000 }).catch(() => {});
  ok('поле закрыли — приходит', await q.evaluate(() => document.querySelectorAll('.kt-peek').length === 1));
  await q.evaluate(() => document.querySelector('.op-card').dispatchEvent(new Event('dragstart', { bubbles: true }))); await q.waitForTimeout(100);
  ok('потянули карточку — сразу уходит, и карточка ею не накрыта', await q.evaluate(() => !document.querySelector('.kt-peek,.kt-hot')));
  await q.context().close();
  [q, n0] = await fresh(() => { const o = document.createElement('div'); o.className = 'ov on'; document.body.append(o); });
  ok('открыто окно — не появляется', n0 === 0, n0); await q.context().close();
  q = await open({ st: { level: 1, freq: 'off' } }); await board(q); await q.waitForTimeout(6500);
  ok('«Сидит дома» — сама не приходит, но новости в панели есть', await q.evaluate(() => !document.querySelector('.kt-peek,.kt-talk') && KT.live().length > 0)); await q.context().close();
  q = await open({ st: { level: 1 } }); await board(q); await q.evaluate(() => { const s = document.createElement('div'); s.id = 'pad'; s.style.height = '3000px'; const c = document.getElementById('content-ag'); c.prepend(s); window.__t = c.scrollTop; }); await q.waitForTimeout(9000);
  ok('карточка не на экране — страницу не прокручивает, говорит из шапки', await q.evaluate(() => document.getElementById('content-ag').scrollTop === __t && !document.querySelector('.kt-peek') && !!document.querySelector('.kt-talk'))); await q.context().close();

  q = await open({ st: { level: 1 } }); await board(q); await q.waitForFunction(() => document.querySelector('.kt-peek.in'), null, { timeout: 12000 }).catch(() => {});
  const RF = await q.evaluate(async () => { let n = 0; const o = window.requestAnimationFrame; window.requestAnimationFrame = f => { n++; return o.call(window, f); }; await new Promise(r => setTimeout(r, 1000)); window.requestAnimationFrame = o; return n; });
  ok('стоит за карточкой — кадры впустую не считаются (меньше 10 за секунду, а не 60)', RF < 10, RF);
  await q.waitForTimeout(800);   /* доска под Нусайбой раздвинулась — берём карточку там, где она стоит */
  const from = await q.locator('.op-card[data-tid="t4"]').boundingBox(), to = await q.locator('.op-lane-b').nth(2).boundingBox();
  await q.mouse.move(from.x + from.width / 2, from.y + 20); await q.mouse.down(); await q.mouse.move(from.x + from.width / 2 + 10, from.y + 30, { steps: 3 }); await q.mouse.move(to.x + to.width / 2, to.y + 12, { steps: 8 });
  /* отпускаем, как человек, — когда колонка показала место под карточку */
  for (let i = 0; i < 40; i++) { await q.mouse.move(to.x + to.width / 2 + 1 + i % 4, to.y + 12); await q.waitForTimeout(80); if (i > 3 && await q.evaluate(() => { const h = document.getElementById('op-ph'), l = h && h.closest('.op-lane'); return !!l && l.dataset.cid === 'c3'; })) break; } await q.mouse.up(); await q.waitForTimeout(600);
  const DG = await q.evaluate(() => ({ col: OP.tasks.find(t => t.id === 't4').board_column_id, peek: document.querySelectorAll('.kt-peek').length, n: document.querySelectorAll('.op-card[data-tid="t4"]').length }));
  ok('карточку, за которой стоит Нусайба, мышью перенесли в «В работе» — перенос удался', DG.col === 'c3' && DG.n === 1, DG);
  await q.context().close();
  q = await open({ st: { level: 1 } }); await board(q);
  const SC = await q.evaluate(async () => { const o = window.agCanView; let kb = 0, pl = 0; window.agCanView = m => { if (m === 'kb') kb++; if (m === 'planner') pl++; return o(m); };
    const run = document.createElement('span'); run.className = 'run'; document.querySelector('.op-card').append(run); await new Promise(r => setTimeout(r, 5500)); kb = pl = 0;
    for (let i = 0; i < 40; i++) { run.textContent = String(i); await new Promise(r => setTimeout(r, 200)); } window.agCanView = o; return { kb, pl }; });
  ok('таймер на карточке тикает 8 секунд — новости других разделов не пересчитываются, свой раздел не чаще раза в 4 с', SC.kb <= 1 && SC.pl <= 2, SC);
  await q.context().close();
  [q, n0] = await fresh(() => { const d = document.createElement('div'); d.className = 'cdd open'; d.style.cssText = 'width:20px;height:20px'; d.id = 'zz'; document.getElementById('app-ag').append(d); });
  ok('открыт выпадающий список — не появляется', n0 === 0, n0); await q.context().close();
  q = await open({ st: { level: 1 } }); await board(q);
  const HD = await q.evaluate(async () => { const x = () => Math.round(document.getElementById('ag-uchip').getBoundingClientRect().right); const a = x(); KT.panel('news'); document.querySelector('#kt-pan .kt-cog').click(); document.querySelector('#kt-pan [data-f=hid]').click(); await new Promise(r => setTimeout(r, 300)); return { a, b: x(), den: document.getElementById('kt-den').getClientRects().length, btn: document.getElementById('kt-btn').getClientRects().length }; });
  ok('«Спрятать» убирает её из шапки, кнопка остаётся, профиль стоит на прежнем месте', HD.a === HD.b && HD.den === 0 && HD.btn === 1, HD);
  await q.context().close();
  q = await open(); await board(q);
  await q.evaluate(() => { OP.day = [{ task_id: 't4', day: '2026-12-13', pos: 1 }]; KT.skill(5); }); await q.waitForFunction(() => document.querySelector('.kt-talk button'), null, { timeout: 9000 }).catch(() => {});
  await q.click('.kt-talk button'); await q.waitForTimeout(500);
  const PD = await q.evaluate(() => OP.day.filter(d => d.task_id === 't4').map(d => d.day));
  ok('план дня: задача из вчерашнего плана переезжает на сегодня, а не пропадает', PD.join() === '2026-12-14', PD); await q.context().close();

  console.log('[Д] панель');
  await p.click('#kt-btn'); await p.waitForTimeout(300);
  const T = await p.evaluate(() => [...document.querySelectorAll('#kt-pan [role=tab]')].map(e => e.textContent));
  ok('вкладки: Новости, Задания, Маркет, Навыки', T.join() === 'Новости,Задания,Маркет,Навыки', T);
  await p.click('#kt-pan [data-t=quests]');
  const Z = await p.evaluate(() => document.querySelector('#kt-pan').textContent);
  ok('в заданиях: «1 из 5» за сегодня, обещание одной рыбки, цель 4 из 20', /Сегодня заработано1 из 5/.test(Z) && /Завтра придёт 1 рыбка/.test(Z) && /4 из 20/.test(Z), Z.slice(0, 200));
  ok('подарок не выдаётся, пока задания не сделаны', await p.evaluate(() => document.querySelector('#kt-pan [data-claim=gift]').disabled));
  await p.click('#kt-pan [data-t=shop]'); await p.click('#kt-pan [data-c=food]');
  const M = await p.evaluate(() => { const f = id => { const e = document.querySelector(`#kt-pan [data-id=${id}]`); return [e.textContent, e.disabled]; }; return { dry: f('dry'), pate: f('pate'), salmon: f('salmon') }; });
  ok('45 рыбок: паштет за 40 доступен, лосось за 80 — нет, выбранный корм отмечен', M.pate.join() === '40,false' && M.salmon.join() === '80,true' && M.dry[0] === 'Выбрано', M);
  ok('пять разделов маркета — в одну строку', await p.evaluate(() => new Set([...document.querySelectorAll('#kt-pan .kt-pb .kt-ch button')].map(b => b.offsetTop)).size === 1));
  await p.evaluate(() => { __rpc.length = 0; }); await p.click('#kt-pan [data-try=salmon]'); await p.waitForTimeout(200);
  ok('примерка бесплатна: в базу ничего не уходит, в шапке лосось', await p.evaluate(() => __rpc.length === 0 && document.querySelector('.kt-bowl').dataset.i === 'salmon'));
  await p.click('#kt-pan [data-id=pate]'); await p.waitForTimeout(400);
  const BY = await p.evaluate(() => ({ r: __rpc.filter(r => /buy|use/.test(r[0])), fish: document.querySelector('#kt-pan .fi').textContent, bowl: document.querySelector('.kt-bowl').dataset.i }));
  ok('покупка паштета: один вызов kitten_buy, осталось 5 рыбок, паштет в миске', BY.r.length === 1 && BY.r[0][0] === 'kitten_buy' && BY.r[0][1].p_item === 'pate' && BY.fish === '5' && BY.bowl === 'pate', BY);
  await p.click('#kt-pan [data-t=skills]');
  ok('навыков шесть, и на 3-м уровне открыты все: у каждого кнопка «Показать», замков нет', await p.evaluate(() => document.querySelectorAll('#kt-pan .kt-sk').length === 6 && document.querySelectorAll('#kt-pan .kt-sk button[data-s]').length === 6 && !document.querySelector('#kt-pan .kt-sk em')));
  await p.keyboard.press('Escape'); await p.waitForTimeout(350);
  ok('Esc закрывает панель, фокус вернулся на кнопку', await p.evaluate(() => !document.querySelector('#kt-pan.on') && document.activeElement.id === 'kt-btn'));


  q = await open({ st: { level: 1 } }); await q.evaluate(OP_FAKE, NOW); await q.evaluate(() => { KT.told('x'); }); await board(q, 1); await q.waitForFunction(() => /открыт\S* задач/.test((document.querySelector('.kt-talk') || {}).textContent || ''), null, { timeout: 12000 }).catch(() => {});
  const S1 = await q.evaluate(() => [(document.querySelector('.kt-talk') || {}).textContent || '', KT.state().day]); await q.evaluate(() => { KT.sync(); agNav('projects'); }); await q.waitForTimeout(500); await q.evaluate(() => { document.querySelectorAll('.kt-talk').forEach(e => e.remove()); agNav('planner'); }); await q.waitForTimeout(6000);
  const S2 = await q.evaluate(() => /открыт\S* задач/.test((document.querySelector('.kt-talk') || {}).textContent || ''));
  ok('сводка дня приходит сама и на первом уровне, один раз за день', /открыт\S* задач/.test(S1[0]) && /Срок сегодня/.test(S1[0]) && !S2, [S1, S2]); await q.context().close();

  console.log('[Д2] панель — как центр уведомлений');
  q = await open({ st: { level: 1 } }); await board(q); await q.evaluate(() => { KT.panel(null); localStorage.clear(); KT.start('home'); }); await q.click('#kt-btn'); await q.waitForTimeout(600);
  const PN = await q.evaluate(() => { const g = e => getComputedStyle(e), a = document.getElementById('kt-pan'), n = document.getElementById('ntf-panel'), r = a.getBoundingClientRect(); return { r: [innerWidth - r.right, r.top, innerHeight - r.bottom, r.width], role: a.getAttribute('role') + a.getAttribute('aria-modal'), scrim: g(document.getElementById('kt-scrim')).opacity, tr: g(a).transitionDuration.split(',')[0], z: +g(a).zIndex, zn: n ? +g(n).zIndex : 110, f: a.contains(document.activeElement) }; });
  ok('панель парит: 10 px от краёв, ширина 452, выезжает за 0,34 с, фон затемнён, уведомления — выше неё', PN.r.map(Math.round).join() === '10,10,10,452' && PN.role === 'dialogtrue' && PN.scrim === '1' && PN.tr === '0.34s' && PN.z < PN.zn && PN.f, PN);
  await q.mouse.click(400, 500); await q.waitForTimeout(400);
  ok('щелчок мимо сворачивает панель и ничего под ней не нажимает, фокус — на кнопке', await q.evaluate(() => !document.querySelector('#kt-pan.on,#kt-scrim.on,.ov.on') && document.activeElement.id === 'kt-btn'));
  await q.click('#kt-btn'); await q.waitForTimeout(400);
  const ids = () => q.evaluate(() => [...document.querySelectorAll('#kt-pan .kt-nc')].map(e => e.dataset.nid));
  const L0 = await ids(); await q.evaluate(() => { document.querySelector('#kt-pan .kt-pb').firstChild.dataset.mark = 1; window.__opened = []; window.opOpen = id => __opened.push(id); });
  await q.click('#kt-pan .kt-lt'); await q.waitForTimeout(500); const L1 = await ids();
  ok('«Отложить» у первой карточки убирает её, задачу не открывает, снизу — «Вернуть»', L0[0] === 'due:t4' && !L1.includes('due:t4') && L1.length === L0.length - 1 && await q.evaluate(() => __opened.length === 0 && /Отложено до завтра/.test(document.querySelector('.kt-undo.on').textContent)), [L0, L1]);
  await q.click('#kt-pan .kt-lt'); await q.waitForTimeout(500);
  ok('отложили две подряд — «Вернуть» вернёт обе', await q.evaluate(() => /Отложено до завтра: 2/.test(document.querySelector('.kt-undo.on').textContent)));
  await q.click('.kt-undo button'); await q.waitForTimeout(100);
  ok('«Вернуть» возвращает на то же место; оболочка панели не пересобирается', (await ids()).join() === L0.join() && await q.evaluate(() => document.querySelector('#kt-pan .kt-pb').firstChild.dataset.mark === '1'));
  await q.keyboard.press('ArrowUp'); await q.keyboard.press('j'); const KF = await q.evaluate(() => document.activeElement.dataset.go); await q.keyboard.press('s'); await q.waitForFunction(i => !document.querySelector(`#kt-pan [data-nid="${i}"]`), L0[1], { timeout: 4000 }).catch(() => {});
  ok('клавиши: ↑ — на первой остаёмся, J — на вторую новость, S — отложить её, окно задачи не открылось', KF === L0[1] && !(await ids()).includes(L0[1]) && await q.evaluate(() => !document.querySelector('.ov.on')), [KF, L0]);
  await q.click('.kt-undo button'); await q.waitForTimeout(300);   /* вернули: в иной день второй в списке стоит t6, а она нужна ниже */
  await q.click('#kt-pan h3'); await q.keyboard.press('n'); await q.waitForTimeout(200);
  ok('щёлкнули по тексту панели и нажали N — окно новой задачи под панелью не открылось', await q.evaluate(() => !document.querySelector('.ov.on') && !!document.querySelector('#kt-pan.on')));
  await q.keyboard.press('Control+k'); await q.waitForTimeout(400);
  ok('Ctrl+K — панель уступает место поиску', await q.evaluate(() => !document.querySelector('#kt-pan.on') && document.getElementById('cmdk').classList.contains('on')));
  await q.keyboard.press('Escape'); await q.waitForTimeout(200); await q.click('#kt-btn'); await q.waitForTimeout(400);
  const TW = await q.evaluate(async () => { const w = ms => new Promise(r => setTimeout(r, ms)), has = () => KT.live().filter(n => /:t6$/.test(n.id)).length; const t = OP.tasks.find(t => t.id === 't6'), td = new Date(+opNow()); DEADLINES.push({ _id: 't6', pid: 'p2', type: 'task', stage: t.title, project: 'DeTroyd System', assignee: 'u1', status: 'active', due: '2026-12-22', date: td, bucket: 'today' });
    const sb = window.dlSyncBuckets; window.dlSyncBuckets = () => DEADLINES; KT.scan(); const raw = KT.scan().deadlines.some(n => n.id === 'dl:t6'), a = has(); KT.panel('news'); document.querySelector('[data-lt$=":t6"]').click(); await w(400); const z = has(); window.dlSyncBuckets = sb; DEADLINES.pop(); return { raw, a, z }; });
  ok('задача и в Планёрке, и в Дедлайнах — одна новость, и «Отложить» убирает её целиком', TW.raw && TW.a === 1 && TW.z === 0, TW);
  const tabTo = await q.evaluate(() => { const f = [...document.querySelectorAll('#kt-pan button')].filter(b => b.getClientRects().length && b.tabIndex >= 0 && !b.disabled && getComputedStyle(b).visibility !== 'hidden'); f[f.length - 1].focus(); return f.length; });
  await q.keyboard.press('Tab');
  ok('Tab не уходит из панели на страницу под ней', tabTo > 3 && await q.evaluate(() => document.getElementById('kt-pan').contains(document.activeElement)));
  await q.evaluate(() => { document.querySelectorAll('#kt-pan [data-lta]').forEach(() => { const b = document.querySelector('#kt-pan [data-lta]'); if (b) b.click(); }); }); await q.waitForTimeout(400); for (let i = 0; i < 3; i++) { await q.evaluate(() => { const b = document.querySelector('#kt-pan [data-lta]'); if (b) b.click(); }); await q.waitForTimeout(400); }
  ok('отложили все — «Пока тихо», но задание «разобрать новости» само не засчитано', await q.evaluate(() => /Пока тихо/.test(document.querySelector('#kt-pan').textContent) && !__rpc.some(r => r[1].p_kind === 'news_clear')));
  await q.click('#kt-pan [data-t=shop]'); await q.waitForTimeout(400);
  ok('в Маркете фон прозрачнее и без размытия — видно, как она примеряет', await q.evaluate(() => { const c = getComputedStyle(document.getElementById('kt-scrim')); return c.backdropFilter === 'none'; }));
  await q.click('#kt-pan [data-c=coat]'); await q.click('#kt-pan [data-try=ginger]'); await q.waitForTimeout(200);
  ok('примерили рыжий окрас — остальные картинки остались своего цвета', await q.evaluate(() => [...document.querySelectorAll('#kt-pan .pic')].map(e => e.dataset.coat).join() === 'auto,ginger,smoke,sand,gold' && document.querySelector('#kt-den').dataset.coat === 'ginger'));
  await q.click('#kt-pan [data-c=food]'); const BF = await q.evaluate(async () => { const w = ms => new Promise(r => setTimeout(r, ms)), o = SB.rpc; let n = 0; SB.rpc = async f => { n++; return { data: null, error: { message: 'network' } }; }; const b = () => document.querySelector('#kt-pan [data-id=pate]'); b().click(); await w(150); const d = b().disabled; b().click(); await w(150); SB.rpc = o; return { n, d }; });
  ok('покупка сорвалась из-за сети — кнопка снова живая, второй клик уходит в базу', BF.n === 2 && BF.d === false, BF);
  await q.evaluate(() => { KT.panel(null); __S.today = Object.assign({}, __S.today, { done: true, gift: false, play: true }); return KT.home(); }); await q.click('#kt-btn'); await q.waitForTimeout(400);
  ok('подарок готов, новостей нет — кнопка сразу открывает «Задания» с «Забрать подарок»', await q.evaluate(() => document.querySelector('#kt-pan [aria-selected=true]').dataset.t === 'quests' && /Забрать подарок/.test(document.querySelector('.kt-hint').textContent)));
  await q.context().close();

  console.log('[Е] еда, игра, радость');
  await p.evaluate(() => { __rpc.length = 0; }); await p.click('.kt-bowl'); await p.waitForTimeout(3600);
  const E = await p.evaluate(() => { const k = document.querySelector('.kt-kit'), f = document.querySelector('.kt-bowl .kt-food'); return { v: k.dataset.v, f: !!f && f.getAttribute('transform'), d: Math.round(document.querySelector('.kt-bowl').getBoundingClientRect().left - k.getBoundingClientRect().left) }; });
  ok('клик по миске: Нусайба сбоку, у самой миски (49 px), еда убывает', E.v === 'side' && Math.abs(E.d - 49) <= 2 && E.f !== 'translate(0 0)', E);
  await p.waitForFunction(() => __rpc.some(r => r[1].p_kind === 'feed'), null, { timeout: 12000 }).catch(() => {});
  ok('доела — засчитано «покормил»', await p.evaluate(() => __rpc.filter(r => r[1].p_kind === 'feed').length === 1));
  await p.click('.kt-toy'); await p.waitForFunction(() => __rpc.some(r => r[1].p_kind === 'play'), null, { timeout: 20000 }).catch(() => {});
  ok('клик по игрушке: охота доиграна и засчитана', await p.evaluate(() => __rpc.filter(r => r[1].p_kind === 'play').length === 1));
  await p.waitForTimeout(500);
  await p.evaluate(() => { const t = OP.tasks.find(t => t.id === 't4'); t.status = 'done'; t.board_column_id = 'c5'; opPaint(); }); await p.waitForTimeout(3200);
  const J = await p.evaluate(() => [...document.querySelectorAll('.kt-say')].map(e => e.textContent).join());
  ok('своя задача закрыта в срок — радуется и обещает рыбку завтра', /Готово! Завтра принесу рыбку, если задачу не вернут/.test(J), J);

  /* сегодня 14.12, сейчас 13:24. Пять своих: 12.12→сегодня в срок; 22 секунды; без срока; срок 13.12; закрыта в 09:00 до знакомства в 09:30 */
  await p.evaluate(async () => { const T = OP.tasks[0], mk = (id, title, cr, dn, due) => Object.assign({}, T, { id, title, status: 'done', board_column_id: 'c5', assignee_id: 'u1', assignees: ['u1'], created_at: cr, completed_at: dn, due_date: due });
    OP.tasks = OP.tasks.filter(t => t.status !== 'done').concat([mk('q1', 'В срок', '2026-12-12T10:00:00+05:00', '2026-12-14T10:00:00+05:00', '2026-12-14'), mk('q2', 'Быстрая <b>', '2026-12-14T10:48:41+05:00', '2026-12-14T10:49:03+05:00', '2026-12-14'),
      mk('q3', 'Без срока', '2026-12-12T10:00:00+05:00', '2026-12-14T11:00:00+05:00', null), mk('q4', 'Поздняя', '2026-12-12T10:00:00+05:00', '2026-12-14T11:30:00+05:00', '2026-12-13'), mk('q5', 'До знакомства', '2026-12-12T10:00:00+05:00', '2026-12-14T09:00:00+05:00', '2026-12-14')]);
    const f = SB.from; SB.from = n => n !== 'kitten_pets' ? f.call(SB, n) : { select() { return this; }, eq() { return this; }, limit: async () => ({ data: [{ since: '2026-12-14T09:30:00+05:00' }], error: null }) }; await KT.home(); await new Promise(r => setTimeout(r, 100)); SB.from = f; KT.panel('quests'); });
  const WY = await p.evaluate(() => { const o = {}; document.querySelectorAll('#kt-pan .kt-q').forEach(e => { o[e.querySelector('b').textContent] = e.querySelector('span').textContent + '|' + (e.querySelector('small') || { textContent: '' }).textContent; }); KT.panel(null); return o; });
  ok('задача в срок — «+1 завтра»', WY['В срок'] === '+1 завтра|', WY);
  ok('закрыта через 22 секунды после создания — 0 и причина словами, название экранировано', WY['Быстрая <b>'] === '0|Без рыбки: закрыта быстрее 5 минут после создания.', WY);
  ok('без срока, после срока и до знакомства — 0, у каждой своя причина', /не было срока/.test(WY['Без срока']) && /после срока/.test(WY['Поздняя']) && /до знакомства/.test(WY['До знакомства']), WY);
  await p.evaluate(() => { const t = OP.tasks.find(t => t.id === 't1'); t.created_at = new Date(+opNow() - 60000).toISOString(); t.completed_at = null; t.due_date = '2026-12-14'; t.status = 'wait'; opPaint(); }); await p.waitForTimeout(400);
  await p.evaluate(() => { const t = OP.tasks.find(t => t.id === 't1'); t.status = 'done'; t.board_column_id = 'c5'; t.completed_at = opNow().toISOString(); opPaint(); });
  /* прошлой задаче она радуется до конца — эта ждёт своей очереди */
  await p.waitForFunction(() => /Рыбки за неё/.test([...document.querySelectorAll('.kt-say')].map(e => e.textContent).join()), null, { timeout: 12000 }).catch(() => {});
  const JF = await p.evaluate(() => [...document.querySelectorAll('.kt-say')].map(e => e.textContent).join());
  ok('закрыл минутную задачу — сразу говорит, что рыбки не будет и почему', /Рыбки за неё не будет: закрыта быстрее 5 минут/.test(JF), JF);

  const LM = await p.evaluate(async () => { const T = OP.tasks[0], keep = OP.tasks, D = '2026-12-14', mk = (id, cr, dn) => Object.assign({}, T, { id, title: id, status: 'done', board_column_id: 'c5', assignee_id: 'u1', assignees: ['u1'], created_at: cr, completed_at: dn, due_date: D });
    const old = '2026-12-12T10:00:00+05:00', at = m => D + 'T10:' + m + ':00+05:00'; OP.tasks = [mk('w0', old, at('00')), mk('w1', old, at('01')), mk('w2', at('02'), at('03')), mk('w3', old, at('04')), mk('w4', old, at('05')), mk('w5', old, at('06')), mk('w6', old, at('07')), mk('w7', old, at('08')), mk('e500', D + 'T11:00:00+05:00', D + 'T11:05:00+05:00'), mk('e459', D + 'T11:00:00+05:00', D + 'T11:04:59+05:00')];
    const f = SB.from; SB.from = n => n !== 'kitten_awards' ? f.call(SB, n) : { select() { return this; }, eq() { return this; }, in: async (c, l) => ({ data: l.includes('w0') ? [{ ref: 'w0' }] : [], error: null }) };
    const read = () => { const o = {}; document.querySelectorAll('#kt-pan .kt-q').forEach(e => { const b = e.querySelector('b').textContent; if (/^[we]\d/.test(b)) o[b] = e.querySelector('span').textContent + (e.querySelector('small') || { textContent: '' }).textContent; }); return o; };
    KT.panel('quests'); await new Promise(r => setTimeout(r, 300)); const all = read(); OP.tasks = OP.tasks.filter(t => /^e/.test(t.id)); KT.scan(); KT.panel('quests'); const edge = read(); KT.panel(null); SB.from = f; OP.tasks = keep; KT.scan(); return { all, edge }; });
  ok('закрытая вчера и закрытая снова (w0) второй раз не считается; быстрая w2 места не занимает; w1, w3–w6 — пять рыбок, шестая w7 — «сегодня уже 5 из 5»',
    /уже закрывали/.test(LM.all.w0) && /быстрее/.test(LM.all.w2) && ['w1', 'w3', 'w4', 'w5', 'w6'].every(i => LM.all[i] === '+1 завтра') && /сегодня уже 5 из 5/.test(LM.all.w7), LM.all);
  ok('ровно 5 минут — рыбка есть, 4 минуты 59 секунд — нет', LM.edge.e500 === '+1 завтра' && /быстрее 5 минут/.test(LM.edge.e459), LM.edge);
  const five = fs.readFileSync(path.join(__dirname, '../supabase/migrations/20261223110000_kitten_five_minutes.sql'), 'utf8');
  ok('в базе те же 5 минут: в начислении и в заданиях дня', (five.match(/interval '5 minutes'/g) || []).length === 2 && !/interval '30 minutes'/.test(five));

  /* каждая закрытая: своя, чужая (Мираншах), без ответственного, четыре разом, при открытом окне, из проекта */
  q = await open({ st: { level: 1 } }); await board(q); await q.evaluate(() => { OP.tasks.forEach(t => { t.created_at = '2026-12-10T10:00:00Z'; }); window.__say = []; new MutationObserver(l => l.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType !== 1) return; [n, ...n.querySelectorAll('.kt-say')].forEach(e => { if (e.classList.contains('kt-say') && /Готово!|Ура|Закрыто сразу/.test(e.textContent)) __say.push(e.textContent); }); }))).observe(document.body, { childList: true, subtree: true });
    window.__close = ids => { ids.forEach(i => { const t = OP.tasks.find(t => t.id === i); t.status = 'done'; t.board_column_id = 'c5'; t.completed_at = opNow().toISOString(); }); opPaint(); }; });
  await q.waitForTimeout(1200); await q.evaluate(() => __close(['t4'])); await q.waitForTimeout(500); await q.evaluate(() => __close(['t5'])); await q.waitForTimeout(13500);
  const J2 = await q.evaluate(() => __say.splice(0));
  ok('закрыли подряд свою и чужую — радуется обеим по очереди, рыбку обещает только за свою', J2.some(x => /Завтра принесу рыбку/.test(x)) && J2.some(x => /Ура, закрыта! Ответственный: Мираншах\./.test(x)) && J2.length === 2, J2);
  await q.evaluate(() => { const o = document.createElement('div'); o.className = 'ov on'; o.id = 'zz'; document.body.append(o); const t = OP.tasks.find(t => t.id === 't2'); t.assignee_id = null; t.assignees = []; __close(['t2']); }); await q.waitForTimeout(2500);
  const J3 = await q.evaluate(() => { const n = __say.length; document.getElementById('zz').remove(); return n; }); await q.waitForTimeout(3500);
  const J4 = await q.evaluate(() => __say.splice(0));
  ok('закрыли в окне — ждёт, пока окно закроют, и радуется', J3 === 0 && J4.length === 1 && /Ответственного нет/.test(J4[0]), [J3, J4]);
  await q.waitForTimeout(6000); await q.evaluate(() => __close(['t1', 't3', 't6', 't7'])); await q.waitForTimeout(3000);
  const J5 = await q.evaluate(() => __say.splice(0));
  ok('закрыли четыре разом — одна реплика «Закрыто сразу 4 задачи!»', J5.length === 1 && /^Закрыто сразу 4 задачи!/.test(J5[0]), J5);
  await q.waitForTimeout(5000); await q.evaluate(() => { PROJECTS.push({ id: 'pz', name: 'DTR SYSTEM', status: 'active', _tasks: [{ id: 'z1', title: 'Баннер', status: 'active', project_id: 'pz', assignee_id: 'u2', assignees: ['u2'] }] }); agNav('kb'); }); await q.waitForTimeout(6000);
  await q.evaluate(() => { PROJECTS.find(p => p.id === 'pz')._tasks[0].status = 'done'; }); await q.waitForTimeout(8000);
  const J6 = await q.evaluate(() => __say.splice(0));
  ok('задачу закрыли в проекте, а открыт другой раздел — радуется в шапке и называет её', J6.length === 1 && /^Баннер/.test(J6[0]) && /Мираншах/.test(J6[0]), J6);
  await q.evaluate(() => { PROJECTS.push({ id: 'py', name: 'DTR SYSTEM', status: 'active', _tasks: [{ id: 'z2', title: 'Свежая', status: 'done', completed_at: new Date().toISOString(), project_id: 'py', assignee_id: 'u2', assignees: ['u2'] }, { id: 'z3', title: 'Старая', status: 'done', completed_at: '2026-12-01T10:00:00Z', project_id: 'py', assignee_id: 'u2', assignees: ['u2'] }] }); }); await q.waitForTimeout(8500);
  const J7 = await q.evaluate(() => __say.splice(0));
  ok('проект только открыли и задача в нём уже закрыта секунду назад — радуется; старым закрытым — нет', J7.length === 1 && /^Свежая/.test(J7[0]), J7);
  await q.context().close();
  /* пятая рыбка дня закрыта в окне: пока окно открыто, база уже посчитала 5 из 5 — рыбка всё равно придёт */
  q = await open({ st: { level: 1, today: Object.assign({}, STATE.today, { wait: 4 }) } }); await board(q); await q.waitForTimeout(1200);
  await q.evaluate(() => { OP.tasks.forEach(t => { t.created_at = '2026-12-10T10:00:00Z'; }); const o = document.createElement('div'); o.className = 'ov on'; o.id = 'zz'; document.body.append(o); const t = OP.tasks.find(t => t.id === 't4'); t.status = 'done'; t.board_column_id = 'c5'; t.completed_at = opNow().toISOString(); __S.today.wait = 5; opPaint(); }); await q.waitForTimeout(2600);
  await q.evaluate(() => document.getElementById('zz').remove()); await q.waitForFunction(() => /Готово!/.test([...document.querySelectorAll('.kt-say')].map(e => e.textContent).join()), null, { timeout: 6000 }).catch(() => {});
  const J8 = await q.evaluate(() => [...document.querySelectorAll('.kt-say')].map(e => e.textContent).join());
  ok('пятая рыбка дня: «Завтра принесу рыбку», а не «уже 5 из 5»', /Завтра принесу рыбку/.test(J8), J8);
  await q.context().close();
  /* «Задания» открыли до загрузки Планёрки и сразу ушли в неё: доска дорисовывается; сбой загрузки не ломает вход */
  q = await open({ st: { level: 1 } }); await q.evaluate(OP_FAKE, NOW);
  const LD = await q.evaluate(async () => { const w = ms => new Promise(r => setTimeout(r, ms)); const me = Object.assign({}, tMe(), { agencyModules: { finance: true } }); window.ME = me; window.tMe = () => me; KT.sync(); await KT.home(); agNav('kb'); await w(300);
    const io = OP_IO.load; OP.loaded = false; OP.err = ''; OP_IO.load = async () => { throw new Error('нет сети'); }; KT.panel('quests'); await w(300); const er = document.querySelector('#kt-pan').textContent.includes('Не удалось загрузить список'), err = OP.err; KT.panel(null);
    OP_IO.load = async (...a) => { await w(500); return io.apply(OP_IO, a); }; KT.panel('quests'); await w(50); KT.panel(null); agNav('planner'); await w(1500); const r = { er, err, cards: document.querySelectorAll('#content-ag .op-card').length }; OP_IO.load = io; return r; });
  ok('загрузка задач из «Заданий»: сбой назван в панели и не остаётся в Планёрке; ушли в Планёрку посреди загрузки — доска нарисована', LD.er && LD.err === '' && LD.cards > 5, LD);
  await q.context().close();

  console.log('[Ж] все разделы');
  const V = await p.evaluate(async () => { KT.start('home'); const now = Date.now(), H = 36e5, r = {}; const L = ['overview', 'projects', 'planner', 'deadlines', 'calendar', 'cycles', 'finance', 'kpi', 'leaderboard', 'content', 'team', 'kb', 'tools', 'calc', 'integrations'];
    for (const m of L) { agNav(m); await new Promise(r => setTimeout(r, 700)); r[m] = [!!document.getElementById('kt-den'), document.querySelectorAll('#kt-den').length, KT.state().cur]; } return r; });
  ok('Нусайба в шапке во всех 15 разделах, по одной', Object.keys(V).length === 15 && Object.keys(V).every(m => V[m][1] === 1 && V[m][2] === m), V);
  const NW = await p.evaluate(async () => { localStorage.clear(); const now = Date.now(), H = 36e5, bk = (id, s, e) => ({ id, title: 'Съёмка', startsAt: s, endsAt: e, allDay: false, status: 'busy', members: [{ id: 'm1', name: '<b>Стажёр</b>' }], createdBy: 'u1' });
    CYCLES.agingRows = [{ pid: 'p0', sid: 's4', client: 'DTR SYSTEM', stage: 'Монтаж' }]; GI.google = { status: 'expired' }; KB_LESS.rows = [{ id: 'L1', created_at: new Date(now - 864e5).toISOString() }];
    window.BOOKINGS = [bk('b1', now + 20 * H, now + 22 * H), bk('b2', now + 21 * H, now + 23 * H)];
    agNav('leaderboard'); await new Promise(r => setTimeout(r, 400)); document.querySelector('#content-ag').insertAdjacentHTML('beforeend', '<div class="lb-oplist"><div class="lb-oprow lb-opgo"><span class="lb-opnm">DeTroyd Smart</span></div></div>'); KT.scan();
    const o = {}; KT.live().forEach(n => (o[n.m] = o[n.m] || []).push(n.say)); return o; });
  ok('две брони одного человека на одно время — новость в Календаре, имя экранировано', !!NW.calendar && NW.calendar.length === 1 && NW.calendar[0].includes('&lt;b&gt;Стажёр&lt;/b&gt;') && !NW.calendar[0].includes('<b>'), NW.calendar);
  ok('застрявший этап, новый урок, отключённый Google и лидер рейтинга — каждая в своём разделе', !!NW.cycles && !!NW.kb && !!NW.integrations && !!NW.leaderboard, Object.keys(NW));
  await p.evaluate(() => { window.agVisibleProjects = () => [{ id: 'p9', name: 'DTR SYSTEM', status: 'active', mrr: 1000, finance: { salaries: [{ manual: true, amount: 920 }], opex: [], projex: [] } }]; agNav('calc'); KT.scan(); KT.visit(KT.live().find(n => n.m === 'calc').id); });
  await p.waitForFunction(() => document.querySelector('.kt-peek.in'), null, { timeout: 9000 }).catch(() => {}); await p.waitForTimeout(700);
  const CL = await p.evaluate(() => { const w = document.querySelector('.kt-peek'), r = w && w.getBoundingClientRect(); return { say: w && w.textContent, top: r && Math.round(r.top), bot: r && Math.round(r.bottom), h: innerHeight }; });
  ok('рентабельность (1000 − 920) ÷ 1000 = 8% — новость в Калькуляторе, и по клику из панели она на экране, хотя сетка выше экрана', /рентабельность 8%/.test(CL.say || '') && CL.top >= 60 && CL.bot <= CL.h, CL);
  const noFin = await p.evaluate(() => { const o = window.agCanView; window.agCanView = m => m !== 'finance' && m !== 'calc' && o(m); const l = KT.scan(); const r = [l.finance.length, l.calc.length]; window.agCanView = o; return r; });
  ok('нет доступа к Финансам — нет новостей о деньгах', noFin.join() === '0,0', noFin);

  console.log('[З] только кабинет агентства');
  const C = await p.evaluate(async () => { document.getElementById('app-ag').classList.remove('on'); document.getElementById('app-cl').classList.add('on'); await new Promise(r => setTimeout(r, 100)); const a = document.querySelectorAll('.kt,#kt-pan,#kt-mbtn').length, s = KT.state().on;
    document.getElementById('app-cl').classList.remove('on'); document.getElementById('app').classList.add('on'); await new Promise(r => setTimeout(r, 100)); const g = document.querySelectorAll('.kt,#kt-pan').length; document.getElementById('app').classList.remove('on'); return { a, g, s }; });
  ok('в клиентском и генеральном кабинетах от неё нет ни одного элемента', C.a === 0 && C.g === 0 && !C.s, C);
  const RL = await p.evaluate(async () => { const r = {}, o = window.tMe; for (const role of ['client', 'superadmin']) { __rpc.length = 0; window.tMe = () => ({ id: 'x', role, agency_id: 'AG' }); document.getElementById('app-ag').classList.add('on'); await new Promise(r => setTimeout(r, 100)); r[role] = [document.querySelectorAll('.kt').length, __rpc.length]; document.getElementById('app-ag').classList.remove('on'); await new Promise(r => setTimeout(r, 50)); } window.tMe = o; return r; });
  ok('клиент и владелец платформы не видят её даже на экране агентства, запросов нет', RL.client.join() === '0,0' && RL.superadmin.join() === '0,0', RL);
  const SW = await p.evaluate(async () => { __S.fish = 45; document.getElementById('app-ag').classList.add('on'); await new Promise(r => setTimeout(r, 300)); const a = KT.state().uid; document.getElementById('app-ag').classList.remove('on'); await new Promise(r => setTimeout(r, 60)); const o = window.tMe; window.tMe = () => ({ id: 'u2', role: 'member', agency_id: 'AG' }); __S.fish = 7; document.getElementById('app-ag').classList.add('on'); await new Promise(r => setTimeout(r, 300)); const r = [a, KT.state().uid, KT.state().S.fish]; window.tMe = o; return r; });
  ok('вошёл другой сотрудник — котёнок его, рыбок 7, а не 45', SW.join() === 'u1,u2,7', SW);
  await p.context().close();

  console.log('[И] без базы, без анимаций, на телефоне');
  q = await open({ base: false }); await board(q); await q.evaluate(() => KT.panel('news')); await q.waitForTimeout(300);
  ok('база не ответила: котёнок и новости есть, рыбок и маркета нет, ошибок человеку не показано', await q.evaluate(() => !!document.querySelector('#kt-den .kt-kit') && KT.live().length > 0 && !document.querySelector('#kt-pan [data-t=shop]').offsetParent && !/рыб/.test(document.querySelector('#kt-btn').getAttribute('aria-label'))));
  await q.context().close();
  /* выйти и сразу войти: первый запрос ушёл, пока вход не завершился, — база ответила отказом */
  q = await open({}); await board(q); const RE = await q.evaluate(async () => { const w = ms => new Promise(r => setTimeout(r, ms)), app = document.getElementById('app-ag'), old = SB.rpc; let n = 0; SB.rpc = async (f, a) => f === 'kitten_home' ? (n++, { data: null, error: { message: 'permission denied for function kitten_home' } }) : old.call(SB, f, a);
    app.classList.remove('on'); await w(60); app.classList.add('on'); await w(500); KT.panel('news'); await w(300); const shop = () => !!document.querySelector('#kt-pan [data-t=shop]').offsetParent, bad = [shop(), document.querySelector('#kt-pan .kt-hint').textContent];
    SB.rpc = old; await w(2600); return { bad, good: [shop(), document.querySelector('#kt-pan .kt-hint').textContent.includes('не загрузились')], n }; });
  ok('база отказала при входе: панель говорит, что не загрузилось, сама спрашивает ещё раз — маркет, задания и навыки появляются без обновления страницы', RE.bad[0] === false && RE.bad[1] === 'Маркет, задания и навыки пока не загрузилисьПовторить' && RE.good[0] === true && RE.good[1] === false && RE.n < 4, RE);
  /* отказ, пока висит повтор: кнопка спрашивает сразу; после выхода — тишина; пустой ответ без ошибки не повторяем */
  const RB = await q.evaluate(async () => { const w = ms => new Promise(r => setTimeout(r, ms)), app = document.getElementById('app-ag'), old = SB.rpc; let n = 0, mode = 'err'; SB.rpc = async (f, a) => { if (f !== 'kitten_home') return old.call(SB, f, a); n++; await w(80); return mode === 'err' ? { data: null, error: { message: 'x' } } : mode === 'none' ? { data: null, error: null } : old.call(SB, f, a); };
    const again = async m => { mode = m; KT.panel(null); app.classList.remove('on'); await w(60); n = 0; app.classList.add('on'); await w(400); KT.panel('news'); await w(200); }, re = () => document.querySelector('#kt-pan [data-re]');
    await again('err'); const n0 = n; mode = 'ok'; re().click(); re().click(); await w(400); const click = [n - n0, !!KT.state().S, !!re()];
    await again('err'); app.classList.remove('on'); await w(60); n = 0; await w(2600); const out = n;
    await again('none'); const row = !!re(); await w(2600); const none = [n, row]; SB.rpc = old; return { click, out, none }; });
  ok('«Повторить» спрашивает базу один раз, даже если нажать дважды, и всё появляется', RB.click.join() === '1,true,false', RB.click);
  ok('вышел из кабинета — запросов больше нет', RB.out === 0, RB.out);
  ok('база ответила пусто без ошибки (доступа нет) — не спрашиваем по кругу и «Повторить» не показываем', RB.none.join() === '1,false', RB.none);
  await q.context().close();
  q = await open({ still: true, st: { level: 1 } }); await board(q); await q.click('.kt-bowl'); await q.waitForTimeout(500);
  ok('анимации выключены в системе — у Нусайбы ничего не движется', await q.evaluate(() => document.querySelector('#kt-den').getAnimations({ subtree: true }).filter(a => a.playState === 'running' && a.animationName).length === 0));
  await q.context().close();
  for (const w of [1024, 768, 390]) { q = await open({ w }); await board(q); await q.evaluate(() => KT.panel('shop')); await q.waitForTimeout(400);
    const r = await q.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth, btn: ['kt-btn', 'kt-mbtn'].filter(i => { const e = document.getElementById(i); return e && e.getClientRects().length; }).length === 1, pan: Math.round(document.getElementById('kt-pan').getBoundingClientRect().right) }));
    ok(`ширина ${w}: без сдвига вбок, кнопка на месте, панель целиком на экране`, r.sw <= r.iw && r.btn && r.pan <= r.iw, r); await q.context().close(); }

  ok('ни одной ошибки в консоли страницы', errs.length === 0, errs.slice(0, 4));
  console.log(`\n${pass} ok · ${fail} fail`);
  await b.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('CRASH', e); process.exit(2); });
