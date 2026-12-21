-- Аватарка тарифа (миграция 20261222170000_tariff_avatar): кто может её поставить и какую ссылку база примет.
-- Кабинет — как в бою: роль authenticated и sub в request.jwt.claims.
-- На бумаге: своё хранилище — https://frotqycnpnrsgncdylbq.supabase.co/storage/v1/object/public/project-logos/tariffs/dtr_ava-1.png
--   владелец платформы ставит и убирает; владелец агентства, сотрудник, клиент и аноним — нет (тариф не меняется);
--   чужой сервер, другой адрес Supabase, «..» и кавычка — база не принимает даже от владельца платформы;
--   аноним видит аватарку продаваемого тарифа (витрина бота и сайта);
--   бакет project-logos — только PNG, JPEG, WebP, GIF и не больше 5 МБ.
-- Файл назван test_tariffs_*, чтобы идти после test_presentations (_results — оттуда). Всё — в транзакции и откатывается.
begin;
create or replace function public.tav(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.tav(text, boolean, text) to authenticated, anon;
truncate public._results;

insert into agencies (id, name, plan) values ('a1000000-0000-0000-0000-0000000000a7', 'DeTroyd Smart', 'dtr_ava');
insert into profiles (id, agency_id, role, permissions, full_name) values
  ('00000000-0000-0000-0000-0000000007a0', null, 'superadmin', '{}', 'Нур-Ислам'),
  ('00000000-0000-0000-0000-0000000007a1', 'a1000000-0000-0000-0000-0000000000a7', 'agency_owner', '{}', 'Мираншах'),
  ('00000000-0000-0000-0000-0000000007a2', 'a1000000-0000-0000-0000-0000000000a7', 'member', '{"settings":{"edit":true}}', 'Стажёр'),
  ('00000000-0000-0000-0000-0000000007a3', 'a1000000-0000-0000-0000-0000000000a7', 'client', '{}', 'Шеф');
insert into tariffs (key, name, price, sort) values ('dtr_ava', 'DTR AVA', 159000, 3) on conflict (key) do nothing;

create or replace function pg_temp.as_(uid text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', uid, false), set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, false) $$;
create or replace function pg_temp.err(q text) returns text language plpgsql as $$ begin execute q; return ''; exception when others then return sqlerrm; end $$;
create or replace function pg_temp.ava() returns text language sql security definer as $$ select coalesce(avatar_url, '∅') from public.tariffs where key = 'dtr_ava' $$;

-- владелец платформы
set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-0000000007a0');
select tav('владелец платформы ставит аватарку из своего хранилища',
  pg_temp.err($q$update tariffs set avatar_url = 'https://frotqycnpnrsgncdylbq.supabase.co/storage/v1/object/public/project-logos/tariffs/dtr_ava-1.png' where key = 'dtr_ava'$q$) = ''
  and pg_temp.ava() = 'https://frotqycnpnrsgncdylbq.supabase.co/storage/v1/object/public/project-logos/tariffs/dtr_ava-1.png', pg_temp.ava());
select tav('и с меткой версии ?v=2',
  pg_temp.err($q$update tariffs set avatar_url = 'https://frotqycnpnrsgncdylbq.supabase.co/storage/v1/object/public/project-logos/tariffs/dtr_ava-1.png?v=2' where key = 'dtr_ava'$q$) = '');
select tav('чужой сервер база не примет',
  pg_temp.err($q$update tariffs set avatar_url = 'https://example.com/a.png' where key = 'dtr_ava'$q$) like '%tariffs_avatar_img_own%');
select tav('другой адрес Supabase (вход с redirect) — тоже нет',
  pg_temp.err($q$update tariffs set avatar_url = 'https://frotqycnpnrsgncdylbq.supabase.co/auth/v1/authorize?redirect_to=x' where key = 'dtr_ava'$q$) like '%tariffs_avatar_img_own%');
select tav('«..» в пути — нет',
  pg_temp.err($q$update tariffs set avatar_url = 'https://frotqycnpnrsgncdylbq.supabase.co/storage/v1/object/public/project-logos/../avatars/x.png' where key = 'dtr_ava'$q$) like '%tariffs_avatar_img_own%');
select tav('кавычка с кодом — нет',
  pg_temp.err($q$update tariffs set avatar_url = 'https://frotqycnpnrsgncdylbq.supabase.co/storage/v1/object/public/project-logos/a.png" onerror="x' where key = 'dtr_ava'$q$) like '%tariffs_avatar_img_own%');
select tav('после отказов аватарка прежняя (?v=2)', pg_temp.ava() like '%dtr_ava-1.png?v=2', pg_temp.ava());

-- остальные роли — тариф не меняется
select pg_temp.as_('00000000-0000-0000-0000-0000000007a1');
update tariffs set avatar_url = null where key = 'dtr_ava';
select tav('владелец агентства аватарку тарифа не меняет', pg_temp.ava() like '%dtr_ava-1.png?v=2', pg_temp.ava());
select pg_temp.as_('00000000-0000-0000-0000-0000000007a2');
update tariffs set avatar_url = null where key = 'dtr_ava';
select tav('сотрудник с правом на настройки — тоже нет', pg_temp.ava() like '%dtr_ava-1.png?v=2', pg_temp.ava());
select pg_temp.as_('00000000-0000-0000-0000-0000000007a3');
update tariffs set avatar_url = null where key = 'dtr_ava';
select tav('клиент — тоже нет', pg_temp.ava() like '%dtr_ava-1.png?v=2', pg_temp.ava());
reset role;
select set_config('request.jwt.claims', '', false), set_config('request.jwt.claim.sub', '', false);
set role anon;
update tariffs set avatar_url = null where key = 'dtr_ava';
select tav('аноним не меняет', pg_temp.ava() like '%dtr_ava-1.png?v=2', pg_temp.ava());
select tav('аноним видит аватарку продаваемого тарифа (витрина бота и сайта)',
  (select avatar_url from tariffs where key = 'dtr_ava') like '%dtr_ava-1.png?v=2');
reset role;

-- владелец платформы убирает
set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-0000000007a0');
update tariffs set avatar_url = null where key = 'dtr_ava';
select tav('владелец платформы убирает аватарку — пусто', pg_temp.ava() = '∅', pg_temp.ava());
reset role;
select set_config('request.jwt.claims', '', false), set_config('request.jwt.claim.sub', '', false);

-- бакет картинок: хранилище само держит тип и размер (миграция 20261222171000_logos_bucket_images)
select tav('бакет project-logos принимает только PNG, JPEG, WebP и GIF',
  (select allowed_mime_types::text[] @> array['image/png','image/jpeg','image/webp','image/gif'] and cardinality(allowed_mime_types) = 4
     and not ('image/svg+xml' = any(allowed_mime_types)) from storage.buckets where id = 'project-logos'),
  (select allowed_mime_types::text from storage.buckets where id = 'project-logos'));
select tav('и не больше 5 МБ (5 242 880 байт)', (select file_size_limit = 5242880 from storage.buckets where id = 'project-logos'),
  (select file_size_limit::text from storage.buckets where id = 'project-logos'));

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
rollback;
