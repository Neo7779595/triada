/* probe_publish — на detroyd.com публикуется только сайт: код серверных функций, миграции базы, проверки и
   служебные файлы разработки не выкладываются.

   Vercel выкладывает весь репозиторий, кроме того, что перечислено в .vercelignore. До 2026-12-13 там не было
   supabase/: код всех серверных функций (бот, выдача доступа, интеграции) и все миграции базы с правилами
   доступа отдавались по адресу detroyd.com/supabase/… любому.

   [I] .vercelignore исключает supabase/, tests/, .github/, .claude/, CLAUDE.md.
   [R] Ни одна публикуемая страница и ни один скрипт сайта не ссылаются на файлы из supabase/ — исключение
       ничего на сайте не сломает. */
const fs = require('fs');
const path = require('path');
let pass = 0, fail = 0;
function ok(name, cond, info) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (info !== undefined ? '  → ' + JSON.stringify(info) : '')); }
}
const ROOT = path.join(__dirname, '..');

const ign = fs.readFileSync(path.join(ROOT, '.vercelignore'), 'utf8').split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith('#'));
const has = (p) => ign.some(l => l.replace(/^\//, '').replace(/\/$/, '') === p);
/* отрицание «!supabase/…» вернуло бы файл в публикацию — такого быть не должно */
const unignored = ign.filter(l => /^!/.test(l) && /^!\/?(supabase|tests|\.github|\.claude)(\/|$)/.test(l));
console.log('[I] что не выкладывается');
ok('[I] код серверных функций и миграции базы (supabase/) не публикуются на сайте', has('supabase') && unignored.length === 0, { ign, unignored });
ok('[I] проверки, настройки CI и разработки (tests/, .github/, .claude/, CLAUDE.md) — тоже', ['tests', '.github', '.claude', 'CLAUDE.md'].every(has), ign);

console.log('[R] сайт не зависит от supabase/');
const skip = new Set(ign.map(l => l.replace(/^\//, '').replace(/\/$/, '')).concat(['.git', 'node_modules']));
const refs = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = path.relative(ROOT, path.join(dir, e.name));
    if (skip.has(rel) || skip.has(e.name)) continue;
    if (e.isDirectory()) { walk(path.join(dir, e.name)); continue; }
    if (!/\.(html?|js|mjs|css|json|xml|txt|webmanifest)$/i.test(e.name)) continue;
    const s = fs.readFileSync(path.join(dir, e.name), 'utf8');
    /* ссылка на файл из supabase/: "supabase/…", "/supabase/…", "./…", "../supabase/…", detroyd.com/supabase/… —
       не домен supabase.co, не github.com/supabase и не «@supabase/…» внутри библиотек */
    const re = /(^|["'(=\s]|\.\.?\/|detroyd\.com\/)\/?supabase\/[^\s"')]/g;
    let m; while ((m = re.exec(s))) refs.push(rel + ':' + (s.slice(0, m.index).split('\n').length));
  }
})(ROOT);
ok('[R] ни одна публикуемая страница не ссылается на файлы из supabase/', refs.length === 0, refs.slice(0, 10));

console.log(`\n${pass} ok · ${fail} fail`);
process.exit(fail ? 1 : 0);
