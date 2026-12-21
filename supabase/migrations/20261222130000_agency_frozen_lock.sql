-- Замороженное агентство: в кабинете ничего нельзя менять — только написать в поддержку.
--
-- Раньше заморозка (agencies.status = 'suspended') ограничивала только часть кнопок на экране: задачи, проекты и всё
-- остальное по-прежнему записывались. Права на экране — удобство, не защита, поэтому запрет — в базе:
-- перед любой записью (insert / update / delete) в любую таблицу public проверяется, не заморожено ли агентство
-- того, кто пишет (auth.uid()). Заморожено — ошибка agency_frozen, и запись не проходит — ни напрямую, ни через функции
-- базы (security definer), ни через бота от имени человека (решения по задачам ставят auth.uid() решившего).
--
-- Не задевает: владельца платформы (он и замораживает, и снимает заморозку), записи без пользователя (cron, сервисные
-- задачи), чтение. Профиль (profiles) открыт: при входе кабинет обновляет его служебные поля; роль и агентство в нём
-- и так защищены profile_self_guard. Служебные таблицы с «_» в начале имени — тоже вне правила.
-- Новая таблица получает правило повторным запуском этой миграции (она идемпотентна).

create or replace function public.agency_frozen_me() returns boolean
language sql stable security definer set search_path to 'public', 'pg_temp' as $$
  select coalesce((select a.status = 'suspended'
                     from public.profiles p join public.agencies a on a.id = p.agency_id
                    where p.id = auth.uid() and coalesce(p.role::text, '') <> 'superadmin'), false)
$$;
revoke all on function public.agency_frozen_me() from public, anon;
grant execute on function public.agency_frozen_me() to authenticated;

create or replace function public.agency_frozen_guard() returns trigger
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
begin
  if auth.uid() is not null and public.agency_frozen_me() then
    raise exception 'agency_frozen' using errcode = '42501',
      hint = 'Кабинет заморожен администратором платформы — напишите в поддержку';
  end if;
  return null;
end $$;
revoke all on function public.agency_frozen_guard() from public, anon, authenticated;

do $$
declare r record;
begin
  for r in
    select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relispartition
       and c.relname <> 'profiles' and left(c.relname, 1) <> '_'
  loop
    execute format('drop trigger if exists agency_frozen_guard on public.%I', r.relname);
    execute format('create trigger agency_frozen_guard before insert or update or delete on public.%I '
                   'for each statement execute function public.agency_frozen_guard()', r.relname);
  end loop;
end $$;
