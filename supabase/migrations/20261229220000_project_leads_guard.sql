-- Менеджеров проекта (projects.leads) добавляют и убирают владелец и директор (решение владельца 2026-12-29).
--
-- leads дают права: менеджер проекта ставит его цели, пишет риски, принимает задачи. Правила таблицы пускали к правке любого, кому
-- разрешено править проекты, и сотрудник мог вписать себя сам. Главного менеджера (lead_id) по-прежнему меняет только владелец:
-- guard_project_settings; от lead_id зависит, кто видит LTV.
-- Форма настроек пишет главного и в leads тоже, поэтому сравниваем списки без него: обычное сохранение проходит у всех.
-- Без входа (служебный ключ, миграции) не вмешиваемся. Повторный запуск не падает.
-- Откат: supabase/rollback/20261229220000_project_leads_guard.down.sql.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '60s';

create or replace function public.project_leads_set(p_leads jsonb, p_main uuid) returns text[]
language sql immutable set search_path to 'public' as $$
  select coalesce(array_agg(distinct x order by x), '{}') from jsonb_array_elements_text(case when jsonb_typeof(p_leads) = 'array' then p_leads else '[]'::jsonb end) x
  where x is distinct from p_main::text
$$;

create or replace function public.guard_project_leads() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if auth.uid() is null or exists (select 1 from public.profiles p where p.id = auth.uid() and p.archived_at is null
    and (p.role in ('superadmin', 'agency_owner') or (p.role = 'member' and coalesce(p.is_director, false)))) then return new; end if;
  if jsonb_typeof(new.leads) is distinct from 'array' and new.leads is not null
     or public.project_leads_set(new.leads, new.lead_id) is distinct from public.project_leads_set(old.leads, old.lead_id) then
    raise exception 'project leads can be changed only by agency owner or director';
  end if;
  return new;
end $$;
revoke all on function public.guard_project_leads() from public, anon, authenticated;
revoke all on function public.project_leads_set(jsonb, uuid) from public, anon, authenticated;
drop trigger if exists trg_guard_project_leads on public.projects;
create trigger trg_guard_project_leads before update of leads on public.projects for each row execute function public.guard_project_leads();

commit;
