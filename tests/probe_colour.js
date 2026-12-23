/* probe_colour — цвет агентства из базы не может принести на страницу код.
   Владелец агентства меняет свой цвет сам, а видит его администратор: в таблице агентств и в карточке.
   На бумаге: строка «"><img onerror…>» цветом не является → #37E6C8; «#8A8FFF» остаётся как есть.
   Подменяется только дверь наружу: клиента Supabase нет, запросы отрезаны. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort()); await p.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(1200);
  const r = await p.evaluate(async () => {
    const c = { emp: {}, cl: {}, pr: {} }, row = (id, accent) => ({ id, name: 'DTR SYSTEM', slug: id, plan: 'dtr_core', status: 'active', accent });
    const bad = window.mapAgency(row('a1', '"><img src=x onerror="window.__xss=1">'), c), good = window.mapAgency(row('a2', '#8A8FFF'), c);
    AGENCIES.length = 0; AGENCIES.push(bad, good); document.querySelectorAll('.app').forEach(x => x.classList.remove('on')); document.getElementById('app').classList.add('on');
    try { await genNav('agencies'); } catch (_) {} try { openDrawer('a1'); } catch (_) {}
    await new Promise(r => setTimeout(r, 500)); return { bad: bad.accent, good: good.accent, xss: window.__xss || 0, img: document.querySelectorAll('#app img[src="x"],#drawer img[src="x"]').length, open: document.getElementById('drawer').textContent.includes('DTR SYSTEM') };
  });
  ok('строка с кодом вместо цвета заменена обычным цветом, настоящий цвет сохранён', r.bad === '#37E6C8' && r.good === '#8A8FFF', r);
  ok('таблица агентств и карточка открылись, чужой код не выполнился', r.open && !r.xss && !r.img, r);
  const cm = await p.evaluate(() => { const d = document.createElement('div'); d.innerHTML = _cpCmAvatarHTML({ name: 'Нур-Ислам', color: '"><img src=y>' }) + _cpCmRoleLabel('<img src=y>') + _cpCmAvatarHTML({ name: 'Мираншах', color: '#8A8FFF' }); return { img: d.querySelectorAll('img').length, c: d.querySelectorAll('.cp-cm-avatar')[1].style.background }; });
  ok('комментарий в контент-плане: цвет и роль автора кода не приносят, настоящий цвет на месте', cm.img === 0 && cm.c === 'rgb(138, 143, 255)', cm);
  await b.close(); console.log('\n' + pass + ' ok · ' + fail + ' fail'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
