/* Доска демо-кабинета: стратегия бренда на бесконечном поле. Содержимое — вымышленное, см. demo/data.js. */
(function () {
  'use strict';
  const Q = new URLSearchParams(location.search), $ = i => document.getElementById(i), V = $('v'), W = $('w'); if (Q.has('clean')) document.body.classList.add('clean');
  const P = window.parent !== window && window.parent.DEMO_DB ? window.parent : window, face = P.DEMO_FACE, logo = (P.DEMO_LOGO || {})[Q.get('b')];
  const Y = '#FFE27A', G = '#C9E8A6', B = '#BFDDF7', K = '#FFC6CF', O = '#FFCF9E', L = '#DCCBF5', SW = [Y, G, B, K, O, L];

  const S = {
    'ujin': { n: 'Тёплый ужин', c: '#E8703A', soft: '#FDEBE0', line: 'Домашний ужин к семи вечера, когда готовить некогда',
      now: [['31 500', 'подписчиков'], ['7 %', 'вовлечённость'], ['35 мин', 'средняя доставка'], ['1,4 $', 'цена первого заказа']], gap: 'Нас знают как «ещё одну доставку». Хотим стать вечерней привычкой семьи.',
      who: [['Дилноза, 34', 'Двое детей, работает до шести', 'Хочет накормить всех полезным и не стоять у плиты', { f: 1, h: 'long', hair: '#33211A', skin: '#E6B68F', top: '#B65C3A', bg: '#F3D2BC', smile: 1 }], ['Тимофей и Диана, 27', 'Снимают квартиру, ужинают поздно', 'Хотят вкусно и каждый раз по-новому', { h: 'side', hair: '#6A452C', skin: '#F3D0B4', top: '#3F6C74', bg: '#C4DBDD', c: 'hood' }], ['Офис на 12 человек', 'Заказывает администратор', 'Нужен один счёт и доставка вовремя', { f: 1, h: 'bob', hair: '#1E1A1C', skin: '#EFC8A8', top: '#4B4F77', bg: '#CFD1E6', c: 'jacket' }]],
      ax: ['Быстро', 'По-домашнему', 'Дёшево', 'Дорого'], map: [['Сетевая пицца', 18, 30], ['Суши-доставка', 30, 74], ['Столовая рядом', 66, 14], ['Рестораны', 78, 88], ['Мы', 84, 48]],
      rub: [['Кухня без фильтров', 35, ['Как шеф выбирает мясо на рынке', 'Сколько людей готовит ваш ужин', 'Плов: секрет зиры']], ['Рецепт от шефа', 25, ['Соус, который спасает гречку', '3 салата за 10 минут', 'Как разогреть, чтобы было как свежее']], ['Гости рассказывают', 20, ['Ужин на четверых за вечер', 'Отзывы из чата голосом', 'Первый заказ: честная реакция']], ['Повод заказать', 20, ['Меню недели в карусели', 'Промокод для новых', 'Семейный набор на выходные']]],
      say: ['«Ужин уже едет, накрывайте на стол»', '«Сегодня готовила Гульнора-опа»', '«Не понравилось? Вернём деньги»'], no: ['«Уникальное предложение!!!»', '«Лучшая еда в городе»', 'Скидки без даты окончания'],
      path: [['Увидел', 'Ролик с кухни в рекомендациях', '420 тыс.'], ['Заинтересовался', 'Зашёл в профиль, смотрит меню', '38 тыс.'], ['Подписался', 'Рецепты и меню недели', '1 680'], ['Заказал', 'Промокод на первый ужин', '520'], ['Вернулся', 'Напоминание в четверг вечером', '310']],
      kpi: [['Охват в месяц', 420, 560, 'тыс.'], ['Подписчики', 35.8, 42, 'тыс.'], ['Первые заказы', 520, 800, ''], ['Повторные заказы', 38, 50, '%']], bar: ['Не верит, что доставка бывает домашней', 'Каждый вечер выбирают заново', 'Боится опозданий'], idea: ['Ролик «ужин за 15 секунд» от лица ребёнка', 'Снять день курьера', 'Коллаборация с «Зерно и пар»: десерт в подарок', 'Опрос: что приготовить в пятницу?'] },
    'zerno': { n: 'Зерно и пар', c: '#7A4B32', soft: '#F4E9DF', line: 'Кофейня, где бариста помнит ваш вкус', now: [['18 400', 'подписчиков'], ['7,3 %', 'вовлечённость'], ['3', 'зала в городе'], ['41 %', 'гостей с собой']], gap: 'Гости приходят утром. Вечером и в выходные залы полупустые.',
      who: [['Сабина, 26', 'Работает рядом, берёт кофе с собой', 'Хочет быстро и чтобы узнавали', { f: 1, h: 'bun', hair: '#2B1C16', skin: '#E2B08A', top: '#6F8F7A', bg: '#D5E3D8', smile: 1 }], ['Марат, 31', 'Работает из кофейни', 'Нужны розетка, тишина и хороший фильтр', { h: 'short', hair: '#1C1613', skin: '#D3A078', top: '#46566B', bg: '#C9D3DF', beard: .6 }], ['Пара по выходным', 'Приходят на завтрак', 'Хотят красивый зал и десерт', { f: 1, h: 'long', hair: '#A9743F', skin: '#F6D7C0', top: '#C06C6C', bg: '#F0D3D0' }]],
      ax: ['На бегу', 'Посидеть', 'Дёшево', 'Дорого'], map: [['Кофе-точки', 14, 18], ['Сеть у метро', 34, 46], ['Рестораны', 82, 88], ['Пекарни', 58, 30], ['Мы', 72, 58]],
      rub: [['За стойкой', 35, ['Утро бариста за 30 секунд', 'Гость угадывает сорт вслепую', 'Почему эспрессо горчит']], ['Кофе дома', 25, ['Три способа взбить молоко', 'Какой помол для турки', 'Рецепт рафа с халвой']], ['Люди зала', 20, ['История первого зала', 'Постоянные гости', 'Мастер-класс по латте-арту']], ['Повод зайти', 20, ['Десерт недели', 'Вечерний фильтр со скидкой', 'Завтрак до полудня']]],
      say: ['«Вам как вчера, на овсяном?»', '«Сегодня Эфиопия, пахнет ягодами»', '«Зал тихий до шести»'], no: ['«Элитный кофе»', 'Споры о том, как правильно', 'Стоковые фото зёрен'], path: [['Увидел', 'Ролик с бариста', '165 тыс.'], ['Заинтересовался', 'Меню и адреса', '19 тыс.'], ['Подписался', 'Рецепты для дома', '660'], ['Пришёл', 'Десерт к первому кофе', '430'], ['Вернулся', 'Карта: шестой кофе бесплатно', '290']],
      kpi: [['Охват в месяц', 165, 220, 'тыс.'], ['Подписчики', 20.3, 24, 'тыс.'], ['Гости вечером', 34, 50, '%'], ['Сохранения', 1.6, 2.2, 'тыс.']], bar: ['Очередь в девять утра', 'Не знает про тихий второй зал', 'Не уверены, есть ли места'], idea: ['Дегустация вслепую с подписчиками', 'Плейлист зала', 'Снять обжарку крупно', 'Кружка с именем постоянного гостя'] }
  };
  S.def = Object.assign({}, S.zerno, { n: Q.get('n') || 'Новый проект' });
  const D = S[Q.get('b')] || null;

  /* ── сборка ── */
  const FR = [], wires = []; let zi = 1;
  const px = (e, x, y, w, h) => { e.dataset.x = x; e.dataset.y = y; e.style.left = x + 'px'; e.style.top = y + 'px'; if (w) e.style.width = w + 'px'; if (h) e.style.height = h + 'px'; return e; };
  function it(x, y, w, h, txt, css, cls) { const e = document.createElement('div'); e.className = 'it ' + (cls || ''); e.textContent = txt == null ? '' : txt; e.style.cssText = css || ''; px(e, x, y, w, h); W.appendChild(e); return e; }
  const stick = (x, y, t, c, s, r) => it(x, y, s || 190, s || 190, t, 'background:' + c + ';transform:rotate(' + (r || 0) + 'deg)', 'st');
  function frame(t, x, y, w, h, bg) { const e = document.createElement('div'); e.className = 'fr'; const b = document.createElement('b'); b.textContent = t; e.appendChild(b); if (bg) e.style.background = bg; px(e, x, y, w, h); W.appendChild(e); FR.push({ t, x, y, w, h }); return [x, y]; }
  const img = (src, x, y, s, r) => { const e = it(x, y, s, s, '', 'border-radius:' + (r || 0) + 'px;background:center/cover'); if (src) e.style.backgroundImage = 'url("' + src + '")'; return e; };
  const wire = (x1, y1, x2, y2, c, bend) => wires.push('<path d="M' + x1 + ' ' + y1 + 'C' + (x1 + (bend || 60)) + ' ' + y1 + ' ' + (x2 - (bend || 60)) + ' ' + y2 + ' ' + x2 + ' ' + y2 + '" fill="none" stroke="' + (c || '#8B9691') + '" stroke-width="4" stroke-linecap="round" marker-end="url(#a)"/>');

  function strategy() {
    const C = D.c, F = D.soft, SM = 'color:#5C6662;font-size:22px', H2 = 'font-size:44px', R = [0, 1640, 3280, 4920], T2 = 1160;
    let [x, y] = frame('1. Где мы сейчас', R[0], 0, 1480, 960, F);
    img(logo, x + 70, y + 70, 150, 28); it(x + 250, y + 84, 900, 0, D.n, 'font-size:72px;color:' + C, 'h'); it(x + 252, y + 170, 1000, 0, 'SMM-стратегия на квартал', 'font-size:28px;color:#5C6662');
    it(x + 70, y + 290, 1300, 0, D.line, 'font-size:62px', 'h');
    D.now.forEach((q, i) => { it(x + 70 + i * 340, y + 500, 320, 0, q[0], 'font-size:52px;color:' + C, 'h'); it(x + 70 + i * 340, y + 566, 300, 0, q[1], SM); });
    it(x + 70, y + 690, 900, 190, D.gap, 'background:#fff;font-size:30px;font-weight:600;display:flex;align-items:center', 'card'); stick(x + 1090, y + 660, 'Главная задача квартала', Y, 220, 3);

    [x, y] = frame('2. Для кого', R[1], 0, 1480, 960); it(x + 70, y + 60, 1200, 0, 'Три человека, с которыми говорим', H2, 'h');
    D.who.forEach((q, i) => { const cx = x + 70 + i * 455; it(cx, y + 170, 425, 700, '', '', 'card'); img(face ? face(q[3]) : '', cx + 28, y + 198, 150, 75); it(cx + 28, y + 376, 370, 0, q[0], 'font-size:32px', 'h'); it(cx + 28, y + 422, 370, 0, q[1], SM); it(cx + 28, y + 500, 370, 0, 'Чего хочет', 'font-size:19px;font-weight:650;color:' + C); it(cx + 28, y + 530, 370, 0, q[2], 'font-size:25px;line-height:1.3'); it(cx + 28, y + 680, 370, 0, 'Что мешает', 'font-size:19px;font-weight:650;color:' + C); it(cx + 28, y + 710, 370, 0, (D.bar || [])[i] || '', 'font-size:25px;line-height:1.3'); });
    stick(x + 1180, y + 24, 'Начинаем с первого', G, 170, 3);

    [x, y] = frame('3. Кто рядом', R[2], 0, 1480, 960); it(x + 70, y + 60, 1200, 0, 'Где наше место на рынке', H2, 'h');
    const mx = x + 150, my = y + 180, mw = 1180, mh = 680; it(mx, my + mh / 2 - 1, mw, 3, '', 'background:#CFD5D1'); it(mx + mw / 2 - 1, my, 3, mh, '', 'background:#CFD5D1'); it(mx, my + mh / 2 + 10, 0, 0, D.ax[0], SM + ';white-space:nowrap'); const rr = it(mx + mw - 170, my + mh / 2 + 10, 170, 0, D.ax[1], SM + ';text-align:right'); it(mx + mw / 2 + 14, my - 4, 0, 0, D.ax[3], SM + ';white-space:nowrap'); it(mx + mw / 2 + 14, my + mh - 30, 0, 0, D.ax[2], SM + ';white-space:nowrap');
    D.map.forEach(([n, a, b]) => { const me = n === 'Мы', w = me ? 150 : 210; it(mx + mw * a / 100 - w / 2, my + mh * (100 - b) / 100 - 34, w, me ? 76 : 60, n, me ? 'background:' + C + ';color:#fff;font-size:30px' : 'background:#E9ECEA;font-size:21px', 'pill'); });
    stick(x + 1120, y + 120, 'Сюда никто не заходит: берём себе', K, 200, 4);

    [x, y] = frame('4. О чём говорим', R[3], 0, 1480, 960); it(x + 70, y + 60, 1200, 0, 'Четыре рубрики и их доля', H2, 'h');
    D.rub.forEach(([n, p, ids], i) => { const cx = x + 70 + i * 342, c = [O, G, B, L][i]; it(cx, y + 170, 318, 14 + p * 2.2, p + ' %', 'background:' + c + ';font-size:30px;font-weight:700;display:flex;align-items:flex-end;padding:0 14px 6px;border-radius:8px'); it(cx, y + 290, 318, 0, n, 'font-size:27px', 'h'); ids.forEach((t, k) => stick(cx + 30 + (k % 2) * 26, y + 345 + k * 196, t, c, 184, [-2, 2, -1][k])); });

    [x, y] = frame('5. Путь гостя', R[0], T2, 3120, 780); it(x + 70, y + 60, 1800, 0, 'От первого ролика до привычки', H2, 'h');
    D.path.forEach(([n, t, v], i) => { const cx = x + 70 + i * 600; it(cx, y + 190, 470, 250, '', 'background:' + (i === 3 ? C : F), 'card'); it(cx + 28, y + 216, 420, 0, n, 'font-size:34px' + (i === 3 ? ';color:#fff' : ''), 'h'); it(cx + 28, y + 266, 410, 0, t, 'font-size:23px' + (i === 3 ? ';color:#fff' : ';color:#5C6662')); it(cx + 28, y + 370, 410, 0, v, 'font-size:40px;color:' + (i === 3 ? '#fff' : C), 'h'); if (i < 4) wire(cx + 480, y + 315, cx + 586, y + 315, C, 34);
      stick(cx + 40, y + 500, ['Короткие ролики каждый день', 'Закрепить три лучших поста', 'Приветствие в директ', 'Кнопка заказа в шапке', 'Чат для постоянных'][i], SW[i], 188, [-2, 1, -1, 2, -2][i]); });

    [x, y] = frame('6. Как говорим', R[2], T2, 1480, 780); it(x + 70, y + 60, 640, 0, 'Говорим так', H2 + ';color:#2F8F5B', 'h'); it(x + 780, y + 60, 640, 0, 'Так не говорим', H2 + ';color:#C2483B', 'h');
    D.say.forEach((t, i) => it(x + 70, y + 170 + i * 180, 620, 150, t, 'background:#E8F5EC;font-size:28px;font-weight:600;display:flex;align-items:center', 'card')); D.no.forEach((t, i) => it(x + 780, y + 170 + i * 180, 620, 150, t, 'background:#FBEAE7;font-size:28px;font-weight:600;display:flex;align-items:center', 'card'));

    [x, y] = frame('7. Цели квартала', R[3], T2, 1480, 780, F); it(x + 70, y + 60, 1200, 0, 'К чему идём', H2, 'h');
    D.kpi.forEach(([n, a, b, u], i) => { const cy = y + 180 + i * 145, f = v => String(v).replace('.', ',') + (u ? ' ' + u : ''); it(x + 70, cy, 420, 0, n, 'font-size:28px;font-weight:650'); it(x + 480, cy + 2, 900, 34, '', 'background:#fff;border-radius:8px'); it(x + 480, cy + 2, Math.round(900 * a / b), 34, '', 'background:' + C + ';border-radius:8px'); it(x + 480, cy + 46, 400, 0, 'сейчас ' + f(a), SM); it(x + 1080, cy + 46, 300, 0, 'цель ' + f(b), 'font-size:22px;font-weight:700;text-align:right'); });

    [x, y] = frame('8. План на месяц', R[0], T2 + 980, 3120, 860); it(x + 70, y + 60, 1500, 0, 'Что и когда выходит', H2, 'h');
    const DN = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'], KIND = [['Рилс', O], ['Карусель', B], ['Сторис', L], ['Реклама', K]]; DN.forEach((d, i) => it(x + 330 + i * 385, y + 150, 370, 0, d, SM));
    for (let w = 0; w < 4; w++) { it(x + 70, y + 215 + w * 150, 240, 0, 'Неделя ' + (w + 1), 'font-size:27px;font-weight:650'); for (let d = 0; d < 7; d++) { it(x + 330 + d * 385, y + 195 + w * 150, 370, 136, '', 'background:#F6F7F5;border-radius:10px'); const k = [0, 2, 1, 2, 0, 3, 2][(d + w) % 7], r = D.rub[(d + w * 2) % 4], tt = k === 2 ? 'Сторис: ' + r[0].toLowerCase() : k === 3 ? 'Реклама: первый заказ' : r[2][(w + d) % 3]; it(x + 342 + d * 385, y + 207 + w * 150, 346, 112, tt, 'background:' + KIND[k][1] + ';border-radius:8px;padding:12px 16px;font-size:25px;font-weight:550;line-height:1.25'); } }
    KIND.forEach(([n, c], i) => it(x + 1700 + i * 200, y + 66, 180, 46, n, 'background:' + c + ';font-size:20px', 'pill'));

    [x, y] = frame('Идеи команды', R[2], T2 + 980, 3120, 860, '#FAFAF8'); it(x + 70, y + 60, 1500, 0, 'Накидываем сюда, разбираем в пятницу', H2, 'h');
    D.idea.concat('Обложки в одном стиле', 'Кто ведёт сторис в выходные?', 'Проверить звук на съёмке', 'Серия «один день с поваром»').forEach((t, i) => stick(x + 110 + (i % 4) * 330 + (i > 3 ? 90 : 0), y + 180 + (i > 3 ? 300 : 0), t, SW[(i * 5 + 1) % 6], 250, [-3, 2, -1, 3, 1, -2, 3, -1][i]));
    it(x + 1560, y + 180, 1460, 560, '', '', 'card'); it(x + 1610, y + 225, 1300, 0, 'Договорились', 'font-size:38px', 'h'); ['Первые три секунды: лицо или движение, без заставки', 'На каждую съёмку берём два запасных сюжета', 'Отвечаем в директ за 15 минут с 9 до 21', 'Отчёт пятого числа, разбор всей командой'].forEach((t, i) => { it(x + 1610, y + 308 + i * 98, 44, 44, String(i + 1), 'background:' + C + ';color:#fff;font-size:22px', 'pill'); it(x + 1676, y + 312 + i * 98, 1260, 0, t, 'font-size:29px'); });
  }
  function blank() { frame('Стратегия', 0, 0, 1480, 860); it(70, 70, 1200, 0, Q.get('n') || 'Новая доска', 'font-size:64px', 'h'); it(72, 160, 1100, 0, 'Нажмите на стикер слева или дважды щёлкните по полю', 'font-size:26px;color:#5C6662'); ['Кто наш клиент?', 'Что он ценит?', 'О чём будем говорить?', 'Как поймём, что получилось?'].forEach((t, i) => stick(80 + i * 330, 330, t, SW[i], 250, [-2, 2, -1, 2][i])); }
  D ? strategy() : blank();
  { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.innerHTML = '<defs><marker id="a" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M1 1l7 4-7 4" fill="none" stroke="' + (D ? D.c : '#8B9691') + '" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>' + wires.join(''); W.appendChild(s); }

  /* ── камера ── */
  let s = 1, tx = 0, ty = 0, sel = null; const undo = [];
  function cam() { W.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + s + ')'; let g = 28 * s; while (g < 18) g *= 2; V.style.backgroundSize = g + 'px ' + g + 'px'; V.style.backgroundPosition = tx + 'px ' + ty + 'px'; $('zv').textContent = Math.round(s * 100) + '%'; curs(); }
  function zoom(k, cx, cy) { const n = Math.min(3, Math.max(.05, s * k)); cx = cx == null ? innerWidth / 2 : cx; cy = cy == null ? innerHeight / 2 : cy; tx = cx - (cx - tx) * n / s; ty = cy - (cy - ty) * n / s; s = n; cam(); }
  function fit(r, pad) { const l = document.body.classList.contains('clean') ? 24 : innerWidth > 640 ? 76 : 16, t = document.body.classList.contains('clean') ? 50 : 84, w = innerWidth - l - 24, h = innerHeight - t - 24; s = Math.min(w / r.w, h / r.h, 1.4); tx = l + (w - r.w * s) / 2 - r.x * s; ty = t + (h - r.h * s) / 2 - r.y * s; cam(); }
  const all = () => { const x = Math.min(...FR.map(f => f.x)), y = Math.min(...FR.map(f => f.y)) - 50; return { x, y, w: Math.max(...FR.map(f => f.x + f.w)) - x, h: Math.max(...FR.map(f => f.y + f.h)) - y }; };
  V.addEventListener('wheel', e => { e.preventDefault(); if (e.ctrlKey || e.metaKey || !e.deltaX && Math.abs(e.deltaY) >= 50 && !e.shiftKey) zoom(Math.exp(-e.deltaY * (e.deltaMode ? .05 : .0016)), e.clientX, e.clientY); else { tx -= e.shiftKey ? e.deltaY : e.deltaX; ty -= e.shiftKey ? 0 : e.deltaY; cam(); } }, { passive: false });

  /* ── выбор, перенос, правка ── */
  const pick = e => { if (sel && sel !== e) { sel.classList.remove('on'); if (sel.isContentEditable) sel.contentEditable = 'false'; } sel = e; if (e) e.classList.add('on'); };
  const pts = new Map(); let dr = null, pin = 0;
  V.addEventListener('pointerdown', e => { if (e.target.isContentEditable) return; pts.set(e.pointerId, e); try { V.setPointerCapture(e.pointerId); } catch (_) {} if (pts.size === 2) { const [a, b] = [...pts.values()]; pin = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); dr = null; return; }
    const t = e.button ? null : e.target.closest('.it'); pick(t); $('sw').classList.remove('on'); dr = t ? { t, x: +t.dataset.x, y: +t.dataset.y, cx: e.clientX, cy: e.clientY } : { x: tx, y: ty, cx: e.clientX, cy: e.clientY }; if (t) t.style.zIndex = ++zi; else V.classList.add('pan'); });
  V.addEventListener('pointermove', e => { if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, e); if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); if (pin) zoom(d / pin, (a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2); pin = d; return; } if (!dr) return;
    const dx = e.clientX - dr.cx, dy = e.clientY - dr.cy; if (dr.t) { if (!dr.mv && Math.hypot(dx, dy) < 4) return; dr.mv = 1; px(dr.t, dr.x + dx / s, dr.y + dy / s); } else { tx = dr.x + dx; ty = dr.y + dy; cam(); } });
  const up = e => { pts.delete(e.pointerId); if (dr && dr.t && dr.mv) { const { t, x, y } = dr; undo.push(() => px(t, x, y)); } dr = null; V.classList.remove('pan'); }; V.addEventListener('pointerup', up); V.addEventListener('pointercancel', up);
  const edit = t => { pick(t); const was = t.textContent; t.contentEditable = 'true'; t.focus(); const r = document.createRange(); r.selectNodeContents(t); getSelection().removeAllRanges(); getSelection().addRange(r); t.onblur = () => { t.contentEditable = 'false'; t.onblur = null; if (t.textContent !== was) undo.push(() => { t.textContent = was; }); }; };
  V.addEventListener('dblclick', e => { const t = document.elementFromPoint(e.clientX, e.clientY), i = t && t.closest('.it'); if (i) { if (i.textContent || i.classList.contains('st')) edit(i); } else add(stick((e.clientX - tx) / s - 95, (e.clientY - ty) / s - 95, '', Y), 1); });
  const add = (e, ed) => { e.style.zIndex = ++zi; undo.push(() => e.remove()); pick(e); if (ed) edit(e); }, mid = () => [(innerWidth / 2 - tx) / s - 95, (innerHeight / 2 - ty) / s - 95];
  const rm = () => { if (!sel) return; const e = sel; pick(null); e.remove(); undo.push(() => W.appendChild(e)); }, back = () => { const f = undo.pop(); if (f) f(); };
  addEventListener('keydown', e => { if (e.target.isContentEditable) { if (e.key === 'Escape') e.target.blur(); return; } if (e.key === 'Delete' || e.key === 'Backspace') rm(); else if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { e.preventDefault(); back(); } else if (e.key === 'Escape') { if (sel) pick(null); else if (P.document && P.document.fullscreenElement) P.document.exitFullscreen(); } });
  SW.forEach(c => { const b = document.createElement('button'); b.setAttribute('aria-label', 'Цвет стикера'); b.innerHTML = '<i style="background:' + c + '"></i>'; b.onclick = () => { $('sw').classList.remove('on'); const [x, y] = mid(); add(stick(x, y, 'Новая мысль', c), 1); }; $('sw').appendChild(b); });
  $('t-st').onclick = () => $('sw').classList.toggle('on'); $('t-tx').onclick = () => { const [x, y] = mid(); add(it(x, y, 420, 0, 'Текст', 'font-size:34px;font-weight:600'), 1); }; $('t-rm').onclick = rm; $('t-un').onclick = back;
  $('t-cp').onclick = () => { if (!sel) return; const c = sel.cloneNode(true); c.classList.remove('on'); px(c, +sel.dataset.x + 30, +sel.dataset.y + 30); W.appendChild(c); add(c); };
  $('z-').onclick = () => zoom(1 / 1.3); $('z+').onclick = () => zoom(1.3); $('zv').onclick = () => fit(all());
  FR.forEach(f => { const b = document.createElement('button'); b.textContent = f.t; b.onclick = () => { fit({ x: f.x, y: f.y - 50, w: f.w, h: f.h + 50 }); document.querySelectorAll('#fl button').forEach(z => z.classList.toggle('on', z === b)); }; $('fl').appendChild(b); });

  /* ── коллеги на доске ── */
  const CU = D ? [['Малика', '#D99A3E', 0], ['София', '#E0796A', 3]].map(([n, c, f]) => { const e = document.createElement('div'); e.className = 'cur'; e.innerHTML = '<svg viewBox="0 0 24 24"><path d="M4 3l6 17 3-7 7-3z" fill="' + c + '" stroke="#fff" stroke-width="1.6"/></svg><span style="background:' + c + '">' + n + '</span>'; document.body.appendChild(e); return { e, f, x: FR[f].x + 900, y: FR[f].y + 500 }; }) : [];
  function curs() { CU.forEach(c => { c.e.style.transform = 'translate(' + (tx + c.x * s) + 'px,' + (ty + c.y * s) + 'px)'; }); }
  /* едем за камерой без задержки, а сами двигаемся плавно */
  const mv = V.addEventListener.bind(V); ['wheel', 'pointermove'].forEach(n => mv(n, () => { CU.forEach(c => { c.e.style.transitionDuration = '0s'; }); }, { passive: true }));
  if (CU.length && !matchMedia('(prefers-reduced-motion: reduce)').matches) setInterval(() => { if (document.hidden) return; const c = CU[Math.random() * CU.length | 0]; if (Math.random() < .25) c.f = Math.random() * FR.length | 0; const f = FR[c.f]; c.x = f.x + 100 + Math.random() * (f.w - 300); c.y = f.y + 100 + Math.random() * (f.h - 250); c.e.style.transitionDuration = ''; curs(); }, 3800);
  const start = () => fit(innerWidth > 900 && D ? { x: 0, y: -50, w: 3120, h: 1010 } : { x: FR[0].x, y: FR[0].y - 50, w: FR[0].w, h: FR[0].h + 50 }); let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(start, 120); }); start();
})();
