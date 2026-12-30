-- Перенос события: очередь сообщений участникам (миграция 20261230150000).
-- Агентство DeTroyd Smart: владелец Нур-Ислам (d101), Мираншах (d102), третий участник (d103), добавленный позже (d104).
-- net.http_post подменён: складывает отправленное в t49_sent. «Прошло 15 секунд» изображаем сдвигом at.
-- Берёт _results и refused из test_presentations.sql.
create or replace function public.t49(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t49(text, boolean, text) to authenticated, anon;
truncate public._results;
create or replace function pg_temp.as_(uid text) returns void language sql as $$ select set_config('request.jwt.claim.sub', uid, false) $$;
create schema if not exists net;
create table if not exists public.t49_sent (id bigserial, url text, headers jsonb, body jsonb);
create or replace function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 1000) returns bigint
language sql as $$ insert into public.t49_sent (url, headers, body) values (url, headers, body) returning id $$;
create or replace function public.t49_b(p text) returns uuid language sql as $$ select ('b1490000-0000-0000-0000-0000000000' || p)::uuid $$;
create or replace function public.t49_u(p text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-00000049d1' || p)::uuid $$;
-- ждём и шлём; ответ — кому ушло
create or replace function public.t49_go() returns text language plpgsql as $f$
declare r text;
begin
  truncate public.t49_sent;
  update public._booking_moves set at = at - interval '20 seconds';
  perform public.booking_moves_sweep();
  select coalesce(string_agg(right(body->>'member_id', 2), ',' order by body->>'member_id'), '') into r from public.t49_sent;
  return r;
end $f$;

insert into agencies (id, name) values ('a1490000-0000-0000-0000-0000000000d1', 'DeTroyd Smart');
insert into profiles (id, agency_id, role, permissions, full_name) values
  (t49_u('01'), 'a1490000-0000-0000-0000-0000000000d1', 'agency_owner', '{}', 'Нур-Ислам'), (t49_u('02'), 'a1490000-0000-0000-0000-0000000000d1', 'member', '{}', 'Мираншах'),
  (t49_u('03'), 'a1490000-0000-0000-0000-0000000000d1', 'member', '{}', 'Мираншах'), (t49_u('04'), 'a1490000-0000-0000-0000-0000000000d1', 'member', '{}', 'Мираншах');
insert into bookings (id, agency_id, title, kind, status, starts_at, ends_at, created_by)
  select t49_b(x), 'a1490000-0000-0000-0000-0000000000d1', 'Съёмка ' || x, 'shoot', 'busy', date_trunc('hour', now()) + interval '1 day', date_trunc('hour', now()) + interval '1 day 3 hours', t49_u('01') from unnest(array['01','02','03','04','05']) x;
insert into booking_members (booking_id, member_id) select t49_b(x), t49_u(u) from unnest(array['01','03','04','05']) x, unnest(array['01','02','03']) u;
truncate public._booking_moves;

select pg_temp.as_(t49_u('01')::text);
update bookings set starts_at = starts_at + interval '1 day', ends_at = ends_at + interval '1 day' where id = t49_b('01');
truncate public.t49_sent; select booking_moves_sweep();
select t49('первые 15 секунд ничего не уходит — можно вернуть', not exists (select 1 from t49_sent) and exists (select 1 from _booking_moves where booking_id = t49_b('01')));
select t49('перенёс владелец — сообщение двум другим, самому нет', g = '02,03', g) from (select t49_go() g) x;
select t49('в сообщении прежнее время, кто перенёс и секрет в заголовке', (select bool_and((s.body->'moved'->>'to_start')::timestamptz = b.starts_at and (s.body->'moved'->>'to_end')::timestamptz = b.ends_at and (s.body->'moved'->>'start')::timestamptz = b.starts_at - interval '1 day' and (s.body->'moved'->>'end')::timestamptz = b.ends_at - interval '1 day'
   and s.body->'moved'->>'by' = t49_u('01')::text and length(s.headers->>'x-fn-secret') = 64 and s.url like '%/booking-notify' and s.url not like '%?%') and count(*) = 2 from t49_sent s join bookings b on b.id = t49_b('01')));
select t49('второй раз то же не уходит', g = '', g) from (select t49_go() g) x;

update bookings set starts_at = starts_at + interval '2 days', ends_at = ends_at + interval '2 days' where id = t49_b('01');
update bookings set starts_at = starts_at - interval '2 days', ends_at = ends_at - interval '2 days' where id = t49_b('01');
select t49('перенесли и вернули — никому', g = '', g) from (select t49_go() g) x;
select t49('очередь пуста', not exists (select 1 from _booking_moves));

update bookings set starts_at = starts_at + interval '1 hour', ends_at = ends_at + interval '1 hour' where id = t49_b('03');
update _booking_moves set at = at - interval '14 seconds';
update bookings set starts_at = starts_at + interval '1 hour', ends_at = ends_at + interval '1 hour' where id = t49_b('03');
select booking_moves_sweep();
select t49('новая правка отсчитывает 15 секунд заново', exists (select 1 from _booking_moves where booking_id = t49_b('03') and at > now() - interval '15 seconds'));
select t49('две правки подряд — по одному сообщению', g = '02,03', g) from (select t49_go() g) x;
select t49('прежнее время в нём — самое первое', (select count(*) = 2 and bool_and((body->'moved'->>'start')::timestamptz = (select starts_at - interval '2 hours' from bookings where id = t49_b('03'))) from t49_sent));

update bookings set title = 'Другое', note = 'x', location = 'Студия' where id = t49_b('01');
select t49('название, место и заметка — не перенос', not exists (select 1 from _booking_moves));
update bookings set starts_at = starts_at + interval '1 day', ends_at = ends_at + interval '1 day' where id = t49_b('02');
select t49('событие без участников в очередь не встаёт', not exists (select 1 from _booking_moves));

update bookings set starts_at = starts_at + interval '1 day', ends_at = ends_at + interval '1 day' where id = t49_b('04');
insert into booking_members (booking_id, member_id) values (t49_b('04'), t49_u('04'));
delete from booking_members where booking_id = t49_b('04') and member_id = t49_u('03');
select t49('добавленному в той же правке — только «назначена», убранному — ничего', g = '02', g) from (select t49_go() g) x;

update bookings set starts_at = starts_at + interval '1 day', ends_at = ends_at + interval '1 day' where id = t49_b('05');
update bookings set status = 'cancelled' where id = t49_b('05');
select t49('перенесли и отменили — не зовём', g = '', g) from (select t49_go() g) x;
update bookings set status = 'busy' where id = t49_b('05');
select t49('отменённое вернули — о новом времени узнают', g = '02,03', g) from (select t49_go() g) x;
update bookings set status = 'busy', starts_at = now() - interval '3 days', ends_at = now() - interval '2 days' where id = t49_b('05');
select t49('поправили запись о прошлом — не зовём', g = '', g) from (select t49_go() g) x;
update bookings set starts_at = now() + interval '1 day', ends_at = now() + interval '2 days', all_day = true where id = t49_b('05');
select t49('из прошлого в будущее — зовём', g = '02,03', g) from (select t49_go() g) x;

-- у каждого своё прежнее время: Мираншаха (d104) добавили между двумя правками
insert into bookings (id, agency_id, title, kind, status, starts_at, ends_at, created_by) select t49_b(x), 'a1490000-0000-0000-0000-0000000000d1', 'Встреча ' || x, 'meeting', 'busy', date_trunc('day', now()) + interval '3 days', date_trunc('day', now()) + interval '3 days 1 hour', t49_u('01') from unnest(array['06','07','08']) x;
insert into booking_members (booking_id, member_id) select t49_b(x), t49_u(u) from unnest(array['06','07','08']) x, unnest(array['01','02']) u;
update bookings set starts_at = starts_at + interval '2 hours', ends_at = ends_at + interval '2 hours' where id = t49_b('06');
insert into booking_members (booking_id, member_id) values (t49_b('06'), t49_u('04'));
update bookings set starts_at = starts_at - interval '2 hours', ends_at = ends_at - interval '2 hours' where id = t49_b('06');
select t49('вернули как было: старым — ничего, добавленному посередине — сообщение', g = '04', g) from (select t49_go() g) x;
update bookings set starts_at = starts_at + interval '2 hours', ends_at = ends_at + interval '2 hours' where id = t49_b('07');
insert into booking_members (booking_id, member_id) values (t49_b('07'), t49_u('04'));
update bookings set starts_at = starts_at + interval '3 hours', ends_at = ends_at + interval '3 hours' where id = t49_b('07');
select t49('две правки, посередине добавили человека — узнают оба', g = '02,04', g) from (select t49_go() g) x;
select t49('прежнее время у каждого — то, которое он знал', (select bool_and((s.body->'moved'->>'start')::timestamptz = b.starts_at - case right(s.body->>'member_id', 2) when '02' then interval '5 hours' else interval '3 hours' end) from t49_sent s join bookings b on b.id = t49_b('07')));
-- перенёс один, следом другой: первому — о чужой правке, второму — ничего
update bookings set starts_at = starts_at + interval '1 hour', ends_at = ends_at + interval '1 hour' where id = t49_b('08');
select pg_temp.as_(t49_u('02')::text);
update bookings set starts_at = starts_at + interval '1 hour', ends_at = ends_at + interval '1 hour' where id = t49_b('08');
select t49('перенесли двое подряд — сообщение тому, кто не последний', g = '01', g) from (select t49_go() g) x;
select t49('и прежнее время в нём — то, что поставил он сам', (select (s.body->'moved'->>'start')::timestamptz = b.starts_at - interval '1 hour' from t49_sent s join bookings b on b.id = t49_b('08')));
-- «весь день» старого вида (полночь по Ташкенту) пересохранили новым видом — день тот же
update bookings set all_day = true, starts_at = ((now() at time zone 'Asia/Tashkent')::date + 5)::timestamp at time zone 'Asia/Tashkent', ends_at = (((now() at time zone 'Asia/Tashkent')::date + 6)::timestamp - interval '1 minute') at time zone 'Asia/Tashkent' where id = t49_b('08');
truncate _booking_moves;
update bookings set starts_at = ((now() at time zone 'Asia/Tashkent')::date + 5)::timestamp at time zone 'UTC', ends_at = (((now() at time zone 'Asia/Tashkent')::date + 6)::timestamp - interval '1 minute') at time zone 'UTC' where id = t49_b('08');
select t49('весь день записали иначе, день тот же — молчим', g = '', g) from (select t49_go() g) x;
update bookings set starts_at = starts_at + interval '1 day', ends_at = ends_at + interval '1 day' where id = t49_b('08');
select t49('весь день перенесли на другой день — зовём', g = '01', g) from (select t49_go() g) x;
-- одна строка не держит остальных
create or replace function public.t49_bad() returns trigger language plpgsql as $f$ begin if new.body->>'booking_id' = t49_b('06')::text then raise exception 'сбой'; end if; return new; end $f$;
create trigger t49_bad before insert on public.t49_sent for each row execute function public.t49_bad();
update bookings set starts_at = starts_at + interval '1 hour', ends_at = ends_at + interval '1 hour' where id in (t49_b('06'), t49_b('07'));
select t49('сбой на одном событии — остальные ушли', g = '01,04', g) from (select t49_go() g) x;
select t49('а сбойное осталось в очереди', (select count(*) = 2 and bool_and(booking_id = t49_b('06')) from _booking_moves));
drop trigger t49_bad on public.t49_sent;
truncate _booking_moves;

select pg_temp.as_('');
update bookings set starts_at = starts_at + interval '1 day', ends_at = ends_at + interval '1 day' where id = t49_b('01');
select t49('перенёс сервер — узнают все участники', g = '01,02,03', g) from (select t49_go() g) x;

update bookings set starts_at = starts_at + interval '1 day', ends_at = ends_at + interval '1 day' where id = t49_b('01');
delete from bookings where id = t49_b('01');
select t49('удалили событие — очередь чистая', not exists (select 1 from _booking_moves));

create or replace function public.t49_boom() returns trigger language plpgsql as $f$ begin raise exception 'нет'; end $f$;
create trigger t49_boom before insert on public._booking_moves for each row execute function public.t49_boom();
update bookings set starts_at = starts_at + interval '1 day', ends_at = ends_at + interval '1 day', title = 'Сдвинулось' where id = t49_b('03');
select t49('очередь сломалась — сам перенос сохраняется', exists (select 1 from bookings where id = t49_b('03') and title = 'Сдвинулось') and not exists (select 1 from _booking_moves));
drop trigger t49_boom on public._booking_moves;

set role authenticated;
select t49('кабинет очередь не читает и не пишет', refused('select count(*) from public._booking_moves') and refused($q$insert into public._booking_moves (booking_id, member_id, old_start, old_end) values (gen_random_uuid(), gen_random_uuid(), now(), now())$q$));
select t49('кабинет рассылку не запускает', refused('select public.booking_moves_sweep()'));
reset role;

-- прибираем за собой: соседние тесты проверяют все таблицы и функции базы
drop schema net cascade;
drop table public.t49_sent;
drop function public.t49_go(), public.t49_boom(), public.t49_bad(), public.t49_b(text), public.t49_u(text);

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
