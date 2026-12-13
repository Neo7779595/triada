/* Права на заведение людей и проектов — чистые функции, без сети.
   Одинаковый файл лежит в provision-client и provision-member (сверяет tests/probe_provision.js).

   Модель — как в базе (can_edit), только строже: владелец и суперадмин могут всё; сотрудник — только с явным
   правом «править» нужного раздела (permissions[раздел].edit === true, строка «true» — не право); клиент —
   ничего; уволенный (archived_at) и сотрудник без агентства — ничего (в базе can_edit этого не проверяет). Функции ходят в базу служебным ключом, поэтому правила базы их не останавливают: проверять
   обязаны они сами. До 2026-12-13 обе пускали любого сотрудника агентства — без права на команду можно
   было завести себе второй вход с любыми правами. */

/** может ли править раздел mod: 'team' — заводить сотрудников, 'projects' — заводить проекты */
export function canEdit(p, mod) {
  if (!p || p.archived_at) return false;
  if (p.role === 'superadmin') return true;
  if (!p.agency_id) return false;
  if (p.role === 'agency_owner') return true;
  if (p.role !== 'member') return false;
  const m = (p.permissions && typeof p.permissions === 'object') ? p.permissions[mod] : null;
  return !!(m && m.edit === true);
}

/** видит все проекты агентства (как can_bypass_project_scope / my_project_scope = 'all' в базе) */
export function seesAllProjects(p) {
  if (!p) return false;
  if (p.role === 'superadmin' || p.role === 'agency_owner' || p.is_director) return true;
  const s = p.permissions && p.permissions.projects && p.permissions.projects.scope;
  return !s || s === 'all';
}

/** создатель нового проекта входит в его команду: иначе сотрудник «свои проекты» сразу его теряет */
export function joinAsCreator(p) {
  return !!p && p.role === 'member' && !seesAllProjects(p);
}

/** привязать клиента к уже существующему проекту: свой проект агентства, клиента у него ещё нет,
    и проект виден вызывающему (весь список или он в команде проекта) */
export function attachAllowed(p, project, inTeam) {
  if (!canEdit(p, 'projects') || !project) return false;
  if (p.role !== 'superadmin' && project.agency_id !== p.agency_id) return false;
  if (project.client_id) return false;
  return seesAllProjects(p) || !!inTeam;
}
