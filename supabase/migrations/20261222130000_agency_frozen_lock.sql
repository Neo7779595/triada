-- Замороженное агентство: в кабинете ничего нельзя менять — только написать в поддержку.
--
-- Раньше заморозка (agencies.status = 'suspended') ограничивала только часть кнопок на экране: задачи, проекты и всё
-- остальное по-прежнему записывались. Права на экране — удобство, не защита, поэтому запрет — в базе.
--
-- 1. Любая запись (insert / update / delete) в любую таблицу public от человека из замороженного агентства (auth.uid())
--    — ошибка agency_frozen: напрямую, через функции базы (security definer) и через решения в Telegram, которые
--    ставят auth.uid() решившего (review_decide_tg). Правило — на оператор, поэтому дешёвое.
-- 2. Профили (profiles): человек замороженного агентства правит только свою строку (вход обновляет служебные поля;
--    роль и агентство защищены profile_self_guard).
-- 3. Записи без пользователя (служебный ключ: функции provision-client / provision-member, google-auth, бот клиента):
--    в замороженное агентство нельзя завести сотрудника, клиента, проект, подключить Google; клиент не согласует
--    материал кнопкой в Telegram (client_approval_decide_tg).
-- 4. Файлы (storage.objects): человек замороженного агентства не загружает, не меняет и не удаляет.
--
-- Не задевает: владельца платформы (он замораживает, продлевает, снимает заморозку и удаляет агентство), чтение,
-- cron и рассылки бота (напоминания продолжают приходить), анонимные формы (бриф, бронь), прямые отправки в Telegram
-- функцией tg-send — кабинет их не вызывает, пока закрыт экраном заморозки.
-- Служебные таблицы с «_» в начале и таблицы расширений — вне правила. Новая таблица получает правило повторным
-- запуском этой миграции (она идемпотентна); тест проверяет, что правило стоит на всех таблицах.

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
       and not exists (select 1 from pg_depend d where d.objid = c.oid and d.deptype = 'e')
  loop
    execute format('drop trigger if exists agency_frozen_guard on public.%I', r.relname);
    execute format('create trigger agency_frozen_guard before insert or update or delete on public.%I '
                   'for each statement execute function public.agency_frozen_guard()', r.relname);
  end loop;
end $$;

-- заморожено ли агентство (для записей без пользователя)
create or replace function public.agency_frozen_ag(p_agency uuid) returns boolean
language sql stable security definer set search_path to 'public', 'pg_temp' as $$
  select coalesce((select a.status = 'suspended' from public.agencies a where a.id = p_agency), false)
$$;
revoke all on function public.agency_frozen_ag(uuid) from public, anon, authenticated;

-- построчно: профили, новые проекты и подключения Google, решения клиента по материалам
create or replace function public.agency_frozen_row() returns trigger
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare uid uuid := auth.uid();
begin
  if coalesce(public.is_super(), false) then return case when tg_op = 'DELETE' then old else new end; end if;
  if tg_table_name = 'profiles' then
    if uid is not null and public.agency_frozen_me() and (tg_op <> 'UPDATE' or new.id is distinct from uid or old.id is distinct from uid) then
      raise exception 'agency_frozen' using errcode = '42501';
    end if;
    if tg_op = 'INSERT' and public.agency_frozen_ag(new.agency_id) then raise exception 'agency_frozen' using errcode = '42501'; end if;
  elsif tg_table_name in ('projects', 'google_accounts') then
    if public.agency_frozen_ag(new.agency_id) then raise exception 'agency_frozen' using errcode = '42501'; end if;
  elsif tg_table_name = 'task_approvals' then
    if new.status is distinct from old.status
       and exists (select 1 from public.projects p where p.id = new.project_id and public.agency_frozen_ag(p.agency_id)) then
      raise exception 'agency_frozen' using errcode = '42501';
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
revoke all on function public.agency_frozen_row() from public, anon, authenticated;

drop trigger if exists agency_frozen_row on public.profiles;
create trigger agency_frozen_row before insert or update or delete on public.profiles
  for each row execute function public.agency_frozen_row();
drop trigger if exists agency_frozen_row on public.projects;
create trigger agency_frozen_row before insert on public.projects
  for each row execute function public.agency_frozen_row();
drop trigger if exists agency_frozen_row on public.google_accounts;
create trigger agency_frozen_row before insert on public.google_accounts
  for each row execute function public.agency_frozen_row();
drop trigger if exists agency_frozen_row on public.task_approvals;
create trigger agency_frozen_row before update on public.task_approvals
  for each row execute function public.agency_frozen_row();

-- файлы: дополнительное ограничение поверх правил бакетов
drop policy if exists agency_frozen_ins on storage.objects;
create policy agency_frozen_ins on storage.objects as restrictive for insert to authenticated
  with check (not public.agency_frozen_me());
drop policy if exists agency_frozen_upd on storage.objects;
create policy agency_frozen_upd on storage.objects as restrictive for update to authenticated
  using (not public.agency_frozen_me()) with check (not public.agency_frozen_me());
drop policy if exists agency_frozen_del on storage.objects;
create policy agency_frozen_del on storage.objects as restrictive for delete to authenticated
  using (not public.agency_frozen_me());
