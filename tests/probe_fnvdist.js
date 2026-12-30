/* probe_fnvdist — новый вид «Финансов», этап 4б: вкладка «Распределение» и плитки конвертов на дашборде
   (docs/design/finance-redesign.md, 3.1 п.6 и 3.5).

   Стенд — общий с описью действий (_finactions_lib.js), дата прогона 13.12.2026, агентство «DETROYD SYSTEM GROUP».
   Конверты: NUR — копится на счёте «Баланс NUR», 10%; «Налоги» — копится на обороте, 5%.
   Совладельцы: Мираншах Нур-Ислам и Нур-Ислам Мираншах, по 50%. Резервный счёт есть, конверта на него нет.
   Посчитано на бумаге:
   ДЕКАБРЬ (идёт, не распределён; вариант «full»)
     [Ш] «Чистая прибыль декабря»; плитки Приход 16 000 000 «за декабрь» − Расход 2 250 000 «все статьи месяца»
         = Чистая прибыль 13 750 000 «делится на конверты и совладельцев»; аванс 1 000 000 без месяцев не делим —
         к распределению 12 750 000; месяц идёт — кнопка «Распределить досрочно» и предупреждение.
     [П] в конверты 10% + 5% = 1 275 000 + 637 500 = 1 912 500 (15%); остальное 10 837 500 — совладельцам по 50%:
         5 418 750 и 5 418 750 (по 42,5%). Легенда «В конверты · 1 912 500 · 15% | Мираншах · 5 418 750 |
         Нур-Ислам · 5 418 750», справа «к разделу совладельцам 10 837 500».
     [К] плитки: NUR (10%, «копится · счёт «Баланс NUR»», накоплено 0, «при распределении +1 275 000»,
         «Потратить» и «Изменить»), Налоги (5%, накоплено 0, «+637 500»), Резерв («Цель»), «Добавить конверт»;
         «всего в конвертах 0». «Потратить» у NUR открывает расход со счёта «Баланс NUR», у Налогов — со статьёй «Налоги».
     [С] две карты счёта, № 001 и № 002, «Мираншах Нур-Ислам» и «Нур-Ислам Мираншах», роль «Партнёр», доля 50%. Лицевой счёт — за всё время по сегодня: прибыль ноября и
         декабря без аванса 12 750 000 + 12 750 000 = 25 500 000, конвертов ещё не распределяли → «прибыль к разделу
         25 500 000»; каждому 12 750 000; вклады собственника 5 000 000 + 5 000 000 записаны без владельца — Внёс 0,
         «Не разнесено по владельцам: вкладов 10 000 000»; Взял 0; «Может взять» 12 750 000.
         «Взять» / «Внести» / «Изменить»; плитка «Новый совладелец».
         Вид — «карта счёта»: шапка «Лицевой счёт № 001», справа «голограмма доли» «50% доля»; имя как записано —
         «Мираншах Нур-Ислам», под ним «Партнёр · с 1 ноя» (дата начала учёта); подписи, машиночитаемой строки нет.
         Фото — квадрат с мягкими углами: у привязанного к сотруднику (Нур-Ислам → сотрудник m7) — его фото из команды,
         у непривязанного — буква «М». Привязан и есть своё фото — побеждает фото сотрудника;
         привязан сотрудник без фото — своё фото.
     [Вк] конверт-выплата «Мираншах доля» 10% (1 275 000): в конверты по-прежнему 1 912 500, совладельцам по
          5 418 750 — у Мираншаха «(выплачено конвертом 1 275 000)», справа 10 837 500; ниже «Распределяется 3 187 500 (25%)».
     [%] доли 60 + 60 (в сумме 120%) — сжимаются до 100%: по 5 418 750, полоса не длиннее 100%.
     [У] расход ещё 20 000 000: прибыль 13,75 − 20 = −6 250 000 — плитка «Убыток», красная.
     [$с] курс 30.11 — 12 000, 12.12 — 12 850: доля в карте по сегодняшнему курсу 12 750 000 / 12 850 = $992 —
          и в декабре, и при листании на ноябрь.
     [Рз] конверт «Резерв» 10% на резервном счёте — одна плитка «Резерв» с 10% и «Цель», без отдельной плитки резерва.
          Без такого конверта у плитки резерва — «Задать долю».
     [Тл] телефон: в карте счёта суммы не обрезаны, голограмма доли не лежит на имени.
     [Кр] «Как работают конверты» — четыре пункта с квадратными метками.
   НОЯБРЬ (распределён 1 ноября в 20:00 UTC = 2 ноября по Ташкенту; вариант «closed»)
     [Р] «✓ Распределено 2 ноя» и «Отменить распределение»; в конверт NUR записано 1 275 000 (10% от 12 750 000),
         совладельцам остаётся 11 475 000 — по 5 737 500; NUR накоплено 1 275 000, «за ноябрь +1 275 000»;
         у Налогов в записи распределения строки нет — «—».
   ДАШБОРД
     [Д] плитка NUR после ноябрьского распределения: осталось 1 275 000, отложено 1 275 000, потрачено 0,
         полоса 100%, «Потратить из конверта →»; у Налогов — отложено 0.
   ПРАВА И ВАЛЮТА
     [Чт] только просмотр: нет «Распределить», «Изменить», «Потратить», «Добавить конверт»; карт счёта нет.
     [$] курс 12 500: слова «сум» нет; NUR «при распределении +$102» (1 275 000 / 12 500 = 102).
   ОБЩЕЕ: числа — Onest; кругов нет; на 1280 ничего не обрезано. */
const { chromium } = require('playwright');
const { seed } = require('./_finactions_lib');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const flat = s => String(s || '').replace(/\s/g, '');

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1600, height: 1000 } });
  await page.clock.install({ time: new Date('2026-12-13T12:00:00+05:00') });
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8897/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1400);
  const show = async (variant, off, tab) => { await seed(page, variant);
    await page.evaluate(({ off, tab }) => { window.__me.agencyName = 'DETROYD SYSTEM GROUP'; finClose(); window._FINOFF = off; window._FN2TAB = tab; renderFinance(); }, { off, tab });
    await page.waitForTimeout(80); };
  const read = () => page.evaluate(() => {
    const r = document.querySelector('#content-ag #fn2-panel'); if (!r) return null;
    const t = el => el ? el.textContent.replace(/\s+/g, ' ').trim() : '';
    const h = r.querySelector('.fnv-dhead');
    const flat = s => String(s || '').replace(/\s/g, '');
    return {
      order: Array.from((r.querySelector('.fnv-dist') || r).children).map(e => (Array.from(e.classList).filter(c => /^fnv-/.test(c) && c !== 'fnv-card')[0] || e.className)),
      head: h ? { ttl: t(h.querySelector('.fnv-ttl')), tiles: Array.from(h.querySelectorAll('.fnv-kc')).map(e => [t(e.querySelector('.fn2-lb')), t(e.querySelector('.fn2-big')), t(e.querySelector('.fnv-ks'))]),
        btns: Array.from(h.querySelectorAll('.fnv-ch button')).map(x => [t(x), x.getAttribute('onclick') || '']), done: t(h.querySelector('.fnv-ch .fnv-tag')),
        legend: Array.from(h.querySelectorAll('.fnv-lg2 > span')).map(t), rest: t(h.querySelector('.fnv-dsplit-r')),
        segs: Array.from(h.querySelectorAll('.fnv-bt i')).map(i => Math.round(parseFloat(i.style.width) * 10) / 10), txt: t(h) } : null,
      envs: Array.from(r.querySelectorAll('.fnv-denv')).map(e => ({ n: t(e.querySelector('.fnv-env-t')), sub: t(e.querySelector('.fnv-eh .fnv-s')), pct: t(e.querySelector('.fnv-eh .fnv-tag')),
        acc: t(e.querySelector('.fnv-ea')), m: t(e.querySelector('.fnv-em')), btns: Array.from(e.querySelectorAll('button')).map(x => [t(x), x.getAttribute('onclick') || '']) })),
      envTot: t(r.querySelector('.fnv-denvs .fnv-ch .fnv-tot')), addEnv: !!r.querySelector('.fnv-denvs [onclick="fn2EnvEdit(\'\')"]'),
      pass: Array.from(r.querySelectorAll('.fnv-pass')).map(p => ({ top: t(p.querySelector('.fnv-pass-k')), holo: t(p.querySelector('.fnv-pass-holo')), nm: t(p.querySelector('.fnv-pass-nm')), sub: t(p.querySelector('.fnv-pass-sub')),
        f: Array.from(p.querySelectorAll('.fnv-pass-f')).map(t), st: Array.from(p.querySelectorAll('.fnv-pass-st b')).map(e => flat(e.textContent)),
        can: flat(t(p.querySelector('.fnv-pass-can b'))), btns: Array.from(p.querySelectorAll('button')).map(x => [t(x), x.getAttribute('onclick') || '']),
        txt: p.textContent })),
      newOwner: !!r.querySelector('.fnv-owners [onclick="finOwnerEdit(\'\')"]'),
      how: Array.from(r.querySelectorAll('.fnv-dhow .fnv-hi')).length, howSq: Array.from(r.querySelectorAll('.fnv-dhow .fnv-hi .fnv-sq')).length
    };
  });

  /* ═══ декабрь ═══ */
  await show('full', 0, 'dist');
  const D = await read();
  ok('распределение: шапка, конверты, совладельцы, «Как работают конверты»', D && D.order.join('|') === 'fnv-dhead|fnv-denvs|fnv-owners|fnv-dhow', D && D.order);
  const H = (D && D.head) || { tiles: [], btns: [], legend: [], segs: [] };
  ok('[Ш] «Чистая прибыль декабря»; Приход 16 000 000 − Расход 2 250 000 = Чистая прибыль 13 750 000',
    H.ttl === 'Чистая прибыль декабря' && H.tiles.map(x => x[0] + ':' + flat(x[1])).join('|') === 'Приход:16000000|Расход:2250000|Чистая прибыль:13750000', H);
  ok('[Ш] подписи: «за декабрь», «все статьи месяца», «делится на конверты и совладельцев»',
    H.tiles.map(x => x[2]).join('|') === 'за декабрь|все статьи месяца|делится на конверты и совладельцев', H.tiles.map(x => x[2]));
  ok('[Ш] аванс без месяцев не делим — к распределению 12 750 000; месяц идёт — «Распределить досрочно» и предупреждение',
    // ждут два аванса без месяцев по 1 000 000: ноябрьский и декабрьский
    /Аванс, который пришёл в этом месяце ?−1 000 000 ?К распределению ?12 750 000/.test(H.txt) && /Аванс 2 000 000 пока не делится. Укажите месяцы/.test(H.txt) && H.btns.some(x => x[0] === 'Распределить досрочно' && x[1] === 'fn2DistOpen()') && /ещё идёт/.test(H.txt), H.btns);
  ok('[П] полоса 15 · 42,5 · 42,5', H.segs.join('|') === '15|42.5|42.5', H.segs);
  ok('[П] легенда: «В конверты · 1 912 500 · 15% | Мираншах · 5 418 750 | Нур-Ислам · 5 418 750»',
    H.legend.join('|') === 'В конверты · 1 912 500 · 15%|Мираншах · 5 418 750|Нур-Ислам · 5 418 750', H.legend);
  ok('[П] справа: «к разделу совладельцам 10 837 500»', H.rest === 'к разделу совладельцам 10 837 500', H.rest);

  const E = (D && D.envs) || [];
  const eN = E.filter(x => x.n === 'NUR')[0] || { btns: [] }, eT = E.filter(x => x.n === 'Налоги')[0] || { btns: [] }, eR = E.filter(x => x.n === 'Резерв')[0] || { btns: [] };
  ok('[К] плитки: NUR, Налоги, Резерв; «Добавить конверт»; «всего в конвертах 0»', E.map(x => x.n).join('|') === 'NUR|Налоги|Резерв' && D.addEnv && flat(D.envTot) === 'всеговконвертах0', { n: E.map(x => x.n), add: D.addEnv, tot: D.envTot });
  ok('[К] NUR: 10%, «копится · счёт «Баланс NUR»», накоплено 0, «при распределении +1 275 000»',
    eN.pct === '10%' && eN.sub === 'копится · счёт «Баланс NUR»' && flat(eN.acc) === '0' && eN.m === 'при распределении +1 275 000', eN);
  ok('[К] NUR: «Потратить» и «Изменить»', eN.btns.map(x => x[0]).join('|') === 'Потратить|Изменить' && eN.btns[0][1] === "fnvEnvSpend('eN')" && eN.btns[1][1] === "fn2EnvEdit('eN')", eN.btns);
  ok('[К] Налоги: 5%, накоплено 0, «+637 500»', eT.pct === '5%' && flat(eT.acc) === '0' && /\+637 500$/.test(eT.m), eT);
  ok('[К] Резерв: «Задать долю» и «Цель»', eR.btns.some(x => x[1] === 'fnvResEnv()' && x[0] === 'Задать долю') && eR.btns.some(x => x[1] === 'finResCfg()'), eR.btns);
  const SP = await page.evaluate(async () => { const v = id => (document.getElementById(id) || {}).value; const out = {};
    fnvEnvSpend('eN'); await new Promise(z => setTimeout(z, 200)); out.n = { k: FIN_OP && FIN_OP.kind, ac: v('fnx-o-ac') }; finClose();
    fnvEnvSpend('eT'); await new Promise(z => setTimeout(z, 200)); out.t = { k: FIN_OP && FIN_OP.kind, ct: v('fnx-o-ct') }; finClose(); return out; });
  ok('[К] «Потратить»: NUR — расход со счёта «Баланс NUR», Налоги — расход со статьёй «Налоги»',
    SP.n.k === 'expense' && SP.n.ac === 'nur' && SP.t.k === 'expense' && SP.t.ct === 'Налоги', SP);

  const PS = (D && D.pass) || [];

  ok('[С] две карты счёта: «Лицевой счёт № 001» и «№ 002», справа голограмма «50% доля»',
    PS.length === 2 && PS[0].top === 'Лицевой счёт № 001' && PS[1].top === 'Лицевой счёт № 002' && PS.every(p => p.holo === '50% доля'), PS.map(p => [p.top, p.holo]));
  ok('[С] имя как записано и «Партнёр · с 1 ноя»: «Мираншах Нур-Ислам», «Нур-Ислам Мираншах»',
    PS.map(p => p.nm + '/' + p.sub).join('|') === 'Мираншах Нур-Ислам/Партнёр · с 1 ноя|Нур-Ислам Мираншах/Партнёр · с 1 ноя', PS.map(p => p.nm + '/' + p.sub));
  ok('[С] три суммы подписаны: Внёс · Доля прибыли · Взял', PS.length === 2 && PS[0].f.join('|') === 'Внёс 0|Доля прибыли 12 750 000|Взял 0', PS[0] && PS[0].f);
  ok('[С] Внёс 0 · Доля прибыли 12 750 000 · Взял 0, «Может взять» 12 750 000 — у обоих',
    PS.length === 2 && PS.every(p => p.st.join('|') === '0|12750000|0' && p.can === '12750000'), PS.map(p => [p.st, p.can]));
  const OH = await page.evaluate(() => ((document.querySelector('#fn2-panel .fnv-owners') || {}).textContent || '').replace(/\s+/g, ' '));
  ok('[С] «прибыль к разделу 25 500 000», «Не разнесено по владельцам: вкладов 10 000 000»',
    /прибыль к разделу 25 500 000/.test(OH) && /Не разнесено по владельцам: вкладов 10 000 000/.test(OH), OH.slice(0, 300));
  ok('[С] «Взять» / «Внести» / «Изменить» — прежние действия лицевого счёта',
    PS.length === 2 && PS[0].btns.map(x => x[0] + '=' + x[1]).join('|') === "Взять=finOwnerOp('o1','owner_out')|Внести=finOwnerOp('o1','owner_in')|Изменить=finOwnerEdit('o1')", PS[0] && PS[0].btns);
  ok('[С] ни подписи, ни машиночитаемой строки («P<», «<<»)', PS.length === 2 && PS.every(p => !/<<|P</.test(p.txt)), PS.map(p => p.txt.slice(-80)));
  const AV = await page.evaluate(() => { const px = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=', own = 'data:image/gif;base64,R0lGODlhAQABAAAAACwA';
    const keep = TEAM.slice(), src = n => { const i = document.querySelectorAll('#fn2-panel .fnv-pass .fnv-pass-av')[n].querySelector('img'); return i ? i.getAttribute('src') : null; };
    TEAM.length = 0; TEAM.push({ _id: 'm7', name: 'Нур-Ислам', avatar: px }, { _id: 'm8', name: 'Без фото', avatar: '' });
    window.FINO[1].member_id = 'm7'; window.FINO[1].avatar_url = own; renderFinance();
    const ps = Array.from(document.querySelectorAll('#fn2-panel .fnv-pass .fnv-pass-av')), cs = getComputedStyle(ps[0]), img = ps[1] && ps[1].querySelector('img');
    const out = { a: ps[0] && ps[0].textContent.trim(), aImg: !!(ps[0] && ps[0].querySelector('img')), b: img ? img.getAttribute('src') : null, ok: img ? img.getAttribute('src') === px : false,
      w: Math.round(ps[0].getBoundingClientRect().width), h: Math.round(ps[0].getBoundingClientRect().height), r: cs.borderTopLeftRadius };
    window.FINO[1].member_id = 'm8'; renderFinance(); out.noPhoto = src(1) === own;
    delete window.FINO[1].member_id; delete window.FINO[1].avatar_url; TEAM.splice(0, TEAM.length, ...keep); renderFinance(); return out; });
  ok('[С] фото: у Нур-Ислама (привязан к сотруднику, есть и своё) — фото сотрудника из команды, у Мираншаха — буква «М»',
    AV.ok && AV.a === 'М' && !AV.aImg, AV);
  ok('[С] привязан сотрудник без фото — показано своё фото совладельца', AV.noPhoto === true, AV);
  ok('[С] фото — квадрат 40×40 с мягкими углами (не круг)', AV.w === 40 && AV.h === 40 && parseFloat(AV.r) > 0 && parseFloat(AV.r) < 20, AV);
  ok('[С] плитка «Новый совладелец»', D && D.newOwner, D && D.newOwner);

  const VK = await page.evaluate(() => { const fe = window.FINE;
    window.FINE = fe.concat([{ id: 'eA', name: 'Мираншах доля', kind: 'owner', pct: 10, fixed: null, owner_id: 'o1', sort: 2, created_at: fe[0].created_at }]); renderFinance();
    const h = document.querySelector('#fn2-panel .fnv-dhead'), t = e => e ? e.textContent.replace(/\s+/g, ' ').trim() : '';
    const out = { lg: Array.from(h.querySelectorAll('.fnv-lg2 > span')).map(t), r: t(h.querySelector('.fnv-dsplit-r')), note: Array.from(h.querySelectorAll('.fnv-note')).map(t).join(' | ') };
    window.FINE = fe; renderFinance(); return out; });
  ok('[Вк] конверт-выплата — внутри доли совладельца: по 5 418 750, «(выплачено конвертом 1 275 000)», к разделу 10 837 500',
    VK.lg.join('|') === 'В конверты · 1 912 500 · 15%|Мираншах · 5 418 750 (выплачено конвертом 1 275 000)|Нур-Ислам · 5 418 750' && VK.r === 'к разделу совладельцам 10 837 500'
      && /Распределяется 3 187 500 \(25%\)/.test(VK.note), VK);
  const PC = await page.evaluate(() => { const fo = window.FINO; window.FINO = fo.map(o => Object.assign({}, o, { share_pct: 60 })); renderFinance();
    const h = document.querySelector('#fn2-panel .fnv-dhead');
    const out = { lg: Array.from(h.querySelectorAll('.fnv-lg2 > span')).map(e => e.textContent.replace(/\s+/g, ' ').trim()), w: Array.from(h.querySelectorAll('.fnv-bt i')).reduce((s, i) => s + parseFloat(i.style.width), 0) };
    window.FINO = fo; renderFinance(); return out; });
  ok('[%] доли 60 + 60 сжимаются до 100%: по 5 418 750, полоса не длиннее 100%',
    PC.lg.join('|') === 'В конверты · 1 912 500 · 15%|Мираншах · 5 418 750|Нур-Ислам · 5 418 750' && PC.w <= 100.01, PC);
  const LS = await page.evaluate(() => { const o0 = FINX.ops;
    FINX.ops = o0.concat([{ id: 'L1', op_date: '2026-12-02', kind: 'expense', amount: 20000000, account_id: 'card', category: 'Аренда', created_at: '2026-12-02T06:00:00Z' }]); renderFinance();
    const k = document.querySelector('#fn2-panel .fnv-dhead .fnv-kc.res'), out = { l: (k.querySelector('.fn2-lb') || {}).textContent, v: (k.querySelector('.fn2-big') || {}).textContent.replace(/\s/g, ''),
      neg: k.querySelector('.fn2-big').classList.contains('neg') };
    FINX.ops = o0; renderFinance(); return out; });
  ok('[У] убыток: плитка «Убыток» −6 250 000, красная', LS.l === 'Убыток' && LS.v === '−6250000' && LS.neg, LS);
  const FX = await page.evaluate(() => { window.FINFX = [{ day: '2026-11-30', rate: 12000 }, { day: '2026-12-12', rate: 12850 }]; fn2Cur('usd');
    const due = () => Array.from(document.querySelectorAll('#fn2-panel .fnv-pass .fnv-pass-st b')).map(b => b.textContent.replace(/\s/g, ''))[1];
    const dec = due(); window._FINOFF = -1; renderFinance(); const nov = due(); window._FINOFF = 0; fn2Cur('uzs'); window.FINFX = []; renderFinance(); return { dec, nov }; });
  ok('[$с] доля в карте по сегодняшнему курсу: $992 и в декабре, и в ноябре', FX.dec === '$992' && FX.nov === '$992', FX);
  const RZ = await page.evaluate(() => { const fe = window.FINE;
    window.FINE = fe.concat([{ id: 'eR', name: 'Резерв', kind: 'account', pct: 10, fixed: null, account_id: 'res', sort: 3, created_at: fe[0].created_at }]); renderFinance();
    const tiles = Array.from(document.querySelectorAll('#fn2-panel .fnv-denv')), rz = tiles.filter(x => /Резерв/.test((x.querySelector('.fnv-env-t') || {}).textContent));
    const out = { n: rz.length, pct: rz[0] ? (rz[0].querySelector('.fnv-eh .fnv-tag') || {}).textContent : '', cfg: rz[0] ? !!rz[0].querySelector('[onclick="finResCfg()"]') : false,
      txt: rz[0] ? rz[0].textContent.replace(/\s+/g, ' ') : '' };
    window.FINE = fe; renderFinance(); return out; });
  ok('[Рз] конверт «Резерв» на резервном счёте — одна плитка: 10%, «Цель», «Копится на резервном счёте», без «доля не задана»',
    RZ.n === 1 && RZ.pct === '10%' && RZ.cfg && /Копится на резервном счёте «Резервный счёт»/.test(RZ.txt) && !/не задана/.test(RZ.txt), RZ);
  ok('[Кр] «Как работают конверты» — четыре пункта с квадратными метками', D && D.how === 4 && D.howSq === 4, D && [D.how, D.howSq]);

  const G = await page.evaluate(() => { const r = document.querySelector('#fn2-panel');
    return { circ: Array.from(r.querySelectorAll('*')).filter(e => { const s = getComputedStyle(e), q = e.getBoundingClientRect(), w = q.width;
      return w >= 4 && w < 40 && Math.abs(w - q.height) <= 2 && parseFloat(s.borderTopLeftRadius) >= w / 2 - 0.5 && s.backgroundColor !== 'rgba(0, 0, 0, 0)'; }).map(e => e.tagName + '.' + e.className).slice(0, 4),
      font: (() => { const e = r.querySelector('.fnv-dhead .fn2-big'); return e ? getComputedStyle(e).fontFamily : ''; })() }; });
  ok('кругов нет; числа — Onest', G.circ.length === 0 && /Onest/.test(G.font), G);

  const U = await page.evaluate(() => { window.FINFX = [{ day: '2026-11-30', rate: 12500 }, { day: '2026-12-13', rate: 12500 }]; fn2Cur('usd');
    const r = document.querySelector('#fn2-panel'), t = r.textContent.replace(/\s+/g, ' ');
    const m = Array.from(r.querySelectorAll('.fnv-denv')).map(e => (e.querySelector('.fnv-em') || {}).textContent || '')[0] || '';
    fn2Cur('uzs'); window.FINFX = []; renderFinance(); return { sum: /(^|[^а-яё])сум([^а-яё]|$)/i.test(t), m: m.replace(/\s+/g, ' ').trim() }; });
  ok('[$] в долларах: слова «сум» нет, NUR «при распределении +$102»', !U.sum && U.m === 'при распределении +$102', U);

  const RO = await page.evaluate(() => { const me = window.__me;
    window.__me = { id: 'u4', role: 'member', agency_id: 'AG', agencyModules: { finance: true }, permissions: { finance: { view: true } } }; renderFinance();
    const r = document.querySelector('#fn2-panel'), bs = Array.from(r.querySelectorAll('button')).map(x => x.textContent.trim());
    const out = { bad: bs.filter(x => /Распределить|Изменить|Потратить|Добавить|Взять|Внести|Отменить/.test(x)), pass: r.querySelectorAll('.fnv-pass').length };
    window.__me = me; renderFinance(); return out; });
  ok('[Чт] только просмотр: ни одной кнопки записи, карт счёта нет', RO.bad.length === 0 && RO.pass === 0, RO);
  /* как отдаёт база тому, кому совладельцы не видны: конвертов-выплат нет, есть только общая доля (FINEH) */
  const HID = await page.evaluate(() => { const me = window.__me, fe = window.FINE, fo = window.FINO;
    window.FINE = fe.filter(e => e.kind !== 'owner'); window.FINEH = { n: 2, pct: 20, fixed: 0, sort: -1 }; window.FINO = [];
    window.__me = { id: 'u5', role: 'member', agency_id: 'AG', agencyModules: { finance: true }, permissions: { finance: { view: true, edit: true } } }; renderFinance();
    const r = document.querySelector('#fn2-panel'), t = r.textContent;
    const tiles = Array.from(r.querySelectorAll('.fnv-denv[data-e]')).filter(x => /Совладельцам/.test(x.textContent));
    const out = { names: /Мираншах|Нур-Ислам/.test(t), pass: r.querySelectorAll('.fnv-pass').length, tiles: tiles.length,
      tag: tiles[0] ? (tiles[0].querySelector('.fnv-eh .fnv-tag') || {}).textContent : '', btns: tiles[0] ? tiles[0].querySelectorAll('button').length : -1 };
    window.__me = me; window.FINE = fe; window.FINEH = null; window.FINO = fo; renderFinance(); return out; });
  ok('[Чт] совладельцы не видны: ни одного имени, карт счёта нет, одна безымянная плитка «Совладельцам» с «—» и без кнопок',
    !HID.names && HID.pass === 0 && HID.tiles === 1 && HID.tag === '—' && HID.btns === 0, HID);

  await page.setViewportSize({ width: 390, height: 844 });
  const PH = await page.evaluate(() => { const host = document.createElement('div'); host.style.cssText = 'position:fixed;left:16px;top:0;width:358px;z-index:99999';
    document.body.appendChild(host); host.innerHTML = fn2Render();
    const cut = Array.from(host.querySelectorAll('.fnv-pass-st b, .fnv-pass-can b, .fnv-pass-f b, .fnv-pass-nm')).filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent.trim());
    const over = Array.from(host.querySelectorAll('.fnv-pass')).some(p => { const a = p.querySelector('.fnv-pass-holo').getBoundingClientRect(), b = p.querySelector('.fnv-pass-nm').getBoundingClientRect();
      return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top; });
    const wide = host.scrollWidth; host.remove(); return { cut, over, wide }; });
  ok('[Тл] телефон: суммы и имя в карте счёта не обрезаны, голограмма доли не на имени, страница не шире экрана', PH.cut.length === 0 && !PH.over && PH.wide <= 358, PH);
  await page.setViewportSize({ width: 1280, height: 900 });
  const CL = await page.evaluate(async () => { renderFinance(); await new Promise(z => setTimeout(z, 40));
    return Array.from(document.querySelectorAll('#fn2-panel .fnv-dhead .fn2-big, #fn2-panel .fnv-ea, #fn2-panel .fnv-env-t, #fn2-panel .fnv-pass-nm, #fn2-panel .fnv-pass-can b, #fn2-panel .fnv-pass-st b'))
      .filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent.trim()).slice(0, 4); });
  ok('на 1280 ничего не обрезано', CL.length === 0, CL);
  await page.setViewportSize({ width: 1600, height: 1000 });

  /* ═══ ноябрь, распределён ═══ */
  await show('closed', -1, 'dist');
  const N = await read();
  const NH = (N && N.head) || { btns: [], legend: [] };
  ok('[Р] «✓ Распределено 2 ноя» и «Отменить распределение»', NH.done === 'Распределено 2 ноя' && NH.btns.some(x => x[0] === 'Отменить распределение' && x[1] === 'finDistUndo()'), NH);
  ok('[Р] легенда: «В конверты · 1 275 000 · 10% | Мираншах · 5 737 500 | Нур-Ислам · 5 737 500», справа 11 475 000',
    NH.legend.join('|') === 'В конверты · 1 275 000 · 10%|Мираншах · 5 737 500|Нур-Ислам · 5 737 500' && NH.rest === 'к разделу совладельцам 11 475 000', [NH.legend, NH.rest]);
  const nN = ((N && N.envs) || []).filter(x => x.n === 'NUR')[0] || {}, nT = ((N && N.envs) || []).filter(x => x.n === 'Налоги')[0] || {};
  ok('[Р] «всего в конвертах 1 275 000» — столько, сколько накоплено в NUR', N && /всего в конвертах 1 275 000/.test(N.envTot), N && N.envTot);
  ok('[Р] NUR: накоплено 1 275 000, «за ноябрь +1 275 000»; Налоги: «—»', flat(nN.acc) === '1275000' && nN.m === 'за ноябрь +1 275 000' && nT.m === 'за ноябрь —', [nN, nT]);

  /* ═══ дашборд ═══ */
  await show('closed', 0, 'dash');
  const DB = await page.evaluate(() => Array.from(document.querySelectorAll('#fn2-panel .fnv-envs .fnv-env')).map(e => ({ n: (e.querySelector('.fnv-env-t') || {}).textContent,
    left: ((e.querySelector('.fnv-evv') || {}).textContent || '').replace(/\s/g, ''), put: ((e.querySelector('.fnv-ep b') || {}).textContent || '').replace(/\s/g, ''),
    spent: ((e.querySelector('.fnv-es b') || {}).textContent || '').replace(/\s/g, ''), bar: Math.round(parseFloat(((e.querySelector('.fnv-bt i') || { style: {} }).style.width) || '0')),
    act: Array.from(e.querySelectorAll('button')).map(x => [x.textContent.trim(), x.getAttribute('onclick') || '']) })));
  const dN = DB.filter(x => x.n === 'NUR')[0] || { act: [] }, dT = DB.filter(x => x.n === 'Налоги')[0] || {};
  ok('[Д] NUR: осталось 1 275 000, отложено 1 275 000, потрачено 0, полоса 100%', dN.left === '1275000' && dN.put === '1275000' && dN.spent === '0' && dN.bar === 100, dN);
  ok('[Д] NUR: «Потратить из конверта →»', dN.act.some(x => x[0] === 'Потратить из конверта →' && x[1] === "fnvEnvSpend('eN')"), dN.act);
  ok('[Д] Налоги: отложено 0', dT.put === '0', dT);

  ok('без ошибок на странице', errs.length === 0, errs);
  await b.close();
  console.log('\n' + pass + ' ok · ' + fail + ' fail');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
