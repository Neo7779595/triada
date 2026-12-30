-- Откат 20261230110000_global_search: поиск снова смотрит только в то, что уже загружено в кабинет (сайт умеет и так).
begin;
drop function if exists public.global_search(text[], text[], text[], text, boolean, integer);
drop function if exists public._gs_due(text, date, text, date);
drop function if exists public._gs_cut(text, text[]);
drop function if exists public._gs_hit(text, text[]);
drop function if exists public._gs_n(text);
commit;
