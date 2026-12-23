-- Один заказ проводится ровно один раз — решает база, а не бот.
-- Было: бот читал статус заказа, а записывал его в конце. Старая кнопка «Отклонить» затирала выданный заказ,
-- повторное «Подтвердить» после этого продлевало срок второй раз по той же оплате, а два одновременных
-- подтверждения вдвоём создавали один кабинет. Чек, присланный вдогонку, возвращал проведённый заказ «на проверку».
-- Теперь каждое решение — одна функция с блокировкой строки заказа. Вызывает их только служба (бот и мини-приложение).
-- Повторный запуск не падает.
alter table public.orders add column if not exists work_at timestamptz, add column if not exists work_token uuid;
comment on column public.orders.work_at is 'Кабинет по заказу создаётся с этого момента; бронь действует 3 минуты';

-- Проведён ли уже заказ: 'done' — выдан; 'used' — был выдан, а потом статус испортили; null — можно решать.
create or replace function public.order_settled(o public.orders) returns text
language sql stable set search_path to 'public', 'pg_temp' as $$
  select case when o.status = 'provisioned' then 'done' when o.confirmed_at is not null then 'used' end $$;

-- Чек вдогонку раньше возвращал проведённый заказ «на проверку» — возвращаем такие на место, иначе они застряли бы в очереди.
update public.orders set status = 'provisioned' where status = 'receipt' and confirmed_at is not null;

-- Новый кабинет: занять заказ на время создания. ok → токен; agency_id — кабинет уже создан, осталось доделать.
create or replace function public.order_claim(p_order uuid) returns jsonb
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare o public.orders; v_t uuid := gen_random_uuid();
begin
  select * into o from public.orders where id = p_order for update;
  if not found then return jsonb_build_object('state', 'missing'); end if;
  if public.order_settled(o) is not null then return jsonb_build_object('state', public.order_settled(o)); end if;
  if o.renew_agency_id is not null then return jsonb_build_object('state', 'renew'); end if;
  if o.work_at > now() - interval '3 minutes' then return jsonb_build_object('state', 'busy'); end if;
  update public.orders set work_at = now(), work_token = v_t where id = p_order;
  return jsonb_build_object('state', 'ok', 'token', v_t, 'agency_id', o.agency_id);
end $$;

-- Кабинет создан — сразу запоминаем какой: сорвётся следующий шаг, повтор доделает его, а не создаст второй.
create or replace function public.order_link(p_order uuid, p_token uuid, p_agency uuid) returns boolean
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
begin
  update public.orders set agency_id = p_agency where id = p_order and work_token = p_token and status <> 'provisioned';
  return found;
end $$;

create or replace function public.order_release(p_order uuid, p_token uuid) returns boolean
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
begin
  update public.orders set work_at = null, work_token = null where id = p_order and work_token = p_token;
  return found;
end $$;

create or replace function public.order_finish(p_order uuid, p_token uuid, p_by text) returns boolean
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare o public.orders;
begin
  update public.orders set status = 'provisioned', confirmed_by = p_by, confirmed_at = now(), updated_at = now(), reject_reason = null, work_at = null, work_token = null
   where id = p_order and work_token = p_token and status <> 'provisioned' and agency_id is not null returning * into o;
  if not found then return false; end if;
  if o.pay_intent_id is not null then update public.pay_intents set status = 'paid', paid_at = now() where id = o.pay_intent_id; end if;
  return true;
end $$;

-- Продление и смена тарифа: заказ и срок меняются вместе или никак.
create or replace function public.order_renew(p_order uuid, p_by text) returns jsonb
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare o public.orders; i public.pay_intents; r record; v_plan text;
begin
  select * into o from public.orders where id = p_order for update;
  if not found then return jsonb_build_object('state', 'missing'); end if;
  if public.order_settled(o) is not null then return jsonb_build_object('state', public.order_settled(o)); end if;
  if o.renew_agency_id is null then return jsonb_build_object('state', 'no_agency'); end if;
  select plan into v_plan from public.agencies where id = o.renew_agency_id;
  if not found then return jsonb_build_object('state', 'no_agency'); end if;
  if o.pay_intent_id is not null then select * into i from public.pay_intents where id = o.pay_intent_id; end if;
  select * into r from public.billing_apply_payment(o.renew_agency_id, coalesce(nullif(i.target_tariff_key, ''), nullif(o.tariff_key, ''), v_plan),
    greatest(1, least(12, coalesce(i.months, o.months, 1))));
  update public.orders set status = 'provisioned', agency_id = o.renew_agency_id, confirmed_by = p_by, confirmed_at = now(), updated_at = now(), reject_reason = null, work_at = null, work_token = null
   where id = p_order;
  if o.pay_intent_id is not null then update public.pay_intents set status = 'paid', paid_at = now() where id = o.pay_intent_id; end if;
  return jsonb_build_object('state', 'ok', 'plan', r.plan, 'paid_until', r.paid_until, 'plan_changed', r.plan_changed, 'days_dropped', r.days_dropped, 'warn', r.warn, 'kind', i.kind);
end $$;

-- Отказ: только пока заказ не проведён и кабинет по нему не создаётся прямо сейчас.
create or replace function public.order_reject(p_order uuid, p_reason text) returns text
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare o public.orders;
begin
  select * into o from public.orders where id = p_order for update;
  if not found then return 'missing'; end if;
  if public.order_settled(o) is not null then return public.order_settled(o); end if;
  if o.status = 'rejected' then return 'already'; end if;
  if o.work_at > now() - interval '3 minutes' then return 'busy'; end if;
  -- кабинет уже создан, но выдача не дошла до конца: отказ оставил бы работающий кабинет без оплаты
  if o.renew_agency_id is null and (o.agency_id is not null or exists (select 1 from public.agencies a where a.slug = o.ag_slug and a.vertical = 'order:' || o.id::text)) then return 'half'; end if;
  update public.orders set status = 'rejected', reject_reason = coalesce(nullif(p_reason, ''), 'manual'), updated_at = now() where id = p_order;
  if o.pay_intent_id is not null then update public.pay_intents set status = 'cancelled' where id = o.pay_intent_id and status <> 'paid'; end if;
  return 'ok';
end $$;

-- Пришёл чек: заказ — на проверку, если он ещё не проведён.
create or replace function public.order_receipt(p_order uuid) returns boolean
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
begin
  update public.orders set status = 'receipt', updated_at = now() where id = p_order and status <> 'provisioned' and confirmed_at is null;
  return found;
end $$;

do $$ declare f text; begin
  foreach f in array array['order_settled(public.orders)', 'order_claim(uuid)', 'order_link(uuid, uuid, uuid)', 'order_release(uuid, uuid)', 'order_finish(uuid, uuid, text)', 'order_renew(uuid, text)', 'order_reject(uuid, text)', 'order_receipt(uuid)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;
