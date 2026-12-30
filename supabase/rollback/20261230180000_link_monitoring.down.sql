-- Откат 20261230180000_link_monitoring. ВНИМАНИЕ: удаляет ссылки, QR-коды и всю статистику переходов; напечатанные коды перестают вести.
--
-- Нужно только остановить счёт, а ссылки пусть ведут — откат НЕ нужен, хватит одной строки:
--   revoke execute on function public.link_hit(text, jsonb) from service_role;      -- вернуть: grant execute … to service_role;
--
-- Перед откатом снимите копию таблиц: links, link_places, link_designs, link_groups, link_clicks, link_days, _link_roll, _link_keys (без неё все прежние гости станут новыми) и обязательно _link_gone —
-- без неё восстановленная система отдаст новому клиенту код, который уже напечатан на бумаге.
-- Обычная работа не встанет: удаление таблиц со ссылками на agencies, projects и profiles на миг закрывает эти таблицы, поэтому ждём свою очередь не дольше
-- трёх секунд. Не дождались — ничего не изменилось, просто запустите ещё раз. cascade не используем: если к таблицам привязали что-то новое, откат скажет об этом, а не удалит молча.
begin;
set local lock_timeout = '3s';
do $$ begin
  if to_regclass('cron.job') is not null then perform cron.unschedule(jobid) from cron.job where jobname in ('link-roll', 'link-warm'); end if;
end $$;
drop policy if exists link_pulse_read on public.link_pulse;
drop function if exists public._links_visible(), public._links_seen();                                  -- возвращает строки links, поэтому раньше таблицы
drop table if exists public.link_clicks, public.link_days, public.link_pulse, public.link_places, public.link_designs, public.link_groups, public.links,
  public._link_salts, public._link_keys, public._link_gone, public._link_roll, public._link_seen, public._link_counts, public._link_skips, public._link_gaps;
do $$ declare f text; begin
  foreach f in array array[
      'link_roll()', 'link_copies()', 'link_hit(text, jsonb)', 'link_gap(bigint, bigint, integer)', 'link_to(text)', 'link_stats(jsonb)', 'link_list(jsonb)', 'link_projects(jsonb)', 'link_compare(jsonb)', 'link_pulse_see(uuid, uuid)',
      'link_save(jsonb)', 'link_act(text, uuid[], text)', 'link_code_suggest(text, uuid)', 'link_code_check(text)', 'link_url_check(text)', 'link_designs_get()', 'link_design_save(uuid, text, jsonb)',
      'link_design_del(uuid)', 'link_groups_get()', 'link_group_save(jsonb)', 'link_group_del(uuid)', 'link_client_show(uuid, boolean)',
      '_link_code_keep()', '_link_url_norm(text)', '_link_path(text)', '_link_url_bad(text)', '_link_slug(text)', '_link_code_busy(text)', '_link_rand(integer)', '_link_code_new(text)',
      '_link_projects_visible()', '_link_can_edit(uuid)', '_link_group_projects(uuid)', '_link_scope(jsonb)', '_link_span(jsonb)', '_link_growth(bigint, bigint)', '_link_raw_only(jsonb)', '_link_ns(jsonb)',
      '_link_since()', '_link_raw(integer[], date, date, jsonb)', '_link_daily(integer[], date, date, jsonb)', '_link_was(integer[], jsonb)', '_link_people(text, integer[], date, date, jsonb)', '_link_tidy()',
      '_link_prev(jsonb, bigint, date)', '_link_vals(jsonb, text)', '_link_srcs(jsonb)', '_link_new(integer[], integer[], date, date, jsonb)', '_link_key(uuid)', '_link_insights(bigint[], bigint[], date, date)', '_link_less(bigint[], bigint[], date)', '_link_rows(bigint[])', '_link_bar(date, date, integer)',
      '_link_spark(bigint[], integer)', '_link_cells(jsonb, integer[])', '_link_ring(uuid, uuid)', '_link_url_take(text, text)', '_link_design_take(jsonb)', '_link_place_put(uuid, jsonb)',
      '_link_say(boolean, boolean, timestamptz, text, text, jsonb, text, text)', '_link_utm(boolean, boolean, text, text, text)', '_link_hash(text, text, text)', '_link_salt(date)', '_link_more(text, timestamptz)', '_link_skip(integer, date)',
      '_link_over(integer, text)'] loop
    execute format('drop function if exists public.%s', f);
  end loop;
end $$;
update public.projects set client_views = client_views - 'monitoring' where client_views ? 'monitoring';
commit;
