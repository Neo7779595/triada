/* probe_logoesc — буква-логотип проекта не превращается в разметку.

   logoFill(url, letter) рисует букву (и картинку поверх, если есть логотип) — в 47 местах кабинета.
   Буква — это projects.logo из базы; кто может править проект, может записать туда что угодно, и до
   2026-12-13 оно вставлялось в страницу как есть: код в «логотипе» срабатывал у владельца и у клиента.
   Часть вызовов экранирует букву сама, часть — нет; поэтому функция приводит букву к одному виду:
   снимает пять сущностей escH (&amp; &lt; &gt; &quot; &#39;) и экранирует ровно один раз.
   Ожидания (на бумаге):
     '<img src=x onerror=alert(1)>' без картинки и с картинкой → текст «&lt;img src=x onerror=alert(1)&gt;», тегов нет;
     'A' → 'A'; '&' и уже экранированное '&amp;' → '&amp;' (не '&amp;amp;'); '"' → '&quot;'; кавычка в адресе — вырезана;
     апостроф сырой и через escH, «<» через escH → '&#39;' и '&lt;' (ровно один раз);
     в карточке проекта (openProject → #pd-logo) логотип-разметка виден текстом, элемента нет, код не выполнился;
     окно настроек проекта (avatarField): логотип-разметка — текстом; апостроф в букве не выходит из JS-строки onchange;
     KPI (_kpiRowAvHTML): адрес «https://x/" onerror="…» не из своего хранилища — фото не рисуется (с 2026-12-16,
       probe_imgown), своего onerror нет; буквы-разметка — текстом. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1400, height: 900 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1400);
  const R = await page.evaluate(() => {
    const bad = '<img src=x onerror=alert(1)>', own = window.SUPA_URL + '/storage/v1/object/public/project-logos/a1/a.png';   /* логотип — файл из своего хранилища (probe_imgown) */
    return { own, noUrl: logoFill('', bad), withUrl: logoFill(own, bad), a: logoFill('', 'A'),
      amp: logoFill('', '&'), ampEsc: logoFill('', escH('&')), q: logoFill('', '"'), qEsc: logoFill('', _ddH('"')),
      url: logoFill('https://x.uz/a.png" onload="alert(1)', 'A'),
      ap: logoFill('', "'"), apEsc: logoFill('', escH("'")), ltEsc: logoFill('', escH('<')) };
  });
  console.log('[A] logoFill');
  ok('разметка в букве без логотипа — текстом', R.noUrl === '&lt;img src=x onerror=alert(1)&gt;', R.noUrl);
  ok('разметка в букве с логотипом — текстом, а картинка — одна, своя', R.withUrl.indexOf('&lt;img src=x onerror=alert(1)&gt;<img src="' + R.own + '"') === 0
    && (R.withUrl.match(/<img/g) || []).length === 1, R.withUrl);
  ok('обычная буква — как есть', R.a === 'A', R.a);
  ok('«&» сырой и уже экранированный — одинаково, без двойного экранирования', R.amp === '&amp;' && R.ampEsc === '&amp;', [R.amp, R.ampEsc]);
  ok('кавычка сырая и экранированная — одинаково', R.q === '&quot;' && R.qEsc === '&quot;', [R.q, R.qEsc]);
  ok('апостроф сырой и экранированный, «<» экранированная — ровно один раз', R.ap === '&#39;' && R.apEsc === '&#39;' && R.ltEsc === '&lt;', [R.ap, R.apEsc, R.ltEsc]);
  ok('кавычка в адресе логотипа не выходит из атрибута', !/onload=/.test(R.url.replace(/<img src="[^"]*"/, '')) && (R.url.match(/"/g) || []).length % 2 === 0, R.url);

  console.log('[B] карточка проекта');
  const S = await page.evaluate(async () => {
    window.__x = 0;
    window.__me = { id: 'u1', role: 'agency_owner', agency_id: 'AG' }; window.tMe = () => window.__me;
    PROJECTS.length = 0;
    PROJECTS.push({ id: 'p1', name: 'Взлом', logo: '<img id="xl" src=x onerror="window.__x=1">', logoUrl: '', cat: '—', svc: 'SMM', pct: 0, stages: '0 / 6', status: 'active', health: 'В норме', dyn: '—' });
    let err = null; try { openProject(0); } catch (e) { err = String(e).slice(0, 120); }
    await new Promise(z => setTimeout(z, 300));
    const el = document.getElementById('pd-logo');
    const out = { inj: document.querySelectorAll('#xl').length, x: window.__x, logo: el ? el.textContent : null, err };
    try { if (typeof pdClose === 'function') pdClose(); } catch (_) {}
    return out;
  });
  ok('логотип-разметка в карточке проекта показан текстом: элемента нет, код не выполнился',
    S.inj === 0 && S.x === 0 && S.logo === '<img id="xl" src=x onerror="window.__x=1">', S);
  console.log('[C] окно настроек проекта и KPI');
  const T = await page.evaluate(() => {
    window.__x = 0; const host = document.createElement('div'); document.body.appendChild(host);
    host.innerHTML = avatarField('pz', '', '<img id="xa" src=x onerror="window.__x=2">');
    const av = { inj: host.querySelectorAll('#xa').length, txt: (host.querySelector('#pz-pv') || {}).textContent };
    host.innerHTML = avatarField('py', '', "');window.__x=3;//");
    const inp = host.querySelector('#py-file'), oc = inp ? inp.getAttribute('onchange') : '';
    let parsed = true; try { new Function(oc); } catch (e) { parsed = false; }
    const ap = { oc, parsed, x: window.__x };
    host.innerHTML = window._kpiRowAvHTML({ avatarUrl: 'https://x.uz/a.png" onerror="window.__x=4', initials: 'AB', color: '#fff' });
    const img = host.querySelector('img');
    const kpi = { onerr: img ? img.getAttribute('onerror') : null, src: img ? img.getAttribute('src') : null };
    host.innerHTML = window._kpiRowAvHTML({ avatarUrl: '', initials: '<b id="xk">', color: 'red" onmouseover="window.__x=5' });
    const fb = host.firstElementChild;
    const kpi2 = { inj: host.querySelectorAll('#xk').length, di: fb && fb.getAttribute('data-i'), om: fb && fb.getAttribute('onmouseover') };
    host.remove();
    return { av, ap, kpi, kpi2 };
  });
  ok('окно настроек проекта: логотип-разметка — текстом, элемента нет', T.av.inj === 0 && T.av.txt === '<img id="xa" src=x onerror="window.__x=2">', T.av);
  ok('окно настроек проекта: апостроф в букве остаётся внутри JS-строки загрузки фото', T.ap.parsed && /'\\'\);window\.__x=3;\/\/'\)$/.test(T.ap.oc) && T.ap.x === 0, T.ap);
  ok('KPI: адрес фото с кавычкой не приносит свой onerror — такое фото не рисуется вовсе, видна буква', T.kpi.src === null && T.kpi.onerr === null, T.kpi);
  ok('KPI: буквы-разметка — текстом, цвет из базы не выходит из style', T.kpi2.inj === 0 && T.kpi2.di === '<b id="xk">' && !T.kpi2.om, T.kpi2);
  ok('без ошибок на странице', errs.length === 0, errs);
  await b.close();
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
