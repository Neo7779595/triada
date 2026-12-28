/* probe_nologin — в коде сайта нет готовых данных для входа.

   index.html видит каждый посетитель, а репозиторий открыт: данные для входа, вписанные в код, — это вход для всех.
   Проверяем без браузера:
     1) вход по паролю не получает ни строк, ни постоянных с паролем;
     2) нет постоянных вида …PASS / …PASSWORD = "…";
     3) кнопка «Демо» открывает демо-кабинет без сервера (probe_demo.js) и сама никого не впускает. */
const fs = require('fs');
const path = require('path');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const root = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

/* значение в сообщение не выводим: журнал проверок открыт */
const consts = [...src.matchAll(/\b(?:const|let|var)\s+(\w*(?:PASS|PASSWORD|PASSWD)\w*)\s*=\s*(["'`])[^"'`\n]{3,}\2/gi)].map(m => m[1]);
ok('нет постоянных с паролем', !consts.length, consts);

const calls = [...src.matchAll(/signInWithPassword\(\s*\{([^}]*)\}/g)].map(m => m[1]);
ok('вход по паролю на странице есть — проверять есть что', calls.length > 0, calls.length);
const bad = calls.filter(c => /password\s*:\s*(["'`]|[A-Z_]{4,}\b)/.test(c)).length;
ok('пароль для входа берётся только из того, что ввёл человек', bad === 0, bad);

const demo = (/function lgDemo\([^)]*\)\s*\{([^\n]*)\}/.exec(src) || [])[1] || '';
ok('«Демо» открывает демо-кабинет', /location\.href\s*=\s*'\/\?demo'/.test(demo), demo.length);
ok('«Демо» никого не впускает', !!demo && !/signIn|SB\b|auth/.test(demo));
ok('демо-кабинет на месте', ['data.js', 'server.js', 'board.html', 'sheet.html'].every(f => fs.existsSync(path.join(root, 'demo', f))));

console.log("\n" + pass + " ok · " + fail + " fail");
process.exit(fail ? 1 : 0);
