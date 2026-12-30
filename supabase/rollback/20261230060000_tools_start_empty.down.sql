-- Откат 20261230060000_tools_start_empty: триггер снова кладёт гайды новым агентствам, существующим возвращаем недостающие.
begin;
do $$ begin
  if to_regprocedure('public.tg_seed_academy_guides()') is not null then
    drop trigger if exists trg_seed_academy_guides on public.agencies;
    create trigger trg_seed_academy_guides after insert on public.agencies for each row execute function public.tg_seed_academy_guides();
  end if;
end $$;
select public.seed_academy_guides(id) from public.agencies;
commit;
