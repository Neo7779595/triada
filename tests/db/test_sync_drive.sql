-- Очередь копирования загруженных файлов на Google Диск (drive_sync_queue).
-- Каждая проверка — утверждение о продукте. Ожидаемые числа посчитаны по данным
-- ниже: у проекта P1 в очередь должны попасть 7 файлов (бриф 3, отчёт 1,
-- договор 1, исходники 2), у закрытого P2 — 1, у проекта чужого агентства — 1.
-- refused() и _results — из test_presentations.sql.

create or replace function public.t7(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t7(text, boolean, text) to authenticated, anon, service_role;
grant execute on function public.refused(text) to anon, service_role;
grant usage on schema public to service_role;
truncate public._results;

-- Агентство D1 (Google подключён) с проектами P1 (идёт) и P2 (закрыт),
-- агентство D2 (Google не подключён) с проектом Q1. Сотрудник D1 и клиент.
insert into agencies values ('d1000000-0000-0000-0000-0000000000d1', 'D1'), ('d2000000-0000-0000-0000-0000000000d2', 'D2');
insert into profiles (id, agency_id, role, full_name) values
  ('00000000-0000-0000-0000-0000000000d5', 'd1000000-0000-0000-0000-0000000000d1', 'member', 'Сотрудник D1'),
  ('00000000-0000-0000-0000-0000000000d6', 'd1000000-0000-0000-0000-0000000000d1', 'client', 'Клиент D1');
insert into projects (id, agency_id, client_id, name, status) values
  ('d1a00000-0000-0000-0000-0000000000a1', 'd1000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d6', 'P1', 'active'),
  ('d1a00000-0000-0000-0000-0000000000a2', 'd1000000-0000-0000-0000-0000000000d1', null, 'P2', 'done'),
  ('d2a00000-0000-0000-0000-0000000000b1', 'd2000000-0000-0000-0000-0000000000d2', null, 'Q1', 'active');
insert into google_accounts (agency_id, status) values ('d1000000-0000-0000-0000-0000000000d1', 'active');

insert into storage.buckets (id, name) values
  ('brief-files', 'brief-files'), ('project-presentations', 'project-presentations'), ('project-docs', 'project-docs'),
  ('task-files', 'task-files'), ('booking-files', 'booking-files')
on conflict (id) do nothing;
insert into storage.objects (bucket_id, name) values
  ('brief-files', 'd1a00000-0000-0000-0000-0000000000a1/q1-1.pdf'),
  ('brief-files', 'd1a00000-0000-0000-0000-0000000000a1/q4-1.png'),
  ('brief-files', 'd2a00000-0000-0000-0000-0000000000b1/q2-1.pdf'),
  ('project-presentations', 'd1000000-0000-0000-0000-0000000000d1/d1a00000-0000-0000-0000-0000000000a1/passport/1.pdf'),
  ('project-presentations', 'd1000000-0000-0000-0000-0000000000d1/d1a00000-0000-0000-0000-0000000000a1/smm/2.pdf'),
  ('project-presentations', 'd2000000-0000-0000-0000-0000000000d2/d2a00000-0000-0000-0000-0000000000b1/smm/9.pdf'),
  ('project-docs', 'd1000000-0000-0000-0000-0000000000d1/d1a00000-0000-0000-0000-0000000000a1/3.docx'),
  ('task-files', 'd1000000-0000-0000-0000-0000000000d1/t1_scan.png'),
  ('task-files', 'd2000000-0000-0000-0000-0000000000d2/t2_secret.png'),
  ('booking-files', 'd1000000-0000-0000-0000-0000000000d1/b1.jpg');

create or replace function public._q(p uuid, k text default null) returns int language sql security definer as $$
  select count(*)::int from public.drive_sync_queue where project_id = p and (k is null or folder_key = k) $$;
grant execute on function public._q(uuid, text) to authenticated;

-- ═══ Что попадает в очередь и в какой раздел ═══
insert into project_presentations (agency_id, project_id, section, title, storage_path, size_bytes, period) values
  ('d1000000-0000-0000-0000-0000000000d1', 'd1a00000-0000-0000-0000-0000000000a1', 'passport', 'КП',
   'd1000000-0000-0000-0000-0000000000d1/d1a00000-0000-0000-0000-0000000000a1/passport/1.pdf', 10, '2026-12-01'),
  ('d1000000-0000-0000-0000-0000000000d1', 'd1a00000-0000-0000-0000-0000000000a1', 'smm', 'Отчёт ноябрь',
   'd1000000-0000-0000-0000-0000000000d1/d1a00000-0000-0000-0000-0000000000a1/smm/2.pdf', 10, '2026-12-01'),
  ('d1000000-0000-0000-0000-0000000000d1', 'd1a00000-0000-0000-0000-0000000000a1', 'smm', 'Призрак',
   'd1000000-0000-0000-0000-0000000000d1/d1a00000-0000-0000-0000-0000000000a1/smm/ghost.pdf', 10, '2026-12-01'),
  ('d2000000-0000-0000-0000-0000000000d2', 'd2a00000-0000-0000-0000-0000000000b1', 'smm', 'Чужой отчёт',
   'd2000000-0000-0000-0000-0000000000d2/d2a00000-0000-0000-0000-0000000000b1/smm/9.pdf', 10, '2026-12-01');
select t7('PDF из вкладки «Бриф» копируется в раздел брифа под своим названием',
  (select name from drive_sync_queue where path like '%/passport/1.pdf') = 'КП.pdf'
  and (select folder_key from drive_sync_queue where path like '%/passport/1.pdf') = 'brief');
select t7('PDF-отчёт SMM копируется в раздел отчётов',
  (select folder_key from drive_sync_queue where path like '%/smm/2.pdf') = 'report');
select t7('файла, которого нет в хранилище, в очереди нет', not exists (select 1 from drive_sync_queue where path like '%ghost.pdf'));

insert into project_documents (agency_id, project_id, kind, title, storage_path) values
  ('d1000000-0000-0000-0000-0000000000d1', 'd1a00000-0000-0000-0000-0000000000a1', 'upload', 'Договор',
   'd1000000-0000-0000-0000-0000000000d1/d1a00000-0000-0000-0000-0000000000a1/3.docx'),
  ('d1000000-0000-0000-0000-0000000000d1', 'd1a00000-0000-0000-0000-0000000000a1', 'contract', 'Собранный из шаблона', null);
select t7('загруженный договор — в раздел документов, расширение из пути',
  (select name || '|' || folder_key from drive_sync_queue where bucket = 'project-docs') = 'Договор.docx|docs');
select t7('договор, собранный из шаблона (его нет в хранилище), не копируется', _q('d1a00000-0000-0000-0000-0000000000a1', 'docs') = 1);

insert into project_briefs (project_id, answers) values ('d1a00000-0000-0000-0000-0000000000a1', jsonb_build_object(
  'q1', jsonb_build_object('path', 'd1a00000-0000-0000-0000-0000000000a1/q1-1.pdf', 'name', 'Бриф клиента.pdf'),
  'q2', jsonb_build_object('path', 'd2a00000-0000-0000-0000-0000000000b1/q2-1.pdf', 'name', 'чужой.pdf'),
  'q3', 'просто текст',
  'q4', jsonb_build_array(jsonb_build_object('path', 'd1a00000-0000-0000-0000-0000000000a1/q4-1.png', 'name', E'Лого\nновое'))));
select t7('файлы из ответов брифа — в раздел брифа', _q('d1a00000-0000-0000-0000-0000000000a1', 'brief') = 3,
  _q('d1a00000-0000-0000-0000-0000000000a1', 'brief')::text);
select t7('файл чужого проекта, вписанный в ответ брифа, не копируется',
  not exists (select 1 from drive_sync_queue where path like 'd2a00000%'));
select t7('перевод строки из имени убран, расширение дописано',
  (select name from drive_sync_queue where path like '%q4-1.png') = 'Лого новое.png');

-- Задачу заводит сотрудник из браузера: у него нет прав на очередь, но триггер работает.
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000d5', false);
insert into project_tasks (id, project_id, title, attachments) values ('d1c00000-0000-0000-0000-000000000001', 'd1a00000-0000-0000-0000-0000000000a1', 'Съёмка',
  jsonb_build_array(
    jsonb_build_object('type', 'link', 'url', 'https://example.com', 'name', 'ссылка'),
    jsonb_build_object('type', 'file', 'path', 'd1000000-0000-0000-0000-0000000000d1/t1_scan.png', 'name', 'scan.png'),
    jsonb_build_object('type', 'file', 'path', 'd2000000-0000-0000-0000-0000000000d2/t2_secret.png', 'name', 'secret.png'),
    jsonb_build_object('type', 'file', 'path', 'd1000000-0000-0000-0000-0000000000d1/../d2000000-0000-0000-0000-0000000000d2/t2_secret.png', 'name', 'x'),
    jsonb_build_object('type', 'file', 'path', 'd1000000-0000-0000-0000-0000000000d1/nope.png', 'name', 'n')));
select t7('файл задачи копируется в исходники, ссылки — нет', _q('d1a00000-0000-0000-0000-0000000000a1', 'source') = 1);
select t7('файл другого агентства, вписанный во вложения задачи, не копируется',
  _q('d1a00000-0000-0000-0000-0000000000a1') = 6);   -- всё, кроме брони: бриф 3, отчёт 1, договор 1, скан 1
update project_tasks set status = 'active' where id = 'd1c00000-0000-0000-0000-000000000001';
update project_tasks set attachments = attachments where id = 'd1c00000-0000-0000-0000-000000000001';
select t7('смена статуса и повторное сохранение тех же вложений копию не дублируют', _q('d1a00000-0000-0000-0000-0000000000a1', 'source') = 1);
select t7('испорченное поле вложений не мешает сохранить задачу',
  not refused($q$update project_tasks set attachments = '"oops"'::jsonb where id = 'd1c00000-0000-0000-0000-000000000001'$q$));
select t7('и сохранённое значение на месте',
  (select attachments from project_tasks where id = 'd1c00000-0000-0000-0000-000000000001') = '"oops"'::jsonb);
select t7('сотрудник не видит очередь', refused($q$select count(*) from drive_sync_queue$q$));
select t7('сотрудник не может сам дописать файл в очередь',
  refused($q$insert into drive_sync_queue (agency_id, project_id, folder_key, bucket, path, name) values ('d1000000-0000-0000-0000-0000000000d1', 'd1a00000-0000-0000-0000-0000000000a1', 'source', 'task-files', 'x', 'x')$q$)
  and refused($q$select _drive_enqueue('d1000000-0000-0000-0000-0000000000d1', 'd1a00000-0000-0000-0000-0000000000a1', 'source', 'task-files', 'd2000000-0000-0000-0000-0000000000d2/t2_secret.png', 'x')$q$));
select t7('сотрудник не может забрать порцию на копирование', refused($q$select * from drive_sync_claim(5)$q$));
reset role;

insert into bookings (agency_id, project_id, title, attachments) values
  ('d1000000-0000-0000-0000-0000000000d1', 'd1a00000-0000-0000-0000-0000000000a1', 'Съёмка в студии',
   jsonb_build_array(jsonb_build_object('type', 'file', 'path', 'd1000000-0000-0000-0000-0000000000d1/b1.jpg', 'name', 'Раскадровка.jpg'))),
  ('d1000000-0000-0000-0000-0000000000d1', null, 'Без проекта',
   jsonb_build_array(jsonb_build_object('type', 'file', 'path', 'd1000000-0000-0000-0000-0000000000d1/b1.jpg', 'name', 'b1.jpg')));
select t7('файл брони проекта — в исходники; бронь без проекта не копируется',
  _q('d1a00000-0000-0000-0000-0000000000a1', 'source') = 2 and (select count(*) from drive_sync_queue where bucket = 'booking-files') = 1);

insert into project_tasks (project_id, title, attachments) values ('d1a00000-0000-0000-0000-0000000000a2', 'Тот же скан',
  jsonb_build_array(jsonb_build_object('type', 'file', 'path', 'd1000000-0000-0000-0000-0000000000d1/t1_scan.png', 'name', 'scan.png')));
select t7('тот же файл во втором проекте агентства копируется и туда', _q('d1a00000-0000-0000-0000-0000000000a2') = 1);
select t7('итого по проекту P1: бриф 3, отчёт 1, договор 1, исходники 2', _q('d1a00000-0000-0000-0000-0000000000a1') = 7,
  _q('d1a00000-0000-0000-0000-0000000000a1')::text);

-- ═══ Без входа ═══
set role anon; select set_config('request.jwt.claim.sub', '', false);
select t7('без входа очередь недоступна', refused($q$select count(*) from drive_sync_queue$q$)
  and refused($q$select * from drive_sync_claim(5)$q$));
reset role;

-- ═══ Порция для копирования (сервер) ═══
select t7('есть файлы к копированию — расписание зовёт сервер', drive_sync_due());
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000d5', false);
select t7('сотруднику проверка расписания недоступна', refused($q$select drive_sync_due()$q$));
reset role;
set role service_role;
select t7('сервер забирает только файлы агентств с подключённым Google: 7 + 1',
  (select count(*) from drive_sync_claim(50)) = 8);
select t7('забранное повторно не выдаётся — два запуска не скопируют файл дважды',
  (select count(*) from drive_sync_claim(50)) = 0);
reset role;
select t7('всё разобрано, таблиц нет — расписание сервер не зовёт', not drive_sync_due());
-- Таблица проекта P1 лежит в корне папки проекта, раздел «ТАБЛИЦЫ» уже есть → надо перенести.
insert into google_links (agency_id, kind, entity_type, entity_id, google_id, meta) values
  ('d1000000-0000-0000-0000-0000000000d1', 'folder', 'subfolder', 'd1a00000-0000-0000-0000-0000000000a1:sheets', 'FOLDER_SHEETS', '{}'),
  ('d1000000-0000-0000-0000-0000000000d1', 'sheet', 'cp_book', 'd1a00000-0000-0000-0000-0000000000a1:book1', 'SHEET_1', '{}');
select t7('таблица не в «ТАБЛИЦЫ» — расписание зовёт сервер её перенести', drive_sync_due());
update google_links set meta = '{"folder":"FOLDER_SHEETS","folder_file":"SHEET_1"}' where google_id = 'SHEET_1';
select t7('перенесённая таблица повода звать сервер не даёт', not drive_sync_due());
update google_links set google_id = 'SHEET_2' where google_id = 'SHEET_1';
select t7('таблицу удалили и завели заново — её снова надо перенести', drive_sync_due());
select t7('файлы агентства без Google ждут подключения', (select status || attempts from drive_sync_queue where project_id = 'd2a00000-0000-0000-0000-0000000000b1') = 'pending0');

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok or got is null then '' else '  → ' || got end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
