-- Откат 20261212050000_gcal_assignees.sql — только вручную. Делать после отката функции google-cal на прежнюю версию
-- (новая читает profiles.google_email_ok и зовёт gcal_lease/gcal_take). Календари перестанут обновляться в течение
-- минуты, очередь, аренда, лимит писем и подтверждение почты удаляются. Ежечасное google-cal-hourly остаётся с заголовком
-- x-fn-secret: секрет fn:google-cal в Vault не трогаем — прежней функции он не нужен, а ключ в адрес задания
-- не возвращаем (так он снова лёг бы в cron.job открытым текстом); прежней функции задание вернёт руками владелец.
begin;
set local lock_timeout = '3s';
do $$ begin
  if to_regclass('cron.job') is not null and exists (select 1 from cron.job where jobname = 'gcal-sync-queue') then
    perform cron.unschedule('gcal-sync-queue');
  end if;
end $$;
drop trigger if exists trg_gcal_task_ins on public.project_tasks;
drop trigger if exists trg_gcal_task_upd on public.project_tasks;
drop trigger if exists trg_gcal_task_del on public.project_tasks;
drop trigger if exists trg_gcal_stage_ins on public.project_stages;
drop trigger if exists trg_gcal_stage_upd on public.project_stages;
drop trigger if exists trg_gcal_stage_del on public.project_stages;
drop trigger if exists trg_gcal_project on public.projects;
drop trigger if exists trg_gcal_profile on public.profiles;
drop trigger if exists trg_gcal_mail_trust on public.profiles;
drop trigger if exists trg_zz_gcal_mail_trust on public.profiles;
drop function if exists public._gcal_task_trg();
drop function if exists public._gcal_stage_trg();
drop function if exists public._gcal_project_trg();
drop function if exists public._gcal_profile_trg();
drop function if exists public._gcal_mail_trust();
drop function if exists public.gcal_sync_due();
drop function if exists public.gcal_enqueue(uuid);
drop function if exists public.gcal_take(int, int);
drop function if exists public.gcal_lease(uuid, int);
drop function if exists public.gcal_release(uuid);
drop function if exists public.gcal_mail_quota(uuid, int);
drop function if exists public.gcal_mail_cap();
drop table if exists public.gcal_sync_queue;
drop table if exists public.gcal_sync_lease;
drop table if exists public.gcal_mail_count;
alter table public.profiles drop column if exists google_email_ok;
commit;
