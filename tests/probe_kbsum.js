/* Память агентства на экране: итог проекта появляется сам, урок приходит к месту, причина опоздания — одной кнопкой, поиск один на всё.
   Демо-кабинет; ожидаемое посчитано на бумаге. Права в базе проверяет tests/db/test_task_kb_memory.sql. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, got) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + '  → ' + JSON.stringify(got)); } };
const HELP = () => {
  window._cntPause = true;   /* числа без докрутки: читаем готовые */
  window.W = ms => new Promise(r => setTimeout(r, ms)); window.D = window.DEMO_DB; window.TS = [];
  window.until = async f => { for (let i = 0; i < 120; i++) { if (f()) return true; await W(50); } return false; };
  window.T = s => { const e = document.querySelector(s); return e ? e.textContent.replace(/\s+/g, ' ').trim() : null; };
  window.day = n => { const d = new Date(); d.setDate(d.getDate() + n); return _kbIso(d); }; window.pr = id => PROJECTS.find(x => x.id === id);
  window.load = async id => { kbAutoInvalidate(id); KB_BLOCK = ''; KB_VIEW = ''; KB_MEM._at = 0; setKbProj(id); await until(() => KB_PORT._loaded && !KB_MEM._loading && KB_MEM._loaded && KB_AUTO[id] && KB_AUTO[id]._loaded && !KB_AUTO[id]._loading); await W(80); renderKB(); };
  const t0 = toast; toast = window.toast = m => { TS.push(String(m)); t0(m); }; window.SB0 = SB.from.bind(SB); window.ACT = PROJECTS.filter(x => x.status === 'active').map(x => x.id);
  window.val = (i, v) => { document.getElementById(i).value = v; }; window.modal = () => document.getElementById('ov-pd2').classList.contains('on');
};
(async () => {
  const b = await chromium.launch(), errs = [];
  const p = await (await b.newContext({ viewport: { width: 1500, height: 850 }, locale: 'ru-RU', timezoneId: 'Asia/Tashkent' })).newPage(); p.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await p.goto('http://127.0.0.1:8897/index.html?demo=full&theme=glass', { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => typeof PROJECTS !== 'undefined' && PROJECTS.length > 5 && window._aggLoaded && window._kbRaw, null, { timeout: 40000 }); await p.waitForTimeout(700); await p.evaluate(HELP);
  await p.evaluate(() => agNav('kb')); await p.waitForFunction(() => KB_MEM._loaded && KB_LESS._loaded && KB_PORT._loaded);

  console.log('[1] итог проекта');
  const a = await p.evaluate(async () => { const o = {}, id = window.PID = ACT[0]; D.project_contracts.find(x => x.project_id === id).start_date = day(-40); D.project_contracts.find(x => x.project_id === id).end_date = day(-10); D.project_cycles = D.project_cycles.filter(x => x.project_id !== id);
    const st = D.project_stages.filter(x => x.project_id === id); st.forEach((s, i) => { s.status = 'done'; s.due_date = day(-20); s.completed_at = new Date(Date.now() - (i < 2 ? 17 : 21) * 864e5).toISOString(); });
    const tk = D.project_tasks.filter(x => x.project_id === id); tk.forEach((t, i) => { t.status = i < 4 ? 'done' : 'active'; t.completed_at = i < 4 ? new Date().toISOString() : null; t.time_spent = i < 4 ? 5400 : 0; }); D.project_services = D.project_services.filter(x => x.project_id !== id).concat([{ id: 's1', project_id: id, service: 'SMM', mrr: 10000000, cost: 6000000, status: 'active', sort: 0 }]);
    const n0 = D.kb_summaries.length; await tProjectComplete(id); await load(id); o.n = D.kb_summaries.length - n0; o.stN = st.length; o.tkN = tk.length; o.card = T('.kb-sum'); o.sub = T('.kb-sub-h'); const S = window.SUM = D.kb_summaries.find(x => x.project_id === id); o.leak = JSON.stringify(S.facts).includes('10000000');
    kbSumNote(S.id); val('kb-sum-note', 'Клиент согласует три дня'); SB.from = t => t === 'kb_summaries' ? { update: () => ({ eq: () => ({ select: async () => ({ error: { message: 'x' } }) }) }) } : SB0(t); await kbSumNoteSave(S.id); o.kept = modal() && document.getElementById('kb-sum-note').value; SB.from = SB0; await kbSumNoteSave(S.id); o.note = S.note; o.closed = !modal(); o.shown = /Что вынесли\s*Клиент согласует три дня/.test(T('.kb-sum'));
    const raw = agCanViewRaw; agCanViewRaw = window.agCanViewRaw = m => m === 'finance' ? false : raw(m); renderKB(); o.noMoney = !/Доход|маржа/.test(T('.kb-sum')); agCanViewRaw = window.agCanViewRaw = raw;
    kbOpenSums(); await W(60); o.lib = document.querySelectorAll('.kb-sums :is(.kb-sum,.kbd-r)').length; o.libN = T('.kb-lentry.on'); return o; });
  ok('завершили проект — итог появился сам, один', a.n === 1 && a.sub === 'Чем закончилось', a);
  ok('срок: 40 дней при договоре на 30, дольше на 10', /Срок ?40 дней ?по договору 30 дней, дольше на 10 дней/.test(a.card), a.card);
  ok('этапы, 2 с опозданием, задачи 4, часы 6', new RegExp('Этапы ?' + a.stN + ' из ' + a.stN + ' ?с опозданием 2 ?Задачи ?4 из ' + a.tkN + ' ?Часы ?6(?!\\d|,)').test(a.card), a.card);
  ok('доход 10 млн, маржа 40%, а в самом итоге денег нет', /10 млн ?маржа ?40%/i.test(a.card) && !a.leak, a.card);
  ok('без права на «Финансы» денег в карточке нет', a.noMoney, a);
  ok('вывод при обрыве связи остаётся в окне, потом сохраняется', a.kept === 'Клиент согласует три дня' && a.note === 'Клиент согласует три дня' && a.closed && a.shown, a);
  ok('в «Итогах проектов» два итога', a.lib === 2 && /Итоги проектов2/.test(a.libN), a);

  console.log('[2] продлили завершённый — тот же итог, второго нет');
  const r = await p.evaluate(async () => { const n = D.kb_summaries.length; await tProjectRenew(PID, day(0), day(30), 'x'); await W(150); const L = D.kb_summaries.filter(x => x.project_id === PID); return { add: D.kb_summaries.length - n, kind: L[0].kind, note: L[0].note, hours: L[0].facts.hours }; });
  ok('строка одна, стала итогом периода, вывод на месте, часов 6', r.add === 0 && r.kind === 'cycle' && r.note === 'Клиент согласует три дня' && r.hours === 6, r);

  console.log('[3] свой урок и урок к месту');
  const l = await p.evaluate(async () => { const o = {}; D.kb_lessons.length = 0; const q = D.projects.find(x => x.id === ACT[1]), z = D.projects.find(x => x.id === ACT[2]); q.created_at = new Date(Date.now() - 10 * 864e5).toISOString(); q.service = 'SMM'; q.category = 'Медицина'; z.service = 'Сайт'; z.category = 'Мебель'; z.created_at = q.created_at; D.project_services.forEach(s => { if (s.project_id === z.id) s.service = 'Сайт'; }); KB_LESS._at = 0; await tLoadAll('agency_owner'); renderKB(); await until(() => !KB_LESS._loading && KB_LESS.rows.length === 0);
    kbOpenLessons(); kbLessForm(); await kbLessFormSave(''); o.need = TS[TS.length - 1]; val('kb-lf-body', 'Клиент неделю согласовывал съёмку. Сроки сдвинулись'); val('kb-lf-todo', 'Просить дату ответа сразу'); val('kb-lf-svc', 'SMM'); val('kb-lf-cat', 'Медицина'); val('kb-lf-sit', 'late'); val('kb-lf-kind', 'risk'); await kbLessFormSave(''); const L = D.kb_lessons[0]; o.row = [L.title, L.todo, L.service, L.sphere, L.situation, L.kind, L.status, L.rule_key].join('|'); o.card = T('.kb-lsn');
    kbLessForm(L.id); val('kb-lf-todo', 'Просить дату ответа в день отправки'); await kbLessFormSave(L.id); o.edit = D.kb_lessons.length + '|' + L.todo;
    await load(q.id); o.fit = T('.kb-exps'); await load(z.id); o.no = T('.kb-exps');
    const st = D.project_stages.filter(x => x.project_id === q.id); st.forEach(s => { s.status = 'done'; s.completed_at = new Date().toISOString(); s.due_date = day(3); }); st[0].status = 'active'; st[0].completed_at = null; st[0].due_date = day(-4); await tLoadAll('agency_owner'); await load(q.id); const card = [...document.querySelectorAll('.kb-obs')].find(x => /просрочен/.test(x.textContent)); o.risk = card && card.textContent.replace(/\s+/g, ' '); o.stage = st[0].name;
    await kbLessHit(L.id, q.id); o.hit = D.kb_lesson_hits.map(x => x.lesson_id === L.id && x.project_id === q.id).join(); o.done = /Отмечено: пригодилось/.test(T('.kb-body')); kbLessShow(L.id); o.cnt = /пригодилось: 1/.test(T('.kb-lsn')); return o; });
  ok('без текста не сохраняется', l.need === 'Напишите, что случилось', l.need);
  ok('свой урок лёг в базу целиком и действует', l.row === 'Клиент неделю согласовывал съёмку|Просить дату ответа сразу|SMM|Медицина|late|risk|confirmed|', l.row);
  ok('на карточке: что случилось, что делать, услуга, сфера, ситуация', /Ошибка.*согласовывал съёмку.*Что делать.*Просить дату.*SMM.*Медицина.*Срыв срока/.test(l.card), l.card);
  ok('правка меняет тот же урок', l.edit === '1|Просить дату ответа в день отправки', l.edit);
  ok('новый проект той же услуги и сферы видит урок', /Просить дату ответа в день отправки/.test(l.fit || ''), l.fit);
  ok('проект другой услуги и сферы — нет', l.no === null, l.no);
  ok('просроченный этап — риск: 4 дня, и под ним этот урок', new RegExp('просрочен на 4 дня.*Так уже было.*Просить дату').test(l.risk || '') && (l.risk || '').includes(l.stage), l.risk);
  ok('«Пригодилось» сохраняется и считается', l.hit === 'true' && l.done && l.cnt, l);

  console.log('[3а] суммы и права в окнах правки');
  const m = await p.evaluate(async () => { const o = {}, id = ACT[1], raw = agCanViewRaw, last = () => TS[TS.length - 1], mask = t => _kbMnyTx(t);
    D.kb_summaries.push({ id: 'sm', agency_id: tMe().agency_id, project_id: id, cycle_no: 1, kind: 'close', closed_on: day(-1), note: 'Потеряли 12 млн на простое', facts: { name: 'x', stages: [] } }); const base = { agency_id: tMe().agency_id, project_id: null, rule_key: '', kind: 'note', math: [], facts: {}, status: 'confirmed', status_note: '', service: '', sphere: '', situation: '', created_at: new Date().toISOString() };
    [['a', 'Урок', 'обычный текст', 'штраф 3 млн'], ['b', 'Бюджет 500 USD', 'текст', ''], ['c', 'Урок', '5 рубрик в неделю', ''], ['d', 'Мой', 'убыток 5 000 000 сум', '']].forEach(x => D.kb_lessons.push(Object.assign({}, base, { id: 'mn' + x[0], title: x[1], body: x[2], todo: x[3], created_by: x[0] === 'd' ? tMe().id : 'other' })));
    KB_LESS._at = 0; KB_MEM._at = 0; KB_VIEW = 'les'; renderKB(); await until(() => !KB_LESS._loading && !KB_MEM._loading && KB_LESS.rows.some(x => x.id === 'mnd') && KB_MEM.sum.some(x => x.id === 'sm'));
    agCanViewRaw = window.agCanViewRaw = x => x === 'finance' ? false : raw(x); const shut = f => { pd2Close(); TS.length = 0; f(); return !modal() && /Финансы/.test(last() || ''); };
    o.note = shut(() => kbSumNote('sm')); o.fromSum = shut(() => kbLessForm('', 'sm')); o.todo = shut(() => kbLessForm('mna')); o.title = shut(() => kbLessForm('mnb')); kbLessForm('mnc'); o.plain = modal(); pd2Close(); kbLessForm('mnd'); o.mine = modal() && document.getElementById('kb-lf-body').value; pd2Close(); renderKB(); o.mineShown = /5 000 000 сум/.test(T('.kb-lsn[data-id=mnd]')); o.hid = !/3 млн|500/.test(T('.kb-lsn[data-id=mna]') + T('.kb-lsn[data-id=mnb]'));
    o.mask = ['потеряли 12 млн', 'оборот 7 млрд', '1 200 руб.', '3 млн сум', '$500'].map(mask).filter(x => /\d/.test(x)); o.keep = ['5 рубрик в неделю', '12 роликов', '5 сумок', '3 миллиона просмотров'].filter(x => mask(x) !== x);
    const deny = { code: '42501', message: 'new row violates row-level security policy' }, one = e => () => ({ eq: () => ({ select: () => ({ single: async () => ({ error: e }) }) }) }); SB.from = t => t === 'kb_lessons' ? { update: one(deny) } : SB0(t); kbLessForm('mnc'); val('kb-lf-todo', 'штраф 3 млн'); await kbLessFormSave('mnc'); o.d1 = last(); o.kept = modal(); val('kb-lf-todo', 'звонить'); await kbLessFormSave('mnc'); o.d2 = last(); SB.from = t => t === 'kb_lessons' ? { update: one({ code: 'PGRST116', message: '0 rows' }) } : SB0(t); await kbLessFormSave('mnc'); o.d3 = last(); SB.from = t => t === 'kb_lessons' ? { update: one({ message: 'Failed to fetch' }) } : SB0(t); await kbLessFormSave('mnc'); o.d4 = last(); SB.from = SB0; pd2Close();
    agCanViewRaw = window.agCanViewRaw = raw; kbSumNote('sm'); o.owner = document.getElementById('kb-sum-note').value; o.hint = T('.kb-hint'); pd2Close(); D.kb_summaries = D.kb_summaries.filter(x => x.id !== 'sm'); D.kb_lessons = D.kb_lessons.filter(x => !/^mn/.test(x.id)); KB_MEM._at = 0; KB_LESS._at = 0; return o; });
  ok('без «Финансов» вывод и урок с суммой не открываются: в выводе, в «что делать», в названии', m.note && m.fromSum && m.todo && m.title, m);
  ok('урок без сумм и свой урок с суммой открываются', m.plain === true && m.mine === 'убыток 5 000 000 сум' && m.mineShown && m.hid, m);
  ok('«12 млн» и «7 млрд» без валюты скрыты, «5 рубрик» и «5 сумок» целы', m.mask.length === 0 && m.keep.length === 0, [m.mask, m.keep]);
  ok('отказ базы сказан по делу: сумма, чужой урок, удалённый урок, связь', /Суммы в чужой урок/.test(m.d1) && /менять нельзя/.test(m.d2) && /уже нет/.test(m.d3) && /Проверьте связь/.test(m.d4) && m.kept, m);
  ok('владельцу вывод открыт, под полем сказано, кто его увидит', m.owner === 'Потеряли 12 млн на простое' && m.hint === 'Этот текст увидят все, у кого открыт раздел.', m);

  console.log('[4] причина опоздания');
  const d = await p.evaluate(async () => { const o = {}, id = ACT[1], i = PROJECTS.findIndex(x => x.id === id); openProject(i); await until(() => (pr(id)._stages || []).length); await W(300); const s = pr(id)._stages.find(x => x.status === 'active'); await window.tStageSave(s.id, { status: 'done' }); await W(300); o.st = D.project_stages.find(x => x.id === s.id).status; o.ask = T('#kb-late-ask') || (window._cmPending ? 'cm' : ''); o.cm = document.getElementById('ov-complete') && document.getElementById('ov-complete').classList.contains('on');
    kbLateAsk(id, Object.assign({}, s, { due_date: day(-4) })); o.txt = T('#kb-late-ask'); const keepA = pr(id)._lastArch; pr(id)._lastArch = new Date(Date.now() - 2 * 864e5).toISOString(); kbLateHide(); kbLateAsk(id, Object.assign({}, s, { due_date: day(-4) })); o.old = !!document.getElementById('kb-late-ask'); pr(id)._lastArch = keepA; kbLateAsk(id, Object.assign({}, s, { due_date: day(-4) })); document.querySelector('#kb-late-ask .kb-why button').click(); await W(150); o.row = D.kb_delays.map(x => [x.stage_id === s.id, x.why, x.due_date === day(-4)].join()).join(';'); o.gone = !document.getElementById('kb-late-ask'); await kbLateSave(id, s.id, 'team'); o.n = D.kb_delays.length + D.kb_delays[0].why; kbLateAsk(id, Object.assign({}, s, { due_date: day(0) })); o.intime = !!document.getElementById('kb-late-ask'); if (typeof cmClose === 'function') cmClose(); closeProject(); agNav('kb'); await load(id); kbOpenBlock('ops'); o.ops = T('.kb-lates'); o.on = T('.kb-late .kb-why .on'); return o; });
  ok('этап закрылся независимо от ответа', d.st === 'done', d);
  ok('строка спрашивает: на 4 дня позже срока', /Этап закрыт на 4 дня позже срока\. Почему\?.*Клиент.*Мы.*Подрядчик.*Объём вырос/.test(d.txt || ''), d.txt);
  ok('одна кнопка — причина записана, строка ушла', d.row === 'true,client,true' && d.gone, d);
  ok('передумали — причина меняется, второй записи нет', d.n === '1team', d.n);
  ok('закрыли в день срока или срок с прошлого периода — не спрашиваем', d.intime === false && d.old === false, d);
  ok('в «Оперативке» опоздавший этап с отмеченной причиной', /на 4 дня/.test(d.ops || '') && d.on === 'Мы', d);

  console.log('[5] один поиск на всё');
  const f = await p.evaluate(async () => { const o = {}, id = ACT[1], k = pr(id); D.kb_materials.push({ id: 'fm1', agency_id: tMe().agency_id, project_id: id, category: 'Исследования', title: 'Тёплый приём: карта пути', kind: 'Miro', url: 'https://miro.com/a', created_at: new Date().toISOString() }); await tLoadKB(); KB_BLOCK = ''; KB_VIEW = ''; renderKB(); const inp = () => document.getElementById('kb-psearch');
    const go = q => { inp().focus(); inp().value = q; kbFilterProjects(q); return KB_FOUND.map(x => x.g + ':' + (x.g === 'm' ? x.id : x.g === 'p' ? 'p' : x.g)).filter((x, i, a) => a.indexOf(x) === i); };
    o.yo = go('теплый прием').includes('m:fm1'); o.order = go('карта прием').includes('m:fm1'); o.sw = go('ntgksq ghbtv').includes('m:fm1'); o.swt = T('.kb-sw'); o.cat = go('исследования miro').includes('m:fm1'); o.les = go('согласовал съёмка').join(); o.sum = go('согласует').join(); o.nope = go('ыыыщщ').length; o.empty = T('.kb-main .kb-eblk .t'); go('карта прием'); o.mark = !!document.querySelector('.kb-fr mark'); renderKB(); o.focus = document.activeElement === inp() && inp().value === 'карта прием';
    KB_FOUND.forEach((x, i) => { if (x.id === 'fm1') o.i = i; }); kbFindGo(o.i); await W(80); o.open = modal() && T('#ov-pd2 h3'); pd2Close(); go('согласовал съёмка'); kbFindGo(KB_FOUND.findIndex(x => x.g === 'l')); await W(120); o.toLes = KB_VIEW === 'les' && !!document.querySelector('.kb-lsn.dm-hl'); go('согласует'); kbFindGo(KB_FOUND.findIndex(x => x.g === 's')); await W(120); o.toSum = KB_VIEW === 'sum' && !!document.querySelector('.kb-sum.dm-hl'); go('ка'); kbFindOff(); o.back = !document.querySelector('.kb-fr') && inp().value === '';
    const c = getComputedStyle(document.querySelector('.kb-sum') || document.body); kbOpenLessons(); const bad = [...document.querySelectorAll('#content-ag .kb-grid *')].filter(e => e.children.length === 0 && e.textContent.trim() && e.offsetParent && (parseFloat(getComputedStyle(e).fontSize) < 14 || getComputedStyle(e).textTransform === 'uppercase')).map(e => e.className + ':' + e.textContent.trim().slice(0, 20)); o.small = [...new Set(bad)].slice(0, 6); await load(id); o.small2 = [...document.querySelectorAll('#content-ag .kb-main *')].filter(e => e.children.length === 0 && e.textContent.trim() && e.offsetParent && (parseFloat(getComputedStyle(e).fontSize) < 14 || getComputedStyle(e).textTransform === 'uppercase')).map(e => e.className + ':' + e.textContent.trim().slice(0, 20)).slice(0, 6); const ob = document.querySelector('.kb-obs'); o.side = ob ? getComputedStyle(ob).borderLeftWidth + getComputedStyle(ob).borderTopWidth : ''; return o; });
  ok('«теплый прием» находит «Тёплый приём»', f.yo, f); ok('слова в любом порядке', f.order, f);
  ok('другая раскладка: нашёл и сказал об этом', f.sw && /Раскладка перепутана/.test(f.swt || ''), f.swt);
  ok('по категории и сервису', f.cat, f); ok('окончания не мешают: «согласовал съёмка» находит урок', /l:l/.test(f.les), f.les); ok('итог найден по выводу', /s:s/.test(f.sum), f.sum);
  ok('не нашлось — так и сказано', f.nope === 0 && f.empty === 'Ничего не нашлось', f); ok('найденное подсвечено, курсор не пропал при обновлении', f.mark && f.focus, f);
  ok('клик по материалу открывает его', f.open === 'Тёплый приём: карта пути', f.open); ok('клик по уроку и итогу ведёт к ним', f.toLes && f.toSum, f); ok('закрыли поиск — вернулось досье', f.back, f);
  ok('в разделе нет текста мельче 14 и заглавных подписей', f.small.length === 0 && f.small2.length === 0, [f.small, f.small2]); ok('у наблюдений нет цветной полосы слева', f.side === '1px1px', f.side);
  ok('страница не бросила ошибок', errs.length === 0, errs.slice(0, 3));
  await b.close(); console.log(`\n${pass} ok · ${fail} fail`); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('CRASH ' + String(e).slice(0, 700)); process.exit(1); });
