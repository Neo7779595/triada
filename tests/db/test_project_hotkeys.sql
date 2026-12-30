-- Клавиша проекта одна на всю команду (миграция 20261230070000_project_hotkeys).
-- На бумаге: DTR SYSTEM → D; DeTroyd Smart: D занята → E; «Тест»: T → T; «Щит»: S; DeTroyd System: D, E, T заняты → R.
begin;
create or replace function public.phk(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.phk(text, boolean, text) to authenticated;
truncate public._results;
create or replace function pg_temp.k(n text) returns text language sql as $$ select hk_key from public.projects where agency_id = 'a1000000-0000-0000-0000-0000000008a1' and name = n $$;
insert into agencies (id, name) values ('a1000000-0000-0000-0000-0000000008a1', 'DTR SYSTEM'), ('a1000000-0000-0000-0000-0000000008a2', 'DeTroyd Smart');
insert into profiles (id, agency_id, role, permissions, full_name) values
  ('00000000-0000-0000-0000-0000000008f1', 'a1000000-0000-0000-0000-0000000008a1', 'agency_owner', '{}', 'Нур-Ислам');
insert into projects (id, agency_id, name, status) values (gen_random_uuid(), 'a1000000-0000-0000-0000-0000000008a1', 'DTR SYSTEM', 'active');
insert into projects (id, agency_id, name, status) values (gen_random_uuid(), 'a1000000-0000-0000-0000-0000000008a1', 'DeTroyd Smart', 'active');
insert into projects (id, agency_id, name, status) values (gen_random_uuid(), 'a1000000-0000-0000-0000-0000000008a1', 'Тест', 'active');
insert into projects (id, agency_id, name, status) values (gen_random_uuid(), 'a1000000-0000-0000-0000-0000000008a1', 'Щит', 'active');
insert into projects (id, agency_id, name, status) values (gen_random_uuid(), 'a1000000-0000-0000-0000-0000000008a1', 'DeTroyd System', 'active');
select phk('буквы из названий: D, E, T, S, R', pg_temp.k('DTR SYSTEM')||pg_temp.k('DeTroyd Smart')||pg_temp.k('Тест')||pg_temp.k('Щит')||pg_temp.k('DeTroyd System') = 'DETSR',
  concat_ws(',', pg_temp.k('DTR SYSTEM'), pg_temp.k('DeTroyd Smart'), pg_temp.k('Тест'), pg_temp.k('Щит'), pg_temp.k('DeTroyd System')));
insert into projects (id, agency_id, name, status) values (gen_random_uuid(), 'a1000000-0000-0000-0000-0000000008a2', 'DTR SYSTEM', 'active');
select phk('у другого агентства свой список: снова D', (select hk_key = 'D' from projects where agency_id = 'a1000000-0000-0000-0000-0000000008a2'));

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000008f1', false);
set role authenticated;
update projects set hk_key = 'Z' where name = 'Тест' and agency_id = 'a1000000-0000-0000-0000-0000000008a1';
reset role;
select phk('с сайта букву не подменить', pg_temp.k('Тест') = 'T', pg_temp.k('Тест'));
update projects set name = 'Проба' where agency_id = 'a1000000-0000-0000-0000-0000000008a1' and name = 'Тест';
select phk('переименовали — буква прежняя', pg_temp.k('Проба') = 'T', pg_temp.k('Проба'));

update projects set status = 'done' where agency_id = 'a1000000-0000-0000-0000-0000000008a1' and name = 'DTR SYSTEM';
select phk('в архиве буква освобождается', pg_temp.k('DTR SYSTEM') is null, pg_temp.k('DTR SYSTEM'));
insert into projects (id, agency_id, name, status) values (gen_random_uuid(), 'a1000000-0000-0000-0000-0000000008a1', 'Дом', 'active');
select phk('и достаётся новому проекту', pg_temp.k('Дом') = 'D', pg_temp.k('Дом'));
update projects set status = 'active' where agency_id = 'a1000000-0000-0000-0000-0000000008a1' and name = 'DTR SYSTEM';
select phk('вернули из архива — своя D занята, берёт следующую свободную Y', pg_temp.k('DTR SYSTEM') = 'Y', pg_temp.k('DTR SYSTEM'));
select phk('остальные при этом не сдвинулись', pg_temp.k('DeTroyd Smart')||pg_temp.k('Проба')||pg_temp.k('Щит')||pg_temp.k('DeTroyd System') = 'ETSR');

insert into projects (id, agency_id, name, status) select gen_random_uuid(), 'a1000000-0000-0000-0000-0000000008a1', 'П'||g, 'active' from generate_series(1, 32) g;
select phk('клавиш 36, все разные; 38-й проект — без клавиши и без ошибки', (select count(*) = 38 and count(hk_key) = 36 and count(distinct hk_key) = 36 from projects where agency_id = 'a1000000-0000-0000-0000-0000000008a1'),
  (select count(*)||' '||count(hk_key) from projects where agency_id = 'a1000000-0000-0000-0000-0000000008a1'));
select phk('подбор буквы человеку не вызвать', not has_function_privilege('authenticated', 'public._project_hotkey_pick(uuid,text,uuid)', 'execute'));
select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
rollback;
