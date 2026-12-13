-- Конверты распределения прибыли (этап 4а простого экрана «Финансы», макет «Финансы v2», согласовано 2026-12-13).
--
-- Было: три жёсткие доли в fin_settings — владельцам (делится между совладельцами по их долям), в резерв,
-- на благотворительность; остальное — «активный баланс».
-- Стало: агентство само заводит конверты — свои названия и доли («NUR 10%», «Налоги 12%», «Садака 2,5%»):
--   owner   — выплата совладельцу (fin_owners), операция «изъятие собственника» при распределении;
--   account — копится на отдельном счёте (fin_accounts), перевод при распределении;
--   keep    — копится на обороте: деньги не двигаются, но отложены (вычитаются из «свободно»);
--             тратится расходом своей статьи (category — название конверта при заведении; переименование
--             статью не меняет, иначе прошлые траты перестали бы списываться и «накоплено» выросло бы);
--   give    — отдаётся (садака, подарки): при распределении — расход своей статьи с month_close_id. Это доля
--             прибыли, а не затрата: в прибыль месяца такой расход не входит (как и выплата совладельцу).
--   Доля — процент от прибыли к распределению или фиксированная сумма в месяц (ровно одно из двух).
--   Что не попало ни в один конверт — остаётся в работе.
-- Права — как у настроек финансов после 20261213010000: читать — кому открыты финансы с областью «все»;
-- заводить и править — кто правит финансы с областью «все»; удалять — только суперадмин (конверт снимают
-- в архив: закрытые месяцы ссылаются на него по номеру). Клиент, без права на финансы, «свои проекты»,
-- чужое агентство, аноним — ничего. Конверты совладельцев (kind = owner) — ещё и только тем, кому видны
-- совладельцы (can_see_owners: владелец, директор, право «Расчёты с владельцами»), как fin_owners.
-- Остальным с правом на финансы — только общая доля совладельцев без имён (fin_env_owner_share), чтобы
-- «распределяется / остаётся в работе» у них сходилось.
-- Целостность (триггер, security definer): сначала права — те же, что в политиках, иначе триггер,
-- который срабатывает раньше проверки политики, выдавал бы чужому сумму долей и наличие совладельцев;
-- затем совладелец и счёт конверта — из того же агентства; доли действующих конвертов агентства в сумме
-- не больше 100% (под замком агентства — две одновременные записи не проскочат вместе); автора, дату
-- заведения и статью ставит база, клиент их не выбирает.
-- Перенос: агентства с настройками долей (fin_settings) и без конвертов получают конверты с теми же
-- процентами — владельцы (owners_pct × доля совладельца, с округлением вниз до сотых), резерв (на счёт
-- с назначением «резерв», иначе на резервный, а если нет — копится на обороте), благотворительность
-- (на счёт-фонд или на обороте). Доли сверх 100% урезаются, пустое имя совладельца — «Совладелец»:
-- перенос не роняет миграцию. На 2026-12-13 ни у одного агентства долей нет.
-- Повторный запуск безопасен. Откат: supabase/rollback/20261213030000_fin_envelopes.down.sql.
begin;
set local lock_timeout = '3s';

create table if not exists public.fin_envelopes (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  name text not null,
  kind text not null,
  pct numeric(5,2),
  fixed bigint,
  owner_id uuid references public.fin_owners(id),
  account_id uuid references public.fin_accounts(id),
  color text,
  sort integer not null default 0,
  archived_at timestamptz,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  category text,
  constraint fin_env_name check (length(btrim(name)) between 1 and 60),
  constraint fin_env_kind check (kind in ('owner', 'account', 'keep', 'give')),
  constraint fin_env_pct check (pct is null or (pct > 0 and pct <= 100)),
  constraint fin_env_fixed check (fixed is null or fixed > 0),
  constraint fin_env_amount check ((pct is null) <> (fixed is null)),
  constraint fin_env_category check (category is null or length(category) between 1 and 60),
  constraint fin_env_color check (color is null or color ~ '^#[0-9A-Fa-f]{6}$'),
  constraint fin_env_target check (
    (kind = 'owner' and owner_id is not null and account_id is null)
    or (kind = 'account' and account_id is not null and owner_id is null)
    or (kind in ('keep', 'give') and owner_id is null and account_id is null))
);
alter table public.fin_envelopes add column if not exists category text;
create index if not exists fin_env_agency on public.fin_envelopes (agency_id) where archived_at is null;

/* Права (как в политиках) → совладелец и счёт своего агентства → доли не больше 100% → автор, дата, статья.
   Security definer: проверять надо и то, что правящему не видно (чужого совладельца, скрытые доли). */
create or replace function public.fin_env_check() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare total numeric;
begin
  -- вошедший (не перенос из миграции, не суперадмин) — только в своё агентство и с правом править финансы
  -- с областью «все»; конверт совладельца — ещё и с правом видеть совладельцев (и до правки, и после)
  if auth.uid() is not null and not public.is_super() then
    if new.agency_id is distinct from public.my_agency() or not public.can_edit('finance') or not public.rls_scope_all()
       or (new.kind = 'owner' and not public.can_see_owners()) then
      raise exception 'Нет прав на конверты' using errcode = 'insufficient_privilege';
    end if;
    if tg_op = 'UPDATE' then
      if old.kind = 'owner' and not public.can_see_owners() then
        raise exception 'Нет прав на конверты' using errcode = 'insufficient_privilege';
      end if;
    end if;
  end if;
  new.name := btrim(new.name);
  new.updated_at := now();
  if tg_op = 'INSERT' then
    new.created_by := coalesce(auth.uid(), new.created_by);
    new.created_at := now();
    new.category := left(coalesce(nullif(btrim(new.category), ''), new.name), 60);
  else
    new.agency_id := old.agency_id;
    new.created_by := old.created_by;
    new.created_at := old.created_at;
    new.category := old.category;
  end if;
  if new.owner_id is not null and not exists (select 1 from public.fin_owners o where o.id = new.owner_id and o.agency_id = new.agency_id) then
    raise exception 'Совладелец конверта — из другого агентства' using errcode = 'check_violation';
  end if;
  if new.account_id is not null and not exists (select 1 from public.fin_accounts a where a.id = new.account_id and a.agency_id = new.agency_id) then
    raise exception 'Счёт конверта — из другого агентства' using errcode = 'check_violation';
  end if;
  if new.archived_at is null and new.pct is not null then
    perform pg_advisory_xact_lock(hashtext('fin_envelopes:' || new.agency_id::text));
    select coalesce(sum(e.pct), 0) into total from public.fin_envelopes e
     where e.agency_id = new.agency_id and e.archived_at is null and e.pct is not null and e.id <> new.id;
    if total + new.pct > 100 then
      raise exception 'Доли конвертов в сумме больше 100%% (уже %, этот %)', total, new.pct using errcode = 'check_violation';
    end if;
  end if;
  return new;
end $$;
revoke all on function public.fin_env_check() from public, anon, authenticated;
drop trigger if exists fin_env_check_trg on public.fin_envelopes;
create trigger fin_env_check_trg before insert or update on public.fin_envelopes
  for each row execute function public.fin_env_check();

alter table public.fin_envelopes enable row level security;
drop policy if exists fin_env_read on public.fin_envelopes;
drop policy if exists fin_env_insert on public.fin_envelopes;
drop policy if exists fin_env_update on public.fin_envelopes;
drop policy if exists fin_env_super_all on public.fin_envelopes;
create policy fin_env_read on public.fin_envelopes for select to authenticated
  using (agency_id = (select public.my_agency()) and (select public.can_view('finance')) and (select public.rls_scope_all())
         and (kind <> 'owner' or (select public.can_see_owners())));
create policy fin_env_insert on public.fin_envelopes for insert to authenticated
  with check (agency_id = (select public.my_agency()) and (select public.can_edit('finance')) and (select public.rls_scope_all())
              and (kind <> 'owner' or (select public.can_see_owners())));
create policy fin_env_update on public.fin_envelopes for update to authenticated
  using (agency_id = (select public.my_agency()) and (select public.can_edit('finance')) and (select public.rls_scope_all())
         and (kind <> 'owner' or (select public.can_see_owners())))
  with check (agency_id = (select public.my_agency()) and (select public.can_edit('finance')) and (select public.rls_scope_all())
              and (kind <> 'owner' or (select public.can_see_owners())));
create policy fin_env_super_all on public.fin_envelopes for all to authenticated
  using ((select public.is_super())) with check ((select public.is_super()));

/* правила складываются через «или»: любое забытое правило снова открыло бы таблицу */
do $$
declare extra text;
begin
  select string_agg(policyname, ', ') into extra from pg_policies
   where schemaname = 'public' and tablename = 'fin_envelopes'
     and policyname not in ('fin_env_read', 'fin_env_insert', 'fin_env_update', 'fin_env_super_all');
  if extra is not null then
    raise exception 'fin_envelopes: есть другие правила доступа (%), разберитесь до применения', extra;
  end if;
end $$;

revoke all on public.fin_envelopes from anon;
revoke truncate, references, trigger on public.fin_envelopes from authenticated;
grant select, insert, update on public.fin_envelopes to authenticated;

/* Общая доля совладельцев без имён — тем, кому открыты финансы агентства, но не совладельцы: без неё
   «распределяется / остаётся в работе» и фиксированные суммы у них считались бы без этой доли. */
create or replace function public.fin_env_owner_share() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select case when public.my_agency() is not null and public.can_view('finance') and public.rls_scope_all() then
    (select jsonb_build_object('n', count(*), 'pct', coalesce(sum(e.pct), 0), 'fixed', coalesce(sum(e.fixed), 0), 'sort', min(e.sort))
       from public.fin_envelopes e where e.agency_id = public.my_agency() and e.kind = 'owner' and e.archived_at is null)
  end $$;
revoke all on function public.fin_env_owner_share() from public, anon;
grant execute on function public.fin_env_owner_share() to authenticated;

/* Перенос прежних долей в конверты — только агентствам без конвертов; вызывает миграция (и тест). */
create or replace function public.fin_envelopes_seed() returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare s record; o record; acc uuid; owsum numeric; n integer := 0; k integer; tot numeric; p numeric;
begin
  for s in select * from public.fin_settings st
            where not exists (select 1 from public.fin_envelopes e where e.agency_id = st.agency_id) loop
    k := 0; tot := 0;
    if coalesce(s.owners_pct, 0) > 0 then
      select coalesce(sum(share_pct), 0) into owsum from public.fin_owners
       where agency_id = s.agency_id and archived_at is null and coalesce(share_pct, 0) > 0;
      if owsum > 0 then
        for o in select * from public.fin_owners where agency_id = s.agency_id and archived_at is null and coalesce(share_pct, 0) > 0
                  order by sort, name loop
          p := least(floor(s.owners_pct * o.share_pct / owsum * 100) / 100, 100 - tot);
          if p > 0 then
            insert into public.fin_envelopes (agency_id, name, kind, pct, owner_id, sort)
              values (s.agency_id, coalesce(nullif(left(btrim(o.name), 60), ''), 'Совладелец'), 'owner', p, o.id, k);
            k := k + 1; n := n + 1; tot := tot + p;
          end if;
        end loop;
      end if;
    end if;
    p := least(coalesce(s.reserve_pct, 0), 100 - tot);
    if p > 0 then
      acc := null;
      select a.id into acc from public.fin_accounts a where a.agency_id = s.agency_id and a.archived_at is null
         and (a.purpose = 'reserve' or a.is_reserve) order by (a.purpose = 'reserve') desc nulls last, a.sort, a.id limit 1;
      insert into public.fin_envelopes (agency_id, name, kind, pct, account_id, sort)
        values (s.agency_id, 'Резерв', case when acc is null then 'keep' else 'account' end, p, acc, k);
      k := k + 1; n := n + 1; tot := tot + p;
    end if;
    p := least(coalesce(s.charity_pct, 0), 100 - tot);
    if p > 0 then
      acc := null;
      select a.id into acc from public.fin_accounts a where a.agency_id = s.agency_id and a.archived_at is null
         and a.purpose = 'charity' order by a.sort, a.id limit 1;
      insert into public.fin_envelopes (agency_id, name, kind, pct, account_id, sort)
        values (s.agency_id, 'Благотворительность', case when acc is null then 'keep' else 'account' end, p, acc, k);
      k := k + 1; n := n + 1; tot := tot + p;
    end if;
  end loop;
  return n;
end $$;
revoke all on function public.fin_envelopes_seed() from public, anon, authenticated;
select public.fin_envelopes_seed();

commit;
