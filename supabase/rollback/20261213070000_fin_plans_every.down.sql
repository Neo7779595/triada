-- Откат 20261213070000_fin_plans_every. Квартальные и годовые платежи прежняя схема не знает: откат
-- отказывается, пока они есть (переведите их в 'month' или снимите с учёта и удалите), чтобы не потерять их молча.
begin;
set local lock_timeout = '3s';
do $$ begin
  if exists (select 1 from public.fin_plans where every in ('quarter', 'year')) then
    raise exception 'В fin_plans есть платежи раз в квартал или раз в год — откат их не поддерживает';
  end if;
end $$;
alter table public.fin_plans drop constraint if exists fin_plans_ends_after;
alter table public.fin_plans drop constraint if exists fin_plans_shape;
alter table public.fin_plans add constraint fin_plans_shape
  check (case when every = 'month' then day_of_month is not null else due_date is not null end);
alter table public.fin_plans drop constraint if exists fin_plans_every_check;
alter table public.fin_plans add constraint fin_plans_every_check check (every = any (array['month', 'once']));
commit;
