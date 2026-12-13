-- Курс доллара ЦБ Узбекистана для переключателя СУМ / $ на простом экране «Финансы» (этап 4б, согласовано
-- 2026-12-13: «сам из ЦБ каждый день», «пока только просмотр»).
--
-- fin_fx_rates — справочник: день, валюта, сколько сумов за единицу. Общий для всех агентств: читать может
-- любой вошедший, писать — только сама база (функции ниже, по расписанию). Аноним — ничего.
-- Курс берёт сама база: pg_net делает GET на открытый JSON ЦБ
--   https://cbu.uz/ru/arkhiv-kursov-valyut/json/USD/ГГГГ-ММ-ДД/  →  [{"Ccy":"USD","Nominal":"1","Rate":"12850.37","Date":"12.12.2026",…}]
-- (ключей и серверной функции не нужно), ответ приходит асинхронно и разбирается следующим запуском:
--   fin_fx_daily()    — по расписанию 2 раза в день: курс на сегодня и на завтра (ЦБ публикует завтрашний
--                       курс заранее; не опубликован — придёт сегодняшний, повторная запись безвредна);
--   fin_fx_refill()   — там же: дозапрашивает курс на конец месяцев (24 прошлых), которого нет, — по 4 за раз;
--                       так история восстанавливается сама, если ЦБ при первой загрузке не ответил;
--   fin_fx_apply()    — каждый час: разбирает пришедшие ответы, записывает курсы, убирает разобранные и
--                       зависшие запросы;
--   fin_fx_backfill() — один раз при применении: курс на последний день каждого из 24 прошлых месяцев,
--                       чтобы прошлые месяцы тоже показывались в $.
-- Курс записывается на дату из ответа ЦБ (дата, с которой он действует), а не на дату запроса, — но только
-- если она в окне [запрошенный день − 10; + 1] и курс доллара правдоподобен (1 000–100 000 сумов): битый или
-- подменённый ответ не перепишет прошлые месяцы. Один ответ — не больше одного курса. Ответ, который не
-- удалось разобрать, убирается и не мешает разбору остальных.
-- fin_fx_install() ставит расписание (только если есть и pg_cron, и pg_net) и один раз грузит историю;
-- её вызывает миграция, а тест — на подставных cron и net.
-- Повторный запуск безопасен. Откат: supabase/rollback/20261213040000_fin_fx.down.sql.
begin;
set local lock_timeout = '3s';

create table if not exists public.fin_fx_rates (
  day date not null,
  ccy text not null,
  rate numeric(14,4) not null,
  fetched_at timestamptz not null default now(),
  primary key (day, ccy),
  constraint fin_fx_ccy check (ccy ~ '^[A-Z]{3}$'),
  constraint fin_fx_rate check (rate > 0 and rate < 10000000)
);
alter table public.fin_fx_rates enable row level security;
drop policy if exists fin_fx_read on public.fin_fx_rates;
create policy fin_fx_read on public.fin_fx_rates for select to authenticated using (true);
revoke all on public.fin_fx_rates from anon, authenticated;
grant select on public.fin_fx_rates to authenticated;

/* Запросы к ЦБ, на которые ещё не разобран ответ (номер запроса pg_net) — служебное, наружу не видно */
create table if not exists public.fin_fx_requests (
  id bigint primary key,
  day date not null,
  ccy text not null,
  created_at timestamptz not null default now()
);
alter table public.fin_fx_requests enable row level security;
revoke all on public.fin_fx_requests from anon, authenticated;

/* Разбор ответа ЦБ: массив [{Ccy, Nominal, Rate, Date}]. Не JSON, не массив, чужая валюта, кривая дата или
   курс, дата вне окна вокруг запрошенного дня, неправдоподобный курс доллара — пропускается (пустой
   результат), а не роняет разбор. Курс — за одну единицу (Rate / Nominal). Не больше одной строки —
   самой поздней даты. */
drop function if exists public.fin_fx_parse(text, text);
create or replace function public.fin_fx_parse(p_body text, p_ccy text, p_day date default null)
returns table (day date, rate numeric)
language plpgsql stable set search_path = public, pg_temp as $$
declare j jsonb; e jsonb; d text; r numeric; nm numeric; v numeric; dd date; best_d date; best_r numeric;
begin
  begin j := p_body::jsonb; exception when others then return; end;
  if j is null or jsonb_typeof(j) <> 'array' then return; end if;
  for e in select x from jsonb_array_elements(j) x loop
    continue when jsonb_typeof(e) <> 'object' or e->>'Ccy' is distinct from p_ccy;
    d := e->>'Date';
    begin
      dd := case when d ~ '^\d{2}\.\d{2}\.\d{4}$' then to_date(d, 'DD.MM.YYYY')
                 when d ~ '^\d{4}-\d{2}-\d{2}$' then d::date end;
      r := replace(e->>'Rate', ',', '.')::numeric;
      nm := coalesce(nullif(e->>'Nominal', '')::numeric, 1);
      continue when dd is null or r is null or nm is null or nm <= 0;
      v := round(r / nm, 4);
    exception when others then continue;
    end;
    continue when v <= 0 or v >= 10000000;
    continue when p_ccy = 'USD' and (v < 1000 or v > 100000);
    continue when p_day is not null and (dd < p_day - 10 or dd > p_day + 1);
    if best_d is null or dd > best_d then best_d := dd; best_r := v; end if;
  end loop;
  if best_d is not null then day := best_d; rate := best_r; return next; end if;
end $$;

/* Запрос курса на день (асинхронно, ответ разберёт fin_fx_apply) */
create or replace function public.fin_fx_fetch(p_day date, p_ccy text default 'USD') returns bigint
language plpgsql security definer set search_path = public, pg_temp as $$
declare rid bigint;
begin
  if p_ccy is null or p_ccy !~ '^[A-Z]{3}$' then raise exception 'Код валюты — три латинские буквы' using errcode = 'check_violation'; end if;
  if p_day is null or not isfinite(p_day) then raise exception 'Нужна дата' using errcode = 'check_violation'; end if;
  rid := net.http_get(url := format('https://cbu.uz/ru/arkhiv-kursov-valyut/json/%s/%s/', p_ccy, to_char(p_day, 'YYYY-MM-DD')),
                      timeout_milliseconds := 15000);
  insert into public.fin_fx_requests (id, day, ccy) values (rid, p_day, p_ccy) on conflict (id) do nothing;
  return rid;
end $$;

/* Ежедневно: курс на сегодня и на завтра (по Ташкенту) */
create or replace function public.fin_fx_daily(p_today date default (now() at time zone 'Asia/Tashkent')::date) returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.fin_fx_fetch(p_today);
  perform public.fin_fx_fetch(p_today + 1);
  return 2;
end $$;

/* Последние дни p_months прошлых месяцев от p_today */
create or replace function public.fin_fx_month_ends(p_months integer, p_today date) returns setof date
language sql stable set search_path = public, pg_temp as $$
  select (date_trunc('month', p_today) - make_interval(months => i - 1) - interval '1 day')::date
    from generate_series(1, greatest(0, least(coalesce(p_months, 24), 120))) i order by 1 desc $$;

/* История: последний день каждого из p_months прошлых месяцев + сегодня и завтра */
create or replace function public.fin_fx_backfill(p_months integer default 24,
  p_today date default (now() at time zone 'Asia/Tashkent')::date) returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare d date; n integer := 0;
begin
  for d in select * from public.fin_fx_month_ends(p_months, p_today) loop
    perform public.fin_fx_fetch(d); n := n + 1;
  end loop;
  return n + public.fin_fx_daily(p_today);
end $$;

/* Дозапрос: конец месяца, для которого курса нет (в том же окне, что у разбора) и запрос не ждёт ответа, — не больше 4 за раз */
create or replace function public.fin_fx_refill(p_months integer default 24,
  p_today date default (now() at time zone 'Asia/Tashkent')::date) returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare d date; n integer := 0;
begin
  for d in select m from public.fin_fx_month_ends(p_months, p_today) m
            where not exists (select 1 from public.fin_fx_rates r where r.ccy = 'USD' and r.day between m - 10 and m + 1)
              and not exists (select 1 from public.fin_fx_requests q where q.ccy = 'USD' and q.day = m)
            limit 4 loop
    perform public.fin_fx_fetch(d); n := n + 1;
  end loop;
  return n;
end $$;

/* Разбор пришедших ответов: каждый — отдельно (битый не мешает остальным); курс — в справочник (повтор того же
   дня обновляет курс); разобранный запрос — прочь; ответ с ошибкой — прочь без записи; запрос без ответа
   дольше двух суток — прочь. */
create or replace function public.fin_fx_apply() returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare q record; n integer := 0; k integer;
begin
  for q in select f.id, f.day, f.ccy, r.status_code, r.content from public.fin_fx_requests f join net._http_response r on r.id = f.id loop
    begin
      if q.status_code = 200 then
        insert into public.fin_fx_rates (day, ccy, rate)
          select p.day, q.ccy, p.rate from public.fin_fx_parse(q.content, q.ccy, q.day) p
          on conflict (day, ccy) do update set rate = excluded.rate, fetched_at = now();
        get diagnostics k = row_count; n := n + k;
      end if;
    exception when others then raise warning 'fin_fx_apply: ответ % не разобран: %', q.id, sqlerrm;
    end;
    delete from public.fin_fx_requests where id = q.id;
  end loop;
  delete from public.fin_fx_requests where created_at < now() - interval '2 days';
  return n;
end $$;

/* Расписание и история. Расписание (UTC): курс и дозапрос — в 09:10 и 21:10 по Ташкенту; разбор ответов —
   каждый час в :25. cron.schedule с тем же именем задачу обновляет, поэтому повторный вызов не плодит задач.
   Ставится только при pg_cron и pg_net: без pg_net задача падала бы дважды в день. История — один раз:
   если курсов доллара ещё нет и запросы не ждут ответа. */
create or replace function public.fin_fx_install() returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if to_regprocedure('net.http_get(text,jsonb,jsonb,integer)') is null then return 0; end if;
  if to_regclass('cron.job') is not null then
    perform cron.schedule('fin-fx-cbu-daily', '10 4,16 * * *', 'select public.fin_fx_daily(), public.fin_fx_refill()');
    perform cron.schedule('fin-fx-cbu-apply', '25 * * * *', 'select public.fin_fx_apply()');
  end if;
  if exists (select 1 from public.fin_fx_rates where ccy = 'USD') or exists (select 1 from public.fin_fx_requests) then return 0; end if;
  return public.fin_fx_backfill();
end $$;

revoke all on function public.fin_fx_parse(text, text, date) from public, anon, authenticated;
revoke all on function public.fin_fx_month_ends(integer, date) from public, anon, authenticated;
revoke all on function public.fin_fx_refill(integer, date) from public, anon, authenticated;
revoke all on function public.fin_fx_install() from public, anon, authenticated;
revoke all on function public.fin_fx_fetch(date, text) from public, anon, authenticated;
revoke all on function public.fin_fx_daily(date) from public, anon, authenticated;
revoke all on function public.fin_fx_backfill(integer, date) from public, anon, authenticated;
revoke all on function public.fin_fx_apply() from public, anon, authenticated;

select public.fin_fx_install();

commit;
