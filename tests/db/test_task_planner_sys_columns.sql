-- Планёрка: колонки по умолчанию и переезд задач в «Сегодня» (миграция 20261230130000).
-- Агентство D1 DeTroyd Smart: владелец Нур-Ислам (d101), сотрудник Мираншах (d102), проекты DeTroyd System и закрытый DTR SYSTEM.
-- D2 DTR SYSTEM — заморожено. D3 DeTroyd System — старая доска без меток, D4 — своя доска из одной колонки.
-- День — по Ташкенту, настоящий: «наступило утро» изображаем сроком, записанным мимо триггера (t47_due).
-- Берёт _results, refused и affected из test_presentations.sql.

create or replace function public.t47(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t47(text, boolean, text) to authenticated, anon;
truncate public._results;
create or replace function pg_temp.as_(uid text) returns void language sql as $$ select set_config('request.jwt.claim.sub', uid, false) $$;
create or replace function public.t47_day(n int default 0) returns date language sql as $$ select (now() at time zone 'Asia/Tashkent')::date + n $$;
create or replace function public.t47_t(p_title text) returns public.project_tasks language sql security definer as
  $$ select * from public.project_tasks where title = p_title and agency_id::text like 'a1470000-0000-0000-0000-0000000000d_' $$;
create or replace function public.t47_c(p_sys text, p_ag text default 'd1') returns uuid language sql security definer as
  $$ select id from public.planner_board_columns where sys = p_sys and agency_id = ('a1470000-0000-0000-0000-0000000000' || p_ag)::uuid $$;
create or replace function public.t47_at(p_title text) returns text language sql security definer as
  $$ select coalesce(c.sys, c.name) from public.project_tasks t left join public.planner_board_columns c on c.id = t.board_column_id where t.title = p_title and t.agency_id::text like 'a1470000-0000-0000-0000-0000000000d_' $$;
create or replace function public.t47_err(q text) returns text language plpgsql as $f$
begin execute q; return 'ok'; exception when others then return sqlerrm; end $f$;
create or replace function public.t47_board(p_ag text) returns text language sql security definer as
  $$ select string_agg(name || ':' || coalesce(sys, '-'), ' · ' order by idx, created_at, id) from public.planner_board_columns
      where agency_id = ('a1470000-0000-0000-0000-0000000000' || p_ag)::uuid $$;
/* срок — без переезда: так задача выглядит, когда её день наступил ночью */
create or replace function public.t47_due(p_title text, p_day date) returns void language plpgsql security definer as $f$
begin
  alter table public.project_tasks disable trigger project_tasks_today; alter table public.project_tasks disable trigger project_tasks_recur;
  update public.project_tasks set due_date = p_day where title = p_title and agency_id::text like 'a1470000-0000-0000-0000-0000000000d_';
  alter table public.project_tasks enable trigger project_tasks_today; alter table public.project_tasks enable trigger project_tasks_recur;
end $f$;
create or replace function public.t47_moves(p_title text) returns text language sql security definer as
  $$ select coalesce(string_agg(coalesce(f.sys, f.name, '∅') || '>' || coalesce(d.sys, d.name, '∅') || ':' || coalesce(right(m.by_user::text, 4), 'сама'), ' ' order by m.id), '')
       from public.planner_board_moves m left join public.planner_board_columns f on f.id = m.from_column left join public.planner_board_columns d on d.id = m.to_column
      where m.task_id = (public.t47_t(p_title)).id $$;

insert into agencies (id, name) values ('a1470000-0000-0000-0000-0000000000d1', 'DeTroyd Smart'), ('a1470000-0000-0000-0000-0000000000d2', 'DTR SYSTEM'),
  ('a1470000-0000-0000-0000-0000000000d3', 'DeTroyd System'), ('a1470000-0000-0000-0000-0000000000d4', 'DTR SYSTEM');
insert into profiles (id, agency_id, role, permissions, full_name) values
  ('00000000-0000-0000-0000-00000047d101', 'a1470000-0000-0000-0000-0000000000d1', 'agency_owner', '{}', 'Нур-Ислам'),
  ('00000000-0000-0000-0000-00000047d102', 'a1470000-0000-0000-0000-0000000000d1', 'member', '{}', 'Мираншах'),
  ('00000000-0000-0000-0000-00000047d201', 'a1470000-0000-0000-0000-0000000000d2', 'agency_owner', '{}', 'Нур-Ислам');
insert into projects (id, agency_id, name, status) values
  ('d1470000-0000-0000-0000-000000000001', 'a1470000-0000-0000-0000-0000000000d1', 'DeTroyd System', 'active'),
  ('d1470000-0000-0000-0000-000000000002', 'a1470000-0000-0000-0000-0000000000d1', 'DTR SYSTEM', 'done');

-- ═══ 1. метки ═══
set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-00000047d201'); select count(*) from planner_board_ensure();
select pg_temp.as_('00000000-0000-0000-0000-00000047d101'); select count(*) from planner_board_ensure();
select t47('новая доска — пять колонок, каждая помечена',
  t47_board('d1') = 'Inbox:inbox · Сегодня:today · В работе:active · На проверке:review · Готово:done', t47_board('d1'));
select t47('доска отдаёт кабинету и метку', (select string_agg(sys, ',' order by idx) from planner_board_ensure()) = 'inbox,today,active,review,done');
reset role; select pg_temp.as_('');
/* старая доска: имена другие, порядок записи не тот, между стартовыми стоит своя «Ждём ответа» */
insert into planner_board_columns (agency_id, name, status, idx) values
  ('a1470000-0000-0000-0000-0000000000d3', 'Сделано', 'done', 5), ('a1470000-0000-0000-0000-0000000000d3', 'Ждём ответа', 'wait', 2),
  ('a1470000-0000-0000-0000-0000000000d3', 'На день', 'wait', 1), ('a1470000-0000-0000-0000-0000000000d3', 'Входящие', 'wait', 0),
  ('a1470000-0000-0000-0000-0000000000d3', 'Делаем', 'active', 3), ('a1470000-0000-0000-0000-0000000000d3', 'Смотрим', 'review', 4);
select _planner_board_seed('a1470000-0000-0000-0000-0000000000d3');
select t47('старая доска размечена по статусу и порядку, имена любые, лишнего не создано',
  t47_board('d3') = 'Входящие:inbox · На день:today · Ждём ответа:- · Делаем:active · Смотрим:review · Сделано:done', t47_board('d3'));
insert into planner_board_columns (agency_id, name, status, idx) values ('a1470000-0000-0000-0000-0000000000d4', 'Дела', 'active', 0);
select _planner_board_seed('a1470000-0000-0000-0000-0000000000d4');
select t47('доска из одной колонки дополнена до пяти в обычном порядке',
  t47_board('d4') = 'Inbox:inbox · Сегодня:today · Дела:active · На проверке:review · Готово:done', t47_board('d4'));

/* доски, которые успели переделать до миграции: метка идёт за своей колонкой, а не за местом. Стартовый набор — десять дней назад, свои — позже */
insert into agencies (id, name) values ('a1470000-0000-0000-0000-0000000000d5', 'DTR SYSTEM'), ('a1470000-0000-0000-0000-0000000000d6', 'DTR SYSTEM'), ('a1470000-0000-0000-0000-0000000000d7', 'DTR SYSTEM'), ('a1470000-0000-0000-0000-0000000000d8', 'DTR SYSTEM');
insert into planner_board_columns (agency_id, name, status, idx, created_at) values
  ('a1470000-0000-0000-0000-0000000000d5', 'Сегодня', 'wait', 0, now() - interval '10 day'),
  ('a1470000-0000-0000-0000-0000000000d5', 'Inbox', 'wait', 1, now() - interval '10 day'),
  ('a1470000-0000-0000-0000-0000000000d5', 'В работе', 'active', 2, now() - interval '10 day'),
  ('a1470000-0000-0000-0000-0000000000d5', 'На проверке', 'review', 3, now() - interval '10 day'),
  ('a1470000-0000-0000-0000-0000000000d5', 'Готово', 'done', 4, now() - interval '10 day'),
  ('a1470000-0000-0000-0000-0000000000d6', 'Inbox', 'wait', 0, now() - interval '10 day'),
  ('a1470000-0000-0000-0000-0000000000d6', 'Пауза', 'wait', 1, now() - interval '1 day'),
  ('a1470000-0000-0000-0000-0000000000d6', 'Сегодня', 'wait', 2, now() - interval '10 day'),
  ('a1470000-0000-0000-0000-0000000000d6', 'Срочно', 'active', 3, now() - interval '1 day'),
  ('a1470000-0000-0000-0000-0000000000d6', 'В работе', 'active', 4, now() - interval '10 day'),
  ('a1470000-0000-0000-0000-0000000000d6', 'На проверке', 'review', 5, now() - interval '10 day'),
  ('a1470000-0000-0000-0000-0000000000d6', 'Готово', 'done', 6, now() - interval '10 day'),
  ('a1470000-0000-0000-0000-0000000000d7', 'Inbox', 'wait', 0, now() - interval '10 day'),
  ('a1470000-0000-0000-0000-0000000000d7', 'Ждём клиента', 'wait', 1, now() - interval '1 day'),
  ('a1470000-0000-0000-0000-0000000000d7', 'В работе', 'active', 2, now() - interval '10 day'),
  ('a1470000-0000-0000-0000-0000000000d7', 'На проверке', 'review', 3, now() - interval '10 day'),
  ('a1470000-0000-0000-0000-0000000000d7', 'Готово', 'done', 4, now() - interval '10 day'),
  ('a1470000-0000-0000-0000-0000000000d8', 'Очередь', 'wait', 0, now() - interval '10 day'),
  ('a1470000-0000-0000-0000-0000000000d8', 'Ждём клиента', 'wait', 1, now() - interval '1 day'),
  ('a1470000-0000-0000-0000-0000000000d8', 'День', 'wait', 2, now() - interval '10 day'),
  ('a1470000-0000-0000-0000-0000000000d8', 'В работе', 'active', 3, now() - interval '10 day'),
  ('a1470000-0000-0000-0000-0000000000d8', 'На проверке', 'review', 4, now() - interval '10 day'),
  ('a1470000-0000-0000-0000-0000000000d8', 'Готово', 'done', 5, now() - interval '10 day');
select _planner_board_seed('a1470000-0000-0000-0000-0000000000d5'); select _planner_board_seed('a1470000-0000-0000-0000-0000000000d6'); select _planner_board_seed('a1470000-0000-0000-0000-0000000000d7'); select _planner_board_seed('a1470000-0000-0000-0000-0000000000d8');
select t47('«Сегодня» переставили перед Inbox — метки остались при своих', t47_board('d5') = 'Сегодня:today · Inbox:inbox · В работе:active · На проверке:review · Готово:done', t47_board('d5'));
select t47('свои колонки между стартовыми меток не получают', t47_board('d6') = 'Inbox:inbox · Пауза:- · Сегодня:today · Срочно:- · В работе:active · На проверке:review · Готово:done', t47_board('d6'));
select t47('«Сегодня» удалили раньше — создана заново, чужая не занята', t47_board('d7') = 'Inbox:inbox · Сегодня:today · Ждём клиента:- · В работе:active · На проверке:review · Готово:done', t47_board('d7'));
select t47('стартовые переименовали — узнаём по общему времени создания', t47_board('d8') = 'Очередь:inbox · Ждём клиента:- · День:today · В работе:active · На проверке:review · Готово:done', t47_board('d8'));

-- ═══ 2. удалить и сменить статус нельзя, остальное можно ═══
set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-00000047d101');
select t47('владелец не удаляет ни одну из пяти', (select bool_and(t47_err(format('delete from planner_board_columns where id = %L', id)) like 'planner_column_%') from planner_board_columns)
  and (select count(*) = 5 from planner_board_columns));
select t47('«Сегодня» — не последняя «Ожидания», и всё равно отказ planner_column_sys',
  t47_err($q$delete from planner_board_columns where sys = 'today'$q$) = 'planner_column_sys', t47_err($q$delete from planner_board_columns where sys = 'today'$q$));
select t47('статус пустой «Сегодня» не сменить', t47_err($q$update planner_board_columns set status = 'active' where sys = 'today'$q$) = 'planner_column_sys');
select t47('метку не снять и не переставить', t47_err($q$update planner_board_columns set sys = null where sys = 'today'$q$) = 'planner_column_sys'
  and t47_err($q$update planner_board_columns set sys = 'today' where sys = 'inbox'$q$) = 'planner_column_sys');
select t47('переименовать, перекрасить, переставить, поставить лимит — можно',
  affected($q$update planner_board_columns set name = 'На сегодня', color = '#8A8FFF', idx = 7, wip_limit = 1 where sys = 'today'$q$) = 1);
update planner_board_columns set name = 'Сегодня', idx = 1 where sys = 'today';
insert into planner_board_columns (agency_id, name, status, idx, sys) values ('a1470000-0000-0000-0000-0000000000d1', 'Ждём ответа', 'wait', 9, 'today');
select t47('присланная снаружи метка у новой колонки не принимается', (select sys is null from planner_board_columns where name = 'Ждём ответа'));
select t47('у своей пустой колонки статус меняется', affected($q$update planner_board_columns set status = 'active' where name = 'Ждём ответа'$q$) = 1);
update planner_board_columns set status = 'wait' where name = 'Ждём ответа';
reset role; select pg_temp.as_('');
select t47('служебный ключ колонку по умолчанию тоже не удаляет', t47_err($q$delete from planner_board_columns where id = t47_c('done')$q$) like 'planner_column_%');
/* колонка пропала мимо правил — доска её возвращает */
alter table planner_board_columns disable trigger planner_board_columns_guard;
delete from planner_board_columns where id = t47_c('today');
alter table planner_board_columns enable trigger planner_board_columns_guard;
set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-00000047d101'); select count(*) from planner_board_ensure();
select t47('пропавшая «Сегодня» вернулась на своё место, своя колонка её не заменила',
  t47_board('d1') = 'Inbox:inbox · Сегодня:today · В работе:active · На проверке:review · Готово:done · Ждём ответа:-', t47_board('d1'));
update planner_board_columns set wip_limit = 1 where sys = 'today';

-- ═══ 3. срок «сегодня» при создании и правке ═══
insert into project_tasks (title, due_date) values ('Сверка', t47_day());
select t47('дело создано со сроком на сегодня — сразу в «Сегодня», статус «Ожидание»', t47_at('Сверка') = 'today' and (t47_t('Сверка')).status = 'wait', t47_at('Сверка'));
insert into project_tasks (title, due_date, board_column_id) values ('Акт', t47_day(1), t47_c('inbox'));
select t47('со сроком на завтра — в Inbox', t47_at('Акт') = 'inbox');
insert into project_tasks (title, due_date) values ('Долг', t47_day(-1)), ('Без срока', null);
select t47('просроченное и без срока — в Inbox', t47_at('Долг') = 'inbox' and t47_at('Без срока') = 'inbox');
insert into project_tasks (title, due_date, board_column_id) values ('Ответ банка', t47_day(), t47_c('active')), ('Письмо', t47_day(), (select id from planner_board_columns where name = 'Ждём ответа'));
select t47('в выбранной колонке — своей или «В работе» — срок на сегодня карточку не двигает', t47_at('Ответ банка') = 'active' and t47_at('Письмо') = 'Ждём ответа',
  t47_at('Ответ банка') || ' ' || t47_at('Письмо'));
update project_tasks set due_date = t47_day() where title = 'Акт';
select t47('срок сменили на сегодня — карточка в конце «Сегодня», хотя лимит 1 уже занят',
  t47_at('Акт') = 'today' and (t47_t('Акт')).board_pos > (t47_t('Сверка')).board_pos, t47_at('Акт'));
select t47('в журнале — один переезд без автора; статус не менялся и в истории статусов только создание',
  t47_moves('Акт') = 'inbox>today:сама', t47_moves('Акт'));
reset role;
select t47('история статусов — одна строка, создание', (select count(*) = 1 from task_history where task_id = (t47_t('Акт')).id));
set role authenticated;
select count(*) from (select planner_task_place((t47_t('Акт')).id, t47_c('inbox'))) z;
update project_tasks set title = 'Акт', due_date = t47_day(), priority = 'urgent' where title = 'Акт';
select t47('вернул в Inbox руками, правит другое — тот же срок карточку не уносит', t47_at('Акт') = 'inbox', t47_moves('Акт'));
reset role; select pg_temp.as_('');
select count(*) from (select planner_today_sweep()) z;
select t47('и обход сегодня с ним не спорит', t47_at('Акт') = 'inbox', t47_at('Акт'));
set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-00000047d101');
update project_tasks set due_date = t47_day(2) where title = 'Акт';
update project_tasks set due_date = t47_day() where title = 'Акт';
select t47('срок сменили и снова поставили сегодня — переехала', t47_at('Акт') = 'today', t47_moves('Акт'));
select count(*) from create_project_task(jsonb_build_object('project_id', 'd1470000-0000-0000-0000-000000000001', 'title', 'Контент-план', 'due_date', t47_day()));
select t47('задача проекта через create_project_task — так же', t47_at('Контент-план') = 'today', t47_at('Контент-план'));
select count(*) from create_project_task(jsonb_build_object('project_id', 'd1470000-0000-0000-0000-000000000001', 'title', 'Съёмка', 'due_date', t47_day(3)));
select count(*) from update_project_task((t47_t('Съёмка')).id, jsonb_build_object('due_date', t47_day()));
select t47('и правка срока через update_project_task', t47_at('Съёмка') = 'today' and t47_moves('Съёмка') = 'inbox>today:сама', t47_moves('Съёмка'));
update project_tasks set status = 'active' where title = 'Съёмка';
update project_tasks set status = 'wait' where title = 'Съёмка';
reset role; select pg_temp.as_('');
create function public.t47_stop() returns trigger language plpgsql as $f$ begin if new.title = 'Съёмка' then raise exception 'нельзя'; end if; return new; end $f$;
create trigger t47_stop before update on public.project_tasks for each row execute function public.t47_stop();
select t47('никто не переехал из-за ошибки — обход падает, а не молчит', t47_err('select public.planner_today_sweep()') like 'planner today: 1 not moved: нельзя%', t47_err('select public.planner_today_sweep()'));
drop trigger t47_stop on public.project_tasks; drop function public.t47_stop();
select count(*) from (select planner_today_sweep()) z;
select t47('вернули в «Ожидание» сменой статуса — колонку не выбирали, обход уносит в «Сегодня»', t47_at('Съёмка') = 'today', t47_moves('Съёмка'));
set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-00000047d101');

-- ═══ 4. наступил день ═══
insert into project_tasks (title, due_date) values ('Утро 1', t47_day(5)), ('Утро 2', t47_day(5)), ('Вчерашний возврат', t47_day(5)), ('Из удалённой', t47_day(5));
update project_tasks set due_date = t47_day(5), board_column_id = (select id from planner_board_columns where name = 'Ждём ответа') where title in ('Письмо', 'Из удалённой');
insert into project_tasks (title, project_id, due_date) values ('Сдача', 'd1470000-0000-0000-0000-000000000001', t47_day(5)), ('Архив', 'd1470000-0000-0000-0000-000000000002', t47_day(5));
select count(*) from (select planner_task_place((t47_t('Вчерашний возврат')).id, t47_c('today'))) z;
select count(*) from (select planner_task_place((t47_t('Вчерашний возврат')).id, t47_c('inbox'))) z;
insert into project_tasks (title, due_date, recur) values ('Отчёт', t47_day(-1), '{"freq":"daily"}');
update project_tasks set status = 'done' where title = 'Отчёт';
reset role; select pg_temp.as_('');
update planner_board_moves set at = at - interval '1 day' where task_id = (t47_t('Вчерашний возврат')).id;
insert into project_tasks (title, agency_id, visibility, due_date) values ('Заморожена', 'a1470000-0000-0000-0000-0000000000d2', 'team', t47_day(5));
update agencies set status = 'suspended' where id = 'a1470000-0000-0000-0000-0000000000d2';
select t47_due(x, t47_day()) from unnest(array['Утро 1', 'Утро 2', 'Вчерашний возврат', 'Письмо', 'Сдача', 'Архив', 'Заморожена', 'Из удалённой']) x;
set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-00000047d101');
insert into planner_board_columns (agency_id, name, status, idx) values ('a1470000-0000-0000-0000-0000000000d1', 'Временная', 'wait', 11);
update project_tasks set board_column_id = (select id from planner_board_columns where name = 'Временная') where title = 'Из удалённой';
delete from planner_board_columns where name = 'Временная';
select t47('своя колонка удаляется, её карточка — в Inbox', t47_at('Из удалённой') = 'inbox' and (select count(*) = 6 from planner_board_columns), t47_at('Из удалённой'));
reset role; select pg_temp.as_('');
create temp table t47_was as select id, title, to_jsonb(t) - 'board_column_id' - 'board_pos' as j from project_tasks t;
create temp table t47_n as select (select count(*) from task_history) as h, planner_today_sweep() as n;
select t47('утром переехали пятеро: дела «Утро 1», «Утро 2», «Вчерашний возврат», «Из удалённой» и задача проекта «Сдача»',
  (select n = 5 from t47_n) and (select bool_and(t47_at(x) = 'today') from unnest(array['Утро 1', 'Утро 2', 'Вчерашний возврат', 'Из удалённой', 'Сдача']) x),
  (select n::text from t47_n));
select t47('порядок прежний: «Утро 1» выше «Утро 2»', (t47_t('Утро 1')).board_pos < (t47_t('Утро 2')).board_pos);
select t47('на месте: своя колонка, закрытый проект, замороженное агентство, просроченное',
  t47_at('Письмо') = 'Ждём ответа' and t47_at('Архив') = 'inbox' and t47_at('Заморожена') = 'inbox' and t47_at('Долг') = 'inbox',
  concat_ws(' ', t47_at('Письмо'), t47_at('Архив'), t47_at('Заморожена'), t47_at('Долг')));
select t47('кроме колонки и места у задач не изменилось ничего, история статусов та же',
  not exists (select 1 from project_tasks t join t47_was w on w.id = t.id where to_jsonb(t) - 'board_column_id' - 'board_pos' is distinct from w.j)
  and (select count(*) from task_history) = (select h from t47_n));
select t47('в журнале переезд без автора', t47_moves('Утро 1') = 'inbox>today:сама', t47_moves('Утро 1'));
select t47('повторный обход никого не двигает', planner_today_sweep() = 0);
select t47_due('Отчёт', t47_day());
create temp table t47_n2 as select planner_today_sweep() as n;
select t47('следующий раз повтора остался «созданным сам» и после переезда',
  (select n = 1 from t47_n2)
  and (select recur_auto and board_column_id = t47_c('today') from project_tasks where agency_id::text like 'a1470000-0000-0000-0000-0000000000d_' and title = 'Отчёт' and status = 'wait'),
  (select string_agg(status || ' ' || recur_auto || ' ' || due_date || ' ' || (board_column_id = t47_c('today')), '; ') from project_tasks where agency_id::text like 'a1470000-0000-0000-0000-0000000000d_' and title = 'Отчёт'));

-- ═══ 5. права и удаление агентства ═══
set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-00000047d102');
select t47('сотрудник обход и разметку не вызывает', refused($q$select planner_today_sweep()$q$) and refused($q$select _planner_board_seed('a1470000-0000-0000-0000-0000000000d1')$q$));
insert into project_tasks (title, due_date) values ('Своё дело', t47_day());
select t47('у сотрудника без права на колонки задача переезжает так же', t47_at('Своё дело') = 'today', t47_at('Своё дело'));
reset role; select pg_temp.as_('');
insert into project_tasks (title, agency_id, visibility, due_date) values ('Старое', 'a1470000-0000-0000-0000-0000000000d3', 'team', t47_day());
commit;   -- задача записана раньше удаления, как в жизни (без этой строки одна транзакция перепроверяла бы её ссылку на агентство)
select t47('агентство удаляется целиком вместе с колонками по умолчанию и задачами',
  affected($q$delete from agencies where id = 'a1470000-0000-0000-0000-0000000000d3'$q$) = 1 and t47_board('d3') is null and (t47_t('Старое')).id is null);
-- за собой — всё: другие проверки ищут колонки по имени без агентства
delete from project_tasks where agency_id in ('a1470000-0000-0000-0000-0000000000d1', 'a1470000-0000-0000-0000-0000000000d2', 'a1470000-0000-0000-0000-0000000000d4', 'a1470000-0000-0000-0000-0000000000d5', 'a1470000-0000-0000-0000-0000000000d6', 'a1470000-0000-0000-0000-0000000000d7', 'a1470000-0000-0000-0000-0000000000d8');
delete from projects where agency_id in ('a1470000-0000-0000-0000-0000000000d1', 'a1470000-0000-0000-0000-0000000000d2', 'a1470000-0000-0000-0000-0000000000d4', 'a1470000-0000-0000-0000-0000000000d5', 'a1470000-0000-0000-0000-0000000000d6', 'a1470000-0000-0000-0000-0000000000d7', 'a1470000-0000-0000-0000-0000000000d8');
delete from profiles where agency_id in ('a1470000-0000-0000-0000-0000000000d1', 'a1470000-0000-0000-0000-0000000000d2', 'a1470000-0000-0000-0000-0000000000d4', 'a1470000-0000-0000-0000-0000000000d5', 'a1470000-0000-0000-0000-0000000000d6', 'a1470000-0000-0000-0000-0000000000d7', 'a1470000-0000-0000-0000-0000000000d8');
commit;
delete from agencies where id in ('a1470000-0000-0000-0000-0000000000d1', 'a1470000-0000-0000-0000-0000000000d2', 'a1470000-0000-0000-0000-0000000000d4', 'a1470000-0000-0000-0000-0000000000d5', 'a1470000-0000-0000-0000-0000000000d6', 'a1470000-0000-0000-0000-0000000000d7', 'a1470000-0000-0000-0000-0000000000d8');

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
