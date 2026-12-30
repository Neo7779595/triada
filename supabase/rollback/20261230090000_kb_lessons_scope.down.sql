-- Откат 20261230090000_kb_lessons_scope: уроки снова видит каждый, у кого открыт раздел
begin;
drop policy if exists kb_lessons_finance on public.kb_lessons;
drop policy if exists kb_lessons_scope on public.kb_lessons;
drop trigger if exists kb_lessons_money on public.kb_lessons;
drop function if exists public.kb_lessons_money();
drop function if exists public.kb_has_money(text);
alter table public.kb_lessons drop column if exists has_money;
commit;
