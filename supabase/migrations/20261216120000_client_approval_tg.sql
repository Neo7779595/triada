-- Клиент согласует материал прямо в Telegram-группе проекта.
--
-- Карточка «Материалы на согласование» (tg-send) несёт кнопки «✓ Согласовать» и
-- «✎ Есть правки». Нажатие приходит в tg-client; решает эта функция — так же, как
-- кабинет клиента: меняет запись task_approvals, а триггеры tappr_guard / tappr_apply
-- проставляют исполнителя и закрывают задачу или возвращают её в работу.
--
-- Кто вправе (решение владельца 16.12.2026): любой участник группы проекта, кроме
-- сотрудников агентств. Проверяем:
--   * запись есть и ждёт решения (pending) — второй раз не решить;
--   * нажали в группе ЭТОГО проекта (chat_id = projects.tg_chat_id) — кнопку,
--     пересланную в другой чат, не примем;
--   * нажал не сотрудник (действующий профиль с этим Telegram — владелец,
--     сотрудник, суперадмин): решение клиента за клиента команда не принимает;
--   * «Есть правки» — только с комментарием, как в кабинете.
-- В записи остаётся, что решили в Telegram и как подписан нажавший (decided_via,
-- decided_name): профиля у клиента в группе может и не быть.
-- verdict 'check' — только проверка «можно ли» (перед вопросом «Что поправить?»).
--
-- Вызывает только служба (tg-client, ключ service_role): кто нажал, берётся из
-- подтверждённого апдейта Telegram (секрет вебхука), не из браузера.
-- Ожидание комментария — tg_client_review_waits (чат + человек), 10 минут.
-- Повторный запуск безопасен.

begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

alter table public.task_approvals add column if not exists decided_via text;
alter table public.task_approvals add column if not exists decided_name text;

create table if not exists public.tg_client_review_waits (
  chat_id text not null,
  tg_user_id text not null,
  approval_id uuid not null references public.task_approvals(id) on delete cascade,
  card_msg_id bigint,
  prompt_msg_id bigint,
  created_at timestamptz not null default now(),
  primary key (chat_id, tg_user_id)
);
alter table public.tg_client_review_waits enable row level security;
revoke all on public.tg_client_review_waits from public, anon, authenticated;
grant select, insert, update, delete on public.tg_client_review_waits to service_role;

create or replace function public.client_approval_decide_tg(
  p_approval uuid, p_chat text, p_tg_user text, p_tg_name text, p_verdict text, p_comment text default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  a record; r record;
  v_name text := nullif(left(btrim(coalesce(p_tg_name, '')), 120), '');
  v_cm   text := nullif(left(btrim(coalesce(p_comment, '')), 2000), '');
begin
  if p_verdict is null or p_verdict not in ('approved', 'changes', 'check') then
    return jsonb_build_object('ok', false, 'reason', 'bad_verdict');
  end if;
  if p_approval is null or coalesce(p_chat, '') = '' or coalesce(p_tg_user, '') = '' then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  select ta.id, ta.project_id, ta.task_id, ta.title, ta.stage_name, ta.status,
         p.name as project_name, p.tg_chat_id
    into a
    from public.task_approvals ta join public.projects p on p.id = ta.project_id
   where ta.id = p_approval
   for update of ta;
  if not found then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  if a.tg_chat_id is null or a.tg_chat_id::text <> p_chat then
    return jsonb_build_object('ok', false, 'reason', 'wrong_chat');
  end if;
  if exists (select 1 from public.profiles pr
              where pr.tg_user_id::text = p_tg_user and pr.archived_at is null
                and pr.role in ('agency_owner', 'member', 'superadmin')) then
    return jsonb_build_object('ok', false, 'reason', 'staff', 'title', a.title);
  end if;
  if a.status is distinct from 'pending' then
    return jsonb_build_object('ok', false, 'reason', 'decided', 'status', a.status, 'title', a.title);
  end if;
  if p_verdict = 'check' then
    return jsonb_build_object('ok', true, 'title', a.title);
  end if;
  if p_verdict = 'changes' and v_cm is null then
    return jsonb_build_object('ok', false, 'reason', 'need_comment', 'title', a.title);
  end if;
  update public.task_approvals
     set status = p_verdict, comment = v_cm, decided_via = 'telegram', decided_name = v_name
   where id = p_approval
   returning sent_by, task_assignee into r;
  return jsonb_build_object('ok', true, 'status', p_verdict, 'title', a.title, 'stage_name', a.stage_name,
    'project_id', a.project_id, 'project_name', a.project_name, 'task_id', a.task_id,
    'sent_by', r.sent_by, 'task_assignee', r.task_assignee, 'comment', v_cm, 'name', v_name);
end $$;
revoke all on function public.client_approval_decide_tg(uuid, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.client_approval_decide_tg(uuid, text, text, text, text, text) to service_role;

commit;

-- ─── Откат (вручную, если понадобится) ───────────────────────────────────
-- drop function if exists public.client_approval_decide_tg(uuid, text, text, text, text, text);
-- drop table if exists public.tg_client_review_waits;
-- (колонки decided_via / decided_name можно оставить — их никто не обязан заполнять)
