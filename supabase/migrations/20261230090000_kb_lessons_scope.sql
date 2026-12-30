-- Кому какие уроки видны. Раньше урок видел каждый, у кого открыта «База знаний»: и с суммами, и с закрытых ему проектов.
--   1. Урок с суммами (has_money ставит триггер) видит тот, кому открыты «Финансы», и сам автор.
--   2. Закреплённое наблюдение (rule_key) — факт о конкретном проекте: сотрудник с частью проектов видит только свои.
--      Урок, который написал человек (rule_key пуст), помогает всем и по проектам не прячется (решение 30.12.2026).
-- Правила ограничивающие (restrictive): прежние — агентство и право на раздел — остаются. Повторный запуск не падает.
-- Откат: supabase/rollback/20261230090000_kb_lessons_scope.down.sql
begin;
set local lock_timeout = '3s';
alter table public.kb_lessons add column if not exists has_money boolean not null default false;

create or replace function public.kb_has_money(t text) returns boolean language sql immutable set search_path to 'public', 'pg_temp' as $$
  select coalesce(t, '') ~* '(\d[\d\s.,]*\s*((млрд|млн|тыс|mlrd|mln|ming)\.?\s*)?(сум(а|ов|ы|ах)?\M|so.?m\M|[$€₽]|usd|uzs|руб(л[а-яё]*)?\M|доллар)|[$€₽]\s*\d|\d[\d\s.,]*\s*(млрд|млн|mlrd|mln)\M)' $$;
revoke all on function public.kb_has_money(text) from public, anon;
grant execute on function public.kb_has_money(text) to authenticated;

create or replace function public.kb_lessons_money() returns trigger language plpgsql set search_path to 'public', 'pg_temp' as $$
begin
  -- «маржа» и «цена лида» — про деньги целиком, даже если в тексте одни проценты
  new.has_money := coalesce(new.rule_key, '') in ('svc', 'cpl') or public.kb_has_money(concat_ws(' ', new.title, new.body, new.todo, new.math::text, new.facts::text));
  return new;
end $$;
revoke all on function public.kb_lessons_money() from public, anon, authenticated;
drop trigger if exists kb_lessons_money on public.kb_lessons;
create trigger kb_lessons_money before insert or update on public.kb_lessons for each row execute function public.kb_lessons_money();
update public.kb_lessons set has_money = has_money;

drop policy if exists kb_lessons_scope on public.kb_lessons;
create policy kb_lessons_scope on public.kb_lessons as restrictive for select to authenticated
  using (coalesce(rule_key, '') = '' or project_id is null or created_by = (select auth.uid()) or (select public.rls_scope_all())
    or coalesce(project_id = any ((select public.rls_member_projects())::uuid[]), false));
drop policy if exists kb_lessons_finance on public.kb_lessons;
create policy kb_lessons_finance on public.kb_lessons as restrictive for select to authenticated
  using (not has_money or created_by = (select auth.uid()) or (select public.can_view('finance')));
commit;
