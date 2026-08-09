/* probe_soft — плавность работы в Базе знаний и KPI.

   Плавность нельзя проверить, посмотрев на экран: она складывается из вещей,
   которые заметны только когда их нет. Проверяем ровно их.

   Первое — прокрутка. Выбрать проект в конце длинного списка и получить
   список, прокрученный в начало, — самый заметный рывок в разделе, и он не
   лечится никакой анимацией.

   Второе — что анимируется. transition:all трогает каждое свойство, включая
   те, что меняются скачком: ширину от смены текста, отступы от перерисовки.
   Это и даёт ощущение дёрганья там, где задумывалась мягкость.

   Третье — когда играет кадр замещения. При входе в раздел уже работает
   каскад, и второй кадр поверх него — это два движения на одно событие.
   При смене вкладки кадр нужен, при перерисовке той же вкладки — нет.

   И всё это обязано выключаться по prefers-reduced-motion. */
const { chromium } = require('/home/claude/.npm-global/lib/node_modules/playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

/* Много проектов — чтобы список слева действительно прокручивался. */
const SETUP = () => {
  window.LIVE = false;
  window.agIsOwner = () => true;
  window.agCanView = () => true; window.agCanEdit = () => true;
  window.agCanEditProject = () => true; window.agCanSeeProject = () => true;
  document.getElementById('page-login').classList.add('hidden');
  document.querySelectorAll('.app').forEach(a => a.classList.remove('on'));
  document.getElementById('app-ag').classList.add('on');
  window.__me = { id: 'u1', role: 'agency_owner', agency_id: 'AG', agencyModules: {} };
  window.tMe = () => window.__me;
  PROJECTS = Array.from({ length: 30 }, (_, i) => ({
    id: 'p' + i, name: 'Проект ' + (i + 1), logo: 'П', logoUrl: null, status: 'active',
    cat: 'IT', svc: 'SMM', mrr: 0, cost: 0, _stages: [], _tasks: [], _reports: [], _appr: [],
  }));
  window.PROJECTS = PROJECTS;
  /* Список слева строится по KB_PROJECTS, а не по PROJECTS: в живом режиме
     он приходит отдельным запросом. Наполняем именно его. */
  KB_PROJECTS.length = 0;
  PROJECTS.forEach(p => KB_PROJECTS.push({ key: p.id, name: p.name, logo: 'П', st: 'active' }));
};

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1500, height: 820 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 180)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1300);
  await page.evaluate(SETUP);

  console.log('[A] База знаний: список слева не прыгает в начало');
  const A = await page.evaluate(async () => {
    moArm('kb'); renderKB();
    await new Promise(r => setTimeout(r, 120));
    const w = () => document.querySelector('#content-ag .kb-plist-wrap');
    const прокручиваемый = w() && w().scrollHeight > w().clientHeight + 20;
    w().scrollTop = 260;
    const было = w().scrollTop;
    /* Выбираем проект так же, как это делает интерфейс. */
    const ключ = KB_PROJECTS[20].key;
    setKbProj(ключ);
    await new Promise(r => setTimeout(r, 120));
    const стало = w() ? w().scrollTop : -1;
    return { прокручиваемый, было, стало, проектов: document.querySelectorAll('#content-ag .kb-plist .kb-pi').length };
  });
  ok('список действительно длиннее окна — есть чему прыгать', A.прокручиваемый === true, A);
  ok('и прокрутка пережила выбор проекта', A.стало === A.было && A.было > 0, A);

  console.log('\n[B] анимируется только то, что должно двигаться');
  const B = await page.evaluate(() => {
    /* transition:all в этих двух разделах не должно остаться ни одного:
       он анимирует и ширину, и отступы — то есть ровно то, что меняется
       скачком при перерисовке. */
    const плохие = [];
    for (const sheet of document.styleSheets) {
      let rules; try { rules = sheet.cssRules; } catch (_) { continue; }
      /* В современном Chrome cssRules есть и у обычного правила — пустой
         список под вложенные селекторы. Проверять его на истинность и уходить
         внутрь значит ни разу не посмотреть на сам селектор: обход проваливался
         в каждое правило и не находил ничего. Смотрим правило, а потом уже
         спускаемся, и только если внутри действительно что-то есть. */
      const обход = rs => { for (const r of rs || []) {
        if (r.selectorText && r.cssText && /\.(kb|kpi3)-/.test(r.selectorText)) {
          /* Читаем сырой текст правила, а не style.getPropertyValue:
             сокращённое свойство с var() внутри CSSOM не сериализует и отдаёт
             пустую строку — проверка на нём проходила бы всегда. */
          if (/transition:\s*all[\s;]/.test(r.cssText)) плохие.push(r.selectorText.slice(0, 60));
        }
        if (r.cssRules && r.cssRules.length) обход(r.cssRules);
      } };
      обход(rules);
    }
    /* И заодно: кадр замещения обязан трогать только прозрачность и сдвиг.
       Отступы и высота в анимации означают пересчёт раскладки на каждом
       кадре — то самое дёрганье, ради устранения которого всё и затевалось. */
    const свойства = [];
    for (const sheet of document.styleSheets) {
      let rs; try { rs = sheet.cssRules; } catch (_) { continue; }
      for (const r of rs || []) {
        if (r.type === CSSRule.KEYFRAMES_RULE && r.name === 'moSwap')
          for (const k of r.cssRules) for (const pr of k.style) свойства.push(pr);
      }
    }
    return { плохие: плохие.slice(0, 6), всего: плохие.length,
      кадр: [...new Set(свойства)],
      токен: getComputedStyle(document.documentElement).getPropertyValue('--tr-soft').trim().slice(0, 60) };
  });
  ok('в Базе знаний и KPI не осталось transition:all', B.всего === 0, B.плохие);
  ok('и есть общий переход, чтобы время везде совпадало', B.токен.length > 10, B);
  ok('кадр замещения рисуется только прозрачностью и сдвигом',
    B.кадр.length > 0 && B.кадр.every(p => p === 'opacity' || p === 'transform'), B.кадр);

  console.log('\n[C] кадр замещения играет ровно там, где нужен');
  const C = await page.evaluate(async () => {
    const el = document.querySelector('#content-ag .kb-body');
    /* Вход в раздел: каскад уже отыгран, второго движения поверх быть не должно. */
    moArm('kb'); renderKB();
    await new Promise(r => setTimeout(r, 30));
    const наВходе = !!document.querySelector('#content-ag .kb-body.mo-swap');
    /* Смена проекта: содержимое подменилось — кадр нужен. */
    const ключ = KB_PROJECTS[3].key;
    setKbProj(ключ);
    await new Promise(r => setTimeout(r, 30));
    const приСмене = !!document.querySelector('#content-ag .kb-body.mo-swap');
    /* Класс обязан сняться сам: пока он висит, animation-fill-mode держит
       конечное состояние, и следующий вызов не запустит анимацию заново. */
    await new Promise(r => setTimeout(r, 600));
    const снялся = !document.querySelector('#content-ag .kb-body.mo-swap');
    return { наВходе, приСмене, снялся };
  });
  ok('при входе в раздел второго движения поверх каскада нет', C.наВходе === false, C);
  ok('при смене проекта кадр играет', C.приСмене === true, C);
  ok('и класс снимается сам, не мешая следующему', C.снялся === true, C);

  console.log('\n[D] KPI: вкладка сменилась — кадр, та же вкладка — тишина');
  const D = await page.evaluate(async () => {
    window._kpi3 = window._kpi3 || {};
    const host = document.getElementById('content-ag');
    host.innerHTML = '<div class="kpi3-wrap">'
      + '<button class="kpi3-tab" data-tab="overview"></button><button class="kpi3-tab" data-tab="goals"></button>'
      + '<div id="kpi3-panel-overview">A</div><div id="kpi3-panel-goals">B</div><div id="kpi3-panel-stats">C</div>'
      + '<div id="kpi3-tab-actions"></div></div>';
    _kpi3._shownTab = null;
    _kpi3SwitchTab('overview');
    const первый = !!document.querySelector('#kpi3-panel-overview.mo-swap');
    _kpi3SwitchTab('goals');
    const смена = !!document.querySelector('#kpi3-panel-goals.mo-swap');
    /* Повторный вызов той же вкладки — перерисовка, а не переход. */
    await new Promise(r => setTimeout(r, 500));
    _kpi3SwitchTab('goals');
    const повтор = !!document.querySelector('#kpi3-panel-goals.mo-swap');
    const видно = ['overview', 'goals', 'stats'].map(t =>
      document.getElementById('kpi3-panel-' + t).style.display);
    return { первый, смена, повтор, видно };
  });
  ok('переход на другую вкладку даёт кадр', D.смена === true, D);
  ok('повторный вызов той же вкладки — без движения', D.повтор === false, D);
  ok('и панели переключаются как раньше', D.видно[1] === '' && D.видно[0] === 'none', D);

  console.log('\n[E] просьбу убрать анимацию слышно и здесь');
  const rm = await b.newPage({ viewport: { width: 1500, height: 820 }, reducedMotion: 'reduce' });
  rm.on('pageerror', e => errs.push('rm: ' + String(e).slice(0, 150)));
  await rm.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await rm.waitForTimeout(1300);
  await rm.evaluate(SETUP);
  const E = await rm.evaluate(async () => {
    moArm('kb'); renderKB();
    await new Promise(r => setTimeout(r, 60));
    const ключ = KB_PROJECTS[2].key;
    setKbProj(ключ);
    await new Promise(r => setTimeout(r, 40));
    const тело = document.querySelector('#content-ag .kb-body');
    return { есть: !!document.querySelector('.mo-swap'),
      анимация: тело ? getComputedStyle(тело).animationName : 'нет',
      прозрачность: тело ? getComputedStyle(тело).opacity : '1' };
  });
  ok('класс замещения не навешивается', E.есть === false, E);
  ok('содержимое видно сразу, без проявления',
    E.прозрачность === '1' && E.анимация === 'none', E);
  await rm.close();

  console.log(errs.length ? '\nОШИБКИ: ' + JSON.stringify(errs.slice(0, 3)) : '');
  ok('ни один экран не бросил ошибку', errs.length === 0, errs.slice(0, 3));
  await b.close();
  console.log(`\n${pass} ok · ${fail} fail`);
  process.exit(fail ? 1 : 0);
})();
