-- Ссылка на всё (просьба владельца 29.12.2026): место в сообщении коллеге — это теперь и цель KPI, и сотрудник, и прошлый период, и расчёт,
-- и план платежей, и запись истории, и вкладка проекта, и раздел кабинета. Меняется одна функция dm_place: она по-прежнему security invoker,
-- поэтому каждый вид открывает только своя политика RLS, а там, где строки в базе нет (вкладка, раздел), — can_view раздела.
-- Названия — из базы или из белого списка; подпись цели, записи истории и листа приходит из кабинета и видна лишь тем, кому место открыто.
-- Повторный запуск не падает. Гранты и dm_sees / dm_closed / триггер прежние.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '60s';

create or replace function public.dm_place(p jsonb) returns jsonb language plpgsql stable security invoker set search_path to 'public', 'pg_temp' as $$
declare k text := p->>'k'; v uuid; pr uuid; r jsonb; n text := nullif(left(btrim(coalesce(p->>'n', '')), 80), ''); sh text := p->>'sh';
  x0 text := case when coalesce(p->>'x', '') ~ '^[a-z0-9]{1,20}$' then p->>'x' end; md text;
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
    if r is not null and k = 'sheet' and coalesce(p->>'rw', '') ~ '^[A-Za-z0-9-]{1,80}$' then r := r || jsonb_build_object('rw', p->>'rw'); end if;
    if r is not null and k = 'brief' and coalesce(p->>'br', '') ~ '^[A-Za-z0-9-]{1,80}$' then r := r || jsonb_build_object('br', p->>'br'); end if;
  -- ссылка на всё: цель, сотрудник, прошлый период, расчёт, план платежей, запись истории, вкладка проекта, раздел кабинета
  elsif k = 'goal' then
    -- чужой проект цели — цели нет: её имя выдало бы и проект. Подпись показателя приходит из кабинета, как у листа плана
    select jsonb_build_object('id', g.id, 'p', x.id, 't', coalesce(n, 'Цель KPI'), 's', coalesce(x.name, u.full_name)) into r from public.kpi_targets g
      left join public.projects x on g.scope_kind = 'project' and x.id = g.scope_id left join public.profiles u on g.scope_kind = 'member' and u.id = g.scope_id
      where g.id = v and public.can_view('kpi') and (g.scope_kind <> 'project' or x.id is not null) and (g.scope_kind <> 'member' or u.id is not null);
  elsif k = 'person' then
    select jsonb_build_object('id', u.id, 't', u.full_name, 's', u.role_title) into r from public.profiles u
      where u.id = v and u.role = 'member' and u.archived_at is null and u.agency_id = public.my_agency() and public.can_view('team');
  elsif k = 'cycle' then
    select jsonb_build_object('id', c.id, 'p', c.project_id, 't', 'Период ' || c.cycle_no, 's', x.name) into r from public.project_cycles c join public.projects x on x.id = c.project_id where c.id = v;
  elsif k = 'calc' then
    select jsonb_build_object('id', c.id, 't', coalesce(nullif(c.name, ''), 'Расчёт'), 's', 'Калькулятор') into r from public.mkt_calcs c where c.id = v;
  elsif k = 'plan' then
    select jsonb_build_object('id', f.id, 't', coalesce(nullif(f.title, ''), 'План'), 's', 'Финансы') into r from public.fin_plans f where f.id = v;
  elsif k = 'event' and coalesce(p->>'x', '') ~ '^[0-9]{14,20}$' then
    select jsonb_build_object('p', x.id, 'x', p->>'x', 't', 'Запись истории', 's', x.name) into r from public.projects x where x.id = pr and public.can_view('projects');
  elsif k = 'tab' then
    md := case x0 when 'stages' then 'Этапы' when 'kanban' then 'Операционка' when 'deadlines' then 'Дедлайны' when 'board' then 'Стратегии' when 'content' then 'Контент-план' when 'smm' then 'IG-отчёт'
      when 'ads' then 'Отчёты' when 'history' then 'История' when 'brief' then 'Бриф' when 'docs' then 'Документы' when 'contacts' then 'Контакты' when 'stats' then 'Статистика' when 'time' then 'Время' end;
    if md is not null then select jsonb_build_object('p', x.id, 'x', x0, 't', md, 's', x.name) into r from public.projects x where x.id = pr and public.can_view('projects'); end if;
  elsif k = 'page' then
    md := case x0 when 'schedule' then 'calendar' when 'staff' then 'team' when 'lead' then 'leaderboard' when 'dash' then 'content' when 'links' then 'integrations' when 'day' then 'planner' when 'stats' then 'planner'
      when 'planner' then x0 when 'projects' then x0 when 'deadlines' then x0 when 'calc' then x0 when 'overview' then x0 when 'cycles' then x0 when 'finance' then x0 when 'team' then x0 when 'tools' then x0 when 'kb' then x0 when 'kpi' then x0 end;
    -- права те же, что в кабинете: Планёрка открыта всем своим сотрудникам, «Расписание» закрыто, только если это сказано в правах
    if md is not null and (case md when 'planner' then coalesce(public.planner_staff(), false)
        when 'calendar' then public.can_view(md) or coalesce(public.planner_staff(), false) and not exists (select 1 from public.profiles me where me.id = auth.uid() and coalesce(me.permissions, '{}'::jsonb) ? 'calendar')
        else public.can_view(md) end) then
      r := jsonb_build_object('x', x0, 't', case md when 'planner' then 'Планёрка' when 'projects' then 'Проекты' when 'deadlines' then 'Дедлайны' when 'calendar' then 'Расписание' when 'calc' then 'Калькулятор' when 'overview' then 'Сводка'
        when 'cycles' then 'Циклы' when 'finance' then 'Финансы' when 'team' then 'Команда' when 'tools' then 'Инструменты' when 'kb' then 'База знаний' when 'kpi' then 'KPI' when 'leaderboard' then 'Лидерборд' when 'content' then 'Дашборд' else 'Интеграции' end);
    end if;
  end if;
  if r is null then return null; end if;
  if k in ('page', 'person') and coalesce(p->>'v', '') ~ '^[a-z]{1,12}$' then r := r || jsonb_build_object('v', p->>'v'); end if;
  return jsonb_strip_nulls(r || jsonb_build_object('k', k, 't', left(coalesce(r->>'t', ''), 200)));
end $$;

commit;

-- ─── Откат: supabase/rollback/20261230000000_dm_links.down.sql ───
