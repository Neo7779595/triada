/* probe_fnkeys — в коде функций Supabase нет ключей.

   Код функций видит каждый, у кого есть доступ к проекту, а теперь и репозиторий.
   Ключ, вписанный в код (или запасной «|| "…"» к секрету), — это ключ, известный всем:
   так было с ключом публикации мини-приложения — с ним любой мог перезаписать
   приложение у всех пользователей бота и перенастроить вебхук.
   Проверяем каждый .ts/.mjs в supabase/functions:
     1) секрет из окружения (имя с KEY / SECRET / TOKEN / PASSWORD) без запасного литерала;
     2) нет сравнения параметра запроса с литералом (…searchParams.get(…) === "…");
     3) ключи публикации и админ-действий сравниваются функцией за постоянное время. */
const fs = require('fs');
const path = require('path');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

const root = path.join(__dirname, '..', 'supabase', 'functions');
const files = [];
(function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) {
  const p = path.join(d, e.name);
  if (e.isDirectory()) walk(p); else if (/\.(ts|mjs|js)$/.test(e.name)) files.push(p);
} })(root);

console.log('[A] секреты — только из окружения');
const fallback = [], literalCmp = [];
for (const f of files) {
  const src = fs.readFileSync(f, 'utf8'), rel = path.relative(root, f);
  const re = /Deno\.env\.get\(\s*["']([A-Z0-9_]*(?:KEY|SECRET|TOKEN|PASSWORD)[A-Z0-9_]*)["']\s*\)\s*(?:\|\||\?\?)\s*(["'`])([^"'`]{6,})\2/g;
  let m; while ((m = re.exec(src))) fallback.push(rel + ': ' + m[1]);
  const re2 = /searchParams\.get\([^)]*\)\s*[!=]==?\s*["'`][^"'`]{6,}["'`]/g;
  while ((m = re2.exec(src))) literalCmp.push(rel + ': ' + m[0].slice(0, 60));
}
ok('файлов функций найдено больше пяти', files.length > 5, files.length);
ok('ни у одного секрета нет запасного значения в коде', fallback.length === 0, fallback);
ok('параметры запроса не сравниваются с вписанными ключами', literalCmp.length === 0, literalCmp);

console.log('[B] ключ публикации и админ-действий');
const keyed = ['mini/index.ts', 'html-upload/index.ts', 'bot-config/index.ts', 'tg-client/index.ts'];
for (const k of keyed) {
  const f = path.join(root, k);
  const src = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '';
  ok(k + ': ключ сравнивается за постоянное время, пустой или короткий секрет — отказ',
    /function (keyOk|adminOk)\(/.test(src) && /length < 24/.test(src) && /\|= .*charCodeAt/.test(src)
    && !/searchParams\.get\(["'](key|publish)["']\)\s*[!=]==/.test(src));
}

console.log('\n' + pass + ' ok · ' + fail + ' fail');
process.exit(fail ? 1 : 0);
