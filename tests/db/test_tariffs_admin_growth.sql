-- Модуль «Рост» и окно «Активность агентств» (миграция 20261222160000_admin_growth).
-- Период 01–21 декабря 2026 (21 день), прошлый — 10–30 ноября. Время — Ташкент (+05).
-- Агентства (не свои):
--   G1 «DeTroyd Smart»  открыто 02.12 10:30 (ср, утро), тариф S, UZ; проект 04.12 (через 2 дня); двое в команде;
--                        первый заказ на 1 месяц → первый срок кончается 02.01 — ещё не кончился;
--   G2 «DTR SYSTEM»     открыто 09.12 19:00 (ср, вечер), тариф C, KZ; проекта нет; один человек;
--   G3 «DeTroyd System» открыто 15.11 09:00 (вс, утро) — прошлый период; проект 30.11 (через 15 дней — не «начали работать»);
--                        первый срок кончился 15.12, продлили 16.12;
--   G5 «DeTroyd Smart»  открыто 01.10 12:00 (чт, день); первый срок кончился 01.11; не продлили.
-- Своё G4 открыто 05.12 — нигде не считается.
-- Заказы в боте за период: G1 (tg 101), G2 (tg 102), брошенный tg 103 дважды → начали регистрацию 3 человека.
-- На бумаге:
--   новые 2 · прошлый период 1 · всего на 21.12 — 4 · до периода 2;
--   первый срок кончился к 21.12 у 2 (G3, G5), продлил 1 (G3); к 30.11 — у 1 (G5), продлили 0;
--   начали работать за 7 дней: 1 из 2 (G1); в прошлом периоде 0 из 1;
--   лучший день — 02.12, 1 агентство; по дням 21 столбик, по неделям 4 (01–06, 07–13, 14–20, 21);
--   путь: начали 3 → оплатили 2 → проект 1 → команда 1 → продлили 0 (срок не кончился ни у кого из них);
--   тарифы: S 1, C 1; страны: UZ 1, KZ 1;
--   «когда регистрируются» (12 недель до 21.12): ср·утро 1, ср·вечер 1, вс·утро 1, чт·день 1;
--   последние: G2 (шаг 2), G1 (шаг 5 — продлил досрочно), G3 (шаг 5 — продлил), G5 (шаг 3 — у него есть проект для проверки границы 14 дней).
--   Создание задачи пишет в историю строку «— → статус»: её не считаем, это уже «новая задача».
-- Ещё (каждое — отдельная проверка):
--   G1 досрочно продлил кодом оплаты из кабинета 10.12 (pay_intents paid), первый срок у него ещё идёт —
--     в «пути» продливших по-прежнему 0, в счётчике — тоже не он; заказ с кодом оплаты (tg 106) и заказ своего G4 (tg 107)
--     в «начали регистрацию» не входят; клиент G1 командой не считается (в команде 2);
--   период 01–05.12 (кончается в прошлом): в плитке за декабрь новых 1, всего 3, продлили 0 из 1 (только G5);
--   один день 02.12 — 1 столбик, 1 новое; пустой период 01–10.08 — 10 пустых столбиков, тарифов и стран нет;
--   по месяцам 15.11.2025–10.02.2026 — 4 отрезка: 15–30.11, декабрь, январь, 01–10.02;
--   по неделям «прошлого» в сумме 1 (G3);
--   агентство, открытое 2 дня назад без проекта, в «начали работать» ни в числителе, ни в базе (его 7 дней не прошли).
-- Активность (от текущего момента): у G1 задача закрыта сутки назад и 10 дней назад, смена статуса 2 часа назад,
--   новая задача 3 дня назад → за 7 дней закрыто 1, действий за 14 дней 4, последнее — смена статуса;
--   у своего G4 событие час назад — его нет ни в списке, ни в ленте; у G2 действий и оплат нет — последнего события нет;
--   у G3 3 часа назад оплачено продление — последнее событие «оплата», но действием она не считается (0);
--   у G5 одно событие в 23:59 за 14 ташкентских дней до сегодня (вне окна) и одно в 00:01 через день (внутри) — действий 1, на графике 1.
-- Файл — одна транзакция с откатом в конце: ничего из этого не остаётся следующим файлам, даже если он упадёт посередине.
begin;
create or replace function public.tgr(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.tgr(text, boolean, text) to authenticated, anon, service_role;
truncate public._results;
create or replace function pg_temp.as_(uid text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', uid, false), set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, false) $$;
create or replace function pg_temp.err(q text) returns text language plpgsql as $$ begin execute q; return ''; exception when others then return sqlerrm; end $$;

insert into tariffs (key, name, price, sort, limits) values ('dtr_gr_s', 'DTR STARTER', 159000, 3, '{}'), ('dtr_gr_c', 'DTR CORE', 249000, 4, '{}')
  on conflict (key) do nothing;
insert into agencies (id, name, plan, status, billing_country, billing_currency, is_own, created_at) values
  ('a1000000-0000-0000-0000-0000000006a1', 'DeTroyd Smart',  'dtr_gr_s', 'active', 'UZ', 'UZS', false, '2026-12-02 10:30+05'),
  ('a1000000-0000-0000-0000-0000000006a2', 'DTR SYSTEM',     'dtr_gr_c', 'active', 'KZ', 'USD', false, '2026-12-09 19:00+05'),
  ('a1000000-0000-0000-0000-0000000006a3', 'DeTroyd System', 'dtr_gr_s', 'active', 'UZ', 'UZS', false, '2026-11-15 09:00+05'),
  ('a1000000-0000-0000-0000-0000000006a4', 'DTR SYSTEM',     'dtr_gr_s', 'active', 'UZ', 'UZS', true,  '2026-12-05 11:00+05'),
  ('a1000000-0000-0000-0000-0000000006a5', 'DeTroyd Smart',  'dtr_gr_s', 'active', 'UZ', 'UZS', false, '2026-10-01 12:00+05');
insert into profiles (id, agency_id, role, permissions, full_name, created_at) values
  ('00000000-0000-0000-0000-0000000006a0', null, 'superadmin', '{}', 'Нур-Ислам', '2026-01-01'),
  ('00000000-0000-0000-0000-0000000006a1', 'a1000000-0000-0000-0000-0000000006a1', 'agency_owner', '{}', 'Нур-Ислам', '2026-12-02'),
  ('00000000-0000-0000-0000-0000000006b1', 'a1000000-0000-0000-0000-0000000006a1', 'member', '{}', 'Мираншах', '2026-12-03'),
  ('00000000-0000-0000-0000-0000000006a2', 'a1000000-0000-0000-0000-0000000006a2', 'agency_owner', '{}', 'Мираншах', '2026-12-09'),
  ('00000000-0000-0000-0000-0000000006a3', 'a1000000-0000-0000-0000-0000000006a3', 'agency_owner', '{}', 'Нур-Ислам', '2026-11-15'),
  ('00000000-0000-0000-0000-0000000006a4', 'a1000000-0000-0000-0000-0000000006a4', 'agency_owner', '{}', 'Мираншах', '2026-12-05'),
  ('00000000-0000-0000-0000-0000000006a5', 'a1000000-0000-0000-0000-0000000006a5', 'agency_owner', '{}', 'Мираншах', '2026-10-01');
insert into projects (id, agency_id, name, created_at) values
  ('0b000000-0000-0000-0000-0000000006a1', 'a1000000-0000-0000-0000-0000000006a1', 'DeTroyd Smart', '2026-12-04 12:00+05'),
  ('0b000000-0000-0000-0000-0000000006a3', 'a1000000-0000-0000-0000-0000000006a3', 'DTR SYSTEM', '2026-11-30 12:00+05'),
  ('0b000000-0000-0000-0000-0000000006a4', 'a1000000-0000-0000-0000-0000000006a4', 'DeTroyd System', '2026-12-06 12:00+05');
insert into orders (tg_chat_id, tg_user_id, tariff_key, base_amount, amount, tail, status, expires_at, agency_id, renew_agency_id, months, created_at, confirmed_at) values
  (101, 101, 'dtr_gr_s', 159000, 159000, 0, 'provisioned', now(), 'a1000000-0000-0000-0000-0000000006a1', null, 1, '2026-12-02 10:00+05', '2026-12-02 10:25+05'),
  (102, 102, 'dtr_gr_c', 249000, 249000, 0, 'provisioned', now(), 'a1000000-0000-0000-0000-0000000006a2', null, 1, '2026-12-09 18:30+05', '2026-10-01 18:55+05'),
  (107, 107, 'dtr_gr_s', 159000, 159000, 0, 'provisioned', now(), 'a1000000-0000-0000-0000-0000000006a4', null, 1, '2026-12-05 10:00+05', '2026-12-05 10:30+05'),
  (103, 103, 'dtr_gr_s', 159000, 159000, 0, 'expired', now(), null, null, 1, '2026-12-10 10:00+05', null),
  (103, 103, 'dtr_gr_s', 159000, 159000, 0, 'expired', now(), null, null, 1, '2026-12-11 10:00+05', null),
  (104, 104, 'dtr_gr_s', 159000, 159000, 0, 'provisioned', now(), 'a1000000-0000-0000-0000-0000000006a3', null, 1, '2026-11-15 08:30+05', '2026-11-15 08:55+05'),
  (104, 104, 'dtr_gr_s', 159000, 159000, 0, 'provisioned', now(), 'a1000000-0000-0000-0000-0000000006a3', 'a1000000-0000-0000-0000-0000000006a3', 1, '2026-12-16 09:00+05', '2026-12-16 09:10+05'),
  (105, 105, 'dtr_gr_s', 159000, 159000, 0, 'provisioned', now(), 'a1000000-0000-0000-0000-0000000006a5', null, 1, '2026-10-01 11:30+05', '2026-10-01 11:55+05'),
  (104, 104, 'dtr_gr_s', 159000, 159000, 0, 'provisioned', now(), 'a1000000-0000-0000-0000-0000000006a3', 'a1000000-0000-0000-0000-0000000006a3', 1, '2026-10-02 09:00+05', now() - interval '3 hours');
insert into pay_intents (id, code, agency_id, kind, target_tariff_key, months, status, paid_at, created_at) values
  ('0e000000-0000-0000-0000-0000000006a1', 'gr06a1', 'a1000000-0000-0000-0000-0000000006a1', 'renew', 'dtr_gr_s', 1, 'paid', '2026-12-10 12:00+05', '2026-12-10 11:00+05');
insert into orders (tg_chat_id, tg_user_id, tariff_key, base_amount, amount, tail, status, expires_at, agency_id, renew_agency_id, months, created_at, confirmed_at, pay_intent_id) values
  (106, 106, 'dtr_gr_s', 159000, 159000, 0, 'provisioned', now(), 'a1000000-0000-0000-0000-0000000006a1', null, 1, '2026-12-12 10:00+05', '2026-10-01 10:00+05', '0e000000-0000-0000-0000-0000000006a1');
insert into profiles (id, agency_id, role, permissions, full_name, created_at) values
  ('00000000-0000-0000-0000-0000000006c1', 'a1000000-0000-0000-0000-0000000006a1', 'client', '{}', 'Мираншах', '2026-12-05');
insert into projects (id, agency_id, name, created_at) values
  ('0b000000-0000-0000-0000-0000000006a5', 'a1000000-0000-0000-0000-0000000006a5', 'DTR SYSTEM', '2026-10-20 12:00+05');

-- события активности — от текущего момента
insert into project_tasks (id, project_id, title, status, created_by, created_at) values
  ('0c000000-0000-0000-0000-0000000006a1', '0b000000-0000-0000-0000-0000000006a1', 'Контент-план', 'active', '00000000-0000-0000-0000-0000000006a1', now() - interval '3 days');
insert into task_history (task_id, project_id, task_title, old_status, new_status, changed_by, created_at) values
  ('0c000000-0000-0000-0000-0000000006a1', '0b000000-0000-0000-0000-0000000006a1', 'Съёмка', 'review', 'done', '00000000-0000-0000-0000-0000000006b1', now() - interval '1 day'),
  ('0c000000-0000-0000-0000-0000000006a1', '0b000000-0000-0000-0000-0000000006a1', 'Монтаж', 'review', 'done', '00000000-0000-0000-0000-0000000006b1', now() - interval '10 days'),
  ('0c000000-0000-0000-0000-0000000006a1', '0b000000-0000-0000-0000-0000000006a1', 'Контент-план', 'wait', 'active', '00000000-0000-0000-0000-0000000006a1', now() - interval '2 hours'),
  ('0c000000-0000-0000-0000-0000000006a1', '0b000000-0000-0000-0000-0000000006a4', 'Своё', 'wait', 'done', '00000000-0000-0000-0000-0000000006a4', now() - interval '1 hour'),
  (null, '0b000000-0000-0000-0000-0000000006a5', 'Граница вне', 'wait', 'active', '00000000-0000-0000-0000-0000000006a5',
     ((date_trunc('day', now() at time zone 'Asia/Tashkent') - interval '14 days' + interval '23 hours 59 minutes') at time zone 'Asia/Tashkent')),
  (null, '0b000000-0000-0000-0000-0000000006a5', 'Граница внутри', 'wait', 'active', '00000000-0000-0000-0000-0000000006a5',
     ((date_trunc('day', now() at time zone 'Asia/Tashkent') - interval '13 days' + interval '1 minute') at time zone 'Asia/Tashkent'));

-- агентства других тестов на время этого файла (транзакции) считаем «своими», чтобы видеть только свои строки
update agencies set is_own = true where id::text not like 'a1000000-0000-0000-0000-0000000006a_';
-- входы в кабинет у DeTroyd Smart: сотрудник — 5 часов назад, клиент — 10 минут назад (клиент «работой агентства» не считается)
update profiles set last_seen_at = now() - interval '5 hours' where id = '00000000-0000-0000-0000-0000000006b1';
update profiles set last_seen_at = now() - interval '10 minutes' where id = '00000000-0000-0000-0000-0000000006c1';

-- права
select pg_temp.as_('00000000-0000-0000-0000-0000000006a1');
select tgr('владелец агентства «Рост» не видит', pg_temp.err($q$ select public.admin_growth('2026-12-01', '2026-12-21', 'day') $q$) like '%not_allowed%');
select tgr('и «Активность агентств» тоже', pg_temp.err($q$ select public.admin_activity() $q$) like '%not_allowed%');
select pg_temp.as_('00000000-0000-0000-0000-0000000006b1');
select tgr('сотрудник — тоже нет', pg_temp.err($q$ select public.admin_growth('2026-12-01', '2026-12-21', 'day') $q$) like '%not_allowed%'
  and pg_temp.err($q$ select public.admin_activity() $q$) like '%not_allowed%');
select pg_temp.as_('');
select tgr('без входа — нет', pg_temp.err($q$ select public.admin_growth('2026-12-01', '2026-12-21', 'day') $q$) like '%not_allowed%');
set role anon;
select tgr('аноним функции не вызывает', pg_temp.err($q$ select public.admin_growth('2026-12-01', '2026-12-21', 'day') $q$) like '%permission denied%'
  and pg_temp.err($q$ select public.admin_activity() $q$) like '%permission denied%');
reset role;

select pg_temp.as_('00000000-0000-0000-0000-0000000006a0');
select tgr('перепутанный период — bad_period', pg_temp.err($q$ select public.admin_growth('2026-12-21', '2026-12-01', 'day') $q$) like '%bad_period%');
create temp table g as select public.admin_growth('2026-12-01', '2026-12-21', 'day') j;
create temp table gw as select public.admin_growth('2026-12-01', '2026-12-21', 'week') j;
create temp table ac as select public.admin_activity() j;
grant select on g, gw, ac to public;

select tgr('новые 2 · прошлый период 1 · всего 4 · до периода 2 (своё не считается)',
  (select (j->'kpi'->>'new')::int = 2 and (j->'kpi'->>'prev')::int = 1 and (j->'kpi'->>'total')::int = 4 and (j->'kpi'->>'before')::int = 2 from g),
  (select (j->'kpi')::text from g));
select tgr('продлили 1 из 2, у кого кончился первый срок; к концу прошлого периода — 0 из 1',
  (select (j->'kpi'->>'renew')::int = 1 and (j->'kpi'->>'eligible')::int = 2 and (j->'kpi'->>'renew_prev')::int = 0 and (j->'kpi'->>'eligible_prev')::int = 1 from g),
  (select (j->'kpi')::text from g));
select tgr('начали работать за 7 дней 1 из 2; в прошлом периоде 0 из 1',
  (select (j->'kpi'->>'act')::int = 1 and (j->'kpi'->>'act_prev')::int = 0 and (j->'kpi'->>'act_base_prev')::int = 1 from g),
  (select (j->'kpi')::text from g));
select tgr('лучший день — 02.12, 1 агентство', (select j->'kpi'->'best'->>'d' = '2026-12-02' and (j->'kpi'->'best'->>'n')::int = 1 from g), (select (j->'kpi'->'best')::text from g));
select tgr('по дням 21 столбик; 02.12 — 1 новое; в «прошлом» 06.12 ↔ 15.11 — 1',
  (select jsonb_array_length(j->'buckets') = 21
      and (select (b->>'n')::int from jsonb_array_elements(j->'buckets') b where b->>'start' = '2026-12-02') = 1
      and (select (b->>'prev')::int from jsonb_array_elements(j->'buckets') b where b->>'start' = '2026-12-06') = 1
      and (select sum((b->>'n')::int) from jsonb_array_elements(j->'buckets') b) = 2
      and (select sum((b->>'prev')::int) from jsonb_array_elements(j->'buckets') b) = 1 from g),
  (select jsonb_array_length(j->'buckets')::text from g));
select tgr('по неделям 4 столбика: 01–06, 07–13, 14–20, 21–21; новые 1 · 1 · 0 · 0',
  (select string_agg((b->>'start') || '…' || (b->>'end') || ':' || (b->>'n'), ' ' order by b->>'start') =
      '2026-12-01…2026-12-06:1 2026-12-07…2026-12-13:1 2026-12-14…2026-12-20:0 2026-12-21…2026-12-21:0'
     from gw, jsonb_array_elements(gw.j->'buckets') b),
  (select string_agg((b->>'start') || '…' || (b->>'end') || ':' || (b->>'n'), ' ' order by b->>'start') from gw, jsonb_array_elements(gw.j->'buckets') b));
select tgr('путь: начали 3 (без кода оплаты из кабинета и своего) → оплатили 2 → проект 1 → команда 1 → продлили 0 из 0 (досрочное продление не в счёт)',
  (select j->'funnel' = '{"started":3,"paid":2,"project":1,"team":1,"renew":0,"eligible":0}'::jsonb from g), (select (j->'funnel')::text from g));
select tgr('тарифы: DTR STARTER 1, DTR CORE 1 — с ценой',
  (select count(*) = 2 and bool_and((t->>'n')::int = 1) and bool_or(t->>'name' = 'DTR CORE' and (t->>'price')::int = 249000) from g, jsonb_array_elements(g.j->'tariffs') t),
  (select (j->'tariffs')::text from g));
select tgr('страны: UZ 1, KZ 1', (select string_agg((c->>'cc') || ':' || (c->>'n'), ',' order by c->>'cc') = 'KZ:1,UZ:1' from g, jsonb_array_elements(g.j->'countries') c),
  (select (j->'countries')::text from g));
select tgr('когда регистрируются: ср·утро, ср·вечер, вс·утро, чт·день — по 1',
  (select string_agg((h->>'dow') || '.' || (h->>'part') || ':' || (h->>'n'), ',' order by (h->>'dow')::int, (h->>'part')::int) = '3.1:1,3.3:1,4.2:1,7.1:1' from g, jsonb_array_elements(g.j->'heat') h),
  (select (j->'heat')::text from g));
select tgr('последние: DTR SYSTEM (шаг 2), DeTroyd Smart (5 — продлил, хоть и досрочно), DeTroyd System (5), DeTroyd Smart (3 — есть проект); владелец по профилю',
  (select string_agg((r->>'name') || ':' || (r->>'step') || ':' || coalesce(r->>'owner', '∅'), ' | ' order by (r->>'at')::timestamptz desc) =
      'DTR SYSTEM:2:Мираншах | DeTroyd Smart:5:Нур-Ислам | DeTroyd System:5:Нур-Ислам | DeTroyd Smart:3:Мираншах' from g, jsonb_array_elements(g.j->'recent') r),
  (select string_agg((r->>'name') || ':' || (r->>'step'), ' | ') from g, jsonb_array_elements(g.j->'recent') r));
select tgr('12 месяцев для плиток: последний — декабрь, новых 2, всего 4',
  (select jsonb_array_length(j->'monthly') = 12 and (j->'monthly'->11->>'m') = '2026-12-01' and (j->'monthly'->11->>'new')::int = 2 and (j->'monthly'->11->>'total')::int = 4 from g),
  (select (j->'monthly'->11)::text from g));

select tgr('активность: 4 агентства, своего нет; первым — самое активное DeTroyd Smart',
  (select jsonb_array_length(j->'rows') = 4 and j->'rows'->0->>'id' = 'a1000000-0000-0000-0000-0000000006a1'
      and not exists (select 1 from jsonb_array_elements(j->'rows') r where r->>'id' = 'a1000000-0000-0000-0000-0000000006a4') from ac),
  (select string_agg(r->>'id', ',') from ac, jsonb_array_elements(ac.j->'rows') r));
select tgr('у DeTroyd Smart: команда 2, закрыто за 7 дней 1, действий за 14 дней 4, последнее — «Контент-план»',
  (select (r->>'team')::int = 2 and (r->>'done7')::int = 1 and (r->>'act')::int = 4
      and (select sum(x::int) from jsonb_array_elements_text(r->'spark') x) = 4 and jsonb_array_length(r->'spark') = 14
      and r->'last'->>'kind' = 'task' and r->'last'->>'what' = 'Контент-план'
     from ac, jsonb_array_elements(ac.j->'rows') r where r->>'id' = 'a1000000-0000-0000-0000-0000000006a1'),
  (select r::text from ac, jsonb_array_elements(ac.j->'rows') r where r->>'id' = 'a1000000-0000-0000-0000-0000000006a1'));
select tgr('у DeTroyd Smart по видам: закрыто 2, движение 1, новая задача 1; в его ленте первым — «Контент-план» (Нур-Ислам)',
  (select r->'kinds' = '{"done":2,"task":1,"new_task":1}'::jsonb and r->'events'->0->>'what' = 'Контент-план' and r->'events'->0->>'who' = 'Нур-Ислам' and jsonb_array_length(r->'events') = 4
     from ac, jsonb_array_elements(ac.j->'rows') r where r->>'id' = 'a1000000-0000-0000-0000-0000000006a1'),
  (select (r->'kinds')::text || ' ' || (r->'events')::text from ac, jsonb_array_elements(ac.j->'rows') r where r->>'id' = 'a1000000-0000-0000-0000-0000000006a1'));
select tgr('у DTR SYSTEM ни действий, ни оплат за 14 дней: 0, пустой график, последнего события нет',
  (select (r->>'act')::int = 0 and (select sum(x::int) from jsonb_array_elements_text(r->'spark') x) = 0
      and r->'last' = 'null'::jsonb from ac, jsonb_array_elements(ac.j->'rows') r where r->>'id' = 'a1000000-0000-0000-0000-0000000006a2'),
  (select r::text from ac, jsonb_array_elements(ac.j->'rows') r where r->>'id' = 'a1000000-0000-0000-0000-0000000006a2'));
select tgr('лента: свежее — DeTroyd Smart «Контент-план» (Нур-Ислам); событий своего агентства нет',
  (select j->'feed'->0->>'agency_id' = 'a1000000-0000-0000-0000-0000000006a1' and j->'feed'->0->>'what' = 'Контент-план' and j->'feed'->0->>'who' = 'Нур-Ислам'
      and not exists (select 1 from jsonb_array_elements(j->'feed') e where e->>'agency_id' = 'a1000000-0000-0000-0000-0000000006a4') from ac),
  (select (j->'feed'->0)::text from ac));

create temp table g5 as select public.admin_growth('2026-12-01', '2026-12-05', 'day') j;
create temp table g1d as select public.admin_growth('2026-12-02', '2026-12-02', 'day') j;
create temp table g0 as select public.admin_growth('2026-08-01', '2026-08-10', 'day') j;
create temp table gm as select public.admin_growth('2025-11-15', '2026-02-10', 'month') j;
select tgr('период кончается в прошлом (01–05.12): в плитке за декабрь новых 1, всего 3, продлили 0 из 1',
  (select (j->'monthly'->11->>'new')::int = 1 and (j->'monthly'->11->>'total')::int = 3 and (j->'monthly'->11->>'renew')::int = 0 and (j->'monthly'->11->>'eligible')::int = 1 from g5),
  (select (j->'monthly'->11)::text from g5));
select tgr('один день 02.12 — 1 столбик и 1 новое', (select jsonb_array_length(j->'buckets') = 1 and (j->'kpi'->>'new')::int = 1 from g1d), (select (j->'buckets')::text from g1d));
select tgr('пустой период 01–10.08 — 10 пустых столбиков, тарифов, стран и пути нет',
  (select jsonb_array_length(j->'buckets') = 10 and (j->'kpi'->>'new')::int = 0 and j->'tariffs' = '[]'::jsonb and j->'countries' = '[]'::jsonb and (j->'funnel'->>'started')::int = 0 from g0),
  (select (j->'kpi')::text from g0));
select tgr('по месяцам через Новый год: 15–30.11, декабрь, январь, 01–10.02',
  (select string_agg((b->>'start') || '…' || (b->>'end'), ' ' order by b->>'start') = '2025-11-15…2025-11-30 2025-12-01…2025-12-31 2026-01-01…2026-01-31 2026-02-01…2026-02-10'
     from gm, jsonb_array_elements(gm.j->'buckets') b),
  (select string_agg((b->>'start') || '…' || (b->>'end'), ' ' order by b->>'start') from gm, jsonb_array_elements(gm.j->'buckets') b));
select tgr('по неделям в «прошлом» в сумме 1 (DeTroyd System, 15.11)', (select sum((b->>'prev')::int) = 1 from gw, jsonb_array_elements(gw.j->'buckets') b));
select tgr('у DeTroyd Smart клиент командой не считается: в команде 2', (select (r->>'team')::int = 2 from ac, jsonb_array_elements(ac.j->'rows') r where r->>'id' = 'a1000000-0000-0000-0000-0000000006a1'));
select tgr('у DeTroyd System последнее событие — оплата продления 3 часа назад, действием она не считается',
  (select r->'last'->>'kind' = 'pay' and (r->>'act')::int = 0 from ac, jsonb_array_elements(ac.j->'rows') r where r->>'id' = 'a1000000-0000-0000-0000-0000000006a3'),
  (select r::text from ac, jsonb_array_elements(ac.j->'rows') r where r->>'id' = 'a1000000-0000-0000-0000-0000000006a3'));
select tgr('граница 14 дней по Ташкенту: событие в 23:59 за 14 дней не в счёт, через день — в счёт; действий 1, на графике 1',
  (select (r->>'act')::int = 1 and (select sum(x::int) from jsonb_array_elements_text(r->'spark') x) = 1 and (r->'spark'->>0)::int = 1
     from ac, jsonb_array_elements(ac.j->'rows') r where r->>'id' = 'a1000000-0000-0000-0000-0000000006a5'),
  (select r::text from ac, jsonb_array_elements(ac.j->'rows') r where r->>'id' = 'a1000000-0000-0000-0000-0000000006a5'));
insert into agencies (id, name, plan, status, billing_country, billing_currency, is_own, created_at) values
  ('a1000000-0000-0000-0000-0000000006a6', 'DTR SYSTEM', 'dtr_gr_s', 'active', 'UZ', 'UZS', false, now() - interval '2 days');
create temp table gn as select public.admin_growth(((now() at time zone 'Asia/Tashkent')::date - 6), (now() at time zone 'Asia/Tashkent')::date, 'day') j;
select tgr('последний вход у DeTroyd Smart — сотрудника 5 часов назад, а не клиента 10 минут назад',
  (select abs(extract(epoch from (r->>'seen')::timestamptz - (now() - interval '5 hours'))) < 1 from ac, jsonb_array_elements(ac.j->'rows') r where r->>'id' = 'a1000000-0000-0000-0000-0000000006a1'),
  (select r->>'seen' from ac, jsonb_array_elements(ac.j->'rows') r where r->>'id' = 'a1000000-0000-0000-0000-0000000006a1'));
select tgr('последняя работа: у DeTroyd Smart — «Контент-план» 2 часа назад; у DeTroyd System (только оплата) — пусто, оплата работу не подменяет',
  (select abs(extract(epoch from (r->>'work')::timestamptz - (now() - interval '2 hours'))) < 1 from ac, jsonb_array_elements(ac.j->'rows') r where r->>'id' = 'a1000000-0000-0000-0000-0000000006a1')
  and (select r->'work' = 'null'::jsonb from ac, jsonb_array_elements(ac.j->'rows') r where r->>'id' = 'a1000000-0000-0000-0000-0000000006a3'),
  (select string_agg((r->>'id') || ':' || coalesce(r->>'work', '∅'), ' ') from ac, jsonb_array_elements(ac.j->'rows') r));
select pg_temp.as_('00000000-0000-0000-0000-0000000006c1');
select tgr('клиент агентства «Активность агентств» не видит', pg_temp.err($q$ select public.admin_activity() $q$) like '%not_allowed%');
select pg_temp.as_('00000000-0000-0000-0000-0000000006a0');
select tgr('открыто 2 дня назад без проекта: в новых есть, в «начали работать» ни в числителе, ни в базе',
  (select (j->'kpi'->>'new')::int = 1 and (j->'kpi'->>'act')::int = 0 and (j->'kpi'->>'act_base')::int = 0 from gn), (select (j->'kpi')::text from gn));

-- Боевая база не принимает от веб-запросов DELETE и UPDATE без WHERE (расширение safeupdate), даже во временной таблице; здесь его
-- нет, поэтому смотрим на тексты всех функций. Так с 15.12.2026 молчала утренняя сводка, так же не открывалась «Активность агентств».
reset role;
create temp table _su as
  select p.proname::text f, m.x[1] st from pg_proc p,
    regexp_matches(regexp_replace(regexp_replace(p.prosrc, '/\*.*?\*/', '', 'g'), '--[^\n]*', '', 'g'), '\m(delete\s+from\s[^;]*|update\s+[\w."]+(?:\s+(?:as\s+)?\w+)?\s+set\s[^;]*)', 'gi') m(x)
   where p.pronamespace = 'public'::regnamespace;
-- WHERE вложенного запроса не считается: вырезаем скобки изнутри наружу
do $$ begin for i in 1..12 loop update _su set st = regexp_replace(st, '\([^()]*\)', '', 'g') where st ~ '\([^()]*\)'; end loop; end $$;
select tgr('проверка видит сами команды: в «Активности агентств» их две', (select count(*) = 2 from _su where f = 'admin_activity'), (select string_agg(st, ' | ') from _su where f = 'admin_activity'));
select tgr('ни одна функция базы не содержит DELETE и UPDATE без WHERE — боевая база их отвергнет',
  not exists (select 1 from _su where st !~* '\mwhere\M'), (select string_agg(f || ': ' || left(st, 80), ' | ') from _su where st !~* '\mwhere\M'));

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';

rollback;
