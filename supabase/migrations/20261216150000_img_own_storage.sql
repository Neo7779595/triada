-- Фото и логотипы — только ссылкой в своё хранилище.
--
-- Было: avatar_url сотрудник правил сам себе (profile_self_guard этого поля не держит) — любой текст.
-- Ссылка на свой сервер показывала ему, кто и когда открыл экран с его фото; кавычка с кодом
-- исполнялась у руководителя на экранах KPI (там фото вставлялось без экранирования).
-- Стало: в фото и логотипах база принимает только файл из бакета project-logos этого проекта
-- (https://frotqycnpnrsgncdylbq.supabase.co/storage/v1/object/public/project-logos/…, можно с ?v=число) или пусто —
-- от кого бы ни пришла запись. Путь — буквы, цифры, «_», «-» и точки внутри имён: ни «..», ни «%», ни свободного
-- «?» — иначе ссылка вышла бы из хранилища на другие адреса Supabase (вход с redirect_to и т. п.).
-- Колонки: profiles.avatar_url, fin_owners.avatar_url, agencies.logo_url, agencies.tg_banner_url,
-- projects.logo_url, tools.banner. Кабинет кладёт сюда загруженные файлы (tUploadLogo, tgBannerUpload,
-- загрузка фото профиля); текстовое поле логотипа у суперадмина теперь само не пускает чужую ссылку.
-- В боевой базе на 16.12.2026 все 29 ссылок уже такие — проверки проходят без правки данных.
-- client_projects — представление над projects: правило projects действует и для него.
-- Повторный запуск безопасен.

create or replace function public.img_own_url(u text) returns boolean
language sql immutable parallel safe set search_path to 'pg_catalog' as $$
  select u is null or u = ''
      or u ~ '^https://frotqycnpnrsgncdylbq\.supabase\.co/storage/v1/object/public/project-logos/([A-Za-z0-9_-]+(\.[A-Za-z0-9_-]+)*/)*[A-Za-z0-9_-]+(\.[A-Za-z0-9_-]+)*(\?v=[0-9]+)?$'
$$;
comment on function public.img_own_url(text) is
  'Фото, логотипы и баннеры — только файл из бакета project-logos (или пусто): ни чужого сервера, ни других адресов Supabase, ни кавычек.';

do $$
declare r record;
begin
  for r in select * from (values
      ('profiles',   'avatar_url', 'profiles_avatar_img_own'),
      ('fin_owners', 'avatar_url', 'fin_owners_avatar_img_own'),
      ('agencies',   'logo_url',   'agencies_logo_img_own'),
      ('agencies',   'tg_banner_url', 'agencies_tg_banner_img_own'),
      ('projects',   'logo_url',   'projects_logo_img_own'),
      ('tools',      'banner',     'tools_banner_img_own')) v(t, c, n)
  loop
    if exists (select 1 from information_schema.columns
               where table_schema = 'public' and table_name = r.t and column_name = r.c) then
      execute format('alter table public.%I drop constraint if exists %I', r.t, r.n);
      execute format('alter table public.%I add constraint %I check (public.img_own_url(%I))', r.t, r.n, r.c);
    end if;
  end loop;
end $$;
