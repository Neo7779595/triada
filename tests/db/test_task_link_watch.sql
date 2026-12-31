-- «Мониторинг»: сторож адресов (миграция 20261231140000). DeTroyd Smart: владелец Нур-Ислам (01), Мираншах (02) ведёт проект; клиент (06). DeTroyd System заморожено.
-- Время двигаем сами: last_at, first_at и next_at сдвигаем назад. Берёт _results из test_presentations.sql.
create or replace function public.t61(name text, ok boolean, got text default null) returns void language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t61(text, boolean, text) to authenticated, anon, service_role;
truncate public._results; reset role;
create or replace function public.t61_u(x text) returns uuid language sql immutable as $$ select ('00000000-0000-0000-0000-00000061d0' || x)::uuid $$;
create or replace function public.t61_p(x text) returns uuid language sql immutable as $$ select ('d1610000-0000-0000-0000-0000000000' || x)::uuid $$;
create or replace function public.t61_as(x text) returns void language sql as $$ select set_config('request.jwt.claim.sub', case when x = '' then '' else public.t61_u(x)::text end, false) $$;
create or replace function public.t61_err(q text) returns text language plpgsql as $$ begin execute q; return 'ok'; exception when others then return sqlerrm; end $$;
create or replace function public.t61_w(u text) returns public._link_watch language sql as $$ select w from public._link_watch w where w.url = u $$;
/* прошло столько-то времени */
create or replace function public.t61_later(h numeric) returns void language sql as $$ update public._link_watch set next_at = next_at - h * interval '1 hour', first_at = first_at - h * interval '1 hour', last_at = last_at - h * interval '1 hour', bad_at = bad_at - h * interval '1 hour', up_at = up_at - h * interval '1 hour', up_bad = up_bad - h * interval '1 hour', ok_at = ok_at - h * interval '1 hour' $$;
create or replace function public.t61_put(u text, s text, w text default null) returns integer language sql as $$ select public.link_watch_put(jsonb_build_array(jsonb_build_object('k', md5(u), 's', s, 'why', w))) $$;
create or replace function public.t61_due() returns text language sql as $$ select coalesce(string_agg(x->>'url', ' ' order by x->>'url'), '') from jsonb_array_elements(public.link_watch_next(500)) x where x->>'url' like '%w61%' $$;
create or replace function public.t61_news() returns jsonb language sql as $$ select coalesce(jsonb_agg(x), '[]') from jsonb_array_elements(public.link_watch_news()) x where x->>'url' like '%w61%' $$;

insert into agencies (id, name, status) values ('a1610000-0000-0000-0000-0000000000d1', 'DeTroyd Smart', 'active'), ('a1610000-0000-0000-0000-0000000000d3', 'DeTroyd System', 'active');
insert into profiles (id, agency_id, role, permissions, full_name) select t61_u(k), ('a1610000-0000-0000-0000-0000000000d' || a)::uuid, r, p::jsonb, n from (values ('01', 1, 'agency_owner', '{}', 'Нур-Ислам'),
  ('02', 1, 'member', '{"monitoring":{"view":true},"projects":{"view":true}}', 'Мираншах'), ('06', 1, 'client', '{}', 'Клиент'), ('21', 3, 'agency_owner', '{}', 'Нур-Ислам')) v(k, a, r, p, n);
insert into projects (id, agency_id, client_id, name, status, lead_id, cl_hidden, client_views) values (t61_p('01'), 'a1610000-0000-0000-0000-0000000000d1', t61_u('06'), 'Пион', 'active', t61_u('02'), '[]', '{"monitoring":"on"}'),
  (t61_p('21'), 'a1610000-0000-0000-0000-0000000000d3', null, 'Мороз', 'active', null, '[]', '{}');
create or replace function public.t61_link(k text, a int, prj uuid, nm text, u text, more jsonb default '{}') returns uuid language plpgsql as $$ declare i uuid; begin
  insert into links (agency_id, project_id, name, url, paused, expires_at, after_url, deleted_at) values (('a1610000-0000-0000-0000-0000000000d' || a)::uuid, prj, nm, u, coalesce((more->>'paused')::boolean, false), (more->>'exp')::timestamptz, more->>'after', (more->>'del')::timestamptz) returning id into i;
  insert into link_places (link_id, code, kind, main) values (i, 'w61-' || k, coalesce(more->>'kind', 'link'), true); return i; end $$;
do $$ declare i uuid; begin
  i := t61_link('a', 1, t61_p('01'), 'Меню', 'https://a.w61.uz/menu'); insert into link_places (link_id, code, name, url) values (i, 'w61-a.s', 'Сторис', 'https://s.w61.uz/'), (i, 'w61-a.r', 'Рилс', null);
  perform t61_link('q', 1, t61_p('01'), 'Визитка', 'https://a.w61.uz/menu', '{"kind":"qr"}'), t61_link('own', 1, null, 'Сайт', 'https://own.w61.uz/'), t61_link('t', 1, null, 'Телеграм', 'https://t.me/w61'), t61_link('i', 1, null, 'Инстаграм', 'https://www.instagram.com/w61'), t61_link('tel', 1, null, 'Телефон w61', 'tel:+998900000000'),
    t61_link('p', 1, null, 'Пауза', 'https://pause.w61.uz/', '{"paused":true}'), t61_link('d', 1, null, 'Удалена', 'https://del.w61.uz/', jsonb_build_object('del', now())), t61_link('e', 1, null, 'Срок вышел', 'https://old.w61.uz/', jsonb_build_object('exp', now() - interval '1 day', 'after', 'https://after.w61.uz/')),
    t61_link('e2', 1, null, 'Срок вышел 2', 'https://old2.w61.uz/', jsonb_build_object('exp', now() - interval '1 day')), t61_link('e3', 1, null, 'Срок идёт', 'https://live.w61.uz/', jsonb_build_object('exp', now() + interval '1 day', 'after', 'https://later.w61.uz/')), t61_link('f', 3, t61_p('21'), 'Мороз', 'https://frozen.w61.uz/');
end $$;
update agencies set status = 'suspended' where id = 'a1610000-0000-0000-0000-0000000000d3';

select t61('берём только то, что код открывает сейчас: один адрес — один раз; без мессенджеров, соцсетей, телефона, паузы, удалённого и замороженных', d = 'https://a.w61.uz/menu https://after.w61.uz/ https://live.w61.uz/ https://own.w61.uz/ https://s.w61.uz/', d) from t61_due() d;
select t61('забрали — до следующей очереди никому не отдаём', t61_due() = '');
select t61_later(3); select t61('через три часа — снова', t61_due() like '%a.w61.uz%');

select t61('первая неудача — молчим', t61_put('https://a.w61.uz/menu', 'bad', 'gone') = 0 and (t61_w('https://a.w61.uz/menu')).bad_at is null);
select t61('три подряд, но за час — молчим', t61_put('https://a.w61.uz/menu', 'bad', 'gone') + t61_put('https://a.w61.uz/menu', 'bad', 'gone') = 0 and t61_news() = '[]');
select t61_put('https://a.w61.uz/menu', 'ok'); select t61('открылся — счёт заново, никому ничего', (t61_w('https://a.w61.uz/menu')).fails = 0 and (t61_w('https://a.w61.uz/menu')).up_at is null and t61_news() = '[]');
select t61_put('https://a.w61.uz/menu', 'bad', 'gone'); select t61_later(3); select t61_put('https://a.w61.uz/menu', 'none'); select t61_put('https://a.w61.uz/menu', 'bad', 'gone'); select t61_later(3);
select t61('третья за шесть часов — поломка; «не поняли» посередине не мешает', t61_put('https://a.w61.uz/menu', 'bad', 'gone') = 1 and (t61_w('https://a.w61.uz/menu')).bad_at < now() - interval '5 hours 50 minutes');
select t61_later(3); select t61('дальше — та же поломка, не новая', t61_put('https://a.w61.uz/menu', 'bad', 'dns') = 0 and (t61_w('https://a.w61.uz/menu')).bad_at < now() - interval '8 hours');
select t61('новости: ссылка и QR на этот адрес, место без своего адреса отдельно не пишем', jsonb_array_length(n) = 2 and n->0->>'name' = 'Меню' and n->1->>'name' = 'Визитка' and n->0->>'e' = 'down' and n->0->>'pname' = 'Пион' and n->0->'leads' @> to_jsonb(t61_u('02')::text) and n->0->>'id' = (select id::text from links where name = 'Меню' and project_id = t61_p('01')), n::text) from t61_news() n;
select t61_put('https://own.w61.uz/', 'bad', 'error'); select t61_later(3); select t61_put('https://own.w61.uz/', 'bad', 'refused'); select t61_later(3); select t61_put('https://own.w61.uz/', 'bad', 'error'); select t61_later(3);
select t61('ошибки сервера у адреса, который нам ни разу не открывался, — не поломка: он может быть закрыт для чужих стран', t61_put('https://own.w61.uz/', 'bad', 'error') = 0 and (t61_w('https://own.w61.uz/')).fails = 0);
select t61_put('https://own.w61.uz/', 'ok'); select t61_put('https://own.w61.uz/', 'bad', 'error'); select t61_later(3); select t61_put('https://own.w61.uz/', 'bad', 'refused'); select t61_later(3);
select t61('открывался раньше: третья неудача сервера — ещё рано', t61_put('https://own.w61.uz/', 'bad', 'error') = 0); select t61_later(3); select t61('четвёртая за девять часов — поломка', t61_put('https://own.w61.uz/', 'bad', 'error') = 1);
select t61_put('https://s.w61.uz/', 'bad', 'dns'); select t61_later(30); select t61('перерыв больше суток — уже не подряд', t61_put('https://s.w61.uz/', 'bad', 'dns') = 0 and (t61_w('https://s.w61.uz/')).fails = 1);
select t61_later(3); select t61_put('https://s.w61.uz/', 'bad', 'dns'); select t61_later(3); select t61_put('https://s.w61.uz/', 'bad', 'dns');
select t61('место со своим адресом — отдельно, с именем места', exists (select 1 from jsonb_array_elements(t61_news()) x where x->>'place' = 'Сторис' and x->>'name' = 'Меню' and x->>'why' = 'dns'), t61_news()::text);
select t61('у ссылки агентства проекта и ответственных нет', exists (select 1 from jsonb_array_elements(t61_news()) x where x->>'name' = 'Сайт' and x->'project' = 'null' and x->'leads' = 'null'), t61_news()::text);
select t61('мусор в итогах не роняет', link_watch_put('{"a":1}') = 0 and link_watch_put('[{"k":"нет","s":"bad","why":"gone"},{"s":"ok"}]') = 0 and t61_put('https://live.w61.uz/', 'bad', 'придумал') = 0);

-- кабинет
set role authenticated; select t61_as('02');
select t61('сотрудник видит пометку у ссылки, у QR и у места со своим адресом; у места без своего — нет', (select bool_and(case x->>'name' when 'Меню' then x->'dead'->>'why' = 'dns' and (select string_agg(y->>'name' || coalesce(':' || (y->'dead'->>'why'), ''), ',' order by y->>'name') from jsonb_array_elements(x->'places') y) = 'Рилс,Сторис:dns' else x->'dead'->>'at' is not null end) and count(*) = 2 from jsonb_array_elements(link_list(jsonb_build_object('project', t61_p('01')))) x), link_list(jsonb_build_object('project', t61_p('01')))::text);
select t61_as('06'); select t61('клиенту пометку не показываем', (select count(*) = 2 and bool_and(x->'dead' = 'null') from jsonb_array_elements(link_list(jsonb_build_object('project', t61_p('01')))) x), link_list(jsonb_build_object('project', t61_p('01')))::text);
select t61('ни таблица, ни служебные функции кабинету не открыты', t61_err('select * from _link_watch') like '%denied%' and t61_err('select link_watch_next(1)') like '%denied%' and t61_err('select link_watch_put(''[]'')') like '%denied%' and t61_err('select link_watch_news()') like '%denied%' and t61_err('select _link_dead(''x'')') like '%denied%');
set role anon; select t61('и гостю тоже', t61_err('select link_watch_news()') like '%denied%' and t61_err('select link_watch_next(1)') like '%denied%'); reset role; select t61_as('');
set role service_role; select t61('а боту — открыты', t61_err('select link_watch_news()') = 'ok' and t61_err('select link_watch_next(1)') = 'ok' and t61_err('select link_watch_put(''[]'')') = 'ok'); reset role;

select t61('ожил — одна удача', t61_put('https://a.w61.uz/menu', 'ok') = 0 and (t61_w('https://a.w61.uz/menu')).bad_at is null and (select count(*) = 2 and bool_and(x->>'e' = 'up' and x->>'since' is not null) from jsonb_array_elements(t61_news()) x where x->>'url' = 'https://a.w61.uz/menu'), t61_news()::text);
select t61_later(80); select t61('через три дня об ожившем уже не напоминаем', not exists (select 1 from jsonb_array_elements(t61_news()) x where x->>'e' = 'up'), t61_news()::text);
update links set url = 'https://new.w61.uz/' where name = 'Сайт' and agency_id = 'a1610000-0000-0000-0000-0000000000d1'; select t61('исправили адрес — старой поломки нет, новый проверим', not exists (select 1 from jsonb_array_elements(t61_news()) x where x->>'name' = 'Сайт') and t61_due() like '%new.w61.uz%' and (t61_w('https://own.w61.uz/')).k is null);

do $$ declare f regprocedure; begin for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 't61%' loop execute format('drop function %s cascade', f); end loop; end $$;

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
