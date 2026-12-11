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
/* ключи по форме: Groq, OpenAI/Anthropic, Google, токен бота Telegram, секретный ключ Supabase,
   GitHub, AWS, JWT; и константа с именем ключа, равная литералу */
const shapes = [/gsk_[A-Za-z0-9]{20,}/, /\bsk-(?:ant-)?[A-Za-z0-9_-]{20,}/, /AIza[0-9A-Za-z_-]{30,}/, /\b\d{8,10}:AA[A-Za-z0-9_-]{30,}/,
  /sb_secret_[A-Za-z0-9_-]{10,}/, /ghp_[A-Za-z0-9]{30,}/, /AKIA[0-9A-Z]{16}/, /eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{10,}/];
const shaped = [], constLit = [];
for (const f of files) {
  const src = fs.readFileSync(f, 'utf8'), rel = path.relative(root, f);
  shapes.forEach(re => { if (re.test(src)) shaped.push(rel + ': ' + re.source.slice(0, 12)); });
  const re3 = /\b(?:const|let|var)\s+([A-Z0-9_]*(?:KEY|SECRET|TOKEN|PASSWORD)[A-Z0-9_]*)\s*(?::\s*string\s*)?=\s*["'`]([^"'`]{8,})["'`]/g;
  let m; while ((m = re3.exec(src))) constLit.push(rel + ': ' + m[1]);
}
ok('файлов функций найдено больше пяти', files.length > 5, files.length);
ok('в коде нет строк в форме ключей (Groq, OpenAI, Google, бот Telegram, Supabase, GitHub, AWS, JWT)', shaped.length === 0, shaped);
ok('константы с именем ключа не равны литералу', constLit.length === 0, constLit);
ok('ни у одного секрета нет запасного значения в коде', fallback.length === 0, fallback);
ok('параметры запроса не сравниваются с вписанными ключами', literalCmp.length === 0, literalCmp);

console.log('[B] ключ публикации и админ-действий');
const keyed = ['mini/index.ts', 'html-upload/index.ts', 'bot-config/index.ts', 'tg-client/index.ts'];
for (const k of keyed) {
  const srcAll = fs.existsSync(path.join(root, k)) ? fs.readFileSync(path.join(root, k), 'utf8') : '';
  const uses = (srcAll.match(/searchParams\.get\(["'](key|publish)["']\)/g) || []).length;
  const viaFn = (srcAll.match(/(keyOk|adminOk)\(\s*url\.searchParams\.get\(["'](key|publish)["']\)\s*\)/g) || []).length;
  ok(k + ': параметр ключа читается только внутри проверки', uses > 0 && uses === viaFn, { uses, viaFn });
  const f = path.join(root, k);
  const src = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '';
  ok(k + ': ключ сравнивается за постоянное время, пустой или короткий секрет — отказ',
    /function (keyOk|adminOk)\(/.test(src) && /length < 24/.test(src) && /\|= .*charCodeAt/.test(src)
    && !/searchParams\.get\(["'](key|publish)["']\)\s*[!=]==/.test(src));
}

console.log('[C] вход бота и мини-приложения');
const rd = k => { const f = path.join(root, k); return fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : ''; };
const tgc = rd('tg-client/index.ts'), tgw = rd('tg-webhook/index.ts'), mini = rd('mini/index.ts');
ok('tg-client: апдейт с чужим секретом вебхука — отказ 401',
  /if \(st && !sameStr\(st, await webhookSecret\(\)\)\)[^\n]*status: 401/.test(tgc));
ok('tg-client: личный чат клиента — ответ только в чат самого отправителя', /chat\.type === "private" && fromId && String\(chat\.id\) === String\(fromId\)/.test(tgc));
ok('tg-client: setup ставит секрет вебхука, выведенный из токена, а не из запроса',
  /body\.secret_token = await webhookSecret\(\)/.test(tgc) && !/searchParams\.get\("secret"\)/.test(tgc));
ok('tg-webhook: перенос группы — только из подтверждённого Telegram', /if \(mig && update\.message\?\.chat\?\.id && !trusted\)/.test(tgw));
ok('mini: без токена бота вход закрыт; подпись без даты или старше суток — не принимается',
  /if \(!BOT\) return null;/.test(mini) && /!authDate \|\| !Number\.isFinite\(authDate\) \|\| age > 86400/.test(mini));

console.log('\n' + pass + ' ok · ' + fail + ' fail');
process.exit(fail ? 1 : 0);
