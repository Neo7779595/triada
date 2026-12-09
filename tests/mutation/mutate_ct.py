#!/usr/bin/env python3
# Мутационное тестирование модуля «Эффективность контента».
# Проверка, которую ни разу не видели красной, ничего не проверяет: поэтому
# каждый дефект возвращаем в код заново и убеждаемся, что проба его ловит.
#
# Мутация — кортеж (файл, имя, было, стало, проверка) или тот же кортеж с
# шестым полем — именем пробы, если дефект ловит не probe_content.
import io, pathlib, subprocess, sys

ROOT = pathlib.Path(__file__).resolve().parents[2]  # корень репозитория
# Часть мутаций правит ct_ui.js — исходник модуля, который вклеивался в
# index.html скриптом inject_ct.py. Ни того ни другого в репозитории нет:
# такие мутации пропускаются с пометкой, пока исходник не вернётся сюда.
INJECT = ROOT.parent / 'inject_ct.py'


def путь_к(файл):
    return ROOT / 'index.html' if файл == 'triada/index.html' else ROOT.parent / файл

ПРОБА_ПО_УМОЛЧАНИЮ = 'tests/probe_content.js'

МУТАЦИИ = [
    ('ct_core.js', 'свёртка копий выключена',
     "    if(!прежний || ts > String(прежний.published_at||'')) груп[k] = r;",
     "    груп[String(r.id)] = r;",
     'три копии свёрнуты в одну'),

    ('ct_core.js', 'ставки берутся хранимые, а не пересчитанные',
     "  Object.assign(u, ctRates(u));",
     "  Object.assign(u, {lr:e.lr,tr:e.tr,sr:e.sr,shr:e.shr,er:e.er,fcr:null});",
     'и игнорируется при полной сборке публикации'),

    ('ct_core.js', 'проверка на вменяемость отключена',
     "function ctValidate(u){\n  return CT_RULES.filter",
     "function ctValidate(u){\n  return [].concat(CT_RULES).slice(0,0).filter",
     'опечатка «25 765 комментариев» ловится'),

    ('ct_core.js', 'рубрика с одной публикацией допущена в рейтинг',
     "  const ранжируемые = покрытые.filter(r=>r.n >= 2 && r.shrunk != null)",
     "  const ранжируемые = покрытые.filter(r=>r.n >= 1 && r.shrunk != null)",
     'рубрика с одной публикацией не ранжируется'),

    ('ct_core.js', 'запасная оценка масштаба через IQR убрана',
     "  if(!(s>0)){ const q3=ctQuantile(a,0.75), q1=ctQuantile(a,0.25); s=(q3-q1)/1.349; via='IQR'; }",
     "",
     'масштаб: нулевой MAD подхватывает IQR'),

    ('ct_core.js', 'сжатие к норме отключено — рубрика показывает сырое',
     "    r.shrunk = Math.exp((r.n*y + m*Math.log(Math.max(mu,CT_EPS_RATE))) / (r.n + m));",
     "    r.shrunk = сырое;",
     'и лежит между сырым и нормой профиля'),

    ('ct_core.js', 'ER добавлен в веса — двойной счёт',
     "const CT_W = { reach:0.25, lr:0.10, tr:0.15, sr:0.20, shr:0.20, fcr:0.10 };",
     "const CT_W = { reach:0.25, er:0.10, lr:0.10, tr:0.15, sr:0.20, shr:0.20, fcr:0.10 };",
     'ER в композит не входит'),

    ('ct_ui.js', 'на карточке пять метрик вместо четырёх',
     '  const набор = выбрана\n    ? [выбрана].concat(базовые.filter(k=>k!==выбрана)).slice(0,4)\n    : базовые;',
     "  const набор = выбрана\n    ? [выбрана].concat(базовые.filter(k=>k!==выбрана)).slice(0,5)\n    : базовые.concat(['sr']);",
     'на карточке ровно четыре метрики'),

    ('ct_ui.js', 'у рубрики скрыто число публикаций',
     "'</b><span>'+ctN(r.n, CT_PUB)+' · '+ctKF(r.reach)+' охвата · '",
     "'</b><span>'+''+ctKF(r.reach)+' охвата · '",
     'у каждой рубрики видно n'),

    ('ct_ui.js', 'сырое значение рубрики спрятано',
     "+   '<span class=\"raw\" title=\"Значение до сжатия к норме профиля\">сырое '+ctPct(r.raw)+'</span></div>'",
     "+   '</div>'",
     'сырое значение показано рядом со сглаженным'),

    ('ct_ui.js', 'строка честности данных убрана',
     "    + (st ? ctHonesty(st) : '');",
     "    + '';",
     'строка честности данных на экране'),

    ('ct_ui.js', 'веса индекса спрятаны от человека',
     "  return 'веса: охват 0,25 · LR 0,10 · C/R 0,15 · SR 0,20 · SH/R 0,20 · подписки 0,10';",
     "  return '';",
     'веса индекса показаны человеку'),

    ('ct_ui.js', 'у находок пропало доказательство',
     "      + '<div class=\"cfx-block\"><span class=\"cfx-lbl\">Доказательство</span><p>'+escH(f.evidence)+'</p>'",
     "      + '<div class=\"cfx-block\"><p>'+escH(f.evidence)+'</p>'",
     'у каждой находки доказательство и рекомендация'),

    ('ct_ui.js', 'кэш переживает смену агентства — утечка чужих данных',
     "  if(!CT_LOADING && CT_RAW !== null && ctStale()) ctReset();\n",
     "",
     'кэш прошлого агентства сбрасывается'),

    ('ct_ui.js', 'второй рубеж снят — чужая строка доходит до сборки',
     "  const строки = (CT_RAW||[]).filter(r=>разрешено[String(r.project_id)] === 1);",
     "  const строки = (CT_RAW||[]);",
     'чужая строка в кэше отсеивается на сборке'),

    ('ct_ui.js', 'отпечаток набора проектов не запоминается',
     "    CT_RAW = все; CT_SIG = отпечаток; CT_ERR = ''; CT_AT = Date.now(); CT_DIRTY = false;",
     "    CT_RAW = все; CT_ERR = ''; CT_AT = Date.now(); CT_DIRTY = false;",
     'после загрузки кэш помечен отпечатком набора'),

    ('ct_ui.js', 'загрузка спрашивает все проекты, а не только свои',
     "  const ids = ctIds();\n  const отпечаток = ids.join(',');",
     "  const ids = ((typeof PROJECTS!=='undefined'&&PROJECTS)?PROJECTS:[]).map(p=>String(p.id)).concat(['ЧУЖОЙ']);\n  const отпечаток = ids.join(',');",
     'загрузка спрашивает только проекты своего агентства'),

    ('ct_css.txt', 'списки снова растянуты на всю ширину — ряд рассыпается',
     ".cfx-bar .dd.seldd.cfx-dd{display:inline-flex;width:auto;flex:0 0 auto}",
     "",
     'и все стоят в одну строку'),

    ('ct_ui.js', 'перерисовка не закрывает портал — меню остаётся сиротой',
     "  if(typeof _closePops==='function') _closePops();\n  /* Отпечаток разошёлся",
     "  /* Отпечаток разошёлся",
     'перерисовка не оставляет меню сиротой'),

    ('ct_ui.js', 'выбор в списке не меняет состояние',
     "function ctPick(ключ, знач){\n  if(typeof _closePops==='function') _closePops();\n  CT[ключ] = знач;",
     "function ctPick(ключ, знач){\n  if(typeof _closePops==='function') _closePops();\n  знач = знач;",
     'выбор в списке меняет состояние модуля'),

    ('ct_css.txt', 'занятый префикс ct- возвращён — ломает кнопку контактов',
     ".cfx-chip{position:relative;font:inherit;",
     ".ct-chip{position:relative;font:inherit;",
     'все собственные классы носят префикс модуля'),

    ('ct_ui.js', 'просмотры убраны из сортировки',
     "const CFX_SORTS = ['score','reach','views','er','sr','shr','gain'];",
     "const CFX_SORTS = ['score','reach','er','sr','shr','gain'];",
     'в сортировке есть просмотры'),

    ('ct_ui.js', 'выбранная метрика не выходит на карточку первой',
     '  const набор = выбрана\n    ? [выбрана].concat(базовые.filter(k=>k!==выбрана)).slice(0,4)\n    : базовые;',
     '  const набор = базовые;',
     'при сортировке по просмотрам они выходят на карточку первыми'),

    ('ct_css.txt', 'подсветка выбранной метрики снята',
     ".cfx-mets span.on b{color:var(--accent)}",
     "",
     'и подсвечены'),

    ('ct_ui.js', 'ширины колонок таблицы убраны — номер расползается',
     "  const cols = '<colgroup>'+CFX_COLS.map(c=>'<col'+(c.w!=='auto'?' style=\"width:'+c.w+'\"':'')+'>').join('')+'</colgroup>';",
     "  const cols = '';",
     'колонка номера узкая, а не в треть экрана'),

    ('ct_css.txt', 'шапка числовых колонок снова по левому краю',
     ".cfx-tbl th.n,.cfx-tbl td.n{text-align:right;font-family:var(--mono);",
     ".cfx-tbl td.n{text-align:right;font-family:var(--mono);",
     'заголовки стоят ровно над своими данными'),

    ('ct_ui.js', 'колонка ранжирования не помечается',
     "      +'cfx-c-'+(c.k==='#'?'num':c.k)+'\">'+escH(c.l)+'</th>').join('')+'</tr>';",
     "      +'cfx-c-'+(c.k==='#'?'num':c.k)+'\">'+escH(c.l)+'</th>').join('').replace(/sel /g,'')+'</tr>';",
     'колонка, по которой ранжируем, подсвечена в шапке'),

    # ── полюса месяца: витрина ────────────────────────────────────────────
    ('ct_ui.js', 'у групп полюсов отобрали названия',
     "+ '<div class=\"cfx-plgh\"><s></s><b>'+подпись+'</b><em>'+пояснение+'</em></div>'",
     "+ '<div class=\"cfx-plgh\"><s></s><b></b><em></em></div>'",
     'группы названы словами'),

    ('ct_css.txt', 'подпись группы обесцвечена',
     ".cfx-plgh b{font-family:var(--mono);font-size:10.5px;font-weight:700;letter-spacing:.16em;\n  text-transform:uppercase;color:var(--g)}",
     ".cfx-plgh b{font-family:var(--mono);font-size:10.5px;font-weight:700;letter-spacing:.16em;\n  text-transform:uppercase;color:var(--txt-3)}",
     'сигнал 1: подпись группы окрашена'),

    ('ct_css.txt', 'кромка кадра красится в цвет рубрики, а не группы',
     ".cfx-plf::before{content:'';position:absolute;left:0;right:0;top:0;height:3px;z-index:4;background:var(--g)}",
     ".cfx-plf::before{content:'';position:absolute;left:0;right:0;top:0;height:3px;z-index:4;background:var(--c)}",
     'сигнал 2: кромка кадра сплошная'),

    ('ct_css.txt', 'номер места обесцвечен',
     "font-weight:800;letter-spacing:-.05em;line-height:1;color:var(--g);",
     "font-weight:800;letter-spacing:-.05em;line-height:1;color:var(--txt);",
     'сигнал 3: номер места окрашен'),

    ('ct_ui.js', 'справа показаны не худшие, а вторая тройка сверху',
     "  const верх = с.slice(0, n), низ = с.slice(-n);",
     "  const верх = с.slice(0, n), низ = с.slice(n, n*2);",
     'справа — худшие'),

    ('ct_ui.js', 'шов больше не говорит, сколько осталось в середине',
     "? '<div class=\"cfx-plsep\"><s></s><span>'+ctN(середина, CT_PUB)+' в середине</span><s></s></div>'",
     "? '<div class=\"cfx-plsep\"><s></s><s></s></div>'",
     'шов называет, сколько осталось в середине'),

    ('ct_css.txt', 'кадр под курсором снова расширяется — блок прыгает',
     ".cfx-plfs:hover .cfx-plf:not(:hover){opacity:.62}",
     ".cfx-plfs:hover .cfx-plf:not(:hover){opacity:.62}\n.cfx-plf{transition:flex-grow .38s}\n.cfx-plf:hover{flex-grow:1.42}",
     'и не меняет высоту блока'),

    ('ct_css.txt', 'метрики закрывают обложку постоянно',
     "  opacity:0;transform:translateY(10px);pointer-events:none;",
     "  opacity:1;transform:none;pointer-events:none;",
     'метрики не закрывают обложку'),

    ('ct_ui.js', 'панель кадра снова делит класс с шапкой находки',
     "+   '<div class=\"cfx-plh\">'",
     "+   '<div class=\"cfx-fh\">'",
     'шапка находки и панель кадра не делят один класс'),

    # ── аудит: свёртка, проверки данных, актуальность ─────────────────────
    ('ct_core.js', 'название убрано из ключа свёртки — разные отчёты схлопываются',
     "    const k = String(r.project_id)+'|'+ctPeriodKey(r)+'|'+ctBaseTitle(r.title);",
     "    const k = String(r.project_id)+'|'+ctPeriodKey(r);",
     'два разных отчёта одного периода остаются оба'),

    ('ct_core.js', 'свёртка по публикациям выключена — переименованная копия задваивает',
     "  const пересечение = ctCrossDedupe(units);\n  units = пересечение.kept;",
     "  const пересечение = { kept: units, dropped: 0 };\n  units = пересечение.kept;",
     'переименованная копия не задваивает публикации'),

    ('ct_core.js', 'свёртка по публикациям бьёт и внутри одного отчёта',
     "    if(отчёты.length < 2) return;                    // всё из одного отчёта — не дубль\n"
     "    отчёты.sort((a,b)=> свежесть[a] < свежесть[b] ? 1 : свежесть[a] > свежесть[b] ? -1 : (a < b ? 1 : -1));\n"
     "    const победитель = отчёты[0];\n"
     "    груп[k].forEach(u=>{ if(u.reportId !== победитель) убрать[u.key] = 1; });",
     "    груп[k].forEach((u,i)=>{ if(i > 0) убрать[u.key] = 1; });",
     'одноимённые публикации внутри одного отчёта — разные публикации'),

    ('ct_core.js', 'перевес комментариев снова считается ошибкой сам по себе',
     "    test:u => u.comments > u.likes && u.comments > 50 && u.tr != null && u.tr > 5 },",
     "    test:u => u.comments > u.likes && u.comments > 50 },",
     'розыгрыш с комментариями больше лайков остаётся в рейтинге'),

    ('ct_ui.js', 'модуль не подписывается на изменения отчётов',
     "  ctSubscribeRt();\n  const ids = ctIds();",
     "  const ids = ctIds();",
     'модуль подписался на изменения отчётов'),

    ('ct_ui.js', 'событие из базы больше не перечитывает отчёты',
     "function ctInvalidate(){\n  CT_DIRTY = true;",
     "function ctInvalidate(){\n  if(1) return;\n  CT_DIRTY = true;",
     'новый отчёт подхватывается без перезагрузки страницы'),

    ('ct_ui.js', 'перечитывание без задержки — поток правок бьёт по сети',
     "  CT_T = setTimeout(ctRefresh, 800);\n}",
     "  CT_T = setTimeout(ctRefresh, 0);\n}",
     'поток правок из редактора даёт один запрос, а не шесть'),

    ('ct_ui.js', 'просроченный снимок больше не обновляется сам',
     "  if(!закольцевало && !CT_LOADING && CT_RAW !== null\n     && (CT_DIRTY || (Date.now() - CT_AT) > CT_FRESH_MS) && !CT_T){",
     "  if(false){",
     'снимок старше полутора минут перечитывается сам'),

    ('ct_ui.js', 'записи кабинета не перехватываются',
     "      обёртка.__ct = 1; window[имя] = обёртка; готово++;",
     "      window[имя] = обёртка; готово++;",
     'все три записи отчётов перехвачены'),

    ('ct_ui.js', 'вторая страница архива не дочитывается',
     "    for(let от = 1000; все.length === от && от < 12000; от += 1000){",
     "    for(let от = 1000; false; от += 1000){",
     'архив больше тысячи строк дочитывается постранично'),

    ('ct_ui.js', 'ошибка чтения проглатывается',
     "      if(error) throw error;\n      return data || [];",
     "      return data || [];",
     'сбой чтения не выглядит как «отчётов нет»'),

    ('ct_ui.js', 'предохранитель от самораскрутки снят',
     "  return ++CT_ЦИКЛ > 8;",
     "  return false;",
     'расхождение отпечатка не уводит модуль в бесконечную дозагрузку'),

    ('ct_ui.js', 'список периодов снова общий на агентство — тупик возвращается',
     "  const периоды = ctPeriods(ctRows(), CT.project);",
     "  const периоды = ctPeriods(ctRows(), '');",
     'у профиля без периодов списка периодов нет вовсе'),

    ('ct_ui.js', 'невозможная пара фильтров больше не чинится',
     "  ctFixFilters();\n  const st = ctState();",
     "  const st = ctState();",
     'невозможная пара «профиль + период» чинится сама'),

    ('ct_ui.js', 'пустой экран снова молчит о причине',
     "  if(!st.units.length){ const п = ctEmptyWhy(st); return ctEmpty(п[0], п[1], п[2]); }",
     "  if(!st.units.length) return ctEmpty('Публикаций нет','Нет данных.');",
     'пустой отчёт назван пустым отчётом, а не отсутствием данных'),

    ('ct_ui.js', 'кнопка сброса ничего не сбрасывает',
     "  CT.project = ''; CT.period = ''; CT.kind = 'all'; CT.exclude = []; CT.matureOnly = false;\n  renderContentFx();\n}",
     "  renderContentFx();\n}",
     'кнопка «Показать всё» возвращает данные на экран'),

    ('ct_core.js', 'машинный ноль снова считается разбросом — индекс на шуме',
     "  if(!(s > 1e-9 * (Math.abs(med) + 1))){ s = 0; via = 'нет разброса'; }",
     "  if(!(s>0)){ s = 0; via = 'нет разброса'; }",
     'одинаковые публикации — сказано, что различий нет'),

    ('ct_ui.js', 'карточка снова врёт про отсутствие охвата',
     "          || CT_NO_SCORE[u.noVerdict] || CT_NO_SCORE[u.noScore] || 'сравнивать не с чем')",
     "          || 'нет охвата — считать не на чем')",
     'и сказано «сравнивать не с чем», а не «нет охвата»'),

    ('ct_core.js', 'причина отсутствия индекса не различается',
     "    u.noScore    = (u.score != null) ? null\n                 : !(u.reach > 0) ? 'no_reach'\n                 : !u.ok          ? 'issues'\n                 : база.length < 2 ? 'single'\n                 : 'flat';",
     "    u.noScore    = (u.score != null) ? null : 'no_reach';",
     'одна публикация в выборке — индекса нет'),

    ('ct_core.js', 'разброс рубрики снова считается по охвату, а не по публикациям',
     "  if(зн.length === 2) return { lo: зн[0], hi: зн[1], kind:'two', n:2 };\n  return null;                                     // одна публикация разброса не имеет",
     "  if(!(r.reach>0) || r[метрика]==null) return null;\n  const p = r[метрика]/100, phi = 3;\n  const se = Math.sqrt(phi * p * (1-p) / r.reach) * 100;\n  return { lo: Math.max(0, r[метрика]-1.96*se), hi: r[метрика]+1.96*se, kind:'two', n:2 };",
     'разброс двух публикаций равен расстоянию между ними'),

    ('ct_core.js', 'место снова даётся по числу публикаций, а не по различимости',
     "  ранжируемые.forEach((r,i)=>{ r.rank = i+1; });\n  ctRankGroups(ранжируемые);",
     "  ранжируемые.forEach((r,i)=>{ r.rank = i+1; r.rankRange = (r.n === 2);\n    r.rankTo = Math.min(r.rank + 2, ранжируемые.length);\n    if(r.rankTo <= r.rank) r.rankRange = false; });",
     'заявленные места не противоречат друг другу'),

    ('ct_core.js', 'в группу мест попадают и неперекрывающиеся рубрики',
     "    return a.band.lo <= b.band.hi && b.band.lo <= a.band.hi;",
     "    return true;",
     'явно разные рубрики получают каждая своё место'),

    ('ct_core.js', 'чистый прирост снова берётся из авторасчёта редактора',
     "      const g = m.followers_manual;\n      if(g!=null && g!=='' && isFinite(Number(g))) v = (v||0) + Number(g);",
     "      const g = (m.followers_manual!=null && m.followers_manual!=='') ? m.followers_manual : m.followers;\n      if(g!=null && g!=='' && isFinite(Number(g))) v = (v||0) + Number(g);",
     'без введённой руками цифры аккаунта сверять не с чем'),

    ('ct_core.js', 'заголовок про подписки снова поставлен заранее',
     "    const заголовок = (расхождение != null && Math.abs(расхождение) > 0)",
     "    const заголовок = 'Прирост подписчиков атрибутирован не полностью' || (расхождение != null && Math.abs(расхождение) > 0)",
     'заголовок не утверждает неполноту, когда атрибуция есть у всех'),

    ('ct_css.txt', 'уважение к prefers-reduced-motion убрано',
     "@media (prefers-reduced-motion:reduce){",
     "@media (min-width:1px) and (prefers-reduced-motion:no-preference) and (max-width:0px){",
     'анимации выключаются при prefers-reduced-motion'),

    # ── формат публикации: Reels, карусель, публикация ────────────────────
    ('ct_core.js', 'формат из ленты не читается — всё «публикация»',
     "  const s = String((e && e.format) || '').trim().toLowerCase();\n  return (s==='carousel' || s==='карусель' || s==='карусели') ? 'carousel' : 'post';",
     "  return 'post';",
     'карусель прочитана как карусель', 'tests/probe_ctfmt.js'),

    ('ct_core.js', 'поле format читается и внутри reels',
     "function ctKindOf(e, arrKind){\n  if(arrKind === 'reel') return 'reel';",
     "function ctKindOf(e, arrKind){\n  if(arrKind === 'reel' && !(e && e.format)) return 'reel';",
     'в reels формат всегда Reels, поле не спорит', 'tests/probe_ctfmt.js'),

    ('ct_core.js', 'у карусели рилсовый порог зрелости',
     "const CT_MATURITY = { reel:7, carousel:3, post:3 };",
     "const CT_MATURITY = { reel:7, carousel:7, post:3 };",
     'и созревает по ленточному сроку, а не по рилсовому', 'tests/probe_ctfmt.js'),

    ('ct_core.js', 'свёртка публикаций различает уточнённый формат',
     "const k = u.projectId+'|'+String(u.period||'').toLowerCase()+'|'+(u.kind==='reel'?'reel':'feed')+'|'+t;",
     "const k = u.projectId+'|'+String(u.period||'').toLowerCase()+'|'+u.kind+'|'+t;",
     'переклассифицированная публикация не удвоилась', 'tests/probe_ctfmt.js'),

    ('ct_core.js', 'фильтр формата ничего не отбирает',
     "  if(opts.kind && opts.kind!=='all') units = units.filter(u=>u.kind===opts.kind);",
     "",
     '«Карусели» показывают только карусели', 'tests/probe_ctfmt.js'),

    ('ct_ui.js', 'в списке форматов всегда все три, независимо от данных',
     "  return CT_KINDS.filter(k=>набор[k]);",
     "  return CT_KINDS.slice();",
     'в периоде с одним форматом списка нет вовсе', 'tests/probe_ctfmt.js'),

    ('ct_ui.js', 'недоступный формат не сбрасывается',
     "  if(CT.kind && CT.kind !== 'all' && ctFormats(строки, CT.project, CT.period).indexOf(CT.kind) < 0) CT.kind = 'all';",
     "",
     'формат из другого периода чинится сам, а не даёт пустой экран', 'tests/probe_ctfmt.js'),

    ('ct_ui.js', 'пустой экран снова валит всё на «формат или зрелость»',
     "  const хвост = причины.length ? (', но их отсекают фильтры: ' + причины.join(', ') + '.')",
     "  const хвост = причины.length ? ', но формат или порог зрелости их отсекают.'",
     'и назван именно тот фильтр, который отсёк'),

    ('triada/index.html', 'редактор показывает только Reels',
     "  ((_smmCur&&_smmCur.posts)||[]).forEach((r,i)=>out.push({ r:r, kind:'post', i:i, fmt:smmFmtOf(r,'post') }));",
     "",
     'в списке весь контент из обоих массивов', 'tests/probe_ctfmt.js'),

    ('triada/index.html', 'формат не решает, в какой массив ложится запись',
     "function smmFmtArr(f){ return f==='reel' ? 'reel' : 'post'; }",
     "function smmFmtArr(f){ return f==='reel' ? 'reel' : (f==='carousel' ? 'reel' : 'post'); }",
     'новая карусель легла в ленту, а не в Reels', 'tests/probe_ctfmt.js'),

    ('triada/index.html', 'смена формата не переносит запись между массивами',
     "      if(цель!==_smmModalKind){ старый.splice(_smmModalIdx,1); новый.push(r); }",
     "",
     'перевод Reels в карусель переносит запись в ленту', 'tests/probe_ctfmt.js'),

    ('triada/index.html', 'окно всегда открывается на Reels',
     "  _smmModalFmt = i>=0 ? smmFmtOf(r,_smmModalKind) : (_smmPasteFmt||'reel');",
     "  _smmModalFmt = 'reel';",
     'окно открылось на текущем формате записи', 'tests/probe_ctfmt.js'),

    ('triada/index.html', 'девятый столбец вставки игнорируется',
     "    const fmt=smmPasteFmtOf(cols[8])||по;",
     "    const fmt=по;",
     'девятый столбец переопределяет формат', 'tests/probe_ctfmt.js'),

    ('ct_ui.js', 'формат печатается на карточке всегда, даже когда он один',
     "  return !!(st && st.units && st.units.some(x => x.kind !== u.kind));",
     "  return true;",
     'когда формат один — на карточке о нём молчим', 'tests/probe_ctfmt.js'),

    ('ct_ui.js', 'формат с карточки пропал совсем',
     "    +     (ctMixed(st, u) ? ' <em>· '+escH(CT_KIND_ONE[u.kind]||'')+'</em>' : '')+'</div>'",
     "    +     '</div>'",
     'в смешанной выборке карточка называет формат', 'tests/probe_ctfmt.js'),

    ('ct_ui.js', 'в таблице формат не помечается',
     "            +(смешано?'<i class=\"cfx-tk\">'+escH(CT_KIND_ONE[u.kind]||'')+'</i>':'')",
     "",
     'в смешанной таблице у каждой строки метка формата', 'tests/probe_ctfmt.js'),

    ('triada/index.html', 'презентация снова показывает только Reels',
     "  const список=smmItems().slice().sort((a,b)=>(+b.r[_smmReelSort]||0)-(+a.r[_smmReelSort]||0));",
     "  const список=((_smmCur&&_smmCur.reels)||[]).map((r,i)=>({r:r,kind:'reel',i:i,fmt:'reel'})).slice().sort((a,b)=>(+b.r[_smmReelSort]||0)-(+a.r[_smmReelSort]||0));",
     'в презентацию попали все три формата', 'tests/probe_ctfmt.js'),

    ('triada/index.html', 'в презентации формат не назван',
     '''${isTop?('Топ · '+формат):формат}</div></div>`''',
     '''${isTop?'Топ по вовлечённости':'Опубликован'}</div></div>`''',
     'и у каждой карточки назван формат', 'tests/probe_ctfmt.js'),

    ('triada/index.html', 'отчёт из одной ленты снова считается пустым',
     "  return !!((pl.reels&&pl.reels.length)||(pl.posts&&pl.posts.length)||(pl.rubrics&&pl.rubrics.length)||Object.keys(m).some(k=>m[k]!=null));",
     "  return !!((pl.reels&&pl.reels.length)||(pl.rubrics&&pl.rubrics.length)||Object.keys(m).some(k=>m[k]!=null));",
     'отчёт из одной ленты считается заполненным', 'tests/probe_ctfmt.js'),

    ('triada/index.html', 'счётчики над списком считают массивы, а не форматы',
     "  items.forEach(x=>{ c[x.fmt]++; });",
     "  c.reel=((_smmCur&&_smmCur.reels)||[]).length; c.post=((_smmCur&&_smmCur.posts)||[]).length;",
     'счётчики разложены по форматам', 'tests/probe_ctfmt.js'),
]


def прогон(проба):
    if INJECT.exists():
        subprocess.run([sys.executable, str(INJECT)], capture_output=True, check=True)
    try:
        r = subprocess.run(['node', проба], cwd=str(ROOT),
                           capture_output=True, text=True, timeout=180)
        return r.stdout
    except subprocess.TimeoutExpired:
        # Проба не доехала до конца — дефект она заметила самым грубым способом.
        return '  ✗ ЗАВИСЛА'


# Отбор по имени: гонять весь набор ради одной правки — четверть часа.
if len(sys.argv) > 1:
    ключи = [a.lower() for a in sys.argv[1:]]
    МУТАЦИИ = [m for m in МУТАЦИИ if any(k in m[1].lower() for k in ключи)]
    print('отобрано мутаций: %d' % len(МУТАЦИИ))

красных, зелёных = 0, 0
for мутация in МУТАЦИИ:
    файл, имя, было, стало, проверка = мутация[:5]
    проба = мутация[5] if len(мутация) > 5 else ПРОБА_ПО_УМОЛЧАНИЮ
    путь = путь_к(файл)
    if not путь.exists():
        print('  ? ' + имя + ' — нет файла ' + файл + ', мутация пропущена')
        continue
    исходник = io.open(путь, encoding='utf-8').read()
    if было not in исходник:
        print('  ? ' + имя + ' — фрагмент не найден, мутация не применена')
        зелёных += 1
        continue
    io.open(путь, 'w', encoding='utf-8').write(исходник.replace(было, стало, 1))
    try:
        вывод = прогон(проба)
        зависла = 'ЗАВИСЛА' in вывод
        поймана = зависла or any(проверка in s for s in вывод.splitlines() if s.strip().startswith('✗'))
    finally:
        io.open(путь, 'w', encoding='utf-8').write(исходник)
    существует = зависла or any(проверка in s for s in вывод.splitlines() if s.strip()[:1] in '✓✗')
    if not существует:
        зелёных += 1
        print('  ! ' + имя + '  →  проверки «' + проверка + '» в пробе нет: список мутаций устарел')
    elif поймана:
        красных += 1; print('  ✓ ' + имя + '  →  проба краснеет')
    else:
        зелёных += 1; print('  ✗ ' + имя + '  →  ПРОБА НЕ ЗАМЕТИЛА («' + проверка + '»)')

прогон(ПРОБА_ПО_УМОЛЧАНИЮ)   # вернуть исходное состояние в index.html
print('\nмутаций поймано %d из %d' % (красных, красных + зелёных))
sys.exit(0 if зелёных == 0 else 1)
