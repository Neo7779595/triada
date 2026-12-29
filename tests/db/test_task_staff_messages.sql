-- «Написать сотруднику» (миграция 20261229160000_staff_messages): кто кому пишет, кто читает, что видно по карточке.
-- Агентство 1 (DeTroyd System): владелец Нур-Ислам (a0, tg есть), Мираншах (a1, все проекты), Стажёр (a2, только проект P1),
-- Режиссёр (a3, без проектов), уволенный (a4), клиент (a5). Агентство 2 (DTR SYSTEM): владелец (b0).
-- На бумаге: переписку видят двое; автора и агентство ставит база; карточка, закрытая адресату, до него не доходит ни словом.
create or replace function public.t_sm(name text, ok boolean, got text default null) returns void language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t_sm(text, boolean, text) to authenticated, anon;
truncate public._results; reset role; select set_config('request.jwt.claim.sub', '', false);
create or replace function pg_temp.u(x text) returns uuid language sql immutable as $$ select ('00000000-0000-0000-0000-0000005a00' || x)::uuid $$;
insert into agencies (id, name) values ('5a510000-0000-0000-0000-000000000001', 'DeTroyd System'), ('5a520000-0000-0000-0000-000000000002', 'DTR SYSTEM');
insert into profiles (id, agency_id, role, permissions, archived_at, full_name, tg_user_id) values
  (pg_temp.u('a0'), '5a510000-0000-0000-0000-000000000001', 'agency_owner', '{}', null, 'Нур-Ислам', '795500'),
  (pg_temp.u('a1'), '5a510000-0000-0000-0000-000000000001', 'member', '{"projects":{"view":true,"edit":true,"scope":"all"}}', null, 'Мираншах', '795501'),
  (pg_temp.u('a2'), '5a510000-0000-0000-0000-000000000001', 'member', '{"projects":{"view":true,"scope":"own"}}', null, 'Стажёр', null),
  (pg_temp.u('a3'), '5a510000-0000-0000-0000-000000000001', 'member', '{}', null, 'Режиссёр', null),
  (pg_temp.u('a4'), '5a510000-0000-0000-0000-000000000001', 'member', '{"projects":{"view":true}}', now(), 'Стажёр', null),
  (pg_temp.u('a5'), '5a510000-0000-0000-0000-000000000001', 'client', '{}', null, 'Мираншах', null),
  (pg_temp.u('b0'), '5a520000-0000-0000-0000-000000000002', 'agency_owner', '{}', null, 'Нур-Ислам', null);
insert into projects (id, agency_id, name, status) values ('5ab10000-0000-0000-0000-000000000001', '5a510000-0000-0000-0000-000000000001', 'DeTroyd Smart', 'active'), ('5ab10000-0000-0000-0000-000000000002', '5a510000-0000-0000-0000-000000000001', 'DTR SYSTEM', 'active');
insert into project_members (project_id, member_id) values ('5ab10000-0000-0000-0000-000000000001', pg_temp.u('a2'));
insert into project_tasks (id, project_id, title, assignee_id, status) values ('5ac10000-0000-0000-0000-000000000001', '5ab10000-0000-0000-0000-000000000001', 'Монтаж ролика', pg_temp.u('a2'), 'wait'), ('5ac10000-0000-0000-0000-000000000002', '5ab10000-0000-0000-0000-000000000002', 'Тайная смета', pg_temp.u('a1'), 'wait');
-- правила чтения задач проекта — как в боевой базе (на временной RLS задач включает каждая проба сама)
alter table public.project_tasks enable row level security;
drop policy if exists tasks_read on public.project_tasks;
create policy tasks_read on public.project_tasks for select using (exists (select 1 from projects p where p.id = project_tasks.project_id and p.agency_id = (select my_agency())
  and ((select can_view('projects')) or (select can_view('deadlines')) or (select can_view('finance')))));
create or replace function pg_temp.as_(x text) returns void language sql as $$ select set_config('request.jwt.claim.sub', ('00000000-0000-0000-0000-0000005a00' || x), false), set_config('role', 'authenticated', false) $$;
create or replace function pg_temp.say(t text, b text, p jsonb default null, r uuid default null, k text default 'msg') returns public.staff_messages language plpgsql as $$ declare m public.staff_messages; begin
  insert into public.staff_messages (to_id, body, place, reply_to, kind) values (('00000000-0000-0000-0000-0000005a00' || t)::uuid, b, p, r, k) returning * into m; return m; end $$;
create or replace function pg_temp.err(q text) returns text language plpgsql as $$ begin execute q; return 'прошло'; exception when others then return sqlerrm; end $$;
do $$ begin execute format('grant usage on schema %I to authenticated', (select nspname from pg_namespace where oid = pg_my_temp_schema())); end $$;

do $$ declare m public.staff_messages; m2 public.staff_messages; n int; e text; t1 jsonb := '{"k":"task","id":"5ac10000-0000-0000-0000-000000000001","t":"подделка","s":"подделка"}'; t2 jsonb := '{"k":"task","id":"5ac10000-0000-0000-0000-000000000002"}'; begin
  perform pg_temp.as_('a0');
  m := pg_temp.say('a2', '  Сократи начало  ', t1, null, 'note');
  perform t_sm('автор, агентство и состояние — из базы; пробелы по краям сняты', m.from_id = '00000000-0000-0000-0000-0000005a00a0' and m.agency_id = '5a510000-0000-0000-0000-000000000001' and m.tg_state = 'new' and m.via = 'web' and m.body = 'Сократи начало', to_jsonb(m)::text);
  perform t_sm('название карточки — настоящее, присланное не печатаем', m.place->>'t' = 'Монтаж ролика' and m.place->>'s' = 'DeTroyd Smart' and m.place->>'p' = '5ab10000-0000-0000-0000-000000000001', m.place::text);
  m2 := pg_temp.say('a2', 'Посмотри', t2);
  perform t_sm('карточка закрыта адресату — текст ушёл, карточки нет ни словом', m2.place is null and m2.place_closed and m2.body = 'Посмотри', to_jsonb(m2)::text);
  perform t_sm('о закрытых предупреждаем до отправки', public.dm_closed(t2, array['00000000-0000-0000-0000-0000005a00a1', '00000000-0000-0000-0000-0000005a00a2', '00000000-0000-0000-0000-0000005a00a3']::uuid[]) = array['00000000-0000-0000-0000-0000005a00a2', '00000000-0000-0000-0000-0000005a00a3']::uuid[]);
  perform t_sm('после чужой проверки я — снова я', auth.uid() = '00000000-0000-0000-0000-0000005a00a0');
  perform t_sm('карточки нет — сообщение без неё', (select (x.v).place is null and not (x.v).place_closed from (select pg_temp.say('a1', 'Привет', '{"k":"task","id":"5ac10000-0000-0000-0000-00000000dead"}') v) x));
  foreach e in array array['a4', 'a5', 'b0'] loop perform t_sm('нельзя написать: ' || e, pg_temp.err(format('select pg_temp.say(%L, %L)', e, 'x')) like '%dm_not_mate%'); end loop;
  perform t_sm('себе — нельзя', pg_temp.err('select pg_temp.say(''a0'', ''x'')') <> 'прошло');
  perform t_sm('пустое и огромное — нельзя', pg_temp.err('select pg_temp.say(''a1'', ''   '')') <> 'прошло' and pg_temp.err('select pg_temp.say(''a1'', repeat(''я'', 2001))') <> 'прошло');
  perform t_sm('чужое имя в авторах не поставить', pg_temp.err('insert into public.staff_messages (to_id, body, from_id) values (''00000000-0000-0000-0000-0000005a00a1'', ''x'', ''00000000-0000-0000-0000-0000005a00a1'')') like '%permission denied%');
  perform t_sm('править и стирать переписку нельзя', pg_temp.err('update public.staff_messages set body = ''x''') like '%permission denied%' and pg_temp.err('delete from public.staff_messages') like '%permission denied%');

  perform pg_temp.as_('a2'); select count(*) into n from public.staff_messages; perform t_sm('адресат видит свои два', n = 2, n::text);
  perform t_sm('«Принял» и «прочитал» — только адресат, один раз', public.dm_ack(m.id) and not public.dm_ack(m.id) and public.dm_read('00000000-0000-0000-0000-0000005a00a0') = 1 and public.dm_read('00000000-0000-0000-0000-0000005a00a0') = 0);
  perform t_sm('отметки видны обоим: принял и прочитал', (select ack_at is not null and read_at is not null from public.staff_messages where id = m.id));
  m2 := pg_temp.say('a0', 'Сделаю к пяти', null, m.id); perform t_sm('стажёр отвечает владельцу, ответ привязан к сообщению', m2.reply_to = m.id and m2.to_id = m.from_id);
  perform t_sm('стажёр не прикрепит карточку, которую сам не видит', (select (x.v).place is null from (select pg_temp.say('a1', 'Что там?', t2) v) x));
  perform t_sm('и не выведает, кому она открыта', not public.dm_sees('00000000-0000-0000-0000-0000005a00a1', t2));
  perform t_sm('владелец, который написал, есть в списке собеседников', exists (select 1 from public.dm_people() where owner));

  perform pg_temp.as_('a1'); select count(*) into n from public.staff_messages where from_id <> auth.uid() and to_id <> auth.uid(); perform t_sm('чужой переписки коллега не видит', n = 0, n::text);
  perform t_sm('«Принял» за другого — нет', not public.dm_ack(m2.id)); perform t_sm('ответ в чужую ветку не привязывается', (select (x.v).reply_to is null from (select pg_temp.say('a3', 'Привет', null, m.id) v) x));
  perform pg_temp.as_('a3'); perform t_sm('без права на команду и финансы владельца в списке нет, пока он не написал', not exists (select 1 from public.dm_people() where owner) and exists (select 1 from public.dm_people() where full_name = 'Мираншах'));
  perform pg_temp.as_('b0'); select count(*) into n from public.staff_messages; perform t_sm('чужое агентство не видит ничего и никого', n = 0 and not exists (select 1 from public.dm_people()), n::text);
  perform pg_temp.as_('a5'); select count(*) into n from public.staff_messages; perform t_sm('клиент не видит, не пишет, людей не получает', n = 0 and pg_temp.err('select pg_temp.say(''a1'', ''x'')') like '%dm_no_access%' and not exists (select 1 from public.dm_people()));
  perform pg_temp.as_('a4'); select count(*) into n from public.staff_messages; perform t_sm('уволенный — тоже', n = 0 and pg_temp.err('select pg_temp.say(''a1'', ''x'')') like '%dm_no_access%');
  perform pg_temp.as_('a3'); for n in 1..60 loop perform pg_temp.say('a1', 'раз ' || n); end loop; perform t_sm('шестьдесят сообщений за десять минут — предел', pg_temp.err('select pg_temp.say(''a1'', ''ещё'')') like '%dm_too_many%');
end $$;
reset role; select set_config('request.jwt.claim.sub', '', false);
insert into staff_messages (agency_id, from_id, to_id, body, via, src) values ('5a510000-0000-0000-0000-000000000001', pg_temp.u('a1'), pg_temp.u('a0'), 'Из Telegram', 'tg', '795501:7') on conflict (src) do nothing;
insert into staff_messages (agency_id, from_id, to_id, body, via, src) values ('5a510000-0000-0000-0000-000000000001', pg_temp.u('a1'), pg_temp.u('a0'), 'Из Telegram', 'tg', '795501:7') on conflict (src) do nothing;
select t_sm('повтор вебхука второго ответа не создаёт', (select count(*) = 1 from staff_messages where src = '795501:7'));
do $$ declare x uuid := '5acf0000-0000-0000-0000-000000000001'; begin
  perform pg_temp.as_('a1'); insert into public.staff_messages (id, to_id, body) values (x, pg_temp.u('a2'), 'Один раз');
  perform t_sm('повтор с тем же номером второго сообщения не создаёт', pg_temp.err('insert into public.staff_messages (id, to_id, body) values (''5acf0000-0000-0000-0000-000000000001'', ''00000000-0000-0000-0000-0000005a00a2'', ''Один раз'')') like '%duplicate key%' and (select count(*) = 1 from public.staff_messages where id = x));
end $$;
-- отчёт из вкладки «Отчёты» (project_tables, миграция 20261229233000): название — из базы, закрытому адресату ни слова
reset role; select set_config('request.jwt.claim.sub', '', false);
update projects set client_id = pg_temp.u('a5') where id = '5ab10000-0000-0000-0000-000000000001';
insert into project_tables (id, project_id, title, data) values ('5ad10000-0000-0000-0000-000000000001', '5ab10000-0000-0000-0000-000000000001', 'Кампании, ноябрь', '[]'), ('5ad10000-0000-0000-0000-000000000002', '5ab10000-0000-0000-0000-000000000002', 'Закрытый отчёт', '[]');
do $$ declare m public.staff_messages; r1 jsonb := '{"k":"report","id":"5ad10000-0000-0000-0000-000000000001","t":"подделка"}'; r2 jsonb := '{"k":"report","id":"5ad10000-0000-0000-0000-000000000002"}'; begin
  perform pg_temp.as_('a0');
  m := pg_temp.say('a2', 'Посмотри расход', r1); perform t_sm('отчёт-таблица: название и проект настоящие', m.place->>'t' = 'Кампании, ноябрь' and m.place->>'s' = 'DeTroyd Smart' and m.place->>'k' = 'report' and m.place->>'p' = '5ab10000-0000-0000-0000-000000000001' and not m.place_closed, to_jsonb(m)::text);
  m := pg_temp.say('a2', 'И этот', r2); perform t_sm('отчёт чужого для адресата проекта: ссылки нет ни словом', m.place is null and m.place_closed, to_jsonb(m)::text);
  m := pg_temp.say('a3', 'И тебе', r1); perform t_sm('без права на проекты отчёт-таблица закрыта', m.place is null and m.place_closed, to_jsonb(m)::text);
  perform pg_temp.as_('a2'); perform t_sm('сам не видит — ссылкой не поделится и названия не узнает', public.dm_place(r2) is null and not public.dm_sees('00000000-0000-0000-0000-0000005a00a1', r2));
  perform pg_temp.as_('b0'); perform t_sm('чужому агентству отчёт-таблица не видна', public.dm_place(r1) is null);
  perform pg_temp.as_('a5'); perform t_sm('клиенту этого проекта — тоже', public.dm_place(r1) is null and not public.dm_sees('00000000-0000-0000-0000-0000005a00a0', r1));
end $$;
-- ссылка на всё (миграция 20261230000000): каждое место открывает только своё право, названия — из базы или белого списка.
-- Мираншах (a1): проекты; Стажёр (a2): проекты, только P1; Режиссёр (a3): ничего. Выдаём a1 «KPI», «Команда», «Финансы».
reset role; select set_config('request.jwt.claim.sub', '', false);
update profiles set permissions = '{"projects":{"view":true,"edit":true,"scope":"all"},"kpi":{"view":true},"team":{"view":true},"finance":{"view":true}}' where id = pg_temp.u('a1');
insert into kpi_periods (id, agency_id, name, kind, start_date, end_date, status) values ('5ae10000-0000-0000-0000-000000000001', '5a510000-0000-0000-0000-000000000001', 'Декабрь', 'custom', '2026-12-01', '2026-12-31', 'active');
insert into kpi_targets (id, agency_id, period_id, scope_kind, scope_id, metric_key, target) values ('5ae20000-0000-0000-0000-000000000001', '5a510000-0000-0000-0000-000000000001', '5ae10000-0000-0000-0000-000000000001', 'project', '5ab10000-0000-0000-0000-000000000001', 'smm_reach', 100);
insert into fin_plans (id, agency_id, flow, title, amount, every, day_of_month) values ('5ae30000-0000-0000-0000-000000000001', '5a510000-0000-0000-0000-000000000001', 'out', 'Аренда', 100, 'month', 5);
do $$ declare g jsonb := '{"k":"goal","id":"5ae20000-0000-0000-0000-000000000001","n":"Охват"}'; f jsonb := '{"k":"plan","id":"5ae30000-0000-0000-0000-000000000001","t":"подделка"}'; pe jsonb := '{"k":"person","id":"00000000-0000-0000-0000-0000005a00a2","v":"stats"}';
  tb jsonb := '{"k":"tab","p":"5ab10000-0000-0000-0000-000000000001","x":"stages"}'; t2 jsonb := '{"k":"tab","p":"5ab10000-0000-0000-0000-000000000002","x":"stages"}'; ev jsonb := '{"k":"event","p":"5ab10000-0000-0000-0000-000000000001","x":"20261229100405123456"}'; r jsonb; begin
  perform pg_temp.as_('a1');
  r := public.dm_place(g); perform t_sm('цель KPI: подпись и проект', r->>'t' = 'Охват' and r->>'s' = 'DeTroyd Smart' and r->>'p' = '5ab10000-0000-0000-0000-000000000001', r::text);
  perform t_sm('план платежей: название из базы', public.dm_place(f)->>'t' = 'Аренда', public.dm_place(f)::text);
  r := public.dm_place(pe); perform t_sm('сотрудник и вкладка его карточки', r->>'t' = 'Стажёр' and r->>'v' = 'stats', r::text);
  perform t_sm('вкладка проекта и запись истории', public.dm_place(tb)->>'t' = 'Этапы' and public.dm_place(tb)->>'s' = 'DeTroyd Smart' and public.dm_place(ev)->>'x' = '20261229100405123456');
  perform t_sm('раздел кабинета — из белого списка', public.dm_place('{"k":"page","x":"finance","v":"pl"}') = '{"k":"page","t":"Финансы","v":"pl","x":"finance"}'::jsonb, public.dm_place('{"k":"page","x":"finance","v":"pl"}')::text);
  perform t_sm('выдуманные места — ничего', public.dm_place('{"k":"page","x":"secret"}') is null and public.dm_place('{"k":"tab","p":"5ab10000-0000-0000-0000-000000000001","x":"money"}') is null and public.dm_place('{"k":"event","p":"5ab10000-0000-0000-0000-000000000001","x":"1; drop"}') is null);
  perform t_sm('стажёру цель, финансы, команда и чужой проект закрыты', not public.dm_sees(pg_temp.u('a2'), g) and not public.dm_sees(pg_temp.u('a2'), f) and not public.dm_sees(pg_temp.u('a2'), pe) and not public.dm_sees(pg_temp.u('a2'), t2) and not public.dm_sees(pg_temp.u('a2'), '{"k":"page","x":"finance"}') and public.dm_sees(pg_temp.u('a2'), tb));
  perform pg_temp.as_('a3'); perform t_sm('Планёрка и «Расписание» открыты и тому, кому ничего не выдали: так же в кабинете', public.dm_place('{"k":"page","x":"planner"}')->>'t' = 'Планёрка' and public.dm_place('{"k":"page","x":"day"}') is not null and public.dm_place('{"k":"page","x":"schedule"}')->>'t' = 'Расписание'); perform t_sm('без прав — ни одного места', public.dm_place(g) is null and public.dm_place(f) is null and public.dm_place(pe) is null and public.dm_place(tb) is null and public.dm_place(ev) is null and public.dm_place('{"k":"page","x":"projects"}') is null);
  perform pg_temp.as_('b0'); perform t_sm('чужому агентству — тоже', public.dm_place(g) is null and public.dm_place(f) is null and public.dm_place(pe) is null and public.dm_place(tb) is null and public.dm_place(ev) is null);
  perform pg_temp.as_('a5'); perform t_sm('и клиенту', public.dm_place(g) is null and public.dm_place(f) is null and public.dm_place(pe) is null and public.dm_place(tb) is null and public.dm_place('{"k":"page","x":"projects"}') is null);
end $$;
reset role; select set_config('request.jwt.claim.sub', '', false);
update agencies set status = 'suspended' where id = '5a510000-0000-0000-0000-000000000001';
set role service_role;
select t_sm('из Telegram в замороженный кабинет не ответить', pg_temp.err($q$insert into public.staff_messages (agency_id, from_id, to_id, body, via, src) values ('5a510000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000005a00a1', '00000000-0000-0000-0000-0000005a00a0', 'x', 'tg', '795501:8')$q$) like '%agency_frozen%');
reset role;
do $$ begin perform pg_temp.as_('a1'); perform t_sm('замороженный кабинет не пишет', pg_temp.err('select pg_temp.say(''a2'', ''x'')') like '%agency_frozen%'); end $$;
reset role; select set_config('request.jwt.claim.sub', '', false);
alter table public.project_tasks disable row level security; drop policy tasks_read on public.project_tasks;
select (case when ok then '  ✓ ' else '  ✗ ' end) || name || case when ok then '' else coalesce('  → ' || got, '') end from _results order by n;
select count(*) filter (where ok) || ' ok · ' || count(*) filter (where not ok) || ' fail' from _results;
