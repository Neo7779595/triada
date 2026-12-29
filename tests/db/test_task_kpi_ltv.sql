-- KPI на LTV: кто какие суммы видит и сходится ли число с «Финансами». Данные откатываются.
begin;
create temp table _t(n serial, name text, ok boolean, got text) on commit drop;
grant all on _t to authenticated, anon; grant usage on sequence _t_n_seq to authenticated, anon;
create function pg_temp.t(name text, ok boolean, got text default null) returns void language sql as
  $$ insert into _t(name, ok, got) values (name, coalesce(ok, false), got) $$;
create function pg_temp.err(q text) returns text language plpgsql as
  $$ declare x text; n int; begin execute q; get diagnostics n = row_count; return n::text; exception when others then return sqlerrm; end $$;
create function pg_temp.who(u text) returns void language sql as $$ select set_config('request.jwt.claim.sub', u, true) $$;
-- 01 владелец · 02 менеджер А · 03 менеджер Б · 04 сотрудник · 05 с «Финансами» · 06 директор без «Финансов» · 07 клиент · 08 уволенный менеджер · 11 чужое агентство
create function pg_temp.u(n text) returns text language sql immutable as $$ select '7a000000-0000-0000-0000-0000000000' || n $$;
create function pg_temp.ltv(n text, d text default null) returns bigint language sql as $$ select coalesce(sum(got), -1)::bigint from kpi_ltv(array[pg_temp.u(n)::uuid], d::date) $$;

insert into agencies (id, name) values ('7a000000-0000-0000-0000-00000000000a', 'LT-A'), ('7a000000-0000-0000-0000-00000000000b', 'LT-B');
insert into profiles (id, agency_id, role, is_director, permissions, archived_at) values
  (pg_temp.u('01')::uuid, '7a000000-0000-0000-0000-00000000000a', 'agency_owner', false, '{}', null),
  (pg_temp.u('02')::uuid, '7a000000-0000-0000-0000-00000000000a', 'member', false, '{"projects":{"view":true,"edit":true}}', null),
  (pg_temp.u('03')::uuid, '7a000000-0000-0000-0000-00000000000a', 'member', false, '{"projects":{"view":true,"edit":true}}', null),
  (pg_temp.u('04')::uuid, '7a000000-0000-0000-0000-00000000000a', 'member', false, '{"kpi":{"view":true}}', null),
  (pg_temp.u('05')::uuid, '7a000000-0000-0000-0000-00000000000a', 'member', false, '{"finance":{"view":true}}', null),
  (pg_temp.u('06')::uuid, '7a000000-0000-0000-0000-00000000000a', 'member', true, '{"kpi":{"view":true,"edit":true}}', null),
  (pg_temp.u('07')::uuid, '7a000000-0000-0000-0000-00000000000a', 'client', false, '{}', null),
  (pg_temp.u('08')::uuid, '7a000000-0000-0000-0000-00000000000a', 'member', false, '{"projects":{"view":true}}', now()),
  (pg_temp.u('11')::uuid, '7a000000-0000-0000-0000-00000000000b', 'agency_owner', false, '{}', null);
insert into projects (id, agency_id, client_id, name, lead_id, leads) values
  ('7a100000-0000-0000-0000-000000000001', '7a000000-0000-0000-0000-00000000000a', pg_temp.u('07')::uuid, 'DeTroyd Smart', pg_temp.u('02')::uuid, to_jsonb(array[pg_temp.u('02'), pg_temp.u('03')])),
  ('7a100000-0000-0000-0000-000000000002', '7a000000-0000-0000-0000-00000000000a', null, 'DeTroyd System', pg_temp.u('02')::uuid, null),
  ('7a100000-0000-0000-0000-000000000003', '7a000000-0000-0000-0000-00000000000a', null, 'DTR SYSTEM', pg_temp.u('03')::uuid, null),
  ('7a100000-0000-0000-0000-000000000004', '7a000000-0000-0000-0000-00000000000a', null, 'DTR SYSTEM', pg_temp.u('08')::uuid, null);
insert into fin_ops (agency_id, project_id, kind, amount, op_date, voided_at) values
  ('7a000000-0000-0000-0000-00000000000a', '7a100000-0000-0000-0000-000000000001', 'income',     5000000, '2026-03-10', null),
  ('7a000000-0000-0000-0000-00000000000a', '7a100000-0000-0000-0000-000000000001', 'prepay',     2000000, '2026-05-10', null),
  ('7a000000-0000-0000-0000-00000000000a', '7a100000-0000-0000-0000-000000000001', 'refund_out',  500000, '2026-06-10', null),
  ('7a000000-0000-0000-0000-00000000000a', '7a100000-0000-0000-0000-000000000001', 'expense',     900000, '2026-06-11', null),   -- расход LTV не уменьшает
  ('7a000000-0000-0000-0000-00000000000a', '7a100000-0000-0000-0000-000000000001', 'income',     7000000, '2026-06-12', now()),  -- отменена
  ('7a000000-0000-0000-0000-00000000000a', '7a100000-0000-0000-0000-000000000001', 'income',     8000000, '2099-01-01', null),   -- ещё не наступила
  ('7a000000-0000-0000-0000-00000000000a', null,                                   'income',     3000000, '2026-06-12', null),   -- без проекта
  ('7a000000-0000-0000-0000-00000000000a', '7a100000-0000-0000-0000-000000000003', 'income',     1000000, '2026-04-01', null),
  ('7a000000-0000-0000-0000-00000000000a', '7a100000-0000-0000-0000-000000000004', 'income',      400000, '2026-04-01', null);
insert into kpi_periods (id, agency_id, name, kind, start_date, end_date) values ('7a200000-0000-0000-0000-000000000001', '7a000000-0000-0000-0000-00000000000a', 'П', 'custom', '2026-06-01', '2026-12-31');
create function pg_temp.goal(who text, key text default 'ltv', kind text default 'member') returns text language sql as
  $$ select format('insert into kpi_targets(agency_id,period_id,scope_kind,scope_id,metric_key,target) values (%L,%L,%L,%L,%L,9000000)', '7a000000-0000-0000-0000-00000000000a', '7a200000-0000-0000-0000-000000000001', kind, pg_temp.u(who), key) $$;

set local role authenticated;
select pg_temp.who(pg_temp.u('01'));
select pg_temp.t('владелец: 5 000 000 + 2 000 000 − 500 000, без расхода, отменённой, будущей и чужой', pg_temp.ltv('02') = 6500000, pg_temp.ltv('02')::text);
select pg_temp.t('второй менеджер того же проекта получает только свой проект', pg_temp.ltv('03') = 1000000, pg_temp.ltv('03')::text);
select pg_temp.t('на 31 мая возврата ещё не было', pg_temp.ltv('02', '2026-05-31') = 7000000, pg_temp.ltv('02', '2026-05-31')::text);
select pg_temp.t('проект без оплат назван, а не спрятан', (select count(*) = 1 and bool_and(got = 0) from kpi_ltv(array[pg_temp.u('02')::uuid]) where not paid));
select pg_temp.t('сходится с журналом «Финансов» по всем проектам', (select sum(got) from kpi_ltv(array(select id from profiles))) = (select sum(case kind when 'refund_out' then -amount else amount end) from fin_ops where project_id is not null and voided_at is null and kind in ('income','prepay','refund_out') and op_date <= current_date));
select pg_temp.t('владелец ставит цель по LTV', pg_temp.err(pg_temp.goal('02')) = '1', pg_temp.err(pg_temp.goal('03')));
select pg_temp.t('цель по LTV — только на человека', pg_temp.err(pg_temp.goal('02', 'ltv', 'project')) like '%row-level security%');
select pg_temp.t('владелец ставит финансовую цель на проект', pg_temp.err(replace(pg_temp.goal('02', 'fin_income', 'project'), pg_temp.u('02'), '7a100000-0000-0000-0000-000000000001')) = '1');
select pg_temp.t('обычная цель ставится как раньше', pg_temp.err(pg_temp.goal('02', 'vyrabotka')) = '1');

select pg_temp.who(pg_temp.u('02'));
select pg_temp.t('менеджер видит LTV своих проектов', pg_temp.ltv('02') = 6500000, pg_temp.ltv('02')::text);
reset role;
insert into project_members (project_id, member_id) values ('7a100000-0000-0000-0000-000000000001', pg_temp.u('02')::uuid);
update profiles set permissions = jsonb_set(permissions, '{projects,scope}', '"assigned"') where id = pg_temp.u('02')::uuid;
set local role authenticated;
select pg_temp.t('открытый проект назван, закрытый для него — без названия, сумма та же', not rls_scope_all() and pg_temp.ltv('02') = 6500000
  and (select string_agg(project, '|' order by project) from kpi_ltv(array[pg_temp.u('02')::uuid])) = 'DeTroyd Smart|Проект, закрытый для вас', (select string_agg(project, '|' order by project) from kpi_ltv(array[pg_temp.u('02')::uuid])) || ' ' || rls_scope_all());
reset role; update profiles set permissions = permissions #- '{projects,scope}' where id = pg_temp.u('02')::uuid; delete from project_members where member_id = pg_temp.u('02')::uuid; set local role authenticated;
select pg_temp.t('но не чужих', pg_temp.ltv('03') = -1, pg_temp.ltv('03')::text);
select pg_temp.t('перебором дат журнал не восстановить: на любой прошлый день — сегодняшний итог', pg_temp.ltv('02', '2026-03-10') = 6500000 and pg_temp.ltv('02', '2026-05-31') = 6500000, pg_temp.ltv('02', '2026-05-31')::text);
select pg_temp.t('назначить главным себя в чужом проекте нельзя', pg_temp.err('update projects set lead_id = ''' || pg_temp.u('02') || ''' where id = ''7a100000-0000-0000-0000-000000000003''') like '%only by agency owner%' and pg_temp.ltv('02') = 6500000, pg_temp.err('update projects set lead_id = ''' || pg_temp.u('02') || ''' where id = ''7a100000-0000-0000-0000-000000000003''') || ' ' || pg_temp.ltv('02'));
select pg_temp.t('сам журнал «Финансов» ему закрыт', (select count(*) from fin_ops) = 0);
select pg_temp.t('свою цель по LTV видит, чужую — нет', (select count(*) = 1 and bool_and(scope_id = auth.uid()) from kpi_targets where metric_key = 'ltv'));
select pg_temp.t('поднять себе цель не может', pg_temp.err('update kpi_targets set target = 1 where metric_key = ''ltv''') in ('0') , pg_temp.err('update kpi_targets set target = 1 where metric_key = ''ltv'''));
select pg_temp.t('и удалить', pg_temp.err('delete from kpi_targets where metric_key = ''ltv''') = '0');
select pg_temp.t('и поставить', pg_temp.err(pg_temp.goal('02')) like '%row-level security%');

select pg_temp.who(pg_temp.u('04'));
select pg_temp.t('финансовые цели закрыты без «Финансов»', (select count(*) from kpi_targets where metric_key like 'fin%') = 0);
select pg_temp.t('другой сотрудник: ни сумм, ни целей по LTV', pg_temp.ltv('02') = -1 and (select count(*) from kpi_targets where metric_key = 'ltv') = 0);
select pg_temp.t('обычные цели видит как раньше', (select count(*) from kpi_targets where metric_key = 'vyrabotka') = 1);
select pg_temp.who(pg_temp.u('05'));
select pg_temp.t('у кого открыты все «Финансы» — видит суммы и цели', pg_temp.ltv('02') = 6500000 and (select count(*) from kpi_targets where metric_key = 'ltv') = 2);
select pg_temp.t('и финансовую цель проекта', (select count(*) from kpi_targets where metric_key like 'fin%') = 1);
select pg_temp.who(pg_temp.u('06'));
select pg_temp.t('директор без «Финансов» сумм не видит', pg_temp.ltv('02') = -1 and (select count(*) from kpi_targets where metric_key = 'ltv') = 0);
select pg_temp.t('и цель по LTV не ставит, обычную — ставит', pg_temp.err(pg_temp.goal('04')) like '%row-level security%' and pg_temp.err(pg_temp.goal('04', 'vyrabotka')) = '1');
select pg_temp.t('директор без «Финансов» не удалит период с денежной целью', pg_temp.err('delete from kpi_periods where id = ''7a200000-0000-0000-0000-000000000001''') like '%kpi_money_period%', pg_temp.err('delete from kpi_periods where id = ''7a200000-0000-0000-0000-000000000001'''));
select pg_temp.t('и не сдвинет его даты', pg_temp.err('update kpi_periods set end_date = ''2026-06-02'' where id = ''7a200000-0000-0000-0000-000000000001''') like '%kpi_money_period%');
select pg_temp.t('а закрыть период может, как раньше', pg_temp.err('update kpi_periods set status = ''closed'' where id = ''7a200000-0000-0000-0000-000000000001''') = '1');
select pg_temp.t('обычную цель в денежную не превратить', pg_temp.err('update kpi_targets set metric_key = ''ltv'' where metric_key = ''vyrabotka''') ~ 'kpi_money_key|row-level security');
select pg_temp.who(pg_temp.u('01'));
select pg_temp.t('и владельцу денежную в обычную — тоже', pg_temp.err('update kpi_targets set metric_key = ''skorost'' where metric_key = ''ltv''') like '%kpi_money_key%');
select pg_temp.t('сумму цели владелец меняет', pg_temp.err('update kpi_targets set target = 9500000 where metric_key = ''ltv''') = '2');
select pg_temp.t('даты периода с деньгами владелец сдвигает', pg_temp.err('update kpi_periods set end_date = ''2026-05-31'', start_date = ''2026-05-01'' where id = ''7a200000-0000-0000-0000-000000000001''') = '1');
select pg_temp.who(pg_temp.u('02'));
select pg_temp.t('цель закончилась 31 мая — менеджер видит итог на этот день, и только на него', pg_temp.ltv('02', '2026-05-31') = 7000000 and pg_temp.ltv('02', '2026-05-30') = 6500000, pg_temp.ltv('02', '2026-05-31')::text);
-- чужое агентство ставит цель на нашего менеджера, чтобы он выбирал день
select pg_temp.who(pg_temp.u('11'));
select pg_temp.err('insert into kpi_periods (id, agency_id, name, kind, start_date, end_date) values (''7a200000-0000-0000-0000-0000000000b1'', ''7a000000-0000-0000-0000-00000000000b'', ''x'', ''custom'', ''2026-01-01'', ''2026-03-10'')');
select pg_temp.err('insert into kpi_targets (agency_id, period_id, scope_kind, scope_id, metric_key, target) values (''7a000000-0000-0000-0000-00000000000b'', ''7a200000-0000-0000-0000-0000000000b1'', ''member'', ''' || pg_temp.u('02') || ''', ''ltv'', 1)');
select pg_temp.who(pg_temp.u('02'));
select pg_temp.t('цель из чужого агентства день не открывает', pg_temp.ltv('02', '2026-03-10') = 6500000, pg_temp.ltv('02', '2026-03-10')::text);
select pg_temp.who(pg_temp.u('11'));
select pg_temp.err('delete from kpi_periods where id = ''7a200000-0000-0000-0000-0000000000b1''');
-- финансовые цели агентства (KPI по финансам): только тем, кому открыты все «Финансы»
select pg_temp.who(pg_temp.u('01'));
select pg_temp.t('владелец ставит цель агентства', pg_temp.err('insert into kpi_targets (agency_id, period_id, scope_kind, scope_id, metric_key, target) values (''7a000000-0000-0000-0000-00000000000a'', ''7a200000-0000-0000-0000-000000000001'', ''agency'', ''7a000000-0000-0000-0000-00000000000a'', ''fin_profit'', 8000000)') = '1');
select pg_temp.who(pg_temp.u('05'));
select pg_temp.t('у кого открыты «Финансы» — цель агентства видит', (select count(*) from kpi_targets where scope_kind = 'agency' and metric_key = 'fin_profit') = 1);
select pg_temp.who(pg_temp.u('02'));
select pg_temp.t('менеджер без «Финансов» — нет, и поставить не может', (select count(*) from kpi_targets where metric_key like 'fin\_%') = 0 and pg_temp.err('insert into kpi_targets (agency_id, period_id, scope_kind, scope_id, metric_key, target) values (''7a000000-0000-0000-0000-00000000000a'', ''7a200000-0000-0000-0000-000000000001'', ''agency'', ''7a000000-0000-0000-0000-00000000000a'', ''fin_got'', 1)') like '%row-level security%');
select pg_temp.who(pg_temp.u('06'));
select pg_temp.t('директор без «Финансов» — тоже нет', (select count(*) from kpi_targets where metric_key like 'fin\_%') = 0);
select pg_temp.who(pg_temp.u('07'));
select pg_temp.t('клиенту ничего', pg_temp.ltv('02') = -1 and (select count(*) from kpi_targets) = 0);
select pg_temp.who(pg_temp.u('08'));
select pg_temp.t('уволенному — ничего, даже по его проектам', pg_temp.ltv('08') = -1);
select pg_temp.who(pg_temp.u('11'));
select pg_temp.t('чужому агентству ничего', pg_temp.ltv('02') = -1 and (select count(*) from kpi_targets) = 0);
set local role anon;
select pg_temp.who('');
select pg_temp.t('без входа функция закрыта', pg_temp.err('select * from kpi_ltv(array[gen_random_uuid()])') like '%permission denied%');

reset role;
select '  ' || case when ok then '✓ ' else '✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '') end from _t order by n;
select count(*) filter (where ok) || ' ok · ' || count(*) filter (where not ok) || ' fail' from _t;
rollback;
