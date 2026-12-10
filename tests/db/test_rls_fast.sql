-- Быстрые правила доступа: проверка «видит ли человек проект» считается один
-- раз на запрос, а не на каждую строку. Кто что видит — не меняется.
-- Ожидаемые числа посчитаны по правилам вручную и верны и до правки, и после:
-- до неё этот файл падает только на проверках про число вызовов и устройство правил.
-- Данные свои, помечены «rlsfast». Запускается после test_presentations.sql (берёт _results, refused).

create or replace function public.t9(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t9(text, boolean, text) to authenticated, anon;
grant execute on function public.refused(text) to anon;
truncate public._results;

-- Агентство F1: владелец, директор (с отметкой «только свои»), PM со всеми проектами,
-- PM только со своими, сотрудник без права смотреть проекты, сотрудник только со сроками,
-- сотрудник со сроками и финансами, клиент, клиент с отметкой «только свои».
-- Агентство F2: владелец. И администратор платформы.
insert into agencies values ('f1000000-0000-0000-0000-0000000000f1', 'F1'), ('f2000000-0000-0000-0000-0000000000f2', 'F2');
insert into profiles (id, agency_id, role, is_director, permissions, is_pm) values
  ('00000000-0000-0000-0000-0000000000a1', 'f1000000-0000-0000-0000-0000000000f1', 'agency_owner', false, '{}', false),
  ('00000000-0000-0000-0000-0000000000a2', 'f1000000-0000-0000-0000-0000000000f1', 'member', true,  '{"projects":{"view":true,"scope":"assigned"}}', false),
  ('00000000-0000-0000-0000-0000000000a3', 'f1000000-0000-0000-0000-0000000000f1', 'member', false, '{"projects":{"view":true}}', true),
  ('00000000-0000-0000-0000-0000000000a4', 'f1000000-0000-0000-0000-0000000000f1', 'member', false, '{"projects":{"view":true,"scope":"assigned"}}', true),
  ('00000000-0000-0000-0000-0000000000a5', 'f1000000-0000-0000-0000-0000000000f1', 'member', false, '{}', false),
  ('00000000-0000-0000-0000-0000000000a6', 'f1000000-0000-0000-0000-0000000000f1', 'member', false, '{"deadlines":{"view":true},"projects":{"scope":"assigned"}}', false),
  ('00000000-0000-0000-0000-0000000000a8', 'f1000000-0000-0000-0000-0000000000f1', 'member', false, '{"deadlines":{"view":true},"finance":{"view":true}}', false),
  ('00000000-0000-0000-0000-0000000000a7', 'f1000000-0000-0000-0000-0000000000f1', 'client', false, '{}', false),
  ('00000000-0000-0000-0000-0000000000a9', 'f1000000-0000-0000-0000-0000000000f1', 'client', false, '{"projects":{"scope":"assigned"}}', false),
  ('00000000-0000-0000-0000-0000000000b1', 'f2000000-0000-0000-0000-0000000000f2', 'agency_owner', false, '{}', false),
  ('00000000-0000-0000-0000-0000000000c9', null, 'superadmin', false, '{}', false);
insert into projects (id, agency_id, client_id, name) values
  ('f1000000-0000-0000-0000-000000000001', 'f1000000-0000-0000-0000-0000000000f1', null, 'Q1'),
  ('f1000000-0000-0000-0000-000000000002', 'f1000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a7', 'Q2'),
  ('f1000000-0000-0000-0000-000000000004', 'f1000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a9', 'Q4'),
  ('f2000000-0000-0000-0000-000000000003', 'f2000000-0000-0000-0000-0000000000f2', null, 'Q3');
-- В команде: PM «только свои» — в Q1 (и битая строка без проекта), сотрудник со сроками — в Q2.
insert into project_members values
  ('f1000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a4'),
  (null,                                   '00000000-0000-0000-0000-0000000000a4'),
  ('f1000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000a6');
-- История: Q1 — 3 задачи и 1 этап, Q2 — 2 и 2, Q4 — 1 и 1, Q3 (чужое агентство) — 4 и 1, без проекта — 1 и 1.
insert into task_history (project_id, task_title, new_status)
  select 'f1000000-0000-0000-0000-000000000001'::uuid, 'rlsfast', 'done' from generate_series(1, 3) union all
  select 'f1000000-0000-0000-0000-000000000002'::uuid, 'rlsfast', 'done' from generate_series(1, 2) union all
  select 'f1000000-0000-0000-0000-000000000004'::uuid, 'rlsfast', 'done' union all
  select 'f2000000-0000-0000-0000-000000000003'::uuid, 'rlsfast', 'done' from generate_series(1, 4) union all
  select null, 'rlsfast', 'done';
insert into stage_history (project_id, stage_name, new_status)
  select 'f1000000-0000-0000-0000-000000000001'::uuid, 'rlsfast', 'done' union all
  select 'f1000000-0000-0000-0000-000000000002'::uuid, 'rlsfast', 'done' from generate_series(1, 2) union all
  select 'f1000000-0000-0000-0000-000000000004'::uuid, 'rlsfast', 'done' union all
  select 'f2000000-0000-0000-0000-000000000003'::uuid, 'rlsfast', 'done' union all
  select null, 'rlsfast', 'done';
grant select on public.projects, public.task_history, public.stage_history to anon;

-- Сколько строк человек видит: проекты · история задач · история этапов.
create or replace function pg_temp.seen(uid text, r text default 'authenticated') returns text language plpgsql as $$
declare res text;
begin
  perform set_config('request.jwt.claim.sub', uid, false);
  execute 'set local role ' || r;
  select (select count(*) from projects where name in ('Q1','Q2','Q3','Q4')) || '·' ||
         (select count(*) from task_history where task_title = 'rlsfast') || '·' ||
         (select count(*) from stage_history where stage_name = 'rlsfast')
    into res;
  reset role;
  perform set_config('request.jwt.claim.sub', '', false);
  return res;
end $$;
create or replace function pg_temp.saw(name text, uid text, want text, r text default 'authenticated') returns void language plpgsql as $$
declare got text := pg_temp.seen(uid, r);
begin perform t9(name, got = want, got); end $$;

begin;
select pg_temp.saw('владелец F1 видит свои 3 проекта и их историю (6 задач, 4 этапа)', '00000000-0000-0000-0000-0000000000a1', '3·6·4');
select pg_temp.saw('директор видит все проекты агентства, даже с отметкой «только свои»', '00000000-0000-0000-0000-0000000000a2', '3·6·4');
select pg_temp.saw('PM со всеми проектами видит всё агентство', '00000000-0000-0000-0000-0000000000a3', '3·6·4');
select pg_temp.saw('PM «только свои» видит лишь проект, где он в команде (Q1: 3 задачи, 1 этап)', '00000000-0000-0000-0000-0000000000a4', '1·3·1');
select pg_temp.saw('сотрудник без права смотреть проекты не видит ничего', '00000000-0000-0000-0000-0000000000a5', '0·0·0');
-- История проверяет проект через саму таблицу проектов, а она этому сотруднику закрыта —
-- так было и до правки (вопрос к продукту, а не к скорости).
select pg_temp.saw('сотрудник только со сроками историю не видит, как и до правки', '00000000-0000-0000-0000-0000000000a6', '0·0·0');
select pg_temp.saw('сотрудник со сроками и финансами видит историю всех проектов агентства', '00000000-0000-0000-0000-0000000000a8', '3·6·4');
select pg_temp.saw('клиент видит историю только своего проекта', '00000000-0000-0000-0000-0000000000a7', '0·2·2');
select pg_temp.saw('клиент с отметкой «только свои» видит историю своего проекта', '00000000-0000-0000-0000-0000000000a9', '0·1·1');
select pg_temp.saw('владелец другого агентства видит только своё (Q3: 4 задачи, 1 этап)', '00000000-0000-0000-0000-0000000000b1', '1·4·1');
select pg_temp.saw('администратор платформы видит всё, и строки без проекта тоже', '00000000-0000-0000-0000-0000000000c9', '4·11·6');
select pg_temp.saw('вошедший без профиля — ничего', '00000000-0000-0000-0000-0000000000ff', '0·0·0');
select pg_temp.saw('без входа — ничего', '', '0·0·0', 'anon');
commit;

-- Запись: проверки при записи остались прежними.
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
with u as (update projects set name = 'Q1' where id = 'f1000000-0000-0000-0000-000000000001' returning 1)
select t9('владелец правит свой проект', (select count(*) from u) = 1);
with u as (update projects set name = 'Q3' where id = 'f2000000-0000-0000-0000-000000000003' returning 1)
select t9('чужой проект владелец не правит', (select count(*) from u) = 0);
select t9('перенести проект в чужое агентство нельзя',
  refused($q$update projects set agency_id = 'f2000000-0000-0000-0000-0000000000f2' where id = 'f1000000-0000-0000-0000-000000000001'$q$));
select t9('владелец не пишет в историю сам', refused($q$insert into task_history (project_id, task_title) values ('f1000000-0000-0000-0000-000000000001', 'rlsfast-w')$q$));
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a7', false);
select t9('клиент не пишет в историю', refused($q$insert into stage_history (project_id, stage_name) values ('f1000000-0000-0000-0000-000000000002', 'rlsfast-w')$q$));
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c9', false);
select t9('администратор платформы пишет в историю', not refused($q$insert into task_history (project_id, task_title) values ('f1000000-0000-0000-0000-000000000001', 'rlsfast-w')$q$));
with u as (update projects set name = 'Q3' where id = 'f2000000-0000-0000-0000-000000000003' returning 1)
select t9('администратор платформы правит любой проект', (select count(*) from u) = 1);
reset role; select set_config('request.jwt.claim.sub', '', false);
delete from task_history where task_title = 'rlsfast-w';

-- Хранилище и серверные функции по-прежнему зовут can_see_project и is_client_of:
-- их ответ для каждого человека и проекта совпадает с прежним правилом.
create or replace function pg_temp.same_rule() returns text language plpgsql as $$
declare u text; pid uuid; bad text := '';
begin
  foreach u in array array['00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000a2','00000000-0000-0000-0000-0000000000a3',
    '00000000-0000-0000-0000-0000000000a4','00000000-0000-0000-0000-0000000000a5','00000000-0000-0000-0000-0000000000a6',
    '00000000-0000-0000-0000-0000000000a7','00000000-0000-0000-0000-0000000000a8','00000000-0000-0000-0000-0000000000a9',
    '00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000c9',''] loop
    perform set_config('request.jwt.claim.sub', u, false);
    foreach pid in array array['f1000000-0000-0000-0000-000000000001','f1000000-0000-0000-0000-000000000002',
      'f1000000-0000-0000-0000-000000000004','f2000000-0000-0000-0000-000000000003',null]::uuid[] loop
      if can_see_project(pid) is distinct from (can_bypass_project_scope() or my_project_scope() = 'all'
           or exists (select 1 from project_members pm where pm.project_id = pid and pm.member_id = auth.uid()))
         or is_client_of(pid) is distinct from exists (select 1 from projects where id = pid and client_id = auth.uid()) then
        bad := bad || right(u, 2) || '/' || coalesce(right(pid::text, 1), 'null') || ' ';
      end if;
    end loop;
  end loop;
  perform set_config('request.jwt.claim.sub', '', false);
  return bad;
end $$;
select t9('can_see_project и is_client_of отвечают как прежнее правило — для всех ролей и проектов', pg_temp.same_rule() = '', pg_temp.same_rule());

-- Скорость: сколько раз проверки прав вызываются на запрос, не зависит от числа
-- строк. Добавляем Q1 ещё 200 строк истории и считаем вызовы у PM «только свои»
-- (у него ограничение по проектам действительно работает).
insert into task_history (project_id, task_title, new_status)
  select 'f1000000-0000-0000-0000-000000000001'::uuid, 'rlsfast-n', 'done' from generate_series(1, 200);
create or replace function pg_temp.calls(uid text) returns text language plpgsql as $$
declare n bigint; c bigint;
begin
  perform set_config('request.jwt.claim.sub', uid, false);
  set local track_functions = 'all';
  set local role authenticated;
  select count(*) into n from task_history where task_title = 'rlsfast-n';
  reset role;
  select coalesce(sum(pg_stat_get_xact_function_calls(p.oid)), 0) into c from pg_proc p
   where p.pronamespace = 'public'::regnamespace
     and p.proname in ('can_see_project','is_client_of','is_super','my_agency','can_view','can_edit','can_bypass_project_scope','my_project_scope');
  perform set_config('request.jwt.claim.sub', '', false);
  return n || ' строк · ' || c || ' вызовов';
end $$;
begin;
create temp table _calls on commit drop as select pg_temp.calls('00000000-0000-0000-0000-0000000000a4') v;
select t9('200 строк истории — проверки прав вызваны считанные разы, а не на каждую строку',
  (select (regexp_match(v, '^(\d+) строк'))[1]::int = 200 and (regexp_match(v, '· (\d+) вызовов'))[1]::int <= 20 from _calls),
  (select v from _calls));
commit;
delete from task_history where task_title = 'rlsfast-n';

-- Устройство правил: тяжёлых вызовов на каждую строку не осталось. Новые политики
-- пишутся сразу в быстром виде (см. шапку 20261210200000_rls_fast.sql).
select t9('проверка «видит ли проект» в политиках не вызывается на каждую строку',
  not exists (select 1 from pg_policies where schemaname = 'public'
    and coalesce(qual, '') || ' ' || coalesce(with_check, '') ~ '(^|[^A-Za-z0-9_.])(can_see_project|is_client_of)\('),
  (select string_agg(tablename || '.' || policyname, ', ') from pg_policies where schemaname = 'public'
    and coalesce(qual, '') || ' ' || coalesce(with_check, '') ~ '(^|[^A-Za-z0-9_.])(can_see_project|is_client_of)\('));

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
