-- Глобальный поиск по всей платформе (просьба владельца 30.12.2026: «чтобы можно было найти абсолютно всё»).
--   * global_search ищет сразу в проектах, контактах, этапах, задачах, людях, бронях, отчётах, таблицах, документах, PDF, брифах,
--     контент-планах, инструментах, материалах, уроках, итогах, сообщениях, операциях, платежах, расчётах и досках.
--   * SECURITY INVOKER: каждую таблицу читает сам человек, его политики RLS решают, что ему видно. Сверх них: разделы, закрытые
--     правами (can_view), и строки проектов, которых человек не видит, не попадают в ответ.
--   * Слова: все должны найтись, порядок любой, «ё» = «е». Каждое слово — набор вариантов через «|» (основа слова, имя).
--   * Условия: статус, срок, «мои». Они действуют для задач, этапов и броней.
--   * Раздел проверяем в самой функции: проект виден и по праву «Финансы», а контент-план, доска и договоры — нет.
--   * Нет таблицы или прав на неё — этот вид пропускаем с записью в журнал базы, остальное ищется.
begin;
create or replace function public._gs_n(t text) returns text language sql immutable parallel safe set search_path to 'public', 'pg_temp' as $$
  select replace(lower(coalesce(t, '')), 'ё', 'е') $$;
create or replace function public._gs_hit(h text, w text[]) returns boolean language sql immutable parallel safe set search_path to 'public', 'pg_temp' as $$
  select coalesce(bool_and((select bool_or(v <> '' and position(v in h) > 0) from unnest(string_to_array(x, '|')) v)), true) from unnest(coalesce(w, '{}')) x $$;
-- кусок текста вокруг первого найденного слова
create or replace function public._gs_cut(t text, w text[]) returns text language sql immutable parallel safe set search_path to 'public', 'pg_temp' as $$
  select case when i > 0 then (case when i > 41 then '…' else '' end) || btrim(regexp_replace(substr(t, greatest(1, i - 40), 150), '\s+', ' ', 'g')) end
    from (select coalesce(min(nullif(position(v in public._gs_n(t)), 0)), 0) i from unnest(coalesce(w, '{}')) x, unnest(string_to_array(x, '|')) v where v <> '') z $$;

create or replace function public.global_search(p_words text[], p_kinds text[] default null, p_status text[] default null, p_due text default null, p_mine boolean default false, p_limit integer default 12)
returns table (k text, id text, p uuid, pn text, t text, s text, st text, d timestamptz, who jsonb, x jsonb)
language plpgsql stable security invoker set search_path to 'public', 'pg_temp' as $fn$
declare
  me uuid := auth.uid(); lim int := least(greatest(coalesce(p_limit, 12), 1), 40);
  w text[] := (select coalesce(array_agg(y), '{}') from (select left(public._gs_n(y), 80) y from unnest(coalesce(p_words, '{}')) y where btrim(coalesce(y, '')) <> '' limit 8) z);
  today date := (now() at time zone 'Asia/Tashkent')::date; cal boolean; flt boolean := p_status is not null or p_due is not null or coalesce(p_mine, false); q record;
begin
  if me is null or not public.planner_staff() then return; end if;
  if cardinality(w) = 0 and not flt then return; end if;
  -- расписание видно и сотруднику, которому это право ещё не настраивали (agCanViewRaw, dm_place)
  cal := can_view('calendar') or not exists (select 1 from profiles p where p.id = me and coalesce(p.permissions, '{}'::jsonb) ? 'calendar');
  for q in select * from (values
    ('project', $q$ select 'project', a.id::text, a.id, a.name, a.name, concat_ws(', ', nullif(a.category, ''), nullif(a.service, '')), a.status, a.created_at, null::jsonb, jsonb_build_object('note', public._gs_cut(a.note, $1))
        from projects a where not $3 and can_view('projects') and public._gs_hit(public._gs_n(concat_ws(' ', a.name, a.category, a.service, a.tariff, a.note)), $1) order by (a.status = 'done'), public._gs_hit(public._gs_n(a.name), $1) desc, a.created_at desc limit $2 $q$),
    ('contact', $q$ select 'contact', a.id::text || ':' || (c.o - 1), a.id, a.name, coalesce(nullif(btrim(c.v->>'name'), ''), nullif(btrim(c.v->>'fio'), ''), 'Контакт'), concat_ws(', ', nullif(c.v->>'role', ''), nullif(c.v->>'phone', ''), nullif(c.v->>'tg', '')), null, null::timestamptz, null::jsonb, null::jsonb
        from projects a, jsonb_array_elements(case when jsonb_typeof(a.contacts->'people') = 'array' then a.contacts->'people' when jsonb_typeof(a.contacts->'person') = 'object' then jsonb_build_array(a.contacts->'person') else '[]'::jsonb end) with ordinality c(v, o),
          lateral (select string_agg(btrim(j::text, '"'), ' ') v from jsonb_path_query(jsonb_build_array(c.v, a.contacts->'channels'), 'strict $.** ? (@.type() == "string")') j) z
        where not $3 and can_view('projects') and jsonb_typeof(c.v) = 'object' and coalesce(z.v, '') <> '' and public._gs_hit(public._gs_n(concat_ws(' ', a.name, z.v, 'контакт')), $1) limit $2 $q$),
    ('stage', $q$ select 'stage', a.id::text, a.project_id, pr.name, a.name, null, a.status, a.due_date::timestamptz, a.assignees, jsonb_build_object('due', a.due_date, 'time', a.due_time)
        from project_stages a join projects pr on pr.id = a.project_id
        where (can_view('projects') or can_view('deadlines')) and public._gs_hit(public._gs_n(concat_ws(' ', a.name, pr.name, a.note)), $1) and ($4 is null or a.status = any($4)) and ($5 is null or public._gs_due($5, a.due_date, a.status, $7)) and not $6
          and (not $3 or a.status <> 'done' or 'done' = any($4)) order by (a.status = 'done'), public._gs_hit(public._gs_n(a.name), $1) desc, a.due_date nulls last limit $2 $q$),
    ('task', $q$ select 'task', a.id::text, a.project_id, pr.name, a.title, public._gs_cut(a.description, $1), a.status, a.due_date::timestamptz, coalesce(nullif(a.assignees, '[]'::jsonb), jsonb_build_array(a.assignee_id::text)),
          jsonb_build_object('due', a.due_date, 'time', a.due_time, 'review_by', a.review_by, 'review_kind', a.review_kind, 'priority', a.priority)
        from project_tasks a left join projects pr on pr.id = a.project_id
        where (a.project_id is null or pr.id is not null) and public._gs_hit(public._gs_n(concat_ws(' ', a.title, pr.name, a.description, a.subtasks::text,
            (select string_agg(z.full_name, ' ') from profiles z where z.id = a.assignee_id or a.assignees @> to_jsonb(z.id::text)))), $1)
          and ($4 is null or a.status = any($4)) and ($5 is null or public._gs_due($5, a.due_date, a.status, $7)) and (not $3 or a.status <> 'done' or 'done' = any($4))
          and (not $6 or case when $4 = array['review'] then a.review_by = $8 else a.assignee_id = $8 or a.assignees @> to_jsonb($8::text) end)
        order by (a.status = 'done'), public._gs_hit(public._gs_n(a.title), $1) desc, a.due_date nulls last, a.created_at desc limit $2 $q$),
    ('person', $q$ select 'person', a.id::text, null::uuid, null, a.full_name, concat_ws(', ', nullif(a.role_title, ''), nullif(a.dept, '')), null, null::timestamptz, null::jsonb, jsonb_build_object('phone', case when can_view('team') then a.phone end, 'tg', case when can_view('team') then a.tg_username end)
        from profiles a where not $3 and a.agency_id = my_agency() and a.archived_at is null and (a.role::text = 'member' or a.id = $8 or (a.role::text = 'agency_owner' and (can_see_owners() or exists (select 1 from staff_messages m where m.from_id = a.id and m.to_id = $8))))
          and public._gs_hit(public._gs_n(concat_ws(' ', a.full_name, a.role_title, a.dept, case when can_view('team') then concat_ws(' ', a.login, a.phone, a.tg_username) end)), $1) order by a.full_name limit $2 $q$),
    ('booking', $q$ select 'booking', a.id::text, pr.id, pr.name, a.title, concat_ws(', ', nullif(a.location, ''), public._gs_cut(a.note, $1)), a.status, a.starts_at, (select jsonb_agg(m.member_id::text) from booking_members m where m.booking_id = a.id), jsonb_build_object('kind', a.kind, 'all_day', a.all_day, 'end', a.ends_at)
        from bookings a left join projects pr on pr.id = a.project_id
        where a.agency_id = my_agency() and $9 and $4 is null and public._gs_hit(public._gs_n(concat_ws(' ', a.title, a.location, a.note, pr.name)), $1)
          and ($5 is null or public._gs_due($5, (a.starts_at at time zone 'Asia/Tashkent')::date, 'wait', $7) and $5 <> 'over') and (not $6 or exists (select 1 from booking_members m where m.booking_id = a.id and m.member_id = $8))
        order by (a.starts_at < now() - interval '1 day'), abs(extract(epoch from a.starts_at - now())) limit $2 $q$),
    ('report', $q$ select 'report', a.id::text, a.project_id, pr.name, coalesce(nullif(a.title, ''), 'Отчёт'), nullif(a.payload->>'period', ''), a.kind, a.published_at, null::jsonb, null::jsonb
        from reports a join projects pr on pr.id = a.project_id where not $3 and can_view('projects') and public._gs_hit(public._gs_n(concat_ws(' ', a.title, a.kind, a.payload->>'period', pr.name, 'отчет')), $1) order by a.published_at desc nulls last limit $2 $q$),
    ('table', $q$ select 'table', a.id::text, a.project_id, pr.name, a.title, a.file_name, null, a.updated_at, null::jsonb, null::jsonb
        from project_tables a join projects pr on pr.id = a.project_id where not $3 and can_view('projects') and public._gs_hit(public._gs_n(concat_ws(' ', a.title, a.file_name, pr.name, 'отчет таблица')), $1) order by a.updated_at desc limit $2 $q$),
    ('doc', $q$ select 'doc', a.id::text, a.project_id, pr.name, a.title, nullif(a.number, ''), a.kind, a.created_at, null::jsonb, null::jsonb
        from project_documents a join projects pr on pr.id = a.project_id where not $3 and can_view('projects') and (can_view('documents') or can_bypass_project_scope()) and public._gs_hit(public._gs_n(concat_ws(' ', a.title, a.number, pr.name, 'документ')), $1) order by a.created_at desc limit $2 $q$),
    ('pdf', $q$ select 'pdf', a.id::text, a.project_id, pr.name, a.title, to_char(a.period, 'MM.YYYY'), a.section, a.created_at, null::jsonb, null::jsonb
        from project_presentations a join projects pr on pr.id = a.project_id where not $3 and can_view('projects') and public._gs_hit(public._gs_n(concat_ws(' ', a.title, pr.name, 'презентация pdf')), $1) order by a.created_at desc limit $2 $q$),
    ('brief', $q$ select 'brief', a.project_id::text, a.project_id, pr.name, 'Бриф, ' || pr.name, public._gs_cut(z.v, $1), null, a.updated_at, null::jsonb, null::jsonb
        from project_briefs a join projects pr on pr.id = a.project_id, lateral (select string_agg(e.v, ' ') v from (select btrim(j::text, '"') v from jsonb_path_query(coalesce(a.answers, '{}'::jsonb), 'strict $.** ? (@.type() == "string")') j) e) z
        where not $3 and can_view('projects') and public._gs_hit(public._gs_n(concat_ws(' ', z.v, pr.name, 'бриф анкета')), $1) order by a.updated_at desc limit $2 $q$),
    -- сначала отсеиваем планы целиком: разбирать каждую ячейку дорого
    ('post', $q$ select 'post', (sh.v->>'id') || '|' || (r.v->>'id'), a.project_id, pr.name, sh.v->>'name', public._gs_cut(z.v, $1), null, a.updated_at, null::jsonb, jsonb_build_object('sh', sh.v->>'id', 'rw', r.v->>'id')
        from (select c.project_id, c.updated_at, c.data from content_plans c join projects cp on cp.id = c.project_id where not $3 and can_view('projects') and cardinality($1) > 0
                and public._gs_hit(public._gs_n(concat_ws(' ', c.data::text, cp.name, 'контент публикация')), $1)) a
          join projects pr on pr.id = a.project_id, jsonb_array_elements(case when jsonb_typeof(a.data->'sheets') = 'array' then a.data->'sheets' else '[]'::jsonb end) sh(v), jsonb_array_elements(case when jsonb_typeof(sh.v->'rows') = 'array' then sh.v->'rows' else '[]'::jsonb end) r(v),
          lateral (select string_agg(btrim(j::text, '"'), ' ') v from jsonb_path_query(coalesce(r.v->'c', '{}'::jsonb), 'strict $.** ? (@.type() == "string")') j) z
        where public._gs_hit(public._gs_n(concat_ws(' ', z.v, pr.name, sh.v->>'name', 'контент публикация')), $1) and public._gs_cut(z.v, $1) is not null limit $2 $q$),
    ('tool', $q$ select 'tool', a.id::text, null::uuid, null, a.name, concat_ws(', ', nullif(a.category, ''), nullif(a.kind, '')), null, a.created_at, null::jsonb, jsonb_build_object('url', a.url)
        from tools a where not $3 and a.agency_id = my_agency() and can_view('tools') and public._gs_hit(public._gs_n(concat_ws(' ', a.name, a.category, a.kind, a.url, 'инструмент')), $1) order by a.created_at desc limit $2 $q$),
    ('kb', $q$ select 'kb', a.id::text, a.project_id, pr.name, a.title, concat_ws(', ', nullif(a.category, ''), nullif(a.kind, '')), null, a.created_at, null::jsonb, jsonb_build_object('url', a.url)
        from kb_materials a left join projects pr on pr.id = a.project_id where not $3 and a.agency_id = my_agency() and can_view('kb') and (a.project_id is null or pr.id is not null) and public._gs_hit(public._gs_n(concat_ws(' ', a.title, a.category, a.kind, a.url, pr.name, 'материал')), $1) order by a.created_at desc limit $2 $q$),
    ('lesson', $q$ select 'lesson', a.id::text, a.project_id, pr.name, a.title, public._gs_cut(a.body, $1), a.kind, a.created_at, null::jsonb, null::jsonb
        from kb_lessons a left join projects pr on pr.id = a.project_id where not $3 and a.agency_id = my_agency() and can_view('kb') and (a.project_id is null or pr.id is not null) and public._gs_hit(public._gs_n(concat_ws(' ', a.title, a.body, pr.name, 'урок')), $1) order by a.created_at desc limit $2 $q$),
    -- вывод с суммой на экране скрыт без права «Финансы» — в поиске тоже
    ('sum', $q$ select 'sum', a.id::text, a.project_id, a.facts->>'name', coalesce(a.facts->>'name', 'Проект'), public._gs_cut(z.note, $1), null, a.created_at, null::jsonb, null::jsonb
        from kb_summaries a left join projects pr on pr.id = a.project_id, lateral (select case when can_view('finance') or not kb_has_money(a.note) then a.note end note) z
        where not $3 and a.agency_id = my_agency() and can_view('kb') and (pr.id is not null or a.project_id is null and can_bypass_project_scope()) and public._gs_hit(public._gs_n(concat_ws(' ', a.facts->>'name', z.note, 'итог проекта')), $1) order by a.created_at desc limit $2 $q$),
    ('msg', $q$ select 'msg', a.id::text, null::uuid, null, public._gs_cut(a.body, $1), null, null, a.created_at, jsonb_build_array((case when a.from_id = $8 then a.to_id else a.from_id end)::text), jsonb_build_object('mine', a.from_id = $8)
        from staff_messages a where not $3 and cardinality($1) > 0 and (a.from_id = $8 or a.to_id = $8) and public._gs_hit(public._gs_n(a.body), $1) order by a.created_at desc limit $2 $q$),
    ('finop', $q$ select 'finop', a.id::text, a.project_id, pr.name, coalesce(nullif(a.counterparty, ''), pr.name, nullif(a.category, ''), 'Операция'), concat_ws(', ', nullif(a.category, ''), nullif(a.note, '')), a.kind, a.op_date::timestamptz, null::jsonb, jsonb_build_object('sum', a.amount, 'cur', a.currency)
        from fin_ops a left join projects pr on pr.id = a.project_id where not $3 and a.agency_id = my_agency() and can_view('finance') and a.voided_at is null and a.kind not in ('owner_in', 'owner_out') and public._gs_hit(public._gs_n(concat_ws(' ', a.counterparty, a.category, a.note, pr.name, a.amount::text, case when a.kind in ('income', 'prepay') then 'приход оплата' when a.kind = 'transfer' then 'перевод' else 'расход' end)), $1) order by a.op_date desc limit $2 $q$),
    ('plan', $q$ select 'plan', a.id::text, a.project_id, pr.name, coalesce(nullif(a.title, ''), nullif(a.counterparty, ''), pr.name, 'Платёж'), nullif(a.category, ''), a.flow, a.due_date::timestamptz, null::jsonb, jsonb_build_object('sum', a.amount, 'every', a.every, 'day', a.day_of_month)
        from fin_plans a left join projects pr on pr.id = a.project_id where not $3 and a.agency_id = my_agency() and can_view('finance') and a.archived_at is null and (a.ends_on is null or a.ends_on >= $7) and public._gs_hit(public._gs_n(concat_ws(' ', a.title, a.counterparty, a.category, pr.name, a.amount::text, 'платеж регулярный')), $1) order by a.created_at desc limit $2 $q$),
    ('calc', $q$ select 'calc', a.id::text, a.project_id, pr.name, a.name, null, null, a.updated_at, null::jsonb, null::jsonb
        from mkt_calcs a left join projects pr on pr.id = a.project_id where not $3 and a.agency_id = my_agency() and can_view('calc') and (a.project_id is null or pr.id is not null) and public._gs_hit(public._gs_n(concat_ws(' ', a.name, pr.name, 'расчет калькулятор')), $1) order by a.updated_at desc limit $2 $q$),
    ('board', $q$ select 'board', a.id::text, a.project_id, pr.name, coalesce(nullif(a.name, ''), 'Доска Miro'), null, null, a.updated_at, null::jsonb, null::jsonb
        from miro_boards a join projects pr on pr.id = a.project_id where not $3 and can_view('projects') and public._gs_hit(public._gs_n(concat_ws(' ', a.name, pr.name, 'доска miro стратегия')), $1) order by a.updated_at desc limit $2 $q$)
  ) v(kind, sql) where p_kinds is null or v.kind = any(p_kinds) loop
    begin
      return query execute q.sql using w, lim, flt, p_status, p_due, coalesce(p_mine, false), today, me, cal;
    exception when undefined_table or undefined_column or undefined_function or insufficient_privilege then raise warning 'global_search %: %', q.kind, sqlerrm;
    end;
  end loop;
end $fn$;
-- срок: over — прошёл и не готово, today, tomorrow, week — семь дней вперёд, none — не задан
create or replace function public._gs_due(p_due text, d date, st text, today date) returns boolean language sql immutable parallel safe set search_path to 'public', 'pg_temp' as $$
  select coalesce(case p_due when 'over' then d < today and st <> 'done' when 'today' then d = today when 'tomorrow' then d = today + 1 when 'week' then d between today and today + 7 when 'none' then d is null end, false) $$;
revoke all on function public._gs_n(text), public._gs_hit(text, text[]), public._gs_cut(text, text[]), public._gs_due(text, date, text, date), public.global_search(text[], text[], text[], text, boolean, integer) from public, anon;
grant execute on function public._gs_n(text), public._gs_hit(text, text[]), public._gs_cut(text, text[]), public._gs_due(text, date, text, date), public.global_search(text[], text[], text[], text, boolean, integer) to authenticated;
commit;
