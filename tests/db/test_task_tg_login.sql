-- Вход в кабинет из Telegram: кого пускает связь, кто её видит и когда она снимается.
create or replace function public.t30(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t30(text, boolean, text) to authenticated;
truncate public._results;
-- запомнить вход целиком: код и ввод кода (отметки частоты сбрасываем: их проверяем отдельно)
create or replace function pg_temp.lk(p uuid, tg text, nm text) returns text language plpgsql as $$ declare a text; begin
  delete from _tg_login_codes; a := tg_login_ask(p, tg, '012345'); if a <> 'ok' then return a; end if; return tg_login_link(p, tg, nm, '012345'); end $$;
insert into agencies values ('a3000000-0000-0000-0000-000000000001', 'T1');
insert into profiles (id, agency_id, role) values
  ('00000000-0000-0000-0000-0000000030a1', 'a3000000-0000-0000-0000-000000000001', 'agency_owner'),
  ('00000000-0000-0000-0000-0000000030a2', 'a3000000-0000-0000-0000-000000000001', 'member'),
  ('00000000-0000-0000-0000-0000000030a3', 'a3000000-0000-0000-0000-000000000001', 'client'),
  ('00000000-0000-0000-0000-0000000030a4', null, 'superadmin'),
  ('00000000-0000-0000-0000-0000000030a5', 'a3000000-0000-0000-0000-000000000001', 'member');
insert into auth.users (id, email, encrypted_password, banned_until) values
  ('00000000-0000-0000-0000-0000000030a1', 'o@t', 'h1', null), ('00000000-0000-0000-0000-0000000030a2', 'm@t', 'h2', null),
  ('00000000-0000-0000-0000-0000000030a3', 'c@t', 'h3', null), ('00000000-0000-0000-0000-0000000030a4', 's@t', 'h4', null),
  ('00000000-0000-0000-0000-0000000030a5', 'b@t', 'h5', now() + interval '1 day');

select t30('связи нет — «none», адрес не назван', tg_login_take('100') = '{"state":"none"}'::jsonb);
select t30('владелец, сотрудник и клиент запоминают вход', pg_temp.lk('00000000-0000-0000-0000-0000000030a1', '101', 'Нур-Ислам') = 'ok'
  and pg_temp.lk('00000000-0000-0000-0000-0000000030a2', '102', 'Мираншах') = 'ok' and pg_temp.lk('00000000-0000-0000-0000-0000000030a3', '103', '') = 'ok');
select t30('суперадмин и заблокированный — нет', pg_temp.lk('00000000-0000-0000-0000-0000000030a4', '104', 'x') = 'denied'
  and pg_temp.lk('00000000-0000-0000-0000-0000000030a5', '105', 'x') = 'denied' and (select count(*) from _tg_logins) = 3);
select t30('по связи входит именно этот человек', tg_login_take('102') = '{"state":"ok","email":"m@t"}'::jsonb);
select pg_temp.lk('00000000-0000-0000-0000-0000000030a3', '113', 'x');
select t30('у одного входа может быть два Telegram', (select count(*) from _tg_logins where profile_id = '00000000-0000-0000-0000-0000000030a3') = 2);
select t30('вошли под другим — связь одна и ведёт к новому', pg_temp.lk('00000000-0000-0000-0000-0000000030a1', '113', 'x') = 'ok' and tg_login_take('113')->>'email' = 'o@t' and (select count(*) from _tg_logins where tg_user_id = '113') = 1);

-- код: чужой человек и чужой Telegram его не используют, пять ошибок — конец, срок пять минут, три кода за десять минут
delete from _tg_login_codes;
select tg_login_ask('00000000-0000-0000-0000-0000000030a1', '201', '111111');
select t30('код не хранится открыто', not exists (select 1 from _tg_login_codes where code_hash like '%111111%'));
select t30('код одного человека не подходит другому и другому Telegram', tg_login_link('00000000-0000-0000-0000-0000000030a2', '201', 'x', '111111') = 'expired' and tg_login_link('00000000-0000-0000-0000-0000000030a1', '202', 'x', '111111') = 'expired');
do $$ begin for i in 1..5 loop perform tg_login_link('00000000-0000-0000-0000-0000000030a1', '201', 'x', '000000'); end loop; end $$;
select t30('после пяти ошибок не подходит и верный код', tg_login_link('00000000-0000-0000-0000-0000000030a1', '201', 'x', '111111') = 'expired');
select t30('второй код за 10 минут — можно', tg_login_ask('00000000-0000-0000-0000-0000000030a1', '201', '222222') = 'ok');
select t30('третий — тоже', tg_login_ask('00000000-0000-0000-0000-0000000030a1', '201', '333333') = 'ok');
select t30('четвёртый — «wait», и через другой Telegram тоже', tg_login_ask('00000000-0000-0000-0000-0000000030a1', '201', '444444') = 'wait' and tg_login_ask('00000000-0000-0000-0000-0000000030a1', '209', '444444') = 'wait');
select tg_login_forget('201');
select t30('«Выйти» предел отправок не обнуляет', tg_login_ask('00000000-0000-0000-0000-0000000030a1', '201', '444444') = 'wait');
select t30('и гасит отправленный код', tg_login_link('00000000-0000-0000-0000-0000000030a1', '201', 'x', '333333') = 'expired');
delete from _tg_login_codes; select tg_login_ask('00000000-0000-0000-0000-0000000030a1', '201', '333333');
update _tg_login_codes set expires_at = now() - interval '1 second';
select t30('через пять минут код не действует', tg_login_link('00000000-0000-0000-0000-0000000030a1', '201', 'x', '333333') = 'expired');
delete from _tg_login_codes;
update auth.users set email = 'detroyd@detroyd.triada.app' where id = '00000000-0000-0000-0000-0000000030a5';
update auth.users set banned_until = null where id = '00000000-0000-0000-0000-0000000030a5';
select t30('общий демо-вход никому не запоминается', pg_temp.lk('00000000-0000-0000-0000-0000000030a5', '205', 'x') = 'denied');

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000030a1', false);
do $$ begin
  perform t30('человек видит только свои связи', (select string_agg(tg_user_id, ',' order by tg_user_id) from _tg_logins) = '101,113');
  begin perform pw_mark from _tg_logins; perform t30('отпечаток пароля браузеру не отдаётся', false); exception when insufficient_privilege then perform t30('отпечаток пароля браузеру не отдаётся', true); end;
  begin insert into _tg_logins (tg_user_id, profile_id, pw_mark) values ('666', '00000000-0000-0000-0000-0000000030a1', 'x'); perform t30('поставить связь из браузера нельзя', false); exception when insufficient_privilege then perform t30('поставить связь из браузера нельзя', true); end;
  begin update _tg_logins set tg_user_id = '666'; perform t30('переписать связь из браузера нельзя', false); exception when insufficient_privilege then perform t30('переписать связь из браузера нельзя', true); end;
  begin perform tg_login_take('102'); perform t30('функции входа из браузера не зовутся', false); exception when insufficient_privilege then perform t30('функции входа из браузера не зовутся', true); end;
  begin perform tg_login_link('00000000-0000-0000-0000-0000000030a1', '667', 'x', '012345'); perform t30('и запоминание — тоже', false); exception when insufficient_privilege then perform t30('и запоминание — тоже', true); end;
  begin perform code_hash from _tg_login_codes; perform t30('коды браузеру не видны', false); exception when insufficient_privilege then perform t30('коды браузеру не видны', true); end;
  begin perform tg_login_forget('102'); perform t30('чужую связь функцией не снять', false); exception when insufficient_privilege then perform t30('чужую связь функцией не снять', true); end;
  delete from _tg_logins where tg_user_id in ('102', '113');
end $$;
reset role;
select t30('снять можно свою, чужая остаётся', (select string_agg(tg_user_id, ',' order by tg_user_id) from _tg_logins) = '101,102,103');

update auth.users set encrypted_password = 'h2-new' where id = '00000000-0000-0000-0000-0000000030a2';
select t30('пароль сменили — Telegram снова просит пароль, связь снята', tg_login_take('102') = '{"state":"password"}'::jsonb and tg_login_take('102') = '{"state":"none"}'::jsonb);
select pg_temp.lk('00000000-0000-0000-0000-0000000030a2', '102', 'x');
update profiles set archived_at = now() where id = '00000000-0000-0000-0000-0000000030a2';
select t30('уволили — связь снята сразу', not exists (select 1 from _tg_logins where tg_user_id = '102') and tg_login_take('102')->>'state' = 'none');
update auth.users set banned_until = now() + interval '1 day' where id = '00000000-0000-0000-0000-0000000030a1';
select t30('учётную запись заблокировали — связь не пускает', tg_login_take('101')->>'state' = 'password');
update auth.users set banned_until = null where id = '00000000-0000-0000-0000-0000000030a1';
select pg_temp.lk('00000000-0000-0000-0000-0000000030a1', '301', 'x');
do $$ begin for i in 1..10 loop perform tg_login_take('301'); end loop; end $$;
select t30('одиннадцатый вход за пять минут — нет', tg_login_take('301')->>'state' = 'none' and exists (select 1 from _tg_logins where tg_user_id = '301'));
select tg_login_forget('301');
select t30('«Выйти» снимает связь', not exists (select 1 from _tg_logins where tg_user_id = '301'));
select t30('секрет кнопки бота создан один', (select count(*) from vault.secrets where name = 'fn:tg-login' and length(secret) = 64) = 1);
select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else coalesce(' → ' || got, '') end from public._results order by n;
select (select count(*) from public._results where ok) || ' ok · ' || (select count(*) from public._results where not ok) || ' fail';
