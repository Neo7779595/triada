-- «Инструменты» у нового агентства пустые (решение владельца 30.12.2026).
--   * Раньше триггер trg_seed_academy_guides клал каждому новому агентству 19 гайдов «Академия · …». Больше не кладёт.
--   * Эти же гайды убираем из существующих кабинетов. Условие узкое: тип «Гайд», раздел «Академия · …», адрес
--     detroyd.com/guides и без своей обложки. Всё, что люди добавили сами, остаётся.
--   * Функции academy_guides() и seed_academy_guides() остаются: по ним работает откат. Страницы /guides не трогаем.
begin;
drop trigger if exists trg_seed_academy_guides on public.agencies;
delete from public.tools
 where kind = 'Гайд' and category like 'Академия · %' and banner is null
   and url ~ '^https://detroyd\.com/guides/[a-z-]+\.html$';
commit;
