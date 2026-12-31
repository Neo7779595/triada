-- «Мониторинг»: сторож адресов (просьба владельца 30.12.2026: «бот предупреждает, если адрес перестал открываться»).
--
-- Адреса раз в час берёт tg-cron (links.mjs): link_watch_next() отдаёт те, чья очередь подошла, сервер открывает их и сдаёт итог в link_watch_put(),
-- link_watch_news() говорит, о чём написать людям. Один адрес на сто ссылок проверяем один раз.
--
-- ЛОЖНАЯ ТРЕВОГА ХУЖЕ ОПОЗДАВШЕЙ. Поломка — только верный признак: домена нет (dns), страницы нет (404, 410), сервер отвечает ошибкой (5xx) или не принимает соединение (refused).
-- «Вход закрыт», «слишком часто», защита от роботов, просто долго — не поломка: сервер из другой страны видит не то же, что человек. Для dns, 404 и 410 нужны три неудачи подряд
-- за пять часов, для 5xx и refused — четыре за восемь, и только если раньше адрес нам открывался: сайт, закрытый для чужих стран, так отвечает всегда.
-- Одна удача — адрес снова живой. Не поняли — ничего не меняем; две неудачи с перерывом больше суток — уже не подряд.
-- Не смотрим: телефон, почту и мессенджеры, соцсети (серверам они отвечают иначе, чем людям), паузу, удалённое, замороженные агентства. Срок вышел — смотрим адрес после срока.
begin;
set local lock_timeout = '3s';

create table if not exists public._link_watch (
  k        text primary key,                              -- md5 адреса: сам адрес длиннее, чем помещается в индекс
  url      text not null,
  next_at  timestamptz not null default now(),
  fails    integer not null default 0,                    -- неудач подряд
  why      text check (why in ('dns', 'gone', 'error', 'refused')),
  first_at timestamptz,                                   -- первая неудача из этих
  last_at  timestamptz,                                   -- последняя
  bad_at   timestamptz,                                   -- признали поломкой; стоит время первой неудачи
  ok_at    timestamptz,                                   -- когда открылся последний раз
  up_at    timestamptz,                                   -- когда ожил после поломки и какая это была поломка
  up_bad   timestamptz
);
create index if not exists _link_watch_next on public._link_watch (next_at);
alter table public._link_watch enable row level security;                               -- политик нет: таблицу видят только функции ниже
revoke all on public._link_watch from public, anon, authenticated;

-- адрес, который код открывает прямо сейчас и который можно проверить; null — проверять нечего
create or replace function public._link_addr(l public.links, m public.link_places) returns text language sql stable set search_path = public, pg_temp as $$
  select u from (select case when l.deleted_at is not null or m.deleted_at is not null or l.paused or m.paused then null when l.expires_at <= now() then l.after_url else coalesce(m.url, l.url) end u) x
   where u ~* '^https?://' and u !~* '^https?://([^/?#]*\.)?(t\.me|telegram\.(me|org)|wa\.me|whatsapp\.com|viber\.com|instagram\.com|ig\.me|facebook\.com|fb\.(com|me)|m\.me|messenger\.com|tiktok\.com|x\.com|twitter\.com|linkedin\.com|lnkd\.in|vk\.(com|ru)|ok\.ru|threads\.(net|com))\.?([:/?#]|$)' $$;
create or replace function public._link_dead(u text) returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('at', w.bad_at, 'why', w.why) from public._link_watch w where w.k = md5(u) and w.bad_at is not null $$;

-- чья очередь: [{k, url}]. Забрали — следующие почти три часа никому не отдаём, даже если сервер не досчитал
create or replace function public.link_watch_next(p_max integer default 120) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare r jsonb;
begin
  with u as materialized (select distinct public._link_addr(l, m) u from public.links l join public.link_places m on m.link_id = l.id join public.agencies a on a.id = l.agency_id where l.deleted_at is null and m.deleted_at is null and a.status in ('active', 'trial')),
  gone as (delete from public._link_watch w where not exists (select 1 from u where md5(u.u) = w.k))
  insert into public._link_watch (k, url) select md5(u.u), u.u from u where u.u is not null on conflict (k) do nothing;
  with t as (select w.k from public._link_watch w where w.next_at <= now() order by w.next_at, w.k limit greatest(1, least(coalesce(p_max, 120), 500)) for update skip locked),
  x as (update public._link_watch w set next_at = now() + interval '170 minutes' from t where w.k = t.k returning w.k, w.url)
  select coalesce(jsonb_agg(jsonb_build_object('k', x.k, 'url', x.url)), '[]') into r from x;
  return r;
end $$;

-- итоги: [{k, s: 'ok' | 'bad' | 'none', why}]. Ответ — сколько адресов только что признали нерабочими
create or replace function public.link_watch_put(p jsonb) returns integer language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare x jsonb; w public._link_watch; n integer := 0; f integer; t0 timestamptz; y text;
begin
  for x in select * from jsonb_array_elements(case when jsonb_typeof(p) = 'array' then p else '[]' end) loop
    select * into w from public._link_watch z where z.k = x->>'k' for update; continue when not found;
    y := x->>'why';
    if x->>'s' = 'ok' then
      update public._link_watch set fails = 0, why = null, first_at = null, last_at = null, ok_at = now(), next_at = now() + interval '350 minutes',
        up_at = case when w.bad_at is not null then now() else up_at end, up_bad = case when w.bad_at is not null then w.bad_at else up_bad end, bad_at = null where k = w.k;
    elsif x->>'s' = 'bad' and y in ('dns', 'gone', 'error', 'refused') and (y in ('dns', 'gone') or w.ok_at is not null) then
      if w.bad_at is null and w.last_at < now() - interval '24 hours' then f := 1; t0 := now(); else f := w.fails + 1; t0 := coalesce(w.first_at, now()); end if;
      if w.bad_at is null and (case when y in ('dns', 'gone') then f >= 3 and t0 <= now() - interval '5 hours' else f >= 4 and t0 <= now() - interval '8 hours' end) then w.bad_at := t0; n := n + 1; end if;
      update public._link_watch set fails = f, why = y, first_at = t0, last_at = now(), bad_at = w.bad_at where k = w.k;
    end if;
  end loop;
  return n;
end $$;

-- о чём написать: сломанные сейчас и ожившие за три дня. Кому и писали ли уже, решает отправитель. id — сама ссылка или место со своим адресом
create or replace function public.link_watch_news() returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  with s as (select l.id lid, l.agency_id, l.project_id, l.name lname, m.id mid, m.n, m.main, m.kind, m.name mname, m.code, m.url own, public._link_addr(l, m) u
               from public.links l join public.link_places m on m.link_id = l.id join public.agencies a on a.id = l.agency_id where l.deleted_at is null and m.deleted_at is null and a.status in ('active', 'trial') and (m.main or m.url is not null))
  select coalesce(jsonb_agg(jsonb_build_object('e', case when w.bad_at is not null then 'down' else 'up' end, 'since', coalesce(w.bad_at, w.up_bad), 'why', w.why, 'id', case when s.main then s.lid else s.mid end, 'agency', s.agency_id, 'kind', s.kind,
      'name', s.lname, 'place', case when not s.main then s.mname end, 'code', s.code, 'url', s.u, 'project', p.id, 'pname', p.name, 'leads', case when p.id is not null then coalesce(p.leads, '[]') || case when p.lead_id is not null then jsonb_build_array(p.lead_id) else '[]' end end) order by p.name nulls first, s.n), '[]')
    from s join public._link_watch w on w.k = md5(s.u) left join public.projects p on p.id = s.project_id where w.bad_at is not null or w.up_at > now() - interval '3 days' $$;

-- тот же список ссылок, что в 20261230180000; новое — dead: {at, why} у ссылки и у места со своим адресом, только сотруднику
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
          'over', case when staff and m.over_at > now() - interval '7 days' then jsonb_build_object('at', m.over_at, 'why', m.over_why) end, 'dead', case when staff and m.url is not null then (select public._link_dead(public._link_addr(l, m)) from public.links l where l.id = m.link_id) end) order by coalesce(ce.cur, 0) desc, m.created_at, m.n) a
          from sc join public.link_places m on m.n = sc.n left join ce on ce.place = sc.n left join pm on pm.key = 'm:' || sc.n where (not sc.main or sc.kind = 'qr') and not sc.gone group by 1),
  dd as (select coalesce(sum(ce.cur), 0)::bigint cur, sum(ce.was)::bigint was, coalesce(sum(ce.cur) filter (where sc.kind = 'qr'), 0)::bigint qr, min(sc.born) born, coalesce(array_agg(sc.n), '{}') ns,
         array[sum(ce.bars[1]), sum(ce.bars[2]), sum(ce.bars[3]), sum(ce.bars[4]), sum(ce.bars[5]), sum(ce.bars[6]), sum(ce.bars[7]), sum(ce.bars[8])]::bigint[] bars from sc join ce on ce.place = sc.n where sc.dead),
  ed as materialized (select x.project_id, staff and public._link_can_edit(x.project_id) ok from (select distinct project_id from sc) x)
  select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'project', l.project_id, 'kind', mn.kind, 'name', l.name, 'url', l.url, 'code', mn.code, 'paused', l.paused, 'labels', l.labels, 'expires_at', l.expires_at, 'after_url', l.after_url,
      'ended', coalesce(l.expires_at <= now(), false), 'created_at', l.created_at, 'can', ed.ok, 'clicks', t.cur, 'own', case when mn.kind = 'link' then t.own end, 'qr', t.qr, 'prev', public._link_prev(p, t.was, t.born), 'growth', public._link_growth(t.cur, public._link_prev(p, t.was, t.born)), 'people', case when known then coalesce(pl.n, 0) end,
      'spark', public._link_spark(t.bars, s.days), 'over', ov.a, 'dead', case when staff then public._link_dead(public._link_addr(l, mn)) end, 'skipped', case when staff then (select coalesce(sum(k.n), 0) from public._link_skips k join sc on sc.n = k.place where sc.link_id = l.id and k.day between s.d1 and s.d2) end,
      'places', coalesce(ps.a, '[]') || case when t.lost > 0 then jsonb_build_array(jsonb_build_object('id', null, 'gone', true, 'kind', 'link', 'name', null, 'clicks', t.lost)) else '[]' end) order by t.cur desc, l.created_at desc, l.id), '[]') || (select case when dd.cur > 0 or dd.was > 0 then jsonb_build_array(jsonb_build_object('id', null, 'gone', true, 'kind', 'gone', 'name', null, 'clicks', dd.cur, 'qr', dd.qr, 'can', false,
      'prev', public._link_prev(p, dd.was, dd.born), 'growth', public._link_growth(dd.cur, public._link_prev(p, dd.was, dd.born)), 'people', (select z.n from public._link_new(dd.ns, dd.ns, s.d1, s.d2, p) z), 'spark', public._link_spark(dd.bars, s.days), 'places', '[]'::jsonb)) else '[]' end from dd) into r
    from t join public.links l on l.id = t.link_id join public.link_places mn on mn.link_id = l.id and mn.main join ed on ed.project_id is not distinct from l.project_id left join ps on ps.link_id = l.id left join ov on ov.link_id = l.id left join pm pl on pl.key = 'l:' || l.id;
  return r;
end $$;

revoke all on function public._link_addr(public.links, public.link_places), public._link_dead(text), public.link_watch_next(integer), public.link_watch_put(jsonb), public.link_watch_news() from public, anon, authenticated;
grant execute on function public.link_watch_next(integer), public.link_watch_put(jsonb), public.link_watch_news() to service_role;
notify pgrst, 'reload schema';
commit;

-- ─── Откат: supabase/rollback/20261231140000_link_watch.down.sql ───
