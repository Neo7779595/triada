/* probe_tgstyle — вид сообщений бота. Просьба владельца: не «каша», а разделы с заголовком, цитаты, одна мысль в строке, суммы целиком.
   Охраняет то, из-за чего Telegram не примет сообщение (вложенные цитаты, незакрытый тег, длиннее 4096), и сам вид:
   нет линий-разделителей и подписи внизу, суммы не сокращаем до «млн», пустых разделов нет. */
const path = require('path'), fs = require('fs'), os = require('os'), { pathToFileURL } = require('url'), { stripTypeScriptTypes } = require('module');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const FN = path.join(__dirname, '..', 'supabase', 'functions'), ID = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
/* что Telegram не примет или что выглядит кашей; '' — всё в порядке */
const bad = t => { const st = []; if (!t || t.length > 4096) return 'длина ' + (t || '').length;
  for (const m of String(t).matchAll(/<(\/?)([a-z]+)([^>]*)>/g)) { if (!['b', 'i', 'a', 'blockquote'].includes(m[2])) return 'тег ' + m[2]; if (m[1]) { if (st.pop() !== m[2]) return 'не закрыт ' + m[2]; } else { if (m[2] === 'blockquote' && st.includes('blockquote')) return 'цитата в цитате'; st.push(m[2]); } }
  return st.length ? 'не закрыт ' + st : /──|DETROYD SMART|undefined|NaN|\[object/.test(t) ? 'лишнее' : /<blockquote[^>]*>\s*<\/blockquote>/.test(t) ? 'пустая цитата' : /\n{3}/.test(t) ? 'дыра в тексте' : ''; };
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tgstyle-'));
  try {
    fs.cpSync(FN, tmp, { recursive: true });
    /* tg-send и расписание — отправители с сетью: берём только их тексты, сеть и база подменены */
    const load = async (f, names) => { const q = path.join(tmp, f.replace(/\.ts$/, '.run.mjs')); fs.writeFileSync(q, stripTypeScriptTypes(fs.readFileSync(path.join(tmp, f), 'utf8')).replace(/import \{ (serve|createClient)[^}]*\} from "[^"]+";/g, 'const $1 = globalThis.__stub;') + '\nexport { ' + names + ' };'); return import(pathToFileURL(q).href); };
    globalThis.Deno = { env: { get: () => 'x' }, serve() {} }; let DB = {}; const sent = [];
    globalThis.__stub = () => ({ from: t => { const o = new Proxy({}, { get: (_, k) => k === 'then' ? r => r({ data: DB[t] || null }) : () => o }); return o; } });
    globalThis.fetch = async (u, i) => { sent.push(JSON.parse(i.body).text); return { json: async () => ({ ok: true }) }; };
    const S = await load('tg-send/index.ts', 'buildText'), K = await load('booking-notify/index.ts', 'sendOne'), at = f => import(pathToFileURL(path.join(FN, ...f.split('/'))).href);
    const O = await at('tg-cron/owner.mjs'), C = await at('tg-staff/cards.ts'), P = await at('tg-planner/card.mjs'), R = await at('_shared/remind.mjs');

    console.log('[A] утро и тревоги: много данных');
    const D = '2026-12-29', on = n => new Date(Date.parse(D) + n * 864e5).toISOString().slice(0, 10), many = (n, f) => Array.from({ length: n }, (_, i) => f(i));
    const x = { today: D, agency: 'DTR <SYSTEM>', agency_id: ID(8), me: 'u1', people: { u2: 'Мираншах', u3: 'Нур-Ислам' }, projects: [], bookings: many(9, i => ({ title: 'Съёмка ' + i, starts_at: D + 'T0' + i + ':00:00Z' })),
      money: { деньги_сейчас: { свободно_можно_тратить: 3200000, оборотные_без_резерва_и_фонда: 7200000 }, кто_должен: many(14, i => ({ что: 'DTR SYSTEM ' + i, проект: '', долг: 12000000 + i, дней_просрочки: 9, срок: on(-9) })), ближайшие_платежи_30_дней: [{ дата: on(7), поток: 'уйдёт', сумма: 34000000, что: 'Зарплата' }, { дата: D, поток: 'уйдёт', сумма: 1840000, что: 'Аренда' }] },
      stages: many(30, i => ({ id: ID(i), name: 'Этап ' + i, due_date: on(-2 - i * 3), project: 'DeTroyd Smart', project_id: ID(1) })), contracts: many(5, i => ({ id: ID(50 + i), project: 'DeTroyd System', project_id: ID(2), end_date: on(i * 3 - 4) })),
      tasks: many(40, i => ({ id: ID(100 + i), title: 'Задача <' + i + '>', status: i % 4 ? 'active' : 'review', due_date: on(-1), assignee_id: i % 2 ? 'u2' : 'u3', project_id: ID(1) })), silent: many(12, i => ({ kind: 'a', id: ID(200 + i), title: 'Макет', project: 'DeTroyd Smart', project_id: ID(1), days: 3, chat: true })) };
    const m = O.morning(x).text, A = O.alerts(x).map(a => a.text); ok('утро уходит: теги закрыты, цитат в цитатах нет, влезает', bad(m) === '', [bad(m), m.length]);
    ok('сначала срочное, потом угрозы, расписание, подробности — свёрнуты', ['🔴 <b>Решить сегодня', '🟡 <b>Под угрозой', '🟢 <b>Расписание', '<b>Подробнее</b>\n<blockquote expandable>'].map(s => m.indexOf(s)).every((v, i, a) => v > 0 && (!i || v > a[i - 1])), m);
    ok('суммы целиком', m.includes('3 200 000 сум') && m.includes('34 000 000') && m.includes('1 840 000') && !/млн|тыс/.test(m + A.join()), m);
    ok('каждая тревога: точка, заголовок и цитата', A.length > 20 && A.every(t => bad(t) === '' && /^(🔴|🟡) <b>[^<]+<\/b>\n<blockquote>/.test(t)), A.find(t => bad(t)));

    console.log('[B] карточки сотруднику');
    const task = { title: 'Ролик <к> открытию', project_name: 'DeTroyd Smart', due: D, due_time: '18:00', by: 'Мираншах', stage_name: 'Монтаж', difficulty: 'hard', priority: 'important', note: 'Свет теплее', subtasks: many(25, i => ({ title: 'Шаг ' + i, done: i < 4 })), attachments: many(10, i => ({ name: 'Файл ' + i, url: i % 2 ? 'https://drive.google.com/x' : '' })), comment: 'Музыка тише', status: 'changes' };
    const ev = ['new_task', 'review_request', 'review_verdict', 'client_decision', 'deadline_reminder', 'test'], full = ev.map(e => C.buildText(e, structuredClone(task), 'Нур-Ислам')), bare = ev.map(e => C.buildText(e, { title: 'Ролик' }, ''));
    ok('полные и пустые карточки уходят, все — со знаком ◆', full.concat(bare).every(t => bad(t) === '' && /^◆ <b>/.test(t)), full.concat(bare).map(bad));
    ok('подзадачи: сколько сделано, список свёрнут, лишнее посчитано', full[0].includes('<b>Подзадачи: 4 из 25</b>\n<blockquote expandable>✓ Шаг 0') && full[0].includes('\n…и ещё 5</blockquote>') && full[0].includes('<b>Материалы: 10</b>') && full[0].includes('\n…и ещё 2</blockquote>'), full[0]);

    console.log('[C] клиенту и расписание');
    const ce = ['stage_start', 'stage_done', 'project_done', 'brief_ready', 'content_ready', 'deadline_soon', 'deadline_overdue', 'report_published', 'client_remind', 'test', 'task_review', 'x'], cd = { title: 'Ноябрь <1>', stage_name: 'Съёмка', note: 'Посмотрите ролик', link: 'https://detroyd.com/', cab: 'https://detroyd.com/', date: D, days: 3, what: 'Договор', sent_at: '2026-12-26T20:00:00Z', items: many(12, i => ({ name: 'Макет ' + i, url: 'https://drive.google.com/x' })) };
    const ct = ce.map(e => S.buildText(e, { ...cd }, 'DTR <SYSTEM>', 60, 3, 5)).concat(ce.map(e => S.buildText(e, {}, 'DTR SYSTEM', 0, 0, 0))); ok('все сообщения клиенту уходят, без цветных точек', ct.every(t => bad(t) === '' && !/🔴|🟡|🟢/.test(t)), ct.map(bad));
    ok('данные клиенту те же: проект, этап, готовность, все 12 материалов — не свёрнуты', ct[0].includes('Проект: <b>DTR &lt;SYSTEM&gt;</b>') && ct[0].includes('Этап: <b>Съёмка</b>') && ct[0].includes('<b>60%</b>') && ct[0].includes('<b>3 из 5</b>') && ct[10].includes('<b>Материалы: 12</b>') && (ct[10].match(/▸ <a /g) || []).length === 12 && !/expandable/.test(ct[10]), [ct[0], ct[10]]);
    ok('пример напоминания руководителю — без вложенной цитаты', bad('<b>Отправить клиенту?</b> Он увидит:\n\n' + R.remindText({ title: 'План', sent_at: '2026-12-26T20:00:00Z', project: 'DTR SYSTEM' })) === '' && !/<blockquote>" \+ remindText/.test(fs.readFileSync(path.join(FN, 'tg-webhook', 'remind.mjs'), 'utf8')));
    DB = { bookings: { id: ID(7), agency_id: ID(8), kind: 'shoot', title: 'Съёмка <меню>', starts_at: '2026-12-30T05:00:00Z', ends_at: '2026-12-30T07:00:00Z', location: 'Ташкент', note: 'Свет '.repeat(200) }, booking_members: { member_id: 'u1' }, profiles: { id: 'u1', full_name: 'Нур-Ислам', agency_id: ID(8), tg_user_id: '1' }, agencies: {} };
    await K.sendOne(ID(7), 'u1', 'operator'); ok('съёмка: дата, время по Ташкенту, место, роль, заметка обрезана', sent.length === 1 && bad(sent[0]) === '' && sent[0].includes('Время: <b>10:00 – 12:00</b>') && sent[0].includes('Место: <b>Ташкент</b>') && sent[0].includes('Роль: <b>оператор</b>') && sent[0].includes('…</blockquote>'), sent);
    const mv = { start: '2026-12-29T05:00:00Z', end: '2026-12-29T07:00:00Z', all_day: false, by: 'u2', to_start: '2026-12-30T05:00:00Z', to_end: '2026-12-30T07:00:00Z', to_all_day: false }, one = async (m, b) => { const keep = DB.bookings; DB.bookings = { ...keep, status: 'busy', ...b }; sent.length = 0; await K.sendOne(ID(7), 'u1', null, m); DB.bookings = keep; return sent[0] || ''; };
    const V = await one(mv); ok('перенос: что было, что стало, место; заметки нет', bad(V) === '' && V.includes('Съёмка перенесена') && V.includes('Было: <b>вторник, 29 декабря, 10:00 – 12:00</b>') && /Стало: <b>([^<]+, )?среда, 30 декабря, 10:00 – 12:00<\/b>/.test(V) && V.includes('Место: <b>Ташкент</b>') && V.includes('Кто перенёс: <b>') && !V.includes('Заметка') && !V.includes('назначена'), V);
    const V2 = await one({ ...mv, start: '2026-12-30T05:00:00Z', end: '2026-12-30T06:00:00Z' }); ok('сдвинули только конец — «Время изменено»', V2.includes('Время изменено') && V2.includes('10:00 – 11:00') && V2.includes('10:00 – 12:00') && !V2.includes('перенесена'), V2);
    const V3 = await one({ ...mv, to_all_day: true }, { kind: 'call' }); ok('на весь день — так и сказано', V3.includes('Звонок перенесён') && V3.includes('30 декабря, весь день'), V3);
    const V4 = await one(mv, { starts_at: '2027-01-05T05:00:00Z' }), V5 = await one(mv, { status: 'cancelled' }); ok('пока шёл вызов, сдвинули ещё раз — время своё; отменили — молчим', V4.includes('30 декабря, 10:00') && !V4.includes('января') && V5 === '', [V4, V5]);

    console.log('[D] сводки');
    const L = many(40, i => ({ nm: 'Мираншах ' + i, n: i % 5, over: i % 3, hard: 1, act: 4, now: i % 2 ? [{ t: 'Ролик', p: 'DTR', run: true }] : [] })), sv = ['busy', 'load'].map(kind => P.briefText({ kind, day: D, people: L }));
    ok('40 человек — уходит, группы посчитаны по всем', sv.every(t => bad(t) === '') && /🟢 <b>Работают: 20<\/b>/.test(sv[0]) && /…и ещё/.test(sv[0]) && /⚪ <b>Свободны: 8<\/b>/.test(sv[1]), sv.map(bad).concat(sv));
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  console.log('\n' + pass + ' ok · ' + fail + ' fail'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
