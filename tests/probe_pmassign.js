/* probe_pmassign — карточка сотрудника: назначить проект и поставить задачу прямо из неё. Кнопки — только тем, кому это разрешает база;
   состав команды меняется ровно на одну строку, прежние участники не страдают; не сохранилось — так и сказано. Демо-агентство, всё вымышлено. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x).slice(0, 900) : '')); } };
(async () => {
  const b = await chromium.launch(), errs = [];
  const open = async (w, lang) => { const c = await b.newContext({ viewport: { width: w, height: 860 } }); if (lang) await c.addInitScript(l => localStorage.setItem('triada-ag-lang', l), lang); const p = await c.newPage(); p.on('pageerror', e => errs.push(String(e).slice(0, 200)));
    await p.goto('http://127.0.0.1:8897/index.html?demo=full', { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => typeof PROJECTS !== 'undefined' && PROJECTS.length > 5 && TEAM.length > 3 && window._aggLoaded, null, { timeout: 30000 }); await p.waitForTimeout(400); return p; };
  const free = p => p.evaluate(() => { const L = TEAM.map(m => [String(m._id), agActiveProjects().filter(q => _pmIn(q, String(m._id))).length]).sort((a, b) => a[1] - b[1]); pmCardOpen(L[0][0]); return L[0]; });
  const db = (p, id) => p.evaluate(async id => (await SB.from('project_members').select('project_id').eq('member_id', id)).data.map(r => r.project_id).sort(), id);

  console.log('[A] проект');
  let p = await open(1280); const [id, n0] = await free(p), was = await db(p, id);
  const all0 = await p.evaluate(async () => (await SB.from('project_members').select('id')).data.length);
  ok('в паспорте две кнопки, список закрыт', await p.evaluate(() => [...document.querySelectorAll('.pm-as-btn')].map(x => x.textContent).join() === 'Назначить проект,Поставить задачу' && !document.getElementById('pm-as-l')));
  await p.click('#pm-as-pj'); const L = await p.evaluate(id => ({ rows: [...document.querySelectorAll('.pm-as-o')].map(x => x.dataset.pid), want: agActiveProjects().filter(q => !_pmIn(q, id)).map(q => String(q.id)), exp: document.getElementById('pm-as-pj').getAttribute('aria-expanded') }), id);
  ok('в списке — активные проекты, где человека ещё нет', L.exp === 'true' && L.rows.length > 1 && L.rows.slice().sort().join() === L.want.sort().join(), L);
  const pid = L.rows[1], row = `.pm-as-o[data-pid="${pid}"]`; await p.click(row); await p.waitForFunction(s => document.querySelector(s + '.on:not([disabled])'), row);
  ok('назначили — в базе одна новая строка, проект сразу в карточке, остальные команды целы', (await db(p, id)).join() === was.concat(pid).sort().join() && await p.evaluate(async () => (await SB.from('project_members').select('id')).data.length) === all0 + 1 && await p.evaluate(([pid, id]) => _pmIn(PROJECTS.find(q => String(q.id) === pid), id) && /Активные проекты/.test(document.querySelector('.pm-body').textContent), [pid, id]));
  await p.click(row); await p.waitForFunction(s => document.querySelector(s + ':not(.on):not([disabled])'), row); ok('нажали ещё раз — назначение снято, всё как было', (await db(p, id)).join() === was.join() && await p.evaluate(async () => (await SB.from('project_members').select('id')).data.length) === all0);
  if (L.rows.length > 6) { await p.fill('#pm-as-q', 'ъъъ'); const e = await p.evaluate(() => [document.querySelectorAll('.pm-as-o:not([hidden])').length, document.getElementById('pm-as-no').hidden]); const nm = await p.evaluate(s => document.querySelector(s + ' .pm-as-n').textContent, row); await p.fill('#pm-as-q', nm.toUpperCase()); ok('поиск: нет такого — сказано, регистр не важен', e[0] === 0 && e[1] === false && await p.evaluate(() => document.querySelectorAll('.pm-as-o:not([hidden])').length) >= 1, e); await p.fill('#pm-as-q', ''); }
  const F = await p.evaluate(async ([row, id, pid]) => { const f0 = SB.from.bind(SB), o = []; const t0 = window.toast; for (const res of [{ data: null, error: { code: '42501', message: 'rls' } }, { data: [], error: null }, 'throw']) { SB.from = t => t !== 'project_members' ? f0(t) : { insert: () => ({ select: async () => { if (res === 'throw') throw new Error('сеть'); return res; } }) };
    document.querySelector(row).click(); await new Promise(r => setTimeout(r, 120)); o.push([document.getElementById('toast-msg').textContent, document.querySelector(row).className.includes('on'), document.querySelector(row).disabled, _pmIn(PROJECTS.find(q => String(q.id) === pid), id)]); } SB.from = f0; return o; }, [row, id, pid]);
  ok('отказ базы, нет прав, нет связи — сказано, что не удалось, и ничего не нарисовано', F.every(x => x[0] === 'Не удалось назначить на проект' && !x[1] && !x[2] && !x[3]), F);
  const two = await p.evaluate(async ([row, pid]) => { const f0 = SB.from.bind(SB); let n = 0; SB.from = t => t !== 'project_members' ? f0(t) : { insert: () => ({ select: () => { n++; return new Promise(r => setTimeout(() => r({ data: null, error: { code: '23505' } }), 150)); } }) }; const m = window.__pmCurrentMember._id; _pmAsGo(m, pid); _pmAsGo(m, pid); await new Promise(r => setTimeout(r, 400)); SB.from = f0; return [n, document.querySelector(row).className.includes('on')]; }, [row, pid]);
  ok('двойное нажатие — один запрос; коллега успел назначить раньше — не ошибка', two[0] === 1 && two[1], two);

  console.log('[B] задача');
  await p.evaluate(id => pmCardOpen(id), id); ok('открыли карточку заново — список закрыт', await p.evaluate(() => !document.getElementById('pm-as-l')));
  await p.click('#pm-as-tk'); await p.waitForSelector('#op-tw', { timeout: 15000 }); ok('окно новой задачи, исполнитель уже выбран — этот сотрудник', await p.evaluate(id => !OP.tw.id && OP.tw.who.join() === id, id));
  await p.fill('#op-tw-title', 'Проба из карточки'); await p.evaluate(() => opTwSave()); await p.waitForFunction(() => OP.tasks.some(t => t.title === 'Проба из карточки'), null, { timeout: 10000 }); ok('задача создана на него', await p.evaluate(id => opWho(OP.tasks.find(t => t.title === 'Проба из карточки')).join() === id, id));
  await p.evaluate(async () => { pd2Close(); await opQuickOpen(); }); ok('обычная «+ Задача» — по-прежнему на себя', await p.evaluate(() => OP.tw.who.join() === String(opMe().id)));

  console.log('[C] права');
  const R = await p.evaluate(id => { pd2Close(); const t0 = window.tMe, me = t0(), o = {}; const as = x => { window.tMe = () => Object.assign({}, me, { role: 'member', is_director: false, is_pm: false, permissions: {} }, x); pmCardOpen(id); const r = [...document.querySelectorAll('.pm-as-btn')].map(b => b.id.slice(6)).join('+'); if (document.getElementById('pm-as-pj')) document.getElementById('pm-as-pj').click(); const n = [...document.querySelectorAll('.pm-as-o')].map(b => b.dataset.pid); pd2Close(); return [r, n]; };
    const q = agActiveProjects().find(q => q.lead_id && !_pmIn(q, id)), ed = { projects: { view: true, edit: true } }; o.plain = as({}); o.edit = as({ permissions: ed }); o.pm = as({ id: String(q.lead_id), is_pm: true, permissions: ed }); o.pmView = as({ id: String(q.lead_id), is_pm: true, permissions: { projects: { view: true } } }); o.dir = as({ is_director: true });
    o.own = agOwn(q.lead_id); function agOwn(l) { return PROJECTS.filter(x => String(x.lead_id) === String(l)).map(x => String(x.id)); } window.tMe = t0; const m = _pmMemberById(id); o.arch = _pmActs(Object.assign({}, m, { archived_at: '2026-01-01' })); return o; }, id);
  ok('обычному сотруднику кнопок нет; директору — обе', R.plain[0] === '' && R.dir[0] === 'pj+tk', R);
  ok('проект-менеджеру — только его проекты; без права «Проекты · правка» — только задача', R.pm[0] === 'pj+tk' && R.pm[1].length > 0 && R.pm[1].every(x => R.own.includes(x)) && R.pmView[0] === 'tk', R);
  ok('уволенному не назначить ничего', R.arch === '', R.arch);

  console.log('[D] телефон и языки');
  const ph = await open(390); await free(ph); await ph.click('#pm-as-pj'); await ph.waitForTimeout(300);
  ok('список — сразу под своей кнопкой, вбок не едет, нажимать удобно', await ph.evaluate(() => { const r = s => document.querySelector(s).getBoundingClientRect(); return r('#pm-as-l').top >= r('#pm-as-pj').bottom && r('#pm-as-tk').top >= r('#pm-as-l').bottom && document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.pm-as-btn,.pm-as-o')].every(x => x.offsetHeight >= 44); }));
  for (const l of ['uz', 'en']) { const q = await open(1280, l); await free(q); await q.click('#pm-as-pj'); await q.waitForTimeout(500); const t = await q.evaluate(() => [...document.querySelectorAll('.pm-as-btn,.pm-as-s')].map(x => x.textContent).join(' ') + document.getElementById('pm-as-q')?.placeholder); ok('кнопки переведены: ' + l, !/[А-Яа-я]/.test(t), t); await q.context().close(); }
  ok('ошибок страницы нет', !errs.length, errs); await b.close();
  console.log('\n' + pass + ' ok · ' + fail + ' fail'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
