-- Очередь копирования загруженных файлов на Google Диск (drive_sync_queue).
-- Каждая проверка — утверждение о продукте. Ожидаемые числа посчитаны по данным
-- ниже: у проекта P1 в очередь должны попасть 8 файлов — бриф 3 (PDF паспорта и
-- два файла из ответов), отчёт 1, договор 1, исходники 3 (скан и фото из задачи,
-- файл брони). refused() и _results — из test_presentations.sql.

create or replace function public.t7(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t7(text, boolean, text) to authenticated, anon, service_role;
grant execute on function public.refused(text) to anon, service_role;
grant usage on schema public to service_role;
truncate public._results;
-- test_review_decide раздаёт service_role все таблицы; возвращаем то, что ставит миграция:
-- ключ расписания не читает никто.
revoke all on public.drive_sync_secret from service_role;

-- D1 (Google подключён): P1 и P3 идут, P2 закрыт. D2 (Google пока не подключён): Q1.
-- Сотрудники D1: d5 и d7. Клиент P1: d6.
insert into agencies values ('d1000000-0000-0000-0000-0000000000d1', 'D1'), ('d2000000-0000-0000-0000-0000000000d2', 'D2');
insert into profiles (id, agency_id, role, full_name) values
  ('00000000-0000-0000-0000-0000000000d5', 'd1000000-0000-0000-0000-0000000000d1', 'member', 'Сотрудник D1'),
  ('00000000-0000-0000-0000-0000000000d6', 'd1000000-0000-0000-0000-0000000000d1', 'client', 'Клиент D1'),
  ('00000000-0000-0000-0000-0000000000d7', 'd1000000-0000-0000-0000-0000000000d1', 'member', 'Другой сотрудник D1');
insert into projects (id, agency_id, client_id, name, status) values
  ('d1a00000-0000-0000-0000-0000000000a1', 'd1000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d6', 'P1', 'active'),
  ('d1a00000-0000-0000-0000-0000000000a2', 'd1000000-0000-0000-0000-0000000000d1', null, 'P2', 'done'),
  ('d1a00000-0000-0000-0000-0000000000a3', 'd1000000-0000-0000-0000-0000000000d1', null, 'P3', 'active'),
  ('d2a00000-0000-0000-0000-0000000000b1', 'd2000000-0000-0000-0000-0000000000d2', null, 'Q1', 'active');
insert into google_accounts (agency_id, status) values ('d1000000-0000-0000-0000-0000000000d1', 'active');
insert into project_members (project_id, member_id) values ('d1a00000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000d5');

insert into storage.buckets (id, name) values
  ('brief-files', 'brief-files'), ('project-presentations', 'project-presentations'), ('project-docs', 'project-docs'),
  ('task-files', 'task-files'), ('booking-files', 'booking-files')
on conflict (id) do nothing;
insert into storage.objects (bucket_id, name, owner_id, metadata) values
  ('brief-files', 'd1a00000-0000-0000-0000-0000000000a1/q1-1.pdf', null, '{"size":1200}'),
  ('brief-files', 'd1a00000-0000-0000-0000-0000000000a1/q4-1.png', null, null),
  ('brief-files', 'd2a00000-0000-0000-0000-0000000000b1/q2-1.pdf', null, null),
  ('project-presentations', 'd1000000-0000-0000-0000-0000000000d1/d1a00000-0000-0000-0000-0000000000a1/passport/1.pdf', null, null),
  ('project-presentations', 'd1000000-0000-0000-0000-0000000000d1/d1a00000-0000-0000-0000-0000000000a1/smm/2.pdf', null, null),
  ('project-presentations', 'd2000000-0000-0000-0000-0000000000d2/d2a00000-0000-0000-0000-0000000000b1/smm/9.pdf', null, null),
  ('project-docs', 'd1000000-0000-0000-0000-0000000000d1/d1a00000-0000-0000-0000-0000000000a1/3.docx', null, null),
  ('task-files', 'd1000000-0000-0000-0000-0000000000d1/t1_scan.png', '00000000-0000-0000-0000-0000000000d5', null),
  ('task-files', 'd2000000-0000-0000-0000-0000000000d2/t2_secret.png', null, null),
  ('task-files', 'd1000000-0000-0000-0000-0000000000d1/t3_other.png', '00000000-0000-0000-0000-0000000000d7', null),
  ('task-files', 'd1000000-0000-0000-0000-0000000000d1/photo..jpg', '00000000-0000-0000-0000-0000000000d5', null),
  ('task-files', 'd1000000-0000-0000-0000-0000000000d1/%2e%2e/x.png', '00000000-0000-0000-0000-0000000000d5', null),
  ('task-files', 'd1000000-0000-0000-0000-0000000000d1/t4_new.png', '00000000-0000-0000-0000-0000000000d5', null),
  ('booking-files', 'd1000000-0000-0000-0000-0000000000d1/b1.jpg', null, null),
  ('booking-files', 'd1000000-0000-0000-0000-0000000000d1/b2.jpg', '00000000-0000-0000-0000-0000000000d7', null);

create or replace function public._q(p uuid, k text default null) returns int language sql security definer as $$
  select count(*)::int from public.drive_sync_queue where project_id = p and (k is null or folder_key = k) $$;
create or replace function public._has(p uuid, path_end text) returns boolean language sql security definer as $$
  select exists (select 1 from public.drive_sync_queue where project_id = p and path like '%' || path_end) $$;
grant execute on function public._q(uuid, text), public._has(uuid, text) to authenticated;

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
  (select name || '|' || folder_key from drive_sync_queue where path like '%/passport/1.pdf') = 'КП.pdf|brief');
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

-- Ответы брифа — как их пишет платформа: по брифам, внутри — по вопросам; бывает и список файлов.
insert into project_briefs (project_id, answers) values ('d1a00000-0000-0000-0000-0000000000a1', jsonb_build_object(
  'br1', jsonb_build_object(
    'q1', jsonb_build_object('path', 'd1a00000-0000-0000-0000-0000000000a1/q1-1.pdf', 'name', 'Бриф клиента.pdf'),
    'q2', jsonb_build_object('path', 'd2a00000-0000-0000-0000-0000000000b1/q2-1.pdf', 'name', 'чужой.pdf'),
    'q3', 'просто текст'),
  'q4', jsonb_build_array(jsonb_build_object('path', 'd1a00000-0000-0000-0000-0000000000a1/q4-1.png', 'name', E'Лого\nновое'))));
select t7('файлы из ответов брифа (по брифам и списком) — в раздел брифа',
  _has('d1a00000-0000-0000-0000-0000000000a1', '/q1-1.pdf') and _has('d1a00000-0000-0000-0000-0000000000a1', '/q4-1.png')
  and _q('d1a00000-0000-0000-0000-0000000000a1', 'brief') = 3, _q('d1a00000-0000-0000-0000-0000000000a1', 'brief')::text);
select t7('файл чужого проекта, вписанный в ответ брифа, не копируется',
  not exists (select 1 from drive_sync_queue where path like 'd2a00000%'));
select t7('размер файла запомнен — большие отсеются до скачивания',
  (select size_bytes from drive_sync_queue where path like '%/q1-1.pdf') = 1200);
select t7('перевод строки из имени убран, расширение дописано',
  (select name from drive_sync_queue where path like '%q4-1.png') = 'Лого новое.png');

-- Задачу заводит сотрудник d5 из браузера: прав на очередь у него нет, но триггер работает.
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000d5', false);
-- чужой файл в задачу больше не вписать вовсе (миграция 20261214140000, project_tasks_files_guard) — и в Диск он тоже не уйдёт
select t7('файл другого агентства во вложения задачи не вписать', refused($q$insert into project_tasks (project_id, title, attachments) values ('d1a00000-0000-0000-0000-0000000000a1', 'Чужое',
  '[{"type":"file","path":"d2000000-0000-0000-0000-0000000000d2/t2_secret.png","name":"secret.png"}]'::jsonb)$q$));
select t7('файл коллеги из другого проекта во вложения не вписать', refused($q$insert into project_tasks (project_id, title, attachments) values ('d1a00000-0000-0000-0000-0000000000a1', 'Чужое',
  '[{"type":"file","path":"d1000000-0000-0000-0000-0000000000d1/t3_other.png","name":"other.png"}]'::jsonb)$q$));
insert into project_tasks (id, project_id, title, attachments) values ('d1c00000-0000-0000-0000-000000000001', 'd1a00000-0000-0000-0000-0000000000a1', 'Съёмка',
  jsonb_build_array(
    jsonb_build_object('type', 'link', 'url', 'https://example.com', 'name', 'ссылка'),
    jsonb_build_object('type', 'file', 'path', 'd1000000-0000-0000-0000-0000000000d1/t1_scan.png', 'name', 'scan.png'),
    jsonb_build_object('type', 'file', 'path', 'd1000000-0000-0000-0000-0000000000d1/photo..jpg', 'name', 'photo..jpg'),
    jsonb_build_object('type', 'file', 'path', 'd1000000-0000-0000-0000-0000000000d1/%2e%2e/x.png', 'name', 'x'),
    jsonb_build_object('type', 'file', 'path', 'd1000000-0000-0000-0000-0000000000d1/../d2000000-0000-0000-0000-0000000000d2/t2_secret.png', 'name', 'x'),
    jsonb_build_object('type', 'file', 'path', 'd1000000-0000-0000-0000-0000000000d1/nope.png', 'name', 'n')));
reset role;
select t7('свой файл задачи копируется в исходники', _has('d1a00000-0000-0000-0000-0000000000a1', '/t1_scan.png')
  and (select folder_key from drive_sync_queue where path like '%/t1_scan.png') = 'source');
select t7('файл с двумя точками в имени копируется', _has('d1a00000-0000-0000-0000-0000000000a1', '/photo..jpg'));
select t7('файл другого агентства, вписанный во вложения задачи, не копируется',
  not exists (select 1 from drive_sync_queue where path like '%t2_secret.png'));
select t7('файл коллеги из другого проекта, вписанный во вложения, не копируется',
  not _has('d1a00000-0000-0000-0000-0000000000a1', '/t3_other.png'));
select t7('путь с закодированным «..» не принимается, даже если такой файл есть',
  not exists (select 1 from drive_sync_queue where path like '%\%2e%' escape '\'));
select t7('ссылки и несуществующие файлы не копируются — из задачи ровно 2', _q('d1a00000-0000-0000-0000-0000000000a1', 'source') = 2,
  _q('d1a00000-0000-0000-0000-0000000000a1', 'source')::text);
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000d5', false);
update project_tasks set status = 'active' where id = 'd1c00000-0000-0000-0000-000000000001';
update project_tasks set attachments = attachments where id = 'd1c00000-0000-0000-0000-000000000001';
select t7('смена статуса и повторное сохранение тех же вложений копию не дублируют', _q('d1a00000-0000-0000-0000-0000000000a1', 'source') = 2);
select t7('поле вложений не списком — задача всё равно сохраняется',
  not refused($q$update project_tasks set attachments = '"oops"'::jsonb where id = 'd1c00000-0000-0000-0000-000000000001'$q$));
select t7('и сохранённое значение на месте',
  (select attachments from project_tasks where id = 'd1c00000-0000-0000-0000-000000000001') = '"oops"'::jsonb);
reset role;

-- Очередь сломалась (любая запись в неё падает) — задача с файлом всё равно сохраняется.
alter table drive_sync_queue add constraint drive_sync_queue_test_block check (false) not valid;
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000d5', false);
select t7('сбой очереди не мешает сохранить задачу с файлом',
  not refused($q$insert into project_tasks (id, project_id, title, attachments) values ('d1c00000-0000-0000-0000-000000000002', 'd1a00000-0000-0000-0000-0000000000a1', 'Новая',
    '[{"type":"file","path":"d1000000-0000-0000-0000-0000000000d1/t4_new.png","name":"new.png"}]'::jsonb)$q$));
reset role;
alter table drive_sync_queue drop constraint drive_sync_queue_test_block;
select t7('задача на месте, файл в очередь не попал', exists (select 1 from project_tasks where id = 'd1c00000-0000-0000-0000-000000000002')
  and not _has('d1a00000-0000-0000-0000-0000000000a1', '/t4_new.png'));

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000d5', false);   -- бронь заводит сотрудник d5
update storage.objects set owner_id = '00000000-0000-0000-0000-0000000000d5' where name like '%/b1.jpg';
insert into bookings (id, agency_id, project_id, title, attachments) values
  ('d1b00000-0000-0000-0000-000000000001', 'd1000000-0000-0000-0000-0000000000d1', 'd1a00000-0000-0000-0000-0000000000a1', 'Съёмка в студии',
   jsonb_build_array(jsonb_build_object('type', 'file', 'path', 'd1000000-0000-0000-0000-0000000000d1/b1.jpg', 'name', 'Раскадровка.jpg'))),
  ('d1b00000-0000-0000-0000-000000000002', 'd1000000-0000-0000-0000-0000000000d1', null, 'Без проекта',
   jsonb_build_array(jsonb_build_object('type', 'file', 'path', 'd1000000-0000-0000-0000-0000000000d1/b2.jpg', 'name', 'b2.jpg')));
select t7('файл брони проекта — в исходники; бронь без проекта не копируется',
  _has('d1a00000-0000-0000-0000-0000000000a1', '/b1.jpg') and not exists (select 1 from drive_sync_queue where path like '%/b2.jpg'));
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000d5', false);
update bookings set project_id = 'd1a00000-0000-0000-0000-0000000000a1' where id = 'd1b00000-0000-0000-0000-000000000002';
select t7('бронь с файлом коллеги перенесли в свой проект — чужой файл туда не копируется',
  not _has('d1a00000-0000-0000-0000-0000000000a1', '/b2.jpg'));
insert into project_tasks (project_id, title, attachments) values ('d1a00000-0000-0000-0000-0000000000a3', 'Тот же скан',
  jsonb_build_array(jsonb_build_object('type', 'file', 'path', 'd1000000-0000-0000-0000-0000000000d1/t1_scan.png', 'name', 'scan.png')));
insert into project_tasks (project_id, title, attachments) values ('d1a00000-0000-0000-0000-0000000000a2', 'В закрытом',
  jsonb_build_array(jsonb_build_object('type', 'file', 'path', 'd1000000-0000-0000-0000-0000000000d1/t1_scan.png', 'name', 'scan.png')));
reset role;
select t7('свой файл, прикреплённый во второй проект, копируется и туда', _q('d1a00000-0000-0000-0000-0000000000a3') = 1);
select t7('в закрытый проект на Диск ничего не копируется', _q('d1a00000-0000-0000-0000-0000000000a2') = 0);
select t7('итого по проекту P1: бриф 3, отчёт 1, договор 1, исходники 3', _q('d1a00000-0000-0000-0000-0000000000a1') = 8,
  _q('d1a00000-0000-0000-0000-0000000000a1')::text);

-- ═══ Кто не может трогать очередь ═══
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000d5', false);
select t7('сотрудник не видит очередь и не пишет в неё',
  refused($q$select count(*) from drive_sync_queue$q$)
  and refused($q$insert into drive_sync_queue (agency_id, project_id, folder_key, bucket, path, name) values ('d1000000-0000-0000-0000-0000000000d1', 'd1a00000-0000-0000-0000-0000000000a1', 'source', 'task-files', 'x', 'x')$q$));
select t7('сотрудник не вызывает внутренние функции очереди',
  refused($q$select _drive_enqueue('d1000000-0000-0000-0000-0000000000d1', 'd1a00000-0000-0000-0000-0000000000a1', 'source', 'task-files', 'd1000000-0000-0000-0000-0000000000d1/t3_other.png', 'x')$q$)
  and refused($q$select _drive_enqueue_list('d1000000-0000-0000-0000-0000000000d1', 'd1a00000-0000-0000-0000-0000000000a1', 'task-files', '[]'::jsonb, null)$q$)
  and refused($q$select _drive_enqueue_brief('d1a00000-0000-0000-0000-0000000000a1', '{}'::jsonb)$q$)
  and refused($q$select _drive_path_ok('task-files', 'x/y', null, null)$q$)
  and refused($q$select _drive_backfill()$q$));
select t7('сотрудник не забирает порцию, не узнаёт про расписание и ключ',
  refused($q$select * from drive_sync_claim(5)$q$) and refused($q$select drive_sync_due()$q$)
  and refused($q$select drive_sync_key_ok('x')$q$) and refused($q$select * from drive_sheets_todo(5)$q$)
  and refused($q$select drive_sheet_mark(gen_random_uuid(), 'a', 'b', true)$q$)
  and refused($q$select key from drive_sync_secret$q$));
reset role;
set role anon; select set_config('request.jwt.claim.sub', '', false);
select t7('без входа очередь и ключ недоступны', refused($q$select count(*) from drive_sync_queue$q$)
  and refused($q$select * from drive_sync_claim(5)$q$) and refused($q$select key from drive_sync_secret$q$));
reset role;

-- ═══ Ключ расписания ═══
select t7('верный ключ расписания принимается', drive_sync_key_ok((select key from drive_sync_secret)));
select t7('пустой и чужой ключ — нет', not drive_sync_key_ok('') and not coalesce(drive_sync_key_ok(null), false)
  and not drive_sync_key_ok(repeat('0', 48)));
set role service_role;
select t7('даже сервер ключ прочитать не может — только сверить', refused($q$select key from drive_sync_secret$q$));
reset role;

-- ═══ Порция для копирования (сервер) ═══
select t7('есть файлы к копированию — расписание зовёт сервер', drive_sync_due());
set role service_role;
select t7('сервер забирает только файлы агентств с подключённым Google: P1 8 + P3 1',
  (select count(*) from drive_sync_claim(50)) = 9);
select t7('забранное на 10 минут повторно не выдаётся', (select count(*) from drive_sync_claim(50)) = 0);
reset role;
select t7('файлы агентства без Google ждут подключения',
  (select status || attempts from drive_sync_queue where project_id = 'd2a00000-0000-0000-0000-0000000000b1') = 'pending0');
select t7('всё разобрано, таблиц нет — расписание сервер не зовёт', not drive_sync_due());

-- Два агентства с Google: порция берёт по файлу от каждого, а не все от первого.
insert into google_accounts (agency_id, status) values ('d2000000-0000-0000-0000-0000000000d2', 'active');
update drive_sync_queue set next_at = now() - interval '1 minute';
set role service_role;
select t7('порция из двух — по файлу от каждого агентства',
  (select count(distinct agency_id) from drive_sync_claim(2)) = 2);
reset role;
update drive_sync_queue set next_at = now() - interval '1 minute', attempts = 8 where path like '%/b1.jpg';
set role service_role;
select t7('строка после восьми попыток больше не выдаётся', not exists (select 1 from drive_sync_claim(50) where path like '%/b1.jpg'));
reset role;
select t7('и помечена проваленной', (select status from drive_sync_queue where path like '%/b1.jpg') = 'failed');

-- ═══ Таблицы в «ТАБЛИЦЫ» ═══
update drive_sync_queue set status = 'done';
select t7('очередь пуста — расписание не зовёт', not drive_sync_due());
insert into google_links (id, agency_id, kind, entity_type, entity_id, google_id, meta) values
  ('d1e00000-0000-0000-0000-000000000001', 'd1000000-0000-0000-0000-0000000000d1', 'folder', 'subfolder', 'd1a00000-0000-0000-0000-0000000000a1:sheets', 'FOLDER_SHEETS', '{}'),
  ('d1e00000-0000-0000-0000-000000000002', 'd1000000-0000-0000-0000-0000000000d1', 'sheet', 'cp_book', 'd1a00000-0000-0000-0000-0000000000a1:book1', 'SHEET_1', '{"client_visible":true}');
select t7('таблица в корне папки проекта — расписание зовёт её перенести', drive_sync_due());
set role service_role;
select t7('сервер получает таблицу и папку «ТАБЛИЦЫ»',
  (select sheet_id || '>' || folder_id from drive_sheets_todo(10)) = 'SHEET_1>FOLDER_SHEETS');
select drive_sheet_mark('d1e00000-0000-0000-0000-000000000002', 'FOLDER_SHEETS', 'SHEET_1', true);
reset role;
select t7('перенесённая таблица повода звать сервер не даёт', not drive_sync_due());
select t7('отметка о переносе не затирает настройки таблицы',
  (select meta->>'client_visible' from google_links where id = 'd1e00000-0000-0000-0000-000000000002') = 'true');
update google_links set google_id = 'SHEET_2' where id = 'd1e00000-0000-0000-0000-000000000002';
select t7('таблицу удалили и завели заново — её снова надо перенести', drive_sync_due());
set role service_role;
select drive_sheet_mark('d1e00000-0000-0000-0000-000000000002', null, null, false) from generate_series(1, 5);
reset role;
select t7('после пяти неудачных переносов таблицу больше не трогают', not drive_sync_due());

-- ═══ Перенос того, что загрузили до появления очереди ═══
-- Бот (запись без вошедшего человека) вписал в задачу P1 файл сотрудника d5 — не копируется.
select set_config('request.jwt.claim.sub', '', false);
insert into project_tasks (project_id, title, attachments) values ('d1a00000-0000-0000-0000-0000000000a1', 'От бота',
  jsonb_build_array(jsonb_build_object('type', 'file', 'path', 'd1000000-0000-0000-0000-0000000000d1/photo..jpg', 'name', 'p.jpg')));
select t7('запись без вошедшего человека доверия не получает', not exists (
  select 1 from drive_sync_queue q join project_tasks t on t.title = 'От бота' where q.status = 'pending'));
delete from drive_sync_queue;
select _drive_backfill();
-- P1: PDF паспорта и отчёта 2, договор 1, файлы брифа 2, файлы задач, загруженные d5 (участник P1), 2 —
-- t4_new.png и photo..jpg; бронь b1 (её загрузил d5) 1. Бронь b2 загрузил d7, он не в команде P1 —
-- при переносе не берём. Итого 2 + 1 + 2 + 2 + 1 = 8.
select t7('старые файлы проекта встают в очередь один раз, кроме загруженных не командой', _q('d1a00000-0000-0000-0000-0000000000a1') = 8,
  _q('d1a00000-0000-0000-0000-0000000000a1')::text);
select t7('файл человека не из команды проекта при переносе не берётся', not _has('d1a00000-0000-0000-0000-0000000000a1', '/b2.jpg'));
select t7('в P3 скан не переносится: загрузивший его d5 не в команде P3', _q('d1a00000-0000-0000-0000-0000000000a3') = 0);
select t7('у другого агентства переносится своё', _q('d2a00000-0000-0000-0000-0000000000b1') = 1);
select t7('закрытый проект при переносе пропускается', _q('d1a00000-0000-0000-0000-0000000000a2') = 0);
select _drive_backfill();
select t7('повторный перенос ничего не дублирует', _q('d1a00000-0000-0000-0000-0000000000a1') = 8);

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok or got is null then '' else '  → ' || got end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
