-- Служебные функции (миграция 20261222190000_service_only_functions): кто может их вызвать.
-- На бумаге: три агентства — оплачено на 30 дней вперёд, просрочено на 2 дня, просрочено на 10 дней.
--   Аноним и владелец агентства с p_grace = -100000 получают отказ: заморожено 0 из 3.
--   Служба с p_grace = 3 замораживает ровно 1 (10 дней) и отдаёт ровно 1 строку для напоминания (2 дня).
--   Гайды в чужое агентство не дописать: 0 записей; новому агентству их по-прежнему ставит триггер: 1.
-- Файл назван test_tariffs_*, чтобы идти после test_presentations (_results — оттуда). Всё — в транзакции и откатывается.
begin;
create or replace function public.svf(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.svf(text, boolean, text) to authenticated, anon, service_role;
truncate public._results;

update agencies set paid_until = null;
insert into agencies (id, name, status, paid_until, tg_owner_chat) values
  ('a1000000-0000-0000-0000-0000000005f1', 'DeTroyd Smart', 'active', current_date + 30, 501),
  ('a1000000-0000-0000-0000-0000000005f2', 'DeTroyd System', 'active', (now() at time zone 'Asia/Tashkent')::date - 1, 502),
  ('a1000000-0000-0000-0000-0000000005f3', 'DTR SYSTEM', 'active', current_date - 10, 503);
insert into profiles (id, agency_id, role, permissions, full_name) values
  ('00000000-0000-0000-0000-0000000005f1', 'a1000000-0000-0000-0000-0000000005f1', 'agency_owner', '{}', 'Мираншах');

create or replace function pg_temp.err(q text) returns text language plpgsql as $$ begin execute q; return ''; exception when others then return sqlerrm; end $$;
create or replace function pg_temp.frozen() returns int language sql security definer as $$
  select count(*)::int from public.agencies where id::text like 'a1000000-0000-0000-0000-0000000005f%' and status = 'suspended' $$;
create or replace function pg_temp.guides(a uuid) returns int language sql security definer as $$
  select count(*)::int from public.tools where agency_id = a and url = '/guides/start.html' $$;

-- аноним: только публичный ключ сайта
set role anon;
select svf('аноним не запускает заморозку агентств',
  pg_temp.err('select * from public.subscription_sweep(-100000)') like 'permission denied for function%');
select svf('аноним не дописывает гайды в чужое агентство',
  pg_temp.err($q$select public.seed_academy_guides('a1000000-0000-0000-0000-0000000005f2')$q$) like 'permission denied for function%');
reset role;

-- владелец агентства: вошёл в кабинет
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000005f1', false),
  set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000005f1","role":"authenticated"}', false);
set role authenticated;
select svf('владелец агентства не запускает заморозку',
  pg_temp.err('select * from public.subscription_sweep(-100000)') like 'permission denied for function%');
select svf('владелец агентства не дописывает гайды в чужое агентство',
  pg_temp.err($q$select public.seed_academy_guides('a1000000-0000-0000-0000-0000000005f2')$q$) like 'permission denied for function%');
reset role;
select set_config('request.jwt.claims', '', false), set_config('request.jwt.claim.sub', '', false);
select svf('после отказов не заморожено ни одно агентство', pg_temp.frozen() = 0, pg_temp.frozen()::text);
select svf('и гайдов в чужом агентстве нет', pg_temp.guides('a1000000-0000-0000-0000-0000000005f2') = 0);

-- служба: ежедневная проверка подписок
set role service_role;
select svf('служба получает одну строку для напоминания: вчера закончилась',
  (select count(*) = 1 and min(chat_id) = 502 and min(threshold) = 'G1' from public.subscription_sweep(3)));
reset role;
-- владелец, 02.01.2027: после конца срока — только просмотр; замораживает лишь администратор
select svf('просрочка 10 дней никого не замораживает', pg_temp.frozen() = 0, pg_temp.frozen()::text);

-- новое агентство заводит служба (provision-agency), гайды ставит триггер (как в боевой базе: SECURITY DEFINER)
create function public.svf_seed() returns trigger language plpgsql security definer set search_path to 'public' as $$
begin perform public.seed_academy_guides(new.id); return new; end $$;
create trigger svf_seed after insert on agencies for each row execute function public.svf_seed();
set role service_role;
insert into agencies (id, name, status) values ('a1000000-0000-0000-0000-0000000005f4', 'DeTroyd Smart', 'active');
reset role;
select svf('новое агентство по-прежнему получает гайды', pg_temp.guides('a1000000-0000-0000-0000-0000000005f4') = 1);

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
rollback;
