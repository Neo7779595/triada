-- «Мониторинг»: короткие ссылки и QR-коды со статистикой переходов (просьба владельца 30.12.2026). Этап 1: база.
--
-- links        — ссылка или QR-код: куда ведёт, чья (проект или само агентство), срок и адрес после срока, метки для аналитики.
--                Ссылка и QR-код — разные вещи и друг о друге не знают: у каждого свои имя, адрес, пауза и статистика. Что это, говорит вид главного места.
-- link_places  — коды: detroyd.com/r/<код>. Главное место (main) у каждой строки links ровно одно: сама короткая ссылка (kind link) или сам QR-код (kind qr) с дизайном.
--                Остальные места бывают только у ссылки — «Instagram», «Сторис»: своя ссылка для каждого, со своей паузой и, если нужно, своим адресом.
--                Поэтому у QR-кода нет второй, невидимой ссылки, которая вела бы сама по себе: удалили или остановили код — остановилось всё.
-- link_clicks  — переходы. IP и браузер не храним. v — отпечаток случайной метки браузера (cookie dr, см. api/r.js) с постоянной солью агентства (_link_keys):
--                у одного браузера в двух агентствах разные числа, и связать их нельзя. Нет cookie — новый человек каждый раз, так и задумано.
--                Сами переходы живут 400 дней, итоги дней — всегда.
-- ЛЮДИ         — разные v среди отобранных переходов за период: пришёл в пять разных дней — один. Выбрано несколько ссылок — считаем по всей выборке разом, поэтому
--                сумма строк бывает больше итога: один человек открыл две ссылки. Новый — его первый переход в этой выборке пришёлся на период; вернулся — был в ней раньше, за последние 400 дней.
--                Новые + вернувшиеся = люди. Историю смотрим без отбора по устройству, городу и источнику, иначе смена сети делала бы старого гостя новым; вид («ссылки» или
--                «QR») — часть самой выборки. Дальше 400 дней людей не знаем и не выдумываем: null.
-- РОСТ         — с таким же прошлым периодом, до того же часа. Прошлый начался раньше, чем появилась ссылка, или раньше, чем хранятся переходы для этого отбора, — сравнивать
--                не с чем: prev и growth пустые. Было меньше 20 — процент обманывает («с 2 до 6 — плюс 200%»): prev есть, growth пустой.
-- ПРОШЛОЕ      — не меняется само. Удалили ссылку или код — его переходы остаются в итогах отдельной строкой «Удалённые ссылки», удалили место — «Удалённые места» внутри
--                ссылки: отчёт, который уже показали клиенту, сходится и завтра. Убрать и цифры — отдельное решение (link_act 'erase'). Переносим ссылку в другой проект — её
--                история едет с ней.
-- НЕ ПОСЧИТАЛИ — тоже говорим. Сверх 2000 переходов за час с одного адреса по одному месту не пишем, но считаем, сколько их было (_link_skips). Служба счёта молчала — сайт
--                досылает переходы сам, с настоящим временем; не смог — время провала лежит в _link_gaps. Чьи это были переходы, неизвестно, поэтому кабинет видит только время, без числа. Копию функции
--                сайта могут остановить раньше, чем она запишет переход в запас: такая потеря видна только в журнале.
-- _link_seen, _link_counts — рабочие таблицы счёта на сутки: нажатия последних секунд, кого уже отметили непосчитанным и сколько за час с одного адреса и по месту. В _link_seen дольше суток живут
--                только вторые метки (keep): двойное нажатие выдало браузеру две, и обе — один человек.
-- link_designs — шаблоны дизайна QR, link_groups — группы проектов в разделе агентства.
-- link_days    — готовые итоги прошедших дней по местам. Ночью их складывает link_roll(),
--                сегодняшний день всегда считается по самим переходам. Формула у готового и сырого одна (_link_raw), поэтому цифры совпадают
--                до единицы; не сработала ночь — просто считаем по переходам, медленнее, но верно.
-- link_pulse   — «колокольчик»: у проекта (и у ссылок агентства) одна строка, её меняет новый переход, но не чаще раза в 2 секунды.
--                Кабинет слушает её вживую и по сигналу перечитывает цифры. Сами переходы в браузеры не рассылаются.
-- _link_gone   — коды удалённых навсегда ссылок. Код напечатан на бумаге: другому его отдавать нельзя никогда.
--
-- ПРАВА. Таблицы кабинету закрыты, всё — через функции ниже. Сотрудник: право «monitoring» (view/edit) и только свои
-- проекты; ссылки самого агентства — тоже по этому праву. Клиент: только свой проект и только если модуль включён —
-- projects.client_views->>'monitoring' = 'on'. Выбран client_views, а не cl_hidden: тот перечисляет скрытое, и новый
-- раздел открылся бы всем клиентам сразу. Здесь нет ключа — нет раздела.
-- Кабинет заморожен — менять ничего нельзя, но напечатанные коды продолжают вести куда вели.
--
-- ПЕРЕХОД. Функция сайта api/r.js спрашивает link_to(код) и сразу отправляет человека по адресу, а считает уже после ответа. Считать может
-- только служба: api/r.js показывает функции links-hit пропуск Vercel, та сверяет подпись и зовёт link_hit(). С открытым ключом сайта счёт не вызвать.
-- ЧЕЛОВЕК. api/r.js ставит браузеру случайную метку (cookie dr) на 400 дней и продлевает её при каждом посчитанном переходе. Человек — это метка. Сто гостей за одним Wi-Fi
-- с одинаковыми телефонами — сто человек. Исключение одно: две метки, выданные по ссылке на один адрес и браузер в пределах двух секунд, — двойное нажатие.
-- Один человек по одному месту в течение часа — один переход.
-- День и час — по Ташкенту.
begin;
set local lock_timeout = '3s';

-- ─── таблицы ─────────────────────────────────────────────────────────────
create table if not exists public.links (
  id          uuid primary key default gen_random_uuid(),
  agency_id   uuid not null references public.agencies(id) on delete cascade,
  project_id  uuid references public.projects(id) on delete cascade,          -- null — ссылка самого агентства
  name        text not null check (char_length(name) between 1 and 120),
  url         text not null check (char_length(url) <= 2048),
  labels      boolean not null default false,                                 -- дописывать utm-метки к адресу
  expires_at  timestamptz,
  after_url   text check (char_length(after_url) <= 2048),                    -- куда вести после срока; пусто — страница «Срок ссылки закончился»
  paused      boolean not null default false,
  created_by  uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz,
  erased      boolean not null default false                                 -- убрана вместе со статистикой: переходы сотрёт ночная уборка
);
create index if not exists links_agency on public.links (agency_id, project_id) where deleted_at is null;
create index if not exists links_project on public.links (project_id);
create index if not exists links_created_by on public.links (created_by);

create table if not exists public.link_places (
  id          uuid primary key default gen_random_uuid(),
  n           integer generated always as identity unique,                    -- короткий номер: им подписан каждый переход
  link_id     uuid not null references public.links(id) on delete cascade,
  code        text not null unique check (code ~ '^[a-z0-9][a-z0-9.-]{0,47}$'),
  kind        text not null default 'link' check (kind in ('link', 'qr')),
  main        boolean not null default false,
  name        text not null default '' check (char_length(name) <= 80),
  url         text check (char_length(url) <= 2048),                          -- свой адрес места; пусто — адрес ссылки
  paused      boolean not null default false,
  design      jsonb not null default '{}'::jsonb check (jsonb_typeof(design) = 'object' and pg_column_size(design) <= 8192),
  over_at     timestamptz,                                                    -- когда последний раз переходов было подозрительно много; считать не перестаём
  over_why    text check (over_why in ('many', 'ip')),                        -- many — больше 5000 за час, посчитаны все; ip — сверх 2000 за час с одного адреса, лишние не посчитаны
  created_by  uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  deleted_at  timestamptz,
  erased      boolean not null default false,
  constraint link_places_main_chk check (case when main then deleted_at is null and url is null else kind = 'link' end)      -- QR-код — всегда сам по себе, а не место ссылки
);
create unique index if not exists link_places_main on public.link_places (link_id) where main;
create index if not exists link_places_link on public.link_places (link_id);
create index if not exists link_places_created_by on public.link_places (created_by);

create table if not exists public.link_clicks (
  place integer not null references public.link_places(n) on delete cascade,
  at    timestamptz not null default now(),
  v     bigint not null,
  src   text, ref text, dev text, os text, app text, cc text, reg text, city text
);
create index if not exists link_clicks_place on public.link_clicks (place, at);
create index if not exists link_clicks_at on public.link_clicks using brin (at);   -- для ночной уборки старых

create table if not exists public.link_designs (
  id         uuid primary key default gen_random_uuid(),
  agency_id  uuid not null references public.agencies(id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 60),
  design     jsonb not null check (jsonb_typeof(design) = 'object' and pg_column_size(design) <= 8192),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists link_designs_agency on public.link_designs (agency_id);
create index if not exists link_designs_created_by on public.link_designs (created_by);

create table if not exists public.link_groups (
  id         uuid primary key default gen_random_uuid(),
  agency_id  uuid not null references public.agencies(id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 60),
  projects   uuid[] not null default '{}',
  lead_id    uuid references public.profiles(id) on delete cascade,           -- «Ведёт Мираншах»: состав считается сам
  idx        integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists link_groups_agency on public.link_groups (agency_id);
create index if not exists link_groups_lead on public.link_groups (lead_id);

-- итоги прошедших дней: одна строка на место и день. hours — 24 числа; src — откуда пришли на главное место; city — «UZ|Tashkent»
create table if not exists public.link_days (
  place integer not null references public.link_places(n) on delete cascade,
  day date not null, k bigint not null, hours bigint[] not null, src jsonb not null, dev jsonb not null, city jsonb not null,
  primary key (place, day)
);
create table if not exists public._link_roll (one boolean primary key default true check (one), upto date not null);

create table if not exists public.link_pulse (
  id         uuid primary key default gen_random_uuid(),
  agency_id  uuid not null references public.agencies(id) on delete cascade,
  project_id uuid references public.projects(id) on delete cascade,
  at         timestamptz not null default now(),
  n          bigint not null default 1,
  unique nulls not distinct (agency_id, project_id)
);
create index if not exists link_pulse_project on public.link_pulse (project_id);

create table if not exists public._link_salts (day date primary key, salt text not null);                                       -- соль дня: браузеры без cookie и счётчики адресов
create table if not exists public._link_keys (agency_id uuid primary key references public.agencies(id) on delete cascade, salt text not null);   -- постоянная соль агентства
create table if not exists public._link_gone (code text primary key, at timestamptz not null default now());
create table if not exists public._link_seen (k bigint primary key, v bigint not null, at timestamptz not null default now(), keep boolean not null default false);   -- k — отпечаток метки или адреса с браузером, v — какой это человек
create table if not exists public._link_counts (k text, h timestamptz, n integer not null, primary key (k, h)) with (fillfactor = 50);
create table if not exists public._link_skips (place integer not null references public.link_places(n) on delete cascade, day date not null, n bigint not null, primary key (place, day));   -- сколько переходов не посчитали сверх потолка
create table if not exists public._link_gaps (a timestamptz primary key, b timestamptz not null, n integer not null default 0);                                                  -- когда счёт молчал и часть переходов пропала

do $$ declare t text; begin
  foreach t in array array['links', 'link_places', 'link_clicks', 'link_designs', 'link_groups', 'link_days', 'link_pulse', '_link_salts', '_link_keys', '_link_gone', '_link_roll', '_link_seen', '_link_counts', '_link_skips', '_link_gaps'] loop
    execute format('alter table public.%I enable row level security', t);       -- политик нет: кабинет ходит только через функции
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    if t not like '\_%' then
      execute format('drop trigger if exists agency_frozen_guard on public.%I', t);
      execute format('create trigger agency_frozen_guard before insert or update or delete on public.%I for each statement execute function public.agency_frozen_guard()', t);
    end if;
  end loop;
end $$;

-- проект или агентство удалили — напечатанный код не должен достаться другому
create or replace function public._link_code_keep() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin insert into public._link_gone (code) values (old.code) on conflict do nothing; return old; end $$;
drop trigger if exists link_code_keep on public.link_places;
create trigger link_code_keep after delete on public.link_places for each row execute function public._link_code_keep();

-- ─── адреса и коды ───────────────────────────────────────────────────────
-- адрес без «https://» дописываем: «t.me/kanal» и «site.uz:8080/x» — тоже адреса
create or replace function public._link_url_norm(u text) returns text language sql immutable set search_path = pg_catalog, public, pg_temp as $$
  select case when x = '' then null when x ~* '^[a-z][a-z0-9+-]*:' and x !~* '^[a-z0-9.-]+:[0-9]{1,5}([/?#]|$)' then x else 'https://' || x end
    from (select btrim(coalesce(u, ''), E' \t\r\n') x) t $$;

-- путь адреса, как его поймёт сервер: %72 → r, \ → /, лишние слэши, «.» и «..» убраны, регистр не важен. Проверяем его, а не то, как он написан
create or replace function public._link_path(u text) returns text language plpgsql immutable set search_path = pg_catalog, public, pg_temp as $$
declare p text := coalesce((regexp_match(u, '^https?://[^/?#]*([^?#]*)', 'i'))[1], ''); h text; o text[] := '{}'; x text;
begin
  for i in 1..5 loop
    exit when p !~* '%[0-7][0-9a-f]';
    for h in select distinct lower(z[1]) from regexp_matches(p, '%([0-7][0-9a-f])', 'gi') z where z[1] <> '00' loop p := regexp_replace(p, '%' || h, case when h = '5c' then '/' else replace(chr(get_byte(decode(h, 'hex'), 0)), '\', '\\') end, 'gi'); end loop;
    exit when p ~ '%00';
  end loop;
  foreach x in array string_to_array(replace(lower(p), '\', '/'), '/') loop
    if x = '..' then o := o[1 : cardinality(o) - 1]; elsif x not in ('', '.') then o := o || x; end if;
  end loop;
  return '/' || array_to_string(o, '/');
end $$;

-- Почему такой адрес не берём; null — всё хорошо. Главное из этого повторяет api/r.js перед самим переходом; случаи для проверки у них общие.
-- scheme — не сайт, не Telegram, не телефон и не почта; user — «логин@» в адресе (так подделывают чужой сайт); ip — цифры вместо имени (или имя, которое в них превращается);
-- host — нет такого имени; puny — похожие буквы другого алфавита; short — чужой сокращатель: куда ведёт, не видно; self — наша же короткая
-- ссылка, получился бы круг; file — программа, браузеры за такое помечают весь домен.
create or replace function public._link_url_bad(u text) returns text language plpgsql immutable set search_path = pg_catalog, public, pg_temp as $$
declare a text; h text; path text; t text; o text;
begin
  if u is null or u = '' then return 'empty'; end if;
  if char_length(u) > 2048 then return 'long'; end if;
  if u ~ '[[:cntrl:][:space:]\\<>"`]' or u ~ ('[' || chr(8203) || '-' || chr(8207) || chr(8234) || '-' || chr(8238) || chr(8288) || '-' || chr(8303) || chr(65279) || ']') then return 'chars'; end if;      -- и невидимые знаки
  if u !~* '^https?:' then
    if u ~* '^tel:\+?[0-9()-]{3,24}$' and length(regexp_replace(u, '[^0-9]', '', 'g')) >= 3 or u ~* '^sms:\+?[0-9]{3,20}([?&]body=.*)?$' or u ~* '^mailto:[^@?]+@[a-z0-9.-]+\.[a-z]{2,}(\?.*)?$'
       or u ~* '^tg://[a-z]+(\?.*)?$' or u ~* '^whatsapp://send/?\?.+$' or u ~* '^viber://[a-z]+/?\?.+$' then return null; end if;
    return 'scheme';
  end if;
  a := (regexp_match(u, '^https?://([^/?#]*)', 'i'))[1];
  if a is null or a = '' then return 'host'; end if;
  if position('@' in a) > 0 then return 'user'; end if;
  h := lower(rtrim(regexp_replace(a, ':[0-9]*$', ''), '.')); o := (regexp_match(a, '[^]:]:([0-9]+)$'))[1];
  if h ~ '[]:[%]' then return 'ip'; end if;
  if o is not null and (length(o) > 5 or o::integer not between 1 and 65535) then return 'host'; end if;
  t := (regexp_match(h, '([^.]*)$'))[1];
  if h !~ '\.' or h like '%..%' or h ~ '(^|\.)-|-(\.|$)' or char_length(h) > 253 then
    return case when h ~ '^(0x[0-9a-f]+|[0-9]+)$' then 'ip' else 'host' end; end if;
  if t ~ '^(0x[0-9a-f]*|[0-9]+)$' then return 'ip'; end if;
  if t in ('local', 'localhost', 'internal', 'lan', 'home', 'corp', 'onion', 'invalid') then return 'host'; end if;
  if h !~ '^[a-z0-9.-]+$' then return case when h ~ '^[а-яёўқғҳ0-9.-]+$' then null else 'puny' end; end if;      -- «пример.рф» — можно, смесь алфавитов — нет
  if h ~ '(^|\.)xn--' and t !~ '^xn--' then return 'puny'; end if;
  if t !~ '^([a-z]{2,63}|xn--[a-z0-9-]+)$' then return 'host'; end if;
  if h ~ '(^|\.)(nip\.io|sslip\.io|xip\.io|localtest\.me|lvh\.me|vcap\.me)$' then return 'ip'; end if;
  if h ~ '(^|\.)(bit\.ly|bitly\.com|tinyurl\.com|goo\.gl|t\.co|ow\.ly|is\.gd|v\.gd|buff\.ly|rebrand\.ly|cutt\.ly|cutt\.us|rb\.gy|shorturl\.at|short\.io|tiny\.cc|t\.ly|u\.to|clck\.ru|vk\.cc|goo\.su|qps\.ru|surl\.li|lnkd\.in|soo\.gd|s\.id|shorte\.st|adf\.ly|bl\.ink|dub\.sh|kutt\.it)$' then return 'short'; end if;
  path := public._link_path(u);
  if path ~ '%[01][0-9a-f]|[[:cntrl:]]' then return 'chars'; end if;
  if (h ~ '(^|\.)detroyd\.com$' or h ~ '^triada[a-z0-9-]*\.vercel\.app$') and path ~ '^/(r|api/r)(\.js)?(/|$)' then return 'self'; end if;
  if path ~ '\.(exe|scr|bat|cmd|msi|vbs|jar|ps1|hta|lnk|apk|dmg|iso)$' then return 'file'; end if;
  return null;
end $$;

-- «Меню доставки» → «menyu-dostavki»: русские и узбекские буквы латиницей
create or replace function public._link_slug(s text) returns text language sql immutable set search_path = pg_catalog, public, pg_temp as $$
  select btrim(left(btrim(regexp_replace(translate(
      replace(replace(replace(replace(replace(replace(replace(replace(replace(lower(coalesce(s, '')),
        'щ', 'sch'), 'ш', 'sh'), 'ч', 'ch'), 'ж', 'zh'), 'ю', 'yu'), 'я', 'ya'), 'х', 'h'), 'ц', 'ts'), 'ё', 'e'),
      'абвгдезийклмнопрстуфыэўқғҳъь‘’''', 'abvgdeziyklmnoprstufyeoqgh'), '[^a-z0-9]+', '-', 'g'), '-'), 28), '-') $$;

create or replace function public._link_code_busy(c text) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select c in ('api', 'admin', 'app', 'login', 'logout', 'auth', 'support', 'help', 'pay', 'payment', 'oplata', 'bank', 'detroyd', 'triada', 'demo', 'test', 'r', 'qr')
      or exists (select 1 from public.link_places p where p.code = c) or exists (select 1 from public._link_gone g where g.code = c) $$;

create or replace function public._link_rand(k integer) returns text language sql volatile set search_path = pg_catalog, public, pg_temp as $$
  select string_agg(substr('23456789abcdefghjkmnpqrstuvwxyz', 1 + get_byte(b, i) % 31, 1), '') from (select sha256(convert_to(gen_random_uuid()::text, 'UTF8')) b) x, generate_series(0, k - 1) i $$;

create or replace function public._link_code_new(p_base text) returns text language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare b text := public._link_slug(p_base); c text;
begin
  if char_length(b) < 2 then b := 'link'; end if;
  if b <> 'link' and not public._link_code_busy(b) then return b; end if;
  for i in 2..9 loop c := b || '-' || i; if not public._link_code_busy(c) then return c; end if; end loop;
  loop c := b || '-' || public._link_rand(4); if not public._link_code_busy(c) then return c; end if; end loop;
end $$;

-- ─── кто что видит ───────────────────────────────────────────────────────
-- с удалёнными: их переходы остаются в итогах
create or replace function public._links_seen() returns setof public.links language sql stable security definer set search_path = public, pg_temp as $$
  with me as materialized (select p.id, p.agency_id, p.role::text as role from public.profiles p where p.id = auth.uid() and p.archived_at is null)
  select l.* from me join public.links l on l.agency_id = me.agency_id
   where not l.erased and me.role in ('agency_owner', 'member') and (select public.can_view('monitoring'))
     and (l.project_id is null or (select public.rls_scope_all()) or l.project_id = any ((select public.rls_member_projects())::uuid[]))
  union all
  select l.* from me join public.projects pr on pr.client_id = me.id and pr.client_views->>'monitoring' = 'on' join public.links l on l.project_id = pr.id
   where not l.erased and me.role = 'client' $$;
-- живые: их показываем, правим и выбираем
create or replace function public._links_visible() returns setof public.links language sql stable security definer set search_path = public, pg_temp as $$ select * from public._links_seen() l where l.deleted_at is null $$;

-- проекты раздела агентства: свои, даже если ссылок ещё нет
create or replace function public._link_projects_visible() returns setof public.projects language sql stable security definer set search_path = public, pg_temp as $$
  select pr.* from public.profiles p join public.projects pr on pr.agency_id = p.agency_id
   where p.id = auth.uid() and p.archived_at is null and p.role::text in ('agency_owner', 'member') and (select public.can_view('monitoring'))
     and ((select public.rls_scope_all()) or pr.id = any ((select public.rls_member_projects())::uuid[])) $$;

create or replace function public._link_can_edit(p_project uuid) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select p.role::text in ('agency_owner', 'member') and public.can_view('monitoring') and public.can_edit('monitoring')
      and (p_project is null or exists (select 1 from public._link_projects_visible() v where v.id = p_project))
     from public.profiles p where p.id = auth.uid() and p.archived_at is null), false) $$;

create or replace function public._link_group_projects(p_group uuid) returns uuid[] language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select array_agg(v.id) from public.link_groups g join public._link_projects_visible() v on v.agency_id = g.agency_id and (v.id = any (g.projects) or v.lead_id = g.lead_id)
                    where g.id = p_group), '{}') $$;

-- Выборка: какие места входят. p: project | agency:true | projects:[…] | group | links:[…] | places:[…]; ничего — все проекты.
-- only: link | qr — только ссылки или только QR-коды. Отбор здесь один на всех: итоги, списки, сравнение и раздел агентства берут места отсюда.
-- Удалённое в итогах остаётся: gone — нет места, dead — нет всей ссылки. Названные ссылки и места (links, places) — только живые.
create or replace function public._link_scope(p jsonb) returns table (n integer, place_id uuid, link_id uuid, project_id uuid, kind text, main boolean, pname text, lname text, gone boolean, dead boolean, born date)
language sql stable security definer set search_path = public, pg_temp as $$
  select m.n, m.id, l.id, l.project_id, m.kind, m.main, m.name, l.name, m.deleted_at is not null or l.deleted_at is not null, l.deleted_at is not null, (case when p ? 'places' then m.created_at else l.created_at end at time zone 'Asia/Tashkent')::date
    from public._links_seen() l join public.link_places m on m.link_id = l.id
   where not m.erased and (l.deleted_at is null or not p ?| array['links', 'places']) and (nullif(p->>'only', '') is null or m.kind = p->>'only') and case when p ? 'places' then m.deleted_at is null and m.id::text in (select jsonb_array_elements_text(p->'places'))
              when p ? 'links' then l.id::text in (select jsonb_array_elements_text(p->'links'))
              when p ? 'project' then l.project_id::text = p->>'project'
              when p ? 'projects' then l.project_id::text in (select jsonb_array_elements_text(p->'projects'))
              when p ? 'group' then l.project_id = any (public._link_group_projects((p->>'group')::uuid))
              when coalesce((p->>'agency')::boolean, false) then l.project_id is null
              else l.project_id is not null end $$;

-- период: дни Ташкента включительно, по умолчанию последние 30. Прошлый период — такой же длины и до того же часа: иначе утром всё «упало»
create or replace function public._link_span(p jsonb, out d1 date, out d2 date, out days integer, out a timestamptz, out b timestamptz, out pa timestamptz, out pb timestamptz)
language plpgsql stable set search_path = public, pg_temp as $$
declare t date := (now() at time zone 'Asia/Tashkent')::date;
begin
  d2 := least(coalesce((p->>'to')::date, t), t); d1 := coalesce((p->>'from')::date, d2 - 29);
  if d1 > d2 then d1 := d2; end if; if d2 - d1 > 730 then d1 := d2 - 730; end if;
  days := d2 - d1 + 1; a := d1::timestamp at time zone 'Asia/Tashkent'; b := (d2 + 1)::timestamp at time zone 'Asia/Tashkent';
  pa := a - make_interval(days => days); pb := least(b, now()) - make_interval(days => days);
end $$;

create or replace function public._link_growth(cur bigint, was bigint) returns integer language sql immutable as $$
  select case when was >= 20 then round((cur - was) * 100.0 / was)::integer end $$;      -- было меньше 20 — процента нет, экран покажет разницу

-- ─── статистика ──────────────────────────────────────────────────────────
-- ОТБОР. source, device и city — строка или список: значения внутри одного отбора складываются, разные отборы пересекаются. Ключи — из options:
-- source — qr | p:<место> | w:<сайт> | instagram, telegram, google, direct… Названное место важнее того, что сообщил браузер
-- city — «UZ|Tashkent» (одно имя бывает в двух странах), «|» — город неизвестен, просто «Tashkent» — в любой стране
create or replace function public._link_vals(p jsonb, k text) returns text[] language sql immutable set search_path = public, pg_temp as $$
  select case jsonb_typeof(p->k) when 'string' then nullif(array[p->>k], array['']) when 'array' then nullif(array(select x from jsonb_array_elements_text(p->k) x where x <> ''), '{}') end $$;
-- источники, которые сообщил браузер: бывают только у самой ссылки. QR-код и названное место — это сами места, их выбирает _link_ns
create or replace function public._link_srcs(p jsonb) returns text[] language sql immutable set search_path = public, pg_temp as $$ select nullif(array(select x from unnest(public._link_vals(p, 'source')) x where x <> 'qr' and x not like 'p:%'), '{}') $$;
-- Отбор по устройству, городу и такому источнику готовые итоги не знают: с ним считаем по переходам
create or replace function public._link_raw_only(p jsonb) returns boolean language sql immutable set search_path = public, pg_temp as $$ select num_nonnulls(public._link_vals(p, 'device'), public._link_vals(p, 'city'), public._link_srcs(p)) > 0 $$;

-- места выборки с учётом отбора по источнику
create or replace function public._link_ns(p jsonb) returns integer[] language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(array_agg(z.n), '{}') from public._link_scope(p) z, (select public._link_vals(p, 'source') s, public._link_srcs(p) w) f
   where case when f.s is null then true when z.kind = 'qr' then 'qr' = any (f.s) when not z.main then 'p:' || z.pname = any (f.s) else f.w is not null end $$;

-- с какого дня ещё есть сами переходы. Раньше — только итоги: отбор по устройству, городу и сайту за те дни уже ничего не найдёт
create or replace function public._link_since() returns date language sql stable as $$ select (now() at time zone 'Asia/Tashkent')::date - 400 $$;
-- сколько было в прошлом периоде; null — сравнивать не с чем: ссылка появилась позже его начала или переходы для этого отбора уже стёрты
create or replace function public._link_prev(p jsonb, was bigint, born date) returns bigint language sql stable set search_path = public, pg_temp as $$
  select case when born < s.d1 - s.days and not (public._link_raw_only(p) and s.d1 - s.days < public._link_since()) then coalesce(was, 0) end from public._link_span(p) s $$;

-- Итоги по местам и дням из самих переходов. По этой же формуле link_roll() складывает готовые
create or replace function public._link_raw(p_ns integer[], p_from date, p_to date, p jsonb) returns table (place integer, day date, k bigint, hours bigint[], src jsonb, dev jsonb, city jsonb)
language sql stable security definer set search_path = public, pg_temp set work_mem = '32MB' set plan_cache_mode = 'force_custom_plan' as $$
  with c as (
    select x.place, t.lt::date as day, extract(hour from t.lt)::int as h, case when m.main and m.kind = 'link' then case when x.src = 'site' then 'w:' || coalesce(x.ref, '') else coalesce(x.src, 'direct') end end as s, coalesce(x.dev, 'other') as dv, coalesce(x.cc, '') || '|' || coalesce(x.city, '') as ct
      from public.link_clicks x join public.link_places m on m.n = x.place cross join lateral (select x.at at time zone 'Asia/Tashkent') t(lt), (select public._link_vals(p, 'device') dv, public._link_vals(p, 'city') ct, public._link_srcs(p) ss) f
     where x.place = any (p_ns) and x.at >= (p_from)::timestamp at time zone 'Asia/Tashkent' and x.at < (p_to + 1)::timestamp at time zone 'Asia/Tashkent'
       and (f.dv is null or coalesce(x.dev, 'other') = any (f.dv)) and (f.ct is null or case when x.city is null then '|' else coalesce(x.cc, '') || '|' || x.city end = any (f.ct) or x.city = any (f.ct))
       and (f.ss is null or not m.main or m.kind = 'qr' or case when x.src = 'site' then 'w:' || coalesce(x.ref, '') else coalesce(x.src, 'direct') end = any (f.ss))),
  g as (select c.place, c.day, c.h, c.s, c.dv, c.ct, grouping(c.h) gh, grouping(c.s) gs, grouping(c.dv) gd, grouping(c.ct) gc, count(*) k from c
         group by grouping sets ((c.place, c.day, c.h), (c.place, c.day, c.s), (c.place, c.day, c.dv), (c.place, c.day, c.ct)))
  select g.place, g.day, (sum(g.k) filter (where g.gh = 0))::bigint, array[coalesce(sum(g.k) filter (where g.gh = 0 and g.h = 0), 0), coalesce(sum(g.k) filter (where g.gh = 0 and g.h = 1), 0), coalesce(sum(g.k) filter (where g.gh = 0 and g.h = 2), 0), coalesce(sum(g.k) filter (where g.gh = 0 and g.h = 3), 0), coalesce(sum(g.k) filter (where g.gh = 0 and g.h = 4), 0), coalesce(sum(g.k) filter (where g.gh = 0 and g.h = 5), 0), coalesce(sum(g.k) filter (where g.gh = 0 and g.h = 6), 0), coalesce(sum(g.k) filter (where g.gh = 0 and g.h = 7), 0), coalesce(sum(g.k) filter (where g.gh = 0 and g.h = 8), 0), coalesce(sum(g.k) filter (where g.gh = 0 and g.h = 9), 0), coalesce(sum(g.k) filter (where g.gh = 0 and g.h = 10), 0), coalesce(sum(g.k) filter (where g.gh = 0 and g.h = 11), 0), coalesce(sum(g.k) filter (where g.gh = 0 and g.h = 12), 0), coalesce(sum(g.k) filter (where g.gh = 0 and g.h = 13), 0), coalesce(sum(g.k) filter (where g.gh = 0 and g.h = 14), 0), coalesce(sum(g.k) filter (where g.gh = 0 and g.h = 15), 0), coalesce(sum(g.k) filter (where g.gh = 0 and g.h = 16), 0), coalesce(sum(g.k) filter (where g.gh = 0 and g.h = 17), 0), coalesce(sum(g.k) filter (where g.gh = 0 and g.h = 18), 0), coalesce(sum(g.k) filter (where g.gh = 0 and g.h = 19), 0), coalesce(sum(g.k) filter (where g.gh = 0 and g.h = 20), 0), coalesce(sum(g.k) filter (where g.gh = 0 and g.h = 21), 0), coalesce(sum(g.k) filter (where g.gh = 0 and g.h = 22), 0), coalesce(sum(g.k) filter (where g.gh = 0 and g.h = 23), 0)]::bigint[],
         coalesce(jsonb_object_agg(g.s, g.k) filter (where g.gs = 0 and g.s is not null), '{}'), coalesce(jsonb_object_agg(g.dv, g.k) filter (where g.gd = 0), '{}'), coalesce(jsonb_object_agg(g.ct, g.k) filter (where g.gc = 0), '{}')
    from g group by g.place, g.day $$;

-- то же, но прошедшие дни — готовые
create or replace function public._link_daily(p_ns integer[], p_from date, p_to date, p jsonb) returns table (place integer, day date, k bigint, hours bigint[], src jsonb, dev jsonb, city jsonb)
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare u date := case when public._link_raw_only(p) then null else (select r.upto from public._link_roll r) end; f date := greatest(p_from, coalesce(u + 1, p_from));
begin
  if u >= p_from then return query select d.place, d.day, d.k, d.hours, d.src, d.dev, d.city from public.link_days d where d.place = any (p_ns) and d.day between p_from and least(p_to, u); end if;
  if u is null and public._link_raw_only(p) then f := greatest(f, public._link_since()); end if;      -- после полуночи самый старый день ещё лежит, а ночью его сотрут: считаем сразу без него
  if f <= p_to then return query select * from public._link_raw(p_ns, f, p_to, p); end if;
end $$;

-- переходы прошлого периода по местам: полные дни готовые, последний — до того же часа и минуты
create or replace function public._link_was(p_ns integer[], p jsonb) returns table (place integer, k bigint)
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare s record; u date := case when public._link_raw_only(p) then null else (select r.upto from public._link_roll r) end; last date; fr timestamptz;
begin
  select * into s from public._link_span(p);
  last := case when u is not null then least(u, (s.pb at time zone 'Asia/Tashkent')::date - 1) end; fr := case when last + 1 < public._link_since() then s.pb else greatest(s.pa, coalesce((last + 1)::timestamp at time zone 'Asia/Tashkent', s.pa)) end;
  return query select z.place, sum(z.k)::bigint from (
    select d.place, d.k from public.link_days d where last is not null and d.place = any (p_ns) and d.day between s.d1 - s.days and last
    -- последний, неполный день старше самих переходов: берём его часы из готовых итогов
    union all select d.place, (select coalesce(sum(d.hours[h]), 0) from generate_series(1, extract(hour from s.pb at time zone 'Asia/Tashkent')::int) h)::bigint from public.link_days d where last is not null and last + 1 < public._link_since() and d.place = any (p_ns) and d.day = last + 1
    union all select x.place, count(*) from public.link_clicks x join public.link_places m on m.n = x.place, (select public._link_vals(p, 'device') dv, public._link_vals(p, 'city') ct, public._link_srcs(p) ss) f where x.place = any (p_ns) and x.at >= fr and x.at < s.pb
       and (f.dv is null or coalesce(x.dev, 'other') = any (f.dv)) and (f.ct is null or case when x.city is null then '|' else coalesce(x.cc, '') || '|' || x.city end = any (f.ct) or x.city = any (f.ct))
       and (f.ss is null or not m.main or m.kind = 'qr' or case when x.src = 'site' then 'w:' || coalesce(x.ref, '') else coalesce(x.src, 'direct') end = any (f.ss)) group by 1) z group by 1;
end $$;

-- Люди периода. p_lvl: ml — по местам (m:<номер>) и по ссылкам (l:<id>) сразу, l — по ссылкам и QR-кодам, m — по местам, p — по проектам. Период начинается раньше, чем
-- хранятся переходы (_link_since), — ни одной строки: такое число узнать нельзя, и дневные мы не складываем.
create or replace function public._link_people(p_lvl text, p_ns integer[], p_from date, p_to date, p jsonb) returns table (key text, n bigint)
language plpgsql stable security definer set search_path = public, pg_temp set work_mem = '64MB' set plan_cache_mode = 'force_custom_plan' as $$
declare a timestamptz := p_from::timestamp at time zone 'Asia/Tashkent'; b timestamptz := (p_to + 1)::timestamp at time zone 'Asia/Tashkent';
begin
  if p_from < public._link_since() then return; end if;
  return query with g as materialized (select m.n as pl, m.main, m.kind, case p_lvl when 'm' then 'm:' || m.n when 'p' then 'p:' || coalesce(l.project_id, l.agency_id) else 'l:' || l.id end as wk from public.link_places m join public.links l on l.id = m.link_id where m.n = any (p_ns)),
  gk as materialized (select g.*, dense_rank() over (order by g.wk)::int as k, count(*) over (partition by g.wk) > 1 as many from g),
  w as materialized (select x.place, x.v from public.link_clicks x join gk m on m.pl = x.place, (select public._link_vals(p, 'device') dv, public._link_vals(p, 'city') ct, public._link_srcs(p) ss) f
    where x.at >= a and x.at < b and (f.dv is null or coalesce(x.dev, 'other') = any (f.dv)) and (f.ct is null or case when x.city is null then '|' else coalesce(x.cc, '') || '|' || x.city end = any (f.ct) or x.city = any (f.ct))
       and (f.ss is null or not m.main or m.kind = 'qr' or case when x.src = 'site' then 'w:' || coalesce(x.ref, '') else coalesce(x.src, 'direct') end = any (f.ss)) group by 1, 2),
  c as materialized (select w.place, count(*) as k from w group by 1)
    select 'm:' || c.place, c.k from c where p_lvl = 'ml'
    union all select gk.wk, c.k from c join gk on gk.pl = c.place where not gk.many      -- у ключа одно место: его люди уже посчитаны
    union all select t.wk, z.k from (select q.k as key, count(*) as k from (select distinct gk.k, w.v from w join gk on gk.pl = w.place where gk.many) q group by 1) z join (select distinct gk.k, gk.wk from gk) t on t.k = z.key;
end $$;
-- Люди выборки, из них новые. p_all — все места выборки без отбора по источнику: по ним смотрим, был ли человек раньше
create or replace function public._link_new(p_ns integer[], p_all integer[], p_from date, p_to date, p jsonb, out n bigint, out fresh bigint)
language plpgsql stable security definer set search_path = public, pg_temp set work_mem = '64MB' set plan_cache_mode = 'force_custom_plan' as $$
declare a timestamptz := p_from::timestamp at time zone 'Asia/Tashkent'; b timestamptz := (p_to + 1)::timestamp at time zone 'Asia/Tashkent'; o0 timestamptz := public._link_since()::timestamp at time zone 'Asia/Tashkent';
begin
  if p_from < public._link_since() then return; end if;
  if public._link_raw_only(p) then
    with w as materialized (select x.v from public.link_clicks x join public.link_places m on m.n = x.place, (select public._link_vals(p, 'device') dv, public._link_vals(p, 'city') ct, public._link_srcs(p) ss) f
      where x.place = any (p_ns) and x.at >= a and x.at < b and (f.dv is null or coalesce(x.dev, 'other') = any (f.dv)) and (f.ct is null or case when x.city is null then '|' else coalesce(x.cc, '') || '|' || x.city end = any (f.ct) or x.city = any (f.ct))
       and (f.ss is null or not m.main or m.kind = 'qr' or case when x.src = 'site' then 'w:' || coalesce(x.ref, '') else coalesce(x.src, 'direct') end = any (f.ss)) group by 1),
    o as (select x.v from w join public.link_clicks x on x.v = w.v where x.place = any (p_all) and x.at < a and x.at >= o0 group by 1) select (select count(*) from w), (select count(*) from w) - (select count(*) from o) into n, fresh;
  else
    with w as materialized (select x.v from public.link_clicks x where x.place = any (p_ns) and x.at >= a and x.at < b group by 1),
    o as (select x.v from w join public.link_clicks x on x.v = w.v where x.place = any (p_all) and x.at < a and x.at >= o0 group by 1) select (select count(*) from w), (select count(*) from w) - (select count(*) from o) into n, fresh;
  end if;
end $$;

-- Ночная уборка: переходы старше 400 дней (их дни уже сложены), рабочие строки счёта, соль дня
create or replace function public._link_tidy() returns void language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare d date := public._link_since();
begin
  if exists (select 1 from public._link_roll r where r.upto >= d - 1) then delete from public.link_clicks c where c.at < d::timestamp at time zone 'Asia/Tashkent'; end if;
  delete from public.link_clicks c using public.link_places m, public.links l where c.place = m.n and l.id = m.link_id and (m.erased or l.erased);
  delete from public.link_days c using public.link_places m, public.links l where c.place = m.n and l.id = m.link_id and (m.erased or l.erased);
  delete from public._link_gaps z where z.b < now() - interval '400 days';
  delete from public._link_seen z where z.at < now() - case when z.keep then interval '400 days' else interval '26 hours' end;
  delete from public._link_counts z where z.h < now() - interval '26 hours';
  delete from public._link_salts z where z.day < (now() at time zone 'Asia/Tashkent')::date - 1;
end $$;

-- Сложить прошедшие дни. Каждую ночь в 00:10 по Ташкенту; повторный вызов ничего не портит
create or replace function public.link_roll() returns integer language plpgsql volatile security definer set search_path = public, pg_temp set work_mem = '32MB' set plan_cache_mode = 'force_custom_plan' as $$
declare t date := (now() at time zone 'Asia/Tashkent')::date; f date; ns integer[]; k integer := 0;
begin
  if not pg_try_advisory_xact_lock(hashtext('link_roll')) then return 0; end if;
  select r.upto + 1 into f from public._link_roll r;
  if f is null then select (min(c.at) at time zone 'Asia/Tashkent')::date into f from public.link_clicks c; end if;
  if f < t then
    select coalesce(array_agg(distinct c.place), '{}') into ns from public.link_clicks c where c.at >= (f)::timestamp at time zone 'Asia/Tashkent' and c.at < (t)::timestamp at time zone 'Asia/Tashkent';
    insert into public.link_days (place, day, k, hours, src, dev, city) select * from public._link_raw(ns, f, t - 1, '{}') on conflict (place, day) do update set k = excluded.k, hours = excluded.hours, src = excluded.src, dev = excluded.dev, city = excluded.city;
    get diagnostics k = row_count;
    insert into public._link_roll (one, upto) values (true, t - 1) on conflict (one) do update set upto = excluded.upto;
  end if;
  perform public._link_tidy();
  return k;
end $$;


-- Выводы из таблицы «день недели × час». l и q — по 168 чисел (понедельник 0 ч, понедельник 1 ч, …): переходы по ссылке и с QR.
-- p_from, p_to — дни, когда считать было что: от создания первой ссылки выборки или начала периода до его конца.
-- Сегодняшний день сюда не входит: он ещё не кончился, и в среднем этот день недели выглядел бы слабее. Убирает его тот, кто зовёт (_link_less).
-- ЧЕСТНОСТЬ. Дни недели сравниваем по СРЕДНЕМУ за такой день, а не по сумме: в 30 днях пятниц может быть пять, а вторников четыре.
-- Мало данных — не выводы, а enough:false: меньше 100 переходов (why:'clicks') или меньше 14 дней (why:'days'). Пик отдельно по ссылкам
-- и отдельно по QR — только если у этой половины не меньше 30 переходов.
-- window — два часа подряд с самым большим средним: weekday 1–7 (понедельник — 1), hour — начало, n — сколько всего, avg — в среднем за день;
-- weekday — лучший день; evening — доля 17:00–22:00 в процентах; peak — лучшие два часа суток по ссылкам и по QR;
-- quiet — самый длинный тихий отрезок суток {from, to}: каждый его час слабее четверти среднего часа. to меньше from — через полночь.
create or replace function public._link_insights(l bigint[], q bigint[], p_from date, p_to date) returns jsonb
language plpgsql immutable set search_path = public, pg_temp as $$
declare dn integer[]; tot bigint := 0; hl bigint[] := array_fill(0::bigint, array[24]); hq bigint[] := hl; wd bigint[] := array_fill(0::bigint, array[7]); k bigint; av numeric; best numeric := -1; bw int; bh int; bn bigint;
  dbest numeric := -1; dw int; ev bigint := 0; sl bigint := 0; sq bigint := 0; pl int; pq int; m bigint; run int; qlen int := 0; qfrom int; days int := greatest(p_to - p_from + 1, 0); r jsonb;
begin
  select array_agg((select count(*)::int from generate_series(0, days - 1) i where extract(isodow from p_from + i)::int = w) order by w) into dn from generate_series(1, 7) w;
  for w in 0..6 loop for h in 0..23 loop
    k := l[w * 24 + h + 1] + q[w * 24 + h + 1]; tot := tot + k; wd[w + 1] := wd[w + 1] + k; hl[h + 1] := hl[h + 1] + l[w * 24 + h + 1]; hq[h + 1] := hq[h + 1] + q[w * 24 + h + 1];
    if h between 17 and 21 then ev := ev + k; end if;
    if h < 23 and dn[w + 1] > 0 then m := k + l[w * 24 + h + 2] + q[w * 24 + h + 2]; av := m::numeric / dn[w + 1]; if av > best then best := av; bw := w + 1; bh := h; bn := m; end if; end if;
  end loop; if dn[w + 1] > 0 and wd[w + 1]::numeric / dn[w + 1] > dbest then dbest := wd[w + 1]::numeric / dn[w + 1]; dw := w + 1; end if; end loop;
  r := jsonb_build_object('weekday_days', to_jsonb(dn), 'enough', tot >= 100 and days >= 14, 'clicks', tot, 'days', days, 'need', jsonb_build_object('clicks', 100, 'days', 14));
  if tot < 100 then return r || '{"why":"clicks"}'; elsif days < 14 then return r || '{"why":"days"}'; end if;
  select sum(x), sum(y) into sl, sq from unnest(hl, hq) z(x, y); m := -1; k := -1;
  for h in 1..23 loop if hl[h] + hl[h + 1] > m then m := hl[h] + hl[h + 1]; pl := h - 1; end if; if hq[h] + hq[h + 1] > k then k := hq[h] + hq[h + 1]; pq := h - 1; end if; end loop;
  for s in 0..23 loop run := 0; while run < 23 and (hl[(s + run) % 24 + 1] + hq[(s + run) % 24 + 1]) * 96 < tot loop run := run + 1; end loop; if run > qlen then qlen := run; qfrom := s; end if; end loop;
  return r || jsonb_build_object('window', jsonb_build_object('weekday', bw, 'hour', bh, 'n', bn, 'avg', round(best, 1)), 'weekday', jsonb_build_object('weekday', dw, 'n', wd[dw], 'avg', round(dbest, 1)),
    'evening', round(ev * 100.0 / tot)::int, 'peak', jsonb_build_object('link', case when sl >= 30 then jsonb_build_object('hour', pl, 'n', m) end, 'qr', case when sq >= 30 then jsonb_build_object('hour', pq, 'n', k) end),
    'quiet', case when qlen >= 2 then jsonb_build_object('from', qfrom, 'to', (qfrom + qlen) % 24) end);
end $$;

-- вычесть из 168 чисел один день: h — его 24 часа (null — переходов не было)
create or replace function public._link_less(a bigint[], h bigint[], d date) returns bigint[] language sql immutable set search_path = public, pg_temp as $$
  select case when h is null then a else (select array_agg(x - case when (i - 1) / 24 = extract(isodow from d)::int - 1 then coalesce(h[(i - 1) % 24 + 1], 0) else 0 end order by i) from unnest(a) with ordinality z(x, i)) end $$;

-- 168 чисел → семь строк по 24
create or replace function public._link_rows(a bigint[]) returns jsonb language sql immutable set search_path = public, pg_temp as $$
  select jsonb_agg(to_jsonb(a[w * 24 + 1 : w * 24 + 24]) order by w) from generate_series(0, 6) w $$;

-- Итоги выборки. Отбор: only, source, device, city — ключи из options. sources, devices и cities каждая складываются ровно в clicks: переходы без города — строка с пустым k,
-- города после пятидесятого — одно число cities_more. partial — с этим отбором часть периода старше 400 дней, её переходов уже нет. skipped — сколько переходов за период
-- не посчитали сверх потолка, gaps — когда служба счёта молчала (оба — только сотрудникам). people = fresh (новые) + back (вернулись); null — период длиннее, чем хранятся переходы.
-- prev — было в прошлом периоде (prev_from … prev_to, сегодняшний день — до этого же часа), growth — рост в процентах; когда их нет, см. «РОСТ» в начале файла.
create or replace function public.link_stats(p jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp set work_mem = '32MB' set plan_cache_mode = 'force_custom_plan' as $$
declare s record; ns integer[]; r jsonb; o jsonb; born date; ml bigint[]; mq bigint[]; tl bigint[]; tq bigint[]; t date := (now() at time zone 'Asia/Tashkent')::date; was bigint; ppl record;
begin
  select * into s from public._link_span(p); ns := public._link_ns(p); select min(z.born) into born from public._link_scope(p) z;
  select public._link_prev(p, sum(w.k)::bigint, born) into was from public._link_was(ns, p) w; select * into ppl from public._link_new(ns, public._link_ns(p - 'source'), s.d1, s.d2, p);
  with d as materialized (select x.day, x.k, x.hours, x.src, x.dev, x.city, m.kind = 'qr' as qr, m.main, m.name from public._link_daily(ns, s.d1, s.d2, p) x join public.link_places m on m.n = x.place),
  hh as materialized (select day, qr, sum(k)::bigint k, array[sum(hours[1]),sum(hours[2]),sum(hours[3]),sum(hours[4]),sum(hours[5]),sum(hours[6]),sum(hours[7]),sum(hours[8]),sum(hours[9]),sum(hours[10]),sum(hours[11]),sum(hours[12]),sum(hours[13]),sum(hours[14]),sum(hours[15]),sum(hours[16]),sum(hours[17]),sum(hours[18]),sum(hours[19]),sum(hours[20]),sum(hours[21]),sum(hours[22]),sum(hours[23]),sum(hours[24])]::bigint[] h from d group by 1, 2),
  wk as materialized (select extract(isodow from day)::int - 1 as w, qr, array[sum(h[1]),sum(h[2]),sum(h[3]),sum(h[4]),sum(h[5]),sum(h[6]),sum(h[7]),sum(h[8]),sum(h[9]),sum(h[10]),sum(h[11]),sum(h[12]),sum(h[13]),sum(h[14]),sum(h[15]),sum(h[16]),sum(h[17]),sum(h[18]),sum(h[19]),sum(h[20]),sum(h[21]),sum(h[22]),sum(h[23]),sum(h[24])]::bigint[] h from hh group by 1, 2),
  mx as (select array_agg(coalesce(a.h[i % 24 + 1], 0) order by i) l, array_agg(coalesce(b.h[i % 24 + 1], 0) order by i) q from generate_series(0, 167) i left join wk a on a.w = i / 24 and not a.qr left join wk b on b.w = i / 24 and b.qr),
  sr as (select z.key, sum(z.n)::bigint n from (select 'qr' as key, sum(k) n from d where qr having sum(k) > 0 union all select 'p:' || name, sum(k) from d where not qr and not main group by 1 union all select e.key, sum(e.value::bigint) from d, jsonb_each_text(d.src) e where d.main and not d.qr group by 1) z group by 1),
  dv as (select e.key, sum(e.value::bigint)::bigint n from d, jsonb_each_text(d.dev) e group by 1),
  ca as materialized (select case when e.key like '%|' then '|' else e.key end as key, sum(e.value::bigint)::bigint n from d, jsonb_each_text(d.city) e group by 1),
  ct as (select * from ca where key <> '|' order by n desc, key limit 50)
  select jsonb_build_object('clicks', (select coalesce(sum(k), 0) from hh), 'qr', (select coalesce(sum(k), 0) from hh where qr),
    'series', (select jsonb_agg(jsonb_build_object('d', q.d, 'l', coalesce(a.k, 0), 'q', coalesce(b.k, 0)) order by q.d) from (select s.d1 + i as d from generate_series(0, s.days - 1) i) q left join hh a on a.day = q.d and not a.qr left join hh b on b.day = q.d and b.qr),
    'sources', (select coalesce(jsonb_agg(jsonb_build_object('k', key, 'n', n) order by n desc, key), '[]') from sr), 'devices', (select coalesce(jsonb_agg(jsonb_build_object('k', key, 'n', n) order by n desc, key), '[]') from dv),
    'cities', (select coalesce(jsonb_agg(jsonb_build_object('k', split_part(key, '|', 2), 'cc', nullif(split_part(key, '|', 1), ''), 'n', n) order by n desc, key), '[]') from (select * from ct union all select * from ca where key = '|') c),
    'cities_more', (select coalesce(sum(n), 0) from ca where key <> '|') - (select coalesce(sum(n), 0) from ct)), mx.l, mx.q, (select h from hh where day = t and not qr), (select h from hh where day = t and qr) into r, ml, mq, tl, tq from mx;
  r := r || jsonb_build_object('from', s.d1, 'to', s.d2, 'days', s.days, 'people', ppl.n, 'fresh', ppl.fresh, 'back', ppl.n - ppl.fresh, 'prev', was, 'growth', public._link_growth((r->>'clicks')::bigint, was), 'prev_from', s.d1 - s.days, 'prev_to', s.d1 - 1, 'partial', public._link_raw_only(p) and s.d1 < public._link_since(),
    'skipped', case when public.can_view('monitoring') then (select coalesce(sum(k.n), 0) from public._link_skips k where k.place = any (ns) and k.day between s.d1 and s.d2) end,
    'gaps', case when public.can_view('monitoring') then (select coalesce(jsonb_agg(jsonb_build_object('a', g.a, 'b', g.b) order by g.a), '[]') from public._link_gaps g where g.b >= s.a and g.a < s.b) end,
    'matrix', jsonb_build_object('link', public._link_rows(ml), 'qr', public._link_rows(mq)),
    'weekdays', (select jsonb_agg((select sum(ml[w * 24 + h] + mq[w * 24 + h]) from generate_series(1, 24) h) order by w) from generate_series(0, 6) w),
    'hours', (select jsonb_agg((select sum(ml[w * 24 + h] + mq[w * 24 + h]) from generate_series(0, 6) w) order by h) from generate_series(1, 24) h),
    'insights', public._link_insights(public._link_less(ml, tl, t), public._link_less(mq, tq, t), greatest(s.d1, coalesce(born, s.d1)), least(s.d2, t - 1)));
  if num_nonnulls(public._link_vals(p, 'source'), public._link_vals(p, 'device'), public._link_vals(p, 'city')) = 0 then o := jsonb_build_object('sources', r->'sources', 'devices', r->'devices', 'cities', r->'cities', 'cities_more', r->'cities_more');
  else o := public.link_stats(p - 'source' - 'device' - 'city')->'options'; end if;      -- в списках отбора — всё, что было за период, а не остаток после отбора
  return r || jsonb_build_object('options', o);
end $$;

-- столбики периода: восемь частей; у короткого — по дню; у одного дня — по три часа
create or replace function public._link_bar(p_day date, d1 date, days integer) returns integer language sql immutable as $$ select case when days >= 8 then (p_day - d1) * 8 / days else p_day - d1 end $$;
create or replace function public._link_spark(b bigint[], days integer) returns jsonb language sql immutable as $$ select jsonb_agg(coalesce(b[i], 0) order by i) from generate_series(1, case when days = 1 then 8 else least(days, 8) end) i $$;

-- цифры по местам: сейчас, раньше, столбики. Основа списков ниже
create or replace function public._link_cells(p jsonb, p_ns integer[]) returns table (place integer, cur bigint, was bigint, bars bigint[])
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare s record;
begin
  select * into s from public._link_span(p);
  return query with x as (select y.place, case when s.days = 1 then e.o - 1 else public._link_bar(y.day, s.d1, s.days) end as b, sum(case when s.days = 1 then e.v else y.k end)::bigint k
         from public._link_daily(p_ns, s.d1, s.d2, p) y left join lateral (select (z.i + 2) / 3 as o, sum(y.hours[z.i]) v from generate_series(1, 24) z(i) where s.days = 1 group by 1) e on true group by 1, 2),
  c as (select x.place, sum(x.k)::bigint k, array[sum(x.k) filter (where x.b = 0), sum(x.k) filter (where x.b = 1), sum(x.k) filter (where x.b = 2), sum(x.k) filter (where x.b = 3), sum(x.k) filter (where x.b = 4), sum(x.k) filter (where x.b = 5), sum(x.k) filter (where x.b = 6), sum(x.k) filter (where x.b = 7)]::bigint[] b from x group by 1),
  w as (select z.place, z.k from public._link_was(p_ns, p) z)
  select coalesce(c.place, w.place), coalesce(c.k, 0), coalesce(w.k, 0), c.b from c full join w on w.place = c.place;
end $$;

-- Список ссылок и QR-кодов (kind) с цифрами; places — места ссылки, у QR-кода — он сам: одно место с тем же именем и дизайном. Дизайн и правка — только сотрудникам; клиент видит цифры.
-- over — у ссылки или места за последние 7 дней было подозрительно много переходов: {at, why: many|ip}, иначе null; skipped — сколько из них за период не посчитано. Клиенту не показываем.
-- own — переходы по самой ссылке, без мест. own + places = clicks: удалённые места — одной строкой без id (gone). Так же и список: удалённые ссылки — последней строкой, kind gone.
create or replace function public.link_list(p jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp set work_mem = '32MB' set plan_cache_mode = 'force_custom_plan' as $$
declare s record; ns integer[] := public._link_ns(p); r jsonb; staff boolean := public.can_view('monitoring'); known boolean;
begin
  select * into s from public._link_span(p); known := s.d1 >= public._link_since();
  with sc as materialized (select * from public._link_scope(p)), ce as materialized (select * from public._link_cells(p, ns)),
  pm as materialized (select * from public._link_people('ml', ns, s.d1, s.d2, p)),
  t as materialized (select sc.link_id, sc.project_id, min(sc.born) born, coalesce(sum(ce.cur) filter (where sc.main), 0)::bigint own, coalesce(sum(ce.cur) filter (where sc.gone), 0)::bigint lost, coalesce(sum(ce.cur), 0)::bigint cur, coalesce(sum(ce.was), 0)::bigint was, coalesce(sum(ce.cur) filter (where sc.kind = 'qr'), 0)::bigint qr,
         array[sum(ce.bars[1]), sum(ce.bars[2]), sum(ce.bars[3]), sum(ce.bars[4]), sum(ce.bars[5]), sum(ce.bars[6]), sum(ce.bars[7]), sum(ce.bars[8])]::bigint[] bars from sc left join ce on ce.place = sc.n where not sc.dead group by 1, 2),
  ov as materialized (select distinct on (sc.link_id) sc.link_id, jsonb_build_object('at', m.over_at, 'why', m.over_why) a from sc join public.link_places m on m.n = sc.n where staff and m.over_at > now() - interval '7 days' order by sc.link_id, m.over_at desc),
  ps as materialized (select sc.link_id, jsonb_agg(jsonb_build_object('id', m.id, 'code', m.code, 'kind', m.kind, 'name', case when m.main then sc.lname else m.name end, 'url', m.url, 'paused', m.paused, 'created_at', m.created_at,
          'design', case when staff and m.kind = 'qr' then m.design end, 'clicks', coalesce(ce.cur, 0), 'prev', public._link_prev(p, ce.was, (m.created_at at time zone 'Asia/Tashkent')::date), 'growth', public._link_growth(coalesce(ce.cur, 0), public._link_prev(p, ce.was, (m.created_at at time zone 'Asia/Tashkent')::date)), 'people', case when known then coalesce(pm.n, 0) end,
          'over', case when staff and m.over_at > now() - interval '7 days' then jsonb_build_object('at', m.over_at, 'why', m.over_why) end) order by coalesce(ce.cur, 0) desc, m.created_at, m.n) a
          from sc join public.link_places m on m.n = sc.n left join ce on ce.place = sc.n left join pm on pm.key = 'm:' || sc.n where (not sc.main or sc.kind = 'qr') and not sc.gone group by 1),
  dd as (select coalesce(sum(ce.cur), 0)::bigint cur, sum(ce.was)::bigint was, coalesce(sum(ce.cur) filter (where sc.kind = 'qr'), 0)::bigint qr, min(sc.born) born, coalesce(array_agg(sc.n), '{}') ns,
         array[sum(ce.bars[1]), sum(ce.bars[2]), sum(ce.bars[3]), sum(ce.bars[4]), sum(ce.bars[5]), sum(ce.bars[6]), sum(ce.bars[7]), sum(ce.bars[8])]::bigint[] bars from sc join ce on ce.place = sc.n where sc.dead),
  ed as materialized (select x.project_id, staff and public._link_can_edit(x.project_id) ok from (select distinct project_id from sc) x)
  select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'project', l.project_id, 'kind', mn.kind, 'name', l.name, 'url', l.url, 'code', mn.code, 'paused', l.paused, 'labels', l.labels, 'expires_at', l.expires_at, 'after_url', l.after_url,
      'ended', coalesce(l.expires_at <= now(), false), 'created_at', l.created_at, 'can', ed.ok, 'clicks', t.cur, 'own', case when mn.kind = 'link' then t.own end, 'qr', t.qr, 'prev', public._link_prev(p, t.was, t.born), 'growth', public._link_growth(t.cur, public._link_prev(p, t.was, t.born)), 'people', case when known then coalesce(pl.n, 0) end,
      'spark', public._link_spark(t.bars, s.days), 'over', ov.a, 'skipped', case when staff then (select coalesce(sum(k.n), 0) from public._link_skips k join sc on sc.n = k.place where sc.link_id = l.id and k.day between s.d1 and s.d2) end,
      'places', coalesce(ps.a, '[]') || case when t.lost > 0 then jsonb_build_array(jsonb_build_object('id', null, 'gone', true, 'kind', 'link', 'name', null, 'clicks', t.lost)) else '[]' end) order by t.cur desc, l.created_at desc, l.id), '[]') || (select case when dd.cur > 0 or dd.was > 0 then jsonb_build_array(jsonb_build_object('id', null, 'gone', true, 'kind', 'gone', 'name', null, 'clicks', dd.cur, 'qr', dd.qr, 'can', false,
      'prev', public._link_prev(p, dd.was, dd.born), 'growth', public._link_growth(dd.cur, public._link_prev(p, dd.was, dd.born)), 'people', (select z.n from public._link_new(dd.ns, dd.ns, s.d1, s.d2, p) z), 'spark', public._link_spark(dd.bars, s.days), 'places', '[]'::jsonb)) else '[]' end from dd) into r
    from t join public.links l on l.id = t.link_id join public.link_places mn on mn.link_id = l.id and mn.main join ed on ed.project_id is not distinct from l.project_id left join ps on ps.link_id = l.id left join ov on ov.link_id = l.id left join pm pl on pl.key = 'l:' || l.id;
  return r;
end $$;

-- Раздел агентства: проекты с цифрами, лучшие ссылки, группы. p.group — только проекты группы.
create or replace function public.link_projects(p jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp set work_mem = '32MB' set plan_cache_mode = 'force_custom_plan' as $$
declare s record; ids uuid[]; q jsonb := p - 'project' - 'links' - 'places' - 'agency'; ns integer[]; r jsonb;
begin
  if not public.can_view('monitoring') then return jsonb_build_object('projects', '[]'::jsonb, 'top', '[]'::jsonb, 'groups', '[]'::jsonb); end if;
  if p ? 'group' then ids := public._link_group_projects((p->>'group')::uuid); elsif p ? 'projects' then select coalesce(array_agg(x::uuid), '{}') into ids from jsonb_array_elements_text(p->'projects') x; end if;
  select * into s from public._link_span(p); ns := public._link_ns(q);
  with sc as materialized (select * from public._link_scope(q)), ce as materialized (select * from public._link_cells(q, ns)), pp as materialized (select * from public._link_people('p', ns, s.d1, s.d2, q)),
  c as materialized (select sc.project_id, min(sc.born) born, count(distinct sc.link_id) filter (where sc.kind = 'link' and not sc.dead) links, count(*) filter (where sc.kind = 'qr' and not sc.dead) qrs, coalesce(sum(ce.cur), 0)::bigint cur, coalesce(sum(ce.was), 0)::bigint was, coalesce(sum(ce.cur) filter (where sc.kind = 'qr'), 0)::bigint qr,
         array[sum(ce.bars[1]), sum(ce.bars[2]), sum(ce.bars[3]), sum(ce.bars[4]), sum(ce.bars[5]), sum(ce.bars[6]), sum(ce.bars[7]), sum(ce.bars[8])]::bigint[] bars from sc left join ce on ce.place = sc.n group by 1)
  select jsonb_build_object(
    'projects', (select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'name', v.name, 'logo', v.logo, 'logo_url', v.logo_url, 'category', v.category, 'lead', v.lead_id, 'status', v.status, 'links', coalesce(c.links, 0), 'qrs', coalesce(c.qrs, 0),
        'clicks', coalesce(c.cur, 0), 'qr', coalesce(c.qr, 0), 'prev', public._link_prev(q, c.was, c.born), 'growth', public._link_growth(coalesce(c.cur, 0), public._link_prev(q, c.was, c.born)), 'people', case when s.d1 >= public._link_since() then coalesce(pp.n, 0) end, 'spark', public._link_spark(c.bars, s.days)) order by coalesce(c.cur, 0) desc, v.name, v.id), '[]')
        from public._link_projects_visible() v left join c on c.project_id = v.id left join pp on pp.key = 'p:' || v.id where (ids is null or v.id = any (ids)) and (v.status = 'active' or c.links + c.qrs + c.cur > 0)),
    'top', (select coalesce(jsonb_agg(jsonb_build_object('id', z.link_id, 'kind', z.kind, 'name', z.lname, 'project', z.project_id, 'clicks', z.k) order by z.k desc, z.link_id), '[]')
              from (select sc.link_id, sc.lname, sc.project_id, max(sc.kind) as kind, sum(ce.cur)::bigint k from ce join sc on sc.n = ce.place and not sc.dead group by 1, 2, 3 having sum(ce.cur) > 0 order by k desc, 1 limit 5) z),
    'groups', public.link_groups_get()) into r;
  return r;
end $$;

-- Сравнение: {kind: 'link' | 'place' | 'project', ids: [до пяти]} и тот же период с отбором. Порядок — как в ids.
-- Лучший день и время — в insights каждой строки, по тем же честным правилам. per_day — в среднем за полный день с тех пор, как ссылка есть: сегодняшний ещё идёт, и в среднее не входит.
create or replace function public.link_compare(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp set work_mem = '32MB' set plan_cache_mode = 'force_custom_plan' as $$
declare s record; t0 date := (now() at time zone 'Asia/Tashkent')::date; knd text := coalesce(p->>'kind', 'link'); flt jsonb; ns integer[]; r jsonb;
begin
  if knd not in ('link', 'place', 'project') or jsonb_typeof(p->'ids') is distinct from 'array' or jsonb_array_length(p->'ids') not between 1 and 5 then raise exception 'link:compare'; end if;
  flt := (p - 'kind' - 'ids' - 'project' - 'group' - 'agency' - 'links' - 'places' - 'projects') || jsonb_build_object(knd || 's', p->'ids'); select * into s from public._link_span(p); ns := public._link_ns(flt);
  with sc as materialized (select z.*, case knd when 'link' then z.link_id when 'place' then z.place_id else z.project_id end as item from public._link_scope(flt) z),
  d as materialized (select sc.item, sc.kind = 'qr' as qr, sc.main, sc.pname, sc.lname, x.day, x.k, x.hours, x.src from public._link_daily(ns, s.d1, s.d2, flt) x join sc on sc.n = x.place),
  w as (select sc.item, sum(z.k)::bigint k from public._link_was(ns, flt) z join sc on sc.n = z.place group by 1),
  pe as (select * from public._link_people(case knd when 'link' then 'l' when 'place' then 'm' else 'p' end, ns, s.d1, s.d2, flt)),
  t as (select item, sum(k)::bigint k, coalesce(sum(k) filter (where qr), 0)::bigint qr from d group by 1),
  dd as materialized (select item, day, sum(k)::bigint k from d group by 1, 2),
  wk as materialized (select item, extract(isodow from day)::int - 1 as w, qr, array[sum(hours[1]),sum(hours[2]),sum(hours[3]),sum(hours[4]),sum(hours[5]),sum(hours[6]),sum(hours[7]),sum(hours[8]),sum(hours[9]),sum(hours[10]),sum(hours[11]),sum(hours[12]),sum(hours[13]),sum(hours[14]),sum(hours[15]),sum(hours[16]),sum(hours[17]),sum(hours[18]),sum(hours[19]),sum(hours[20]),sum(hours[21]),sum(hours[22]),sum(hours[23]),sum(hours[24])]::bigint[] h from d group by 1, 2, 3),
  td as (select item, qr, array[sum(hours[1]),sum(hours[2]),sum(hours[3]),sum(hours[4]),sum(hours[5]),sum(hours[6]),sum(hours[7]),sum(hours[8]),sum(hours[9]),sum(hours[10]),sum(hours[11]),sum(hours[12]),sum(hours[13]),sum(hours[14]),sum(hours[15]),sum(hours[16]),sum(hours[17]),sum(hours[18]),sum(hours[19]),sum(hours[20]),sum(hours[21]),sum(hours[22]),sum(hours[23]),sum(hours[24])]::bigint[] h from d where day = t0 group by 1, 2),
  sp as (select distinct on (z.item) z.item, z.key from (select item, case when qr then 'qr' else 'p:' || pname end as key, k::bigint n from d where qr or not main union all select d.item, e.key, e.value::bigint from d, jsonb_each_text(d.src) e where d.main and not d.qr) z group by 1, 2 order by z.item, sum(z.n) desc, z.key),
  bl as (select distinct on (item) item, lname from d group by 1, 2 order by item, sum(k) desc, lname),
  i as (select distinct on (e.o) e.o, sc.item as id, sc.n, case knd when 'link' then sc.lname when 'place' then coalesce(nullif(sc.pname, ''), sc.lname) else pr.name end as name, case knd when 'place' then sc.lname when 'link' then case when sc.kind = 'qr' and sc.main then ln.url else pr.name end end as sub, sc.kind,
               case knd when 'project' then null else m.code end as code, (select min(z.born) from sc z where z.item = sc.item) as born
          from jsonb_array_elements_text(p->'ids') with ordinality e(id, o) join sc on sc.item::text = e.id left join public.projects pr on pr.id = sc.project_id join public.link_places m on m.n = sc.n join public.links ln on ln.id = sc.link_id order by e.o, sc.main desc, sc.n),
  mx as (select i.id, array_agg(coalesce(a.h[u % 24 + 1], 0) order by u) l, array_agg(coalesce(b.h[u % 24 + 1], 0) order by u) q from i cross join generate_series(0, 167) u left join wk a on a.item = i.id and a.w = u / 24 and not a.qr left join wk b on b.item = i.id and b.w = u / 24 and b.qr group by i.id)
  select jsonb_build_object('from', s.d1, 'to', s.d2, 'days', s.days, 'items', coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'kind', case when knd <> 'project' then i.kind end, 'name', i.name, 'sub', i.sub, 'code', i.code,
      'clicks', coalesce(t.k, 0), 'people', case when s.d1 >= public._link_since() then coalesce(pe.n, 0) end, 'qr', coalesce(t.qr, 0), 'prev', public._link_prev(flt, w.k, i.born), 'growth', public._link_growth(coalesce(t.k, 0), public._link_prev(flt, w.k, i.born)), 'per_day', round((coalesce(t.k, 0) - case when greatest(s.d1, i.born) < t0 then coalesce((select dd.k from dd where dd.item = i.id and dd.day = t0), 0) else 0 end)::numeric / greatest(least(s.d2, t0 - 1) - greatest(s.d1, i.born) + 1, 1), 1),
      'series', (select jsonb_agg(coalesce(dd.k, 0) order by n) from generate_series(0, s.days - 1) n left join dd on dd.item = i.id and dd.day = s.d1 + n),
      'best', jsonb_build_object('spot', sp.key, 'link', bl.lname), 'insights', public._link_insights(public._link_less(mx.l, (select td.h from td where td.item = i.id and not td.qr), t0), public._link_less(mx.q, (select td.h from td where td.item = i.id and td.qr), t0), greatest(s.d1, i.born), least(s.d2, t0 - 1))) order by i.o), '[]')) into r
    from i join mx on mx.id = i.id left join t on t.item = i.id left join w on w.item = i.id left join sp on sp.item = i.id left join bl on bl.item = i.id
    left join pe on pe.key = case knd when 'link' then 'l:' || i.id when 'place' then 'm:' || i.n else 'p:' || i.id end;
  return r;
end $$;

-- ─── живой сигнал ────────────────────────────────────────────────────────
-- Кому виден колокольчик: ровно тем, кому видны цифры
create or replace function public.link_pulse_see(p_agency uuid, p_project uuid) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select case when p.role::text in ('agency_owner', 'member') then p.agency_id = p_agency and public.can_view('monitoring') and (p_project is null or public.rls_scope_all() or p_project = any (public.rls_member_projects()))
      when p.role::text = 'client' then exists (select 1 from public.projects pr where pr.id = p_project and pr.client_id = p.id and pr.client_views->>'monitoring' = 'on') else false end
     from public.profiles p where p.id = auth.uid() and p.archived_at is null), false) $$;
drop policy if exists link_pulse_read on public.link_pulse;
create policy link_pulse_read on public.link_pulse for select to authenticated using (public.link_pulse_see(agency_id, project_id));
grant select on public.link_pulse to authenticated;
-- не чаще раза в 2 секунды на строку; занята соседним переходом — не ждём: он и позвонит
create or replace function public._link_ring(p_agency uuid, p_project uuid) returns void language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin
  update public.link_pulse u set at = clock_timestamp(), n = u.n + 1
   where u.id = (select x.id from public.link_pulse x where x.agency_id = p_agency and x.project_id is not distinct from p_project and x.at < clock_timestamp() - interval '2 seconds' for update skip locked);
  if not found and not exists (select 1 from public.link_pulse x where x.agency_id = p_agency and x.project_id is not distinct from p_project) then
    insert into public.link_pulse (agency_id, project_id) values (p_agency, p_project) on conflict do nothing; end if;
end $$;
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'link_pulse') then
    alter publication supabase_realtime add table public.link_pulse;
  end if;
end $$;

-- ─── правка ──────────────────────────────────────────────────────────────
-- Ошибки для кабинета — словами: link:denied, link:name, link:url:<почему>, link:after:<почему>, link:code:<bad|busy>, link:place, link:design, link:gone
create or replace function public._link_url_take(p_url text, p_word text) returns text language plpgsql immutable set search_path = public, pg_temp as $$
declare u text := public._link_url_norm(p_url); w text := public._link_url_bad(u);
begin if w is not null then raise exception 'link:%:%', p_word, w; end if; return u; end $$;

create or replace function public._link_design_take(d jsonb) returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if d is null or d = 'null'::jsonb then return '{}'; end if;
  if jsonb_typeof(d) <> 'object' or pg_column_size(d) > 8192 then raise exception 'link:design'; end if;
  if coalesce(d->>'logo', '') not in ('', 'project') and not coalesce(public.img_own_url(d->>'logo'), false) and d->>'logo' !~ '^/?([a-z0-9_-]+/)*[a-z0-9_-]+\.(png|jpg|jpeg|webp|svg)$' then raise exception 'link:design'; end if;      -- картинка — только из нашего хранилища или файл самого сайта; project — логотип проекта, его подставит кабинет
  return d;
end $$;

create or replace function public._link_place_put(p_link uuid, p jsonb) returns uuid language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare m public.link_places; root text; c text; nm text := left(btrim(regexp_replace(coalesce(p->>'name', ''), '\s+', ' ', 'g')), 80);
begin
  if p->>'kind' = 'qr' or exists (select 1 from public.link_places z where z.link_id = p_link and z.main and z.kind = 'qr') then raise exception 'link:place'; end if;      -- QR-код — сам по себе: ни местом ссылки, ни с местами внутри он не бывает
  if p ? 'id' then
    select * into m from public.link_places where id = (p->>'id')::uuid and link_id = p_link and deleted_at is null for update;
    if not found then raise exception 'link:gone'; end if;
    if p ? 'name' and nm = '' and not m.main then raise exception 'link:place'; end if;
    update public.link_places set name = case when p ? 'name' and not main then nm else name end,
        url = case when main or not p ? 'url' then url when nullif(btrim(coalesce(p->>'url', '')), '') is null then null else public._link_url_take(p->>'url', 'url') end,
        paused = case when main then paused else coalesce((p->>'paused')::boolean, paused) end where id = m.id;
    return m.id;
  end if;
  if nm = '' then raise exception 'link:place'; end if;
  select code into root from public.link_places where link_id = p_link and main;
  loop c := root || '.' || public._link_rand(3); exit when not public._link_code_busy(c); end loop;
  insert into public.link_places (link_id, code, kind, name, url, paused, created_by)
  values (p_link, c, 'link', nm, case when nullif(btrim(coalesce(p->>'url', '')), '') is not null then public._link_url_take(p->>'url', 'url') end,
          coalesce((p->>'paused')::boolean, false), auth.uid()) returning id into m.id;
  return m.id;
end $$;

-- Создать или поправить ссылку вместе с местами — одним действием. Нет id — новая: {project?, name, url, code?, labels?, expires_at?, after_url?, places?: [{name, url?}]}.
-- QR-код — то же самое с kind: 'qr' и design вместо places: {project?, kind: 'qr', name, url, design}. Вид потом не меняется.
-- Есть id — меняется только то, что прислано. Код после создания не меняется: он уже может быть напечатан.
create or replace function public.link_save(p jsonb) returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare l public.links; ag uuid := public.my_agency(); prj uuid := nullif(p->>'project', '')::uuid; nm text := left(btrim(regexp_replace(coalesce(p->>'name', ''), '\s+', ' ', 'g')), 120); c text; x jsonb;
begin
  if p ? 'id' then
    select v.* into l from public._links_visible() v where v.id = (p->>'id')::uuid; if not found then raise exception 'link:gone'; end if;
    if not public._link_can_edit(l.project_id) or (p ? 'project' and not public._link_can_edit(prj)) then raise exception 'link:denied' using errcode = '42501'; end if;
    if p ? 'name' and nm = '' then raise exception 'link:name'; end if;
    update public.links set name = case when p ? 'name' then nm else name end, project_id = case when p ? 'project' then prj else project_id end,
        url = case when p ? 'url' then public._link_url_take(p->>'url', 'url') else url end, labels = coalesce((p->>'labels')::boolean, labels), paused = coalesce((p->>'paused')::boolean, paused),
        expires_at = case when p ? 'expires_at' then nullif(p->>'expires_at', '')::timestamptz else expires_at end,
        after_url = case when not p ? 'after_url' then after_url when nullif(btrim(coalesce(p->>'after_url', '')), '') is null then null else public._link_url_take(p->>'after_url', 'after') end,
        updated_at = now() where id = l.id returning * into l;
    if p ? 'design' then update public.link_places set design = public._link_design_take(p->'design') where link_id = l.id and main and kind = 'qr'; if not found then raise exception 'link:design'; end if; end if;
  else
    if not public._link_can_edit(prj) then raise exception 'link:denied' using errcode = '42501'; end if;
    if nm = '' then raise exception 'link:name'; end if;
    c := lower(btrim(coalesce(p->>'code', '')));
    if c <> '' then
      if c !~ '^[a-z0-9][a-z0-9-]{0,38}[a-z0-9]$' then raise exception 'link:code:bad'; end if;
      if public._link_code_busy(c) then raise exception 'link:code:busy'; end if;
    else c := public.link_code_suggest(nm, prj); end if;
    insert into public.links (agency_id, project_id, name, url, labels, expires_at, after_url, created_by)
    values (ag, prj, nm, public._link_url_take(p->>'url', 'url'), coalesce((p->>'labels')::boolean, false), nullif(p->>'expires_at', '')::timestamptz,
            case when nullif(btrim(coalesce(p->>'after_url', '')), '') is not null then public._link_url_take(p->>'after_url', 'after') end, auth.uid()) returning * into l;
    begin insert into public.link_places (link_id, code, kind, main, design, created_by) values (l.id, c, case when p->>'kind' = 'qr' then 'qr' else 'link' end, true, case when p->>'kind' = 'qr' then public._link_design_take(p->'design') else '{}' end, auth.uid());
    exception when unique_violation then raise exception 'link:code:busy'; end;      -- двое заняли один код в одну секунду
  end if;
  if jsonb_typeof(p->'places') = 'array' then for x in select * from jsonb_array_elements(p->'places') loop perform public._link_place_put(l.id, x); end loop; end if;
  return jsonb_build_object('id', l.id, 'code', (select code from public.link_places where link_id = l.id and main),
    'places', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'code', m.code, 'kind', m.kind, 'name', case when m.main then l.name else m.name end) order by m.n), '[]') from public.link_places m where m.link_id = l.id and (not m.main or m.kind = 'qr') and m.deleted_at is null));
end $$;

-- pause | resume | delete для ссылок ('link') и мест ('place'), сразу нескольких. Чего нельзя — отказ целиком. Ответ — сколько изменено.
-- delete — перестаёт вести, переходы остаются в итогах; erase — убрать и их, вернуть нельзя
create or replace function public.link_act(p_kind text, p_ids uuid[], p_act text) returns integer language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare k integer;
begin
  if coalesce(p_kind, '') not in ('link', 'place') or coalesce(p_act, '') not in ('pause', 'resume', 'delete', 'erase') or coalesce(cardinality(p_ids), 0) not between 1 and 500 then raise exception 'link:act'; end if;
  if exists (select 1 from public._links_visible() v join public.link_places m on m.link_id = v.id
              where (case p_kind when 'link' then v.id else m.id end) = any (p_ids) and not public._link_can_edit(v.project_id)) then raise exception 'link:denied' using errcode = '42501'; end if;
  if p_kind = 'link' then
    update public.links l set paused = case p_act when 'pause' then true when 'resume' then false else l.paused end, deleted_at = case when p_act in ('delete', 'erase') then now() else l.deleted_at end, erased = p_act = 'erase', updated_at = now()
     where l.id = any (p_ids) and l.deleted_at is null and l.id in (select v.id from public._links_visible() v);
  else
    update public.link_places m set paused = case p_act when 'pause' then true when 'resume' then false else m.paused end, deleted_at = case when p_act in ('delete', 'erase') then now() else m.deleted_at end, erased = p_act = 'erase'
     where m.id = any (p_ids) and not m.main and m.deleted_at is null and m.link_id in (select v.id from public._links_visible() v);
  end if;
  get diagnostics k = row_count; if k = 0 then raise exception 'link:gone'; end if; return k;
end $$;

-- свободный адрес по названию: «pion-menyu». Занят — с номером
create or replace function public.link_code_suggest(p_name text, p_project uuid default null) returns text language sql volatile security definer set search_path = public, pg_temp as $$
  select case when public._link_can_edit(p_project) then public._link_code_new(coalesce((select left(public._link_slug(v.name), 12) || ' ' from public._link_projects_visible() v where v.id = p_project), '') || p_name) end $$;
-- ok | bad | busy
create or replace function public.link_code_check(p_code text) returns text language sql stable security definer set search_path = public, pg_temp as $$
  select case when not public._link_can_edit(null) then null when lower(btrim(coalesce(p_code, ''))) !~ '^[a-z0-9][a-z0-9-]{0,38}[a-z0-9]$' then 'bad' when public._link_code_busy(lower(btrim(p_code))) then 'busy' else 'ok' end $$;
-- что не так с адресом — пока человек печатает; null — всё хорошо
create or replace function public.link_url_check(p_url text) returns text language sql immutable security definer set search_path = public, pg_temp as $$ select public._link_url_bad(public._link_url_norm(p_url)) $$;

create or replace function public.link_designs_get() returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'name', d.name, 'design', d.design) order by d.created_at), '[]') from public.link_designs d where d.agency_id = public.my_agency() and public._link_can_edit(null) $$;
create or replace function public.link_design_save(p_id uuid, p_name text, p_design jsonb) returns uuid language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare i uuid; nm text := left(btrim(coalesce(p_name, '')), 60);
begin
  if not public._link_can_edit(null) then raise exception 'link:denied' using errcode = '42501'; end if; if nm = '' then raise exception 'link:name'; end if;
  if p_id is null then insert into public.link_designs (agency_id, name, design, created_by) values (public.my_agency(), nm, public._link_design_take(p_design), auth.uid()) returning id into i;
  else update public.link_designs set name = nm, design = public._link_design_take(p_design) where id = p_id and agency_id = public.my_agency() returning id into i; if i is null then raise exception 'link:gone'; end if; end if;
  return i;
end $$;
create or replace function public.link_design_del(p_id uuid) returns void language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin if not public._link_can_edit(null) then raise exception 'link:denied' using errcode = '42501'; end if; delete from public.link_designs where id = p_id and agency_id = public.my_agency(); end $$;

create or replace function public.link_groups_get() returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name, 'lead', g.lead_id, 'projects', to_jsonb(public._link_group_projects(g.id))) order by g.idx, g.created_at), '[]')
    from public.link_groups g where g.agency_id = public.my_agency() and public.can_view('monitoring') $$;
-- {id?, name, projects: [uuid], lead?}. Проекты, которых человек не видит, в чужой группе не теряем
create or replace function public.link_group_save(p jsonb) returns uuid language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare i uuid; nm text := left(btrim(coalesce(p->>'name', '')), 60); see uuid[]; pick uuid[]; ld uuid := nullif(p->>'lead', '')::uuid;
begin
  if not public._link_can_edit(null) then raise exception 'link:denied' using errcode = '42501'; end if; if nm = '' then raise exception 'link:name'; end if;
  select coalesce(array_agg(v.id), '{}') into see from public._link_projects_visible() v;
  select coalesce(array_agg(distinct x::uuid), '{}') into pick from jsonb_array_elements_text(coalesce(p->'projects', '[]')) x where x::uuid = any (see);
  if ld is not null and not exists (select 1 from public.profiles z where z.id = ld and z.agency_id = public.my_agency()) then raise exception 'link:lead'; end if;
  if nullif(p->>'id', '') is null then
    insert into public.link_groups (agency_id, name, projects, lead_id, idx) values (public.my_agency(), nm, pick, ld, (select coalesce(max(idx), 0) + 1 from public.link_groups where agency_id = public.my_agency())) returning id into i;
  else
    update public.link_groups g set name = nm, lead_id = ld, projects = pick || array(select u from unnest(g.projects) u where u <> all (see) and exists (select 1 from public.projects z where z.id = u and z.agency_id = g.agency_id))
     where g.id = (p->>'id')::uuid and g.agency_id = public.my_agency() returning g.id into i;
    if i is null then raise exception 'link:gone'; end if;
  end if;
  return i;
end $$;
create or replace function public.link_group_del(p_id uuid) returns void language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin if not public._link_can_edit(null) then raise exception 'link:denied' using errcode = '42501'; end if; delete from public.link_groups where id = p_id and agency_id = public.my_agency(); end $$;

-- Модуль в кабинете клиента. Право — то же, что у остальных разделов клиента: правка проекта (правила таблицы projects, security invoker)
create or replace function public.link_client_show(p_project uuid, p_on boolean) returns boolean language sql volatile security invoker set search_path = public, pg_temp as $$
  update public.projects set client_views = case when p_on then client_views || '{"monitoring":"on"}' else client_views - 'monitoring' end where id = p_project returning coalesce(client_views->>'monitoring' = 'on', false) $$;

-- ─── переход ─────────────────────────────────────────────────────────────
-- Что ответить по ссылке. x и a — срок (мс) и адрес после него: запасная копия сама поймёт, что срок вышел, даже если база молчит
create or replace function public._link_say(gone boolean, paused boolean, ex timestamptz, after text, url text, l jsonb, name text, logo text) returns jsonb language sql stable set search_path = public, pg_temp as $$
  select case when gone then '{"s":"gone"}'::jsonb
      when paused then jsonb_build_object('s', 'pause', 'name', name, 'logo', logo)
      when ex <= now() and after is null then jsonb_build_object('s', 'end', 'name', name, 'logo', logo)
      when ex <= now() then jsonb_build_object('s', 'ok', 'u', after) || l
      else jsonb_build_object('s', 'ok', 'u', url) || l || case when ex is null then '{}' when after is null then jsonb_build_object('x', (extract(epoch from ex) * 1000)::bigint, 'name', name, 'logo', logo) else jsonb_build_object('x', (extract(epoch from ex) * 1000)::bigint, 'a', after) end end $$;
create or replace function public._link_utm(labels boolean, main boolean, name text, kind text, code text) returns jsonb language sql immutable set search_path = public, pg_temp as $$
  select case when labels then jsonb_build_object('l', jsonb_build_object('s', coalesce(nullif(case when main then '' else public._link_slug(name) end, ''), 'link'), 'm', kind, 'c', split_part(code, '.', 1))) else '{}' end $$;

-- Куда ведёт код. Только читает, поэтому быстро и безопасно открыто всем: то же самое видит любой, кто нажал ссылку. Ответ:
--   {"s":"ok","u":адрес,"l":{"s","m","c"}?,"x":срок?,"a":адрес после срока?} | {"s":"pause"|"end","name","logo"} | {"s":"gone"} — удалена | {"s":"none"} — такой не было
create or replace function public.link_to(p_code text) returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select public._link_say(m.deleted_at is not null or l.deleted_at is not null, m.paused or l.paused, l.expires_at, l.after_url, coalesce(m.url, l.url), public._link_utm(l.labels, m.main and m.kind = 'link', coalesce(nullif(m.name, ''), l.name), m.kind, m.code), coalesce(pr.name, a.name), pr.logo_url)
    from public.link_places m join public.links l on l.id = m.link_id join public.agencies a on a.id = l.agency_id left join public.projects pr on pr.id = l.project_id where m.code = lower(left(p_code, 60))),
    (select '{"s":"gone"}'::jsonb from public._link_gone g where g.code = lower(left(p_code, 60))), '{"s":"none"}') $$;
-- Ответы по всем кодам разом: {код: ответ}. Их забирает api/r.js (через links-hit), чтобы вести и по тем напечатанным кодам, которыми давно не пользовались
create or replace function public.link_copies() returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_object_agg(m.code, public._link_say(m.deleted_at is not null or l.deleted_at is not null, m.paused or l.paused, l.expires_at, l.after_url, coalesce(m.url, l.url), public._link_utm(l.labels, m.main and m.kind = 'link', coalesce(nullif(m.name, ''), l.name), m.kind, m.code), coalesce(pr.name, a.name), pr.logo_url)), '{}')
    from (select * from public.link_places z order by z.n desc limit 50000) m join public.links l on l.id = m.link_id join public.agencies a on a.id = l.agency_id left join public.projects pr on pr.id = l.project_id $$;

create or replace function public._link_hash(slt text, what text, x text) returns bigint language sql immutable set search_path = pg_catalog, public, pg_temp as $$
  select ('x' || encode(substr(sha256(convert_to(slt || '|' || what || '|' || x, 'UTF8')), 1, 8), 'hex'))::bit(64)::bigint $$;
create or replace function public._link_salt(d date) returns text language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare s text := (select z.salt from public._link_salts z where z.day = d);
begin
  if s is null then
    insert into public._link_salts (day, salt) values (d, gen_random_uuid()::text || gen_random_uuid()::text) on conflict do nothing;
    select z.salt into s from public._link_salts z where z.day = d; delete from public._link_salts z where z.day < d - 1;
  end if; return s;
end $$;
-- постоянная соль агентства. Лежит только в закрытой таблице: ни в коде, ни в журналах её нет, наружу не отдаёт ни одна функция
create or replace function public._link_key(a uuid) returns text language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare s text := (select z.salt from public._link_keys z where z.agency_id = a);
begin
  if s is null then insert into public._link_keys (agency_id, salt) values (a, gen_random_uuid()::text || gen_random_uuid()::text) on conflict do nothing; select z.salt into s from public._link_keys z where z.agency_id = a; end if; return s;
end $$;
-- прибавить к счётчику часа и сказать, сколько стало
create or replace function public._link_more(p_k text, p_at timestamptz) returns integer language sql volatile security definer set search_path = public, pg_temp as $$
  insert into public._link_counts as c (k, h, n) values (p_k, date_trunc('hour', p_at), 1) on conflict (k, h) do update set n = c.n + 1 returning c.n $$;
-- сверх потолка: не пишем, но помним, сколько их было
create or replace function public._link_skip(p_n integer, p_day date) returns void language sql volatile security definer set search_path = public, pg_temp as $$
  insert into public._link_skips as k (place, day, n) values (p_n, p_day, 1) on conflict (place, day) do update set n = k.n + 1 $$;
create or replace function public._link_over(p_n integer, p_why text) returns void language sql volatile security definer set search_path = public, pg_temp as $$
  update public.link_places set over_at = now(), over_why = p_why where n = p_n and (over_at is null or over_at < now() - interval '10 minutes' or over_why is distinct from p_why) $$;

-- Посчитать переход. Зовёт только служба: links-hit, проверившая пропуск Vercel. p_hit: ip, ua, ck — метка, с которой браузер пришёл, nc — метка, которую ему
-- сейчас выдали, fp — отпечаток адреса и браузера (для двойного нажатия), src, ref, dev, os, app, cc, reg, city, at — когда это было (мс), если переход дослали позже. true — записан; false — повтор, пауза или сверх потолка.
-- КТО ЭТО. Отпечаток метки с постоянной солью агентства: человек узнаётся и через месяц. Не дошёл ответ — api/r.js зовёт ещё раз с той же меткой, это тот же человек.
-- Двойное нажатие на ссылку выдаёт две метки: тот же адрес и браузер в течение двух секунд — один человек, и дальше он тоже один: вторая метка остаётся у браузера. По QR так не склеиваем никогда: сто гостей в зале снимают
-- один экран одинаковыми телефонами через один Wi-Fi. Браузер без cookie — каждый раз новый.
-- ПОВТОР. Тот же человек по тому же месту в течение часа второй раз не запишется.
-- ПОТОЛОК. 2000 переходов за час с одного адреса по одному месту (за адресом мобильного оператора — тысячи людей): лишнее не пишем, но считаем (_link_skips). Больше 5000
-- по одному месту — пишем всё. В обоих случаях у места ставится пометка (over_at). Ведёт ссылка всегда.
-- ДОСЛАЛИ. Не старше суток и не из будущего; день уже сложен — его итог по этому месту складываем заново.
create or replace function public.link_hit(p_code text, p_hit jsonb) returns boolean
language plpgsql volatile security definer set search_path = public, pg_temp set lock_timeout = '2s' as $$
declare r record; ts timestamptz := now(); late boolean := false; d date; ky text; ck text := substring(p_hit->>'ck' from '^[A-Za-z0-9_-]{16,64}$'); nc text := substring(p_hit->>'nc' from '^[A-Za-z0-9_-]{16,64}$'); ip text := left(p_hit->>'ip', 64); kk bigint; nk bigint; me bigint; ct text;
begin
  if jsonb_typeof(p_hit) is distinct from 'object' or coalesce(ip, '') = '' then return false; end if;
  if p_hit->>'at' ~ '^[0-9]{12,14}$' then ts := to_timestamp((p_hit->>'at')::numeric / 1000); if ts > now() then ts := now(); elsif ts < now() - interval '24 hours' then return false; else late := ts < now() - interval '5 seconds'; end if; end if;
  -- досланный: ссылка тогда вела, раз человека по ней отправили; пауза и срок с тех пор могли смениться
  select m.n, m.kind, l.agency_id, l.project_id into r from public.link_places m join public.links l on l.id = m.link_id
   where m.code = lower(left(p_code, 60)) and case when late then coalesce(m.deleted_at, 'infinity') > ts and coalesce(l.deleted_at, 'infinity') > ts and not m.erased and not l.erased
     else m.deleted_at is null and l.deleted_at is null and not m.paused and not l.paused and (l.expires_at is null or l.expires_at > now() or l.after_url is not null) end;
  if not found then return false; end if;
  d := (ts at time zone 'Asia/Tashkent')::date; ky := public._link_key(r.agency_id);
  if ck is not null or nc is not null then
    kk := public._link_hash(ky, 'c', coalesce(ck, nc)); select z.v into me from public._link_seen z where z.k = kk and z.keep;
    if me is not null then update public._link_seen z set at = now() where z.k = kk and z.at < now() - interval '1 day'; elsif ck is not null then me := kk; end if;
  end if;
  if me is null and r.kind = 'link' then
    nk := public._link_hash(ky, 'n', coalesce(substring(p_hit->>'fp' from '^[a-f0-9]{24}$'), ip || '|' || left(coalesce(p_hit->>'ua', ''), 400))); perform pg_advisory_xact_lock(nk);      -- второй вызов ждёт первый
    if exists (select 1 from public.link_clicks c where c.place = r.n and c.v = kk and c.at > ts - interval '1 hour' and c.at < ts + interval '1 hour') then return false; end if;      -- это повтор, а не второе нажатие: метка та же
    select z.v into me from public._link_seen z where z.k = nk and z.at > ts - interval '2 seconds' and z.at < ts + interval '2 seconds';
    if me <> kk then insert into public._link_seen (k, v, keep) values (kk, me, true) on conflict do nothing; end if;      -- у браузера останется вторая метка: помним, что это тот же человек
  end if;
  if me is null then
    me := coalesce(kk, public._link_hash(ky, 'c', gen_random_uuid()::text));
    if nk is not null then insert into public._link_seen as z (k, v, at) values (nk, me, ts) on conflict on constraint _link_seen_pkey do update set v = excluded.v, at = excluded.at; end if;
  end if;
  perform pg_advisory_xact_lock(me # r.n);
  if exists (select 1 from public.link_clicks c where c.place = r.n and c.v = me and c.at > ts - interval '1 hour' and c.at < ts + interval '1 hour') then return false; end if;
  if public._link_more('i:' || r.n || ':' || public._link_hash(public._link_salt((now() at time zone 'Asia/Tashkent')::date), 'i', ip), ts) > 2000 then
    insert into public._link_seen (k, v) values (public._link_hash(ky, 's', r.n || '|' || me), me) on conflict do nothing; if found then perform public._link_skip(r.n, d); end if;      -- человека, который обновляет страницу, считаем непосчитанным один раз
    perform public._link_over(r.n, 'ip'); return false; end if;
  if public._link_more('m:' || r.n, ts) > 5000 then perform public._link_over(r.n, 'many'); end if;
  ct := btrim(p_hit->>'city'); if ct = '' or char_length(ct) > 60 or ct ~ '[][[:cntrl:]<>"&\\/|{}=;:%$#@!?*+~^_0-9]' then ct := null; end if;      -- город — слова, а не что угодно
  insert into public.link_clicks (place, at, v, src, ref, dev, os, app, cc, reg, city) values (r.n, ts, me, coalesce(substring(p_hit->>'src' from '^[a-z]{1,16}$'), 'direct'), substring(lower(p_hit->>'ref') from '^[a-z0-9](?:[a-z0-9.-]{0,78}[a-z0-9])?$'),
    coalesce(substring(p_hit->>'dev' from '^[a-z]{1,12}$'), 'other'), substring(p_hit->>'os' from '^[a-z]{1,12}$'), substring(p_hit->>'app' from '^[a-z]{1,16}$'),
    substring(upper(p_hit->>'cc') from '^[A-Z]{2}$'), substring(upper(p_hit->>'reg') from '^[A-Z0-9-]{1,8}$'), ct);
  if late and d <= (select z.upto from public._link_roll z) then
    insert into public.link_days (place, day, k, hours, src, dev, city) select * from public._link_raw(array[r.n], d, d, '{}') on conflict (place, day) do update set k = excluded.k, hours = excluded.hours, src = excluded.src, dev = excluded.dev, city = excluded.city;
  end if;
  perform public._link_ring(r.agency_id, r.project_id);
  return true;
end $$;
-- Служба счёта молчала, и часть переходов сайт дослать не смог: запомнить, когда это было. Соседние провалы сливаем в один
create or replace function public.link_gap(p_a bigint, p_b bigint, p_n integer) returns boolean language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare x timestamptz := to_timestamp(p_a / 1000.0); y timestamptz := to_timestamp(p_b / 1000.0); k integer := greatest(coalesce(p_n, 0), 0); g record;
begin
  if x is null or y is null or y < x or y > now() + interval '1 minute' or x < now() - interval '3 days' then return false; end if;
  for g in delete from public._link_gaps z where z.b >= x - interval '5 minutes' and z.a <= y + interval '5 minutes' returning * loop x := least(x, g.a); y := greatest(y, g.b); k := k + g.n; end loop;
  insert into public._link_gaps (a, b, n) values (x, y, k) on conflict (a) do update set b = excluded.b, n = excluded.n; return true;
end $$;

-- ─── кому что вызывать ───────────────────────────────────────────────────
-- Список точный, а не по началу имени: чужую функцию с похожим именем не заденет. Тот же список — в откате; полноту сверяет тест.
do $$ declare f text; begin
  foreach f in array array[
      '_link_code_keep()', '_link_url_norm(text)', '_link_path(text)', '_link_url_bad(text)', '_link_slug(text)', '_link_code_busy(text)', '_link_rand(integer)', '_link_code_new(text)', '_links_visible()',
      '_link_projects_visible()', '_link_can_edit(uuid)', '_link_group_projects(uuid)', '_link_scope(jsonb)', '_link_span(jsonb)', '_link_growth(bigint, bigint)', '_link_raw_only(jsonb)', '_link_ns(jsonb)',
      '_link_since()', '_link_raw(integer[], date, date, jsonb)', '_link_daily(integer[], date, date, jsonb)', '_link_was(integer[], jsonb)', '_link_people(text, integer[], date, date, jsonb)', '_link_tidy()',
      '_link_prev(jsonb, bigint, date)', '_link_vals(jsonb, text)', '_link_srcs(jsonb)', '_link_new(integer[], integer[], date, date, jsonb)', '_link_key(uuid)', '_link_insights(bigint[], bigint[], date, date)', '_link_less(bigint[], bigint[], date)', '_link_rows(bigint[])', '_link_bar(date, date, integer)',
      '_link_spark(bigint[], integer)', '_link_cells(jsonb, integer[])', '_link_ring(uuid, uuid)', '_link_url_take(text, text)', '_link_design_take(jsonb)', '_link_place_put(uuid, jsonb)',
      '_link_say(boolean, boolean, timestamptz, text, text, jsonb, text, text)', '_link_utm(boolean, boolean, text, text, text)', '_link_hash(text, text, text)', '_link_salt(date)', '_link_more(text, timestamptz)', '_link_skip(integer, date)', '_links_seen()',
      '_link_over(integer, text)',
      'link_roll()', 'link_copies()', 'link_hit(text, jsonb)', 'link_gap(bigint, bigint, integer)', 'link_to(text)', 'link_stats(jsonb)', 'link_list(jsonb)', 'link_projects(jsonb)', 'link_compare(jsonb)', 'link_pulse_see(uuid, uuid)',
      'link_save(jsonb)', 'link_act(text, uuid[], text)', 'link_code_suggest(text, uuid)', 'link_code_check(text)', 'link_url_check(text)', 'link_designs_get()', 'link_design_save(uuid, text, jsonb)',
      'link_design_del(uuid)', 'link_groups_get()', 'link_group_save(jsonb)', 'link_group_del(uuid)', 'link_client_show(uuid, boolean)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
end $$;
grant execute on function public.link_stats(jsonb), public.link_list(jsonb), public.link_projects(jsonb), public.link_compare(jsonb), public.link_save(jsonb), public.link_act(text, uuid[], text),
  public.link_code_suggest(text, uuid), public.link_code_check(text), public.link_url_check(text), public.link_designs_get(), public.link_design_save(uuid, text, jsonb), public.link_design_del(uuid),
  public.link_groups_get(), public.link_group_save(jsonb), public.link_group_del(uuid), public.link_client_show(uuid, boolean) to authenticated;
grant execute on function public.link_pulse_see(uuid, uuid) to authenticated;
grant execute on function public.link_to(text) to anon, authenticated, service_role;
grant execute on function public.link_hit(text, jsonb), public.link_copies(), public.link_gap(bigint, bigint, integer) to service_role;                 -- считать и забирать копии — только служба

-- link-roll — ночью, в 00:10 по Ташкенту. link-warm — раз в час просит сайт обновить запасные копии всех ссылок (api/r.js, warm): если база замолчит,
-- поведут и коды, которыми давно не пользовались. Адрес открытый и ничего не выдаёт. То же имя — та же задача. Нет pg_cron (временная база проверок) — пропускаем
do $$ begin
  if to_regclass('cron.job') is null then raise notice 'pg_cron нет: итоги дней складывать некому, статистика считается по переходам'; return; end if;
  perform cron.schedule('link-roll', '10 19 * * *', 'select public.link_roll()');
  perform cron.schedule('link-warm', '35 * * * *', $c$select net.http_get(url := 'https://detroyd.com/api/r?warm=1', timeout_milliseconds := 15000)$c$);
end $$;

commit;

-- ─── Откат: supabase/rollback/20261230180000_link_monitoring.down.sql ───
