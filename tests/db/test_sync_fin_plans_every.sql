-- Регулярные платежи раз в квартал и раз в год, последний платёж (миграция 20261213070000_fin_plans_every).
--
-- Агентство B9: владелец, «Правит финансы», «Смотрит финансы»; у BA — свой владелец.
-- Владелец: квартальный с 31.01.2027 (31-го) до 31.12.2027 — записывается; годовой с 15.03.2026 (15-го) —
--   записывается; месячный 5-го до 05.06.2027 — записывается; разовый — как раньше.
--   Нарушение: «раз в неделю»; квартал без первого платежа; месячный без числа месяца; разовый без даты; квартал 10-го при первом платеже 31-го;
--   последний платёж раньше первого; переправить годовой так, чтобы конец был раньше начала.
-- «Правит финансы»: годовой — записывается; переводит квартальный в месячный — можно.
-- «Смотрит финансы»: квартальный не записывает (отказ или 0 строк).
-- Владелец BA квартальный B9 не видит и не правит (0 строк). Клиент B9 и аноним — тоже: ни чтения, ни записи.
create or replace function public.t_fe(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t_fe(text, boolean, text) to authenticated, anon;
create or replace function public.t_violates(q text) returns boolean language plpgsql as $$
begin execute q; return false; exception when check_violation then return true; when others then return false; end $$;
grant execute on function public.t_violates(text) to authenticated, anon;
create or replace function public.t_rows(q text) returns integer language plpgsql as $$
declare n integer; begin execute q; get diagnostics n = row_count; return n; end $$;
grant execute on function public.t_rows(text) to authenticated, anon;
create or replace function public.t_cannot(q text) returns boolean language plpgsql as $$
declare n integer; begin execute q; get diagnostics n = row_count; return n = 0;
exception when insufficient_privilege then return true; when others then return false; end $$;
grant execute on function public.t_cannot(text) to authenticated, anon;
truncate public._results;

insert into agencies values ('b9000000-0000-0000-0000-0000000000a1', 'B9'), ('ba000000-0000-0000-0000-0000000000a2', 'BA');
insert into profiles (id, agency_id, role, full_name, permissions, is_director) values
  ('00000000-0000-0000-0000-0000000b90a1', 'b9000000-0000-0000-0000-0000000000a1', 'agency_owner', 'Владелец', '{}', false),
  ('00000000-0000-0000-0000-0000000b90a2', 'b9000000-0000-0000-0000-0000000000a1', 'member', 'Смотрит финансы', '{"finance":{"view":true}}', false),
  ('00000000-0000-0000-0000-0000000b90a3', 'b9000000-0000-0000-0000-0000000000a1', 'member', 'Правит финансы', '{"finance":{"view":true,"edit":true}}', false),
  ('00000000-0000-0000-0000-0000000ba0a1', 'ba000000-0000-0000-0000-0000000000a2', 'agency_owner', 'Чужой владелец', '{}', false),
  ('00000000-0000-0000-0000-0000000b90c1', 'b9000000-0000-0000-0000-0000000000a1', 'client', 'Клиент', '{}', false);

create or replace function pg_temp.as_user(p uuid) returns void language sql as $$
  select set_config('request.jwt.claim.sub', p::text, false) $$;
create or replace function pg_temp.ins(title text, every text, day int, st text, en text, due text default null) returns text language sql as $$
  select format($f$insert into public.fin_plans (agency_id, flow, title, amount, every, day_of_month, starts_on, ends_on, due_date)
    values ('b9000000-0000-0000-0000-0000000000a1', 'out', %L, 1000, %L, %s, %s, %s, %s)$f$,
    title, every, coalesce(day::text, 'null'), coalesce(quote_literal(st), 'null'), coalesce(quote_literal(en), 'null'),
    coalesce(quote_literal(due), 'null')) $$;

set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000b90a1');
select t_fe('владелец: раз в квартал с 31.01.2027 до 31.12.2027, раз в год с 15.03.2026, каждый месяц 5-го до 05.06.2027, разово — записываются',
  t_rows(pg_temp.ins('Налог за квартал', 'quarter', 31, '2027-01-31', '2027-12-31')) = 1
  and t_rows(pg_temp.ins('Домен', 'year', 15, '2026-03-15', null)) = 1
  and t_rows(pg_temp.ins('Аренда', 'month', 5, null, '2027-06-05')) = 1
  and t_rows(pg_temp.ins('Разово', 'once', null, null, null, '2027-02-01')) = 1);
select t_fe('«раз в неделю» — нарушение', t_violates(pg_temp.ins('x', 'week', 5, null, null)));
select t_fe('квартал без даты первого платежа — нарушение', t_violates(pg_temp.ins('x', 'quarter', 31, null, null)));
select t_fe('месячный без числа месяца и разовый без даты — нарушение',
  t_violates(pg_temp.ins('x', 'month', null, null, null)) and t_violates(pg_temp.ins('x', 'once', null, null, null)));
select t_fe('квартал 10-го при первом платеже 31-го — нарушение', t_violates(pg_temp.ins('x', 'quarter', 10, '2027-01-31', null)));
select t_fe('последний платёж раньше первого — нарушение', t_violates(pg_temp.ins('x', 'year', 15, '2027-03-15', '2027-01-01')));
select t_fe('переправить годовой: конец раньше начала — нарушение',
  t_violates($q$update public.fin_plans set ends_on = '2026-01-01' where title = 'Домен'$q$));

select pg_temp.as_user('00000000-0000-0000-0000-0000000b90a3');
select t_fe('«Правит финансы»: годовой записывает, квартальный переводит в месячный',
  t_rows(pg_temp.ins('Лицензия', 'year', 1, '2027-04-01', null)) = 1
  and t_rows($q$update public.fin_plans set every = 'month', day_of_month = 31 where title = 'Налог за квартал'$q$) = 1);

select pg_temp.as_user('00000000-0000-0000-0000-0000000b90a2');
select t_fe('«Смотрит финансы» квартальный не записывает и не правит',
  t_cannot(pg_temp.ins('x', 'quarter', 31, '2027-01-31', null))
  and t_cannot($q$update public.fin_plans set every = 'quarter', starts_on = '2027-01-05', day_of_month = 5 where title = 'Аренда'$q$));

select pg_temp.as_user('00000000-0000-0000-0000-0000000ba0a1');
select t_fe('владелец другого агентства платежи B9 не видит и не правит',
  (select count(*) from public.fin_plans where agency_id = 'b9000000-0000-0000-0000-0000000000a1') = 0
  and t_rows($q$update public.fin_plans set ends_on = null where agency_id = 'b9000000-0000-0000-0000-0000000000a1'$q$) = 0);
select pg_temp.as_user('00000000-0000-0000-0000-0000000b90c1');
select t_fe('клиент B9 платежи не видит, не записывает и не правит',
  (select count(*) from public.fin_plans) = 0 and t_cannot(pg_temp.ins('x', 'quarter', 31, '2027-01-31', null))
  and t_rows($q$update public.fin_plans set every = 'year' where agency_id = 'b9000000-0000-0000-0000-0000000000a1'$q$) = 0);
reset role;
select set_config('request.jwt.claim.sub', '', false);
set role anon;
select t_fe('аноним платежи не видит и не записывает',
  t_cannot($q$select 1 from public.fin_plans$q$) and t_cannot(pg_temp.ins('x', 'quarter', 31, '2027-01-31', null)));
reset role;
select t_fe('итог в базе: Налог — месячный, Аренда — месячная 5-го до 05.06.2027, Домен и Лицензия — годовые',
  (select string_agg(title || ':' || every || ':' || coalesce(day_of_month::text, '-') || ':' || coalesce(ends_on::text, '-'), ',' order by title)
     from public.fin_plans where agency_id = 'b9000000-0000-0000-0000-0000000000a1')
  = 'Аренда:month:5:2027-06-05,Домен:year:15:-,Лицензия:year:1:-,Налог за квартал:month:31:2027-12-31,Разово:once:-:-',
  (select string_agg(title || ':' || every || ':' || coalesce(day_of_month::text, '-') || ':' || coalesce(ends_on::text, '-'), ',' order by title)
     from public.fin_plans where agency_id = 'b9000000-0000-0000-0000-0000000000a1'));

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
