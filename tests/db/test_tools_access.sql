-- «Инструменты»: доступ к категориям и карточкам (миграция 20261230120000_tools_access).
-- Агентство 1 (DeTroyd System): владелец a0, директор a1, Мираншах a2 (видит и правит), Стажёр a3 (только видит), Ассистент a4 (без раздела), уволенный a5, клиент a6. Агентство 2 (DTR SYSTEM): владелец b0.
-- Карточки: «Общая» 1 и «Доска» 2 в «Рабочие», «Смета» 3 и «Договор» 4 в «Секрет», «Доступы» 5 в «Пароли», «Чужая» 9 у агентства 2. Всего у агентства 1 — пять.
create or replace function public.t_ta(name text, ok boolean, got text default null) returns void language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t_ta(text, boolean, text) to authenticated, anon, service_role;
truncate public._results; reset role; select set_config('request.jwt.claim.sub', '', false);
-- права и правила «Инструментов» — как в боевой базе (сверено 2026-12-30)
alter table public.tools enable row level security;
grant select, insert, update, delete on public.tools to authenticated, anon, service_role;
drop policy if exists tools_read on public.tools; drop policy if exists tools_write on public.tools;
create policy tools_read on public.tools for select using (agency_id = (select my_agency()) and (select can_view('tools')));
create policy tools_write on public.tools for all using (agency_id = (select my_agency()) and (select can_edit('tools'))) with check (agency_id = (select my_agency()) and (select can_edit('tools')));
insert into agencies (id, name) values ('7a510000-0000-0000-0000-000000000001', 'DeTroyd System'), ('7a520000-0000-0000-0000-000000000002', 'DTR SYSTEM');
insert into profiles (id, agency_id, role, is_director, permissions, archived_at, full_name) select ('00000000-0000-0000-0000-0000007a00' || k)::uuid, ('7a5' || case when k = 'b0' then '20000-0000-0000-0000-000000000002' else '10000-0000-0000-0000-000000000001' end)::uuid, r, d, p::jsonb, case when k = 'a5' then now() end, n
  from (values ('a0', 'agency_owner', false, '{}', 'Нур-Ислам'), ('a1', 'member', true, '{"tools":{"view":true,"edit":true}}', 'Шеф'), ('a2', 'member', false, '{"tools":{"view":true,"edit":true}}', 'Мираншах'), ('a3', 'member', false, '{"tools":{"view":true}}', 'Стажёр'),
               ('a4', 'member', false, '{}', 'Ассистент'), ('a5', 'member', false, '{"tools":{"view":true,"edit":true}}', 'Режиссёр'), ('a6', 'client', false, '{"tools":{"view":true}}', 'Мираншах'), ('b0', 'agency_owner', false, '{}', 'Нур-Ислам')) v(k, r, d, p, n);
insert into tools (id, agency_id, category, name, kind, url, banner, created_at) select ('7ac10000-0000-0000-0000-00000000000' || n)::uuid, ('7a5' || case when n = 9 then '20000-0000-0000-0000-000000000002' else '10000-0000-0000-0000-000000000001' end)::uuid, c, t, 'Miro', 'https://example.com/' || n, 'https://frotqycnpnrsgncdylbq.supabase.co/storage/v1/object/public/project-logos/tools/' || n || '.png', now() - make_interval(days => 10 - n)
  from (values (1, 'Рабочие', 'Общая'), (2, 'Рабочие', 'Доска'), (3, 'Секрет', 'Смета'), (4, 'Секрет', 'Договор'), (5, 'Пароли', 'Доступы'), (9, 'Секрет', 'Чужая')) v(n, c, t);
create or replace function pg_temp.as_(x text) returns void language sql as $$ select set_config('request.jwt.claim.sub', case when x = '' then '' else '00000000-0000-0000-0000-0000007a00' || x end, false), set_config('role', case when x = '' then 'anon' else 'authenticated' end, false) $$;
create or replace function pg_temp.t(n int) returns uuid language sql immutable as $$ select ('7ac10000-0000-0000-0000-00000000000' || n)::uuid $$;
create or replace function pg_temp.u(x text) returns uuid language sql immutable as $$ select ('00000000-0000-0000-0000-0000007a00' || x)::uuid $$;
create or replace function pg_temp.names() returns text language sql as $$ select coalesce(string_agg(name, ',' order by created_at, name), '') from public.tools $$;
create or replace function pg_temp.lst() returns text language sql as $$ select coalesce(string_agg(name || coalesce('*' || lock, ''), ',' order by created_at, name), '') from public.tools_list() $$;
create or replace function pg_temp.err(q text) returns text language plpgsql as $$ declare n int; begin execute q; get diagnostics n = row_count; return 'строк ' || n; exception when others then return sqlerrm; end $$;
create or replace function pg_temp.op(n int, p text default null) returns text language sql as $$ select public.tools_open(pg_temp.t(n), p)->>'state' $$;
do $$ begin execute format('grant usage on schema %I to authenticated, anon', (select nspname from pg_namespace where oid = pg_my_temp_schema())); end $$;

do $$ declare n int; s text; j jsonb; w text; msg uuid; begin
  perform pg_temp.as_('a3'); perform t_ta('без правил всё как раньше: стажёр видит пять карточек', pg_temp.names() = 'Общая,Доска,Смета,Договор,Доступы' and pg_temp.lst() = pg_temp.names(), pg_temp.names() || ' / ' || pg_temp.lst());
  perform t_ta('и адрес приходит сразу', (select count(url) = 5 and count(banner) = 5 and not bool_or(guard) from public.tools_list()));

  -- скрыть категорию от всех, карточку — от одного, карточку — показать одному
  perform pg_temp.as_('a0');
  insert into public.staff_messages (to_id, body, place) values (pg_temp.u('a3'), 'Посмотри', jsonb_build_object('k', 'tool', 'id', pg_temp.t(3))) returning id into msg;
  perform t_ta('название в сообщении пришло, пока карточка открыта', (select place->>'t' = 'Смета' from public.staff_messages where id = msg));
  perform public.tools_access_set(null, ' секрет ', 'none');
  perform t_ta('владелец видит всё, адрес скрытых приходит только при открытии', pg_temp.names() = 'Общая,Доска,Смета,Договор,Доступы' and pg_temp.lst() = pg_temp.names() and (select count(url) = 3 from public.tools_list()) and public.tools_open(pg_temp.t(3))->>'url' = 'https://example.com/3', pg_temp.lst());
  perform pg_temp.as_('a1'); perform t_ta('директор — тоже', pg_temp.names() = 'Общая,Доска,Смета,Договор,Доступы');
  perform pg_temp.as_('a3'); perform t_ta('сотруднику скрытое не отдаёт ни таблица, ни список, ни счёт', pg_temp.names() = 'Общая,Доска,Доступы' and pg_temp.lst() = 'Общая,Доска,Доступы' and (select count(*) = 3 from public.tools) and (select count(*) = 3 from public.tools_open_ids()), pg_temp.names() || ' / ' || pg_temp.lst());
  perform t_ta('о скрытой карточке ответ тот же, что о несуществующей', public.tools_open(pg_temp.t(3), 'x') = public.tools_open('7ac10000-0000-0000-0000-00000000dead', 'x') and pg_temp.op(3) = 'gone');
  perform t_ta('ссылка на скрытую карточку названия не выдаёт', public.dm_place(jsonb_build_object('k', 'tool', 'id', pg_temp.t(3))) is null and public.dm_place(jsonb_build_object('k', 'tool', 'id', pg_temp.t(1)))->>'t' = 'Общая');
  perform t_ta('и в старом сообщении названия больше нет', (select place->>'t' = 'Инструмент' and place->>'id' = pg_temp.t(3)::text from public.staff_messages where id = msg), (select place::text from public.staff_messages where id = msg));
  perform t_ta('другое агентство правило не задело', (select count(*) = 0 from public.tools where name = 'Чужая'));

  -- правка скрытого
  perform pg_temp.as_('a2');
  perform t_ta('с правом правки скрытую не изменить, не перенести, не удалить', pg_temp.err(format('update public.tools set name = ''x'' where id = %L', pg_temp.t(3))) = 'строк 0' and pg_temp.err(format('update public.tools set category = ''Рабочие'' where id = %L', pg_temp.t(3))) = 'строк 0' and pg_temp.err(format('delete from public.tools where id = %L', pg_temp.t(3))) = 'строк 0' and pg_temp.err('update public.tools set kind = kind') = 'строк 3');
  perform t_ta('удаление всего подряд скрытое не трогает', pg_temp.err('do $x$ declare n int; begin delete from public.tools; get diagnostics n = row_count; raise exception ''снято %'', n; end $x$') = 'снято 3');
  perform t_ta('правила сотрудник не читает и не меняет', pg_temp.err('select 1 from public.tools_access') like '%permission denied%' and pg_temp.err('delete from public.tools_access') like '%permission denied%' and pg_temp.err('select 1 from public._tools_unlocks') like '%permission denied%' and pg_temp.err('insert into public._tools_unlocks values (auth.uid(), gen_random_uuid(), now())') like '%permission denied%'
    and pg_temp.err('select public.tools_access_set(null, ''Секрет'', ''all'')') like '%tools_access_denied%' and (select count(*) = 0 from public.tools_access_list()));
  perform t_ta('служебные функции закрыты', pg_temp.err('select * from public._tools_see(auth.uid())') like '%permission denied%' and pg_temp.err('select * from public.tools_for(auth.uid())') like '%permission denied%');
  insert into public.tools (agency_id, category, name, url) values ('7a510000-0000-0000-0000-000000000001', 'СЕКРЕТ', 'Новая', 'https://example.com/n');
  perform t_ta('новая карточка в закрытой категории закрыта сразу, регистр не важен', pg_temp.names() = 'Общая,Доска,Доступы' and pg_temp.lst() not like '%Новая%', pg_temp.names());

  -- доступ карточки важнее категории
  perform pg_temp.as_('a1'); perform t_ta('директор меняет доступ', pg_temp.err(format('select public.tools_access_set(%L, null, ''only'', array[%L]::uuid[])', pg_temp.t(4), pg_temp.u('a2'))) = 'строк 1');
  perform public.tools_access_set(pg_temp.t(2), null, 'except', array[pg_temp.u('a3')]);
  perform pg_temp.as_('a2'); perform t_ta('карточка открыта одному, хотя категория скрыта от всех', pg_temp.names() = 'Общая,Доска,Договор,Доступы' and (select url is null and guard and lock is null from public.tools_list() where name = 'Договор') and public.tools_open(pg_temp.t(4))->>'url' = 'https://example.com/4', pg_temp.names());
  perform pg_temp.as_('a3'); perform t_ta('скрытая от одного — у него её нет', pg_temp.names() = 'Общая,Доступы', pg_temp.names());
  perform pg_temp.as_('a0'); perform t_ta('без выбранных людей «только выбранным» не сохранить; чужих не вписать', pg_temp.err(format('select public.tools_access_set(%L, null, ''only'')', pg_temp.t(1))) like '%tools_access_people%' and pg_temp.err(format('select public.tools_access_set(%L, null, ''only'', array[%L]::uuid[])', pg_temp.t(1), pg_temp.u('b0'))) like '%tools_access_people%');
  perform t_ta('чужую карточку не настроить', pg_temp.err(format('select public.tools_access_set(%L, null, ''none'')', pg_temp.t(9))) like '%tool_not_found%');

  -- пароль
  perform t_ta('короткий и слишком длинный пароль не принимаем', pg_temp.err('select public.tools_access_set(null, ''Пароли'', ''all'', ''{}'', ''set'', ''12345'')') like '%tools_access_pass%' and pg_temp.err('select public.tools_access_set(null, ''Пароли'', ''all'', ''{}'', ''set'', repeat(''я'', 40))') like '%tools_access_pass%');
  perform public.tools_access_set(null, 'Пароли', 'all', '{}', 'set', 'Кофе-2026');
  perform t_ta('владельцу видно, что пароль есть, но не хэш', (select pass = 'own' from public.tools_access_list() where category = 'Пароли') and (select string_agg(x::text, '') not like '%$2%' from public.tools_access_list() x) and pg_temp.op(5) = 'ok');
  perform pg_temp.as_('a2'); perform t_ta('под паролем: через таблицу строки нет, в списке — имя, тип и категория без адреса и обложки', pg_temp.names() = 'Общая,Доска,Договор' and (select lock = 'cat' and url is null and banner is null and nolink is null and kind = 'Miro' and category = 'Пароли' from public.tools_list() where name = 'Доступы'), pg_temp.names() || ' / ' || pg_temp.lst());
  perform t_ta('запертую не изменить и не удалить', pg_temp.err(format('update public.tools set url = ''x'' where id = %L', pg_temp.t(5))) = 'строк 0' and pg_temp.err(format('update public.tools set category = ''Рабочие'' where id = %L', pg_temp.t(5))) = 'строк 0' and pg_temp.err(format('delete from public.tools where id = %L', pg_temp.t(5))) = 'строк 0');
  perform t_ta('без пароля спрашивает пароль, на неверный говорит, сколько осталось', pg_temp.op(5) = 'pass' and public.tools_open(pg_temp.t(5), 'кофе-2026') = '{"state":"no","left":4}' and public.tools_open(pg_temp.t(5), '') = '{"state":"no","left":3}');
  reset role; perform t_ta('боту адрес запертой не отдаём', (select url is null and note = 'под паролем' from public.tools_for(pg_temp.u('a2')) where name = 'Доступы') and not exists (select 1 from public.tools_for(pg_temp.u('a2')) where name = 'Смета')); perform pg_temp.as_('a2');
  j := public.tools_open(pg_temp.t(5), 'Кофе-2026'); perform t_ta('верный пароль отдаёт адрес, карточка открылась и в таблице', j = '{"state":"ok","url":"https://example.com/5"}' and pg_temp.names() = 'Общая,Доска,Договор,Доступы' and pg_temp.lst() = pg_temp.names(), j::text);
  perform t_ta('адрес и после пароля приходит только при открытии', (select url is null and guard from public.tools_list() where name = 'Доступы') and pg_temp.op(5) = 'ok');
  perform pg_temp.as_('a3'); perform t_ta('другому человеку чужое открытие не помогает', pg_temp.op(5) = 'pass' and pg_temp.names() = 'Общая');
  s := ''; for n in 1..6 loop s := s || (public.tools_open(pg_temp.t(5), 'мимо' || n)->>'state') || ' '; end loop;
  perform t_ta('пять неверных — и пауза', s = 'no no no no wait wait ', s); perform t_ta('во время паузы не помогает и верный', (public.tools_open(pg_temp.t(5), 'Кофе-2026') - 'min') = '{"state":"wait"}' and (public.tools_open(pg_temp.t(5), 'Кофе-2026')->>'min')::int between 1 and 10);
  reset role; update public._tools_tries set at = at - interval '11 minutes'; perform pg_temp.as_('a3'); perform t_ta('через 10 минут можно снова', pg_temp.op(5, 'Кофе-2026') = 'ok');
  reset role; update public._tools_unlocks set until = now() - interval '1 second' where user_id = pg_temp.u('a3'); perform pg_temp.as_('a3'); perform t_ta('открытие кончилось — снова пароль', pg_temp.op(5) = 'pass' and pg_temp.names() = 'Общая');
  perform pg_temp.as_('a0'); perform public.tools_access_set(null, 'Пароли', 'all', '{}', 'keep'); perform pg_temp.as_('a2'); perform t_ta('сохранили без смены пароля — открытое осталось', pg_temp.op(5) = 'ok');

  -- перенос и правка открытой по паролю карточки
  perform t_ta('открыл паролем и имеет право правки — правит', pg_temp.err(format('update public.tools set name = ''Доступы 2'' where id = %L', pg_temp.t(5))) = 'строк 1');
  perform t_ta('переносит в открытую категорию', pg_temp.err(format('update public.tools set category = ''Рабочие'' where id = %L', pg_temp.t(5))) = 'строк 1' and pg_temp.op(5) = 'ok');
  perform pg_temp.as_('a3'); perform t_ta('пароль уехал вместе с карточкой', pg_temp.op(5) = 'pass' and pg_temp.names() = 'Общая' and (select lock = 'own' and category = 'Рабочие' from public.tools_list() where name = 'Доступы 2'), pg_temp.lst());
  perform t_ta('и старый пароль к ней подходит', pg_temp.op(5, 'Кофе-2026') = 'ok');
  perform pg_temp.as_('a0'); perform public.tools_access_set(pg_temp.t(5), null, 'cat', '{}', 'set', 'Чай-2027'); perform pg_temp.as_('a3'); perform t_ta('смена пароля сбросила открытое, старый не подходит', pg_temp.op(5) = 'pass' and pg_temp.op(5, 'Кофе-2026') = 'no' and pg_temp.op(5, 'Чай-2027') = 'ok');
  perform pg_temp.as_('a0'); update public.tools set category = 'Рабочие' where id = pg_temp.t(3);
  perform pg_temp.as_('a3'); perform t_ta('владелец перенёс скрытую — сама она не открылась', pg_temp.lst() = 'Общая,Доступы 2', pg_temp.lst());
  perform pg_temp.as_('a0'); perform t_ta('ограничение теперь на карточке', (select mode = 'none' and pass = 'cat' from public.tools_access_list() where tool_id = pg_temp.t(3)));
  -- правило ставится только на категорию, где есть карточки (20261230160000), поэтому карточки — первыми
  insert into public.tools (id, agency_id, category, name, url) values (pg_temp.t(6), '7a510000-0000-0000-0000-000000000001', 'Отдел', 'План', 'https://example.com/6'); insert into public.tools (agency_id, category, name) values ('7a510000-0000-0000-0000-000000000001', 'Архив', 'Черновик');
  perform public.tools_access_set(null, 'Отдел', 'only', array[pg_temp.u('a2'), pg_temp.u('a3')]); perform public.tools_access_set(null, 'Архив', 'except', array[pg_temp.u('a3')]);
  delete from public.tools where name = 'Черновик'; update public.tools set category = 'Архив' where id = pg_temp.t(6);
  perform t_ta('из закрытой в закрытую — действуют оба ограничения', (select mode = 'only' and people = array[pg_temp.u('a2')] from public.tools_access_list() where tool_id = pg_temp.t(6)), (select mode || people::text from public.tools_access_list() where tool_id = pg_temp.t(6)));

  -- снять всё
  perform public.tools_access_set(pg_temp.t(5), null, 'cat', '{}', 'cat'); perform public.tools_access_set(pg_temp.t(3), null, 'all', '{}', 'off'); perform public.tools_access_set(pg_temp.t(6), null, 'all', '{}', 'off');
  perform t_ta('сняли своё у карточки — правило удалено; «всем» в скрытой категории остаётся правилом', not exists (select 1 from public.tools_access_list() where tool_id = pg_temp.t(5)) and exists (select 1 from public.tools_access_list() where tool_id = pg_temp.t(3)));
  update public.tools set category = 'Секрет' where id = pg_temp.t(3); perform public.tools_access_set(pg_temp.t(2), null, 'cat');
  perform pg_temp.as_('a3'); perform t_ta('карточка «всем» видна и в категории, скрытой от всех', pg_temp.names() like '%Смета%' and pg_temp.names() like '%Доска%' and pg_temp.names() not like '%Договор%', pg_temp.names());

  -- посторонние
  foreach w in array array['a4', 'a5', 'a6', 'b0'] loop perform pg_temp.as_(w);
    perform t_ta('ничего не получает: ' || w, not exists (select 1 from public.tools_list() where name <> 'Чужая') and not exists (select 1 from public.tools_open_ids() x where x <> pg_temp.t(9)) and pg_temp.op(1) = 'gone' and pg_temp.op(5, 'Чай-2027') = 'gone' and not exists (select 1 from public.tools_access_list()) and (w = 'b0' or pg_temp.err('select public.tools_access_set(null, ''Секрет'', ''all'')') like '%denied%') and not exists (select 1 from public.tools where name <> 'Чужая')); end loop;
  perform pg_temp.as_(''); perform t_ta('аноним — ничего', (select count(*) = 0 from public.tools) and pg_temp.err('select * from public.tools_list()') like '%permission denied%' and pg_temp.err('select public.tools_open(gen_random_uuid())') like '%permission denied%' and pg_temp.err('select * from public.tools_open_ids()') like '%permission denied%');
  reset role; perform set_config('request.jwt.claim.sub', '', false);
  perform t_ta('бот видит то же, что человек: скрытого нет, адреса закрытых нет', (select string_agg(name || coalesce('=' || url, ''), ',' order by name) = 'Доска=https://example.com/2,Доступы 2=https://example.com/5,Общая=https://example.com/1,План=https://example.com/6,Смета=https://example.com/3' from public.tools_for(pg_temp.u('a3'))) and (select url is null and note like 'доступ ограничен%' from public.tools_for(pg_temp.u('a2')) where name = 'Договор'), (select string_agg(name || coalesce('=' || url, ''), ',' order by name) from public.tools_for(pg_temp.u('a3'))));
  perform t_ta('пароль лежит хэшем', (select count(*) = 1 and bool_and(hash like '$2%') from public.tools_access where hash is not null));

  -- вернули доступ — вернулось и название; пробелы и невидимые знаки в имени категории правило не обходят
  perform pg_temp.as_('a0'); perform public.tools_access_set(pg_temp.t(3), null, 'cat', '{}', 'cat'); perform t_ta('скрыли — «Инструмент»', (select place->>'t' = 'Инструмент' from public.staff_messages where id = msg));
  update public.tools set name = 'Смета 2027' where id = pg_temp.t(3); perform public.tools_access_set(null, 'Секрет', 'all', '{}', 'off');
  perform t_ta('карточку вернули — в старом сообщении нынешнее название', (select place->>'t' = 'Смета 2027' from public.staff_messages where id = msg), (select place::text from public.staff_messages where id = msg));
  perform public.tools_access_set(null, 'Секрет', 'none'); perform t_ta('снова скрыли — снова «Инструмент»', (select place->>'t' = 'Инструмент' from public.staff_messages where id = msg)); insert into public.tools (agency_id, category, name) values ('7a510000-0000-0000-0000-000000000001', 'Для своих', 'Черновик'); perform public.tools_access_set(null, 'Для своих', 'none'); delete from public.tools where name = 'Черновик';
  reset role; perform t_ta('неразрывные, узкие и нулевые пробелы приводятся к одному имени', (select count(*) = 0 from unnest(array[160, 8192, 8193, 8194, 8195, 8196, 8197, 8198, 8199, 8200, 8201, 8202, 8239, 12288]) c where public._tools_cat(chr(c) || 'Для' || chr(c) || ' своих' || chr(c)) <> 'для своих')
    and (select count(*) = 0 from unnest(array[8203, 65279]) c where public._tools_cat(chr(c) || 'Для своих' || chr(c)) <> 'для своих' or public._tools_cat('Для сво' || chr(c) || 'их') <> 'для своих'));
  insert into public.tools (agency_id, category, name) values ('7a510000-0000-0000-0000-000000000001', 'Для' || chr(160) || 'своих', 'Тайна'), ('7a510000-0000-0000-0000-000000000001', 'Для ' || chr(8203) || 'своих' || chr(65279), 'Тайна');
  perform pg_temp.as_('a3'); perform t_ta('карточка с неразрывным пробелом в категории скрыта вместе с ней', pg_temp.lst() not like '%Тайна%', pg_temp.lst());

  -- запрос падает после функции: записи попыток откатываются, счёт — нет
  reset role; perform setval(('public._tools_n_' || i)::regclass, 0) from generate_series(0, 63) i; perform pg_temp.as_('a0'); insert into public.tools (id, agency_id, category, name, url) values (pg_temp.t(7), '7a510000-0000-0000-0000-000000000001', 'Пароли', 'Счета', 'https://example.com/7'); perform public.tools_access_set(null, 'Пароли', 'all', '{}', 'set', '427183');
  perform pg_temp.as_('a2'); n := 0; for i in 1..25 loop if pg_temp.err(format('select (public.tools_open(%L, %L)->>''state'')::int', pg_temp.t(7), 'мимо' || i)) like '%"no"%' then n := n + 1; end if; end loop;
  reset role; perform t_ta('25 неверных с откатом: сами попытки не записались, а проверено только 10', n = 10 and not exists (select 1 from public._tools_tries where user_id = pg_temp.u('a2')), n::text);
  perform pg_temp.as_('a2'); perform t_ta('и верный пароль в эту паузу не открывает', pg_temp.op(7, '427183') = 'wait' and (public.tools_open(pg_temp.t(7), '427183')->>'min')::int between 1 and 10 and pg_temp.op(7) = 'pass');
  reset role; perform setval(('public._tools_n_' || i)::regclass, 0) from generate_series(0, 63) i; perform pg_temp.as_('a2'); perform t_ta('пауза прошла — верный открывает', pg_temp.op(7, '427183') = 'ok'); perform t_ta('счётчики подбора кабинету закрыты', pg_temp.err('select last_value from public._tools_n_0') like '%permission denied%' and pg_temp.err('select setval(''public._tools_n_0'', 1)') like '%permission denied%');
  reset role;

  -- уволили, доступ сохранили, вернули: название скрытой карточки в переписке не всплывает
  insert into public.tools (id, agency_id, category, name) values ('7ac10000-0000-0000-0000-0000000000a1'::uuid, '7a510000-0000-0000-0000-000000000001', 'Разное', 'Ведомость');
  insert into public.staff_messages (id, agency_id, from_id, to_id, body, place) values ('7ac10000-0000-0000-0000-0000000000b1'::uuid, '7a510000-0000-0000-0000-000000000001', pg_temp.u('a0'), pg_temp.u('a3'), 'вот', jsonb_build_object('k', 'tool', 'id', '7ac10000-0000-0000-0000-0000000000a1'::uuid, 't', 'Ведомость'));
  update public.staff_messages set place = jsonb_build_object('k', 'tool', 'id', '7ac10000-0000-0000-0000-0000000000a1'::uuid, 't', 'Ведомость') where id = '7ac10000-0000-0000-0000-0000000000b1'::uuid;
  perform pg_temp.as_('a0'); perform public.tools_access_set('7ac10000-0000-0000-0000-0000000000a1'::uuid, null, 'none'); reset role;
  update public.profiles set archived_at = now() where id = pg_temp.u('a3'); perform pg_temp.as_('a0'); perform public.tools_access_set(null, 'Разное', 'all', '{}', 'set', '518246'); reset role;
  update public.profiles set archived_at = null where id = pg_temp.u('a3');
  perform t_ta('уволили, сохранили доступ, вернули — в переписке по-прежнему «Инструмент»', (select place->>'t' = 'Инструмент' from public.staff_messages where id = '7ac10000-0000-0000-0000-0000000000b1'::uuid), (select place::text from public.staff_messages where id = '7ac10000-0000-0000-0000-0000000000b1'::uuid));
  perform pg_temp.as_('a0'); perform public.tools_access_set('7ac10000-0000-0000-0000-0000000000a1'::uuid, null, 'all', '{}', 'off'); perform public.tools_access_set(null, 'Разное', 'all', '{}', 'off'); reset role;
  perform t_ta('карточку открыли — название вернулось', (select place->>'t' = 'Ведомость' from public.staff_messages where id = '7ac10000-0000-0000-0000-0000000000b1'::uuid), (select place::text from public.staff_messages where id = '7ac10000-0000-0000-0000-0000000000b1'::uuid));
  perform t_ta('«й» из двух знаков и невидимые знаки — та же категория', public._tools_cat('Дизаи' || chr(774) || 'н' || chr(8206)) = public._tools_cat('Дизайн'));

  perform t_ta('глобальный поиск адреса инструмента не отдаёт', not exists (select 1 from pg_proc where proname = 'global_search' and prosrc ~ 'jsonb_build_object\(''url'', a\.url\)\s+from (public\.)?tools a\M'));

  -- замороженное агентство
  update agencies set status = 'suspended' where id = '7a510000-0000-0000-0000-000000000001'; perform pg_temp.as_('a0');
  perform t_ta('заморожено — доступ не меняется, а смотреть и вводить пароль можно', pg_temp.err('select public.tools_access_set(null, ''Секрет'', ''all'')') like '%agency_frozen%' and pg_temp.op(1) = 'ok');
  reset role; perform set_config('request.jwt.claim.sub', '', false); perform t_ta('страж заморозки стоит на таблице правил', exists (select 1 from pg_trigger where tgrelid = 'public.tools_access'::regclass and tgname = 'agency_frozen_guard'));
  delete from public.tools where id = pg_temp.t(4); perform t_ta('карточку удалили — её правило тоже', not exists (select 1 from public.tools_access where tool_id = pg_temp.t(4)));
end $$;
reset role; select set_config('request.jwt.claim.sub', '', false);
select count(setval(('public._tools_n_' || i)::regclass, 0)) from generate_series(0, 63) i;
delete from public.staff_messages where agency_id = '7a510000-0000-0000-0000-000000000001'; delete from public.tools where agency_id in ('7a510000-0000-0000-0000-000000000001', '7a520000-0000-0000-0000-000000000002');
delete from public.tools_access; delete from public.profiles where id::text like '00000000-0000-0000-0000-0000007a00%'; delete from public.agencies where id in ('7a510000-0000-0000-0000-000000000001', '7a520000-0000-0000-0000-000000000002');
select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
