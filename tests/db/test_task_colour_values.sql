-- Цвет агентства и сотрудника: владелец и сотрудник ставят цвет, но не произвольную строку.
create or replace function public.t23c(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t23c(text, boolean, text) to authenticated, anon;
truncate public._results;
create or replace function pg_temp.as_(uid text) returns void language sql as
  $$ select set_config('request.jwt.claim.sub', uid, false), set_config('request.jwt.claim.role', 'authenticated', false) $$;
create or replace function pg_temp.try_(q text) returns text language plpgsql as
  $$ begin execute q; return 'ok'; exception when others then return sqlstate; end $$;

insert into agencies (id, name, slug) values ('a1000000-0000-0000-0000-0000000000c7', 'DTR SYSTEM', 'colour');
insert into profiles (id, agency_id, role) values
  ('00000000-0000-0000-0000-00000000c7a1', 'a1000000-0000-0000-0000-0000000000c7', 'agency_owner'),
  ('00000000-0000-0000-0000-00000000c7e1', 'a1000000-0000-0000-0000-0000000000c7', 'member');

set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-00000000c7a1');
select t23c('владелец ставит цвет #8A8FFF', pg_temp.try_($q$update agencies set accent = '#8A8FFF' where slug = 'colour'$q$) = 'ok');
select t23c('…а код вместо цвета база отклоняет', pg_temp.try_($q$update agencies set accent = '"><img src=x onerror=alert(1)>' where slug = 'colour'$q$) = '23514');
select pg_temp.as_('00000000-0000-0000-0000-00000000c7e1');
select t23c('сотрудник: код вместо своего цвета база отклоняет', pg_temp.try_($q$update profiles set color = 'red"><script>' where id = '00000000-0000-0000-0000-00000000c7e1'$q$) = '23514');
reset role;
select t23c('у агентства остался настоящий цвет', (select accent = '#8A8FFF' from agencies where slug = 'colour'), (select accent from agencies where slug = 'colour'));
select t23c('пустой цвет разрешён', pg_temp.try_($q$update agencies set accent = null where slug = 'colour'$q$) = 'ok');

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
