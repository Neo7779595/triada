-- Конверты распределения (миграция 20261213030000_fin_envelopes).
-- Читать — кому открыты финансы с областью «все»; заводить и править — кто правит финансы с областью «все»;
-- конверт совладельца — ещё и тем, кому видны совладельцы (владелец, директор, «Расчёты с владельцами»);
-- остальным — только общая доля совладельцев без имён. Удалять — никто, кроме суперадмина (архив).
-- Совладелец и счёт — своего агентства; доли действующих конвертов — не больше 100%. Чужому триггер
-- не отвечает ничем, кроме отказа в правах (ни суммы долей, ни есть ли такой совладелец). Автора, дату и
-- статью ставит база. Перенос прежних долей — по тем же процентам, без повторов и без падений.
-- «Отказано» — только отказ в правах (42501); нарушение правил конверта — check_violation (23514).
--
-- Посчитано на бумаге. Агентство E1: совладельцы «NUR» и «Партнёр», счета «Карта» и «Резерв» (резервный).
--   Конверты владельца: NUR 10% (совладелец), Резерв 10% (счёт «Резерв»), Налоги 12% (на обороте),
--   Садака 2,5% (отдаётся) → сумма 34,5%; у E2 один конверт.
--   Доли: + Развитие 65,5% → ровно 100% — можно; ещё + 0,01% → отказ; в архиве Развитие → снова есть место;
--   + Подарки 500 000 в месяц; Налоги → 20%. Действующих у E1: NUR, Резерв, Налоги, Садака, Подарки = 5.
--   Смотрит финансы (без совладельцев): 4 (без NUR), общая доля совладельцев — 1 конверт, 10%.
--   Правит финансы (без совладельцев): Налоги → 15%, + Обучение 300 000; конверт совладельца — отказ.
--   Правит и видит совладельцев: 6 → + Партнёр 10% (свой совладелец) = 7; чужой совладелец — нарушение.
--   Без права на финансы, клиент, «свои проекты» — 0/0 и только отказ; владелец E2 — 0/1; суперадмин — 7/1.
-- Перенос (агентство E3): владельцам 20% (совладельцы 60 и 40), резерв 10% (резервный счёт есть),
--   благотворительность 5% (счёта-фонда нет) → А 12%, Б 8%, Резерв 10% на счёт, Благотворительность 5% на обороте;
--   резервный счёт берётся с назначением «резерв» («Фонд резерва»), а не просто помеченный резервным;
--   повторный перенос — 0 новых. Агентство E4: владельцам 10% на троих поровну → по 3,33% (вниз до сотых).
--   Агентство E5: владельцам 60% (один совладелец без имени), резерв 50%, благотворительность 10% →
--   «Совладелец» 60%, Резерв 40% на обороте (урезан до 100%), благотворительность 0 — не заводится.
--   Всего новых: 4 + 3 + 2 = 9.
create or replace function public.t_fe(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t_fe(text, boolean, text) to authenticated, anon;
create or replace function public.t_denied(q text) returns boolean language plpgsql as $$
begin execute q; return false; exception when insufficient_privilege then return true; when others then return false; end $$;
grant execute on function public.t_denied(text) to authenticated, anon;
create or replace function public.t_violates(q text) returns boolean language plpgsql as $$
begin execute q; return false; exception when check_violation then return true; when others then return false; end $$;
grant execute on function public.t_violates(text) to authenticated, anon;
create or replace function public.t_rows(q text) returns integer language plpgsql as $$
declare n integer; begin execute q; get diagnostics n = row_count; return n; end $$;
grant execute on function public.t_rows(text) to authenticated, anon;
truncate public._results;

insert into agencies values ('e1000000-0000-0000-0000-0000000000a1', 'E1'), ('e2000000-0000-0000-0000-0000000000a2', 'E2'),
  ('e3000000-0000-0000-0000-0000000000a3', 'E3'), ('e4000000-0000-0000-0000-0000000000a4', 'E4'), ('e5000000-0000-0000-0000-0000000000a5', 'E5');
insert into profiles (id, agency_id, role, full_name, permissions) values
  ('00000000-0000-0000-0000-0000000d00a1', 'e1000000-0000-0000-0000-0000000000a1', 'agency_owner', 'Владелец', '{}'),
  ('00000000-0000-0000-0000-0000000d00a2', 'e1000000-0000-0000-0000-0000000000a1', 'member', 'Смотрит финансы', '{"finance":{"view":true}}'),
  ('00000000-0000-0000-0000-0000000d00a3', 'e1000000-0000-0000-0000-0000000000a1', 'member', 'Правит финансы', '{"finance":{"view":true,"edit":true}}'),
  ('00000000-0000-0000-0000-0000000d00a4', 'e1000000-0000-0000-0000-0000000000a1', 'member', 'Без финансов', '{"projects":{"view":true}}'),
  ('00000000-0000-0000-0000-0000000d00a5', 'e1000000-0000-0000-0000-0000000000a1', 'client', 'Клиент', '{}'),
  ('00000000-0000-0000-0000-0000000d00a6', 'e1000000-0000-0000-0000-0000000000a1', 'member', 'Свои проекты', '{"finance":{"view":true,"edit":true},"projects":{"view":true,"scope":"assigned"}}'),
  ('00000000-0000-0000-0000-0000000d00a7', 'e1000000-0000-0000-0000-0000000000a1', 'member', 'Правит и видит совладельцев', '{"finance":{"view":true,"edit":true,"partners":true}}'),
  ('00000000-0000-0000-0000-0000000d00b1', 'e2000000-0000-0000-0000-0000000000a2', 'agency_owner', 'Чужой владелец', '{}'),
  ('00000000-0000-0000-0000-0000000d00b2', 'e2000000-0000-0000-0000-0000000000a2', 'superadmin', 'Супер', '{}');
insert into fin_owners (id, agency_id, name, share_pct) values
  ('e1000000-0000-0000-0000-00000000000a', 'e1000000-0000-0000-0000-0000000000a1', 'NUR', 50),
  ('e1000000-0000-0000-0000-00000000000b', 'e1000000-0000-0000-0000-0000000000a1', 'Партнёр', 50),
  ('e2000000-0000-0000-0000-00000000000a', 'e2000000-0000-0000-0000-0000000000a2', 'Чужой', 100);
insert into fin_accounts (id, agency_id, name, kind, is_reserve, purpose) values
  ('e1000000-0000-0000-0000-0000000000c1', 'e1000000-0000-0000-0000-0000000000a1', 'Карта', 'card', false, null),
  ('e1000000-0000-0000-0000-0000000000c2', 'e1000000-0000-0000-0000-0000000000a1', 'Резерв', 'card', true, 'reserve'),
  ('e2000000-0000-0000-0000-0000000000c1', 'e2000000-0000-0000-0000-0000000000a2', 'Касса', 'cash', false, null);
insert into fin_envelopes (agency_id, name, kind, pct) values ('e2000000-0000-0000-0000-0000000000a2', 'Развитие', 'keep', 20);

create or replace function pg_temp.seen() returns text language sql as $$
  select (select count(*) from public.fin_envelopes where agency_id = 'e1000000-0000-0000-0000-0000000000a1' and archived_at is null)::text || '/'
      || (select count(*) from public.fin_envelopes where agency_id = 'e2000000-0000-0000-0000-0000000000a2' and archived_at is null)::text $$;
create or replace function pg_temp.as_user(p uuid) returns void language sql as $$
  select set_config('request.jwt.claim.sub', p::text, false) $$;

set role authenticated;
-- ─── заводит владелец ───
select pg_temp.as_user('00000000-0000-0000-0000-0000000d00a1');
insert into public.fin_envelopes (agency_id, name, kind, pct, owner_id, sort) values ('e1000000-0000-0000-0000-0000000000a1', 'NUR', 'owner', 10, 'e1000000-0000-0000-0000-00000000000a', 0);
insert into public.fin_envelopes (agency_id, name, kind, pct, account_id, sort) values ('e1000000-0000-0000-0000-0000000000a1', 'Резерв', 'account', 10, 'e1000000-0000-0000-0000-0000000000c2', 1);
insert into public.fin_envelopes (agency_id, name, kind, pct, sort, category) values ('e1000000-0000-0000-0000-0000000000a1', 'Налоги', 'keep', 12, 2, '');
insert into public.fin_envelopes (agency_id, name, kind, pct, sort, color, created_by, created_at) values ('e1000000-0000-0000-0000-0000000000a1', '  Садака  ', 'give', 2.5, 3, '#9AD36B',
  '00000000-0000-0000-0000-0000000d00b1', '2000-01-01');
select t_fe('владелец заводит четыре конверта (совладелец, счёт, на обороте, отдаётся) и видит только свои — 4/0', pg_temp.seen() = '4/0', pg_temp.seen());
select t_fe('название без пробелов по краям: «Садака»; статья — название при заведении (Налоги, Садака)',
  exists (select 1 from public.fin_envelopes where name = 'Садака' and category = 'Садака')
  and exists (select 1 from public.fin_envelopes where name = 'Налоги' and category = 'Налоги'));
select t_fe('автора и дату заведения ставит база: подставленные «чужой владелец» и 2000 год не записались',
  (select created_by::text || ' ' || (created_at > '2020-01-01')::text from public.fin_envelopes where name = 'Садака')
  = '00000000-0000-0000-0000-0000000d00a1 true',
  (select created_by::text || ' ' || created_at::text from public.fin_envelopes where name = 'Садака'));

-- ─── правила конверта ───
select t_fe('доля и фиксированная сумма сразу — нельзя',
  t_violates($q$insert into public.fin_envelopes (agency_id, name, kind, pct, fixed) values ('e1000000-0000-0000-0000-0000000000a1', 'x', 'keep', 1, 100)$q$));
select t_fe('ни доли, ни суммы — нельзя',
  t_violates($q$insert into public.fin_envelopes (agency_id, name, kind) values ('e1000000-0000-0000-0000-0000000000a1', 'x', 'keep')$q$));
select t_fe('выплата без совладельца и перевод без счёта — нельзя',
  t_violates($q$insert into public.fin_envelopes (agency_id, name, kind, pct) values ('e1000000-0000-0000-0000-0000000000a1', 'x', 'owner', 1)$q$)
  and t_violates($q$insert into public.fin_envelopes (agency_id, name, kind, pct) values ('e1000000-0000-0000-0000-0000000000a1', 'x', 'account', 1)$q$));
select t_fe('совладелец и счёт другого агентства — нельзя',
  t_violates($q$insert into public.fin_envelopes (agency_id, name, kind, pct, owner_id) values ('e1000000-0000-0000-0000-0000000000a1', 'x', 'owner', 1, 'e2000000-0000-0000-0000-00000000000a')$q$)
  and t_violates($q$insert into public.fin_envelopes (agency_id, name, kind, pct, account_id) values ('e1000000-0000-0000-0000-0000000000a1', 'x', 'account', 1, 'e2000000-0000-0000-0000-0000000000c1')$q$));
select t_fe('пустое название, неизвестный вид, кривой цвет — нельзя',
  t_violates($q$insert into public.fin_envelopes (agency_id, name, kind, pct) values ('e1000000-0000-0000-0000-0000000000a1', '   ', 'keep', 1)$q$)
  and t_violates($q$insert into public.fin_envelopes (agency_id, name, kind, pct) values ('e1000000-0000-0000-0000-0000000000a1', 'x', 'magic', 1)$q$)
  and t_violates($q$insert into public.fin_envelopes (agency_id, name, kind, pct, color) values ('e1000000-0000-0000-0000-0000000000a1', 'x', 'keep', 1, 'red" onclick="x')$q$));
insert into public.fin_envelopes (agency_id, name, kind, pct, sort) values ('e1000000-0000-0000-0000-0000000000a1', 'Развитие', 'keep', 65.5, 4);
select t_fe('доли до ровно 100% — можно (34,5% + 65,5%)',
  (select sum(pct) from public.fin_envelopes where agency_id = 'e1000000-0000-0000-0000-0000000000a1' and archived_at is null) = 100);
select t_fe('сверх 100% — нельзя (+0,01%), и правкой доли тоже',
  t_violates($q$insert into public.fin_envelopes (agency_id, name, kind, pct) values ('e1000000-0000-0000-0000-0000000000a1', 'x', 'keep', 0.01)$q$)
  and t_violates($q$update public.fin_envelopes set pct = 13 where name = 'Налоги'$q$));
update public.fin_envelopes set archived_at = now() where name = 'Развитие' and agency_id = 'e1000000-0000-0000-0000-0000000000a1';
insert into public.fin_envelopes (agency_id, name, kind, fixed, sort) values ('e1000000-0000-0000-0000-0000000000a1', 'Подарки', 'give', 500000, 5);
select t_fe('снятый в архив конверт место освобождает; фиксированная сумма в доли не входит — 5 действующих',
  pg_temp.seen() = '5/0' and t_rows($q$update public.fin_envelopes set pct = 20 where name = 'Налоги'$q$) = 1, pg_temp.seen());
select t_fe('владелец конверт не удаляет (0 строк — снимают в архив)', t_rows($q$delete from public.fin_envelopes where name = 'Подарки'$q$) = 0);
update public.fin_envelopes set name = 'Налог УСН', category = 'Другое' where name = 'Налоги';
select t_fe('переименование статью не меняет: «Налог УСН» по-прежнему списывает расходы статьи «Налоги»',
  (select category from public.fin_envelopes where name = 'Налог УСН') = 'Налоги',
  (select category from public.fin_envelopes where name = 'Налог УСН'));
select t_fe('конверт в другое агентство правкой не переносится — отказ, и он остаётся в своём',
  t_denied($q$update public.fin_envelopes set agency_id = 'e2000000-0000-0000-0000-0000000000a2' where name = 'Налог УСН'$q$)
  and pg_temp.seen() = '5/0', pg_temp.seen());
update public.fin_envelopes set name = 'Налоги' where name = 'Налог УСН';

-- ─── остальные роли ───
select pg_temp.as_user('00000000-0000-0000-0000-0000000d00a2');
select t_fe('сотрудник с правом смотреть финансы видит конверты без совладельцев (4/0), но не заводит и не правит',
  pg_temp.seen() = '4/0' and not exists (select 1 from public.fin_envelopes where kind = 'owner')
  and t_denied($q$insert into public.fin_envelopes (agency_id, name, kind, pct) values ('e1000000-0000-0000-0000-0000000000a1', 'x', 'keep', 1)$q$)
  and t_rows($q$update public.fin_envelopes set pct = 1 where name = 'Налоги'$q$) = 0, pg_temp.seen());
select t_fe('ему же — общая доля совладельцев без имён: 1 конверт, 10%',
  (public.fin_env_owner_share()->>'n') = '1' and (public.fin_env_owner_share()->>'pct')::numeric = 10, public.fin_env_owner_share()::text);
select pg_temp.as_user('00000000-0000-0000-0000-0000000d00a3');
select t_fe('сотрудник с правом править финансы заводит конверт и правит долю',
  t_rows($q$update public.fin_envelopes set pct = 15 where name = 'Налоги'$q$) = 1
  and t_rows($q$insert into public.fin_envelopes (agency_id, name, kind, fixed) values ('e1000000-0000-0000-0000-0000000000a1', 'Обучение', 'keep', 300000)$q$) = 1);
select t_fe('правящему без «Расчётов с владельцами» конверт совладельца не завести и не поправить, даже со своим совладельцем',
  t_denied($q$insert into public.fin_envelopes (agency_id, name, kind, pct, owner_id) values ('e1000000-0000-0000-0000-0000000000a1', 'x', 'owner', 1, 'e1000000-0000-0000-0000-00000000000b')$q$)
  and t_rows($q$update public.fin_envelopes set pct = 1 where kind = 'owner'$q$) = 0);
select pg_temp.as_user('00000000-0000-0000-0000-0000000d00a7');
select t_fe('правящий с «Расчётами с владельцами» видит все 6 и заводит конверт своему совладельцу (7)',
  pg_temp.seen() = '6/0'
  and t_rows($q$insert into public.fin_envelopes (agency_id, name, kind, pct, owner_id) values ('e1000000-0000-0000-0000-0000000000a1', 'Партнёр', 'owner', 10, 'e1000000-0000-0000-0000-00000000000b')$q$) = 1
  and pg_temp.seen() = '7/0', pg_temp.seen());
select t_fe('ему же чужой совладелец — нарушение правил конверта',
  t_violates($q$insert into public.fin_envelopes (agency_id, name, kind, pct, owner_id) values ('e1000000-0000-0000-0000-0000000000a1', 'x', 'owner', 1, 'e2000000-0000-0000-0000-00000000000a')$q$));
select pg_temp.as_user('00000000-0000-0000-0000-0000000d00a4');
select t_fe('сотрудник без права на финансы — ничего, и общей доли совладельцев тоже', pg_temp.seen() = '0/0'
  and t_denied($q$insert into public.fin_envelopes (agency_id, name, kind, pct) values ('e1000000-0000-0000-0000-0000000000a1', 'x', 'keep', 1)$q$)
  and public.fin_env_owner_share() is null, pg_temp.seen());
select pg_temp.as_user('00000000-0000-0000-0000-0000000d00a5');
select t_fe('клиент — ничего: запись в 100% и со своим совладельцем — только отказ, без суммы долей и без «из другого агентства»',
  pg_temp.seen() = '0/0'
  and t_denied($q$insert into public.fin_envelopes (agency_id, name, kind, pct) values ('e1000000-0000-0000-0000-0000000000a1', 'x', 'keep', 100)$q$)
  and t_denied($q$insert into public.fin_envelopes (agency_id, name, kind, pct, owner_id) values ('e1000000-0000-0000-0000-0000000000a1', 'x', 'owner', 1, 'e1000000-0000-0000-0000-00000000000a')$q$)
  and t_denied($q$insert into public.fin_envelopes (agency_id, name, kind, pct, owner_id) values ('e1000000-0000-0000-0000-0000000000a1', 'x', 'owner', 1, 'e2000000-0000-0000-0000-00000000000a')$q$), pg_temp.seen());
select pg_temp.as_user('00000000-0000-0000-0000-0000000d00a6');
select t_fe('«свои проекты» с правом на финансы — не видит и не правит (агентское), запись в 100% — только отказ',
  pg_temp.seen() = '0/0'
  and t_denied($q$insert into public.fin_envelopes (agency_id, name, kind, pct) values ('e1000000-0000-0000-0000-0000000000a1', 'x', 'keep', 100)$q$)
  and t_rows($q$update public.fin_envelopes set pct = 1$q$) = 0 and public.fin_env_owner_share() is null, pg_temp.seen());
select pg_temp.as_user('00000000-0000-0000-0000-0000000d00b1');
select t_fe('владелец другого агентства видит только своё (0/1); в чужое — только отказ, без суммы и без проверки совладельца',
  pg_temp.seen() = '0/1'
  and t_denied($q$insert into public.fin_envelopes (agency_id, name, kind, pct) values ('e1000000-0000-0000-0000-0000000000a1', 'x', 'keep', 100)$q$)
  and t_denied($q$insert into public.fin_envelopes (agency_id, name, kind, pct, owner_id) values ('e1000000-0000-0000-0000-0000000000a1', 'x', 'owner', 1, 'e1000000-0000-0000-0000-00000000000a')$q$)
  and t_rows($q$update public.fin_envelopes set pct = 1 where agency_id = 'e1000000-0000-0000-0000-0000000000a1'$q$) = 0, pg_temp.seen());
select pg_temp.as_user('00000000-0000-0000-0000-0000000d00b2');
select t_fe('суперадмин видит всё (7/1)', pg_temp.seen() = '7/1', pg_temp.seen());
select pg_temp.as_user('00000000-0000-0000-0000-0000000d00a1');
select t_fe('глазами владельца после всех: Налоги 15%, 7 действующих конвертов',
  (select pct from public.fin_envelopes where name = 'Налоги') = 15 and pg_temp.seen() = '7/0', pg_temp.seen());
reset role;

set role anon; select set_config('request.jwt.claim.sub', '', false);
select t_fe('аноним не читает и не пишет конверты и не спрашивает общую долю',
  t_denied($q$select count(*) from public.fin_envelopes$q$)
  and t_denied($q$insert into public.fin_envelopes (agency_id, name, kind, pct) values ('e1000000-0000-0000-0000-0000000000a1', 'x', 'keep', 1)$q$)
  and t_denied($q$select public.fin_env_owner_share()$q$));
reset role;

-- ─── перенос прежних долей ───
insert into fin_owners (id, agency_id, name, share_pct) values
  ('e3000000-0000-0000-0000-00000000000a', 'e3000000-0000-0000-0000-0000000000a3', 'А', 60),
  ('e3000000-0000-0000-0000-00000000000b', 'e3000000-0000-0000-0000-0000000000a3', 'Б', 40),
  ('e4000000-0000-0000-0000-00000000000a', 'e4000000-0000-0000-0000-0000000000a4', 'Один', 1),
  ('e4000000-0000-0000-0000-00000000000b', 'e4000000-0000-0000-0000-0000000000a4', 'Два', 1),
  ('e4000000-0000-0000-0000-00000000000c', 'e4000000-0000-0000-0000-0000000000a4', 'Три', 1),
  ('e5000000-0000-0000-0000-00000000000a', 'e5000000-0000-0000-0000-0000000000a5', '   ', 1);
insert into fin_accounts (id, agency_id, name, kind, is_reserve, purpose, sort) values
  ('e3000000-0000-0000-0000-0000000000c2', 'e3000000-0000-0000-0000-0000000000a3', 'Резерв', 'card', true, null, 1),
  ('e3000000-0000-0000-0000-0000000000c3', 'e3000000-0000-0000-0000-0000000000a3', 'Фонд резерва', 'card', false, 'reserve', 5);
-- E5 (60 + 50 + 10 = 120%) — настройки, каких боевая база не примет (fin_settings_pct_chk, 20261214010000): переносу
-- всё равно нельзя выдать больше 100%. Записываем их как старые данные — без проверки, и возвращаем её (NOT VALID: для новых строк действует).
alter table public.fin_settings drop constraint if exists fin_settings_pct_chk;
insert into fin_settings (agency_id, owners_pct, reserve_pct, charity_pct) values
  ('e3000000-0000-0000-0000-0000000000a3', 20, 10, 5), ('e4000000-0000-0000-0000-0000000000a4', 10, 0, 0),
  ('e1000000-0000-0000-0000-0000000000a1', 50, 50, 0), ('e5000000-0000-0000-0000-0000000000a5', 60, 50, 10);
alter table public.fin_settings add constraint fin_settings_pct_chk check (reserve_pct >= 0 and charity_pct >= 0 and owners_pct >= 0
  and reserve_pct + charity_pct + owners_pct <= 100) not valid;
select t_fe('перенос: E3, E4, E5 получают конверты (4 + 3 + 2 = 9), у E1 конверты уже есть — не трогаем', public.fin_envelopes_seed() = 9);
select t_fe('E3: А 12%, Б 8% (владельцам 20% по долям 60/40), Резерв 10% на счёт с назначением «резерв», Благотворительность 5% на обороте',
  (select string_agg(name || ':' || kind || ':' || pct::text || ':' || coalesce(account_id::text, owner_id::text, '-'), ',' order by sort)
     from public.fin_envelopes where agency_id = 'e3000000-0000-0000-0000-0000000000a3')
  = 'А:owner:12.00:e3000000-0000-0000-0000-00000000000a,Б:owner:8.00:e3000000-0000-0000-0000-00000000000b,Резерв:account:10.00:e3000000-0000-0000-0000-0000000000c3,Благотворительность:keep:5.00:-',
  (select string_agg(name || ':' || kind || ':' || pct::text || ':' || coalesce(account_id::text, owner_id::text, '-'), ',' order by sort) from public.fin_envelopes where agency_id = 'e3000000-0000-0000-0000-0000000000a3'));
select t_fe('E4: 10% на троих поровну — по 3,33% (округление вниз, в сумме не больше 10%)',
  (select string_agg(pct::text, ',' order by sort) from public.fin_envelopes where agency_id = 'e4000000-0000-0000-0000-0000000000a4') = '3.33,3.33,3.33');
select t_fe('E5: совладелец без имени — «Совладелец» 60%, резерв урезан до 40% (на обороте), благотворительности места нет',
  (select string_agg(name || ':' || kind || ':' || pct::text, ',' order by sort) from public.fin_envelopes where agency_id = 'e5000000-0000-0000-0000-0000000000a5')
  = 'Совладелец:owner:60.00,Резерв:keep:40.00',
  (select string_agg(name || ':' || kind || ':' || pct::text, ',' order by sort) from public.fin_envelopes where agency_id = 'e5000000-0000-0000-0000-0000000000a5'));
select t_fe('повторный перенос — ни одного нового конверта', public.fin_envelopes_seed() = 0);
select t_fe('вошедший перенос сам не запускает', not has_function_privilege('authenticated', 'public.fin_envelopes_seed()', 'execute'));

-- старые данные E5 убираем и проверку настроек снова делаем проверенной: дальше заглушка — как боевая база
reset role;
delete from public.fin_settings where agency_id = 'e5000000-0000-0000-0000-0000000000a5';
alter table public.fin_settings validate constraint fin_settings_pct_chk;
select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
