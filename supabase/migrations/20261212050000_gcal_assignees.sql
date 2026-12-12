-- Задачи проектов — в Google Календари ответственных.
--
-- Событие задачи в календаре проекта (Google агентства) приглашает её ответственных — гостями, по
-- подтверждённой «Рабочей почте Google»; Google сам кладёт событие в их календари. События кладёт и меняет
-- функция google-cal. Здесь — чтобы это было надёжно и в течение минуты:
--
--   * profiles.google_email_ok — почта подтверждена: пришла из Google (google-auth, кнопка «Взять из Google»)
--     или её вписал владелец агентства. Почту, вписанную самим сотрудником, директором или руководителем
--     с правом правки команды, Google-приглашениями не используем: иначе через календарь агентства можно
--     было бы слать письма на любой адрес или перехватить чужие приглашения. Флаг ставит только триггер
--     (_gcal_mail_trust), прямо его не поменять; перевод в другое агентство его снимает. Подтверждает только
--     явное действие доверенного: он поменял адрес или прямо передал google_email_ok = true; другая правка
--     профиля (бот, сохранение прав) чужой адрес не подтверждает. Уже вписанные до этой миграции адреса
--     считаем подтверждёнными.
--   * gcal_event_state — кого из сотрудников звали на событие, «заморожено» ли, когда писали. Закрытая
--     таблица: google_links читают все в агентстве, включая клиентов, — там остаётся только номер события.
--   * дневной лимит писем-приглашений агентства (gcal_mail_quota): сверх него события меняются молча.
--   * очередь gcal_sync_queue — по строке на проект, где что-то поменялось. Её пополняют триггеры:
--     задача (название, статус, срок, приоритет, ответственные, проект), этап (название, статус, срок,
--     материалы), проект (название, статус) и профиль (почта, её подтверждение, имя, роль, увольнение).
--     Триггеры вызываются, только когда поменялось видимое в календаре (условие WHEN).
--   * аренда gcal_sync_lease: один проект в один момент синхронизирует только один вызов функции —
--     очередь (gcal_take выдаёт проекты сразу под арендой), часовой проход и кнопка в кабинете не пересекаются.
--   * раз в минуту расписание зовёт google-cal?action=sync_queue — только если в очереди есть дело
--     (gcal_sync_due); ключ — секрет «fn:google-cal» в Vault, как у остальных вызовов функций из базы
--     (20261211040000_fn_secrets): задание читает его в момент вызова и шлёт заголовком x-fn-secret,
--     функция сверяет через fn_secret_ok. Тем же ключом теперь ходит и ежечасный google-cal-hourly
--     (раньше ключ стоял прямо в адресе задания). История старой команды с ключом в адресе стирается.
--
-- Запись человека триггеры не роняют: ошибки внутри глотаются (календарь не важнее задачи). Две правки
-- одного проекта в параллельных транзакциях коротко ждут друг друга на строке очереди.
-- Очередь, аренда и проверки — служебные: браузер и клиенты их не читают и не вызывают.
--
-- Порядок выкладки: сначала эта миграция, затем функция google-cal. В промежутке (минуты) прежняя функция
-- не понимает новые вызовы расписания и отвечает отказом — ничего не ломается, календари догонят сами.
-- Откат: supabase/rollback/20261212050000_gcal_assignees.down.sql.

/* ——— подтверждённая почта Google ——— */
do $$
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'google_email_ok') then
    alter table public.profiles add column google_email_ok boolean not null default false;
    update public.profiles set google_email_ok = true where nullif(btrim(google_email), '') is not null;   -- вписанные до появления подтверждения
  end if;
end $$;

create or replace function public._gcal_mail_trust()
returns trigger language plpgsql security definer set search_path to public, pg_temp as $$
declare
  jwt_role text := coalesce((nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role'),
                            nullif(current_setting('request.jwt.claim.role', true), ''), '');
  me uuid := auth.uid();
  trusted boolean;
begin
  new.google_email := nullif(lower(btrim(coalesce(new.google_email, ''))), '');
  /* доверяем: службе (google-auth, provision-member — service_role), прямому подключению к базе без запроса
     из API (миграции, консоль) и владельцу этого же агентства. Анонимный запрос и вошедший пользователь
     без номера — нет; директор и руководитель с правом правки команды — тоже нет (они могут вписать адрес,
     но подтвердить его должен сам сотрудник входом в Google или владелец). */
  trusted := jwt_role = 'service_role'
    or (jwt_role = '' and session_user in ('postgres', 'supabase_admin'))
    or (me is not null and exists (select 1 from public.profiles p where p.id = me and p.archived_at is null
                                     and p.agency_id = new.agency_id and p.role::text in ('agency_owner', 'superadmin')));
  trusted := coalesce(trusted, false) and new.google_email is not null;
  /* Подтверждение — только явным действием доверенного: он сам поменял адрес или прямо передал
     google_email_ok = true («Взять из Google»). Запрос, который у профиля меняет что-то другое (бот
     привязывает Telegram, владелец сохраняет права в карточке), чужой адрес подтвердить не может:
     колонку, которой нет в SET, триггер видит со старым значением. */
  if tg_op = 'INSERT' then
    new.google_email_ok := trusted;
  elsif new.agency_id is distinct from old.agency_id then
    new.google_email_ok := false;                                   -- другое агентство — подтверждать заново
  elsif new.google_email is distinct from nullif(lower(btrim(coalesce(old.google_email, ''))), '') then
    new.google_email_ok := trusted;
  else
    new.google_email_ok := new.google_email is not null
      and (coalesce(old.google_email_ok, false) or (trusted and new.google_email_ok is true));
  end if;
  return new;
end $$;
revoke all on function public._gcal_mail_trust() from public, anon, authenticated;
/* имя с «zz»: BEFORE-триггеры идут по алфавиту — этот последним, после trg_profile_self_guard, и видит итоговую строку */
drop trigger if exists trg_gcal_mail_trust on public.profiles;
drop trigger if exists trg_zz_gcal_mail_trust on public.profiles;
create trigger trg_zz_gcal_mail_trust before insert or update on public.profiles
  for each row execute function public._gcal_mail_trust();

/* имена проектов в meta календарей не храним: google_links читает всё агентство, включая клиентов */
update public.google_links set meta = meta - 'name' where kind = 'calendar' and meta ? 'name';

/* ——— состояние гостей событий (только для функции) ——— */
create table if not exists public.gcal_event_state (
  agency_id   uuid not null,
  entity_type text not null,
  entity_id   text not null,
  gids        jsonb not null default '[]'::jsonb,   -- номера профилей гостей
  gh          text,                                  -- отпечаток их адресов
  fz          boolean not null default false,        -- сделана или прошла: новых не звать, удалять молча
  sa          bigint not null default 0,             -- когда последний раз писали гостям (мс)
  updated_at  timestamptz not null default now(),
  primary key (agency_id, entity_type, entity_id)
);
alter table public.gcal_event_state enable row level security;
revoke all on public.gcal_event_state from public, anon, authenticated;
grant select, insert, update, delete on public.gcal_event_state to service_role;

/* ——— очередь и аренда ——— */
create table if not exists public.gcal_sync_queue (
  project_id uuid primary key references public.projects(id) on delete cascade,
  agency_id  uuid not null,
  queued_at  timestamptz not null default clock_timestamp(),   -- функция удаляет ровно ту отметку, что взяла: новее — останется
  next_at    timestamptz not null default now(),
  attempts   integer not null default 0,
  last_error text
);
create index if not exists gcal_sync_queue_due on public.gcal_sync_queue (next_at) where attempts < 8;
alter table public.gcal_sync_queue enable row level security;
revoke all on public.gcal_sync_queue from public, anon, authenticated;
grant select, insert, update, delete on public.gcal_sync_queue to service_role;

create table if not exists public.gcal_sync_lease (
  project_id uuid primary key,
  until      timestamptz not null
);
alter table public.gcal_sync_lease enable row level security;
revoke all on public.gcal_sync_lease from public, anon, authenticated, service_role;

/* взять проект в работу на p_secs секунд; занят другим вызовом — false */
create or replace function public.gcal_lease(p_project uuid, p_secs int default 180)
returns boolean language plpgsql security definer set search_path to public, pg_temp as $$
declare n int;
begin
  if p_project is null then return false; end if;
  insert into public.gcal_sync_lease (project_id, until)
  values (p_project, clock_timestamp() + make_interval(secs => least(greatest(coalesce(p_secs, 180), 10), 900)))
  on conflict (project_id) do update set until = excluded.until where public.gcal_sync_lease.until <= clock_timestamp();
  get diagnostics n = row_count;
  return n = 1;
end $$;
create or replace function public.gcal_release(p_project uuid)
returns void language sql security definer set search_path to public, pg_temp as $$
  delete from public.gcal_sync_lease where project_id = p_project
$$;
/* выдать до p_limit проектов из очереди, которым пора, — сразу под арендой (параллельный вызов их не получит) */
create or replace function public.gcal_take(p_limit int default 25, p_secs int default 180)
returns table (project_id uuid, agency_id uuid, queued_at timestamptz, attempts int)
language plpgsql security definer set search_path to public, pg_temp as $$
declare r record;
begin
  for r in
    select q.project_id as pid, q.agency_id as ag, q.queued_at as qa, q.attempts as att from public.gcal_sync_queue q
    where q.next_at <= now() and q.attempts < 8
      and not exists (select 1 from public.gcal_sync_lease l where l.project_id = q.project_id and l.until > clock_timestamp())
    order by q.next_at
    limit least(greatest(coalesce(p_limit, 25), 1), 100)
    for update of q skip locked
  loop
    if public.gcal_lease(r.pid, p_secs) then
      project_id := r.pid; agency_id := r.ag; queued_at := r.qa; attempts := r.att;
      return next;
    end if;
  end loop;
end $$;
revoke all on function public.gcal_lease(uuid, int) from public, anon, authenticated;
revoke all on function public.gcal_release(uuid) from public, anon, authenticated;
revoke all on function public.gcal_take(int, int) from public, anon, authenticated;
grant execute on function public.gcal_lease(uuid, int) to service_role;
grant execute on function public.gcal_release(uuid) to service_role;
grant execute on function public.gcal_take(int, int) to service_role;

/* Секрет вызова google-cal из расписания — один раз, случайный (значение нигде не печатается) */
do $$
begin
  if not exists (select 1 from vault.decrypted_secrets where name = 'fn:google-cal') then
    perform vault.create_secret(encode(sha256(convert_to(gen_random_uuid()::text || clock_timestamp()::text || random()::text, 'UTF8')), 'hex'),
                                'fn:google-cal', 'заголовок x-fn-secret: расписание → google-cal (sync_queue, sync_all)');
  end if;
end $$;

/* Проект — в очередь, если у его агентства подключён Google. Повтор только освежает отметку
   и снимает накопленные неудачи: человек что-то поменял — пробуем сразу. */
create or replace function public.gcal_enqueue(p_project uuid)
returns void language plpgsql security definer set search_path to public, pg_temp as $$
declare ag uuid;
begin
  if p_project is null then return; end if;
  select p.agency_id into ag from public.projects p where p.id = p_project;
  if ag is null or not exists (select 1 from public.google_accounts g where g.agency_id = ag and g.status = 'active') then return; end if;
  insert into public.gcal_sync_queue (project_id, agency_id, queued_at, next_at, attempts, last_error)
  values (p_project, ag, clock_timestamp(), now(), 0, null)
  on conflict (project_id) do update set queued_at = clock_timestamp(), next_at = now(), attempts = 0, last_error = null, agency_id = excluded.agency_id;
exception when others then
  null;   -- календарь не должен мешать записи
end $$;
revoke all on function public.gcal_enqueue(uuid) from public, anon, authenticated;

/* ——— дневной лимит писем агентства ———
   Каждое приглашение, изменение состава гостей или отмена — письма людям с адреса Google агентства.
   Ошибка в данных или массовая правка не должны превратиться в рассылку: за сутки (по UTC) не больше
   gcal_mail_cap() писем на агентство; сверх — функция меняет события молча (sendUpdates=none). */
create table if not exists public.gcal_mail_count (
  agency_id uuid not null,
  day       date not null,
  n         integer not null default 0,
  primary key (agency_id, day)
);
alter table public.gcal_mail_count enable row level security;
revoke all on public.gcal_mail_count from public, anon, authenticated, service_role;

create or replace function public.gcal_mail_cap() returns integer language sql immutable as $$ select 500 $$;

/* занять p_n писем из лимита агентства на сегодня: хватает — true (и учтено), нет — false (не учтено) */
create or replace function public.gcal_mail_quota(p_agency uuid, p_n int)
returns boolean language plpgsql security definer set search_path to public, pg_temp as $$
declare k int;
begin
  if p_agency is null or coalesce(p_n, 0) <= 0 or p_n > public.gcal_mail_cap() then return false; end if;
  insert into public.gcal_mail_count as c (agency_id, day, n)
  values (p_agency, (now() at time zone 'utc')::date, p_n)
  on conflict (agency_id, day) do update set n = c.n + excluded.n
    where c.n + excluded.n <= public.gcal_mail_cap()
  returning 1 into k;
  if k is null then return false; end if;
  delete from public.gcal_mail_count where day < (now() at time zone 'utc')::date - 7;
  return true;
end $$;
revoke all on function public.gcal_mail_quota(uuid, int) from public, anon, authenticated;
grant execute on function public.gcal_mail_quota(uuid, int) to service_role;

/* ——— триггеры: вызываются только когда поменялось видимое в календаре ——— */
create or replace function public._gcal_task_trg()
returns trigger language plpgsql security definer set search_path to public, pg_temp as $$
begin
  if tg_op in ('INSERT', 'UPDATE') then perform public.gcal_enqueue(new.project_id); end if;
  if tg_op = 'DELETE' or (tg_op = 'UPDATE' and old.project_id is distinct from new.project_id) then perform public.gcal_enqueue(old.project_id); end if;
  return null;
end $$;
revoke all on function public._gcal_task_trg() from public, anon, authenticated;
drop trigger if exists trg_gcal_task on public.project_tasks;
drop trigger if exists trg_gcal_task_ins on public.project_tasks;
drop trigger if exists trg_gcal_task_upd on public.project_tasks;
drop trigger if exists trg_gcal_task_del on public.project_tasks;
create trigger trg_gcal_task_ins after insert on public.project_tasks
  for each row when (new.due_date is not null) execute function public._gcal_task_trg();
create trigger trg_gcal_task_upd after update on public.project_tasks
  for each row when ((old.due_date is not null or new.due_date is not null)
    and (old.title, old.status, old.due_date, old.due_time, old.priority, old.assignee_id, old.assignees::text, old.project_id)
        is distinct from (new.title, new.status, new.due_date, new.due_time, new.priority, new.assignee_id, new.assignees::text, new.project_id))
  execute function public._gcal_task_trg();
create trigger trg_gcal_task_del after delete on public.project_tasks
  for each row when (old.due_date is not null) execute function public._gcal_task_trg();

create or replace function public._gcal_stage_trg()
returns trigger language plpgsql security definer set search_path to public, pg_temp as $$
begin
  if tg_op in ('INSERT', 'UPDATE') then perform public.gcal_enqueue(new.project_id); end if;
  if tg_op = 'DELETE' or (tg_op = 'UPDATE' and old.project_id is distinct from new.project_id) then perform public.gcal_enqueue(old.project_id); end if;
  return null;
end $$;
revoke all on function public._gcal_stage_trg() from public, anon, authenticated;
drop trigger if exists trg_gcal_stage on public.project_stages;
drop trigger if exists trg_gcal_stage_ins on public.project_stages;
drop trigger if exists trg_gcal_stage_upd on public.project_stages;
drop trigger if exists trg_gcal_stage_del on public.project_stages;
create trigger trg_gcal_stage_ins after insert on public.project_stages
  for each row when (new.due_date is not null) execute function public._gcal_stage_trg();
create trigger trg_gcal_stage_upd after update on public.project_stages
  for each row when ((old.due_date is not null or new.due_date is not null)
    and (old.name, old.status, old.due_date, old.due_time, old.link, old.project_id)
        is distinct from (new.name, new.status, new.due_date, new.due_time, new.link, new.project_id))
  execute function public._gcal_stage_trg();
create trigger trg_gcal_stage_del after delete on public.project_stages
  for each row when (old.due_date is not null) execute function public._gcal_stage_trg();

create or replace function public._gcal_project_trg()
returns trigger language plpgsql security definer set search_path to public, pg_temp as $$
begin
  perform public.gcal_enqueue(new.id);
  return null;
end $$;
revoke all on function public._gcal_project_trg() from public, anon, authenticated;
drop trigger if exists trg_gcal_project on public.projects;
create trigger trg_gcal_project after update on public.projects
  for each row when ((old.name, old.status) is distinct from (new.name, new.status)) execute function public._gcal_project_trg();

/* профиль: поменялось то, что решает, приглашать ли человека и как его назвать, — события его задач со сроком
   в проектах его агентства (не больше 200 проектов); у агентства без Google — сразу выходим */
create or replace function public._gcal_profile_trg()
returns trigger language plpgsql security definer set search_path to public, pg_temp as $$
declare pid uuid; ag uuid;
begin
  begin
    for ag in select distinct x from unnest(array[old.agency_id, new.agency_id]) x where x is not null loop
      continue when not exists (select 1 from public.google_accounts g where g.agency_id = ag and g.status = 'active');
      for pid in
        select distinct t.project_id from public.project_tasks t join public.projects p on p.id = t.project_id and p.agency_id = ag
        where t.due_date is not null
          and (t.assignee_id = new.id or (jsonb_typeof(t.assignees) = 'array' and t.assignees ? new.id::text))
        limit 200
      loop
        perform public.gcal_enqueue(pid);
      end loop;
    end loop;
  exception when others then null;
  end;
  return null;
end $$;
revoke all on function public._gcal_profile_trg() from public, anon, authenticated;
drop trigger if exists trg_gcal_profile on public.profiles;
create trigger trg_gcal_profile after update on public.profiles
  for each row when ((old.google_email, old.google_email_ok, old.full_name, old.archived_at, old.role::text, old.agency_id)
                     is distinct from (new.google_email, new.google_email_ok, new.full_name, new.archived_at, new.role::text, new.agency_id))
  execute function public._gcal_profile_trg();

/* Есть ли работа для расписания: зовём функцию раз в минуту только тогда, когда это правда */
create or replace function public.gcal_sync_due()
returns boolean language sql stable security definer set search_path to public, pg_temp as $$
  select exists (select 1 from public.gcal_sync_queue q
                 where q.next_at <= now() and q.attempts < 8
                   and exists (select 1 from public.google_accounts g where g.agency_id = q.agency_id and g.status = 'active'))
$$;
revoke all on function public.gcal_sync_due() from public, anon, authenticated;

/* Расписание. Адрес функций берём из готового задания google-cal-hourly; ключ задание берёт из Vault
   в момент вызова (в тексте задания его нет). Нет pg_cron (временная база тестов) — пропускаем;
   нет задания или адрес не разобрать — предупреждаем: тогда очередь сама не пойдёт. */
do $$
declare cmd text; base text; jid bigint;
begin
  if to_regclass('cron.job') is null then return; end if;
  select jobid, command into jid, cmd from cron.job where jobname = 'google-cal-hourly';
  base := substring(coalesce(cmd, '') from '(https://[A-Za-z0-9.-]+/functions/v1/)google-cal');
  if base is null then
    raise warning 'gcal: не найдено задание google-cal-hourly с адресом функции — расписание очереди не заведено';
    return;
  end if;
  if not exists (select 1 from cron.job where jobname = 'gcal-sync-queue') then
    perform cron.schedule('gcal-sync-queue', '* * * * *', format(
      $c$select net.http_post(url := %L, headers := jsonb_build_object('Content-Type', 'application/json', 'x-fn-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'fn:google-cal')), body := '{}'::jsonb, timeout_milliseconds := 120000) where public.gcal_sync_due()$c$,
      base || 'google-cal?action=sync_queue'));
  end if;
  if position('x-fn-secret' in cmd) = 0 then
    perform cron.alter_job(jid, command := format(
      $c$select net.http_post(url := %L, headers := jsonb_build_object('Content-Type', 'application/json', 'x-fn-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'fn:google-cal')), body := '{}'::jsonb, timeout_milliseconds := 120000)$c$,
      base || 'google-cal?action=sync_all'));
  end if;
  /* прежняя команда держала ключ прямо в адресе — стираем её следы из истории запусков */
  if to_regclass('cron.job_run_details') is not null then
    delete from cron.job_run_details where command like '%google-cal%key=%';
  end if;
end $$;
