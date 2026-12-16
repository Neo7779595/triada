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

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, timezoneId: 'Asia/Tashkent' });
  let { page, errs } = await open(ctx);

  console.log('[A] вход');
  await page.click('.op-st-t tbody .op-st-pb >> text="Нур-Ислам"');
  await page.waitForTimeout(60);
  const modal = await A(page, '#op-ps');
  ok('окно поднимается с увеличением (opPsIn)', modal[0] && modal[0][0] === 'opPsIn', modal);
  const cols = await A(page, '#op-ps .op-ps-col');
  ok('три колонки — по очереди слева направо (opPsUp, задержки растут)', cols.length === 3 && cols.every(c => c[0] === 'opPsUp') && cols[0][1] < cols[1][1] && cols[1][1] < cols[2][1], cols);
  const kps = await A(page, '#op-ps .op-ps-kp');
  ok('плитки эффективности — следом, по одной', kps.length === 6 && kps.every(c => c[0] === 'opPsUp') && kps[5][1] > kps[0][1] && kps[0][1] > cols[0][1], kps);
  let s = await N(page, 'done');
  ok('«Сделано»: в тексте сразу 2, на экране счёт с нуля (--n ещё не 2)', s && s.txt === '2' && Number(s.n) < 2, s);
  const heat = await A(page, '#op-ps .op-ps-wk:first-child i:first-child, #op-ps .op-ps-wk:last-child i:not(.fut)');
  ok('карта за полгода — волной по неделям (первая неделя раньше последней)', heat.length >= 2 && heat.every(h => h[0] === 'opPsDot') && heat[0][1] < heat[heat.length - 1][1], heat);
  const days = await A(page, '#op-ps .op-ps-d');
  ok('дни календаря — волной (1-е раньше 14-го)', days.length >= 14 && days[0][0] === 'opPsCell' && days[0][1] < days[13][1], [days[0], days[13]]);
  const split = await A(page, '#op-ps .op-ps-sum .op-st-split');
  ok('полоса «проекты/агентство» проявляется (opPsReveal)', split[0] && split[0][0] === 'opPsReveal', split);
  await page.waitForTimeout(1900);
  s = await N(page, 'done');
  ok('через 2 с — на экране 2', s && s.n === '2', s);
  ok('вход сыгран и снят: класса входа больше нет', await page.evaluate(() => !document.getElementById('op-ps').classList.contains('op-ps-in')));

  console.log('\n[B] выбор дня');
  await page.click('#op-ps [data-k="mode-period"]'); await page.waitForTimeout(100);
  await page.click('#op-ps [data-k="d2026-12-01"]'); await page.click('#op-ps [data-k="d2026-12-14"]'); await page.waitForTimeout(900);
  s = await N(page, 'sel');
  ok('период 1–14 декабря — 3 закрыто', s && s.txt === '3' && s.n === '3', s);
  await page.click('#op-ps [data-k="mode-day"]'); await page.waitForTimeout(900);   /* «День» — встаёт на 14 декабря */
  const was = await N(page, 'sel');
  ok('«День» 14.12 — 0 закрыто, на экране 0', was && was.txt === '0' && was.n === '0', was);
  await page.click('#op-ps [data-k="mode-period"]'); await page.waitForTimeout(100);
  await page.click('#op-ps [data-k="d2026-12-01"]'); await page.click('#op-ps [data-k="d2026-12-14"]'); await page.waitForTimeout(900);
  await page.click('#op-ps [data-k="mode-day"]'); await page.waitForTimeout(40);
  s = await N(page, 'sel');
  ok('с периода (3) на день 14.12 (0): в тексте сразу 0, число идёт от прежних 3 (--n0 = 3, на экране ещё больше 0)', s && s.txt === '0' && s.n0 === '3' && Number(s.n) > 0, s);
  await page.waitForTimeout(900);
  await page.click('#op-ps [data-k="d2026-12-11"]'); await page.waitForTimeout(40);
  s = await N(page, 'sel');
  ok('день 11.12 — в тексте 1, число идёт от прежнего 0 (--n0 = 0)', s && s.txt === '1' && s.n0 === '0', s);
  const dd = await A(page, '#op-ps .op-ps-d:not(.edge)');
  ok('вход календаря не повторяется', dd.every(c => c[0] === 'none'), dd.slice(0, 3));
  const its = await A(page, '#op-ps .op-ps-it');
  ok('строки списка выезжают заново (opPsItem)', its.length === 1 && its[0][0] === 'opPsItem', its);
  await page.waitForTimeout(900);
  s = await N(page, 'sel');
  ok('и приходят к 1', s && s.n === '1', s);
  ok('ошибок страницы нет', errs.length === 0, errs);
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
