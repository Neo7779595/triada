-- Планёрка · Telegram: утренняя сводка личных дел и «скоро срок» — в личный чат с ботом.
--
-- Что и кому отправить, решает база: planner_tg_claim(). Её зовёт только служебная
-- функция tg-planner (раз в час, ключ service_role); из браузера она недоступна.
-- Каждая отправка отмечается в deadline_reminders — той же таблице, что у рабочих
-- сроков, — поэтому повторный запуск ничего не шлёт второй раз. Не дошло по
-- временной причине (сеть, 429, 5xx) — tg-planner снимает отметку, следующий час
-- пробует снова; чат закрыт (бот заблокирован) — не повторяем.
--
-- Личные дела видит только владелец, поэтому сводка — только по его согласию:
--   * по умолчанию выключена; включает и выключает сам человек в Планёрке (planner_tg_set);
--   * согласие привязано к тому Telegram, который был у профиля в момент включения
--     (planner_tg_optin.tg_user_id). Перепривязка профиля к другому Telegram — кем бы
--     она ни была сделана — согласие гасит, пока владелец не включит снова. Иначе
--     отвязать чужой профиль и привязать к себе значило бы читать чужие личные дела;
--   * таблицу согласий пишет только planner_tg_set от имени auth.uid(); руководитель
--     с правом менять профили команды до неё не дотягивается;
--   * только личный чат (tg_user_id — положительное число, не группа и не канал) и
--     только если этот Telegram не привязан ещё к одному живому профилю.
-- Кнопка показывает, когда привязан Telegram и последние цифры чата, — не @имя из профиля.
-- Кому ещё: не в архиве, не клиент. Время — Ташкент, как у остальных напоминаний бота;
-- «Мой день» сравнивается с датой по Ташкенту.
--   сводка     — 09:00–11:59, раз в день, если есть просроченное, сегодняшнее или «Мой день»;
--   скоро срок — до срока не больше 2 часов (и через полночь), раз на срок.
-- Задача, названная в сводке того же запуска, отдельным «скоро» тогда не идёт — его
-- пришлёт следующий час, если до срока ещё не больше 2 часов. («Этот запуск» — один вызов
-- claim: при пачках больше p_limit на стыке «скоро» может прийти в тот же час, что и сводка.)
-- В журнал telegram_outbox (его читает всё агентство) tg-planner названия не пишет.

/* ——— согласие на сводку ——— */
create table if not exists public.planner_tg_optin (
  owner_id   uuid primary key references public.profiles(id) on delete cascade,
  tg_user_id text not null,
  created_at timestamptz not null default now()
);
alter table public.planner_tg_optin enable row level security;
revoke all on public.planner_tg_optin from public, anon, authenticated;

-- отметки об отправке — только служебный доступ (правил доступа и так нет; права — тоже незачем)
revoke all on public.deadline_reminders from anon, authenticated;

create or replace function public.planner_tg_item(p_title text, p_due date, p_time text) returns jsonb
language sql immutable set search_path to public, pg_temp as $$
  select jsonb_build_object(
    'title', left(coalesce(nullif(btrim(p_title), ''), 'Без названия'), 80),
    'due', p_due,
    'time', case when p_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]' then left(p_time, 5) end)
$$;
revoke all on function public.planner_tg_item(text, date, text) from public, anon, authenticated;

/* кому можно писать сводку: живой сотрудник, согласие на этот самый Telegram, личный чат, Telegram не делят */
create or replace function public.planner_tg_ok(p_id uuid) returns boolean
language sql stable security definer set search_path to public, pg_temp as $$
  select exists (
    select 1 from public.profiles p join public.planner_tg_optin o on o.owner_id = p.id
    where p.id = p_id and p.archived_at is null and p.role is not null and p.role::text <> 'client'
      and p.tg_user_id ~ '^[1-9][0-9]{0,15}$' and o.tg_user_id = p.tg_user_id
      and not exists (select 1 from public.profiles q
                      where q.tg_user_id = p.tg_user_id and q.id <> p.id and q.archived_at is null))
$$;
revoke all on function public.planner_tg_ok(uuid) from public, anon, authenticated;

create or replace function public.planner_tg_claim(p_now timestamptz default now(), p_limit int default 50) returns setof jsonb
language plpgsql security definer set search_path to public, pg_temp as $$
declare
  loc   timestamp;
  today date;
  cap   constant int := 8;                 -- пунктов в разделе сводки; остальное — числом
  lim   int := least(greatest(coalesce(p_limit, 50), 1), 500);
  r record;
  n int;
  sent int := 0;
  listed uuid[] := '{}';                   -- названы в сводках этого запуска
begin
  if p_now is null then return; end if;
  loc := p_now at time zone 'Asia/Tashkent';
  today := loc::date;

  /* ——— утренняя сводка ——— */
  if extract(hour from loc) between 9 and 11 then
    for r in
      select p.id, p.tg_user_id, p.agency_id from public.profiles p
      where p.tg_user_id is not null and public.planner_tg_ok(p.id)
        and exists (select 1 from public.planner_tasks t
                    where t.owner_id = p.id and t.completed_at is null
                      and (t.due_date <= today or t.my_day = today))
        and not exists (select 1 from public.deadline_reminders d
                        where d.entity_type = 'planner_digest' and d.entity_id = p.id and d.milestone = 'morning' and d.due_key = today::text)
      order by p.id
    loop
      exit when sent >= lim;
      insert into public.deadline_reminders (entity_type, entity_id, milestone, due_key)
      values ('planner_digest', r.id, 'morning', today::text) on conflict do nothing;
      get diagnostics n = row_count;
      if n = 0 then continue; end if;
      sent := sent + 1;
      listed := listed || array(select t.id from public.planner_tasks t where t.owner_id = r.id and t.completed_at is null and t.due_date = today
                                order by t.due_time nulls last, t.pos, t.id limit cap);
      return next jsonb_build_object(
        'kind', 'digest', 'profile_id', r.id, 'chat_id', r.tg_user_id, 'agency_id', r.agency_id, 'day', today,
        'claim', jsonb_build_object('entity_type', 'planner_digest', 'entity_id', r.id, 'milestone', 'morning', 'due_key', today::text),
        'overdue', (select coalesce(jsonb_agg(public.planner_tg_item(x.title, x.due_date, x.due_time) order by x.due_date, x.due_time nulls last, x.id), '[]')
                    from (select * from public.planner_tasks t where t.owner_id = r.id and t.completed_at is null and t.due_date < today
                          order by t.due_date, t.due_time nulls last, t.id limit cap) x),
        'overdue_n', (select count(*) from public.planner_tasks t where t.owner_id = r.id and t.completed_at is null and t.due_date < today),
        'today', (select coalesce(jsonb_agg(public.planner_tg_item(x.title, x.due_date, x.due_time) order by x.due_time nulls last, x.pos, x.id), '[]')
                  from (select * from public.planner_tasks t where t.owner_id = r.id and t.completed_at is null and t.due_date = today
                        order by t.due_time nulls last, t.pos, t.id limit cap) x),
        'today_n', (select count(*) from public.planner_tasks t where t.owner_id = r.id and t.completed_at is null and t.due_date = today),
        -- «Мой день» без того, что уже названо выше по сроку
        'myday', (select coalesce(jsonb_agg(public.planner_tg_item(x.title, x.due_date, x.due_time) order by x.my_day_pos nulls last, x.id), '[]')
                  from (select * from public.planner_tasks t where t.owner_id = r.id and t.completed_at is null and t.my_day = today
                          and (t.due_date is null or t.due_date > today)
                        order by t.my_day_pos nulls last, t.id limit cap) x),
        'myday_n', (select count(*) from public.planner_tasks t where t.owner_id = r.id and t.completed_at is null and t.my_day = today
                      and (t.due_date is null or t.due_date > today)));
    end loop;
  end if;

  /* ——— скоро срок: со временем, до срока не больше 2 часов (сегодня или сразу после полуночи) ——— */
  for r in
    select t.id, t.owner_id, t.title, t.due_date, left(t.due_time, 5) as tm, p.tg_user_id as chat, p.agency_id as ag
    from public.planner_tasks t join public.profiles p on p.id = t.owner_id
    where t.completed_at is null and t.due_date between today and today + 1
      and t.due_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]'
      and (t.due_date + left(t.due_time, 5)::time) > loc
      and (t.due_date + left(t.due_time, 5)::time) <= loc + interval '2 hours'
      and p.tg_user_id is not null and public.planner_tg_ok(p.id)
      and not (t.id = any(listed))
      and not exists (select 1 from public.deadline_reminders d
                      where d.entity_type = 'planner_task' and d.entity_id = t.id and d.milestone = 'soon'
                        and d.due_key = t.due_date::text || 'T' || left(t.due_time, 5))
    order by t.owner_id, t.due_date, t.due_time, t.id
  loop
    exit when sent >= lim;
    insert into public.deadline_reminders (entity_type, entity_id, milestone, due_key)
    values ('planner_task', r.id, 'soon', r.due_date::text || 'T' || r.tm) on conflict do nothing;
    get diagnostics n = row_count;
    if n = 0 then continue; end if;
    sent := sent + 1;
    return next jsonb_build_object(
      'kind', 'soon', 'profile_id', r.owner_id, 'chat_id', r.chat, 'agency_id', r.ag, 'day', today,
      'claim', jsonb_build_object('entity_type', 'planner_task', 'entity_id', r.id, 'milestone', 'soon', 'due_key', r.due_date::text || 'T' || r.tm),
      'task', public.planner_tg_item(r.title, r.due_date, r.tm) || jsonb_build_object('tomorrow', r.due_date > today));
  end loop;
end $$;
revoke all on function public.planner_tg_claim(timestamptz, int) from public, anon, authenticated;
grant execute on function public.planner_tg_claim(timestamptz, int) to service_role;

/* Состояние для кнопки в Планёрке: привязан ли Telegram, включена ли сводка и куда она уйдёт.
   «Куда» — только то, что меняется лишь при привязке через бота: когда привязан и последние
   цифры номера чата. Имя @… из профиля не показываем — его правит кто угодно с доступом к
   карточке, и им можно выдать чужой чат за свой. reason — почему не уходит при согласии:
   relinked (после включения Telegram перепривязали), shared (этот Telegram — ещё у кого-то),
   not_private (привязан не личный чат). */
create or replace function public.planner_tg_state() returns jsonb
language sql stable security definer set search_path to public, pg_temp as $$
  select case when auth.uid() is null or not public.planner_can_use() then null else (
    select jsonb_build_object(
      'linked', p.tg_user_id is not null,
      'on', public.planner_tg_ok(p.id),
      'linked_at', p.tg_linked_at,
      'tail', case when p.tg_user_id ~ '^-?[0-9]+$' then right(p.tg_user_id, 3) end,
      'reason', case
        when p.tg_user_id is null or o.owner_id is null or public.planner_tg_ok(p.id) then null
        when o.tg_user_id <> p.tg_user_id then 'relinked'
        when p.tg_user_id !~ '^[1-9][0-9]{0,15}$' then 'not_private'
        else 'shared' end)
    from public.profiles p left join public.planner_tg_optin o on o.owner_id = p.id
    where p.id = auth.uid()) end
$$;
revoke all on function public.planner_tg_state() from public, anon;
grant execute on function public.planner_tg_state() to authenticated;

/* Включить или выключить сводку себе. Включение запоминает текущий Telegram профиля. */
create or replace function public.planner_tg_set(p_on boolean) returns jsonb
language plpgsql security definer set search_path to public, pg_temp as $$
declare chat text;
begin
  if auth.uid() is null or not public.planner_can_use() then
    raise exception 'planner_no_access' using errcode = '42501';
  end if;
  if p_on is null then raise exception 'planner_bad_value' using errcode = '22023'; end if;
  if p_on then
    select tg_user_id into chat from public.profiles where id = auth.uid();
    if chat is null then raise exception 'planner_tg_not_linked' using errcode = '22023'; end if;
    insert into public.planner_tg_optin (owner_id, tg_user_id) values (auth.uid(), chat)
    on conflict (owner_id) do update set tg_user_id = excluded.tg_user_id, created_at = now();
  else
    delete from public.planner_tg_optin where owner_id = auth.uid();
  end if;
  return public.planner_tg_state();
end $$;
revoke all on function public.planner_tg_set(boolean) from public, anon;
grant execute on function public.planner_tg_set(boolean) to authenticated;

/* Раз в час, в :05 — тем же вызовом, что и напоминания бота (тот же заголовок
   с секретом), только к функции tg-planner. Секрет из задания не читаем и не
   печатаем: берём команду готового задания и меняем в ней только адрес.
   Сменили секрет у triada-tg-hourly — снимите triada-planner-tg
   (select cron.unschedule('triada-planner-tg')) и примените миграцию ещё раз.
   Нет pg_cron или исходного задания (временная база тестов) — пропускаем. */
do $$
declare cmd text;
begin
  if to_regclass('cron.job') is null then return; end if;
  if exists (select 1 from cron.job where jobname = 'triada-planner-tg') then return; end if;
  select command into cmd from cron.job where jobname = 'triada-tg-hourly';
  if cmd is null or position('/functions/v1/tg-cron' in cmd) = 0 then return; end if;
  perform cron.schedule('triada-planner-tg', '5 * * * *', replace(cmd, '/functions/v1/tg-cron', '/functions/v1/tg-planner'));
end $$;
