-- Котёнок кабинета (миграция 20261223100000_kitten): кому положен, за что рыбки, покупки, задания.
-- На бумаге. Знакомство Нур-Ислама (u1) — 10 дней назад, у него 10 рыбок. Закрыто им:
--   3 дня назад: a — в срок; b — без срока; c — позже срока; f — через 4 минуты после создания; пять d1…d5 в срок
--     → a и d1…d4 платные (5 — предел дня), d5 — предел, b, c, f — 0: 5 рыбок, 5 опыта;
--   2 дня назад: этап на троих (u1, u2, u3) в срок → 3 / 3 = 1; задача e — на двоих (u1, u2), в срок → 1 каждому;
--   сегодня: g (в срок) и h (без срока) — рыбки завтра: ждёт 1;
--   r — закрыта 3 дня назад, но вернули в работу: не платим.
--   Итого 10 + 5 + 1 + 1 = 17 рыбок, 7 опыта, уровень 1; повторный вход — всё ещё 17.
--   Дней с закрытой задачей 2. Мираншах (u2), знакомство тогда же: 10 + 1 (этап) + 1 (e) = 12.
-- Время в самой задаче подделано (created_at и completed_at присылает человек) — считаем по журналу.
-- Покупки: молоко 30 при 17 рыбках — отказ; клубок уже есть; корона — с 6-го уровня.
-- Набор «Кочевник» (юрта 100 + молоко 30 + верблюжонок 80 + тюбетейка 90 = 300) дарит песочный окрас.
-- Файл назван test_task_*, чтобы идти после test_presentations (_results — оттуда). Всё — в транзакции и откатывается.
begin;
create or replace function public.tk(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.tk(text, boolean, text) to authenticated, anon;
truncate public._results;

insert into agencies (id, name, status) values ('a1000000-0000-0000-0000-00000000c001', 'DeTroyd Smart', 'active'), ('a1000000-0000-0000-0000-00000000c002', 'DTR SYSTEM', 'active');
insert into profiles (id, agency_id, role, permissions, full_name, archived_at) values
  ('00000000-0000-0000-0000-00000000c0a1', 'a1000000-0000-0000-0000-00000000c001', 'agency_owner', '{}', 'Нур-Ислам', null),
  ('00000000-0000-0000-0000-00000000c0a2', 'a1000000-0000-0000-0000-00000000c001', 'member', '{}', 'Мираншах', null),
  ('00000000-0000-0000-0000-00000000c0a3', 'a1000000-0000-0000-0000-00000000c001', 'member', '{}', 'Стажёр', null),
  ('00000000-0000-0000-0000-00000000c0a4', 'a1000000-0000-0000-0000-00000000c001', 'client', '{}', 'Шеф', null),
  ('00000000-0000-0000-0000-00000000c0a5', 'a1000000-0000-0000-0000-00000000c001', 'member', '{}', 'Ассистент', now()),
  ('00000000-0000-0000-0000-00000000c0a6', null, 'superadmin', '{}', 'Режиссёр', null);
insert into projects (id, agency_id, name, status) values ('c1000000-0000-0000-0000-00000000c001', 'a1000000-0000-0000-0000-00000000c001', 'DeTroyd Smart', 'active');

create or replace function pg_temp.as_(uid text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', uid, false), set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, false) $$;
create or replace function pg_temp.err(q text) returns text language plpgsql as $$ begin execute q; return ''; exception when others then return sqlerrm; end $$;
create or replace function pg_temp.d(n int) returns date language sql as $$ select (now() at time zone 'Asia/Tashkent')::date + n $$;
create or replace function pg_temp.at_(n int, h text) returns timestamptz language sql as $$ select (pg_temp.d(n) + h::time) at time zone 'Asia/Tashkent' $$;
-- задача и её журнал: завели born, закрыли done; в самой задаче время нарочно неверное
create or replace function pg_temp.mk(t text, who text[], due date, born timestamptz, done timestamptz, st text default 'done') returns uuid language plpgsql as $$
declare i uuid := gen_random_uuid(); begin
  insert into project_tasks (id, project_id, agency_id, title, status, assignee_id, assignees, due_date, created_at, completed_at)
    values (i, 'c1000000-0000-0000-0000-00000000c001', 'a1000000-0000-0000-0000-00000000c001', t, st, who[1]::uuid, to_jsonb(who), due, now() - interval '90 days', case when st = 'done' then now() - interval '1 minute' end);
  delete from task_history where task_id = i;
  insert into task_history (task_id, project_id, task_title, old_status, new_status, created_at) values
    (i, 'c1000000-0000-0000-0000-00000000c001', t, null, 'wait', born), (i, 'c1000000-0000-0000-0000-00000000c001', t, 'wait', 'done', done);
  return i; end $$;

-- знакомство — 10 дней назад
set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-00000000c0a1');
select tk('знакомство: 10 рыбок, уровень 1, войлочная пещерка', (select r->>'fish' = '10' and r->>'level' = '1' and r->'look'->>'house' = 'felt' from kitten_home() r));
select pg_temp.as_('00000000-0000-0000-0000-00000000c0a2');
select tk('у Мираншаха свой котёнок', (select r->>'fish' = '10' from kitten_home() r));
select pg_temp.as_('00000000-0000-0000-0000-00000000c0a4');
select tk('клиенту котёнок не положен', kitten_home() is null and kitten_act('feed') is null and kitten_buy('milk') is null and kitten_claim('gift') is null);
select pg_temp.as_('00000000-0000-0000-0000-00000000c0a5');
select tk('уволенному — тоже', kitten_home() is null);
select pg_temp.as_('00000000-0000-0000-0000-00000000c0a6');
select tk('владельцу платформы — тоже', kitten_home() is null);
reset role;
select tk('котят заведено два — по одному на сотрудника, который вошёл', (select count(*) = 2 from kitten_pets where agency_id = 'a1000000-0000-0000-0000-00000000c001'));
update kitten_pets set since = now() - interval '10 days' where user_id in ('00000000-0000-0000-0000-00000000c0a1', '00000000-0000-0000-0000-00000000c0a2');

\set u1 '00000000-0000-0000-0000-00000000c0a1'
\set u2 '00000000-0000-0000-0000-00000000c0a2'
\set u3 '00000000-0000-0000-0000-00000000c0a3'
select pg_temp.mk('a', array[:'u1'], pg_temp.d(-3), pg_temp.at_(-5, '10:00'), pg_temp.at_(-3, '09:00')),
  pg_temp.mk('b', array[:'u1'], null, pg_temp.at_(-5, '10:00'), pg_temp.at_(-3, '09:10')),
  pg_temp.mk('c', array[:'u1'], pg_temp.d(-4), pg_temp.at_(-5, '10:00'), pg_temp.at_(-3, '09:20')),
  pg_temp.mk('f', array[:'u1'], pg_temp.d(-3), pg_temp.at_(-3, '09:25'), pg_temp.at_(-3, '09:29'));
select pg_temp.mk('d' || n, array[:'u1'], pg_temp.d(5), pg_temp.at_(-5, '10:00'), pg_temp.at_(-3, '1' || n || ':00')) from generate_series(1, 5) n;
select pg_temp.mk('e', array[:'u1', :'u2'], pg_temp.d(-2), pg_temp.at_(-5, '10:00'), pg_temp.at_(-2, '23:30'));
select pg_temp.mk('old', array[:'u1'], pg_temp.d(5), pg_temp.at_(-30, '10:00'), pg_temp.at_(-20, '10:00'));
select pg_temp.mk('g', array[:'u1'], pg_temp.d(0), pg_temp.at_(-5, '10:00'), now()), pg_temp.mk('h', array[:'u1'], null, pg_temp.at_(-5, '10:00'), now());
create temp table back as select pg_temp.mk('r', array[:'u1'], pg_temp.d(5), pg_temp.at_(-5, '10:00'), pg_temp.at_(-3, '08:00'), 'active') id;
insert into project_stages (id, project_id, name, status, due_date, assignee_id, assignees) values
  ('c2000000-0000-0000-0000-00000000c001', 'c1000000-0000-0000-0000-00000000c001', 'Съёмка', 'done', pg_temp.d(-2), :'u1', to_jsonb(array[:'u1', :'u2', :'u3']));
delete from stage_history where stage_id = 'c2000000-0000-0000-0000-00000000c001';
insert into stage_history (stage_id, project_id, stage_name, new_status, created_at) values
  ('c2000000-0000-0000-0000-00000000c001', 'c1000000-0000-0000-0000-00000000c001', 'Съёмка', 'wait', pg_temp.at_(-6, '10:00')),
  ('c2000000-0000-0000-0000-00000000c001', 'c1000000-0000-0000-0000-00000000c001', 'Съёмка', 'done', pg_temp.at_(-2, '12:00'));

set role authenticated;
select pg_temp.as_(:'u1');
create temp table s1 as select kitten_home() r;
select tk('пришло 7: пять задач (предел дня), задача на двоих и треть этапа', (select r->>'got' = '7' from s1), (select r->>'got' from s1));
select tk('стало 17 рыбок и 7 опыта', (select r->>'fish' = '17' and r->>'xp' = '7' from s1), (select r::text from s1));
select tk('сегодня закрыто 2, завтра придёт 1 (вторая без срока)', (select r->'today'->>'closed' = '2' and r->'today'->>'wait' = '1' from s1), (select r->>'today' from s1));
select tk('дней с закрытой задачей — 2 из 5, забирать рано', (select r->'week'->>'n' = '2' and r->'week'->>'ready' = 'false' from s1), (select r->>'week' from s1));
select tk('повторный вход рыбок не добавляет', (select r->>'fish' = '17' and r->>'got' = '0' from kitten_home() r));
select tk('почему ноль: без срока, позже срока, быстрее 5 минут, предел дня',
  (select string_agg(why, ',' order by why) = 'fast,late,limit,no_due' from kitten_awards where kind = 'task' and fish = 0),
  (select string_agg(why, ',' order by why) from kitten_awards where kind = 'task' and fish = 0));
select pg_temp.as_(:'u2');
select tk('Мираншаху — 12: своя рыбка за задачу на двоих и за этап', (select r->>'fish' = '12' from kitten_home() r));
select tk('чужих начислений и котят не видно', (select count(*) = 0 from kitten_awards where user_id <> :'u2') and (select count(*) = 1 from kitten_pets));

-- вернули и закрыли снова — второй рыбки нет; возвращённую закрыли — платим один раз
reset role;
insert into task_history (task_id, task_title, old_status, new_status, created_at) select id, 'a', 'active', 'done', pg_temp.at_(-1, '10:00') from project_tasks where title = 'a' and assignee_id = :'u1';
update project_tasks set status = 'done' where id = (select id from back);
update task_history set created_at = pg_temp.at_(-1, '11:00') where task_id = (select id from back) and new_status = 'done' and created_at > now() - interval '1 hour';
set role authenticated;
select pg_temp.as_(:'u1');
select tk('закрыли заново: +1 только за ту, за которую ещё не платили', (select r->>'fish' = '18' from kitten_home() r), (select fish::text from kitten_pets));

-- напрямую не записать
select tk('рыбки себе не дописать', pg_temp.err('update public.kitten_pets set fish = 999') like 'permission denied%');
select tk('награду и покупку не вписать', pg_temp.err($q$insert into public.kitten_awards (user_id, kind, ref, day, fish) values (auth.uid(), 'task', 'x', current_date, 9)$q$) like 'permission denied%'
  and pg_temp.err($q$insert into public.kitten_items (user_id, item) values (auth.uid(), 'crown')$q$) like 'permission denied%'
  and pg_temp.err('delete from public.kitten_awards') like 'permission denied%');
select tk('внутренние функции закрыты', pg_temp.err(format('select public._kitten_settle(%L)', :'u2')) like 'permission denied%' and pg_temp.err(format('select public._kitten_state(%L)', :'u2')) like 'permission denied%');

-- покупки
select tk('молоко за 30 при 18 рыбках не купить', pg_temp.err($q$select public.kitten_buy('milk')$q$) = 'kitten_poor');
select tk('корона — с 6-го уровня', pg_temp.err($q$select public.kitten_buy('crown')$q$) = 'kitten_level');
select tk('золотой окрас не продаётся, неизвестного товара нет', pg_temp.err($q$select public.kitten_buy('gold')$q$) = 'kitten_wrong' and pg_temp.err($q$select public.kitten_buy('zzz')$q$) = 'kitten_wrong');
select tk('чужое не надеть', pg_temp.err($q$select public.kitten_use('bow')$q$) = 'kitten_wrong');
reset role; update kitten_pets set fish = 310, xp = 12 where user_id = :'u1'; set role authenticated;
select tk('юрта за 100: осталось 210, домик сменился', (select r->>'fish' = '210' and r->'look'->>'house' = 'yurt' from kitten_buy('yurt') r));
select tk('второй раз за неё не платят', (select r->>'fish' = '210' from kitten_buy('yurt') r));
select tk('верблюжонок — со 2-го уровня (12 опыта): осталось 130', (select r->>'fish' = '130' from kitten_buy('camel') r));
select tk('молоко: осталось 100, окраса ещё нет', (select r->>'fish' = '100' and not r->'items' ? 'sand' from kitten_buy('milk') r));
select tk('тюбетейка: осталось 10, набор «Кочевник» собран — песочный окрас подарен и надет',
  (select r->>'fish' = '10' and r->'items' ? 'sand' and r->'look'->>'coat' = 'sand' from kitten_buy('doppi') r));
select tk('вернуть прежний домик можно бесплатно', (select r->'look'->>'house' = 'felt' and r->>'fish' = '10' from kitten_use('felt') r));

-- задания дня
select tk('подарок рано: задания не сделаны', pg_temp.err($q$select public.kitten_claim('gift')$q$) = 'kitten_not_yet');
select kitten_act('feed'), kitten_act('play'), kitten_act('news', 'e1'), kitten_act('news', 'e1'), kitten_act('news', 'e2');
select tk('одна новость дважды — одна: разобрано 2 из 3', (select r->'today'->>'news' = '2' and r->'today'->>'done' = 'false' from kitten_act('feed') r));
select tk('третья — задания сделаны', (select r->'today'->>'done' = 'true' from kitten_act('news', 'e3') r));
select tk('подарок — 1 рыбка, второй раз за день не даётся', (select r->>'fish' = '11' and r->'today'->>'gift' = 'true' from kitten_claim('gift') r) and (select r->>'fish' = '11' from kitten_claim('gift') r));
select tk('пять дней ещё не набраны', pg_temp.err($q$select public.kitten_claim('week')$q$) = 'kitten_not_yet');
reset role;
insert into kitten_awards (user_id, kind, ref, day) select :'u1', 'task', 'x' || n, pg_temp.d(-20 - n * 3) from generate_series(1, 3) n;   -- дни не подряд
set role authenticated;
select tk('шесть дней с задачей, хоть и не подряд: 5 рыбок, новый счёт с 1', (select r->>'fish' = '16' and r->'week'->>'n' = '1' and r->'week'->>'ready' = 'false' from kitten_claim('week') r),
  (select r::text from kitten_home() r));
select tk('частота: сохраняется, чужое слово — отказ', (select r->>'freq' = 'low' from kitten_freq('low') r) and pg_temp.err($q$select public.kitten_freq('x')$q$) = 'kitten_wrong');
select tk('цель агентства: 3 действующих сотрудника × 8 = 24', (select r->'goal'->>'target' = '24' from kitten_home() r), (select r->>'goal' from kitten_home() r));

-- короткая работа (20261223110000): ровно 5 минут — рыбка, 4:59 — нет; и вчерашняя, и сегодняшняя.
-- Стажёр (u3), знакомство 10 дней назад: 10 + 1 (треть этапа) + 1 (k, 5:00) = 12; m (4:59) — 0. Сегодня n (5:00) засчитана, o (4:59) — нет.
select pg_temp.as_(:'u3');
select tk('у Стажёра свой котёнок', (select r->>'fish' = '10' from kitten_home() r));
reset role;
update kitten_pets set since = now() - interval '10 days' where user_id = :'u3';
select pg_temp.mk('k', array[:'u3'], pg_temp.d(-4), pg_temp.at_(-4, '10:00:00'), pg_temp.at_(-4, '10:05:00')), pg_temp.mk('m', array[:'u3'], pg_temp.d(-4), pg_temp.at_(-4, '11:00:00'), pg_temp.at_(-4, '11:04:59')),
  pg_temp.mk('n', array[:'u3'], pg_temp.d(0), now() - interval '5 minutes', now()), pg_temp.mk('o', array[:'u3'], pg_temp.d(0), now() - interval '4 minutes 59 seconds', now());
set role authenticated;
select pg_temp.as_(:'u3');
create temp table s3 as select kitten_home() r;
select tk('задача ровно на 5 минут — рыбка, на 4:59 — нет: стало 12', (select r->>'fish' = '12' from s3) and (select why = 'fast' and fish = 0 from kitten_awards where kind = 'task' and fish = 0), (select r::text from s3));
select tk('сегодня: пятиминутная засчитана и ждёт рыбку, быстрая — нет', (select r->'today'->>'closed' = '1' and r->'today'->>'wait' = '1' from s3), (select r->>'today' from s3));

-- замороженное агентство и аноним
select pg_temp.as_('00000000-0000-0000-0000-00000000c0a6');   -- замораживает владелец платформы
reset role; update agencies set status = 'suspended' where id = 'a1000000-0000-0000-0000-00000000c001'; set role authenticated;
select pg_temp.as_(:'u1');
select tk('замороженному агентству котёнок не отвечает', kitten_home() is null and kitten_buy('milk') is null);
reset role;
select set_config('request.jwt.claims', '', false), set_config('request.jwt.claim.sub', '', false);
set role anon;
select tk('аноним функций не вызовет и таблиц не прочтёт', pg_temp.err('select public.kitten_home()') like 'permission denied%' and pg_temp.err($q$select public.kitten_buy('milk')$q$) like 'permission denied%'
  and pg_temp.err('select * from public.kitten_pets') like 'permission denied%');
reset role;

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
rollback;
