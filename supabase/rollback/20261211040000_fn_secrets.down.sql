-- Откат 20261211040000_fn_secrets.sql — только вместе с откатом booking-notify на версию,
-- которая принимает ключ в адресе. Секрет в Vault оставляем (безвреден).
begin;
drop function if exists public.fn_secret_ok(text, text);
commit;
-- Прежний триггер _booking_member_notify_new брал ключ публикации из своего текста —
-- его не восстанавливаем: этот ключ считается раскрытым.
