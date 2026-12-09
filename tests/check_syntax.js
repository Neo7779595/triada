/* check_syntax — быстрый сторож: каждый встроенный <script> в HTML-страницах
   сайта должен компилироваться. Лишняя скобка в 3,8 МБ index.html роняет
   весь кабинет, а живые пробы ловят это только через четверть часа.

   node tests/check_syntax.js                 — index.html и все страницы сайта
   node tests/check_syntax.js a.html b.html   — только названные */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const SKIP_DIRS = new Set(['.git', 'node_modules', 'tests', 'vendor', '.github', '.claude']);

function htmlFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return SKIP_DIRS.has(e.name) ? [] : htmlFiles(p);
    return e.name.endsWith('.html') ? [p] : [];
  });
}

const JS_TYPES = new Set(['', 'text/javascript', 'application/javascript', 'module']);
const files = process.argv.length > 2 ? process.argv.slice(2).map(f => path.resolve(f)) : htmlFiles(ROOT);
let scripts = 0, bad = 0;

for (const file of files) {
  const html = fs.readFileSync(file, 'utf8');
  const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html))) {
    const attrs = m[1];
    if (/\bsrc\s*=/.test(attrs)) continue;
    const type = ((attrs.match(/\btype\s*=\s*["']?([^"'\s>]+)/i) || [])[1] || '').toLowerCase();
    if (!JS_TYPES.has(type)) continue;            // JSON-LD, шаблоны и прочее — не код
    scripts++;
    const line = html.slice(0, m.index).split('\n').length;
    // В модуле законен await на верхнем уровне — компилируем его телом async-функции.
    // import/export так не проверить: строки с ними заменяем пустыми, номера строк сохраняются.
    const code = type === 'module'
      ? '(async () => {' + m[2].replace(/^\s*(import|export)\b.*$/gm, '') + '\n})'
      : m[2];
    try {
      new vm.Script(code, { filename: `${path.relative(ROOT, file)}:${line}` });
    } catch (e) {
      bad++;
      console.log(`✗ ${path.relative(ROOT, file)}, скрипт со строки ${line}: ${e.message}`);
    }
  }
}

console.log(`${bad ? '✗' : '✓'} ${scripts} встроенных скриптов в ${files.length} страницах, с ошибкой: ${bad}`);
process.exit(bad ? 1 : 0);
