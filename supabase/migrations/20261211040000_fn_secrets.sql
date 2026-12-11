-- Секреты для вызовов функций из базы — в Vault, а не в тексте триггеров.
--
-- Раньше триггер брони звал booking-notify с ключом публикации прямо в адресе
-- (?key=…): ключ лежал открытым текстом в коде триггера и в коде функции. Теперь:
--   * у каждого такого вызова свой случайный секрет в Vault (имя «fn:<функция>»);
--   * триггер читает его из Vault в момент вызова и шлёт заголовком x-fn-secret;
--   * функция сверяет заголовок через fn_secret_ok() — значение секрета наружу не выходит;
--   * сменить секрет — одной командой в базе, без правки кода и без показа значения:
--       select vault.update_secret(id, encode(sha256(gen_random_uuid()::text::bytea), 'hex'))
--       from vault.secrets where name = 'fn:booking-notify';

/* Сверить присланный секрет с секретом из Vault. Только для службы (edge-функций). */
create or replace function public.fn_secret_ok(p_name text, p_value text) returns boolean
language plpgsql stable security definer set search_path to public, pg_temp as $$
declare s text;
begin
  if p_name is null or p_value is null or length(p_value) < 32 or length(p_value) > 256 then return false; end if;
  select decrypted_secret into s from vault.decrypted_secrets where name = 'fn:' || p_name;
  if s is null or length(s) < 32 then return false; end if;
  -- сравниваем хеши: время сравнения не зависит от того, сколько символов совпало
  return sha256(convert_to(s, 'UTF8')) = sha256(convert_to(p_value, 'UTF8'));
end $$;
revoke all on function public.fn_secret_ok(text, text) from public, anon, authenticated;
grant execute on function public.fn_secret_ok(text, text) to service_role;

/* Секрет вызова booking-notify — создаём один раз, случайный (значение нигде не печатается). */
do $$
begin
  if not exists (select 1 from vault.decrypted_secrets where name = 'fn:booking-notify') then
    perform vault.create_secret(encode(sha256(convert_to(gen_random_uuid()::text || clock_timestamp()::text || random()::text, 'UTF8')), 'hex'),
                                'fn:booking-notify', 'заголовок x-fn-secret: триггер брони → booking-notify');
  end if;
end $$;

/* Триггер брони: новый участник — уведомление ему. Ключа в адресе больше нет. */
create or replace function public._booking_member_notify_new() returns trigger
language plpgsql security definer set search_path to public, pg_temp as $$
declare s text;
begin
  select decrypted_secret into s from vault.decrypted_secrets where name = 'fn:booking-notify';
  if s is null then return null; end if;
  perform net.http_post(
    url := 'https://frotqycnpnrsgncdylbq.supabase.co/functions/v1/booking-notify',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-fn-secret', s),
    body := jsonb_build_object('booking_id', new.booking_id, 'member_id', new.member_id, 'role', new.role),
    timeout_milliseconds := 5000
  );
  return null;
exception when others then
  -- не роняем вставку из-за проблем с уведомлением
  return null;
end $$;
revoke all on function public._booking_member_notify_new() from public, anon, authenticated;
