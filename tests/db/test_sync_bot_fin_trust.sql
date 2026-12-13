-- Деньги в Telegram — только с Telegram, подтверждённого одноразовым кодом (миграция 20261213080000_bot_fin_trust).
--
-- Агентство BB: владелец (Telegram 9101), директор с правом на финансы (9102), директор без права на финансы
-- (9103), «Смотрит финансы» (9104), ПМ «свои проекты» с правом на финансы (9105), владелец без Telegram;
-- клиент (9106).
-- Код из кабинета: владелец и директор с финансами — получают FIN-XXXXXXXXXX на 10 минут; владелец без Telegram —
-- «сначала привяжите» (22023); директор без финансов, «Смотрит финансы», ПМ «свои проекты», клиент — отказ (42501).
-- Код у бота (ключ службы): чужой Telegram (9999) с кодом владельца — other_tg, код сгорел; с новым кодом свой — ok,
-- подтверждён, код погашен (второй раз — not_found); просроченный — expired; выдумка — not_found;
-- директора лишили права на финансы до ввода кода — no_right.
-- Вошедшие и аноним не читают таблиц и не вызывают погашение; аноним — и остальное.
-- Сменился Telegram у директора — подтверждение удалено; снят BEFORE-триггером (как при архивировании) — тоже.
-- Владелец выключил — записи нет.
create or replace function public.t_fe(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t_fe(text, boolean, text) to authenticated, anon, service_role;
create or replace function public.t_denied(q text) returns boolean language plpgsql as $$
begin execute q; return false; exception when insufficient_privilege then return true; when others then return false; end $$;
grant execute on function public.t_denied(text) to authenticated, anon;
create or replace function public.t_code(q text) returns text language plpgsql as $$
begin execute q; return 'ok'; exception when others then return sqlstate; end $$;
grant execute on function public.t_code(text) to authenticated, anon;
truncate public._results;

insert into agencies values ('bb000000-0000-0000-0000-0000000000a1', 'BB');
insert into profiles (id, agency_id, role, full_name, permissions, is_director, tg_user_id) values
  ('00000000-0000-0000-0000-0000000bb0a1', 'bb000000-0000-0000-0000-0000000000a1', 'agency_owner', 'Владелец', '{}', false, '9101'),
  ('00000000-0000-0000-0000-0000000bb0a2', 'bb000000-0000-0000-0000-0000000000a1', 'member', 'Директор', '{"finance":{"view":true}}', true, '9102'),
  ('00000000-0000-0000-0000-0000000bb0a3', 'bb000000-0000-0000-0000-0000000000a1', 'member', 'Директор без финансов', '{}', true, '9103'),
  ('00000000-0000-0000-0000-0000000bb0a4', 'bb000000-0000-0000-0000-0000000000a1', 'member', 'Смотрит финансы', '{"finance":{"view":true}}', false, '9104'),
  ('00000000-0000-0000-0000-0000000bb0a5', 'bb000000-0000-0000-0000-0000000000a1', 'member', 'ПМ свои', '{"finance":{"view":true},"projects":{"scope":"assigned"}}', false, '9105'),
  ('00000000-0000-0000-0000-0000000bb0a6', 'bb000000-0000-0000-0000-0000000000a1', 'agency_owner', 'Владелец без Telegram', '{}', false, null),
  ('00000000-0000-0000-0000-0000000bb0c1', 'bb000000-0000-0000-0000-0000000000a1', 'client', 'Клиент', '{}', false, '9106');

create or replace function pg_temp.as_user(p uuid) returns void language sql as $$
  select set_config('request.jwt.claim.sub', p::text, false) $$;
create or replace function pg_temp.code_of(p uuid) returns text language sql as $$
  select code from public.bot_fin_trust_code where profile_id = p $$;

set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000bb0a1');
select set_config('t.c1', (public.bot_fin_trust_code())->>'code', false);
select t_fe('владелец получает код FIN- на 10 минут', current_setting('t.c1') ~ '^FIN-[0-9A-F]{10}$', current_setting('t.c1'));
select t_fe('до ввода кода не подтверждён; видно хвост своего номера',
  (select public.bot_fin_trust_state()) = '{"can": true, "linked": true, "tg_name": null, "tg_tail": "9101", "trusted": false}'::jsonb,
  (select public.bot_fin_trust_state())::text);
select t_fe('таблицы подтверждений и кодов вошедший не читает и не пишет; погасить код сам не может',
  t_denied('select * from public.bot_fin_trust') and t_denied('select * from public.bot_fin_trust_code')
  and t_denied($q$insert into public.bot_fin_trust values ('00000000-0000-0000-0000-0000000bb0a4', '9104', now())$q$)
  and t_denied($q$select public.bot_fin_trust_redeem('FIN-0000000000', '9101')$q$));
select pg_temp.as_user('00000000-0000-0000-0000-0000000bb0a2');
select set_config('t.c2', (public.bot_fin_trust_code())->>'code', false);
select t_fe('директор с правом на финансы получает код', current_setting('t.c2') ~ '^FIN-');
select pg_temp.as_user('00000000-0000-0000-0000-0000000bb0a6');
select t_fe('владелец без Telegram — «сначала привяжите» (22023), состояние: можно, не привязан',
  t_code('select public.bot_fin_trust_code()') = '22023'
  and (select public.bot_fin_trust_state()) = '{"can": true, "linked": false, "tg_name": null, "tg_tail": null, "trusted": false}'::jsonb,
  (select public.bot_fin_trust_state())::text);
select pg_temp.as_user('00000000-0000-0000-0000-0000000bb0a3');
select t_fe('директор без права на финансы — отказ, can=false',
  t_code('select public.bot_fin_trust_code()') = '42501' and (select public.bot_fin_trust_state()->>'can') = 'false');
select pg_temp.as_user('00000000-0000-0000-0000-0000000bb0a4');
select t_fe('«Смотрит финансы» (не видит совладельцев) — отказ', t_code('select public.bot_fin_trust_code()') = '42501');
select pg_temp.as_user('00000000-0000-0000-0000-0000000bb0a5');
select t_fe('ПМ «свои проекты» с правом на финансы — отказ', t_code('select public.bot_fin_trust_code()') = '42501');
select pg_temp.as_user('00000000-0000-0000-0000-0000000bb0c1');
select t_fe('клиент — отказ', t_code('select public.bot_fin_trust_code()') = '42501');
reset role;
select set_config('request.jwt.claim.sub', '', false);
set role anon;
select t_fe('аноним функции не вызывает', t_denied('select public.bot_fin_trust_code()') and t_denied('select public.bot_fin_trust_state()')
  and t_denied($q$select public.bot_fin_trust_redeem('FIN-0000000000', '9101')$q$));
reset role;

set role service_role;
select t_fe('бот: чужой Telegram с кодом владельца — other_tg, и код сгорел (свой с ним уже not_found)',
  public.bot_fin_trust_redeem(current_setting('t.c1'), '9999') = 'other_tg');
select t_fe('… свой с тем же кодом — not_found', public.bot_fin_trust_redeem(current_setting('t.c1'), '9101') = 'not_found');
reset role;
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000bb0a1');
select set_config('t.c1', (public.bot_fin_trust_code())->>'code', false);
reset role;
set role service_role;
select t_fe('бот: свой Telegram с новым кодом — ok', public.bot_fin_trust_redeem(lower(current_setting('t.c1')), ' 9101 ') = 'ok');
select t_fe('бот: тот же код второй раз — not_found, выдумка — not_found',
  public.bot_fin_trust_redeem(current_setting('t.c1'), '9101') = 'not_found' and public.bot_fin_trust_redeem('FIN-ABCDEF0123', '9101') = 'not_found');
reset role;
update public.bot_fin_trust_code set expires_at = now() - interval '1 minute' where profile_id = '00000000-0000-0000-0000-0000000bb0a2';
set role service_role;
select t_fe('бот: просроченный код — expired', public.bot_fin_trust_redeem(current_setting('t.c2'), '9102') = 'expired');
reset role;
insert into public.bot_fin_trust_code values ('00000000-0000-0000-0000-0000000bb0a2', 'FIN-1111111111', now() + interval '5 minutes');
update profiles set permissions = '{}' where id = '00000000-0000-0000-0000-0000000bb0a2';
set role service_role;
select t_fe('бот: директора лишили права на финансы — no_right', public.bot_fin_trust_redeem('FIN-1111111111', '9102') = 'no_right');
reset role;

select t_fe('подтверждён ровно владелец (9101)',
  (select string_agg(tg_user_id, ',' order by tg_user_id) from public.bot_fin_trust
    where profile_id in (select id from profiles where agency_id = 'bb000000-0000-0000-0000-0000000000a1')) = '9101');
insert into public.bot_fin_trust values ('00000000-0000-0000-0000-0000000bb0a2', '9102', now());
update profiles set tg_user_id = '9199' where id = '00000000-0000-0000-0000-0000000bb0a2';
select t_fe('у директора сменился Telegram — подтверждение удалено',
  not exists (select 1 from public.bot_fin_trust where profile_id = '00000000-0000-0000-0000-0000000bb0a2'));
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000bb0a1');
select t_fe('у владельца — подтверждён', (select public.bot_fin_trust_state()->>'trusted') = 'true');
reset role;
-- отвязка BEFORE-триггером (как profile_on_archive_revoke_tg при архивировании): Telegram сняли не в SET запроса
create or replace function pg_temp.revoke_tg() returns trigger language plpgsql as $$
begin if new.full_name = 'Отвязать' then new.tg_user_id := null; end if; return new; end $$;
insert into profiles (id, agency_id, role, full_name, permissions, is_director, tg_user_id) values
  ('00000000-0000-0000-0000-0000000bb0a7', 'bb000000-0000-0000-0000-0000000000a1', 'agency_owner', 'Второй владелец', '{}', false, '9107');
insert into public.bot_fin_trust values ('00000000-0000-0000-0000-0000000bb0a7', '9107', now());
create trigger t_revoke_tg before update on profiles for each row execute function pg_temp.revoke_tg();
update profiles set full_name = 'Отвязать' where id = '00000000-0000-0000-0000-0000000bb0a7';
drop trigger t_revoke_tg on profiles;
select t_fe('Telegram снят другим триггером (как при архивировании) — подтверждение удалено',
  not exists (select 1 from public.bot_fin_trust where profile_id = '00000000-0000-0000-0000-0000000bb0a7'));
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000bb0a1');
-- запись функции не видна соседнему подзапросу того же оператора — проверяем отдельным
select set_config('t.off', t_code('select public.bot_fin_trust_off()'), false);
select t_fe('владелец выключил — записи нет',
  current_setting('t.off') = 'ok' and (select public.bot_fin_trust_state()->>'trusted') = 'false');
reset role;

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
