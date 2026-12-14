-- Журнал отправок в Telegram читают только владелец и директор своего агентства (миграция 20261214120000).
-- Агентство CB (DeTroyd Smart): владелец Нур-Ислам, директор Мираншах, сотрудник Худойберди, PM Мираншах, клиент Худойберди,
-- уволенный директор Нур-Ислам. Агентство CC (DTR SYSTEM): владелец Худойберди.
-- В журнале: две записи CB («Новая задача» скрытого дела и вердикт) и одна CC. Посчитано на бумаге: 2 · 2 · 0 · 0 · 0 · 0 · 1 · 0.
-- Берёт _results из test_presentations.sql.

create or replace function public.t32(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t32(text, boolean, text) to authenticated, anon;
truncate public._results;
create or replace function pg_temp.as_(uid text) returns void language sql as
  $$ select set_config('request.jwt.claim.sub', uid, false) $$;

insert into agencies (id, name) values ('a1000000-0000-0000-0000-0000000000cb', 'DeTroyd Smart'), ('a1000000-0000-0000-0000-0000000000cc', 'DTR SYSTEM');
insert into profiles (id, agency_id, role, permissions, is_director, is_pm, archived_at, full_name) values
  ('00000000-0000-0000-0000-00000000cb01', 'a1000000-0000-0000-0000-0000000000cb', 'agency_owner', '{}', false, false, null, 'Нур-Ислам'),
  ('00000000-0000-0000-0000-00000000cb02', 'a1000000-0000-0000-0000-0000000000cb', 'member', '{}', true, false, null, 'Мираншах'),
  ('00000000-0000-0000-0000-00000000cb03', 'a1000000-0000-0000-0000-0000000000cb', 'member', '{"projects":{"view":true,"edit":true}}', false, false, null, 'Худойберди'),
  ('00000000-0000-0000-0000-00000000cb04', 'a1000000-0000-0000-0000-0000000000cb', 'member', '{}', false, true, null, 'Мираншах'),
  ('00000000-0000-0000-0000-00000000cb05', 'a1000000-0000-0000-0000-0000000000cb', 'client', '{}', false, false, null, 'Худойберди'),
  ('00000000-0000-0000-0000-00000000cb06', 'a1000000-0000-0000-0000-0000000000cb', 'member', '{}', true, false, now(), 'Нур-Ислам'),
  ('00000000-0000-0000-0000-00000000cc01', 'a1000000-0000-0000-0000-0000000000cc', 'agency_owner', '{}', false, false, null, 'Худойберди');
insert into telegram_outbox (agency_id, event_type, payload, status) values
  ('a1000000-0000-0000-0000-0000000000cb', 'staff:new_task', '{"title":"Сверить акт с банком","subtasks":[{"title":"Запросить акт"}]}', 'sent'),
  ('a1000000-0000-0000-0000-0000000000cb', 'staff:review_verdict', '{"title":"Сверить акт с банком","comment":"Нужен акт за ноябрь"}', 'skipped'),
  ('a1000000-0000-0000-0000-0000000000cc', 'staff:new_task', '{"title":"Отчёт за ноябрь"}', 'sent');

set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-00000000cb01');
select t32('владелец видит журнал своего агентства — 2 записи', (select count(*) = 2 from telegram_outbox), (select count(*)::text from telegram_outbox));
select pg_temp.as_('00000000-0000-0000-0000-00000000cb02');
select t32('директор видит журнал своего агентства — 2 записи', (select count(*) = 2 from telegram_outbox), (select count(*)::text from telegram_outbox));
select pg_temp.as_('00000000-0000-0000-0000-00000000cb03');
select t32('сотрудник журнал не читает — ни названий, ни подзадач скрытых дел', (select count(*) = 0 from telegram_outbox), (select count(*)::text from telegram_outbox));
select pg_temp.as_('00000000-0000-0000-0000-00000000cb04');
select t32('PM журнал не читает', (select count(*) = 0 from telegram_outbox), (select count(*)::text from telegram_outbox));
select pg_temp.as_('00000000-0000-0000-0000-00000000cb05');
select t32('клиент журнал команды не читает', (select count(*) = 0 from telegram_outbox), (select count(*)::text from telegram_outbox));
select pg_temp.as_('00000000-0000-0000-0000-00000000cb06');
select t32('уволенный директор журнал не читает', (select count(*) = 0 from telegram_outbox), (select count(*)::text from telegram_outbox));
select pg_temp.as_('00000000-0000-0000-0000-00000000cc01');
select t32('владелец другого агентства видит только своё — 1 запись', (select count(*) = 1 and bool_and(agency_id = 'a1000000-0000-0000-0000-0000000000cc') from telegram_outbox),
  (select count(*)::text from telegram_outbox));
reset role; set role anon; select pg_temp.as_('');
select t32('аноним журнал не читает', (select count(*) = 0 from telegram_outbox), (select count(*)::text from telegram_outbox));
reset role;

select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else '  → ' || coalesce(got, '∅') end from _results order by n;
select (select count(*) from _results where ok) || ' ok · ' || (select count(*) from _results where not ok) || ' fail';
