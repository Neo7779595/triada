-- «Мониторинг»: ссылки, QR-коды, переход и статистика (миграция 20261230180000).
-- DeTroyd Smart: владелец Нур-Ислам (01), Мираншах (02) — смотрит и правит, видит только проект p1; 03 — только смотрит, все проекты; 04 — без права;
-- 05 — уволен; 06 — клиент проекта p1; 07 — руководитель p2. DTR SYSTEM: владелец 11. DeTroyd System заморожено: владелец 21.
-- «Сейчас» — настоящее; переходы для статистики пишем прямо в таблицу с нужным временем. Берёт _results и refused из test_presentations.sql.
create or replace function public.t51(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t51(text, boolean, text) to authenticated, anon;
truncate public._results; reset role;
create or replace function public.t51_u(x text) returns uuid language sql immutable as $$ select ('00000000-0000-0000-0000-00000051d0' || x)::uuid $$;
create or replace function public.t51_p(x text) returns uuid language sql immutable as $$ select ('d1510000-0000-0000-0000-0000000000' || x)::uuid $$;
create or replace function public.t51_as(x text) returns void language sql as $$ select set_config('request.jwt.claim.sub', case when x = '' then '' else public.t51_u(x)::text end, false) $$;
create or replace function public.t51_err(q text) returns text language plpgsql as $$ begin execute q; return 'ok'; exception when others then return sqlerrm; end $$;
create or replace function public.t51_l(p_name text) returns uuid language sql security definer as $$ select id from public.links where name = p_name and agency_id::text like 'a151%' order by created_at desc limit 1 $$;
create or replace function public.t51_code(p_link text, p_place text default '') returns text language sql security definer as $$ select m.code from public.link_places m where m.link_id = public.t51_l(p_link) and m.name = p_place order by m.n desc limit 1 $$;
create or replace function public.t51_pid(p_link text, p_place text) returns uuid language sql security definer as $$ select m.id from public.link_places m where m.link_id = public.t51_l(p_link) and m.name = p_place $$;
create or replace function public.t51_k(p_link text) returns bigint language sql security definer as $$ select count(*) from public.link_clicks c join public.link_places m on m.n = c.place where m.link_id = public.t51_l(p_link) $$;
create or replace function public.t51_names(p jsonb) returns text language sql as $$ select coalesce(string_agg(x->>'name', ',' order by x->>'name'), '') from jsonb_array_elements(public.link_list(p)) x $$;
create or replace function public.t51_hit(ip text, more jsonb default '{}') returns jsonb language sql as $$ select jsonb_build_object('ip', ip, 'ua', 'iPhone', 'src', 'direct', 'dev', 'iphone', 'os', 'ios', 'cc', 'uz', 'city', 'Tashkent') || more $$;
/* переходы: место, день назад (0 — сегодня), час по Ташкенту, сколько разных людей */
create or replace function public.t51_put(p_link text, p_place text, p_day date, p_hour int, k int, p_src text default 'direct', p_dev text default 'iphone', p_city text default 'Tashkent') returns void language sql security definer as $$
  insert into public.link_clicks (place, at, v, src, dev, cc, city) select m.n, (p_day + make_interval(hours => p_hour, mins => 5 + i % 50))::timestamp at time zone 'Asia/Tashkent', hashtextextended(p_day || p_place || p_hour || '-' || i, 7), p_src, p_dev, 'UZ', p_city
    from public.link_places m, generate_series(1, k) i where m.link_id = public.t51_l(p_link) and m.name = p_place $$;
create or replace function public.t51_day(n int default 0) returns date language sql as $$ select (now() at time zone 'Asia/Tashkent')::date - n $$;
create or replace function public.t51_q(extra jsonb default '{}') returns jsonb language sql as $$ select link_stats(jsonb_build_object('project', t51_p('01'), 'from', t51_day(28), 'to', t51_day(1)) || extra) $$;

insert into agencies (id, name) values ('a1510000-0000-0000-0000-0000000000d1', 'DeTroyd Smart'), ('a1510000-0000-0000-0000-0000000000d2', 'DTR SYSTEM'), ('a1510000-0000-0000-0000-0000000000d3', 'DeTroyd System');
insert into profiles (id, agency_id, role, permissions, full_name, archived_at) select t51_u(k), ('a1510000-0000-0000-0000-0000000000d' || a)::uuid, r, p::jsonb, n, z::timestamptz from (values
  ('01', 1, 'agency_owner', '{}', 'Нур-Ислам', null), ('02', 1, 'member', '{"monitoring":{"view":true,"edit":true},"projects":{"view":true,"edit":true,"scope":"own"}}', 'Мираншах', null),
  ('03', 1, 'member', '{"monitoring":{"view":true},"projects":{"view":true}}', 'Смотрит', null), ('04', 1, 'member', '{"projects":{"view":true,"edit":true}}', 'Без права', null),
  ('05', 1, 'member', '{"monitoring":{"view":true,"edit":true}}', 'Уволен', '2026-01-01'), ('06', 1, 'client', '{"monitoring":{"view":true,"edit":true}}', 'Клиент', null),
  ('07', 1, 'member', '{}', 'Ведёт', null), ('11', 2, 'agency_owner', '{}', 'Нур-Ислам', null), ('21', 3, 'agency_owner', '{}', 'Нур-Ислам', null)) v(k, a, r, p, n, z);
insert into projects (id, agency_id, client_id, name, status, lead_id, cl_hidden) values (t51_p('01'), 'a1510000-0000-0000-0000-0000000000d1', t51_u('06'), 'Пион', 'active', t51_u('01'), '[]'),
  (t51_p('02'), 'a1510000-0000-0000-0000-0000000000d1', null, 'Мотор Плюс', 'active', t51_u('07'), '[]'), (t51_p('03'), 'a1510000-0000-0000-0000-0000000000d1', null, 'Без ссылок', 'active', t51_u('07'), '[]'),
  (t51_p('11'), 'a1510000-0000-0000-0000-0000000000d2', null, 'Чужой', 'active', null, '[]'), (t51_p('21'), 'a1510000-0000-0000-0000-0000000000d3', null, 'Мороз', 'active', null, '[]');
insert into project_members (project_id, member_id) values (t51_p('01'), t51_u('02'));
update agencies set status = 'suspended' where id = 'a1510000-0000-0000-0000-0000000000d3';

-- ─── адреса ───
select t51('хорошие адреса берём', not exists (select 1 from unnest(array['https://pion.uz/menu', 'http://site.uz:8080/x?a=1#z', 't.me/pion_flowers', 'https://пример.рф/меню', 'https://xn--e1afmkfd.xn--p1ai', 'tel:+998901234567', 'mailto:a@b.uz', 'tg://resolve?domain=x', 'https://wa.me/998901234567',
  'https://detroyd.com/blog', 'https://a.uz/?u=http://10.0.0.1', '  https://a.uz  ']) u where link_url_check(u) is not null));
select t51('плохие — с причиной', (select string_agg(coalesce(link_url_check(u), 'ВЗЯЛИ'), ' ' order by o) from unnest(array['javascript:alert(1)', 'data:text/html,x', 'file:///etc', 'https://paypal.com@evil.uz', 'http://127.0.0.1/', 'http://2130706433/', 'http://0x7f.1/', 'http://[::1]/', 'https://localhost',
  'https://xn--pple-43d.com', 'https://аpple.com', 'https://bit.ly/x', 'https://detroyd.com/r/x', 'https://WWW.detroyd.com//r/x', 'https://a.uz/setup.EXE', 'https://a.uz/a b', E'https://a.uz/\nx', '', 'https://a..uz', 'vbscript:x', 'intent://x', 'https://10.0.0.1.'
  ]) with ordinality z(u, o)) = 'scheme scheme scheme user ip ip ip ip host puny puny short self self file chars chars empty host scheme scheme ip',
  (select string_agg(coalesce(link_url_check(u), 'ВЗЯЛИ'), ' ' order by o) from unnest(array['javascript:alert(1)', 'data:text/html,x', 'file:///etc', 'https://paypal.com@evil.uz', 'http://127.0.0.1/', 'http://2130706433/', 'http://0x7f.1/', 'http://[::1]/', 'https://localhost',
  'https://xn--pple-43d.com', 'https://аpple.com', 'https://bit.ly/x', 'https://detroyd.com/r/x', 'https://WWW.detroyd.com//r/x', 'https://a.uz/setup.EXE', 'https://a.uz/a b', E'https://a.uz/\nx', '', 'https://a..uz', 'vbscript:x', 'intent://x', 'https://10.0.0.1.']) with ordinality z(u, o)));

-- ─── создать и поправить ───
set role authenticated; select t51_as('02');
select t51('сотрудник с правом создаёт ссылку в своём проекте с двумя местами сразу', jsonb_array_length(link_save(jsonb_build_object('project', t51_p('01'), 'name', '  Меню   доставки ', 'url', 'pion.uz/menu', 'places', '[{"kind":"qr","name":"Визитка","design":{"dot":"rd"}},{"kind":"link","name":"Шапка Instagram"}]'::jsonb))->'places') = 2);
select t51('название причёсано, адрес с https, код латиницей из проекта и названия', (select (x->>'name') = 'Меню доставки' and x->>'url' = 'https://pion.uz/menu' and x->>'code' = 'pion-menyu-dostavki' from jsonb_array_elements(link_list(jsonb_build_object('project', t51_p('01')))) x), link_list('{}')::text);
select t51('код места — адрес ссылки с хвостом', t51_code('Меню доставки', 'Визитка') ~ '^pion-menyu-dostavki\.[2-9a-z]{3}$', t51_code('Меню доставки', 'Визитка'));
select t51('такое же название — код с номером', link_code_suggest('Меню доставки', t51_p('01')) = 'pion-menyu-dostavki-2', link_code_suggest('Меню доставки', t51_p('01')));
select t51('свой код: занят, служебный, с пробелом, с точкой', t51_err($q$select link_save('{"name":"A","url":"a.uz","code":"pion-menyu-dostavki"}')$q$) = 'link:code:busy' and t51_err($q$select link_save('{"name":"A","url":"a.uz","code":"LOGIN"}')$q$) = 'link:code:busy'
  and t51_err($q$select link_save('{"name":"A","url":"a.uz","code":"a b"}')$q$) = 'link:code:bad' and t51_err($q$select link_save('{"name":"A","url":"a.uz","code":"a.b"}')$q$) = 'link:code:bad' and link_code_check('svoy-kod') = 'ok' and link_code_check('Pion-Menyu-Dostavki') = 'busy');
select t51('плохой адрес и пустое название — отказ словами, половины не остаётся', t51_err($q$select link_save('{"name":"Половина","url":"https://bit.ly/x"}')$q$) = 'link:url:short' and t51_err($q$select link_save('{"name":" ","url":"a.uz"}')$q$) = 'link:name'
  and t51_err($q$select link_save('{"name":"Половина","url":"a.uz","places":[{"name":"Хорошее"},{"name":"Плохое","url":"javascript:alert(1)"}]}')$q$) = 'link:url:scheme' and t51_l('Половина') is null);
select t51('в чужой проект агентства, в проект другого агентства — нельзя', t51_err(format($q$select link_save('{"project":"%s","name":"A","url":"a.uz"}')$q$, t51_p('02'))) = 'link:denied' and t51_err(format($q$select link_save('{"project":"%s","name":"A","url":"a.uz"}')$q$, t51_p('11'))) = 'link:denied');
select link_save('{"name":"Сайт агентства","url":"https://detroyd.com","code":"dtr-site"}');
select t51('ссылка агентства — без проекта, в списке проектов её нет', t51_names('{"agency":true}') = 'Сайт агентства' and t51_names('{}') = 'Меню доставки');
select t51('картинка в дизайне — только своя', t51_err($q$select link_save('{"name":"Л","url":"a.uz","places":[{"name":"К","design":{"logo":"https://evil.uz/x.png"}}]}')$q$) = 'link:design');
select link_save(jsonb_build_object('id', t51_l('Меню доставки'), 'url', 'https://pion.uz/new', 'code', 'drugoy', 'places', jsonb_build_array(jsonb_build_object('id', t51_pid('Меню доставки', 'Визитка'), 'url', 'https://pion.uz/card'))));
select t51('правка меняет только присланное, код остаётся прежним', (select x->>'url' = 'https://pion.uz/new' and x->>'code' = 'pion-menyu-dostavki' and x->>'name' = 'Меню доставки' and jsonb_path_exists(x, '$.places[*] ? (@.name == "Визитка" && @.url == "https://pion.uz/card" && @.design.dot == "rd")') from jsonb_array_elements(link_list('{}')) x));

-- ─── кто что видит ───
select t51_as('01'); select link_save(jsonb_build_object('project', t51_p('02'), 'name', 'Запись на сервис', 'url', 'motor.uz', 'places', '[{"name":"Чек"}]'::jsonb));
select t51('владелец видит все проекты', t51_names('{}') = 'Запись на сервис,Меню доставки', t51_names('{}'));
select t51_as('02'); select t51('сотрудник — только свой проект, даже если назвать чужую ссылку', t51_names('{}') = 'Меню доставки' and t51_names(jsonb_build_object('links', jsonb_build_array(t51_l('Запись на сервис')))) = '' and t51_names(jsonb_build_object('project', t51_p('02'))) = ''
  and link_stats(jsonb_build_object('places', jsonb_build_array(t51_pid('Запись на сервис', 'Чек'))))->>'clicks' = '0' and t51_err(format($q$select link_act('link', array['%s']::uuid[], 'delete')$q$, t51_l('Запись на сервис'))) = 'link:gone' and t51_err(format($q$select link_save('{"id":"%s","url":"evil.uz"}')$q$, t51_l('Запись на сервис'))) = 'link:gone');
select t51_as('03'); select t51('право только смотреть: видит всё, менять не может ничего', t51_names('{}') = 'Запись на сервис,Меню доставки' and (link_list('{}')->0->>'can') = 'false' and t51_err(format($q$select link_act('link', array['%s']::uuid[], 'pause')$q$, t51_l('Меню доставки'))) = 'link:denied'
  and t51_err(format($q$select link_save('{"id":"%s","url":"evil.uz"}')$q$, t51_l('Меню доставки'))) = 'link:denied' and t51_err($q$select link_save('{"name":"A","url":"a.uz"}')$q$) = 'link:denied' and t51_err($q$select link_group_save('{"name":"Г"}')$q$) = 'link:denied' and t51_err($q$select link_design_save(null, 'Д', '{}')$q$) = 'link:denied' and link_code_check('x1') is null);
select t51_as(k) , t51(n, t51_names('{}') = '' and t51_names('{"agency":true}') = '' and link_projects('{}')->'projects' = '[]' and link_stats('{}')->>'clicks' = '0' and t51_err($q$select link_save('{"name":"A","url":"a.uz"}')$q$) = 'link:denied') from (values ('04', 'без права раздел пуст')) v(k, n);
select t51_as('05'); select t51('уволенный — тоже', t51_names('{}') = '' and t51_err($q$select link_save('{"name":"A","url":"a.uz"}')$q$) = 'link:denied');
select t51_as('11'); select t51('другое агентство чужого не видит и не трогает', t51_names('{}') = '' and t51_names(jsonb_build_object('links', jsonb_build_array(t51_l('Меню доставки')))) = '' and t51_err(format($q$select link_act('place', array['%s']::uuid[], 'pause')$q$, t51_pid('Меню доставки', 'Визитка'))) = 'link:gone'
  and t51_err(format($q$select link_compare('{"ids":["%s"]}')->'items'$q$, t51_l('Меню доставки'))) = 'ok' and link_compare(jsonb_build_object('ids', jsonb_build_array(t51_l('Меню доставки'))))->'items' = '[]');
select t51_as('06'); select t51('клиент: модуль по умолчанию выключен', t51_names('{}') = '' and t51_names(jsonb_build_object('project', t51_p('01'))) = '' and t51_err(format($q$select link_client_show('%s', true)$q$, t51_p('01'))) = 'ok' and t51_names('{}') = '');
select t51_as('02'); select t51('сотрудник проекта включает модуль клиенту', link_client_show(t51_p('01'), true)); select t51('чужому проекту — нет', link_client_show(t51_p('11'), true) is null);
select t51_as('06'); select t51('клиент видит свой проект; ссылок агентства, дизайна и правки — нет', t51_names('{}') = 'Меню доставки' and t51_names('{"agency":true}') = '' and (link_list('{}')->0->>'can') = 'false' and not jsonb_path_exists(link_list('{}'), '$[*].places[*].design.dot')
  and link_projects('{}')->'projects' = '[]' and t51_err(format($q$select link_act('link', array['%s']::uuid[], 'pause')$q$, t51_l('Меню доставки'))) = 'link:denied' and t51_err(format($q$select link_save('{"id":"%s","url":"evil.uz"}')$q$, t51_l('Меню доставки'))) = 'link:denied');
select t51_as('02'); select link_client_show(t51_p('01'), false); select t51_as('06'); select t51('выключили — снова пусто', t51_names('{}') = '');
select t51('напрямую таблицы и внутренние функции кабинету закрыты', refused('select 1 from public.links') and refused('select 1 from public.link_clicks') and refused('select 1 from public._link_salts') and refused('delete from public.link_places') and refused($q$select public._link_scope('{}')$q$)
  and refused('select public._links_visible()') and refused($q$select public._link_place_put(gen_random_uuid(), '{}')$q$));
select t51_as('21'); select t51('замороженный кабинет ничего не создаёт', t51_err(format($q$select link_save('{"project":"%s","name":"Мороз","url":"a.uz"}')$q$, t51_p('21'))) = 'agency_frozen');
set role anon; select t51_as(''); select t51('без входа доступен только переход', refused($q$select public.link_stats('{}')$q$) and refused($q$select public.link_list('{}')$q$) and refused($q$select public.link_save('{}')$q$) and link_to('нет-такой')->>'s' = 'none');

-- ─── переход и счёт ───
select t51('ведёт: главный код — на адрес ссылки, место — на свой, регистр не важен', link_to('pion-menyu-dostavki')->>'u' = 'https://pion.uz/new' and link_to(upper(t51_code('Меню доставки', 'Визитка')))->>'u' = 'https://pion.uz/card' and link_to(t51_code('Меню доставки', 'Шапка Instagram'))->>'u' = 'https://pion.uz/new');
select t51('робот и вызов без сведений не считаются', not link_hit('pion-menyu-dostavki', null) and not link_hit('pion-menyu-dostavki', '{}') and not link_hit('net-takoy', t51_hit('1.1.1.1')) and t51_k('Меню доставки') = 0);
select link_hit('pion-menyu-dostavki', t51_hit('1.1.1.1')); select link_hit('pion-menyu-dostavki', t51_hit('1.1.1.1'));
select t51('один человек дважды за час — один переход', t51_k('Меню доставки') = 1, t51_k('Меню доставки')::text);
select link_hit('pion-menyu-dostavki', t51_hit('2.2.2.2')); select link_hit(t51_code('Меню доставки', 'Визитка'), t51_hit('1.1.1.1'));
select t51('другой человек и другое место — считаются', t51_k('Меню доставки') = 3);
reset role; select t51_as(''); update link_clicks set at = at - interval '61 minutes' where place in (select n from link_places where link_id = t51_l('Меню доставки')); set role anon;
select link_hit('pion-menyu-dostavki', t51_hit('1.1.1.1')); select t51('через час тот же человек — новый переход', t51_k('Меню доставки') = 4);
select link_hit('pion-menyu-dostavki', '{"ip":"3.3.3.3","src":"<script>","dev":"АЙФОН","cc":"uzb","city":"  ","ref":"T.ME"}'); reset role;
select t51('мусор в сведениях не попадает в базу, IP не хранится', (select src = 'direct' and dev = 'other' and cc is null and city is null and ref = 't.me' from link_clicks where ref is not null) and not exists (select 1 from link_clicks c where c::text like '%3.3.3.3%') and (select count(*) = 1 from _link_salts));
insert into _link_salts values (t51_day(5), 'старая'); delete from _link_salts where day = t51_day(); set role anon; select link_hit('pion-menyu-dostavki', t51_hit('4.4.4.4')); reset role;
select t51('соль прежних дней стирается', (select count(*) = 1 and min(day) = t51_day() from _link_salts));
set role authenticated; select t51_as('02'); select link_act('place', array[t51_pid('Меню доставки', 'Визитка')], 'pause'); select link_save(jsonb_build_object('id', t51_l('Меню доставки'), 'labels', true)); set role anon; select t51_as('');
select t51('место на паузе — страница паузы с именем проекта, сама ссылка работает', link_to(t51_code('Меню доставки', 'Визитка'))->>'s' = 'pause' and not link_hit(t51_code('Меню доставки', 'Визитка'), t51_hit('5.5.5.5')) and link_to(t51_code('Меню доставки', 'Визитка'))->>'name' = 'Пион' and link_to('pion-menyu-dostavki')->>'s' = 'ok');
select t51('метки: место, вид, ссылка', link_to(t51_code('Меню доставки', 'Шапка Instagram'))->'l' = '{"s":"shapka-instagram","m":"link","c":"pion-menyu-dostavki"}' and link_to('pion-menyu-dostavki')->'l'->>'s' = 'link', link_to(t51_code('Меню доставки', 'Шапка Instagram'))::text);
set role authenticated; select t51_as('02'); select link_act('place', array[t51_pid('Меню доставки', 'Визитка')], 'resume'); select link_save(jsonb_build_object('id', t51_l('Меню доставки'), 'labels', false, 'expires_at', now() - interval '1 minute', 'after_url', 'pion.uz/all')); set role anon; select t51_as('');
select t51('срок вышел — все места ведут на второй адрес', link_to('pion-menyu-dostavki')->>'u' = 'https://pion.uz/all' and link_to(t51_code('Меню доставки', 'Визитка'))->>'u' = 'https://pion.uz/all');
set role authenticated; select t51_as('02'); select link_save(jsonb_build_object('id', t51_l('Меню доставки'), 'after_url', '')); set role anon; select t51_as(''); select t51('второго адреса нет — «срок закончился»', link_to('pion-menyu-dostavki')->>'s' = 'end');
set role authenticated; select t51_as('02'); select link_save(jsonb_build_object('id', t51_l('Меню доставки'), 'expires_at', null)); set role anon; select t51_as(''); select t51('срок сняли — снова работает', link_to('pion-menyu-dostavki')->>'s' = 'ok');
reset role; select vault.create_secret(repeat('k', 40), 'fn:links'); set role anon; select t51('есть секрет — без него ведём, но не считаем', link_to('dtr-site')->>'s' = 'ok' and not link_hit('dtr-site', t51_hit('6.6.6.6')) and t51_k('Сайт агентства') = 0); select link_hit('dtr-site', t51_hit('6.6.6.6'), repeat('k', 40)); select t51('с секретом — считаем', t51_k('Сайт агентства') = 1);
reset role; delete from vault.secrets where name = 'fn:links'; update link_places set muted_until = now() + interval '5 minutes' where code = 'dtr-site'; set role anon; select link_hit('dtr-site', t51_hit('7.7.7.7')); select t51('место замолчало из-за накрутки — ведёт, но не считает', t51_k('Сайт агентства') = 1 and link_to('dtr-site')->>'s' = 'ok');
reset role; update link_places set muted_until = null; alter table link_clicks rename to link_clicks_x; set role anon; select t51('счёт сломан — переход работает', t51_err($q$select link_hit('dtr-site', t51_hit('8.8.8.8'))$q$) <> 'ok' and link_to('dtr-site')->>'u' = 'https://detroyd.com'); reset role; alter table link_clicks_x rename to link_clicks; update link_places set muted_until = null;

-- ─── живой сигнал ───
reset role; select t51_as(''); delete from link_pulse where true; delete from link_clicks where true; set role anon;
select link_hit('pion-menyu-dostavki', t51_hit('10.0.0.1')); select link_hit('dtr-site', t51_hit('10.0.0.1')); reset role;
select t51('первый переход звонит: строка у проекта и отдельная у ссылок агентства', (select count(*) = 2 and count(project_id) = 1 and bool_and(n = 1) from link_pulse where agency_id::text like 'a151%'));
set role anon; select link_hit('pion-menyu-dostavki', t51_hit('10.0.0.2')), link_hit('pion-menyu-dostavki', t51_hit('10.0.0.3')); reset role;
select t51('поток переходов — не чаще раза в две секунды, но посчитаны все', (select n = 1 from link_pulse where project_id = t51_p('01')) and t51_k('Меню доставки') = 3);
update link_pulse set at = at - interval '3 seconds'; set role anon; select link_hit('pion-menyu-dostavki', t51_hit('10.0.0.4')); select link_hit('pion-menyu-dostavki', t51_hit('10.0.0.4')); select link_hit('pion-menyu-dostavki', t51_hit('10.0.0.5')); reset role;
select t51('через две секунды — снова; повтор того же человека не звонит', (select n = 2 from link_pulse where project_id = t51_p('01')) and t51_k('Меню доставки') = 5);
/* договор с кабинетом: перечитать по сигналу и ещё раз через 2,5 с. Переход, для которого не позвонили, случился раньше, чем через 2 с после сигнала */
select t51('последний переход потока не теряется: он не позже двух секунд после сигнала', (select max(c.at) - (select at from link_pulse where project_id = t51_p('01')) < interval '2 seconds' from link_clicks c));
create or replace function public.t51_bell() returns text language sql as $$ select coalesce(string_agg(case when project_id is null then 'агентство' else (select 'проект') end, ',' order by project_id nulls first), '') from public.link_pulse $$;
set role authenticated; select t51_as('01'); select t51('сигнал видит владелец', t51_bell() = 'агентство,проект', t51_bell()); select t51_as('02'); select t51('и сотрудник проекта', t51_bell() = 'агентство,проект', t51_bell());
reset role; delete from project_members where member_id = t51_u('02'); set role authenticated; select t51('сотрудника из проекта убрали — сигнала проекта нет', t51_bell() = 'агентство', t51_bell()); reset role; insert into project_members (project_id, member_id) values (t51_p('01'), t51_u('02')); set role authenticated;
select t51_as('04'); select t51('без права, уволенный и чужое агентство — ничего', t51_bell() = ''); select t51_as('05'); select t51('уволенный', t51_bell() = ''); select t51_as('11'); select t51('чужое агентство', t51_bell() = '');
select t51_as('06'); select t51('клиент: модуль выключен — сигнала нет', t51_bell() = ''); select t51_as('01'); select link_client_show(t51_p('01'), true); select t51_as('06'); select t51('включён — только свой проект', t51_bell() = 'проект', t51_bell()); select t51_as('01'); select link_client_show(t51_p('01'), false);
select t51('сигнал никто не подделает', refused('update public.link_pulse set n = 9') and refused('insert into public.link_pulse (agency_id) values (gen_random_uuid())') and refused('delete from public.link_pulse')); reset role; select t51_as('');

-- ─── статистика ───
delete from link_clicks where place in (select n from link_places where link_id in (select id from links where agency_id::text like 'a151%')); update links set created_at = now() - interval '200 days' where agency_id::text like 'a151%'; update link_places set created_at = now() - interval '200 days';
/* Меню: по 2 перехода в 10:00 каждый день из 28; каждую субботу ещё 20 с визитки в 13:00; каждую пятницу 24 по ссылке в 19:00 и 18 в 20:00 из Instagram; прошлый период — 100 */
select t51_put('Меню доставки', '', t51_day(1 + i), 10, 2, 'direct', 'android', 'Samarkand') from generate_series(0, 27) i;
select t51_put('Меню доставки', 'Визитка', t51_day(1 + i), 13, 20) from generate_series(0, 27) i where extract(isodow from t51_day(1 + i)) = 6;
select t51_put('Меню доставки', 'Шапка Instagram', t51_day(1 + i), 19, 24), t51_put('Меню доставки', '', t51_day(1 + i), 20, 18, 'instagram') from generate_series(0, 27) i where extract(isodow from t51_day(1 + i)) = 5;
select t51_put('Меню доставки', '', t51_day(40), 9, 100); select t51_put('Запись на сервис', 'Чек', t51_day(2), 9, 30, 'direct', 'desktop');
create temp table t51_j as select null::jsonb j; grant all on t51_j to authenticated; set role authenticated; select t51_as('02');
update t51_j set j = t51_q();
select t51('итоги: 304 перехода, 80 с QR, прошлых 100, рост 204%', j->>'clicks' = '304' and j->>'qr' = '80' and j->>'prev' = '100' and j->>'growth' = '204' and j->>'days' = '28' and jsonb_array_length(j->'series') = 28, (j - 'matrix' - 'series')::text) from t51_j;
select t51('люди — разные отпечатки', (j->>'people')::int = (select count(distinct v) from (select hashtextextended(t51_day(1 + i) || p || h || '-' || k, 7) v from generate_series(0, 27) i, lateral (values ('', 10, 2), ('Визитка', 13, 20), ('Шапка Instagram', 19, 24), ('', 20, 18)) z(p, h, n), generate_series(1, z.n) k
    where h = 10 or extract(isodow from t51_day(1 + i)) = case when h = 13 then 6 else 5 end) q), j->>'people') from t51_j;
select t51('дни сходятся с итогом, суббота — QR', (select sum((x->>'l')::int + (x->>'q')::int) from jsonb_array_elements(j->'series') x) = 304 and (select bool_and((x->>'q')::int = case when extract(isodow from (x->>'d')::date) = 6 then 20 else 0 end) from jsonb_array_elements(j->'series') x)) from t51_j;
select t51('откуда: названное место, Instagram, прямые, QR одной строкой', j->'sources' = '[{"k":"p:Шапка Instagram","n":96},{"k":"qr","n":80},{"k":"instagram","n":72},{"k":"direct","n":56}]', (j->'sources')::text) from t51_j;
select t51('устройства и города', j->'devices' = '[{"k":"iphone","n":248},{"k":"android","n":56}]' and j->'cities' = '[{"k":"Tashkent","n":248,"cc":"UZ"},{"k":"Samarkand","n":56,"cc":"UZ"}]', (j->'cities')::text) from t51_j;
select t51('карта 7×24: пятница 19 и 20 ч — ссылки, суббота 13 ч — QR, сумма сходится', j#>>'{matrix,link,4,19}' = '96' and j#>>'{matrix,link,4,20}' = '72' and j#>>'{matrix,qr,5,13}' = '80' and j#>>'{matrix,link,5,13}' = '0' and j#>>'{matrix,link,0,10}' = '8' and jsonb_array_length(j#>'{matrix,qr}') = 7
  and (select bool_and(jsonb_array_length(x) = 24) from jsonb_array_elements(j#>'{matrix,link}') x) and j->'weekdays' = '[8,8,8,8,176,88,8]' and (select sum(x::int) from jsonb_array_elements_text(j->'hours') x) = 304 and j#>>'{hours,10}' = '56', (j->'weekdays')::text) from t51_j;
select t51('выводы: лучшее время — пятница 19–21, по 42 в среднем', j->'insights'->>'enough' = 'true' and j#>'{insights,window}' = '{"weekday":5,"hour":19,"n":168,"avg":42.0}' and j#>>'{insights,weekday,weekday}' = '5' and j#>'{insights,weekday_days}' = '[4,4,4,4,4,4,4]' and j#>>'{insights,evening}' = '55'
  and j#>>'{insights,peak,link,hour}' = '19' and j#>>'{insights,peak,qr,n}' = '80' and j#>'{insights,quiet}' = '{"from":21,"to":10}', (j->'insights')::text) from t51_j;
select t51('отбор по источнику: цифры меняются, списки отбора — полные', (x->>'clicks') = '96' and jsonb_array_length(x->'options'->'sources') = 4 and jsonb_array_length(x->'sources') = 1 and x->>'prev' = '0' and x->>'growth' is null and x->'insights'->>'why' = 'clicks', (x->'insights')::text) from (select t51_q('{"source":"p:Шапка Instagram"}') x) z;
select t51('отбор по устройству и городу вместе', t51_q('{"device":"android","city":"Samarkand"}')->>'clicks' = '56' and t51_q('{"device":"android","city":"Tashkent"}')->>'clicks' = '0');
select t51('сумма по выбранным: одно место', link_stats(jsonb_build_object('places', jsonb_build_array(t51_pid('Меню доставки', 'Визитка')), 'from', t51_day(28), 'to', t51_day(1)))->>'clicks' = '80');
select t51('мало дней — не выводы, а «мало данных»', x#>>'{insights,enough}' = 'false' and x#>>'{insights,why}' in ('days', 'clicks') and x#>'{insights,window}' is null) from (select link_stats(jsonb_build_object('project', t51_p('01'), 'from', t51_day(7), 'to', t51_day(1))) x) z;
select t51('пустой период: нули, а не пропуски', x->>'clicks' = '0' and x->>'people' = '0' and x->'sources' = '[]' and x#>>'{series,0,l}' = '0' and x#>>'{matrix,qr,6,23}' = '0' and x#>>'{insights,why}' = 'clicks') from (select link_stats(jsonb_build_object('project', t51_p('01'), 'from', t51_day(90), 'to', t51_day(80))) x) z;
/* ночью итоги сложили — цифры не изменились ни в одном ответе */
create or replace function pg_temp.t51_all() returns jsonb language sql as $$ select jsonb_build_object('stats', t51_q(), 'qr', t51_q('{"source":"qr"}'), 'place', t51_q('{"source":"p:Шапка Instagram"}'), 'insta', t51_q('{"source":"instagram"}'), 'dev', t51_q('{"device":"android"}'),
  'month', link_stats('{}'), 'one', link_stats(jsonb_build_object('places', jsonb_build_array(t51_pid('Меню доставки', 'Визитка')))), 'link', link_stats(jsonb_build_object('links', jsonb_build_array(t51_l('Меню доставки')))), 'two', link_stats(jsonb_build_object('links', jsonb_build_array(t51_l('Меню доставки'), t51_l('Запись на сервис')))),
  'week', link_list(jsonb_build_object('from', t51_day(6))), 'day', link_list(jsonb_build_object('from', t51_day(), 'to', t51_day())), 'list', link_list('{}'), 'projects', link_projects('{}'), 'old', link_projects(jsonb_build_object('from', t51_day(29), 'to', t51_day(5))),
  'cmp', link_compare(jsonb_build_object('kind', 'link', 'ids', jsonb_build_array(t51_l('Меню доставки'), t51_l('Запись на сервис')))), 'cmpp', link_compare(jsonb_build_object('kind', 'project', 'ids', jsonb_build_array(t51_p('02'), t51_p('01'))))) $$;
reset role; select t51_as('01'); select t51_put('Меню доставки', 'Визитка', t51_day(), 0, 7); update t51_j set j = pg_temp.t51_all(); select t51_as('');
select t51('ночной подсчёт прошёл', link_roll() > 20); select t51('сложены все дни до вчера',  (select upto = t51_day(1) from _link_roll) and (select sum(k) = 304 + 100 + 30 from link_days)); select t51('второй раз складывать нечего', link_roll() = 0);
select t51_as('01'); select t51('готовые итоги и сырые переходы дают одни и те же ответы: ' || k, pg_temp.t51_all()->k = j->k, left((pg_temp.t51_all()->k)::text, 300)) from t51_j, jsonb_object_keys(j) k;
select t51('сегодняшние переходы видны сразу, без ночи', link_stats(jsonb_build_object('project', t51_p('01'), 'from', t51_day()))->>'clicks' = '7'); select t51_put('Меню доставки', 'Визитка', t51_day(), 0, 0);
delete from link_clicks where at >= t51_day()::timestamp at time zone 'Asia/Tashkent';
/* честность: в периоде из 15 дней один день недели встречается трижды. По сумме он впереди, по среднему — нет */
select t51('день, которого в периоде больше, от этого не «лучший»', x->'weekday'->>'weekday' = '2' and x->'window'->>'weekday' = '2' and x->'window'->>'n' = '80' and x->'weekday_days' = '[3,2,2,2,2,2,2]', x::text)
  from (select _link_insights((select array_agg(case i when 12 then 90 when 24 + 12 then 80 else 0 end::bigint order by i) from generate_series(0, 167) i), array_fill(0::bigint, array[168]), '2026-12-07', '2026-12-21') x) z;
create or replace function public.t51_f(k int, d int) returns jsonb language sql as $$ select public._link_insights((select array_agg(case i when 34 then k else 0 end::bigint order by i) from generate_series(0, 167) i), array_fill(0::bigint, array[168]), '2026-12-07', '2026-12-06'::date + d) $$;
select t51('пороги: 100 переходов и 14 дней — уже выводы, 99 и 13 — ещё нет; пик QR без QR не выдумываем', t51_f(100, 14)->>'enough' = 'true' and t51_f(99, 14)->>'why' = 'clicks' and t51_f(100, 13)->>'why' = 'days' and t51_f(100, 14)->'peak'->'qr' = 'null' and t51_f(100, 14)->'peak'->'link'->>'n' = '100'
  and t51_f(99, 14)->'need' = '{"clicks":100,"days":14}' and t51_f(99, 14)->'window' is null, t51_f(100, 14)::text);
update links set created_at = now() - interval '4 days' where name = 'Меню доставки' and agency_id::text like 'a151%'; select t51_as('01');
select t51('ссылке меньше двух недель — рано судить, даже если период длинный', x#>>'{insights,why}' = 'days' and x#>>'{insights,days}' = '5' and x#>>'{insights,window}' is null, x->>'insights') from (select link_stats(jsonb_build_object('project', t51_p('01'))) x) z;
update links set created_at = now() - interval '200 days' where name = 'Меню доставки' and agency_id::text like 'a151%';

-- ─── список, сравнение, раздел агентства ───
set role authenticated; select t51_as('01'); update t51_j set j = link_list(jsonb_build_object('from', t51_day(28), 'to', t51_day(1)));
select t51('список: по убыванию, с местами, столбиками и ростом', j#>>'{0,name}' = 'Меню доставки' and j#>>'{0,clicks}' = '304' and j#>>'{0,qr}' = '80' and j#>>'{0,growth}' = '204' and jsonb_array_length(j#>'{0,spark}') = 8 and (select sum(x::int) from jsonb_array_elements_text(j#>'{0,spark}') x) = 304
  and j#>>'{0,places,0,name}' = 'Шапка Instagram' and j#>>'{0,places,0,clicks}' = '96' and j#>>'{0,places,1,clicks}' = '80' and j#>>'{0,places,1,growth}' is null and j#>>'{1,name}' = 'Запись на сервис' and j#>>'{1,clicks}' = '30', (j#>'{0,places}')::text) from t51_j;
select t51('людей в списке столько же, сколько в итогах', (j#>>'{0,people}') = t51_q()->>'people', (j#>>'{0,people}') || ' ' || (t51_q()->>'people')) from t51_j;
update t51_j set j = link_compare(jsonb_build_object('kind', 'link', 'ids', jsonb_build_array(t51_l('Запись на сервис'), t51_l('Меню доставки')), 'from', t51_day(28), 'to', t51_day(1)));
select t51('сравнение ссылок: порядок как просили, ряд по дням, лучшее место, выводы', j#>>'{items,0,name}' = 'Запись на сервис' and j#>>'{items,0,insights,why}' = 'clicks' and j#>>'{items,1,clicks}' = '304' and j#>>'{items,1,best,spot}' = 'p:Шапка Instagram' and j#>>'{items,1,insights,window,hour}' = '19' and j#>>'{items,1,sub}' = 'Пион'
  and jsonb_array_length(j#>'{items,1,series}') = 28 and (select sum(x::int) from jsonb_array_elements_text(j#>'{items,1,series}') x) = 304 and j#>>'{items,1,per_day}' = '10.9', (j#>'{items,0}')::text) from t51_j;
update t51_j set j = link_compare(jsonb_build_object('kind', 'place', 'ids', jsonb_build_array(t51_pid('Меню доставки', 'Визитка'), t51_pid('Запись на сервис', 'Чек')), 'from', t51_day(28), 'to', t51_day(1)));
select t51('сравнение QR: название места и ссылки', j#>>'{items,0,name}' = 'Визитка' and j#>>'{items,0,sub}' = 'Меню доставки' and j#>>'{items,0,qr}' = '80' and j#>>'{items,1,clicks}' = '30') from t51_j;
update t51_j set j = link_compare(jsonb_build_object('kind', 'project', 'ids', jsonb_build_array(t51_p('01'), t51_p('02')), 'from', t51_day(28), 'to', t51_day(1)));
select t51('сравнение проектов: лучшая ссылка', j#>>'{items,0,name}' = 'Пион' and j#>>'{items,0,best,link}' = 'Меню доставки' and j#>>'{items,1,clicks}' = '30') from t51_j;
select t51('больше пяти сразу не сравниваем', t51_err($q$select link_compare('{"ids":["1","2","3","4","5","6"]}')$q$) = 'link:compare' and t51_err($q$select link_compare('{"ids":[]}')$q$) = 'link:compare' and t51_err($q$select link_compare('{}')$q$) = 'link:compare');
select link_group_save(jsonb_build_object('name', 'Цветы', 'projects', jsonb_build_array(t51_p('01'), t51_p('11')))); select link_group_save(jsonb_build_object('name', 'Ведёт 07', 'lead', t51_u('07')));
update t51_j set j = link_projects(jsonb_build_object('from', t51_day(28), 'to', t51_day(1)));
select t51('раздел агентства: проекты по убыванию, без ссылок — с нулём, лучшие ссылки', (select string_agg((x->>'name') || ':' || (x->>'clicks') || ':' || (x->>'links') || ':' || (x->>'qrs'), ' ' order by o) from jsonb_array_elements(j->'projects') with ordinality z(x, o)) = 'Пион:304:1:1 Мотор Плюс:30:1:1 Без ссылок:0:0:0' and j#>>'{top,0,name}' = 'Меню доставки'
  and j#>>'{projects,0,people}' = t51_q()->>'people' and jsonb_array_length(j->'top') = 2, (j->'projects')::text) from t51_j;
select t51('группы: чужой проект в группу не попал, группа по руководителю считается сама', (select string_agg((x->>'name') || ':' || jsonb_array_length(x->'projects'), ' ' order by o) from jsonb_array_elements(j->'groups') with ordinality z(x, o)) = 'Цветы:1 Ведёт 07:2', (j->'groups')::text) from t51_j;
select t51('отбор по группе — и в проектах, и в итогах', (select string_agg(x->>'name', ',' order by x->>'name') from jsonb_array_elements(link_projects(jsonb_build_object('group', g))->'projects') x) = 'Без ссылок,Мотор Плюс' and link_stats(jsonb_build_object('group', g, 'from', t51_day(28), 'to', t51_day(1)))->>'clicks' = '30')
  from (select (link_groups_get()->1->>'id') g) z;
select link_group_save(jsonb_build_object('id', link_groups_get()#>>'{0,id}', 'name', 'Обе', 'projects', jsonb_build_array(t51_p('01'), t51_p('02'))));
select t51_as('02'); select t51('сотрудник видит в группе только свои проекты', link_groups_get()#>'{0,projects}' = jsonb_build_array(t51_p('01')) and link_groups_get()#>'{1,projects}' = '[]');
select link_group_save(jsonb_build_object('id', link_groups_get()#>>'{0,id}', 'name', 'Обе', 'projects', '[]'::jsonb)); select t51_as('01');
select t51('сохранил сотрудник — проект, которого он не видит, остался', link_groups_get()#>'{0,projects}' = jsonb_build_array(t51_p('02')), link_groups_get()::text); select link_group_del((link_groups_get()#>>'{0,id}')::uuid); select t51('группу удалили', jsonb_array_length(link_groups_get()) = 1);
select link_design_save(null, 'Мягкий', '{"dot":"rd"}'); select t51('шаблон дизайна сохранён', link_designs_get()#>>'{0,design,dot}' = 'rd'); create temp table t51_d as select (link_designs_get()#>>'{0,id}')::uuid id; select t51_as('11'); select link_design_del((select id from t51_d));
select t51('чужой шаблон не виден, не правится и не удаляется', link_designs_get() = '[]' and t51_err(format($q$select link_design_save('%s', 'Х', '{}')$q$, (select id from t51_d))) = 'link:gone'); select t51_as('01'); select t51('шаблон на месте', jsonb_array_length(link_designs_get()) = 1);

-- ─── удаление ───
select t51('главное место отдельно не удалить', t51_err(format($q$select link_act('place', array['%s']::uuid[], 'delete')$q$, t51_pid('Меню доставки', ''))) = 'link:gone');
create temp table t51_c as select t51_code('Меню доставки', 'Визитка') c;
select link_act('place', array[t51_pid('Меню доставки', 'Визитка')], 'delete');
select t51('место удалили: код не ведёт, из списка ушло, прошлые переходы в итогах остались', (select link_to(c)->>'s' = 'gone' from t51_c) and jsonb_array_length(link_list(jsonb_build_object('project', t51_p('01')))#>'{0,places}') = 1 and t51_q()->>'clicks' = '304');
select t51('пауза сразу нескольким', link_act('link', array[t51_l('Меню доставки'), t51_l('Запись на сервис')], 'pause') = 2); select t51('обе стоят', link_to('pion-menyu-dostavki')->>'s' = 'pause');
select link_act('link', array[t51_l('Меню доставки'), t51_l('Запись на сервис')], 'resume'); select t51('и снова работают', link_to('pion-menyu-dostavki')->>'s' = 'ok');
reset role; select t51('у проекта есть сложенные люди', exists (select 1 from link_people where key = 'p:' || t51_p('01'))); set role authenticated;
select link_act('link', array[t51_l('Меню доставки')], 'delete'); reset role; select t51('ссылку удалили — люди проекта пересчитаны', not exists (select 1 from link_people where key = 'p:' || t51_p('01'))); set role authenticated;
select t51('ссылку удалили: не ведёт, в цифрах её нет, код другому не достаётся', link_to('pion-menyu-dostavki')->>'s' = 'gone' and t51_q()->>'clicks' = '0' and link_code_check('pion-menyu-dostavki') = 'busy');
reset role; delete from projects where id = t51_p('01'); set role authenticated; select t51_as('11');
select t51('удалён проект целиком — напечатанные коды всё равно никому не отдаём, а человек видит «удалена»', link_to('pion-menyu-dostavki')->>'s' = 'gone' and link_code_check('pion-menyu-dostavki') = 'busy' and t51_err($q$select link_save('{"name":"A","url":"a.uz","code":"pion-menyu-dostavki"}')$q$) = 'link:code:busy');

-- прибираем за собой
reset role; select t51_as(''); drop table t51_j, t51_c, t51_d;
delete from project_members where project_id::text like 'd151%'; delete from projects where id::text like 'd151%'; delete from links where agency_id::text like 'a151%'; delete from link_groups where agency_id::text like 'a151%'; delete from link_designs where agency_id::text like 'a151%';
delete from profiles where id::text like '00000000-0000-0000-0000-00000051d0%'; delete from agencies where id::text like 'a151%'; delete from _link_gone where true; delete from _link_salts where true; delete from _link_roll where true; delete from link_people where true;
do $$ declare f regprocedure; begin for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 't51\_%' loop execute format('drop function %s cascade', f); end loop; end $$;

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
