-- Откат 20261222190000_service_only_functions: возвращает права как были.
-- Внимание: снова открывает обе функции любому с публичным ключом сайта.
begin;

grant execute on function public.subscription_sweep(integer) to public, anon, authenticated;
grant execute on function public.seed_academy_guides(uuid) to public, anon, authenticated;

commit;
