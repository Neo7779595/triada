-- Вход для резервных копий. Выполняет владелец в Supabase → SQL Editor.
-- Менять таблицы он не может, но читает ВСЁ, в том числе отпечатки паролей и ключи подключений. Поэтому пароль от него — как пароль от базы.
-- Пароль придумывает сама база и показывает один раз, в результате запроса. Он нужен только секрету BACKUP_DB_PASSWORD
-- в закрытом репозитории копий; никому его не присылайте. Запустили ещё раз — пароль сменился, старый не работает.
-- Убрать вход: drop owned by backup_reader; drop role backup_reader;
do $$ declare p text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''); begin
  if not exists (select 1 from pg_roles where rolname = 'backup_reader') then create role backup_reader; end if;
  execute format('alter role backup_reader login bypassrls connection limit 10 password %L', p);
  alter role backup_reader set default_transaction_read_only = on;
  grant pg_read_all_data to backup_reader;
  perform set_config('backup.p', p, false);
end $$;
select current_setting('backup.p') as "Скопируйте это в секрет BACKUP_DB_PASSWORD";
