-- Откат 20261231140000_link_watch.sql: список ссылок — прежний, сторожа адресов нет. Сначала выложить tg-cron без links.mjs, иначе он раз в час пишет в журнал ошибку.
begin;
create or replace function public.link_list(p jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp set work_mem = '32MB' set plan_cache_mode = 'force_custom_plan' as $$
declare s record; ns integer[] := public._link_ns(p); r jsonb; staff boolean := public.can_view('monitoring'); known boolean;
begin
  select * into s from public._link_span(p); known := s.d1 >= public._link_since();
  with sc as materialized (select * from public._link_scope(p)), ce as materialized (select * from public._link_cells(p, ns)),
  pm as materialized (select * from public._link_people('ml', ns, s.d1, s.d2, p)),
  t as materialized (select sc.link_id, sc.project_id, min(sc.born) born, coalesce(sum(ce.cur) filter (where sc.main), 0)::bigint own, coalesce(sum(ce.cur) filter (where sc.gone), 0)::bigint lost, coalesce(sum(ce.cur), 0)::bigint cur, coalesce(sum(ce.was), 0)::bigint was, coalesce(sum(ce.cur) filter (where sc.kind = 'qr'), 0)::bigint qr,
         array[sum(ce.bars[1]), sum(ce.bars[2]), sum(ce.bars[3]), sum(ce.bars[4]), sum(ce.bars[5]), sum(ce.bars[6]), sum(ce.bars[7]), sum(ce.bars[8])]::bigint[] bars from sc left join ce on ce.place = sc.n where not sc.dead group by 1, 2),
  ov as materialized (select distinct on (sc.link_id) sc.link_id, jsonb_build_object('at', m.over_at, 'why', m.over_why) a from sc join public.link_places m on m.n = sc.n where staff and m.over_at > now() - interval '7 days' order by sc.link_id, m.over_at desc),
  ps as materialized (select sc.link_id, jsonb_agg(jsonb_build_object('id', m.id, 'code', m.code, 'kind', m.kind, 'name', case when m.main then sc.lname else m.name end, 'url', m.url, 'paused', m.paused, 'created_at', m.created_at,
          'design', case when staff and m.kind = 'qr' then m.design end, 'clicks', coalesce(ce.cur, 0), 'prev', public._link_prev(p, ce.was, (m.created_at at time zone 'Asia/Tashkent')::date), 'growth', public._link_growth(coalesce(ce.cur, 0), public._link_prev(p, ce.was, (m.created_at at time zone 'Asia/Tashkent')::date)), 'people', case when known then coalesce(pm.n, 0) end,
          'over', case when staff and m.over_at > now() - interval '7 days' then jsonb_build_object('at', m.over_at, 'why', m.over_why) end) order by coalesce(ce.cur, 0) desc, m.created_at, m.n) a
          from sc join public.link_places m on m.n = sc.n left join ce on ce.place = sc.n left join pm on pm.key = 'm:' || sc.n where (not sc.main or sc.kind = 'qr') and not sc.gone group by 1),
  dd as (select coalesce(sum(ce.cur), 0)::bigint cur, sum(ce.was)::bigint was, coalesce(sum(ce.cur) filter (where sc.kind = 'qr'), 0)::bigint qr, min(sc.born) born, coalesce(array_agg(sc.n), '{}') ns,
         array[sum(ce.bars[1]), sum(ce.bars[2]), sum(ce.bars[3]), sum(ce.bars[4]), sum(ce.bars[5]), sum(ce.bars[6]), sum(ce.bars[7]), sum(ce.bars[8])]::bigint[] bars from sc join ce on ce.place = sc.n where sc.dead),
  ed as materialized (select x.project_id, staff and public._link_can_edit(x.project_id) ok from (select distinct project_id from sc) x)
  select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'project', l.project_id, 'kind', mn.kind, 'name', l.name, 'url', l.url, 'code', mn.code, 'paused', l.paused, 'labels', l.labels, 'expires_at', l.expires_at, 'after_url', l.after_url,
      'ended', coalesce(l.expires_at <= now(), false), 'created_at', l.created_at, 'can', ed.ok, 'clicks', t.cur, 'own', case when mn.kind = 'link' then t.own end, 'qr', t.qr, 'prev', public._link_prev(p, t.was, t.born), 'growth', public._link_growth(t.cur, public._link_prev(p, t.was, t.born)), 'people', case when known then coalesce(pl.n, 0) end,
      'spark', public._link_spark(t.bars, s.days), 'over', ov.a, 'skipped', case when staff then (select coalesce(sum(k.n), 0) from public._link_skips k join sc on sc.n = k.place where sc.link_id = l.id and k.day between s.d1 and s.d2) end,
      'places', coalesce(ps.a, '[]') || case when t.lost > 0 then jsonb_build_array(jsonb_build_object('id', null, 'gone', true, 'kind', 'link', 'name', null, 'clicks', t.lost)) else '[]' end) order by t.cur desc, l.created_at desc, l.id), '[]') || (select case when dd.cur > 0 or dd.was > 0 then jsonb_build_array(jsonb_build_object('id', null, 'gone', true, 'kind', 'gone', 'name', null, 'clicks', dd.cur, 'qr', dd.qr, 'can', false,
      'prev', public._link_prev(p, dd.was, dd.born), 'growth', public._link_growth(dd.cur, public._link_prev(p, dd.was, dd.born)), 'people', (select z.n from public._link_new(dd.ns, dd.ns, s.d1, s.d2, p) z), 'spark', public._link_spark(dd.bars, s.days), 'places', '[]'::jsonb)) else '[]' end from dd) into r
    from t join public.links l on l.id = t.link_id join public.link_places mn on mn.link_id = l.id and mn.main join ed on ed.project_id is not distinct from l.project_id left join ps on ps.link_id = l.id left join ov on ov.link_id = l.id left join pm pl on pl.key = 'l:' || l.id;
  return r;
end $$;
drop function if exists public.link_watch_news();
drop function if exists public.link_watch_put(jsonb);
drop function if exists public.link_watch_next(integer);
drop function if exists public._link_dead(text);
drop function if exists public._link_addr(public.links, public.link_places);
drop table if exists public._link_watch;
notify pgrst, 'reload schema';
commit;
