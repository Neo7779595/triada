/* Подключает run.sh: node -r ./_dark.js probe_x.js. Две вещи, которые пробам нужны одинаковыми в любой день:

   1. Тема. С 31.12.2026 без выбора включается «Стекло», а пробы писались под тёмную. Поэтому каждая страница
      открывается так, будто человек выбрал тёмную. Что стоит без выбора — проверяет probe_agglass, раздел [Т]:
      он этот выбор снимает сам.
   2. День. Данные проб из списка DEC записаны на декабрь 2026: 1 января «этот месяц» стал для них пустым, а бронь
      пятого числа — будущей; finui берёт операции «пару дней назад», и первого числа они уходят в прошлый месяц; axzoom меряет, заполнен ли экран, а первого числа данных за месяц — один день; axwin и axfast листают длинный список публикаций, в первые дни месяца он ещё короткий. Им ставим 15 декабря 2026, полдень по Ташкенту; таймеры идут как обычно.
      Новую пробу сюда не добавляйте: пусть считает даты от сегодняшнего дня или ставит свои часы сама. */
const { chromium } = require('playwright');
const DEC = ['finactions', 'finowntxt', 'finui', 'axzoom', 'axwin', 'axfast', 'kbreports', 'kpitruth', 'optask', 'rcm', 'sch'];
const name = (/(?:probe_|_q_)([a-z0-9]+)/.exec(require('path').basename(process.argv[1] || '')) || [])[1];
const launch = chromium.launch;
chromium.launch = async function (...a) {
  const b = await launch.apply(this, a), make = b.newContext;
  b.newContext = async function (...o) {
    const c = await make.apply(this, o);
    await c.addInitScript(() => { try { if (!localStorage.getItem('dt-theme')) localStorage.setItem('dt-theme', 'dark'); } catch (_) { } });
    if (DEC.includes(name)) await c.clock.setFixedTime(new Date('2026-12-15T12:00:00+05:00'));
    return c;
  };
  return b;
};
