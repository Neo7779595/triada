-- Планёрка · «Мой день»: человек сам выбирает, какие дела делает сегодня.
--
--  • my_day — день, на который задача взята в план (дата по часам человека:
--    «сегодня» считает браузер, как и все сроки Планёрки). null — не в плане.
--    Не сделали — задача остаётся с прошлой датой и предлагается снова;
--    сама в «сегодня» не переезжает.
--  • my_day_pos — порядок внутри плана дня.
--  • Права не меняются: поля в той же таблице, её правила — только владелец.
--  • Даты вне 2020…2100 и порядок NaN/±∞ не принимаются — защита от мусора.

begin;
set local lock_timeout = '3s';

alter table public.planner_tasks add column if not exists my_day date;
alter table public.planner_tasks add column if not exists my_day_pos double precision not null default 0;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'planner_tasks_my_day_range') then
    alter table public.planner_tasks add constraint planner_tasks_my_day_range
      check (my_day is null or my_day between date '2020-01-01' and date '2100-12-31');
  end if;
end $$;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'planner_tasks_my_day_pos_finite') then
    alter table public.planner_tasks add constraint planner_tasks_my_day_pos_finite
      check (my_day_pos > '-Infinity'::float8 and my_day_pos < 'Infinity'::float8);   -- NaN больше любого числа — тоже не пройдёт
  end if;
end $$;

create index if not exists planner_tasks_my_day on public.planner_tasks (owner_id, my_day) where my_day is not null;

commit;

-- Откат: supabase/rollback/20261211000000_planner_myday.down.sql
