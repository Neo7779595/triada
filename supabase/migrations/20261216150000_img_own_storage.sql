-- Фото и логотипы — только ссылкой в своё хранилище.
--
-- Было: avatar_url сотрудник правил сам себе (profile_self_guard этого поля не держит) — любой текст.
-- Ссылка на свой сервер показывала ему, кто и когда открыл экран с его фото; кавычка с кодом
-- исполнялась у руководителя на экранах KPI (там фото вставлялось без экранирования).
-- Стало: в avatar_url и logo_url база принимает только файл из Supabase Storage этого проекта
-- (https://frotqycnpnrsgncdylbq.supabase.co/storage/v1/object/public/…, можно с ?v=…) или пусто —
-- от кого бы ни пришла запись. Кабинет и так кладёт сюда только загруженные файлы (tUploadLogo).
-- В боевой базе на 16.12.2026 все 24 ссылки уже такие — проверки проходят без правки данных.
-- client_projects — представление над projects: правило projects действует и для него.
-- Повторный запуск безопасен.

create or replace function public.img_own_url(u text) returns boolean
language sql immutable parallel safe set search_path to 'pg_catalog' as $$
  select u is null or u = ''
      or u ~ '^https://frotqycnpnrsgncdylbq\.supabase\.co/storage/v1/object/public/[A-Za-z0-9/_.~%-]+(\?[A-Za-z0-9=&_.~%-]*)?$'
$$;
comment on function public.img_own_url(text) is
  'Фото и логотипы — только файл из своего хранилища (или пусто): ни чужого сервера, ни кавычек и кода.';

do $$
declare r record;
begin
  for r in select * from (values
      ('profiles',   'avatar_url', 'profiles_avatar_img_own'),
      ('fin_owners', 'avatar_url', 'fin_owners_avatar_img_own'),
      ('agencies',   'logo_url',   'agencies_logo_img_own'),
      ('projects',   'logo_url',   'projects_logo_img_own')) v(t, c, n)
  loop
    if exists (select 1 from information_schema.columns
               where table_schema = 'public' and table_name = r.t and column_name = r.c) then
      execute format('alter table public.%I drop constraint if exists %I', r.t, r.n);
      execute format('alter table public.%I add constraint %I check (public.img_own_url(%I))', r.t, r.n, r.c);
    end if;
  end loop;
end $$;
