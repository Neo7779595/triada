-- Уроки: суммы — только с правом на «Финансы», закреплённые наблюдения — только по своим проектам, уроки людей — всем.
create or replace function public.t43(name text, ok boolean, got text default null) returns void
language sql security definer as $$ insert into public._results(name, ok, got) values (name, coalesce(ok, false), got) $$;
grant execute on function public.t43(text, boolean, text) to authenticated, anon;
truncate public._results;
create or replace function pg_temp.as_user(u text) returns void language sql as $$ select set_config('request.jwt.claim.sub', case when u = '' then '' else '00000000-0000-0000-0000-0000000043' || u end, false),
  set_config('request.jwt.claims', case when u = '' then '' else '{"sub":"00000000-0000-0000-0000-0000000043' || u || '"}' end, false); $$;
create or replace function pg_temp.p(n int) returns uuid language sql as $$ select ('b4300000-0000-0000-0000-00000000000' || n)::uuid $$;
create or replace function pg_temp.seen() returns text language sql as $$ select coalesce(string_agg(title, ', ' order by title), '') from public.kb_lessons $$;
select t43('суммы узнаются', bool_and(kb_has_money(x)), string_agg(x, '|') filter (where not kb_has_money(x))) from unnest(array['убыток 5 000 000 сум', 'штраф 3 млн', '7 млрд', 'потратили $500', '1200 руб.', '40 рублей', '5 mln so‘m', 'бюджет 300 USD', '20 тыс. сум']) x;
select t43('обычные числа — не суммы', not bool_or(kb_has_money(x)), string_agg(x, '|') filter (where kb_has_money(x))) from unnest(array['5 рубрик в неделю', '12 роликов', 'маржа 20%', '3 дня', '5 сумок', 'миллион идей', '']) x;
insert into agencies (id, name) values ('a4300000-0000-0000-0000-000000000001', 'DeTroyd Smart'), ('a4300000-0000-0000-0000-000000000002', 'DTR SYSTEM');
insert into profiles (id, agency_id, role, full_name, permissions) values
  ('00000000-0000-0000-0000-0000000043a1', 'a4300000-0000-0000-0000-000000000001', 'agency_owner', 'Нур-Ислам', '{}'),
  ('00000000-0000-0000-0000-0000000043a2', 'a4300000-0000-0000-0000-000000000001', 'member', 'Мираншах', '{"kb":{"view":true,"edit":true},"projects":{"view":true,"edit":true,"scope":"assigned"}}'),
  ('00000000-0000-0000-0000-0000000043a3', 'a4300000-0000-0000-0000-000000000001', 'member', 'Стажёр', '{"kb":{"view":true},"finance":{"view":true},"projects":{"view":true,"scope":"assigned"}}'),
  ('00000000-0000-0000-0000-0000000043b1', 'a4300000-0000-0000-0000-000000000002', 'agency_owner', 'Шеф', '{}');
insert into projects (id, agency_id, name, status) values (pg_temp.p(1), 'a4300000-0000-0000-0000-000000000001', 'DeTroyd System', 'active'), (pg_temp.p(2), 'a4300000-0000-0000-0000-000000000001', 'DTR SYSTEM', 'active');
insert into project_members (project_id, member_id) values (pg_temp.p(1), '00000000-0000-0000-0000-0000000043a2'), (pg_temp.p(1), '00000000-0000-0000-0000-0000000043a3');
insert into kb_lessons (agency_id, project_id, title, body, rule_key, math, status) values
  ('a4300000-0000-0000-0000-000000000001', pg_temp.p(1), '1 факт своего', 'x', 'rep', '[]', 'confirmed'),
  ('a4300000-0000-0000-0000-000000000001', pg_temp.p(2), '2 факт чужого', 'x', 'rep', '[]', 'confirmed'),
  ('a4300000-0000-0000-0000-000000000001', pg_temp.p(2), '3 урок чужого', 'Просить дату ответа', '', '[]', 'confirmed'),
  ('a4300000-0000-0000-0000-000000000001', pg_temp.p(1), '4 маржа', 'Маржа 20%', 'svc', '[]', 'confirmed'),
  ('a4300000-0000-0000-0000-000000000001', null, '5 сумма в расчёте', 'x', '', '[{"k":"a","l":[["доход ",{"n":"9 000 000 сум"}]]}]', 'confirmed');
set role authenticated;
select pg_temp.as_user('a1'); select t43('владелец видит все пять', pg_temp.seen() like '1%2%3%4%5%', pg_temp.seen());
select pg_temp.as_user('a2'); select t43('без «Финансов», с одним проектом: свой факт и урок человека', pg_temp.seen() = '1 факт своего, 3 урок чужого', pg_temp.seen());
select pg_temp.as_user('a3'); select t43('с «Финансами» и одним проектом: всё, кроме факта чужого проекта', pg_temp.seen() = '1 факт своего, 3 урок чужого, 4 маржа, 5 сумма в расчёте', pg_temp.seen());
select pg_temp.as_user('b1'); select t43('чужое агентство не видит ничего', pg_temp.seen() = '');
select pg_temp.as_user('a2');
insert into kb_lessons (agency_id, project_id, title, body, status, created_by) values ('a4300000-0000-0000-0000-000000000001', pg_temp.p(1), '6 свой', 'штраф 3 млн сум', 'confirmed', auth.uid());
select t43('свой урок с суммой автор видит', pg_temp.seen() like '%6 свой%');
with u as (update kb_lessons set todo = 'звонить заранее' where title = '3 урок чужого' returning 1) select t43('урок коллеги без сумм правится', (select count(*) from u) = 1);
do $$ begin begin update kb_lessons set todo = 'штраф 3 млн сум' where title = '1 факт своего'; perform t43('вписать сумму в урок коллеги — отказ', false); exception when insufficient_privilege then perform t43('вписать сумму в урок коллеги — отказ', true); end; end $$;
with u as (update kb_lessons set body = 'x' where title in ('2 факт чужого', '4 маржа') returning 1) select t43('скрытый урок не изменить', (select count(*) from u) = 0);
with u as (update kb_lessons set body = 'без суммы' where title = '6 свой' returning has_money) select t43('сумму убрали — пометка снялась', (select bool_and(not has_money) from u));
reset role; select pg_temp.as_user('');
delete from kb_lessons where agency_id::text like 'a4300000%'; delete from project_members where project_id::text like 'b4300000%'; delete from projects where agency_id::text like 'a4300000%'; delete from planner_board_columns where agency_id::text like 'a4300000%'; delete from profiles where id::text like '%0000000043__'; delete from agencies where id::text like 'a4300000%';
select case when ok then '  ✓ ' else '  ✗ ' end || name || case when ok then '' else coalesce(' — ' || got, '') end from _results order by n;
select count(*) filter (where ok) || ' ok · ' || count(*) filter (where not ok) || ' fail' from _results;
