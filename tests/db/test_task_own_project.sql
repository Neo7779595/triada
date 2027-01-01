-- «Наш проект» (миграция 20270101150000_own_project). Агентство W на тарифе с двумя местами: владелец, директор, Мираншах (ведёт проекты); агентство V — чужое.
create or replace function public.t_ow(name text, ok boolean, got text default null) returns void language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t_ow(text, boolean, text) to authenticated, anon, service_role;
truncate public._results; reset role; select set_config('request.jwt.claim.sub', '', false);
insert into public.tariffs (key, name, price, per, sort, limits) values ('ow2', 'Два', 100, 'мес', 50, '{"projects":"2"}'), ('ow1', 'Один', 50, 'мес', 49, '{"projects":"1"}'), ('ow9', 'Девять', 300, 'мес', 51, '{"projects":"9"}') on conflict (key) do nothing;
insert into public.agencies (id, name, plan) values ('0b510000-0000-0000-0000-000000000001', 'ow-W', 'ow2'), ('0b510000-0000-0000-0000-000000000002', 'ow-V', null);
insert into public.profiles (id, agency_id, role, is_director, permissions, full_name) values
  ('00000000-0000-0000-0000-0000000b5101', '0b510000-0000-0000-0000-000000000001', 'agency_owner', false, '{}', 'Нур-Ислам'), ('00000000-0000-0000-0000-0000000b5102', '0b510000-0000-0000-0000-000000000001', 'member', true, '{"projects":{"view":true,"edit":true}}', 'Директор'),
  ('00000000-0000-0000-0000-0000000b5103', '0b510000-0000-0000-0000-000000000001', 'member', false, '{"projects":{"view":true,"edit":true}}', 'Мираншах');
-- в заглушке триггеров лимита нет, в бою есть
drop trigger if exists trg_enforce_project_limit on public.projects; create trigger trg_enforce_project_limit before insert on public.projects for each row execute function public.enforce_project_limit();
drop trigger if exists trg_project_reactivate_limit on public.projects; create trigger trg_project_reactivate_limit before update of status on public.projects for each row execute function public.check_project_reactivate_limit();
create or replace function pg_temp.q(uid text, s text) returns text language plpgsql as $$ declare n int; r text; begin
  perform set_config('request.jwt.claim.sub', uid, true); begin execute s; get diagnostics n = row_count; r := 'строк ' || n; exception when others then r := sqlerrm; end; perform set_config('request.jwt.claim.sub', '', true); return r; end $$;
create or replace function pg_temp.mk(uid text, nm text, own boolean) returns text language sql as $$ select pg_temp.q(uid, format('insert into public.projects (id, agency_id, name, own, status) values (gen_random_uuid(), ''0b510000-0000-0000-0000-000000000001'', %L, %L, ''active'')', nm, own)) $$;
create or replace function pg_temp.used() returns int language plpgsql as $$ declare n int; begin perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000b5101', true); n := public.my_agency_active_projects(); perform set_config('request.jwt.claim.sub', '', true); return n; end $$;

do $$ declare o text := '00000000-0000-0000-0000-0000000b5101'; d text := '00000000-0000-0000-0000-0000000b5102'; m text := '00000000-0000-0000-0000-0000000b5103'; begin
  perform t_ow('у прежних проектов отметки нет', not exists (select 1 from public.projects where own));
  perform t_ow('директор и сотрудник свой проект не создают', pg_temp.mk(d, 'X', true) like 'project_own_denied%' and pg_temp.mk(m, 'X', true) like 'project_own_denied%');
  perform t_ow('владелец создаёт, место в тарифе не занято', pg_temp.mk(o, 'DTR SYSTEM ow', true) = 'строк 1' and pg_temp.used() = 0, pg_temp.used()::text);
  perform t_ow('клиентских — по-прежнему два', pg_temp.mk(o, 'К1', false) = 'строк 1' and pg_temp.mk(m, 'К2', false) = 'строк 1' and pg_temp.used() = 2 and pg_temp.mk(o, 'К3', false) like 'PROJECT_LIMIT_REACHED%');
  perform t_ow('второй свой сверх тарифа не проходит', pg_temp.mk(o, 'Второй свой', true) like 'PROJECT_LIMIT_REACHED%');
  perform t_ow('директор и сотрудник отметку не меняют, остальное — как раньше', pg_temp.q(d, 'update public.projects set own = true where name = ''К1''') like 'project_own_denied%' and pg_temp.q(m, 'update public.projects set own = false where name = ''DTR SYSTEM ow''') like 'project_own_denied%' and pg_temp.q(m, 'update public.projects set cl_hidden = ''[]'' where name = ''DTR SYSTEM ow''') = 'строк 1', concat_ws(' | ', pg_temp.q(d, 'update public.projects set own = true where name = ''К1'''), pg_temp.q(m, 'update public.projects set own = false where name = ''DTR SYSTEM ow'''), pg_temp.q(m, 'update public.projects set cl_hidden = ''[]'' where name = ''DTR SYSTEM ow''')));
  perform t_ow('снять отметку, когда мест нет, нельзя', pg_temp.q(o, 'update public.projects set own = false where name = ''DTR SYSTEM ow''') like 'PROJECT_LIMIT_REACHED%');
  perform t_ow('клиентский закрыли — место есть, отметка снимается и ставится', pg_temp.q(o, 'update public.projects set status = ''done'' where name = ''К2''') = 'строк 1' and pg_temp.q(o, 'update public.projects set own = false where name = ''DTR SYSTEM ow''') = 'строк 1' and pg_temp.used() = 2 and pg_temp.q(o, 'update public.projects set own = true where name = ''DTR SYSTEM ow''') = 'строк 1' and pg_temp.used() = 1);
  perform t_ow('вернуть клиентский можно, свой проект не мешает', pg_temp.q(o, 'update public.projects set status = ''active'' where name = ''К2''') = 'строк 1' and pg_temp.used() = 2);
  perform t_ow('свой закрыть и вернуть можно и при полном тарифе', pg_temp.q(o, 'update public.projects set status = ''done'' where name = ''DTR SYSTEM ow''') = 'строк 1' and pg_temp.q(o, 'update public.projects set status = ''active'' where name = ''DTR SYSTEM ow''') = 'строк 1' and pg_temp.used() = 2);
  perform t_ow('понизить тариф свой проект не мешает, клиентские — да', pg_temp.q(o, 'select public.validate_billing_change(''0b510000-0000-0000-0000-000000000001'', ''downgrade'', ''ow1'')') like 'BILLING_DOWNGRADE_LIMIT%2%' and pg_temp.q(o, 'update public.projects set status = ''done'' where name = ''К2''') = 'строк 1' and pg_temp.q(o, 'select public.validate_billing_change(''0b510000-0000-0000-0000-000000000001'', ''downgrade'', ''ow1'')') = 'строк 1');
  perform t_ow('служебный ключ заводит без отметки — как раньше', pg_temp.q('', 'insert into public.projects (id, agency_id, name, status) values (gen_random_uuid(), ''0b510000-0000-0000-0000-000000000002'', ''Чужой'', ''active'')') = 'строк 1');
end $$;

-- LTV и удержание: одинаковые деньги и договоры у клиентского и своего, в ответе — только клиентский
update public.projects set lead_id = '00000000-0000-0000-0000-0000000b5103' where agency_id = '0b510000-0000-0000-0000-000000000001';
insert into public.project_contracts (project_id, start_date, end_date) select id, current_date - 60, current_date - 3 from public.projects where agency_id = '0b510000-0000-0000-0000-000000000001';
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000b5101', false);
select t_ow('LTV: своего проекта нет', string_agg(project, ',' order by project) = 'К1,К2', string_agg(project, ',' order by project)) from public.kpi_ltv(array['00000000-0000-0000-0000-0000000b5103']::uuid[]);
select t_ow('удержание: своего проекта нет', count(*) > 0 and count(*) filter (where project = 'DTR SYSTEM ow') = 0, string_agg(project, ',')) from public.kpi_keep(array['00000000-0000-0000-0000-0000000b5103']::uuid[], current_date - 30, current_date);
select set_config('request.jwt.claim.sub', '', false);
select t_ow('служебный счёт наружу не открыт', not has_function_privilege('authenticated', 'public._projects_used(uuid, uuid, boolean)', 'execute') and not has_function_privilege('anon', 'public._projects_used(uuid, uuid, boolean)', 'execute'));

drop trigger trg_enforce_project_limit on public.projects; drop trigger trg_project_reactivate_limit on public.projects;
set session_replication_role = replica;
delete from public.project_contracts where project_id in (select id from public.projects where agency_id::text like '0b51%'); delete from public.projects where agency_id::text like '0b51%'; delete from public.profiles where id::text like '00000000-0000-0000-0000-0000000b51%'; delete from public.agencies where id::text like '0b51%'; delete from public.tariffs where key in ('ow1', 'ow2', 'ow9');
set session_replication_role = origin;
select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok or got is null then '' else '  → ' || got end from _results order by n;
select count(*) filter (where ok) || ' ok · ' || count(*) filter (where not ok) || ' fail' from _results;
