-- Месячная история денег агентства (fin_snapshots): читает тот, кому открыты финансы; пишет тот, кто их правит;
-- клиент, сотрудник без права на финансы, чужое агентство и аноним — ничего. Удаляет только суперадмин.
-- Посчитано на бумаге: у агентства F1 два снимка (октябрь, ноябрь), у F2 один (ноябрь). Видно «F1/F2»:
--   владелец F1 — 2/0; сотрудник с просмотром финансов — 2/0; с правом править — 2/0; без права — 0/0;
--   клиент F1 — 0/0; владелец F2 — 0/1; суперадмин — 2/1 (до записи декабря);
--   правит финансы, но открыты только свои проекты — 0/0; директор без права на финансы — 0/0
--   (как в остальных таблицах финансов).
create or replace function public.t_fs(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t_fs(text, boolean, text) to authenticated, anon;
grant execute on function public.refused(text) to anon;
truncate public._results;

insert into agencies values ('f1000000-0000-0000-0000-0000000000a1', 'F1'), ('f2000000-0000-0000-0000-0000000000a2', 'F2');
insert into profiles (id, agency_id, role, full_name, permissions) values
  ('00000000-0000-0000-0000-0000000f00a1', 'f1000000-0000-0000-0000-0000000000a1', 'agency_owner', 'Владелец', '{}'),
  ('00000000-0000-0000-0000-0000000f00a2', 'f1000000-0000-0000-0000-0000000000a1', 'member', 'Смотрит финансы', '{"finance":{"view":true}}'),
  ('00000000-0000-0000-0000-0000000f00a3', 'f1000000-0000-0000-0000-0000000000a1', 'member', 'Правит финансы', '{"finance":{"view":true,"edit":true}}'),
  ('00000000-0000-0000-0000-0000000f00a4', 'f1000000-0000-0000-0000-0000000000a1', 'member', 'Без финансов', '{"projects":{"view":true}}'),
  ('00000000-0000-0000-0000-0000000f00a5', 'f1000000-0000-0000-0000-0000000000a1', 'client', 'Клиент', '{}'),
  ('00000000-0000-0000-0000-0000000f00a6', 'f1000000-0000-0000-0000-0000000000a1', 'member', 'Свои проекты', '{"finance":{"view":true,"edit":true},"projects":{"view":true,"scope":"assigned"}}'),
  ('00000000-0000-0000-0000-0000000f00b1', 'f2000000-0000-0000-0000-0000000000a2', 'agency_owner', 'Чужой владелец', '{}'),
  ('00000000-0000-0000-0000-0000000f00b2', 'f2000000-0000-0000-0000-0000000000a2', 'superadmin', 'Супер', '{}');
insert into profiles (id, agency_id, role, full_name, permissions, is_director) values
  ('00000000-0000-0000-0000-0000000f00a7', 'f1000000-0000-0000-0000-0000000000a1', 'member', 'Директор', '{}', true);
insert into fin_snapshots (agency_id, period, mrr, profit) values
  ('f1000000-0000-0000-0000-0000000000a1', '2026-10-01', 40000000, 20000000),
  ('f1000000-0000-0000-0000-0000000000a1', '2026-11-01', 45000000, 22000000),
  ('f2000000-0000-0000-0000-0000000000a2', '2026-11-01', 9000000, 3000000);

create or replace function pg_temp.seen() returns text language sql as $$
  select (select count(*) from public.fin_snapshots where agency_id = 'f1000000-0000-0000-0000-0000000000a1')::text || '/'
      || (select count(*) from public.fin_snapshots where agency_id = 'f2000000-0000-0000-0000-0000000000a2')::text $$;
create or replace function pg_temp.as_user(p uuid) returns void language sql as $$
  select set_config('request.jwt.claim.sub', p::text, false) $$;
create or replace function pg_temp.nov() returns text language sql as $$
  select mrr::bigint::text from public.fin_snapshots where agency_id = 'f1000000-0000-0000-0000-0000000000a1' and period = '2026-11-01' $$;

set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000f00a1');
select t_fs('владелец видит историю своего агентства (2) и не видит чужую', pg_temp.seen() = '2/0', pg_temp.seen());
select pg_temp.as_user('00000000-0000-0000-0000-0000000f00a2');
select t_fs('сотрудник с просмотром финансов видит историю (2)', pg_temp.seen() = '2/0', pg_temp.seen());
select pg_temp.as_user('00000000-0000-0000-0000-0000000f00a4');
select t_fs('сотрудник без права на финансы истории не видит', pg_temp.seen() = '0/0', pg_temp.seen());
select pg_temp.as_user('00000000-0000-0000-0000-0000000f00a5');
select t_fs('клиент агентства историю прибыли не видит', pg_temp.seen() = '0/0', pg_temp.seen());
select pg_temp.as_user('00000000-0000-0000-0000-0000000f00a6');
select t_fs('сотруднику со своими проектами агентская история не видна, даже с правом на финансы', pg_temp.seen() = '0/0', pg_temp.seen());
select pg_temp.as_user('00000000-0000-0000-0000-0000000f00a7');
select t_fs('директор без права на финансы истории не видит — как остальные таблицы финансов', pg_temp.seen() = '0/0', pg_temp.seen());
select pg_temp.as_user('00000000-0000-0000-0000-0000000f00b1');
select t_fs('владелец другого агентства видит только свою (1)', pg_temp.seen() = '0/1', pg_temp.seen());
select pg_temp.as_user('00000000-0000-0000-0000-0000000f00b2');
select t_fs('суперадмин видит всё (2 и 1)', pg_temp.seen() = '2/1', pg_temp.seen());

-- запись
select pg_temp.as_user('00000000-0000-0000-0000-0000000f00a2');
select t_fs('сотрудник только с просмотром снимок не пишет',
  refused($q$insert into public.fin_snapshots (agency_id, period, mrr) values ('f1000000-0000-0000-0000-0000000000a1', '2026-12-01', 1)$q$));
select pg_temp.as_user('00000000-0000-0000-0000-0000000f00a5');
select t_fs('клиент снимок не пишет', refused($q$insert into public.fin_snapshots (agency_id, period, mrr) values ('f1000000-0000-0000-0000-0000000000a1', '2026-12-01', 1)$q$));
update public.fin_snapshots set mrr = 1 where agency_id = 'f1000000-0000-0000-0000-0000000000a1';
delete from public.fin_snapshots where agency_id = 'f1000000-0000-0000-0000-0000000000a1';
select pg_temp.as_user('00000000-0000-0000-0000-0000000f00a4');
update public.fin_snapshots set mrr = 1 where agency_id = 'f1000000-0000-0000-0000-0000000000a1';
select pg_temp.as_user('00000000-0000-0000-0000-0000000f00a6');
select t_fs('сотрудник со своими проектами агентский снимок не пишет — его сумма затёрла бы агентскую',
  refused($q$insert into public.fin_snapshots (agency_id, period, mrr) values ('f1000000-0000-0000-0000-0000000000a1', '2026-12-01', 1)$q$));
update public.fin_snapshots set mrr = 1 where agency_id = 'f1000000-0000-0000-0000-0000000000a1';
select pg_temp.as_user('00000000-0000-0000-0000-0000000f00b1');
select t_fs('владелец другого агентства в чужую историю не пишет',
  refused($q$insert into public.fin_snapshots (agency_id, period, mrr) values ('f1000000-0000-0000-0000-0000000000a1', '2026-12-01', 1)$q$));
select pg_temp.as_user('00000000-0000-0000-0000-0000000f00a1');
select t_fs('после попыток клиента, сотрудника без права и со своими проектами история цела: 2 снимка, ноябрь 45 000 000',
  pg_temp.seen() = '2/0' and pg_temp.nov() = '45000000', pg_temp.seen() || ' · ' || coalesce(pg_temp.nov(), '∅'));

select pg_temp.as_user('00000000-0000-0000-0000-0000000f00a3');
insert into public.fin_snapshots (agency_id, period, mrr) values ('f1000000-0000-0000-0000-0000000000a1', '2026-12-01', 50000000);
update public.fin_snapshots set mrr = 46000000 where agency_id = 'f1000000-0000-0000-0000-0000000000a1' and period = '2026-11-01';
select t_fs('сотрудник с правом править финансы пишет снимок декабря и правит ноябрь (3 снимка, ноябрь 46 000 000)',
  pg_temp.seen() = '3/0' and pg_temp.nov() = '46000000', pg_temp.seen() || ' · ' || coalesce(pg_temp.nov(), '∅'));
/* так кабинет пишет снимок на самом деле — upsert по (агентство, месяц) */
insert into public.fin_snapshots (agency_id, period, mrr) values ('f1000000-0000-0000-0000-0000000000a1', '2026-12-01', 51000000)
  on conflict (agency_id, period) do update set mrr = excluded.mrr;
select t_fs('upsert редактора (как пишет кабинет): декабрь обновлён до 51 000 000, снимков по-прежнему 3',
  pg_temp.seen() = '3/0' and (select mrr::bigint from public.fin_snapshots where agency_id = 'f1000000-0000-0000-0000-0000000000a1' and period = '2026-12-01') = 51000000);
delete from public.fin_snapshots where agency_id = 'f1000000-0000-0000-0000-0000000000a1';
select t_fs('редактор историю не удаляет (по-прежнему 3)', pg_temp.seen() = '3/0', pg_temp.seen());
select t_fs('и не уносит снимок в чужое агентство',
  refused($q$update public.fin_snapshots set agency_id = 'f2000000-0000-0000-0000-0000000000a2' where agency_id = 'f1000000-0000-0000-0000-0000000000a1'$q$));
select pg_temp.as_user('00000000-0000-0000-0000-0000000f00a1');
update public.fin_snapshots set mrr = 47000000 where agency_id = 'f1000000-0000-0000-0000-0000000000a1' and period = '2026-11-01';
delete from public.fin_snapshots where agency_id = 'f1000000-0000-0000-0000-0000000000a1';
select t_fs('владелец правит снимок (ноябрь 47 000 000), но удалить историю не может (по-прежнему 3)',
  pg_temp.seen() = '3/0' and pg_temp.nov() = '47000000', pg_temp.seen() || ' · ' || coalesce(pg_temp.nov(), '∅'));
reset role;

set role anon; select set_config('request.jwt.claim.sub', '', false);
select t_fs('аноним историю не читает', refused($q$select count(*) from public.fin_snapshots$q$));
reset role;

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
