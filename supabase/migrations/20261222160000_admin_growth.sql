-- Генеральный кабинет · модуль «Рост» и окно «Активность агентств».
--
-- Две функции только для владельца платформы (is_super), обе читают и считают в базе и отдают один JSON:
--   admin_growth(p_from, p_to, p_step)  — регистрации новых агентств за период по дням / неделям / месяцам
--                                          и прошлый период той же длины, счётчики, путь агентства, тарифы,
--                                          страны, «когда регистрируются», последние регистрации;
--   admin_activity()                     — по каждому агентству: команда, задачи за 7 дней, действия за 14 дней,
--                                          последнее действие, срок оплаты; и лента последних событий.
-- Свои кабинеты (agencies.is_own) не считаются нигде. Время — по Ташкенту.
--
-- Что значат слова на экране:
--   «новые» — агентство открыто (agencies.created_at): кабинет появляется только после оплаты в боте;
--   «начали регистрацию в боте» — новые заказы в боте (orders без renew_agency_id) за период,
--                                 но не меньше, чем открытых агентств (кабинет может открыть и администратор);
--   «первый срок закончился» — от открытия прошло столько месяцев, сколько оплачено первым заказом (по умолчанию 1);
--   «продлили» — после этого есть оплаченное продление: заказ продления в статусе provisioned или оплаченный код
--                оплаты из кабинета (pay_intents.status = 'paid');
--   «начали работать» — первый проект в первые 7 дней после открытия; считаем среди тех, у кого эти 7 дней уже прошли
--                       или проект уже есть (открытое вчера агентство ещё не «не начало»);
--   «пригласили команду» — в агентстве больше одного действующего человека (владелец и сотрудники, без клиентов);
--   «прошлый период» — та же длина в днях сразу перед выбранным периодом.
-- Временные таблицы — поэтому функции volatile и вызываются обычным POST (supabase-js .rpc так и делает).
-- Повторный запуск безопасен.

create or replace function public.admin_growth(p_from date, p_to date, p_step text default 'day')
returns jsonb language plpgsql volatile security definer set search_path to 'public', 'pg_temp' as $$
declare
  tz constant text := 'Asia/Tashkent';
  v_step text := case when p_step in ('day', 'week', 'month') then p_step else 'day' end;
  v_len integer; v_pfrom date; v_pto date;
  v_buckets jsonb; v_kpi jsonb; v_monthly jsonb; v_funnel jsonb; v_tariffs jsonb; v_countries jsonb; v_heat jsonb; v_recent jsonb;
begin
  if not coalesce(public.is_super(), false) then raise exception 'not_allowed' using errcode = '42501'; end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 1100 then raise exception 'bad_period' using errcode = '22023'; end if;
  v_len := p_to - p_from + 1; v_pto := p_from - 1; v_pfrom := p_from - v_len;

  /* временная таблица — всегда своя и новая: имя с явной схемой pg_temp, чужая таблица с тем же именем не подменит */
  drop table if exists pg_temp._gr_ag;
  create temp table _gr_ag (id uuid primary key, name text, plan text, country text, vertical text, logo_url text, accent text,
    created_at timestamptz, d date, ts timestamp, first_end date, renew_at timestamptz, first_proj timestamptz, team integer, owner text) on commit drop;
  insert into pg_temp._gr_ag
  select a.id, a.name, a.plan, a.billing_country, a.vertical, a.logo_url, a.accent, a.created_at,
         (a.created_at at time zone tz)::date, a.created_at at time zone tz,
         ((a.created_at at time zone tz)::date + make_interval(months => coalesce((
            select o.months from orders o where o.agency_id = a.id and o.renew_agency_id is null and o.status = 'provisioned'
            order by o.created_at limit 1), 1)))::date,
         (select min(x.at) from (
            select coalesce(o.confirmed_at, o.updated_at, o.created_at) at from orders o
             where o.renew_agency_id = a.id and o.status = 'provisioned'
            union all
            select coalesce(pi.paid_at, pi.created_at) from pay_intents pi where pi.agency_id = a.id and pi.status = 'paid') x),
         (select min(p.created_at) from projects p where p.agency_id = a.id),
         (select count(*)::int from profiles pr where pr.agency_id = a.id and pr.archived_at is null and pr.role::text in ('agency_owner', 'member')),
         coalesce((select pr.full_name from profiles pr where pr.agency_id = a.id and pr.role::text = 'agency_owner'
                    order by pr.created_at nulls last limit 1), a.owner_name)
    from agencies a
   where not coalesce(a.is_own, false) and a.created_at is not null;

  /* столбики: новые в каждом отрезке и в том же отрезке прошлого периода (сдвиг на длину периода) */
  select coalesce(jsonb_agg(jsonb_build_object(
           'start', greatest(b.s, p_from), 'end', least(b.e, p_to),
           'n', (select count(*) from pg_temp._gr_ag g where g.d between greatest(b.s, p_from) and least(b.e, p_to)),
           'prev', (select count(*) from pg_temp._gr_ag g where g.d between greatest(b.s, p_from) - v_len and least(b.e, p_to) - v_len))
         order by b.s), '[]'::jsonb)
    into v_buckets
    from (select s::date s, (s + case v_step when 'day' then interval '1 day' when 'week' then interval '1 week' else interval '1 month' end - interval '1 day')::date e
            from generate_series(date_trunc(v_step, p_from::timestamp), p_to::timestamp,
                                 case v_step when 'day' then interval '1 day' when 'week' then interval '1 week' else interval '1 month' end) s) b;

  select jsonb_build_object(
      'new', (select count(*) from pg_temp._gr_ag where d between p_from and p_to),
      'prev', (select count(*) from pg_temp._gr_ag where d between v_pfrom and v_pto),
      'total', (select count(*) from pg_temp._gr_ag where d <= p_to),
      'before', (select count(*) from pg_temp._gr_ag where d < p_from),
      'renew', (select count(*) from pg_temp._gr_ag where first_end <= p_to and renew_at is not null and (renew_at at time zone tz)::date <= p_to),
      'eligible', (select count(*) from pg_temp._gr_ag where first_end <= p_to),
      'renew_prev', (select count(*) from pg_temp._gr_ag where first_end <= v_pto and renew_at is not null and (renew_at at time zone tz)::date <= v_pto),
      'eligible_prev', (select count(*) from pg_temp._gr_ag where first_end <= v_pto),
      'act', (select count(*) from pg_temp._gr_ag where d between p_from and p_to and first_proj <= created_at + interval '7 days'),
      'act_base', (select count(*) from pg_temp._gr_ag where d between p_from and p_to and (created_at + interval '7 days' <= now() or first_proj <= created_at + interval '7 days')),
      'act_prev', (select count(*) from pg_temp._gr_ag where d between v_pfrom and v_pto and first_proj <= created_at + interval '7 days'),
      'act_base_prev', (select count(*) from pg_temp._gr_ag where d between v_pfrom and v_pto and (created_at + interval '7 days' <= now() or first_proj <= created_at + interval '7 days')),
      'best', (select jsonb_build_object('d', d, 'n', n) from (select d, count(*) n from pg_temp._gr_ag where d between p_from and p_to group by d order by n desc, d limit 1) x))
    into v_kpi;

  /* 12 месяцев до конца периода — для столбиков в плитках */
  select coalesce(jsonb_agg(jsonb_build_object(
           'm', m.m,
           'new', (select count(*) from pg_temp._gr_ag where d between m.m and m.e),
           'total', (select count(*) from pg_temp._gr_ag where d <= m.e),
           'renew', (select count(*) from pg_temp._gr_ag where first_end <= m.e and (renew_at at time zone tz)::date <= m.e),
           'eligible', (select count(*) from pg_temp._gr_ag where first_end <= m.e),
           'act', (select count(*) from pg_temp._gr_ag where d between m.m and m.e and first_proj <= created_at + interval '7 days'),
           'base', (select count(*) from pg_temp._gr_ag where d between m.m and m.e and (created_at + interval '7 days' <= now() or first_proj <= created_at + interval '7 days')))
         order by m.m), '[]'::jsonb)
    into v_monthly
    from (select s::date m, least((s + interval '1 month' - interval '1 day')::date, p_to) e
            from generate_series(date_trunc('month', p_to::timestamp) - interval '11 months', date_trunc('month', p_to::timestamp), interval '1 month') s) m;

  select jsonb_build_object(
      'started', greatest(
        (select count(distinct coalesce(o.tg_user_id::text, o.id::text)) from orders o
          where o.renew_agency_id is null and o.pay_intent_id is null and (o.created_at at time zone tz)::date between p_from and p_to
            and not exists (select 1 from agencies x where x.id = o.agency_id and coalesce(x.is_own, false))),
        (select count(*) from pg_temp._gr_ag where d between p_from and p_to)),
      'paid', (select count(*) from pg_temp._gr_ag where d between p_from and p_to),
      'project', (select count(*) from pg_temp._gr_ag where d between p_from and p_to and first_proj is not null),
      'team', (select count(*) from pg_temp._gr_ag where d between p_from and p_to and team > 1),
      'renew', (select count(*) from pg_temp._gr_ag where d between p_from and p_to and first_end <= p_to and (renew_at at time zone tz)::date <= p_to),
      'eligible', (select count(*) from pg_temp._gr_ag where d between p_from and p_to and first_end <= p_to))
    into v_funnel;

  select coalesce(jsonb_agg(jsonb_build_object('key', x.plan, 'name', coalesce(t.name, x.plan), 'price', t.price, 'n', x.n) order by x.n desc, t.sort nulls last), '[]'::jsonb)
    into v_tariffs
    from (select plan, count(*) n from pg_temp._gr_ag where d between p_from and p_to group by plan) x
    left join tariffs t on t.key = x.plan;

  select coalesce(jsonb_agg(jsonb_build_object('cc', x.cc, 'n', x.n) order by x.n desc, x.cc), '[]'::jsonb)
    into v_countries
    from (select coalesce(country, 'UZ') cc, count(*) n from pg_temp._gr_ag where d between p_from and p_to group by 1) x;

  /* день недели (1 — пн) × часть суток (0 — ночь 00–06, 1 — утро, 2 — день, 3 — вечер), последние 12 недель до конца периода */
  select coalesce(jsonb_agg(jsonb_build_object('dow', x.dow, 'part', x.part, 'n', x.n)), '[]'::jsonb)
    into v_heat
    from (select extract(isodow from ts)::int dow, (extract(hour from ts)::int / 6) part, count(*) n
            from pg_temp._gr_ag where d between p_to - 83 and p_to group by 1, 2) x;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', g.id, 'name', g.name, 'owner', g.owner, 'cc', coalesce(g.country, 'UZ'), 'vertical', g.vertical,
           'logo_url', g.logo_url, 'accent', g.accent, 'plan', g.plan, 'plan_name', coalesce(t.name, g.plan), 'at', g.created_at,
           'step', case when g.renew_at is not null then 5 when g.team > 1 then 4 when g.first_proj is not null then 3 else 2 end)
         order by g.created_at desc), '[]'::jsonb)
    into v_recent
    from (select * from pg_temp._gr_ag order by created_at desc limit 30) g
    left join tariffs t on t.key = g.plan;

  return jsonb_build_object('from', p_from, 'to', p_to, 'step', v_step, 'prev_from', v_pfrom, 'prev_to', v_pto,
    'buckets', v_buckets, 'kpi', v_kpi, 'monthly', v_monthly, 'funnel', v_funnel, 'tariffs', v_tariffs,
    'countries', v_countries, 'heat', v_heat, 'recent', v_recent);
end $$;

revoke all on function public.admin_growth(date, date, text) from public, anon;
grant execute on function public.admin_growth(date, date, text) to authenticated;

create or replace function public.admin_activity()
returns jsonb language plpgsql volatile security definer set search_path to 'public', 'pg_temp' as $$
declare
  tz constant text := 'Asia/Tashkent';
  v_today date := (now() at time zone tz)::date;
  v_rows jsonb; v_feed jsonb;
begin
  if not coalesce(public.is_super(), false) then raise exception 'not_allowed' using errcode = '42501'; end if;

  /* события за 14 дней: смена статуса задачи, новая задача, новый проект, новый человек, оплата */
  drop table if exists pg_temp._ac_ev;
  create temp table _ac_ev (agency_id uuid, at timestamptz, d date, kind text, who uuid, what text) on commit drop;
  insert into pg_temp._ac_ev (agency_id, at, kind, who, what)
  select coalesce(p.agency_id, pt.agency_id), th.created_at, case when th.new_status = 'done' then 'done' else 'task' end, th.changed_by, th.task_title
    from task_history th left join projects p on p.id = th.project_id left join project_tasks pt on pt.id = th.task_id
   where th.created_at >= now() - interval '15 days' and coalesce(p.agency_id, pt.agency_id) is not null
     and th.old_status is not null                                   -- запись о создании задачи: её уже считает «новая задача»
  union all
  select coalesce(t.agency_id, p.agency_id), t.created_at, 'new_task', t.created_by, t.title
    from project_tasks t left join projects p on p.id = t.project_id
   where t.created_at >= now() - interval '15 days' and coalesce(t.agency_id, p.agency_id) is not null
  union all
  select p.agency_id, p.created_at, 'project', null, p.name from projects p
   where p.created_at >= now() - interval '15 days' and p.agency_id is not null
  union all
  select pr.agency_id, pr.created_at, 'team', pr.id, pr.full_name from profiles pr
   where pr.created_at >= now() - interval '15 days' and pr.agency_id is not null and pr.role::text = 'member'
  union all
  select coalesce(o.renew_agency_id, o.agency_id), coalesce(o.confirmed_at, o.updated_at, o.created_at), 'pay', null, coalesce(o.tariff_name, o.tariff_key)
    from orders o where o.status = 'provisioned' and coalesce(o.renew_agency_id, o.agency_id) is not null
     and coalesce(o.confirmed_at, o.updated_at, o.created_at) >= now() - interval '15 days';
  /* одно окно на всё: 14 ташкентских дат, включая сегодня */
  update pg_temp._ac_ev set d = (at at time zone tz)::date;
  delete from pg_temp._ac_ev where d < v_today - 13 or d > v_today;

  select coalesce(jsonb_agg(r order by (r->>'act')::int desc, r->>'name'), '[]'::jsonb) into v_rows from (
    select jsonb_build_object(
      'id', a.id, 'name', a.name, 'logo_url', a.logo_url, 'accent', a.accent, 'plan', a.plan, 'plan_name', coalesce(t.name, a.plan),
      'cc', coalesce(a.billing_country, 'UZ'), 'vertical', a.vertical, 'status', a.status, 'paid_until', a.paid_until, 'created_at', a.created_at,
      'owner', coalesce((select pr.full_name from profiles pr where pr.agency_id = a.id and pr.role::text = 'agency_owner' order by pr.created_at nulls last limit 1), a.owner_name),
      'team', (select count(*) from profiles pr where pr.agency_id = a.id and pr.archived_at is null and pr.role::text in ('agency_owner', 'member')),
      'done7', (select count(*) from pg_temp._ac_ev e where e.agency_id = a.id and e.kind = 'done' and e.d >= v_today - 6),
      'spark', (select jsonb_agg(coalesce(c.n, 0) order by k desc) from generate_series(0, 13) k
                  left join (select e.d, count(*) n from pg_temp._ac_ev e where e.agency_id = a.id and e.kind <> 'pay' group by e.d) c on c.d = v_today - k),
      'act', (select count(*) from pg_temp._ac_ev e where e.agency_id = a.id and e.kind <> 'pay'),
      'seen', (select max(pr.last_seen_at) from profiles pr where pr.agency_id = a.id),
      'last', (select jsonb_build_object('at', e.at, 'kind', e.kind, 'what', e.what) from pg_temp._ac_ev e where e.agency_id = a.id order by e.at desc limit 1),
      'kinds', coalesce((select jsonb_object_agg(k.kind, k.n) from (select e.kind, count(*) n from pg_temp._ac_ev e where e.agency_id = a.id group by e.kind) k), '{}'::jsonb),
      'events', coalesce((select jsonb_agg(jsonb_build_object('at', e.at, 'kind', e.kind, 'what', e.what, 'who', (select pr.full_name from profiles pr where pr.id = e.who)) order by e.at desc)
                  from (select * from pg_temp._ac_ev e where e.agency_id = a.id order by e.at desc limit 8) e), '[]'::jsonb)
    ) r
    from agencies a left join tariffs t on t.key = a.plan
    where not coalesce(a.is_own, false)) x;

  select coalesce(jsonb_agg(jsonb_build_object('agency', a.name, 'agency_id', e.agency_id, 'at', e.at, 'kind', e.kind, 'what', e.what,
           'who', (select pr.full_name from profiles pr where pr.id = e.who)) order by e.at desc), '[]'::jsonb)
    into v_feed
    from (select e.* from pg_temp._ac_ev e join agencies x on x.id = e.agency_id where not coalesce(x.is_own, false)
           order by e.at desc limit 40) e join agencies a on a.id = e.agency_id;

  return jsonb_build_object('today', v_today, 'rows', v_rows, 'feed', v_feed);
end $$;

revoke all on function public.admin_activity() from public, anon;
grant execute on function public.admin_activity() to authenticated;
