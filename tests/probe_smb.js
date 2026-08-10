/* probe_smb — конструктор карточки SMM: витрина и полка.

   Раньше метрики выбирали списком из десяти строк с формулами в правой
   колонке. Список читают один раз, а раскладку меняют часто: каждый раз
   приходилось прокручивать и вспоминать, что где. Теперь карточка стоит
   сверху в натуральную величину, все десять метрик — плитками на полке
   внизу, и плитку кладут на место перетаскиванием.

   Проверяем то, ради чего это делалось:

   Первое — числа настоящие и общие. Значение на плитке и значение в клетке
   карточки считаются одним вызовом того же кода, что рисует саму карточку в
   списке проектов, — разойтись им негде.

   Второе — перетаскивание работает во все стороны: с полки на место, с места
   на место, с места обратно на полку. И одно движение даёт ровно один
   результат: щелчок после переноса не должен снимать только что положенное.

   Третье — перетаскивание не единственный способ. Клик ставит и снимает,
   звезда делает основной: на тачпаде и с клавиатуры окно остаётся рабочим.

   Четвёртое — правила держатся: мест в сетке ровно четыре, основная одна и
   её нельзя снять, одна метрика не может стоять в двух местах сразу.

   Пятое — окно живое: пришёл новый отчёт, числа обновились сами. */
const { chromium } = require('/home/claude/.npm-global/lib/node_modules/playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

const SETUP = (o) => {
  window.__me = { id: 'u1', full_name: 'DTR', role: 'agency_owner', agency_id: 'AG' };
  window.tMe = () => window.__me; window.ME = window.__me;
  window.__t = ''; window.__ts = [];
  window.toast = t => { window.__t = String(t); window.__ts.push(String(t)); };
  window.LIVE = false; window.SB = null;
  window.__paint = 0; window.paintProjList = () => { window.__paint++; };
  /* PROJECTS и _smmLbAll объявлены через let в самом файле — присвоение в
     window их не подменяет, поэтому правим по имени. */
  PROJECTS.length = 0;
  PROJECTS.push({ id: 'p1', name: 'Artel', logo: 'A', status: 'active' });
  /* Шесть отчётов подряд: столько берёт график основной метрики. */
  const mk = i => ({ er: 8 + i * 0.5, lr: 5 + i * 0.3, tr: 1.4 + i * 0.18, shr: 0.05 + i * 0.01, sr: .9 + i * .1,
    total_reach: 600000 + i * 100000, total_views: 980000 + i * 195000,
    content_total: 60 + i * 7, subscribers_current: 151000 + i * 5500 });
  _smmLbAll = o.empty ? [] : [0, 1, 2, 3, 4, 5].map((v, idx) => ({
    proj: PROJECTS[0], reportId: 'r' + idx, m: mk(5 - idx), period: 'п' + idx,
    ts: '2026-0' + (idx + 1) + '-01' }));
  smmLoadLb = async () => {};
  try { localStorage.removeItem('pjh_smmcard_v1_AG'); } catch (e) {}
  document.getElementById('page-login').classList.add('hidden');
  document.querySelectorAll('.app').forEach(a => a.classList.remove('on'));
  document.getElementById('app-ag').classList.add('on');
  if (typeof smmCfgClose === 'function') smmCfgClose();
  smmCfgOpen('p1');
};

const SNAP = () => {
  const m = document.querySelector('#ov-smmcfg .smmcfg');
  if (!m) return { нет: true };
  const txt = e => (e ? e.textContent.replace(/\s+/g, ' ').trim() : '');
  const slot = i => { const e = m.querySelector('.smb-slot[data-slot="' + i + '"]');
    if (!e) return null;
    return { k: e.getAttribute('data-k') || null, свободно: e.classList.contains('free'),
      код: txt(e.querySelector('.smb-k')), знач: txt(e.querySelector('.smb-v')),
      график: !!e.querySelector('svg.smb-sp'), полос: e.querySelectorAll('.smb-bars i').length }; };
  return {
    слоты: [0, 1, 2, 3, 4].map(slot),
    плитки: [...m.querySelectorAll('.smb-tile')].map(e => ({
      k: e.getAttribute('data-k'), на: e.classList.contains('on'),
      основная: e.classList.contains('is-main'),
      знач: txt(e.querySelector('[data-tv]')), полос: e.querySelectorAll('[data-tb] i').length })),
    пресеты: [...m.querySelectorAll('[data-pre]')].map(e => ({ id: e.getAttribute('data-pre'), on: e.classList.contains('on') })),
    счёт: txt(m.querySelector('[data-cnt]')),
    пипсы: [...m.querySelectorAll('.smb-pips i')].map(e => e.classList.contains('on')),
    применить: !m.querySelector('.pjq-fb .pri.off'),
    пусто: txt(m.querySelector('[data-nodata]')),
    вбок: Math.max(0, m.scrollWidth - m.clientWidth),
  };
};

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1400, height: 1000 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1300);
  await page.evaluate(s => { window.__SNAP = eval('(' + s + ')'); }, SNAP.toString());
  const snap = () => page.evaluate(() => window.__SNAP());
  const open = async (o) => { await page.evaluate(SETUP, o || {}); await page.waitForTimeout(340); };
  const cfg = () => page.evaluate(() => (_smbD ? { main: _smbD.main, cells: _smbD.cells.slice() } : null));
  /* Тянем настоящим указателем: важно, что работает боевой обработчик. */
  const drag = async (from, to) => {
    const s = await page.$(from), d = await page.$(to);
    const a = await s.boundingBox(), q = await d.boundingBox();
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
    await page.mouse.down();
    await page.mouse.move(a.x + a.width / 2 + 22, a.y + a.height / 2 - 15, { steps: 6 });
    await page.mouse.move(q.x + q.width / 2, q.y + q.height / 2, { steps: 14 });
    await page.waitForTimeout(110);
    await page.mouse.up();
    await page.waitForTimeout(420);
  };

  await open();

  console.log('[A] витрина сверху, полка снизу');
  const A = await snap();
  ok('окно открылось', !A.нет, A);
  ok('в карточке пять мест: одна крупная и сетка 2×2',
    A.слоты.length === 5 && A.слоты.every(Boolean), A.слоты);
  ok('у основной метрики есть график, у остальных — полосы',
    A.слоты[0].график === true && A.слоты.slice(1).every(s => s.полос === 6), A.слоты);
  ok('на полке все десять метрик', A.плитки.length === 10, A.плитки.length);
  ok('и у каждой плитки своя мини-полоса по шести отчётам',
    A.плитки.every(t => t.полос === 6), A.плитки.map(t => t.k + ':' + t.полос));
  ok('и своё число, а не прочерк',
    A.плитки.every(t => /\d/.test(t.знач || '')), A.плитки.map(t => t.k + ':' + t.знач));
  ok('ничего не вылезает вбок', A.вбок <= 1, A.вбок);
  ok('готовых раскладок три и «Своя»', A.пресеты.length === 4, A.пресеты);

  console.log('\n[B] числа настоящие и общие для полки и карточки');
  const B = await page.evaluate(() => {
    const m = document.querySelector('#ov-smmcfg .smmcfg');
    const out = {};
    [1, 2, 3, 4].forEach(i => { const e = m.querySelector('.smb-slot[data-slot="' + i + '"]');
      const k = e && e.getAttribute('data-k'); if (!k) return;
      const t = m.querySelector('.smb-tile[data-k="' + k + '"] [data-tv]');
      out[k] = { вКлетке: e.querySelector('.smb-v').textContent.trim(), наПолке: t.textContent.trim() }; });
    /* то же самое, но глазами самой карточки проекта */
    const R = _pjhSmmBuild(_pjhSmmMine('p1'), pjhMetCfg());
    return { out, карточка: R.cells.map(c => ({ k: c.k, v: c.v })), герой: R.main.v,
      вОкне: m.querySelector('.smb-slot[data-slot="0"] .smb-v').textContent.trim() };
  });
  ok('число на плитке совпадает с числом в клетке',
    Object.keys(B.out).length === 4 && Object.values(B.out).every(x => x.вКлетке === x.наПолке), B.out);
  ok('и то же число стоит на настоящей карточке проекта',
    B.карточка.every(c => !B.out[c.k] || B.out[c.k].вКлетке === c.v) && B.герой === B.вОкне, B);
  ok('число не выдумано, а взято из отчёта',
    /\d/.test(B.вОкне) && B.вОкне !== '—', B.вОкне);

  console.log('\n[C] перетаскивание во все стороны');
  await open();
  await drag('.smb-tile[data-k="sr"]', '.smb-slot[data-slot="2"]');
  const C1 = await cfg();
  ok('плитка с полки встала на выбранное место', C1.cells[1] === 'sr', C1);
  ok('вытесненная метрика вернулась на полку', C1.cells.indexOf('reach') < 0, C1);
  await drag('.smb-slot[data-slot="2"]', '.smb-slot[data-slot="4"]');
  const C2 = await cfg();
  ok('перенос с места на место меняет их местами',
    C2.cells[3] === 'sr' && C2.cells[1] === C1.cells[3], C2);
  await drag('.smb-slot[data-slot="4"]', '.smb-shelf');
  const C3 = await cfg();
  ok('бросок на полку освобождает место', C3.cells[3] === null, C3);
  const C4 = await snap();
  ok('и место показано свободным, а не пустым молчанием',
    C4.слоты[4].свободно === true && C4.применить === false, C4.слоты[4]);
  ok('счётчик мест показывает недобор, а не бодрое «4 из 4»',
    /3/.test(C4.счёт || '') && !/4 из 4/.test(C4.счёт || '') &&
    C4.пипсы.filter(Boolean).length === 3, { счёт: C4.счёт, пипсы: C4.пипсы });
  /* Одно движение — один результат: щелчок после переноса не должен снимать
     только что положенное обратно. */
  await open();
  await drag('.smb-tile[data-k="cr"]', '.smb-slot[data-slot="1"]');
  await page.waitForTimeout(200);
  const C5 = await cfg();
  ok('перенос не отменяется собственным щелчком', C5.cells[0] === 'cr', C5);
  /* Дрогнула рука: нажали на плитку, сдвинули на десяток пикселей и отпустили
     там же. Это уже перенос, а не клик — и он никуда не попал. Метрика не
     должна встать на карточку «сама». */
  await open();
  await page.click('.smb-tile[data-k="aud"] .smb-hit'); await page.waitForTimeout(220);
  const C6 = await page.evaluate(async () => {
    const t = document.querySelector('.smb-tile[data-k="sr"]');
    const r = t.getBoundingClientRect();
    const x = r.left + 30, y = r.top + 30;
    const opt = (cx, cy) => ({ bubbles: true, cancelable: true, clientX: cx, clientY: cy, pointerId: 1, button: 0, isPrimary: true });
    t.dispatchEvent(new PointerEvent('pointerdown', opt(x, y)));
    document.dispatchEvent(new PointerEvent('pointermove', opt(x + 12, y + 6)));
    await new Promise(r2 => setTimeout(r2, 40));
    document.dispatchEvent(new PointerEvent('pointerup', opt(x + 12, y + 6)));
    t.querySelector('.smb-hit').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    await new Promise(r2 => setTimeout(r2, 80));
    return _smbD.cells.slice();
  });
  ok('дрогнувшая рука не ставит метрику сама', C6.indexOf('sr') < 0, C6);

  console.log('\n[D] перетаскивание не единственный способ');
  await open();
  await page.click('.smb-tile[data-k="aud"] .smb-hit'); await page.waitForTimeout(240);
  const D1 = await cfg();
  ok('клик по стоящей метрике снимает её', D1.cells.indexOf('aud') < 0, D1);
  await page.click('.smb-tile[data-k="err"] .smb-hit'); await page.waitForTimeout(240);
  const D2 = await cfg();
  ok('клик по свободной ставит её на освободившееся место', D2.cells.indexOf('err') >= 0, D2);
  await page.click('.smb-tile[data-k="lr"] .smb-star'); await page.waitForTimeout(240);
  const D3 = await cfg();
  ok('звезда делает метрику основной', D3.main === 'lr', D3);
  const D4 = await snap();
  ok('и на полке видно, какая из них основная',
    D4.плитки.filter(t => t.основная).length === 1 &&
    D4.плитки.filter(t => t.основная)[0].k === 'lr', D4.плитки.filter(t => t.основная));
  ok('а стоящие на карточке притушены', D4.плитки.filter(t => t.на).length === 5, D4.плитки.filter(t => t.на).map(t => t.k));

  console.log('\n[E] правила держатся');
  await open();
  await page.click('.smb-tile[data-k="lr"] .smb-hit'); await page.waitForTimeout(240);
  const E1 = await page.evaluate(() => ({ t: window.__t, cells: _smbD.cells.slice() }));
  ok('пятую метрику в сетку не пускают', E1.cells.indexOf('lr') < 0, E1);
  ok('и говорят, почему', /четыре места/i.test(E1.t || ''), E1.t);
  await page.evaluate(() => { window.__t = ''; smmCfgSlot(0); }); await page.waitForTimeout(200);
  const E2 = await page.evaluate(() => ({ t: window.__t, main: _smbD.main }));
  ok('основную метрику снять нельзя', E2.main === 'er', E2);
  ok('и это объяснено словами', /основная/i.test(E2.t || ''), E2.t);
  await page.evaluate(() => smmCfgMain('reach')); await page.waitForTimeout(240);
  const E3 = await cfg();
  ok('метрика из сетки, ставшая основной, из сетки уходит',
    E3.main === 'reach' && E3.cells.indexOf('reach') < 0, E3);
  ok('а прежняя основная занимает её место — сетка не редеет',
    E3.cells.indexOf('er') >= 0 && E3.cells.filter(Boolean).length === 4, E3);
  const E4 = await page.evaluate(() => { const c = _smbD.cells.concat([_smbD.main]);
    return c.filter(Boolean).length - new Set(c.filter(Boolean)).size; });
  ok('одна метрика не стоит в двух местах сразу', E4 === 0, E4);

  console.log('\n[F] готовые раскладки');
  await open();
  await page.click('[data-pre="eng"]'); await page.waitForTimeout(260);
  const F1 = await cfg(); const F2 = await snap();
  ok('раскладка «Вовлечение» применилась целиком',
    F1.main === 'er' && F1.cells.join() === 'lr,cr,sr,shr', F1);
  ok('и отмечена именно она',
    F2.пресеты.filter(p => p.on).length === 1 && F2.пресеты.filter(p => p.on)[0].id === 'eng', F2.пресеты);
  await page.click('.smb-tile[data-k="shr"] .smb-hit'); await page.waitForTimeout(240);
  const F3 = await snap();
  ok('тронул раскладку — она снова «Своя»',
    F3.пресеты.filter(p => p.on).length === 1 && F3.пресеты.filter(p => p.on)[0].id === 'own', F3.пресеты);

  console.log('\n[G] что сохраняется');
  await open();
  await page.click('[data-pre="reach"]'); await page.waitForTimeout(240);
  const G1 = await page.evaluate(() => { window.__paint = 0; smmCfgApply();
    return { store: localStorage.getItem('pjh_smmcard_v1_AG'), окно: !!document.querySelector('#ov-smmcfg.on'),
      перерисовка: window.__paint, t: window.__t }; });
  const g1 = JSON.parse(G1.store || 'null');
  ok('«Применить» сохраняет раскладку', g1 && g1.main === 'reach' && g1.cells.join() === 'views,aud,content,er', G1.store);
  ok('и карточки проектов перерисовываются', G1.перерисовка >= 1, G1);
  await open();
  await page.click('.smb-tile[data-k="aud"] .smb-hit'); await page.waitForTimeout(220);
  const G2 = await page.evaluate(() => { const было = localStorage.getItem('pjh_smmcard_v1_AG');
    window.__t = ''; smmCfgApply();
    return { было, стало: localStorage.getItem('pjh_smmcard_v1_AG'), t: window.__t, открыто: !!_smbD }; });
  ok('незаполненную сетку не сохраняют', G2.было === G2.стало && G2.открыто === true, G2);
  ok('и просят дозаполнить', /четыре/i.test(G2.t || ''), G2.t);
  const G3 = await page.evaluate(() => { smmCfgReset();
    return { main: _smbD.main, cells: _smbD.cells.slice(), ждём: PJH_MET_DEF }; });
  ok('«По умолчанию» возвращает исходную раскладку',
    G3.main === G3.ждём.main && G3.cells.join() === G3.ждём.cells.join(), G3);

  console.log('\n[H] окно живое: пришёл отчёт — числа обновились');
  await open();
  const H = await page.evaluate(async () => {
    const было = document.querySelector('#ov-smmcfg .smb-tile[data-k="reach"] [data-tv]').textContent.trim();
    _smmLbAll.unshift({ proj: PROJECTS[0], reportId: 'rN', period: 'новый', ts: '2027-01-01',
      m: { er: 20, lr: 9, tr: 3, shr: .2, sr: 2, total_reach: 2500000, total_views: 4000000,
           content_total: 200, subscribers_current: 300000 } });
    smmCfgLive();
    await new Promise(r => setTimeout(r, 200));
    return { было, стало: document.querySelector('#ov-smmcfg .smb-tile[data-k="reach"] [data-tv]').textContent.trim(),
      вКлетке: (document.querySelector('#ov-smmcfg .smb-slot[data-k="reach"] .smb-v') || {}).textContent };
  });
  ok('число на полке догнало новый отчёт', H.стало !== H.было && /2/.test(H.стало), H);
  ok('и в карточке оно такое же', (H.вКлетке || '').trim() === H.стало, H);

  console.log('\n[I] проект без отчётов');
  await open({ empty: true });
  const I = await snap();
  ok('окно всё равно открылось и раскладку менять можно', !I.нет && I.слоты.length === 5, I);
  ok('а про отсутствие отчёта сказано словами', /нет SMM-отчёта/i.test(I.пусто || ''), I.пусто);
  const I2 = await page.evaluate(() => { smmCfgCell('sr'); return _smbD.cells.slice(); });
  ok('и раскладка всё равно правится', I2.indexOf('sr') >= 0 || I2.indexOf(null) < 0, I2);

  console.log('\n[J] перетаскивание видно');
  await open();
  const J = await page.evaluate(async () => {
    const t = document.querySelector('.smb-tile[data-k="sr"]');
    const r = t.getBoundingClientRect();
    const opt = c => ({ bubbles: true, clientX: c.x, clientY: c.y, pointerId: 1, button: 0, isPrimary: true });
    t.dispatchEvent(new PointerEvent('pointerdown', opt({ x: r.left + 20, y: r.top + 20 })));
    document.dispatchEvent(new PointerEvent('pointermove', opt({ x: r.left + 90, y: r.top - 60 })));
    await new Promise(r2 => setTimeout(r2, 60));
    const g = document.querySelector('.smb-ghost');
    const res = { призрак: !!g, текст: g ? g.textContent.replace(/\s+/g, ' ').trim() : '',
      поднята: t.classList.contains('lift'), курсор: document.body.classList.contains('smb-drag') };
    document.dispatchEvent(new PointerEvent('pointerup', opt({ x: r.left + 90, y: r.top - 60 })));
    await new Promise(r2 => setTimeout(r2, 60));
    res.убрался = !document.querySelector('.smb-ghost');
    res.вернулась = !t.classList.contains('lift');
    return res;
  });
  ok('под курсором едет сама метрика, а не пустой контур',
    J.призрак === true && /SR/.test(J.текст), J);
  ok('исходная плитка при этом притушена', J.поднята === true && J.курсор === true, J);
  ok('после броска ничего не остаётся висеть', J.убрался === true && J.вернулась === true, J);

  console.log(errs.length ? '\nОШИБКИ: ' + JSON.stringify(errs.slice(0, 3)) : '');
  ok('ни один экран не бросил ошибку', errs.length === 0, errs.slice(0, 3));
  await b.close();
  console.log(`\n${pass} ok · ${fail} fail`);
  process.exit(fail ? 1 : 0);
})();
