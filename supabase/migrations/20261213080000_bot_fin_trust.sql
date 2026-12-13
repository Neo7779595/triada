-- Деньги в Telegram — только с подтверждённого Telegram (аудит 2026-12-13).
--
-- Бот отвечает владельцу и директору о деньгах агентства. Telegram к профилю привязывают кодом EMP-XXXX,
-- а этот код видят коллеги (профили агентства читает каждый сотрудник). Пока у владельца или директора
-- Telegram не привязан, коллега мог привязать к его профилю свой — и читать через бота все финансы.
-- Поэтому о деньгах бот говорит только с тем Telegram, который сам человек подтвердил в кабинете,
-- войдя своим паролем:
--   bot_fin_trust(profile_id, tg_user_id, confirmed_at) — какой Telegram подтверждён. Сменился Telegram
--     (/stop и привязка другого) — запись больше не совпадает, бот снова просит подтвердить.
--   bot_fin_trust_me()    — подтвердить свой нынешний Telegram (тем, кому открыты финансы агентства целиком);
--   bot_fin_trust_off()   — выключить;
--   bot_fin_trust_state() — {linked, trusted, can} для кабинета.
-- Таблицу читает и пишет только база и бот (ключ службы). Повторный запуск не падает.
begin;
set local lock_timeout = '3s';

create table if not exists public.bot_fin_trust (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  tg_user_id text not null,
  confirmed_at timestamptz not null default now());
alter table public.bot_fin_trust enable row level security;
revoke all on public.bot_fin_trust from anon, authenticated;

-- финансы агентства целиком: как чтение fin_ops (can_view + область «все») и совладельцы (can_see_owners)
create or replace function public.bot_fin_trust_can() returns boolean language sql stable security definer
set search_path to 'public' as $$
  select coalesce(public.can_view('finance'), false) and coalesce(public.rls_scope_all(), false) and coalesce(public.can_see_owners(), false)
$$;
revoke all on function public.bot_fin_trust_can() from public, anon, authenticated;

create or replace function public.bot_fin_trust_me() returns boolean language plpgsql security definer
set search_path to 'public' as $$
declare t text;
begin
  if auth.uid() is null then raise exception 'Войдите в кабинет' using errcode = '42501'; end if;
  if not public.bot_fin_trust_can() then raise exception 'Деньги агентства в Telegram — владельцу и директору с правом на финансы' using errcode = '42501'; end if;
  select tg_user_id into t from public.profiles where id = auth.uid() and archived_at is null;
  if t is null or btrim(t) = '' then raise exception 'Сначала привяжите Telegram' using errcode = '22023'; end if;
  insert into public.bot_fin_trust (profile_id, tg_user_id, confirmed_at) values (auth.uid(), t, now())
    on conflict (profile_id) do update set tg_user_id = excluded.tg_user_id, confirmed_at = excluded.confirmed_at;
  return true;
end $$;

create or replace function public.bot_fin_trust_off() returns boolean language plpgsql security definer
set search_path to 'public' as $$
begin
  if auth.uid() is null then raise exception 'Войдите в кабинет' using errcode = '42501'; end if;
  delete from public.bot_fin_trust where profile_id = auth.uid();
  return true;
end $$;

create or replace function public.bot_fin_trust_state() returns jsonb language sql stable security definer
set search_path to 'public' as $$
  select jsonb_build_object(
    'can', public.bot_fin_trust_can(),
    'linked', coalesce(nullif(btrim(p.tg_user_id), ''), null) is not null,
    'trusted', exists (select 1 from public.bot_fin_trust b where b.profile_id = p.id and b.tg_user_id = p.tg_user_id))
  from public.profiles p where p.id = auth.uid()
$$;

revoke all on function public.bot_fin_trust_me(), public.bot_fin_trust_off(), public.bot_fin_trust_state() from public, anon;
grant execute on function public.bot_fin_trust_me(), public.bot_fin_trust_off(), public.bot_fin_trust_state() to authenticated;

commit;
