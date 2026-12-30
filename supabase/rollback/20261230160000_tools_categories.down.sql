-- Откат 20261230160000_tools_categories: описания и картинки категорий стираются. Сами категории, карточки и правила доступа не меняются.
begin;
drop function if exists public.tools_cats(), public.tools_cat_save(text, text, text, text), public.tools_cat_del(text, text, int), public._tools_cat_mine(text);
drop table if exists public.tools_categories;
notify pgrst, 'reload schema';
commit;
