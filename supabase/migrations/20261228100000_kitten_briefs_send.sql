-- «Прислать сейчас» в окне сводок Нусайбы: человек отметил Telegram и нажал кнопку — это и есть согласие на нынешний чат.
-- Раньше нужно было сначала сохранить настройку, и сводка оставалась только в кабинете. Остальное тело — как в 20261228090000.
begin;
set local lock_timeout = '3s';
create or replace function public.kitten_brief_try(p jsonb, p_send boolean default false) returns jsonb
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare b public.kitten_briefs := public._kitten_brief_in(p); d jsonb;
begin
  d := public._kitten_brief_data(b.owner_id, b.kind, b.who, b.people, b.show, now());
  if not coalesce(p_send, false) or d is null then return jsonb_build_object('data', d); end if;
  perform 1 from public.profiles where id = b.owner_id for update;
  if (select count(*) from public.kitten_brief_runs where owner_id = b.owner_id and brief_id is null and created_at > now() - interval '1 hour') >= 10 then raise exception 'brief_often' using errcode = '22023'; end if;
  if b.to_tg and not public.planner_tg_ok(b.owner_id) then
    insert into public.planner_tg_optin (owner_id, tg_user_id) select id, tg_user_id from public.profiles where id = b.owner_id and tg_user_id is not null
    on conflict (owner_id) do update set tg_user_id = excluded.tg_user_id, created_at = now();
    if not found then raise exception 'planner_tg_not_linked' using errcode = '22023'; end if;
    if not public.planner_tg_ok(b.owner_id) then raise exception 'brief_tg' using errcode = '22023'; end if;
  end if;
  insert into public.kitten_brief_runs (owner_id, agency_id, kind, data, to_cab, to_tg, seen_at) values (b.owner_id, b.agency_id, b.kind, d, true, b.to_tg, now());
  return public.kitten_briefs_home() || jsonb_build_object('data', d, 'sent_tg', b.to_tg);
end $$;
revoke all on function public.kitten_brief_try(jsonb, boolean) from public, anon;
grant execute on function public.kitten_brief_try(jsonb, boolean) to authenticated;
commit;

-- ─── Откат: выполнить определение kitten_brief_try из 20261228090000_kitten_briefs.sql ───
