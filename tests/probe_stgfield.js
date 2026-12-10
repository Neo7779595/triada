/* probe_stgfield — длинное название этапа не вылезает из поля в окне задачи.

   Названия этапов бывают длинными («Знакомство – определение проблемы · …»).
   Поле «Этап» в окне задачи узкое, и текст вылезал за кнопку. Теперь:
   — в покое текст обрезается многоточием внутри поля;
   — при наведении или фокусе прокручивается до конца и обратно, как бегущая
     строка, — только если не помещается;
   — полное название — в подсказке;
   — при «уменьшить движение» в системе прокрутки нет, остаётся многоточие;
   — остальные поля выбора не меняются. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

const LONG = 'Знакомство – определение проблемы · исследование рынка и конкурентов';
const LONG_LBL = LONG + ' · в работе';           // так поле подписывает этап в работе
const NAME2 = 'Съёмка "<b>жирно</b>" & <img src=x onerror="window.__xss=1">';
const NAME2_LBL = NAME2 + ' · ожидает';
const open = ([LONG, name2]) => {
  window.toast = () => {};
  window.tMe = () => ({ id: 'u1', full_name: 'DTR', role: 'agency_owner', agency_id: 'AG' });
  PROJECTS.length = 0;
  PROJECTS.push({ id: 'p1', name: 'MATRAS PREMIER', status: 'active', _tasks: [], _team: [],
    _stages: [{ id: 's1', name: LONG, status: 'active', idx: 0 }, { id: 's2', name: name2, status: 'wait', idx: 1 }] });
  window._pdProj = 'p1'; pdIdx = 0;
  pdNewTask('wait');
  /* обычное поле выбора рядом — оно не должно измениться */
  const d = document.createElement('div'); d.id = 'probe-plain'; d.style.cssText = 'position:fixed;left:10px;top:10px;width:160px;z-index:99999';
  d.innerHTML = selField('probe-sel', [['a', 'Очень длинное значение обычного поля выбора']], 'a');
  document.body.appendChild(d);
};
/* Видимый край текста — по самому тексту (Range), а не по рамке подписи:
   при overflow:visible текст вылезает за рамку, а рамка — нет. */
const measure = () => {
  const box = document.getElementById('seldd-pd2-stg');
  const btn = box && box.querySelector('.dd-btn'), v = document.getElementById('pd2-stg-lbl');
  if (!btn || !v) return null;
  const b = btn.getBoundingClientRect(), r = v.getBoundingClientRect();
  const rg = document.createRange(); rg.selectNodeContents(v); const tr0 = rg.getBoundingClientRect();
  const inner = v.querySelector('.mq-in');
  const cs = getComputedStyle(v);
  const visR = cs.overflow === 'visible' ? Math.round(tr0.right) : Math.min(Math.round(tr0.right), Math.round(r.right));
  return { btnR: Math.round(b.right), visR, clip: cs.overflow, ell: cs.textOverflow,
    title: btn.getAttribute('title') || '', text: v.textContent,
    anim: inner ? getComputedStyle(inner).animationName : 'none', tr: inner ? getComputedStyle(inner).transform : 'none',
    over: v.scrollWidth - v.clientWidth };
};

(async () => {
  const b = await chromium.launch();
  for (const reduce of [false, true]) {
    const page = await b.newPage({ viewport: { width: 1480, height: 1000 }, reducedMotion: reduce ? 'reduce' : 'no-preference' });
    const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
    await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1200);
    await page.evaluate(open, [LONG, NAME2]);
    await page.waitForTimeout(300);
    if (!reduce) {
      console.log('[A] в покое');
      const A = await page.evaluate(measure);
      ok('окно задачи открыто, поле «Этап» на месте', !!A, A);
      ok('видимый текст не выходит за правый край кнопки', A && A.visR <= A.btnR, A);
      ok('обрезан многоточием внутри поля', A && A.clip === 'hidden' && A.ell === 'ellipsis' && A.over > 0, A);
      ok('полное название — в подсказке', A && A.title === LONG_LBL, A && A.title);

      console.log('\n[B] наведение');
      await page.hover('#seldd-pd2-stg .dd-btn');
      await page.waitForTimeout(3000);   // полсекунды паузы и ~1 с у начала строки — потом едет
      const B = await page.evaluate(measure);
      ok('при наведении название едет — бегущая строка', B && B.anim !== 'none' && B.tr !== 'none' && B.tr !== 'matrix(1, 0, 0, 1, 0, 0)', B);
      ok('и видимый текст всё ещё внутри поля', B && B.clip === 'hidden' && B.visR <= B.btnR, B);
      await page.mouse.move(700, 990);
      await page.waitForTimeout(200);
      const C = await page.evaluate(measure);
      ok('увели мышь — строка вернулась к началу с многоточием', C && C.anim === 'none' && C.text === LONG_LBL && C.ell === 'ellipsis', C);

      console.log('\n[C] клавиатура');
      await page.focus('#seldd-pd2-stg .dd-btn');
      await page.waitForTimeout(300);
      const K1 = await page.evaluate(measure);
      ok('фокус с клавиатуры запускает строку', K1 && K1.anim !== 'none', K1);
      await page.evaluate(() => document.getElementById('pd2-ttl').focus());
      await page.waitForTimeout(200);
      const K2 = await page.evaluate(measure);
      ok('ушёл фокус — строка остановилась', K2 && K2.anim === 'none' && K2.text === LONG_LBL, K2);

      console.log('\n[D] выбор из открытого списка');
      await page.click('#seldd-pd2-stg .dd-btn');
      await page.waitForTimeout(250);
      await page.evaluate(() => { const o = [...document.querySelectorAll('.dd-menu.dd-portal .dd-opt')].find(x => /^Съёмка/.test(x.dataset.l)); o.click(); });
      await page.waitForTimeout(300);
      await page.mouse.move(700, 990);
      const D = await page.evaluate(measure);
      ok('выбранное название — ровно текстом, как в списке', D && D.text === NAME2_LBL, D && D.text);
      ok('подсказка — то же название, с кавычками и знаками как есть', D && D.title === NAME2_LBL, D && D.title);
      const X = await page.evaluate(() => ({ xss: !!window.__xss, tags: !!document.querySelector('#seldd-pd2-stg img, #seldd-pd2-stg b') }));
      ok('ни картинки, ни жирного внутри поля не появилось', !X.xss && !X.tags, X);

      console.log('\n[E] обычное поле выбора не изменилось');
      const E = await page.evaluate(() => { const bx = document.getElementById('seldd-probe-sel'); const v = bx.querySelector('.dd-v');
        return { mq: bx.classList.contains('mq'), title: bx.querySelector('.dd-btn').getAttribute('title'), ell: getComputedStyle(v).textOverflow }; });
      ok('без бегущей строки, подсказки и многоточия — как было', !E.mq && E.title === null && E.ell !== 'ellipsis', E);
    } else {
      console.log('\n[G] «$&» в названии — текст, а не шаблон замены');
      const G = await page.evaluate(() => {
        const NAME3 = '$& onmouseover=window.__xss2=1 x=';                   // без кавычек: _ddH их экранирует, и обработчик стал бы просто строкой
        window.__xss2 = 0;
        const d = document.createElement('div'); d.style.cssText = 'position:fixed;left:10px;top:60px;width:240px;z-index:99999';
        d.innerHTML = mqField('probe-mq', [['a', NAME3]], 'a'); document.body.appendChild(d);
        const btn = d.querySelector('.dd-btn');
        btn.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
        const r = { attrs: [...btn.attributes].map(a => a.name), title: btn.getAttribute('title'), x: window.__xss2, name: NAME3 };
        d.remove(); return r;
      });
      ok('название с «$&» не добавляет кнопке обработчиков и код не выполняется',
        G.attrs.indexOf('onmouseover') < 0 && G.x === 0, G);
      ok('подсказка — то же название, как есть', G.title === G.name, G);

      console.log('\n[F] «уменьшить движение»');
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
