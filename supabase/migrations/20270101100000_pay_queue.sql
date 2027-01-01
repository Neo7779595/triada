-- Оплата под нагрузкой: ни один чек не теряется молча.
-- Было: карточку чека бот слал администратору один раз. Telegram берёт в один чат около сообщения в секунду, лишнее
-- отвергает (429) — и при десятке чеков сразу карточки пропадали: заказ «на проверке», человек ждёт, администратор не знает.
-- Так же терялись пароль от нового кабинета и чек, на котором сорвалась база или сеть: Telegram уже получил «принято».
-- Теперь истина в базе:
--   pay_notices — что и кому надо сказать. Отправлено — только когда Telegram принял; остальное досылается.
--   pay_updates — какие сообщения бот взял в работу. Повтор того же — не обрабатываем; сорвалось — берём снова.
--   pay_gate    — когда чату можно писать в следующий раз и кто сейчас рассылает (рассыльщик один на всех).
-- Раз в минуту pay_tick смотрит, есть ли работа; нет — на этом всё, сервер не будим.
-- Всё это трогает только служба (бот, мини-приложение, приёмник SMS). Повторный запуск не падает.
begin;
set local lock_timeout = '3s';

create table if not exists public.pay_notices (
  id bigint generated always as identity primary key,
  key text not null unique,                       -- повод; один повод — одно сообщение
  chat_id bigint,                                 -- пусто — чат администратора из настроек платформы
  order_id uuid,
  payload jsonb not null default '{}'::jsonb,     -- текст, кнопки, картинка; после отправки стираем: там бывает пароль
  next_at timestamptz not null default now(),
  tries integer not null default 0,
  sent_at timestamptz, message_id bigint,
  dead_at timestamptz, error text,                -- dead_at — больше не шлём (клиент закрыл бота, заказ уже решён)
  created_at timestamptz not null default now()
);
create index if not exists pay_notices_due_idx on public.pay_notices (next_at) where sent_at is null and dead_at is null;
create index if not exists pay_notices_order_idx on public.pay_notices (order_id);

create table if not exists public.pay_updates (
  id bigint primary key,                          -- update_id от Telegram
  body jsonb,                                     -- само сообщение; обработали — стираем
  run uuid,                                       -- кто взял: ответ базы потерялся, тот же запуск спросил снова — это не повтор
  tries integer not null default 1,
  next_at timestamptz not null,                   -- раньше этого не брать: обрабатывают прямо сейчас или ждём после сбоя
  done_at timestamptz, error text,
  created_at timestamptz not null default now()
);
create index if not exists pay_updates_due_idx on public.pay_updates (next_at) where done_at is null;

create table if not exists public.pay_gate (
  chat_id bigint primary key,                     -- 0 — строка рассыльщика: token и до какого времени он занят
  next_at timestamptz not null default '-infinity',
  token uuid,
  created_at timestamptz not null default now()
);

do $$ declare t text; begin
  foreach t in array array['pay_notices', 'pay_updates', 'pay_gate'] loop
    execute format('alter table public.%I enable row level security', t);      -- политик нет: снаружи не видно никому
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('drop trigger if exists agency_frozen_guard on public.%I', t);
    execute format('create trigger agency_frozen_guard before insert or update or delete on public.%I for each statement execute function public.agency_frozen_guard()', t);
  end loop;
end $$;

-- Чат администратора из настроек платформы; не задан — null
create or replace function public.pay_admin_chat() returns bigint
language sql stable security definer set search_path to 'public', 'pg_temp' as $$
  select case when s.data ->> 'pay_admin_chat' ~ '^\s*-?\d{1,18}\s*$' then nullif((s.data ->> 'pay_admin_chat')::bigint, 0) end from public.platform_settings s where s.id = 1 $$;

-- Поставить сообщение в очередь. false — по этому поводу оно уже стоит или ушло.
-- Карточка чека отменяет отложенное «прислал нечёткий чек и пропал» по тому же заказу.
create or replace function public.pay_note(p_key text, p_chat bigint, p_order uuid, p_payload jsonb, p_delay integer default 0) returns boolean
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare v_new boolean;
begin
  insert into public.pay_notices (key, chat_id, order_id, payload, next_at)
  values (left(p_key, 200), p_chat, p_order, coalesce(p_payload, '{}'::jsonb), now() + make_interval(secs => greatest(0, coalesce(p_delay, 0))))
  on conflict (key) do nothing;
  v_new := found;
  if p_key like 'card:%' and p_order is not null then
    update public.pay_notices set dead_at = now(), payload = '{}'::jsonb, error = 'чек пришёл'
     where order_id = p_order and key = 'unclear:' || p_order and sent_at is null and dead_at is null;
  end if;
  return v_new;
end $$;

-- Взять, что пора отправить: не больше одного сообщения в чат, с паузой по правилам Telegram (личный чат — секунда, группа — 20 в минуту).
-- Рассыльщик один: busy — шлёт другой, он увидит и новое; wait — есть что слать, но чат ещё закрыт; empty — всё отправлено.
-- Взятое на минуту придержано: рассыльщик умер — сообщение возьмёт следующий.
create or replace function public.pay_take(p_token uuid, p_limit integer default 10) returns jsonb
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare g public.pay_gate; v_now timestamptz; v_admin bigint := public.pay_admin_chat(); v_rows jsonb; v_next timestamptz;
begin
  insert into public.pay_gate (chat_id) values (0) on conflict (chat_id) do nothing;
  select * into g from public.pay_gate where chat_id = 0 for update;
  v_now := clock_timestamp();                                                    -- после ожидания строки, а не до
  if g.token is distinct from p_token and g.token is not null and g.next_at > v_now then return jsonb_build_object('state', 'busy'); end if;

  update public.pay_notices n set dead_at = v_now, payload = '{}'::jsonb, error = 'заказ уже решён'
   where n.key like 'unclear:%' and n.sent_at is null and n.dead_at is null and n.next_at <= v_now
     and exists (select 1 from public.orders o where o.id = n.order_id and (o.status in ('provisioned', 'rejected') or o.confirmed_at is not null));

  with due as (
    select distinct on (c.chat) n.id, c.chat, n.payload, n.tries from public.pay_notices n
      cross join lateral (select coalesce(n.chat_id, v_admin) as chat) c left join public.pay_gate p on p.chat_id = c.chat
     where n.sent_at is null and n.dead_at is null and n.next_at <= v_now and c.chat is not null and coalesce(p.next_at, '-infinity') <= v_now
     order by c.chat, (n.key like 'res:%'), n.id                                 -- чеки важнее ответов «подтверждено»
  ), pick as (select * from due order by id limit greatest(1, least(25, coalesce(p_limit, 10)))),
  held as (update public.pay_notices n set next_at = v_now + interval '60 seconds', tries = n.tries + 1 from pick where n.id = pick.id returning n.id),
  gate as (insert into public.pay_gate (chat_id, next_at) select chat, v_now + case when chat < 0 then interval '3100 milliseconds' else interval '1100 milliseconds' end from pick
    on conflict (chat_id) do update set next_at = excluded.next_at returning chat_id)
  select jsonb_agg(jsonb_build_object('id', p.id, 'chat', p.chat, 'payload', p.payload, 'tries', p.tries) order by p.id) into v_rows from pick p where exists (select 1 from held) and exists (select 1 from gate);

  if v_rows is null then
    select min(greatest(n.next_at, coalesce(p.next_at, '-infinity'))) into v_next from public.pay_notices n left join public.pay_gate p on p.chat_id = coalesce(n.chat_id, v_admin)
     where n.sent_at is null and n.dead_at is null and n.next_at <= v_now + interval '20 seconds' and coalesce(n.chat_id, v_admin) is not null;
    if v_next is null or v_next > v_now + interval '40 seconds' then
      if g.token is not null then update public.pay_gate set token = null, next_at = v_now where chat_id = 0; end if;      -- слать нечего — и писать незачем
      return jsonb_build_object('state', 'empty');
    end if;
  end if;
  update public.pay_gate set token = p_token, next_at = v_now + interval '45 seconds' where chat_id = 0;
  if v_rows is null then return jsonb_build_object('state', 'wait', 'ms', greatest(50, ceil(extract(epoch from v_next - v_now) * 1000))::int); end if;
  return jsonb_build_object('state', 'rows', 'rows', v_rows);
end $$;

create or replace function public.pay_stop(p_token uuid) returns void
language sql security definer set search_path to 'public', 'pg_temp' as $$ update public.pay_gate set token = null, next_at = now() where chat_id = 0 and token = p_token $$;

-- Чем кончилась отправка. p_r: ok, message_id · retry_after — просил подождать · fatal — этому человеку не написать · error
create or replace function public.pay_sent(p_id bigint, p_r jsonb) returns void
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare n public.pay_notices; o public.orders; v_wait integer := (p_r ->> 'retry_after')::int;
begin
  select * into n from public.pay_notices where id = p_id for update;
  if not found or n.sent_at is not null then return; end if;
  if (p_r ->> 'ok')::boolean then
    update public.pay_notices set sent_at = now(), message_id = (p_r ->> 'message_id')::bigint, payload = '{}'::jsonb, error = null where id = p_id; return;
  end if;
  if v_wait is not null then                                                     -- Telegram просит подождать: попытка не в счёт, молчит весь чат
    update public.pay_notices set next_at = now() + make_interval(secs => v_wait), tries = greatest(0, tries - 1), error = '429' where id = p_id;
    insert into public.pay_gate (chat_id, next_at) select coalesce(n.chat_id, public.pay_admin_chat()), now() + make_interval(secs => v_wait + 0.3) where coalesce(n.chat_id, public.pay_admin_chat()) is not null
      on conflict (chat_id) do update set next_at = greatest(public.pay_gate.next_at, excluded.next_at);
    return;
  end if;
  if (p_r ->> 'fatal')::boolean and n.chat_id is not null and n.chat_id is distinct from public.pay_admin_chat() then   -- клиент закрыл бота: пусть знает администратор
    update public.pay_notices set dead_at = now(), payload = '{}'::jsonb, error = left(p_r ->> 'error', 300) where id = p_id;
    select * into o from public.orders where id = n.order_id;
    if found then perform public.pay_note('undelivered:' || o.id, null, o.id, jsonb_build_object('text', '<b>Клиент не получил ответ</b>' || E'\n' || public.pay_who(o) || E'\n\nОн закрыл бота. Свяжитесь с ним сами.')); end if;
    return;
  end if;
  -- администратору пробуем, пока не уйдёт; клиенту — трое суток
  update public.pay_notices set next_at = now() + make_interval(secs => least(600, 3 * power(2, least(tries, 8)))::int), error = left(coalesce(p_r ->> 'error', 'не ушло'), 300),
    dead_at = case when chat_id is not null and created_at < now() - interval '3 days' then now() end where id = p_id;
end $$;

-- Строка о заказе для администратора: агентство, адрес, клиент, телефон, сумма
create or replace function public.pay_who(o public.orders) returns text
language sql stable set search_path to 'public', 'pg_temp' as $$
  select replace(replace(replace(concat_ws(E'\n', coalesce(o.ag_name, '—') || ' (' || coalesce(o.ag_slug, '—') || ')', nullif(concat_ws(', ', nullif(o.owner_name, ''), nullif(o.owner_phone, '')), ''),
    case when o.currency = 'USD' then '$' || round(o.amount, 2) else replace(to_char(round(o.amount), 'FM999,999,999,999'), ',', ' ') || ' сум' end), '&', '&amp;'), '<', '&lt;'), '>', '&gt;') $$;

-- Сообщение от Telegram: 'run' — берём; 'dup' — уже взяли или обработали. Держим 4 минуты: функция умерла — возьмут снова.
create or replace function public.pay_update_begin(p_id bigint, p_body jsonb, p_run uuid default null) returns text
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
begin
  insert into public.pay_updates (id, body, run, next_at) values (p_id, p_body, p_run, now() + interval '4 minutes') on conflict (id) do nothing;
  return case when found or exists (select 1 from public.pay_updates where id = p_id and run = p_run and done_at is null and tries = 1) then 'run' else 'dup' end;
end $$;

-- Обработали (p_error пуст) или сорвалось: повторим через полминуты, минуту, две… После пятого раза чек отдаём человеку как есть.
create or replace function public.pay_update_end(p_id bigint, p_error text default null) returns void
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare u public.pay_updates; m jsonb; v_chat bigint; v_order uuid; v_file text;
begin
  select * into u from public.pay_updates where id = p_id for update;
  if not found or u.done_at is not null then return; end if;
  if p_error is not null and u.tries < 5 then
    update public.pay_updates set next_at = now() + make_interval(secs => 15 * power(2, u.tries)::int), error = left(p_error, 300) where id = p_id; return;
  end if;
  update public.pay_updates set done_at = now(), body = null, error = left(p_error, 300) where id = p_id;
  if p_error is null then return; end if;
  m := u.body -> 'message'; v_chat := (m #>> '{chat,id}')::bigint; v_file := coalesce(m #>> '{photo,-1,file_id}', m #>> '{document,file_id}');
  if v_file is null or v_chat is null then return; end if;
  select id into v_order from public.orders where tg_chat_id = v_chat and created_at > now() - interval '3 days' order by created_at desc limit 1;
  perform public.pay_note('card:' || coalesce(v_order::text, 'chat' || v_chat) || ':upd' || p_id, null, v_order, jsonb_build_object('photo', v_file,
    'text', '<b>Чек не обработан, посмотрите сами</b>' || E'\n' || coalesce((select public.pay_who(o) from public.orders o where o.id = v_order), 'Заказа у этого клиента нет, чат ' || v_chat),
    'markup', case when v_order is not null then public.pay_buttons(v_order) end));
  perform public.pay_note('say:' || p_id, v_chat, v_order, jsonb_build_object('text', '<b>Чек принят, проверит человек</b>' || E'\nОтвет придёт в этот чат.'));
end $$;

create or replace function public.pay_buttons(p_order uuid) returns jsonb language sql immutable set search_path to 'public', 'pg_temp' as $$
  select jsonb_build_object('inline_keyboard', jsonb_build_array(jsonb_build_array(jsonb_build_object('text', 'Подтвердить', 'callback_data', 'ok:' || p_order), jsonb_build_object('text', 'Отклонить', 'callback_data', 'no:' || p_order)))) $$;

-- Что обработать заново: сорвалось или функция умерла посреди работы
create or replace function public.pay_updates_due(p_limit integer default 5) returns jsonb
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare v jsonb;
begin
  -- пять раз подряд функция умирала на этом сообщении — хватит, чек отдаём человеку
  perform public.pay_update_end(u.id, coalesce(u.error, 'не дошла до конца')) from public.pay_updates u where u.done_at is null and u.next_at <= now() and u.tries >= 5;
  with d as (select id from public.pay_updates where done_at is null and next_at <= now() order by next_at limit greatest(1, least(20, coalesce(p_limit, 5))) for update skip locked),
  t as (update public.pay_updates u set tries = u.tries + 1, next_at = now() + interval '4 minutes' from d where u.id = d.id returning u.id, u.body, u.tries)
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'body', body, 'tries', tries) order by id), '[]'::jsonb) into v from t;
  return v;
end $$;

-- Раз в минуту. Сначала сверка: чек «на проверке», а карточки нет; кабинет выдан, а клиенту не сказали (функция умерла между двумя шагами).
-- Сверяем только то, что случилось после первого запуска новой рассылки: о прежних заказах сообщали прежним путём.
create or replace function public.pay_tick() returns integer
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare v_born timestamptz; v_lease timestamptz; v_upd boolean; s text;
begin
  select created_at, case when token is not null then next_at end into v_born, v_lease from public.pay_gate where chat_id = 0;
  if v_born is not null then
    perform public.pay_note('card:' || o.id || ':watch' || extract(epoch from o.updated_at)::bigint, null, o.id, jsonb_strip_nulls(jsonb_build_object('text', '<b>Платёж на проверку</b>' || E'\n' || public.pay_who(o) || E'\n\nСверьте, что деньги пришли на карту.',
        'photo', (select r.tg_file_id from public.payment_receipts r where r.order_id = o.id and r.tg_file_id is not null order by r.created_at desc limit 1), 'markup', public.pay_buttons(o.id))))
      from public.orders o where o.status = 'receipt' and o.updated_at between greatest(v_born, now() - interval '3 days') and now() - interval '3 minutes'
       and not exists (select 1 from public.pay_notices n where n.order_id = o.id and n.key like 'card:%' and n.created_at > o.updated_at - interval '10 minutes');
    perform public.pay_note('done:' || o.id, o.tg_chat_id, o.id, jsonb_build_object('text', case when o.renew_agency_id is not null then '<b>Подписка продлена</b>' || E'\nДоступ активен.'
        else '<b>Кабинет создан</b>' || E'\nЛогин и пароль — команда /dostup.' end))
      from public.orders o where o.status = 'provisioned' and o.confirmed_at between greatest(v_born, now() - interval '1 day') and now() - interval '3 minutes'
       and not exists (select 1 from public.pay_notices n where n.key = 'done:' || o.id);
  end if;
  if extract(minute from now()) = 17 then                                        -- старое — раз в час
    delete from public.pay_notices where created_at < now() - interval '30 days' and (sent_at is not null or dead_at is not null);
    delete from public.pay_updates where created_at < now() - interval '3 days' and done_at is not null;
    delete from public.pay_gate where chat_id <> 0 and next_at < now() - interval '1 day';
  end if;
  v_upd := exists (select 1 from public.pay_updates where done_at is null and next_at <= now());
  if not v_upd and (coalesce(v_lease > now(), false)                             -- рассыльщик уже работает
     or not exists (select 1 from public.pay_notices where sent_at is null and dead_at is null and next_at <= now() and (chat_id is not null or public.pay_admin_chat() is not null))) then return 0; end if;
  select decrypted_secret into s from vault.decrypted_secrets where name = 'fn:tg-pay';
  if s is null then return 0; end if;
  perform net.http_post(url := 'https://frotqycnpnrsgncdylbq.supabase.co/functions/v1/tg-pay?task=drain', body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-fn-secret', s), timeout_milliseconds := 5000);
  return 1;
end $$;
create index if not exists orders_confirmed_idx on public.orders (confirmed_at) where status = 'provisioned';

-- Секрет вызова — случайный, в Vault, как у booking-notify; значение нигде не печатается
do $$ begin
  if not exists (select 1 from vault.decrypted_secrets where name = 'fn:tg-pay') then
    perform vault.create_secret(encode(sha256(convert_to(gen_random_uuid()::text || clock_timestamp()::text || random()::text, 'UTF8')), 'hex'), 'fn:tg-pay', 'заголовок x-fn-secret: расписание → tg-pay (?task=drain)');
  end if;
end $$;

-- Уникальная сумма. Было: случайный «хвост», занятый — ещё раз. Теперь выбираем только из свободных и сначала берём те, которых
-- не было трое суток: пришёл запоздалый перевод по истёкшему счёту — видно, чей он. Правила прежние: 1–999 сум, 1–99 центов.
create index if not exists orders_amount_idx on public.orders (currency, amount);
create or replace function public.next_pay_amount_ccy(p_base numeric, p_currency text default 'UZS')
returns table(amount numeric, tail integer) language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare v_ccy text := coalesce(p_currency, 'UZS'); b numeric; n int; st numeric;
begin
  if v_ccy not in ('UZS', 'USD') then raise exception 'BILLING_CURRENCY: валюта % не поддерживается', p_currency using errcode = 'check_violation'; end if;
  if p_base is null or p_base <= 0 then raise exception 'BILLING_NO_PRICE: нет суммы' using errcode = 'check_violation'; end if;
  perform public.expire_orders();
  if v_ccy = 'USD' then b := round(p_base, 2); n := 99; st := 0.01; else b := p_base; n := 999; st := 1; end if;
  return query
    with used as (select o.amount am, bool_or(o.status in ('pending', 'receipt')) busy, max(o.created_at) last_at from public.orders o
      where o.currency = v_ccy and o.amount > b and o.amount <= b + n * st and (o.status in ('pending', 'receipt') or o.created_at > now() - interval '3 days') group by o.amount)
    select b + g.t * st, g.t from generate_series(1, n) g(t) left join used u on u.am = b + g.t * st
     where not coalesce(u.busy, false) order by case when u.am is null then 0 when u.last_at < now() - interval '1 day' then 1 else 2 end, random() limit 1;
  if not found then raise exception 'нет свободных сумм для базы % % — слишком много активных заявок', p_base, v_ccy; end if;
end $$;

do $$ declare f text; begin
  foreach f in array array['pay_admin_chat()', 'pay_note(text, bigint, uuid, jsonb, integer)', 'pay_take(uuid, integer)', 'pay_stop(uuid)', 'pay_sent(bigint, jsonb)', 'pay_who(public.orders)', 'pay_buttons(uuid)',
    'pay_update_begin(bigint, jsonb, uuid)', 'pay_update_end(bigint, text)', 'pay_updates_due(integer)', 'pay_tick()', 'next_pay_amount_ccy(numeric, text)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

-- то же имя — та же задача. Нет pg_cron (временная база проверок) — пропускаем
do $$ begin
  if to_regclass('cron.job') is null then raise notice 'pg_cron нет: неотправленное никто не дошлёт'; return; end if;
  perform cron.schedule('pay-queue', '* * * * *', 'select public.pay_tick()');
end $$;
commit;

-- ─── Откат: supabase/rollback/20270101100000_pay_queue.down.sql ───
