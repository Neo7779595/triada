/* Кабинет администратора в памяти: 9 агентств, 7 владельцев, заказы и рост. Общая заготовка проб.
   Люди и агентства (сегодня T — по Ташкенту):
     Нур-Ислам (Telegram, телефон) — a1 «DeTroyd Smart», оплачено до T+20, и a2 «DTR SYSTEM», до T+3 (профили разные, Telegram один);
     Мираншах — a3 «DeTroyd System», до T−2; телефон в профиле «90 111 22 33», в первом заказе «+998901112233»;
     Стажёр — a4 заморожено; Ассистент — a5 триал; Шеф — a6 работает без срока; Режиссёр — a7 свой кабинет, выручкой не считается;
     Монтажёр — a8 без профиля владельца, имя из кабинета; Куратор — a9, до T+60, Казахстан;
     заказы без кабинета: Логист (ждёт оплаты), Оператор (истёк), и новый заказ Нур-Ислама с тем же Telegram — не новый человек. */
exports.ADMIN_FAKE = () => {
  const T = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const add = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }, ago = n => new Date(Date.now() - n * 864e5).toISOString();
  const ag = (id, name, plan, status, until, cc, days, own, owner) => ({ id, name, slug: id, plan, status, paid_until: until, billing_country: cc, created_at: ago(days), is_own: !!own, owner_name: owner || null, accent: ['#5fe6cb', '#8A8FFF', '#ffb38a'][days % 3], logo_url: null, vertical: 'SMM', mrr: 0, modules: {} });
  const agencies = [ag('a1', 'DeTroyd Smart', 'dtr_core', 'active', add(T, 20), 'UZ', 120), ag('a2', 'DTR SYSTEM', 'dtr_starter', 'active', add(T, 3), 'UZ', 40), ag('a3', 'DeTroyd System', 'dtr_core', 'active', add(T, -2), 'UZ', 90),
    ag('a4', 'DTR SYSTEM', 'dtr_starter', 'suspended', add(T, -30), 'KG', 200), ag('a5', 'DeTroyd Smart', 'dtr_starter', 'trial', null, 'TJ', 5), ag('a6', 'DeTroyd System', 'dtr_core', 'active', null, null, 60),
    ag('a7', 'DeTroyd Smart', 'dtr_core', 'active', add(T, 300), 'UZ', 300, true), ag('a8', 'DTR SYSTEM', 'dtr_starter', 'active', add(T, 12), 'UZ', 15, false, 'Монтажёр'), ag('a9', 'DeTroyd System', 'dtr_core', 'active', add(T, 60), 'KZ', 2)];
  const pr = (id, a, full_name, phone, tg_username, tg_user_id, days) => ({ id, agency_id: a, role: 'agency_owner', full_name, phone, tg_username, tg_user_id, google_email: null, avatar_url: null, created_at: ago(days), last_seen_at: ago(1) });
  const profiles = [pr('p1', 'a1', 'Нур-Ислам', '+998 90 123 45 67', 'detroyd_system', '1001', 120), pr('p2', 'a2', 'Нур-Ислам', null, null, '1001', 40), pr('p3', 'a3', 'Мираншах', '90 111 22 33', null, null, 90), pr('p4', 'a4', 'Стажёр', '+996 555 010203', '@stajor_test', null, 200),
    pr('p5', 'a5', 'Ассистент <b>1</b>', null, null, null, 5), pr('p6', 'a6', 'Шеф', '+992 90 000 0000', 'x" onmouseover="window.__xss=1', null, 60), pr('p7', 'a7', 'Режиссёр', null, null, null, 300), pr('p9', 'a9', 'Куратор', '+7 701 000 00 00', 'kurator_test', '1009', 2)];
  const or = (id, a, renew, o) => Object.assign({ id, agency_id: renew ? null : a, renew_agency_id: renew ? a : null, created_at: ago(10), confirmed_at: ago(10), expires_at: null, tg_user_id: null, tg_username: null, owner_name: null, owner_phone: null, ag_name: 'DTR SYSTEM', ag_slug: 'dtr', country: null, currency: 'UZS', base_amount: 249000, amount: 249013, months: 1, tariff_key: 'dtr_core', tariff_name: 'DTR CORE', status: 'provisioned' }, o);
  const orders = [or('o1', 'a1', false, { tg_user_id: 1001, created_at: ago(120), confirmed_at: ago(120) }), or('o2', 'a1', true, { tg_user_id: 7777, created_at: ago(30), confirmed_at: ago(30) }), or('o3', 'a3', false, { owner_phone: '+998901112233', tg_username: 'miranshah_test', created_at: ago(90), confirmed_at: ago(90) }),
    or('o4', 'a9', false, { currency: 'USD', base_amount: 21, country: 'KZ', created_at: ago(2), confirmed_at: ago(2) }), or('o5', null, false, { status: 'pending', owner_name: 'Логист', owner_phone: '+998 93 555 44 33', tg_user_id: 2001, tg_username: 'logist_test', created_at: ago(1), confirmed_at: null }),
    or('o6', null, false, { status: 'expired', owner_name: 'Оператор', tg_user_id: 2002, country: 'KG', currency: 'USD', base_amount: 20, created_at: ago(50), confirmed_at: null }), or('o7', null, false, { status: 'rejected', owner_name: 'Нур-Ислам', tg_user_id: 1001, created_at: ago(20), confirmed_at: null }),
    or('o8', 'a3', true, { status: 'receipt', ag_name: 'DeTroyd System', created_at: ago(0.1), confirmed_at: null }), or('o9', 'a7', false, { base_amount: 999000 })];
  const growth = a => { const B = []; for (let d = a.p_from, i = 0; d <= a.p_to; d = add(d, 1), i++) B.push({ start: d, end: d, n: [0, 1, 0, 0, 2, 0, 1][i % 7], prev: [0, 0, 1][i % 3] });
    const s = k => B.reduce((n, x) => n + x[k], 0);
    return { from: a.p_from, to: a.p_to, step: a.p_step, buckets: B, kpi: { new: s('n'), prev: s('prev'), total: 48, before: 48 - s('n'), renew: 12, eligible: 20, renew_prev: 8, eligible_prev: 16, act: 9, act_base: 14, act_prev: 5, act_base_prev: 10, best: { d: B[1].start, n: 2 } },
      monthly: Array.from({ length: 12 }, (_, i) => ({ m: '2026-' + String(i + 1).padStart(2, '0') + '-01', new: 2 + i % 5, total: 10 + i * 3, renew: 4 + i, eligible: 8 + i, act: 3 + i % 4, base: 7 })), funnel: { started: 30, paid: 17, project: 12, team: 8, renew: 3, eligible: 6 },
      tariffs: [{ key: 'dtr_starter', name: 'DTR STARTER', price: 159000, n: 9 }, { key: 'dtr_core', name: 'DTR CORE', price: 249000, n: 8 }], countries: [{ cc: 'UZ', n: 12 }, { cc: 'KZ', n: 3 }, { cc: 'KG', n: 1 }, { cc: 'TJ', n: 1 }],
      heat: [1, 2, 3, 4, 5, 6, 7].flatMap(d => [0, 1, 2, 3].map(p => ({ dow: d, part: p, n: (d * p) % 4 }))),
      recent: agencies.filter(x => !x.is_own).map((x, i) => ({ id: x.id, name: x.name, owner: i % 2 ? 'Мираншах' : 'Нур-Ислам', cc: x.billing_country || 'UZ', vertical: 'SMM', logo_url: null, accent: x.accent, plan: x.plan, plan_name: x.plan === 'dtr_core' ? 'DTR CORE' : 'DTR STARTER', at: x.created_at, step: 2 + i % 4 })) }; };
  const D = window.__DB = { agencies, profiles, orders }; window.__Q = [];
  const from = t => { const f = []; let rg = null, lim = 1e9, one = false; const q = {}; ['select', 'order', 'gte', 'lt', 'lte', 'gt', 'or', 'not', 'is', 'update', 'insert', 'upsert', 'delete'].forEach(k => q[k] = () => q);
    q.eq = (k, v) => { f.push(r => r[k] === undefined || String(r[k]) === String(v)); return q; }; q.in = (k, v) => { f.push(r => v.indexOf(r[k]) >= 0); return q; }; q.limit = n => { lim = n; return q; }; q.range = (a, b) => { rg = [a, b]; return q; }; q.single = q.maybeSingle = () => { one = true; return q; };
    q.then = (a, b) => { __Q.push(t); let d = (D[t] || []).filter(r => f.every(x => x(r))); d = rg ? d.slice(rg[0], rg[1] + 1) : d.slice(0, lim); return Promise.resolve(window.__fail === t ? { data: null, error: { message: 'нет связи' } } : { data: one ? d[0] || null : d, error: null }).then(a, b); }; return q; };
  const fake = { from, rpc: async (fn, a) => ({ data: fn === 'admin_growth' ? growth(a) : null, error: null }), channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel() { }, functions: { invoke: async () => ({ data: null, error: null }) },
    auth: { getSession: async () => ({ data: { session: null } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() { } } } }) } };
  Object.defineProperty(window, 'SB', { get: () => fake, set: () => { }, configurable: true }); window.LIVE = true;
  window.PLATFORM_SETTINGS = { pay_card: '8600 0000 0000 0000' };
  TARIFFS.length = 0; [['STARTER', 159000, 5], ['CORE', 249000, 10], ['EMPIRE', 749000, 50]].forEach(([n, p, l], i) => TARIFFS.push(buFillQuarter({ key: 'dtr_' + n.toLowerCase(), name: 'DTR ' + n, price: p, price_usd: 20, per: 'мес', sort: i, pop: i === 1, limits: { projects: l }, feats: [[1, 'Все модули']] })));
  AGENCIES.length = 0; agencies.forEach((a, i) => AGENCIES.push({ id: a.id, name: a.name, slug: a.slug, plan: a.plan, status: a.status, isOwn: a.is_own, mrr: 0, vertical: 'SMM', accent: a.accent, owner: 'Нур-Ислам', employees: 2 + i, clients: 3, projects: 1 + i, modules: {}, active: 'сегодня', lastSeenTs: Date.now() - i * 864e5 }));
  document.getElementById('bootld') && document.getElementById('bootld').classList.remove('on'); document.getElementById('page-login').classList.add('hidden');
  document.querySelectorAll('.app').forEach(x => x.classList.remove('on')); document.getElementById('app').classList.add('on');
  return genNav('pulse').then(() => window.dispatchEvent(new Event('resize')));
};
