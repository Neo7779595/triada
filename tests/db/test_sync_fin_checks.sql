-- Проверки значений финансов, как в боевой базе (миграция 20261214010000_fin_checks_sync).
--
-- Агентство C1: владелец, «Правит финансы», «Смотрит финансы».
-- Владелец: правильные строки записываются (платёж «out», операция, перевод, счёт, совладелец, настройки).
--   Отказ базы: направление платежа не 'in'/'out' (в том числе с кавычками и разметкой) и пустое; сумма 0; 32-е число;
--   вид операции «x»; сумма операции 0; проценты −1 и больше платежа; перевод на тот же счёт; расход с «куда»;
--   вид счёта «x»; назначение «x»; доля 101 % (совладельцев пишем в обход RLS заглушки — проверяется само ограничение); день закрытия 29; доли настроек в сумме 101 %.
-- «Правит финансы»: правильный платёж записывает, направление «x» — отказ базы (ограничения — для всех).
-- «Смотрит финансы»: платёж не записывает (RLS: отказ или 0 строк).
create or replace function public.t_fc(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t_fc(text, boolean, text) to authenticated, anon;
create or replace function public.t_rejects(q text) returns boolean language plpgsql as $$
begin execute q; return false; exception when check_violation or not_null_violation then return true; when others then return false; end $$;
grant execute on function public.t_rejects(text) to authenticated, anon;
create or replace function public.t_rows(q text) returns integer language plpgsql as $$
declare n integer; begin execute q; get diagnostics n = row_count; return n; end $$;
grant execute on function public.t_rows(text) to authenticated, anon;
create or replace function public.t_cannot(q text) returns boolean language plpgsql as $$
declare n integer; begin execute q; get diagnostics n = row_count; return n = 0;
exception when insufficient_privilege then return true; when others then return false; end $$;
grant execute on function public.t_cannot(text) to authenticated, anon;
truncate public._results;

insert into agencies values ('c1000000-0000-0000-0000-0000000000a1', 'C1');
insert into profiles (id, agency_id, role, full_name, permissions, is_director) values
  ('00000000-0000-0000-0000-0000000c10a1', 'c1000000-0000-0000-0000-0000000000a1', 'agency_owner', 'Владелец', '{}', false),
  ('00000000-0000-0000-0000-0000000c10a2', 'c1000000-0000-0000-0000-0000000000a1', 'member', 'Смотрит финансы', '{"finance":{"view":true}}', false),
  ('00000000-0000-0000-0000-0000000c10a3', 'c1000000-0000-0000-0000-0000000000a1', 'member', 'Правит финансы', '{"finance":{"view":true,"edit":true}}', false);
insert into public.fin_accounts (id, agency_id, name, kind) values
  ('c1000000-0000-0000-0000-0000000000b1', 'c1000000-0000-0000-0000-0000000000a1', 'Карта', 'card'),
  ('c1000000-0000-0000-0000-0000000000b2', 'c1000000-0000-0000-0000-0000000000a1', 'Наличные', 'cash');

create or replace function pg_temp.as_user(p uuid) returns void language sql as $$
  select set_config('request.jwt.claim.sub', p::text, false) $$;
create or replace function pg_temp.plan(flow text, amount int, day int) returns text language sql as $$
  select format($f$insert into public.fin_plans (agency_id, flow, title, amount, every, day_of_month)
    values ('c1000000-0000-0000-0000-0000000000a1', %s, 'Аренда', %s, 'month', %s)$f$,
    coalesce(quote_literal(flow), 'null'), amount, day) $$;
create or replace function pg_temp.op(kind text, amount int, interest int, acc text, acc_to text) returns text language sql as $$
  select format($f$insert into public.fin_ops (agency_id, op_date, kind, amount, interest, account_id, account_to)
    values ('c1000000-0000-0000-0000-0000000000a1', '2026-12-14', %L, %s, %s, %s, %s)$f$,
    kind, amount, interest, coalesce(quote_literal(acc), 'null'), coalesce(quote_literal(acc_to), 'null')) $$;   -- счёт null — явно пустой

set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000c10a1');
select t_fc('владелец: платёж «out», расход, перевод между счетами — записываются',
  t_rows(pg_temp.plan('out', 1000, 5)) = 1
  and t_rows(pg_temp.op('expense', 1000, 0, 'c1000000-0000-0000-0000-0000000000b1', null)) = 1
  and t_rows(pg_temp.op('loan_repay', 1000, 200, 'c1000000-0000-0000-0000-0000000000b1', null)) = 1
  and t_rows(pg_temp.op('transfer', 500, 0, 'c1000000-0000-0000-0000-0000000000b1', 'c1000000-0000-0000-0000-0000000000b2')) = 1);
select t_fc('направление платежа «x», «out" onmouseover=…» и пустое — отказ базы',
  t_rejects(pg_temp.plan('x', 1000, 5)) and t_rejects(pg_temp.plan('out" onmouseover="alert(1)', 1000, 5)) and t_rejects(pg_temp.plan(null, 1000, 5)));
select t_fc('сумма платежа 0, 0-е и 32-е число — отказ базы', t_rejects(pg_temp.plan('in', 0, 5)) and t_rejects(pg_temp.plan('in', 1000, 0)) and t_rejects(pg_temp.plan('in', 1000, 32)));
select t_fc('вид операции «x», сумма 0, проценты −1 и больше платежа — отказ базы',
  t_rejects(pg_temp.op('x', 1000, 0, 'c1000000-0000-0000-0000-0000000000b1', null))
  and t_rejects(pg_temp.op('expense', 0, 0, 'c1000000-0000-0000-0000-0000000000b1', null))
  and t_rejects(pg_temp.op('loan_repay', 1000, -1, 'c1000000-0000-0000-0000-0000000000b1', null))
  and t_rejects(pg_temp.op('loan_repay', 1000, 1001, 'c1000000-0000-0000-0000-0000000000b1', null)));
select t_fc('расход без счёта и перевод без «куда» — отказ базы (в заглушке у счёта есть значение по умолчанию — здесь пустой явно)',
  t_rejects(pg_temp.op('expense', 500, 0, null, null))
  and t_rejects(pg_temp.op('transfer', 500, 0, 'c1000000-0000-0000-0000-0000000000b1', null)));
select t_fc('перевод на тот же счёт и расход с «куда» — отказ базы',
  t_rejects(pg_temp.op('transfer', 500, 0, 'c1000000-0000-0000-0000-0000000000b1', 'c1000000-0000-0000-0000-0000000000b1'))
  and t_rejects(pg_temp.op('expense', 500, 0, 'c1000000-0000-0000-0000-0000000000b1', 'c1000000-0000-0000-0000-0000000000b2')));
select t_fc('вид счёта «x» и назначение «x» — отказ базы',
  t_rejects($q$insert into public.fin_accounts (agency_id, name, kind) values ('c1000000-0000-0000-0000-0000000000a1', 'X', 'x')$q$)
  and t_rejects($q$update public.fin_accounts set purpose = 'x' where id = 'c1000000-0000-0000-0000-0000000000b1'$q$));
-- совладельцев в заглушке пишут только в обход RLS (правила записи — в боевой базе): проверяем само ограничение
reset role;
select t_fc('доля совладельца 50 % записывается, 101 % — отказ базы',
  t_rows($q$insert into public.fin_owners (agency_id, name, share_pct) values ('c1000000-0000-0000-0000-0000000000a1', 'Совладелец', 50)$q$) = 1
  and t_rejects($q$insert into public.fin_owners (agency_id, name, share_pct) values ('c1000000-0000-0000-0000-0000000000a1', 'Совладелец 2', 101)$q$));
set role authenticated;
select t_fc('настройки: 50 + 10 + 40 % и закрытие 28-го — записываются; закрытие 29-го и 50 + 10 + 41 % — отказ базы',
  t_rows($q$insert into public.fin_settings (agency_id, reserve_pct, charity_pct, owners_pct, close_day) values ('c1000000-0000-0000-0000-0000000000a1', 50, 10, 40, 28)$q$) = 1
  and t_rejects($q$update public.fin_settings set close_day = 29 where agency_id = 'c1000000-0000-0000-0000-0000000000a1'$q$)
  and t_rejects($q$update public.fin_settings set owners_pct = 41 where agency_id = 'c1000000-0000-0000-0000-0000000000a1'$q$));
select t_fc('настройки: резерв 101 % и запас резерва −1 месяц — отказ базы',
  t_rejects($q$update public.fin_settings set reserve_pct = 101, charity_pct = 0, owners_pct = 0 where agency_id = 'c1000000-0000-0000-0000-0000000000a1'$q$)
  and t_rejects($q$update public.fin_settings set reserve_target_months = -1 where agency_id = 'c1000000-0000-0000-0000-0000000000a1'$q$));

select pg_temp.as_user('00000000-0000-0000-0000-0000000c10a3');
select t_fc('«Правит финансы»: платёж «in» записывает, направление «x» — отказ базы',
  t_rows(pg_temp.plan('in', 2000, 10)) = 1 and t_rejects(pg_temp.plan('x', 2000, 10)));

select pg_temp.as_user('00000000-0000-0000-0000-0000000c10a2');
select t_fc('«Смотрит финансы»: платёж не записывает', t_cannot(pg_temp.plan('out', 1000, 5)));

reset role;
-- за собой убираем: следующие тесты (перенос конвертов) обходят все агентства с настройками
delete from public.fin_ops where agency_id = 'c1000000-0000-0000-0000-0000000000a1';
delete from public.fin_plans where agency_id = 'c1000000-0000-0000-0000-0000000000a1';
delete from public.fin_owners where agency_id = 'c1000000-0000-0000-0000-0000000000a1';
delete from public.fin_settings where agency_id = 'c1000000-0000-0000-0000-0000000000a1';
delete from public.fin_accounts where agency_id = 'c1000000-0000-0000-0000-0000000000a1';
select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
