-- Перенос события: участникам — сообщение в Telegram, что перенесли и на какое время.
--
-- Правка времени кладёт в очередь прежнее время и тех, кто уже был в событии. Отправка — раз в минуту и не раньше
-- чем через 15 секунд после последней правки: за это время перенос можно вернуть, а несколько правок подряд
-- сливаются в одно сообщение. Вернули как было — очередь пустеет, никому ничего не уходит.
-- Кого только что добавили, того в списке нет: ему приходит «назначена» с новым временем (_booking_member_notify_new).
-- Кто перенёс сам — не получает.
--
-- ПОРЯДОК ВЫПУСКА: сначала функция booking-notify, понимающая moved, потом эта миграция.

begin;

create table if not exists public._booking_moves (
  booking_id uuid primary key references public.bookings(id) on delete cascade,
  old_start  timestamptz not null,
  old_end    timestamptz not null,
  old_all    boolean not null default false,
  members    uuid[] not null,
  moved_by   uuid,
  at         timestamptz not null default now()
);
comment on table public._booking_moves is 'Очередь сообщений о переносе событий: прежнее время и участники на момент переноса. Пишет триггер bookings, забирает booking_moves_sweep()';
alter table public._booking_moves enable row level security;      -- политик нет: кабинету она не нужна
revoke all on public._booking_moves from public, anon, authenticated;

create or replace function public._booking_move_queue() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare who uuid[];
begin
  select array_agg(member_id) into who from public.booking_members where booking_id = new.id;
  if who is null then return null; end if;
  insert into public._booking_moves as q (booking_id, old_start, old_end, old_all, members, moved_by)
  values (new.id, old.starts_at, old.ends_at, coalesce(old.all_day, false), who, auth.uid())
  on conflict (booking_id) do update          -- прежнее время остаётся самым первым, о котором люди знают
    set members = (select array_agg(distinct m) from unnest(q.members || excluded.members) m), moved_by = excluded.moved_by, at = now();
  return null;
exception when others then
  raise warning 'booking move queue: %', sqlerrm;      -- сообщение не важнее самого переноса
  return null;
end $$;
revoke all on function public._booking_move_queue() from public, anon, authenticated;

drop trigger if exists trg_booking_move_queue on public.bookings;
create trigger trg_booking_move_queue after update on public.bookings
  for each row when ((old.starts_at, old.ends_at, old.all_day) is distinct from (new.starts_at, new.ends_at, new.all_day))
  execute function public._booking_move_queue();

create or replace function public.booking_moves_sweep() returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare r record; s text; n int := 0;
begin
  if not exists (select 1 from public._booking_moves where at < now() - interval '15 seconds') then return 0; end if;
  select decrypted_secret into s from vault.decrypted_secrets where name = 'fn:booking-notify';
  if s is null then raise exception 'booking moves: нет секрета fn:booking-notify'; end if;
  for r in
    with q as (delete from public._booking_moves where at < now() - interval '15 seconds' returning *)
    select q.booking_id, q.old_start, q.old_end, q.old_all, q.moved_by, m.member_id
      from q join public.bookings b on b.id = q.booking_id
             join public.booking_members m on m.booking_id = q.booking_id and m.member_id = any (q.members)
     where m.member_id is distinct from q.moved_by
       and b.status in ('hold', 'busy')                                       -- отменённое и состоявшееся не зовёт
       and b.ends_at > now()                                                  -- поправили запись о прошлом
       and (q.old_start, q.old_end, q.old_all) is distinct from (b.starts_at, b.ends_at, coalesce(b.all_day, false))   -- вернули как было
  loop
    perform net.http_post(
      url := 'https://frotqycnpnrsgncdylbq.supabase.co/functions/v1/booking-notify',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-fn-secret', s),
      body := jsonb_build_object('booking_id', r.booking_id, 'member_id', r.member_id,
        'moved', jsonb_build_object('start', r.old_start, 'end', r.old_end, 'all_day', r.old_all, 'by', r.moved_by)),
      timeout_milliseconds := 5000
    );
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.booking_moves_sweep() from public, anon, authenticated;

-- то же имя — та же задача, повтор её не задваивает. Нет pg_cron (временная база проверок) — пропускаем
do $$ begin
  if to_regclass('cron.job') is null then
    raise notice 'pg_cron нет: сообщения о переносе событий никто не отправит';
    return;
  end if;
  perform cron.schedule('booking-moves-sweep', '* * * * *', 'select public.booking_moves_sweep()');
end $$;

commit;

-- ─── Откат: supabase/rollback/20261230150000_booking_moves.down.sql ───
