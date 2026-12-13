-- Откат 20261213060000_fin_owner_privacy: возвращает «кто» в сами операции (owner_id, имя — в «Кто») и
-- строки/отметки совладельцев в распределения, убирает отдельные таблицы. Триггеры на время возврата
-- выключены: это возврат данных, а не правка (автор и время правки прежние, проверка совладельца не мешает).
begin;
set local lock_timeout = '3s';
drop trigger if exists fin_ops_owner_split_trg on public.fin_ops;
drop trigger if exists fin_months_owner_split_trg on public.fin_months;
drop trigger if exists fin_months_v2_only_trg on public.fin_months;
do $$
begin
  if to_regclass('public.fin_op_owner') is not null then
    alter table public.fin_ops disable trigger user;
    update public.fin_ops o set owner_id = coalesce(o.owner_id, w.owner_id), counterparty = coalesce(o.counterparty, w.who)
      from public.fin_op_owner w where w.op_id = o.id;
    alter table public.fin_ops enable trigger user;
  end if;
  if to_regclass('public.fin_month_owner') is not null then
    alter table public.fin_months disable trigger user;
    update public.fin_months m set distributed = jsonb_set(
        case when w.paid is not null and jsonb_typeof(m.distributed->'paid') = 'array'
          then jsonb_set(m.distributed, '{paid}', coalesce((select jsonb_agg(p) from jsonb_array_elements(m.distributed->'paid') p
                 where p->>'k' is distinct from 'env:__own'), '[]'::jsonb) || w.paid)
          else m.distributed end,
        '{rows}',
        coalesce((select jsonb_agg(r) from jsonb_array_elements(m.distributed->'rows') r
                   where not (r->>'env' = '__own' and coalesce((r->>'split')::boolean, false))), '[]'::jsonb) || w.rows)
      from public.fin_month_owner w where w.month_id = m.id;
    alter table public.fin_months enable trigger user;
  end if;
end $$;
drop function if exists public.fin_ops_owner_split();
drop function if exists public.fin_months_owner_split();
drop function if exists public.fin_months_v2_only();
drop function if exists public.fin_dist_owner_strip(jsonb);
drop function if exists public.fin_dist_owner_keys(jsonb);
drop function if exists public.fin_owner_privacy_move();
drop table if exists public.fin_op_owner;
drop table if exists public.fin_month_owner;
commit;
