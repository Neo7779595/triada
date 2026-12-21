-- Google Календарь: очередь «в проекте что-то поменялось → синхронизировать в течение минуты» (gcal_sync_queue).
-- Каждая проверка — утверждение о продукте. refused() и _results — из test_presentations.sql.
-- Агентство C1 — Google подключён, проекты P1 и P2; агентство C2 — Google нет, проект Q1.
-- Сотрудники C1: k1 (ответственный), k2 (без задач). Посчитано на бумаге — в комментариях к проверкам.

create or replace function public.t_gq(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t_gq(text, boolean, text) to authenticated, anon, service_role;
grant execute on function public.refused(text) to anon, service_role;
grant usage on schema public to service_role;
truncate public._results;

insert into agencies values ('ca100000-0000-0000-0000-0000000000c1', 'C1'), ('ca200000-0000-0000-0000-0000000000c2', 'C2');
insert into profiles (id, agency_id, role, full_name) values
  ('00000000-0000-0000-0000-00000000ca01', 'ca100000-0000-0000-0000-0000000000c1', 'member', 'Агроном'),
  ('00000000-0000-0000-0000-00000000ca02', 'ca100000-0000-0000-0000-0000000000c1', 'member', 'Логист');
insert into projects (id, agency_id, name, status) values
  ('ca1a0000-0000-0000-0000-0000000000a1', 'ca100000-0000-0000-0000-0000000000c1', 'P1', 'active'),
  ('ca1a0000-0000-0000-0000-0000000000a2', 'ca100000-0000-0000-0000-0000000000c1', 'P2', 'active'),
  ('ca2a0000-0000-0000-0000-0000000000b1', 'ca200000-0000-0000-0000-0000000000c2', 'Q1', 'active');
insert into google_accounts (agency_id, status) values ('ca100000-0000-0000-0000-0000000000c1', 'active');

create or replace function pg_temp.q() returns text language sql as $$
  select coalesce(string_agg(p.name, ',' order by p.name), '∅') from public.gcal_sync_queue g join public.projects p on p.id = g.project_id
  where g.agency_id in ('ca100000-0000-0000-0000-0000000000c1', 'ca200000-0000-0000-0000-0000000000c2') $$;
create or replace function pg_temp.clear() returns void language sql as $$
  delete from public.gcal_sync_queue where agency_id in ('ca100000-0000-0000-0000-0000000000c1', 'ca200000-0000-0000-0000-0000000000c2') $$;

insert into project_tasks (id, project_id, title) values ('ca7a0000-0000-0000-0000-000000000001', 'ca1a0000-0000-0000-0000-0000000000a1', 'Без срока');
select t_gq('задача без срока — календарю дела нет, очередь пуста', pg_temp.q() = '∅', pg_temp.q());
insert into project_tasks (id, project_id, title, due_date, assignee_id, assignees) values
  ('ca7a0000-0000-0000-0000-000000000002', 'ca1a0000-0000-0000-0000-0000000000a1', 'Снять рилс', '2026-12-18', '00000000-0000-0000-0000-00000000ca01',
   '["00000000-0000-0000-0000-00000000ca01"]');
select t_gq('новая задача со сроком — P1 в очереди', pg_temp.q() = 'P1', pg_temp.q());
insert into project_tasks (id, project_id, title, due_date) values ('ca7a0000-0000-0000-0000-000000000003', 'ca1a0000-0000-0000-0000-0000000000a1', 'Ещё', '2026-12-19');
select t_gq('вторая задача того же проекта — по-прежнему одна строка P1', (select count(*) = 1 from public.gcal_sync_queue where project_id = 'ca1a0000-0000-0000-0000-0000000000a1'));

select pg_temp.clear();
update project_tasks set time_spent = 600 where id = 'ca7a0000-0000-0000-0000-000000000002';
update project_tasks set title = 'Без срока 2' where id = 'ca7a0000-0000-0000-0000-000000000001';
select t_gq('время в задаче и правка задачи без срока — в календаре не видно, очередь пуста', pg_temp.q() = '∅', pg_temp.q());
update project_tasks set due_time = '15:00' where id = 'ca7a0000-0000-0000-0000-000000000002';
select t_gq('поменяли время срока — P1 в очереди', pg_temp.q() = 'P1', pg_temp.q());
select pg_temp.clear();
update project_tasks set assignees = '["00000000-0000-0000-0000-00000000ca01","00000000-0000-0000-0000-00000000ca02"]' where id = 'ca7a0000-0000-0000-0000-000000000002';
select t_gq('добавили ответственного — P1 в очереди', pg_temp.q() = 'P1', pg_temp.q());
select pg_temp.clear();
update project_tasks set due_date = null where id = 'ca7a0000-0000-0000-0000-000000000003';
select t_gq('сняли срок — P1 в очереди (событие надо убрать)', pg_temp.q() = 'P1', pg_temp.q());
select pg_temp.clear();
update project_tasks set project_id = 'ca1a0000-0000-0000-0000-0000000000a2' where id = 'ca7a0000-0000-0000-0000-000000000002';
select t_gq('задачу перенесли в другой проект — в очереди оба: P1 и P2', pg_temp.q() = 'P1,P2', pg_temp.q());
select pg_temp.clear();
delete from project_tasks where id = 'ca7a0000-0000-0000-0000-000000000002';
select t_gq('удалили задачу со сроком — P2 в очереди', pg_temp.q() = 'P2', pg_temp.q());

select pg_temp.clear();
insert into project_tasks (id, project_id, title, due_date) values ('ca7a0000-0000-0000-0000-000000000009', 'ca2a0000-0000-0000-0000-0000000000b1', 'Чужое', '2026-12-18');
select t_gq('в агентстве без Google — очереди нет', pg_temp.q() = '∅', pg_temp.q());

insert into project_stages (id, project_id, name, due_date) values ('ca5a0000-0000-0000-0000-000000000001', 'ca1a0000-0000-0000-0000-0000000000a1', 'Съёмка', '2026-12-20');
select pg_temp.clear();
update project_stages set status = 'done' where id = 'ca5a0000-0000-0000-0000-000000000001';
select t_gq('этап со сроком закрыли — P1 в очереди', pg_temp.q() = 'P1', pg_temp.q());
select pg_temp.clear();
update projects set name = 'P1 Stella' where id = 'ca1a0000-0000-0000-0000-0000000000a1';
select t_gq('переименовали проект — он в очереди', pg_temp.q() = 'P1 Stella', pg_temp.q());

/* профиль: у Агронома задача со сроком в P1 (через assignees), у Логиста задач нет */
insert into project_tasks (id, project_id, title, due_date, assignees) values
  ('ca7a0000-0000-0000-0000-000000000004', 'ca1a0000-0000-0000-0000-0000000000a1', 'Монтаж', '2026-12-21', '["00000000-0000-0000-0000-00000000ca01"]');
select pg_temp.clear();
update profiles set google_email = 'agronom@gmail.com' where id = '00000000-0000-0000-0000-00000000ca01';
select t_gq('Агроном указал почту Google — его проект P1 в очереди (пригласить)', pg_temp.q() = 'P1 Stella', pg_temp.q());
select pg_temp.clear();
update profiles set google_email = 'logist@gmail.com' where id = '00000000-0000-0000-0000-00000000ca02';
update profiles set role = 'member' where id = '00000000-0000-0000-0000-00000000ca01';
select t_gq('почта у человека без задач и правка, не видная в календаре, — очередь пуста', pg_temp.q() = '∅', pg_temp.q());

/* подтверждение почты. Запросы из API идут с request.jwt.claims (role + sub), как в Supabase.
   Доверяем: службе (service_role), прямому подключению без запроса из API (миграция), владельцу своего агентства.
   Не доверяем: самому сотруднику, директору, анониму, вошедшему без номера.
   Подтверждает только явное действие: доверенный сменил адрес или прямо передал google_email_ok = true.
   Чужая правка профиля (бот привязал Telegram, владелец сохранил права) неподтверждённый адрес не подтверждает. */
insert into profiles (id, agency_id, role, full_name) values ('00000000-0000-0000-0000-00000000ca03', 'ca100000-0000-0000-0000-0000000000c1', 'agency_owner', 'Владелец');
insert into profiles (id, agency_id, role, full_name, is_director) values ('00000000-0000-0000-0000-00000000ca04', 'ca100000-0000-0000-0000-0000000000c1', 'member', 'Директор', true);
create or replace function pg_temp.as_api(p_role text, p_sub text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('role', p_role, 'sub', p_sub)::text, false),
         set_config('request.jwt.claim.sub', coalesce(p_sub, ''), false) $$;
create or replace function pg_temp.logist() returns text language sql as $$
  select coalesce(google_email, '∅') || ' ' || case when google_email_ok then 'ok' else 'нет' end from profiles where id = '00000000-0000-0000-0000-00000000ca02' $$;

select pg_temp.as_api('authenticated', '00000000-0000-0000-0000-00000000ca02');
update profiles set google_email = '  Logist.New@Gmail.com ' where id = '00000000-0000-0000-0000-00000000ca02';
select t_gq('сотрудник вписал себе почту — сохранена в нижнем регистре, но не подтверждена (приглашений не будет)', pg_temp.logist() = 'logist.new@gmail.com нет', pg_temp.logist());
update profiles set google_email_ok = true where id = '00000000-0000-0000-0000-00000000ca02';
select t_gq('флаг подтверждения сам себе не поставить', pg_temp.logist() = 'logist.new@gmail.com нет', pg_temp.logist());
select pg_temp.as_api('service_role', null);
update profiles set full_name = 'Логист' where id = '00000000-0000-0000-0000-00000000ca02';
select t_gq('служба правит у профиля другое (бот привязал Telegram) — вписанный сотрудником адрес не подтверждается', pg_temp.logist() = 'logist.new@gmail.com нет', pg_temp.logist());
update profiles set google_email = 'logist.new@gmail.com', google_email_ok = true where id = '00000000-0000-0000-0000-00000000ca02';
select t_gq('тот же адрес пришёл из Google («Взять из Google»: служба явно ставит подтверждение) — подтверждён', pg_temp.logist() = 'logist.new@gmail.com ok', pg_temp.logist());
select pg_temp.as_api('authenticated', '00000000-0000-0000-0000-00000000ca02');
update profiles set full_name = 'Логист Т.' where id = '00000000-0000-0000-0000-00000000ca02';
select t_gq('правка имени подтверждение не снимает', pg_temp.logist() = 'logist.new@gmail.com ok', pg_temp.logist());
update profiles set google_email = null where id = '00000000-0000-0000-0000-00000000ca02';
select t_gq('почту стёрли — подтверждения нет', pg_temp.logist() = '∅ нет', pg_temp.logist());
select pg_temp.as_api('authenticated', '00000000-0000-0000-0000-00000000ca04');
update profiles set google_email = 'logist@gmail.com' where id = '00000000-0000-0000-0000-00000000ca02';
select t_gq('директор вписал почту сотруднику — сохранена, но не подтверждена', pg_temp.logist() = 'logist@gmail.com нет', pg_temp.logist());
select pg_temp.as_api('authenticated', '00000000-0000-0000-0000-00000000ca03');
update profiles set google_email = 'Logist@gmail.com', permissions = '{"x":1}' where id = '00000000-0000-0000-0000-00000000ca02';
select t_gq('владелец сохранил карточку с тем же адресом (права, телефон) — адрес так и не подтверждён', pg_temp.logist() = 'logist@gmail.com нет', pg_temp.logist());
update profiles set google_email_ok = true where id = '00000000-0000-0000-0000-00000000ca02';
select t_gq('владелец явно подтвердил этот адрес — подтверждён', pg_temp.logist() = 'logist@gmail.com ok', pg_temp.logist());
select pg_temp.as_api('anon', null);
update profiles set google_email = 'x@gmail.com' where id = '00000000-0000-0000-0000-00000000ca02';
select t_gq('анонимный запрос сменил адрес — не подтверждён', pg_temp.logist() = 'x@gmail.com нет', pg_temp.logist());
select pg_temp.as_api('authenticated', null);
update profiles set google_email = 'y@gmail.com' where id = '00000000-0000-0000-0000-00000000ca02';
select t_gq('вошедший без номера сменил адрес — не подтверждён', pg_temp.logist() = 'y@gmail.com нет', pg_temp.logist());
select set_config('request.jwt.claims', '', false), set_config('request.jwt.claim.sub', '', false), set_config('request.jwt.claim.role', '', false);
update profiles set google_email = 'logist@gmail.com' where id = '00000000-0000-0000-0000-00000000ca02';
select t_gq('прямое подключение к базе (миграция, консоль) — подтверждена', pg_temp.logist() = 'logist@gmail.com ok', pg_temp.logist());
select pg_temp.as_api('authenticated', '00000000-0000-0000-0000-00000000ca01');
update profiles set agency_id = 'ca200000-0000-0000-0000-0000000000c2' where id = '00000000-0000-0000-0000-00000000ca02';
select t_gq('перевод в другое агентство не владельцем — подтверждение снято', pg_temp.logist() = 'logist@gmail.com нет', pg_temp.logist());
select pg_temp.as_api('service_role', null);
update profiles set agency_id = 'ca100000-0000-0000-0000-0000000000c1' where id = '00000000-0000-0000-0000-00000000ca02';
select t_gq('перевод в другое агентство даже службой — подтверждение снято (подтверждать заново)', pg_temp.logist() = 'logist@gmail.com нет', pg_temp.logist());
select set_config('request.jwt.claims', '', false), set_config('request.jwt.claim.sub', '', false);
update profiles set google_email = null where id = '00000000-0000-0000-0000-00000000ca02';
update profiles set google_email = 'logist@gmail.com' where id = '00000000-0000-0000-0000-00000000ca02';
select t_gq('подтверждение ставит последний BEFORE-триггер профиля (trg_zz_gcal_mail_trust, прежнего имени нет)',
  (select max(tgname) from pg_trigger where tgrelid = 'public.profiles'::regclass and not tgisinternal and tgtype & 2 = 2) = 'trg_zz_gcal_mail_trust'
  and not exists (select 1 from pg_trigger where tgname = 'trg_gcal_mail_trust'));

/* профиль: стал клиентом или уволен — его проекты в очередь (снять из гостей); то же у агентства без Google — нет */
select pg_temp.clear();
update profiles set archived_at = now() where id = '00000000-0000-0000-0000-00000000ca01';
select t_gq('Агронома уволили — его проект в очереди (снять приглашения)', pg_temp.q() = 'P1 Stella', pg_temp.q());
update profiles set archived_at = null where id = '00000000-0000-0000-0000-00000000ca01';

/* аренда: один проект — один вызов */
select t_gq('аренда: взяли — да, второй раз — нет, отпустили — снова да',
  public.gcal_lease('ca1a0000-0000-0000-0000-0000000000a1', 60) and not public.gcal_lease('ca1a0000-0000-0000-0000-0000000000a1', 60)
  and (select true from (select public.gcal_release('ca1a0000-0000-0000-0000-0000000000a1')) x) and public.gcal_lease('ca1a0000-0000-0000-0000-0000000000a1', 60));
update public.gcal_sync_lease set until = now() - interval '1 second' where project_id = 'ca1a0000-0000-0000-0000-0000000000a1';
select t_gq('истёкшая аренда (вызов упал) — проект снова можно взять', public.gcal_lease('ca1a0000-0000-0000-0000-0000000000a1', 60));
select public.gcal_release('ca1a0000-0000-0000-0000-0000000000a1');
select pg_temp.clear();
select public.gcal_enqueue('ca1a0000-0000-0000-0000-0000000000a1'); select public.gcal_enqueue('ca1a0000-0000-0000-0000-0000000000a2');
select public.gcal_lease('ca1a0000-0000-0000-0000-0000000000a2', 60);
create temp table _take as select * from public.gcal_take(10, 60) where agency_id = 'ca100000-0000-0000-0000-0000000000c1';
select t_gq('очередь выдаёт P1 под арендой; P2 занят другим вызовом — не выдаётся; повторная выдача — пусто',
  (select string_agg(project_id::text, ',') from _take) = 'ca1a0000-0000-0000-0000-0000000000a1'
  and not public.gcal_lease('ca1a0000-0000-0000-0000-0000000000a1', 60)
  and (select count(*) = 0 from public.gcal_take(10, 60) where agency_id = 'ca100000-0000-0000-0000-0000000000c1'));
select public.gcal_release('ca1a0000-0000-0000-0000-0000000000a1'); select public.gcal_release('ca1a0000-0000-0000-0000-0000000000a2');
select pg_temp.clear();   -- дальше — свой сценарий с одной строкой P1

/* повтор после неудачи: человек что-то поменял — пробуем сразу */
update project_tasks set title = 'Монтаж 2' where id = 'ca7a0000-0000-0000-0000-000000000004';
update public.gcal_sync_queue set attempts = 5, next_at = now() + interval '1 hour', last_error = 'x', queued_at = '2026-01-01'
 where project_id = 'ca1a0000-0000-0000-0000-0000000000a1';
select t_gq('отложенная строка — расписанию делать нечего', not public.gcal_sync_due());
update project_tasks set title = 'Монтаж 3' where id = 'ca7a0000-0000-0000-0000-000000000004';
select t_gq('новая правка: попытки сброшены, срок — сейчас, отметка освежена; расписанию есть дело',
  (select attempts = 0 and next_at <= now() and last_error is null and queued_at > '2026-01-02' from public.gcal_sync_queue where project_id = 'ca1a0000-0000-0000-0000-0000000000a1')
  and public.gcal_sync_due());
update google_accounts set status = 'revoked' where agency_id = 'ca100000-0000-0000-0000-0000000000c1';
select t_gq('Google агентства отозван — расписанию делать нечего', not public.gcal_sync_due());
update google_accounts set status = 'active' where agency_id = 'ca100000-0000-0000-0000-0000000000c1';

/* дневной лимит писем агентства: 500. Заняли 300 и 200 — ровно 500; ещё одно — нет; у другого агентства — свой счёт.
   Вызовы — отдельными запросами по порядку (внутри одного выражения Postgres может посчитать подзапрос раньше). */
create temp table _mq (n serial, ok boolean);
insert into _mq (ok) select public.gcal_mail_quota('ca100000-0000-0000-0000-0000000000c1', 300);
insert into _mq (ok) select public.gcal_mail_quota('ca100000-0000-0000-0000-0000000000c1', 200);
insert into _mq (ok) select public.gcal_mail_quota('ca100000-0000-0000-0000-0000000000c1', 1);
insert into _mq (ok) select public.gcal_mail_quota('ca200000-0000-0000-0000-0000000000c2', 1);
insert into _mq (ok) select public.gcal_mail_quota('ca200000-0000-0000-0000-0000000000c2', 0);
insert into _mq (ok) select public.gcal_mail_quota('ca200000-0000-0000-0000-0000000000c2', 501);
create or replace function pg_temp.mq() returns text language sql as $$
  select string_agg(case when ok then 'да' else 'нет' end, ',' order by n) || ' · ' ||
         coalesce((select string_agg(n::text, '/' order by agency_id) from public.gcal_mail_count
                   where agency_id in ('ca100000-0000-0000-0000-0000000000c1', 'ca200000-0000-0000-0000-0000000000c2')), '∅') from _mq $$;
select t_gq('лимит писем: 300 да, 200 да, ещё 1 нет; другое агентство 1 да, 0 нет, 501 нет; счёт 500 и 1',
  pg_temp.mq() = 'да,да,нет,да,нет,нет · 500/1', pg_temp.mq());

select t_gq('ключ расписания — свой секрет fn:google-cal в Vault (64 знака): верный — да, чужой, короткий и пустой — нет',
  (select length(decrypted_secret) = 64 from vault.decrypted_secrets where name = 'fn:google-cal')
  and public.fn_secret_ok('google-cal', (select decrypted_secret from vault.decrypted_secrets where name = 'fn:google-cal'))
  and not public.fn_secret_ok('google-cal', repeat('a', 64)) and not public.fn_secret_ok('google-cal', 'x') and not public.fn_secret_ok('google-cal', null)
  and not public.fn_secret_ok('booking-notify', (select decrypted_secret from vault.decrypted_secrets where name = 'fn:google-cal')));

set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000ca01', false);
select t_gq('сотрудник: очередь не читает и не пишет, ключ не читает, проверку ключа и постановку в очередь не вызывает',
  refused($q$select * from public.gcal_sync_queue$q$) and refused($q$insert into public.gcal_sync_queue (project_id, agency_id) values ('ca1a0000-0000-0000-0000-0000000000a2', 'ca100000-0000-0000-0000-0000000000c1')$q$)
  and refused($q$select decrypted_secret from vault.decrypted_secrets where name = 'fn:google-cal'$q$) and refused($q$select public.fn_secret_ok('google-cal', 'x')$q$)
  and refused($q$select public.gcal_enqueue('ca1a0000-0000-0000-0000-0000000000a2')$q$) and refused($q$select public.gcal_sync_due()$q$)
  and refused($q$select public.gcal_lease('ca1a0000-0000-0000-0000-0000000000a2', 60)$q$) and refused($q$select * from public.gcal_take(1, 60)$q$)
  and refused($q$select public.gcal_release('ca1a0000-0000-0000-0000-0000000000a2')$q$) and refused($q$select * from public.gcal_sync_lease$q$)
  and refused($q$select public.gcal_mail_quota('ca100000-0000-0000-0000-0000000000c1', 1)$q$) and refused($q$select * from public.gcal_mail_count$q$)
  and refused($q$select * from public.gcal_event_state$q$));
reset role; set role anon;
select t_gq('аноним — тоже ничего', refused($q$select * from public.gcal_sync_queue$q$) and refused($q$select * from public.gcal_event_state$q$) and refused($q$select decrypted_secret from vault.decrypted_secrets$q$)
  and refused($q$select public.gcal_enqueue('ca1a0000-0000-0000-0000-0000000000a2')$q$));
reset role;
/* в Supabase служебная роль обходит правила доступа (в заглушке — нет), поэтому права на очередь проверяем напрямую */
select t_gq('служебная роль: аренда и выдача очереди ей доступны',
  has_function_privilege('service_role', 'public.gcal_take(int, int)', 'execute') and has_function_privilege('service_role', 'public.gcal_lease(uuid, int)', 'execute')
  and has_function_privilege('service_role', 'public.gcal_release(uuid)', 'execute') and has_function_privilege('service_role', 'public.gcal_mail_quota(uuid, int)', 'execute'));
select t_gq('служебная роль: состояние гостей событий читает и пишет',
  has_table_privilege('service_role', 'public.gcal_event_state', 'select') and has_table_privilege('service_role', 'public.gcal_event_state', 'insert')
  and has_table_privilege('service_role', 'public.gcal_event_state', 'update') and has_table_privilege('service_role', 'public.gcal_event_state', 'delete'));
select t_gq('служебная роль: очередь читает, правит и чистит',
  has_table_privilege('service_role', 'public.gcal_sync_queue', 'select') and has_table_privilege('service_role', 'public.gcal_sync_queue', 'update')
  and has_table_privilege('service_role', 'public.gcal_sync_queue', 'delete'));
set role service_role;
select t_gq('служебная роль: ключ сверяет, но сам ключ не читает', public.fn_secret_ok('google-cal', 'x') = false and refused($q$select decrypted_secret from vault.decrypted_secrets$q$));
reset role;

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
