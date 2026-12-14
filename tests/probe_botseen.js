/* probe_botseen — напоминания о сроках (tg-cron) называют только задачи, которые человек видит в кабинете
   (этап 6в Планёрки, миграция 20261214190000_planner_ops_bot; правило считает база — tests/db/test_task_planner_ops_bot.sql).
   Здесь — отбор по ответу базы (tg-cron/seen.mjs) и то, что tg-cron им пользуется. Бот — отдельной выкладкой (ветка
   feat/bot-visible-wip: tg-webhook надо выложить целиком).
   На бумаге: у Нур-Ислама (u1) задачи a, b, c — видит a и c; у Мираншаха (u2) — d, видит d; задача e без ответственного.
   · tg-cron: один вызов на ответственного — u1 [a, b, c], u2 [d]; можно напоминать u1:a, u1:c, u2:d; e — никому;
     ошибка базы у u1 — u1 без напоминаний, u2 — как обычно; 5001 задача — двумя вызовами (5000 + 1). */
const fs = require('fs');
const path = require('path');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const F = path.join(__dirname, '..', 'supabase', 'functions');

(async () => {
  const C = await import(path.join(F, 'tg-cron', 'seen.mjs'));
  const VIS = { u1: ['a', 'c'], u2: ['d'] };
  const fake = (failFor) => { const calls = []; return { calls, rpc: async (fn, args) => { calls.push([fn, args.p_user, args.p_ids.length]);
    if (args.p_user === failFor) return { data: null, error: { message: 'boom' } };
    return { data: (VIS[args.p_user] || []).filter((id) => args.p_ids.includes(id)), error: null }; } }; };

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
  const cron = fs.readFileSync(path.join(F, 'tg-cron', 'index.ts'), 'utf8');
  ok('tg-cron: напоминание о задаче — только видимой ответственному; базу спрашиваем только о тех, кому есть что напомнить; дело агентства ведёт в Планёрку',
    /const seen = await seenPairs\(sb, due\)/.test(cron) && /dueMilestones\(t\.due_date, t\.due_time, nowTk, todayStr, hour\)\.length > 0/.test(cron)
    && /if \(!t\.assignee_id \|\| !seen\.has\(String\(t\.assignee_id\) \+ ":" \+ String\(t\.id\)\)\) continue;/.test(cron)
    && /const link = projectId \? APP_URL \+ "\/\?p=" \+ projectId : PLANNER_URL;/.test(cron));
  ok('tg-cron: уволенным не напоминаем; задачи — постранично, не только первая тысяча; секрет — за постоянное время',
    /\.in\("id", \[\.\.\.profSet\]\)\.is\("archived_at", null\)/.test(cron) && /\.range\(from, from \+ 999\)/.test(cron)
    && /await sameSecret\(req\.headers\.get\("x-cron-secret"\) \|\| "", CRON_SECRET\)/.test(cron));

  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  process.exit(fail ? 1 : 0);
})();
