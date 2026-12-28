/* probe_tgmenu — нижние кнопки бота. Просьба владельца: умнее, и чтобы ответ приходил с кнопками, как уведомления.
   Прогоняет настоящего бота (tg-webhook/index.ts) с подменной базой и Telegram: нажал кнопку — пришёл экран с кнопками,
   нажал кнопку под ним — то же сообщение сменилось. И экраны отдельно (menu.mjs): у кого какие кнопки, счёт, страницы. */
const path = require('path'), fs = require('fs'), os = require('os'), { pathToFileURL } = require('url'), { stripTypeScriptTypes } = require('module');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x).slice(0, 1500) : '')); } };
const FN = path.join(__dirname, '..', 'supabase', 'functions'), ID = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0'), AG = ID(8), flat = s => String(s).replace(/<[^>]+>/g, '');
const bad = t => { const st = []; if (!t || t.length > 4096) return 'длина'; for (const m of String(t).matchAll(/<(\/?)([a-z]+)([^>]*)>/g)) { if (m[1]) { if (st.pop() !== m[2]) return 'не закрыт ' + m[2]; } else { if (m[2] === 'blockquote' && st.includes(m[2])) return 'цитата в цитате'; st.push(m[2]); } } return st.length || /undefined|NaN|\[object|──/.test(t) ? 'лишнее' : ''; };
const kbOk = kb => kb.inline_keyboard.every(r => r.length > 0 && r.length <= 8 && r.every(b => b.text && (b.web_app ? /^https:\/\/detroyd\.com\//.test(b.web_app.url) : Buffer.byteLength(b.callback_data) <= 64)));
(async () => {
  const M = await import(pathToFileURL(path.join(FN, 'tg-webhook', 'menu.mjs')).href), T = '2026-12-29', on = n => new Date(Date.parse(T) + n * 864e5).toISOString().slice(0, 10);
  const own = { id: 'u1', role: 'agency_owner', agency_id: AG }, dir = { role: 'member', is_director: true, agency_id: AG, permissions: {} }, emp = { role: 'member', agency_id: AG, permissions: {} };
  const labels = p => M.menuFor(p).keyboard.map(r => r.join(' ')).join(' | ');

  console.log('[A] кнопки по роли');
  ok('владелец — с командой и деньгами', labels(own) === 'Сегодня Ждёт меня Команда | Мои задачи Расписание Деньги | Спросить', labels(own));
  ok('директор без права на финансы — без «Денег»; сотрудник — без команды и денег', !/Деньги/.test(labels(dir)) && /Команда/.test(labels(dir)) && labels(emp) === 'Сегодня Мои задачи Расписание | Ждёт меня Как расти Спросить', [labels(dir), labels(emp)]);
  ok('прежние кнопки со значками узнаются и меняются на новые', ['📋 Мои задачи', '⏰ Дедлайны', '📅 Расписание', '🚀 Как расти', '❓ Что спросить'].map(x => M.pressed(x)).every(x => x && x.old) && M.pressed('⏰ Дедлайны').screen === 'tasks');
  ok('новая — по точному названию; обычная фраза — не кнопка', M.pressed('деньги').screen === 'money' && !M.pressed('деньги за декабрь') && !M.pressed('Сегодня снимаем в парке'));
  ok('чужие и битые нажатия не разбираются', ['mn:xxx', 'mn:tasks:<b>', 'rv:a:1', 'mn:', null].every(x => !M.parseMn(x)) && M.parseMn('mn:tasks:over:2').page === 2 && M.parseMn('mn:team:zzz').view === 'busy');

  console.log('[B] мои задачи');
  const t = (i, o) => Object.assign({ id: ID(100 + i), title: 'Задача <' + i + '>', status: 'wait', due_date: null, project_id: i % 2 ? ID(1) : null, projects: i % 2 ? { name: 'DeTroyd Smart' } : null }, o);
  const L = [t(1, { due_date: on(-2) }), t(2, { due_date: T, due_time: '15:00' }), t(3, { due_date: on(3), status: 'active' }), t(4, { due_date: on(30) }), t(5)].concat(Array.from({ length: 12 }, (_, i) => t(10 + i, { due_date: on(-1) })));
  let r = M.tasksScreen(L, T); const btn = r => r.kb.inline_keyboard.flat().map(b => b.text).join('|');
  ok('17 задач: счёт в кнопках — просрочены 13, сегодня 1, 7 дней 2; восемь номеров, три страницы', /Открытых: 17, страница 1 из 3/.test(flat(r.text)) && btn(r).startsWith('• Все 17|Просрочены 13|Сегодня 1|7 дней 2|1|2|3|4|5|6|7|8|Дальше →') && !bad(r.text) && kbOk(r.kb), [flat(r.text), btn(r)]);
  r = M.tasksScreen(L, T, 'all', 2); ok('последняя страница: номер продолжается с 17, «Назад» есть, «Дальше» нет', /17\. Задача/.test(flat(r.text)) && /← Назад/.test(btn(r)) && !/Дальше/.test(btn(r)), btn(r));
  r = M.tasksScreen(L, T, 'today'); ok('«Сегодня»: одна задача, номер открывает её карточку', /🟡 Сегодня\n1\. Задача &lt;2&gt; \(15:00\)/.test(flat(r.text)) && r.kb.inline_keyboard.flat().find(b => b.text === '1').web_app.url === 'https://detroyd.com/?op=' + ID(102), [flat(r.text), r.kb]);
  r = M.tasksScreen([], T); ok('задач нет — так и сказано', /Открытых задач нет/.test(r.text) && kbOk(r.kb));

  console.log('[C] расписание, проверка, команда, деньги');
  const e = (i, d, o) => Object.assign({ id: ID(200 + i), kind: 'shoot', title: 'Съёмка ' + i, name: 'Съёмка', date: d, time: '10:00 – 12:00', place: 'Ташкент', project: 'DeTroyd Smart', role: 'оператор' }, o), S = [e(1, T), e(2, on(1)), e(3, on(5)), e(4, on(15))];
  r = M.schedScreen(S, T); ok('открывается на сегодня: время, место, роль; счёт в кнопках; съёмка открывается', /Сегодня, 29 декабря/.test(r.text) && /Место: /.test(r.text) && btn(r).startsWith('• Сегодня 1|Завтра 1|7 дней 3|Всё 4|10:00 Съёмка 1') && !bad(r.text) && kbOk(r.kb), [r.text, btn(r)]);
  ok('сегодня пусто — сразу ближайшее; «7 дней» — по дням', /Завтра, 30 декабря/.test(M.schedScreen(S.slice(1), T).text) && /29 декабря, вторник\n/.test(flat(M.schedScreen(S, T, 'week').text)));
  r = M.reviewScreen([t(1, { assignee_id: 'u2' })], { u2: 'Мираншах' }); ok('ждёт меня: кто сделал, номер открывает файлы и решение', /Мираншах/.test(r.text) && r.kb.inline_keyboard[0][0].web_app.url === `https://detroyd.com/?p=${ID(1)}&task=${ID(101)}&t=mat`, r);
  r = M.teamScreen({ kind: 'busy', day: T, people: [{ nm: 'Мираншах', n: 2, act: 1, now: [{ t: 'Ролик' }] }] }, 'busy'); ok('команда: переключатели; подписи сводки по расписанию здесь нет', /Работают: 1/.test(r.text) && /• Кто чем занят\|Загрузка/.test(btn(r)) && !/Нусайба/.test(r.text), r);
  const g = { деньги_сейчас: { свободно_можно_тратить: 3200000, всего_на_счетах: 9800000, оборотные_без_резерва_и_фонда: 7200000 }, кто_должен: [{ что: 'DTR SYSTEM', долг: 12000000, дней_просрочки: 9, срок: on(-9) }], ближайшие_платежи_30_дней: [{ дата: on(7), поток: 'уйдёт', сумма: 34000000, что: 'Зарплата' }, { дата: on(8), поток: 'придёт', сумма: 5000000, что: 'DeTroyd System' }] };
  r = M.moneyScreen(g, T); ok('деньги: суммы целиком, долг, чего не хватит, что уйдёт и придёт', ['Свободно: 3 200 000', 'Вам должны: 12 000 000', 'DTR SYSTEM: 12 000 000, 9 дней', 'Уйдёт: 34 000 000', 'Не хватит 26 800 000', '5 января  Зарплата: 34 000 000', '6 января  DeTroyd System: 5 000 000'].every(x => flat(r.text).includes(x)) && !bad(r.text) && kbOk(r.kb), flat(r.text));
  ok('деньги закрыты — ни одной суммы, сказано почему', ['no_trust', 'no_right', 'module_off', ''].every(w => { const x = M.moneyScreen(null, T, w); return !/\d 000/.test(x.text) && kbOk(x.kb) && !bad(x.text); }));

  console.log('[D] настоящий бот');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tgmenu-')); try {
    fs.cpSync(FN, tmp, { recursive: true }); const dirW = path.join(tmp, 'tg-webhook'); let H = null; const out = [], DB = {}, rpc = [];
    for (const f of fs.readdirSync(dirW).filter(f => /\.ts$/.test(f))) fs.writeFileSync(path.join(dirW, f.replace(/\.ts$/, '.run.mjs')), stripTypeScriptTypes(fs.readFileSync(path.join(dirW, f), 'utf8'))
      .replace(/import \{ (serve|createClient|Mp3Encoder)[^}]*\} from "[^"]+";/g, 'const $1 = globalThis.__tg.$1;').replace(/from "(\.[^"]+)\.ts"/g, 'from "$1.run.mjs"'));
    const q = tb => { const f = []; let one = 0, w = 0; const o = new Proxy({}, { get: (_, k) => k === 'then' ? res => { const d = w ? [] : (DB[tb] || []).filter(x => f.every(([m, c, v]) => x[c] === undefined ? true : m === 'eq' ? String(x[c]) === String(v) : m === 'neq' ? x[c] !== v : m === 'in' ? v.includes(x[c]) : m === 'is' ? (x[c] ?? null) === v : m === 'contains' ? (x[c] || []).includes(JSON.parse(v)[0]) : true)); res({ data: one ? d[0] || null : d, error: null, count: d.length }); }
      : (...a) => { if (['eq', 'neq', 'in', 'is', 'contains'].includes(k)) f.push([k, ...a]); if (k === 'maybeSingle' || k === 'single') one = 1; if (['insert', 'upsert', 'update', 'delete'].includes(k)) w = 1; return o; } }); return o; };
    globalThis.__tg = { serve: h => { H = h; }, Mp3Encoder: class {}, createClient: () => ({ from: q, rpc: async (n, a) => { rpc.push([n, a]); return { data: n === 'tg_seen_task_ids' ? a.p_ids.filter(x => x !== ID(66)) : n === '_kitten_brief_data' ? (a.p_kind === 'plan' ? { kind: 'plan', who: 'me', day: T, sec: [{ k: 'over', n: 1, items: [{ t: 'Долг', d: on(-1) }] }] } : { kind: a.p_kind, day: T, people: [{ nm: 'Мираншах', n: 1, act: 1, now: [{ t: 'Ролик' }] }] }) : null, error: null }; } }) };
    globalThis.Deno = { env: { get: k => ({ TG_BOT_TOKEN: '1:t', SUPABASE_URL: 'https://db.x', SUPABASE_SERVICE_ROLE_KEY: 'svc' })[k] } };
    const F0 = globalThis.fetch; let editFails = false; globalThis.fetch = async (u, i) => { const m = String(u).split('/').pop(), b = i && i.body ? JSON.parse(i.body) : {}; if (/api\.telegram/.test(u)) out.push([m, b]); return { ok: true, json: async () => ({ ok: !(editFails && /edit/.test(m)), description: 'message to edit not found' }) }; };
    await import(pathToFileURL(path.join(dirW, 'index.run.mjs')).href);
    const prof = (o) => { DB.profiles = [Object.assign({ id: 'u1', full_name: 'Нур-Ислам', tg_user_id: '555', archived_at: null }, o), { id: 'u2', full_name: 'Мираншах', tg_user_id: '7' }]; };
    const send = async body => { out.length = 0; rpc.length = 0; const er = console.error, lg = console.log; console.error = console.log = () => {}; await H(new Request('https://x', { method: 'POST', body: JSON.stringify(body) })); console.error = er; console.log = lg; return out.filter(x => /^(sendMessage|editMessageText)$/.test(x[0])); };
    const say = text => send({ message: { message_id: 1, text, chat: { id: 555, type: 'private' }, from: { id: 555 } } }), tap = (data, type = 'private') => send({ callback_query: { id: 'c', data, from: { id: 555 }, message: { message_id: 9, chat: { id: type === 'private' ? 555 : -100, type } } } });
    DB.project_tasks = [{ id: ID(3), title: 'Ролик', status: 'wait', due_date: '2020-01-01', project_id: null, agency_id: AG, assignee_id: 'u1' }, { id: ID(5), title: 'Вместе', status: 'review', review_by: 'u1', due_date: null, project_id: null, agency_id: AG, assignee_id: 'u2', assignees: ['u2', 'u1'] }, { id: ID(66), title: 'Скрытая', status: 'review', review_by: 'u1', project_id: null, agency_id: AG, assignee_id: 'u1' }];
    DB.agencies = [{ id: AG, name: 'DTR SYSTEM', modules: { finance: true } }]; prof(own);
    let s = await say('📋 Мои задачи'); ok('старая кнопка: клавиатура сменилась на новую, список — с кнопками', s.length === 2 && s[0][1].reply_markup.keyboard[0][0] === 'Сегодня' && s[1][1].reply_markup.inline_keyboard.length > 1 && /Ролик/.test(s[1][1].text), s);
    ok('соисполнитель видит общую задачу; чего не видно в кабинете — не видно и здесь', /Вместе/.test(s[1][1].text) && !/Скрытая/.test(s[1][1].text), s[1][1].text);
    for (const [name, re] of [['Сегодня', /Сегодня|Решить/], ['Ждёт меня', /Вместе/], ['Команда', /Мираншах/], ['Расписание', /Событий на три недели нет/], ['Деньги', /Подтвердите/], ['Спросить', /готовый вопрос/]]) { s = await say(name); ok('«' + name + '» — одно сообщение с кнопками под ним', s.length === 1 && s[0][0] === 'sendMessage' && re.test(s[0][1].text) && s[0][1].reply_markup.inline_keyboard.length > 0 && kbOk(s[0][1].reply_markup) && !bad(s[0][1].text), s); }
    s = await tap('mn:tasks:over'); ok('переключатель меняет то же сообщение, новых не шлёт', s.length === 1 && s[0][0] === 'editMessageText' && s[0][1].message_id === 9 && /• Просрочены 1/.test(JSON.stringify(s[0][1].reply_markup)), s);
    editFails = true; s = await tap('mn:team:load'); ok('старое сообщение не меняется — приходит новое', s.map(x => x[0]).join() === 'editMessageText,sendMessage', s); editFails = false;
    ok('в группе — ни задач, ни денег', (await tap('mn:money', 'group')).length === 0 && (await tap('mn:tasks', 'supergroup')).length === 0);
    prof({ role: 'client', agency_id: AG }); ok('клиенту экраны не отвечают', (await say('Сегодня')).length === 0 && (await tap('mn:money')).length === 0);
    prof(emp); s = await say('Сегодня'); ok('сотруднику «Сегодня» — его план, а не деньги и команда агентства', s.length === 1 && /План на/.test(s[0][1].text) && /Долг/.test(s[0][1].text) && rpc.some(x => x[0] === '_kitten_brief_data' && x[1].p_who === 'me') && !/сум|Команда/.test(s[0][1].text), s);
    s = await say('Деньги'); ok('сотруднику деньги закрыты', /видят владелец и директор/.test(s[0][1].text), s); globalThis.fetch = F0;
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  console.log('\n' + pass + ' ok · ' + fail + ' fail'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
