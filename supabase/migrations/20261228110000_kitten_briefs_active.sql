-- «Кто чем занят»: у человека показываем три задачи в работе, но говорим, сколько их всего (act) — иначе список выглядит полным.
-- Меняем два места в _kitten_brief_data (20261228090000), остальное тело то же. Повторный запуск безопасен.
begin;
set local lock_timeout = '3s';
do $$
declare s text := pg_get_functiondef('public._kitten_brief_data(uuid, text, text, uuid[], text[], timestamptz)'::regprocedure);
  a text := 'count(t.id) filter (where t.due = td) nw';
  b text := 'jsonb_build_object(''now'', (select';
begin
  if s like '%''act''%' then return; end if;
  if (length(s) - length(replace(s, a, ''))) / length(a) <> 1 or (length(s) - length(replace(s, b, ''))) / length(b) <> 1 then
    raise exception '_kitten_brief_data: ждали по одному месту';
  end if;
  execute replace(replace(s, a, a || ', count(t.id) filter (where t.st = ''active'' or t.run) act'), b, 'jsonb_build_object(''act'', c.act, ''now'', (select');
end $$;
commit;

-- ─── Откат: выполнить определение _kitten_brief_data из 20261228090000_kitten_briefs.sql ───
