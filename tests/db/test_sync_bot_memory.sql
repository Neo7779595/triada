-- Память бота — по профилю (миграция 20261213090000_bot_memory_per_profile): испорченные раньше портреты стёрты.
--
-- Telegram 9201: портрет записан на владельца O, а в истории есть сообщения директора N (Telegram перепривязали
-- до правки) — портрет и сводка стёрты, счётчик 12 остался, история (2 + 1 сообщения) на месте.
-- Telegram 9202: портрет без профиля (старая строка), в истории — сообщения профиля P — стёрт.
-- Telegram 9203: в истории только свой профиль P — портрет и сводка целы.
-- Telegram 9204: в истории только сообщения без профиля — портрет цел.
-- Функция стёрла 2 портрета; второй вызов — 0. Вошедший и аноним не читают таблиц бота, не очищают их
-- (TRUNCATE) и не вызывают функцию.
create or replace function public.t_fe(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t_fe(text, boolean, text) to authenticated, anon, service_role;
create or replace function public.t_denied(q text) returns boolean language plpgsql as $$
begin execute q; return false; exception when insufficient_privilege then return true; when others then return false; end $$;
grant execute on function public.t_denied(text) to authenticated, anon;
truncate public._results;

insert into public.bot_messages (tg_id, profile_id, role, content) values
  ('9201', 'dd000000-0000-0000-0000-00000000000a', 'user', 'какие у меня задачи'),
  ('9201', 'dd000000-0000-0000-0000-00000000000a', 'assistant', 'Монтаж ролика'),
  ('9201', 'dd000000-0000-0000-0000-00000000000b', 'user', 'какие у меня задачи'),
  ('9202', 'dd000000-0000-0000-0000-00000000000c', 'user', 'привет'),
  ('9203', 'dd000000-0000-0000-0000-00000000000c', 'user', 'привет'),
  ('9204', null, 'user', 'клиент');
insert into public.bot_user_memory (tg_id, profile_id, profile, summary, msg_count) values
  ('9201', 'dd000000-0000-0000-0000-00000000000b', '{"имя":"Нурислам"}', 'обсуждали монтаж', 12),
  ('9202', null, '{"имя":"Кто-то"}', 'сводка', 3),
  ('9203', 'dd000000-0000-0000-0000-00000000000c', '{"имя":"Пётр"}', 'сводка Петра', 5),
  ('9204', null, '{"имя":"Клиент"}', null, 1);

select set_config('t.n1', public.bot_memory_forget_mixed()::text, false);
select t_fe('стёрто 2 портрета', current_setting('t.n1') = '2', current_setting('t.n1'));
select t_fe('Telegram перепривязан до правки: портрет и сводка прежнего профиля стёрты, счётчик 12 остался',
  (select profile = '{}'::jsonb and summary is null and msg_count = 12 from bot_user_memory where tg_id = '9201'));
select t_fe('история не тронута: 3 сообщения Telegram 9201',
  (select count(*) = 3 from bot_messages where tg_id = '9201'));
select t_fe('старая строка без профиля при чужой истории — стёрта',
  (select profile = '{}'::jsonb and summary is null from bot_user_memory where tg_id = '9202'));
select t_fe('свой профиль в истории — портрет и сводка целы',
  (select profile->>'имя' = 'Пётр' and summary = 'сводка Петра' from bot_user_memory where tg_id = '9203'));
select t_fe('в истории только сообщения без профиля — портрет цел',
  (select profile->>'имя' = 'Клиент' from bot_user_memory where tg_id = '9204'));
select t_fe('второй вызов ничего не стирает', public.bot_memory_forget_mixed() = 0);

set role authenticated;
select t_fe('вошедший не читает историю, портреты и последние ответы бота',
  t_denied('select 1 from public.bot_messages') and t_denied('select 1 from public.bot_user_memory') and t_denied('select 1 from public.tg_last_answer'));
select t_fe('вошедший не очищает таблицы бота (TRUNCATE в обход RLS)',
  t_denied('truncate public.bot_messages') and t_denied('truncate public.bot_user_memory'));
select t_fe('вошедший не вызывает очистку портретов', t_denied('select public.bot_memory_forget_mixed()'));
reset role;
set role anon;
select t_fe('аноним — тоже',
  t_denied('select 1 from public.bot_messages') and t_denied('truncate public.tg_last_answer') and t_denied('select public.bot_memory_forget_mixed()'));
reset role;

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
