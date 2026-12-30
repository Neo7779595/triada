/* probe_bottruth — ассистент в боте не выдумывает. Было: «у всех 0 задач», когда у человека четыре дела агентства, и список задач, которых
   нет в базе. Настоящие buildContext и askAI на поддельной базе и поддельной модели. Имена и задачи вымышлены. Вторник 29.12.2026. */
const path = require('path'), fs = require('fs'), os = require('os'), { pathToFileURL } = require('url'), { stripTypeScriptTypes } = require('module');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x).slice(0, 1200) : '')); } };
const FN = path.join(__dirname, '..', 'supabase', 'functions'), T = '2026-12-29';
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bottruth-')); fs.cpSync(FN, tmp, { recursive: true }); const at = f => pathToFileURL(path.join(tmp, ...f.split('/'))).href, A = await import(at('tg-webhook/answer.mjs'));
  const boss = { id: 'u1', role: 'agency_owner', agency_id: 'AG', full_name: 'Нур-Ислам', permissions: {} }, dir = { ...boss, role: 'member', is_director: true }, emp = { ...boss, id: 'u2', role: 'member', full_name: 'Мираншах' };

  console.log('[A] готовые экраны и реплики');
  const S = (t, p = boss) => { const r = A.readyScreen(t, p); return r ? r.screen + ':' + r.view : null; };
  ok('«Кто перегружен?» и похожие — экран загрузки', ['Кто перегружен?', 'кто у нас перегружен', 'Какая загрузка команды', 'насколько загружены сотрудники'].every(t => S(t) === 'team:load' && S(t, dir) === 'team:load'), S('кто у нас перегружен'));
  ok('«Что сегодня горит у команды?» — экран «Сегодня», «кто чем занят» — «Команда»', S('Что сегодня горит у команды?') === 'today:' && S('кто чем занят') === 'team:busy');
  ok('сотруднику, которому команда не открыта, чужой экран не показываем', S('Кто перегружен?', emp) === null && S('Что горит у команды?', emp) === null);
  ok('остальное — ассистенту', ['Как мне разгрузить себя?', 'сколько задач у Мираншаха', 'спасибо', 'загрузи отчёт', 'x'.repeat(200)].every(t => S(t) === null), S('загрузи отчёт'));
  ok('реплика и вопрос различаются', ['Ого!', 'спасибо', 'ничего себе', 'привет'].every(A.isChat) && !['Кто перегружен?', 'перегружен ли Мираншах?', 'сколько задач', 'а у Мираншаха?', 'что горит'].some(A.isChat));

  console.log('[B] загрузка и данные');
  const P = [{ id: 'u1', full_name: 'Нур-Ислам' }, { id: 'u2', full_name: 'Мираншах' }, { id: 'u9', full_name: 'Ушедший', archived_at: '2026-01-01' }];
  const TT = [{ id: 't1', title: 'Собрать смету', status: 'wait', assignee_id: 'u1', assignees: ['u1'], due_date: '2026-12-22' }, { id: 't2', title: 'Созвон', status: 'active', assignee_id: 'u1', assignees: ['u1', 'u2'], due_date: T }, { id: 't3', title: 'Архив', status: 'wait', assignee_id: 'u9' }, { id: 't4', title: 'Ничья', status: 'review' }];
  const W = Object.fromEntries(A.teamLoad(TT, P, T).map(r => [r.сотрудник, r]));
  ok('считаем и ответственного, и соисполнителя; просрочка; бывшие и ничьи — отдельно; у кого пусто — ноль, а не пропуск', W['Нур-Ислам'].всего === 2 && W['Нур-Ислам'].просрочено === 1 && W['Мираншах'].всего === 1 && W['бывшие сотрудники'].всего === 1 && W['без исполнителя'].на_проверке === 1 && !W['Ушедший'] && A.teamLoad([], P, T).every(r => r.всего === 0), W);
  const big = { проекты: Array.from({ length: 60 }, (_, i) => ({ проект: 'П' + i, заметка: 'x'.repeat(200) })), мои_задачи_итог: 'На тебе открытых задач: 2', загрузка_команды: [{ сотрудник: 'Нур-Ислам', всего: 2 }], мои_задачи: [{ задача: 'Собрать смету' }], открытые_задачи_команды: Array.from({ length: 50 }, (_, i) => ({ задача: 'З' + i })), инструменты: [{ name: 'y'.repeat(9000) }] };
  const d = [1500, 5000, 30000].map(n => [n, A.pickData(big, 'сколько задач у команды', n)]), o = JSON.parse(d[0][1]);
  ok('данные не рвутся посреди записи и не длиннее предела; задачи и команда — всегда первыми', d.every(([n, s]) => { JSON.parse(s); return s.length <= n + 200; }) && o.мои_задачи.length === 1 && o.загрузка_команды.length === 1 && /На тебе/.test(o.мои_задачи_итог), d.map(x => x[1].length));
  ok('показана часть — сказано сколько; не вошло — названо', /^\d+ из 60$/.test(o.проекты_показано || '') && (o.не_поместилось || []).includes('инструменты'), Object.keys(o));

  console.log('[C] выдумку видно');
  const C = { мои_задачи: [{ задача: 'Собрать смету «Лето»', проект: 'дело агентства' }], проекты: [{ проект: 'DeTroyd Smart' }] }, card = (n, p) => `<b>Мои задачи</b>\n\n<blockquote><b>${n}</b>\nПроект: ${p}\nСрок: 15 января</blockquote>`;
  ok('задачи и проекта нет в данных — поймано', A.invented(card('Согласовать бюджет', 'Финансы'), C).length === 2 && A.invented(card('Собрать смету «Лето»', 'Стратегия 2026'), C).join() === 'Стратегия 2026', A.invented(card('Согласовать бюджет', 'Финансы'), C));
  ok('настоящие — пропускаем: кавычки, регистр, разметка не мешают', !A.invented(card('Собрать смету &quot;Лето&quot;', 'DeTroyd Smart'), C).length && !A.invented(card('собрать смету «лето»', 'дело агентства'), C).length && !A.invented('<b>Скорость</b>\n<blockquote><b>Помодоро</b> 25 минут</blockquote>', C).length);

  console.log('[D] настоящий код бота');
  const src = path.join(tmp, 'tg-webhook', 'context.ts'); fs.writeFileSync(src.replace('.ts', '.run.mjs'), stripTypeScriptTypes(fs.readFileSync(src, 'utf8')).replace(/import \{ createClient[^}]*\} from "[^"]+";/, 'const createClient = globalThis.__bt.createClient;'));
  const DB = { profiles: P.map(p => ({ ...p, agency_id: 'AG', role: p.id === 'u1' ? 'agency_owner' : 'member' })), projects: [{ id: 'p1', name: 'DeTroyd Smart', agency_id: 'AG', status: 'active' }], project_tasks: [
    { id: 'a1', title: 'Собрать смету', status: 'wait', assignee_id: 'u1', assignees: ['u1'], due_date: '2026-12-22', project_id: null }, { id: 'a2', title: 'Подготовить тендер', status: 'wait', assignee_id: 'u1', assignees: ['u1'], due_date: T, project_id: null },
    { id: 'a3', title: 'Созвон с партнёром', status: 'active', assignee_id: 'u2', assignees: ['u2', 'u1'], due_date: T, project_id: null }, { id: 'a4', title: 'Чужая личная', status: 'wait', assignee_id: 'u2', assignees: ['u2'], due_date: T, project_id: null, hid: 1 },
    { id: 'b1', title: 'Обложки', status: 'active', assignee_id: 'u2', assignees: ['u2'], due_date: T, project_id: 'p1', projects: { name: 'DeTroyd Smart' } }, { id: 'b2', title: 'Готовая', status: 'done', assignee_id: 'u1', assignees: ['u1'], project_id: 'p1' }].map(t => ({ agency_id: 'AG', subtasks: [], ...t })) };
  let seenDown = false; const from = tb => { const F = []; let one = 0; const q = new Proxy({}, { get: (_, k) => k === 'then' ? r => { const D = (DB[tb] || []).filter(x => F.every(([m, c, v]) => m === 'eq' ? String(x[c] ?? null) === String(v) : m === 'neq' ? x[c] !== v : m === 'in' ? v.includes(x[c]) : m === 'contains' ? (x[c] || []).includes(JSON.parse(v)[0]) : m === 'lte' ? x[c] <= v : m === 'gte' ? x[c] >= v : m === 'not' ? x[c] != null : m === 'is' ? (x[c] ?? null) === v : true)); r({ data: one ? D[0] || null : D, error: null }); } : (...a) => { if (['eq', 'neq', 'in', 'contains', 'lte', 'gte', 'not', 'is'].includes(k)) F.push([k, ...a]); if (/ingle$/.test(k)) one = 1; return q; } }); return q; };
  globalThis.__bt = { createClient: () => ({ from, rpc: async (n, a) => n === 'tools_for' ? { data: [], error: null } : seenDown ? { data: null, error: { message: 'сбой' } } : { data: a.p_ids.filter(i => !DB.project_tasks.find(t => t.id === i).hid), error: null } }) };
  globalThis.Deno = { env: { get: k => ({ SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 'x', GROQ_API_KEY: 'g', GEMINI_API_KEY: globalThis.__noGem ? '' : 'm' }[k]) } };
  const F0 = globalThis.fetch, RD = Date, L0 = console.log; let say = [], sent = [];
  globalThis.fetch = async (u, i) => { const b = JSON.parse(i.body), gem = /googleapis/.test(u), r = say.length > 1 ? say.shift() : say[0]; sent.push({ gem, sys: gem ? b.systemInstruction.parts[0].text : b.messages[0].content, last: gem ? b.contents.at(-1).parts[0].text : b.messages.at(-1).content, t: gem ? b.generationConfig.temperature : b.temperature });
    if (r === null || (typeof r === 'object' && r.gemDown && gem)) return new Response(JSON.stringify({ error: { message: 'перегружена' } }), { status: 503 }); const t = typeof r === 'object' ? r.text : r; return new Response(JSON.stringify(gem ? { candidates: [{ content: { parts: [{ text: t }] }, finishReason: 'STOP' }] } : { choices: [{ message: { content: t } }] })); };
  const NOW = RD.parse(T + 'T10:00:00+05:00'); globalThis.Date = class extends RD { constructor(...a) { a.length ? super(...a) : super(NOW); } static now() { return NOW; } };
  const out = {}; try {
    const X = await import(at('tg-webhook/context.run.mjs')), c = await X.buildContext(boss, false); out.c = c; out.emp = await X.buildContext(emp, false);
    const ask = async (q, s, h = []) => { say = s; sent = []; console.log = () => {}; try { return [await X.askAI(q, c, h, {}), sent.slice()]; } finally { console.log = L0; } };
    out.real = await ask('какие задачи у Мираншаха', [card('Обложки', 'DeTroyd Smart')]); out.fix = await ask('покажи мои задачи подробно', [card('Согласовать бюджет с инвестором', 'Финансы'), card('Собрать смету', 'дело агентства')]);
    out.lie = await ask('покажи мои задачи подробно', [card('Согласовать бюджет с инвестором', 'Финансы')]); out.wow = await ask('Ничего себе!', [card('Разработать стратегию', 'Стратегия 2026')]); out.down = await ask('сколько у меня задач', [{ gemDown: 1, text: 'Две задачи.' }]); out.dead = await ask('сколько у меня задач', [null]);
    seenDown = true; console.error = () => {}; out.seen = await X.buildContext(boss, false);
  } catch (e) { out.crash = String(e.stack || e); } finally { globalThis.Date = RD; globalThis.fetch = F0; console.log = L0; }
  ok('код отработал', !out.crash, out.crash); if (!out.crash) {
    const w = Object.fromEntries(out.c.загрузка_команды.map(r => [r.сотрудник, r.всего]));
    ok('у кого одни дела агентства — задачи посчитаны, а не «0»; чужая личная не выдана', w['Нур-Ислам'] === 3 && w['Мираншах'] === 2 && !JSON.stringify(out.c).includes('Чужая личная'), w);
    ok('«мои задачи» — вместе с теми, где я соисполнитель; дело агентства так и названо', /задач: 3/.test(out.c.мои_задачи_итог) && out.c.мои_задачи.every(t => t.проект === 'дело агентства') && out.c.дедлайны_задач.some(t => t.задача === 'Собрать смету'), out.c.мои_задачи);
    ok('бывших в списке команды нет; сотруднику без прав загрузку команды не даём', out.c.команда.every(x => x.сотрудник !== 'Ушедший') && out.emp.загрузка_команды === undefined && out.emp.открытые_задачи_команды === undefined);
    const s = out.real[1][0]; ok('вопрос о работе — сперва модели, которая держит данные целиком, с низкой температурой и задачами внутри', s.gem && s.t <= 0.2 && ['Собрать смету', 'Подготовить тендер', 'Созвон с партнёром', 'Обложки'].every(x => s.sys.includes(x)) && /Обложки/.test(out.real[0]) && out.real[1].length === 1, [s.gem, s.t]);
    ok('выдумал — просим переделать, и уходит уже верный ответ', out.fix[1].length === 2 && /Согласовать бюджет с инвестором/.test(out.fix[1][1].last) && /Собрать смету/.test(out.fix[0]) && !/инвестор/.test(out.fix[0]), out.fix[0]);
    ok('выдумывает снова, хоть на вопрос, хоть на «ничего себе» — честно «не нашёл», выдумка не уходит', [out.lie, out.wow].every(r => r[0] === A.HONEST), [out.lie[0], out.wow[0]]);
    ok('одна модель недоступна — отвечает другая; обе — просим повторить', out.down[0] === 'Две задачи.' && /Повторите/.test(out.dead[0]), [out.down[0], out.dead[0]]);
    ok('права не проверились — «недоступно», а не «задач нет»', /недоступн/.test(String(out.seen.загрузка_команды)) && /недоступен/.test(out.seen.мои_задачи_итог), out.seen.загрузка_команды);
  }
  const ix = fs.readFileSync(path.join(FN, 'tg-webhook', 'index.ts'), 'utf8'); ok('распознаванию речи даём имена и рабочие слова; тишина не превращается в подсказку', /, voiceHint\(prof\)\)/.test(ix) && /fd\.append\("prompt", hint\)/.test(ix) && (E => { const h = E.heardHint(Array.from({ length: 300 }, (_, i) => 'Нур-Ислам ' + i)); return h.length <= 600 && /Нур-Ислам/.test(h) && E.doubt(h.slice(0, 80), null, h) === 'подсказка'; })(await import(pathToFileURL(path.join(FN, 'tg-webhook', 'ears.mjs')).href)));
  fs.rmSync(tmp, { recursive: true, force: true }); console.log('\n' + pass + ' ok · ' + fail + ' fail'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
