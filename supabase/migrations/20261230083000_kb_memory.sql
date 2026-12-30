-- «База знаний» как память агентства.
--   1. kb_summaries — итог проекта: собирается сам, когда проект завершают и когда продлевают на новый период. Одна строка на
--      период проекта: завершили, потом продлили — строка обновится, второй не будет. Проект удалят — итог останется
--      (project_id станет пустым, название лежит в facts). Человек дописывает одно поле — note («что вынесли»).
--   2. kb_summary_money — деньги итога отдельно: читает только тот, кому открыты «Финансы».
--   3. kb_delays — почему этап закрыли с опозданием. Ответ необязательный, закрытие этапа от него не зависит.
--   4. kb_lessons: «что делать», услуга, сфера, ситуация — по ним урок находит похожий проект.
--   5. kb_lesson_hits — «пригодилось»: кто и на каком проекте.
-- Сборка итога никогда не мешает завершить или продлить проект: ошибка внутри неё только пишется в журнал базы.
-- Повторный запуск не падает. Откат: supabase/rollback/20261230083000_kb_memory.down.sql
begin;
set local lock_timeout = '3s';

-- ─── уроки ───
alter table public.kb_lessons add column if not exists todo text not null default '', add column if not exists service text not null default '',
  add column if not exists sphere text not null default '', add column if not exists situation text not null default '';

create table if not exists public.kb_lesson_hits (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.kb_lessons(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  by_id uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (lesson_id, project_id)
);
create index if not exists kb_lesson_hits_project on public.kb_lesson_hits (project_id);
alter table public.kb_lesson_hits enable row level security;
revoke all on public.kb_lesson_hits from public, anon, authenticated;
grant select, delete on public.kb_lesson_hits to authenticated;
grant insert (lesson_id, project_id) on public.kb_lesson_hits to authenticated;
grant all on public.kb_lesson_hits to service_role;
-- урок виден только своему агентству (правила kb_lessons), поэтому отдельного агентства у отметки нет
-- отметить может каждый, кто видит урок; убрать — только свою отметку или с правом правки раздела
drop policy if exists kb_hits_all on public.kb_lesson_hits;
drop policy if exists kb_hits_read on public.kb_lesson_hits;
create policy kb_hits_read on public.kb_lesson_hits for select to authenticated
  using (exists (select 1 from public.kb_lessons l where l.id = lesson_id and l.agency_id = (select public.my_agency())) and (select public.can_view('kb')));
drop policy if exists kb_hits_del on public.kb_lesson_hits;
create policy kb_hits_del on public.kb_lesson_hits for delete to authenticated
  using (exists (select 1 from public.kb_lessons l where l.id = lesson_id and l.agency_id = (select public.my_agency()))
    and (by_id = (select auth.uid()) and (select public.can_view('kb')) or (select public.can_edit('kb'))));
drop policy if exists kb_hits_add on public.kb_lesson_hits;
create policy kb_hits_add on public.kb_lesson_hits for insert to authenticated
  with check (exists (select 1 from public.kb_lessons l where l.id = lesson_id and l.agency_id = (select public.my_agency())) and (select public.can_view('kb'))
    and exists (select 1 from public.projects p where p.id = project_id and p.agency_id = (select public.my_agency()))
    and ((select public.rls_scope_all()) or coalesce(project_id = any ((select public.rls_member_projects())::uuid[]), false)));

-- ─── причина опоздания ───
create table if not exists public.kb_delays (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  stage_id uuid not null,
  stage_name text not null default '' check (char_length(stage_name) <= 300),
  due_date date not null,
  done_at date not null,
  why text not null check (why in ('client', 'team', 'partner', 'scope')),
  by_id uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (done_at > due_date),
  unique (stage_id, due_date)
);
create index if not exists kb_delays_project on public.kb_delays (project_id, created_at);
alter table public.kb_delays enable row level security;
revoke all on public.kb_delays from public, anon, authenticated;
grant select, delete on public.kb_delays to authenticated;
grant insert (project_id, stage_id, stage_name, due_date, done_at, why), update (project_id, stage_id, stage_name, due_date, done_at, why) on public.kb_delays to authenticated;
grant all on public.kb_delays to service_role;
drop policy if exists kb_delays_scope on public.kb_delays;
create policy kb_delays_scope on public.kb_delays as restrictive for all to authenticated
  using ((select public.rls_scope_all()) or coalesce(project_id = any ((select public.rls_member_projects())::uuid[]), false))
  with check ((select public.rls_scope_all()) or coalesce(project_id = any ((select public.rls_member_projects())::uuid[]), false));
drop policy if exists kb_delays_read on public.kb_delays;
create policy kb_delays_read on public.kb_delays for select to authenticated
  using (exists (select 1 from public.projects p where p.id = project_id and p.agency_id = (select public.my_agency()))
    and ((select public.can_view('kb')) or (select public.can_view('projects'))));
-- причина пишется только про этап этого же проекта. Функция, а не подзапрос: правящий базу знаний может не видеть сами этапы
create or replace function public.kb_stage_of(p_stage uuid, p_project uuid) returns boolean language sql stable security definer set search_path to 'public', 'pg_temp' as $$
  select exists (select 1 from project_stages s where s.id = p_stage and s.project_id = p_project) $$;
revoke all on function public.kb_stage_of(uuid, uuid) from public, anon;
grant execute on function public.kb_stage_of(uuid, uuid) to authenticated;
drop policy if exists kb_delays_write on public.kb_delays;
create policy kb_delays_write on public.kb_delays for all to authenticated
  using (exists (select 1 from public.projects p where p.id = project_id and p.agency_id = (select public.my_agency()))
    and ((select public.can_edit('kb')) or (select public.can_edit('projects'))))
  with check (exists (select 1 from public.projects p where p.id = project_id and p.agency_id = (select public.my_agency()))
    and ((select public.can_edit('kb')) or (select public.can_edit('projects'))) and public.kb_stage_of(stage_id, project_id));

-- ─── итоги ───
create table if not exists public.kb_summaries (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  cycle_no int not null,
  kind text not null check (kind in ('cycle', 'close')),
  period_start date,
  period_end date,
  closed_on date not null,
  facts jsonb not null default '{}'::jsonb,
  note text not null default '' check (char_length(note) <= 4000),
  note_by uuid references public.profiles(id) on delete set null,
  note_at timestamptz,
  created_at timestamptz not null default now(),
  unique (project_id, cycle_no)
);
create index if not exists kb_summaries_agency on public.kb_summaries (agency_id, closed_on desc);
create table if not exists public.kb_summary_money (
  summary_id uuid primary key references public.kb_summaries(id) on delete cascade,
  mrr numeric not null default 0,
  cost numeric not null default 0
);
alter table public.kb_summaries enable row level security;
alter table public.kb_summary_money enable row level security;
revoke all on public.kb_summaries, public.kb_summary_money from public, anon, authenticated;
grant select, update (note) on public.kb_summaries to authenticated;
grant select on public.kb_summary_money to authenticated;
grant all on public.kb_summaries, public.kb_summary_money to service_role;

-- доступ к части проектов: только их итоги; итог удалённого проекта видит тот, кому открыты все проекты
drop policy if exists kb_summaries_scope on public.kb_summaries;
create policy kb_summaries_scope on public.kb_summaries as restrictive for all to authenticated
  using ((select public.rls_scope_all()) or coalesce(project_id = any ((select public.rls_member_projects())::uuid[]), false));
drop policy if exists kb_summaries_read on public.kb_summaries;
create policy kb_summaries_read on public.kb_summaries for select to authenticated
  using (agency_id = (select public.my_agency()) and (select public.can_view('kb')));
drop policy if exists kb_summaries_note on public.kb_summaries;
create policy kb_summaries_note on public.kb_summaries for update to authenticated
  using (agency_id = (select public.my_agency()) and (select public.can_edit('kb')))
  with check (agency_id = (select public.my_agency()) and (select public.can_edit('kb')));
-- какие итоги видны, решают правила kb_summaries: подзапрос идёт от имени вошедшего
drop policy if exists kb_summary_money_read on public.kb_summary_money;
create policy kb_summary_money_read on public.kb_summary_money for select to authenticated
  using ((select public.can_view('finance')) and exists (select 1 from public.kb_summaries s where s.id = summary_id));

create or replace function public.kb_summary_note_stamp() returns trigger language plpgsql set search_path to 'public', 'pg_temp' as $$
begin
  if new.note is distinct from old.note then new.note := btrim(new.note); new.note_by := auth.uid(); new.note_at := now(); end if;
  return new;
end $$;
revoke all on function public.kb_summary_note_stamp() from public, anon, authenticated;
drop trigger if exists kb_summary_note_stamp on public.kb_summaries;
create trigger kb_summary_note_stamp before update of note on public.kb_summaries for each row execute function public.kb_summary_note_stamp();

do $$ declare t text; begin
  foreach t in array array['kb_lesson_hits', 'kb_delays', 'kb_summaries', 'kb_summary_money'] loop
    execute format('drop trigger if exists agency_frozen_guard on public.%I', t);
    execute format('create trigger agency_frozen_guard before insert or update or delete on public.%I for each statement execute function public.agency_frozen_guard()', t);
  end loop;
end $$;

-- Собрать итог одного периода. p_snap — снимок из project_cycles (продление) или null (завершение: считаем по живым таблицам).
-- p_live — этапы ещё не сброшены, их сроки можно брать из project_stages; у старых периодов сроков уже нет.
create or replace function public.kb_summary_write(p_project uuid, p_no int, p_kind text, p_snap jsonb, p_start date, p_end date, p_to timestamptz, p_live boolean)
returns void language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare pr record; v_from timestamptz; v_day date := (p_to at time zone 'Asia/Tashkent')::date; f jsonb; v_id uuid; v_st jsonb; v_t record; v_late int; v_rep int; v_mrr numeric; v_cost numeric; 
begin
  select * into pr from projects where id = p_project; if not found then return; end if;
  -- начало периода: прошлое продление; если продлили пустой проект, снимка нет — тогда день прошлого завершения
  select greatest((select max(c.archived_at) from project_cycles c where c.project_id = p_project and (c.archived_at < p_to or p_kind = 'close' and c.archived_at = p_to)),
    (select max(s.closed_on)::timestamp at time zone 'Asia/Tashkent' from kb_summaries s where s.project_id = p_project and s.cycle_no < p_no and s.kind = 'close')) into v_from;
  if p_live then
    select jsonb_agg(jsonb_build_object('n', s.name, 'due', s.due_date, 'done', case when s.status = 'done' then (s.completed_at at time zone 'Asia/Tashkent')::date end, 'st', s.status) order by s.idx)
      into v_st from project_stages s where s.project_id = p_project;
  else
    select jsonb_agg(jsonb_build_object('n', x->>'name', 'st', x->>'status')) into v_st from jsonb_array_elements(coalesce(p_snap->'stages', '[]'::jsonb)) x;
  end if;
  v_st := coalesce(v_st, '[]'::jsonb);
  /* Опоздание считаем только там, где оно известно: готов, а даты нет — не знаем; срок остался с прошлого периода — не этот
     период; завершили и продлили позже — незакрытый этап меряем днём завершения, а не днём продления. */
  select count(*) into v_late from jsonb_array_elements(v_st) x
   where x->>'due' is not null and (x->>'st' <> 'done' or x->>'done' is not null)
     and (v_from is null or (x->>'due')::date >= (v_from at time zone 'Asia/Tashkent')::date)
     and coalesce((x->>'done')::date, (select k.closed_on from kb_summaries k where k.project_id = p_project and k.cycle_no = p_no and k.kind = 'close'), v_day) > (x->>'due')::date;
  if p_snap is not null then
    -- задача, переехавшая в новый период, свои часы принесёт туда, где её закончат
    select count(*) n, count(*) filter (where x->>'status' = 'done') d, coalesce(sum((x->>'time_spent')::numeric) filter (where coalesce((x->>'moved')::boolean, false) = false), 0) sec
      into v_t from jsonb_array_elements(coalesce(p_snap->'tasks', '[]'::jsonb)) x;
  else
    select count(*) n, count(*) filter (where t.status = 'done') d, coalesce(sum(t.time_spent), 0)::numeric sec into v_t
      from project_tasks t where t.project_id = p_project and (t.status <> 'done' or v_from is null or t.completed_at is null or t.completed_at > v_from);
  end if;
  select (select count(*) from reports r where r.project_id = p_project and (v_from is null or r.published_at > v_from) and r.published_at <= p_to)
       + (select count(*) from project_table_reports r where r.project_id = p_project and (v_from is null or r.published_at > v_from) and r.published_at <= p_to)
       + (select count(*) from project_presentations r where r.project_id = p_project and r.section = 'smm' and r.client_visible and (v_from is null or r.created_at > v_from) and r.created_at <= p_to) into v_rep;
  f := jsonb_build_object('name', pr.name, 'service', coalesce(pr.service, ''), 'sphere', coalesce(pr.category, ''),
    'services', coalesce((select jsonb_agg(distinct s.service) from project_services s where s.project_id = p_project and s.service is not null), '[]'::jsonb),
    'stages', v_st, 'late', v_late, 'tasks', v_t.n, 'tasks_done', v_t.d, 'hours', round(v_t.sec / 3600, 1), 'reports', v_rep, 'dated', p_live,
    'team', coalesce((select jsonb_agg(distinct m.full_name) from profiles m where m.full_name is not null and (m.id = pr.lead_id or coalesce(to_jsonb(pr.leads) ? m.id::text, false) or m.id in (select pm.member_id from project_members pm where pm.project_id = p_project))), '[]'::jsonb),
    'why', coalesce((select jsonb_object_agg(d.why, d.n) from (select k.why, count(*) n from kb_delays k where k.project_id = p_project and (v_from is null or k.created_at > v_from) and k.created_at <= p_to group by k.why) d), '{}'::jsonb));
  insert into kb_summaries (agency_id, project_id, cycle_no, kind, period_start, period_end, closed_on, facts)
    values (pr.agency_id, p_project, p_no, p_kind, p_start, p_end, v_day, f)
    on conflict (project_id, cycle_no) do update set kind = excluded.kind, period_start = excluded.period_start, period_end = excluded.period_end,
      closed_on = case when kb_summaries.kind = 'close' and excluded.kind = 'cycle' then kb_summaries.closed_on else excluded.closed_on end, facts = excluded.facts
    returning id into v_id;
  -- давний период собираем задним числом: сколько он стоил тогда, уже не узнать, сегодняшнюю цену не подставляем
  if not p_live and p_kind = 'cycle' then return; end if;
  select coalesce(sum(s.mrr), 0), coalesce(sum(s.cost), 0) into v_mrr, v_cost from project_services s where s.project_id = p_project and coalesce(s.status, 'active') = 'active';
  if v_mrr = 0 then v_mrr := coalesce(pr.mrr, 0); end if;
  if v_cost = 0 then v_cost := coalesce(pr.cost, 0); end if;
  insert into kb_summary_money (summary_id, mrr, cost) values (v_id, v_mrr, v_cost) on conflict (summary_id) do update set mrr = excluded.mrr, cost = excluded.cost;
end $$;
revoke all on function public.kb_summary_write(uuid, int, text, jsonb, date, date, timestamptz, boolean) from public, anon, authenticated;

/* В какую строку писать. После завершения проекта с этапами или задачами продление всегда приносит снимок этого же периода —
   строка та же, даже если даты договора успели поправить. Пустой проект продлевается без снимка, и номер периода не растёт:
   начало договора другое — значит, период новый, прошлый итог не трогаем. */
create or replace function public.kb_summary_no(p_project uuid, p_start date, p_no int) returns int language plpgsql stable security definer set search_path to 'public', 'pg_temp' as $$
declare r record;
begin
  select s.cycle_no, s.kind, s.period_start, jsonb_array_length(coalesce(s.facts->'stages', '[]'::jsonb)) + coalesce((s.facts->>'tasks')::int, 0) as work into r from kb_summaries s where s.project_id = p_project order by s.cycle_no desc limit 1;
  if not found then return p_no; end if;
  if r.kind = 'close' and (r.work > 0 or r.period_start is not distinct from p_start) then return r.cycle_no; end if;
  return greatest(p_no, r.cycle_no + 1);
end $$;
revoke all on function public.kb_summary_no(uuid, date, int) from public, anon, authenticated;

create or replace function public.kb_summary_on_close() returns trigger language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare a date; b date;
begin
  select c.start_date, c.end_date into a, b from project_contracts c where c.project_id = new.id;
  perform kb_summary_write(new.id, kb_summary_no(new.id, a, coalesce((select max(c.cycle_no) from project_cycles c where c.project_id = new.id), 0) + 1), 'close', null, a, b, now(), true);
  return null;
exception when others then raise warning 'kb_summary_on_close: %', sqlerrm; return null;
end $$;
revoke all on function public.kb_summary_on_close() from public, anon, authenticated;
drop trigger if exists kb_summary_on_close on public.projects;
create trigger kb_summary_on_close after update of status on public.projects for each row
  when (new.status = 'done' and old.status is distinct from 'done') execute function public.kb_summary_on_close();

create or replace function public.kb_summary_on_cycle() returns trigger language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
begin
  perform kb_summary_write(new.project_id, kb_summary_no(new.project_id, new.period_start, new.cycle_no), 'cycle', new.snapshot, new.period_start, new.period_end, new.archived_at, true);
  return null;
exception when others then raise warning 'kb_summary_on_cycle: %', sqlerrm; return null;
end $$;
revoke all on function public.kb_summary_on_cycle() from public, anon, authenticated;
drop trigger if exists kb_summary_on_cycle on public.project_cycles;
create trigger kb_summary_on_cycle after insert on public.project_cycles for each row execute function public.kb_summary_on_cycle();

-- то, что уже случилось: прошлые периоды и завершённые проекты. Повторный запуск готовые строки не трогает
do $$ declare r record; begin
  for r in select c.* from project_cycles c where not exists (select 1 from kb_summaries s where s.project_id = c.project_id and s.cycle_no = c.cycle_no) loop
    begin perform kb_summary_write(r.project_id, r.cycle_no, 'cycle', r.snapshot, r.period_start, r.period_end, r.archived_at, false);
    exception when others then raise warning 'kb_memory, период %: %', r.id, sqlerrm; end;
  end loop;
  for r in select p.id, p.closed_at, k.start_date, k.end_date, coalesce((select max(c.cycle_no) from project_cycles c where c.project_id = p.id), 0) + 1 as no
             from projects p left join project_contracts k on k.project_id = p.id where p.status = 'done' loop
    if not exists (select 1 from kb_summaries s where s.project_id = r.id and s.cycle_no = r.no) then
      begin perform kb_summary_write(r.id, r.no, 'close', null, r.start_date, r.end_date, coalesce(r.closed_at, now()), true);
      exception when others then raise warning 'kb_memory, проект %: %', r.id, sqlerrm; end;
    end if;
  end loop;
end $$;
commit;
