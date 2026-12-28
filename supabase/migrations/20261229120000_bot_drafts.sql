-- Бот создаёт задачи и записи в расписание: черновик (человек проверил и нажал «Создать») и создание от его имени.
-- Права не дублируем: запись идёт под ролью authenticated и с auth.uid() этого человека — те же правила, триггеры и
-- create_project_task, что у кабинета. Двойное нажатие и повтор сообщения Telegram второй записи не делают.
begin;
set local lock_timeout = '3s';
create table if not exists public.bot_drafts (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  tg_user_id text not null,
  src text not null,                       -- чат и номер сообщения: повтор того же сообщения находит тот же черновик
  kind text not null check (kind in ('task', 'booking')),
  data jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 200000),
  rev int not null default 0,              -- правки из двух сообщений сразу не затирают друг друга
  state text not null default 'open' check (state in ('open', 'done', 'cancel')),
  msg_id bigint,
  result_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (profile_id, src)
);
create unique index if not exists bot_drafts_one_open on public.bot_drafts (profile_id) where state = 'open';
alter table public.bot_drafts enable row level security;
revoke all on public.bot_drafts from public, anon, authenticated;
grant select, insert, update, delete on public.bot_drafts to service_role;
-- общее правило: у замороженного агентства ничего не меняется (20261222130000_agency_frozen_lock)
drop trigger if exists agency_frozen_guard on public.bot_drafts;
create trigger agency_frozen_guard before insert or update or delete on public.bot_drafts for each statement execute function public.agency_frozen_guard();

create or replace function public.bot_draft_commit(p_draft uuid, p_tg_user text) returns jsonb
language plpgsql security invoker set search_path to 'public', 'pg_temp' as $$
declare
  d record; me record; p jsonb; v_id uuid; v_who jsonb; v_files jsonb; v_err text;
  was_db text := current_user;
  was text := current_setting('request.jwt.claim.sub', true);
  was_role text := current_setting('request.jwt.claim.role', true);
  was_claims text := current_setting('request.jwt.claims', true);
begin
  select * into d from public.bot_drafts where id = p_draft for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'gone'); end if;
  if d.tg_user_id is distinct from p_tg_user then return jsonb_build_object('ok', false, 'reason', 'no_actor'); end if;
  if d.state = 'done' then return jsonb_build_object('ok', true, 'again', true, 'id', d.result_id, 'kind', d.kind); end if;
  if d.state <> 'open' then return jsonb_build_object('ok', false, 'reason', 'closed'); end if;
  select id, agency_id into me from public.profiles
   where id = d.profile_id and tg_user_id = p_tg_user and archived_at is null and role::text in ('agency_owner', 'member') and agency_id is not null;
  if not found then return jsonb_build_object('ok', false, 'reason', 'no_actor'); end if;
  p := d.data->'row'; v_files := coalesce(d.data->'files', '[]'::jsonb);
  if jsonb_typeof(p) is distinct from 'object' or btrim(coalesce(p->>'title', '')) = '' then return jsonb_build_object('ok', false, 'reason', 'no_title'); end if;
  v_who := case when jsonb_typeof(p->'assignees') = 'array' and jsonb_array_length(p->'assignees') > 0 then p->'assignees' else jsonb_build_array(me.id::text) end;
  begin
    perform set_config('request.jwt.claim.sub', me.id::text, true);
    perform set_config('request.jwt.claim.role', 'authenticated', true);
    perform set_config('request.jwt.claims', jsonb_build_object('sub', me.id::text, 'role', 'authenticated')::text, true);
    perform set_config('role', 'authenticated', true);
    if d.kind = 'task' and nullif(p->>'project_id', '') is not null then
      select t.id into v_id from public.create_project_task(p || jsonb_build_object('assignees', v_who, 'assignee_id', v_who->>0, 'status', 'wait')) t;
      if nullif(p->>'review_by', '') is not null then
        perform public.update_project_task(v_id, jsonb_build_object('review_by', p->>'review_by', 'review_kind', 'pm'));
      end if;
    elsif d.kind = 'task' then
      insert into public.project_tasks (agency_id, title, description, assignee_id, assignees, due_date, due_time, priority, subtasks, attachments, review_by, review_kind, visibility, status)
      values (me.agency_id, btrim(p->>'title'), nullif(p->>'description', ''), (v_who->>0)::uuid, v_who, nullif(p->>'due_date', '')::date, nullif(p->>'due_time', ''),
              nullif(p->>'priority', ''), coalesce(p->'subtasks', '[]'::jsonb), coalesce(p->'attachments', '[]'::jsonb), nullif(p->>'review_by', '')::uuid,
              case when nullif(p->>'review_by', '') is null then null else 'pm' end, 'participants', 'wait')
      returning id into v_id;
    else
      if nullif(p->>'project_id', '') is not null and not exists (select 1 from public.projects x where x.id = (p->>'project_id')::uuid) then raise exception 'project_not_found'; end if;
      if (p->>'ends_at')::timestamptz <= (p->>'starts_at')::timestamptz then raise exception 'booking_time_wrong'; end if;
      insert into public.bookings (agency_id, project_id, title, kind, status, starts_at, ends_at, all_day, location, note, attachments, created_by)
      values (me.agency_id, nullif(p->>'project_id', '')::uuid, btrim(p->>'title'), coalesce(nullif(p->>'kind', ''), 'other'), 'hold', (p->>'starts_at')::timestamptz, (p->>'ends_at')::timestamptz,
              coalesce((p->>'all_day')::boolean, false), nullif(p->>'location', ''), nullif(p->>'description', ''), coalesce(p->'attachments', '[]'::jsonb), me.id)
      returning id into v_id;
      insert into public.booking_members (booking_id, member_id) select distinct v_id, a::uuid from jsonb_array_elements_text(v_who) a;
    end if;
    if v_id is null then raise exception 'not_created'; end if;
    perform set_config('role', was_db, true);
    perform set_config('request.jwt.claim.sub', '', true);
    perform set_config('request.jwt.claim.role', coalesce(was_role, ''), true);
    perform set_config('request.jwt.claims', '', true);
    -- участники брони — только сотрудники этого же агентства (в кабинете чужих просто нет в списке)
    if d.kind = 'booking' and exists (select 1 from jsonb_array_elements_text(v_who) a where not exists (
         select 1 from public.profiles x where x.id::text = a and x.agency_id = me.agency_id and x.archived_at is null and x.role::text in ('agency_owner', 'member'))) then
      raise exception 'assignee_wrong_agency';
    end if;
    -- файлы, присланные боту: в хранилище их положила служба, поэтому и прикрепляет служба; только из папки этого агентства
    if jsonb_array_length(v_files) > 0 then
      if exists (select 1 from jsonb_array_elements(v_files) f where coalesce(f->>'path', '') not like me.agency_id::text || '/bot/%') then raise exception 'file_foreign'; end if;
      if d.kind = 'task' then update public.project_tasks set attachments = attachments || v_files where id = v_id;
      else update public.bookings set attachments = attachments || v_files where id = v_id; end if;
    end if;
    update public.bot_drafts set state = 'done', result_id = v_id, updated_at = now() where id = d.id;
  exception when others then
    get stacked diagnostics v_err = message_text;      -- откат вернул и роль, и «я» запроса
    v_id := null;
  end;
  perform set_config('request.jwt.claim.sub', coalesce(was, ''), true);
  perform set_config('request.jwt.claim.role', coalesce(was_role, ''), true);
  perform set_config('request.jwt.claims', coalesce(was_claims, ''), true);
  if v_id is null then return jsonb_build_object('ok', false, 'reason', left(coalesce(v_err, 'error'), 200)); end if;
  return jsonb_build_object('ok', true, 'id', v_id, 'kind', d.kind);
end $$;
revoke all on function public.bot_draft_commit(uuid, text) from public, anon, authenticated;
grant execute on function public.bot_draft_commit(uuid, text) to service_role;
commit;

-- ─── Откат: supabase/rollback/20261229120000_bot_drafts.down.sql ───
