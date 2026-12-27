/* probe_smmread — выгрузка публикаций Instagram и книга SMM, где у соцсети несколько листов. Числа придуманы и посчитаны вручную.
   Охраняет: реакции и ER, русские названия, публикация по теме, а не по номеру; Instagram из «посты», «Reels», «Stories» виден в обзоре;
   план и факт парами; контент-план с дашбордом не превращается в книгу соцсетей. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
(async () => {
  const b = await chromium.launch(), page = await b.newPage({ viewport: { width: 1500, height: 900 }, reducedMotion: 'reduce' }), errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(1200);
  const R = await page.evaluate(async () => {
    window.toast = () => { }; window.ADS_ON = true; window.LIVE = false; const me = { id: 'u1', full_name: 'Нур-Ислам', role: 'agency_owner', agency_id: 'AG', agencyModules: { ads: true } }; window.tMe = () => me; window.ME = me; window.TEAM = []; window.agIsOwner = () => true; window.agCanEditProject = () => true;
    PROJECTS = [{ id: 'p1', client_id: 'c1', name: 'DTR SYSTEM', status: 'active', _stages: [], _tasks: [], _ads: { accounts: [], facts: [], imports: [] } }]; window.PROJECTS = PROJECTS; openProject(0);
    const o = {}, sp = x => String(x).replace(/[\u00a0\u202f]/g, ' '), z = i => ('0' + i).slice(-2), all = () => Object.fromEntries(UT.T.metrics.map(c => [c.h, utLocked(c) ? 'по группам' : sp(_utVal(c, utAgg(utPick(), c)))])), load = async t => { utOpen(); await utFile(new File([t], 'I.csv')); };
    /* 4 публикации: охват 1000 + 500 + 300 + 200 = 2000; реакции (50+5+5+20) + (20+2+3+5) + (6+1+1+2) + (0+0+0+0) = 120; ER 6 % */
    const C = 'Post ID,Description,Duration (sec),Publish time,Permalink,Post type,Date,Views,Reach,Likes,Shares,Follows,Comments,Saves\n' + ['11/13/2026 02:02,https://x.example/1,IG reel,Lifetime,1500,1000,50,5,9,5,20', '11/14/2026 02:02,https://x.example/2,IG carousel,Lifetime,700,500,20,3,1,2,5', '11/15/2026 02:02,https://x.example/3,IG image,Lifetime,400,300,6,1,0,1,2', '11/16/2026 02:02,https://x.example/4,IG image,Lifetime,250,200,0,0,,0,0'].map((x, i) => `1809435962983014${i},${['Как мы шьём', 'Сатин или перкаль', 'Отзыв клиента', 'Сатин или перкаль'][i]},${i ? 0 : 26},${x}`).join('\n') + '\n';
    await load(C); o.ig = [all(), UT.T.pl, UT.T.sm, UT.T.ask.length, UT.T.notes.length, UT.T.dims.map(d => d.h + ':' + d.vals.join('/')).join('|'), document.getElementById('ut-sub').textContent, UT.T.label && UT.T.label.h, UT.T.rows.map(r => r.v[UT.T.label.i]).join('|')];
    _utApply({ f: { [UT.T.dims.find(d => d.h === 'Формат').key]: 'IG reel' } }); o.flt = [Object.values(UT.f).join(), all()['Охват']];
    /* своя колонка ER в файле — второй не добавляем; недельная статистика с планом — не публикации */
    await load('Дата;Тема;Охват;Лайки;Комментарии;Репосты;Сохранения;ER, %\n' + [1, 2, 3].map(i => `0${i}.11.2026;т${i};100;5;1;1;1;8%`).join('\n')); o.er = Object.keys(all()).filter(h => /^ER|Реакции/.test(h)).join();
    await load('Дата;Тема;Охват;Лайки;Вперёд;Назад;Выходы;Ответы\n' + [1, 2, 3].map(i => `0${i}.11.2026;т${i};100;5;50;4;3;${i}`).join('\n')); o.st = [UT.T.ask.length, all()['Вперёд'], all()['Ответы']];
    const sheets = B => Object.keys(B).map(k => ({ name: k, merges: [], rows: B[k].map((r, i) => ({ n: i + 1, c: r.map(v => v === '' || v == null ? null : typeof v === 'number' ? { k: 'n', v } : { k: 's', v }) })).filter(r => r.c.length) })), open = async B => { utXlsx = async () => sheets(B); utOpen(); await utFile(new File([new Uint8Array([80, 75, 3, 4, 0, 0, 0, 0])], 'SMM.xlsx')); await new Promise(r => setTimeout(r, 60)); };
    const card = t => [...document.querySelectorAll('.utd-c .ut-card')].find(c => c.querySelector('h4').textContent === t), rows = t => card(t) ? [...card(t).querySelectorAll('tbody tr')].map(r => [...r.children].map(c => sp(c.innerText).replace(/\s*\n\s*/g, ' ').trim()).join(' | ')) : null, P = (n, f) => [['Дата', 'ID', 'Тема', 'Формат', 'Просмотры', 'Лайки', 'Комментарии', 'Сохранения', 'Подписчики на дату'], ...[...Array(10)].map((_, i) => [z(i + 1) + '.11.2026', n + '-' + i, 'Тема ' + n + ' ' + i, ['А', 'Б'][i % 2], f(i), 3, 1, 1, 1000 + i])];
    const B = { 'Сводка': [['Раздел', 'Просмотры', 'Публикаций'], ['Instagram', 3000, 30], ['TikTok', 9000, 10], ['Telegram', 100, 10]], 'План-факт': [['Раздел', 'Публикаций, план', 'Публикаций, факт', 'Просмотры, план', 'Просмотры, факт', 'Выполнение'], ['Instagram', 10, 30, 4000, 3000, '75%'], ['TikTok', 10, 10, 6000, 9000, '150%'], ['Telegram', 5, 10, 200, 100, '50%']],
      'Instagram посты': P('IP', () => 100), 'Instagram Reels': P('IR', i => 150 + i), 'Instagram Stories': [['Дата', 'Кадр №', 'Просмотры', 'Вперёд', 'Назад', 'Выходы', 'Ответы'], ...[...Array(10)].map((_, i) => [z(i + 1) + '.11.2026', 1 + i % 3, 40, 20, 2, 5, 1])], 'TikTok': P('TT', i => 900 + 10 * i), 'Telegram': P('TG', () => 10), 'Рубрики и топ': [['Дата', 'Тема', 'Просмотры', 'Лайки', 'Комментарии'], ['01.11.2026', 'Дубль', 99999, 1, 1], ['02.11.2026', 'Дубль 2', 99998, 1, 1], ['03.11.2026', 'Дубль 3', 99997, 1, 1]], 'Методика': [['Понятие', 'Смысл'], ['ER', 'вовлечение'], ['Охват', 'люди'], ['CTR', 'клики']] };
    await open(B); o.bk = [!!UT.ov, [...document.querySelectorAll('.utb section')].map(s => s.querySelector('.utd-sh span').textContent + ': ' + [...s.querySelectorAll('.utb-n')].map(e => e.textContent).join(', '))]; o.soc = rows('Соцсети'); o.top = rows('Контент'); o.fin = rows('План и факт'); o.att = [...document.querySelectorAll('.utb-at button')].map(e => sp(e.textContent)).join('|');
    /* отдельный лист «Instagram» есть — публикации остаются в «Контенте» */
    await open(Object.assign({}, B, { 'Instagram': [['Дата', 'Подписчики', 'Просмотры', 'Лайки'], ...[...Array(10)].map((_, i) => [z(i + 1) + '.11.2026', 1000 + i, 70, 2])] })); o.sep = [...document.querySelectorAll('.utb section')].map(s => s.querySelector('.utd-sh span').textContent + ': ' + [...s.querySelectorAll('.utb-n')].map(e => e.textContent).join(', '));
    await open({ 'Контент-план': P('К', () => 50), 'Дашборд': [['Рубрика', 'Охват', 'Публикаций'], ['а', 10, 1], ['б', 20, 2], ['в', 30, 3]], 'KPI': [['Период', 'Охват, План', 'Охват, Факт', 'Подписки, План', 'Подписки, Факт'], ['ноябрь', 100, 50, 10, 5], ['декабрь', 100, 60, 10, 6], ['январь', 100, 70, 10, 7]], 'Справочник': [['Рубрика', 'Опора'], ['а', 'х'], ['б', 'у'], ['в', 'ц']] }); o.cp = [!!UT.ov, document.querySelectorAll('.utb').length];
    return o;
  });
  const has = (a, w) => Object.keys(w).every(k => a[k] === w[k]), I = R.ig;
  ok('Instagram: охват 2 000, реакции 120, ER 6 %', has(I[0], { 'Охват': '2 000', 'Просмотры': '2 850', 'Лайки': '76', 'Репосты': '9', 'Комментарии': '8', 'Сохранения': '27', 'Реакции': '120', 'ER по охвату': '6 %' }), I[0]);
  ok('Instagram: источник SMM, вопросов и лишних заметок нет, форматы по-русски', I[1] === '' && I[2] === 1 && I[3] === 0 && I[4] === 0 && /Формат:Reels\/Карусель\/Фото/.test(I[5]) && /^SMM · /.test(I[6]), I);
  ok('публикация названа темой и датой, а не номером', I[7] === 'Публикация' && /^Как мы шьём · 13\.11\|Сатин или перкаль · 14\.11/.test(I[8]), I[8]);
  ok('старый фильтр «IG reel» находит «Reels»', R.flt.join() === 'Reels,1 000', R.flt);
  ok('своя колонка ER в файле — второй не добавляем', R.er === 'ER, %', R.er);
  ok('Stories: «Вперёд», «Ответы» складываем без вопросов', R.st.join() === '0,150,6', R.st);
  ok('книга: посты, Reels и Stories — в соцсетях, сводка и план — в «Итогах»', R.bk[0] && R.bk[1].includes('Соцсети: Instagram посты, Instagram Reels, Instagram Stories, TikTok, Telegram') && R.bk[1].includes('Итоги и план: Сводка, План-факт') && R.bk[1].includes('Служебное: Методика'), R.bk);
  ok('обзор: у каждого листа просмотры, Instagram на месте', R.soc.length === 5 && /^Instagram посты \| 1 009 \| \+9 \| 1 000 Просмотры/.test(R.soc[0]) && /^Instagram Reels \| 1 009 \| \+9 \| 1 545 /.test(R.soc[1]) && /^Instagram Stories \| — \| — \| 400 /.test(R.soc[2]) && /^TikTok \| 1 009 \| \+9 \| 9 450 /.test(R.soc[3]), R.soc);
  ok('лучшие публикации — из листов соцсетей, а не из рубрик', /^Тема TT 9 · 10\.11 \| TikTok \| 990$/.test(R.top[0]) && !R.top.some(x => /Дубль/.test(x)), R.top);
  ok('план и факт парами: просмотры, 9 000 из 6 000 — 150 %', R.fin[0] === 'TikTok, просмотры | 6 000 | 9 000 | 150 %' && R.fin.includes('Instagram, просмотры | 4 000 | 3 000 | 75 %'), R.fin);
  ok('перевыполнение плана просмотров — не повод для тревоги', !/TikTok, просмотры/.test(R.att), R.att);
  ok('есть отдельный лист «Instagram» — публикации в «Контенте»', R.sep.some(x => /^Контент: .*Instagram посты, Instagram Reels/.test(x)) && R.sep.some(x => /^Соцсети: .*Instagram(,|$)/.test(x)), R.sep);
  ok('контент-план с дашбордом, KPI и справочником — обычный отчёт', R.cp.join() === 'false,0', R.cp);
  ok('ошибок на странице нет', !errs.length, errs.slice(0, 3));
  await b.close(); console.log('\n──────── ' + pass + ' ok · ' + fail + ' fail ────────'); process.exit(fail ? 1 : 0);
})();
