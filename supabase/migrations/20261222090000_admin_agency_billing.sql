-- Кабинет администратора: продлить оплату агентства, заморозить или разморозить с причиной, сменить страну оплаты.
--
-- Делает это только владелец платформы (is_super). Охранник agencies_owner_guard и так не даёт владельцу агентства
-- менять paid_until и status; здесь — три функции для кабинета администратора и журнал, чтобы было видно,
-- кто, когда и почему продлил или заморозил: раньше такие правки делались прямо в таблице и следа не оставляли.
-- Журнал читает только владелец платформы; пишут в него только эти функции (своих прав на запись у ролей нет).
-- Повторный запуск безопасен.

create table if not exists public.agency_billing_log (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  at timestamptz not null default now(),
  kind text not null,
  old_until date,
  new_until date,
  amount numeric,
  currency text,
  reason text,
  by_user uuid default auth.uid()
);
alter table public.agency_billing_log drop constraint if exists agency_billing_log_kind_ok;
alter table public.agency_billing_log add constraint agency_billing_log_kind_ok check (kind in ('extend', 'freeze', 'unfreeze', 'country'));
alter table public.agency_billing_log drop constraint if exists agency_billing_log_money_ok;
alter table public.agency_billing_log add constraint agency_billing_log_money_ok
  check ((amount is null and currency is null) or (amount > 0 and amount < 1e12 and currency in ('UZS', 'USD')));   -- NaN в Postgres больше любого числа — тоже отказ
alter table public.agency_billing_log drop constraint if exists agency_billing_log_reason_len;
alter table public.agency_billing_log add constraint agency_billing_log_reason_len check (reason is null or char_length(reason) <= 300);
create index if not exists agency_billing_log_agency_at on public.agency_billing_log (agency_id, at desc);

alter table public.agency_billing_log enable row level security;
revoke all on table public.agency_billing_log from public, anon, authenticated;
grant select on table public.agency_billing_log to authenticated;
drop policy if exists agency_billing_log_super_read on public.agency_billing_log;
create policy agency_billing_log_super_read on public.agency_billing_log for select to authenticated using ((select public.is_super()));

-- ── продлить: на p_days дней от даты оплаты (просрочена — от сегодня) или до даты p_until ──
-- Сегодня — по Ташкенту: здесь живут владелец и клиенты. Замороженное агентство при продлении размораживается
-- (и это отдельная строка журнала). Дата p_until не раньше уже оплаченной: продление срок не сокращает.
-- Валюта суммы — та, в которой платит агентство, а не то, что прислал браузер.
create or replace function public.admin_agency_extend(p_agency uuid, p_days int default null, p_until date default null,
  p_reason text default null, p_amount numeric default null, p_currency text default null)
returns date language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare
  old_u date; new_u date; st text; ccy text;
  today date := (now() at time zone 'Asia/Tashkent')::date;
begin
  if not coalesce(public.is_super(), false) then raise exception 'not_allowed' using errcode = '42501'; end if;
  if (p_days is null) = (p_until is null) then raise exception 'days_or_until' using errcode = '22023'; end if;
  select paid_until, status, coalesce(billing_currency, 'UZS') into old_u, st, ccy from public.agencies where id = p_agency for update;
  if not found then raise exception 'agency_not_found' using errcode = 'P0002'; end if;
  if p_days is not null then
    if p_days not between 1 and 400 then raise exception 'days_out_of_range' using errcode = '22023'; end if;
    new_u := greatest(coalesce(old_u, today), today) + p_days;
  else
    if p_until < today or p_until > today + 800 then raise exception 'until_out_of_range' using errcode = '22023'; end if;
    if old_u is not null and p_until <= old_u then raise exception 'until_before_paid' using errcode = '22023'; end if;
    new_u := p_until;
  end if;
  update public.agencies set paid_until = new_u, status = case when status = 'suspended' then 'active' else status end
    where id = p_agency;
  insert into public.agency_billing_log (agency_id, kind, old_until, new_until, amount, currency, reason)
    values (p_agency, 'extend', old_u, new_u,
            case when coalesce(p_amount, 0) > 0 then p_amount end,
            case when coalesce(p_amount, 0) > 0 then ccy end,
            left(nullif(btrim(p_reason), ''), 300));
  if st = 'suspended' then
    insert into public.agency_billing_log (agency_id, kind, reason) values (p_agency, 'unfreeze', 'продление оплаты');
  end if;
  return new_u;
end $$;

-- ── заморозить (suspended) или разморозить (active) с причиной; повтор того же статуса ничего не пишет ──
create or replace function public.admin_agency_status(p_agency uuid, p_status text, p_reason text default null)
returns text language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare st text;
begin
  if not coalesce(public.is_super(), false) then raise exception 'not_allowed' using errcode = '42501'; end if;
  if p_status is null or p_status not in ('active', 'suspended') then raise exception 'bad_status' using errcode = '22023'; end if;
  select status into st from public.agencies where id = p_agency for update;
  if not found then raise exception 'agency_not_found' using errcode = 'P0002'; end if;
  if st is distinct from p_status then
    update public.agencies set status = p_status where id = p_agency;
    insert into public.agency_billing_log (agency_id, kind, reason)
      values (p_agency, case when p_status = 'suspended' then 'freeze' else 'unfreeze' end, left(nullif(btrim(p_reason), ''), 300));
  end if;
  return p_status;
end $$;

-- ── страна оплаты: Узбекистан — сумы, Казахстан, Кыргызстан, Таджикистан — доллары ──
create or replace function public.admin_agency_country(p_agency uuid, p_country text)
returns text language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare old_c text;
begin
  if not coalesce(public.is_super(), false) then raise exception 'not_allowed' using errcode = '42501'; end if;
  if p_country is null or p_country not in ('UZ', 'KZ', 'KG', 'TJ') then raise exception 'bad_country' using errcode = '22023'; end if;
  select billing_country into old_c from public.agencies where id = p_agency for update;
  if not found then raise exception 'agency_not_found' using errcode = 'P0002'; end if;
  if old_c is distinct from p_country then
    update public.agencies set billing_country = p_country, billing_currency = case when p_country = 'UZ' then 'UZS' else 'USD' end
      where id = p_agency;
    insert into public.agency_billing_log (agency_id, kind, reason) values (p_agency, 'country', coalesce(old_c, '—') || ' → ' || p_country);
  end if;
  return p_country;
end $$;

revoke all on function public.admin_agency_extend(uuid, int, date, text, numeric, text) from public, anon;
revoke all on function public.admin_agency_status(uuid, text, text) from public, anon;
revoke all on function public.admin_agency_country(uuid, text) from public, anon;
grant execute on function public.admin_agency_extend(uuid, int, date, text, numeric, text) to authenticated;
grant execute on function public.admin_agency_status(uuid, text, text) to authenticated;
grant execute on function public.admin_agency_country(uuid, text) to authenticated;
