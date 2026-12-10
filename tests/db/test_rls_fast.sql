-- Быстрые правила доступа: проверка «видит ли человек проект» считается один
-- раз на запрос, а не на каждую строку. Кто что видит — не меняется.
-- Ожидаемые числа посчитаны по правилам вручную и верны и до правки, и после:
-- до неё этот файл падает только на двух последних проверках (про устройство правил).
-- Данные свои. Запускается после test_presentations.sql (берёт _results).

create or replace function public.t9(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t9(text, boolean, text) to authenticated, anon;
truncate public._results;

-- Агентство F1: владелец, директор, PM со всеми проектами, PM только со своими,
-- сотрудник без права смотреть проекты, сотрудник со сроками (только свои), клиент.
-- Агентство F2: владелец. И администратор платформы.
insert into agencies values ('f1000000-0000-0000-0000-0000000000f1', 'F1'), ('f2000000-0000-0000-0000-0000000000f2', 'F2');
insert into profiles (id, agency_id, role, is_director, permissions, is_pm) values
  ('00000000-0000-0000-0000-0000000000a1', 'f1000000-0000-0000-0000-0000000000f1', 'agency_owner', false, '{}', false),
  ('00000000-0000-0000-0000-0000000000a2', 'f1000000-0000-0000-0000-0000000000f1', 'member', true,  '{"projects":{"view":true,"scope":"assigned"}}', false),
  ('00000000-0000-0000-0000-0000000000a3', 'f1000000-0000-0000-0000-0000000000f1', 'member', false, '{"projects":{"view":true}}', true),
  ('00000000-0000-0000-0000-0000000000a4', 'f1000000-0000-0000-0000-0000000000f1', 'member', false, '{"projects":{"view":true,"scope":"assigned"}}', true),
  ('00000000-0000-0000-0000-0000000000a5', 'f1000000-0000-0000-0000-0000000000f1', 'member', false, '{}', false),
  ('00000000-0000-0000-0000-0000000000a6', 'f1000000-0000-0000-0000-0000000000f1', 'member', false, '{"deadlines":{"view":true},"projects":{"scope":"assigned"}}', false),
  ('00000000-0000-0000-0000-0000000000a7', 'f1000000-0000-0000-0000-0000000000f1', 'client', false, '{}', false),
  ('00000000-0000-0000-0000-0000000000b1', 'f2000000-0000-0000-0000-0000000000f2', 'agency_owner', false, '{}', false),
  ('00000000-0000-0000-0000-0000000000c9', null, 'superadmin', false, '{}', false);
insert into projects (id, agency_id, client_id, name) values
  ('f1000000-0000-0000-0000-000000000001', 'f1000000-0000-0000-0000-0000000000f1', null, 'Q1'),
  ('f1000000-0000-0000-0000-000000000002', 'f1000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a7', 'Q2'),
  ('f2000000-0000-0000-0000-000000000003', 'f2000000-0000-0000-0000-0000000000f2', null, 'Q3');
insert into project_members values
  ('f1000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a4'),
  ('f1000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000a6');
-- История: Q1 — 3 задачи и 1 этап, Q2 — 2 и 2, Q3 (чужое агентство) — 4 и 1, без проекта — 1 и 1.
insert into task_history (project_id, new_status)
  select 'f1000000-0000-0000-0000-000000000001'::uuid, 'done' from generate_series(1, 3) union all
  select 'f1000000-0000-0000-0000-000000000002'::uuid, 'done' from generate_series(1, 2) union all
  select 'f2000000-0000-0000-0000-000000000003'::uuid, 'done' from generate_series(1, 4) union all
  select null, 'done';
insert into stage_history (project_id, new_status)
  select 'f1000000-0000-0000-0000-000000000001'::uuid, 'done' union all
  select 'f1000000-0000-0000-0000-000000000002'::uuid, 'done' from generate_series(1, 2) union all
  select 'f2000000-0000-0000-0000-000000000003'::uuid, 'done' union all
  select null, 'done';

-- Сколько строк человек видит: проекты · история задач · история этапов.
create or replace function pg_temp.seen(uid text) returns text language plpgsql as $$
declare r text;
begin
  perform set_config('request.jwt.claim.sub', uid, false);
  set local role authenticated;
  select (select count(*) from projects where name in ('Q1','Q2','Q3')) || '·' ||
         (select count(*) from task_history where new_status = 'done' and (project_id is null or project_id in
            ('f1000000-0000-0000-0000-000000000001','f1000000-0000-0000-0000-000000000002','f2000000-0000-0000-0000-000000000003'))) || '·' ||
         (select count(*) from stage_history)
    into r;
  reset role;
  return r;
end $$;

begin;
select t9('владелец F1 видит свои 2 проекта и их историю (5 задач, 3 этапа)', pg_temp.seen('00000000-0000-0000-0000-0000000000a1') = '2·5·3', pg_temp.seen('00000000-0000-0000-0000-0000000000a1'));
select t9('директор видит все проекты агентства, даже с отметкой «только свои»', pg_temp.seen('00000000-0000-0000-0000-0000000000a2') = '2·5·3', pg_temp.seen('00000000-0000-0000-0000-0000000000a2'));
select t9('PM со всеми проектами видит всё агентство', pg_temp.seen('00000000-0000-0000-0000-0000000000a3') = '2·5·3', pg_temp.seen('00000000-0000-0000-0000-0000000000a3'));
select t9('PM «только свои» видит лишь проект, где он в команде (Q1: 3 задачи, 1 этап)', pg_temp.seen('00000000-0000-0000-0000-0000000000a4') = '1·3·1', pg_temp.seen('00000000-0000-0000-0000-0000000000a4'));
select t9('сотрудник без права смотреть проекты не видит ничего', pg_temp.seen('00000000-0000-0000-0000-0000000000a5') = '0·0·0', pg_temp.seen('00000000-0000-0000-0000-0000000000a5'));
-- История проверяет проект через саму таблицу проектов, а она этому сотруднику закрыта.
select t9('сотрудник только со сроками историю не видит: проекты ему закрыты', pg_temp.seen('00000000-0000-0000-0000-0000000000a6') = '0·0·0', pg_temp.seen('00000000-0000-0000-0000-0000000000a6'));
select t9('клиент видит историю только своего проекта', pg_temp.seen('00000000-0000-0000-0000-0000000000a7') = '0·2·2', pg_temp.seen('00000000-0000-0000-0000-0000000000a7'));
select t9('владелец другого агентства видит только своё (Q3: 4 задачи, 1 этап)', pg_temp.seen('00000000-0000-0000-0000-0000000000b1') = '1·4·1', pg_temp.seen('00000000-0000-0000-0000-0000000000b1'));
select t9('администратор платформы видит всё, и строки без проекта тоже', pg_temp.seen('00000000-0000-0000-0000-0000000000c9') = '3·10·5', pg_temp.seen('00000000-0000-0000-0000-0000000000c9'));
select t9('без входа — ничего', (select set_config('request.jwt.claim.sub', '', false)) is not null and pg_temp.seen('') = '0·0·0', pg_temp.seen(''));
commit;

-- Правка: проверка при записи тоже осталась прежней.
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
with u as (update projects set name = 'Q1' where id = 'f1000000-0000-0000-0000-000000000001' returning 1)
select t9('владелец правит свой проект', (select count(*) from u) = 1);
with u as (update projects set name = 'Q3' where id = 'f2000000-0000-0000-0000-000000000003' returning 1)
select t9('чужой проект владелец не правит', (select count(*) from u) = 0);
select t9('перенести проект в чужое агентство нельзя',
  refused($q$update projects set agency_id = 'f2000000-0000-0000-0000-0000000000f2' where id = 'f1000000-0000-0000-0000-000000000001'$q$));
reset role;

-- Хранилище и серверные функции по-прежнему зовут can_see_project и is_client_of:
-- их ответ для каждого человека и проекта совпадает с прежним правилом.
create or replace function pg_temp.same_rule() returns text language plpgsql as $$
declare u text; pid uuid; bad text := '';
begin
  foreach u in array array['00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000a2','00000000-0000-0000-0000-0000000000a3',
    '00000000-0000-0000-0000-0000000000a4','00000000-0000-0000-0000-0000000000a5','00000000-0000-0000-0000-0000000000a6',
    '00000000-0000-0000-0000-0000000000a7','00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000c9',''] loop
    perform set_config('request.jwt.claim.sub', u, false);
    foreach pid in array array['f1000000-0000-0000-0000-000000000001','f1000000-0000-0000-0000-000000000002','f2000000-0000-0000-0000-000000000003',null]::uuid[] loop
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

-- Устройство правил: тяжёлых вызовов на каждую строку не осталось.
select t9('проверка «видит ли проект» больше не вызывается на каждую строку',
  not exists (select 1 from pg_policies where schemaname = 'public'
    and coalesce(qual, '') || ' ' || coalesce(with_check, '') ~ '(^|[^A-Za-z0-9_.])(can_see_project|is_client_of)\('),
  (select string_agg(tablename || '.' || policyname, ', ') from pg_policies where schemaname = 'public'
    and coalesce(qual, '') || ' ' || coalesce(with_check, '') ~ '(^|[^A-Za-z0-9_.])(can_see_project|is_client_of)\('));
select t9('профиль, роль и права читаются один раз на запрос',
  not exists (select 1 from pg_policies where schemaname = 'public'
    and coalesce(qual, '') || ' ' || coalesce(with_check, '') ~ '(^|[^A-Za-z0-9_.])(?<!SELECT )(is_super\(\)|my_agency\(\)|my_agency_id\(\)|my_role\(\)|auth\.uid\(\)|can_view\(|can_edit\()'),
  (select string_agg(tablename || '.' || policyname, ', ') from pg_policies where schemaname = 'public'
    and coalesce(qual, '') || ' ' || coalesce(with_check, '') ~ '(^|[^A-Za-z0-9_.])(?<!SELECT )(is_super\(\)|my_agency\(\)|my_agency_id\(\)|my_role\(\)|auth\.uid\(\)|can_view\(|can_edit\()'));

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
