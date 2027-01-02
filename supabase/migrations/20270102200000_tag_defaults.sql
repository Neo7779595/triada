-- Стандартные услуги, тарифы, команды и статьи можно удалить насовсем.
-- До правки списка их показывает сама программа, строк в базе нет, и «удалить» ничего не меняло.
-- kind = 'seeded' — отметка «список уже свой» (name — какой список); 'rubric' — рубрики контент-плана, которые проверка раньше не пропускала.
-- Повторный запуск безопасен.
do $$
begin
  if to_regclass('public.project_tags') is null then return; end if;
  alter table public.project_tags drop constraint if exists project_tags_kind_check;
  alter table public.project_tags add constraint project_tags_kind_check
    check (kind = any (array['category','service','tariff','dept','fincat_exp','fincat_inc','rubric','seeded']));
end $$;
