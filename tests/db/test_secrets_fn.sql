-- Секреты вызовов функций из базы: лежат в Vault, сверяются fn_secret_ok, наружу не выходят.
-- Идёт после test_presentations.sql: оттуда _results и refused().
create or replace function public.t18(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t18(text, boolean, text) to authenticated, anon;
truncate public._results;

select t18('миграция завела секрет fn:booking-notify — 64 знака (sha256 в hex)',
  (select length(decrypted_secret) = 64 from vault.decrypted_secrets where name = 'fn:booking-notify'));
select t18('повторный запуск миграции секрет не меняет (один секрет)',
  (select count(*) = 1 from vault.decrypted_secrets where name = 'fn:booking-notify'));
select t18('верный секрет — да',
  fn_secret_ok('booking-notify', (select decrypted_secret from vault.decrypted_secrets where name = 'fn:booking-notify')));
select t18('чужой той же длины — нет', not fn_secret_ok('booking-notify', repeat('a', 64)));
select t18('короткий, пустой, длинный, null — нет',
  not fn_secret_ok('booking-notify', 'abc') and not fn_secret_ok('booking-notify', '') and not fn_secret_ok('booking-notify', repeat('a', 300))
  and not fn_secret_ok('booking-notify', null) and not fn_secret_ok(null, repeat('a', 64)));
select t18('секрет другой функции не подходит',
  not fn_secret_ok('tg-cron', (select decrypted_secret from vault.decrypted_secrets where name = 'fn:booking-notify')));
select t18('сверка — только для службы: кабинет и аноним не вызывают',
  not has_function_privilege('authenticated', 'public.fn_secret_ok(text, text)', 'execute')
  and not has_function_privilege('anon', 'public.fn_secret_ok(text, text)', 'execute')
  and has_function_privilege('service_role', 'public.fn_secret_ok(text, text)', 'execute'));
select t18('в тексте триггера брони нет ключа в адресе — секрет берётся из Vault',
  (select prosrc not ilike '%?key=%' and prosrc ilike '%vault.decrypted_secrets%' and prosrc ilike '%x-fn-secret%'
   from pg_proc where proname = '_booking_member_notify_new'));
set role authenticated;
select t18('сотрудник не читает Vault', refused($q$select count(*) from vault.decrypted_secrets$q$));
reset role;

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
