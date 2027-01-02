-- Откат 20270102180000_cycles_facts. Данных не стирает: функция только читает.
-- Сначала вернуть прежний кабинет: новые «Циклы» берут отсюда все цифры.
begin;
drop function if exists public.cycles_facts(timestamptz);
commit;
notify pgrst, 'reload schema';
