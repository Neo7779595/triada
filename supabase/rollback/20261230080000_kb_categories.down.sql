-- Откат 20261230080000_kb_categories: общие категории пропадут, материалы останутся при своих названиях категорий
begin;
drop table if exists public.kb_categories;
commit;
