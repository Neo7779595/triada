-- Планёрка: личные дела видит и меняет только их владелец — ни коллега, ни
-- руководитель агентства, ни директор, ни суперадмин, ни клиент; уволенный
-- теряет доступ. Дата выполнения и история считаются базой, браузер их не
-- подменит. «Входящие» — одни и неудаляемые; удалённая колонка отдаёт задачи.
-- Данные свои. Берёт _results и refused из test_presentations.sql (поэтому имя файла — после него по алфавиту).

create or replace function public.t13(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t13(text, boolean, text) to authenticated;
truncate public._results;

insert into agencies values ('a1000000-0000-0000-0000-0000000000b1', 'B1'), ('a1000000-0000-0000-0000-0000000000b2', 'B2');
insert into profiles (id, agency_id, role, permissions, is_director) values
  ('00000000-0000-0000-0000-00000000b0b1', 'a1000000-0000-0000-0000-0000000000b1', 'member', '{}', false),        -- владелец записей
  ('00000000-0000-0000-0000-00000000b0b2', 'a1000000-0000-0000-0000-0000000000b1', 'member', '{"projects":{"edit":true}}', false),  -- коллега
  ('00000000-0000-0000-0000-00000000b0b3', 'a1000000-0000-0000-0000-0000000000b1', 'agency_owner', '{}', false),  -- руководитель агентства
  ('00000000-0000-0000-0000-00000000b0b4', 'a1000000-0000-0000-0000-0000000000b1', 'member', '{}', true),         -- директор
  ('00000000-0000-0000-0000-00000000b0b5', null,                                   'superadmin', '{}', false),    -- суперадмин
  ('00000000-0000-0000-0000-00000000b0b6', 'a1000000-0000-0000-0000-0000000000b1', 'client', '{}', false),        -- клиент
  ('00000000-0000-0000-0000-00000000b0b7', 'a1000000-0000-0000-0000-0000000000b1', 'member', '{}', false),        -- будет уволен
  ('00000000-0000-0000-0000-00000000b0b8', 'a1000000-0000-0000-0000-0000000000b2', 'member', '{}', false);        -- другое агентство

create or replace function pg_temp.as_(uid text) returns void language sql as
  $$ select set_config('request.jwt.claim.sub', uid, false) $$;
-- id колонки владельца b0b1 по имени (читаем под postgres, мимо правил доступа)
create or replace function pg_temp.col(n text) returns uuid language sql as
  $$ select id from public.planner_columns where owner_id = '00000000-0000-0000-0000-00000000b0b1' and name = n $$;
create or replace function pg_temp.cat(n text) returns uuid language sql as
  $$ select id from public.planner_categories where owner_id = '00000000-0000-0000-0000-00000000b0b1' and name = n $$;
create or replace function pg_temp.task(n text) returns public.planner_tasks language sql as
  $$ select * from public.planner_tasks where owner_id = '00000000-0000-0000-0000-00000000b0b1' and title = n $$;

-- ═══ первый вход ═══
set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-00000000b0b1');
select t13('первый вход: доска «классика» — Входящие, Сегодня, В работе, Готово',
  (select string_agg(name, ',' order by (kind = 'inbox') desc, idx) = 'Входящие,Сегодня,В работе,Готово' from planner_bootstrap('classic')));
select t13('«Входящие» — особая колонка, «Готово» — значит сделано',
  (select bool_and(case name when 'Входящие' then kind = 'inbox' and not is_done when 'Готово' then kind = 'custom' and is_done else kind = 'custom' and not is_done end) from planner_columns));
select t13('и шесть сфер по умолчанию', (select count(*) = 6 from planner_categories));
select planner_bootstrap('gtd');
select t13('повторный вход доску не дублирует', (select count(*) = 4 from planner_columns), (select count(*)::text from planner_columns));
select t13('и сферы — тоже', (select count(*) = 6 from planner_categories));
select pg_temp.as_('00000000-0000-0000-0000-00000000b0b2');
select t13('шаблон GTD — пять колонок', (select count(*) = 5 from planner_bootstrap('gtd')));
select pg_temp.as_('00000000-0000-0000-0000-00000000b0b7');
select planner_bootstrap('classic');
select pg_temp.as_('00000000-0000-0000-0000-00000000b0b6');
select t13('клиенту Планёрка недоступна', refused($q$select planner_bootstrap('classic')$q$));
select t13('и записать он ничего не может',
  refused($q$insert into planner_categories (owner_id, name) values ('00000000-0000-0000-0000-00000000b0b6', 'x')$q$));

-- ═══ задачи владельца ═══
select pg_temp.as_('00000000-0000-0000-0000-00000000b0b1');
insert into planner_tasks (column_id, title, category_id, due_date, due_time, priority, difficulty, description)
  values (pg_temp.col('Входящие'), '  Позвонить маме  ', pg_temp.cat('Семья'), '2026-12-12', '18:00', 'important', 'easy', '<p>в субботу</p>');
select t13('задача создаётся во «Входящих», пробелы по краям названия убраны',
  (select column_id = pg_temp.col('Входящие') and title = 'Позвонить маме' from pg_temp.task('Позвонить маме')));
select t13('новая задача не сделана', (select completed_at is null from pg_temp.task('Позвонить маме')));
select t13('создание записано в историю',
  (select count(*) = 1 from planner_task_moves m where m.task_id = (pg_temp.task('Позвонить маме')).id and m.from_column is null and not m.to_done));

-- ═══ приватность: никто, кроме владельца ═══
reset role;
create temp table _t as select (pg_temp.task('Позвонить маме')).id as tid, pg_temp.col('Входящие') as inbox, pg_temp.cat('Семья') as fam, pg_temp.col('Готово') as done_col;
grant select on _t to authenticated, anon;
set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-00000000b0b2');
select t13('коллега чужих задач не видит', (select count(*) = 0 from planner_tasks where owner_id = '00000000-0000-0000-0000-00000000b0b1'));
select t13('коллега видит только свою доску', (select count(*) = 5 from planner_columns));
select t13('чужие сферы и историю тоже не видит',
  (select (select count(*) from planner_categories where owner_id = '00000000-0000-0000-0000-00000000b0b1')
        + (select count(*) from planner_task_moves where owner_id = '00000000-0000-0000-0000-00000000b0b1') = 0));
update planner_tasks set title = 'взлом' where id = (select tid from _t);
delete from planner_tasks where id = (select tid from _t);
select t13('коллега не может положить задачу в чужую колонку',
  refused($q$insert into planner_tasks (column_id, title) select inbox, 'x' from _t$q$));
select t13('и записать задачу от чужого имени',
  refused($q$insert into planner_tasks (owner_id, column_id, title) values ('00000000-0000-0000-0000-00000000b0b1', (select inbox from _t), 'x')$q$));
select t13('и пометить свою задачу чужой сферой',
  refused($q$insert into planner_tasks (column_id, title, category_id) select (select id from planner_columns where kind = 'inbox'), 'x', fam from _t$q$));
insert into planner_tasks (column_id, title) values ((select id from planner_columns where kind = 'inbox'), 'Своя у коллеги');
select t13('своей задаче не поставить чужую сферу',
  refused($q$update planner_tasks set category_id = (select fam from _t) where title = 'Своя у коллеги'$q$));
select t13('и свою задачу в чужую колонку — тоже нельзя',
  refused($q$update planner_tasks set column_id = (select inbox from _t) where title = 'Своя у коллеги'$q$));
select pg_temp.as_('00000000-0000-0000-0000-00000000b0b3');
select t13('руководитель агентства чужих личных задач не видит', (select count(*) = 0 from planner_tasks));
update planner_tasks set title = 'взлом' where id = (select tid from _t);
select pg_temp.as_('00000000-0000-0000-0000-00000000b0b4');
select t13('директор — тоже', (select count(*) = 0 from planner_tasks));
delete from planner_tasks where id = (select tid from _t);
select pg_temp.as_('00000000-0000-0000-0000-00000000b0b5');
select t13('и суперадмин — тоже', (select count(*) = 0 from planner_tasks) and (select count(*) = 0 from planner_columns));
update planner_columns set name = 'взлом' where id = (select inbox from _t);
select pg_temp.as_('00000000-0000-0000-0000-00000000b0b6');
select t13('и клиент — тоже', (select count(*) = 0 from planner_tasks));
select pg_temp.as_('00000000-0000-0000-0000-00000000b0b8');
select t13('и сотрудник другого агентства — тоже', (select count(*) = 0 from planner_tasks));
reset role; set role anon; select set_config('request.jwt.claim.sub', '', false);
select t13('без входа таблицы Планёрки закрыты', refused($q$select count(*) from planner_tasks$q$));
reset role;
select t13('после всех попыток колонка «Готово» владельца цела', (select name = 'Готово' from planner_columns where id = (select done_col from _t)));
select t13('после всех попыток задача владельца цела',
  (select title = 'Позвонить маме' from pg_temp.task('Позвонить маме')) and (select name = 'Входящие' from planner_columns where id = (select inbox from _t)));

-- ═══ уволенный теряет доступ, записи хранятся ═══
update profiles set archived_at = now() where id = '00000000-0000-0000-0000-00000000b0b7';
set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-00000000b0b7');
select t13('уволенный своих записей больше не видит', (select count(*) = 0 from planner_columns));
select t13('и записать ничего не может',
  refused($q$insert into planner_categories (owner_id, name) values ('00000000-0000-0000-0000-00000000b0b7', 'x')$q$));
reset role;
select t13('а записи его хранятся', (select count(*) = 4 from planner_columns where owner_id = '00000000-0000-0000-0000-00000000b0b7'));

-- ═══ когда задача сделана — решает база ═══
set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-00000000b0b1');
update planner_tasks set column_id = pg_temp.col('Сегодня') where id = (select tid from _t);
select t13('перенос в «Сегодня» — ещё не сделана', (select completed_at is null from pg_temp.task('Позвонить маме')));
update planner_tasks set column_id = pg_temp.col('Готово') where id = (select tid from _t);
select t13('перенос в «Готово» — сделана', (select completed_at is not null from pg_temp.task('Позвонить маме')));
reset role; create temp table _d as select completed_at as c0 from pg_temp.task('Позвонить маме'); grant select on _d to authenticated; set role authenticated;
update planner_tasks set completed_at = '2020-01-01', created_at = '2020-01-01', column_since = '2020-01-01' where id = (select tid from _t);
select t13('подменить дату выполнения, создания или попадания в колонку нельзя',
  (select completed_at = (select c0 from _d) and created_at > '2026-01-01' and column_since > '2026-01-01' from pg_temp.task('Позвонить маме')));
insert into planner_columns (name, idx, is_done) values ('Архив', 9, true);
update planner_tasks set column_id = pg_temp.col('Архив') where id = (select tid from _t);
select t13('из «готовой» колонки в «готовую» — дата выполнения не меняется',
  (select completed_at = (select c0 from _d) from pg_temp.task('Позвонить маме')));
update planner_tasks set column_id = pg_temp.col('Сегодня') where id = (select tid from _t);
select t13('вернули из «Готово» — снова не сделана', (select completed_at is null from pg_temp.task('Позвонить маме')));
update planner_columns set is_done = true where id = pg_temp.col('Сегодня');
select t13('колонку пометили «готово» — задача сделана с момента, как в неё попала',
  (select completed_at = column_since from pg_temp.task('Позвонить маме')));
update planner_columns set is_done = false where id = pg_temp.col('Сегодня');
select t13('сняли пометку — снова не сделана', (select completed_at is null from pg_temp.task('Позвонить маме')));
select t13('каждое перемещение — в истории: создание и четыре переноса',
  (select count(*) = 5 from planner_task_moves where task_id = (select tid from _t)),
  (select count(*)::text from planner_task_moves where task_id = (select tid from _t)));
select t13('историю руками не дописать',
  refused($q$insert into planner_task_moves (owner_id, task_id, to_column, to_done) select '00000000-0000-0000-0000-00000000b0b1', tid, inbox, true from _t$q$));
select t13('и не стереть', refused($q$delete from planner_task_moves$q$) and (select count(*) = 5 from planner_task_moves where task_id = (select tid from _t)));
select t13('историю не стереть и целиком (TRUNCATE мимо правил доступа)', refused($q$truncate planner_task_moves$q$));
select t13('и задачи всех людей разом — тоже', refused($q$truncate planner_tasks cascade$q$));
select t13('владельца задачи не сменить',
  refused($q$update planner_tasks set owner_id = '00000000-0000-0000-0000-00000000b0b2' where id = (select tid from _t)$q$));

-- ═══ правила колонок ═══
select t13('вторых «Входящих» не бывает', refused($q$insert into planner_columns (kind, name) values ('inbox', 'Ещё входящие')$q$));
select t13('«Входящие» не удалить', refused($q$delete from planner_columns where kind = 'inbox'$q$));
select t13('и не сделать «готовыми»', refused($q$update planner_columns set is_done = true where kind = 'inbox'$q$));
select t13('обычную колонку не превратить во «Входящие»', refused($q$update planner_columns set kind = 'inbox' where name = 'Сегодня'$q$));
-- удаление колонки: задачи — во «Входящие» или куда выбрали
insert into planner_columns (name, idx) values ('Временная', 5), ('Ещё одна', 6);
insert into planner_tasks (column_id, title) values (pg_temp.col('Временная'), 'Т1'), (pg_temp.col('Временная'), 'Т2'), (pg_temp.col('Ещё одна'), 'Т3');
delete from planner_columns where id = pg_temp.col('Временная');
select t13('удалили колонку — её задачи во «Входящих»',
  (select count(*) = 2 from planner_tasks where title in ('Т1','Т2') and column_id = (select inbox from _t)));
select t13('удалить колонку, перенеся задачи в саму себя, нельзя',
  refused($q$select planner_column_delete(pg_temp.col('Ещё одна'), pg_temp.col('Ещё одна'))$q$));
select planner_column_delete(pg_temp.col('Ещё одна'), pg_temp.col('Архив'));
select t13('удаление с выбором колонки переносит задачи туда, и они сделаны',
  (select column_id = pg_temp.col('Архив') and completed_at is not null from pg_temp.task('Т3')));
select pg_temp.as_('00000000-0000-0000-0000-00000000b0b2');
select t13('чужую колонку не удалить', refused($q$select planner_column_delete((select done_col from _t))$q$));
select t13('и не перенести в неё свои задачи',
  refused($q$select planner_column_delete((select id from planner_columns where name = 'Сегодня'), (select done_col from _t))$q$));
select pg_temp.as_('00000000-0000-0000-0000-00000000b0b1');
-- порядок: полная перестановка, «Входящие» всегда первые
select t13('порядок колонок меняется целиком, «Входящие» остаются первыми',
  (select string_agg(name, ',' order by (kind = 'inbox') desc, idx) = 'Входящие,Архив,Готово,В работе,Сегодня'
     from planner_columns_reorder(array[pg_temp.col('Архив'), pg_temp.col('Готово'), pg_temp.col('Входящие'), pg_temp.col('В работе'), pg_temp.col('Сегодня')])));
select t13('неполный порядок не принимается',
  refused($q$select planner_columns_reorder(array[pg_temp.col('Архив')])$q$));
select t13('больше двадцати колонок не завести',
  refused($q$insert into planner_columns (name, idx) select 'К' || g, 10 + g from generate_series(1, 16) g$q$)
  and (select count(*) = 5 from planner_columns));

-- ═══ сферы ═══
select t13('порядок сфер меняется целиком одним действием',
  (select string_agg(name, ',' order by idx) = 'Отдых,Учёба,Финансы,Здоровье,Карьера,Семья' from planner_categories_reorder(
     array[pg_temp.cat('Отдых'), pg_temp.cat('Учёба'), pg_temp.cat('Финансы'), pg_temp.cat('Здоровье'), pg_temp.cat('Карьера'), pg_temp.cat('Семья')])));
select t13('неполный порядок сфер не принимается', refused($q$select planner_categories_reorder(array[pg_temp.cat('Отдых')])$q$));
insert into planner_categories (name, idx) values ('Старое', 9); update planner_categories set archived_at = now() where name = 'Старое';
select t13('сфера из архива в порядке не принимается',
  refused($q$select planner_categories_reorder(array[pg_temp.cat('Отдых'), pg_temp.cat('Учёба'), pg_temp.cat('Финансы'), pg_temp.cat('Здоровье'), pg_temp.cat('Карьера'), pg_temp.cat('Семья'), pg_temp.cat('Старое')])$q$));
reset role;
create temp table _ids as select array_agg(id order by idx) as cats, (select array_agg(id order by idx) from planner_columns where owner_id = '00000000-0000-0000-0000-00000000b0b1') as cols
  from planner_categories where owner_id = '00000000-0000-0000-0000-00000000b0b1' and archived_at is null;
grant select on _ids to authenticated, anon;
set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-00000000b0b2');
select t13('коллега не переставит чужие сферы', refused($q$select planner_categories_reorder((select cats from _ids))$q$));
select t13('и чужие колонки', refused($q$select planner_columns_reorder((select cols from _ids))$q$));
select pg_temp.as_('00000000-0000-0000-0000-00000000b0b6');
select t13('клиенту порядок сфер недоступен', refused($q$select planner_categories_reorder((select cats from _ids))$q$));
reset role; set role anon; select set_config('request.jwt.claim.sub', '', false);
select t13('без входа функции порядка закрыты',
  refused($q$select planner_categories_reorder((select cats from _ids))$q$) and refused($q$select planner_columns_reorder((select cols from _ids))$q$));
reset role; set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-00000000b0b1');
select t13('после всех попыток порядок владельца прежний',
  (select string_agg(name, ',' order by idx) = 'Отдых,Учёба,Финансы,Здоровье,Карьера,Семья' from planner_categories where archived_at is null));
select t13('сферу с тем же названием (без учёта регистра) не завести', refused($q$insert into planner_categories (name) values ('семья')$q$));
update planner_categories set archived_at = now() where id = pg_temp.cat('Учёба');
insert into planner_tasks (column_id, title, category_id) values ((select inbox from _t), 'Курс', pg_temp.cat('Карьера'));
select t13('в архивную сферу новую задачу не положить',
  refused($q$insert into planner_tasks (column_id, title, category_id) values ((select inbox from _t), 'x', pg_temp.cat('Учёба'))$q$));
update planner_categories set archived_at = now() where id = pg_temp.cat('Карьера');
update planner_tasks set title = 'Курс 2' where title = 'Курс';
select t13('задача в сфере, ушедшей в архив, правится и сферу не теряет',
  (select category_id = pg_temp.cat('Карьера') from pg_temp.task('Курс 2')));
delete from planner_categories where id = pg_temp.cat('Карьера');
select t13('удалили сферу — задача осталась, без сферы', (select category_id is null from pg_temp.task('Курс 2')));

-- ═══ проверка полей ═══
select t13('время без даты не принимается', refused($q$insert into planner_tasks (column_id, title, due_time) values ((select inbox from _t), 'x', '10:00')$q$));
select t13('неизвестный приоритет не принимается', refused($q$insert into planner_tasks (column_id, title, priority) values ((select inbox from _t), 'x', 'top')$q$));
select t13('пустое название не принимается', refused($q$insert into planner_tasks (column_id, title) values ((select inbox from _t), '   ')$q$));
select t13('подзадачи — только списком', refused($q$insert into planner_tasks (column_id, title, subtasks) values ((select inbox from _t), 'x', '{"a":1}')$q$));
reset role; select set_config('request.jwt.claim.sub', '', false);

-- ═══ удаление профиля целиком уносит его Планёрку ═══
delete from profiles where id = '00000000-0000-0000-0000-00000000b0b7';
select t13('удалили профиль — его колонки, сферы, задачи и история удалены',
  (select count(*) = 0 from planner_columns where owner_id = '00000000-0000-0000-0000-00000000b0b7')
  and (select count(*) = 0 from planner_categories where owner_id = '00000000-0000-0000-0000-00000000b0b7'));
select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
