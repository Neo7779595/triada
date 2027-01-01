/* Имена людей во всей платформе — только Нур-Ислам и Мираншах.
   Кабинет, сайт (blog, guides, platform…), бот (supabase/functions), пробы, макеты и заметки
   не содержат других имён: ни в подсказках полей, ни в демо-данных, ни в примерах, ни в комментариях.
   Если в пробе нужно больше людей, вместо имени ставится роль (Стажёр, Ассистент, Шеф…).
   Проба читает файлы репозитория как текст; браузер ей не нужен. */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SKIP_DIRS = new Set(['.git', 'node_modules', 'dist', 'shots', 'snd', 'fonts', 'vendor']);
const TEXT = /\.(html|js|mjs|ts|sql|md|json|css|txt)$/;
const SELF = path.relative(ROOT, __filename);

/* Имена, которые уже встречались в платформе, — кириллицей с падежами и латиницей. Это список прежних имён,
   а не распознавание любого имени: новое имя сюда дописывают, как только его заметили. */
const NAMES = [
  'Худойберди', 'Абдурауф', 'Шожахон', 'Шербек', 'Нурислам', 'Иван', 'Пётр', 'Петр', 'Мадин', 'Лол',
  'Аня', 'Шахзод', 'Азиз', 'Рустам', 'Анвар', 'Отабек', 'Дилшод', 'Олег', 'Мари', 'Борис', 'Парпиев', 'Алиев',
  'Сара', 'Зоя', 'Вася', 'Васи', 'Васе', 'Шохрух', 'Ирин', 'Игорь', 'Игоря', 'Смирнов', 'Курбонов', 'Каримов', 'Юсупов', 'Боб', 'Холмирзаев'
];
/* Команду демо-кабинета назвал сам владелец (02.01.2027): эти имена — только в папке demo и в пробе, которая ищет человека в демо */
const DEMO = /(Нурислам|Усман|Умар|Фатима|Марьям) Алиева?|Нурислам(?=[,'\s\]}:)]|$)/g, isDemo = f => /^demo[\\/]/.test(f) || /probe_staffchat\.js$/.test(f);
const CY = new RegExp('(?<![А-Яа-яЁё])(' + NAMES.join('|') + ')(а|у|ом|е|ы|ой|ю|я|ей|и|ов|ова)?(?![А-Яа-яЁё])', 'gi');
const LAT = /\b(khudoyberdi|xudoyberdi|hudoyberdi|abdurauf|shojahon|sherbek|ivan|petr|pyotr|madina|lola|anya|shahzod|shaxzod|aziz|rustam|anvar|otabek|dilshod|oleg|maria|parpiyev\w*|aliyev\w*)\b/gi;

function walk(dir, out) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) walk(path.join(dir, e.name), out); }
    else if (TEXT.test(e.name)) out.push(path.join(dir, e.name));
  }
  return out;
}

let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

const files = walk(ROOT, []).map(f => path.relative(ROOT, f)).filter(f => f !== SELF && !/^tests\/(package-lock|known_failures)/.test(f));
const area = f => f === 'index.html' ? 'кабинет' : /^(blog|guides|platform|privacy|terms)\//.test(f) || /^[^/]+\.html$/.test(f) ? 'сайт'
  : /^supabase\/functions\//.test(f) ? 'бот и функции' : /^tests\//.test(f) ? 'пробы' : 'макеты, заметки и правила';
const found = { 'кабинет': [], 'сайт': [], 'бот и функции': [], 'пробы': [], 'макеты, заметки и правила': [] };
for (const f of files) {
  const lines = fs.readFileSync(path.join(ROOT, f), 'utf8').split('\n');
  lines.forEach((ln, i) => {
    if (isDemo(f)) ln = ln.replace(DEMO, '');
    let m; CY.lastIndex = 0; LAT.lastIndex = 0;
    while ((m = CY.exec(ln))) found[area(f)].push(f + ':' + (i + 1) + ' ' + m[0]);
    while ((m = LAT.exec(ln))) found[area(f)].push(f + ':' + (i + 1) + ' ' + m[0]);
  });
}

ok('проверено больше 300 файлов', files.length > 300, files.length);
for (const [k, v] of Object.entries(found)) ok(k + ': прежних имён людей из списка нет — только Нур-Ислам и Мираншах', v.length === 0, v.slice(0, 12));
const claude = fs.readFileSync(path.join(ROOT, 'CLAUDE.md'), 'utf8');
ok('правило в CLAUDE.md: люди — только Нур-Ислам и Мираншах', /Люди — только Нур-Ислам и Мираншах/.test(claude));

console.log('\n' + pass + ' ok · ' + fail + ' fail');
process.exit(fail ? 1 : 0);
