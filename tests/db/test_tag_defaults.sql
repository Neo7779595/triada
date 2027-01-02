-- Отметка «список уже свой» и рубрики проходят проверку вида, чужие виды — нет (миграция 20270102200000_tag_defaults).
begin;
create or replace function public.tem(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
truncate public._results;
insert into public.agencies (id, name) values ('a1000000-0000-0000-0000-0000000008f1', 'DeTroyd Smart');
insert into public.project_tags (agency_id, kind, name) values ('a1000000-0000-0000-0000-0000000008f1', 'seeded', 'service'), ('a1000000-0000-0000-0000-0000000008f1', 'rubric', 'Отзывы'), ('a1000000-0000-0000-0000-0000000008f1', 'service', 'SMM');
select public.tem('отметка, рубрика и услуга записались', (select count(*) = 3 from public.project_tags where agency_id = 'a1000000-0000-0000-0000-0000000008f1'));
do $$ begin
  begin insert into public.project_tags (agency_id, kind, name) values ('a1000000-0000-0000-0000-0000000008f1', 'что-то', 'x'); perform public.tem('незнакомый вид не проходит', false);
  exception when check_violation then perform public.tem('незнакомый вид не проходит', true); end;
end $$;
insert into public.project_tags (agency_id, kind, name) values ('a1000000-0000-0000-0000-0000000008f1', 'seeded', 'service') on conflict (agency_id, kind, name) do nothing;
select public.tem('повторная отметка не двоится', (select count(*) = 1 from public.project_tags where kind = 'seeded' and agency_id = 'a1000000-0000-0000-0000-0000000008f1'));
select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
rollback;
