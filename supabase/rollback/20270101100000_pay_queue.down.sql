-- Откат 20270101100000_pay_queue. Сначала верните прежние tg-pay, mini и bank-hook: новые без очереди шлют напрямую и неотправленное не досылают.
-- Неотправленное пропадёт вместе с таблицами — перед откатом: select * from pay_notices where sent_at is null and dead_at is null;
begin;
do $$ begin
  if to_regclass('cron.job') is not null then perform cron.unschedule(jobid) from cron.job where jobname = 'pay-queue'; end if;
end $$;
drop function if exists public.pay_tick(), public.pay_updates_due(integer), public.pay_update_end(bigint, text), public.pay_update_begin(bigint, jsonb, uuid), public.pay_sent(bigint, jsonb),
  public.pay_stop(uuid), public.pay_take(uuid, integer), public.pay_note(text, bigint, uuid, jsonb, integer), public.pay_who(public.orders), public.pay_buttons(uuid), public.pay_admin_chat();
drop table if exists public.pay_notices, public.pay_updates, public.pay_gate;
drop index if exists public.orders_confirmed_idx, public.orders_amount_idx;
delete from vault.secrets where name = 'fn:tg-pay';
-- уникальная сумма — как в 20261219100000_billing_usd
create or replace function public.next_pay_amount_ccy(p_base numeric, p_currency text default 'UZS')
returns table(amount numeric, tail integer) language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare t int; a numeric; i int := 0;
begin
  if coalesce(p_currency, 'UZS') = 'UZS' then
    return query select n.amount, n.tail from public.next_pay_amount(p_base) n;   -- сумы — ровно как раньше
    return;
  end if;
  if p_currency <> 'USD' then raise exception 'BILLING_CURRENCY: валюта % не поддерживается', p_currency using errcode = 'check_violation'; end if;
  if p_base is null or p_base <= 0 then raise exception 'BILLING_NO_PRICE: нет суммы' using errcode = 'check_violation'; end if;
  perform public.expire_orders();
  -- сначала случайный «хвост», потом — первый свободный по порядку: свободный найдётся всегда, если он есть
  loop
    i := i + 1;
    exit when i > 199;
    t := case when i <= 100 then 1 + floor(random() * 99)::int else i - 100 end;
    a := round(round(p_base, 2) + t / 100.0, 2);   -- ровно два знака: $20.42, а не 20.4200000
    perform 1 from public.orders o where o.currency = 'USD' and o.amount = a and o.status in ('pending','receipt');
    if not found then amount := a; tail := t; return next; return; end if;
  end loop;
  raise exception 'нет свободных сумм для базы $% — слишком много активных заявок', p_base;
end $$;
commit;
