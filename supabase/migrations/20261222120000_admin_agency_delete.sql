-- Удаление агентства из кабинета администратора.
--
-- Заказ и код оплаты ссылаются друг на друга (orders.pay_intent_id ↔ pay_intents.order_id), а код оплаты — ещё и
-- на агентство (каскад). Когда заказ привязан и к агентству, и к его коду оплаты (оплата продления из кабинета),
-- «delete from agencies» обнулял ссылки каскадом в неудачном порядке и падал на orders_pay_intent_id_fkey:
-- агентство нельзя было удалить. Функция сначала отвязывает заказы от кодов оплаты этого агентства и коды — от заказов,
-- затем удаляет агентство; всё одной транзакцией. Заказы остаются в истории оплат (ссылка на агентство обнуляется,
-- как и раньше, правилом ON DELETE SET NULL). Только владелец платформы. Повторный запуск безопасен.

create or replace function public.admin_agency_delete(p_agency uuid)
returns void language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
begin
  if not coalesce(public.is_super(), false) then raise exception 'not_allowed' using errcode = '42501'; end if;
  perform 1 from public.agencies where id = p_agency for update;
  if not found then raise exception 'agency_not_found' using errcode = 'P0002'; end if;
  -- профиль владельца платформы удалился бы каскадом вместе с агентством — и доступ к админке пропал бы
  if exists (select 1 from public.profiles where agency_id = p_agency and role::text = 'superadmin') then
    raise exception 'has_superadmin' using errcode = '42501';
  end if;
  update public.orders set pay_intent_id = null
    where pay_intent_id in (select id from public.pay_intents where agency_id = p_agency);
  update public.pay_intents set order_id = null where agency_id = p_agency and order_id is not null;
  delete from public.agencies where id = p_agency;
end $$;

revoke all on function public.admin_agency_delete(uuid) from public, anon;
grant execute on function public.admin_agency_delete(uuid) to authenticated;
