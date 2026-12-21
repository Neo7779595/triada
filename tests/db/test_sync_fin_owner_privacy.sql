-- Доли совладельцев видит только тот, кому видны совладельцы (миграция 20261213060000_fin_owner_privacy).
--
-- Агентство D7: совладелец «Мираншах», конверты NUR (на счёте «Баланс NUR») и «Мираншах» (совладелец).
-- Роли D7: владелец, директор, «Правит и видит совладельцев», «Правит финансы» и «Смотрит финансы» (обоим
-- совладельцы не видны); у D8 — свой владелец.
-- Перенос: старая операция с owner_id и старое распределение со строкой «Мираншах» 500 000 (до миграции) —
--   fin_owner_privacy_move() переносит 2 записи: в операции owner_id пуст, «кто» — в fin_op_owner; в
--   распределении строки «Мираншах» нет, вместо неё «Совладельцам» 500 000 (split), строки — в fin_month_owner.
-- Запись: «Правит и видит» вносит вклад Мираншаха 100 — в fin_ops owner_id пуст, в fin_op_owner — Мираншах;
--   распределяет: NUR 275 000 и Мираншах 500 000 → в распределении NUR и «Совладельцам» 500 000, в
--   отметках «выплачено» — NUR 275 000 и env:__own 500 000; в fin_month_owner — строка и отметка Мираншаха;
--   отменить его может (1).
-- Чтение: «кто» (2 операции, 2 распределения) видят владелец, директор, «Правит и видит» — 2/2; «Правит
--   финансы», «Смотрит финансы», «свои проекты» с правом на совладельцев, владелец D8 — 0/0; сами операции и
--   распределения «Смотрит финансы» видит, но ни id конверта совладельца, ни owner_id в них нет. Писать в эти
--   таблицы напрямую не может никто.
-- Подмена: владелец D8 пишет операцию и месяц с id записей D7 (on conflict do nothing) — отказ, «кто» D7 не
--   меняется. Имя в «Кто» вклада (совладельцы не заведены) — тоже в fin_op_owner, в операции его нет; вклад
--   переправили в расход — «кто» убран. Старое распределение с отметкой paid Мираншаха переносится:
--   в записи env:__own 500 000. Прежняя схема и отметка paid не числом — нарушение.
create or replace function public.t_fp(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t_fp(text, boolean, text) to authenticated, anon;
create or replace function public.t_denied(q text) returns boolean language plpgsql as $$
begin execute q; return false; exception when insufficient_privilege then return true; when others then return false; end $$;
grant execute on function public.t_denied(text) to authenticated, anon;
create or replace function public.t_ok(q text) returns boolean language plpgsql as $$
begin execute q; return true; exception when others then return false; end $$;
grant execute on function public.t_ok(text) to authenticated, anon;
create or replace function public.t_violates(q text) returns boolean language plpgsql as $$
begin execute q; return false; exception when check_violation then return true; when others then return false; end $$;
grant execute on function public.t_violates(text) to authenticated, anon;
create or replace function public.t_rows(q text) returns integer language plpgsql as $$
declare n integer; begin execute q; get diagnostics n = row_count; return n; end $$;
grant execute on function public.t_rows(text) to authenticated, anon;
truncate public._results;

insert into agencies values ('d7000000-0000-0000-0000-0000000000a1', 'D7'), ('d8000000-0000-0000-0000-0000000000a2', 'D8');
insert into profiles (id, agency_id, role, full_name, permissions, is_director) values
  ('00000000-0000-0000-0000-0000000d70a1', 'd7000000-0000-0000-0000-0000000000a1', 'agency_owner', 'Владелец', '{}', false),
  ('00000000-0000-0000-0000-0000000d70a2', 'd7000000-0000-0000-0000-0000000000a1', 'member', 'Смотрит финансы', '{"finance":{"view":true}}', false),
  ('00000000-0000-0000-0000-0000000d70a3', 'd7000000-0000-0000-0000-0000000000a1', 'member', 'Правит финансы', '{"finance":{"view":true,"edit":true}}', false),
  ('00000000-0000-0000-0000-0000000d70a7', 'd7000000-0000-0000-0000-0000000000a1', 'member', 'Правит и видит совладельцев', '{"finance":{"view":true,"edit":true,"partners":true}}', false),
  ('00000000-0000-0000-0000-0000000d70a9', 'd7000000-0000-0000-0000-0000000000a1', 'member', 'Директор', '{"finance":{"view":true,"edit":true}}', true),
  ('00000000-0000-0000-0000-0000000d70a6', 'd7000000-0000-0000-0000-0000000000a1', 'member', 'Свои проекты и совладельцы', '{"finance":{"view":true,"partners":true},"projects":{"view":true,"scope":"assigned"}}', false),
  ('00000000-0000-0000-0000-0000000d80b1', 'd8000000-0000-0000-0000-0000000000a2', 'agency_owner', 'Чужой владелец', '{}', false);
insert into fin_owners (id, agency_id, name, share_pct) values ('d8000000-0000-0000-0000-0000000000b1', 'd8000000-0000-0000-0000-0000000000a2', 'Чужой', 100);
insert into fin_owners (id, agency_id, name, share_pct) values ('d7000000-0000-0000-0000-0000000000b1', 'd7000000-0000-0000-0000-0000000000a1', 'Мираншах', 50);
insert into fin_accounts (id, agency_id, name, kind, purpose) values ('d7000000-0000-0000-0000-0000000000a9', 'd7000000-0000-0000-0000-0000000000a1', 'Баланс NUR', 'card', 'charity');
insert into fin_envelopes (id, agency_id, name, kind, pct, account_id, owner_id) values
  ('d7000000-0000-0000-0000-0000000000d7', 'd7000000-0000-0000-0000-0000000000a1', 'NUR', 'account', 10, 'd7000000-0000-0000-0000-0000000000a9', null),
  ('d7000000-0000-0000-0000-0000000000d9', 'd7000000-0000-0000-0000-0000000000a1', 'Мираншах', 'owner', 10, null, 'd7000000-0000-0000-0000-0000000000b1');

-- записано до миграции: owner_id в операции, строка совладельца в распределении
alter table public.fin_ops disable trigger fin_ops_owner_split_trg;
alter table public.fin_months disable trigger fin_months_owner_split_trg;
insert into fin_ops (id, agency_id, op_date, kind, amount, owner_id) values
  ('d7000000-0000-0000-0000-0000000000e0', 'd7000000-0000-0000-0000-0000000000a1', '2026-12-13', 'owner_in', 5000000, 'd7000000-0000-0000-0000-0000000000b1');
insert into fin_months (id, agency_id, period, rest, distributed) values ('d7000000-0000-0000-0000-0000000000f0', 'd7000000-0000-0000-0000-0000000000a1', '2026-11-01', 2750000,
  '{"v":2,"base":2750000,"rows":[{"env":"d7000000-0000-0000-0000-0000000000d7","kind":"account","name":"NUR","amount":275000},{"env":"d7000000-0000-0000-0000-0000000000d9","kind":"owner","name":"Мираншах","amount":500000}],"paid":[{"k":"env:d7000000-0000-0000-0000-0000000000d9","amount":500000}]}');
alter table public.fin_ops enable trigger fin_ops_owner_split_trg;
alter table public.fin_months enable trigger fin_months_owner_split_trg;
select set_config('t.n', public.fin_owner_privacy_move()::text, false);   -- записанное функцией видно со следующего запроса
select t_fp('перенос записанного раньше: 2 записи (операция и распределение)', current_setting('t.n') = '2', current_setting('t.n'));
select t_fp('в старой операции owner_id пуст, «кто» — в fin_op_owner',
  (select owner_id is null from fin_ops where id = 'd7000000-0000-0000-0000-0000000000e0')
  and (select owner_id from fin_op_owner where op_id = 'd7000000-0000-0000-0000-0000000000e0') = 'd7000000-0000-0000-0000-0000000000b1');
select t_fp('в старом распределении — NUR и «Совладельцам» 500 000, строка Мираншаха — в fin_month_owner',
  (select string_agg(coalesce(r->>'name','?') || ':' || (r->>'amount'), ',' order by r->>'name') from fin_months m, jsonb_array_elements(m.distributed->'rows') r where m.id = 'd7000000-0000-0000-0000-0000000000f0')
    = 'NUR:275000,Совладельцам:500000'
  and (select rows->0->>'env' from fin_month_owner where month_id = 'd7000000-0000-0000-0000-0000000000f0') = 'd7000000-0000-0000-0000-0000000000d9',
  (select string_agg(coalesce(r->>'name','?') || ':' || (r->>'amount'), ',' order by r->>'name') from fin_months m, jsonb_array_elements(m.distributed->'rows') r where m.id = 'd7000000-0000-0000-0000-0000000000f0'));
select t_fp('старая отметка paid Мираншаха перенесена: в записи env:__own 500 000',
  (select distributed->'paid'->0->>'k' || ':' || (distributed->'paid'->0->>'amount') from fin_months where id = 'd7000000-0000-0000-0000-0000000000f0') = 'env:__own:500000'
  and (select paid->0->>'k' from fin_month_owner where month_id = 'd7000000-0000-0000-0000-0000000000f0') = 'env:d7000000-0000-0000-0000-0000000000d9');
select t_fp('повторный перенос ничего не меняет', public.fin_owner_privacy_move() = 0);
select t_fp('вошедший пользователь перенос не запускает', not has_function_privilege('authenticated', 'public.fin_owner_privacy_move()', 'execute'));

create or replace function pg_temp.as_user(p uuid) returns void language sql as $$
  select set_config('request.jwt.claim.sub', p::text, false) $$;
create or replace function pg_temp.seen() returns text language sql as $$
  select (select count(*) from public.fin_op_owner where agency_id = 'd7000000-0000-0000-0000-0000000000a1')::text || '/'
      || (select count(*) from public.fin_month_owner where agency_id = 'd7000000-0000-0000-0000-0000000000a1')::text $$;

set role authenticated;
-- ─── запись («Правит и видит совладельцев») ───
select pg_temp.as_user('00000000-0000-0000-0000-0000000d70a7');
insert into public.fin_ops (id, agency_id, op_date, kind, amount, owner_id) values
  ('d7000000-0000-0000-0000-0000000000e1', 'd7000000-0000-0000-0000-0000000000a1', '2026-12-13', 'owner_in', 100, 'd7000000-0000-0000-0000-0000000000b1');
select t_fp('вклад Мираншаха: в операции owner_id пуст, «кто» — в fin_op_owner',
  (select owner_id is null from public.fin_ops where id = 'd7000000-0000-0000-0000-0000000000e1')
  and (select owner_id from public.fin_op_owner where op_id = 'd7000000-0000-0000-0000-0000000000e1') = 'd7000000-0000-0000-0000-0000000000b1');
insert into public.fin_months (id, agency_id, period, rest, distributed) values ('d7000000-0000-0000-0000-0000000000f1', 'd7000000-0000-0000-0000-0000000000a1', '2026-12-01', 2750000,
  '{"v":2,"base":2750000,"rows":[{"env":"d7000000-0000-0000-0000-0000000000d7","kind":"account","name":"NUR","amount":275000},{"env":"d7000000-0000-0000-0000-0000000000d9","kind":"owner","amount":500000}],"given":775000,"active":1975000,
    "paid":[{"k":"env:d7000000-0000-0000-0000-0000000000d7","amount":275000},{"k":"env:d7000000-0000-0000-0000-0000000000d9","amount":500000}]}');
select t_fp('отметки «выплачено»: NUR 275 000 и общая env:__own 500 000; отметка Мираншаха — в fin_month_owner',
  (select string_agg((p->>'k') || ':' || (p->>'amount'), ',' order by p->>'k') from public.fin_months m, jsonb_array_elements(m.distributed->'paid') p where m.id = 'd7000000-0000-0000-0000-0000000000f1')
    = 'env:__own:500000,env:d7000000-0000-0000-0000-0000000000d7:275000'
  and (select paid->0->>'k' from public.fin_month_owner where month_id = 'd7000000-0000-0000-0000-0000000000f1') = 'env:d7000000-0000-0000-0000-0000000000d9',
  (select string_agg((p->>'k') || ':' || (p->>'amount'), ',' order by p->>'k') from public.fin_months m, jsonb_array_elements(m.distributed->'paid') p where m.id = 'd7000000-0000-0000-0000-0000000000f1'));
select t_fp('распределение: в записи NUR 275 000 и «Совладельцам» 500 000, строка Мираншаха — в fin_month_owner',
  (select string_agg(coalesce(r->>'name','?') || ':' || (r->>'amount'), ',' order by r->>'name') from public.fin_months m, jsonb_array_elements(m.distributed->'rows') r where m.id = 'd7000000-0000-0000-0000-0000000000f1')
    = 'NUR:275000,Совладельцам:500000'
  and (select (rows->0->>'amount') from public.fin_month_owner where month_id = 'd7000000-0000-0000-0000-0000000000f1') = '500000');
select t_fp('«Правит и видит совладельцев» видит «кто»: 2 операции, 2 распределения', pg_temp.seen() = '2/2', pg_temp.seen());

-- ─── чтение по ролям ───
select pg_temp.as_user('00000000-0000-0000-0000-0000000d70a1');
select t_fp('владелец видит «кто» — 2/2', pg_temp.seen() = '2/2', pg_temp.seen());
select pg_temp.as_user('00000000-0000-0000-0000-0000000d70a9');
select t_fp('директор видит «кто» — 2/2', pg_temp.seen() = '2/2', pg_temp.seen());
select pg_temp.as_user('00000000-0000-0000-0000-0000000d70a3');
select t_fp('«Правит финансы» «кто» не видит — 0/0', pg_temp.seen() = '0/0', pg_temp.seen());
select pg_temp.as_user('00000000-0000-0000-0000-0000000d70a2');
select t_fp('«Смотрит финансы» «кто» не видит — 0/0', pg_temp.seen() = '0/0', pg_temp.seen());
select t_fp('«Смотрит финансы» видит сами операции (2) — без owner_id',
  (select count(*) from public.fin_ops where agency_id = 'd7000000-0000-0000-0000-0000000000a1' and kind = 'owner_in') = 2
  and not exists (select 1 from public.fin_ops where agency_id = 'd7000000-0000-0000-0000-0000000000a1' and owner_id is not null));
select t_fp('«Смотрит финансы» видит распределения (2) — без конверта совладельца',
  (select count(*) from public.fin_months where agency_id = 'd7000000-0000-0000-0000-0000000000a1') = 2
  and not exists (select 1 from public.fin_months where agency_id = 'd7000000-0000-0000-0000-0000000000a1' and distributed::text like '%d7000000-0000-0000-0000-0000000000d9%'));
select pg_temp.as_user('00000000-0000-0000-0000-0000000d70a6');
select t_fp('«свои проекты» с правом на совладельцев «кто» не видит — 0/0 (распределения ему тоже не видны)', pg_temp.seen() = '0/0', pg_temp.seen());
select pg_temp.as_user('00000000-0000-0000-0000-0000000d80b1');
select t_fp('владелец другого агентства «кто» D7 не видит — 0/0', pg_temp.seen() = '0/0', pg_temp.seen());
select t_fp('владелец D8 не подменяет «кто» D7 операцией и месяцем с их id — отказ',
  not public.t_ok($q$insert into public.fin_ops (id, agency_id, op_date, kind, amount, owner_id) values ('d7000000-0000-0000-0000-0000000000e1', 'd8000000-0000-0000-0000-0000000000a2', '2026-12-13', 'owner_in', 1, 'd8000000-0000-0000-0000-0000000000b1') on conflict do nothing$q$)
  and not public.t_ok($q$insert into public.fin_months (id, agency_id, period, rest, distributed) values ('d7000000-0000-0000-0000-0000000000f1', 'd8000000-0000-0000-0000-0000000000a2', '2026-12-01', 10, '{"v":2,"base":10,"rows":[{"env":"__own","kind":"owner","amount":5}]}') on conflict do nothing$q$));
reset role;
select t_fp('«кто» D7 после попытки подмены прежний: Мираншах, строка Мираншаха 500 000',
  (select owner_id::text || ' ' || agency_id::text from fin_op_owner where op_id = 'd7000000-0000-0000-0000-0000000000e1')
    = 'd7000000-0000-0000-0000-0000000000b1 d7000000-0000-0000-0000-0000000000a1'
  and (select rows->0->>'amount' from fin_month_owner where month_id = 'd7000000-0000-0000-0000-0000000000f1') = '500000');
set role authenticated;
-- имя в «Кто», когда совладельцы не заведены (агентство D8 без их выбора в форме): база кладёт его к «кто»
select pg_temp.as_user('00000000-0000-0000-0000-0000000d70a1');
insert into public.fin_ops (id, agency_id, op_date, kind, amount, counterparty) values
  ('d7000000-0000-0000-0000-0000000000e5', 'd7000000-0000-0000-0000-0000000000a1', '2026-12-13', 'owner_out', 300, 'Нур-Ислам');
select t_fp('имя в «Кто» вклада/изъятия — в fin_op_owner, в операции его нет',
  (select counterparty is null from public.fin_ops where id = 'd7000000-0000-0000-0000-0000000000e5')
  and (select who from public.fin_op_owner where op_id = 'd7000000-0000-0000-0000-0000000000e5') = 'Нур-Ислам');
update public.fin_ops set kind = 'owner_in' where id = 'd7000000-0000-0000-0000-0000000000e5';
select t_fp('изъятие переправили во вклад — «кто» на месте', (select who from public.fin_op_owner where op_id = 'd7000000-0000-0000-0000-0000000000e5') = 'Нур-Ислам');
update public.fin_ops set kind = 'expense', counterparty = null where id = 'd7000000-0000-0000-0000-0000000000e5';
select t_fp('изъятие переправили в расход — «кто» убран', not exists (select 1 from public.fin_op_owner where op_id = 'd7000000-0000-0000-0000-0000000000e5'));
select t_fp('прежняя схема распределения, отметка paid не числом и отрицательная отметка совладельца — нарушение',
  t_violates($q$insert into public.fin_months (agency_id, period, rest, distributed) values ('d7000000-0000-0000-0000-0000000000a1', '2026-10-01', 10, '{"owners":5}')$q$)
  and t_violates($q$insert into public.fin_months (agency_id, period, rest, distributed) values ('d7000000-0000-0000-0000-0000000000a1', '2026-10-01', 10, '{"v":2,"base":10,"rows":[],"paid":[{"k":"x","amount":"x"}]}')$q$)
  and t_violates($q$insert into public.fin_months (agency_id, period, rest, distributed) values ('d7000000-0000-0000-0000-0000000000a1', '2026-10-01', 10,
    '{"v":2,"base":10,"rows":[{"env":"d7000000-0000-0000-0000-0000000000d9","kind":"owner","amount":5}],"paid":[{"k":"env:d7000000-0000-0000-0000-0000000000d9","amount":-1},{"k":"env:d7000000-0000-0000-0000-0000000000d9","amount":6}]}')$q$));

-- ─── писать напрямую — никто ───
select pg_temp.as_user('00000000-0000-0000-0000-0000000d70a7');
select t_fp('в fin_op_owner и fin_month_owner напрямую не пишет даже «Правит и видит совладельцев»',
  t_denied($q$insert into public.fin_op_owner (op_id, agency_id, owner_id) values ('d7000000-0000-0000-0000-0000000000e1', 'd7000000-0000-0000-0000-0000000000a1', 'd7000000-0000-0000-0000-0000000000b1')$q$)
  and t_denied($q$update public.fin_month_owner set rows = '[]'$q$)
  and t_denied($q$delete from public.fin_op_owner$q$));
select t_fp('распределение с долей совладельца по-прежнему отменяет он же (1)',
  t_rows($q$update public.fin_months set undone_at = now() where id = 'd7000000-0000-0000-0000-0000000000f1'$q$) = 1);
select pg_temp.as_user('00000000-0000-0000-0000-0000000d70a3');
select t_fp('«Правит финансы» по-прежнему не отменяет распределение с долей совладельца (строка «Совладельцам»)',
  t_denied($q$update public.fin_months set undone_at = now() where id = 'd7000000-0000-0000-0000-0000000000f0'$q$));
reset role;

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
