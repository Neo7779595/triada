-- Агентства: пароль владельца, его логин, токен бота агентства, чат владельца в Telegram
-- и код привязки командной группы — больше не читаются и не пишутся из кабинета.
--
-- Строку агентства по правилам доступа видит каждый его участник — и сотрудник,
-- и клиент (agencies_member_read: id = my_agency()). А права на чтение у ролей
-- anon/authenticated были на всю таблицу, поэтому любой клиент агентства мог
-- прочитать пароль владельца открытым текстом (и получал его в событиях realtime).
-- С кодом командной группы клиент мог привязать свою группу и получать сводки
-- агентства. Эти колонки нужны только служебным функциям (мини-приложение, оплата,
-- бот) — они ходят ключом service_role; код группы владелец получает функцией
-- agency_team_code().
--
-- Как устроено: права на таблицу целиком у anon/authenticated сняты (чтение и правка),
-- выданы поколоночно — на все колонки, кроме пяти скрытых.
-- ⚠ Новая колонка agencies теперь не видна кабинету, пока миграция её не выдаст:
--   grant select (колонка), update (колонка) on public.agencies to anon, authenticated;
-- Тест tests/db/test_secrets_agencies.sql упадёт, если колонку забыли выдать.

do $$
declare cols text;
begin
  select string_agg(quote_ident(column_name), ', ' order by ordinal_position) into cols
  from information_schema.columns
  where table_schema = 'public' and table_name = 'agencies'
    and column_name not in ('access_pass', 'access_login', 'tg_bot_token', 'tg_owner_chat', 'tg_team_code');
  execute 'revoke select, insert, update on public.agencies from anon, authenticated';
  execute format('grant select (%s), update (%s) on public.agencies to anon, authenticated', cols, cols);
end $$;

/* Новый код командной группы ищет свободное значение по колонке, которую кабинету
   больше не видно, — выполняется от владельца функции. */
alter function public.gen_team_link_code() security definer;
alter function public.gen_team_link_code() set search_path to public, pg_temp;
revoke all on function public.gen_team_link_code() from public, anon, authenticated;

/* Код привязки командной группы — владельцу агентства, суперадмину и тем, кто ведёт команду. */
create or replace function public.agency_team_code() returns text
language sql stable security definer set search_path to public, pg_temp as $$
  select a.tg_team_code from public.agencies a
  where a.id = public.my_agency()
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.archived_at is null and p.role::text <> 'client')
    and (public.my_role() = 'agency_owner' or public.is_super() or coalesce(public.can_edit('team'), false))
$$;
revoke all on function public.agency_team_code() from public, anon;
grant execute on function public.agency_team_code() to authenticated;

/* Коды, которые до сих пор видели все участники агентства, меняем на новые
   (уже привязанные группы остаются привязанными). Только при первом запуске:
   отметка — комментарий у функции agency_team_code. */
do $$
begin
  if coalesce(obj_description('public.agency_team_code()'::regprocedure, 'pg_proc'), '') <> 'codes rotated 20261211' then
    update public.agencies set tg_team_code = public.gen_team_link_code() where tg_team_code is not null;
    comment on function public.agency_team_code() is 'codes rotated 20261211';
  end if;
end $$;
