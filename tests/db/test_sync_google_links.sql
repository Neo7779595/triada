-- Связи с Google (google_links): читают только действующие сотрудники своего агентства.
-- Клиент агентства, уволенный, чужое агентство и аноним — ничего; писать из браузера не может никто.
-- Посчитано на бумаге: у агентства L1 три связи (календарь, событие, папка), у L2 — одна.
--   сотрудник L1 — 3; владелец L1 — 3; клиент L1 — 0; уволенный L1 — 0; сотрудник L2 — 1 (своя), из L1 — 0;
--   суперадмин — 4; вошёл, но профиля ещё нет — 0/0.
-- Счётчики экрана «Интеграции» (integration_objects) у L1: календарей 1, событий 1, папок 1 —
--   сотрудник и владелец видят строку «1/1/1», клиент и уволенный — ни одной строки.
create or replace function public.t_gl(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t_gl(text, boolean, text) to authenticated, anon;
grant execute on function public.refused(text) to anon;
truncate public._results;

insert into agencies values ('91100000-0000-0000-0000-0000000000a1', 'L1'), ('91200000-0000-0000-0000-0000000000a2', 'L2');
insert into profiles (id, agency_id, role, full_name) values
  ('00000000-0000-0000-0000-0000000091a1', '91100000-0000-0000-0000-0000000000a1', 'agency_owner', 'Владелец'),
  ('00000000-0000-0000-0000-0000000091a2', '91100000-0000-0000-0000-0000000000a1', 'member', 'Сотрудник'),
  ('00000000-0000-0000-0000-0000000091a3', '91100000-0000-0000-0000-0000000000a1', 'client', 'Клиент'),
  ('00000000-0000-0000-0000-0000000091a4', '91100000-0000-0000-0000-0000000000a1', 'member', 'Уволенный'),
  ('00000000-0000-0000-0000-0000000091b1', '91200000-0000-0000-0000-0000000000a2', 'member', 'Чужой'),
  ('00000000-0000-0000-0000-0000000091b2', '91200000-0000-0000-0000-0000000000a2', 'superadmin', 'Супер');
update profiles set archived_at = now() where id = '00000000-0000-0000-0000-0000000091a4';
insert into google_links (agency_id, kind, entity_type, entity_id, google_id, meta) values
  ('91100000-0000-0000-0000-0000000000a1', 'calendar', 'project', 'p1', 'CAL1', '{}'),
  ('91100000-0000-0000-0000-0000000000a1', 'event', 'task', 't1', 'EV1', '{}'),
  ('91100000-0000-0000-0000-0000000000a1', 'folder', 'project', 'p1', 'FOLD1', '{}'),
  ('91200000-0000-0000-0000-0000000000a2', 'calendar', 'project', 'q1', 'CAL2', '{}');

create or replace function pg_temp.seen() returns text language sql as $$
  select (select count(*) from public.google_links where agency_id = '91100000-0000-0000-0000-0000000000a1')::text || '/'
      || (select count(*) from public.google_links where agency_id = '91200000-0000-0000-0000-0000000000a2')::text $$;
create or replace function pg_temp.as_user(p uuid) returns void language sql as $$
  select set_config('request.jwt.claim.sub', p::text, false) $$;

set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000091a2');
select t_gl('сотрудник видит связи своего агентства (3) и не видит чужого (0)', pg_temp.seen() = '3/0', pg_temp.seen());
select pg_temp.as_user('00000000-0000-0000-0000-0000000091a1');
select t_gl('владелец видит связи своего агентства (3)', pg_temp.seen() = '3/0', pg_temp.seen());
select pg_temp.as_user('00000000-0000-0000-0000-0000000091a3');
select t_gl('клиент агентства не видит ни календарей, ни событий, ни папок', pg_temp.seen() = '0/0', pg_temp.seen());
select pg_temp.as_user('00000000-0000-0000-0000-0000000091a4');
select t_gl('уволенный не видит ничего', pg_temp.seen() = '0/0', pg_temp.seen());
select pg_temp.as_user('00000000-0000-0000-0000-0000000091b1');
select t_gl('сотрудник другого агентства видит только своё (1), чужое — нет', pg_temp.seen() = '0/1', pg_temp.seen());
select pg_temp.as_user('00000000-0000-0000-0000-0000000091b2');
select t_gl('суперадмин видит всё (3 и 1)', pg_temp.seen() = '3/1', pg_temp.seen());
select pg_temp.as_user('00000000-0000-0000-0000-0000000091ff');
select t_gl('вошёл, но профиля ещё нет — не видит ничего', pg_temp.seen() = '0/0', pg_temp.seen());

create or replace function pg_temp.cnt() returns text language sql as $$
  select coalesce((select calendars || '/' || events || '/' || folders from public.integration_objects
                    where agency_id = '91100000-0000-0000-0000-0000000000a1'), 'нет строки') $$;
select pg_temp.as_user('00000000-0000-0000-0000-0000000091a2');
select t_gl('счётчики «Интеграций»: сотрудник видит 1/1/1', pg_temp.cnt() = '1/1/1', pg_temp.cnt());
select pg_temp.as_user('00000000-0000-0000-0000-0000000091a1');
select t_gl('счётчики «Интеграций»: владелец видит 1/1/1', pg_temp.cnt() = '1/1/1', pg_temp.cnt());
select pg_temp.as_user('00000000-0000-0000-0000-0000000091a3');
select t_gl('счётчики «Интеграций»: клиенту строки нет', pg_temp.cnt() = 'нет строки', pg_temp.cnt());
select pg_temp.as_user('00000000-0000-0000-0000-0000000091a4');
select t_gl('счётчики «Интеграций»: уволенному строки нет', pg_temp.cnt() = 'нет строки', pg_temp.cnt());
select pg_temp.as_user('00000000-0000-0000-0000-0000000091ff');
select t_gl('счётчики «Интеграций»: без профиля строки нет', pg_temp.cnt() = 'нет строки', pg_temp.cnt());

select pg_temp.as_user('00000000-0000-0000-0000-0000000091a1');
select t_gl('у браузерных ролей нет прав на запись: вставка, правка и удаление владельца отклонены',
  refused($q$insert into public.google_links (agency_id, kind, entity_type, entity_id, google_id) values ('91100000-0000-0000-0000-0000000000a1', 'event', 'task', 'x', 'X')$q$)
  and refused($q$update public.google_links set google_id = 'X' where agency_id = '91100000-0000-0000-0000-0000000000a1'$q$)
  and refused($q$delete from public.google_links where agency_id = '91100000-0000-0000-0000-0000000000a1'$q$));
reset role;
select t_gl('после попыток записи всё на месте: 4 связи, номера прежние',
  (select count(*) = 4 and bool_and(google_id <> 'X') from public.google_links where agency_id in ('91100000-0000-0000-0000-0000000000a1', '91200000-0000-0000-0000-0000000000a2')));

set role anon; select set_config('request.jwt.claim.sub', '', false);
select t_gl('аноним не читает ни связи, ни счётчики', refused($q$select count(*) from public.google_links$q$)
  and refused($q$select count(*) from public.integration_objects$q$));
reset role;
select t_gl('помощник gl_is_staff есть, и аноним его не вызывает',
  case when to_regprocedure('public.gl_is_staff()') is null then false
       else not has_function_privilege('anon', 'public.gl_is_staff()', 'execute') end);

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
