-- Файлы задач (хранилище task-files): читает тот, кто видит задачу с этим файлом, или тот, кто его загрузил;
-- вписать в задачу чужой файл можно, только если видишь задачу, где он уже лежит.
--
-- Раньше правило было одно — первая папка пути = агентство профиля: любой в агентстве, включая клиента кабинета,
-- мог получить ссылку на любой файл агентства, зная путь (или перебрав папку). С делами агентства «только для
-- участников» (выписки, акты, договоры) этого мало.
--   * чтение: путь в материалах задачи, которую человек видит по своим правилам доступа (project_tasks под RLS
--     спрашивающего: область проектов, «только участники»), или файл загрузил он сам (выбрал в окне, задача ещё не
--     сохранена); клиенту и уволенному — нет; суперадмину — да. Задачи по пути ищет task_file_task_ids (индекс GIN),
--     дальше — обычное правило доступа к задаче по её номеру.
--   * запись в задачу (project_tasks_files_guard): новый путь в материалах — свой файл или файл задачи, которую
--     человек и так видит; иначе «task_file_foreign». Без этого путь чужого файла, вписанный в своё дело, открыл бы
--     его — и в хранилище, и через копию на Диск, и через подписанную ссылку в Telegram.
--   * загрузка: только сотрудник агентства (не клиент, не уволенный), в папку своего агентства.
-- Служебные функции (tg-staff, Диск, бот) работают ключом службы — их это не касается.
-- Повторный запуск безопасен.

begin;
set local lock_timeout = '5s';
set local statement_timeout = '120s';

create index if not exists project_tasks_attachments_gin on public.project_tasks using gin (attachments jsonb_path_ops);

-- номера задач, в материалах которых лежит этот путь (без правил доступа — их применит запрос, который спрашивает)
create or replace function public.task_file_task_ids(p_path text) returns uuid[]
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(array_agg(t.id), '{}') from public.project_tasks t
   where t.attachments @> jsonb_build_array(jsonb_build_object('path', p_path)) $$;
revoke all on function public.task_file_task_ids(text) from public, anon;
grant execute on function public.task_file_task_ids(text) to authenticated;

-- видит ли вошедший задачу (кроме p_self), где уже лежит этот путь — по тем же правилам, что чтение задач
create or replace function public._task_file_seen(p_path text, p_self uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.project_tasks t join public.profiles me on me.id = auth.uid()
     where me.archived_at is null and me.role in ('agency_owner', 'member') and t.agency_id = me.agency_id
       and t.id is distinct from p_self
       and t.attachments @> jsonb_build_array(jsonb_build_object('path', p_path))
       and (me.role = 'agency_owner' or coalesce(me.is_director, false)
            or (t.project_id is null and (t.visibility = 'team' or t.created_by = me.id or t.assignee_id = me.id or t.review_by = me.id
                                          or coalesce(t.assignees @> to_jsonb(me.id::text), false)))
            or (t.project_id is not null and coalesce(public.can_see_project(t.project_id), false)))) $$;
revoke all on function public._task_file_seen(text, uuid) from public, anon, authenticated;

create or replace function public.project_tasks_files_guard() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); p text; found_ boolean; own text;
begin
  if uid is null or coalesce(current_setting('planner.recur_insert', true), '') = '1' then return new; end if;   -- служба, бот, следующий раз повтора
  if new.attachments is null or jsonb_typeof(new.attachments) <> 'array' then return new; end if;
  for p in select distinct a->>'path' from jsonb_array_elements(new.attachments) a
            where jsonb_typeof(a) = 'object' and coalesce(a->>'path', '') <> '' loop
    if tg_op = 'UPDATE' and coalesce(old.attachments, '[]'::jsonb) @> jsonb_build_array(jsonb_build_object('path', p)) then continue; end if;
    found_ := false; own := null;
    select true, o.owner_id into found_, own from storage.objects o where o.bucket_id = 'task-files' and o.name = p;
    if not coalesce(found_, false) then continue; end if;                    -- файла нет — открывать нечего
    if own = uid::text then continue; end if;                                 -- свой файл
    if public._task_file_seen(p, new.id) then continue; end if;               -- копия из задачи, которую и так видит
    raise exception 'task_file_foreign';
  end loop;
  return new;
end $$;
revoke all on function public.project_tasks_files_guard() from public, anon, authenticated;
drop trigger if exists project_tasks_files_guard on public.project_tasks;
create trigger project_tasks_files_guard before insert or update of attachments on public.project_tasks
  for each row execute function public.project_tasks_files_guard();

drop policy if exists taskfiles_select on storage.objects;
create policy taskfiles_select on storage.objects for select to authenticated using (
  bucket_id = 'task-files'
  and ((select public.is_super())
       or ((storage.foldername(name))[1] = (select p.agency_id::text from public.profiles p
                                            where p.id = (select auth.uid()) and p.role in ('agency_owner', 'member') and p.archived_at is null)
           and (owner_id = (select auth.uid())::text
                or exists (select 1 from public.project_tasks t where t.id = any (public.task_file_task_ids(objects.name)))))));

drop policy if exists taskfiles_insert on storage.objects;
create policy taskfiles_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'task-files'
  and (storage.foldername(name))[1] = (select p.agency_id::text from public.profiles p
                                       where p.id = (select auth.uid()) and p.role in ('agency_owner', 'member') and p.archived_at is null));

commit;
