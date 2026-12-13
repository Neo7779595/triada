-- Деньги в Telegram — только с подтверждённого Telegram (миграция 20261213080000_bot_fin_trust).
--
-- Агентство BB: владелец (Telegram 111), директор с правом на финансы (9102), директор без права на
-- финансы (9103), «Смотрит финансы» (9104), ПМ «свои проекты» с правом на финансы (9105), владелец без
-- Telegram; клиент; у BC — свой владелец (9107).
-- Подтверждают свой Telegram: владелец и директор с финансами — да (запись с их номером); владелец без
-- Telegram — «сначала привяжите»; директор без права на финансы, «Смотрит финансы», ПМ «свои проекты»,
-- клиент — отказ (42501). Состояние: у владельца linked и trusted, у владельца без Telegram — нет.
-- Таблицу напрямую не читает и не пишет никто из вошедших (отказ), аноним не вызывает функции.
-- Сменился Telegram у директора (другой номер) — trusted снова false. Выключил — записи нет.
create or replace function public.t_fe(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t_fe(text, boolean, text) to authenticated, anon;
create or replace function public.t_denied(q text) returns boolean language plpgsql as $$
begin execute q; return false; exception when insufficient_privilege then return true; when others then return false; end $$;
grant execute on function public.t_denied(text) to authenticated, anon;
create or replace function public.t_code(q text) returns text language plpgsql as $$
begin execute q; return 'ok'; exception when others then return sqlstate; end $$;
grant execute on function public.t_code(text) to authenticated, anon;
truncate public._results;

insert into agencies values ('bb000000-0000-0000-0000-0000000000a1', 'BB'), ('bc000000-0000-0000-0000-0000000000a2', 'BC');
insert into profiles (id, agency_id, role, full_name, permissions, is_director, tg_user_id) values
  ('00000000-0000-0000-0000-0000000bb0a1', 'bb000000-0000-0000-0000-0000000000a1', 'agency_owner', 'Владелец', '{}', false, '9101'),
  ('00000000-0000-0000-0000-0000000bb0a2', 'bb000000-0000-0000-0000-0000000000a1', 'member', 'Директор', '{"finance":{"view":true}}', true, '9102'),
  ('00000000-0000-0000-0000-0000000bb0a3', 'bb000000-0000-0000-0000-0000000000a1', 'member', 'Директор без финансов', '{}', true, '9103'),
  ('00000000-0000-0000-0000-0000000bb0a4', 'bb000000-0000-0000-0000-0000000000a1', 'member', 'Смотрит финансы', '{"finance":{"view":true}}', false, '9104'),
  ('00000000-0000-0000-0000-0000000bb0a5', 'bb000000-0000-0000-0000-0000000000a1', 'member', 'ПМ свои', '{"finance":{"view":true},"projects":{"scope":"assigned"}}', false, '9105'),
  ('00000000-0000-0000-0000-0000000bb0a6', 'bb000000-0000-0000-0000-0000000000a1', 'agency_owner', 'Владелец без Telegram', '{}', false, null),
  ('00000000-0000-0000-0000-0000000bb0c1', 'bb000000-0000-0000-0000-0000000000a1', 'client', 'Клиент', '{}', false, '9106'),
  ('00000000-0000-0000-0000-0000000bc0a1', 'bc000000-0000-0000-0000-0000000000a2', 'agency_owner', 'Чужой владелец', '{}', false, '9107');

create or replace function pg_temp.as_user(p uuid) returns void language sql as $$
  select set_config('request.jwt.claim.sub', p::text, false) $$;

set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000bb0a1');
select t_fe('владелец подтверждает свой Telegram', t_code('select public.bot_fin_trust_me()') = 'ok');
select t_fe('у владельца: привязан и подтверждён',
  (select public.bot_fin_trust_state()) = '{"can": true, "linked": true, "trusted": true}'::jsonb,
  (select public.bot_fin_trust_state())::text);
select t_fe('таблицу подтверждений вошедший не читает и не пишет',
  t_denied('select * from public.bot_fin_trust')
  and t_denied($q$insert into public.bot_fin_trust values ('00000000-0000-0000-0000-0000000bb0a4', '9104', now())$q$));
select pg_temp.as_user('00000000-0000-0000-0000-0000000bb0a2');
select t_fe('директор с правом на финансы подтверждает', t_code('select public.bot_fin_trust_me()') = 'ok');
select pg_temp.as_user('00000000-0000-0000-0000-0000000bb0a6');
select t_fe('владелец без Telegram — «сначала привяжите» (22023), состояние: можно, не привязан',
  t_code('select public.bot_fin_trust_me()') = '22023'
  and (select public.bot_fin_trust_state()) = '{"can": true, "linked": false, "trusted": false}'::jsonb,
  (select public.bot_fin_trust_state())::text);
select pg_temp.as_user('00000000-0000-0000-0000-0000000bb0a3');
select t_fe('директор без права на финансы — отказ, can=false',
  t_code('select public.bot_fin_trust_me()') = '42501' and (select public.bot_fin_trust_state()->>'can') = 'false');
select pg_temp.as_user('00000000-0000-0000-0000-0000000bb0a4');
select t_fe('«Смотрит финансы» (не видит совладельцев) — отказ', t_code('select public.bot_fin_trust_me()') = '42501');
select pg_temp.as_user('00000000-0000-0000-0000-0000000bb0a5');
select t_fe('ПМ «свои проекты» с правом на финансы — отказ', t_code('select public.bot_fin_trust_me()') = '42501');
select pg_temp.as_user('00000000-0000-0000-0000-0000000bb0c1');
select t_fe('клиент — отказ', t_code('select public.bot_fin_trust_me()') = '42501');
reset role;
select set_config('request.jwt.claim.sub', '', false);
set role anon;
select t_fe('аноним функции не вызывает', t_denied('select public.bot_fin_trust_me()') and t_denied('select public.bot_fin_trust_state()'));
reset role;

select t_fe('записаны ровно владелец (9101) и директор (9102)',
  (select string_agg(tg_user_id, ',' order by tg_user_id) from public.bot_fin_trust
    where profile_id in (select id from profiles where agency_id = 'bb000000-0000-0000-0000-0000000000a1')) = '9101,9102');
update profiles set tg_user_id = '9199' where id = '00000000-0000-0000-0000-0000000bb0a2';
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000bb0a2');
select t_fe('у директора сменился Telegram — подтверждение больше не совпадает',
  (select public.bot_fin_trust_state()->>'trusted') = 'false');
select pg_temp.as_user('00000000-0000-0000-0000-0000000bb0a1');
-- запись функции не видна соседнему подзапросу того же оператора — проверяем отдельным
select set_config('t.off', t_code('select public.bot_fin_trust_off()'), false);
select t_fe('владелец выключил — записи нет',
  current_setting('t.off') = 'ok' and (select public.bot_fin_trust_state()->>'trusted') = 'false');
reset role;

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
