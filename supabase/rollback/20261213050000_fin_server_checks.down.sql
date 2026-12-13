-- Откат 20261213050000_fin_server_checks: снимает серверные проверки финансов. Данные не меняются.
-- Разово отвязанные привязки (вклад, привязанный к договору) остаются в fin_ops_plan_unlinked; вернуть их,
-- если понадобится:
--   update public.fin_ops o set plan_id = u.plan_id, plan_period = u.plan_period
--     from public.fin_ops_plan_unlinked u where u.op_id = o.id;
-- (экран такие привязки всё равно не засчитывает). Таблица копии при откате не удаляется.
begin;
set local lock_timeout = '3s';
drop trigger if exists fin_ops_plan_check_trg on public.fin_ops;
drop trigger if exists fin_ops_dist_guard_trg on public.fin_ops;
drop trigger if exists fin_months_check_trg on public.fin_months;
drop function if exists public.fin_ops_plan_check();
drop function if exists public.fin_ops_dist_guard();
drop function if exists public.fin_months_check();
drop function if exists public.fin_ops_plan_unlink();
drop function if exists public.fin_plan_kind_ok(text, uuid, text);
drop function if exists public.fin_dist_has_owner(jsonb);
drop function if exists public.fin_dist_v2(jsonb);
drop function if exists public.fin_may_owners();
commit;
