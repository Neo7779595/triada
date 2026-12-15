-- Ответственные и проверяющий задачи — только действующие сотрудники агентства;
-- группу проекта в Telegram привязывает только служба (ниже).
--
-- project_tasks_assignee_guard проверял одно агентство, а оно есть и у профиля
-- клиента (provision-client пишет ему agency_id), и у уволенного. Через окно
-- задачи (теперь и в Планёрке) или прямым запросом клиента можно было сделать
-- ответственным или проверяющим задачи, которую ему не открывали: ему шли
-- уведомления, сводка по ответственным и приглашения Google Календаря, а
-- проверяющему review_decide давал решать.
--
-- Теперь новый ответственный (assignee_id, новые в assignees) и новый
-- проверяющий (review_by) — владелец или сотрудник агентства задачи, не в архиве.
-- Тех, кто уже стоит, не перепроверяем: давний ответственный не мешает сохранить.
-- Один триггер — для всех путей: update_project_task, create_project_task,
-- прямой запрос. Ошибки: assignee_wrong_agency / review_by_wrong_agency — кабинет
-- называет их «только действующего сотрудника» (тексты — в этом же PR: сначала
-- кабинет в продакшене, потом миграция). Дела агентства и так проверяет project_tasks_agency_guard.
-- Повторный запуск безопасен.

begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

create or replace function public.project_tasks_assignee_guard() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare v_agency uuid;
begin
  if new.assignees is not null and jsonb_typeof(new.assignees) <> 'array' then
    raise exception 'assignees_not_array';
  end if;
  v_agency := coalesce((select p.agency_id from public.projects p where p.id = new.project_id), new.agency_id);
  if (new.assignee_id is not null
        and (tg_op = 'INSERT' or new.assignee_id is distinct from old.assignee_id)
        and not exists (select 1 from public.profiles pr where pr.id = new.assignee_id and pr.agency_id = v_agency
                          and pr.role in ('agency_owner', 'member') and pr.archived_at is null))
     or exists (
        select 1 from jsonb_array_elements_text(coalesce(new.assignees, '[]'::jsonb)) a
        where (tg_op = 'INSERT' or not coalesce(old.assignees @> to_jsonb(a), false))
          and not exists (select 1 from public.profiles pr where pr.id::text = a and pr.agency_id = v_agency
                            and pr.role in ('agency_owner', 'member') and pr.archived_at is null)) then
    raise exception 'assignee_wrong_agency';
  end if;
  if new.review_by is not null and (tg_op = 'INSERT' or new.review_by is distinct from old.review_by)
     and not exists (select 1 from public.profiles pr where pr.id = new.review_by and pr.agency_id = v_agency
                       and pr.role in ('agency_owner', 'member') and pr.archived_at is null) then
    raise exception 'review_by_wrong_agency';
  end if;
  return new;
end;
$$;
revoke all on function public.project_tasks_assignee_guard() from public, anon, authenticated;
drop trigger if exists project_tasks_assignee_guard on public.project_tasks;
create trigger project_tasks_assignee_guard
  before insert or update of assignee_id, assignees, review_by on public.project_tasks
  for each row execute function public.project_tasks_assignee_guard();

-- ─── Группа проекта в Telegram — привязывает только служба ───────────────
-- Бот платформы общий для агентств без своего бота, а tg_chat_id проекта
-- сотрудник с правом правки проектов мог вписать любой (триггер не пускал
-- только рабочие группы команды): так tg-send писал бы в чужую группу,
-- в том числе в группу клиента другого агентства. Привязку делает tg-webhook
-- (ключ службы) по коду из группы; кабинет только отвязывает (null).
-- Привязывать — только службе: роль запроса service_role (edge-функции с ключом
-- службы) или без роли запроса от postgres/supabase_admin (миграции, pg_cron).
-- Белым списком: любая другая роль, в том числе authenticated/anon и SECURITY
-- DEFINER-функции, вызванные пользователем (роль запроса внутри — его), — только обнулить.
create or replace function public.tg_guard_project_chat() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare g_title text;
begin
  if new.tg_chat_id is null then return new; end if;
  if tg_op = 'UPDATE' and new.tg_chat_id is not distinct from old.tg_chat_id then return new; end if;
  if not (coalesce(current_setting('role', true), '') = 'service_role'
          or (coalesce(nullif(current_setting('role', true), ''), 'none') = 'none' and session_user in ('postgres', 'supabase_admin'))) then
    raise exception 'project_chat_bind_service_only'
      using errcode = 'check_violation', hint = 'Группу привязывает бот: отправьте код проекта в группу';
  end if;
  if to_regclass('public.telegram_team_groups') is not null then
    execute 'select coalesce(nullif(title, ''''), ''рабочая группа'') from public.telegram_team_groups where chat_id = $1 limit 1'
      into g_title using new.tg_chat_id;
  end if;
  if g_title is not null then
    raise exception 'Чат уже отмечен как рабочая группа команды (%). Один чат — одна роль: заведите для проекта отдельную группу.', g_title
      using errcode = 'check_violation';
  end if;
  return new;
end $$;
revoke all on function public.tg_guard_project_chat() from public, anon, authenticated;
drop trigger if exists trg_tg_guard_project_chat on public.projects;
create trigger trg_tg_guard_project_chat before insert or update of tg_chat_id on public.projects
  for each row execute function public.tg_guard_project_chat();

commit;

-- ─── Откат (вручную, если понадобится) ───────────────────────────────────
-- Прежнее тело функции — в 20261214100000_planner_ops_core.sql (проверка только агентства),
-- триггер — «before insert or update of assignee_id, assignees».
-- tg_guard_project_chat — прежнее тело без ветки «роль запроса authenticated/anon».
