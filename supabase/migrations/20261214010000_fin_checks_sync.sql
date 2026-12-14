-- Проверки значений в таблицах финансов — как в боевой базе (сверено чтением 2026-12-14).
--
-- В боевой базе эти ограничения есть давно (их ставили не миграциями этого репозитория), а в репозитории их не было:
-- тестовая заглушка и миграции разрешали любое значение. Главное — fin_plans.flow: экран подставляет его в разметку,
-- и только ограничение базы гарантирует 'in' или 'out' (экран после этапа 6 тоже не подставляет его как есть).
-- Здесь — те же имена и те же условия. В боевой базе миграция ничего не меняет: каждое ограничение добавляется,
-- только если его ещё нет, а уже стоящее сверяется с ожидаемым (другое условие или NOT VALID — ошибка и откат);
-- NOT NULL — только где его нет. Повторный запуск не падает. RLS не меняется.
--
-- Боевая база, 2026-12-14 (select conname, pg_get_constraintdef(oid) from pg_constraint, все convalidated):
--   fin_accounts_kind_check      CHECK ((kind = ANY (ARRAY['cash'::text, 'card'::text, 'bank'::text, 'wallet'::text])))
--   fin_accounts_purpose_chk     CHECK (((purpose IS NULL) OR (purpose = ANY (ARRAY['reserve'::text, 'charity'::text, 'active'::text]))))
--   fin_ops_amount_check         CHECK ((amount > 0))
--   fin_ops_interest_check       CHECK ((interest >= 0))
--   fin_ops_interest_fits        CHECK ((interest <= amount))
--   fin_ops_kind_check           CHECK ((kind = ANY (ARRAY['income'::text, 'prepay'::text, 'lend_in'::text, 'loan_in'::text, 'owner_in'::text,
--                                'adjust_in'::text, 'expense'::text, 'refund_out'::text, 'lend_out'::text, 'loan_repay'::text, 'owner_out'::text,
--                                'adjust_out'::text, 'transfer'::text])))
--   fin_ops_transfer_shape       CHECK (CASE WHEN (kind = 'transfer'::text) THEN ((account_to IS NOT NULL) AND (account_id IS NOT NULL)
--                                AND (account_to <> account_id)) ELSE ((account_to IS NULL) AND (account_id IS NOT NULL)) END)
--   fin_owners_share_pct_check   CHECK (((share_pct >= (0)::numeric) AND (share_pct <= (100)::numeric)))
--   fin_plans_amount_check       CHECK ((amount > 0))
--   fin_plans_day_of_month_check CHECK (((day_of_month >= 1) AND (day_of_month <= 31)))
--   fin_plans_flow_check         CHECK ((flow = ANY (ARRAY['in'::text, 'out'::text])))
--   fin_settings_close_day_chk   CHECK (((close_day >= 1) AND (close_day <= 28)))
--   fin_settings_pct_chk         CHECK (((reserve_pct >= (0)::numeric) AND (charity_pct >= (0)::numeric) AND (owners_pct >= (0)::numeric)
--                                AND (((reserve_pct + charity_pct) + owners_pct) <= (100)::numeric)))
--   fin_settings_reserve_pct_check            CHECK (((reserve_pct >= (0)::numeric) AND (reserve_pct <= (100)::numeric)))
--   fin_settings_reserve_target_months_check  CHECK ((reserve_target_months >= (0)::numeric))
begin;
set local lock_timeout = '3s';

/* Добавить ограничение, если его нет. Если под этим именем уже есть — оно должно быть тем же самым и проверенным
   (convalidated): иначе — ошибка, и вся миграция откатывается. Так применение в боевой базе — заодно и сверка с ней. */
create or replace function pg_temp.add_check(p_tbl regclass, p_name text, p_def text) returns void language plpgsql as $$
declare cur text; ok boolean; want text;
begin
  select pg_get_constraintdef(oid), convalidated into cur, ok from pg_constraint where conrelid = p_tbl and conname = p_name;
  if cur is null then
    execute format('alter table %s add constraint %I check (%s)', p_tbl, p_name, p_def);
    return;
  end if;
  -- как это условие выглядит у Postgres: то же ограничение на пустой копии таблицы
  execute format('create temp table _chk_copy (like %s)', p_tbl);
  execute format('alter table _chk_copy add constraint %I check (%s)', p_name, p_def);
  select pg_get_constraintdef(oid) into want from pg_constraint where conrelid = '_chk_copy'::regclass and conname = p_name;
  drop table _chk_copy;
  if cur is distinct from want or not ok then
    raise exception 'Ограничение % на % расходится с ожидаемым: есть «%»%, ждём «%»', p_name, p_tbl, cur, case when ok then '' else ' (NOT VALID)' end, want;
  end if;
end $$;
-- NOT NULL — только если его ещё нет (в боевой базе уже есть: без блокировки таблицы)
create or replace function pg_temp.not_null(p_tbl regclass, p_col text) returns void language plpgsql as $$
begin
  if not (select attnotnull from pg_attribute where attrelid = p_tbl and attname = p_col) then
    execute format('alter table %s alter column %I set not null', p_tbl, p_col);
  end if;
end $$;

-- регулярные платежи
select pg_temp.not_null('public.fin_plans', 'flow');
select pg_temp.not_null('public.fin_plans', 'amount');
select pg_temp.add_check('public.fin_plans', 'fin_plans_flow_check', $c$flow = any (array['in', 'out'])$c$);
select pg_temp.add_check('public.fin_plans', 'fin_plans_amount_check', $c$amount > 0$c$);
select pg_temp.add_check('public.fin_plans', 'fin_plans_day_of_month_check', $c$day_of_month >= 1 and day_of_month <= 31$c$);

-- операции
select pg_temp.not_null('public.fin_ops', 'kind');
select pg_temp.not_null('public.fin_ops', 'amount');
select pg_temp.not_null('public.fin_ops', 'interest');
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
