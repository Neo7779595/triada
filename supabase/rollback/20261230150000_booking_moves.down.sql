-- Откат 20261230150000_booking_moves: сообщения о переносе событий больше не уходят, сами события не меняются.
begin;
do $$ begin
  if to_regclass('cron.job') is not null then perform cron.unschedule(jobid) from cron.job where jobname = 'booking-moves-sweep'; end if;
end $$;
drop trigger if exists trg_booking_move_queue on public.bookings;
drop function if exists public.booking_moves_sweep();
drop function if exists public._booking_move_queue();
drop table if exists public._booking_moves;
commit;
