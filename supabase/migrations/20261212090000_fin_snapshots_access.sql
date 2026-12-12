-- fin_snapshots — помесячная история денег агентства: MRR, себестоимость, прибыль, маржа, клиенты, часы.
--
-- Было: читать и менять (вплоть до удаления) историю мог любой вошедший своего агентства — включая
-- клиентов агентства и сотрудников без доступа к финансам. Проверено на боевой базе: клиент видел
-- 6 месяцев истории прибыли.
-- Стало — как у остальных таблиц финансов (fin_ops, fin_accounts, …):
--   читать — тот, кому открыты финансы (can_view('finance')), и суперадмин;
--   писать (снимок месяца кабинет пишет сам) — тот, кто может править финансы (can_edit('finance'));
--   удалять — только суперадмин. Клиент, сотрудник без права на финансы и аноним — ничего.
--   Сотрудник, которому открыты только его проекты (область «assigned»), агентскую историю не читает и не
--   пишет: его сумма по своим проектам затёрла бы агентскую, а агентские итоги ему не показываются.
--   Директор — как в остальных таблицах финансов: по явному праву на финансы (в боевой базе на 2026-12-12
--   директоров без него нет).
-- Читатели вне браузера не затронуты: Telegram-бот ходит ключом service_role и сам проверяет право
-- на финансы. В кабинете KPI «NRR» у сотрудника без права на финансы будет пустым — это денежная метрика.
-- Повторный запуск безопасен. Откат: supabase/rollback/20261212090000_fin_snapshots_access.down.sql.
begin;
set local lock_timeout = '3s';

alter table public.fin_snapshots enable row level security;
drop policy if exists fin_snap_read on public.fin_snapshots;
drop policy if exists fin_snap_write on public.fin_snapshots;
drop policy if exists fin_snap_insert on public.fin_snapshots;
drop policy if exists fin_snap_update on public.fin_snapshots;
drop policy if exists fin_snap_super_all on public.fin_snapshots;

create policy fin_snap_read on public.fin_snapshots for select to authenticated
  using ((select public.is_super()) or (agency_id = (select public.my_agency()) and (select public.can_view('finance'))
         and ((select public.can_bypass_project_scope()) or (select public.my_project_scope()) = 'all')));
create policy fin_snap_insert on public.fin_snapshots for insert to authenticated
  with check (agency_id = (select public.my_agency()) and (select public.can_edit('finance'))
              and ((select public.can_bypass_project_scope()) or (select public.my_project_scope()) = 'all'));
create policy fin_snap_update on public.fin_snapshots for update to authenticated
  using (agency_id = (select public.my_agency()) and (select public.can_edit('finance'))
         and ((select public.can_bypass_project_scope()) or (select public.my_project_scope()) = 'all'))
  with check (agency_id = (select public.my_agency()) and (select public.can_edit('finance'))
              and ((select public.can_bypass_project_scope()) or (select public.my_project_scope()) = 'all'));
create policy fin_snap_super_all on public.fin_snapshots for all to authenticated
  using ((select public.is_super())) with check ((select public.is_super()));

/* правила складываются через «или»: любое забытое правило снова открыло бы таблицу */
do $$
begin
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'fin_snapshots'
              and policyname not in ('fin_snap_read', 'fin_snap_insert', 'fin_snap_update', 'fin_snap_super_all')) then
    raise exception 'fin_snapshots: есть другие правила доступа (%), разберитесь до применения',
      (select string_agg(policyname, ', ') from pg_policies where schemaname = 'public' and tablename = 'fin_snapshots'
        and policyname not in ('fin_snap_read', 'fin_snap_insert', 'fin_snap_update', 'fin_snap_super_all'));
  end if;
end $$;

revoke all on public.fin_snapshots from anon;
revoke truncate, references, trigger on public.fin_snapshots from authenticated;

commit;
