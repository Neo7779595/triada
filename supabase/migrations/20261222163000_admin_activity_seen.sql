-- «Активность агентств» (admin_activity), уточнение после ревью окна в кабинете.
--
-- 1. seen — последний вход в кабинет только владельца и сотрудников агентства (не архивных). Было — всех профилей
--    агентства, и вход клиента в клиентский кабинет делал агентство «Активным».
-- 2. work — время последней работы (любое событие, кроме оплаты). Было видно только последнее событие вообще,
--    и агентство, которое вчера работало, а час назад продлило тариф, выглядело «спящим».
-- Остальное — как в 20261222160000_admin_growth: только владелец платформы (is_super), свои агентства не считаются.
-- Повторный запуск безопасен (create or replace).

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
      'seen', (select max(pr.last_seen_at) from profiles pr where pr.agency_id = a.id and pr.archived_at is null
                  and pr.role::text in ('agency_owner', 'member')),                 -- вход клиента — не работа агентства
      'work', (select max(e.at) from pg_temp._ac_ev e where e.agency_id = a.id and e.kind <> 'pay'),   -- последняя работа: оплата её не прячет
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
