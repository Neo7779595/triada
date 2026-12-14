/* probe_bothours — бот: часы человека за 7 дней — всего, в проектах и на дела агентства (этап 6б Планёрки).
   Раньше бот брал последние 20 отрезков: с помидорами и переходом через полночь часов выходило меньше, чем было,
   и дела агентства не отделялись от проектов.
   На бумаге: проект 3600 + 1800 с, дело 5400 + «900» (строкой) с, мусор −100 и «abc» — ноль.
   Проекты 5400 = 1,5 ч; агентство 6300 = 1,75 ч → 1,8; всего — сумма частей: 3,3. */
const fs = require('fs');
const path = require('path');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

(async () => {
  const dir = path.join(__dirname, '..', 'supabase', 'functions', 'tg-webhook');
  const H = await import(path.join(dir, 'hours.mjs'));
  const rows = [{ seconds: 3600, project_id: 'p1' }, { seconds: 1800, project_id: 'p2' }, { seconds: 5400, project_id: null },
    { seconds: '900' }, { seconds: -100, project_id: 'p1' }, { seconds: 'abc', project_id: null }, null];
  ok('часы за 7 дней: всего 3,3; в проектах 1,5; на дела агентства 1,8', JSON.stringify(H.hoursSplit(rows)) === '{"всего":3.3,"проекты":1.5,"агентство":1.8}', H.hoursSplit(rows));
  ok('«всего» — сумма частей: 900 с в проекте и 900 с на деле — 0,3 + 0,3 = 0,6, а не 0,5',
    JSON.stringify(H.hoursSplit([{ seconds: 900, project_id: 'p1' }, { seconds: 900 }])) === '{"всего":0.6,"проекты":0.3,"агентство":0.3}',
    H.hoursSplit([{ seconds: 900, project_id: 'p1' }, { seconds: 900 }]));
  ok('нет отрезков — нули', JSON.stringify(H.hoursSplit([])) === '{"всего":0,"проекты":0,"агентство":0}' && JSON.stringify(H.hoursSplit(null)) === '{"всего":0,"проекты":0,"агентство":0}');
  const ctx = fs.readFileSync(path.join(dir, 'context.ts'), 'utf8');
  const q = (ctx.match(/sb\.from\("time_logs"\)\.select\("seconds,logged_at,project_id,task_id"\)[^\n]*/) || [''])[0];
  ok('в ответ бота идут все отрезки за 7 дней, а не последние 20', /\.gte\("logged_at", c7\)/.test(q) && !/\.limit\(20\)/.test(q) && /\.limit\(1000\)/.test(q), q);
  ok('бот знает часы отдельно: всего, в проектах, на дела агентства (из hoursSplit)',
    /import \{ hoursSplit \} from "\.\/hours\.mjs"/.test(ctx) && /залогировано_часов_7д: hrs\.всего/.test(ctx)
    && /из_них_часов_в_проектах_7д: hrs\.проекты/.test(ctx) && /из_них_часов_на_дела_агентства_7д: hrs\.агентство/.test(ctx));
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  process.exit(fail ? 1 : 0);
})();
