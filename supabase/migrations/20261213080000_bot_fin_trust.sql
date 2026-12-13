-- Деньги в Telegram — только с Telegram, который человек подтвердил сам (аудит 2026-12-13).
--
-- Бот отвечает о деньгах агентства владельцу и директору с правом на финансы. Telegram к профилю привязывают
-- кодом EMP-XXXX, а этот код видят коллеги: пока у владельца или директора Telegram не привязан, коллега мог
-- привязать к его профилю свой — и читать финансы через бота. Одной кнопки «подтвердить» мало: человек
-- нажал бы её, не зная, что к его профилю привязан чужой Telegram. Поэтому подтверждение — одноразовым кодом:
--   кабинет (вход своим паролем) выдаёт код FIN-XXXXXXXXXX на 10 минут — bot_fin_trust_code();
--   человек отправляет его боту из своего Telegram; бот (ключ службы) — bot_fin_trust_redeem(код, отправитель):
--   подтверждается, только если отправитель — тот самый Telegram, что привязан к профилю. Чужой Telegram
--   кода не получит (нужен вход в кабинет), а свой при чужой привязке — получит отказ «привязан другой».
--   bot_fin_trust(profile_id, tg_user_id, confirmed_at) — подтверждённый Telegram;
--   смена или снятие привязки (/stop, руководитель) — подтверждение и код удаляются (триггер на profiles);
--   bot_fin_trust_off() — выключить; bot_fin_trust_state() — {can, linked, tg_name, tg_tail, trusted} для кабинета (@имя или хвост номера: «это вы?»).
-- Таблицы читает и пишет только база и бот. Повторный запуск не падает.
begin;
set local lock_timeout = '3s';

create table if not exists public.bot_fin_trust (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  tg_user_id text not null,
  confirmed_at timestamptz not null default now());
create table if not exists public.bot_fin_trust_code (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  code text not null unique,
  expires_at timestamptz not null);
alter table public.bot_fin_trust enable row level security;
alter table public.bot_fin_trust_code enable row level security;
revoke all on public.bot_fin_trust, public.bot_fin_trust_code from anon, authenticated;
drop function if exists public.bot_fin_trust_me();

-- финансы агентства целиком: как чтение fin_ops (can_view + область «все») и совладельцы (can_see_owners)
create or replace function public.bot_fin_trust_can() returns boolean language sql stable security definer
set search_path to 'public' as $$
  select coalesce(public.can_view('finance'), false) and coalesce(public.rls_scope_all(), false) and coalesce(public.can_see_owners(), false)
$$;
revoke all on function public.bot_fin_trust_can() from public, anon, authenticated;

create or replace function public.bot_fin_trust_code() returns jsonb language plpgsql security definer
set search_path to 'public' as $$
declare t text; c text; e timestamptz := now() + interval '10 minutes';
begin
  if auth.uid() is null then raise exception 'Войдите в кабинет' using errcode = '42501'; end if;
  if not public.bot_fin_trust_can() then raise exception 'Деньги агентства в Telegram — владельцу и директору с правом на финансы' using errcode = '42501'; end if;
  select tg_user_id into t from public.profiles where id = auth.uid() and archived_at is null;
  if t is null or btrim(t) = '' then raise exception 'Сначала привяжите Telegram' using errcode = '22023'; end if;
  c := 'FIN-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
  insert into public.bot_fin_trust_code (profile_id, code, expires_at) values (auth.uid(), c, e)
    on conflict (profile_id) do update set code = excluded.code, expires_at = excluded.expires_at;
  return jsonb_build_object('code', c, 'expires_at', e);
end $$;

/* Только бот (ключ службы): код + Telegram отправителя. Ответ: ok | expired | not_found | other_tg | no_right */
create or replace function public.bot_fin_trust_redeem(p_code text, p_tg text) returns text language plpgsql security definer
set search_path to 'public' as $$
declare r record; p record;
begin
  select * into r from public.bot_fin_trust_code where code = upper(btrim(coalesce(p_code, ''))) for update;
  if not found then return 'not_found'; end if;
  if r.expires_at < now() then delete from public.bot_fin_trust_code where profile_id = r.profile_id; return 'expired'; end if;
  select id, role, is_director, permissions, tg_user_id, archived_at into p from public.profiles where id = r.profile_id;
  if p.id is null or p.archived_at is not null
     or not (p.role in ('agency_owner', 'superadmin') or (coalesce(p.is_director, false) and coalesce((p.permissions #>> '{finance,view}')::boolean, false)))
  then delete from public.bot_fin_trust_code where profile_id = r.profile_id; return 'no_right'; end if;
  if p.tg_user_id is null or p.tg_user_id <> btrim(coalesce(p_tg, '')) then
    -- код сгорает и здесь: человек, увидевший «привязан другой», может переслать его «за помощью»
    delete from public.bot_fin_trust_code where profile_id = r.profile_id; return 'other_tg'; end if;
  insert into public.bot_fin_trust (profile_id, tg_user_id, confirmed_at) values (p.id, p.tg_user_id, now())
    on conflict (profile_id) do update set tg_user_id = excluded.tg_user_id, confirmed_at = excluded.confirmed_at;
  delete from public.bot_fin_trust_code where profile_id = p.id;
  return 'ok';
end $$;
revoke all on function public.bot_fin_trust_redeem(text, text) from public, anon, authenticated;
grant execute on function public.bot_fin_trust_redeem(text, text) to service_role;

create or replace function public.bot_fin_trust_off() returns boolean language plpgsql security definer
set search_path to 'public' as $$
begin
  if auth.uid() is null then raise exception 'Войдите в кабинет' using errcode = '42501'; end if;
  delete from public.bot_fin_trust where profile_id = auth.uid();
  delete from public.bot_fin_trust_code where profile_id = auth.uid();
  return true;
end $$;

create or replace function public.bot_fin_trust_state() returns jsonb language sql stable security definer
set search_path to 'public' as $$
  select jsonb_build_object(
    'can', public.bot_fin_trust_can(),
    'linked', nullif(btrim(coalesce(p.tg_user_id, '')), '') is not null,
    'tg_tail', case when nullif(btrim(coalesce(p.tg_user_id, '')), '') is null then null else right(btrim(p.tg_user_id), 4) end,
    'tg_name', nullif(btrim(coalesce(to_jsonb(p)->>'tg_username', '')), ''),
    'trusted', exists (select 1 from public.bot_fin_trust b where b.profile_id = p.id and b.tg_user_id = p.tg_user_id))
  from public.profiles p where p.id = auth.uid()
$$;

revoke all on function public.bot_fin_trust_code(), public.bot_fin_trust_off(), public.bot_fin_trust_state() from public, anon;
grant execute on function public.bot_fin_trust_code(), public.bot_fin_trust_off(), public.bot_fin_trust_state() to authenticated;

-- сменили или сняли Telegram — подтверждение и выданный код больше не действуют
create or replace function public.bot_fin_trust_tg_changed() returns trigger language plpgsql security definer
set search_path to 'public' as $$
begin
  if new.tg_user_id is distinct from old.tg_user_id then
    delete from public.bot_fin_trust where profile_id = new.id;
    delete from public.bot_fin_trust_code where profile_id = new.id;
  end if;
  return null;
end $$;
revoke all on function public.bot_fin_trust_tg_changed() from public, anon, authenticated;
-- без списка колонок: отвязку при архивировании делает BEFORE-триггер (profile_on_archive_revoke_tg), а «after update of
-- tg_user_id» срабатывает, только если колонка стоит в SET самого запроса
drop trigger if exists bot_fin_trust_tg_changed_trg on public.profiles;
create trigger bot_fin_trust_tg_changed_trg after update on public.profiles
  for each row when (old.tg_user_id is distinct from new.tg_user_id) execute function public.bot_fin_trust_tg_changed();

commit;
