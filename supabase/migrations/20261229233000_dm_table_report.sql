-- «Написать сотруднику» об отчёте из вкладки «Отчёты» проекта (просьба владельца 29.12.2026).
-- Раньше сообщение могло вести только на отчёты из public.reports; таблицы, загруженные в проект
-- (public.project_tables), база не узнавала — письмо уходило без ссылки. Меняется одна функция:
-- права, схема и сами сообщения прежние. Функция security invoker: чужой отчёт не покажет ни названия.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '60s';

create or replace function public.dm_place(p jsonb) returns jsonb language plpgsql stable security invoker set search_path to 'public', 'pg_temp' as $$
declare k text := p->>'k'; v uuid; pr uuid; r jsonb; n text := nullif(left(btrim(coalesce(p->>'n', '')), 80), ''); sh text := p->>'sh';
begin
  if p is null or jsonb_typeof(p) <> 'object' then return null; end if;
  if coalesce(p->>'id', '') ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then v := (p->>'id')::uuid; end if;
  if coalesce(p->>'p', '') ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then pr := (p->>'p')::uuid; end if;
  if k = 'task' then
    select jsonb_build_object('id', t.id, 'p', t.project_id, 't', t.title, 's', coalesce(x.name, 'Дело агентства')) into r
      from public.project_tasks t left join public.projects x on x.id = t.project_id where t.id = v;
  elsif k = 'stage' then
    select jsonb_build_object('id', s.id, 'p', s.project_id, 't', s.name, 's', x.name) into r from public.project_stages s left join public.projects x on x.id = s.project_id where s.id = v;
  elsif k = 'report' then
    select jsonb_build_object('id', o.id, 'p', o.project_id, 't', coalesce(nullif(o.title, ''), 'Отчёт'), 's', x.name) into r from public.reports o left join public.projects x on x.id = o.project_id where o.id = v;
    -- отчёт из вкладки «Отчёты» (таблица, загруженная в проект): права те же — политики project_tables
    if r is null then
      select jsonb_build_object('id', o.id, 'p', o.project_id, 't', o.title, 's', x.name) into r from public.project_tables o left join public.projects x on x.id = o.project_id where o.id = v;
    end if;
  elsif k = 'booking' then
    select jsonb_build_object('id', b.id, 't', b.title, 's', to_char(b.starts_at at time zone 'Asia/Tashkent', 'DD.MM' || case when b.all_day then '' else ', HH24:MI' end)) into r from public.bookings b where b.id = v;
  elsif k = 'tool' then
    select jsonb_build_object('id', o.id, 't', o.name, 's', 'Инструменты') into r from public.tools o where o.id = v;
  elsif k = 'kb' then
    select jsonb_build_object('id', m.id, 't', m.title, 's', 'База знаний') into r from public.kb_materials m where m.id = v;
  elsif k = 'doc' then
    select jsonb_build_object('id', d.id, 'p', d.project_id, 't', d.title, 's', x.name) into r from public.project_documents d left join public.projects x on x.id = d.project_id where d.id = v;
  elsif k = 'pdf' then
    select jsonb_build_object('id', d.id, 'p', d.project_id, 't', d.title, 's', x.name) into r from public.project_presentations d left join public.projects x on x.id = d.project_id where d.id = v;
  elsif k in ('project', 'sheet', 'brief', 'board') then
    -- проект из-за финансов виден шире, чем его разделы: план, бриф и доска — только с правом на проекты
    select jsonb_build_object('id', x.id, 'p', x.id, 't', case k when 'project' then x.name when 'sheet' then coalesce(n, 'Контент-план') when 'brief' then 'Бриф' else 'Доска' end,
                              's', case when k = 'project' then null else x.name end) into r
      from public.projects x where x.id = coalesce(pr, v) and (k = 'project' or public.can_view('projects'));
    if r is not null and k = 'sheet' and coalesce(sh, '') ~ '^[A-Za-z0-9-]{1,80}$' then r := r || jsonb_build_object('sh', sh); end if;
  end if;
  if r is null then return null; end if;
  return jsonb_strip_nulls(r || jsonb_build_object('k', k, 't', left(coalesce(r->>'t', ''), 200)));
end $$;

commit;

-- ─── Откат: supabase/rollback/20261229233000_dm_table_report.down.sql ───
