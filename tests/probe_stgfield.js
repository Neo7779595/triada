/* probe_stgfield — длинное название этапа не вылезает из поля в окне задачи.

   Названия этапов бывают длинными («Знакомство – определение проблемы · …»).
   Поле «Этап» в окне задачи узкое, и текст вылезал за кнопку. Теперь:
   — в покое текст обрезается многоточием внутри поля;
   — при наведении или фокусе прокручивается до конца и обратно, как бегущая
     строка, — только если не помещается;
   — полное название — в подсказке;
   — при «уменьшить движение» в системе прокрутки нет, остаётся многоточие. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

const LONG = 'Знакомство – определение проблемы · исследование рынка и конкурентов';
const open = (LONG) => {
  window.toast = () => {};
  window.tMe = () => ({ id: 'u1', full_name: 'DTR', role: 'agency_owner', agency_id: 'AG' });
  PROJECTS.length = 0;
  PROJECTS.push({ id: 'p1', name: 'MATRAS PREMIER', status: 'active', _tasks: [], _team: [],
    _stages: [{ id: 's1', name: LONG, status: 'active', idx: 0 }, { id: 's2', name: 'Съёмка', status: 'wait', idx: 1 }] });
  window._pdProj = 'p1'; pdIdx = 0;
  pdNewTask('wait');
};
const measure = () => {
  const box = document.getElementById('seldd-pd2-stg');
  const btn = box && box.querySelector('.dd-btn'), v = document.getElementById('pd2-stg-lbl');
  if (!btn || !v) return null;
  const b = btn.getBoundingClientRect(), r = v.getBoundingClientRect();
  const inner = v.querySelector('.mq-in');
  const tr = inner ? getComputedStyle(inner).transform : 'none';
  const anim = inner ? getComputedStyle(inner).animationName : 'none';
  return { btnR: Math.round(b.right), lblR: Math.round(r.right), clip: getComputedStyle(v).overflow, ell: getComputedStyle(v).textOverflow,
    title: btn.getAttribute('title') || v.getAttribute('title') || '', text: v.textContent, anim, tr, over: v.scrollWidth - v.clientWidth };
};

(async () => {
  const b = await chromium.launch();
  for (const reduce of [false, true]) {
    const page = await b.newPage({ viewport: { width: 1480, height: 1000 }, reducedMotion: reduce ? 'reduce' : 'no-preference' });
    const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
    await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1200);
    await page.evaluate(open, LONG);
    await page.waitForTimeout(300);
    if (!reduce) {
      console.log('[A] в покое');
      const A = await page.evaluate(measure);
      ok('окно задачи открыто, поле «Этап» на месте', !!A, A);
      ok('текст не выходит за правый край кнопки', A && A.lblR <= A.btnR, A);
      ok('обрезан многоточием внутри поля', A && A.clip === 'hidden' && A.ell === 'ellipsis' && A.over > 0, A);
      ok('полное название — в подсказке (вместе со статусом этапа)', A && A.title === A.text && A.title.indexOf(LONG) === 0, A && A.title);

      console.log('\n[B] наведение');
      await page.hover('#seldd-pd2-stg .dd-btn');
      await page.waitForTimeout(3000);   // полсекунды паузы и ~1 с у начала строки — потом едет
      const B = await page.evaluate(measure);
      ok('при наведении название едет — бегущая строка', B && B.anim !== 'none' && B.tr !== 'none' && B.tr !== 'matrix(1, 0, 0, 1, 0, 0)', B);
      ok('и всё ещё не выходит за край поля', B && B.lblR <= B.btnR, B);
      await page.mouse.move(5, 5);
      await page.waitForTimeout(200);
      const C = await page.evaluate(measure);
      ok('увели мышь — строка вернулась к началу с многоточием', C && C.anim === 'none' && C.text.indexOf(LONG) === 0 && C.ell === 'ellipsis', C);

      console.log('\n[C] выбрали короткий этап');
      await page.evaluate(() => { const o = [...document.querySelectorAll('.dd-opt')].find(x => /^Съёмка/.test(x.dataset.l)); selPick('pd2-stg', o.dataset.v, o.dataset.l, o); });
      await page.hover('#seldd-pd2-stg .dd-btn');
      await page.waitForTimeout(600);
      const D = await page.evaluate(measure);
      ok('короткое название не бегает', D && D.anim === 'none' && /^Съёмка/.test(D.text) && D.over <= 0, D);
      ok('подсказка обновилась вместе с выбором', D && D.title === D.text, D);
    } else {
      console.log('\n[D] «уменьшить движение»');
      await page.hover('#seldd-pd2-stg .dd-btn');
      await page.waitForTimeout(900);
      const R = await page.evaluate(measure);
      ok('строка не бегает, остаётся многоточие', R && R.anim === 'none' && R.ell === 'ellipsis', R);
    }
    ok('ошибок страницы нет' + (reduce ? ' (меньше движения)' : ''), errs.length === 0, errs);
    await page.close();
  }
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
