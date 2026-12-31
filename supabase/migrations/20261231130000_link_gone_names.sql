-- «Мониторинг»: имён удалённого в цифрах больше нет (замечание ревью 31.12.2026: клиент видел в источниках названия удалённых мест).
-- Источник удалённого места, и любого места удалённой ссылки, — один ключ gone («Удалённые места»), а не p:<имя>; отбор по нему работает так же, как по остальным.
-- Лучшая ссылка и лучшее место в сравнении не называют удалённое. Суммы прежние: переходы никуда не делись. Удалённый QR-код, как и раньше, — в общем qr.
-- Функции те же, что в 20261230180000_link_monitoring.sql, меняются только эти условия; права и вызов прежние.
begin;
set local lock_timeout = '3s';

create or replace function public._link_srcs(p jsonb) returns text[] language sql immutable set search_path = public, pg_temp as $$ select nullif(array(select x from unnest(public._link_vals(p, 'source')) x where x not in ('qr', 'gone') and x not like 'p:%'), '{}') $$;

create or replace function public._link_ns(p jsonb) returns integer[] language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(array_agg(z.n), '{}') from public._link_scope(p) z, (select public._link_vals(p, 'source') s, public._link_srcs(p) w) f
   where case when f.s is null then true when z.kind = 'qr' then 'qr' = any (f.s) when not z.main and z.gone then 'gone' = any (f.s) when not z.main then 'p:' || z.pname = any (f.s) else f.w is not null end $$;

create or replace function public.link_stats(p jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp set work_mem = '32MB' set plan_cache_mode = 'force_custom_plan' as $$
declare s record; ns integer[]; r jsonb; o jsonb; born date; ml bigint[]; mq bigint[]; tl bigint[]; tq bigint[]; t date := (now() at time zone 'Asia/Tashkent')::date; was bigint; ppl record;
begin
  select * into s from public._link_span(p); ns := public._link_ns(p); select min(z.born) into born from public._link_scope(p) z;
  select public._link_prev(p, sum(w.k)::bigint, born) into was from public._link_was(ns, p) w; select * into ppl from public._link_new(ns, public._link_ns(p - 'source'), s.d1, s.d2, p);
  with d as materialized (select x.day, x.k, x.hours, x.src, x.dev, x.city, m.kind = 'qr' as qr, m.main, case when m.deleted_at is not null or l.deleted_at is not null then 'gone' else 'p:' || m.name end as spot from public._link_daily(ns, s.d1, s.d2, p) x join public.link_places m on m.n = x.place join public.links l on l.id = m.link_id),
  hh as materialized (select day, qr, sum(k)::bigint k, array[sum(hours[1]),sum(hours[2]),sum(hours[3]),sum(hours[4]),sum(hours[5]),sum(hours[6]),sum(hours[7]),sum(hours[8]),sum(hours[9]),sum(hours[10]),sum(hours[11]),sum(hours[12]),sum(hours[13]),sum(hours[14]),sum(hours[15]),sum(hours[16]),sum(hours[17]),sum(hours[18]),sum(hours[19]),sum(hours[20]),sum(hours[21]),sum(hours[22]),sum(hours[23]),sum(hours[24])]::bigint[] h from d group by 1, 2),
  wk as materialized (select extract(isodow from day)::int - 1 as w, qr, array[sum(h[1]),sum(h[2]),sum(h[3]),sum(h[4]),sum(h[5]),sum(h[6]),sum(h[7]),sum(h[8]),sum(h[9]),sum(h[10]),sum(h[11]),sum(h[12]),sum(h[13]),sum(h[14]),sum(h[15]),sum(h[16]),sum(h[17]),sum(h[18]),sum(h[19]),sum(h[20]),sum(h[21]),sum(h[22]),sum(h[23]),sum(h[24])]::bigint[] h from hh group by 1, 2),
  mx as (select array_agg(coalesce(a.h[i % 24 + 1], 0) order by i) l, array_agg(coalesce(b.h[i % 24 + 1], 0) order by i) q from generate_series(0, 167) i left join wk a on a.w = i / 24 and not a.qr left join wk b on b.w = i / 24 and b.qr),
  sr as (select z.key, sum(z.n)::bigint n from (select 'qr' as key, sum(k) n from d where qr having sum(k) > 0 union all select spot, sum(k) from d where not qr and not main group by 1 union all select e.key, sum(e.value::bigint) from d, jsonb_each_text(d.src) e where d.main and not d.qr group by 1) z group by 1),
  dv as (select e.key, sum(e.value::bigint)::bigint n from d, jsonb_each_text(d.dev) e group by 1),
  ca as materialized (select case when e.key like '%|' then '|' else e.key end as key, sum(e.value::bigint)::bigint n from d, jsonb_each_text(d.city) e group by 1),
  ct as (select * from ca where key <> '|' order by n desc, key limit 50)
  select jsonb_build_object('clicks', (select coalesce(sum(k), 0) from hh), 'qr', (select coalesce(sum(k), 0) from hh where qr),
    'series', (select jsonb_agg(jsonb_build_object('d', q.d, 'l', coalesce(a.k, 0), 'q', coalesce(b.k, 0)) order by q.d) from (select s.d1 + i as d from generate_series(0, s.days - 1) i) q left join hh a on a.day = q.d and not a.qr left join hh b on b.day = q.d and b.qr),
    'sources', (select coalesce(jsonb_agg(jsonb_build_object('k', key, 'n', n) order by n desc, key), '[]') from sr), 'devices', (select coalesce(jsonb_agg(jsonb_build_object('k', key, 'n', n) order by n desc, key), '[]') from dv),
    'cities', (select coalesce(jsonb_agg(jsonb_build_object('k', split_part(key, '|', 2), 'cc', nullif(split_part(key, '|', 1), ''), 'n', n) order by n desc, key), '[]') from (select * from ct union all select * from ca where key = '|') c),
    'cities_more', (select coalesce(sum(n), 0) from ca where key <> '|') - (select coalesce(sum(n), 0) from ct)), mx.l, mx.q, (select h from hh where day = t and not qr), (select h from hh where day = t and qr) into r, ml, mq, tl, tq from mx;
  r := r || jsonb_build_object('from', s.d1, 'to', s.d2, 'days', s.days, 'people', ppl.n, 'fresh', ppl.fresh, 'back', ppl.n - ppl.fresh, 'prev', was, 'growth', public._link_growth((r->>'clicks')::bigint, was), 'prev_from', s.d1 - s.days, 'prev_to', s.d1 - 1, 'partial', public._link_raw_only(p) and s.d1 < public._link_since(),
    'skipped', case when public.can_view('monitoring') then (select coalesce(sum(k.n), 0) from public._link_skips k where k.place = any (ns) and k.day between s.d1 and s.d2) end,
    'gaps', case when public.can_view('monitoring') then (select coalesce(jsonb_agg(jsonb_build_object('a', g.a, 'b', g.b) order by g.a), '[]') from public._link_gaps g where g.b >= s.a and g.a < s.b) end,
    'matrix', jsonb_build_object('link', public._link_rows(ml), 'qr', public._link_rows(mq)),
    'weekdays', (select jsonb_agg((select sum(ml[w * 24 + h] + mq[w * 24 + h]) from generate_series(1, 24) h) order by w) from generate_series(0, 6) w),
    'hours', (select jsonb_agg((select sum(ml[w * 24 + h] + mq[w * 24 + h]) from generate_series(0, 6) w) order by h) from generate_series(1, 24) h),
    'insights', public._link_insights(public._link_less(ml, tl, t), public._link_less(mq, tq, t), greatest(s.d1, coalesce(born, s.d1)), least(s.d2, t - 1)));
  if num_nonnulls(public._link_vals(p, 'source'), public._link_vals(p, 'device'), public._link_vals(p, 'city')) = 0 then o := jsonb_build_object('sources', r->'sources', 'devices', r->'devices', 'cities', r->'cities', 'cities_more', r->'cities_more');
  else o := public.link_stats(p - 'source' - 'device' - 'city')->'options'; end if;      -- в списках отбора — всё, что было за период, а не остаток после отбора
  return r || jsonb_build_object('options', o);
end $$;

create or replace function public.link_compare(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp set work_mem = '32MB' set plan_cache_mode = 'force_custom_plan' as $$
declare s record; t0 date := (now() at time zone 'Asia/Tashkent')::date; knd text := coalesce(p->>'kind', 'link'); flt jsonb; ns integer[]; r jsonb;
begin
  if knd not in ('link', 'place', 'project') or jsonb_typeof(p->'ids') is distinct from 'array' or jsonb_array_length(p->'ids') not between 1 and 5 then raise exception 'link:compare'; end if;
  flt := (p - 'kind' - 'ids' - 'project' - 'group' - 'agency' - 'links' - 'places' - 'projects') || jsonb_build_object(knd || 's', p->'ids'); select * into s from public._link_span(p); ns := public._link_ns(flt);
  with sc as materialized (select z.*, case knd when 'link' then z.link_id when 'place' then z.place_id else z.project_id end as item from public._link_scope(flt) z),
  d as materialized (select sc.item, sc.kind = 'qr' as qr, sc.main, sc.pname, sc.lname, sc.gone, sc.dead, x.day, x.k, x.hours, x.src from public._link_daily(ns, s.d1, s.d2, flt) x join sc on sc.n = x.place),
  w as (select sc.item, sum(z.k)::bigint k from public._link_was(ns, flt) z join sc on sc.n = z.place group by 1),
  pe as (select * from public._link_people(case knd when 'link' then 'l' when 'place' then 'm' else 'p' end, ns, s.d1, s.d2, flt)),
  t as (select item, sum(k)::bigint k, coalesce(sum(k) filter (where qr), 0)::bigint qr from d group by 1),
  dd as materialized (select item, day, sum(k)::bigint k from d group by 1, 2),
  wk as materialized (select item, extract(isodow from day)::int - 1 as w, qr, array[sum(hours[1]),sum(hours[2]),sum(hours[3]),sum(hours[4]),sum(hours[5]),sum(hours[6]),sum(hours[7]),sum(hours[8]),sum(hours[9]),sum(hours[10]),sum(hours[11]),sum(hours[12]),sum(hours[13]),sum(hours[14]),sum(hours[15]),sum(hours[16]),sum(hours[17]),sum(hours[18]),sum(hours[19]),sum(hours[20]),sum(hours[21]),sum(hours[22]),sum(hours[23]),sum(hours[24])]::bigint[] h from d group by 1, 2, 3),
  td as (select item, qr, array[sum(hours[1]),sum(hours[2]),sum(hours[3]),sum(hours[4]),sum(hours[5]),sum(hours[6]),sum(hours[7]),sum(hours[8]),sum(hours[9]),sum(hours[10]),sum(hours[11]),sum(hours[12]),sum(hours[13]),sum(hours[14]),sum(hours[15]),sum(hours[16]),sum(hours[17]),sum(hours[18]),sum(hours[19]),sum(hours[20]),sum(hours[21]),sum(hours[22]),sum(hours[23]),sum(hours[24])]::bigint[] h from d where day = t0 group by 1, 2),
  sp as (select distinct on (z.item) z.item, z.key from (select item, case when qr then 'qr' else 'p:' || pname end as key, k::bigint n from d where qr or not main and not gone union all select d.item, e.key, e.value::bigint from d, jsonb_each_text(d.src) e where d.main and not d.qr) z group by 1, 2 order by z.item, sum(z.n) desc, z.key),
  bl as (select distinct on (item) item, lname from d where not dead group by 1, 2 order by item, sum(k) desc, lname),
  i as (select distinct on (e.o) e.o, sc.item as id, sc.n, case knd when 'link' then sc.lname when 'place' then coalesce(nullif(sc.pname, ''), sc.lname) else pr.name end as name, case knd when 'place' then sc.lname when 'link' then case when sc.kind = 'qr' and sc.main then ln.url else pr.name end end as sub, sc.kind,
               case knd when 'project' then null else m.code end as code, (select min(z.born) from sc z where z.item = sc.item) as born
          from jsonb_array_elements_text(p->'ids') with ordinality e(id, o) join sc on sc.item::text = e.id left join public.projects pr on pr.id = sc.project_id join public.link_places m on m.n = sc.n join public.links ln on ln.id = sc.link_id order by e.o, sc.main desc, sc.n),
  mx as (select i.id, array_agg(coalesce(a.h[u % 24 + 1], 0) order by u) l, array_agg(coalesce(b.h[u % 24 + 1], 0) order by u) q from i cross join generate_series(0, 167) u left join wk a on a.item = i.id and a.w = u / 24 and not a.qr left join wk b on b.item = i.id and b.w = u / 24 and b.qr group by i.id)
  select jsonb_build_object('from', s.d1, 'to', s.d2, 'days', s.days, 'items', coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'kind', case when knd <> 'project' then i.kind end, 'name', i.name, 'sub', i.sub, 'code', i.code,
      'clicks', coalesce(t.k, 0), 'people', case when s.d1 >= public._link_since() then coalesce(pe.n, 0) end, 'qr', coalesce(t.qr, 0), 'prev', public._link_prev(flt, w.k, i.born), 'growth', public._link_growth(coalesce(t.k, 0), public._link_prev(flt, w.k, i.born)), 'per_day', round((coalesce(t.k, 0) - case when greatest(s.d1, i.born) < t0 then coalesce((select dd.k from dd where dd.item = i.id and dd.day = t0), 0) else 0 end)::numeric / greatest(least(s.d2, t0 - 1) - greatest(s.d1, i.born) + 1, 1), 1),
      'series', (select jsonb_agg(coalesce(dd.k, 0) order by n) from generate_series(0, s.days - 1) n left join dd on dd.item = i.id and dd.day = s.d1 + n),
      'best', jsonb_build_object('spot', sp.key, 'link', bl.lname), 'insights', public._link_insights(public._link_less(mx.l, (select td.h from td where td.item = i.id and not td.qr), t0), public._link_less(mx.q, (select td.h from td where td.item = i.id and td.qr), t0), greatest(s.d1, i.born), least(s.d2, t0 - 1))) order by i.o), '[]')) into r
    from i join mx on mx.id = i.id left join t on t.item = i.id left join w on w.item = i.id left join sp on sp.item = i.id left join bl on bl.item = i.id
    left join pe on pe.key = case knd when 'link' then 'l:' || i.id when 'place' then 'm:' || i.n else 'p:' || i.id end;
  return r;
end $$;

commit;

-- ─── Откат: supabase/rollback/20261231130000_link_gone_names.down.sql ───
