-- Решение по утверждению задачи — одной функцией в базе, для платформы и бота.
--
-- Утверждающий может принять работу или вернуть её на доработку с комментарием —
-- в платформе или прямо в Telegram, кнопками под карточкой «Просят проверить».
-- Кто вправе решать, проверяет база, а не интерфейс и не бот:
--   — сотрудник того же агентства, не в архиве и не клиент;
--   — задача сейчас «На утверждении» и ждёт команду, а не клиента;
--   — это назначенный утверждающий, владелец агентства, руководитель (is_director)
--     или PM, который ведёт этот проект, — ровно как agCanEditProject в платформе.
-- Таймеры считаются так же, как при нажатии в платформе (tTaskMove): время на
-- утверждении копится в review_spent, при возврате снова идёт рабочий таймер.
-- Кто решил — пишут триггеры истории (auth.uid() ставим на время вызова), а
-- комментарий ложится событием «verdict» в историю проекта.
--
-- Заодно: pev_log — внутренняя функция журнала. Её вызывают только триггеры
-- (все SECURITY DEFINER), а право выполнять её было у всех, включая anon:
-- в историю любого проекта можно было вписать что угодно. Право снимаем.

begin;
set local lock_timeout = '3s';
set local statement_timeout = '60s';

revoke execute on function public.pev_log(uuid, text, uuid, text, text, jsonb, uuid) from public, anon, authenticated;

-- Бот ждёт комментарий к возврату: следующее сообщение в этом чате — он.
create table if not exists public.tg_review_wait (
  chat_id     text primary key,
  task_id     uuid not null references public.project_tasks(id) on delete cascade,
  profile_id  uuid not null references public.profiles(id) on delete cascade,
  card_msg_id bigint,                 -- карточка «Просят проверить»: снять с неё кнопки после решения
  prompt_msg_id bigint,               -- вопрос «Что поправить?»: тоже без кнопок после решения
  created_at  timestamptz not null default now()
);
alter table public.tg_review_wait add column if not exists prompt_msg_id bigint;
alter table public.tg_review_wait enable row level security;
revoke all on public.tg_review_wait from public, anon, authenticated;

create or replace function public._review_decide(p_task uuid, p_actor uuid, p_verdict text, p_comment text, p_source text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  t  public.project_tasks%rowtype;
  a  record;
  pr record;
  v_now timestamptz := now();
  v_new text;
  v_rs bigint;
  v_c text;
  v_lead boolean;
begin
  -- check — те же проверки без изменений: бот спрашивает «Что поправить?»
  -- только у того, кто вправе вернуть задачу, а не после того, как человек
  -- написал комментарий впустую.
  if p_verdict is null or p_verdict not in ('approve', 'changes', 'check') then
    return jsonb_build_object('ok', false, 'reason', 'bad_verdict');
  end if;
  select id, role, agency_id, full_name, archived_at, is_pm, is_director, permissions
    into a from public.profiles where id = p_actor;
  if a.id is null or a.archived_at is not null or coalesce(a.role::text, '') in ('', 'client') then
    return jsonb_build_object('ok', false, 'reason', 'no_actor');
  end if;
  select * into t from public.project_tasks where id = p_task for update;
  if t.id is null then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  select id, name, agency_id, lead_id, leads into pr from public.projects where id = t.project_id;
  if pr.id is null or (a.role::text is distinct from 'superadmin' and pr.agency_id is distinct from a.agency_id) then
    return jsonb_build_object('ok', false, 'reason', 'forbidden');
  end if;
  -- Статус — сотруднику своего агентства, без названия: кто решал в платформе и
  -- потом нажал кнопку в боте, должен услышать «уже решили», а не «нет права».
  if t.status <> 'review' then
    return jsonb_build_object('ok', false, 'reason', 'not_in_review', 'status', t.status);
  end if;
  if coalesce(t.review_kind, '') = 'client' then
    return jsonb_build_object('ok', false, 'reason', 'client_review');
  end if;
  -- Каждое условие сведено к true/false: NULL в цепочке OR (ведущий не указан)
  -- превратил бы «нет прав» в «неизвестно» — и проверка пропустила бы всех.
  v_lead := coalesce(pr.lead_id = p_actor, false) or coalesce(pr.leads @> to_jsonb(p_actor::text), false);
  if not (coalesce(t.review_by = p_actor, false)
          or coalesce(a.role::text in ('superadmin', 'agency_owner'), false)
          or coalesce(a.is_director, false)
          or (coalesce(a.is_pm, false) and v_lead)) then
    return jsonb_build_object('ok', false, 'reason', 'forbidden');
  end if;
  if p_verdict = 'check' then
    return jsonb_build_object('ok', true, 'check', true, 'task_id', t.id, 'title', t.title, 'status', t.status);
  end if;

  v_new := case p_verdict when 'approve' then 'done' else 'active' end;
  v_rs  := coalesce(t.review_spent, 0)
         + case when t.review_started is not null then greatest(0, floor(extract(epoch from v_now - t.review_started)))::bigint else 0 end;
  v_c   := nullif(btrim(coalesce(p_comment, '')), '');
  if v_c is not null and length(v_c) > 2000 then v_c := left(v_c, 2000); end if;

  -- Триггеры истории берут автора из auth.uid(): на время вызова это решивший.
  perform set_config('request.jwt.claim.sub', p_actor::text, true);
  update public.project_tasks
     set status = v_new, review_spent = v_rs, review_started = null,
         timer_started = case when v_new = 'active' then v_now else null end,
         review_by = null, review_kind = null
   where id = t.id;
  perform public.pev_log(t.project_id, 'task', t.id, 'verdict', t.title,
    jsonb_build_object('to', p_verdict, 'comment', v_c, 'source', coalesce(p_source, 'platform')), p_actor);

  return jsonb_build_object('ok', true, 'verdict', p_verdict, 'status', v_new, 'task_id', t.id, 'title', t.title,
    'project_id', t.project_id, 'project_name', pr.name, 'assignee_id', t.assignee_id,
    'stage_name', (select s.name from public.project_stages s where s.id = t.stage_id),
    'actor_id', a.id, 'actor_name', a.full_name, 'comment', v_c);
end $$;
revoke all on function public._review_decide(uuid, uuid, text, text, text) from public, anon, authenticated;

-- Платформа: решает тот, кто вошёл.
create or replace function public.review_decide(p_task uuid, p_verdict text, p_comment text default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
begin
  if auth.uid() is null then return jsonb_build_object('ok', false, 'reason', 'not_authenticated'); end if;
  return public._review_decide(p_task, auth.uid(), p_verdict, p_comment, 'platform');
end $$;
revoke all on function public.review_decide(uuid, text, text) from public, anon;
grant execute on function public.review_decide(uuid, text, text) to authenticated;

-- Бот: решает тот, кто нажал кнопку в Telegram. Его номер даёт сам Telegram
-- (update.callback_query.from.id), а не текст; вызывать может только бот (service_role).
create or replace function public.review_decide_tg(p_task uuid, p_tg_user text, p_verdict text, p_comment text default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_id uuid; v_n int;
begin
  -- Один Telegram — один живой сотрудник. Если профилей несколько (так быть не
  -- должно), решать за кого-то наугад нельзя: отказ.
  select count(*), min(id::text)::uuid into v_n, v_id from public.profiles
   where tg_user_id = p_tg_user and archived_at is null and coalesce(p_tg_user, '') <> ''
     and coalesce(role::text, '') not in ('', 'client');
  if v_n > 1 then return jsonb_build_object('ok', false, 'reason', 'ambiguous'); end if;
  if v_id is null then return jsonb_build_object('ok', false, 'reason', 'no_actor'); end if;
  return public._review_decide(p_task, v_id, p_verdict, p_comment, 'telegram');
end $$;
revoke all on function public.review_decide_tg(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.review_decide_tg(uuid, text, text, text) to service_role;

commit;

-- ─── Откат (вручную, если понадобится) ───────────────────────────────────
-- drop function if exists public.review_decide_tg(uuid, text, text, text);
-- drop function if exists public.review_decide(uuid, text, text);
-- drop function if exists public._review_decide(uuid, uuid, text, text, text);
-- drop table if exists public.tg_review_wait;
-- grant execute on function public.pev_log(uuid, text, uuid, text, text, jsonb, uuid) to authenticated;  -- прежнее (небезопасное) состояние
