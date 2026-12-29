-- Продление проектов менеджера (20261229230000_kpi_keep): что считается продлением и кто видит названия. Данные откатываются.
-- 01 владелец, 02 менеджер, 03 другой менеджер, 04 сотрудник без проектов, 05 клиент, 11 чужое агентство. Срок цели: 90 дней назад … сегодня + 30.
begin;
create temp table _t (n serial, name text, ok boolean, got text) on commit drop; grant all on _t, _t_n_seq to authenticated, anon;
create function pg_temp.t(name text, ok boolean, got text default null) returns void language sql as $$ insert into _t(name, ok, got) values (name, coalesce(ok, false), got) $$;
create function pg_temp.who(u text) returns void language sql as $$ select set_config('request.jwt.claim.sub', u, true) $$;
create function pg_temp.u(n text) returns text language sql immutable as $$ select '7d000000-0000-0000-0000-0000000000' || n $$;
create function pg_temp.p(n int) returns uuid language sql immutable as $$ select ('7d100000-0000-0000-0000-0000000000' || lpad(n::text, 2, '0'))::uuid $$;
create function pg_temp.err(q text) returns text language plpgsql as $$ declare n int; begin execute q; get diagnostics n = row_count; return n::text; exception when others then return sqlerrm; end $$;
create function pg_temp.d(n int) returns date language sql stable as $$ select (now() at time zone 'Asia/Tashkent')::date + n $$;
-- проект → ответ, «1kept 2lost …»
create function pg_temp.k(m text, a int default -90, b int default 30) returns text language sql as $$ select coalesce(string_agg(right(project_id::text, 2)::int || state, ' ' order by project_id), '') from kpi_keep(array[pg_temp.u(m)::uuid], pg_temp.d(a), pg_temp.d(b)) $$;
insert into agencies (id, name) values ('7d000000-0000-0000-0000-00000000000a', 'KP'), ('7d000000-0000-0000-0000-00000000000b', 'KP2');
insert into profiles (id, agency_id, role, permissions) select pg_temp.u(n)::uuid, ('7d000000-0000-0000-0000-00000000000' || a)::uuid, r, '{"projects":{"view":true,"edit":true}}'
  from (values ('01','a','agency_owner'), ('02','a','member'), ('03','a','member'), ('04','a','member'), ('05','a','client'), ('11','b','agency_owner')) v(n, a, r);
insert into projects (id, agency_id, name, lead_id, status, closed_at) select pg_temp.p(n), '7d000000-0000-0000-0000-00000000000a', 'DTR SYSTEM ' || n, pg_temp.u(l)::uuid, s, c from (values
  (1, '02', 'active', null::timestamptz),              -- договор кончился 10 дней назад, прошёл новый цикл
  (2, '02', 'active', null),                           -- кончился 5 дней назад и не продлён
  (3, '02', 'active', null),                           -- кончается через 20 дней
  (4, '02', 'done', now() - interval '40 days'),       -- закрыли до конца договора
  (5, '02', 'active', null),                           -- дату конца сдвинули правкой
  (6, '02', 'active', null),                           -- договор кончится через год: в срок цели не входит
  (7, '02', 'done', now() - interval '200 days'),      -- закрыли задолго до цели
  (8, '03', 'active', null)) v(n, l, s, c);
insert into project_contracts (project_id, start_date, end_date, created_at) select pg_temp.p(n), pg_temp.d(-300), pg_temp.d(e), now() - interval '300 days' from (values (1, 80), (2, -5), (3, 20), (4, 60), (5, -15), (6, 365), (7, 10), (8, -3)) v(n, e);
insert into project_cycles (project_id, period_start, period_end) values (pg_temp.p(1), pg_temp.d(-300), pg_temp.d(-10));
insert into project_members (project_id, member_id) values (pg_temp.p(1), pg_temp.u('02')::uuid);

set local role authenticated; select pg_temp.who(pg_temp.u('01'));
select pg_temp.t('до продления: 1 продлён, 2 и 5 кончились, 3 ждёт, 4 закрыли; 6 и 7 не в счёт', pg_temp.k('02') = '1kept 2lost 3wait 4lost 5lost', pg_temp.k('02'));
update project_contracts set end_date = pg_temp.d(-10) where project_id = pg_temp.p(5);
select pg_temp.t('сдвинули на пять дней — это поправка, а не продление', pg_temp.k('02') like '%5lost', pg_temp.k('02'));
reset role; update project_contract_log set at = at - interval '20 days', prev_at = prev_at where project_id = pg_temp.p(5); set local role authenticated;
update project_contracts set end_date = pg_temp.d(100) where project_id = pg_temp.p(5);
select pg_temp.t('дату договора сдвинули вперёд — проект продлён', pg_temp.k('02') = '1kept 2lost 3wait 4lost 5kept', pg_temp.k('02'));
update project_contracts set end_date = pg_temp.d(25) where project_id = pg_temp.p(3); update project_contracts set end_date = pg_temp.d(18) where project_id = pg_temp.p(3);
select pg_temp.t('поправили дату туда и обратно в пределах срока — это ещё не продление', pg_temp.k('02') like '%3wait%', pg_temp.k('02'));
update project_contracts set updated_at = now() where project_id = pg_temp.p(2);
select pg_temp.t('сохранили без новой даты — ничего не изменилось', pg_temp.k('02') like '%2lost%');
select pg_temp.t('другой срок — другой ответ: за дни до закрытия четвёртого он не потерян', pg_temp.k('02', -90, -41) = '', pg_temp.k('02', -90, -41));
select pg_temp.t('проект засчитан только своему главному', pg_temp.k('03') = '8lost' and pg_temp.k('04') = '' and pg_temp.k('01') = '');
select pg_temp.t('журнал напрямую не прочитать и не дописать', pg_temp.err('select * from project_contract_log') like 'permission denied%' and pg_temp.err('insert into project_contract_log (project_id, old_end, new_end) values (pg_temp.p(2), current_date - 5, current_date + 5)') like 'permission denied%');

-- 09 помесячный: три цикла подряд, нынешний месяц ещё идёт. 10 завели и в тот же день поправили на год. 11 цель кончилась, потом закрыли. 12 даты сдвинули обе
reset role; insert into projects (id, agency_id, name, lead_id, status, closed_at) values (pg_temp.p(9), '7d000000-0000-0000-0000-00000000000a', 'DTR SYSTEM 9', pg_temp.u('04')::uuid, 'active', null), (pg_temp.p(10), '7d000000-0000-0000-0000-00000000000a', 'DTR SYSTEM 10', pg_temp.u('04')::uuid, 'active', null),
  (pg_temp.p(11), '7d000000-0000-0000-0000-00000000000a', 'DTR SYSTEM 11', pg_temp.u('04')::uuid, 'done', now() - interval '3 days'), (pg_temp.p(12), '7d000000-0000-0000-0000-00000000000a', 'DTR SYSTEM 12', pg_temp.u('04')::uuid, 'active', null), (pg_temp.p(13), '7d000000-0000-0000-0000-00000000000a', 'DTR SYSTEM 13', pg_temp.u('04')::uuid, 'done', null);
insert into project_contracts (project_id, start_date, end_date, created_at) values (pg_temp.p(9), pg_temp.d(-15), pg_temp.d(15), now() - interval '100 days'), (pg_temp.p(10), pg_temp.d(0), pg_temp.d(30), now()), (pg_temp.p(11), pg_temp.d(-50), pg_temp.d(-20), now() - interval '50 days'), (pg_temp.p(12), pg_temp.d(-200), pg_temp.d(-2), now() - interval '200 days'), (pg_temp.p(13), pg_temp.d(-60), pg_temp.d(-30), now() - interval '60 days');
insert into project_cycles (project_id, cycle_no, period_start, period_end) values (pg_temp.p(9), 1, pg_temp.d(-105), pg_temp.d(-75)), (pg_temp.p(9), 2, pg_temp.d(-75), pg_temp.d(-45)), (pg_temp.p(9), 3, pg_temp.d(-45), pg_temp.d(-15)); set local role authenticated;
update project_contracts set end_date = pg_temp.d(365) where project_id = pg_temp.p(10); update project_contracts set start_date = pg_temp.d(-1), end_date = pg_temp.d(364) where project_id = pg_temp.p(12);
select pg_temp.t('помесячный с тремя продлениями — продлён, хотя нынешний месяц ещё идёт; ближайший конец отдан отдельно', pg_temp.k('04') like '9kept%' and (select next = pg_temp.d(15) from kpi_keep(array[pg_temp.u('04')::uuid], pg_temp.d(-90), pg_temp.d(30)) where right(project_id::text, 2) = '09'), pg_temp.k('04'));
select pg_temp.t('завели проект и сразу поправили дату — это не продление', pg_temp.k('04', -90, 60) not like '%10%', pg_temp.k('04', -90, 60));
select pg_temp.t('договор не продлили, а закрыли уже после срока цели — всё равно потерян', pg_temp.k('04', -90, -10) like '%11lost%', pg_temp.k('04', -90, -10));
select pg_temp.t('закрыт без даты — считаем по концу договора, а не теряем', pg_temp.k('04') like '%13lost', pg_temp.k('04'));
select pg_temp.t('сдвинули обе даты — продлён, и начало работы не забыто', pg_temp.k('04') like '%12kept%' and (select since from project_since() where project_id = pg_temp.p(12)) = pg_temp.d(-200), (select since::text from project_since() where project_id = pg_temp.p(12)));
reset role; create or replace function public.rls_scope_all() returns boolean language sql stable security definer set search_path to 'public' as $$ select my_role() = 'agency_owner' $$; set local role authenticated;
select pg_temp.who(pg_temp.u('02'));
select pg_temp.t('менеджер видит названия и даты только открытых ему проектов, счёт — полный', not exists (select 1 from kpi_keep(array[pg_temp.u('02')::uuid], pg_temp.d(-90), pg_temp.d(30)) where project is null and (project_id is not null or due is not null or closed is not null or next is not null))
  and (select string_agg(coalesce(project, '—') || ':' || state, ', ' order by project nulls last, state) from kpi_keep(array[pg_temp.u('02')::uuid], pg_temp.d(-90), pg_temp.d(30))) = 'DTR SYSTEM 1:kept, —:kept, —:lost, —:lost, —:wait',
  (select string_agg(coalesce(project, '—') || ':' || state, ', ' order by project nulls last, state) from kpi_keep(array[pg_temp.u('02')::uuid], pg_temp.d(-90), pg_temp.d(30))));
select pg_temp.t('начало работы — тоже только по открытым', (select count(*) from project_since()) = 1);
select pg_temp.who(pg_temp.u('05')); select pg_temp.t('клиент — ничего', not exists (select 1 from project_since()) and not exists (select 1 from kpi_keep(array[pg_temp.u('02')::uuid], pg_temp.d(-90), pg_temp.d(30))));
select pg_temp.who(pg_temp.u('11')); select pg_temp.t('чужое агентство — ничего', not exists (select 1 from kpi_keep(array[pg_temp.u('02')::uuid], pg_temp.d(-90), pg_temp.d(30))));
reset role; set local role anon; select pg_temp.who('');
select pg_temp.t('без входа функцию не вызвать', pg_temp.err('select * from kpi_keep(array[]::uuid[], current_date, current_date)') like 'permission denied%');
reset role;
select '  ' || case when ok then '✓ ' else '✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '') end from _t order by n;
select count(*) filter (where ok) || ' ok · ' || count(*) filter (where not ok) || ' fail' from _t;
rollback;
