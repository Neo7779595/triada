-- Планёрка · повторяющиеся задачи.
--
-- Правило — planner_tasks.recur (jsonb), считается от срока задачи (due_date обязателен):
--   {"freq":"daily",    "every":N}                 каждый N-й день            (N 1…365)
--   {"freq":"weekdays"}                             по будням (пн–пт)
--   {"freq":"weekly",   "every":N, "days":[1,3]}    по дням недели ISO 1=пн…7=вс, раз в N недель (N 1…52)
--   {"freq":"monthly",  "every":N, "day":31}        число месяца; нет такого — последний день (N 1…24)
--   {"freq":"yearly",   "every":N, "month":2, "day":29}  дата года; 29.02 в невисокосный — 28.02 (N 1…10)
--   + "until":"YYYY-MM-DD" — не позже этой даты; + "tz":"Asia/Tashkent" — часы человека.
--
-- Когда задачу отметили сделанной, база сама создаёт следующую — по расписанию:
--   следующая = первая дата графика ПОСЛЕ max(срок, день выполнения по часам человека).
--   Вовремя или раньше — следующая по графику; с опозданием — пропущенные даты не копятся.
--   Сделано на устройстве А и Б одновременно — строка одна, следующая тоже одна.
-- Сняли отметку — следующая удаляется, если её ещё не трогали (порядок карточек не в счёт); тронутую оставляем.
-- Новая задача: те же название, описание, сфера (если не в архиве), приоритет, сложность,
-- ссылки, время срока и правило; подсказки сброшены; в колонке, где задача была до «готово»
-- (иначе во «Входящих»), сверху; в «Мой день» не попадает.
-- Лимит 5000 задач достигнут — копии нет, выполнение всё равно засчитывается.
-- Срок повторяющейся задачи — 2000…2200 (дальше даты не считаем).

begin;
set local lock_timeout = '3s';

alter table public.planner_tasks add column if not exists recur jsonb;
alter table public.planner_tasks add column if not exists recur_next uuid;      -- без FK: удаление следующей не трогает эту строку
alter table public.planner_tasks add column if not exists recur_auto boolean not null default false;   -- копия, которую человек ещё не трогал

/* правило корректно? — чистая функция, годится для check */
create or replace function public.planner_recur_ok(r jsonb)
 returns boolean
 language plpgsql
 immutable
 set search_path to public, pg_temp
as $function$
declare f text; e int; k text; d jsonb; m int; dd int;
begin
  if r is null then return true; end if;
  if jsonb_typeof(r) <> 'object' then return false; end if;
  for k in select jsonb_object_keys(r) loop
    if k not in ('freq','every','days','day','month','until','tz') then return false; end if;
  end loop;
  f := r->>'freq';
  if f is null or f not in ('daily','weekdays','weekly','monthly','yearly') then return false; end if;
  if r ? 'every' then
    if jsonb_typeof(r->'every') <> 'number' or (r->>'every') !~ '^[0-9]{1,3}$' then return false; end if;
    e := (r->>'every')::int;
    if e < 1 or e > (case f when 'daily' then 365 when 'weekdays' then 1 when 'weekly' then 52 when 'monthly' then 24 else 10 end) then return false; end if;
  end if;
  if f = 'weekly' then
    d := r->'days';
    if d is null or jsonb_typeof(d) <> 'array' or jsonb_array_length(d) < 1 or jsonb_array_length(d) > 7 then return false; end if;
    if exists (select 1 from jsonb_array_elements(d) x where jsonb_typeof(x) <> 'number' or x::text !~ '^[1-7]$') then return false; end if;
    if (select count(distinct x::text) from jsonb_array_elements(d) x) <> jsonb_array_length(d) then return false; end if;
  elsif r ? 'days' then return false;
  end if;
  if f in ('monthly','yearly') then
    if jsonb_typeof(r->'day') is distinct from 'number' or (r->>'day') !~ '^[0-9]{1,2}$' then return false; end if;
    dd := (r->>'day')::int; if dd < 1 or dd > 31 then return false; end if;
  elsif r ? 'day' then return false;
  end if;
  if f = 'yearly' then
    if jsonb_typeof(r->'month') is distinct from 'number' or (r->>'month') !~ '^[0-9]{1,2}$' then return false; end if;
    m := (r->>'month')::int; if m < 1 or m > 12 then return false; end if;
    if dd > (array[31,29,31,30,31,30,31,31,30,31,30,31])[m] then return false; end if;
  elsif r ? 'month' then return false;
  end if;
  if r ? 'until' then
    if jsonb_typeof(r->'until') <> 'string' or (r->>'until') !~ '^\d{4}-\d{2}-\d{2}$' then return false; end if;
    begin perform (r->>'until')::date; exception when others then return false; end;
  end if;
  if r ? 'tz' and (jsonb_typeof(r->'tz') <> 'string' or (r->>'tz') !~ '^[A-Za-z0-9_+/-]{1,64}$') then return false; end if;
  return true;
end;
$function$;
revoke all on function public.planner_recur_ok(jsonb) from public, anon, authenticated;
grant execute on function public.planner_recur_ok(jsonb) to authenticated;     -- его вызывает check при записи: чистая функция, ничего не читает

/* следующая дата графика ПОСЛЕ max(срок, сегодня); null — правило закончилось (until) */
create or replace function public.planner_recur_next(r jsonb, due date, today date)
 returns date
 language plpgsql
 immutable
 set search_path to public, pg_temp
as $function$
declare f text := r->>'freq'; e int; base date;
        d date; wk0 date; k int; ms date; y int; dd int; mm int; dim int; res date;
begin
  if due is null or not public.planner_recur_ok(r) then return null; end if;     -- сначала проверка, потом приведение чисел
  if due not between date '2000-01-01' and date '2200-12-31' then return null; end if;
  e := coalesce((r->>'every')::int, 1);
  base := greatest(due, least(coalesce(today, due), date '2200-12-31'));
  if f = 'daily' then
    res := due + ((base - due) / e + 1) * e;
  elsif f = 'weekdays' then
    d := base + 1; while extract(isodow from d) > 5 loop d := d + 1; end loop; res := d;
  elsif f = 'weekly' then
    wk0 := due - (extract(isodow from due)::int - 1);                         -- понедельник недели срока
    d := base + 1;
    for k in 1 .. 7 * e + 7 loop
      if ((d - (extract(isodow from d)::int - 1)) - wk0) / 7 % e = 0
         and (r->'days') @> to_jsonb(extract(isodow from d)::int) then res := d; exit; end if;
      d := d + 1;
    end loop;
  elsif f = 'monthly' then
    dd := (r->>'day')::int;
    for k in 0 .. 1200 loop
      ms := (date_trunc('month', due::timestamp) + make_interval(months => k * e))::date;   -- без пояса сессии
      dim := extract(day from (ms + interval '1 month - 1 day'))::int;
      d := ms + (least(dd, dim) - 1);
      if d > base then res := d; exit; end if;
    end loop;
  elsif f = 'yearly' then
    mm := (r->>'month')::int; dd := (r->>'day')::int;
    for k in 0 .. 200 loop
      y := extract(year from due)::int + k * e;
      dim := extract(day from (make_date(y, mm, 1) + interval '1 month - 1 day'))::int;
      d := make_date(y, mm, least(dd, dim));
      if d > base then res := d; exit; end if;
    end loop;
  end if;
  if res is not null and r ? 'until' and res > (r->>'until')::date then return null; end if;
  return res;
end;
$function$;
revoke all on function public.planner_recur_next(jsonb, date, date) from public, anon, authenticated;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'planner_tasks_recur_ok') then
    alter table public.planner_tasks add constraint planner_tasks_recur_ok
      check (recur is null or (due_date is not null and due_date between date '2000-01-01' and date '2200-12-31' and public.planner_recur_ok(recur)));
  end if;
end $$;

/* триггер: идёт после planner_tasks_guard (имена по алфавиту) — completed_at уже посчитан */
create or replace function public.planner_tasks_recur()
 returns trigger
 language plpgsql
 security definer
 set search_path to public, pg_temp
as $function$
declare tz text; today date; nxt date; col uuid; nid uuid;
begin
  if tg_op = 'INSERT' then
    new.recur_next := null;
    new.recur_auto := coalesce(current_setting('planner.recur_insert', true), '') = '1';   -- «нетронутая копия» — только из этого триггера
    return new;
  end if;
  new.recur_next := old.recur_next;                                             -- ссылку на следующую пишет только база
  /* «тронута» — человек поменял в копии что-то своё; перенумерация порядка (pos, my_day_pos) не в счёт */
  new.recur_auto := old.recur_auto and (new.title, new.description, new.subtasks, new.links, new.due_date, new.due_time, new.priority,
                                        new.difficulty, new.category_id, new.column_id, new.recur, new.my_day, new.completed_at)
                                    is not distinct from (old.title, old.description, old.subtasks, old.links, old.due_date, old.due_time, old.priority,
                                        old.difficulty, old.category_id, old.column_id, old.recur, old.my_day, old.completed_at);

  if old.completed_at is null and new.completed_at is not null and new.recur is not null and new.due_date is not null
     and (new.recur_next is null or not exists (select 1 from planner_tasks x where x.id = new.recur_next)) then
    /* «сегодня» по часам человека; незнакомый пояс — UTC (без поиска по pg_timezone_names: он читает базу поясов с диска на каждый вызов) */
    tz := coalesce(new.recur->>'tz', 'UTC');
    /* «сегодня» — момент отметки, а не completed_at: при пометке колонки «готово» он равен дате попадания в колонку */
    begin today := (greatest(new.completed_at, now()) at time zone tz)::date;
    exception when others then today := (greatest(new.completed_at, now()) at time zone 'UTC')::date; end;
    nxt := public.planner_recur_next(new.recur, new.due_date, today);
    new.recur_next := null;
    /* копию вставляем без перехвата ошибок (подтранзакция с записью на каждую копию тормозила бы массовую
       пометку колонки), поэтому заранее проверяем то, на чём вставка могла бы упасть: лимит 5000 и колонку */
    if nxt is not null and (select count(*) from planner_tasks x where x.owner_id = new.owner_id) < 5000 then
      select c.id into col from planner_columns c where c.id = old.column_id and c.owner_id = new.owner_id and not c.is_done;
      if col is null then select c.id into col from planner_columns c where c.owner_id = new.owner_id and c.kind = 'inbox'; end if;
    end if;
    if col is not null then
        perform set_config('planner.recur_insert', '1', true);
        insert into planner_tasks (owner_id, column_id, category_id, title, description, subtasks, links,
                                   due_date, due_time, priority, difficulty, recur, pos)
        values (new.owner_id, col,
                (select g.id from planner_categories g where g.id = new.category_id and g.owner_id = new.owner_id and g.archived_at is null),
                new.title, new.description,
                coalesce((select jsonb_agg(case when jsonb_typeof(x) = 'object' then x || '{"done":false}'::jsonb else x end order by o)
                            from jsonb_array_elements(new.subtasks) with ordinality s(x, o)), '[]'::jsonb),
                new.links, nxt, new.due_time, new.priority, new.difficulty, new.recur,
                coalesce((select min(t.pos) from planner_tasks t where t.column_id = col), 1024) - 1024)
        returning id into nid;
        perform set_config('planner.recur_insert', '', true);
        new.recur_next := nid;
    end if;
  elsif old.completed_at is not null and new.completed_at is null and new.recur_next is not null then
    delete from planner_tasks t
     where t.id = new.recur_next and t.owner_id = new.owner_id and t.completed_at is null and t.recur_auto;
    if not exists (select 1 from planner_tasks x where x.id = new.recur_next) then new.recur_next := null; end if;
  end if;
  return new;
end;
$function$;
revoke all on function public.planner_tasks_recur() from public, anon, authenticated;
drop trigger if exists planner_tasks_recur on public.planner_tasks;
create trigger planner_tasks_recur before insert or update on public.planner_tasks
  for each row execute function public.planner_tasks_recur();

commit;

-- Откат: supabase/rollback/20261211010000_planner_recur.down.sql
