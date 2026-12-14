-- Планёрка — операционка, этап 3б: повтор у дел агентства (docs/design/planner-ops.md, раздел 9: «Повтор … то же для задач Планёрки»).
--
-- Правило повтора — то же, что у прежней Планёрки (planner_recur_ok / planner_recur_next, миграция 20261211010000):
-- каждый день, по будням, каждую неделю по дням, каждый месяц, каждый год, «каждые N», «до даты».
-- Дело агентства со сроком и повтором перешло в «Готово» — следующий раз появляется сам: то же название, описание,
-- подзадачи (не отмеченные), материалы, ответственные, направление, «кто видит», приоритет, сложность, время;
-- срок — следующий по правилу, колонка — первая колонка «Ожидания» (Inbox), автор — автор исходного дела.
-- Вернули дело из «Готово», а следующий раз ещё никто не трогал — он убирается; тронули — остаётся.
-- Повтор — только у дел агентства и только со сроком: у задач проектов своя жизнь в проекте.
-- Создание следующего раза не должно мешать «Готово»: если запись не прошла (автора уволили или он в другом агентстве,
-- он больше не вправе ставить дела этим людям, исполнителя нет), дело всё равно закрывается, следующий раз не создаётся.
-- Функция пишет мимо RLS (security definer), поэтому права автора проверяет сама и через project_tasks_agency_guard.
-- Повторный запуск безопасен.

begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

alter table public.project_tasks add column if not exists recur jsonb;
alter table public.project_tasks add column if not exists recur_next uuid;
alter table public.project_tasks add column if not exists recur_auto boolean not null default false;

do $$ begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.project_tasks'::regclass and conname = 'project_tasks_recur_ok') then
    alter table public.project_tasks add constraint project_tasks_recur_ok
      check (recur is null or (project_id is null and due_date is not null and public.planner_recur_ok(recur)));
  end if;
end $$;

create or replace function public.project_tasks_recur() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare tz text; today date; nxt date; col uuid; nid uuid; who text; prev text;
begin
  if tg_op = 'INSERT' then
    new.recur_next := null;
    new.recur_auto := coalesce(current_setting('planner.recur_insert', true), '') = '1';
    return new;
  end if;
  new.recur_next := old.recur_next;
  -- «следующий раз, созданный сам»: остаётся таким, пока его никто не правил
  new.recur_auto := old.recur_auto
    and (new.title, new.description, new.subtasks, new.attachments, new.due_date, new.due_time, new.priority, new.difficulty,
         new.direction_id, new.visibility, new.assignee_id, new.assignees, new.status, new.recur,
         new.time_spent, new.timer_started, new.board_column_id, new.review_by)
        is not distinct from
        (old.title, old.description, old.subtasks, old.attachments, old.due_date, old.due_time, old.priority, old.difficulty,
         old.direction_id, old.visibility, old.assignee_id, old.assignees, old.status, old.recur,
         old.time_spent, old.timer_started, old.board_column_id, old.review_by);
  if new.project_id is not null then new.recur := null; new.recur_next := null; return new; end if;   -- дело перенесли в проект: повтор остаётся делам агентства

  if old.status is distinct from 'done' and new.status = 'done' and new.recur is not null and new.due_date is not null
     and (new.recur_next is null or not exists (select 1 from public.project_tasks x where x.id = new.recur_next)) then
    tz := coalesce(new.recur->>'tz', 'Asia/Tashkent');
    begin today := (now() at time zone tz)::date;
    exception when others then today := (now() at time zone 'Asia/Tashkent')::date; end;
    nxt := public.planner_recur_next(new.recur, new.due_date, today);
    new.recur_next := null;
    col := case when nxt is null then null else public._planner_first_col(new.agency_id, 'wait') end;
    -- автор — действующий сотрудник того же агентства: уволенный или ушедший в другое агентство дела больше не ставит
    if col is not null and not exists (select 1 from public.profiles p where p.id = new.created_by and p.agency_id = new.agency_id
                                          and p.role in ('agency_owner', 'member') and p.archived_at is null) then
      col := null;
    end if;
    if col is not null then
      -- следующий раз пишется от имени автора дела: его правами база проверяет, кому он вправе ставить дела
      prev := current_setting('request.jwt.claim.sub', true);
      who := coalesce(new.created_by, auth.uid())::text;
      begin
        perform set_config('request.jwt.claim.sub', who, true);
        perform set_config('planner.recur_insert', '1', true);
        insert into public.project_tasks (agency_id, title, description, subtasks, attachments, assignee_id, assignees, created_by,
                                          direction_id, visibility, priority, difficulty, due_date, due_time, recur, status, board_column_id)
        values (new.agency_id, new.title, new.description,
                coalesce((select jsonb_agg(case when jsonb_typeof(x) = 'object' then x || '{"done":false}'::jsonb else x end order by o)
                            from jsonb_array_elements(coalesce(new.subtasks, '[]'::jsonb)) with ordinality s(x, o)), '[]'::jsonb),
                coalesce(new.attachments, '[]'::jsonb), new.assignee_id, coalesce(new.assignees, '[]'::jsonb), new.created_by,
                (select d.id from public.planner_directions d where d.id = new.direction_id and d.archived_at is null),
                new.visibility, new.priority, new.difficulty, nxt, new.due_time, new.recur, 'wait', col)
        returning id into nid;
        new.recur_next := nid;
      exception when others then
        new.recur_next := null;                        -- «Готово» важнее следующего раза; причина — в журнал базы
        raise warning 'planner recur: next for % not created: %', new.id, sqlerrm;
      end;
      perform set_config('planner.recur_insert', '', true);
      perform set_config('request.jwt.claim.sub', coalesce(prev, ''), true);
    end if;
  elsif old.status = 'done' and new.status is distinct from 'done' and new.recur_next is not null then
    -- по следующему разу уже работали (время, план дня) — не трогаем
    delete from public.project_tasks t
     where t.id = new.recur_next and t.agency_id = new.agency_id and t.project_id is null and t.status = 'wait' and t.recur_auto
       and coalesce(t.time_spent, 0) = 0 and not exists (select 1 from public.planner_day_items d where d.task_id = t.id);
    if not exists (select 1 from public.project_tasks x where x.id = new.recur_next) then new.recur_next := null; end if;
  end if;
  return new;
end $$;
revoke all on function public.project_tasks_recur() from public, anon, authenticated;
-- после project_tasks_agency_guard (статус по колонке уже выставлен) и до trg_task_completed — по алфавиту имён
drop trigger if exists project_tasks_recur on public.project_tasks;
create trigger project_tasks_recur before insert or update on public.project_tasks
  for each row execute function public.project_tasks_recur();

commit;
