/* probe_clk — часы и календарь: три колонки вместо стопки блоков.

   Окно было узким и высоким: шесть блоков стопкой, на широком экране
   половина места пустовала. Одно и то же говорилось трижды — «85% день
   пройден», кольцо «День», «дней до конца». Пять колец нельзя было
   сравнить между собой: у них разные шкалы. А календарь, самый большой
   блок окна, показывал ровно одну вещь — какое сегодня число.

   Теперь слева «сейчас», в центре календарь с плотностью дней, справа —
   сегодня и следующая неделя. Проверяем то, ради чего это делалось:

   Первое — календарь показывает реальную загрузку: где есть сроки, где
   просрочено, и всё это из тех же данных, что и список справа. Разойтись
   им негде — иначе доверия не будет ни к одному.

   Второе — «сегодня» переехало наверх и получило продолжение: следующие
   семь дней сгруппированы по дням, а не свалены в кучу.

   Третье — по дню можно кликнуть и увидеть его расписание.

   Четвёртое — шкалы честны: процент и «дней осталось» считаются от одной
   даты, и подписаны так, чтобы их можно было сравнить взглядом.

   И пятое — окно живое: часы идут, а пришедшие сроки окно догоняет. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

const SETUP = (o) => {
  window.__me = { id: 'u1', full_name: 'detroyd', role: 'agency_owner', agency_id: 'AG' };
  window.tMe = () => window.__me; window.ME = window.__me;
  window.__toast = ''; window.toast = t => { window.__toast = String(t); };
  window.LIVE = false; window.SB = null;
  window.__go = null; window.dlGoto = (pid, kind, id) => { window.__go = { pid, kind, id }; };
  window.__book = null; window.schOpen = id => { window.__book = String(id); };
  window.__cl = 0; window.clNav = () => { window.__cl++; };
  document.getElementById('page-login').classList.add('hidden');
  document.querySelectorAll('.app').forEach(a => a.classList.remove('on'));
  document.getElementById('app-ag').classList.add('on');
  const d = n => { const x = new Date(); x.setDate(x.getDate() + n);
    return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
  window.__d = d;
  window.__DL = o.dl !== undefined ? o.dl.map(r => Object.assign({}, r, { due: d(r.at) })) : [
    { type: 'stage', stage: 'Публикация', project: 'Qushbegi', at: 0, dueTime: '', bucket: 'today', pid: 'p1', _id: 's1' },
    { type: 'task', stage: 'Отчёт за месяц', project: 'APOLO', at: 3, dueTime: '18:00', bucket: 'week', assignee: 'u1', pid: 'p2', _id: 'k1' },
    { type: 'stage', stage: 'Сдача плана', project: 'Qushbegi', at: 3, dueTime: '', bucket: 'week', pid: 'p1', _id: 's2' },
    { type: 'task', stage: 'Ещё задача', project: 'APOLO', at: 3, dueTime: '09:00', bucket: 'week', assignee: 'u1', pid: 'p2', _id: 'k3' },
    { type: 'task', stage: 'Просроченная', project: 'APOLO', at: -2, dueTime: '12:00', bucket: 'overdue', assignee: 'u1', pid: 'p2', _id: 'k2' },
    { type: 'task', stage: 'Чужая задача', project: 'APOLO', at: 1, dueTime: '10:00', bucket: 'week', assignee: 'u9', pid: 'p2', _id: 'k9' },
    { type: 'stage', stage: 'Закрытый этап', project: 'APOLO', at: 2, dueTime: '', bucket: 'done', pid: 'p2', _id: 's9' },
  ].map(r => Object.assign({}, r, { due: d(r.at) }));
  window.dlSyncBuckets = () => window.__DL;
  /* Открытые часы сами просят свежие данные. В пробе гасим это заглушками:
     живой Supabase из контейнера недоступен, а его таймауты подвешивают
     страницу и делают проверку хода секунд случайной. Что запрос вообще
     делается и что окно дорисовывается по ответу — проверяет блок [N]. */
  window.tLoadBookings = async () => {};
  window.tLoadDeadlines = async () => {};
  const t = new Date(); t.setHours(12, 0, 0, 0);
  /* Отметка «весь день» хранится не моментом, а носителем даты — полночью по
     UTC (так её пишет _schReadRange). В поясе +5 такая отметка в местном
     времени начинается утром своего дня, а «конец» 23:59 UTC приходится уже
     на следующие сутки под утро. Пока часы считали день по этим двум
     моментам, вчерашняя отметка падала ещё и в «Сегодня». Кладём такие
     брони ровно в том виде, в каком их пишет расписание. */
  const AD = (n) => { const x = new Date(); x.setDate(x.getDate() + n);
    return { s: Date.UTC(x.getFullYear(), x.getMonth(), x.getDate(), 0, 0, 0),
             e: Date.UTC(x.getFullYear(), x.getMonth(), x.getDate(), 23, 59, 0) }; };
  const ad0 = AD(0), adm1 = AD(-1);
  /* Проведённая встреча: была, день занят, но делать уже нечего. */
  const прошла = { id: 'b6', title: 'Холодные звонки', projName: 'Artel', status: 'done',
    startsAt: t.getTime() + 4 * 3600000, endsAt: t.getTime() + 5 * 3600000,
    allDay: false, members: [{ id: 'u1' }], createdBy: 'u1' };
  window.BOOKINGS = o.bk === null ? [] : o.bk === 'done' ? [прошла] : [
    { id: 'b1', title: 'Съёмка в студии', projName: 'APOLO', status: 'ok',
      startsAt: t.getTime() + 86400000, endsAt: t.getTime() + 86400000 + 3 * 3600000,
      allDay: false, members: [{ id: 'u1' }], createdBy: 'u1' },
    /* Чужая бронь: в моём календаре ей не место. */
    { id: 'b2', title: 'Чужая бронь', projName: 'APOLO', status: 'ok',
      startsAt: t.getTime() + 5 * 86400000, endsAt: t.getTime() + 5 * 86400000 + 3600000,
      allDay: false, members: [{ id: 'u9' }], createdBy: 'u9' },
    /* Моя бронь на три дня: занят я все три, а не только первый. */
    { id: 'b3', title: 'Выезд на локацию', projName: 'APOLO', status: 'ok',
      startsAt: t.getTime() + 20 * 86400000 + 10 * 3600000, endsAt: t.getTime() + 22 * 86400000 - 9 * 3600000,
      allDay: false, members: [{ id: 'u1' }], createdBy: 'u1' },
    /* «Весь день» сегодня — должна стоять сегодня и только сегодня. */
    { id: 'b4', title: 'Переговоры с клиентом', projName: '', status: 'ok',
      startsAt: ad0.s, endsAt: ad0.e, allDay: true, members: [{ id: 'u1' }], createdBy: 'u1' },
    /* «Весь день» вчера — вчерашняя, в «Сегодня» ей не место. */
    { id: 'b5', title: 'Вчерашние звонки', projName: 'Artel', status: 'ok',
      startsAt: adm1.s, endsAt: adm1.e, allDay: true, members: [{ id: 'u1' }], createdBy: 'u1' },
    прошла,
    /* Отменённой встречи не было — её в окне быть не должно вовсе. */
    { id: 'b7', title: 'Отменённая встреча', projName: 'Artel', status: 'cancelled',
      startsAt: t.getTime() + 6 * 3600000, endsAt: t.getTime() + 7 * 3600000,
      allDay: false, members: [{ id: 'u1' }], createdBy: 'u1' }];
  if (typeof pd2Close === 'function') pd2Close();
  if (o.cl) { window.CLP = o.clp || { stages: [] }; clClockModal(); }
  else agClockModal();
};

const SNAP = () => {
  const m = document.querySelector('#ov-pd2 .modal.clk3');
  if (!m) return { нет: true };
  const box = e => { const b = e.getBoundingClientRect();
    return { l: Math.round(b.left), r: Math.round(b.right), w: Math.round(b.width), h: Math.round(b.height) }; };
  const cols = [...m.querySelectorAll('.clk3-col')];
  const cells = [...m.querySelectorAll('.clk3-c:not(.empty)')];
  return {
    колонок: cols.length,
    поПорядку: cols.length === 3 ? (box(cols[0]).r <= box(cols[1]).l + 1 && box(cols[1]).r <= box(cols[2]).l + 1) : false,
    время: (m.querySelector('#clk3-hh') || {}).textContent + ':' + (m.querySelector('#clk3-mm') || {}).textContent,
    секунды: (m.querySelector('#clk3-ss') || {}).textContent,
    дата: (m.querySelector('#clk3-date') || {}).textContent,
    дн: (m.querySelector('#clk3-dow') || {}).textContent,
    неделя: (m.querySelector('#clk3-week') || {}).textContent,
    шапкаДня: (m.querySelector('.clk3-d .w') || {}).textContent,
    неделяСотр: !!m.querySelector('#clk3-wk'),
    год: (m.querySelector('#clk3-doy') || {}).textContent,
    процентДня: (m.querySelector('#clk3-daypct') || {}).textContent,
    полосаДня: (m.querySelector('#clk3-daybar') || {}).style ? m.querySelector('#clk3-daybar').style.width : '',
    шкалы: ['year', 'quarter', 'month', 'week'].map(k => ({
      k, w: (document.getElementById('clk3-b-' + k) || { style: {} }).style.width,
      l: (document.getElementById('clk3-l-' + k) || { textContent: '' }).textContent })),
    месяц: (m.querySelector('#clk3-mon') || {}).textContent,
    дней: cells.length,
    сегодня: cells.filter(c => c.classList.contains('today')).map(c => c.textContent.trim()),
    выбран: cells.filter(c => c.classList.contains('on')).map(c => c.textContent.trim()),
    нагрузка: cells.filter(c => /\bl[123]\b/.test(c.className))
      .map(c => ({ d: parseInt(c.textContent, 10), k: (c.className.match(/\bl([123])\b/) || [])[1],
        t: c.getAttribute('title'), точки: c.querySelectorAll('.dots i').length,
        красных: c.querySelectorAll('.dots i.neg').length,
        гашёных: c.querySelectorAll('.dots i.mut').length })),
    заголовкиДней: [...m.querySelectorAll('#clk3-next .clk3-h .t, #clk3-next .clk3-day-h')].map(e => e.textContent.replace(/\s+/g, ' ').trim()),
    счёт: (m.querySelector('#clk3-next .clk3-h .c') || {}).textContent,
    строки: [...m.querySelectorAll('#clk3-next .clk3-r')].map(r => ({
      t: (r.querySelector('.tm') || {}).textContent,
      n: (r.querySelector('.tx b') || {}).textContent,
      s: (r.querySelector('.tx span') || {}).textContent,
      tag: (r.querySelector('.tag') || { textContent: '' }).textContent,
      u: (r.className.match(/clk3-r (\w+)/) || [])[1] })),
    пусто: [...m.querySelectorAll('#clk3-next .clk3-empty b')].map(e => e.textContent),
    кСегодня: !!m.querySelector('#clk3-next .clk3-h button'),
    вбок: Math.max(0, m.scrollWidth - m.clientWidth),
    значки: [...m.querySelectorAll('svg')].map(e => Math.round(e.getBoundingClientRect().width)),
  };
};

(async () => {
  const b = await chromium.launch();
  /* Пояс не по умолчанию, а рабочий: отметки «весь день» хранятся полночью по
     UTC, и вся арифметика дня видна только там, где пояс от UTC отличается.
     В UTC ошибка «вчерашнее в сегодня» просто не воспроизводится. */
  const page = await b.newPage({ viewport: { width: 1440, height: 1000 }, timezoneId: 'Asia/Tashkent' });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1300);
  await page.evaluate(s => { window.__SNAP = eval('(' + s + ')'); }, SNAP.toString());
  const snap = () => page.evaluate(() => window.__SNAP());
  const open = async (o) => { await page.evaluate(SETUP, o || {}); await page.waitForTimeout(360); };
  const act = async (fn, arg) => { await page.evaluate(fn, arg); await page.waitForTimeout(280); };

  await open();

  console.log('[A] три колонки вместо стопки');
  const A = await snap();
  ok('окно открылось', !A.нет, A);
  ok('колонок ровно три и они идут слева направо',
    A.колонок === 3 && A.поПорядку === true, A);
  ok('ничего не вылезает вбок', A.вбок <= 1, A.вбок);

  console.log('\n[B] «сейчас» — время, дата, неделя');
  const B = await page.evaluate(() => {
    const n = new Date(), z = x => String(x).padStart(2, '0');
    return { ждём: z(n.getHours()) + ':' + z(n.getMinutes()), день: n.getDate(), год: n.getFullYear() };
  });
  ok('часы показывают текущее время', A.время === B.ждём, [A.время, B.ждём]);
  ok('дата на месте', A.дата.indexOf(String(B.день)) === 0 && A.дата.indexOf(String(B.год)) > 0, A.дата);
  ok('день недели назван словом', /[а-я]{5,}/i.test(A.дн || ''), A.дн);
  const WN = await page.evaluate(() => { const d = new Date(), x = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())), w = (x.getUTCDay() + 6) % 7; x.setUTCDate(x.getUTCDate() - w + 3);
    const j = new Date(Date.UTC(x.getUTCFullYear(), 0, 1)); return 1 + Math.floor((x - j) / 864e5 / 7); });   /* ISO-неделя, по-своему */
  ok('у сотрудника под датой — день недели и номер недели (ISO), а слева — его неделя вместо шкал',
    new RegExp(' · неделя ' + WN + '$').test((A.шапкаДня || '').replace(/\s+/g, ' ').trim()) && A.неделяСотр && !A.шкалы.some(x => x.w), [A.шапкаДня, WN, A.неделяСотр]);
  /* Ждём смены секунды с запасом: под нагрузкой таймер страницы иногда
     запаздывает, и жёсткие 1200 мс превращали живую проверку в лотерею. */
  const TICK = await page.evaluate(async () => {
    const s0 = document.getElementById('clk3-ss').textContent;
    let s1 = s0;
    for (let i = 0; i < 30 && s1 === s0; i++) {
      await new Promise(r => setTimeout(r, 200));
      s1 = document.getElementById('clk3-ss').textContent;
    }
    return { s0, s1 };
  });
  ok('секунды идут — часы живые', TICK.s0 !== TICK.s1, TICK);

  console.log('\n[C] у клиента — четыре шкалы вместо пяти колец');
  await open({ cl: true, clp: { stages: [] } }); await page.waitForTimeout(300);
  const A2 = await snap();
  ok('у клиента номер недели и день года показаны',
    /Неделя\s*\d+/.test(A2.неделя || '') && /\d+\s*\/\s*36[56]/.test((A2.год || '').replace(/\s+/g, ' ')), [A2.неделя, A2.год]);
  ok('шкал ровно четыре и у каждой своя ширина',
    A2.шкалы.length === 4 && A2.шкалы.every(s => /%$/.test(s.w)), A2.шкалы);
  ok('и у каждой сказано, сколько дней осталось',
    A2.шкалы.every(s => /\d+\s*дн/.test(s.l.replace(/\s+/g, ' '))), A2.шкалы.map(s => s.l));
  /* Процент и «осталось» обязаны сходиться: иначе шкала врёт про себя же. */
  const C = await page.evaluate(() => {
    const n = new Date(), y = n.getFullYear();
    const yS = new Date(y, 0, 1), yE = new Date(y + 1, 0, 1);
    const days = Math.round((yE - yS) / 86400000), doy = Math.floor((n - yS) / 86400000) + 1;
    return { ждёмОсталось: days - doy,
      вОкне: parseInt(document.getElementById('clk3-l-year').textContent, 10),
      ждёмПроцент: Math.round((n - yS) / (yE - yS) * 100),
      вОкнеПроцент: Math.round(parseFloat(document.getElementById('clk3-b-year').style.width)) };
  });
  ok('дней до конца года посчитано верно', C.вОкне === C.ждёмОсталось, C);
  ok('и процент сходится с ними', Math.abs(C.вОкнеПроцент - C.ждёмПроцент) <= 1, C);
  ok('день пройден показан и полосой, и числом',
    /%$/.test(A2.процентДня || '') && /%$/.test(A2.полосаДня || ''), [A2.процентДня, A2.полосаДня]);
  await open();

  console.log('\n[D] календарь наконец что-то показывает');
  const D = await page.evaluate(() => {
    const n = new Date();
    return { дней: new Date(n.getFullYear(), n.getMonth() + 1, 0).getDate(), да: n.getDate() };
  });
  ok('в сетке столько дней, сколько в месяце', A.дней === D.дней, [A.дней, D.дней]);
  ok('сегодня отмечено ровно одно', A.сегодня.length === 1 && +A.сегодня[0] === D.да, A.сегодня);
  /* Плотность — то, ради чего календарь и нужен. Три дела в один день должны
     быть видны как «густо», а просрочка — как «красное». */
  /* День «через k» в конце и в начале месяца — уже соседний месяц: листаем календарь туда и обратно. */
  const месяцДня = k => page.evaluate(k => { const n = new Date(), x = new Date(n.getTime() + k * 86400000);
    return [(x.getFullYear() - n.getFullYear()) * 12 + x.getMonth() - n.getMonth(), x.getDate()]; }, k);
  const вДне = async (k, S = A) => { const [m, d] = await месяцДня(k); if (!m) return S.нагрузка.filter(x => x.d === d)[0];
    await act(m => clk3Mon(m), m); const s = await snap(); await act(m => clk3Mon(m), -m); return s.нагрузка.filter(x => x.d === d)[0]; };
  const плюс3 = (await месяцДня(3))[1];
  const g3 = await вДне(3);
  ok('день с тремя делами помечен как плотный', g3 && g3.k === '2' && g3.точки === 3, g3);
  ok('и в подсказке сказано, сколько именно', g3 && /3 дела/.test(g3.t || ''), g3);
  const gm = await вДне(-2);
  ok('день с просрочкой помечен красным', gm && gm.k === '3' && gm.красных >= 1, gm);
  ok('и подсказка про просрочку не молчит', gm && /просрочено/.test(gm.t || ''), gm);
  /* Решение владельца (декабрь 2026): в календаре все видимые задачи, не только назначенные лично —
     чужая задача попадает, с подписью ответственного. Закрытый этап и чужая бронь — по-прежнему нет. */
  const g1 = await вДне(1);
  ok('чужая задача теперь в календаре (все видимые задачи) — вместе с бронью в этом дне две точки',
    g1 && g1.точки === 2, g1);
  ok('и закрытый этап тоже не попал',
    !(await вДне(2)), A.нагрузка.map(x => x.d));
  ok('чужая бронь в мой календарь не попала',
    !(await вДне(5)), A.нагрузка.map(x => x.d));
  /* Бронь на три дня занимает три дня: иначе в календаре занят только первый,
     а человек не свободен ни в один из них. */
  const тр = await page.evaluate(() => [20, 21, 22].map(n => new Date(new Date().getTime() + n * 86400000).getDate()));
  const вМесяце = await page.evaluate(() => { const n = new Date();
    return [20, 21, 22].map(k => new Date(n.getTime() + k * 86400000).getMonth() === n.getMonth()); });
  ok('многодневная бронь стоит в каждом своём дне',
    тр.every((d, i) => !вМесяце[i] || A.нагрузка.some(x => x.d === d)),
    { дни: тр, вМесяце, есть: A.нагрузка.map(x => x.d) });
  /* Отметка «весь день» занимает ровно свои сутки. Она хранится полночью по
     UTC, и в нашем поясе её «конец» приходится на следующее утро — если
     считать день по этим двум моментам, отметка встаёт в два дня подряд. */
  const AD = await page.evaluate(() => {
    const t = new Date(); t.setHours(0, 0, 0, 0);
    const дни = (a, z) => _clk3Items(t.getTime() + a * 86400000, t.getTime() + z * 86400000)
      .filter(x => x.kind === 'booking').map(x => x.title + '@' + x.day);
    return { неделя: дни(-2, 7) };
  });
  ok('отметка «весь день» стоит ровно в одних сутках',
    AD.неделя.filter(x => /Переговоры/.test(x)).length === 1, AD.неделя);
  ok('вчерашняя отметка «весь день» в завтрашний день не перетекла',
    AD.неделя.filter(x => /Вчерашние/.test(x)).length === 1, AD.неделя);

  console.log('\n[E] по месяцам можно ходить');
  await act(() => clk3Mon(1));
  const E = await snap();
  ok('месяц сменился', E.месяц !== A.месяц, [A.месяц, E.месяц]);
  ok('и сегодня в нём не отмечено', E.сегодня.length === 0, E.сегодня);
  await act(() => clk3Mon(-1));
  const E2 = await snap();
  ok('и возвращается обратно', E2.месяц === A.месяц, [E2.месяц, A.месяц]);

  console.log('\n[F] клик по дню — его расписание');
  const iso3 = await page.evaluate(() => { const x = new Date(); x.setDate(x.getDate() + 3);
    return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); });
  await act(i => clk3Day(i), iso3);
  { const [m] = await месяцДня(3); if (m) await act(m => clk3Mon(m), m); }
  const F = await snap();
  ok('день выбран и подсвечен', F.выбран.length === 1 && +F.выбран[0] === плюс3, F.выбран);
  ok('справа — расписание этого дня', F.строки.length === 3, F.строки.map(r => r.n));
  ok('и есть возврат к сегодня', F.кСегодня === true, F);
  await act(() => clk3Today());
  const F2 = await snap();
  ok('возврат работает', F2.выбран.length === 0 && F2.кСегодня === false, F2.выбран);

  console.log('\n[G] сегодня наверху и с продолжением');
  const G = await snap();
  ok('первым идёт «Сегодня»', G.заголовкиДней[0] === 'Сегодня', G.заголовкиДней);
  ok('и сказано, сколько сегодня событий', /3 события/.test(G.счёт || ''), G.счёт);
  /* Главное правило колонки: в «Сегодня» стоит только сегодняшнее. */
  ok('сегодняшняя отметка «весь день» показана',
    G.строки.some(r => /Переговоры с клиентом/.test(r.n || '')), G.строки.map(r => r.n));
  const дальше = G.заголовкиДней.indexOf('Сегодня') + 1;
  ok('вчерашнее в «Сегодня» не попало',
    !G.строки.slice(0, 2).some(r => /Вчерашние/.test(r.n || '')) &&
    !G.строки.some(r => /Вчерашние/.test(r.n || '')), G.строки.map(r => r.n));
  ok('и сегодняшняя отметка не повторилась завтра',
    G.строки.filter(r => /Переговоры с клиентом/.test(r.n || '')).length === 1,
    { дальше, строки: G.строки.map(r => r.n) });
  ok('следующие дни сгруппированы по дням, а не свалены в кучу',
    G.заголовкиДней.length >= 3 && /Завтра/.test(G.заголовкиДней[1] || ''), G.заголовкиДней);
  ok('завтрашняя бронь на месте',
    G.строки.some(r => /Съёмка в студии/.test(r.n || '') && /12:00/.test(r.t || '')), G.строки);
  ok('время не повторяется дважды в одной строке',
    G.строки.every(r => !r.tag || r.tag !== r.t), G.строки);
  ok('чужая задача в списке есть — с подписью, чья она (не «я»)', G.строки.some(r => /Чужая/.test(r.n || '') && /Сотрудник|без ответственного/.test(r.s || r.n || '')), G.строки);

  console.log('\n[P] проведённое видно как проведённое');
  /* Статус встречи переключили на «Проведено», а окно показывало её обычной
     бронью — человеку казалось, что переключение не сработало. Прятать её
     нельзя: она была, и день из-за неё занят. Значит — гасим и подписываем. */
  const P = G.строки.filter(r => /Холодные звонки/.test(r.n || ''))[0];
  ok('проведённая встреча из окна не исчезла', !!P, G.строки.map(r => r.n));
  ok('и подписана «проведено»', P && /ПРОВЕДЕНО/i.test(P.tag || ''), P);
  ok('и погашена, а не выглядит делом на сегодня', P && P.u === 'done', P);
  ok('отменённой встречи в окне нет вовсе',
    !G.строки.some(r => /Отменённая/.test(r.n || '')), G.строки.map(r => r.n));
  /* День, где всё закрыто, не должен пугать счётчиком «1 событие». */
  await open({ dl: [], bk: 'done' });
  const P2 = await snap();
  ok('когда всё сегодняшнее закрыто — так и сказано', /всё закрыто/i.test(P2.счёт || ''), P2.счёт);
  ok('но сама встреча в дне осталась',
    P2.строки.some(r => /Холодные звонки/.test(r.n || '')), P2.строки.map(r => r.n));
  const P3 = P2.нагрузка.filter(x => x.d === D.да)[0];
  ok('и в календаре день считается занятым', P3 && /проведено/.test(P3.t || ''), P2.нагрузка);
  ok('но точка этого дня погашена, а не горит делом',
    P3 && P3.точки === 1 && P3.гашёных === 1, P3);
  await open();

  console.log('\n[H] календарь и список считают по одному источнику');
  const H = await page.evaluate(() => {
    const t = new Date(); t.setHours(0, 0, 0, 0);
    const items = _clk3Items(t.getTime(), t.getTime() + 7 * 86400000);
    const byDay = {}; items.forEach(x => { byDay[x.day] = (byDay[x.day] || 0) + 1; });
    const cells = {};
    [...document.querySelectorAll('.clk3-c:not(.empty)')].forEach(c => {
      const m = (c.getAttribute('title') || '').match(/^(\d+) дел/);
      if (m) { const n = new Date(); const iso = n.getFullYear() + '-' + String(n.getMonth() + 1).padStart(2, '0')
        + '-' + String(parseInt(c.textContent, 10)).padStart(2, '0'); cells[iso] = +m[1]; }
    });
    return { byDay, cells };
  });
  ok('в каждой клетке ровно столько дел, сколько их в списке за этот день',
    Object.keys(H.byDay).every(k => H.cells[k] === undefined || H.cells[k] === H.byDay[k]), H);

  console.log('\n[I] из строки — в первоисточник');
  const I = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('#clk3-next .clk3-r')];
    const st = rows.filter(r => /Публикация/.test((r.querySelector('.tx b') || {}).textContent || ''))[0];
    st.click();
    return { go: window.__go };
  });
  ok('клик по этапу ведёт в проект', I.go && I.go.kind === 'stage' && I.go.pid === 'p1', I);
  await open();
  const I2 = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('#clk3-next .clk3-r')];
    const bk = rows.filter(r => /Съёмка/.test((r.querySelector('.tx b') || {}).textContent || ''))[0];
    bk.click();
    return { book: window.__book };
  });
  ok('клик по брони открывает бронь', I2.book === 'b1', I2);

  console.log('\n[J] пустота объясняется словами');
  await open({ dl: [], bk: null });
  const J = await snap();
  ok('сегодня свободно — так и сказано',
    J.пусто.some(t => /свободный день/i.test(t)), J.пусто);
  ok('и про неделю вперёд тоже',
    J.пусто.some(t => /семь дней вперёд пусто/i.test(t)), J.пусто);
  ok('в календаре при этом ни одной плотной клетки', J.нагрузка.length === 0, J.нагрузка);
  await open();
  const iso9 = await page.evaluate(() => { const x = new Date(); x.setDate(x.getDate() + 9);
    return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); });
  await act(i => clk3Day(i), iso9);
  const J2 = await snap();
  ok('пустой выбранный день тоже подписан',
    J2.пусто.some(t => /ничего не запланировано/i.test(t)), J2.пусто);

  console.log('\n[K] клиент видит своё, тем же окном');
  const cl = await page.evaluate(() => { const d = n => { const x = new Date(); x.setDate(x.getDate() + n);
    return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
    return { stages: [
      { name: 'Съёмка меню', status: 'active', due_date: d(0), due_time: '', taskDone: 2, taskTotal: 5 },
      { name: 'Согласование', status: 'wait', due_date: d(2), due_time: '', taskDone: 0, taskTotal: 3 },
      { name: 'Просроченный этап', status: 'wait', due_date: d(-3), due_time: '', taskDone: 0, taskTotal: 1 },
      { name: 'Закрытый', status: 'done', due_date: d(1), due_time: '', taskDone: 1, taskTotal: 1 } ] }; });
  await open({ cl: true, clp: cl });
  const K = await snap();
  ok('окно клиента открылось тем же макетом', !K.нет && K.колонок === 3, K);
  ok('его этап на сегодня показан',
    K.строки.some(r => /Съёмка меню/.test(r.n || '')), K.строки.map(r => r.n));
  ok('закрытый этап не показан', !K.строки.some(r => /Закрытый/.test(r.n || '')), K.строки.map(r => r.n));
  ok('просрочка видна в календаре красным',
    ((await вДне(-3, K)) || {}).k === '3', K.нагрузка);
  const K2 = await page.evaluate(() => {
    document.querySelectorAll('#clk3-next .clk3-r')[0].click();
    return { cl: window.__cl };
  });
  ok('клик уводит клиента в его «Этапы»', K2.cl >= 1, K2);

  console.log('\n[L] окно живое: сроки пришли — оно догоняет');
  await open();
  const L = await page.evaluate(async () => {
    const было = document.querySelectorAll('#clk3-next .clk3-r').length;
    const x = new Date(); x.setDate(x.getDate());
    const iso = x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
    window.__DL.push({ type: 'stage', stage: 'Новый срок', project: 'APOLO', due: iso, dueTime: '', bucket: 'today', pid: 'p2', _id: 's7' });
    clk3Live();
    await new Promise(r => setTimeout(r, 150));
    return { было, стало: document.querySelectorAll('#clk3-next .clk3-r').length,
      есть: [...document.querySelectorAll('#clk3-next .tx b')].some(e => /Новый срок/.test(e.textContent)) };
  });
  ok('новый срок появился без переоткрытия окна', L.стало === L.было + 1 && L.есть === true, L);

  console.log('\n[N] данные не ждут, пока откроют «Расписание»');
  /* Брони забирал только модуль расписания при открытии. Пока человек туда не
     заходил, часы, счётчик в меню и «сегодня» показывали пустоту — будто дел
     нет вовсе. Теперь брони в первой волне загрузки, а открытые часы ещё и
     просят свежее и дорисовываются сами. */
  const src = await page.evaluate(() => fetch('index.html').then(r => r.text()));
  const wave = (src.match(/const _wave2=\(\)=>Promise\.all\(\[[^\]]*\]\)/) || [''])[0];
  ok('брони грузятся в первой волне, а не по открытию расписания',
    /tLoadBookings/.test(wave), wave.slice(0, 160));
  const N = await page.evaluate(async () => {
    let звали = 0;
    const было = window.tLoadBookings;
    window.tLoadBookings = async function () {
      звали++;
      await new Promise(r => setTimeout(r, 60));
      const x = new Date(); x.setHours(9, 0, 0, 0);
      window.BOOKINGS.push({ id: 'b9', title: 'Пришло с сервера', projName: '', status: 'ok',
        startsAt: x.getTime(), endsAt: x.getTime() + 3600000, allDay: false,
        members: [{ id: 'u1' }], createdBy: 'u1' });
    };
    agClockModal();
    await new Promise(r => setTimeout(r, 400));
    const строки = [...document.querySelectorAll('#clk3-next .tx b')].map(e => e.textContent);
    window.tLoadBookings = было;
    return { звали, есть: строки.some(t => /Пришло с сервера/.test(t)), строки };
  });
  ok('окно само просит свежие брони при открытии', N.звали >= 1, N.звали);
  ok('и дорисовывает их, когда они пришли', N.есть === true, N.строки);

  console.log('\n[O] отметка «весь день» не зависит от пояса');
  /* «Весь день» хранится полночью по UTC — носителем даты, а не моментом.
     К востоку от Гринвича это утро своих же суток, к западу — вечер
     предыдущих. Без поправки schDayStart отметка на западе уезжает на сутки
     назад: человек в Нью-Йорке увидел бы сегодняшнюю встречу вчерашней. */
  const pz = await b.newPage({ viewport: { width: 1440, height: 1000 }, timezoneId: 'America/New_York' });
  await pz.emulateMedia({ reducedMotion: 'reduce' });
  await pz.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await pz.waitForTimeout(1300);
  await pz.evaluate(SETUP, {});
  await pz.waitForTimeout(360);
  const O = await pz.evaluate(() => {
    const t = new Date(); t.setHours(0, 0, 0, 0);
    const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const дни = _clk3Items(t.getTime() - 3 * 86400000, t.getTime() + 3 * 86400000)
      .filter(x => x.kind === 'booking').map(x => x.title + '@' + x.day);
    return { сегодня: iso(t), дни,
      вОкне: [...document.querySelectorAll('#clk3-next .tx b')].map(e => e.textContent) };
  });
  const oz = O.дни.filter(x => /Переговоры с клиентом/.test(x));
  ok('в западном поясе «весь день» стоит своим днём, а не вчерашним',
    oz.length === 1 && oz[0] === 'Переговоры с клиентом@' + O.сегодня, O);
  ok('и в «Сегодня» она тоже показана',
    O.вОкне.some(t => /Переговоры с клиентом/.test(t)), O.вОкне);
  await pz.close();

  console.log('\n[M] значки и движение');
  ok('ни один значок в окне не больше строки', A.значки.every(w => w <= 40), A.значки.filter(w => w > 40));
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await open({ cl: true, clp: { stages: [] } });   /* шкалы — у клиента; неделя сотрудника растёт своей анимацией (probe_clkweek) */
  await page.waitForTimeout(700);
  const M = await page.evaluate(() => ({
    полоса: getComputedStyle(document.getElementById('clk3-daybar')).transitionDuration,
    шкала: getComputedStyle(document.getElementById('clk3-b-year')).transitionDuration,
    ширина: document.getElementById('clk3-b-year').style.width }));
  ok('шкалы растут переходом, а не появляются готовыми',
    parseFloat(M.полоса) >= 0.4 && parseFloat(M.шкала) >= 0.4, M);
  ok('и к этому моменту уже заполнены', /%$/.test(M.ширина || ''), M);
  const M2 = await page.evaluate(async () => {
    const g = document.getElementById('clk3-grid');
    clk3Mon(1);
    const вПути = g.classList.contains('is-out');
    await new Promise(r => setTimeout(r, 350));
    return { вПути, стало: g.querySelectorAll('.clk3-c').length > 0 };
  });
  ok('месяц меняется переходом, а не подменой', M2.вПути === true && M2.стало === true, M2);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open();
  const M3 = await page.evaluate(() => {
    const g = document.getElementById('clk3-grid');
    clk3Mon(1);
    return { вПути: g.classList.contains('is-out'), сразу: g.querySelectorAll('.clk3-c').length > 0 };
  });
  ok('при выключенном движении месяц меняется сразу',
    M3.вПути === false && M3.сразу === true, M3);

  console.log('\n[Д] неделя пуста — видно ближайшее дальше; дела Планёрки на других');
  /* Задача на +12 дней (за пределами недели), броней нет; в Планёрке — дело агентства на Мираншахе через 12 дней. */
  await open({ dl: [{ type: 'task', stage: 'Запустить таргет', project: 'DeTroyd Smart', at: 12, dueTime: '21:00', bucket: 'later', assignee: 'u1', pid: 'p2', _id: 'k12' }], bk: null });
  const DF = await page.evaluate(async () => {
    TEAM = [{ _id: 'u2', name: 'Мираншах' }];
    window.OP = window.OP || {}; OP.loaded = true;
    OP.tasks = [{ id: 'o1', title: 'Задокументировать SOSTAC', status: 'wait', project_id: null, due_date: window.__d(12), due_time: '21:00', assignee_id: 'u2', assignees: ['u2'] }];
    clk3Live(); await new Promise(r => setTimeout(r, 200));
    const m = document.getElementById('ov-pd2');
    const hs = [...m.querySelectorAll('#clk3-next .clk3-day-h')].map(h => h.textContent.trim());
    const rows = [...m.querySelectorAll('#clk3-next .clk3-r')].map(r => (r.querySelector('.tx b') || {}).textContent + ' | ' + (r.querySelector('.tx span') || {}).textContent);
    const go = m.querySelector('#clk3-next .clk3-go'); if (go) go.click(); await new Promise(r => setTimeout(r, 400));
    const S = window._CLK3, t = new Date(window.__d(12) + 'T00:00:00');
    return { hs, rows, go: !!go, mo: S.mo === t.getMonth() && S.y === t.getFullYear(), sel: S.sel === window.__d(12) };
  });
  ok('неделя пуста — показан ближайший день со сроками дальше, а не «пусто»', DF.hs.some(h => /ближайшее — /.test(h)) && DF.rows.length === 2, DF);
  ok('дело Планёрки на другом человеке в календаре — с подписью «Агентство · Мираншах»', DF.rows.some(r => /SOSTAC/.test(r) && /Агентство · Мираншах/.test(r)), DF.rows);
  ok('своя задача — без подписи ответственного', DF.rows.some(r => /Запустить таргет/.test(r) && !/·\s*(Мираншах|Сотрудник)/.test(r)), DF.rows);
  ok('«Открыть день» переводит календарь на месяц этого дня и выбирает его', DF.go && DF.mo && DF.sel, DF);
  ok('пустая неделя сказана одной строкой: «На неделе сроков нет · ближайшее — …»', DF.hs.some(h => /^На неделе сроков нет · ближайшее/.test(h)), DF.hs);

  console.log('\n[В] чьи и какие задачи');
  /* +2: соисполнитель я (assignee u2, assignees [u2,u1]); +2: задача без ответственного; +2: задача невидимого проекта p9;
     +3: одна и та же задача проекта и в дедлайнах, и в Планёрке (с project_id) — одна строка;
     +4: девять задач в одном дне — шесть строк и «ещё 3 — открыть день». */
  const nine = Array.from({ length: 9 }, (_, i) => ({ type: 'task', stage: 'Пост ' + (i + 1), project: 'DeTroyd Smart', at: 4, dueTime: '1' + i + ':00', bucket: 'week', assignee: 'u1', pid: 'p2', _id: 'n' + i }));
  await open({ bk: null, dl: [
    { type: 'task', stage: 'Совместная', project: 'DeTroyd Smart', at: 2, dueTime: '11:00', bucket: 'week', assignee: 'u2', assignees: ['u2', 'u1'], pid: 'p2', _id: 'c1' },
    { type: 'task', stage: 'Ничья', project: 'DeTroyd Smart', at: 2, dueTime: '12:00', bucket: 'week', assignee: null, pid: 'p2', _id: 'c2' },
    { type: 'task', stage: 'Скрытая', project: 'DTR SYSTEM', at: 2, dueTime: '13:00', bucket: 'week', assignee: 'u2', pid: 'p9', _id: 'c3' },
    { type: 'task', stage: 'Одна задача', project: 'DeTroyd Smart', at: 3, dueTime: '10:00', bucket: 'week', assignee: 'u1', pid: 'p2', _id: 'c4' }].concat(nine) });
  const W = await page.evaluate(async () => {
    window.agVisibleProjectIds = () => new Set(['p2']);
    OP.loaded = true; OP.tasks = [{ id: 'c4', title: 'Одна задача', status: 'wait', project_id: 'p2', due_date: window.__d(3), due_time: '10:00', assignee_id: 'u1', assignees: ['u1'] }];
    clk3Live(); await new Promise(r => setTimeout(r, 200));
    const rows = [...document.querySelectorAll('#clk3-next .clk3-r')].map(r => (r.querySelector('.tx b') || {}).textContent + ' | ' + (r.querySelector('.tx span') || {}).textContent);
    const more = [...document.querySelectorAll('#clk3-next .clk3-more')].map(x => x.textContent);
    return { rows, more };
  });
  ok('задача, где я соисполнитель, — моя: без подписи ответственного', W.rows.some(r => /^Совместная \| Задача · DeTroyd Smart$/.test(r)), W.rows);
  ok('задача без ответственного подписана «без ответственного»', W.rows.some(r => /^Ничья .*без ответственного/.test(r)), W.rows);
  ok('задачи проекта, который мне не виден, в календаре нет — как в «Дедлайнах»', !W.rows.some(r => /Скрытая/.test(r)), W.rows);
  ok('задача, что есть и в дедлайнах, и в Планёрке, — одной строкой', W.rows.filter(r => /^Одна задача/.test(r)).length === 1, W.rows);
  ok('в дне не больше шести строк, остальное — «ещё 3 — открыть день»', W.rows.filter(r => /^Пост /.test(r)).length === 6 && W.more.some(m => /ещё 3/.test(m)), W);
  await page.evaluate(() => { delete window.agVisibleProjectIds; });


  console.log(errs.length ? '\nОШИБКИ: ' + JSON.stringify(errs.slice(0, 3)) : '');
  ok('ни один экран не бросил ошибку', errs.length === 0, errs.slice(0, 3));
  await b.close();
  console.log(`\n${pass} ok · ${fail} fail`);
  process.exit(fail ? 1 : 0);
})();
