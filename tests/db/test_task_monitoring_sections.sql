-- «Мониторинг», раздел агентства и кабинет клиента (миграции 20261231090000_link_erase и 20261231100000_dm_place_monitoring_page).
-- DeTroyd Smart: владелец Нур-Ислам (01), Мираншах (02) — смотрит и правит, видит только проект 01; 03 — только смотрит; 04 — без права; 06 — клиент проекта 01.
-- DTR SYSTEM: владелец 11. Берёт _results из test_presentations.sql.
create or replace function public.t52(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t52(text, boolean, text) to authenticated, anon;
truncate public._results; reset role;
create or replace function public.t52_u(x text) returns uuid language sql immutable as $$ select ('00000000-0000-0000-0000-00000052d0' || x)::uuid $$;
create or replace function public.t52_p(x text) returns uuid language sql immutable as $$ select ('d1520000-0000-0000-0000-0000000000' || x)::uuid $$;
create or replace function public.t52_as(x text) returns void language sql as $$ select set_config('request.jwt.claim.sub', case when x = '' then '' else public.t52_u(x)::text end, false) $$;
create or replace function public.t52_err(q text) returns text language plpgsql as $$ begin execute q; return 'ok'; exception when others then return sqlerrm; end $$;
create or replace function public.t52_l(p_name text) returns uuid language sql security definer as $$ select id from public.links where name = p_name and agency_id::text like 'a152%' $$;
create or replace function public.t52_m(p_name text) returns uuid language sql security definer as $$ select m.id from public.link_places m join public.links l on l.id = m.link_id where m.name = p_name and l.agency_id::text like 'a152%' $$;
create or replace function public.t52_main(p_name text) returns uuid language sql security definer as $$ select m.id from public.link_places m where m.main and m.link_id = public.t52_l(p_name) $$;
create or replace function public.t52_put(p_code text, p_days int, k int, p_v int) returns void language sql security definer as $$ insert into public.link_clicks (place, at, v, src, dev) select n, now() - make_interval(days => p_days), p_v + i, 'direct', 'iphone' from public.link_places, generate_series(1, k) i where code = p_code $$;
create or replace function public.t52_sum(p jsonb) returns text language sql as $$ select concat_ws(' ', x->>'clicks', x->>'people', x->>'fresh', x->>'back', coalesce(x->>'prev', '-'), coalesce(x->>'growth', '-')) from public.link_stats(p) x $$;
create or replace function public.t52_gone(p jsonb) returns text language sql as $$ select coalesce(string_agg(concat_ws(':', x->>'name', x->>'kind', x->>'code', x->>'clicks'), ' ' order by x->>'name'), '') from jsonb_array_elements(public.link_gone(p)) x $$;

insert into agencies (id, name) values ('a1520000-0000-0000-0000-0000000000d1', 'DeTroyd Smart'), ('a1520000-0000-0000-0000-0000000000d2', 'DTR SYSTEM');
insert into profiles (id, agency_id, role, permissions, full_name) select t52_u(k), ('a1520000-0000-0000-0000-0000000000d' || a)::uuid, r, p::jsonb, n from (values
  ('01', 1, 'agency_owner', '{}', 'Нур-Ислам'), ('02', 1, 'member', '{"monitoring":{"view":true,"edit":true},"projects":{"view":true,"edit":true,"scope":"own"}}', 'Мираншах'),
  ('03', 1, 'member', '{"monitoring":{"view":true},"projects":{"view":true}}', 'Стажёр'), ('04', 1, 'member', '{"projects":{"view":true,"edit":true}}', 'Ассистент'),
  ('06', 1, 'client', '{"monitoring":{"view":true,"edit":true}}', 'Клиент'), ('11', 2, 'agency_owner', '{}', 'Нур-Ислам')) v(k, a, r, p, n);
insert into projects (id, agency_id, client_id, name, status, lead_id, cl_hidden) values (t52_p('01'), 'a1520000-0000-0000-0000-0000000000d1', t52_u('06'), 'DTR SYSTEM', 'active', t52_u('01'), '[]'),
  (t52_p('02'), 'a1520000-0000-0000-0000-0000000000d1', null, 'DeTroyd System', 'active', t52_u('02'), '[]'), (t52_p('11'), 'a1520000-0000-0000-0000-0000000000d2', null, 'Чужой', 'active', null, '[]');
insert into project_members (project_id, member_id) values (t52_p('01'), t52_u('02'));
insert into links (agency_id, project_id, name, url, created_at) select 'a1520000-0000-0000-0000-0000000000d1', p, n, 'https://dtr.uz', now() - interval '200 days' from (values (t52_p('01'), 'Меню'), (t52_p('01'), 'Проба'), (t52_p('01'), 'Проба-код'), (t52_p('02'), 'Другая'), (null, 'Своя'), (null, 'Своя проба')) v(p, n);
insert into link_places (link_id, code, kind, main) select t52_l(n), c, k, true from (values ('Меню', 't52-menu', 'link'), ('Проба', 't52-try', 'link'), ('Проба-код', 't52-qr', 'qr'), ('Другая', 't52-other', 'link'), ('Своя', 't52-own', 'link'), ('Своя проба', 't52-own2', 'link')) v(n, c, k);
insert into link_places (link_id, code, kind, name) values (t52_l('Меню'), 't52-menu.aa2', 'link', 'Сторис'), (t52_l('Меню'), 't52-menu.bb2', 'link', 'Реклама'), (t52_l('Проба'), 't52-try.cc2', 'link', 'Место пробы');
/* «Меню» 30 (из них сторис 6, реклама 4), прошлый период — 25; «Проба» 12 и место 3; код 5. Прошедшие дни сложены, сегодняшние — сырые */
select t52_put('t52-menu', 5, 20, 0), t52_put('t52-menu.aa2', 4, 6, 100), t52_put('t52-menu.bb2', 3, 4, 200), t52_put('t52-menu', 40, 25, 0), t52_put('t52-try', 6, 10, 300), t52_put('t52-try', 0, 2, 320), t52_put('t52-try.cc2', 2, 3, 340), t52_put('t52-qr', 2, 5, 0), t52_put('t52-try', 45, 25, 0), t52_put('t52-own', 1, 7, 400), t52_put('t52-own2', 1, 2, 420), t52_put('t52-other', 1, 9, 500);
delete from _link_roll where true; select link_roll();

set role authenticated; select t52_as('01');
/* 20+6+4+10+2+3+5 = 50; люди: 20 (и код — из них же) + 6 + 4 + 10 + 2 + 3 = 45, вернулись 20: были 40 и 45 дней назад; раньше 50 → рост 0% */
select t52('до удаления: 50 переходов, 45 человек, 25 новых и 20 вернувшихся, было 50', t52_sum(jsonb_build_object('project', t52_p('01'))) = '50 45 25 20 50 0', t52_sum(jsonb_build_object('project', t52_p('01'))));
select link_act('link', array[t52_l('Проба'), t52_l('Проба-код')], 'delete'); select link_act('place', array[t52_m('Реклама')], 'delete');
select t52('удалили — итоги прежние', t52_sum(jsonb_build_object('project', t52_p('01'))) = '50 45 25 20 50 0', t52_sum(jsonb_build_object('project', t52_p('01'))));
/* список: за всё время. «Проба» 10+2+3+25 = 40, код 5 */
select t52('список удалённого: имя, вид, код и переходы за всё время', t52_gone(jsonb_build_object('project', t52_p('01'))) = 'Проба:link:t52-try:40 Проба-код:qr:t52-qr:5', t52_gone(jsonb_build_object('project', t52_p('01'))));
select t52('день удаления есть у каждого', (select bool_and((x->>'at')::timestamptz > now() - interval '1 hour') from jsonb_array_elements(link_gone(jsonb_build_object('project', t52_p('01')))) x));
select t52('удалённые места ссылки — отдельно', t52_gone(jsonb_build_object('link', t52_l('Меню'))) = 'Реклама:link:t52-menu.bb2:4', t52_gone(jsonb_build_object('link', t52_l('Меню'))));
select t52('у агентства — только своё', t52_gone('{"agency":true}') = '');
select t52('без охвата список не отдаём', t52_err('select link_gone(''{}'')') = 'link:act');
/* права */
select t52_as('02'); select t52('правит свой проект — список есть, чужой проект закрыт', t52_gone(jsonb_build_object('project', t52_p('01'))) <> '' and t52_err(format($q$select link_gone('{"project":"%s"}')$q$, t52_p('02'))) = 'link:denied');
select t52_as('03'); select t52('только смотрит — ни списка, ни стирания', t52_err(format($q$select link_gone('{"project":"%s"}')$q$, t52_p('01'))) = 'link:denied' and t52_err(format($q$select link_act('link', array['%s']::uuid[], 'erase')$q$, t52_l('Проба'))) = 'link:denied');
select t52_as('04'); select t52('без права — отказ', t52_err(format($q$select link_gone('{"project":"%s"}')$q$, t52_p('01'))) = 'link:denied' and t52_err(format($q$select link_act('link', array['%s']::uuid[], 'erase')$q$, t52_l('Проба'))) = 'link:gone');
select t52_as('11'); select t52('чужое агентство — отказ', t52_err(format($q$select link_gone('{"project":"%s"}')$q$, t52_p('01'))) = 'link:denied' and t52_err(format($q$select link_act('link', array['%s']::uuid[], 'erase')$q$, t52_l('Проба'))) = 'link:gone' and t52_err(format($q$select link_gone('{"link":"%s"}')$q$, t52_l('Меню'))) = 'link:gone');
select t52_as('01'); select link_client_show(t52_p('01'), true); select t52_as('06');
select t52('клиент с включённым модулем: удалённого списком нет, стереть нельзя', t52_err(format($q$select link_gone('{"project":"%s"}')$q$, t52_p('01'))) = 'link:denied' and t52_err(format($q$select link_gone('{"link":"%s"}')$q$, t52_l('Меню'))) = 'link:denied' and t52_err(format($q$select link_act('link', array['%s']::uuid[], 'erase')$q$, t52_l('Проба'))) = 'link:denied' and t52_err(format($q$select link_act('place', array['%s']::uuid[], 'erase')$q$, t52_m('Реклама'))) = 'link:denied');
reset role; select t52_as(''); set role anon; select t52('без входа — ничего', t52_err('select link_gone(''{"agency":true}'')') like 'permission denied%'); reset role; set role authenticated;
/* стираем одну: 50 − 12 − 3 = 35 переходов; люди: 45 − 15 = 30; было 25; рост 40% */
select t52_as('01'); create temp table t52_d as select x->>'at' as was from jsonb_array_elements(link_gone(jsonb_build_object('project', t52_p('01')))) x where x->>'name' = 'Проба';
select link_act('link', array[t52_l('Проба')], 'erase'); reset role; select t52('день удаления стирание не меняет', (select l.deleted_at = d.was::timestamptz and l.erased from links l, t52_d d where l.id = t52_l('Проба'))); drop table t52_d; set role authenticated; select t52_as('01');
select t52('убрали статистику пробной — переходы, люди, новые, вернувшиеся и рост верны сразу', t52_sum(jsonb_build_object('project', t52_p('01'))) = '35 30 10 20 25 40', t52_sum(jsonb_build_object('project', t52_p('01'))));
select t52('сумма строк равна итогу', (select sum((x->>'clicks')::int) from jsonb_array_elements(link_list(jsonb_build_object('project', t52_p('01')))) x) = 35);
select t52('в списке удалённого её больше нет, второй раз не стереть', t52_gone(jsonb_build_object('project', t52_p('01'))) = 'Проба-код:qr:t52-qr:5' and t52_err(format($q$select link_act('link', array['%s']::uuid[], 'erase')$q$, t52_l('Проба'))) = 'link:gone');
select t52('стёртая не оживает: не ведёт, код занят, пауза и правка не берут', link_to('t52-try')->>'s' = 'gone' and link_to('t52-try.cc2')->>'s' = 'gone' and link_code_check('t52-try') = 'busy' and t52_err(format($q$select link_act('link', array['%s']::uuid[], 'resume')$q$, t52_l('Проба'))) = 'link:gone' and t52_err(format($q$select link_save('{"id":"%s","name":"Снова"}')$q$, t52_l('Проба'))) = 'link:gone');
select t52('живую ссылку и её места стирание соседей не тронуло', link_to('t52-menu')->>'s' = 'ok' and link_to('t52-menu.aa2')->>'s' = 'ok');
select link_act('place', array[t52_m('Реклама')], 'erase'); select t52('стёрли удалённое место — итог ссылки 26', link_list(jsonb_build_object('project', t52_p('01'), 'only', 'link'))#>>'{0,clicks}' = '26' and t52_gone(jsonb_build_object('link', t52_l('Меню'))) = '', t52_sum(jsonb_build_object('project', t52_p('01'))));
select t52('главное место отдельно не стереть', t52_err(format($q$select link_act('place', array['%s']::uuid[], 'erase')$q$, t52_main('Меню'))) = 'link:gone');
/* ссылки самого агентства: «Своя проба» 2 */
select link_act('link', array[t52_l('Своя проба')], 'delete'); select t52('у агентства — своё удалённое', t52_gone('{"agency":true}') = 'Своя проба:link:t52-own2:2', t52_gone('{"agency":true}'));
select link_act('link', array[t52_l('Своя'), t52_l('Своя проба')], 'erase'); select t52('стёрли живую и удалённую разом — раздел пуст, как в первый день', link_list('{"agency":true}') = '[]' and t52_sum('{"agency":true}') like '0 0 0 0%', t52_sum('{"agency":true}'));
select link_act('link', array[t52_l('Меню'), t52_l('Проба-код')], 'erase'); select t52('стёрли всё в проекте — список пуст, цифр нет', link_list(jsonb_build_object('project', t52_p('01'))) = '[]' and t52_sum(jsonb_build_object('project', t52_p('01'))) like '0 0 0 0%' and link_gone(jsonb_build_object('project', t52_p('01'))) = '[]');
reset role; select t52_as(''); select _link_tidy(); select t52('ночью стёрты и сами переходы, и готовые дни; чужие целы', (select count(*) from link_clicks c join link_places m on m.n = c.place join links l on l.id = m.link_id where l.agency_id::text like 'a152%') = 9 and (select coalesce(sum(d.k), 0) from link_days d join link_places m on m.n = d.place join links l on l.id = m.link_id where l.agency_id::text like 'a152%') = 9);

-- ─── раздел агентства: сумма строк проектов = итогу ───
insert into links (agency_id, project_id, name, url, created_at) values ('a1520000-0000-0000-0000-0000000000d1', t52_p('01'), 'Меню 2', 'https://dtr.uz', now() - interval '200 days'); insert into link_places (link_id, code, kind, main) values (t52_l('Меню 2'), 't52-menu2', 'link', true); select t52_put('t52-menu2', 2, 11, 600); delete from _link_roll where true; select link_roll();
set role authenticated; select t52_as('01'); select t52('строки проектов складываются в итог, лучшие ссылки по порядку', (select sum((x->>'clicks')::int) from jsonb_array_elements(link_projects('{}')->'projects') x) = 20 and link_stats('{}')->>'clicks' = '20' and link_projects('{}')#>>'{top,0,name}' = 'Меню 2', link_projects('{}')::text);
select link_group_save(jsonb_build_object('name', 'Кафе', 'projects', jsonb_build_array(t52_p('01')))); select link_group_save(jsonb_build_object('name', 'Ведёт Мираншах', 'lead', t52_u('02')));
select t52('группа по сотруднику: состав сам', (select string_agg((x->>'name') || ':' || jsonb_array_length(x->'projects'), ' ' order by x->>'name') from jsonb_array_elements(link_groups_get()) x) = 'Ведёт Мираншах:1 Кафе:1');
reset role; select t52_as(''); update projects set lead_id = t52_u('02') where id = t52_p('01'); set role authenticated; select t52_as('01'); select t52('проект передали — он в группе сразу', (select jsonb_array_length(x->'projects') = 2 from jsonb_array_elements(link_groups_get()) x where x->>'name' = 'Ведёт Мираншах'));
select link_group_save(jsonb_build_object('name', 'Ведёт Стажёр', 'lead', t52_u('03'))); select t52('пустую группу видит тот, кому видны все проекты', exists (select 1 from jsonb_array_elements(link_groups_get()) x where x->>'name' = 'Ведёт Стажёр'));
select t52_as('02'); select t52('группу без единого своего проекта сотрудник не видит и по имени', not exists (select 1 from jsonb_array_elements(link_groups_get()) x where x->>'name' = 'Ведёт Стажёр') and jsonb_array_length(link_groups_get()) > 0);
select t52('сотрудник видит в группе только свои проекты', (select string_agg(jsonb_array_length(x->'projects')::text, ' ') from jsonb_array_elements(link_groups_get()) x where x->>'name' = 'Ведёт Мираншах') = (select count(*)::text from jsonb_array_elements(link_projects('{}')->'projects')));
select t52_as('04'); select t52('без права раздел пуст', link_projects('{}') = '{"projects": [], "top": [], "groups": []}');

-- ─── кабинет клиента ───
select t52_as('01'); select link_client_show(t52_p('01'), true); select t52_as('06');
select t52('клиент, модуль включён: свой проект, без раздела агентства, групп и шаблонов', link_stats(jsonb_build_object('project', t52_p('01')))->>'clicks' = '11' and jsonb_array_length(link_list(jsonb_build_object('project', t52_p('01')))) = 1 and link_projects('{}') = '{"projects": [], "top": [], "groups": []}' and link_groups_get() = '[]' and link_designs_get() = '[]');
select t52('клиент: провалов счёта, непосчитанных, пометок и дизайна в ответе нет', (link_stats(jsonb_build_object('project', t52_p('01'))) @> '{"skipped": null, "gaps": null}') and not jsonb_path_exists(link_list(jsonb_build_object('project', t52_p('01'))), '$[*] ? (@.can == true || @.over != null || @.skipped != null)'));
reset role; insert into links (agency_id, project_id, name, url) select 'a1520000-0000-0000-0000-0000000000d1', t52_p(p), n, 'https://dtr.uz' from (values ('01', 'Код 1'), ('02', 'Код 2')) v(p, n); insert into link_places (link_id, code, kind, main, design) select t52_l(n), c, 'qr', true, '{"dot":"rd","fg":"#0d1430"}' from (values ('Код 1', 't52-k1'), ('Код 2', 't52-k2')) v(n, c); set role authenticated; select t52_as('06');
select t52('клиент получает вид своих QR-кодов — и только своих', link_qr_looks(t52_p('01')) = jsonb_build_object(t52_l('Код 1'), '{"dot":"rd","fg":"#0d1430"}'::jsonb) and link_qr_looks(t52_p('02')) = '{}' and link_qr_looks(null) = '{}', link_qr_looks(t52_p('01'))::text);
select t52('клиент: чужой проект и ссылки агентства пусты, даже если спросить прямо', link_stats(jsonb_build_object('project', t52_p('02')))->>'clicks' = '0' and link_list(jsonb_build_object('project', t52_p('02'))) = '[]' and link_list('{"agency":true}') = '[]' and link_stats('{"agency":true}')->>'clicks' = '0');
select t52('клиент: создать, поправить, поставить на паузу — отказ', t52_err(format($q$select link_save('{"project":"%s","name":"A","url":"a.uz"}')$q$, t52_p('01'))) = 'link:denied' and t52_err(format($q$select link_save('{"id":"%s","name":"A"}')$q$, t52_l('Меню 2'))) = 'link:denied' and t52_err(format($q$select link_act('link', array['%s']::uuid[], 'pause')$q$, t52_l('Меню 2'))) = 'link:denied');
select t52_as('01'); select link_client_show(t52_p('01'), false); select t52_as('06');
select t52('модуль выключили — клиент не получает ничего, та же сессия', link_stats(jsonb_build_object('project', t52_p('01')))->>'clicks' = '0' and link_stats(jsonb_build_object('project', t52_p('01')))->'sources' = '[]' and link_list(jsonb_build_object('project', t52_p('01'))) = '[]' and link_compare(jsonb_build_object('kind', 'link', 'ids', jsonb_build_array(t52_l('Меню 2'))))->'items' = '[]' and link_qr_looks(t52_p('01')) = '{}' and not link_pulse_see('a1520000-0000-0000-0000-0000000000d1', t52_p('01')));

-- ─── ссылка на раздел в сообщении ───
select t52_as('01'); select t52('владельцу раздел назван', dm_place('{"k":"page","x":"monitoring"}') = '{"k":"page","x":"monitoring","t":"Мониторинг"}' and dm_place('{"k":"page","x":"monitoring","v":"ag"}')->>'v' = 'ag', dm_place('{"k":"page","x":"monitoring"}')::text);
select t52_as('03'); select t52('с правом смотреть — тоже', dm_place('{"k":"page","x":"monitoring"}')->>'t' = 'Мониторинг');
select t52_as('04'); select t52('без права карточка молчит', dm_place('{"k":"page","x":"monitoring"}') is null); select t52_as('06'); select t52('клиенту — тоже ничего', dm_place('{"k":"page","x":"monitoring"}') is null);
select t52_as('01'); select t52('остальные разделы и вкладка проекта — как были', dm_place('{"k":"page","x":"dash"}')->>'t' = 'Дашборд' and dm_place('{"k":"page","x":"links"}')->>'t' = 'Интеграции' and dm_place('{"k":"page","x":"nope"}') is null and dm_place(jsonb_build_object('k', 'tab', 'p', t52_p('01'), 'x', 'monitoring'))->>'t' = 'Мониторинг');

-- прибираем за собой
reset role; select t52_as('');
delete from project_members where project_id::text like 'd152%'; delete from projects where id::text like 'd152%'; delete from links where agency_id::text like 'a152%'; delete from link_groups where agency_id::text like 'a152%';
delete from profiles where id::text like '00000000-0000-0000-0000-00000052d0%'; delete from agencies where id::text like 'a152%'; delete from _link_gone where true; delete from _link_seen where true; delete from _link_counts where true; delete from _link_roll where true; delete from _link_keys where true;
do $$ declare f regprocedure; begin for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname = 't52' or p.proname like 't52\_%') loop execute format('drop function %s cascade', f); end loop; end $$;

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
