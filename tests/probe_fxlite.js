/* probe_fxlite — на слабом устройстве окна открываются без размытия фона под ними.

   Живое размытие затемнения (backdrop-filter) — самое дорогое при открытии
   окна на слабом телефоне. Устройство с памятью 4 ГБ и меньше
   (navigator.deviceMemory) получает html.fx-lite: затемнение без размытия и
   чуть плотнее. Анимации и стекло самих окон — как были. 'fx-lite' в
   localStorage ('1' / '0') включает и выключает режим вручную.
   Что здесь ломается:
   — сильное устройство теряет размытие (режим включился не там);
   — слабое его не теряет (порог, ранний скрипт, правило перебито);
   — вместе с размытием пропала анимация открытия или стекло окна;
   — класс ставится поздно — первый кадр успевает нарисоваться с размытием. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

(async () => {
  const b = await chromium.launch();
  const errs = [];
  /* mem — что сообщает браузер (undefined — как Safari), flag — 'fx-lite' в localStorage. */
  const open = async (mem, flag) => {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.route(u => !/^http:\/\/127\.0\.0\.1[:/]/.test(String(u)), r => r.abort());
    await ctx.addInitScript(([mem, flag]) => {
      Object.defineProperty(Navigator.prototype, 'deviceMemory', { configurable: true, get: () => mem });
      try { if (flag != null) localStorage.setItem('fx-lite', flag); else localStorage.removeItem('fx-lite'); } catch (_) {}
      document.addEventListener('DOMContentLoaded', () => { window.__liteAtDcl = document.documentElement.classList.contains('fx-lite'); });
    }, [mem, flag]);
    const page = await ctx.newPage();
    page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
    await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(600);
    return { ctx, page };
  };
  /* Окно через pd2Open — тот же путь, что у окна часов, проекта и остальных. */
  const look = (page, html) => page.evaluate(async (html) => {
    pd2Open(html);
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    const ov = document.getElementById('ov-pd2'), cs = getComputedStyle(ov), m = ov.querySelector('.modal'), ms = m && getComputedStyle(m);
    const r = { lite: document.documentElement.classList.contains('fx-lite'), atDcl: window.__liteAtDcl,
      bf: cs.backdropFilter, bg: cs.backgroundColor, anim: cs.animationName,
      modalBf: ms && ms.backdropFilter, modalAnim: ms && ms.animationName, modalBg: ms && ms.backgroundColor };
    pd2Close();
    return r;
  }, html);
  const MODAL = '<div class="modal"><div class="modal-h"><h3>Нур-Ислам</h3></div><div class="modal-b">DeTroyd Smart</div></div>';
  const PLAN = '<div class="modal ag-pp-modal"><div class="modal-b">DTR SYSTEM</div></div>';

  console.log('[A] сильное устройство (8 ГБ) — всё как было');
  const S = await open(8, null);
  const A = await look(S.page, MODAL);
  ok('класса fx-lite нет', A.lite === false, A);
  ok('затемнение размыто (blur 3px) и прозрачность прежняя — rgba(5, 6, 8, 0.66)', A.bf === 'blur(3px)' && A.bg === 'rgba(5, 6, 8, 0.66)', A);
  const AP = await look(S.page, PLAN);
  ok('окно тарифов — прежнее сильное размытие blur(22px) saturate(1.5)', AP.bf === 'blur(22px) saturate(1.5)' && AP.bg === 'rgba(3, 4, 6, 0.72)', AP);
  await S.ctx.close();

  console.log('\n[B] слабое устройство (2 ГБ) — затемнение без размытия, плотнее');
  const W = await open(2, null);
  const B = await look(W.page, MODAL);
  ok('класс fx-lite стоит раньше DOMContentLoaded — его ставит ранний скрипт, а не загрузчик', B.lite === true && B.atDcl === true, B);
  ok('у затемнения нет размытия, плотность 0,8 вместо 0,66', B.bf === 'none' && B.bg === 'rgba(5, 6, 8, 0.8)', B);
  ok('анимация открытия на месте: затемнение ovFade, у окна — та же, что на сильном', B.anim === 'ovFade' && B.anim === A.anim && B.modalAnim === A.modalAnim, { weak: [B.anim, B.modalAnim], strong: [A.anim, A.modalAnim] });
  ok('стекло самого окна то же, что на сильном (размытие и фон окна)', B.modalBf === A.modalBf && B.modalBg === A.modalBg, { weak: [B.modalBf, B.modalBg], strong: [A.modalBf, A.modalBg] });
  const BP = await look(W.page, PLAN);
  ok('окно тарифов — без размытия, плотность 0,86 вместо 0,72', BP.bf === 'none' && BP.bg === 'rgba(3, 4, 6, 0.86)', BP);
  const BO = await W.page.evaluate(() => [...document.querySelectorAll('.ov')].map(o => getComputedStyle(o).backdropFilter).filter(v => v !== 'none'));
  ok('ни одно затемнение .ov на странице не размыто', BO.length === 0, BO);
  /* Все затемнения во весь экран: в режиме — без размытия и с плотностью на
     бумаге (тот же оттенок, альфа +0,14…0,16). Элементы ставим сами — так
     проверяется правило, а не то, открыто ли сейчас такое окно. */
  const ALL = await W.page.evaluate((spec) => spec.map(([cls, id]) => {
    const e = document.createElement('div'); if (cls) e.className = cls; if (id) e.id = id + '-probe';
    const host = id === 'ov-pd2' ? document.getElementById('ov-pd2') : null;
    const el = host || e; if (!host) document.body.appendChild(e);
    if (host) { host.classList.add('ov-plan'); }
    const cs = getComputedStyle(el), r = [cls || '#' + id, cs.backdropFilter, cs.backgroundColor];
    if (host) host.classList.remove('ov-plan'); else e.remove();
    return r;
  }), [['ssw'], ['nav-scrim'], ['smm-mov'], ['pd-bdask'], ['bf-prev-ov'], ['hk-ov'], ['ntf-scrim'], ['kpi3-scrim'], ['m-more-scrim'], ['m-prof-scrim']]);
  const EXP = { ssw: 'rgba(5, 6, 8, 0.8)', 'nav-scrim': 'rgba(5, 6, 8, 0.76)', 'smm-mov': 'rgba(8, 10, 14, 0.86)', 'pd-bdask': 'rgba(0, 0, 0, 0.7)', 'bf-prev-ov': 'rgba(6, 12, 16, 0.84)',
    'hk-ov': 'rgba(5, 6, 8, 0.7)', 'ntf-scrim': 'rgba(4, 5, 7, 0.7)', 'kpi3-scrim': 'rgba(5, 6, 8, 0.8)', 'm-more-scrim': 'rgba(5, 6, 8, 0.76)', 'm-prof-scrim': 'rgba(5, 6, 8, 0.76)' };
  const badAll = ALL.filter(([k, bf, bg]) => bf !== 'none' || bg !== EXP[k]);
  ok('10 затемнений (вход по сессии, меню, SMM, проект, превью, клавиши, уведомления, KPI, два листа на телефоне) — без размытия и с плотностью на бумаге', badAll.length === 0, badAll);
  const CP = await W.page.evaluate(() => { let e = document.getElementById('ov-cpdoc'), made = false; if (!e) { e = document.createElement('div'); e.id = 'ov-cpdoc'; document.body.appendChild(e); made = true; }
    const cs = getComputedStyle(e), r = [cs.backdropFilter, cs.backgroundColor]; if (made) e.remove(); return r; });
  ok('документ клиента (#ov-cpdoc) — без размытия, плотность 0,92 вместо 0,86', CP[0] === 'none' && CP[1] === 'rgba(5, 6, 8, 0.92)', CP);
  await W.ctx.close();

  console.log('\n[C] порог: 4 ГБ — слабое, памяти не сообщают (Safari) — как сильное');
  const F = await open(4, null); const C4 = await look(F.page, MODAL); await F.ctx.close();
  ok('4 ГБ — режим включён', C4.lite === true && C4.bf === 'none', C4);
  const U = await open(undefined, null); const CU = await look(U.page, MODAL); await U.ctx.close();
  ok('память не сообщают — режим выключен, размытие на месте', CU.lite === false && CU.bf === 'blur(3px)', CU);

  console.log('\n[E] «меньше прозрачности» в системе — тот же режим и на сильном устройстве');
  {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.route(u => !/^http:\/\/127\.0\.0\.1[:/]/.test(String(u)), r => r.abort());
    await ctx.addInitScript(() => { Object.defineProperty(Navigator.prototype, 'deviceMemory', { configurable: true, get: () => 8 }); });
    const page = await ctx.newPage();
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-transparency', value: 'reduce' }] });
    await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(600);
    const E = await look(page, MODAL);
    ok('8 ГБ, но «меньше прозрачности» — режим включён: без размытия, 0,8', E.lite === true && E.bf === 'none' && E.bg === 'rgba(5, 6, 8, 0.8)', E);
    await ctx.close();
  }

  console.log('\n[D] вручную поверх определения');
  const M0 = await open(2, '0'); const D0 = await look(M0.page, MODAL); await M0.ctx.close();
  ok("2 ГБ и fx-lite='0' — режим выключен", D0.lite === false && D0.bf === 'blur(3px)', D0);
  const M1 = await open(8, '1'); const D1 = await look(M1.page, MODAL); await M1.ctx.close();
  ok("8 ГБ и fx-lite='1' — режим включён", D1.lite === true && D1.bf === 'none', D1);

  /* Владелец 02.01.2027: с другого ноутбука талон не двигался и Нусайбы не было — Windows на батарее сама просит «меньше прозрачности».
     Прозрачность — не движение: вход живой всегда, кабинет на батарее теряет только размытие, на слабом устройстве — и тяжёлые анимации. */
  console.log('\n[E] движение отдельно от размытия');
  const live = async (mem, media) => { const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); await ctx.route(u => !/^http:\/\/127\.0\.0\.1[:/]/.test(String(u)), r => r.abort());
    await ctx.addInitScript(m => { Object.defineProperty(Navigator.prototype, 'deviceMemory', { configurable: true, get: () => m }); }, mem); const page = await ctx.newPage(); page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
    if (media) { const c = await ctx.newCDPSession(page); await c.send('Emulation.setEmulatedMedia', { features: [{ name: media, value: 'reduce' }] }); }
    await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'load' }); await page.mouse.move(1300, 200); await page.waitForTimeout(300); await page.mouse.move(1310, 210); await page.waitForTimeout(1900);
    const r = await page.evaluate(() => ({ cat: !!document.querySelector('.kty.go'), tilt: document.getElementById('lg-stage').style.getPropertyValue('--x'), lite: document.documentElement.classList.contains('fx-lite'), still: document.documentElement.classList.contains('fx-still'), fade: mvOn() })); await ctx.close(); return r; };
  const [BT, WK, RM, OK] = await Promise.all([live(8, 'prefers-reduced-transparency'), live(4), live(8, 'prefers-reduced-motion'), live(8)]);
  ok('обычный компьютер: Нусайба и наклон талона', OK.cat && +OK.tilt > .5 && !OK.lite && !OK.still, OK);
  ok('экономия заряда: вход такой же живой, в кабинете без размытия, но с движением', BT.cat && +BT.tilt > .5 && BT.lite && !BT.still && BT.fade, BT);
  ok('4 ГБ: вход живой, кабинет облегчён целиком', WK.cat && +WK.tilt > .5 && WK.lite && WK.still && !WK.fade, WK);
  ok('человек выключил анимацию в системе — вход стоит спокойно', !RM.cat && !RM.tilt && !RM.fade, RM);

  ok('ошибок страницы нет', errs.length === 0, errs);
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
