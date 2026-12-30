-- «Инструменты» у нового агентства пустые (миграция 20261230060000_tools_start_empty).
-- В заглушке у агентства …07e1 пять строк: два стандартных гайда и три, что добавили люди. На бумаге: стандартных 0, своих 3; у нового агентства 0.
begin;
create or replace function public.tem(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
truncate public._results;
select public.tem('стандартные гайды убраны, три своих инструмента на месте',
  (select array_agg(name order by name) = array['Наш гайд', 'Старт', 'Таблица'] from public.tools where agency_id = 'a1000000-0000-0000-0000-0000000007e1'),
  (select string_agg(name, ', ') from public.tools where agency_id = 'a1000000-0000-0000-0000-0000000007e1'));
insert into public.agencies (id, name) values ('a1000000-0000-0000-0000-0000000007e2', 'DeTroyd Smart');
select public.tem('у нового агентства в «Инструментах» пусто', not exists (select 1 from public.tools where agency_id = 'a1000000-0000-0000-0000-0000000007e2'));
select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
rollback;
