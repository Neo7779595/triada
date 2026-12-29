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
insert into project_contracts (project_id, start_date, end_date) select pg_temp.p(n), pg_temp.d(-300), pg_temp.d(e) from (values (1, 80), (2, -5), (3, 20), (4, 60), (5, -15), (6, 365), (7, 10), (8, -3)) v(n, e);
insert into project_cycles (project_id, period_start, period_end) values (pg_temp.p(1), pg_temp.d(-300), pg_temp.d(-10));
insert into project_members (project_id, member_id) values (pg_temp.p(1), pg_temp.u('02')::uuid);

set local role authenticated; select pg_temp.who(pg_temp.u('01'));
select pg_temp.t('до продления: 1 продлён, 2 и 5 кончились, 3 ждёт, 4 закрыли; 6 и 7 не в счёт', pg_temp.k('02') = '1kept 2lost 3wait 4lost 5lost', pg_temp.k('02'));
update project_contracts set end_date = pg_temp.d(100) where project_id = pg_temp.p(5);
select pg_temp.t('дату договора сдвинули вперёд — проект продлён', pg_temp.k('02') = '1kept 2lost 3wait 4lost 5kept', pg_temp.k('02'));
update project_contracts set end_date = pg_temp.d(25) where project_id = pg_temp.p(3); update project_contracts set end_date = pg_temp.d(18) where project_id = pg_temp.p(3);
select pg_temp.t('поправили дату туда и обратно в пределах срока — это ещё не продление', pg_temp.k('02') like '%3wait%', pg_temp.k('02'));
update project_contracts set updated_at = now() where project_id = pg_temp.p(2);
select pg_temp.t('сохранили без новой даты — ничего не изменилось', pg_temp.k('02') like '%2lost%');
select pg_temp.t('другой срок — другой ответ: за дни до закрытия четвёртого он не потерян', pg_temp.k('02', -90, -41) = '', pg_temp.k('02', -90, -41));
select pg_temp.t('проект засчитан только своему главному', pg_temp.k('03') = '8lost' and pg_temp.k('04') = '');
select pg_temp.t('журнал напрямую не прочитать и не дописать', pg_temp.err('select * from project_contract_log') like 'permission denied%' and pg_temp.err('insert into project_contract_log (project_id, old_end, new_end) values (pg_temp.p(2), current_date - 5, current_date + 5)') like 'permission denied%');

reset role; create or replace function public.rls_scope_all() returns boolean language sql stable security definer set search_path to 'public' as $$ select my_role() = 'agency_owner' $$; set local role authenticated;
select pg_temp.who(pg_temp.u('02'));
select pg_temp.t('менеджер видит названия только открытых ему проектов, счёт — полный', (select string_agg(coalesce(project, '—') || ':' || state, ', ' order by project nulls last, state) from kpi_keep(array[pg_temp.u('02')::uuid], pg_temp.d(-90), pg_temp.d(30))) = 'DTR SYSTEM 1:kept, —:kept, —:lost, —:lost, —:wait',
  (select string_agg(coalesce(project, '—') || ':' || state, ', ' order by project nulls last, state) from kpi_keep(array[pg_temp.u('02')::uuid], pg_temp.d(-90), pg_temp.d(30))));
select pg_temp.who(pg_temp.u('05')); select pg_temp.t('клиент — ничего', not exists (select 1 from kpi_keep(array[pg_temp.u('02')::uuid], pg_temp.d(-90), pg_temp.d(30))));
select pg_temp.who(pg_temp.u('11')); select pg_temp.t('чужое агентство — ничего', not exists (select 1 from kpi_keep(array[pg_temp.u('02')::uuid], pg_temp.d(-90), pg_temp.d(30))));
reset role; set local role anon; select pg_temp.who('');
select pg_temp.t('без входа функцию не вызвать', pg_temp.err('select * from kpi_keep(array[]::uuid[], current_date, current_date)') like 'permission denied%');
reset role;
select '  ' || case when ok then '✓ ' else '✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '') end from _t order by n;
select count(*) filter (where ok) || ' ok · ' || count(*) filter (where not ok) || ' fail' from _t;
rollback;
