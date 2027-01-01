/* botfin_sync — финансовая арифметика бота берётся из кабинета, а не пишется второй раз.

   Бот (supabase/functions/tg-webhook) отвечает владельцу и директорам на вопросы о деньгах. Числа у него
   обязаны совпадать с экраном «Финансы» до сума, поэтому функции расчёта не переписаны, а скопированы из
   index.html дословно: этот скрипт вырезает их по именам и собирает fin_core.mjs.

     node tests/botfin_sync.js           — пересобрать fin_core.mjs
     node tests/botfin_sync.js --check   — только сверить (код 1, если кабинет поменялся, а бот нет)

   Сверку гоняет probe_botfin: правка расчёта в кабинете без пересборки бота — красная проба.
   Своё у бота — только дверь к данным (_FX, _FM, _FP, window) и _finS: на сервере часы в UTC, а день
   в кабинете — ташкентский. */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'supabase/functions/tg-webhook/fin_core.mjs');

/* Порядок — как в кабинете не важен: объявления функций всплывают, константы вызываются уже после загрузки */
const NAMES = [
  'FIN_KINDS', 'FIN_OP_IN', 'FIN_OP_OUT', '_FIN_PAYS', 'AG_ARCHIVED_ST', 'FN2_TAIL',
  '_fn2Cat', '_fn2D', '_fn2Mon', '_fn2AddMon', '_fn2MonEnd', '_fn2Cat0', '_fn2EnvCat',
  '_finEnvDay', '_finEnvSince', '_finEnvFC',
  '_finD', 'finToday', 'finPlus', '_finMonthDay', 'finPlanStep', 'finPlanDates', 'finPlanPeriod',
  '_finPlanLinkOk', 'finPlanLinks', 'finPlanBoard', 'finAdvMonths', 'finAdvMath', 'finMath', 'FIN_CAT_INT', '_finLoanInt', 'finIsDistOut', '_finEnvPuts', '_finEnvFund', 'finEnvPaid',
  'finEnvGiven', 'finMonthMath', 'finMonthClosed', 'fn2EnvMath', 'fn2EnvAcc', 'fn2MonthOps', 'fn2Projects',
  'fn2Win', '_fn2Born', 'fn2Alloc', 'fn2Plans', 'fn2Debtors', 'finRunway', 'fn2Late', 'finFree', 'fn2EnvAside',
  'finOwnerBoard', 'finReserveMath', 'fn2Runway'
];

/* Конец объявления: у function — закрывающая скобка тела; у const/let — «;» или перевод строки на нулевой глубине.
   Строки, шаблоны и комментарии пропускаются, чтобы скобки внутри них не сбивали счёт. */
function cut(src, start, isFn) {
  let depth = 0, i = start, seenBody = false;
  for (; i < src.length; i++) {
    const c = src[i], n = src[i + 1];
    if (c === '/' && n === '/') { const e = src.indexOf('\n', i); if (!isFn && depth === 0) return src.slice(start, i).replace(/\s+$/, ''); i = e < 0 ? src.length : e - 1; continue; }
    if (c === '/' && n === '*') { const e = src.indexOf('*/', i + 2); i = e < 0 ? src.length : e + 1; continue; }
    if (c === "'" || c === '"' || c === '`') {
      for (i++; i < src.length && src[i] !== c; i++) if (src[i] === '\\') i++;
      continue;
    }
    if (c === '{' || c === '(' || c === '[') { depth++; if (c === '{') seenBody = true; continue; }
    if (c === '}' || c === ')' || c === ']') {
      depth--;
      if (isFn && depth === 0 && c === '}' && seenBody) return src.slice(start, i + 1);
      continue;
    }
    if (!isFn && depth === 0 && c === ';') return src.slice(start, i + 1);
    /* перевод строки на нулевой глубине — конец, если следующая строка не продолжает выражение (.sort(…), ? :, && …) */
    if (!isFn && depth === 0 && c === '\n') {
      const next = src.slice(i + 1).match(/^[ \t]*(\S{1,2})/);
      if (!next || !/^(\.|\?|:|\+|-|\*|&&|\|\||\?\?)/.test(next[1])) return src.slice(start, i);
    }
  }
  throw new Error('не нашёл конец объявления с позиции ' + start);
}

function extract(src, name) {
  const re = new RegExp('^(function ' + name.replace(/\$/g, '\\$') + '\\(|(?:const|let) ' + name.replace(/\$/g, '\\$') + '\\s*=)', 'm');
  const m = re.exec(src);
  if (!m) throw new Error('в index.html нет объявления ' + name);
  const again = new RegExp(re.source, 'gm'); let k = 0; while (again.exec(src)) k++;
  if (k > 1) throw new Error('объявлений ' + name + ' в index.html несколько: ' + k);
  return cut(src, m.index, m[1].startsWith('function'));
}

function build() {
  const src = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const parts = NAMES.map(n => {
    const code = extract(src, n);
    /* вырезанное должно быть целым объявлением: синтаксис проверяем здесь, а не на боевом сервере */
    try { new Function(code); } catch (e) { throw new Error('объявление ' + n + ' вырезано не целиком: ' + e.message); }
    return '/* ── ' + n + ' ── */\n' + code;
  });
  return `// СОБРАНО tests/botfin_sync.js из index.html — руками не править: правьте кабинет и пересоберите.
// Финансовая арифметика кабинета для бота: те же функции, дословно. Проверка — tests/probe_botfin.js.
/* eslint-disable */

/* ── дверь к данным: вместо глобальных переменных кабинета ── */
let __X = { ready: true, accounts: [], ops: [] }, __P = [], __OWN = new Set();
/* свой проект агентства: в кабинете — из PROJECTS, здесь — из projects.own */
const agOwnIds = () => __OWN;
const window = { FINE: [], FINM: [], FINEH: null };
const _FX = () => __X;
const _FM = () => window.FINM;
const _FP = () => __P;
/* День — по Ташкенту, как в кабинете у агентства. Даты-«дни» кабинет строит полночью местного времени
   (_finD) — в часовом поясе сервера (UTC) это тоже этот день по Ташкенту. */
/* _finD строит «день» местной полночью: верно там, где сервер не восточнее Ташкента (Supabase — UTC) */
if (new Date(2026, 0, 1).getTimezoneOffset() < -300) throw new Error('fin_core: часовой пояс сервера восточнее Ташкента — дни разъедутся');
const __TK = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent', year: 'numeric', month: '2-digit', day: '2-digit' });
function _finS(d) { return __TK.format(d); }

/* Состояние — на время одного синхронного расчёта (finDigest). Не добавлять await между finLoad и расчётом:
   параллельный запрос другого агентства подменил бы данные. */
export function finLoad(d) {
  __X = { ready: true, accounts: d.accounts || [], ops: d.ops || [] };
  __P = d.plans || [];
  __OWN = new Set((d.projects || []).filter((p) => p && p.own).map((p) => String(p.id)));
  window.FINE = d.envelopes || [];
  window.FINM = d.months || [];
  window.FINEH = null;
  _finEnvFC = null;
}

${parts.join('\n\n')}

export { FIN_KINDS, finToday, finPlus, _finD, _finS, _fn2Mon, _fn2MonEnd, _fn2AddMon, _fn2D, _fn2Cat, _fn2Cat0, _fn2EnvCat,
  finPlanDates, finPlanBoard, finMath, finIsDistOut, finEnvPaid, finEnvGiven, finMonthMath, finMonthClosed,
  fn2EnvMath, fn2EnvAcc, fn2EnvAside, fn2Projects, fn2Plans, fn2Debtors, fn2Alloc, fn2Win, finFree, fn2Late, _finEnvPuts, _finEnvFund,
  finOwnerBoard, finReserveMath, fn2Runway, _finEnvDay };
`;
}

if (require.main === module) {
  const out = build();
  if (process.argv.includes('--check')) {
    const cur = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
    if (cur !== out) { console.log('✗ fin_core.mjs отстал от index.html — node tests/botfin_sync.js'); process.exit(1); }
    console.log('✓ fin_core.mjs совпадает с index.html'); process.exit(0);
  }
  fs.writeFileSync(OUT, out);
  console.log('записан ' + path.relative(ROOT, OUT) + ' · ' + NAMES.length + ' объявлений · ' + out.length + ' знаков');
}
module.exports = { build, extract, NAMES, OUT };
