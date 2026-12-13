-- Финансы по области проектов: операции и планы — по своим проектам, агентское — только при области «все».
--
-- Было: в таблицах финансов (fin_ops, fin_plans, fin_accounts, fin_months, fin_settings) читать мог любой, кому
-- открыты финансы (can_view('finance')), писать — кто их правит (can_edit('finance')), без учёта области проектов.
-- Сотрудник, которому открыты только свои проекты (в профиле permissions.projects.scope = 'assigned'), через API
-- читал все операции агентства — вместе с зарплатами (расход с сотрудником в «Кому», без проекта: так их пишет
-- кабинет с этапа «время команды в P&L») и выплатами владельцам в закрытых месяцах — и мог править общие
-- расходы, счета, доли и закрывать или отменять месяцы. Экран показывал ему только его проекты, но права на
-- экране — удобство, не защита.
-- Стало. Владелец, суперадмин, директор (can_bypass_project_scope) и сотрудник с областью «все» — как раньше.
-- Сотрудник с областью «свои проекты»:
--   fin_ops, fin_plans — читает и пишет только строки своих проектов (project_members); строки без проекта
--     (общие расходы, зарплаты, планы агентства) ему не видны и не доступны;
--   fin_months (закрытые месяцы: итоги агентства и выплаты владельцам) — ни читать, ни закрывать, ни отменять:
--     отмена распределения гасит проводки без проекта, которых он не видит, — месяц стал бы «не распределён»,
--     а выплаты остались бы в силе;
--   fin_accounts, fin_settings — читает, как раньше (его экрану нужны названия счетов), но не меняет.
-- Без права на финансы, клиент, чужое агентство и аноним — ничего, как раньше.
-- Заодно: планы, счета и настройки больше нельзя удалить из кабинета насовсем (правила «for all» разделены на
-- запись и правку) — кабинет и так снимает их в архив, а не удаляет; удалять может суперадмин.
-- На 2026-12-13 в боевой базе нет сотрудников с правом на финансы и областью «свои проекты» — никто ничего
-- не теряет. Не тронуто: fin_owners (у неё своё правило can_see_owners), fin_snapshots (закрыта 20261212090000).
-- Повторный запуск безопасен. Откат: supabase/rollback/20261213010000_fin_ops_scope.down.sql.
begin;
set local lock_timeout = '3s';

alter table public.fin_ops enable row level security;
alter table public.fin_plans enable row level security;
alter table public.fin_accounts enable row level security;
alter table public.fin_months enable row level security;
alter table public.fin_settings enable row level security;

drop policy if exists fin_ops_read on public.fin_ops;
drop policy if exists fin_ops_insert on public.fin_ops;
drop policy if exists fin_ops_update on public.fin_ops;
drop policy if exists fin_ops_super_all on public.fin_ops;
drop policy if exists fin_plans_read on public.fin_plans;
drop policy if exists fin_plans_write on public.fin_plans;
drop policy if exists fin_plans_insert on public.fin_plans;
drop policy if exists fin_plans_update on public.fin_plans;
drop policy if exists fin_plans_super_all on public.fin_plans;
drop policy if exists fin_accounts_read on public.fin_accounts;
drop policy if exists fin_accounts_write on public.fin_accounts;
drop policy if exists fin_accounts_insert on public.fin_accounts;
drop policy if exists fin_accounts_update on public.fin_accounts;
drop policy if exists fin_accounts_super_all on public.fin_accounts;
drop policy if exists fin_months_read on public.fin_months;
drop policy if exists fin_months_insert on public.fin_months;
drop policy if exists fin_months_update on public.fin_months;
drop policy if exists fin_months_super_all on public.fin_months;
drop policy if exists fin_settings_read on public.fin_settings;
drop policy if exists fin_settings_write on public.fin_settings;
drop policy if exists fin_settings_insert on public.fin_settings;
drop policy if exists fin_settings_update on public.fin_settings;
drop policy if exists fin_settings_super_all on public.fin_settings;

/* Строка «своя» для операций и планов: область «все» (или обход области) — любая строка агентства;
   область «свои» — только с проектом из своих. Агентское (месяцы, правка счетов и настроек) — только область «все». */
create policy fin_ops_read on public.fin_ops for select to authenticated
  using (agency_id = (select public.my_agency()) and (select public.can_view('finance'))
         and ((select public.rls_scope_all()) or project_id = any ((select public.rls_member_projects())::uuid[])));
create policy fin_ops_insert on public.fin_ops for insert to authenticated
  with check (agency_id = (select public.my_agency()) and (select public.can_edit('finance'))
              and ((select public.rls_scope_all()) or project_id = any ((select public.rls_member_projects())::uuid[])));
create policy fin_ops_update on public.fin_ops for update to authenticated
  using (agency_id = (select public.my_agency()) and (select public.can_edit('finance'))
         and ((select public.rls_scope_all()) or project_id = any ((select public.rls_member_projects())::uuid[])))
  with check (agency_id = (select public.my_agency()) and (select public.can_edit('finance'))
              and ((select public.rls_scope_all()) or project_id = any ((select public.rls_member_projects())::uuid[])));
create policy fin_ops_super_all on public.fin_ops for all to authenticated
  using ((select public.is_super())) with check ((select public.is_super()));

create policy fin_plans_read on public.fin_plans for select to authenticated
  using (agency_id = (select public.my_agency()) and (select public.can_view('finance'))
         and ((select public.rls_scope_all()) or project_id = any ((select public.rls_member_projects())::uuid[])));
create policy fin_plans_insert on public.fin_plans for insert to authenticated
  with check (agency_id = (select public.my_agency()) and (select public.can_edit('finance'))
              and ((select public.rls_scope_all()) or project_id = any ((select public.rls_member_projects())::uuid[])));
create policy fin_plans_update on public.fin_plans for update to authenticated
  using (agency_id = (select public.my_agency()) and (select public.can_edit('finance'))
         and ((select public.rls_scope_all()) or project_id = any ((select public.rls_member_projects())::uuid[])))
  with check (agency_id = (select public.my_agency()) and (select public.can_edit('finance'))
              and ((select public.rls_scope_all()) or project_id = any ((select public.rls_member_projects())::uuid[])));
create policy fin_plans_super_all on public.fin_plans for all to authenticated
  using ((select public.is_super())) with check ((select public.is_super()));

create policy fin_accounts_read on public.fin_accounts for select to authenticated
  using (agency_id = (select public.my_agency()) and (select public.can_view('finance')));
create policy fin_accounts_insert on public.fin_accounts for insert to authenticated
  with check (agency_id = (select public.my_agency()) and (select public.can_edit('finance')) and (select public.rls_scope_all()));
create policy fin_accounts_update on public.fin_accounts for update to authenticated
  using (agency_id = (select public.my_agency()) and (select public.can_edit('finance')) and (select public.rls_scope_all()))
  with check (agency_id = (select public.my_agency()) and (select public.can_edit('finance')) and (select public.rls_scope_all()));
create policy fin_accounts_super_all on public.fin_accounts for all to authenticated
  using ((select public.is_super())) with check ((select public.is_super()));

create policy fin_months_read on public.fin_months for select to authenticated
  using (agency_id = (select public.my_agency()) and (select public.can_view('finance')) and (select public.rls_scope_all()));
create policy fin_months_insert on public.fin_months for insert to authenticated
  with check (agency_id = (select public.my_agency()) and (select public.can_edit('finance')) and (select public.rls_scope_all()));
create policy fin_months_update on public.fin_months for update to authenticated
  using (agency_id = (select public.my_agency()) and (select public.can_edit('finance')) and (select public.rls_scope_all()))
  with check (agency_id = (select public.my_agency()) and (select public.can_edit('finance')) and (select public.rls_scope_all()));
create policy fin_months_super_all on public.fin_months for all to authenticated
  using ((select public.is_super())) with check ((select public.is_super()));

create policy fin_settings_read on public.fin_settings for select to authenticated
  using (agency_id = (select public.my_agency()) and (select public.can_view('finance')));
create policy fin_settings_insert on public.fin_settings for insert to authenticated
  with check (agency_id = (select public.my_agency()) and (select public.can_edit('finance')) and (select public.rls_scope_all()));
create policy fin_settings_update on public.fin_settings for update to authenticated
  using (agency_id = (select public.my_agency()) and (select public.can_edit('finance')) and (select public.rls_scope_all()))
  with check (agency_id = (select public.my_agency()) and (select public.can_edit('finance')) and (select public.rls_scope_all()));
create policy fin_settings_super_all on public.fin_settings for all to authenticated
  using ((select public.is_super())) with check ((select public.is_super()));

/* правила складываются через «или»: любое забытое правило снова открыло бы таблицу */
do $$
declare extra text;
begin
  select string_agg(tablename || '.' || policyname, ', ') into extra from pg_policies
   where schemaname = 'public' and tablename in ('fin_ops', 'fin_plans', 'fin_accounts', 'fin_months', 'fin_settings')
     and policyname not in (
       'fin_ops_read', 'fin_ops_insert', 'fin_ops_update', 'fin_ops_super_all',
       'fin_plans_read', 'fin_plans_insert', 'fin_plans_update', 'fin_plans_super_all',
       'fin_accounts_read', 'fin_accounts_insert', 'fin_accounts_update', 'fin_accounts_super_all',
       'fin_months_read', 'fin_months_insert', 'fin_months_update', 'fin_months_super_all',
       'fin_settings_read', 'fin_settings_insert', 'fin_settings_update', 'fin_settings_super_all');
  if extra is not null then
    raise exception 'финансы: есть другие правила доступа (%), разберитесь до применения', extra;
  end if;
end $$;

revoke all on public.fin_ops, public.fin_plans, public.fin_accounts, public.fin_months, public.fin_settings from anon;
revoke truncate, references, trigger on public.fin_ops, public.fin_plans, public.fin_accounts, public.fin_months, public.fin_settings from authenticated;

commit;
