/* probe_lightcards — карточки операционки проекта и окно часов в светлой теме.

   Что охраняет:
   — карточка задачи на светлом белая и чистая: ни серого градиента, ни внутренних теней от тёмной темы;
   — календарь в окне часов белый, «+ Задача» и «+ Событие» — светлые, без серо-болотного оттенка;
   — время на карточке стоит одной строкой;
   — тёмная тема осталась прежней. */
const { chromium } = require('playwright');
const { setup } = require('./_fake_agency');
const { auditDom } = require('./theme/contrast');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

(async () => {
  const b = await chromium.launch();
  const open = async theme => {
    const ctx = await b.newContext({ viewport: { width: 1500, height: 1000 }, timezoneId: 'Asia/Tashkent' });
    await ctx.route(u => !/^http:\/\/127\.0\.0\.1[:/]/.test(String(u)), r => r.abort());
    const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(String(e).slice(0, 160)));
    await p.goto('http://127.0.0.1:8897/index.html?theme=' + theme, { waitUntil: 'load' }); await p.waitForTimeout(800);
    await p.evaluate(setup, { projects: 6, tasks: 4, ops: 20 });
    await p.evaluate(() => { document.getElementById('page-login').classList.add('hidden'); return window.tLoadAll('agency_owner'); }); await p.waitForTimeout(500);
    await p.evaluate(() => { agNav('projects'); openProject(0); }); await p.waitForTimeout(700);
    await p.evaluate(() => { const st = ['wait', 'active', 'review', 'review', 'done', 'done', 'active', 'wait'];
      PROJECTS[0]._tasks.forEach((t, k) => { t.status = st[k % 8]; t.difficulty = ['hard', 'medium', 'easy', null][k % 4]; t.priority = 'medium'; t.time_spent = 3600 * (k + 1); t.review_spent = 110000; t.attachments = [{ name: 'a', url: 'https://x' }]; if (k === 1) t.timer_started = new Date(Date.now() - 5e6).toISOString(); }); pdTab('kanban'); });
    await p.waitForTimeout(1200); return p;
  };
  const LOOK = () => { const cs = (s, x) => { const e = document.querySelector(s); return e ? getComputedStyle(e, x) : null; }, seen = s => { const c = cs(s); return c && { bg: c.backgroundColor, img: c.backgroundImage, sh: c.boxShadow }; };
    return { card: seen('.pk-card:not(.has-diff)'), diff: seen('.pk-card.has-diff'), stage: seen('.pk-stage'), tag: seen('.pk-diff-tag'), timer: seen('.pk-timer.mini'), col: seen('.pk-col'),
      lines: [...document.querySelectorAll('.pk-time')].filter(e => e.getBoundingClientRect().height > parseFloat(getComputedStyle(e).fontSize) * 1.9).length }; };

  const l = await open('light'), L = await l.evaluate(LOOK), white = 'rgb(255, 255, 255)';
  for (const [n, k] of [['без сложности', 'card'], ['со сложностью', 'diff']]) ok('карточка ' + n + ' — белая, без градиента и внутренних теней', L[k].bg === white && L[k].img === 'none' && !/inset/.test(L[k].sh), L[k]);
  ok('колонка чуть темнее карточки', L.col.bg !== white, L.col);
  ok('метки этапа и сложности — ровная заливка', [L.stage, L.tag].every(x => x.img === 'none' && x.sh === 'none'), [L.stage, L.tag]);
  ok('у строки времени нет лишней черты', L.timer.sh === 'none', L.timer);
  ok('время — одной строкой', L.lines === 0, L.lines);
  const bad = await l.evaluate(auditDom, {});
  const low = bad.text.filter(x => /pk-/.test(JSON.stringify(x)));
  ok('весь текст на карточках читается (4,5:1)', !low.length, low.slice(0, 5));
  await l.evaluate(() => agClockModal()); await l.waitForTimeout(1500);
  const C = await l.evaluate(() => { const c = document.createElement('canvas').getContext('2d'), rgb = s => { const x = getComputedStyle(document.querySelector(s)).backgroundColor; c.clearRect(0, 0, 1, 1); c.fillStyle = '#fff'; c.fillRect(0, 0, 1, 1); c.fillStyle = x; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3); };
    return { cal: rgb('.clk3-cal'), task: rgb('.clk3-ab.task'), ev: rgb('.clk3-ab.ev') }; });
  ok('календарь — белый', C.cal.join() === '255,255,255', C.cal);
  /* Чистый оттенок: 6% своего цвета на белом. Зелёный 16,107,62 → 241,246,243; бирюзовый 7,106,90 → 240,246,245. */
  const near = (a, w) => a.every((v, i) => Math.abs(v - w[i]) <= 1);
  ok('«+ Задача» и «+ Событие» — светлая чистая заливка', near(C.task, [241, 246, 243]) && near(C.ev, [240, 246, 245]), C);
  const T = await l.evaluate(() => ['', 'l1', 'l2', 'l3', 'past l3'].map(k => { const e = document.createElement('button'); e.className = 'clk3-c today ' + k; e.style.transition = e.style.animation = 'none'; e.textContent = '23'; document.querySelector('.clk3-grid7').appendChild(e); const c = getComputedStyle(e), v = c.backgroundColor + ' ' + c.color; e.remove(); return v; }));
  ok('«сегодня» — бирюзовый с белой цифрой, даже если на день есть дела или просрочка', T.every(x => x === 'rgb(7, 106, 90) rgb(255, 255, 255)'), T);
  const K = (await l.evaluate(auditDom, {})).text.filter(x => /clk3-/.test(JSON.stringify(x)));
  ok('весь текст в окне часов читается (4,5:1)', !K.length, K.slice(0, 5));
  await l.evaluate(() => pd2Close()); await l.waitForTimeout(400);
  const G = await l.evaluate(async () => { const c = document.querySelector('.pk-card'); c.style.transition = 'none'; const a = getComputedStyle(c).boxShadow; c.classList.add('dragging'); const d = getComputedStyle(c).boxShadow; c.classList.remove('dragging'); return [a, d]; });
  ok('карточка в руке приподнята: тень глубже', G[0] !== G[1], G);
  ok('без ошибок на странице', !l.errs.length, l.errs);
  const d = await open('dark'), D = await d.evaluate(LOOK);
  ok('в тёмной теме карточка прежняя: пластина с объёмом', /gradient/.test(D.diff.img) && /inset/.test(D.diff.sh), D.diff);
  await b.close();
  console.log('\n' + pass + ' ok · ' + fail + ' fail'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('CRASH', e.message); process.exit(2); });
