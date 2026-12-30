// Сборка для Vercel: тот же сайт, но большой код кабинета — отдельными файлами.
//
// Зачем. В index.html ~4,5 МБ JS и ~1,5 МБ CSS прямо в разметке. Такой код
// браузер не запоминает: при каждом заходе страница качается и разбирается
// заново (на среднем телефоне — секунды). Вынесенный в файл с отпечатком
// содержимого в имени (/app-<хэш>.js), он кэшируется навсегда, а Chrome
// хранит ещё и уже скомпилированный код. Повторный заход — без загрузки и
// без разбора, пока код не изменился.
//
// Что делает. Копирует сайт в dist/ как есть; в dist/index.html каждый
// встроенный <script> и <style> без атрибутов (кроме type="module") длиннее
// MIN_INLINE знаков заменяется ссылкой на файл с тем же содержимым байт в
// байт. Файлы кладём в корень, рядом с index.html: относительные адреса
// внутри кода (модуль грузит './vendor/…', стили — './shots/…') считаются
// от адреса самого файла, и из подпапки они бы промахнулись. Короткие блоки и блоки с атрибутами (id, ld+json) остаются на месте:
// ранний скрипт экрана загрузки и облегчённого режима должен отработать до
// первого кадра, а стили с id меняются из кода.
//
// Разработка и пробы по-прежнему работают с index.html из репозитория — что
// в файле, то и в браузере. Проба probe_build.js собирает dist и проверяет,
// что собранный кабинет тот же.
//
// Запуск: node tools/build.mjs [папка-результата]   (по умолчанию dist)
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync, readdirSync } from 'node:fs';
import { join, resolve, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(ROOT, process.argv[2] || 'dist');
const MIN_INLINE = 20000;
/* Сколько блоков выносим — на бумаге: два обычных скрипта кабинета, модуль и
   главный стиль. Иначе разметка index.html поменялась — лучше упавшая сборка,
   чем непроверенный бой. */
const EXPECT = { js: 3, css: 1 };
// Не публикуем: сам результат, служебное и то, что уже отсекает .vercelignore
// (на Vercel этих папок в сборке нет, а при локальной сборке — есть).
// api/ — функции Vercel: он берёт их из корня сам, исходник на сайте не нужен.
const SKIP = new Set(['dist', 'tools', 'node_modules', 'tests', 'supabase', 'api', 'CLAUDE.md']);

if (OUT === ROOT || ROOT.startsWith(OUT.endsWith(sep) ? OUT : OUT + sep)) throw new Error('Папка результата не может быть корнем репозитория или папкой над ним');
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
for (const name of readdirSync(ROOT)) {
  // файлы с точкой (.gitignore, .vercelignore, .env…) сайту не нужны; .well-known — нужна
  if (SKIP.has(name) || (name.startsWith('.') && name !== '.well-known') || join(ROOT, name) === OUT) continue;
  cpSync(join(ROOT, name), join(OUT, name), { recursive: true });
}

const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
const made = [];
/* Заход во время публикации: страница могла прийти из прежней сборки, а её
   файлов на сайте уже нет. Тогда один раз перезагружаемся — придёт новая
   страница с новыми файлами. Помним сборку, из-за которой перезагружались
   (BUILD — отпечаток всех её файлов): та же страница второй раз не
   перезагружается, даже если не пришли все её файлы, — без петли. */
const MISS = "try{var k='dtr-asset-miss';if(sessionStorage.getItem(k)!=='@BUILD@'){sessionStorage.setItem(k,'@BUILD@');location.reload()}}catch(e){}";
const save = (kind, body) => {
  // Граница найдена неверно, если внутри есть закрывающий тег своего вида:
  // во встроенном блоке его быть не может — разбор страницы закончил бы блок на нём.
  if ((kind === 'js' ? /<\/script/i : /<\/style/i).test(body)) throw new Error('Граница выносимого блока найдена неверно (' + kind + ')');
  const hash = createHash('sha256').update(body).digest('hex').slice(0, 12);
  const file = `app-${hash}.${kind}`;
  writeFileSync(join(OUT, file), body, 'utf8');
  made.push({ file, bytes: Buffer.byteLength(body) });
  return '/' + file;
};
/* Теги — только с начала строки: «<style>» внутри CSS-комментария (такой
   есть в #gen-glass) не должен считаться началом блока. */
let out = html.replace(/^<script( type="module")?>([\s\S]*?)^<\/script>/gm, (all, mod, body) => {
  if (body.length < MIN_INLINE) return all;
  return `<script${mod || ''} src="${save('js', body)}" onerror="${MISS}"></script>`;
});
out = out.replace(/^<style>([\s\S]*?)^<\/style>/gm, (all, body) => {
  if (body.length < MIN_INLINE) return all;
  return `<link rel="stylesheet" href="${save('css', body)}" onerror="${MISS}">`;
});
const BUILD = createHash('sha256').update(made.map(m => m.file).join(',')).digest('hex').slice(0, 12);
out = out.split('@BUILD@').join(BUILD);
const got = { js: made.filter(m => m.file.endsWith('.js')).length, css: made.filter(m => m.file.endsWith('.css')).length };
if (got.js !== EXPECT.js || got.css !== EXPECT.css) throw new Error('Вынесено ' + JSON.stringify(got) + ', ожидалось ' + JSON.stringify(EXPECT) + ' — разметка index.html изменилась, проверьте tools/build.mjs');
writeFileSync(join(OUT, 'index.html'), out, 'utf8');
console.log('dist: index.html ' + Math.round(Buffer.byteLength(out) / 1024) + ' КБ; ' + made.map(m => m.file + ' ' + Math.round(m.bytes / 1024) + ' КБ').join(', '));
