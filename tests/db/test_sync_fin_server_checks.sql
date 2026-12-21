-- Серверные проверки финансов (миграция 20261213050000_fin_server_checks), аудит 2026-12-13.
--
-- Агентство B7: планы «Договор» (поступление с проектом П1), «Транш» (поступление без проекта), «Подрядчик»
-- (платёж); у B8 свой план. Конверты B7: NUR (на счёте), Налоги (на обороте), Мираншах (совладелец); у B8 —
-- «Чужой» (на обороте). Совладелец B7 «Мираншах», у B8 — «Чужой».
-- Роли B7: владелец, «Правит финансы» (без совладельцев), «Правит и видит совладельцев», «Смотрит финансы»,
-- директор (без отдельного права — видит совладельцев как директор).
-- Привязка (владелец): оплата и аванс к договору — с привязкой; вклад собственника и заём к договору — без;
--   заём и «вернули долг» к траншу — с привязкой; расход и платёж по займу к подрядчику — с привязкой;
--   возврат клиенту, «дали в долг», перевод, изъятие к подрядчику — без; оплата проекта П2 к договору П1 — без;
--   к плану B8 — нарушение и вставкой, и правкой; оплату к договору переправили во вклад — привязка снята.
--   Старая запись «вклад → договор» (до миграции) отвязывается fin_ops_plan_unlink(): 1 запись, копия в
--   fin_ops_plan_unlinked с прежним планом; вошедший пользователь отвязку не запускает и копию не читает.
-- Распределение («Правит финансы»): v2 с NUR 275 000 при базе 2 750 000 — записывается, автором закрытия
--   стоит он сам, а не подставленный «владелец»; со строкой совладельца — отказ, и с "v":2.0 — тоже отказ;
--   строки 2 750 001 > базы, сумма −1, вид «magic», сумма 0,5, сумма 10^16, без базы, база 2 750 001 больше
--   прибыли месяца 2 750 000 — нарушение; конверт
--   другого агентства, несуществующий конверт, конверт не того вида (NUR как keep) — нарушение; прежняя
--   схема (без v или "v":"2") — отказ. Переписать распределение или приход — нарушение, заметку — можно (1).
--   Отменяет своё: перевод (1), месяц (1), автор отмены — он, а не подставленный; повторная отмена ничего не
--   меняет (дата и автор прежние); вернуть отмену — нарушение.
-- Совладельцы: «Правит и видит» записывает месяц со строкой «Мираншах» 500 000 и выплату; вклад своего
--   совладельца — можно, чужого агентства — нарушение; прежнюю схему — нет (с 20261213060000 никто). «Правит финансы» не
--   отменяет ни выплату, ни месяц и не добавляет в него операцию, не пишет и не правит вклады/изъятия
--   совладельцев — отказ; «Правит и видит» отменяет: выплата (1), месяц (1). Директор и владелец
--   распределяют со строкой совладельца. «Смотрит финансы» ничего не пишет и не отменяет (0 строк / отказ).
create or replace function public.t_fe(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t_fe(text, boolean, text) to authenticated, anon;
create or replace function public.t_denied(q text) returns boolean language plpgsql as $$
begin execute q; return false; exception when insufficient_privilege then return true; when others then return false; end $$;
grant execute on function public.t_denied(text) to authenticated, anon;
create or replace function public.t_violates(q text) returns boolean language plpgsql as $$
begin execute q; return false; exception when check_violation then return true; when others then return false; end $$;
grant execute on function public.t_violates(text) to authenticated, anon;
create or replace function public.t_rows(q text) returns integer language plpgsql as $$
declare n integer; begin execute q; get diagnostics n = row_count; return n; end $$;
grant execute on function public.t_rows(text) to authenticated, anon;
-- ни строки, ни отказа: 0 строк (RLS) или отказ в правах — для «Смотрит финансы» одинаково «не может»
create or replace function public.t_cannot(q text) returns boolean language plpgsql as $$
declare n integer; begin execute q; get diagnostics n = row_count; return n = 0;
exception when insufficient_privilege then return true; when others then return false; end $$;
grant execute on function public.t_cannot(text) to authenticated, anon;
truncate public._results;

insert into agencies values ('b7000000-0000-0000-0000-0000000000a1', 'B7'), ('b8000000-0000-0000-0000-0000000000a2', 'B8');
insert into profiles (id, agency_id, role, full_name, permissions, is_director) values
  ('00000000-0000-0000-0000-0000000b70a1', 'b7000000-0000-0000-0000-0000000000a1', 'agency_owner', 'Владелец', '{}', false),
  ('00000000-0000-0000-0000-0000000b70a2', 'b7000000-0000-0000-0000-0000000000a1', 'member', 'Смотрит финансы', '{"finance":{"view":true}}', false),
  ('00000000-0000-0000-0000-0000000b70a3', 'b7000000-0000-0000-0000-0000000000a1', 'member', 'Правит финансы', '{"finance":{"view":true,"edit":true}}', false),
  ('00000000-0000-0000-0000-0000000b70a7', 'b7000000-0000-0000-0000-0000000000a1', 'member', 'Правит и видит совладельцев', '{"finance":{"view":true,"edit":true,"partners":true}}', false),
  ('00000000-0000-0000-0000-0000000b70a9', 'b7000000-0000-0000-0000-0000000000a1', 'member', 'Директор', '{"finance":{"view":true,"edit":true}}', true);
-- day_of_month — как требует боевая база (fin_plans_shape: у месячного плана есть число месяца)
insert into fin_plans (id, agency_id, flow, title, amount, every, day_of_month, project_id) values
  ('b7000000-0000-0000-0000-0000000000c1', 'b7000000-0000-0000-0000-0000000000a1', 'in', 'Договор', 15000000, 'month', 28, 'b7000000-0000-0000-0000-0000000000f1'),
  ('b7000000-0000-0000-0000-0000000000c2', 'b7000000-0000-0000-0000-0000000000a1', 'in', 'Транш', 3000000, 'month', 28, null),
  ('b7000000-0000-0000-0000-0000000000c3', 'b7000000-0000-0000-0000-0000000000a1', 'out', 'Подрядчик', 4000000, 'month', 28, null),
  ('b8000000-0000-0000-0000-0000000000c1', 'b8000000-0000-0000-0000-0000000000a2', 'in', 'Чужой договор', 1000000, 'month', 28, 'b8000000-0000-0000-0000-0000000000f1');
insert into fin_owners (id, agency_id, name, share_pct) values
  ('b7000000-0000-0000-0000-0000000000b1', 'b7000000-0000-0000-0000-0000000000a1', 'Мираншах', 50),
  ('b8000000-0000-0000-0000-0000000000b1', 'b8000000-0000-0000-0000-0000000000a2', 'Чужой', 100);
insert into fin_accounts (id, agency_id, name, kind, purpose) values
  ('b7000000-0000-0000-0000-0000000000a9', 'b7000000-0000-0000-0000-0000000000a1', 'Баланс NUR', 'card', 'charity');
insert into fin_envelopes (id, agency_id, name, kind, pct, account_id, owner_id) values
  ('b7000000-0000-0000-0000-0000000000d7', 'b7000000-0000-0000-0000-0000000000a1', 'NUR', 'account', 10, 'b7000000-0000-0000-0000-0000000000a9', null),
  ('b7000000-0000-0000-0000-0000000000d8', 'b7000000-0000-0000-0000-0000000000a1', 'Налоги', 'keep', 12, null, null),
  ('b7000000-0000-0000-0000-0000000000d9', 'b7000000-0000-0000-0000-0000000000a1', 'Мираншах', 'owner', 10, null, 'b7000000-0000-0000-0000-0000000000b1'),
  ('b8000000-0000-0000-0000-0000000000d7', 'b8000000-0000-0000-0000-0000000000a2', 'Чужой', 'keep', 10, null, null);

-- запись, сделанная до миграции: вклад собственника, привязанный к договору (как в DSG)
alter table public.fin_ops disable trigger fin_ops_plan_check_trg;
insert into fin_ops (id, agency_id, op_date, kind, amount, plan_id, plan_period, owner_id) values
  ('b7000000-0000-0000-0000-0000000000e0', 'b7000000-0000-0000-0000-0000000000a1', '2026-12-13', 'owner_in', 5000000, 'b7000000-0000-0000-0000-0000000000c1', '2026-12-01', 'b7000000-0000-0000-0000-0000000000b1');
alter table public.fin_ops enable trigger fin_ops_plan_check_trg;
select set_config('t.n', public.fin_ops_plan_unlink()::text, false);   -- записанное функцией видно со следующего запроса
select t_fe('старая привязка «вклад → договор» отвязывается: 1 запись, привязки больше нет',
  current_setting('t.n') = '1' and (select plan_id is null and plan_period is null from fin_ops where id = 'b7000000-0000-0000-0000-0000000000e0'),
  current_setting('t.n'));
select t_fe('прежняя привязка сохранена в копии: договор и декабрь',
  (select plan_id::text || ' ' || plan_period::text from fin_ops_plan_unlinked where op_id = 'b7000000-0000-0000-0000-0000000000e0')
  = 'b7000000-0000-0000-0000-0000000000c1 2026-12-01');
select t_fe('вошедший пользователь отвязку не запускает и копию не читает',
  not has_function_privilege('authenticated', 'public.fin_ops_plan_unlink()', 'execute')
  and not has_table_privilege('authenticated', 'public.fin_ops_plan_unlinked', 'select'));

create or replace function pg_temp.as_user(p uuid) returns void language sql as $$
  select set_config('request.jwt.claim.sub', p::text, false) $$;
create or replace function pg_temp.op(k text, plan text, proj text default null) returns text language plpgsql as $$
declare i uuid := gen_random_uuid(); r text;
begin
  -- у перевода — второй счёт: без него перевод не записать (fin_ops_transfer_shape, 20261214010000)
  insert into public.fin_ops (id, agency_id, op_date, kind, amount, plan_id, plan_period, project_id, account_to)
    values (i, 'b7000000-0000-0000-0000-0000000000a1', '2026-12-13', k, 1000, plan::uuid, '2026-12-01', proj::uuid,
      case when k = 'transfer' then '00000000-0000-0000-0000-0000000acc01'::uuid end);
  select coalesce(plan_id::text, '—') into r from public.fin_ops where id = i; return r;
end $$;
grant execute on function pg_temp.op(text, text, text) to authenticated;
create or replace function pg_temp.month(id text, dist text) returns text language sql as $$
  select format($f$insert into public.fin_months (id, agency_id, period, income, expense, rest, distributed, closed_by)
    values (%L, 'b7000000-0000-0000-0000-0000000000a1', '2026-11-01', 5000000, 2250000, 2750000, %L, '00000000-0000-0000-0000-0000000b70a1')$f$,
    coalesce(id, gen_random_uuid()::text), dist) $$;

set role authenticated;
-- ─── 1. привязка к плану (владелец) ───
select pg_temp.as_user('00000000-0000-0000-0000-0000000b70a1');
select t_fe('договор закрывают оплата и аванс клиента — привязка остаётся',
  pg_temp.op('income', 'b7000000-0000-0000-0000-0000000000c1') = 'b7000000-0000-0000-0000-0000000000c1'
  and pg_temp.op('prepay', 'b7000000-0000-0000-0000-0000000000c1', 'b7000000-0000-0000-0000-0000000000f1') = 'b7000000-0000-0000-0000-0000000000c1');
select t_fe('вклад собственника и заём договор не закрывают — записаны без привязки',
  pg_temp.op('owner_in', 'b7000000-0000-0000-0000-0000000000c1') = '—' and pg_temp.op('loan_in', 'b7000000-0000-0000-0000-0000000000c1') = '—');
select t_fe('оплата другого проекта договор не закрывает — без привязки',
  pg_temp.op('income', 'b7000000-0000-0000-0000-0000000000c1', 'b7000000-0000-0000-0000-0000000000f2') = '—');
select t_fe('«Транш» (поступление без проекта) закрывают заём и возврат нашего долга',
  pg_temp.op('loan_in', 'b7000000-0000-0000-0000-0000000000c2') = 'b7000000-0000-0000-0000-0000000000c2'
  and pg_temp.op('lend_in', 'b7000000-0000-0000-0000-0000000000c2') = 'b7000000-0000-0000-0000-0000000000c2');
select t_fe('регулярный платёж закрывают расход и платёж по займу',
  pg_temp.op('expense', 'b7000000-0000-0000-0000-0000000000c3') = 'b7000000-0000-0000-0000-0000000000c3'
  and pg_temp.op('loan_repay', 'b7000000-0000-0000-0000-0000000000c3') = 'b7000000-0000-0000-0000-0000000000c3');
select t_fe('возврат клиенту, «дали в долг», перевод и изъятие платёж не закрывают',
  pg_temp.op('refund_out', 'b7000000-0000-0000-0000-0000000000c3') = '—' and pg_temp.op('lend_out', 'b7000000-0000-0000-0000-0000000000c3') = '—'
  and pg_temp.op('transfer', 'b7000000-0000-0000-0000-0000000000c3') = '—' and pg_temp.op('owner_out', 'b7000000-0000-0000-0000-0000000000c3') = '—');
insert into public.fin_ops (id, agency_id, op_date, kind, amount, plan_id, plan_period) values
  ('b7000000-0000-0000-0000-0000000000e1', 'b7000000-0000-0000-0000-0000000000a1', '2026-12-13', 'income', 5000000, 'b7000000-0000-0000-0000-0000000000c1', '2026-12-01');
select t_fe('привязать к плану другого агентства — нельзя, ни вставкой, ни правкой',
  t_violates($q$insert into public.fin_ops (agency_id, op_date, kind, amount, plan_id) values ('b7000000-0000-0000-0000-0000000000a1', '2026-12-13', 'income', 1, 'b8000000-0000-0000-0000-0000000000c1')$q$)
  and t_violates($q$update public.fin_ops set plan_id = 'b8000000-0000-0000-0000-0000000000c1' where id = 'b7000000-0000-0000-0000-0000000000e1'$q$));
update public.fin_ops set kind = 'owner_in', owner_id = 'b7000000-0000-0000-0000-0000000000b1' where id = 'b7000000-0000-0000-0000-0000000000e1';
select t_fe('оплату переправили во вклад собственника — привязка к договору снята',
  (select plan_id is null and plan_period is null from public.fin_ops where id = 'b7000000-0000-0000-0000-0000000000e1'));

-- ─── 2. распределение («Правит финансы») ───
select pg_temp.as_user('00000000-0000-0000-0000-0000000b70a3');
select t_rows(pg_temp.month('b7000000-0000-0000-0000-0000000000f5',
  '{"v":2,"base":2750000,"rows":[{"env":"b7000000-0000-0000-0000-0000000000d7","kind":"account","name":"NUR","amount":275000}],"given":275000,"active":2475000}'));
select t_fe('распределение NUR 275 000 при базе 2 750 000 записывается, закрыл — он сам, а не подставленный владелец',
  (select closed_by from public.fin_months where id = 'b7000000-0000-0000-0000-0000000000f5') = '00000000-0000-0000-0000-0000000b70a3');
select t_fe('со строкой выплаты совладельцу — отказ, и с "v":2.0 тоже',
  t_denied(pg_temp.month(null, '{"v":2,"base":2750000,"rows":[{"env":"b7000000-0000-0000-0000-0000000000d9","kind":"owner","amount":500000}]}'))
  and t_denied(pg_temp.month(null, '{"v":2.0,"base":10,"rows":[{"env":"b7000000-0000-0000-0000-0000000000d9","kind":"owner","amount":5}]}')));
select t_fe('в конверты больше базы (2 750 001 > 2 750 000) — нельзя',
  t_violates(pg_temp.month(null, '{"v":2,"base":2750000,"rows":[{"env":"b7000000-0000-0000-0000-0000000000d7","kind":"account","amount":2750001}]}')));
select t_fe('сумма −1, вид «magic», сумма 0,5, сумма 10^16, нет базы — нельзя',
  t_violates(pg_temp.month(null, '{"v":2,"base":10,"rows":[{"env":"b7000000-0000-0000-0000-0000000000d8","kind":"keep","amount":-1}]}'))
  and t_violates(pg_temp.month(null, '{"v":2,"base":10,"rows":[{"env":"b7000000-0000-0000-0000-0000000000d8","kind":"magic","amount":1}]}'))
  and t_violates(pg_temp.month(null, '{"v":2,"base":10,"rows":[{"env":"b7000000-0000-0000-0000-0000000000d8","kind":"keep","amount":0.5}]}'))
  and t_violates(pg_temp.month(null, '{"v":2,"base":10000000000000000,"rows":[{"env":"b7000000-0000-0000-0000-0000000000d8","kind":"keep","amount":10000000000000000}]}'))
  and t_violates(pg_temp.month(null, '{"v":2,"rows":[]}'))
  and t_violates(pg_temp.month(null, '{"v":2,"base":2750001,"rows":[]}')));
select t_fe('конверт другого агентства, несуществующий, не того вида (NUR как «на обороте») — нельзя',
  t_violates(pg_temp.month(null, '{"v":2,"base":10,"rows":[{"env":"b8000000-0000-0000-0000-0000000000d7","kind":"keep","amount":1}]}'))
  and t_violates(pg_temp.month(null, '{"v":2,"base":10,"rows":[{"env":"b7000000-0000-0000-0000-00000000dead","kind":"keep","amount":1}]}'))
  and t_violates(pg_temp.month(null, '{"v":2,"base":10,"rows":[{"env":"b7000000-0000-0000-0000-0000000000d7","kind":"keep","amount":1}]}')));
select t_fe('распределение прежней схемы — отказ: его записывает владелец или директор',
  t_denied(pg_temp.month(null, '{"owners":5,"reserve":3}')) and t_denied(pg_temp.month(null, '{"v":"2","base":10,"rows":[]}')));
select t_fe('записанное распределение и приход месяца не переписывают',
  t_violates($q$update public.fin_months set distributed = '{"v":2,"base":2750000,"rows":[]}' where id = 'b7000000-0000-0000-0000-0000000000f5'$q$)
  and t_violates($q$update public.fin_months set income = 1 where id = 'b7000000-0000-0000-0000-0000000000f5'$q$));
select t_fe('заметку к месяцу поправить можно', t_rows($q$update public.fin_months set note = 'проверено' where id = 'b7000000-0000-0000-0000-0000000000f5'$q$) = 1);
insert into public.fin_ops (id, agency_id, op_date, kind, amount, month_close_id, account_to) values   -- перевод — со вторым счётом (20261214010000)
  ('b7000000-0000-0000-0000-0000000000e2', 'b7000000-0000-0000-0000-0000000000a1', '2026-12-13', 'transfer', 275000, 'b7000000-0000-0000-0000-0000000000f5', '00000000-0000-0000-0000-0000000acc01');
select t_fe('своё распределение без долей совладельцев отменяет: перевод (1) и месяц (1)',
  t_rows($q$update public.fin_ops set voided_at = now(), void_reason = 'Отмена распределения' where month_close_id = 'b7000000-0000-0000-0000-0000000000f5' and voided_at is null$q$) = 1
  and t_rows($q$update public.fin_months set undone_at = '2026-12-13 10:00+05', undone_by = '00000000-0000-0000-0000-0000000b70a1' where id = 'b7000000-0000-0000-0000-0000000000f5'$q$) = 1);
select t_fe('автор отмены — он сам, а не подставленный владелец',
  (select undone_by from public.fin_months where id = 'b7000000-0000-0000-0000-0000000000f5') = '00000000-0000-0000-0000-0000000b70a3');
update public.fin_months set undone_at = '2026-12-14 10:00+05', undone_by = '00000000-0000-0000-0000-0000000b70a1' where id = 'b7000000-0000-0000-0000-0000000000f5';
select t_fe('повторная отмена ничего не меняет: дата и автор прежние',
  (select undone_at = '2026-12-13 10:00+05' and undone_by = '00000000-0000-0000-0000-0000000b70a3' from public.fin_months where id = 'b7000000-0000-0000-0000-0000000000f5'));
select t_fe('отменённое распределение не возвращают',
  t_violates($q$update public.fin_months set undone_at = null where id = 'b7000000-0000-0000-0000-0000000000f5'$q$));

-- ─── 3. совладельцы ───
select pg_temp.as_user('00000000-0000-0000-0000-0000000b70a7');
select t_rows(pg_temp.month('b7000000-0000-0000-0000-0000000000f6',
  '{"v":2,"base":2750000,"rows":[{"env":"b7000000-0000-0000-0000-0000000000d9","kind":"owner","amount":500000}],"given":500000,"active":2250000}'));
insert into public.fin_ops (id, agency_id, op_date, kind, amount, month_close_id, owner_id) values
  ('b7000000-0000-0000-0000-0000000000e3', 'b7000000-0000-0000-0000-0000000000a1', '2026-12-13', 'owner_out', 500000, 'b7000000-0000-0000-0000-0000000000f6', 'b7000000-0000-0000-0000-0000000000b1');
select t_fe('«Правит и видит совладельцев» распределяет с выплатой совладельцу',
  exists (select 1 from public.fin_ops where id = 'b7000000-0000-0000-0000-0000000000e3'));
select t_fe('«Правит и видит совладельцев» записывает вклад совладельца; совладелец другого агентства — нельзя',
  t_rows($q$insert into public.fin_ops (agency_id, op_date, kind, amount, owner_id) values ('b7000000-0000-0000-0000-0000000000a1', '2026-12-13', 'owner_in', 100, 'b7000000-0000-0000-0000-0000000000b1')$q$) = 1
  and t_violates($q$insert into public.fin_ops (agency_id, op_date, kind, amount, owner_id) values ('b7000000-0000-0000-0000-0000000000a1', '2026-12-13', 'owner_in', 100, 'b8000000-0000-0000-0000-0000000000b1')$q$));
-- с миграции 20261213060000 прежнюю схему не пишет никто: она хранила имена и доли в открытую
select t_fe('распределение прежней схемы не записывает и «Правит и видит совладельцев» (с 20261213060000 — никто)',
  t_violates(pg_temp.month(null, '{"owners":5,"reserve":3}')));
select pg_temp.as_user('00000000-0000-0000-0000-0000000b70a3');
select t_fe('«Правит финансы» по коду ошибки не узнаёт, чей это совладелец: чужой — тоже отказ в правах, а не нарушение',
  t_denied($q$insert into public.fin_ops (agency_id, op_date, kind, amount, owner_id) values ('b7000000-0000-0000-0000-0000000000a1', '2026-12-13', 'owner_in', 100, 'b8000000-0000-0000-0000-0000000000b1')$q$));
select pg_temp.as_user('00000000-0000-0000-0000-0000000b70a7');
select pg_temp.as_user('00000000-0000-0000-0000-0000000b70a3');
select t_fe('«Правит финансы» не отменяет выплату совладельцу, не отменяет месяц и не добавляет в него операцию — отказ',
  t_denied($q$update public.fin_ops set voided_at = now() where id = 'b7000000-0000-0000-0000-0000000000e3'$q$)
  and t_denied($q$update public.fin_months set undone_at = now() where id = 'b7000000-0000-0000-0000-0000000000f6'$q$)
  and t_denied($q$insert into public.fin_ops (agency_id, op_date, kind, amount, month_close_id, account_to) values ('b7000000-0000-0000-0000-0000000000a1', '2026-12-13', 'transfer', 1, 'b7000000-0000-0000-0000-0000000000f6', '00000000-0000-0000-0000-0000000acc01')$q$));
select t_fe('«Правит финансы» не записывает и не правит вклады и изъятия совладельцев — отказ',
  t_denied($q$insert into public.fin_ops (agency_id, op_date, kind, amount) values ('b7000000-0000-0000-0000-0000000000a1', '2026-12-13', 'owner_out', 100)$q$)
  and t_denied($q$update public.fin_ops set amount = 1 where id = 'b7000000-0000-0000-0000-0000000000e0'$q$));
select pg_temp.as_user('00000000-0000-0000-0000-0000000b70a7');
select t_fe('«Правит и видит совладельцев» отменяет: выплата (1), месяц (1)',
  t_rows($q$update public.fin_ops set voided_at = now() where id = 'b7000000-0000-0000-0000-0000000000e3'$q$) = 1
  and t_rows($q$update public.fin_months set undone_at = now() where id = 'b7000000-0000-0000-0000-0000000000f6'$q$) = 1);
-- старая запись с исчезнувшим совладельцем (до миграции): владелец её отменяет, сверка совладельца не мешает
reset role;
alter table public.fin_ops disable trigger fin_ops_dist_guard_trg;
insert into fin_ops (id, agency_id, op_date, kind, amount, owner_id) values
  ('b7000000-0000-0000-0000-0000000000e4', 'b7000000-0000-0000-0000-0000000000a1', '2026-12-13', 'owner_in', 1000, 'b7000000-0000-0000-0000-0000000000ff');
alter table public.fin_ops enable trigger fin_ops_dist_guard_trg;
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000b70a1');
select t_fe('старый вклад с исчезнувшим совладельцем владелец отменяет (1)',
  t_rows($q$update public.fin_ops set voided_at = now() where id = 'b7000000-0000-0000-0000-0000000000e4'$q$) = 1);
select pg_temp.as_user('00000000-0000-0000-0000-0000000b70a9');
select t_fe('директор распределяет с выплатой совладельцу',
  t_rows(pg_temp.month(null, '{"v":2,"base":100,"rows":[{"env":"b7000000-0000-0000-0000-0000000000d9","kind":"owner","amount":50}]}')) = 1);
select pg_temp.as_user('00000000-0000-0000-0000-0000000b70a1');
select t_fe('владелец распределяет с выплатой совладельцу',
  t_rows(pg_temp.month(null, '{"v":2,"base":100,"rows":[{"env":"b7000000-0000-0000-0000-0000000000d9","kind":"owner","amount":50}]}')) = 1);
select pg_temp.as_user('00000000-0000-0000-0000-0000000b70a2');
select t_fe('«Смотрит финансы» не записывает распределение и операцию и не отменяет месяц',
  t_cannot(pg_temp.month(null, '{"v":2,"base":10,"rows":[{"env":"b7000000-0000-0000-0000-0000000000d8","kind":"keep","amount":1}]}'))
  and t_cannot($q$insert into public.fin_ops (agency_id, op_date, kind, amount) values ('b7000000-0000-0000-0000-0000000000a1', '2026-12-13', 'expense', 1)$q$)
  and t_cannot($q$update public.fin_months set note = 'x' where id = 'b7000000-0000-0000-0000-0000000000f5'$q$));
reset role;

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
