-- «Написать сотруднику»: сообщение коллеге с любой карточки и переписка. Приходит в Telegram (tg-staff), ответ оттуда — tg-webhook.
-- Переписку видят двое: кто написал и кому. Владелец агентства и администратор платформы чужую не читают.
-- Кабинет вставляет только текст, вид, адресата и карточку; автора, агентство и доступ к карточке ставит и проверяет триггер.
-- Карточка закрыта адресату — ни названия, ни ссылки он не получит (place пуст, place_closed = true).
begin;
set local lock_timeout = '3s';
create table if not exists public.staff_messages (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  from_id uuid not null references public.profiles(id) on delete cascade,
  to_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null default 'msg' check (kind in ('msg', 'note', 'idea', 'insight', 'remind')),
  body text not null check (char_length(btrim(body)) between 1 and 2000 and char_length(body) <= 2200),
  place jsonb check (place is null or (jsonb_typeof(place) = 'object' and pg_column_size(place) < 4000)),
  place_closed boolean not null default false,
  reply_to uuid references public.staff_messages(id) on delete set null,
  via text not null default 'web' check (via in ('web', 'tg')),
  src text unique,                         -- чат и номер сообщения Telegram: повтор вебхука не делает второго ответа
  tg_state text not null default 'new' check (tg_state in ('new', 'sending', 'sent', 'no_tg', 'off', 'failed')),
  tg_tries int not null default 0,
  tg_msg_id bigint,                        -- номер сообщения в чате адресата: по нему узнаём, на что ответили
  tg_ask_id bigint[] not null default '{}',  -- номера подсказок «Напишите ответ»: «Ответить» жмут и дважды
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  read_at timestamptz,
  ack_at timestamptz,                      -- «Принял»
  check (from_id <> to_id)
);
create index if not exists staff_messages_to on public.staff_messages (to_id, created_at desc);
create index if not exists staff_messages_from on public.staff_messages (from_id, created_at desc);
create index if not exists staff_messages_reply on public.staff_messages (reply_to) where reply_to is not null;
create index if not exists staff_messages_agency on public.staff_messages (agency_id);
create index if not exists staff_messages_wait on public.staff_messages (created_at) where tg_state = 'new';

alter table public.staff_messages enable row level security;
revoke all on public.staff_messages from public, anon, authenticated;
grant select on public.staff_messages to authenticated;
-- id даёт кабинет: ответ сервера потерялся — повтор не создаёт второго сообщения
grant insert (id, to_id, kind, body, place, reply_to) on public.staff_messages to authenticated;
grant select, insert, update, delete on public.staff_messages to service_role;
drop trigger if exists agency_frozen_guard on public.staff_messages;
create trigger agency_frozen_guard before insert or update or delete on public.staff_messages for each statement execute function public.agency_frozen_guard();

-- коллега: живой сотрудник или владелец моего агентства
create or replace function public.dm_mate(p uuid) returns boolean language sql stable security definer set search_path to 'public', 'pg_temp' as $$
  select coalesce((select x.agency_id = public.my_agency() and x.archived_at is null and x.role::text in ('agency_owner', 'member')
                     from public.profiles x where x.id = p), false) $$;

-- карточка глазами того, кто спрашивает: права — политики RLS таблиц. Нет доступа или такой карточки — null.
-- Название и проект берём из базы; у контент-плана подпись листа или строки приходит из кабинета
create or replace function public.dm_place(p jsonb) returns jsonb language plpgsql stable security invoker set search_path to 'public', 'pg_temp' as $$
declare k text := p->>'k'; v uuid; pr uuid; r jsonb; n text := nullif(left(btrim(coalesce(p->>'n', '')), 80), ''); sh text := p->>'sh';
begin
  if p is null or jsonb_typeof(p) <> 'object' then return null; end if;
  if coalesce(p->>'id', '') ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then v := (p->>'id')::uuid; end if;
  if coalesce(p->>'p', '') ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then pr := (p->>'p')::uuid; end if;
  if k = 'task' then
    select jsonb_build_object('id', t.id, 'p', t.project_id, 't', t.title, 's', coalesce(x.name, 'Дело агентства')) into r
      from public.project_tasks t left join public.projects x on x.id = t.project_id where t.id = v;
  elsif k = 'stage' then
    select jsonb_build_object('id', s.id, 'p', s.project_id, 't', s.name, 's', x.name) into r from public.project_stages s left join public.projects x on x.id = s.project_id where s.id = v;
  elsif k = 'report' then
    select jsonb_build_object('id', o.id, 'p', o.project_id, 't', coalesce(nullif(o.title, ''), 'Отчёт'), 's', x.name) into r from public.reports o left join public.projects x on x.id = o.project_id where o.id = v;
  elsif k = 'booking' then
    select jsonb_build_object('id', b.id, 't', b.title, 's', to_char(b.starts_at at time zone 'Asia/Tashkent', 'DD.MM' || case when b.all_day then '' else ', HH24:MI' end)) into r from public.bookings b where b.id = v;
  elsif k = 'tool' then
    select jsonb_build_object('id', o.id, 't', o.name, 's', 'Инструменты') into r from public.tools o where o.id = v;
  elsif k = 'kb' then
    select jsonb_build_object('id', m.id, 't', m.title, 's', 'База знаний') into r from public.kb_materials m where m.id = v;
  elsif k = 'doc' then
    select jsonb_build_object('id', d.id, 'p', d.project_id, 't', d.title, 's', x.name) into r from public.project_documents d left join public.projects x on x.id = d.project_id where d.id = v;
  elsif k = 'pdf' then
    select jsonb_build_object('id', d.id, 'p', d.project_id, 't', d.title, 's', x.name) into r from public.project_presentations d left join public.projects x on x.id = d.project_id where d.id = v;
  elsif k in ('project', 'sheet', 'brief', 'board') then
    -- проект из-за финансов виден шире, чем его разделы: план, бриф и доска — только с правом на проекты
    select jsonb_build_object('id', x.id, 'p', x.id, 't', case k when 'project' then x.name when 'sheet' then coalesce(n, 'Контент-план') when 'brief' then 'Бриф' else 'Доска' end,
                              's', case when k = 'project' then null else x.name end) into r
      from public.projects x where x.id = coalesce(pr, v) and (k = 'project' or public.can_view('projects'));
    if r is not null and k = 'sheet' and coalesce(sh, '') ~ '^[A-Za-z0-9-]{1,80}$' then r := r || jsonb_build_object('sh', sh); end if;
  end if;
  if r is null then return null; end if;
  return jsonb_strip_nulls(r || jsonb_build_object('k', k, 't', left(coalesce(r->>'t', ''), 200)));
end $$;

-- видит ли коллега эту карточку: тот же вопрос от его имени. Спрашивать можно только про своих и про то, что видишь сам
create or replace function public.dm_sees(p_user uuid, p_place jsonb) returns boolean language plpgsql volatile security invoker set search_path to 'public', 'pg_temp' as $$
declare s text := current_setting('request.jwt.claim.sub', true); c text := current_setting('request.jwt.claims', true); ok boolean := false;
begin
  if not coalesce(public.planner_staff(), false) or not public.dm_mate(p_user) or public.dm_place(p_place) is null then return false; end if;
  begin
    perform set_config('request.jwt.claim.sub', p_user::text, true);
    perform set_config('request.jwt.claims', jsonb_build_object('sub', p_user::text, 'role', 'authenticated')::text, true);
    ok := public.dm_place(p_place) is not null;
  exception when others then ok := false;                                   -- откат вернул и «я» запроса
  end;
  perform set_config('request.jwt.claim.sub', coalesce(s, ''), true);
  perform set_config('request.jwt.claims', coalesce(c, ''), true);
  return ok;
end $$;
-- кому из выбранных карточка закрыта — кабинет предупреждает до отправки
create or replace function public.dm_closed(p_place jsonb, p_ids uuid[]) returns uuid[] language plpgsql volatile security invoker set search_path to 'public', 'pg_temp' as $$
declare u uuid; o uuid[] := '{}';
begin
  foreach u in array coalesce(p_ids[1:20], '{}') loop if not public.dm_sees(u, p_place) then o := o || u; end if; end loop;
  return o;
end $$;

grant execute on function public.agency_frozen_ag(uuid) to service_role;     -- заморожен кабинет — ответить нельзя и из Telegram
create or replace function public.staff_messages_guard() returns trigger language plpgsql security invoker set search_path to 'public', 'pg_temp' as $$
declare me uuid := auth.uid();
begin
  new.body := btrim(new.body);
  if me is null then                                                        -- ответ из Telegram пишет служба, она уже знает, кто это
    if public.agency_frozen_ag(new.agency_id) then raise exception 'agency_frozen' using errcode = '42501'; end if;
    return new;
  end if;
  if not coalesce(public.planner_staff(), false) then raise exception 'dm_no_access' using errcode = '42501'; end if;
  if not public.dm_mate(new.to_id) then raise exception 'dm_not_mate' using errcode = '42501'; end if;
  if (select count(*) from public.staff_messages m where m.from_id = me and m.created_at > now() - interval '10 minutes') >= 60 then raise exception 'dm_too_many' using errcode = '54000'; end if;
  new.from_id := me; new.agency_id := public.my_agency(); new.via := 'web'; new.src := null; new.tg_state := 'new'; new.tg_tries := 0; new.tg_msg_id := null; new.tg_ask_id := '{}';
  new.created_at := clock_timestamp(); new.sent_at := null; new.read_at := null; new.ack_at := null; new.place_closed := false;
  if new.reply_to is not null and not exists (select 1 from public.staff_messages m where m.id = new.reply_to and me in (m.from_id, m.to_id) and new.to_id in (m.from_id, m.to_id)) then new.reply_to := null; end if;
  if new.place is not null then
    new.place := public.dm_place(new.place);
    if new.place is not null and not public.dm_sees(new.to_id, new.place) then new.place := null; new.place_closed := true; end if;
  end if;
  return new;
end $$;
drop trigger if exists staff_messages_guard on public.staff_messages;
create trigger staff_messages_guard before insert on public.staff_messages for each row execute function public.staff_messages_guard();

drop policy if exists staff_messages_read on public.staff_messages;
create policy staff_messages_read on public.staff_messages for select to authenticated
  using ((from_id = (select auth.uid()) or to_id = (select auth.uid())) and agency_id = (select public.my_agency()) and (select public.planner_staff()));
drop policy if exists staff_messages_write on public.staff_messages;
create policy staff_messages_write on public.staff_messages for insert to authenticated
  with check (from_id = (select auth.uid()) and agency_id = (select public.my_agency()) and (select public.planner_staff()));

-- прочитал переписку / «Принял» — только адресат
create or replace function public.dm_read(p_peer uuid) returns int language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare n int; begin
  if auth.uid() is null then return 0; end if;
  update public.staff_messages set read_at = now() where to_id = auth.uid() and from_id = p_peer and agency_id = public.my_agency() and read_at is null; get diagnostics n = row_count; return n; end $$;
create or replace function public.dm_ack(p_id uuid) returns boolean language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
begin
  if auth.uid() is null then return false; end if;
  update public.staff_messages set ack_at = now(), read_at = coalesce(read_at, now()) where id = p_id and to_id = auth.uid() and agency_id = public.my_agency() and ack_at is null; return found; end $$;

-- с кем можно переписываться: коллеги, как в «Команде»; владельцев видит тот, кому они и так открыты, и тот, кому владелец уже написал
create or replace function public.dm_people() returns table (id uuid, full_name text, avatar_url text, color text, role_title text, owner boolean, tg boolean)
language sql stable security definer set search_path to 'public', 'pg_temp' as $$
  select x.id, x.full_name, x.avatar_url, x.color, x.role_title, x.role::text = 'agency_owner', x.tg_user_id is not null
    from public.profiles x
   where public.planner_staff() and x.agency_id = public.my_agency() and x.archived_at is null and x.id <> auth.uid()
     and (x.role::text = 'member' or (x.role::text = 'agency_owner' and (public.can_see_owners() or exists (select 1 from public.staff_messages m where m.from_id = x.id and m.to_id = auth.uid()))))
   order by x.full_name $$;

do $$ declare f text; begin
  foreach f in array array['dm_mate(uuid)', 'dm_place(jsonb)', 'dm_sees(uuid, jsonb)', 'dm_closed(jsonb, uuid[])', 'dm_read(uuid)', 'dm_ack(uuid)', 'dm_people()'] loop
    execute 'revoke all on function public.' || f || ' from public, anon'; execute 'grant execute on function public.' || f || ' to authenticated, service_role';
  end loop;
  revoke all on function public.staff_messages_guard() from public, anon, authenticated;
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'staff_messages') then
    alter publication supabase_realtime add table public.staff_messages;
  end if;
end $$;
commit;

-- ─── Откат ───
-- drop table if exists public.staff_messages cascade;
-- drop function if exists public.staff_messages_guard(), public.dm_people(), public.dm_ack(uuid), public.dm_read(uuid), public.dm_closed(jsonb, uuid[]), public.dm_sees(uuid, jsonb), public.dm_place(jsonb), public.dm_mate(uuid);
