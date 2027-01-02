/* probe_oppsmotion — окно сотрудника (Планёрка → Статистика → сотрудник) появляется плавно, данные «оживают».

   Вход: окно — подъём с лёгким увеличением (opPsIn); колонки — по очереди (opPsUp, задержки растут слева
   направо); плитки эффективности — следом; числа накручиваются от нуля (CSS-счётчик на @property --n, текст
   в DOM — сразу настоящий: читалки и пробы видят итог); карта за полгода — волной по неделям; дни календаря —
   волной; полоса «проекты/агентство» — проявляется слева направо; строки списка — по очереди.
   Повтор: вход играется один раз — через ~1,6 с снят; выбор дня не повторяет вход календаря, а число
   переходит от прежнего значения к новому, строки списка выезжают заново.
   «Уменьшить движение» — ни одной анимации, числа сразу итоговые.
   База — как probe_opperson: op_fake + op_stats_data, Нур-Ислам, 7 дн: сделано 2; период 1–14 декабря — 3, 11 декабря — 1. */
const { chromium } = require('playwright');
const { NOW, OP_FAKE } = require('./op_fake');
const { STATS_DATA } = require('./op_stats_data');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

async function open(ctx) {
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(() => { try { localStorage.removeItem('pl-ops-view:u1'); } catch (_) {} });
  await page.evaluate(OP_FAKE, NOW);
  await page.evaluate(STATS_DATA);
  await page.waitForTimeout(300);
  await page.click('.op-vseg .op-btn:has-text("Статистика")'); await page.waitForTimeout(250);
  await page.click('.op-st-per .op-btn:has-text("7 дн")'); await page.waitForTimeout(250);
  return { page, errs };
}
/* снимок анимаций: имя и задержка (мс) */
const A = (page, sel) => page.evaluate((sel) => Array.from(document.querySelectorAll(sel)).map(e => { const c = getComputedStyle(e);
  return [c.animationName, Math.round(parseFloat(c.animationDelay) * 1000)]; }), sel);
const N = (page, k) => page.evaluate((k) => { const e = document.querySelector('#op-ps [data-cn="' + k + '"]'); if (!e) return null;
  return { n: getComputedStyle(e).getPropertyValue('--n').trim(), txt: e.textContent.trim(), n0: e.style.getPropertyValue('--n0').trim() }; }, k);

/* число в начале анимации: ставим анимации на паузу и смотрим нулевой кадр (не зависит от скорости машины) */
const START = (page, k) => page.evaluate((k) => { const e = document.querySelector('#op-ps [data-cn="' + k + '"]'); if (!e) return null;
  const a = e.getAnimations()[0]; if (!a) return { anim: 'none', n: getComputedStyle(e).getPropertyValue('--n').trim() };
  a.pause(); a.currentTime = 0; const n = getComputedStyle(e).getPropertyValue('--n').trim(); a.play(); return { anim: a.animationName, n }; }, k);
/* что прочтёт читалка: текстовые узлы дерева доступности внутри числа */
async function axText(page, k) {
  const c = await page.context().newCDPSession(page);
  const { root } = await c.send('DOM.getDocument', { depth: -1 });
  const { nodeId } = await c.send('DOM.querySelector', { nodeId: root.nodeId, selector: '#op-ps [data-cn="' + k + '"]' });
  if (!nodeId) return null;
  const { node } = await c.send('DOM.describeNode', { nodeId });
  const { nodes } = await c.send('Accessibility.getFullAXTree');
  const by = new Map(nodes.map(n => [n.nodeId, n])), top = nodes.find(n => n.backendDOMNodeId === node.backendNodeId);
  const out = []; const walk = n => { if (!n) return; if (n.role && n.role.value === 'StaticText' && !n.ignored) out.push(n.name.value); (n.childIds || []).forEach(id => walk(by.get(id))); };
  walk(top); await c.detach(); return out;
}

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, timezoneId: 'Asia/Tashkent' });
  let { page, errs } = await open(ctx);

  console.log('[A] вход');
  await page.click('.op-st-t tbody .op-st-pb >> text="Нур-Ислам"');
  await page.waitForTimeout(60);
  const modal = await A(page, '#op-ps');
  ok('окно поднимается с лёгким увеличением', modal[0] && modal[0][0] === 'opPsIn', modal);
  const cols = await A(page, '#op-ps .op-ps-col');
  ok('три колонки появляются по очереди слева направо', cols.length === 3 && cols.every(c => c[0] === 'opPsUp') && cols[0][1] < cols[1][1] && cols[1][1] < cols[2][1], cols);
  const kps = await A(page, '#op-ps .op-ps-kp');
  ok('плитки эффективности — следом, по одной', kps.length === 6 && kps.every(c => c[0] === 'opPsUp') && kps[5][1] > kps[0][1] && kps[0][1] > cols[0][1], kps);
  let s = await N(page, 'done');
  ok('«Сделано»: в тексте сразу 2, на экране счёт с нуля (--n ещё не 2)', s && s.txt === '2' && Number(s.n) < 2, s);
  const heat = await A(page, '#op-ps .op-ps-wk:first-child i:first-child, #op-ps .op-ps-wk:last-child i:not(.fut)');
  ok('карта за полгода — волной по неделям (первая неделя раньше последней)', heat.length >= 2 && heat.every(h => h[0] === 'opPsDot') && heat[0][1] < heat[heat.length - 1][1], heat);
  const days = await A(page, '#op-ps .op-ps-d');
  ok('дни календаря — волной (1-е раньше 14-го)', days.length >= 14 && days[0][0] === 'opPsCell' && days[0][1] < days[13][1], [days[0], days[13]]);
  const split = await A(page, '#op-ps .op-ps-sum .op-st-split');
  ok('полоса «проекты/агентство» проявляется слева направо', split[0] && split[0][0] === 'opPsReveal', split);
  ok('читалка слышит «Сделано» один раз — 2, «Вовремя» — 100%', JSON.stringify(await axText(page, 'done')) === '["2"]' && JSON.stringify(await axText(page, 'ontime')) === '["100%"]',
    [await axText(page, 'done'), await axText(page, 'ontime')]);
  await page.waitForTimeout(1900);
  s = await N(page, 'done');
  ok('через 2 с — на экране 2', s && s.n === '2', s);
  ok('вход сыгран и снят: класса входа больше нет', await page.evaluate(() => !document.getElementById('op-ps').classList.contains('op-ps-in')));

  console.log('\n[B] выбор дня');
  await page.click('#op-ps [data-k="mode-period"]'); await page.waitForTimeout(100);
  await page.click('#op-ps [data-k="d2026-12-01"]'); await page.click('#op-ps [data-k="d2026-12-14"]'); await page.waitForTimeout(900);
  s = await N(page, 'sel');
  ok('период 1–14 декабря — 3 закрыто', s && s.txt === '3' && s.n === '3', s);
  await page.click('#op-ps [data-k="mode-day"]');   /* «День» — встаёт на 14 декабря: 0 закрыто */
  let st = await START(page, 'sel'); s = await N(page, 'sel');
  ok('с периода (3) на день 14.12 (0): в тексте сразу 0, на экране счёт начинается с 3', s && s.txt === '0' && st && st.n === '3', [s, st]);
  await page.waitForTimeout(900);
  ok('и приходит к 0', (await N(page, 'sel')).n === '0', await N(page, 'sel'));
  await page.click('#op-ps [data-k="d2026-12-11"]');
  st = await START(page, 'sel'); s = await N(page, 'sel');
  ok('день 11.12 — в тексте 1, на экране счёт начинается с прежнего 0', s && s.txt === '1' && st && st.n === '0', [s, st]);
  const dd = await A(page, '#op-ps .op-ps-d:not(.edge)');
  ok('вход календаря не повторяется', dd.every(c => c[0] === 'none'), dd.slice(0, 3));
  const its = await A(page, '#op-ps .op-ps-it');
  ok('строки списка выезжают заново', its.length === 1 && its[0][0] === 'opPsItem', its);
  await page.waitForTimeout(900);
  s = await N(page, 'sel');
  ok('и приходят к 1', s && s.n === '1', s);
  await page.click('#op-ps [data-k="per-30"]'); await page.waitForTimeout(40);
  const re = await A(page, '#op-ps .op-ps-it, #op-ps .op-ps-sum .op-st-split');
  ok('смена «30 дн» в шапке: выбор дней прежний — список и полоса не появляются заново', re.length >= 2 && re.every(c => c[0] === 'none'), re);
  ok('ошибок страницы нет', errs.length === 0, errs);
  await page.close();

  console.log('\n[Е] «Показать ещё»');
  ({ page, errs } = await open(ctx));
  await page.evaluate(() => { for (let i = 0; i < 120; i++) window.__st.tasks.push({ id: 'n' + i, title: 'Дело ' + i, status: 'done', project_id: null, projects: null, assignee_id: 'u1', assignees: [],
    completed_at: '2026-12-08T09:' + String(i % 60).padStart(2, '0') + ':00+05:00', created_at: '2026-12-08T08:00:00+05:00' }); OP.st = null; opPaint(); }); await page.waitForTimeout(400);
  await page.click('.op-st-t tbody .op-st-pb >> text="Нур-Ислам"'); await page.waitForTimeout(1900);
  await page.click('#op-ps .op-ps-more'); await page.waitForTimeout(40);
  const mo = await page.evaluate(() => { const r = Array.from(document.querySelectorAll('#op-ps .op-ps-it')); return [r.length, getComputedStyle(r[0]).animationName, getComputedStyle(r[99]).animationName, getComputedStyle(r[100]).animationName]; });
  ok('«Показать ещё»: первые 100 строк стоят, выезжают только новые с 101-й', mo[1] === 'none' && mo[2] === 'none' && mo[3] === 'opPsItem', mo);
  ok('ошибок страницы нет', errs.length === 0, errs);
  await page.close();

  console.log('\n[Л] слабое устройство (fx-lite)');
  ({ page, errs } = await open(ctx));
  await page.evaluate(() => document.documentElement.classList.add('fx-lite', 'fx-still'));
  await page.click('.op-st-t tbody .op-st-pb >> text="Нур-Ислам"'); await page.waitForTimeout(60);
  const lite = { heat: await A(page, '#op-ps .op-ps-wk i'), days: await A(page, '#op-ps .op-ps-d'), kps: await A(page, '#op-ps .op-ps-kp') };
  ok('карта и календарь без волн, плитки и счёт остаются', lite.heat.every(c => c[0] === 'none') && lite.days.every(c => c[0] === 'none') && lite.kps.every(c => c[0] === 'opPsUp') && Number((await N(page, 'done')).n) < 2,
    { heat: lite.heat.slice(0, 2), days: lite.days.slice(0, 2), kps: lite.kps.slice(0, 2) });
  await page.close();

  console.log('\n[C] «уменьшить движение»');
  const ctx2 = await b.newContext({ viewport: { width: 1440, height: 900 }, timezoneId: 'Asia/Tashkent', reducedMotion: 'reduce' });
  ({ page, errs } = await open(ctx2));
  await page.click('.op-st-t tbody .op-st-pb >> text="Нур-Ислам"'); await page.waitForTimeout(60);
  const all = await A(page, '#op-ps, #op-ps *');
  ok('ни одной анимации', all.every(c => c[0] === 'none'), all.filter(c => c[0] !== 'none').slice(0, 3));
  s = await N(page, 'done');
  ok('числа сразу итоговые', s && s.n === '2', s);
  ok('ошибок страницы нет', errs.length === 0, errs);

  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
