/* probe_tgstaff — кто вправе слать сотруднику сообщение через бота (tg-staff).

   supabase/functions/tg-staff/auth.mjs — чистые функции, без сети. Раньше tg-staff
   звали публичным ключом сайта, и «Новую задачу» от имени бота мог прислать любой,
   кто знает id профиля. Ожидания (по правилам в шапке auth.mjs):
     служба (ключ service_role) — любое известное событие;
     сотрудник — своему агентству: новая задача, просьба проверить, вердикт, решение клиента;
       напоминание о сроке — нет (только служба); чужому агентству — нет;
     клиент — только «решение клиента» и только своему агентству;
     тест — только себе; суперадмин — любому агентству;
     без входа, уволенный, без роли — отказ «unauthorized»; неизвестное событие — отказ всем.
   Подпись «Поставил — …» берётся из профиля вызывающего по правилам кабинета (_tgBy). */
const path = require('path');
const { pathToFileURL } = require('url');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

(async () => {
  const A = await import(pathToFileURL(path.join(__dirname, '..', 'supabase', 'functions', 'tg-staff', 'auth.mjs')).href);
  const svc = { kind: 'service' };
  const mem = { kind: 'user', id: 'm1', role: 'member', agency_id: 'AG1', archived_at: null, full_name: 'Аня' };
  const own = { kind: 'user', id: 'o1', role: 'agency_owner', agency_id: 'AG1', archived_at: null, full_name: 'Владелец' };
  const cli = { kind: 'user', id: 'c1', role: 'client', agency_id: 'AG1', archived_at: null };
  const sup = { kind: 'user', id: 's1', role: 'superadmin', agency_id: null, archived_at: null };
  const r1 = { id: 'm2', agency_id: 'AG1' }, r2 = { id: 'x9', agency_id: 'AG2' }, self = { id: 'm1', agency_id: 'AG1' };
  const az = (c, r, e) => A.authorize(c, r, e);

  console.log('[A] служба и вход');
  ok('служба — любое событие, в том числе напоминание о сроке', ['new_task', 'deadline_reminder', 'review_request', 'test'].every(e => az(svc, r2, e).ok));
  ok('без входа — unauthorized', az(null, r1, 'new_task').why === 'unauthorized');
  ok('уволенный — unauthorized', az({ ...mem, archived_at: '2026-01-01' }, r1, 'new_task').why === 'unauthorized');
  ok('без роли — unauthorized', az({ ...mem, role: null }, r1, 'new_task').why === 'unauthorized');
  ok('неизвестное событие — отказ даже службе', az(svc, r1, 'spam').ok === false && az(mem, r1, 'spam').ok === false);

  console.log('[B] сотрудник');
  ok('своему агентству — новая задача, просьба проверить, вердикт, решение клиента',
    ['new_task', 'review_request', 'review_verdict', 'client_decision'].every(e => az(mem, r1, e).ok));
  ok('чужому агентству — нет', az(mem, r2, 'new_task').why === 'forbidden');
  ok('напоминание о сроке — только служба', az(mem, r1, 'deadline_reminder').why === 'forbidden');
  ok('адресата нет — forbidden, как и чужой: не подсказываем, какие id существуют', az(mem, null, 'new_task').why === 'forbidden');
  ok('тест — только себе', az(mem, self, 'test').ok && az(mem, r1, 'test').why === 'forbidden');

  console.log('[C] клиент и суперадмин');
  ok('клиент — решение клиента своему агентству', az(cli, r1, 'client_decision').ok);
  ok('клиент — не «новая задача» и не чужому агентству', az(cli, r1, 'new_task').why === 'forbidden' && az(cli, r2, 'client_decision').why === 'forbidden');
  ok('суперадмин — любому агентству', az(sup, r2, 'new_task').ok);

  console.log('[D] подпись и ключи');
  const d = A.signedBy(mem, { by: 'Генеральный директор', title: 'X' }, 'Студия');
  ok('«Поставил» — по профилю вызывающего, а не из запроса: сотрудник — «Аня»', d.by === 'Аня' && d.title === 'X', d);
  ok('директор — «Аня · Директор», проект-менеджер — «Аня · Проект-менеджер», без имени — «Коллега»',
    A.byLine({ ...mem, is_director: true }) === 'Аня · Директор' && A.byLine({ ...mem, is_pm: true }) === 'Аня · Проект-менеджер'
    && A.byLine({ ...mem, full_name: ' ' }) === 'Коллега');
  ok('владелец — «Генеральный профиль · Студия», как в кабинете (_tgBy)', A.signedBy(own, { by: 'x' }, 'Студия').by === 'Генеральный профиль · Студия'
    && A.byLine(own, '') === 'Генеральный профиль · Агентство');
  ok('без поля by — не добавляем', !('by' in A.signedBy(mem, { title: 'X' }, 'Студия')));
  ok('службе верим — подпись как пришла', A.signedBy(svc, { by: 'Бот' }, 'Студия').by === 'Бот');
  ok('длинное имя — не больше 120 знаков', A.signedBy({ ...mem, full_name: 'Я'.repeat(200) }, { by: '' }).by.length === 120);
  ok('отказ — по-русски', A.denyText('unauthorized') === 'войдите в кабинет заново — уведомление не ушло' && A.denyText('forbidden') === 'нет прав на это уведомление');
  ok('Bearer-токен из заголовка', A.bearer('Bearer abc') === 'abc' && A.bearer('bearer   abc') === 'abc' && A.bearer('Basic abc') === '' && A.bearer('') === '');
  ok('ключ службы — точное совпадение, пустой не подходит', A.sameStr('k1', 'k1') && !A.sameStr('k1', 'k2') && !A.sameStr('k1', 'k12') && !A.sameStr('', ''));

  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  process.exit(fail ? 1 : 0);
})();
