-- «Инструменты»: файлы (миграция 20270101120000_tools_files).
-- Агентство 1 (DeTroyd System): владелец a0, Мираншах a2 (видит и правит), Стажёр a3 (только видит), Ассистент a4 (без раздела), клиент a6. Агентство 2 (DTR SYSTEM): владелец b0.
create or replace function public.t_tf(name text, ok boolean, got text default null) returns void language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t_tf(text, boolean, text) to authenticated, anon, service_role;
truncate public._results; reset role; select set_config('request.jwt.claim.sub', '', false);
alter table public.tools enable row level security;
grant select, insert, update, delete on public.tools to authenticated, anon, service_role;
drop policy if exists tools_read on public.tools; drop policy if exists tools_write on public.tools;
create policy tools_read on public.tools for select using (agency_id = (select my_agency()) and (select can_view('tools')));
create policy tools_write on public.tools for all using (agency_id = (select my_agency()) and (select can_edit('tools'))) with check (agency_id = (select my_agency()) and (select can_edit('tools')));
grant select, insert, update, delete on storage.objects to anon;                      -- в бою право на таблицу у гостя есть, решают политики
insert into agencies (id, name) values ('7f510000-0000-0000-0000-000000000001', 'DeTroyd System'), ('7f520000-0000-0000-0000-000000000002', 'DTR SYSTEM');
insert into profiles (id, agency_id, role, is_director, permissions, full_name) select ('00000000-0000-0000-0000-0000007f00' || k)::uuid, ('7f5' || case when k = 'b0' then '20000-0000-0000-0000-000000000002' else '10000-0000-0000-0000-000000000001' end)::uuid, r, false, p::jsonb, n
  from (values ('a0', 'agency_owner', '{}', 'Нур-Ислам'), ('a2', 'member', '{"tools":{"view":true,"edit":true}}', 'Мираншах'), ('a3', 'member', '{"tools":{"view":true}}', 'Стажёр'),
               ('a4', 'member', '{}', 'Ассистент'), ('a6', 'client', '{"tools":{"view":true}}', 'Мираншах'), ('b0', 'agency_owner', '{}', 'Нур-Ислам')) v(k, r, p, n);
create or replace function pg_temp.as_(x text) returns void language sql as $$ select set_config('request.jwt.claim.sub', case when x = '' then '' else '00000000-0000-0000-0000-0000007f00' || x end, false), set_config('role', case when x = '' then 'anon' else 'authenticated' end, false) $$;
create or replace function pg_temp.f(n int, ext text default 'pdf', ag int default 1) returns text language sql immutable as $$ select '7f5' || ag || '0000-0000-0000-0000-00000000000' || ag || '/00000000-0000-4000-8000-00000000000' || n || '.' || ext $$;
create or replace function pg_temp.err(q text) returns text language plpgsql as $$ declare n int; begin execute q; get diagnostics n = row_count; return 'строк ' || n; exception when others then return sqlerrm; end $$;
-- загрузка как у хранилища: правило вставки решает, размер и владельца пишет само хранилище
create or replace function pg_temp.up(path text, size bigint default 1000) returns text language sql as $$ select pg_temp.err(format('insert into storage.objects (bucket_id, name, owner_id, metadata) values (''tool-files'', %L, %L, %L)', path, auth.uid(), jsonb_build_object('size', size))) $$;
create or replace function pg_temp.add(nm text, path text, mode text default null, people uuid[] default '{}', pw text default null) returns text language sql as $$
  select pg_temp.err(format('select public.tools_add(%L, %L, %L, %L, %L)', jsonb_build_object('category', 'Файлы', 'name', nm, 'kind', 'PDF', 'file', path, 'file_name', nm || '.pdf', 'file_size', 5), mode, people, case when pw is null then 'cat' else 'set' end, pw)) $$;
create or replace function pg_temp.obj() returns text language sql as $$ select coalesce(string_agg(right(split_part(name, '.', 1), 1), '' order by name), '') from storage.objects where bucket_id = 'tool-files' $$;
create or replace function pg_temp.u(x text) returns uuid language sql immutable as $$ select ('00000000-0000-0000-0000-0000007f00' || x)::uuid $$;
do $$ begin execute format('grant usage on schema %I to authenticated, anon', (select nspname from pg_namespace where oid = pg_my_temp_schema())); end $$;

do $$ declare j jsonb; k uuid; s text; begin
  -- загрузка
  perform pg_temp.as_('a2');
  perform t_tf('сотрудник с правом правки загружает файл', pg_temp.up(pg_temp.f(1), 2400000) = 'строк 1');
  perform t_tf('видео хранилище не принимает', pg_temp.up(pg_temp.f(2, 'mp4')) like '%row-level security%' and pg_temp.up(pg_temp.f(2, 'mov')) like '%row-level security%');
  perform t_tf('в чужую папку и под своим именем файл не положить', pg_temp.up(pg_temp.f(2, 'pdf', 2)) like '%row-level security%' and pg_temp.up('7f510000-0000-0000-0000-000000000001/смета.pdf') like '%row-level security%');
  foreach s in array array['a3', 'a4', 'a6', ''] loop perform pg_temp.as_(s); perform t_tf('без права правки не загрузить: ' || coalesce(nullif(s, ''), 'гость'), pg_temp.up(pg_temp.f(3)) like '%row-level security%'); end loop;

  -- карточка
  perform pg_temp.as_('a2');
  perform t_tf('карточка с файлом добавляется', pg_temp.add('Предложение', pg_temp.f(1)) = 'строк 1');
  select to_jsonb(x) into j from public.tools_list() x where x.name = 'Предложение'; k := (j->>'id')::uuid;
  perform t_tf('размер взят у хранилища, а не со слов кабинета; это не «нет ссылки»', j->>'file_size' = '2400000' and j->>'file_name' = 'Предложение.pdf' and j->>'file' = pg_temp.f(1) and not (j->>'nolink')::boolean, j::text);
  perform t_tf('второй карточке тот же файл не отдать', pg_temp.add('Копия', pg_temp.f(1)) like '%duplicate key%');
  perform t_tf('файла нет в хранилище — карточки нет', pg_temp.add('Пусто', pg_temp.f(8)) like '%tool_file_missing%');
  perform t_tf('путь с видео и чужая папка в карточку не проходят', pg_temp.add('Ролик', pg_temp.f(1, 'mp4')) ~ 'tool_file_missing|tools_file_ok' and pg_temp.add('Чужой', pg_temp.f(1, 'pdf', 2)) ~ 'tool_file_missing|tools_file_ok');
  perform t_tf('карточка со ссылкой добавляется той же функцией', pg_temp.err($q$select public.tools_add('{"category":"Файлы","name":"Доска","kind":"Miro","url":"miro.com"}')$q$) = 'строк 1');
  perform t_tf('и остаётся ссылкой', (select url = 'miro.com' and file is null from public.tools_list() where name = 'Доска'));
  perform t_tf('сотрудник доступ при добавлении не задаёт, и карточка не остаётся', pg_temp.add('Тайна', pg_temp.f(1), 'none') ~ 'tools_access_denied|duplicate' and (select count(*) = 2 from public.tools));

  -- чтение файла
  perform pg_temp.as_('a3'); perform t_tf('кто видит карточку, читает и файл', pg_temp.obj() = '1', pg_temp.obj());
  foreach s in array array['a4', 'a6', 'b0', ''] loop perform pg_temp.as_(s); perform t_tf('файла не видит: ' || coalesce(nullif(s, ''), 'гость'), pg_temp.obj() = '', pg_temp.obj()); end loop;
  perform pg_temp.as_('a2'); perform t_tf('файл с карточкой отдельно не удалить', pg_temp.err(format('delete from storage.objects where name = %L', pg_temp.f(1))) = 'строк 0');
  perform pg_temp.up(pg_temp.f(4));
  perform pg_temp.as_('a3'); perform t_tf('загруженный, но не привязанный файл видят только те, кто правит', pg_temp.obj() = '1', pg_temp.obj());
  perform pg_temp.as_('a0'); perform t_tf('чужой загруженный файл к своей карточке не привязать', pg_temp.add('Не моё', pg_temp.f(4)) like '%tool_file_missing%');

  -- доступ сразу при добавлении
  perform pg_temp.up(pg_temp.f(5)); perform pg_temp.up(pg_temp.f(6)); perform pg_temp.up(pg_temp.f(7));
  perform t_tf('владелец добавляет файл сразу под паролем, только для выбранных и скрытым', pg_temp.add('Пароль', pg_temp.f(5), null, '{}', 'Кофе-2027') = 'строк 1' and pg_temp.add('Выбранным', pg_temp.f(6), 'only', array[pg_temp.u('a2')]) = 'строк 1' and pg_temp.add('Скрыт', pg_temp.f(7), 'none') = 'строк 1');
  perform t_tf('короткий пароль — не добавляется вообще ничего', pg_temp.up('7f510000-0000-0000-0000-000000000001/00000000-0000-4000-8000-000000000009.pdf') = 'строк 1' and pg_temp.add('Слабый', pg_temp.f(9), null, '{}', '123') like '%tools_access_pass%' and (select count(*) = 0 from public.tools where name = 'Слабый'));
  perform t_tf('владелец читает все файлы', pg_temp.obj() = '1456' || '79', pg_temp.obj());
  perform pg_temp.as_('a3'); perform t_tf('стажёру закрытые файлы не отдаёт и хранилище', pg_temp.obj() = '1', pg_temp.obj());
  select to_jsonb(x) into j from public.tools_list() x where x.name = 'Пароль';
  perform t_tf('у запертой карточки нет ни пути, ни имени файла, ни размера', j->>'lock' = 'own' and j->>'file' is null and j->>'file_name' is null and j->>'file_size' is null and j->>'nolink' is null, j::text);
  perform t_tf('без пароля путь не приходит', public.tools_open((j->>'id')::uuid) ->> 'state' = 'pass' and public.tools_open((j->>'id')::uuid, 'мимо-мимо')->>'file' is null);
  perform t_tf('верный пароль отдаёт путь, имя и размер, и файл открывается', (select x->>'file' = pg_temp.f(5) and x->>'file_name' = 'Пароль.pdf' and x->>'file_size' = '1000' from public.tools_open((j->>'id')::uuid, 'Кофе-2027') x));
  perform t_tf('после пароля файл читается', pg_temp.obj() = '15', pg_temp.obj());
  perform pg_temp.as_('a2'); perform t_tf('выбранный видит свой файл, скрытый — нет; ограниченная карточка пути в списке не держит', pg_temp.obj() = '1469' and (select file is null and guard and not nolink from public.tools_list() where name = 'Выбранным'), pg_temp.obj());

  -- замена, удаление, место
  perform t_tf('замена файла: новый привязан, старый свободен и удаляется', pg_temp.err(format('update public.tools set file_path = %L, file_name = ''Новое.pdf'', file_size = 1 where id = %L', pg_temp.f(4), k)) = 'строк 1' and pg_temp.err(format('delete from storage.objects where name = %L', pg_temp.f(1))) = 'строк 1');
  perform t_tf('переименовать карточку с чужим файлом можно', (select pg_temp.err(format('update public.tools set name = ''Смета'' where name = ''Выбранным''')) = 'строк 1'));
  j := public.tool_files_room(); perform t_tf('занятое место посчитано: пять файлов по 1000', j->>'used' = '5000' and (j->>'cap')::bigint = 314572800 and j->'drop' = '[]', j::text);
  perform pg_temp.as_('a3'); perform t_tf('без права правки место не спросить', pg_temp.err('select public.tool_files_room()') like '%tool_files_denied%');
  reset role; update storage.objects set created_at = now() - interval '2 days' where name = pg_temp.f(9);
  perform pg_temp.as_('a2'); perform t_tf('забытый файл старше суток предлагает убрать, и он убирается', public.tool_files_room()->'drop' = jsonb_build_array(pg_temp.f(9)) and pg_temp.err(format('delete from storage.objects where name = %L', pg_temp.f(9))) = 'строк 1');
  reset role; update storage.objects set metadata = '{"size":314572800}' where name = pg_temp.f(4);
  perform pg_temp.as_('a2'); perform t_tf('место кончилось — больше не загрузить', pg_temp.up(pg_temp.f(8)) like '%row-level security%');
  perform pg_temp.as_('b0'); perform t_tf('другое агентство это не задело', pg_temp.up(pg_temp.f(8, 'html', 2)) = 'строк 1');
  reset role;
  perform t_tf('бот не называет ни адреса, ни имени файла', (select bool_and(x.url is null and x.note is not null) from public.tools_for(pg_temp.u('a0')) x where x.name <> 'Доска') and (select note is null and url = 'miro.com' from public.tools_for(pg_temp.u('a0')) where name = 'Доска'));
  perform t_tf('корзина закрытая, 50 МБ, видео в списке нет', (select not public and file_size_limit = 52428800 and not exists (select 1 from unnest(allowed_mime_types) m where m like 'video%' or m like 'audio%') from storage.buckets where id = 'tool-files'));
end $$;

reset role; select set_config('request.jwt.claim.sub', '', false);
delete from public.tools where agency_id::text like '7f5%'; delete from storage.objects where bucket_id = 'tool-files';
drop policy tools_read on public.tools; drop policy tools_write on public.tools; alter table public.tools disable row level security;
select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok or got is null then '' else '  → ' || got end from _results order by n;
select count(*) filter (where ok) || ' ok · ' || count(*) filter (where not ok) || ' fail' from _results;
