/* Аудит темы всего кабинета — инструмент, не проба (в ./tests/run.sh не входит).
   Открывает кабинет владельца с агентством в памяти (tests/_fake_agency.js),
   обходит каждый раздел, карточку проекта и окно часов в выбранной теме и
   печатает, где текст нечитаем, где фон не посчитать и где в светлой теме
   остались тёмные острова (tests/theme/contrast.js).
   Наружу ничего не уходит: все запросы не к 127.0.0.1 обрываются.

   Запуск (статика должна быть поднята):
     python3 -m http.server 8899 &
     node tests/theme/audit.js 8899 light          — светлая тема, сводка по экранам
     node tests/theme/audit.js 8899 light --full   — с перечнем мест
     node tests/theme/audit.js 8899 dark           — то же в тёмной (для сравнения)
   Полный отчёт пишется в /tmp/theme-audit-<тема>.json. */
const fs = require('fs');
const { chromium } = require('../node_modules/playwright');
const { setup } = require('../_fake_agency');
const { auditDom } = require('./contrast');
const PORT = process.argv[2] || '8899', THEME = process.argv[3] === 'dark' ? 'dark' : 'light', FULL = process.argv.includes('--full');

(async () => {
  const b = await chromium.launch();
  const R = { theme: THEME, screens: {} };
  try {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 2000 } });
    await ctx.route(u => !/^http:\/\/127\.0\.0\.1[:/]/.test(String(u)), r => r.abort());
    const page = await ctx.newPage();
    const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 160)));
    await page.goto(`http://127.0.0.1:${PORT}/index.html?theme=${THEME}`, { waitUntil: 'load' });
    await page.waitForTimeout(800);
    await page.evaluate(() => { window.__toast0 = window.toast; });   /* настоящее сообщение — до подмены в setup */
    R.screens['вход'] = await page.evaluate(auditDom, {});
    await page.evaluate(setup, { projects: 6, tasks: 2, ops: 120 });
    await page.evaluate(() => { document.getElementById('page-login').classList.add('hidden'); return window.tLoadAll('agency_owner'); });   /* как при входе: экран входа уходит */
    await page.waitForTimeout(500);
    const mods = await page.evaluate(() => Object.keys(AG_MODULES));
    for (const m of mods) {
      const err = await page.evaluate((m) => { try { agNav(m); return null; } catch (e) { return String(e).slice(0, 120); } }, m);
      await page.waitForTimeout(900);
      R.screens['раздел ' + m] = err ? { err } : await page.evaluate(auditDom, {});
    }
    /* закрыть всё, что открыто: окна, панели, всплывающие списки */
    const closeAll = () => page.evaluate(() => { try { if (typeof pd2Close === 'function') pd2Close(); } catch (e) {}
      document.querySelectorAll('.ov.on,.ov.show,[id^="ov-"].on').forEach(o => o.classList.remove('on', 'show'));
      try { if (typeof _closePops === 'function') _closePops(); } catch (e) {} });
    const shot = async (name) => { R.screens[name] = await page.evaluate(auditDom, {}); };
    /* вкладки раздела: role="tab" и вкладки карточки проекта */
    const tabs = async (prefix) => { const n = await page.evaluate(() => document.querySelectorAll('[role="tab"]:not([aria-selected="true"]),[onclick^="pdTab("]').length);
      for (let i = 0; i < n; i++) { const lbl = await page.evaluate((i) => { const b = document.querySelectorAll('[role="tab"]:not([aria-selected="true"]),[onclick^="pdTab("]')[i];
          if (!b || !b.offsetParent) return null; const t = (b.textContent || '').trim().slice(0, 24); try { b.click(); } catch (e) {} return t; }, i);
        if (!lbl) continue; await page.waitForTimeout(700); await shot(prefix + ' · ' + lbl); } };
    for (const m of ['finance', 'kpi', 'team', 'content', 'calendar']) { await page.evaluate(m => agNav(m), m); await page.waitForTimeout(800); await tabs('раздел ' + m); }
    await page.evaluate(() => agNav('projects')); await page.waitForTimeout(600);
    const pj = await page.evaluate(() => { try { openProject(0); return null; } catch (e) { return String(e).slice(0, 120); } });
    await page.waitForTimeout(900);
    if (pj) R.screens['карточка проекта'] = { err: pj }; else { await shot('карточка проекта'); await tabs('карточка проекта'); }
    /* окна карточки проекта: контакты, Telegram, вид */
    for (const f of ['contactsOpen', 'tgOpenModal', 'pdUiOpen', 'pkStatsOpen']) {
      await closeAll(); await page.evaluate(() => { agNav('projects'); try { openProject(0); } catch (e) {} }); await page.waitForTimeout(700);
      const e = await page.evaluate(async (f) => { if (typeof window[f] !== 'function') return 'нет функции'; try { await window[f](); return null; } catch (x) { return String(x).slice(0, 100); } }, f);
      await page.waitForTimeout(700); if (e !== 'нет функции') R.screens['проект · окно ' + f] = e ? { err: e } : await page.evaluate(auditDom, {}); }
    await closeAll(); await page.keyboard.press('Escape'); await page.waitForTimeout(500);
    /* окна, которые открываются без параметров */
    const MODALS = ['_clk3Open', 'openNewProject', 'openTemplatesSettings', 'openFinCatalog', 'openTplModal', 'openLb', 'cmdkOpen', 'ntfOpen', 'myProfileOpen',
      'quickTaskOpen', 'opTwOpen', 'opColsOpen', 'openDrawer', 'agOpenLearning', '_hkModalOpen', 'finAccOpen', 'finCatOpen', 'finDistOpen', 'finEcoOpen', 'finLogOpen',
      'finNextOpen', 'kpiOpenNewPeriodForm', 'kpiOpenNewRisk', 'openCyclesModal', 'openTeamCompose', 'pkStatsOpen', 'gaOpen', 'grOpen', 'mkOpen', 'abOpen', 'ovOpen'];
    for (const f of MODALS) {
      await page.evaluate(() => agNav('projects')); await page.waitForTimeout(300);
      const e = await page.evaluate(async (f) => { if (typeof window[f] !== 'function') return 'нет функции'; try { await window[f](); return null; } catch (x) { return String(x).slice(0, 100); } }, f);
      await page.waitForTimeout(800);
      if (e === 'нет функции') continue;
      R.screens['окно ' + f] = e ? { err: e } : await page.evaluate(auditDom, {});
      await closeAll(); await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await page.waitForTimeout(400);
    }
    /* состояния: всплывающее сообщение, открытый выпадающий список, календарь срока в окне задачи */
    await page.evaluate(() => agNav('projects')); await page.waitForTimeout(300);
    await page.evaluate(() => { try { (window.__toast0 || toast)('Задача создана — «Сверить остатки»'); } catch (e) {} }); await page.waitForTimeout(400);
    await shot('всплывающее сообщение');
    await page.evaluate(() => { try { opTwOpen(); } catch (e) {} }); await page.waitForTimeout(700);
    await page.evaluate(() => { const s = document.getElementById('op-tw-dir'); try { if (s) ddxOpen(s); } catch (e) {} }); await page.waitForTimeout(500);
    await shot('окно задачи · список направлений');
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    await page.evaluate(() => { const b = document.querySelector('#op-tw-due, [data-k="due"], .op-tw .dp-trigger, .op-tw [onclick*="op-tw-due"]'); if (b) b.click(); }); await page.waitForTimeout(500);
    await shot('окно задачи · календарь срока');
    await closeAll(); await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    /* узкий экран — телефон */
    await page.setViewportSize({ width: 390, height: 844 });
    for (const m of ['projects', 'planner', 'finance', 'overview', 'team']) { await page.evaluate(m => agNav(m), m); await page.waitForTimeout(800); await shot('телефон · ' + m); }
    await page.evaluate(() => { try { mMoreToggle(true); } catch (e) {} }); await page.waitForTimeout(600); await shot('телефон · меню «Ещё»');
    await page.evaluate(() => { try { mMoreToggle(false); mProfileSheet(); } catch (e) {} }); await page.waitForTimeout(600); await shot('телефон · профиль');
    await page.evaluate(() => { try { mProfClose(); } catch (e) {} }); await page.waitForTimeout(300);
    await page.evaluate(() => { agNav('projects'); try { openProject(0); } catch (e) {} }); await page.waitForTimeout(800); await shot('телефон · карточка проекта');
    await closeAll();
    /* регистрация агентства — три шага мастера */
    await page.setViewportSize({ width: 1440, height: 2000 });
    await page.goto(`http://127.0.0.1:${PORT}/index.html?theme=${THEME}`, { waitUntil: 'load' }); await page.waitForTimeout(600);
    for (const n of [1, 2, 3]) { const e = await page.evaluate(async n => { try { if (n === 1) await _regShowPublicTariffs(); else { window._regState.picked = window._regState.picked || 'x'; _regGoStep(n); } return null; } catch (x) { return String(x).slice(0, 100); } }, n);
      await page.waitForTimeout(700); R.screens['регистрация · шаг ' + n] = e ? { err: e } : await page.evaluate(auditDom, {}); }
    /* кабинет основателя платформы: агентства в памяти (AGENCIES) */
    await page.goto(`http://127.0.0.1:${PORT}/index.html?theme=${THEME}`, { waitUntil: 'load' }); await page.waitForTimeout(600);
    await page.evaluate(() => { window.LIVE = false; try { enter('superadmin'); } catch (e) {} }); await page.waitForTimeout(700);
    for (const m of ['agencies', 'growth', 'payments', 'pulse', 'tariffs', 'settings']) {
      const e = await page.evaluate(m => { try { genNav(m); return null; } catch (x) { return String(x).slice(0, 100); } }, m); await page.waitForTimeout(700);
      R.screens['основатель · ' + m] = e ? { err: e } : await page.evaluate(auditDom, {}); }
    /* клиентский кабинет: свой вход, данных нет — проверяем каркас, меню и пустые состояния */
    await page.setViewportSize({ width: 1440, height: 2000 });
    await page.goto(`http://127.0.0.1:${PORT}/index.html?theme=${THEME}`, { waitUntil: 'load' }); await page.waitForTimeout(600);
    await page.evaluate(() => {
      window.__me = { id: 'cl1', full_name: 'Нур-Ислам', role: 'client', agency_id: 'AG' }; window.tMe = () => window.__me; window.ME = window.__me; window.LIVE = false;
      const q = { then: (r) => Promise.resolve({ data: [], error: null }).then(r) }; const ch = () => new Proxy(q, { get: (t, k) => k === 'then' ? t.then : () => ch() });
      window.SB.from = () => ch(); window.SB.rpc = () => Promise.resolve({ data: null, error: null });
      window.CLP = { id: 'p1', name: 'DeTroyd Smart', logo: 'D', logoUrl: null, cl_hidden: [] }; window.PROJECTS = [window.CLP];
      document.getElementById('page-login').classList.add('hidden'); document.getElementById('app-cl').classList.add('on'); });
    for (const m of ['overview', 'stages', 'reports', 'updates', 'passport', 'documents', 'content', 'board']) {
      const e = await page.evaluate(m => { try { clNav(m); return null; } catch (x) { return String(x).slice(0, 100); } }, m); await page.waitForTimeout(700);
      R.screens['клиент · ' + m] = e ? { err: e } : await page.evaluate(auditDom, {}); }
    R.errs = errs.slice(0, 8);
  } finally { await b.close(); }
  fs.writeFileSync(`/tmp/theme-audit-${THEME}.json`, JSON.stringify(R, null, 1));
  let T = 0, U = 0, I = 0;
  console.log(`Тема: ${THEME}\nЭкран                        нечитаемо  глазами  тёмных островов`);
  for (const [k, v] of Object.entries(R.screens)) {
    if (v.err) { console.log(k.padEnd(28) + '  ошибка: ' + v.err); continue; }
    T += v.text.length; U += v.unsure.length; I += v.islands.length;
    console.log(k.padEnd(28) + String(v.text.length).padStart(10) + String(v.unsure.length).padStart(9) + String(v.islands.length).padStart(17));
    if (FULL) { for (const x of v.text) console.log('    ✗ ' + x.ratio + ' (' + x.need + ')  ' + x.fg + ' на ' + x.bg + '  ' + x.el + '  «' + x.text + '»');
      for (const x of v.islands) console.log('    ■ ' + x.bg + ' ' + x.size + '  ' + x.el); }
  }
  console.log(`Итого: нечитаемо ${T}, проверить глазами ${U}, тёмных островов ${I}` + (R.errs.length ? '\nОшибки страницы: ' + JSON.stringify(R.errs) : ''));
})();
