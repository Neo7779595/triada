/* probe_agcols — кабинет не просит у таблицы agencies скрытые колонки.

   После миграции 20261211050000 кабинету не выданы пароль владельца (access_pass),
   его логин (access_login), токен бота (tg_bot_token), чат владельца (tg_owner_chat)
   и код командной группы (tg_team_code). Запрос, который их просит, — или «*», или
   .select() без колонок после правки (это тоже «*»), — получит отказ базы, и экран
   молча опустеет. Проверяем каждый запрос к agencies в index.html. Без браузера. */
const fs = require('fs');
const path = require('path');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const src = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const HIDDEN = ['access_pass', 'access_login', 'tg_bot_token', 'tg_owner_chat', 'tg_team_code'];

const calls = [];
const re = /from\(\s*['"]agencies['"]\s*\)/g; let m;
while ((m = re.exec(src))) {
  /* цепочка до конца выражения: до «;» или перевода строки после закрывающей скобки */
  let end = src.indexOf(';', m.index); if (end < 0) end = src.length;
  const chain = src.slice(m.index, Math.min(end, m.index + 600));
  calls.push({ line: src.slice(0, m.index).split('\n').length, chain });
}
ok('запросы к agencies найдены', calls.length >= 8, calls.length);
const star = calls.filter(c => /\.select\(\s*['"]\*['"]\s*\)/.test(c.chain) || /\.select\(\s*\)/.test(c.chain));
ok('ни один не просит «*» и не зовёт .select() без колонок', star.length === 0, star.map(c => c.line));
const hid = calls.filter(c => HIDDEN.some(h => new RegExp('\\.select\\([^)]*\\b' + h + '\\b').test(c.chain)));
ok('ни один не просит скрытые колонки', hid.length === 0, hid.map(c => c.line));
const upd = calls.filter(c => /\.update\(/.test(c.chain) && HIDDEN.some(h => new RegExp('\\b' + h + '\\s*:').test(c.chain)));
ok('ни один не пишет скрытые колонки', upd.length === 0, upd.map(c => c.line));
ok('код командной группы кабинет берёт у базы функцией agency_team_code', /rpc\(\s*['"]agency_team_code['"]\s*\)/.test(src));

console.log('\n' + pass + ' ok · ' + fail + ' fail');
process.exit(fail ? 1 : 0);
