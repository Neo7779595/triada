-- Планёрка · повторяющиеся задачи. Ожидания посчитаны на бумаге по календарю:
-- 10.12.2026 — четверг; 07.12 и 14.12.2026 — понедельники; 28.12.2026 — понедельник;
-- февраль 2027 — 28 дней; 2028 — високосный.
-- Идёт после test_task_planner_myday.sql; свой сотрудник b0ba со свежей доской «классика».

create or replace function public.t15(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t15(text, boolean, text) to authenticated;
truncate public._results;
create or replace function pg_temp.as_(uid text) returns void language sql as
  $$ select set_config('request.jwt.claim.sub', uid, false) $$;
create or replace function pg_temp.nx(r text, due text, today text) returns text language sql as
  $$ select coalesce(public.planner_recur_next(r::jsonb, due::date, today::date)::text, 'null') $$;

-- ── следующая дата: первая дата графика после max(срок, сегодня)
select t15('каждый день, сделано в срок 10.12 → 11.12',            pg_temp.nx('{"freq":"daily"}', '2026-12-10', '2026-12-10') = '2026-12-11', pg_temp.nx('{"freq":"daily"}', '2026-12-10', '2026-12-10'));
select t15('каждый день, срок 08.12, сделано 10.12 → 11.12 (пропущенные не копятся)', pg_temp.nx('{"freq":"daily"}', '2026-12-08', '2026-12-10') = '2026-12-11', pg_temp.nx('{"freq":"daily"}', '2026-12-08', '2026-12-10'));
select t15('каждые 3 дня от 01.12 (01, 04, 07, 10, 13), сделано 10.12 → 13.12', pg_temp.nx('{"freq":"daily","every":3}', '2026-12-01', '2026-12-10') = '2026-12-13', pg_temp.nx('{"freq":"daily","every":3}', '2026-12-01', '2026-12-10'));
select t15('каждые 2 дня, срок 15.12, сделано раньше (10.12) → 17.12', pg_temp.nx('{"freq":"daily","every":2}', '2026-12-15', '2026-12-10') = '2026-12-17', pg_temp.nx('{"freq":"daily","every":2}', '2026-12-15', '2026-12-10'));
select t15('по будням: пт 11.12 → пн 14.12',                         pg_temp.nx('{"freq":"weekdays"}', '2026-12-11', '2026-12-11') = '2026-12-14', pg_temp.nx('{"freq":"weekdays"}', '2026-12-11', '2026-12-11'));
select t15('по будням: срок ср 09.12, сделано чт 10.12 → пт 11.12', pg_temp.nx('{"freq":"weekdays"}', '2026-12-09', '2026-12-10') = '2026-12-11', pg_temp.nx('{"freq":"weekdays"}', '2026-12-09', '2026-12-10'));
select t15('по понедельникам: срок пн 07.12, закрыли в ср 09.12 → пн 14.12', pg_temp.nx('{"freq":"weekly","days":[1]}', '2026-12-07', '2026-12-09') = '2026-12-14', pg_temp.nx('{"freq":"weekly","days":[1]}', '2026-12-07', '2026-12-09'));
select t15('пн и ср: срок пн 14.12, сделано раньше → ср 16.12',     pg_temp.nx('{"freq":"weekly","days":[1,3]}', '2026-12-14', '2026-12-10') = '2026-12-16', pg_temp.nx('{"freq":"weekly","days":[1,3]}', '2026-12-14', '2026-12-10'));
select t15('пятница раз в 2 недели от пт 11.12 → 25.12, а не 18.12', pg_temp.nx('{"freq":"weekly","every":2,"days":[5]}', '2026-12-11', '2026-12-11') = '2026-12-25', pg_temp.nx('{"freq":"weekly","every":2,"days":[5]}', '2026-12-11', '2026-12-11'));
select t15('по понедельникам через год: пн 28.12.2026 → пн 04.01.2027', pg_temp.nx('{"freq":"weekly","days":[1]}', '2026-12-28', '2026-12-28') = '2027-01-04', pg_temp.nx('{"freq":"weekly","days":[1]}', '2026-12-28', '2026-12-28'));
select t15('31-го числа: 31.01.2027 → 28.02.2027 (нет 31-го — последний день)', pg_temp.nx('{"freq":"monthly","day":31}', '2027-01-31', '2027-01-31') = '2027-02-28', pg_temp.nx('{"freq":"monthly","day":31}', '2027-01-31', '2027-01-31'));
select t15('31-го числа: после 28.02 — снова 31-е: 31.03.2027',     pg_temp.nx('{"freq":"monthly","day":31}', '2027-02-28', '2027-02-28') = '2027-03-31', pg_temp.nx('{"freq":"monthly","day":31}', '2027-02-28', '2027-02-28'));
select t15('15-го раз в 3 месяца от 15.12.2026, сделано 01.02.2027 → 15.03.2027', pg_temp.nx('{"freq":"monthly","every":3,"day":15}', '2026-12-15', '2027-02-01') = '2027-03-15', pg_temp.nx('{"freq":"monthly","every":3,"day":15}', '2026-12-15', '2027-02-01'));
select t15('раз в год 29.02: 29.02.2028 → 28.02.2029',              pg_temp.nx('{"freq":"yearly","month":2,"day":29}', '2028-02-29', '2028-02-29') = '2029-02-28', pg_temp.nx('{"freq":"yearly","month":2,"day":29}', '2028-02-29', '2028-02-29'));
select t15('раз в год 10.12, сделано 01.03.2027 → 10.12.2027',      pg_temp.nx('{"freq":"yearly","month":12,"day":10}', '2026-12-10', '2027-03-01') = '2027-12-10', pg_temp.nx('{"freq":"yearly","month":12,"day":10}', '2026-12-10', '2027-03-01'));
select t15('по понедельникам раз в 2 недели от пн 02.11, сделано 10.12: 02.11, 16.11, 30.11, 14.12 → 14.12 (07.12 — не та неделя)',
  pg_temp.nx('{"freq":"weekly","every":2,"days":[1]}', '2026-11-02', '2026-12-10') = '2026-12-14', pg_temp.nx('{"freq":"weekly","every":2,"days":[1]}', '2026-11-02', '2026-12-10'));
select t15('«до 10.12» и следующая 11.12 — повтор закончился',      pg_temp.nx('{"freq":"daily","until":"2026-12-10"}', '2026-12-10', '2026-12-10') = 'null', pg_temp.nx('{"freq":"daily","until":"2026-12-10"}', '2026-12-10', '2026-12-10'));
select t15('«до 11.12» — 11.12 ещё можно',                          pg_temp.nx('{"freq":"daily","until":"2026-12-11"}', '2026-12-10', '2026-12-10') = '2026-12-11', pg_temp.nx('{"freq":"daily","until":"2026-12-11"}', '2026-12-10', '2026-12-10'));

-- ── правило: мусор не принимается
select t15('правила-мусор не проходят: hourly, неделя без дней, день 0, дубли дней, every 0, 400 дней, 32-е, 30.02, лишний ключ, 13-й месяц в until, «;» в tz, будни через 2',
  not public.planner_recur_ok('{"freq":"hourly"}') and not public.planner_recur_ok('{"freq":"weekly"}')
  and not public.planner_recur_ok('{"freq":"weekly","days":[0]}') and not public.planner_recur_ok('{"freq":"weekly","days":[1,1]}')
  and not public.planner_recur_ok('{"freq":"daily","every":0}') and not public.planner_recur_ok('{"freq":"daily","every":400}')
  and not public.planner_recur_ok('{"freq":"monthly","day":32}') and not public.planner_recur_ok('{"freq":"yearly","month":2,"day":30}')
  and not public.planner_recur_ok('{"freq":"daily","x":1}') and not public.planner_recur_ok('{"freq":"daily","until":"2026-13-01"}')
  and not public.planner_recur_ok('{"freq":"daily","tz":"Asia/Tashkent;drop"}') and not public.planner_recur_ok('{"freq":"weekdays","every":2}'));
select t15('правильные проходят: каждые 2 дня, пн-ср-пт, 31-го, 29.02, до даты, с поясом',
  public.planner_recur_ok('{"freq":"daily","every":2}') and public.planner_recur_ok('{"freq":"weekly","days":[1,3,5]}')
  and public.planner_recur_ok('{"freq":"monthly","day":31}') and public.planner_recur_ok('{"freq":"yearly","month":2,"day":29}')
  and public.planner_recur_ok('{"freq":"daily","until":"2027-01-01","tz":"Asia/Tashkent"}'));

-- ── триггер: сотрудник b0ba со своей доской
insert into profiles (id, agency_id, role, permissions, is_director, archived_at) values
  ('00000000-0000-0000-0000-00000000b0ba', 'a1000000-0000-0000-0000-0000000000b1', 'member', '{}', false, null);
set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-00000000b0ba');
select planner_bootstrap('classic');
create temp table _c as select
  (select id from planner_columns where name = 'Входящие') inbox, (select id from planner_columns where name = 'Сегодня') today,
  (select id from planner_columns where name = 'В работе') work, (select id from planner_columns where name = 'Готово') done,
  (select id from planner_categories where name = 'Семья') fam;
select t15('повтор без срока не принимается',
  refused($q$insert into planner_tasks (column_id, title, recur) values ((select inbox from _c), 'Без срока', '{"freq":"daily"}')$q$));
select t15('срок повторяющейся раньше 2000 или позже 2200 не принимается',
  refused($q$insert into planner_tasks (column_id, title, due_date, recur) values ((select inbox from _c), 'Древняя', '1999-12-31', '{"freq":"daily"}')$q$)
  and refused($q$insert into planner_tasks (column_id, title, due_date, recur) values ((select inbox from _c), 'Далёкая', '2201-01-01', '{"freq":"daily"}')$q$));
insert into planner_tasks (column_id, title, due_date, recur, recur_next, recur_auto)
values ((select inbox from _c), 'Подделка', '2099-01-10', '{"freq":"daily"}', '00000000-0000-0000-0000-0000000000ff', true);
select t15('при создании ссылку на следующую и «нетронутую копию» клиент не задаёт', (select recur_next is null and not recur_auto from planner_tasks where title = 'Подделка'));
select t15('функцию расчёта даты клиент сам не вызывает', refused($q$select public.planner_recur_next('{"freq":"daily"}', '2026-12-10', '2026-12-10')$q$));
insert into planner_tasks (column_id, title, due_date, due_time, recur, category_id, priority, difficulty, subtasks, links, description, my_day)
values ((select today from _c), 'Зарядка', '2099-01-10', '07:30', '{"freq":"daily","tz":"Asia/Tashkent"}', (select fam from _c), 'important', 'easy',
        '[{"id":"s1","title":"Разминка","done":true},{"id":"s2","title":"Планка","done":false}]', '[{"url":"https://example.com","title":"Видео"}]', 'Утром', '2099-01-10');
update planner_tasks set recur_next = '00000000-0000-0000-0000-0000000000ff' where title = 'Зарядка';
select t15('ссылку на следующую клиент не пишет', (select recur_next is null from planner_tasks where title = 'Зарядка'));

-- сделано раньше срока (срок 2099-01-10) → следующая 2099-01-11
update planner_tasks set column_id = (select done from _c) where title = 'Зарядка' and due_date = '2099-01-10';
select t15('сделали — появилась следующая на 11.01.2099, одна',
  (select count(*) = 1 from planner_tasks where title = 'Зарядка' and due_date = '2099-01-11'),
  (select string_agg(due_date::text, ',') from planner_tasks where title = 'Зарядка'));
select t15('следующая — в «Сегодня», откуда ушла выполненная, сверху; не сделана; не в «Моём дне»',
  (select column_id = (select today from _c) and completed_at is null and my_day is null
          and pos <= all (select pos from planner_tasks where column_id = (select today from _c))
     from planner_tasks where title = 'Зарядка' and due_date = '2099-01-11'));
select t15('у следующей те же время, сфера, приоритет, сложность, ссылки, описание и правило',
  (select due_time = '07:30' and category_id = (select fam from _c) and priority = 'important' and difficulty = 'easy'
          and links = '[{"url":"https://example.com","title":"Видео"}]'::jsonb and description = 'Утром' and recur = '{"freq":"daily","tz":"Asia/Tashkent"}'::jsonb
     from planner_tasks where title = 'Зарядка' and due_date = '2099-01-11'));
select t15('подзадачи у следующей сброшены, порядок тот же',
  (select subtasks = '[{"id":"s1","title":"Разминка","done":false},{"id":"s2","title":"Планка","done":false}]'::jsonb
     from planner_tasks where title = 'Зарядка' and due_date = '2099-01-11'),
  (select subtasks::text from planner_tasks where title = 'Зарядка' and due_date = '2099-01-11'));
select t15('у выполненной — ссылка на следующую',
  (select a.recur_next = b.id from planner_tasks a, planner_tasks b where a.due_date = '2099-01-10' and b.due_date = '2099-01-11' and a.title = 'Зарядка' and b.title = 'Зарядка'));
update planner_tasks set title = 'Зарядка' where title = 'Зарядка' and due_date = '2099-01-10';
update planner_tasks set column_id = (select done from _c) where title = 'Зарядка' and due_date = '2099-01-10';
select t15('правка уже выполненной и повторный перенос в «готово» второй копии не создают',
  (select count(*) = 2 from planner_tasks where title = 'Зарядка'));

-- сняли отметку: нетронутая следующая удаляется; вернули — создаётся снова
update planner_tasks set column_id = (select today from _c) where title = 'Зарядка' and due_date = '2099-01-10';
select t15('сняли отметку — нетронутая следующая удалена, ссылка пустая',
  (select count(*) = 1 from planner_tasks where title = 'Зарядка') and (select recur_next is null from planner_tasks where due_date = '2099-01-10' and title = 'Зарядка'));
update planner_tasks set column_id = (select done from _c) where title = 'Зарядка' and due_date = '2099-01-10';
select t15('снова сделали — следующая снова одна', (select count(*) = 2 from planner_tasks where title = 'Зарядка'));
update planner_tasks set title = 'Зарядка (вечером)' where title = 'Зарядка' and due_date = '2099-01-11';
update planner_tasks set column_id = (select today from _c) where title = 'Зарядка' and due_date = '2099-01-10';
select t15('следующую уже правили — при снятии отметки она остаётся, ссылка тоже',
  (select count(*) = 1 from planner_tasks where title = 'Зарядка (вечером)')
  and (select recur_next = (select id from planner_tasks where title = 'Зарядка (вечером)') from planner_tasks where title = 'Зарядка'));
update planner_tasks set column_id = (select done from _c) where title = 'Зарядка';
select t15('и при повторном «сделано» третьей копии нет', (select count(*) = 2 from planner_tasks where title like 'Зарядка%'));

-- порядок карточек — не правка: копия, у которой поменяли только место, при снятии отметки удаляется
insert into planner_tasks (column_id, title, due_date, recur) values ((select today from _c), 'Вода', '2099-01-10', '{"freq":"daily"}');
update planner_tasks set column_id = (select done from _c) where title = 'Вода' and due_date = '2099-01-10';
update planner_tasks set pos = pos - 5, my_day_pos = 77 where title = 'Вода' and due_date = '2099-01-11';
update planner_tasks set column_id = (select today from _c) where title = 'Вода' and due_date = '2099-01-10';
select t15('у копии поменяли только порядок — при снятии отметки она удалена', (select count(*) = 1 from planner_tasks where title = 'Вода'));
-- копию удалили руками → сняли отметку → снова сделали: новая копия
update planner_tasks set column_id = (select done from _c) where title = 'Вода' and due_date = '2099-01-10';
delete from planner_tasks where title = 'Вода' and completed_at is null;
update planner_tasks set column_id = (select today from _c) where title = 'Вода' and due_date = '2099-01-10';
update planner_tasks set column_id = (select done from _c) where title = 'Вода' and due_date = '2099-01-10';
select t15('копию удалили руками, отметку сняли и поставили снова — копия создана заново', (select count(*) = 2 from planner_tasks where title = 'Вода'));

-- с опозданием: срок — понедельник 06.01.2020; следующая — первый понедельник после сегодняшнего дня по Ташкенту
insert into planner_tasks (column_id, title, due_date, recur) values ((select work from _c), 'Планёрка команды', '2020-01-06', '{"freq":"weekly","days":[1],"tz":"Asia/Tashkent"}');
update planner_tasks set column_id = (select done from _c) where title = 'Планёрка команды';
select t15('сделали с опозданием — следующая: понедельник, после сегодня, не дальше недели; пропущенные не копятся',
  (select count(*) = 1 and bool_and(extract(isodow from due_date) = 1 and due_date > (now() at time zone 'Asia/Tashkent')::date
          and due_date <= (now() at time zone 'Asia/Tashkent')::date + 7)
     from planner_tasks where title = 'Планёрка команды' and completed_at is null),
  (select string_agg(due_date::text, ',') from planner_tasks where title = 'Планёрка команды'));
select t15('…и легла в «В работе», откуда ушла',
  (select column_id = (select work from _c) from planner_tasks where title = 'Планёрка команды' and completed_at is null));

-- «до» и пояс-мусор
insert into planner_tasks (column_id, title, due_date, recur) values ((select inbox from _c), 'Последний раз', '2099-01-10', '{"freq":"daily","until":"2099-01-10"}');
update planner_tasks set column_id = (select done from _c) where title = 'Последний раз';
select t15('повтор закончился («до» прошло) — следующей нет, «сделано» засчитано',
  (select count(*) = 1 and bool_and(completed_at is not null) from planner_tasks where title = 'Последний раз'));
insert into planner_tasks (column_id, title, due_date, recur) values ((select inbox from _c), 'Марс', '2099-01-10', '{"freq":"daily","tz":"Mars/Olympus"}');
update planner_tasks set column_id = (select done from _c) where title = 'Марс';
select t15('незнакомый пояс — «сделано» не падает, копия создана', (select count(*) = 2 from planner_tasks where title = 'Марс'));

-- сфера в архиве — у следующей сферы нет
insert into planner_tasks (column_id, title, due_date, recur, category_id) values ((select inbox from _c), 'Звонок маме', '2099-01-10', '{"freq":"daily"}', (select fam from _c));
update planner_categories set archived_at = now() where id = (select fam from _c);
update planner_tasks set column_id = (select done from _c) where title = 'Звонок маме';
select t15('сфера ушла в архив — следующая без сферы',
  (select category_id is null from planner_tasks where title = 'Звонок маме' and completed_at is null));
update planner_categories set archived_at = null where id = (select fam from _c);

-- колонку пометили «готово»: «сегодня» — момент пометки, а не дата попадания в колонку
insert into planner_tasks (column_id, title, due_date, recur) values ((select work from _c), 'Давняя', '2026-11-01', '{"freq":"daily","tz":"Asia/Tashkent"}');
reset role; update public.planner_tasks set column_since = '2026-11-01 09:00+05' where title = 'Давняя';
set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-00000000b0ba');
update planner_columns set is_done = true where id = (select work from _c);
select t15('пометили колонку «готово» — копия давней ежедневной задачи на завтра, а не на 02.11',
  (select due_date = (now() at time zone 'Asia/Tashkent')::date + 1 from planner_tasks where title = 'Давняя' and completed_at is null),
  (select string_agg(due_date::text, ',') from planner_tasks where title = 'Давняя'));
update planner_columns set is_done = false where id = (select work from _c);
select t15('сняли с колонки «готово» — нетронутые копии удалены', (select count(*) = 1 from planner_tasks where title = 'Давняя'));
delete from planner_tasks where title = 'Давняя';

-- колонку пометили «готово» целиком — следующие во «Входящие»
insert into planner_tasks (column_id, title, due_date, recur) values ((select work from _c), 'Отчёт', '2099-01-10', '{"freq":"monthly","day":10}');
update planner_columns set is_done = true where id = (select work from _c);
select t15('колонку «В работе» пометили готовой — следующая (10.02.2099) во «Входящих»',
  (select column_id = (select inbox from _c) from planner_tasks where title = 'Отчёт' and due_date = '2099-02-10'));
update planner_columns set is_done = false where id = (select work from _c);

-- клиент и уволенный чужую повторяющуюся задачу не отмечают
select pg_temp.as_('00000000-0000-0000-0000-00000000b0b6');
update planner_tasks set column_id = column_id where title = 'Вода' and due_date = '2099-01-10';
select pg_temp.as_('00000000-0000-0000-0000-00000000b0b9');
update planner_tasks set column_id = column_id where title = 'Вода' and due_date = '2099-01-10';
set role anon;
select t15('аноним проверку правила не вызывает', refused($q$select public.planner_recur_ok('{"freq":"daily"}')$q$));
reset role;
select t15('клиент и уволенный копий не плодят', (select count(*) = 2 from public.planner_tasks where title = 'Вода'));
set role authenticated;

-- нагрузка и лимит: 1000 повторяющихся задач в колонке, пометка «готово» — в пределах 8 с (лимит Supabase на запрос)
insert into profiles (id, agency_id, role, permissions, is_director, archived_at) values
  ('00000000-0000-0000-0000-00000000b0bb', 'a1000000-0000-0000-0000-0000000000b1', 'member', '{}', false, null);
select pg_temp.as_('00000000-0000-0000-0000-00000000b0bb');
select planner_bootstrap('classic');
insert into planner_tasks (column_id, title, due_date, recur)
  select (select id from planner_columns where name = 'В работе'), 'Массово ' || g, '2099-01-10', '{"freq":"daily","tz":"Asia/Tashkent"}' from generate_series(1, 1000) g;
create temp table _t0 as select clock_timestamp() t;
set statement_timeout = '8s';
update planner_columns set is_done = true where name = 'В работе';
reset statement_timeout;
select t15('1000 повторяющихся задач: колонку пометили «готово» за 8 с, копий ровно 1000',
  (select count(*) = 1000 from planner_tasks where title like 'Массово %' and completed_at is null),
  (select extract(epoch from clock_timestamp() - t)::text || ' с' from _t0));
insert into planner_tasks (column_id, title) select (select id from planner_columns where kind = 'inbox'), 'Заполнитель ' || g from generate_series(1, 2999) g;
insert into planner_tasks (column_id, title, due_date, recur) values ((select id from planner_columns where name = 'Сегодня'), 'Пятитысячная', '2099-01-10', '{"freq":"daily"}');
update planner_tasks set column_id = (select id from planner_columns where name = 'Готово') where title = 'Пятитысячная';
select t15('лимит 5000 достигнут: «сделано» засчитано, копии нет, задач по-прежнему 5000',
  (select completed_at is not null and recur_next is null from planner_tasks where title = 'Пятитысячная') and (select count(*) = 5000 from planner_tasks));

-- чужие: правило и копии не трогают
select pg_temp.as_('00000000-0000-0000-0000-00000000b0b1');
update planner_tasks set recur = null where title = 'Зарядка';
update planner_tasks set column_id = column_id where title = 'Зарядка';
reset role; select set_config('request.jwt.claim.sub', '', false);
select t15('коллега чужое правило не меняет и копий не плодит',
  (select recur is not null from planner_tasks where title = 'Зарядка') and (select count(*) = 2 from planner_tasks where title like 'Зарядка%'));

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
