-- Фото и логотипы — только ссылкой в своё хранилище (Supabase Storage проекта).
-- Раньше в avatar_url сотрудник мог записать сам себе любой текст: ссылку на свой сервер
-- (видно, кто и когда открыл экран) или кавычку с кодом — экраны KPI вставляли фото без
-- экранирования. Теперь база принимает только https://<проект>.supabase.co/storage/v1/object/public/…
-- (или пусто) — от кого бы ни пришла запись: сотрудник, владелец, служба. Только бакет project-logos,
-- без «..», «%» и свободного «?»: ссылка не уходит из хранилища на другие адреса Supabase.
-- Миграция 20261216150000_img_own_storage. Файл назван test_storage_*, чтобы идти после test_presentations. Данные свои; _results — из test_presentations.sql.
create or replace function public.tio(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.tio(text, boolean, text) to authenticated;
truncate public._results;

insert into agencies (id, name) values ('a1000000-0000-0000-0000-0000000000e3', 'DeTroyd Smart');
insert into profiles (id, agency_id, role, permissions, is_director, full_name) values
  ('00000000-0000-0000-0000-00000000e3f1', 'a1000000-0000-0000-0000-0000000000e3', 'agency_owner', '{}', false, 'Нур-Ислам'),
  ('00000000-0000-0000-0000-00000000e3f2', 'a1000000-0000-0000-0000-0000000000e3', 'member', '{}', false, 'Мираншах');
insert into projects (id, agency_id, name) values ('e3100000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-0000000000e3', 'DTR SYSTEM');
insert into fin_owners (id, agency_id, name, share_pct) values ('e3200000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-0000000000e3', 'Худойберди', 100);

create or replace function pg_temp.as_(uid text) returns void language sql as
  $$ select set_config('request.jwt.claim.sub', uid, false) $$;
-- текст отказа ('' — прошло)
create or replace function pg_temp.err(q text) returns text language plpgsql as
  $$ begin execute q; return ''; exception when others then return sqlerrm; end $$;

create or replace function pg_temp.own() returns text language sql immutable as
  $$ select quote_literal('https://frotqycnpnrsgncdylbq.supabase.co/storage/v1/object/public/project-logos/a1000000-0000-0000-0000-0000000000e3/1734-x7.png') $$;

-- сотрудник — сам себе
set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-00000000e3f2');
select tio('сотрудник ставит себе фото из своего хранилища — сохраняется', e = '', e) from (select pg_temp.err(format($q$update profiles set avatar_url = %s where id = '00000000-0000-0000-0000-00000000e3f2'$q$, pg_temp.own())) e) x;
select tio('сотрудник ставит себе фото со своего сервера — отказ',
  pg_temp.err($q$update profiles set avatar_url = 'https://evil.example/p.png' where id = '00000000-0000-0000-0000-00000000e3f2'$q$) like '%img_own%');
select tio('сотрудник подкладывает кавычку с кодом в фото — отказ',
  pg_temp.err($q$update profiles set avatar_url = 'https://frotqycnpnrsgncdylbq.supabase.co/storage/v1/object/public/a.png" onerror="alert(1)' where id = '00000000-0000-0000-0000-00000000e3f2'$q$) like '%img_own%');
select tio('чужой проект Supabase — отказ',
  pg_temp.err($q$update profiles set avatar_url = 'https://abcdefghijklmnopqrst.supabase.co/storage/v1/object/public/x/a.png' where id = '00000000-0000-0000-0000-00000000e3f2'$q$) like '%img_own%');
select tio('похожий домен (наш адрес как поддомен чужого) — отказ',
  pg_temp.err($q$update profiles set avatar_url = 'https://frotqycnpnrsgncdylbq.supabase.co.evil.example/storage/v1/object/public/a.png' where id = '00000000-0000-0000-0000-00000000e3f2'$q$) like '%img_own%');
select tio('http вместо https — отказ',
  pg_temp.err($q$update profiles set avatar_url = 'http://frotqycnpnrsgncdylbq.supabase.co/storage/v1/object/public/a.png' where id = '00000000-0000-0000-0000-00000000e3f2'$q$) like '%img_own%');
select tio('data:-картинка в базе — отказ (в базу — только файл в хранилище)',
  pg_temp.err($q$update profiles set avatar_url = 'data:image/png;base64,AAAA' where id = '00000000-0000-0000-0000-00000000e3f2'$q$) like '%img_own%');
select tio('выход из хранилища через «..» на другие адреса Supabase — отказ',
  pg_temp.err($q$update profiles set avatar_url = 'https://frotqycnpnrsgncdylbq.supabase.co/storage/v1/object/public/project-logos/../../../../auth/v1/verify' where id = '00000000-0000-0000-0000-00000000e3f2'$q$) like '%img_own%');
select tio('то же через %2e%2e — отказ',
  pg_temp.err($q$update profiles set avatar_url = 'https://frotqycnpnrsgncdylbq.supabase.co/storage/v1/object/public/project-logos/%2e%2e/%2e%2e/x.png' where id = '00000000-0000-0000-0000-00000000e3f2'$q$) like '%img_own%');
select tio('хвост ?redirect_to=… — отказ (разрешён только ?v=число)',
  pg_temp.err($q$update profiles set avatar_url = 'https://frotqycnpnrsgncdylbq.supabase.co/storage/v1/object/public/project-logos/a/b.png?redirect_to=https%3A%2F%2Fevil.example' where id = '00000000-0000-0000-0000-00000000e3f2'$q$) like '%img_own%');
select tio('другой бакет нашего хранилища (brief-files) — отказ',
  pg_temp.err($q$update profiles set avatar_url = 'https://frotqycnpnrsgncdylbq.supabase.co/storage/v1/object/public/brief-files/a/b.png' where id = '00000000-0000-0000-0000-00000000e3f2'$q$) like '%img_own%');
select tio('фото профиля как его кладёт кабинет (avatars/<id>/<время>.jpeg) — сохраняется',
  pg_temp.err($q$update profiles set avatar_url = 'https://frotqycnpnrsgncdylbq.supabase.co/storage/v1/object/public/project-logos/avatars/00000000-0000-0000-0000-00000000e3f2/1765876543210.jpeg' where id = '00000000-0000-0000-0000-00000000e3f2'$q$) = '');
select tio('сотрудник: баннер инструмента чужой ссылкой — отказ, из хранилища — сохраняется',
  pg_temp.err($q$insert into tools (agency_id, name, banner) values ('a1000000-0000-0000-0000-0000000000e3', 'Figma', 'https://evil.example/b.png')$q$) like '%img_own%'
  and pg_temp.err($q$insert into tools (agency_id, name, banner) values ('a1000000-0000-0000-0000-0000000000e3', 'Figma', 'https://frotqycnpnrsgncdylbq.supabase.co/storage/v1/object/public/project-logos/a1000000-0000-0000-0000-0000000000e3/1765-ab.webp')$q$) = '');
select tio('сотрудник убирает фото (пусто и null) — сохраняется',
  pg_temp.err($q$update profiles set avatar_url = '' where id = '00000000-0000-0000-0000-00000000e3f2'$q$) = ''
  and pg_temp.err($q$update profiles set avatar_url = null where id = '00000000-0000-0000-0000-00000000e3f2'$q$) = '');

-- владелец — проект и совладелец
select pg_temp.as_('00000000-0000-0000-0000-00000000e3f1');
select tio('владелец: логотип проекта из хранилища — сохраняется', e = '', e) from (select pg_temp.err(format($q$update projects set logo_url = %s where id = 'e3100000-0000-0000-0000-000000000001'$q$, pg_temp.own())) e) x;
select tio('владелец: логотип проекта чужой ссылкой — отказ',
  pg_temp.err($q$update projects set logo_url = 'https://evil.example/l.png' where id = 'e3100000-0000-0000-0000-000000000001'$q$) like '%img_own%');
select tio('владелец: фото совладельца чужой ссылкой — отказ',
  pg_temp.err($q$update fin_owners set avatar_url = 'https://evil.example/o.png' where id = 'e3200000-0000-0000-0000-000000000001'$q$) like '%img_own%');
select pg_temp.err(format($q$update fin_owners set avatar_url = %s where id = 'e3200000-0000-0000-0000-000000000001'$q$, pg_temp.own())) e \gset
select tio('владелец: фото совладельца из хранилища — сохраняется (запись действительно прошла: правило проверяется на записи, а не на праве)',
  :'e' = '' and (select avatar_url from fin_owners where id = 'e3200000-0000-0000-0000-000000000001') like 'https://frotqycnpnrsgncdylbq.supabase.co/%', :'e');
reset role;

-- служба (edge-функции, консоль) — то же правило
select tio('служба: логотип агентства чужой ссылкой — отказ',
  pg_temp.err($q$update agencies set logo_url = 'https://evil.example/a.png' where id = 'a1000000-0000-0000-0000-0000000000e3'$q$) like '%img_own%');
select tio('служба: логотип агентства из хранилища, со ссылкой-версией ?v=2 — сохраняется',
  pg_temp.err($q$update agencies set logo_url = 'https://frotqycnpnrsgncdylbq.supabase.co/storage/v1/object/public/project-logos/a1000000-0000-0000-0000-0000000000e3/l.png?v=2' where id = 'a1000000-0000-0000-0000-0000000000e3'$q$) = '');
select tio('служба: баннер Telegram агентства чужой ссылкой — отказ',
  pg_temp.err($q$update agencies set tg_banner_url = 'https://evil.example/t.png' where id = 'a1000000-0000-0000-0000-0000000000e3'$q$) like '%img_own%');
select tio('служба: новый сотрудник с чужим фото — отказ',
  pg_temp.err($q$insert into profiles (id, agency_id, role, avatar_url) values ('00000000-0000-0000-0000-00000000e3f9', 'a1000000-0000-0000-0000-0000000000e3', 'member', 'https://evil.example/n.png')$q$) like '%img_own%');

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
