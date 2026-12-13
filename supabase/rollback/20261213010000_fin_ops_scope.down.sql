-- Откат 20261213010000_fin_ops_scope: правила fin_ops, fin_plans, fin_accounts, fin_months, fin_settings как в боевой
-- базе до миграции (сверено 2026-12-13). Возвращает дыру: сотрудник «свои проекты» с правом на финансы снова читает
-- все операции, зарплаты и выплаты владельцам и правит агентское. Права анонима не возвращаем: ему в финансах нечего делать.
begin;
set local lock_timeout = '3s';
do $$ declare r record; begin
  for r in select tablename, policyname from pg_policies where schemaname = 'public'
            and tablename in ('fin_ops', 'fin_plans', 'fin_accounts', 'fin_months', 'fin_settings') loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop; end $$;
create policy fin_ops_read on public.fin_ops for select using ((agency_id = (select public.my_agency())) and (select public.can_view('finance')));
create policy fin_ops_insert on public.fin_ops for insert with check ((agency_id = (select public.my_agency())) and (select public.can_edit('finance')));
create policy fin_ops_update on public.fin_ops for update using ((agency_id = (select public.my_agency())) and (select public.can_edit('finance')))
  with check ((agency_id = (select public.my_agency())) and (select public.can_edit('finance')));
create policy fin_ops_super_all on public.fin_ops for all using ((select public.is_super())) with check ((select public.is_super()));
create policy fin_plans_read on public.fin_plans for select using ((agency_id = (select public.my_agency())) and (select public.can_view('finance')));
create policy fin_plans_write on public.fin_plans for all using ((agency_id = (select public.my_agency())) and (select public.can_edit('finance')))
  with check ((agency_id = (select public.my_agency())) and (select public.can_edit('finance')));
create policy fin_plans_super_all on public.fin_plans for all using ((select public.is_super())) with check ((select public.is_super()));
create policy fin_accounts_read on public.fin_accounts for select using ((agency_id = (select public.my_agency())) and (select public.can_view('finance')));
create policy fin_accounts_write on public.fin_accounts for all using ((agency_id = (select public.my_agency())) and (select public.can_edit('finance')))
  with check ((agency_id = (select public.my_agency())) and (select public.can_edit('finance')));
create policy fin_accounts_super_all on public.fin_accounts for all using ((select public.is_super())) with check ((select public.is_super()));
create policy fin_months_read on public.fin_months for select using ((agency_id = (select public.my_agency())) and (select public.can_view('finance')));
create policy fin_months_insert on public.fin_months for insert with check ((agency_id = (select public.my_agency())) and (select public.can_edit('finance')));
create policy fin_months_update on public.fin_months for update using ((agency_id = (select public.my_agency())) and (select public.can_edit('finance')))
  with check ((agency_id = (select public.my_agency())) and (select public.can_edit('finance')));
create policy fin_months_super_all on public.fin_months for all using ((select public.is_super())) with check ((select public.is_super()));
create policy fin_settings_read on public.fin_settings for select using ((agency_id = (select public.my_agency())) and (select public.can_view('finance')));
create policy fin_settings_write on public.fin_settings for all using ((agency_id = (select public.my_agency())) and (select public.can_edit('finance')))
  with check ((agency_id = (select public.my_agency())) and (select public.can_edit('finance')));
create policy fin_settings_super_all on public.fin_settings for all using ((select public.is_super())) with check ((select public.is_super()));
commit;
