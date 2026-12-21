-- Финансы по области проектов (миграция 20261213010000_fin_ops_scope).
-- Сотрудник, которому открыты только свои проекты (в профиле permissions.projects.scope = 'assigned'), даже с правом
-- править финансы: операции и планы — только своих проектов (без общих расходов и зарплат); закрытые месяцы —
-- не видит и не трогает; счета и настройки — видит, но не меняет. Остальные — как раньше.
-- «Отказано» засчитывается только при отказе в правах (SQLSTATE 42501), а не при любой ошибке.
--
-- Посчитано на бумаге. Агентство G1, проекты P1 (в нём состоит «Свои проекты») и P2.
--   Операции G1 (5): оплата P1 5 000 000, расход P1 700 000, оплата P2 3 000 000, зарплата Инженеру 4 000 000
--     (сотрудник, без проекта), аренда 2 500 000 (без проекта). G2 — 1.
--   Планы G1 (3): поступление P1, поступление P2 3 000 000, зарплата Инженера (без проекта). G2 — 1.
--   Закрытые месяцы: G1 — ноябрь (выплаты владельцам), G2 — 1. Счета: G1 — «Карта» (остаток на начало 0), G2 — 1.
--   Настройки: G1 — владельцам 40%, G2 — 50%.
-- Видно «операции G1/G2 · планы G1/G2 · месяцы G1/G2»:
--   владелец G1, сотрудник с областью «все», директор (обходит область) — 5/0 · 3/0 · 1/0;
--   без права на финансы и клиент — 0/0 · 0/0 · 0/0; «свои проекты» — 2/0 · 1/0 · 0/0;
--   владелец G2 — 0/1 · 0/1 · 0/1; суперадмин — 5/1 · 3/1 · 1/1.
-- Запись «своих проектов»: + расход P1 «Такси» (операций у него 3) и его отмена; + план P1 «Такси» на 200 (планов 2);
--   всё остальное — отказ или 0 строк. Итог глазами владельца: операций 6 («Такси» отменён), P2 — 3 000 000,
--   аренда 2 500 000; планов 4, план P2 — 3 000 000; ноябрь не отменён; владельцам 40%; остаток на начало 0.
create or replace function public.t_fo(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t_fo(text, boolean, text) to authenticated, anon;
/* отказ именно в правах: правило строк или снятые права; любая другая ошибка — не «отказано» */
create or replace function public.t_denied(q text) returns boolean language plpgsql as $$
begin execute q; return false; exception when insufficient_privilege then return true; when others then return false; end $$;
grant execute on function public.t_denied(text) to authenticated, anon;
/* сколько строк изменила правка — 0, если правило строк её не пустило */
create or replace function public.t_rows(q text) returns integer language plpgsql as $$
declare n integer; begin execute q; get diagnostics n = row_count; return n; end $$;
grant execute on function public.t_rows(text) to authenticated, anon;
truncate public._results;

insert into agencies values ('91000000-0000-0000-0000-0000000000a1', 'G1'), ('92000000-0000-0000-0000-0000000000a2', 'G2');
insert into profiles (id, agency_id, role, full_name, permissions) values
  ('00000000-0000-0000-0000-0000000e00a1', '91000000-0000-0000-0000-0000000000a1', 'agency_owner', 'Владелец', '{}'),
  ('00000000-0000-0000-0000-0000000e00a2', '91000000-0000-0000-0000-0000000000a1', 'member', 'Смотрит финансы', '{"finance":{"view":true}}'),
  ('00000000-0000-0000-0000-0000000e00a4', '91000000-0000-0000-0000-0000000000a1', 'member', 'Без финансов', '{"projects":{"view":true}}'),
  ('00000000-0000-0000-0000-0000000e00a5', '91000000-0000-0000-0000-0000000000a1', 'client', 'Клиент', '{}'),
  ('00000000-0000-0000-0000-0000000e00a6', '91000000-0000-0000-0000-0000000000a1', 'member', 'Свои проекты', '{"finance":{"view":true,"edit":true},"projects":{"view":true,"scope":"assigned"}}'),
  ('00000000-0000-0000-0000-0000000e00b1', '92000000-0000-0000-0000-0000000000a2', 'agency_owner', 'Чужой владелец', '{}'),
  ('00000000-0000-0000-0000-0000000e00b2', '92000000-0000-0000-0000-0000000000a2', 'superadmin', 'Супер', '{}');
insert into profiles (id, agency_id, role, full_name, permissions, is_director) values
  ('00000000-0000-0000-0000-0000000e00a7', '91000000-0000-0000-0000-0000000000a1', 'member', 'Директор', '{"finance":{"view":true},"projects":{"view":true,"scope":"assigned"}}', true);
insert into project_members (project_id, member_id) values ('91000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000e00a6');
insert into fin_ops (agency_id, op_date, kind, amount, project_id, member_id, category) values
  ('91000000-0000-0000-0000-0000000000a1', '2026-12-03', 'income', 5000000, '91000000-0000-0000-0000-0000000000f1', null, 'Оплата'),
  ('91000000-0000-0000-0000-0000000000a1', '2026-12-04', 'expense', 700000, '91000000-0000-0000-0000-0000000000f1', null, 'Съёмка'),
  ('91000000-0000-0000-0000-0000000000a1', '2026-12-05', 'income', 3000000, '91000000-0000-0000-0000-0000000000f2', null, 'Оплата P2'),
  ('91000000-0000-0000-0000-0000000000a1', '2026-12-05', 'expense', 4000000, null, '00000000-0000-0000-0000-0000000e00a2', 'Зарплаты'),
  ('91000000-0000-0000-0000-0000000000a1', '2026-12-06', 'expense', 2500000, null, null, 'Аренда'),
  ('92000000-0000-0000-0000-0000000000a2', '2026-12-06', 'income', 1000000, null, null, 'Оплата');
insert into fin_plans (agency_id, flow, title, amount, every, day_of_month, project_id, member_id, category) values
  ('91000000-0000-0000-0000-0000000000a1', 'in', 'P1', 5000000, 'month', 3, '91000000-0000-0000-0000-0000000000f1', null, null),
  ('91000000-0000-0000-0000-0000000000a1', 'in', 'P2', 3000000, 'month', 5, '91000000-0000-0000-0000-0000000000f2', null, null),
  ('91000000-0000-0000-0000-0000000000a1', 'out', 'Зарплата Инженера', 4000000, 'month', 5, null, '00000000-0000-0000-0000-0000000e00a2', 'Зарплаты'),
  ('92000000-0000-0000-0000-0000000000a2', 'out', 'Аренда', 1000000, 'month', 1, null, null, 'Аренда');
insert into fin_months (agency_id, period, income, expense, rest, distributed) values
  ('91000000-0000-0000-0000-0000000000a1', '2026-11-01', 45000000, 25000000, 20000000, '{"rows":[{"name":"Нур-Ислам","amount":4800000}]}'),
  ('92000000-0000-0000-0000-0000000000a2', '2026-11-01', 9000000, 6000000, 3000000, '{}');
insert into fin_accounts (agency_id, name, kind, opening_balance) values
  ('91000000-0000-0000-0000-0000000000a1', 'Карта', 'card', 0), ('92000000-0000-0000-0000-0000000000a2', 'Касса', 'cash', 0);
insert into fin_settings (agency_id, owners_pct) values ('91000000-0000-0000-0000-0000000000a1', 40), ('92000000-0000-0000-0000-0000000000a2', 50);

create or replace function pg_temp.seen() returns text language sql as $$
  select (select count(*) from public.fin_ops where agency_id = '91000000-0000-0000-0000-0000000000a1')::text || '/'
      || (select count(*) from public.fin_ops where agency_id = '92000000-0000-0000-0000-0000000000a2')::text || ' · '
      || (select count(*) from public.fin_plans where agency_id = '91000000-0000-0000-0000-0000000000a1')::text || '/'
      || (select count(*) from public.fin_plans where agency_id = '92000000-0000-0000-0000-0000000000a2')::text || ' · '
      || (select count(*) from public.fin_months where agency_id = '91000000-0000-0000-0000-0000000000a1')::text || '/'
      || (select count(*) from public.fin_months where agency_id = '92000000-0000-0000-0000-0000000000a2')::text $$;
create or replace function pg_temp.as_user(p uuid) returns void language sql as $$
  select set_config('request.jwt.claim.sub', p::text, false) $$;
create or replace function pg_temp.op(cat text) returns text language sql as $$
  select amount::text || case when voided_at is null then '' else ' отменён' end from public.fin_ops where category = cat $$;

set role authenticated;
-- ─── чтение ───
select pg_temp.as_user('00000000-0000-0000-0000-0000000e00a1');
select t_fo('владелец видит всё своё (5 · 3 · 1) и не видит чужое', pg_temp.seen() = '5/0 · 3/0 · 1/0', pg_temp.seen());
select pg_temp.as_user('00000000-0000-0000-0000-0000000e00a2');
select t_fo('сотрудник с правом на финансы и областью «все» видит всё агентство (5 · 3 · 1)', pg_temp.seen() = '5/0 · 3/0 · 1/0', pg_temp.seen());
select pg_temp.as_user('00000000-0000-0000-0000-0000000e00a4');
select t_fo('сотрудник без права на финансы — ничего', pg_temp.seen() = '0/0 · 0/0 · 0/0', pg_temp.seen());
select pg_temp.as_user('00000000-0000-0000-0000-0000000e00a5');
select t_fo('клиент — ничего', pg_temp.seen() = '0/0 · 0/0 · 0/0', pg_temp.seen());
select pg_temp.as_user('00000000-0000-0000-0000-0000000e00a6');
select t_fo('«свои проекты» видит только свой проект (2 операции, 1 план) и не видит закрытых месяцев', pg_temp.seen() = '2/0 · 1/0 · 0/0', pg_temp.seen());
select t_fo('«свои проекты» не видит зарплат: ни выплаты сотруднику, ни плана зарплаты, ни выплат владельцам',
  (select count(*) from public.fin_ops where member_id is not null) = 0 and (select count(*) from public.fin_plans where member_id is not null) = 0
  and (select count(*) from public.fin_months) = 0);
select t_fo('«свои проекты» видит счета и настройки агентства (их названия нужны его экрану)',
  (select count(*) from public.fin_accounts) = 1 and (select count(*) from public.fin_settings) = 1);
select pg_temp.as_user('00000000-0000-0000-0000-0000000e00a7');
select t_fo('директор с правом на финансы обходит область проектов, как во всём кабинете (5 · 3 · 1)', pg_temp.seen() = '5/0 · 3/0 · 1/0', pg_temp.seen());
select pg_temp.as_user('00000000-0000-0000-0000-0000000e00b1');
select t_fo('владелец другого агентства видит только своё (1 · 1 · 1)', pg_temp.seen() = '0/1 · 0/1 · 0/1', pg_temp.seen());
select pg_temp.as_user('00000000-0000-0000-0000-0000000e00b2');
select t_fo('суперадмин видит всё (5/1 · 3/1 · 1/1)', pg_temp.seen() = '5/1 · 3/1 · 1/1', pg_temp.seen());

-- ─── запись «своих проектов» ───
select pg_temp.as_user('00000000-0000-0000-0000-0000000e00a6');
insert into public.fin_ops (agency_id, op_date, kind, amount, project_id, category)
  values ('91000000-0000-0000-0000-0000000000a1', '2026-12-07', 'expense', 100000, '91000000-0000-0000-0000-0000000000f1', 'Такси');
select t_fo('«свои проекты» записывает расход своего проекта (видит 3 операции)', pg_temp.seen() = '3/0 · 1/0 · 0/0', pg_temp.seen());
select t_fo('«свои проекты» отменяет свою операцию (1 строка)',
  t_rows($q$update public.fin_ops set voided_at = now() where category = 'Такси'$q$) = 1);
select t_fo('«свои проекты» не записывает расход чужого проекта',
  t_denied($q$insert into public.fin_ops (agency_id, op_date, kind, amount, project_id) values ('91000000-0000-0000-0000-0000000000a1', '2026-12-07', 'expense', 1, '91000000-0000-0000-0000-0000000000f2')$q$));
select t_fo('«свои проекты» не записывает общий расход агентства (без проекта)',
  t_denied($q$insert into public.fin_ops (agency_id, op_date, kind, amount) values ('91000000-0000-0000-0000-0000000000a1', '2026-12-07', 'expense', 1)$q$));
select t_fo('«свои проекты» не переносит свою операцию на чужой проект',
  t_denied($q$update public.fin_ops set project_id = '91000000-0000-0000-0000-0000000000f2' where category = 'Такси'$q$));
select t_fo('«свои проекты» не отвязывает свою операцию от проекта (не делает её общей)',
  t_denied($q$update public.fin_ops set project_id = null where category = 'Такси'$q$));
select t_fo('«свои проекты» не уносит операцию в другое агентство',
  t_denied($q$update public.fin_ops set agency_id = '92000000-0000-0000-0000-0000000000a2' where category = 'Такси'$q$));
select t_fo('«свои проекты» не трогает операции чужого проекта и общие (0 строк)',
  t_rows($q$update public.fin_ops set amount = 1 where category in ('Оплата P2', 'Аренда', 'Зарплаты')$q$) = 0);
insert into public.fin_plans (agency_id, flow, title, amount, every, day_of_month, project_id)
  values ('91000000-0000-0000-0000-0000000000a1', 'out', 'Такси', 100, 'month', 7, '91000000-0000-0000-0000-0000000000f1');
select t_fo('«свои проекты» заводит план своего проекта (видит 2 плана) и правит его (1 строка)',
  pg_temp.seen() = '3/0 · 2/0 · 0/0' and t_rows($q$update public.fin_plans set amount = 200 where title = 'Такси'$q$) = 1, pg_temp.seen());
select t_fo('«свои проекты» не заводит план без своего проекта',
  t_denied($q$insert into public.fin_plans (agency_id, flow, title, amount, every, day_of_month, category) values ('91000000-0000-0000-0000-0000000000a1', 'out', 'x', 1, 'month', 1, 'Зарплаты')$q$));
select t_fo('«свои проекты» не трогает план чужого проекта (0 строк) и не удаляет даже свой (0 строк — снимают в архив)',
  t_rows($q$update public.fin_plans set amount = 1 where title = 'P2'$q$) = 0 and t_rows($q$delete from public.fin_plans where title = 'Такси'$q$) = 0);
select t_fo('«свои проекты» не закрывает месяц',
  t_denied($q$insert into public.fin_months (agency_id, period, income, expense, rest) values ('91000000-0000-0000-0000-0000000000a1', '2026-12-01', 1, 1, 0)$q$));
select t_fo('«свои проекты» не отменяет распределение (0 строк): иначе месяц «не распределён», а выплаты в силе',
  t_rows($q$update public.fin_months set undone_at = now()$q$) = 0);
select t_fo('«свои проекты» не меняет доли (0 строк) и остаток счёта на начало (0 строк)',
  t_rows($q$update public.fin_settings set owners_pct = 99$q$) = 0 and t_rows($q$update public.fin_accounts set opening_balance = 999$q$) = 0);
select t_fo('«свои проекты» не заводит счёт',
  t_denied($q$insert into public.fin_accounts (agency_id, name, kind) values ('91000000-0000-0000-0000-0000000000a1', 'Моя', 'card')$q$));

select pg_temp.as_user('00000000-0000-0000-0000-0000000e00a1');
select t_fo('глазами владельца после «своих проектов»: операций 6, «Такси» отменён, P2 — 3 000 000, аренда 2 500 000',
  pg_temp.seen() = '6/0 · 4/0 · 1/0' and pg_temp.op('Такси') = '100000 отменён' and pg_temp.op('Оплата P2') = '3000000' and pg_temp.op('Аренда') = '2500000',
  pg_temp.seen() || ' · ' || coalesce(pg_temp.op('Такси'), '∅') || ' · ' || coalesce(pg_temp.op('Оплата P2'), '∅') || ' · ' || coalesce(pg_temp.op('Аренда'), '∅'));
select t_fo('…план «Такси» на 200 на месте, план P2 — 3 000 000, ноябрь не отменён, владельцам 40%, остаток на начало 0',
  (select amount from public.fin_plans where title = 'Такси') = 200 and (select amount from public.fin_plans where title = 'P2') = 3000000
  and (select undone_at from public.fin_months where agency_id = '91000000-0000-0000-0000-0000000000a1') is null
  and (select owners_pct from public.fin_settings where agency_id = '91000000-0000-0000-0000-0000000000a1') = 40
  and (select opening_balance from public.fin_accounts where agency_id = '91000000-0000-0000-0000-0000000000a1') = 0);

-- ─── запись остальных ───
insert into public.fin_ops (agency_id, op_date, kind, amount, category) values ('91000000-0000-0000-0000-0000000000a1', '2026-12-08', 'expense', 300000, 'Сервисы');
select t_fo('владелец пишет общий расход (7 операций) и правит аренду, доли, счёт и закрытый месяц (по 1 строке)',
  pg_temp.seen() = '7/0 · 4/0 · 1/0'
  and t_rows($q$update public.fin_ops set amount = 2600000 where category = 'Аренда'$q$) = 1
  and t_rows($q$update public.fin_settings set owners_pct = 45 where agency_id = '91000000-0000-0000-0000-0000000000a1'$q$) = 1
  and t_rows($q$update public.fin_accounts set opening_balance = 100 where agency_id = '91000000-0000-0000-0000-0000000000a1'$q$) = 1
  and t_rows($q$update public.fin_months set note = 'проверено' where agency_id = '91000000-0000-0000-0000-0000000000a1'$q$) = 1, pg_temp.seen());
insert into public.fin_settings (agency_id, owners_pct) values ('91000000-0000-0000-0000-0000000000a1', 46)
  on conflict (agency_id) do update set owners_pct = excluded.owners_pct;
select t_fo('владелец сохраняет доли так, как это делает кабинет (upsert): владельцам 46%',
  (select owners_pct from public.fin_settings where agency_id = '91000000-0000-0000-0000-0000000000a1') = 46);
select t_fo('владелец план не удаляет насовсем (0 строк — снимают в архив), операций и планов по-прежнему 7 и 4',
  t_rows($q$delete from public.fin_plans where title = 'P1'$q$) = 0 and pg_temp.seen() = '7/0 · 4/0 · 1/0', pg_temp.seen());
select pg_temp.as_user('00000000-0000-0000-0000-0000000e00a2');
select t_fo('сотрудник только с просмотром операцию не пишет и не правит (0 строк)',
  t_denied($q$insert into public.fin_ops (agency_id, op_date, kind, amount) values ('91000000-0000-0000-0000-0000000000a1', '2026-12-08', 'expense', 1)$q$)
  and t_rows($q$update public.fin_ops set amount = 1 where category = 'Аренда'$q$) = 0);
select pg_temp.as_user('00000000-0000-0000-0000-0000000e00a4');
select t_fo('сотрудник без права на финансы операцию не пишет',
  t_denied($q$insert into public.fin_ops (agency_id, op_date, kind, amount) values ('91000000-0000-0000-0000-0000000000a1', '2026-12-08', 'expense', 1)$q$));
select pg_temp.as_user('00000000-0000-0000-0000-0000000e00a5');
select t_fo('клиент операцию не пишет',
  t_denied($q$insert into public.fin_ops (agency_id, op_date, kind, amount) values ('91000000-0000-0000-0000-0000000000a1', '2026-12-08', 'expense', 1)$q$));
select pg_temp.as_user('00000000-0000-0000-0000-0000000e00b1');
select t_fo('владелец другого агентства в чужое не пишет и чужое не правит (0 строк)',
  t_denied($q$insert into public.fin_ops (agency_id, op_date, kind, amount) values ('91000000-0000-0000-0000-0000000000a1', '2026-12-08', 'expense', 1)$q$)
  and t_rows($q$update public.fin_ops set amount = 1 where category = 'Аренда'$q$) = 0);
select pg_temp.as_user('00000000-0000-0000-0000-0000000e00a1');
select t_fo('после попыток остальных аренда — 2 600 000, операций 7', pg_temp.op('Аренда') = '2600000' and pg_temp.seen() = '7/0 · 4/0 · 1/0',
  coalesce(pg_temp.op('Аренда'), '∅') || ' · ' || pg_temp.seen());
reset role;

set role anon; select set_config('request.jwt.claim.sub', '', false);
select t_fo('аноним не читает ни операций, ни планов, ни месяцев, ни счетов',
  t_denied($q$select count(*) from public.fin_ops$q$) and t_denied($q$select count(*) from public.fin_plans$q$)
  and t_denied($q$select count(*) from public.fin_months$q$) and t_denied($q$select count(*) from public.fin_accounts$q$));
select t_fo('аноним не пишет операцию',
  t_denied($q$insert into public.fin_ops (agency_id, op_date, kind, amount) values ('91000000-0000-0000-0000-0000000000a1', '2026-12-08', 'expense', 1)$q$));
reset role;

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
