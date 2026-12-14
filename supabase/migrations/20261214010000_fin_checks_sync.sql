-- Проверки значений в таблицах финансов — как в боевой базе (сверено чтением 2026-12-14).
--
-- В боевой базе эти ограничения есть давно (их ставили не миграциями этого репозитория), а в репозитории их не было:
-- тестовая заглушка и миграции разрешали любое значение. Главное — fin_plans.flow: экран подставляет его в разметку,
-- и только ограничение базы гарантирует 'in' или 'out' (экран после этапа 6 тоже не подставляет его как есть).
-- Здесь — те же имена и те же условия. В боевой базе миграция ничего не меняет: каждое ограничение добавляется,
-- только если его ещё нет; NOT NULL там уже стоит. Повторный запуск не падает. RLS не меняется.
begin;
set local lock_timeout = '3s';

create or replace function pg_temp.add_check(tbl regclass, name text, def text) returns void language plpgsql as $$
begin
  if not exists (select 1 from pg_constraint where conrelid = tbl and conname = name) then
    execute format('alter table %s add constraint %I check (%s)', tbl, name, def);
  end if;
end $$;

-- регулярные платежи
alter table public.fin_plans alter column flow set not null;
alter table public.fin_plans alter column amount set not null;
select pg_temp.add_check('public.fin_plans', 'fin_plans_flow_check', $c$flow = any (array['in', 'out'])$c$);
select pg_temp.add_check('public.fin_plans', 'fin_plans_amount_check', $c$amount > 0$c$);
select pg_temp.add_check('public.fin_plans', 'fin_plans_day_of_month_check', $c$day_of_month >= 1 and day_of_month <= 31$c$);

-- операции
alter table public.fin_ops alter column kind set not null;
alter table public.fin_ops alter column amount set not null;
alter table public.fin_ops alter column interest set not null;
select pg_temp.add_check('public.fin_ops', 'fin_ops_kind_check', $c$kind = any (array['income', 'prepay', 'lend_in', 'loan_in', 'owner_in', 'adjust_in',
  'expense', 'refund_out', 'lend_out', 'loan_repay', 'owner_out', 'adjust_out', 'transfer'])$c$);
select pg_temp.add_check('public.fin_ops', 'fin_ops_amount_check', $c$amount > 0$c$);
select pg_temp.add_check('public.fin_ops', 'fin_ops_interest_check', $c$interest >= 0$c$);
select pg_temp.add_check('public.fin_ops', 'fin_ops_interest_fits', $c$interest <= amount$c$);
select pg_temp.add_check('public.fin_ops', 'fin_ops_transfer_shape', $c$case when kind = 'transfer'
  then account_to is not null and account_id is not null and account_to <> account_id
  else account_to is null and account_id is not null end$c$);

-- счета, совладельцы, настройки
select pg_temp.add_check('public.fin_accounts', 'fin_accounts_kind_check', $c$kind = any (array['cash', 'card', 'bank', 'wallet'])$c$);
select pg_temp.add_check('public.fin_accounts', 'fin_accounts_purpose_chk', $c$purpose is null or purpose = any (array['reserve', 'charity', 'active'])$c$);
select pg_temp.add_check('public.fin_owners', 'fin_owners_share_pct_check', $c$share_pct >= 0 and share_pct <= 100$c$);
select pg_temp.add_check('public.fin_settings', 'fin_settings_close_day_chk', $c$close_day >= 1 and close_day <= 28$c$);
select pg_temp.add_check('public.fin_settings', 'fin_settings_pct_chk', $c$reserve_pct >= 0 and charity_pct >= 0 and owners_pct >= 0
  and reserve_pct + charity_pct + owners_pct <= 100$c$);
select pg_temp.add_check('public.fin_settings', 'fin_settings_reserve_pct_check', $c$reserve_pct >= 0 and reserve_pct <= 100$c$);
select pg_temp.add_check('public.fin_settings', 'fin_settings_reserve_target_months_check', $c$reserve_target_months >= 0$c$);

commit;
