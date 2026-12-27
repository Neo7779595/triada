-- Сводки Нусайбы (миграция 20261228090000_kitten_briefs): кому, когда и что выходит, и чужого в них нет.
-- «Сейчас» — понедельник 28.12.2026, 09:02 в Ташкенте. На бумаге. Агентство DeTroyd Smart: o — владелец Нур-Ислам, m — Мираншах,
-- s — Стажёр, d — директор (Шеф), z — чужое агентство. Открытые задачи:
--   «Аренда»  m, срок 27.12, важно;               «Съёмка» o и m, 28.12 15:00, срочно и важно, сложная;
--   «Сверка»  m, срок 30.12, важно, простая;      «Звонок» m, 28.12, без приоритета, средняя;
--   «Потом»   m, срок 31.12, важно;               «В плане» m, без срока, в «Моём дне» на 28.12;
--   «КП»      s, срок 31.12, простая, в работе;   «Тайна»  только o, 28.12 (дело агентства «для участников»); «Готово» m — сделана.
-- План m: просрочено 1 («Аренда»); срочно и важно 1 («Съёмка»); остальное на сегодня 2 («Звонок», затем «В плане»);
--   скоро и важно 1 («Сверка»: до 30.12 включительно, «Потом» — уже нет). Всего 5.
-- Загрузка: m — 6 задач (1 сложная, 1 средняя, 1 простая, 3 без сложности), просрочена 1, на сегодня 2;
--   o — 2 (1 сложная, 1 без), на сегодня 2; s — 1 простая; d — 0. По тяжести: 3+2+1+3·2=12, 3+2=5, 1, 0.
-- тест прежней сводки возвращает старую planner_tg_claim — применяем миграцию ещё раз (она это переживает)
\ir ../../supabase/migrations/20261228090000_kitten_briefs.sql
\ir ../../supabase/migrations/20261228100000_kitten_briefs_send.sql
\ir ../../supabase/migrations/20261228110000_kitten_briefs_active.sql
begin;
create or replace function public.tb(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.tb(text, boolean, text) to authenticated, anon;
truncate public._results;
delete from public.kitten_briefs where true; delete from public.kitten_brief_owners where true;   -- миграция завела сводки людям из других тестов
insert into agencies (id, name, status) values ('a1000000-0000-0000-0000-00000000d001', 'DeTroyd Smart', 'active'), ('a1000000-0000-0000-0000-00000000d002', 'DTR SYSTEM', 'active');
insert into profiles (id, agency_id, role, permissions, full_name, tg_user_id, is_director) values
  ('00000000-0000-0000-0000-00000000d0a1', 'a1000000-0000-0000-0000-00000000d001', 'agency_owner', '{}', 'Нур-Ислам', '71001', false),
  ('00000000-0000-0000-0000-00000000d0a2', 'a1000000-0000-0000-0000-00000000d001', 'member', '{"projects":{"view":true}}', 'Мираншах', '71002', false),
  ('00000000-0000-0000-0000-00000000d0a3', 'a1000000-0000-0000-0000-00000000d001', 'member', '{}', 'Стажёр', null, false),
  ('00000000-0000-0000-0000-00000000d0a4', 'a1000000-0000-0000-0000-00000000d001', 'member', '{"projects":{"view":true}}', 'Шеф', null, true),
  ('00000000-0000-0000-0000-00000000d0a5', 'a1000000-0000-0000-0000-00000000d001', 'client', '{}', 'Ассистент', null, false),
  ('00000000-0000-0000-0000-00000000d0b1', 'a1000000-0000-0000-0000-00000000d002', 'agency_owner', '{}', 'Режиссёр', null, false);
\set o '00000000-0000-0000-0000-00000000d0a1'
\set m '00000000-0000-0000-0000-00000000d0a2'
\set s '00000000-0000-0000-0000-00000000d0a3'
\set d '00000000-0000-0000-0000-00000000d0a4'
\set z '00000000-0000-0000-0000-00000000d0b1'
insert into projects (id, agency_id, name, status) values ('c1000000-0000-0000-0000-00000000d001', 'a1000000-0000-0000-0000-00000000d001', 'DeTroyd Smart', 'active');
create or replace function pg_temp.as_(uid text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', uid, false), set_config('request.jwt.claims', case when uid = '' then '' else json_build_object('sub', uid, 'role', 'authenticated')::text end, false) $$;
create or replace function pg_temp.err(q text) returns text language plpgsql as $$ begin execute q; return ''; exception when others then return sqlerrm; end $$;
create or replace function pg_temp.mk(t text, who text[], due date, tm text default null, pri text default null, dif text default null, proj boolean default false, st text default 'wait', vis text default 'team') returns uuid language plpgsql as $$
declare i uuid := gen_random_uuid(); begin
  insert into project_tasks (id, project_id, agency_id, title, status, assignee_id, assignees, due_date, due_time, priority, difficulty, visibility, created_by, created_at)
  values (i, case when proj then 'c1000000-0000-0000-0000-00000000d001'::uuid end, 'a1000000-0000-0000-0000-00000000d001', t, st, who[1]::uuid, to_jsonb(who), due, tm, pri, dif, case when proj then null else vis end, who[1]::uuid, '2026-12-27 10:00+05');
  return i; end $$;
create or replace function pg_temp.txt(r jsonb) returns text language sql as $$
  select string_agg((x->>'k') || ' ' || (x->>'n') || ': ' || (select string_agg(y->>'t', ', ' order by o) from jsonb_array_elements(x->'items') with ordinality q(y, o)), ' | ' order by k) from jsonb_array_elements(r->'sec') with ordinality w(x, k) $$;
select pg_temp.as_('');
select pg_temp.mk('Аренда', array[:'m'], '2026-12-27', null, 'important');
select pg_temp.mk('Съёмка', array[:'o', :'m'], '2026-12-28', '15:00', 'urgent_important', 'hard', true);
select pg_temp.mk('Сверка', array[:'m'], '2026-12-30', null, 'important', 'easy');
select pg_temp.mk('Звонок', array[:'m'], '2026-12-28', null, null, 'medium');
select pg_temp.mk('Потом', array[:'m'], '2026-12-31', null, 'important');
insert into planner_day_items (user_id, task_id, day, pos) values (:'m', pg_temp.mk('В плане', array[:'m'], null), '2026-12-28', 1024);
select pg_temp.mk('КП', array[:'s'], '2026-12-31', null, null, 'easy', false, 'active');
select pg_temp.mk('Тайна', array[:'o'], '2026-12-28', null, null, null, false, 'wait', 'participants');
select pg_temp.mk('Готово', array[:'m'], '2026-12-28', null, null, null, false, 'done');
\set now '2026-12-28 09:02+05'

select tb('следующий раз: будни 09:00 после пятницы 09:00 — понедельник; понедельник 08:59 — тот же день; только воскресенье — через неделю',
  _kitten_brief_next('{1,2,3,4,5}', '09:00', '2026-12-25 09:00+05') = '2026-12-28 09:00+05' and _kitten_brief_next('{1,2,3,4,5}', '09:00', '2026-12-28 08:59+05') = '2026-12-28 09:00+05'
  and _kitten_brief_next('{7}', '10:00', '2026-12-27 10:00+05') = '2027-01-03 10:00+05');

create temp table p1 as select _kitten_brief_data(:'m', 'plan', 'me', '{}', '{over,today,prio}', :'now') r;
select tb('план Мираншаха: просрочено, срочно и важно, остальное на сегодня, скоро и важно — 5 задач',
  (select pg_temp.txt(r) = 'over 1: Аренда | urgent_important 1: Съёмка | neither 2: Звонок, В плане | soon 1: Сверка' and r->>'n' = '5' from p1), (select r::text from p1));
select tb('сложность — только если просили; у своих задач ответственного не пишем', (select r::text not like '%"df"%' and r::text not like '%"w"%' from p1)
  and (select _kitten_brief_data(:'m', 'plan', 'me', '{}', '{over,today,prio,diff}', :'now')::text like '%"df": "hard"%'));
select tb('без приоритетов: просрочено и один список на сегодня, «скоро» нет', (select pg_temp.txt(_kitten_brief_data(:'m', 'plan', 'me', '{}', '{over,today}', :'now')) = 'over 1: Аренда | today 3: Съёмка, Звонок, В плане'),
  (select pg_temp.txt(_kitten_brief_data(:'m', 'plan', 'me', '{}', '{over,today}', :'now'))));
select tb('Мираншах просит задачи команды — получает только свои: он не руководитель', (select r from p1) - 'who' = _kitten_brief_data(:'m', 'plan', 'team', '{}', '{over,today,prio}', :'now') - 'who');
select tb('загрузка и «кто чем занят» — только руководителю', _kitten_brief_data(:'m', 'load', 'team', '{}', '{}', :'now') is null and _kitten_brief_data(:'s', 'busy', 'team', '{}', '{}', :'now') is null);
create temp table p2 as select _kitten_brief_data(:'o', 'load', 'team', '{}', '{}', :'now') r;
select tb('загрузка: Мираншах 6 (1, 1, 1 и 3 без сложности), Нур-Ислам 2, Стажёр 1, Шеф 0 — от тяжёлого к лёгкому',
  (select string_agg(concat_ws(' ', x->>'nm', x->>'n', x->>'hard', x->>'mid', x->>'easy', x->>'none', x->>'over', x->>'today'), ' | ' order by k) from p2, jsonb_array_elements(r->'people') with ordinality q(x, k))
   = 'Мираншах 6 1 1 1 3 1 2 | Нур-Ислам 2 1 0 0 1 0 2 | Стажёр 1 0 0 1 0 0 0 | Шеф 0 0 0 0 0 0 0', (select r::text from p2));
select tb('кто чем занят: у Стажёра в работе «КП», у остальных пусто', (select string_agg((x->>'nm') || coalesce(' ' || (x->'now'->0->>'t'), ''), ', ' order by k) from jsonb_array_elements(_kitten_brief_data(:'o', 'busy', 'team', '{}', '{}', :'now')->'people') with ordinality q(x, k)) = 'Мираншах, Нур-Ислам, Стажёр КП, Шеф');
select pg_temp.mk('Р' || i, array[:'s'], '2027-01-10', null, null, null, false, 'active') r from generate_series(1, 4) i \g /dev/null
select tb('кто чем занят: показаны три, а в работе у Стажёра пять — число сказано', (select jsonb_array_length(x->'now') = 3 and x->>'act' = '5' and x->>'n' = '5' from jsonb_array_elements(_kitten_brief_data(:'o', 'busy', 'team', '{}', '{}', :'now')->'people') x where x->>'nm' = 'Стажёр'));
delete from project_tasks where title in ('Р1', 'Р2', 'Р3', 'Р4');
select tb('задача «для участников» видна владельцу, но не тем, кто в ней не участвует', _kitten_brief_data(:'o', 'plan', 'team', '{}', '{today}', :'now')::text like '%Тайна%' and _kitten_brief_data(:'m', 'plan', 'me', '{}', '{today}', :'now')::text not like '%Тайна%');
select tb('у команды видно, чья задача', _kitten_brief_data(:'o', 'plan', 'team', '{}', '{over}', :'now')->'sec'->0->'items'->0->'w' = '["Мираншах"]');
select tb('клиенту, чужому агентству и без задач — ничего', _kitten_brief_data('00000000-0000-0000-0000-00000000d0a5', 'plan', 'me', '{}', '{over,today}', :'now') is null and _kitten_brief_data(:'z', 'load', 'team', '{}', '{}', :'now') is null);

-- окно
set role authenticated;
select pg_temp.as_(:'m');
create temp table h1 as select kitten_briefs_home() r;
select tb('первый вход: одна сводка — план на день, будни 09:00, в кабинет', (select jsonb_array_length(r->'list') = 1 and r->'list'->0->>'kind' = 'plan' and r->'list'->0->'days' = '[1,2,3,4,5]' and r->'list'->0->>'at' = '09:00' and (r->'list'->0->>'cab')::boolean and not (r->'list'->0->>'tg')::boolean and r->'staff' = 'null' from h1), (select r::text from h1));
select tb('сотрудник не заведёт сводку о команде: ни план, ни загрузку', pg_temp.err($q$select kitten_brief_save(null, '{"kind":"plan","who":"team","days":[1],"at":"09:00","show":["today"],"cab":true}')$q$) = 'brief_manager'
  and pg_temp.err($q$select kitten_brief_try('{"kind":"load","days":[1],"at":"09:00","cab":true}')$q$) = 'brief_manager');
select tb('пустые дни, время не по 5 минут, некуда прислать, нечего показать, мусор — понятный отказ',
  pg_temp.err($q$select kitten_brief_save(null, '{"kind":"plan","days":[],"at":"09:00","show":["today"],"cab":true}')$q$) = 'brief_days'
  and pg_temp.err($q$select kitten_brief_save(null, '{"kind":"plan","days":[1],"at":"09:03","show":["today"],"cab":true}')$q$) = 'brief_time'
  and pg_temp.err($q$select kitten_brief_save(null, '{"kind":"plan","days":[1],"at":"09:00","show":["today"]}')$q$) = 'brief_where'
  and pg_temp.err($q$select kitten_brief_save(null, '{"kind":"plan","days":[1],"at":"09:00","show":["prio"],"cab":true}')$q$) = 'brief_show'
  and pg_temp.err($q$select kitten_brief_save(null, '{"kind":"debts","days":[1],"at":"09:00","cab":true}')$q$) = 'brief_bad'
  and pg_temp.err($q$select kitten_brief_save(null, '{"kind":"plan","days":[1],"at":"09:00","show":["today"],"cab":"кот"}')$q$) = 'brief_bad');
create temp table h2 as select kitten_brief_save((select (r->'list'->0->>'id')::uuid from h1), '{"kind":"plan","days":[1,1,3],"at":"09:00","show":["over","today","prio"],"cab":true,"tg":true}') r;
select tb('отметил Telegram — это согласие на нынешний чат; дни без повторов', (select r->'list'->0->'days' = '[1,3]' and (r->'list'->0->>'tg')::boolean and (r->'tg'->>'on')::boolean from h2), (select r::text from h2));
select pg_temp.as_(:'o');
select tb('«Прислать сейчас» только в кабинет: согласия на Telegram не даёт', (select r->>'sent_tg' = 'false' and r->'tg'->>'on' = 'false' from (select kitten_brief_try('{"kind":"load","days":[1],"at":"09:00","cab":true}', true) r) x));
select tb('«Прислать сейчас» с Telegram уходит сразу, без сохранения настройки', (select r->>'sent_tg' = 'true' and r->'tg'->>'on' = 'true' and jsonb_array_length(r->'list') = 1 and r->'list'->0->>'tg' = 'false' from (select kitten_brief_try('{"kind":"load","days":[1],"at":"09:00","cab":true,"tg":true}', true) r) x));
reset role; select pg_temp.as_('');
select tb('…и бот её получает один раз, в чат этого человека', (select string_agg(x->>'chat_id', ',') from kitten_briefs_claim(now() + interval '1 minute') x) = '71001' and not exists (select 1 from kitten_briefs_claim(now() + interval '2 minutes')));
delete from deadline_reminders where entity_type = 'kitten_brief'; delete from kitten_brief_runs where true; delete from planner_tg_optin where owner_id = :'o'; delete from kitten_briefs where owner_id = :'o'; delete from kitten_brief_owners where owner_id = :'o';
select pg_temp.mk('Сегодня', array[:'s'], (now() at time zone 'Asia/Tashkent')::date) st \gset
set role authenticated; select pg_temp.as_(:'s');
select tb('Telegram не подключён — «Прислать сейчас» туда отказывает словами', pg_temp.err($q$select kitten_brief_try('{"kind":"plan","days":[1],"at":"09:00","show":["over","today","prio","stale"],"tg":true}', true)$q$) = 'planner_tg_not_linked');
reset role; delete from project_tasks where id = :'st'; set role authenticated;
select tb('Telegram не подключён — отказ, сводка не сохранилась', pg_temp.err($q$select kitten_brief_save(null, '{"kind":"plan","days":[1],"at":"09:00","show":["today"],"tg":true}')$q$) = 'planner_tg_not_linked' and jsonb_array_length(kitten_briefs_home()->'list') = 1);
select tb('чужую сводку не поменять и не удалить', pg_temp.err(format($q$select kitten_brief_save(%L, '{"kind":"plan","days":[1],"at":"09:00","show":["today"],"cab":true}')$q$, (select r->'list'->0->>'id' from h1))) = 'brief_gone'
  and kitten_brief_del((select (r->'list'->0->>'id')::uuid from h1)) is not null);
select pg_temp.as_(:'m');
select tb('…она на месте', jsonb_array_length(kitten_briefs_home()->'list') = 1);
select pg_temp.as_(:'d');
create temp table h3 as select kitten_brief_save(null, '{"kind":"load","days":[1],"at":"09:00","cab":true}') r;
select kitten_brief_save(null, format('{"kind":"plan","who":"pick","people":["%s","%s"],"days":[1],"at":"09:00","show":["over","today"],"cab":true}', :'m', :'z')::jsonb) \g /dev/null
select tb('директор выбирает людей; чужой из другого агентства в список не попал', (select x->'people' = format('["%s"]', :'m')::jsonb from jsonb_array_elements(kitten_briefs_home()->'list') x where x->>'who' = 'pick')
  and jsonb_array_length((select r->'staff' from h3)) = 4);
reset role;

-- выход по расписанию
select pg_temp.as_('');
update kitten_briefs set next_at = '2026-12-28 09:00+05' where agency_id = 'a1000000-0000-0000-0000-00000000d001';
update kitten_briefs set next_at = '2026-12-28 05:55+05' where owner_id = :'s';
update profiles set is_director = false where id = :'d';
select tb('08:59 — рано: ничего', kitten_briefs_tick('2026-12-28 08:59+05') = 0);
create temp table t1 as select kitten_briefs_tick(:'now') n;
select tb('09:02: вышла одна — у Мираншаха. Шеф больше не директор: ни загрузки, ни задач Мираншаха он не получил', (select n from t1) = 1 and (select string_agg(owner_id::text, ',') from kitten_brief_runs) = :'m', (select string_agg(owner_id::text || kind || data, ',') from kitten_brief_runs));
select tb('Стажёру опоздали больше чем на 3 часа — этот раз пропущен, следующий назначен', (select next_at > :'now' from kitten_briefs where owner_id = :'s') and not exists (select 1 from kitten_brief_runs where owner_id = :'s'));
select tb('повторный запуск ничего не добавляет; следующий раз — среда 30.12', kitten_briefs_tick('2026-12-28 09:07+05') = 0 and (select next_at = '2026-12-30 09:00+05' from kitten_briefs where owner_id = :'m'));
create temp table c1 as select x from kitten_briefs_claim('2026-12-28 09:06+05') x;
select tb('в Telegram уходит одна, с чатом человека и отметкой; второй раз — нет', (select count(*) = 1 and min(x->>'chat_id') = '71002' and min(x->>'kind') = 'brief' and min(x->'data'->>'n') = '5' from c1) and not exists (select 1 from kitten_briefs_claim('2026-12-28 09:11+05')));
delete from deadline_reminders where entity_type = 'kitten_brief';
select tb('отметку сняли (сбой сети) — уйдёт снова; через 3 часа — уже нет', (select count(*) = 0 from kitten_briefs_claim('2026-12-28 12:03+05')) and (select count(*) = 1 from kitten_briefs_claim('2026-12-28 09:16+05')));
delete from deadline_reminders where entity_type = 'kitten_brief';
select tb('третий раз — только через час, четвёртого нет', not exists (select 1 from kitten_briefs_claim('2026-12-28 09:40+05')) and (select count(*) = 1 from kitten_briefs_claim('2026-12-28 10:03+05')));
delete from deadline_reminders where entity_type = 'kitten_brief';
select tb('…и дальше молчим', not exists (select 1 from kitten_briefs_claim('2026-12-28 11:30+05')));
select tb('прежняя утренняя сводка тем, у кого есть настройки, не приходит', not exists (select 1 from planner_tg_claim('2026-12-28 09:06+05') x where x->>'agency_id' = 'a1000000-0000-0000-0000-00000000d001'));
update kitten_brief_runs set tg_tries = 0;
select tb('проверка ниже не пустая: без перепривязки сводка бы ушла', (select count(*) = 1 from kitten_briefs_claim('2026-12-28 09:21+05')));
update kitten_brief_runs set tg_tries = 0;
update profiles set tg_user_id = '79999' where id = :'m';
delete from deadline_reminders where entity_type = 'kitten_brief';
select tb('Telegram перепривязали — в новый чат не уходит, пока человек не включит сам', not exists (select 1 from kitten_briefs_claim('2026-12-28 09:21+05')));
update profiles set tg_user_id = '71002' where id = :'m';

set role authenticated;
select pg_temp.as_(:'m');
select tb('в кабинете: вышедшая сводка, ещё не прочитана; прочитал — отмечена', (select jsonb_array_length(kitten_briefs_home()->'runs') = 1 and not (kitten_briefs_home()->'runs'->0->>'seen')::boolean));
select kitten_brief_seen(array[(kitten_briefs_home()->'runs'->0->>'id')::uuid]);
select tb('…отмечена', (kitten_briefs_home()->'runs'->0->>'seen')::boolean);
select planner_tg_set(false) \g /dev/null
reset role; select pg_temp.as_(''); delete from deadline_reminders where entity_type = 'kitten_brief';
update kitten_brief_runs set tg_tries = 0;
select tb('выключил «Утреннюю сводку» — в Telegram не уходит ничего, сводка осталась в кабинете', (select bool_and(to_cab and not to_tg) from kitten_briefs where owner_id = :'m') and not exists (select 1 from kitten_briefs_claim('2026-12-28 09:26+05')));
set role authenticated; select pg_temp.as_(:'m');
-- согласие на Telegram
select tb('выключенную сводку с Telegram согласие не возвращает', (kitten_brief_save(null, '{"kind":"plan","days":[2],"at":"10:00","show":["today"],"tg":true,"on":false}')->'tg'->>'on') = 'false');
reset role; update profiles set tg_user_id = null where id = :'m'; set role authenticated;
select tb('Telegram отвязали — выключить сводку всё равно можно, включить нет', (select kitten_brief_save((x->>'id')::uuid, x || '{"on":false}') is not null and pg_temp.err(format('select kitten_brief_save(%L, %L)', x->>'id', x || '{"on":true}')) = 'planner_tg_not_linked' from jsonb_array_elements(kitten_briefs_home()->'list') x where (x->>'tg')::boolean));
select pg_temp.as_(:'o');
select kitten_brief_save((kitten_briefs_home()->'list'->0->>'id')::uuid, '{"kind":"plan","days":[1,2],"at":"09:00","show":["today"],"cab":true,"on":false}') \g /dev/null
create temp table h4 as select kitten_brief_save(null, '{"kind":"load","days":[1],"at":"09:00","cab":true,"tg":true}') r;
select tb('новая сводка в Telegram прежнюю не включает и лишних не заводит', (select jsonb_array_length(r->'list') = 2 and r->'tg'->>'on' = 'true' and (select string_agg(concat_ws(' ', x->>'kind', x->>'on', x->>'tg'), ', ' order by x->>'kind') from jsonb_array_elements(r->'list') x) = 'load true true, plan false false' from h4), (select r::text from h4));
-- сняли с директоров: вышедшие сводки о команде закрыты и в окне, и для бота
reset role; insert into kitten_brief_runs (owner_id, agency_id, kind, data, to_cab, to_tg, created_at) select u, 'a1000000-0000-0000-0000-00000000d001', k, d::jsonb, true, true, '2026-12-28 09:30+05'
  from (values (:'d'::uuid, 'plan', '{"who":"team","n":1}'), (:'d'::uuid, 'load', '{"who":"team"}'), (:'d'::uuid, 'plan', '{"who":"me","n":2}'), (:'o'::uuid, 'load', '{"who":"team"}')) v(u, k, d);
update profiles set tg_user_id = '71004' where id = :'d'; insert into planner_tg_optin (owner_id, tg_user_id) values (:'d', '71004');
create temp table c2 as select x from kitten_briefs_claim('2026-12-28 09:31+05') x;
select tb('бот: Шефу — только его план, владельцу — загрузка', (select string_agg((x->>'chat_id') || (x->'data'->>'who'), ',' order by x->>'chat_id') from c2) = '71001team,71004me', (select string_agg(x::text, ',') from c2));
set role authenticated; select pg_temp.as_(:'d');
select tb('окно: Шефу видна только его', (select jsonb_agg(x->'data'->'who') from jsonb_array_elements(kitten_briefs_home()->'runs') x) = '["me"]', (kitten_briefs_home()->'runs')::text);
reset role; update profiles set agency_id = 'a1000000-0000-0000-0000-00000000d002', tg_user_id = null where id = :'d'; set role authenticated;
select tb('сменил агентство: прежнее не видно, первая сводка заведена заново', jsonb_array_length(kitten_briefs_home()->'runs') = 0 and jsonb_array_length(kitten_briefs_home()->'list') = 1);
select pg_temp.as_(:'m');
select tb('функции службы и таблицы человеку закрыты', pg_temp.err('select kitten_briefs_tick()') like 'permission denied%' and pg_temp.err('select * from kitten_briefs_claim()') like 'permission denied%' and pg_temp.err('select * from kitten_briefs') like 'permission denied%' and pg_temp.err('select * from kitten_brief_runs') like 'permission denied%'
  and pg_temp.err(format($q$select _kitten_brief_data(%L, 'load', 'team', '{}', '{}', now())$q$, :'o')) like 'permission denied%');
select kitten_brief_del((x->>'id')::uuid) from jsonb_array_elements(kitten_briefs_home()->'list') x \g /dev/null
select tb('удалил все — заново не появляются', jsonb_array_length(kitten_briefs_home()->'list') = 0);
select pg_temp.as_('00000000-0000-0000-0000-00000000d0a5');
select tb('клиенту окно не отвечает', kitten_briefs_home() is null and pg_temp.err($q$select kitten_brief_try('{"kind":"plan","days":[1],"at":"09:00","show":["today"],"cab":true}')$q$) = 'brief_no_access');
reset role; select pg_temp.as_('');
update agencies set status = 'suspended' where id = 'a1000000-0000-0000-0000-00000000d001';
update kitten_briefs set next_at = '2026-12-29 09:00+05', kind = 'plan', who = 'me' where agency_id = 'a1000000-0000-0000-0000-00000000d001';
select tb('замороженному агентству сводки не выходят', kitten_briefs_tick('2026-12-29 09:02+05') = 0);
set role anon;
select tb('аноним функций не вызовет', pg_temp.err('select kitten_briefs_home()') like 'permission denied%' and pg_temp.err('select kitten_brief_del(null)') like 'permission denied%');
reset role;
select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
rollback;
