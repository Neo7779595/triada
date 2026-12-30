-- Откат 20261230083000_kb_memory. Итоги, причины опозданий и отметки «пригодилось» пропадут; сами уроки останутся
begin;
drop trigger if exists kb_summary_on_close on public.projects;
drop trigger if exists kb_summary_on_cycle on public.project_cycles;
drop function if exists public.kb_summary_on_close();
drop function if exists public.kb_summary_on_cycle();
drop function if exists public.kb_summary_write(uuid, int, text, jsonb, date, date, timestamptz, boolean);
drop function if exists public.kb_summary_no(uuid, date, int);
drop table if exists public.kb_summary_money;
drop table if exists public.kb_summaries;
drop function if exists public.kb_summary_note_stamp();
drop table if exists public.kb_delays;
drop function if exists public.kb_stage_of(uuid, uuid);
drop table if exists public.kb_lesson_hits;
alter table public.kb_lessons drop column if exists todo, drop column if exists service, drop column if exists sphere, drop column if exists situation;
commit;
