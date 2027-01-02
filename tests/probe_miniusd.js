/* probe_miniusd — мини-приложение Telegram: срок — месяц, выбор страны и цены в долларах (supabase/functions/mini/mini-pay.mjs).

   Страница мини-приложения живёт в хранилище; ниже — её кусок, переписанный с боевой страницы
   слово в слово (тарифы, форма, экран оплаты, call, история платежей в renderAgency); у renewFor и renderAgency
   оставлено только то, что касается денег (выбор тарифа продления, строки истории). Функция mini дописывает скрипт перед </body> (inject.mjs).

   На бумаге: CORE — 249 000 сум или $20; PRO — 299 000 сум, цены в долларах нет. Курс: $1 = 500 ₸.
   $20 × 500 = 10 000 ₸. Счёт $20.37: хвост — 37 центов, «≈ 10 185 ₸» считает сервер.
   Доллары выключены — список тарифов байт в байт тот же, что без скрипта. */
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');
let pass = 0, fail = 0;
// страница пишет числа через toLocaleString('ru-RU') — разделитель тысяч неразрывный пробел
const sp = s => String(s).replace(/&nbsp;|[\u00a0\u202f]/g, ' ');
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };

const PAGE = `<!doctype html><html><head><meta charset="utf-8"></head><body>
<section id="s-tariff"><div class="sub">Выберите тариф</div><div id="tariffList"></div></section>
<section id="s-form"><div id="formSub"></div><input id="ownName"></section>
<section id="s-pay"><div class="sub" id="paySub">Переведите точную сумму и пришлите чек.</div>
<div class="card amt"><div class="lbl">К оплате</div><div class="big" id="amtBig">0</div><div class="cur">сум · <span id="tariffLbl"></span></div><div class="warn">⚠️ Сумма уникальна — по ней система опознаёт ваш платёж. Не округляйте.</div></div>
<div id="amtPlain"></div><button id="copyAmt"></button><div id="cardNo"></div><button id="copyCard"></button><div id="cardHolder"></div>
<div class="mini">Оплатите через Payme, Uzum или банк, сфотографируйте чек — остальное сделаем мы.</div></section>
<section id="s-agency"><div id="agencyBody"></div></section>
<script>
const tg = null;
const ICONS=['◆'];
const $=s=>document.querySelector(s);
const ST = { tariffs:[], pay:{}, user:null, agencies:[], sel:null, order:null, receipt:null, slugTouched:false, sending:false };
const SENT=[];
function esc(s){ return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function money(n){ return Math.round(+n).toLocaleString('ru-RU').replace(/,/g,' '); }
function fmtDMY(d){ return String(d||'').split('-').reverse().join('.'); }
function payStatus(s){ const m={provisioned:['ok','оплачено'],receipt:['warn','на проверке'],pending:['mut','ожидает'],rejected:['bad','отклонён']}; const x=m[s]||['mut',s||'—']; return \`<span class="pill \${x[0]}">\${esc(x[1])}</span>\`; }
function renewFor(id){ ST.renew=id; ST.sel=null; renderTariffs(); }
function renderAgency(d){ const a=d.agency; const body=$('#agencyBody'); let h='';
  const pms=d.payments||[];
  if(pms.length){ h+='<div class="sec">История платежей · '+pms.length+'</div><div class="card">'; pms.forEach(pm=>{ h+=\`<div class="kv"><span class="k">\${fmtDMY(pm.date)} · \${pm.kind==='renew'?'Продление':'Оформление'}</span><span class="v">\${pm.amount?money(pm.amount)+' сум ':''}\${payStatus(pm.status)}</span></div>\`; }); h+='</div>'; }
  h+='<div class="foot">DETROYD · '+esc(a.name)+'</div>';
  body.innerHTML=h; }
function selectTariff(key,el){ ST.sel=ST.tariffs.find(t=>t.key===key); }
async function call(action, extra={}){ SENT.push({action, ...extra}); return {}; }
function renderTariffs(){ const box=$('#tariffList'); box.innerHTML='';
  ST.tariffs.forEach((t,i)=>{ const el=document.createElement('div'); el.className='tariff'; const pop=t.popular?'<span class="pop">ХИТ</span>':'';
    el.innerHTML=\`<div class="ic">\${t.icon||ICONS[i%ICONS.length]}</div><div><div class="nm">\${esc(t.name)}\${pop}</div><div class="ds">\${esc(t.desc||'Доступ ко всем модулям')}</div></div><div class="pr"><b>\${money(t.price)}</b><span>сум / \${esc(t.per||'мес')}</span></div>\`;
    el.onclick=()=>selectTariff(t.key,el); box.appendChild(el); }); }
function afterFormShow(){ const sub=$('#formSub'); if(ST.sel) sub.textContent=\`Тариф «\${ST.sel.name}» · \${money(ST.sel.price)} сум/мес\`; }
function renderPay(d){ const amount=money(d.amount); const tail=String(d.tail??''); let big=amount; if(tail){ const idx=amount.lastIndexOf(tail); if(idx>=0) big=amount.slice(0,idx)+'<span class="tail">'+tail+'</span>'+amount.slice(idx+tail.length); }
  $('#amtBig').innerHTML=big; $('#amtPlain').textContent=amount; $('#copyAmt').dataset.copy=String(d.amount); $('#tariffLbl').textContent=ST.sel?.name||d.tariff_name||'';
  $('#cardNo').textContent=d.card||'—'; $('#copyCard').dataset.copy=String(d.card||'').replace(/\\s/g,''); $('#cardHolder').textContent=d.holder?('Получатель · '+d.holder):'Карта получателя';
  $('#paySub').innerHTML=\`Агентство <b>\${esc(d.slug||'')}</b> · оплатите и приложите чек.\`; }
</script>
</body></html>`;

const COUNTRIES = { UZ: { name: 'Узбекистан', flag: '🇺🇿', ccy: 'UZS', local: null }, KZ: { name: 'Казахстан', flag: '🇰🇿', ccy: 'USD', local: 'KZT' },
  KG: { name: 'Кыргызстан', flag: '🇰🇬', ccy: 'USD', local: 'KGS' }, TJ: { name: 'Таджикистан', flag: '🇹🇯', ccy: 'USD', local: 'TJS' },
  XX: { name: 'Другая страна', flag: '🌍', ccy: 'USD', local: null } };
const TARIFFS = [{ key: 'dtr_core', name: 'DTR CORE', price: 249000, quarterly_price: 498000, price_usd: 20, quarterly_price_usd: 40, per: 'мес' }, { key: 'dtr_pro', name: 'DTR PRO', price: 299000, price_usd: null, per: 'мес' }];

(async () => {
  const dir = path.join(__dirname, '..', 'supabase', 'functions', 'mini');
  const { withUsdScript } = await import(pathToFileURL(path.join(dir, 'inject.mjs')).href);
  const { MINI_PAY_JS: JS } = await import(pathToFileURL(path.join(dir, 'mini-pay.mjs')).href);

  console.log('[В] скрипт в страницу');
  const inj = withUsdScript('<html><body><p>x</p></body></html>', 'var a="</script>";');
  ok('скрипт встаёт перед </body>, «</script» внутри него экранирован', inj === '<html><body><p>x</p><script>var a="<\\/script>";</script></body></html>', inj);
  ok('скрипта нет или у страницы нет </body> — страница отдаётся как есть',
    withUsdScript('<html><body>1</body></html>', '') === '<html><body>1</body></html>' && withUsdScript('<p>1</p>', 'x()') === '<p>1</p>');

  const b = await chromium.launch();
  const open = async (withJs, billing, agencies) => {
    const p = await b.newPage();
    const errs = []; p.on('pageerror', e => errs.push(String(e)));
    await p.setContent(withJs ? withUsdScript(PAGE, JS) : PAGE);
    await p.evaluate(([t, bl, ag]) => { ST.tariffs = t; ST.pay = { card: '8600 1234 5678 9012', holder: 'MIRANSHAH', billing: bl }; ST.agencies = ag || []; renderTariffs(); }, [TARIFFS, billing, agencies]);
    return { p, errs };
  };
  const OFF = { usd: false, fx: {}, countries: COUNTRIES };
  const ON = { usd: true, fx: { UZS: 12000, KZT: 500, KGS: 87.5, TJS: 10 }, countries: COUNTRIES };

  console.log('\n[С] сумы — как раньше');
  {
    const plain = await open(false, OFF); const was = await plain.p.$eval('#tariffList', e => e.innerHTML);
    const off = await open(true, OFF); const now = await off.p.$eval('#tariffList', e => e.innerHTML);
    ok('доллары выключены: список тарифов тот же байт в байт, выбора страны нет', was === now && !(await off.p.$('#usdCountry')), [was.length, now.length]);
    const on = await open(true, ON); const nowOn = await on.p.$eval('#tariffList', e => e.innerHTML);
    ok('доллары включены, страна по умолчанию — Узбекистан: тарифы в сумах те же, над ними 5 стран',
      nowOn === was && (await on.p.$$eval('#usdCountry button', x => x.length)) === 5);
    await on.p.evaluate(() => { ST.sel = ST.tariffs[0]; afterFormShow(); call('order', { tariff_key: 'dtr_core' }); });
    ok('заказ из Узбекистана: в форме «249 000 сум/мес», серверу уходит страна UZ',
      sp(await on.p.$eval('#formSub', e => e.textContent)) === 'Тариф «DTR CORE» · 249 000 сум/мес' && (await on.p.evaluate(() => SENT[0].country)) === 'UZ');
    await on.p.evaluate(() => renderPay({ amount: 249437, tail: 437, card: '8600 1234 5678 9012', holder: 'MIRANSHAH', slug: 'detroyd', currency: 'UZS' }));
    const pay = await on.p.evaluate(() => ({ big: $('#amtBig').innerHTML, cur: $('#s-pay .cur').firstChild.nodeValue, mini: $('#s-pay .mini').textContent }));
    ok('счёт в сумах как раньше: «249 <хвост>437</хвост>», «сум · », подсказка про Payme и Uzum',
      sp(pay.big) === '249 <span class="tail">437</span>' && pay.cur === 'сум · ' && pay.mini.startsWith('Оплатите через Payme, Uzum'), pay);
    ok('страница без ошибок', !plain.errs.length && !off.errs.length && !on.errs.length, [plain.errs, off.errs, on.errs]);
  }

  console.log('\n[К] срок — только месяц, сумма ровная (владелец, 02.01.2027: одна цена, квартала и хвостов нет)');
  {
    const { p, errs } = await open(true, OFF);
    ok('выбора срока над тарифами нет', (await p.$$('#payPeriod, [data-m="3"]')).length === 0);
    ok('цена CORE — «249 000 сум / мес», про квартал ни слова', sp(await p.$eval('#tariffList .pr', e => e.textContent)) === '249 000сум / мес' && !/квартал|3 мес|подарок/i.test(await p.$eval('#tariffList', e => e.textContent)));
    await p.evaluate(() => { ST.sel = ST.tariffs[0]; afterFormShow(); call('order', { tariff_key: 'dtr_core' }); call('renew', { agency_id: 'a-1', tariff_key: 'dtr_core' }); call('changePlan', { agency_id: 'a-1', tariff_key: 'dtr_pro' }); });
    ok('заказ, продление и смена тарифа уходят на один месяц', (await p.evaluate(() => SENT.slice(-3).every(x => (x.months || 1) === 1))), await p.evaluate(() => SENT.slice(-3)));
    await p.evaluate(() => renderPay({ amount: 249000, tail: '', card: '8600 1234 5678 9012', holder: 'MIRANSHAH', slug: 'detroyd', currency: 'UZS' }));
    const pay = await p.evaluate(() => ({ big: $('#amtBig').innerHTML, copy: $('#copyAmt').dataset.copy, mini: $('#s-pay .mini').textContent }));
    ok('ровный счёт: «249 000» без выделенных цифр, копируется 249000', sp(pay.big) === '249 000' && pay.copy === '249000' && !/последни/i.test(pay.mini), pay);
    const d = await open(true, ON); await d.p.click('#usdCountry button[data-cc="KZ"]');
    await d.p.evaluate(() => renderPay({ amount: 20, tail: '', card: '4169 5858 0000 7777', holder: 'NUR-ISLAM', slug: 'detroyd', currency: 'USD', country: 'KZ', approx: '≈ 10 000 ₸', how: 'Kaspi: Переводы.' }));
    const us = await d.p.evaluate(() => ({ big: $('#amtBig').innerHTML, copy: $('#copyAmt').dataset.copy, mini: $('#s-pay .mini').textContent }));
    ok('и в долларах: «$20», копируется 20', us.big === '$20' && us.copy === '20' && !/последни|¢/i.test(us.mini), us);
    await p.evaluate(() => { ST.sel = null; ST.tariffs = [{ key: 'smart', name: 'DETROYD SMART', price: 369000, price_usd: 30, per: 'мес' }]; renderTariffs(); });
    const one = await p.evaluate(() => { const r = [ST.sel && ST.sel.key, document.querySelector('#tariffList > div').classList.contains('sel')]; afterFormShow(); return [...r, document.getElementById('formSub').textContent]; });
    ok('подписка одна — выбрана сразу, на форме «Подписка · 369 000 сум в месяц»', one[0] === 'smart' && one[1] && sp(one[2]) === 'Подписка · 369 000 сум в месяц', one);
    ok('страница без ошибок', !errs.length && !d.errs.length, [errs, d.errs]);
  }

  console.log('\n[Д] доллары');
  {
    const { p, errs } = await open(true, ON);
    await p.click('#usdCountry button[data-cc="KZ"]');
    const pr = await p.$$eval('#tariffList .pr', xs => xs.map(x => x.textContent));
    ok('Казахстан: CORE — «$20 / мес · ≈ 10 000 ₸»', pr[0] === '$20/ мес · ≈ 10 000 ₸', pr);
    ok('PRO без цены в долларах — «нет в $», приглушён и не выбирается',
      pr[1] === '—нет в $' && (await p.$eval('#tariffList > div:nth-child(2)', e => e.style.opacity)) === '0.45', pr);
    await p.evaluate(() => { window.alert = m => SENT.push({ alert: m }); $('#tariffList > div:nth-child(2)').onclick(); });
    ok('нажали на PRO — объясняем, тариф не выбран',
      (await p.evaluate(() => ST.sel === null && /не продаётся в долларах/.test(SENT[SENT.length - 1].alert || ''))));
    await p.evaluate(() => { ST.sel = ST.tariffs[0]; afterFormShow(); call('order', { tariff_key: 'dtr_core' }); });
    ok('форма: «Тариф «DTR CORE» · $20/мес ≈ 10 000 ₸», серверу уходит страна KZ',
      (await p.$eval('#formSub', e => e.textContent)) === 'Тариф «DTR CORE» · $20/мес ≈ 10 000 ₸' && (await p.evaluate(() => SENT[SENT.length - 1].country)) === 'KZ',
      await p.$eval('#formSub', e => e.textContent));
    await p.evaluate(() => renderPay({ amount: 20.37, tail: 37, card: '4169 5858 0000 7777', holder: 'NUR-ISLAM', slug: 'detroyd', currency: 'USD', country: 'KZ',
      approx: '≈ 10 185 ₸', how: 'Kaspi: Переводы → Международные переводы → на карту Visa.' }));
    const pay = await p.evaluate(() => ({ big: $('#amtBig').innerHTML, plain: $('#amtPlain').textContent, copy: $('#copyAmt').dataset.copy,
      cur: $('#s-pay .cur').firstChild.nodeValue, mini: $('#s-pay .mini').textContent, card: $('#cardNo').textContent, holder: $('#cardHolder').textContent }));
    ok('счёт: «$20.<хвост>37</хвост>», к копированию «20.37», рядом «USD · ≈ 10 185 ₸ · »',
      pay.big === '$20.<span class="tail">37</span>' && pay.plain === '$20.37' && pay.copy === '20.37' && pay.cur === 'USD · ≈ 10 185 ₸ · ', pay);
    ok('карта Visa и имя латиницей — от сервера; подсказка Kaspi и «ровно $20.37»',
      pay.card === '4169 5858 0000 7777' && pay.holder === 'Получатель · NUR-ISLAM' && pay.mini.startsWith('Kaspi:') && pay.mini.includes('ровно $20.37'), pay);
    await p.evaluate(() => renderPay({ amount: 249437, tail: 437, card: '8600', currency: 'UZS' }));
    ok('следующий счёт в сумах — снова «сум · » и подсказка про Payme',
      (await p.evaluate(() => $('#s-pay .cur').firstChild.nodeValue === 'сум · ' && $('#s-pay .mini').textContent.startsWith('Оплатите через Payme'))));
    await p.evaluate(() => { ST.tariffs = [{ key: 'x', name: '<img src=x onerror=SENT.push(1)>', price: 1, price_usd: null }]; renderTariffs(); $('#tariffList > div').onclick(); });
    ok('имя тарифа не исполняется как разметка', (await p.evaluate(() => !SENT.includes(1) && !document.querySelector('#tariffList img'))));
    ok('страница без ошибок', !errs.length, errs);
  }

  console.log('\n[П] продление агентства');
  {
    const { p, errs } = await open(true, ON, [{ id: 'a-1', name: 'DeTroyd Smart', billing_country: 'KZ' }]);
    await p.evaluate(() => { renewFor('a-1'); call('renew', { agency_id: 'a-1', tariff_key: 'dtr_core' }); });
    const r1 = await p.evaluate(() => ({ pr: $('#tariffList .pr').textContent, sent: SENT[SENT.length - 1] }));
    ok('агентство платит из Казахстана: цены в $, серверу страну не навязываем (он знает её сам)', r1.pr === '$20/ мес · ≈ 10 000 ₸' && !('country' in r1.sent), r1);
    await p.click('#usdCountry button[data-cc="TJ"]');
    await p.evaluate(() => call('renew', { agency_id: 'a-1', tariff_key: 'dtr_core' }));
    ok('сменили страну на Таджикистан — она уходит с продлением', (await p.evaluate(() => SENT[SENT.length - 1].country)) === 'TJ');
    const hist = await p.evaluate(() => { renderAgency({ agency: { name: 'DeTroyd Smart' }, payments: [
      { date: '2026-12-19', kind: 'renew', amount: null, amount_text: '$20.37', status: 'provisioned' },
      { date: '2026-11-19', kind: 'renew', amount: 249437, status: 'provisioned' }] });
      return Array.from(document.querySelectorAll('#agencyBody .kv .v')).map(v => v.textContent); });
    ok('история платежей: «$20.37 оплачено» и прежнее «249 437 сум оплачено»', hist[0] === '$20.37 оплачено' && sp(hist[1]) === '249 437 сум оплачено', hist);
    ok('страница без ошибок', !errs.length, errs);
  }
  await b.close();
  console.log(`\n${pass} ok · ${fail} fail`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
