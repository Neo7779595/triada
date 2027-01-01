-- Очередь оплаты (миграция pay_queue): что сказать — в базе, отправлено — только когда Telegram принял.
-- На бумаге: личный чат — одно сообщение в 1,1 с, группа — в 3,1 с (20 в минуту). Повторы сообщения: через 30, 60, 120, 240 с, потом — человеку.
begin;
create temp table _pq(n serial, name text, ok boolean, got text);
create or replace function pg_temp.c(name text, ok boolean, got text default null) returns void language sql as $$ insert into _pq(name, ok, got) values (name, coalesce(ok, false), got) $$;
update platform_settings set data = data || '{"pay_admin_chat": "900"}' where id = 1;
delete from pay_notices; delete from pay_gate; delete from pay_updates; delete from orders;
insert into orders (id, tg_chat_id, tariff_key, base_amount, amount, tail, status, ag_name, ag_slug, owner_name, expires_at) values
  ('00000000-0000-0000-0000-0000000e0011', 11, 'pq', 249000, 249011, 11, 'receipt', 'DTR <b> & SYSTEM', 'pq-11', 'Мираншах', now()), ('00000000-0000-0000-0000-0000000e0012', 12, 'pq', 249000, 249012, 12, 'provisioned', 'DeTroyd Smart', 'pq-12', 'Нур-Ислам', now());

select pg_temp.c('один повод — одно сообщение', pay_note('card:a', null, null, '{"text":"1"}') and not pay_note('card:a', null, null, '{"text":"2"}'));
select pay_note('card:b', null, null, '{"text":"b"}'), pay_note('say:c', 11, null, '{"text":"c"}'), pay_note('say:g', -5, null, '{"text":"g"}');
create temp table _t as select pay_take('00000000-0000-0000-0000-0000000000a1') j;
select pg_temp.c('за раз — по одному в чат: администратору первое, клиенту, группе', (select j ->> 'state' = 'rows' and jsonb_path_query_array(j, '$.rows[*].chat') @> '[900, 11, -5]' and jsonb_array_length(j -> 'rows') = 3 and j -> 'rows' @> '[{"chat": 900, "payload": {"text": "1"}}]' from _t), (select j::text from _t));
select pg_temp.c('рассыльщик один: второй получает busy', pay_take('00000000-0000-0000-0000-0000000000a2') ->> 'state' = 'busy');
select pg_temp.c('чат ещё закрыт — wait, не больше 1,1 с', (select x ->> 'state' = 'wait' and (x ->> 'ms')::int between 50 and 1100 from pay_take('00000000-0000-0000-0000-0000000000a1') x));
select pg_temp.c('паузы: личный 1,1 с, группа 3,1 с', (select round(extract(epoch from (select next_at from pay_gate where chat_id = -5) - (select next_at from pay_gate where chat_id = 900)), 1)) = 2.0);
select pay_sent((select id from pay_notices where key = 'card:a'), '{"ok": true, "message_id": 77}'), pay_sent((select id from pay_notices where key = 'say:c'), '{"retry_after": 9}'), pay_sent((select id from pay_notices where key = 'say:g'), '{"error": "сеть"}');
select pg_temp.c('принял — отправлено, содержимое стёрто', (select sent_at is not null and message_id = 77 and payload = '{}' from pay_notices where key = 'card:a'));
select pg_temp.c('429 на 9 секунд — ждёт 9 секунд весь чат, попытка не в счёт', (select sent_at is null and tries = 0 and next_at = now() + interval '9 seconds' and payload <> '{}' from pay_notices where key = 'say:c') and (select next_at > now() + interval '9 seconds' from pay_gate where chat_id = 11));
select pg_temp.c('сбой сети — не отправлено, повтор через 6 с', (select sent_at is null and tries = 1 and next_at = now() + interval '6 seconds' from pay_notices where key = 'say:g'), (select tries || ' ' || next_at - now() from pay_notices where key = 'say:g'));
select pay_stop('00000000-0000-0000-0000-0000000000a1');
select pg_temp.c('освободил — берёт другой', pay_take('00000000-0000-0000-0000-0000000000a2') ->> 'state' <> 'busy');
update pay_gate set next_at = now() - interval '1 second';
select pg_temp.c('рассыльщик умер — через время бронь снимается', pay_take('00000000-0000-0000-0000-0000000000a3') ->> 'state' <> 'busy');

select pay_note('done:x', 11, '00000000-0000-0000-0000-0000000e0011', '{"text":"пароль"}');
select pay_sent((select id from pay_notices where key = 'done:x'), '{"fatal": true, "error": "blocked"}');
select pg_temp.c('клиент закрыл бота — больше не шлём, администратору — кто это, разметка из названия не проходит',
  (select dead_at is not null and payload = '{}' from pay_notices where key = 'done:x') and (select payload ->> 'text' like '%DTR &lt;b&gt; &amp; SYSTEM (pq-11)%Мираншах%249 011 сум%' and chat_id is null from pay_notices where key = 'undelivered:00000000-0000-0000-0000-0000000e0011'), (select payload ->> 'text' from pay_notices where key like 'undelivered:%'));
select pay_note('card:z', null, null, '{"text":"z"}'); select pay_sent((select id from pay_notices where key = 'card:z'), '{"fatal": true, "error": "chat not found"}');
select pg_temp.c('чат администратора недоступен — не бросаем, пробуем дальше', (select dead_at is null and sent_at is null and next_at > now() from pay_notices where key = 'card:z'));
select pay_note('unclear:00000000-0000-0000-0000-0000000e0011', null, '00000000-0000-0000-0000-0000000e0011', '{"text":"u"}', 1800);
select pg_temp.c('отложенное на полчаса', (select next_at = now() + interval '30 minutes' from pay_notices where key like 'unclear:%'));
select pay_note('card:00000000-0000-0000-0000-0000000e0011:1', null, '00000000-0000-0000-0000-0000000e0011', '{"text":"k"}');
select pg_temp.c('пришёл нормальный чек — отложенное отменено', (select dead_at is not null from pay_notices where key like 'unclear:%'));

select pg_temp.c('сообщение Telegram: первый раз — run, снова — dup', pay_update_begin(1, '{"message":{"chat":{"id":11},"photo":[{"file_id":"s"},{"file_id":"big"}]}}') = 'run' and pay_update_begin(1, '{}') = 'dup');
select pg_temp.c('ответ базы потерялся, тот же запуск спросил снова — run, чужой — dup', pay_update_begin(2, '{}', '00000000-0000-0000-0000-0000000000b1') = 'run' and pay_update_begin(2, '{}', '00000000-0000-0000-0000-0000000000b1') = 'run' and pay_update_begin(2, '{}', '00000000-0000-0000-0000-0000000000b2') = 'dup');
select pay_update_end(2);
select pg_temp.c('его обрабатывают — никому не отдаём', pay_updates_due() = '[]');
select pay_update_end(1, 'сбой'); select pg_temp.c('сорвалось — повтор через 30 с', (select next_at = now() + interval '30 seconds' and body is not null from pay_updates where id = 1), (select (next_at - now())::text from pay_updates where id = 1));
update pay_updates set next_at = now() - interval '1 second'; create temp table _d as select pay_updates_due() j;
select pg_temp.c('пора — отдаём, вторая попытка; второй раз то же не отдаём', (select j -> 0 ->> 'tries' = '2' and j -> 0 #>> '{body,message,chat,id}' = '11' from _d) and pay_updates_due() = '[]', (select j::text from _d));
update pay_updates set tries = 5; select pay_update_end(1, 'сбой');
select pg_temp.c('пять раз не вышло — чек у администратора с большой картинкой и кнопками, клиенту сказали, сообщение стёрто',
  (select payload ->> 'photo' = 'big' and payload #>> '{markup,inline_keyboard,0,0,callback_data}' = 'ok:00000000-0000-0000-0000-0000000e0011' from pay_notices where key = 'card:00000000-0000-0000-0000-0000000e0011:upd1')
  and exists (select 1 from pay_notices where key = 'say:1' and chat_id = 11) and (select done_at is not null and body is null from pay_updates where id = 1));
select pg_temp.c('обработанное повторно не берём', pay_update_begin(1, '{}') = 'dup' and pay_updates_due() = '[]');

-- сверка: чек на проверке без карточки, выданный кабинет без ответа
delete from pay_notices; update pay_gate set created_at = now() - interval '1 hour', token = null where chat_id = 0;
update orders set updated_at = now() - interval '5 minutes', confirmed_at = case when status = 'provisioned' then now() - interval '5 minutes' end;
create or replace function pg_temp.tick() returns int language plpgsql as $$ begin begin perform pay_tick(); exception when undefined_function or invalid_schema_name then return -1; end; return 1; end $$;
create schema if not exists net; do $$ begin if to_regprocedure('net.http_post(text, jsonb, jsonb, jsonb, integer)') is null then
  execute 'create function net.http_post(url text, body jsonb default ''{}'', params jsonb default ''{}'', headers jsonb default ''{}'', timeout_milliseconds integer default 5000) returns bigint language sql as ''select 1::bigint'''; end if; end $$;
select pg_temp.c('расписание: есть работа — зовёт функцию', pay_tick() = 1);
select pg_temp.c('сверка поставила карточку и ответ клиенту, по одному', (select count(*) = 2 and count(*) filter (where key like 'card:%0011:watch%' and payload ->> 'text' like '%249 011 сум%') = 1 and count(*) filter (where key like 'done:%0012' and chat_id = 12) = 1 from pay_notices), (select string_agg(key, ' ') from pay_notices));
select pay_tick(); select pg_temp.c('повторный запуск ничего не добавляет', (select count(*) from pay_notices) = 2);
update pay_notices set sent_at = now(); select pg_temp.c('всё отправлено — сервер не будим', pay_tick() = 0);
delete from pay_notices; update pay_gate set created_at = now() where chat_id = 0; select pay_tick();
select pg_temp.c('заказы до первого запуска рассылки не трогаем', (select count(*) from pay_notices) = 0);

select pg_temp.c('таблицы закрыты от всех, кроме самой базы; права таблиц и строк', (select bool_and(relrowsecurity and not has_table_privilege('anon', oid, 'select') and not has_table_privilege('authenticated', oid, 'select, insert, update, delete')) and count(*) = 3 from pg_class where relnamespace = 'public'::regnamespace and relname in ('pay_notices', 'pay_updates', 'pay_gate')));
select pg_temp.c('функции — только службе', (select bool_and(not has_function_privilege('anon', p.oid, 'execute') and not has_function_privilege('authenticated', p.oid, 'execute') and has_function_privilege('service_role', p.oid, 'execute')) and count(*) = 12
  from pg_proc p where pronamespace = 'public'::regnamespace and (proname ~ '^pay_(admin_chat|note|take|stop|sent|who|buttons|update_begin|update_end|updates_due|tick)$' or proname = 'next_pay_amount_ccy')));
select pg_temp.c('замороженное агентство и сюда не пишет', (select count(*) = 3 from pg_trigger where tgname = 'agency_frozen_guard' and tgrelid in ('public.pay_notices'::regclass, 'public.pay_updates'::regclass, 'public.pay_gate'::regclass)));
select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _pq order by n;
select (select count(*) from _pq where ok) || ' ok · ' || (select count(*) from _pq where not ok) || ' fail';
rollback;
