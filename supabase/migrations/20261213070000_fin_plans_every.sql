-- Регулярные платежи раз в квартал и раз в год; последний платёж (2026-12-13).
--
-- Было: fin_plans.every — только 'month' и 'once'. Квартальный налог или годовой домен заводили как ежемесячный
-- платёж и в каждом месяце видели долг, которого нет. Конец платежа (ends_on) в таблице был, в форме — нет.
-- Стало:
--   every — 'month', 'quarter', 'year', 'once';
--   'quarter' и 'year' — от даты первого платежа (starts_on) с шагом 3 и 12 месяцев, тем же числом:
--     starts_on и day_of_month обязательны, day_of_month — число из starts_on (иначе экран и база разойдутся),
--     срока разового (due_date) не нужно — прежнее правило fin_plans_shape его требовало;
--   последний платёж (ends_on) — не раньше первого (starts_on).
-- RLS fin_plans не меняется. Повторный запуск не падает. Одной транзакцией: упавшее ограничение не оставит
-- уже расширенный every; lock_timeout — чтобы ALTER не встал в очередь за долгим чтением и не запер финансы.
begin;
set local lock_timeout = '3s';
alter table public.fin_plans add column if not exists due_date date;
alter table public.fin_plans add column if not exists starts_on date;
alter table public.fin_plans add column if not exists ends_on date;

alter table public.fin_plans drop constraint if exists fin_plans_every_check;
alter table public.fin_plans add constraint fin_plans_every_check
  check (every = any (array['month', 'quarter', 'year', 'once']));

-- Форма правила. В боевой базе было: 'month' — нужен day_of_month, иначе — due_date; квартальный и годовой
-- попали бы под «иначе» и требовали бы срок разового. Правило переписано целиком (в заглушке тестов его не было —
-- теперь и там оно как в боевой базе).
alter table public.fin_plans drop constraint if exists fin_plans_shape;
alter table public.fin_plans add constraint fin_plans_shape check (
  case when every = 'month' then day_of_month is not null
       when every in ('quarter', 'year') then starts_on is not null and day_of_month is not null
                                              and day_of_month = extract(day from starts_on)::int
       else due_date is not null end);

alter table public.fin_plans drop constraint if exists fin_plans_ends_after;
alter table public.fin_plans add constraint fin_plans_ends_after
  check (ends_on is null or starts_on is null or ends_on >= starts_on);

commit;
