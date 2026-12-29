-- Короткий логин: кого находит, что отвечает чужому и как держит подбор.
create or replace function public.t31(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t31(text, boolean, text) to authenticated, anon;
truncate public._results;
insert into agencies values ('a3100000-0000-0000-0000-000000000001', 'DeTroyd Smart'), ('a3100000-0000-0000-0000-000000000002', 'DTR SYSTEM');
insert into profiles (id, agency_id, role, archived_at) values
  ('00000000-0000-0000-0000-0000000031a1', 'a3100000-0000-0000-0000-000000000001', 'agency_owner', null),
  ('00000000-0000-0000-0000-0000000031a2', 'a3100000-0000-0000-0000-000000000002', 'member', null),
  ('00000000-0000-0000-0000-0000000031a3', 'a3100000-0000-0000-0000-000000000001', 'client', null),
  ('00000000-0000-0000-0000-0000000031a4', null, 'superadmin', null),
  ('00000000-0000-0000-0000-0000000031a5', 'a3100000-0000-0000-0000-000000000001', 'member', now()),
  ('00000000-0000-0000-0000-0000000031a6', 'a3100000-0000-0000-0000-000000000001', 'member', null);
insert into auth.users (id, email, encrypted_password, banned_until) values
  ('00000000-0000-0000-0000-0000000031a1', 'miron@smart.triada.app', crypt('One-111', gen_salt('bf', 4)), null),
  ('00000000-0000-0000-0000-0000000031a2', 'Miron@dtr.triada.app', crypt('Two-222', gen_salt('bf', 4)), null),
  ('00000000-0000-0000-0000-0000000031a3', 'klient@smart.triada.app', crypt('Three-3', gen_salt('bf', 4)), null),
  ('00000000-0000-0000-0000-0000000031a4', 'root31@triada.app', crypt('Root-1', gen_salt('bf', 4)), null),
  ('00000000-0000-0000-0000-0000000031a5', 'gone@smart.triada.app', crypt('Gone-1', gen_salt('bf', 4)), null),
  ('00000000-0000-0000-0000-0000000031a6', 'ban@smart.triada.app', crypt('Ban-1', gen_salt('bf', 4)), now() + interval '1 day');
select t31('клиент: короткий логин и пароль — полный адрес', login_resolve('klient', 'Three-3') = '{"state":"ok","email":"klient@smart.triada.app"}'::jsonb);
select t31('регистр и пробелы в логине не мешают', login_resolve('  KLIENT ', 'Three-3')->>'state' = 'ok');
select t31('один логин в двух агентствах: пароль решает, чей кабинет', login_resolve('miron', 'One-111')->>'email' = 'miron@smart.triada.app' and login_resolve('miron', 'Two-222')->>'email' = 'Miron@dtr.triada.app');
select t31('неверный пароль и несуществующий логин отвечают одинаково', login_resolve('klient', 'x') = '{"state":"no"}'::jsonb and login_resolve('nobody31', 'x') = '{"state":"no"}'::jsonb);
select t31('суперадмин, уволенный и заблокированный — нет', login_resolve('root31', 'Root-1')->>'state' = 'no' and login_resolve('gone', 'Gone-1')->>'state' = 'no' and login_resolve('ban', 'Ban-1')->>'state' = 'no');
select t31('полный адрес, подстановки и пустое — нет', login_resolve('klient@smart.triada.app', 'Three-3')->>'state' = 'no' and login_resolve('kl%', 'Three-3')->>'state' = 'no' and login_resolve('', '')->>'state' = 'no' and login_resolve(null, null)->>'state' = 'no');
update auth.users set encrypted_password = crypt('Same-1', gen_salt('bf', 4)) where id in ('00000000-0000-0000-0000-0000000031a1', '00000000-0000-0000-0000-0000000031a2');
select t31('тёзки с одинаковым паролем: не пускаем ни в один кабинет и не называем ни адрес, ни агентство', login_resolve('miron', 'Same-1') = '{"state":"many"}'::jsonb, login_resolve('miron', 'Same-1')::text);
select t31('ID выдан каждому при создании, шесть цифр, без повторов', (select count(*) = 6 and count(distinct code) = 6 and bool_and(code ~ '^[1-9][0-9]{5}$') from _login_ids where user_id::text like '%0000000031a_'));
select t31('тёзки с одинаковым паролем: по ID каждый попадает в свой кабинет',
  login_resolve((select code from _login_ids where user_id::text like '%0031a1'), 'Same-1')->>'email' = 'miron@smart.triada.app' and login_resolve((select code from _login_ids where user_id::text like '%0031a2'), 'Same-1')->>'email' = 'Miron@dtr.triada.app');
select t31('ID без верного пароля не пускает и ничего не говорит', login_resolve((select code from _login_ids where user_id::text like '%0031a1'), 'x') = '{"state":"no"}'::jsonb);
select t31('ID суперадмина и уволенного не пускает', login_resolve((select code from _login_ids where user_id::text like '%0031a4'), 'Root-1')->>'state' = 'no' and login_resolve((select code from _login_ids where user_id::text like '%0031a5'), 'Gone-1')->>'state' = 'no');
insert into profiles (id, agency_id, role) values ('00000000-0000-0000-0000-0000000031a7', 'a3100000-0000-0000-0000-000000000002', 'member');
insert into auth.users (id, email, encrypted_password) select '00000000-0000-0000-0000-0000000031a7', code || '@dtr.triada.app', crypt('Same-1', gen_salt('bf', 4)) from _login_ids where user_id::text like '%0031a1';
select t31('чей-то логин совпал с чужим ID, и пароль тот же: ID главнее', login_resolve((select code from _login_ids where user_id::text like '%0031a1'), 'Same-1')->>'email' = 'miron@smart.triada.app');
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000031a2', false), set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000031a2"}', false);
select t31('сотрудник видит свой ID и не видит чужой', my_login_id() ~ '^[1-9][0-9]{5}$' and my_login_id('00000000-0000-0000-0000-0000000031a7') is null and my_login_id('00000000-0000-0000-0000-0000000031a1') is null);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000031a1', false), set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000031a1"}', false);
select t31('владелец видит ID своих людей и не видит ID другого агентства', my_login_id('00000000-0000-0000-0000-0000000031a3') ~ '^[1-9][0-9]{5}$' and my_login_id('00000000-0000-0000-0000-0000000031a2') is null);
select t31('занят ли логин: сотруднику агентства отвечаем', login_free('KLIENT') = false and login_free('novyi') = true);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000031a3', false), set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000031a3"}', false);
select t31('занят ли логин: клиенту и гостю — нет', login_free('klient') is null and not has_function_privilege('anon', 'public.login_free(text)', 'execute'));
reset role;
select set_config('request.jwt.claim.sub', '', false), set_config('request.jwt.claims', '', false);
select t31('таблица ID снаружи не читается и не меняется', not has_table_privilege('authenticated', 'public._login_ids', 'select') and not has_table_privilege('authenticated', 'public._login_ids', 'update') and not has_table_privilege('anon', 'public._login_ids', 'select') and not has_function_privilege('anon', 'public.my_login_id(uuid)', 'execute'));
delete from _login_tries;
do $$ begin for i in 1..10 loop perform login_resolve('klient', 'bad' || i); end loop; end $$;
select t31('десять ошибок — «wait», даже с верным паролем', login_resolve('klient', 'Three-3') = '{"state":"wait"}'::jsonb);
select t31('другой логин при этом работает', login_resolve('miron', 'Same-1')->>'state' = 'many');
update _login_tries set at = now() - interval '16 minutes';
select t31('через 15 минут — снова можно', login_resolve('klient', 'Three-3')->>'state' = 'ok');
delete from _login_tries;
do $$ begin perform set_config('request.headers', '{"cf-connecting-ip":"10.1.1.1","x-forwarded-for":"9.9.9.9"}', true); for i in 1..40 loop perform login_resolve('user' || i, 'x'); end loop; end $$;
select set_config('request.headers', '{"cf-connecting-ip":"10.1.1.1","x-forwarded-for":"8.8.8.8"}', false);
select t31('сорок ошибок с одного адреса по разным логинам — «wait»; подменой x-forwarded-for не обойти', login_resolve('klient', 'Three-3')->>'state' = 'wait');
select set_config('request.headers', '{"cf-connecting-ip":"10.1.1.2"}', false);
select t31('десять ошибок держат свой адрес, а не всех тёзок', (select count(*) from _login_tries where key like 'p:10.1.1.1 %') = 40);
select t31('с другого адреса — работает', login_resolve('klient', 'Three-3')->>'state' = 'ok');
delete from _login_tries;
do $$ begin for i in 1..40 loop perform set_config('request.headers', '{"cf-connecting-ip":"2001:db8:1:2::' || to_hex(i) || '"}', true); perform login_resolve('six' || i, 'x'); end loop; end $$;
select set_config('request.headers', '{"cf-connecting-ip":"2001:db8:1:2:ffff::9"}', false);
select t31('IPv6: смена адреса внутри своей сети предел не обходит', login_resolve('klient', 'Three-3')->>'state' = 'wait');
select set_config('request.headers', '{"cf-connecting-ip":"2001:db8:9:9::1"}', false);
select t31('IPv6: другая сеть работает', login_resolve('klient', 'Three-3')->>'state' = 'ok');
delete from _login_tries;
insert into profiles (id, agency_id, role) select ('00000000-0000-0000-0000-0000000032' || lpad(i::text, 2, '0'))::uuid, 'a3100000-0000-0000-0000-000000000002', 'member' from generate_series(1, 9) i;
insert into auth.users (id, email, encrypted_password) select ('00000000-0000-0000-0000-0000000032' || lpad(i::text, 2, '0'))::uuid, 'tolpa@a' || i || '.triada.app', crypt('Tolpa-' || i, gen_salt('bf', 4)) from generate_series(1, 9) i;
select t31('тёзок больше восьми: просим ID, пароль не перебираем', login_resolve('tolpa', 'Tolpa-1') = '{"state":"many"}'::jsonb);
select t31('и по ID каждый входит', login_resolve((select code from _login_ids where user_id::text like '%003209'), 'Tolpa-9')->>'email' = 'tolpa@a9.triada.app');
delete from auth.users where id::text like '%00000000320_'; delete from profiles where id::text like '%00000000320_'; delete from _login_tries;
select set_config('request.headers', '', false);
set role anon; select t31('вызов без входа работает', login_resolve('klient', 'Three-3')->>'state' = 'ok'); reset role;
select t31('пароли в журнале попыток не хранятся', (select count(*) from _login_tries where key !~ '^[lipa]:' or key ~ '(Three|Same|One|Two|bad)') = 0);
select t31('журнал попыток снаружи не читается, функция — открыта входу', not has_table_privilege('anon', 'public._login_tries', 'select') and not has_table_privilege('authenticated', 'public._login_tries', 'select') and has_function_privilege('anon', 'public.login_resolve(text, text)', 'execute'));
delete from _login_tries; delete from auth.users where id::text like '%0000000031a_'; delete from profiles where id::text like '%0000000031a_'; delete from agencies where id::text like 'a3100000%';
select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else coalesce(' → ' || got, '') end from public._results order by n;
select (select count(*) from public._results where ok) || ' ok · ' || (select count(*) from public._results where not ok) || ' fail';
