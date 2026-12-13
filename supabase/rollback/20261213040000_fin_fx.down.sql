-- Откат 20261213040000_fin_fx: снимает расписание курса ЦБ и убирает справочник курсов.
-- Кабинет без справочника показывает переключатель СУМ / $ неактивным («курс ЦБ ещё не загружен»),
-- суммы — в сумах; записи финансов курс не меняет, поэтому ничего больше откатывать не нужно.
begin;
set local lock_timeout = '3s';
do $$
begin
  if to_regclass('cron.job') is null then return; end if;
  perform cron.unschedule(jobid) from cron.job where jobname in ('fin-fx-cbu-daily', 'fin-fx-cbu-apply');
end $$;
drop function if exists public.fin_fx_install();
drop function if exists public.fin_fx_apply();
drop function if exists public.fin_fx_refill(integer, date);
drop function if exists public.fin_fx_backfill(integer, date);
drop function if exists public.fin_fx_daily(date);
drop function if exists public.fin_fx_fetch(date, text);
drop function if exists public.fin_fx_month_ends(integer, date);
drop function if exists public.fin_fx_parse(text, text, date);
drop function if exists public.fin_fx_parse(text, text);
drop table if exists public.fin_fx_requests;
drop table if exists public.fin_fx_rates;
commit;
