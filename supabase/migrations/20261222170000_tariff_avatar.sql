-- Аватарка тарифа: картинка, которую владелец платформы ставит тарифу в разделе «Тарифы».
-- Её показывают «Рост агентств» (тарифы новых агентств) и строка тарифа в списке.
--
-- Колонка tariffs.avatar_url — только файл из своего хранилища (бакет project-logos этого проекта) или пусто,
-- то же правило img_own_url, что у фото сотрудников и логотипов (20261216150000_img_own_storage):
-- ни чужого сервера, ни других адресов Supabase, ни кавычек.
-- Писать её может только тот, кто и так пишет тарифы: политика tariffs_super_write (владелец платформы).
-- Читают все, кто читает тарифы (бот, сайт, кабинет) — это картинка для витрины, не секрет.
-- Загрузка файла: политика plogos_insert уже пускает владельца платформы в любую папку бакета,
-- кабинет кладёт файл в tariffs/<ключ>-<время>.<расширение>.
-- Повторный запуск безопасен.

alter table public.tariffs add column if not exists avatar_url text;

alter table public.tariffs drop constraint if exists tariffs_avatar_img_own;
alter table public.tariffs add constraint tariffs_avatar_img_own check (public.img_own_url(avatar_url));

comment on column public.tariffs.avatar_url is
  'Аватарка тарифа — файл из бакета project-logos (tariffs/…) или пусто. Пишет владелец платформы.';
