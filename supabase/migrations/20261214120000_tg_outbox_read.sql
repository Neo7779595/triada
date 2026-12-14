-- Журнал отправок в Telegram (telegram_outbox) читают только владелец и директор агентства (и суперадмин).
--
-- Раньше его читало всё агентство, включая клиентов кабинета: политика tg_outbox_read пускала любого с тем же agency_id.
-- А tg-staff пишет в журнал всё, что ушло человеку: название задачи, подзадачи, материалы, комментарий проверяющего.
-- Так сотрудник мог прочесть дело агентства «только для участников» или задачу проекта вне своей области, а клиент —
-- внутреннюю переписку команды. Кабинет журнал не читает; пишут и читают его служебные функции (ключ службы, мимо RLS).
-- Руководитель и так видит все задачи агентства — ему журнал нужен для разбора «почему не пришло».
-- Повторный запуск безопасен; на базе без журнала (временный Postgres без таблицы) ничего не делает.

begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

do $m$
begin
  if to_regclass('public.telegram_outbox') is null then return; end if;
  execute 'alter table public.telegram_outbox enable row level security';
  execute 'drop policy if exists tg_outbox_read on public.telegram_outbox';
  execute $p$create policy tg_outbox_read on public.telegram_outbox for select to authenticated using (
    (select public.is_super())
    or (agency_id = (select public.my_agency()) and (select public.planner_manager())))$p$;
end $m$;

commit;
