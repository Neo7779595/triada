-- Планёрка · направления из кабинета (окно «Направления»): кто меняет и убирает, лимит 50 по действующим
-- (миграции 20261214100000_planner_ops_core и 20261215100000_planner_directions_active_limit).
-- Агентство D7 (DeTroyd System): владелец Нур-Ислам (d701), директор Мираншах (d702), сотрудник Худойберди (d703),
-- клиент (d704), уволенный бывший директор (d705). Чужое агентство D8 (DTR SYSTEM): владелец d708.
-- Берёт _results, refused и affected из test_presentations.sql.

create or replace function public.tdir(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.tdir(text, boolean, text) to authenticated, anon;
truncate public._results;
create or replace function pg_temp.as_(uid text) returns void language sql as
  $$ select set_config('request.jwt.claim.sub', uid, false) $$;
create or replace function public.tdir_row(p_name text) returns public.planner_directions language sql security definer as
  $$ select * from public.planner_directions where name = p_name order by created_at desc limit 1 $$;
grant execute on function public.tdir_row(text) to authenticated;
-- текст отказа базы (null — записала): проверяем, что отказ именно тот
create or replace function public.tdir_err(q text) returns text language plpgsql as $$
begin execute q; return null; exception when others then return sqlerrm; end $$;
grant execute on function public.tdir_err(text) to authenticated;

insert into agencies (id, name) values ('a1000000-0000-0000-0000-0000000000d7', 'DeTroyd System'), ('a1000000-0000-0000-0000-0000000000d8', 'DTR SYSTEM');
insert into profiles (id, agency_id, role, permissions, is_director, is_pm, archived_at, full_name) values
  ('00000000-0000-0000-0000-00000000d701', 'a1000000-0000-0000-0000-0000000000d7', 'agency_owner', '{}', false, false, null, 'Нур-Ислам'),
  ('00000000-0000-0000-0000-00000000d702', 'a1000000-0000-0000-0000-0000000000d7', 'member', '{}', true, false, null, 'Мираншах'),
  ('00000000-0000-0000-0000-00000000d703', 'a1000000-0000-0000-0000-0000000000d7', 'member', '{}', false, false, null, 'Худойберди'),
  ('00000000-0000-0000-0000-00000000d704', 'a1000000-0000-0000-0000-0000000000d7', 'client', '{}', false, false, null, 'Нур-Ислам'),
  ('00000000-0000-0000-0000-00000000d705', 'a1000000-0000-0000-0000-0000000000d7', 'member', '{}', true, false, now(), 'Мираншах'),
  ('00000000-0000-0000-0000-00000000d708', 'a1000000-0000-0000-0000-0000000000d8', 'agency_owner', '{}', false, false, null, 'Худойберди');

set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-00000000d701');
insert into planner_directions (agency_id, name, color, idx) values
  ('a1000000-0000-0000-0000-0000000000d7', 'Банк', '#37E6C8', 0), ('a1000000-0000-0000-0000-0000000000d7', 'Тендеры', '#E3B567', 1),
  ('a1000000-0000-0000-0000-0000000000d7', 'Юридическое', null, 2);

-- ═══ правки ═══
select tdir('владелец переименовывает и перекрашивает: «Банк» → «Банк и бухгалтерия», #F06292',
  affected($q$update planner_directions set name = 'Банк и бухгалтерия', color = '#F06292' where name = 'Банк'$q$) = 1
  and (select color from tdir_row('Банк и бухгалтерия')) = '#F06292');
select tdir('владелец убирает «Юридическое» в архив',
  affected($q$update planner_directions set archived_at = now() where name = 'Юридическое'$q$) = 1
  and (select archived_at is not null from tdir_row('Юридическое')));
select tdir('то же имя после архива — можно завести заново',
  affected($q$insert into planner_directions (agency_id, name, idx) values ('a1000000-0000-0000-0000-0000000000d7', 'Юридическое', 2)$q$) = 1);
select tdir('обмен именами через временное имя проходит (как сохраняет окно)',
  affected($q$update planner_directions set name = '… tmp1' where name = 'Тендеры'$q$) = 1
  and affected($q$update planner_directions set name = 'Тендеры' where name = 'Юридическое' and archived_at is null$q$) = 1
  and affected($q$update planner_directions set name = 'Юридическое' where name = '… tmp1'$q$) = 1);
select tdir('цвет не по образцу #RRGGBB — база не примет', refused($q$update planner_directions set color = 'red;x' where name = 'Тендеры'$q$));
select tdir('владелец удалить направление насовсем не может — только убрать в архив (нет права delete)',
  tdir_err($q$delete from planner_directions where name = 'Тендеры'$q$) like 'permission denied%');

select pg_temp.as_('00000000-0000-0000-0000-00000000d702');
select tdir('директор тоже переименовывает, заводит и убирает',
  affected($q$update planner_directions set name = 'Тендеры и закупки' where name = 'Тендеры'$q$) = 1
  and affected($q$update planner_directions set name = 'Тендеры' where name = 'Тендеры и закупки'$q$) = 1
  and affected($q$insert into planner_directions (agency_id, name) values ('a1000000-0000-0000-0000-0000000000d7', 'Временное')$q$) = 1
  and affected($q$update planner_directions set archived_at = now() where name = 'Временное'$q$) = 1);
select tdir('и директор удалить насовсем не может', tdir_err($q$delete from planner_directions where name = 'Тендеры'$q$) like 'permission denied%');

select pg_temp.as_('00000000-0000-0000-0000-00000000d703');
select tdir('сотрудник видит три действующих и два в архиве, но не заводит, не меняет и не убирает: 0 строк',
  (select count(*) = 5 from planner_directions)
  and refused($q$insert into planner_directions (agency_id, name) values ('a1000000-0000-0000-0000-0000000000d7', 'HR')$q$)
  and affected($q$update planner_directions set name = 'HR' where name = 'Тендеры'$q$) = 0
  and affected($q$update planner_directions set archived_at = now() where name = 'Тендеры'$q$) = 0);
select pg_temp.as_('00000000-0000-0000-0000-00000000d704');
select tdir('клиент направлений не видит, не заводит и не меняет: 0 строк',
  (select count(*) = 0 from planner_directions) and affected($q$update planner_directions set name = 'HR'$q$) = 0
  and refused($q$insert into planner_directions (agency_id, name) values ('a1000000-0000-0000-0000-0000000000d7', 'HR')$q$));
select pg_temp.as_('00000000-0000-0000-0000-00000000d705');
select tdir('уволенный директор не заводит и не меняет: 0 строк', affected($q$update planner_directions set name = 'HR' where name = 'Тендеры'$q$) = 0
  and refused($q$insert into planner_directions (agency_id, name) values ('a1000000-0000-0000-0000-0000000000d7', 'HR')$q$));
select pg_temp.as_('00000000-0000-0000-0000-00000000d708');
select tdir('владелец чужого агентства не видит, не меняет и не заводит направления D7',
  (select count(*) = 0 from planner_directions) and affected($q$update planner_directions set name = 'HR' where name = 'Тендеры'$q$) = 0
  and refused($q$insert into planner_directions (agency_id, name) values ('a1000000-0000-0000-0000-0000000000d7', 'HR')$q$));
select pg_temp.as_('00000000-0000-0000-0000-00000000d701');
select tdir('перенести направление в чужое агентство нельзя: planner_direction_agency_fixed',
  tdir_err($q$update planner_directions set agency_id = 'a1000000-0000-0000-0000-0000000000d8' where name = 'Тендеры'$q$) = 'planner_direction_agency_fixed');

-- ═══ лимит 50 — по действующим ═══
-- На бумаге: действующих 3 (Банк и бухгалтерия, Тендеры, Юридическое) + 2 в архиве. Добавляем 47 → 50 действующих.
insert into planner_directions (agency_id, name, idx) select 'a1000000-0000-0000-0000-0000000000d7', 'Н' || g, 10 + g from generate_series(1, 47) g;
select tdir('50 действующих — пятьдесят первое не добавить: planner_too_many_directions',
  (select count(*) = 50 from planner_directions where archived_at is null)
  and tdir_err($q$insert into planner_directions (agency_id, name) values ('a1000000-0000-0000-0000-0000000000d7', 'Лишнее')$q$) = 'planner_too_many_directions');
-- Н47 в архив (49 действующих), «Резерв» — пятидесятое; вернуть Н47 (имя свободно) — упрётся только в лимит.
update planner_directions set archived_at = now() where name = 'Н47';
insert into planner_directions (agency_id, name) values ('a1000000-0000-0000-0000-0000000000d7', 'Резерв');
select tdir('и вернуть из архива при 50 действующих нельзя: planner_too_many_directions',
  tdir_err($q$update planner_directions set archived_at = null where name = 'Н47'$q$) = 'planner_too_many_directions');
select tdir('обход «завести сразу в архиве, потом вернуть» не проходит: в архив записать можно, вернуть — planner_too_many_directions',
  affected($q$insert into planner_directions (agency_id, name, archived_at) values ('a1000000-0000-0000-0000-0000000000d7', 'Обход', now())$q$) = 1
  and tdir_err($q$update planner_directions set archived_at = null where name = 'Обход'$q$) = 'planner_too_many_directions');
update planner_directions set archived_at = now() where name like 'Н%' and name <> 'Н1' and archived_at is null;
-- На бумаге: убрали Н2…Н46 (45) — действующих 5 (Банк и бухгалтерия, Тендеры, Юридическое, Н1, Резерв);
-- в архиве: старое Юридическое, Временное, Н47, Обход и 45 — итого 49; всего 54 строки.
select tdir('убрали ещё 45 — всего строк 54, действующих 5: новое направление добавляется',
  (select count(*) = 54 from planner_directions) and (select count(*) = 5 from planner_directions where archived_at is null)
  and affected($q$insert into planner_directions (agency_id, name) values ('a1000000-0000-0000-0000-0000000000d7', 'Маркетинг')$q$) = 1);

reset role;
select set_config('request.jwt.claim.sub', '', false);
select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
