-- Планёрка · автоматизация колонок.
--
-- Правила колонки — planner_columns.automations (jsonb), массив до 10 правил:
--   {"id":"r1", "on":"enter"|"leave", "enabled":true, "acts":[ … до 10 действий … ]}
-- Действие (ключи сверх перечисленных не принимаются):
--   {"k":"timer","mode":"timer"|"pomodoro"}   {"k":"timer_stop"}
--   {"k":"day_add"}  {"k":"day_del"}          {"k":"due","days":0…365}  {"k":"due_clear"}
--   {"k":"prio","v":"urgent_important"|"important"|"urgent"}            {"k":"cat","v":"<uuid сферы>"}
--   {"k":"check","items":["…", до 20 строк по 1…200 символов]}          {"k":"subs_done"}
--   {"k":"top"}  {"k":"bottom"}  — только в правилах "enter"
-- Выполняет кабинет: после того как база подтвердила перенос задачи в другую колонку.
-- Сама база правила не исполняет — только хранит и проверяет формат.
-- Доступ — как у колонки: политика planner_columns_own (только владелец). Новых прав нет.
-- Формат потом станет строже — check старые строки сам не перепроверит: тогда drop constraint,
-- add constraint … not valid, поправить строки, validate constraint.

begin;
set local lock_timeout = '3s';

alter table public.planner_columns add column if not exists automations jsonb not null default '[]'::jsonb;

/* правила корректны? — чистая функция, годится для check */
create or replace function public.planner_auto_ok(a jsonb)
 returns boolean
 language plpgsql
 immutable
 set search_path to public, pg_temp
as $function$
declare r jsonb; x jsonb; k text; kind text; ids text[] := '{}'; kinds text[]; it jsonb;
begin
  if a is null or jsonb_typeof(a) <> 'array' or jsonb_array_length(a) > 10 then return false; end if;
  for r in select value from jsonb_array_elements(a) loop
    if jsonb_typeof(r) <> 'object' then return false; end if;
    for k in select jsonb_object_keys(r) loop
      if k not in ('id','on','enabled','acts') then return false; end if;
    end loop;
    if jsonb_typeof(r->'id') is distinct from 'string' or (r->>'id') !~ '^[A-Za-z0-9_-]{1,40}$' or (r->>'id') = any(ids) then return false; end if;
    ids := ids || (r->>'id');
    if (r->>'on') is null or (r->>'on') not in ('enter','leave') then return false; end if;
    if jsonb_typeof(r->'enabled') is distinct from 'boolean' then return false; end if;
    if jsonb_typeof(r->'acts') is distinct from 'array' or jsonb_array_length(r->'acts') > 10 then return false; end if;
    kinds := '{}';
    for x in select value from jsonb_array_elements(r->'acts') loop
      if jsonb_typeof(x) <> 'object' or jsonb_typeof(x->'k') is distinct from 'string' then return false; end if;
      kind := x->>'k';
      if kind = any(kinds) then return false; end if;                         -- одно действие каждого вида на правило
      kinds := kinds || kind;
      for k in select jsonb_object_keys(x) loop
        if k <> 'k' and not (
             (kind = 'timer' and k = 'mode') or (kind = 'due' and k = 'days')
          or (kind in ('prio','cat') and k = 'v') or (kind = 'check' and k = 'items')) then return false; end if;
      end loop;
      if kind = 'timer' then
        if (x->>'mode') is null or (x->>'mode') not in ('timer','pomodoro') then return false; end if;
      elsif kind = 'due' then
        if jsonb_typeof(x->'days') is distinct from 'number' or (x->>'days') !~ '^[0-9]{1,3}$' or (x->>'days')::int > 365 then return false; end if;
      elsif kind = 'prio' then
        if (x->>'v') is null or (x->>'v') not in ('urgent_important','important','urgent') then return false; end if;
      elsif kind = 'cat' then
        if jsonb_typeof(x->'v') is distinct from 'string' or (x->>'v') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then return false; end if;
      elsif kind = 'check' then
        if jsonb_typeof(x->'items') is distinct from 'array' or jsonb_array_length(x->'items') < 1 or jsonb_array_length(x->'items') > 20 then return false; end if;
        for it in select value from jsonb_array_elements(x->'items') loop
          if jsonb_typeof(it) <> 'string' or (it #>> '{}') !~ '[^[:space:]]' or length(it #>> '{}') > 200 then return false; end if;   -- хоть один видимый символ
        end loop;
      elsif kind in ('top','bottom') then
        if r->>'on' <> 'enter' then return false; end if;                       -- порядок в колонке — только когда задача в неё попала
      elsif kind not in ('timer_stop','day_add','day_del','due_clear','subs_done') then
        return false;
      end if;
    end loop;
  end loop;
  return true;
end;
$function$;
revoke all on function public.planner_auto_ok(jsonb) from public, anon, authenticated;
grant execute on function public.planner_auto_ok(jsonb) to authenticated;      -- его вызывает check при записи: чистая функция, ничего не читает

do $$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.planner_columns'::regclass and conname = 'planner_columns_auto_ok') then
    alter table public.planner_columns add constraint planner_columns_auto_ok
      check (pg_column_size(automations) <= 32768 and public.planner_auto_ok(automations));
  end if;
end $$;

commit;

-- Откат: supabase/rollback/20261212010000_planner_col_auto.down.sql
