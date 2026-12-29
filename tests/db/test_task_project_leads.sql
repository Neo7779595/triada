-- Менеджеров проекта меняют владелец и директор (20261229220000_project_leads_guard).
-- Агентство PL: владелец 01, директор 02, сотрудник с правом править проекты 03, менеджеры 04 и 05, уволенный директор 06.
-- Проект 1: главный 04, список [04, 05]. Проект 2: главного нет, список пуст.
begin;
create temp table _t (n serial, name text, ok boolean, got text) on commit drop; grant all on _t, _t_n_seq to authenticated, anon;
create function pg_temp.t(name text, ok boolean, got text default null) returns void language sql as $$ insert into _t(name, ok, got) values (name, coalesce(ok, false), got) $$;
create function pg_temp.who(u text) returns void language sql as $$ select set_config('request.jwt.claim.sub', u, true) $$;
create function pg_temp.u(n text) returns text language sql immutable as $$ select '7c000000-0000-0000-0000-0000000000' || n $$;
create function pg_temp.try(q text) returns text language plpgsql as $$ declare n int; begin execute q; get diagnostics n = row_count; return n::text; exception when others then return sqlerrm; end $$;
create function pg_temp.put(p text, ids text[]) returns text language sql as $$ select pg_temp.try(format('update projects set leads = %L where id = %L', to_jsonb(ids), '7c100000-0000-0000-0000-00000000000' || p)) $$;
insert into agencies (id, name) values ('7c000000-0000-0000-0000-00000000000a', 'PL');
insert into profiles (id, agency_id, role, is_director, permissions, archived_at)
  select pg_temp.u(n)::uuid, '7c000000-0000-0000-0000-00000000000a', r, d, '{"projects":{"view":true,"edit":true}}', case when n = '06' then now() end
  from (values ('01', 'agency_owner', false), ('02', 'member', true), ('03', 'member', false), ('04', 'member', false), ('05', 'member', false), ('06', 'member', true)) v(n, r, d);
insert into projects (id, agency_id, name, lead_id, leads) values
  ('7c100000-0000-0000-0000-000000000001', '7c000000-0000-0000-0000-00000000000a', 'DeTroyd Smart', pg_temp.u('04')::uuid, to_jsonb(array[pg_temp.u('04'), pg_temp.u('05')])),
  ('7c100000-0000-0000-0000-000000000002', '7c000000-0000-0000-0000-00000000000a', 'DeTroyd System', null, '[]');
set local role authenticated;

select pg_temp.who(pg_temp.u('03'));
select pg_temp.t('сотрудник не впишет себя в менеджеры', pg_temp.put('1', array[pg_temp.u('04'), pg_temp.u('05'), pg_temp.u('03')]) like '%owner or director%' and pg_temp.put('2', array[pg_temp.u('03')]) like '%owner or director%', pg_temp.put('2', array[pg_temp.u('03')]));
select pg_temp.t('и не уберёт другого', pg_temp.put('1', array[pg_temp.u('04')]) like '%owner or director%');
select pg_temp.t('не список — тоже нет', pg_temp.try('update projects set leads = ''{"0": "x"}'' where id = ''7c100000-0000-0000-0000-000000000001''') like '%owner or director%');
select pg_temp.t('обычное сохранение проходит: тот же список, другой порядок, главный записан или нет', pg_temp.put('1', array[pg_temp.u('05'), pg_temp.u('04')]) = '1' and pg_temp.put('1', array[pg_temp.u('05')]) = '1' and pg_temp.put('2', '{}') = '1');
select pg_temp.who(pg_temp.u('05'));
select pg_temp.t('менеджер проекта других не добавляет', pg_temp.put('1', array[pg_temp.u('04'), pg_temp.u('05'), pg_temp.u('03')]) like '%owner or director%');
select pg_temp.who(pg_temp.u('02'));
select pg_temp.t('директор добавляет и убирает менеджеров', pg_temp.put('1', array[pg_temp.u('04'), pg_temp.u('05'), pg_temp.u('03')]) = '1' and pg_temp.put('1', array[pg_temp.u('04')]) = '1' and pg_temp.put('2', array[pg_temp.u('05')]) = '1');
select pg_temp.who(pg_temp.u('01'));
select pg_temp.t('владелец — тоже', pg_temp.put('1', array[pg_temp.u('04'), pg_temp.u('05')]) = '1');
select pg_temp.who(pg_temp.u('06'));
select pg_temp.t('уволенный директор — нет', pg_temp.put('1', array[pg_temp.u('04'), pg_temp.u('06')]) !~ '^[1-9]', pg_temp.put('1', array[pg_temp.u('04'), pg_temp.u('06')]));
-- кого можно вписать
select pg_temp.who(pg_temp.u('01'));
select pg_temp.t('уволенного, чужого и мусор не вписать', pg_temp.put('1', array[pg_temp.u('04'), pg_temp.u('06')]) like '%active staff%' and pg_temp.put('1', array[pg_temp.u('04'), pg_temp.u('99')]) like '%active staff%' and pg_temp.put('1', array['x']) like '%active staff%', pg_temp.put('1', array[pg_temp.u('04'), pg_temp.u('06')]));
-- новый проект: в бою сотрудник с правом править проекты может его завести
reset role; create policy zz_ins on projects for insert with check (agency_id = my_agency() and can_edit('projects')); set local role authenticated;
create function pg_temp.new(l text, ls text) returns text language sql as $$ select pg_temp.try(format('insert into projects (id, agency_id, name, lead_id, leads) values (gen_random_uuid(), %L, %L, %L, %L)', '7c000000-0000-0000-0000-00000000000a', 'DTR SYSTEM', l, ls)) $$;
select pg_temp.who(pg_temp.u('03'));
select pg_temp.t('сотрудник заводит проект, но не с собой в главных и не с собой в менеджерах', pg_temp.new(null, '[]') = '1' and pg_temp.new(pg_temp.u('03'), '[]') like '%agency owner%' and pg_temp.new(null, to_jsonb(array[pg_temp.u('03')])::text) like '%owner or director%', pg_temp.new(null, '[]'));
select pg_temp.who(pg_temp.u('02'));
select pg_temp.t('директор — с менеджером, но без главного', pg_temp.new(null, to_jsonb(array[pg_temp.u('05')])::text) = '1' and pg_temp.new(pg_temp.u('05'), '[]') like '%agency owner%');
select pg_temp.who(pg_temp.u('01'));
select pg_temp.t('владелец — как угодно', pg_temp.new(pg_temp.u('04'), to_jsonb(array[pg_temp.u('04'), pg_temp.u('05')])::text) = '1');
reset role; select pg_temp.who('');
select pg_temp.t('служба и миграции работают как раньше', pg_temp.put('2', array[pg_temp.u('04')]) = '1');
select '  ' || case when ok then '✓ ' else '✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '') end from _t order by n;
select count(*) filter (where ok) || ' ok · ' || count(*) filter (where not ok) || ' fail' from _t;
rollback;
