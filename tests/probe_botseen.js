/* probe_botseen — бот и напоминания о сроках называют только задачи, которые человек видит в кабинете
   (этап 6в Планёрки, миграция 20261214190000_planner_ops_bot; правило считает база — tests/db/test_task_planner_ops_bot.sql).
   Здесь — отбор по ответу базы (tg-webhook/seen.mjs, tg-cron/seen.mjs) и то, что бот и tg-cron им пользуются.
   На бумаге: у Нур-Ислама (u1) задачи a, b, c — видит a и c; у Мираншаха (u2) — d, видит d; задача e без ответственного.
   · бот: из [a, b, c] остаются a, c — в прежнем порядке; ошибка базы — пусто (лучше «нет задач», чем чужая);
   · tg-cron: один вызов на ответственного — u1 [a, b, c], u2 [d]; можно напоминать u1:a, u1:c, u2:d; e — никому;
     ошибка базы у u1 — u1 без напоминаний, u2 — как обычно; 5001 задача — двумя вызовами (5000 + 1). */
const fs = require('fs');
const path = require('path');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const F = path.join(__dirname, '..', 'supabase', 'functions');

(async () => {
  const W = await import(path.join(F, 'tg-webhook', 'seen.mjs'));
  const C = await import(path.join(F, 'tg-cron', 'seen.mjs'));
  const VIS = { u1: ['a', 'c'], u2: ['d'] };
  const fake = (failFor) => { const calls = []; return { calls, rpc: async (fn, args) => { calls.push([fn, args.p_user, args.p_ids.length]);
    if (args.p_user === failFor) return { data: null, error: { message: 'boom' } };
    return { data: (VIS[args.p_user] || []).filter((id) => args.p_ids.includes(id)), error: null }; } }; };

  console.log('[Б] бот');
  const rows = [{ id: 'a', title: 'Монтаж' }, { id: 'b', title: 'Чужой проект' }, { id: 'c', title: 'Отчёт' }];
  const sb1 = fake();
  const got = await W.seenOnly(sb1, 'u1', rows);
  ok('из задач a, b, c бот называет a и c — в прежнем порядке, одним вызовом базы', got.map((r) => r.id).join() === 'a,c' && sb1.calls.length === 1 && sb1.calls[0][0] === 'tg_seen_task_ids', [got, sb1.calls]);
  ok('ошибка базы — «список недоступен» (null), а не «задач нет» и не чужие задачи', (await W.seenOnly(fake('u1'), 'u1', rows)) === null);
  ok('пустой список или без человека — без вызова базы', (await W.seenOnly(sb1, 'u1', [])).length === 0 && (await W.seenOnly(sb1, null, rows)).length === 0 && sb1.calls.length === 1);
  ok('keepSeen: мусор и строки без id — мимо', W.keepSeen([null, { title: 'x' }, { id: 'a' }], ['a']).map((r) => r.id).join() === 'a');

  console.log('[Н] напоминания tg-cron');
  const tasks = [{ id: 'a', assignee_id: 'u1' }, { id: 'b', assignee_id: 'u1' }, { id: 'c', assignee_id: 'u1' }, { id: 'd', assignee_id: 'u2' }, { id: 'e', assignee_id: null }];
  const sb2 = fake();
  const s2 = await C.seenPairs(sb2, tasks);
  ok('один вызов на ответственного: u1 — 3 задачи, u2 — 1', JSON.stringify(sb2.calls) === '[["tg_seen_task_ids","u1",3],["tg_seen_task_ids","u2",1]]', sb2.calls);
  ok('напоминать можно u1:a, u1:c, u2:d; задачу без ответственного — никому', [...s2].sort().join() === 'u1:a,u1:c,u2:d', [...s2]);
  const s3 = await C.seenPairs(fake('u1'), tasks);
  ok('ошибка базы у Нур-Ислама — ему без напоминаний, Мираншаху — как обычно', [...s3].join() === 'u2:d', [...s3]);
  const many = Array.from({ length: 5001 }, (_, i) => ({ id: 'z' + i, assignee_id: 'u1' }));
  const sb4 = fake(); await C.seenPairs(sb4, many);
  ok('5001 задача — двумя вызовами: 5000 и 1 (база больше 5000 за раз не берёт)', JSON.stringify(sb4.calls.map((c) => c[2])) === '[5000,1]', sb4.calls.map((c) => c[2]));

  console.log('[И] кто пользуется');
  const ctx = fs.readFileSync(path.join(F, 'tg-webhook', 'context.ts'), 'utf8');
  const idx = fs.readFileSync(path.join(F, 'tg-webhook', 'index.ts'), 'utf8');
  const cron = fs.readFileSync(path.join(F, 'tg-cron', 'index.ts'), 'utf8');
  ok('бот: «мои задачи» — id по сроку, отбор, подробности только для 40 видимых; число — после отбора',
    /const mineSeenIds = await seenIds\(sb, prof\.id, \(mineIds \|\| \[\]\)\.map/.test(ctx) && /mineCount = mineSeenIds === null \? null : mineOrder\.length/.test(ctx)
    && /\.in\("id", mineOrder\.slice\(0, 40\)\)/.test(ctx) && !/count: "exact"/.test(ctx));
  ok('бот: база не ответила или подробности не догрузились — модель знает, что список недоступен, а не «задач нет»', /mineCount === null \|\| \(mineCount > 0 && !ctx\.мои_задачи\.length\)[^\n]*\n\s*\? "Список твоих задач сейчас недоступен/.test(ctx));
  ok('бот: «новые задачи на меня» и «закрытые за неделю» — одним отбором; число закрытых — из всех за неделю, не из 10',
    /const _seen = await seenIds\(sb, profileId, \[\.\.\.\(myNew\.data \|\| \[\]\), \.\.\.\(closedRecent\.data \|\| \[\]\)\]/.test(ctx)
    && /gte\("completed_at", c7\)\.order\("completed_at",\{ascending:false\}\)\.limit\(1000\)/.test(ctx));
  ok('бот: кнопка «📋 Мои задачи» — через отбор; база не ответила — «Не удалось загрузить задачи»',
    /return await seenOnly\(sb, profileId, data \|\| \[\]\)/.test(idx) && /if \(tasks === null\) \{ await tgSend\(chatId, prefix \? prefix \+ "\\n\\n" \+ TASKS_DOWN : TASKS_DOWN, true\); return; \}/.test(idx)
    && /const t = await D\.mine\(\); return t === null \? down\(\) : tasksScreen\(t,/.test(fs.readFileSync(path.join(F, 'tg-webhook', 'menu.mjs'), 'utf8')) && /mine: \(\) => fetchStaffTasks\(prof\.id\)/.test(idx));
  ok('бот: «занят ли коллега» — задачи только те, что видит спрашивающий; база не ответила — так и пишем',
    /const _tv = await seenOnly\(sb, prof\.id, tRows \|\| \[\]\);/.test(idx) && /tks = _tv \|\| \[\];/.test(idx) && /: tksDown \? esc\("Задачи сейчас не загрузились/.test(idx));
  ok('tg-cron: напоминание о задаче — только видимой ответственному; базу спрашиваем только о тех, кому есть что напомнить; дело агентства ведёт в Планёрку',
    /const seen = await seenPairs\(sb, due\)/.test(cron) && /dueMilestones\(t\.due_date, t\.due_time, nowTk, todayStr, hour\)\.length > 0/.test(cron)
    && /if \(!t\.assignee_id \|\| !seen\.has\(String\(t\.assignee_id\) \+ ":" \+ String\(t\.id\)\)\) continue;/.test(cron)
    && /link: x\.projectId \? APP_URL \+ "\/\?p=" \+ x\.projectId : PLANNER_URL,/.test(cron));
  ok('tg-cron: уволенным не напоминаем; задачи — постранично, не только первая тысяча; секрет — за постоянное время',
    /byIds\(\[\.\.\.profSet\], \(part\) => sb\.from\("profiles"\)\.select\("id,tg_user_id"\)\.in\("id", part\)\.is\("archived_at", null\)/.test(cron) && /\.range\(from, from \+ 999\)/.test(cron)
    && /await sameSecret\(req\.headers\.get\("x-cron-secret"\) \|\| "", CRON_SECRET\)/.test(cron));

  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  process.exit(fail ? 1 : 0);
})();
