/* probe_kshort — числа SMM-отчёта вставляют как есть из Instagram: «12.5K», «12,3 тыс.», «12,345». Раньше они читались в тысячу раз меньше. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
(async () => {
  const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: 1300, height: 900 }, timezoneId: 'Asia/Tashkent' })).newPage(), errs = []; p.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await p.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => typeof smmNumOf === 'function');

  console.log('[A] счётчики отчёта');
  const T = [['12.5K', 12500], ['12,5K', 12500], ['12,3 тыс.', 12300], ['12,3 тыс', 12300], ['1.2M', 1200000], ['1,2 млн', 1200000], ['3к', 3000], ['12,345', 12345], ['9.740', 9740], ['1,234,567', 1234567], ['1.234.567', 1234567], ['12 345', 12345],
    ['1 234 567', 1234567], ['1,234.5', 1234.5], ['1.234,5', 1234.5], ['34,5', 34.5], ['0.125', 0.125], ['980', 980], ['-120', -120], ['−1,2K', -1200], ['5 мин', 5], ['', null], ['—', null], ['нет', null], [12.345, 12.345]];
  const A = await p.evaluate(T => T.map(([v]) => smmNumOf(v)), T);
  T.forEach(([v, w], i) => { if (A[i] !== w) ok('«' + v + '» = ' + w, false, A[i]); }); ok(T.length + ' записей прочитаны верно', T.every(([, w], i) => A[i] === w));
  const R = await p.evaluate(() => { _smmCur = { metrics: smmEmptyPayload().metrics, prev: {}, goals: {}, reels: [], posts: [], rubrics: [] }; const k = ['smmMark', 'smmComputeGeneral', 'smmGenVals'].map(n => [n, window[n]]); k.forEach(([n]) => { window[n] = () => {}; });
    smmSetMetric('goals', 'er', '3.125'); smmSetMetric('m', 'er', '4,5%'); smmSetMetric('m', 'total_reach', '12.345'); k.forEach(([n, f]) => { window[n] = f; }); return [_smmCur.goals.er, _smmCur.metrics.er, _smmCur.metrics.total_reach]; });
  ok('проценты остаются дробью, охват — тысячами', R.join() === '3.125,4.5,12345', R);
  const G = await p.evaluate(() => ['12.5K', '12,3 тыс.', '10,559', '34,0', '1.2M'].map(smgNum));
  ok('Google Таблица понимает сокращения, прежнее не изменилось', G.join() === '12500,12300,10559,34,1200000', G);
  const I = await p.evaluate(() => { const t = document.createElement('textarea'); t.id = 'smm-paste-ta-item'; t.value = '12.5K по улице\t12.5K\t9,740\t1,2 тыс.\t30\t5\t2\tКейсы\treels\nВторой\t900\t800\t10\t1\t0\t0'; document.body.appendChild(t);
    const k = ['smmMark', 'smmRender', 'smmRefreshRubrics', 'smmRefreshMetrics'].map(n => [n, window[n]]); k.forEach(([n]) => { window[n] = () => {}; }); _smmCur.reels = []; try { smmPasteImport(); } catch (e) {} k.forEach(([n, f]) => { window[n] = f; }); t.remove(); return _smmCur.reels.map(r => [r.views, r.reach, r.likes]); });
  ok('вставка строками: первая строка «12.5K» — не шапка', JSON.stringify(I) === '[[12500,9740,1200],[900,800,10]]', I);

  ok('ошибок страницы нет', !errs.length, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail'); await b.close(); process.exit(fail ? 1 : 0);
})();
