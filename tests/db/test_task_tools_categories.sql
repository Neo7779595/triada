-- «Инструменты»: правка категорий (миграция 20261230160000_tools_categories).
-- Агентство 1 (DeTroyd System): владелец a0, директор a1, Мираншах a2 (видит и правит), Стажёр a3 (только видит), уволенный a5, клиент a6. Агентство 2 (DTR SYSTEM): владелец b0.
-- Карточки: 1 и 2 в «Рабочие», 3 и 4 в «Секрет», 5 в «Пароли», 6 в «Разное»; 9 в «Секрет» у агентства 2.
create or replace function public.t_tc(name text, ok boolean, got text default null) returns void language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t_tc(text, boolean, text) to authenticated, anon;
truncate public._results; reset role; select set_config('request.jwt.claim.sub', '', false);
alter table public.tools enable row level security;
grant select, insert, update, delete on public.tools to authenticated, anon, service_role;
drop policy if exists tools_read on public.tools; drop policy if exists tools_write on public.tools;
create policy tools_read on public.tools for select using (agency_id = (select my_agency()) and (select can_view('tools')));
create policy tools_write on public.tools for all using (agency_id = (select my_agency()) and (select can_edit('tools'))) with check (agency_id = (select my_agency()) and (select can_edit('tools')));
insert into agencies (id, name) values ('7c510000-0000-0000-0000-000000000001', 'DeTroyd System'), ('7c520000-0000-0000-0000-000000000002', 'DTR SYSTEM');
insert into profiles (id, agency_id, role, is_director, permissions, archived_at, full_name) select ('00000000-0000-0000-0000-0000007c00' || k)::uuid, ('7c5' || case when k = 'b0' then '20000-0000-0000-0000-000000000002' else '10000-0000-0000-0000-000000000001' end)::uuid, r, d, p::jsonb, case when k = 'a5' then now() end, n
  from (values ('a0', 'agency_owner', false, '{}', 'Нур-Ислам'), ('a1', 'member', true, '{"tools":{"view":true,"edit":true}}', 'Шеф'), ('a2', 'member', false, '{"tools":{"view":true,"edit":true}}', 'Мираншах'), ('a3', 'member', false, '{"tools":{"view":true}}', 'Стажёр'),
               ('a5', 'member', false, '{"tools":{"view":true,"edit":true}}', 'Режиссёр'), ('a6', 'client', false, '{"tools":{"view":true,"edit":true}}', 'Мираншах'), ('b0', 'agency_owner', false, '{}', 'Нур-Ислам')) v(k, r, d, p, n);
insert into tools (id, agency_id, category, name, kind, url, created_at) select ('7cc10000-0000-0000-0000-00000000000' || n)::uuid, ('7c5' || case when n = 9 then '20000-0000-0000-0000-000000000002' else '10000-0000-0000-0000-000000000001' end)::uuid, c, 'К' || n, 'Miro', 'https://example.com/' || n, now() + make_interval(secs => n)
  from (values (1, 'Рабочие'), (2, 'рабочие '), (3, 'Секрет'), (4, 'Секрет'), (5, 'Пароли'), (6, 'Разное'), (9, 'Секрет')) v(n, c);
create or replace function pg_temp.as_(x text) returns void language sql as $$ select set_config('request.jwt.claim.sub', case when x = '' then '' else '00000000-0000-0000-0000-0000007c00' || x end, false), set_config('role', case when x = '' then 'anon' else 'authenticated' end, false) $$;
create or replace function pg_temp.t(n int) returns uuid language sql immutable as $$ select ('7cc10000-0000-0000-0000-00000000000' || n)::uuid $$;
create or replace function pg_temp.u(x text) returns uuid language sql immutable as $$ select ('00000000-0000-0000-0000-0000007c00' || x)::uuid $$;
create or replace function pg_temp.lst() returns text language sql as $$ select coalesce(string_agg(name || ':' || category || coalesce('*' || lock, ''), ' ' order by created_at), '') from public.tools_list() $$;
create or replace function pg_temp.cats() returns text language sql as $$ select coalesce(string_agg(cat || case when can then '+' else '-' end || coalesce(nullif(note, ''), ''), ' ' order by cat), '') from public.tools_cats() $$;
create or replace function pg_temp.err(q text) returns text language plpgsql as $$ begin execute q; return 'ok'; exception when others then return sqlerrm; end $$;
create or replace function pg_temp.pic(n text) returns text language sql immutable as $$ select 'https://frotqycnpnrsgncdylbq.supabase.co/storage/v1/object/public/project-logos/7c51/' || n || '.png' $$;
create or replace function pg_temp.ids(c text) returns uuid[] language sql security definer as $$ select array(select id from public.tools where agency_id = '7c510000-0000-0000-0000-000000000001' and public._tools_cat(category) = public._tools_cat(c)) $$;
do $$ begin execute format('grant usage on schema %I to authenticated, anon', (select nspname from pg_namespace where oid = pg_my_temp_schema())); end $$;

do $$ declare s text; begin
  perform pg_temp.as_('a2');
  perform t_tc('до правок: видны все четыре категории, править можно любую', pg_temp.cats() = 'пароли+ рабочие+ разное+ секрет+', pg_temp.cats());
  perform public.tools_cat_save('Рабочие', ' Доски   команды ', '  Miro и Figma  ', pg_temp.pic('a'));
  perform t_tc('переименовали: карточки с разным написанием имени переехали обе, лишние пробелы убраны', pg_temp.lst() like 'К1:Доски команды К2:Доски команды К3:%', pg_temp.lst());
  perform t_tc('описание и картинка на месте', (select note = 'Miro и Figma' and pic = pg_temp.pic('a') from public.tools_cats() where cat = 'доски команды'));
  perform public.tools_cat_save('доски команды', 'ДОСКИ команды', 'Miro и Figma', null);
  perform t_tc('сменили только регистр и убрали картинку', pg_temp.lst() like 'К1:ДОСКИ команды %' and (select note = 'Miro и Figma' and pic is null from public.tools_cats() where cat = 'доски команды'));
  perform t_tc('занятое имя — отказ, регистр и пробелы не помогают', pg_temp.err('select public.tools_cat_save(''Доски команды'', '' СЕКРЕТ '')') = 'tools_cat_taken');
  perform t_tc('пустое, длинное имя, длинное описание — отказ', pg_temp.err('select public.tools_cat_save(''Доски команды'', '' '')') = 'tools_cat_bad' and pg_temp.err(format('select public.tools_cat_save(''Доски команды'', %L)', repeat('я', 61))) = 'tools_cat_bad' and pg_temp.err(format('select public.tools_cat_save(''Доски команды'', ''Доски команды'', %L)', repeat('я', 161))) = 'tools_cat_bad');
  perform t_tc('картинка с чужого сайта — отказ', pg_temp.err('select public.tools_cat_save(''Доски команды'', ''Доски команды'', '''', ''https://example.com/x.png'')') = 'tools_cat_bad');
  perform t_tc('после отказов ничего не изменилось', pg_temp.lst() like 'К1:ДОСКИ команды %' and (select note = 'Miro и Figma' from public.tools_cats() where cat = 'доски команды'));

  perform pg_temp.as_('a3'); perform t_tc('без права правки: описание видно, менять и удалять нельзя', pg_temp.cats() like '%доски команды-Miro%' and pg_temp.cats() not like '%+%' and pg_temp.err('select public.tools_cat_save(''Разное'', ''Х'')') = 'tools_cat_denied' and pg_temp.err('select public.tools_cat_del(''Разное'', null, pg_temp.ids(''Разное''))') = 'tools_cat_denied', pg_temp.cats());
  perform pg_temp.as_('a6'); perform t_tc('клиент не видит и не правит', pg_temp.cats() = '' and pg_temp.err('select public.tools_cat_save(''Разное'', ''Х'')') = 'tools_cat_denied', pg_temp.cats());
  perform pg_temp.as_('a5'); perform t_tc('уволенный — тоже', pg_temp.cats() = '' and pg_temp.err('select public.tools_cat_save(''Разное'', ''Х'')') in ('tools_cat_denied', 'tools_cat_gone') and pg_temp.err('select public.tools_cat_del(''Разное'', null, pg_temp.ids(''Разное''))') in ('tools_cat_denied', 'tools_cat_gone'), pg_temp.cats());
  perform pg_temp.as_(''); perform t_tc('без входа функции закрыты', pg_temp.err('select * from public.tools_cats()') like '%permission denied%' and pg_temp.err('select public.tools_cat_del(''Разное'', null, pg_temp.ids(''Разное''))') like '%permission denied%');
  perform pg_temp.as_('a2'); perform t_tc('таблицу и общую проверку напрямую не достать', pg_temp.err('select 1 from public.tools_categories') like '%permission denied%' and pg_temp.err('insert into public.tools_categories (agency_id, cat) values (public.my_agency(), ''х'')') like '%permission denied%' and pg_temp.err('select public._tools_cat_mine(''разное'')') like '%permission denied%');

  -- чужое агентство с категорией того же имени
  perform pg_temp.as_('b0'); perform public.tools_cat_save('Секрет', 'Секрет', 'чужое описание'); perform t_tc('чужой категории нет', pg_temp.err('select public.tools_cat_save(''Разное'', ''Х'')') = 'tools_cat_gone');
  perform pg_temp.as_('a2'); perform t_tc('описание соседнего агентства к нам не попало', pg_temp.cats() not like '%чужое%', pg_temp.cats());

  -- закрытая категория
  perform pg_temp.as_('a0'); perform public.tools_cat_save('Секрет', 'Секрет', 'тайное описание'); perform public.tools_access_set(null, 'Секрет', 'none');
  perform pg_temp.as_('a2'); perform t_tc('скрытая категория: ни имени, ни описания', pg_temp.cats() = 'доски команды+Miro и Figma пароли+ разное+', pg_temp.cats());
  perform t_tc('и отвечает как несуществующая', pg_temp.err('select public.tools_cat_save(''Секрет'', ''Х'')') = 'tools_cat_gone' and pg_temp.err('select public.tools_cat_del(''Секрет'', null, pg_temp.ids(''Секрет''))') = 'tools_cat_gone' and pg_temp.err('select public.tools_cat_del(''Разное'', ''Секрет'', pg_temp.ids(''Разное''))') = 'tools_cat_gone');
  perform t_tc('в её имя не переименовать', pg_temp.err('select public.tools_cat_save(''Разное'', ''Секрет'')') = 'tools_cat_taken');
  perform pg_temp.as_('a1'); perform public.tools_cat_save('Секрет', 'Бухгалтерия', 'тайное описание', pg_temp.pic('b'));
  perform t_tc('директор переименовал: правило доступа уехало вместе с ней', (select count(*) = 1 and bool_and(category = 'Бухгалтерия' and mode = 'none') from public.tools_access_list()));
  perform pg_temp.as_('a2'); perform t_tc('и сотруднику она не открылась', pg_temp.lst() not like '%К3%' and pg_temp.lst() not like '%К4%' and pg_temp.cats() not like '%бухгалтерия%', pg_temp.lst());

  -- одна скрытая карточка в открытой категории
  perform pg_temp.as_('a0'); perform public.tools_access_set(pg_temp.t(2), null, 'except', array[pg_temp.u('a2')]);
  perform pg_temp.as_('a2'); perform t_tc('внутри есть скрытая от него карточка — ни править, ни удалить', pg_temp.cats() like '%доски команды-%' and pg_temp.err('select public.tools_cat_save(''Доски команды'', ''Х'')') = 'tools_cat_denied' and pg_temp.err('select public.tools_cat_del(''Доски команды'', null, pg_temp.ids(''Доски команды''))') = 'tools_cat_denied' and pg_temp.err('select public.tools_cat_del(''Доски команды'', ''Разное'', pg_temp.ids(''Доски команды''))') = 'tools_cat_denied', pg_temp.cats());
  perform pg_temp.as_('a0'); perform public.tools_cat_save('Доски команды', 'Доски', 'Miro и Figma'); perform t_tc('владелец — может', pg_temp.lst() like 'К1:Доски К2:Доски %');
  perform pg_temp.as_('a2'); perform t_tc('скрытая карточка скрытой и осталась', pg_temp.lst() like 'К1:Доски К5:%', pg_temp.lst());

  -- пароль на категории
  perform pg_temp.as_('a0'); perform public.tools_access_set(null, 'Пароли', 'all', '{}', 'set', '518246');
  perform pg_temp.as_('a2'); perform t_tc('под паролем и не открыта — не править', pg_temp.err('select public.tools_cat_save(''Пароли'', ''Х'')') = 'tools_cat_denied');
  perform public.tools_open(pg_temp.t(5), '518246'); perform public.tools_cat_save('Пароли', 'Ключи', 'входы');
  perform t_tc('открыл паролем — переименовал, у него открыта по-прежнему', pg_temp.lst() like '%К5:Ключи %' and pg_temp.cats() like '%ключи+входы%', pg_temp.lst());
  perform pg_temp.as_('a3'); perform t_tc('а у остальных — под тем же паролем', pg_temp.lst() like '%К5:Ключи*cat%' and public.tools_open(pg_temp.t(5), '000000')->>'state' = 'no' and public.tools_open(pg_temp.t(5), '518246')->>'state' = 'ok', pg_temp.lst());

  -- удаление с переносом: ограничения остаются на карточках
  perform pg_temp.as_('a2'); perform t_tc('перенести в саму себя и в никуда нельзя', pg_temp.err('select public.tools_cat_del(''Ключи'', ''ключи'', pg_temp.ids(''Ключи''))') = 'tools_cat_bad' and pg_temp.err('select public.tools_cat_del(''Ключи'', ''Нет такой'', pg_temp.ids(''Ключи''))') = 'tools_cat_gone');
  perform t_tc('карточки не те, что в окне: лишняя, пропала, подменили — отказ', pg_temp.err('select public.tools_cat_del(''Ключи'', ''Разное'', pg_temp.ids(''Ключи'') || gen_random_uuid())') = 'tools_cat_changed' and pg_temp.err('select public.tools_cat_del(''Ключи'', null, ''{}'')') = 'tools_cat_changed' and pg_temp.err('select public.tools_cat_del(''Ключи'', null, array[pg_temp.t(6)])') = 'tools_cat_changed' and pg_temp.err('select public.tools_cat_del(''Ключи'', null, null)') = 'tools_cat_changed');
  perform public.tools_cat_del('Ключи', 'разное', pg_temp.ids('Ключи')); reset role;
  perform t_tc('сотрудник удалил с переносом: карточка в «Разном», пароль на ней самой', (select category = 'Разное' from public.tools where id = pg_temp.t(5)) and (select pass = 'own' from public.tools_access where tool_id = pg_temp.t(5)));
  perform t_tc('правило категории сотрудник не снял — заведут снова, будет закрыта', exists (select 1 from public.tools_access where agency_id = '7c510000-0000-0000-0000-000000000001' and cat = 'ключи'));
  perform t_tc('описания больше нет', not exists (select 1 from public.tools_categories where cat = 'ключи'));
  perform pg_temp.as_('a0'); perform t_tc('владелец видит пустую закрытую и может её убрать', pg_temp.cats() like '%ключи+%' and public.tools_cat_del('Ключи', null, pg_temp.ids('Ключи')) = 0 and pg_temp.cats() not like '%ключи%', pg_temp.cats());
  perform public.tools_cat_del('Бухгалтерия', 'Разное', pg_temp.ids('Бухгалтерия')); reset role;
  perform t_tc('владелец удалил скрытую с переносом: карточки скрыты сами по себе, правило категории убрано', (select count(*) = 2 and bool_and(mode = 'none') from public.tools_access where tool_id in (pg_temp.t(3), pg_temp.t(4))) and not exists (select 1 from public.tools_access where agency_id = '7c510000-0000-0000-0000-000000000001' and tool_id is null));
  perform pg_temp.as_('a2'); perform t_tc('сотрудник их так и не видит', pg_temp.lst() not like '%К3%' and pg_temp.lst() not like '%К4%', pg_temp.lst());

  -- удаление вместе с карточками
  perform t_tc('«Разное» теперь со скрытыми — сотруднику не удалить', pg_temp.err('select public.tools_cat_del(''Разное'', null, pg_temp.ids(''Разное''))') = 'tools_cat_denied');
  perform pg_temp.as_('a0'); perform t_tc('владелец удалил вместе с материалами: сказано сколько', public.tools_cat_del('Разное', null, pg_temp.ids('Разное')) = 4 and pg_temp.lst() = 'К1:Доски К2:Доски', pg_temp.lst()); reset role;
  perform t_tc('соседнее агентство цело', exists (select 1 from public.tools where id = pg_temp.t(9)) and (select note = 'чужое описание' from public.tools_categories where agency_id = '7c520000-0000-0000-0000-000000000002'));

  -- замечания ревью: устаревшие вкладки, закрытое описание, написание имени, переписка
  insert into public.tools (id, agency_id, category, name, created_at) values ('7cc10000-0000-0000-0000-0000000000c1', '7c510000-0000-0000-0000-000000000001', 'Касса', 'Счёт', now() + interval '1 min'), ('7cc10000-0000-0000-0000-0000000000c2', '7c510000-0000-0000-0000-000000000001', 'КАССА', 'Акт', now() + interval '2 min');
  perform pg_temp.as_('a0'); perform t_tc('видны оба написания имени', (select names = array['КАССА', 'Касса'] or names = array['Касса', 'КАССА'] from public.tools_cats() where cat = 'касса'));
  perform t_tc('правило для категории, которой нет, не заводится', pg_temp.err('select public.tools_access_set(null, ''Нет такой'', ''none'')') = 'tools_cat_gone');
  insert into public.staff_messages (to_id, body, place) values (pg_temp.u('a2'), 'вот', '{"k":"tool","id":"7cc10000-0000-0000-0000-0000000000c1"}');
  perform public.tools_cat_save('Касса', 'Касса', 'пин от сейфа', pg_temp.pic('c')); perform public.tools_access_set(null, 'Касса', 'none'); perform public.tools_access_set('7cc10000-0000-0000-0000-0000000000c2', null, 'all');
  perform t_tc('у ограниченной стоит признак', (select guard from public.tools_cats() where cat = 'касса') and not (select guard from public.tools_cats() where cat = 'доски'));
  perform pg_temp.as_('a2'); perform t_tc('одна карточка открыта отдельно: категория видна, описания и картинки нет', (select note = '' and pic is null and not can and guard from public.tools_cats() where cat = 'касса'));
  perform pg_temp.as_('a0'); perform public.tools_cat_save('Касса', 'Бюджет', 'пин от сейфа'); reset role;
  perform t_tc('после переименования закрытой название в переписке не всплыло', (select place->>'t' = 'Инструмент' from public.staff_messages where place->>'id' = '7cc10000-0000-0000-0000-0000000000c1'), (select place::text from public.staff_messages where place->>'id' = '7cc10000-0000-0000-0000-0000000000c1'));
  perform pg_temp.as_('a2'); perform t_tc('под прежним именем закрытой карточку не завести и не перенести', pg_temp.err('insert into public.tools (agency_id, category, name) values (''7c510000-0000-0000-0000-000000000001'', '' КАССА '', ''Х'')') = 'tools_cat_gone' and pg_temp.err(format('update public.tools set category = ''касса'' where id = %L', pg_temp.t(1))) = 'tools_cat_gone', pg_temp.err('insert into public.tools (agency_id, category, name) values (''7c510000-0000-0000-0000-000000000001'', '' КАССА '', ''Х'')'));
  perform t_tc('в другую — можно, и у соседей имя свободно', pg_temp.err('insert into public.tools (agency_id, category, name) values (''7c510000-0000-0000-0000-000000000001'', ''Доски'', ''Временная'')') = 'ok');
  perform pg_temp.as_('b0'); perform t_tc('у соседнего агентства то же имя заводится', pg_temp.err('insert into public.tools (agency_id, category, name) values (''7c520000-0000-0000-0000-000000000002'', ''Касса'', ''Своя'')') = 'ok');
  perform pg_temp.as_('a0'); delete from public.tools where name = 'Временная'; perform t_tc('и правило на прежнее имя не встаёт', pg_temp.err('select public.tools_access_set(null, ''Касса'', ''none'')') = 'tools_cat_gone');
  perform public.tools_cat_save('Бюджет', 'Касса', 'пин от сейфа'); perform t_tc('вернули прежнее имя — оно снова рабочее', pg_temp.err('insert into public.tools (agency_id, category, name) values (''7c510000-0000-0000-0000-000000000001'', ''Касса'', ''Смета'')') = 'ok' and pg_temp.err('insert into public.tools (agency_id, category, name) values (''7c510000-0000-0000-0000-000000000001'', ''Бюджет'', ''Х'')') = 'tools_cat_gone');
  perform public.tools_cat_del('Касса', null, pg_temp.ids('Касса')); perform t_tc('удалили закрытую — её имя тоже занято', pg_temp.err('insert into public.tools (agency_id, category, name) values (''7c510000-0000-0000-0000-000000000001'', ''Касса'', ''Х'')') = 'tools_cat_gone'); reset role;
  update public._tools_retired set until = now() - interval '1 minute'; perform pg_temp.as_('a0');
  perform t_tc('через сутки имя свободно', pg_temp.err('insert into public.tools (agency_id, category, name) values (''7c510000-0000-0000-0000-000000000001'', ''Касса'', ''Новая'')') = 'ok'); perform public.tools_cat_save('Касса', 'Открытая'); 
  perform t_tc('у открытой категории прежнее имя свободно сразу', pg_temp.err('insert into public.tools (agency_id, category, name) values (''7c510000-0000-0000-0000-000000000001'', ''Касса'', ''Ещё'')') = 'ok');
  perform public.tools_access_set(null, 'Открытая', 'none'); insert into public.staff_messages (to_id, body, place) select pg_temp.u('a2'), 'вот', jsonb_build_object('k', 'tool', 'id', id) from public.tools where name = 'Ещё';
  perform public.tools_cat_del('Касса', 'Открытая', pg_temp.ids('Касса')); reset role;
  perform t_tc('перенесли открытую в закрытую: карточка скрылась, название в переписке тоже', (select place->>'t' = 'Инструмент' from public.staff_messages order by created_at desc, id limit 1) and coalesce(current_setting('tools.batch', true), '') = '');
  perform pg_temp.as_('a2'); perform t_tc('и сотрудник её не видит; служебное закрыто', pg_temp.lst() not like '%Ещё%' and pg_temp.err('select 1 from public._tools_retired') like '%permission denied%' and pg_temp.err('select public._tools_retire(public.my_agency(), ''х'')') like '%permission denied%', pg_temp.lst());
  reset role; delete from public.tools where agency_id = '7c510000-0000-0000-0000-000000000001' and name in ('Новая', 'Ещё');

  -- замороженное агентство
  update agencies set status = 'suspended' where id = '7c510000-0000-0000-0000-000000000001'; perform pg_temp.as_('a0');
  perform t_tc('заморожено — не править и не удалять', pg_temp.err('select public.tools_cat_save(''Доски'', ''Доски'', ''новое'')') like '%agency_frozen%' and pg_temp.err('select public.tools_cat_del(''Доски'', null, pg_temp.ids(''Доски''))') <> 'ok' and pg_temp.cats() like 'доски+Miro%', pg_temp.cats()); reset role;
end $$;
reset role; select set_config('request.jwt.claim.sub', '', false);
select count(setval(('public._tools_n_' || i)::regclass, 0)) from generate_series(0, 63) i;
delete from public.staff_messages where agency_id = '7c510000-0000-0000-0000-000000000001'; delete from public._tools_retired;
delete from public.tools where agency_id in ('7c510000-0000-0000-0000-000000000001', '7c520000-0000-0000-0000-000000000002');
delete from public.tools_categories; delete from public.tools_access where agency_id = '7c510000-0000-0000-0000-000000000001';
delete from public.profiles where id::text like '00000000-0000-0000-0000-0000007c00%'; delete from public.agencies where id in ('7c510000-0000-0000-0000-000000000001', '7c520000-0000-0000-0000-000000000002');
drop function public.t_tc(text, boolean, text);
select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
