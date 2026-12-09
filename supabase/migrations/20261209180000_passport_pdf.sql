-- «Паспорт проекта»: агентство загружает PDF, клиент их видит.
--
-- Новый раздел project_presentations.section = 'passport'. Режима показа у
-- него нет: анкета брифа показывается по своему флагу, а PDF — каждый по своей
-- отметке «Клиенту». Клиент видит отмеченные файлы своего проекта, пока раздел
-- «Паспорт проекта» у него не скрыт агентством.
--
-- Меняются: ограничение на section, проверка пути в корзине (prs_path_ok) и
-- правило чтения клиентом (prs_client_read). Прежний текст — в
-- 20261209120000_project_presentations.sql и 20261209150000_strategy_both.sql.
-- Правила для стратегии и SMM переписаны дословно.

begin;
set local lock_timeout = '3s';
set local statement_timeout = '60s';

-- Новое ограничение шире старого: все строки ему заведомо удовлетворяют.
alter table public.project_presentations drop constraint if exists project_presentations_section_check;
alter table public.project_presentations add constraint project_presentations_section_check
  check (section in ('strategy', 'smm', 'passport')) not valid;
alter table public.project_presentations validate constraint project_presentations_section_check;
-- Имя ограничения взято по умолчанию Postgres (сверено с боевой базой). Если бы
-- старое ограничение называлось иначе, drop выше ничего бы не сделал — тогда
-- миграция падает здесь, а не оставляет паспорт молча неработающим.
do $$ begin
  if exists (select 1 from pg_constraint where conrelid = 'public.project_presentations'::regclass and contype = 'c'
              and pg_get_constraintdef(oid) ~ 'section' and pg_get_constraintdef(oid) !~ 'passport') then
    raise exception 'project_presentations: осталось ограничение на section без passport';
  end if;
end $$;

create or replace function public.prs_path_ok(path text)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select coalesce((
    select can_see_project(p.id)
      from projects p
     where can_edit('projects')   -- запас: путь «годен» только тому, кто вправе класть файлы
       and path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/(strategy|smm|passport)/[0-9]+_[a-z0-9]{8}\.pdf$'
       and split_part(path, '/', 1) = my_agency()::text
       and p.agency_id = my_agency()
       and p.id::text = split_part(path, '/', 2)
  ), false)
$$;
revoke all on function public.prs_path_ok(text) from public, anon;
grant execute on function public.prs_path_ok(text) to authenticated;

drop policy if exists prs_client_read on public.project_presentations;
create policy prs_client_read on public.project_presentations
  for select using (
    client_visible
    and is_client_of(project_id)
    and case section
      when 'passport' then not cl_module_hidden(project_id, 'passport')
      else cl_view(project_id, section) in ('pdf', 'both')
           and not cl_module_hidden(project_id, case section when 'strategy' then 'board' else 'reports' end)
    end
  );

commit;

-- ─── Откат (вручную, если понадобится) ───────────────────────────────────
-- delete from public.project_presentations where section = 'passport';  -- и файлы */passport/* в корзине
-- затем: ограничение section in ('strategy','smm'); prs_path_ok с (strategy|smm);
-- prs_client_read из 20261209150000_strategy_both.sql.
