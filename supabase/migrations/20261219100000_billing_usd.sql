-- Оплата в долларах для Казахстана, Кыргызстана, Таджикистана и других стран — рядом с оплатой в сумах.
--
-- Узбекистан платит как раньше: сумы, карта Humo/Uzcard, уникальный «хвост» 1–999 сум (next_pay_amount),
-- чек, подтверждение владельцем платформы. Остальные страны — то же самое в долларах на Visa: «хвост» в центах
-- (next_pay_amount_ccy), цена из tariffs.price_usd / quarterly_price_usd. Пока цен в долларах нет — долларовая
-- оплата недоступна, и ничего нового клиенты не видят.
--
-- Заодно: сумму кода оплаты (pay_intents.amount_expected) теперь считает база. Раньше её присылал кабинет,
-- и запрос в обход интерфейса мог создать код на 1 сум; обновлять код агентство могло целиком (политика
-- pay_intents_agency_cancel проверяла только статус). Теперь у агентства: вставка — сумма и валюта
-- пересчитываются, правка — только статус «отменён». Служба (бот) пишет как раньше.
--
-- Повторный запуск безопасен. Всё в одной транзакции: упадёт посередине — не останется половины.

begin;
set local lock_timeout = '3s';

-- Служба: ключ service_role или прямое подключение к базе (миграции, консоль) — как в 20261216120000.
create or replace function public.billing_is_service() returns boolean language sql stable set search_path to 'pg_catalog' as $$
  select coalesce(current_setting('role', true), '') = 'service_role'
      or (coalesce(nullif(current_setting('role', true), ''), 'none') = 'none' and session_user in ('postgres', 'supabase_admin'))
$$;

-- ── 1. Цены в долларах ──
alter table public.tariffs add column if not exists price_usd numeric(10,2), add column if not exists quarterly_price_usd numeric(10,2);
alter table public.tariffs drop constraint if exists tariffs_usd_positive;
alter table public.tariffs add constraint tariffs_usd_positive
  check ((price_usd is null or price_usd > 0) and (quarterly_price_usd is null or quarterly_price_usd > 0));
-- Цена в $ — всегда парой «месяц + квартал»: иначе экран (квартал = 2 месяца) и счёт (3 месяца) разошлись бы.
alter table public.tariffs drop constraint if exists tariffs_usd_quarter;
alter table public.tariffs add constraint tariffs_usd_quarter check (price_usd is null or quarterly_price_usd is not null);

-- ── 2. Страна и валюта оплаты агентства: Узбекистан — сумы, остальные — доллары ──
alter table public.agencies add column if not exists billing_country text not null default 'UZ',
  add column if not exists billing_currency text not null default 'UZS';
grant select (billing_country, billing_currency), update (billing_country, billing_currency) on public.agencies to anon, authenticated;   -- как остальные колонки (20261211050000)
-- Охранник агентства (20261211050000) пускает владельца только к логотипу, реквизитам, баннеру и цвету.
-- Страну оплаты меняют только через billing_set_country (там проверка права и того, что доллары включены):
-- функция ставит на время своей правки метку billing.country_change, и охранник пропускает эти две колонки.
create or replace function public.agencies_owner_guard() returns trigger
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare
  jwt_role text := coalesce(nullif(current_setting('request.jwt.claim.role', true), ''),
                            (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role'), '');
  bad text;
begin
  if jwt_role = 'service_role' or (jwt_role = '' and session_user in ('postgres', 'supabase_admin', 'service_role')) then return new; end if;
  if coalesce(public.is_super(), false) then return new; end if;
  select string_agg(n.key, ', ' order by n.key) into bad
  from jsonb_each(to_jsonb(new)) n join jsonb_each(to_jsonb(old)) o using (key)
  where n.value is distinct from o.value
    and n.key not in ('logo_url', 'requisites', 'tg_banner_url', 'accent')
    and not (n.key in ('billing_country', 'billing_currency') and coalesce(current_setting('billing.country_change', true), '') = 'on');
  if bad is not null then
    raise exception 'agency_field_locked: %', bad using errcode = '42501';
  end if;
  return new;
end $$;
alter table public.agencies drop constraint if exists agencies_billing_country_ok;
alter table public.agencies add constraint agencies_billing_country_ok
  check (billing_country in ('UZ','KZ','KG','TJ','XX')
     and billing_currency = case when billing_country = 'UZ' then 'UZS' else 'USD' end);

-- ── 3. Валюта заказа, кода оплаты и чека ──
alter table public.orders add column if not exists currency text not null default 'UZS', add column if not exists country text;
alter table public.orders drop constraint if exists orders_currency_ok;
alter table public.orders add constraint orders_currency_ok check (currency in ('UZS','USD'));
alter table public.pay_intents add column if not exists currency text not null default 'UZS';
alter table public.pay_intents drop constraint if exists pay_intents_currency_ok;
alter table public.pay_intents add constraint pay_intents_currency_ok check (currency in ('UZS','USD'));
alter table public.payment_receipts add column if not exists currency text;

-- ── 4. Одна формула суммы счёта: месяц — цена × месяцы, квартал — квартальная цена (плати за 2, получи 3) ──
create or replace function public.billing_price(p_tariff_key text, p_months integer, p_currency text default 'UZS')
returns numeric language sql stable security definer set search_path to 'public', 'pg_temp' as $$
  select case
    when coalesce(p_currency, 'UZS') = 'USD' then
      case when p_months = 3 and t.quarterly_price_usd is not null then t.quarterly_price_usd
           when t.price_usd is null then null
           else t.price_usd * greatest(1, least(12, coalesce(p_months, 1))) end
    when coalesce(p_currency, 'UZS') = 'UZS' then
      case when p_months = 3 and t.quarterly_price is not null then t.quarterly_price::numeric
           when t.price is null or t.price <= 0 then null
           else t.price::numeric * greatest(1, least(12, coalesce(p_months, 1))) end
  end
  from public.tariffs t where t.key = p_tariff_key
$$;
revoke all on function public.billing_price(text, integer, text) from public, anon, authenticated;   -- цены скрытых тарифов наружу не отдаём
comment on function public.billing_price(text, integer, text) is
  'Сумма счёта за тариф: месяц — цена × месяцы, 3 месяца — квартальная цена; UZS или USD. null — тариф не продаётся в этой валюте.';

-- ── 5. Код оплаты: сумму и валюту считает база, агентство может только отменить ──
create or replace function public.trg_pay_intents_amount() returns trigger
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare
  v_price numeric; v_status text; a record; t record;
begin
  if coalesce(public.is_super(), false) then
    NEW.currency := coalesce(NEW.currency, 'UZS');
    if NEW.amount_expected is null and NEW.target_tariff_key is not null then
      NEW.amount_expected := public.billing_price(NEW.target_tariff_key, NEW.months, NEW.currency);
    end if;
    return NEW;
  end if;
  if public.billing_is_service() then
    -- служба (бот, мини-приложение) пишет как раньше; валюту без суммы досчитываем.
    -- Скрытый (sort ≥ 99) или пробный тариф — только тот, что уже стоит у агентства.
    NEW.currency := coalesce(NEW.currency, 'UZS');
    if tg_op = 'INSERT' and NEW.target_tariff_key is not null and exists (
         select 1 from public.tariffs tt where tt.key = NEW.target_tariff_key
            and (coalesce(tt.sort, 0) >= 99 or coalesce((tt.limits->>'is_trial')::boolean, false))
            and tt.key is distinct from (select ag.plan from public.agencies ag where ag.id = NEW.agency_id)) then
      raise exception 'BILLING_TARIFF_UNAVAILABLE: тариф недоступен для оплаты' using errcode = 'check_violation';
    end if;
    if NEW.amount_expected is null and NEW.target_tariff_key is not null then
      NEW.amount_expected := public.billing_price(NEW.target_tariff_key, NEW.months, NEW.currency);
    end if;
    return NEW;
  end if;
  if tg_op = 'UPDATE' then
    -- агентство меняет только статус (политика пускает лишь «создан» → «отменён»); остальное — как было
    v_status := NEW.status; NEW := OLD; NEW.status := v_status;
    return NEW;
  end if;
  -- только своё агентство — и до проверок тарифа, чтобы ошибки не рассказывали о чужом
  if NEW.agency_id is distinct from public.my_agency() or not public.can_manage_billing() then
    raise exception 'BILLING_FORBIDDEN' using errcode = 'insufficient_privilege';
  end if;
  select ag.plan, ag.billing_currency into a from public.agencies ag where ag.id = NEW.agency_id;
  NEW.currency := coalesce(a.billing_currency, 'UZS');     -- валюта — агентства, не запроса
  NEW.from_tariff_key := a.plan;
  NEW.target_tariff_key := coalesce(NEW.target_tariff_key, a.plan);
  select tt.key, tt.sort, coalesce((tt.limits->>'is_trial')::boolean, false) is_trial into t from public.tariffs tt where tt.key = NEW.target_tariff_key;
  if t.key is null or coalesce(t.sort, 0) >= 99 or (t.is_trial and t.key is distinct from a.plan) then
    raise exception 'BILLING_TARIFF_UNAVAILABLE: тариф недоступен для оплаты' using errcode = 'check_violation';
  end if;
  NEW.months := case when NEW.months = 3 then 3 else 1 end;   -- кабинет продаёт месяц или квартал
  v_price := public.billing_price(NEW.target_tariff_key, NEW.months, NEW.currency);
  if v_price is null then
    raise exception 'BILLING_NO_PRICE: тариф % не продаётся в %', NEW.target_tariff_key, NEW.currency using errcode = 'check_violation';
  end if;
  NEW.amount_expected := v_price;
  NEW.status := 'created'; NEW.order_id := null; NEW.claimed_at := null; NEW.paid_at := null;
  NEW.created_by := auth.uid(); NEW.meta := '{}'::jsonb; NEW.expires_at := now() + interval '24 hours';
  return NEW;
end $$;
drop trigger if exists trg_pay_intents_amount on public.pay_intents;
create trigger trg_pay_intents_amount before insert or update on public.pay_intents
  for each row execute function public.trg_pay_intents_amount();

-- ── 6. Уникальная сумма в долларах: «хвост» 1–99 центов ──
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
revoke all on function public.next_pay_amount_ccy(numeric, text) from public, anon, authenticated;
-- Одна и та же сумма не может ждать оплаты дважды: иначе подтверждение банка могло бы закрыть чужой заказ.
-- В бою на 19.12.2026 дублей среди ждущих заказов нет.
create unique index if not exists orders_active_amount_uniq on public.orders (currency, amount) where status in ('pending', 'receipt');

-- ── 7. Страна оплаты агентства — выбирает владелец (или тот, кому доверен биллинг) ──
create or replace function public.billing_set_country(p_country text) returns text
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare c text := upper(btrim(coalesce(p_country, '')));
begin
  if c not in ('UZ','KZ','KG','TJ','XX') then
    raise exception 'BILLING_COUNTRY: страна % не поддерживается', p_country using errcode = 'check_violation';
  end if;
  if not public.can_manage_billing() then
    raise exception 'BILLING_FORBIDDEN: страну оплаты меняет владелец или сотрудник с правом на оплату' using errcode = 'insufficient_privilege';
  end if;
  -- в доллары — только когда долларовая касса включена (Visa и цены в $), иначе платить было бы нечем
  if c <> 'UZ' and not public.billing_usd_on() then
    raise exception 'BILLING_COUNTRY: оплата в долларах пока недоступна' using errcode = 'check_violation';
  end if;
  perform set_config('billing.country_change', 'on', true);
  update public.agencies set billing_country = c, billing_currency = case when c = 'UZ' then 'UZS' else 'USD' end
   where id = public.my_agency();
  perform set_config('billing.country_change', '', true);
  return case when c = 'UZ' then 'UZS' else 'USD' end;
end $$;
revoke all on function public.billing_set_country(text) from public, anon;
grant execute on function public.billing_set_country(text) to authenticated;

-- ── 8. Курсы для подсказки «≈ в вашей валюте»: тенге, сом, сомони — у того же ЦБ, что и доллар ──
-- Своя задача раз в день; ответы разбирает та же fin_fx_apply (каждый час в :25), что и доллар.
-- Загрузка доллара (fin_fx_daily) не меняется.
create or replace function public.billing_fx_daily(p_today date default (now() at time zone 'Asia/Tashkent')::date)
returns integer language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare c text; n int := 0;
begin
  if to_regprocedure('net.http_get(text,jsonb,jsonb,integer)') is null then return 0; end if;
  foreach c in array array['KZT','KGS','TJS'] loop
    perform public.fin_fx_fetch(p_today, c); n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.billing_fx_daily(date) from public, anon, authenticated;
do $$ begin
  if to_regclass('cron.job') is not null and to_regprocedure('net.http_get(text,jsonb,jsonb,integer)') is not null then
    perform cron.schedule('billing-fx-cbu-daily', '15 4,16 * * *', 'select public.billing_fx_daily()');
    perform public.billing_fx_daily();   -- сразу, чтобы подсказка появилась сегодня
  end if;
end $$;

-- сколько единиц местной валюты за доллар — по последним курсам ЦБ Узбекистана (оба в сумах за единицу).
-- Открыто всем, включая страницу тарифов до входа: это публичные курсы, ничего о клиентах.
-- Долларовая касса включена: в настройках есть карта Visa и хотя бы у одного продаваемого тарифа есть цена в $.
-- Сама карта наружу не выходит — только «да/нет» (страница регистрации открыта и до входа).
create or replace function public.billing_usd_on() returns boolean
language plpgsql stable security definer set search_path to 'public', 'pg_temp' as $$
begin
  return coalesce((select nullif(btrim(ps.data->>'pay_card_usd'), '') is not null from public.platform_settings ps where ps.id = 1), false)
     and exists (select 1 from public.tariffs t where t.price_usd is not null and coalesce(t.sort, 0) < 99);
end $$;
revoke all on function public.billing_usd_on() from public;
grant execute on function public.billing_usd_on() to anon, authenticated;

create or replace function public.billing_fx() returns jsonb
language sql stable security definer set search_path to 'public', 'pg_temp' as $$
  with last as (select distinct on (ccy) ccy, rate, day from public.fin_fx_rates where ccy in ('USD','KZT','KGS','TJS') order by ccy, day desc),
       usd as (select rate, day from last where ccy = 'USD')
  select coalesce(jsonb_build_object('day', (select day from usd), 'UZS', (select rate from usd))
    || coalesce((select jsonb_object_agg(l.ccy, round((select rate from usd) / l.rate, 4)) from last l where l.ccy <> 'USD' and l.rate > 0), '{}'::jsonb), '{}'::jsonb)
    || jsonb_build_object('usd', public.billing_usd_on())
$$;
revoke all on function public.billing_fx() from public;
grant execute on function public.billing_fx() to anon, authenticated;

-- ── 9. Варианты тарифа для «Изменить тариф» — плюс цены в долларах и валюта агентства ──
drop function if exists public.billing_options(uuid);
create function public.billing_options(p_agency_id uuid)
returns table(key text, name text, price numeric, per text, sort integer, projects_limit integer, is_unlim boolean, kind text, allowed boolean,
  reason text, quarterly_price bigint, quarterly_bonus_months integer, is_trial boolean, features jsonb,
  price_usd numeric, quarterly_price_usd numeric, billing_country text, billing_currency text)
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare v_active int; v_cur_plan text; v_country text; v_ccy text;
begin
  -- чужое агентство не показываем: раньше по любому id отдавались его тариф и число проектов
  if not (public.billing_is_service() or coalesce(public.is_super(), false)
          or (coalesce(p_agency_id = public.my_agency(), false) and public.can_manage_billing())) then
    raise exception 'BILLING_FORBIDDEN: варианты тарифа — только для своего агентства' using errcode = 'insufficient_privilege';
  end if;
  select a.plan, a.billing_country, a.billing_currency into v_cur_plan, v_country, v_ccy from public.agencies a where a.id = p_agency_id;
  select count(*) into v_active from public.projects p where p.agency_id = p_agency_id and public.project_is_active(p.status);
  return query
  select t.key, t.name, t.price::numeric, t.per, t.sort,
    nullif(t.limits->>'projects','')::int,
    ((t.limits->>'projects') is null or (t.limits->>'projects')='' or (t.limits->>'projects')::int <= 0),
    public.billing_classify(p_agency_id, t.key),
    case
      when coalesce((t.limits->>'is_trial')::boolean,false) and v_cur_plan is not null and v_cur_plan <> t.key then false
      when t.price is null then false
      when coalesce(v_ccy, 'UZS') = 'USD' and t.price_usd is null then false
      when public.billing_classify(p_agency_id, t.key) = 'downgrade' and nullif(t.limits->>'projects','')::int is not null
           and v_active > nullif(t.limits->>'projects','')::int then false
      else true
    end,
    case
      when coalesce((t.limits->>'is_trial')::boolean,false) and v_cur_plan is not null and v_cur_plan <> t.key
        then 'Пробный тариф доступен только новым агентствам'
      when t.price is null then 'Индивидуальный тариф — свяжитесь с DETROYD'
      when coalesce(v_ccy, 'UZS') = 'USD' and t.price_usd is null then 'В долларах этот тариф пока не продаётся — напишите в DETROYD'
      when public.billing_classify(p_agency_id, t.key) = 'downgrade' and nullif(t.limits->>'projects','')::int is not null
           and v_active > nullif(t.limits->>'projects','')::int
        then 'Активных проектов ' || v_active || ' — превышает лимит тарифа (' || nullif(t.limits->>'projects','') || '). Закройте лишние проекты или выберите тариф выше.'
      else ''
    end,
    t.quarterly_price, t.quarterly_bonus_months, coalesce((t.limits->>'is_trial')::boolean, false), t.features,
    t.price_usd, t.quarterly_price_usd, coalesce(v_country, 'UZ'), coalesce(v_ccy, 'UZS')
  from public.tariffs t
  where coalesce(t.sort, 0) < 99 or t.key = v_cur_plan          -- скрытые тарифы видит только тот, у кого такой стоит
  order by t.sort nulls last, t.price nulls last;
end $$;
revoke all on function public.billing_options(uuid) from public, anon;
grant execute on function public.billing_options(uuid) to authenticated, service_role;

-- ── 10. Коды оплаты видит тот, кто оплачивает: владелец, директор, сотрудник с правом на оплату ──
-- Раньше код с суммой видел любой профиль агентства, включая клиента.
drop policy if exists pay_intents_agency_read on public.pay_intents;
create policy pay_intents_agency_read on public.pay_intents for select
  using (((agency_id = (select public.my_agency())) and public.can_manage_billing()) or (select public.is_super()));

-- ── 11. Коды, созданные до этой миграции, кабинет мог записать с любой суммой — неоплаченные с суммой
-- не по тарифу закрываем (бот теперь всё равно выставляет счёт по цене тарифа). ──
update public.pay_intents pi set status = 'expired'
 where pi.status = 'created'
   and pi.amount_expected is distinct from public.billing_price(pi.target_tariff_key, pi.months, pi.currency);

commit;
