-- «Мониторинг» в кабинете клиента: вид QR-кодов, чтобы клиент видел и скачивал ровно тот код, что напечатан.
-- link_list клиенту дизайн не отдаёт и дальше: там вместе с ним идёт правка. Здесь — только цвета, форма, надпись и логотип живых кодов одного проекта,
-- {<QR-код>: дизайн}. Кому видно — решает _links_visible: клиенту — свой проект и только с включённым модулем, сотруднику — по его праву.
create or replace function public.link_qr_looks(p_project uuid) returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_object_agg(l.id, m.design), '{}') from public._links_visible() l join public.link_places m on m.link_id = l.id and m.main and m.kind = 'qr' where l.project_id = p_project $$;
revoke all on function public.link_qr_looks(uuid) from public, anon;
grant execute on function public.link_qr_looks(uuid) to authenticated;

-- ─── Откат: supabase/rollback/20261231110000_link_client_qr.down.sql ───
