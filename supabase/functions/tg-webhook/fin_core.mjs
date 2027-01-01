// СОБРАНО tests/botfin_sync.js из index.html — руками не править: правьте кабинет и пересоберите.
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

/* ── FIN_KINDS ── */
const FIN_KINDS={
  income:     {money:+1, rev:+1, exp:0, oth:0, grp:'in',  l:'Оплата клиента'},
  prepay:     {money:+1, rev:0,  exp:0, oth:0, grp:'in',  l:'Аванс вперёд'},
  lend_in:    {money:+1, rev:0,  exp:0, oth:0, grp:'in',  l:'Вернули наш долг'},
  loan_in:    {money:+1, rev:0,  exp:0, oth:0, grp:'in',  l:'Заём получен'},
  owner_in:   {money:+1, rev:0,  exp:0, oth:0, grp:'in',  l:'Вклад собственника'},
  adjust_in:  {money:+1, rev:0,  exp:0, oth:+1,grp:'fix', l:'Излишек при сверке'},
  expense:    {money:-1, rev:0,  exp:+1,oth:0, grp:'out', l:'Расход'},
  refund_out: {money:-1, rev:-1, exp:0, oth:0, grp:'out', l:'Возврат клиенту'},
  lend_out:   {money:-1, rev:0,  exp:0, oth:0, grp:'out', l:'Дали в долг'},
  loan_repay: {money:-1, rev:0,  exp:0, oth:0, grp:'out', l:'Платёж по займу'},
  owner_out:  {money:-1, rev:0,  exp:0, oth:0, grp:'out', l:'Изъятие собственником'},
  adjust_out: {money:-1, rev:0,  exp:0, oth:-1,grp:'fix', l:'Недостача при сверке'},
  transfer:   {money:0,  rev:0,  exp:0, oth:0, grp:'mv',  l:'Перевод между счетами'}
};

/* ── FIN_OP_IN ── */
const FIN_OP_IN  = { income:1, prepay:1 };

/* ── FIN_OP_OUT ── */
const FIN_OP_OUT = { expense:1 };

/* ── _FIN_PAYS ── */
const _FIN_PAYS={ contract:{income:1, prepay:1}, in:{income:1, prepay:1, loan_in:1, lend_in:1}, out:{expense:1, loan_repay:1} };

/* ── AG_ARCHIVED_ST ── */
const AG_ARCHIVED_ST = { done:1, archived:1, closed:1 };

/* ── FN2_TAIL ── */
const FN2_TAIL = 3;

/* ── _fn2Cat ── */
const _fn2Cat = c => String(c||'').trim() || 'Без категории';

/* ── _fn2D ── */
const _fn2D = o => String((o&&o.op_date)||'').slice(0,10);

/* ── _fn2Mon ── */
const _fn2Mon = s => String(s).slice(0,7)+'-01';

/* ── _fn2AddMon ── */
const _fn2AddMon = (s,k) => { const d = _finD(_fn2Mon(s)); return _finS(new Date(d.getFullYear(), d.getMonth()+k, 1)); };

/* ── _fn2MonEnd ── */
const _fn2MonEnd = s => { const d = _finD(_fn2Mon(s)); return _finS(new Date(d.getFullYear(), d.getMonth()+1, 0)); };

/* ── _fn2Cat0 ── */
const _fn2Cat0 = s => String(s||'').trim().toLowerCase();

/* ── _fn2EnvCat ── */
const _fn2EnvCat = e => (e && (e.category || e.name)) || '';

/* ── _finEnvDay ── */
const _finEnvDay = (ts, fb) => { const t = ts ? new Date(ts) : null; return (t && !isNaN(t)) ? _finS(t) : fb; };

/* ── _finEnvSince ── */
const _finEnvSince = e => _finEnvDay(e && e.created_at, '');

/* ── _finEnvFC ── */
let _finEnvFC = null;

/* ── _finD ── */
function _finD(s){ const a=String(s||'').slice(0,10).split('-');
  return (a.length===3)?new Date(+a[0],+a[1]-1,+a[2]):null; }

/* ── finToday ── */
function finToday(){ return _finS(new Date()); }

/* ── finPlus ── */
function finPlus(s,days){ const d=_finD(s); d.setDate(d.getDate()+days); return _finS(d); }

/* ── _finMonthDay ── */
function _finMonthDay(y,m,day){ const last=new Date(y,m+1,0).getDate(); return new Date(y,m,Math.min(day,last)); }

/* ── finPlanStep ── */
function finPlanStep(p){ return p && p.every==='quarter' ? 3 : (p && p.every==='year' ? 12 : 1); }

/* ── finPlanDates ── */
function finPlanDates(p,from,to){
  const out=[]; if(!p||p.archived_at) return out;
  const f=_finD(from), t=_finD(to); if(!f||!t||f>t) return out;
  if(p.every==='once'){ const d=_finD(p.due_date); if(d&&d>=f&&d<=t) out.push(_finS(d)); return out; }
  const st=p.starts_on?_finD(p.starts_on):null, en=p.ends_on?_finD(p.ends_on):null;
  const step=finPlanStep(p);
  let k=f.getFullYear()*12+f.getMonth();
  if(step>1){ const a0=st ? st.getFullYear()*12+st.getMonth() : k, r=(((k-a0)%step)+step)%step; if(r) k+=step-r; }
  for(let i=0;i<60;i++, k+=step){
    const d=_finMonthDay(Math.floor(k/12),k%12,p.day_of_month||1);
    if(d>t) break;
    if(d>=f && (!st||d>=st) && (!en||d<=en)) out.push(_finS(d));
  }
  return out;
}

/* ── finPlanPeriod ── */
function finPlanPeriod(p,date){ return (p.every==='once')?String(p.due_date||'').slice(0,10):(String(date).slice(0,7)+'-01'); }

/* ── _finPlanLinkOk ── */
function _finPlanLinkOk(plan,kind){
  if(!plan || !FIN_KINDS[kind]) return false;
  const t=plan.flow==='out' ? 'out' : (plan.project_id!=null && plan.project_id!=='' ? 'contract' : 'in');
  return !!_FIN_PAYS[t][kind];
}

/* ── finPlanLinks ── */
function finPlanLinks(plans){
  const next={}, prev={}, D=v=>String(v||'').slice(0,10), n=v=>String(v||'').trim().toLowerCase();
  const live=(plans||[]).filter(p=>p&&p.id&&!p.archived_at&&p.every!=='once'), heads={}, tails={};
  const key=(p,d)=>[p.flow,p.every,p.project_id==null?'':p.project_id,d].join('|');
  live.forEach(q=>{ if(q.starts_on){ const k=key(q,D(q.starts_on)); (heads[k]=heads[k]||[]).push(q); } });
  live.forEach(p=>{ if(p.ends_on){ const k=key(p,finPlus(D(p.ends_on),1)); if(heads[k]) (tails[k]=tails[k]||[]).push(p); } });
  const title=(a,b)=>n(a.title)===n(b.title), who=(a,b)=>n(a.counterparty)===n(b.counterparty), cat=(a,b)=>!!n(a.category)&&n(a.category)===n(b.category);
  /* Разным людям — разные платежи. У ежемесячного своя дата начала бывает только у новой суммы, поэтому ему хватает статьи
     или проекта; квартальный и годовой начинаются сами по себе: «Хостинг» до 31 декабря и «Домен» с 1 января — не пара. */
  const other=(a,b)=>!!n(a.counterparty)&&!!n(b.counterparty)&&!who(a,b), mon=a=>a.every==='month';
  const same=[(a,b)=>title(a,b)&&who(a,b)&&n(a.category)===n(b.category)&&a.day_of_month===b.day_of_month, (a,b)=>title(a,b)&&who(a,b), title,
    (a,b)=>cat(a,b)&&who(a,b)&&(mon(a)||!!n(a.counterparty)), a=>mon(a)&&a.flow==='in'&&a.project_id!=null&&a.project_id!==''].map(f=>(a,b)=>!other(a,b)&&f(a,b));
  Object.keys(tails).forEach(k=>same.forEach(f=>tails[k].forEach(p=>{
    if(next[p.id]) return;
    const c=heads[k].filter(q=>q.id!==p.id&&!prev[q.id]&&f(p,q)); if(c.length!==1) return;
    if(tails[k].some(x=>x.id!==p.id&&!next[x.id]&&x.id!==c[0].id&&f(x,c[0]))) return;
    next[p.id]=c[0]; prev[c[0].id]=p; })));
  return { next, prev };
}

/* ── finPlanBoard ── */
function finPlanBoard(plans,ops,opt){
  opt=opt||{}; const from=opt.from||finToday(), to=opt.to||finPlus(from,30);
  const paid={}, planOf={}; (plans||[]).forEach(p=>{ if(p&&p.id) planOf[p.id]=p; });
  (ops||[]).forEach(o=>{ if(!o||o.voided_at||!o.plan_id) return;
    if(planOf[o.plan_id] && !_finPlanLinkOk(planOf[o.plan_id],o.kind)) return;
    const k=o.plan_id+'|'+String(o.plan_period||'').slice(0,10);
    paid[k]=(paid[k]||0)+Math.round(Number(o.amount)||0); });
  const items=[];
  (plans||[]).forEach(p=>{ finPlanDates(p,from,to).forEach(d=>{
    const per=finPlanPeriod(p,d), amt=Math.round(Number(p.amount)||0);
    const pd=paid[p.id+'|'+per]||0;
    items.push({ plan:p, planId:p.id, date:d, period:per, flow:p.flow, title:p.title||'—',
      amount:amt, paid:pd, left:Math.max(0,amt-pd),
      status: pd<=0?'open':(pd>=amt?'done':'part') });
  }); });
  items.sort((a,b)=>String(a.date).localeCompare(String(b.date))||String(a.title).localeCompare(String(b.title)));
  return { items, from, to,
    openOut: items.filter(i=>i.flow==='out').reduce((s,i)=>s+i.left,0),
    openIn:  items.filter(i=>i.flow==='in' ).reduce((s,i)=>s+i.left,0) };
}

/* ── finAdvMonths ── */
function finAdvMonths(from,to){
  const f=String(from||'').slice(0,10), t=String(to||'').slice(0,10), D=/^\d{4}-(0[1-9]|1[0-2])-\d{2}$/;
  if(!D.test(f) || !D.test(t) || t<f) return [];
  const k=s=>Number(s.slice(0,4))*12+Number(s.slice(5,7))-1, out=[];
  for(let i=k(f);i<=k(t)&&out.length<600;i++) out.push(Math.floor(i/12)+'-'+String(i%12+1).padStart(2,'0'));
  return out;
}

/* ── finAdvMath ── */
function finAdvMath(ops){
  const parts=[], none=[], back=new Map(), day=o=>String(o.op_date||'').slice(0,10), amt=o=>Math.round(Number(o.amount)||0);
  (ops||[]).filter(o=>o&&!o.voided_at&&(o.kind==='prepay'||o.kind==='refund_out')&&amt(o)>0)
    .sort((a,b)=>day(a).localeCompare(day(b))||((a.kind==='prepay'?0:1)-(b.kind==='prepay'?0:1)))
    .forEach(o=>{ const a=amt(o), d=day(o), pm=d.slice(0,7);
      if(o.kind==='prepay'){
        const M=finAdvMonths(o.period_from,o.period_to), n=M.length; if(!n){ none.push({ o, left:a }); return; }
        const one=Math.floor(a/n);
        M.forEach((m,i)=>parts.push({ o, m, d:m<=pm?d:m+'-01', a:i===n-1?a-one*(n-1):one }));
        return; }
      const mine=x=>String(x.o.project_id||'')===String(o.project_id||'');   // без проекта — тоже пара: такой возврат гасит такой аванс
      let rest=a; const take=(x,f)=>{ const g=Math.min(rest,x[f]); x[f]-=g; rest-=g; };
      none.slice().reverse().filter(mine).forEach(x=>take(x,'left'));
      parts.filter(x=>mine(x)&&x.d.slice(0,7)>pm).reverse().sort((x,y)=>y.m.localeCompare(x.m)).forEach(x=>take(x,'a'));
      if(rest<a) back.set(o,a-rest); });
  return { parts, none, back };
}

/* ── finMath ── */
function finMath(accounts, ops, opt){
  opt=opt||{};
  const asOf=opt.asOf||'', from=opt.from||'', to=opt.to||'';
  const acc=(accounts||[]).filter(a=>a&&a.id).slice()
    .sort((a,b)=>((a.sort||0)-(b.sort||0))||String(a.name||'').localeCompare(String(b.name||'')));
  const byId={};
  acc.forEach(a=>{ byId[a.id]={ id:a.id, name:a.name||'—', kind:a.kind||'cash',
    reserve:!!a.is_reserve, purpose:a.purpose||null, archived:!!a.archived_at, currency:a.currency||'UZS',
    opening:Number(a.opening_balance)||0, bal:Number(a.opening_balance)||0,
    inSum:0, outSum:0, n:0 }; });

  /* Отменённая операция не считается нигде — но и не исчезает: её видно
     в журнале, и счётчик отменённых стоит на виду. Тихо выброшенная
     операция это ровно тот случай, когда «деньги не сходятся». */
  const voided=[], orphan=[]; let n=0;
  const live=[];
  (ops||[]).forEach(o=>{
    if(!o||!o.kind||!FIN_KINDS[o.kind]) return;
    if(o.voided_at){ voided.push(o); return; }
    const d=String(o.op_date||'').slice(0,10);
    if(asOf && d>asOf) return;
    live.push(o);
  });

  live.forEach(o=>{
    const K=FIN_KINDS[o.kind], amt=Math.round(Number(o.amount)||0);
    if(!(amt>0)) return; n++;
    if(o.kind==='transfer'){
      const f=byId[o.account_id], t=byId[o.account_to];
      if(!f||!t){ orphan.push(o); return; }
      f.bal-=amt; f.outSum+=amt; f.n++;
      t.bal+=amt; t.inSum +=amt; t.n++;
      return;
    }
    const a=byId[o.account_id];
    if(!a){ orphan.push(o); return; }
    a.bal += K.money*amt; a.n++;
    if(K.money>0) a.inSum+=amt; else a.outSum+=amt;
  });

  /* Архивный счёт скрывается, только если на нём ноль. Деньги не исчезают
     оттого, что счёт убрали из списка: остаток на закрытой карте — это
     по-прежнему деньги агентства, и он остаётся в сводах с пометкой. */
  const list=acc.map(a=>byId[a.id]).filter(a=>!a.archived||a.bal!==0);
  const sum=(f)=>list.reduce((s,a)=>s+f(a),0);
  const total   = sum(a=>a.bal);
  const reserve = list.filter(a=>a.reserve).reduce((s,a)=>s+a.bal,0);
  /* Фонд благотворительности — такие же отложенные деньги, как резерв: они
     уже обещаны и тратить их на текущее нельзя. Пока он считался
     оборотным, отложенное каждый месяц снова попадало и в «свободно», и в
     предел распределения — то есть раздавалось повторно. */
  const charity = list.filter(a=>a.purpose==='charity').reduce((s,a)=>s+a.bal,0);
  const working = total-reserve-charity;

  /* P&L за период. Проценты по займу — единственная часть платежа, которая
     является расходом: тело долга лишь возвращает чужие деньги. */
  const inPer=o=>{ const d=String(o.op_date||'').slice(0,10);
    return (!from||d>=from) && (!to||d<=to); };
  let revenue=0, expense=0, other=0, prepaid=0, ownerIn=0, ownerOut=0,
      loanIn=0, loanRepay=0, lendOut=0, lendIn=0, interest=0;
  /* Аванс входит в выручку частями — по месяцам, за которые заплачено */
  const adv=finAdvMath(live), advBack=adv.back;
  const advIn=adv.parts.filter(p=>(!asOf||p.d<=asOf)&&(!from||p.d>=from)&&(!to||p.d<=to)).reduce((s,p)=>s+p.a,0);
  revenue+=advIn;
  live.filter(inPer).forEach(o=>{
    const K=FIN_KINDS[o.kind], amt=Math.round(Number(o.amount)||0);
    if(!(amt>0)) return;
    revenue += K.rev*(amt-(advBack.get(o)||0)); expense += (finIsDistOut(o) ? 0 : K.exp*(amt-finEnvPaid(o))); other += K.oth*amt;
    if(o.kind==='loan_repay'){ const i=Math.round(Number(o.interest)||0);
      if(i>0){ expense+=i; interest+=i; } }
    if(o.kind==='prepay')     prepaid   += amt;
    if(o.kind==='owner_in')   ownerIn   += amt;
    if(o.kind==='owner_out')  ownerOut  += amt;
    if(o.kind==='loan_in')    loanIn    += amt;
    if(o.kind==='loan_repay') loanRepay += amt;
    if(o.kind==='lend_out')   lendOut   += amt;
    if(o.kind==='lend_in')    lendIn    += amt;
  });
  const profit=revenue-expense+other;

  /* Долги считаются за всё время, а не за период: заём, взятый в марте,
     висит и в августе. Тело — это полученное минус погашенное без процентов. */
  let debtOwed=0, debtDue=0;
  live.forEach(o=>{ const amt=Math.round(Number(o.amount)||0); if(!(amt>0)) return;
    if(o.kind==='loan_in')    debtOwed+=amt;
    if(o.kind==='loan_repay') debtOwed-=Math.max(0,amt-(Math.round(Number(o.interest)||0)));
    if(o.kind==='lend_out')   debtDue +=amt;
    if(o.kind==='lend_in')    debtDue -=amt; });

  return {
    accounts:list, byId, total, charity, working, reserve,
    revenue, expense, other, profit, interest,
    prepaid, advIn, ownerIn, ownerOut, loanIn, loanRepay, lendOut, lendIn,
    debtOwed, debtDue,
    opsCount:n, voidedCount:voided.length, orphan, live,
    marginPct: revenue>0 ? Math.round(100*profit/revenue) : null
  };
}

/* ── FIN_CAT_INT ── */
const FIN_CAT_INT='Проценты по займам', FIN_CAT_OWN='Свой маркетинг';

/* ── _finLoanInt ── */
function _finLoanInt(o){ return (o && o.kind==='loan_repay') ? Math.min(Math.round(Number(o.amount)||0), Math.max(0, Math.round(Number(o.interest)||0))) : 0; }

/* ── finIsDistOut ── */
function finIsDistOut(o){ return !!(o && o.kind==='expense' && o.month_close_id); }

/* ── _finEnvPuts ── */
function _finEnvPuts(e, months){
  const out = []; (months||[]).forEach(m => { const d = m && !m.undone_at && m.distributed;
    if(!e || !(d && d.v===2 && Array.isArray(d.rows))) return;
    const day = _finEnvDay(m.closed_at, m.period ? _fn2MonEnd(m.period) : ''), ts = Date.parse(m.closed_at||'') || 0;
    d.rows.forEach(r => { const a = Math.round(Number(r && r.amount)||0); if(r && r.env===e.id && a>0) out.push({ d:day, ts, a }); }); });
  return out;
}

/* ── _finEnvFund ── */
function _finEnvFund(){
  const X = _FX(), ops = X.ops, A = X.accounts, E = window.FINE, M = window.FINM;
  if(_finEnvFC && _finEnvFC.ops===ops && _finEnvFC.A===A && _finEnvFC.E===E && _finEnvFC.M===M) return _finEnvFC;
  const map = new WeakMap(), byAccPaid = new WeakMap(), used = {}, bal = {}, ev = [];
  const envs = (E||[]).filter(e => e && e.id && (e.kind==='account' || e.kind==='keep'));
  /* фонд и резерв рабочими не бывают, даже если на них записали приход (пожертвование) */
  const fund = {}; (A||[]).forEach(a => { if(a && a.id && (a.is_reserve || a.purpose==='charity')) fund[a.id] = 1; });
  const inAcc = {}; (ops||[]).forEach(o => { if(o && !o.voided_at && (o.kind==='income' || o.kind==='prepay') && !fund[o.account_id]) inAcc[o.account_id] = 1; });
  envs.forEach(e => { bal[e.id] = 0; used[e.id] = 0; _finEnvPuts(e, M).forEach(p => ev.push({ d:p.d, ts:p.ts, t:0, e, a:p.a })); });
  const byAcc = envs.filter(e => e.kind==='account' && e.account_id!=null && !inAcc[e.account_id]), byCat = envs.filter(e => e.kind==='keep');
  if(ev.length) (ops||[]).forEach(o => { if(!o || o.voided_at || o.kind!=='expense' || finIsDistOut(o)) return;
    const a = Math.round(Number(o.amount)||0), d = String(o.op_date||'').slice(0,10), c = _fn2Cat0(o.category); if(!(a>0)) return;
    const by = byAcc.filter(e => o.account_id===e.account_id).concat(byCat.filter(e => c && c===_fn2Cat0(_fn2EnvCat(e))
      && d>=_finEnvSince(e) && (!e.archived_at || d<=_finEnvDay(e.archived_at, d))));
    if(by.length) ev.push({ d, ts:Date.parse(o.created_at||'')||0, t:1, a, o, by }); });
  /* по дням, в один день — по времени записи (трата без времени — раньше распределения: не покрыта) */
  ev.sort((x,y) => x.d.localeCompare(y.d) || (x.ts-y.ts) || (x.t-y.t));
  ev.forEach(x => { if(!x.t){ bal[x.e.id] += x.a; return; }
    let rest = x.a, onAcc = 0; x.by.forEach(e => { const g = Math.min(rest, Math.max(0, bal[e.id])); bal[e.id] -= g; used[e.id] += g; rest -= g;
      if(e.kind==='account') onAcc += g; });
    if(rest < x.a) map.set(x.o, x.a - rest); if(onAcc>0) byAccPaid.set(x.o, onAcc); });
  _finEnvFC = { ops, A, E, M, map, byAccPaid, used }; return _finEnvFC;
}

/* ── finEnvPaid ── */
function finEnvPaid(o){ if(!o || o.kind!=='expense' || o.voided_at) return 0;
  return Math.min(Math.round(Number(o.amount)||0), _finEnvFund().map.get(o)||0); }

/* ── finEnvGiven ── */
function finEnvGiven(asOf){
  const all = {}; (window.FINE||[]).forEach(e => { if(e && e.id) all[e.id] = e; });
  const gone = e => !!(e && e.kind==='keep' && e.archived_at);
  let s = 0; (window.FINM||[]).forEach(m => { const d = m && !m.undone_at && m.distributed;
    if(!(d && d.v===2 && Array.isArray(d.rows))) return;
    if(asOf && _finEnvDay(m.closed_at, m.period ? _fn2MonEnd(m.period) : '') > asOf) return;   // долю совладельцев уменьшает сразу, в день перевода
    d.rows.forEach(r => { if(r && r.kind!=='owner' && !gone(all[r.env])) s += Math.max(0, Math.round(Number(r.amount)||0)); }); });
  const U = _finEnvFund().used; Object.keys(all).forEach(id => { if(gone(all[id])) s += U[id]||0; });
  return s;
}

/* ── finMonthMath ── */
function finMonthMath(ops,P,opt){
  opt=opt||{};
  const today=opt.today||null;
  const from=P.from, to=P.to;
  let gross=0, refund=0, expense=0, nonIn=0, nonOut=0, advance=0, envOut=0, n=0;
  const cut=(today&&today<to)?today:to;
  const adv=finAdvMath((ops||[]).filter(o=>o&&String(o.op_date||'').slice(0,10)<=cut)), back=adv.back;
  const catOut={}, catIn={}, own=agOwnIds(); let advBack=0, loanInt=0;
  (ops||[]).forEach(o=>{
    if(!o||o.voided_at) return;
    const d=String(o.op_date||'').slice(0,10);
    if(d<from||d>to) return;
    if(today&&d>today) return;
    const K=FIN_KINDS[o.kind]; if(!K||!K.money) return;
    const a=Math.round(Number(o.amount)||0); if(!(a>0)) return;
    n++;
    const c=o.kind==='expense'&&own.has(String(o.project_id)) ? FIN_CAT_OWN : String(o.category||'').trim()||'Без категории';
    if(FIN_OP_IN[o.kind]){ gross+=a; catIn[c]=(catIn[c]||0)+a; if(o.kind==='prepay') advance+=a; }
    else if(o.kind==='refund_out'){ refund+=a; advBack+=back.get(o)||0; }
    else if(FIN_OP_OUT[o.kind] && !finIsDistOut(o)){ const f=finEnvPaid(o); envOut+=f;
      if(a-f>0){ expense+=a-f; catOut[c]=(catOut[c]||0)+(a-f); } }
    else if(K.money>0) nonIn+=a;
    else { const i=_finLoanInt(o); if(i>0){ expense+=i; loanInt+=i; catOut[FIN_CAT_INT]=(catOut[FIN_CAT_INT]||0)+i; } nonOut+=a-i; }
  });
  const income=gross-refund;
  /* Аванс — деньги за работу, которой ещё не было. В приход он входит: это
     касса. В базу распределения — частями по месяцам (finAdvMath): разделить
     аванс сразу как прибыль значит через два месяца остаться без денег на его
     отработку. Возврат ещё не вошедшей части базу не уменьшает.
     advIn — вошло в этом месяце, advLater — отложено на следующие, advNone — без месяцев. */
  const rest=income-expense;
  const sumA=f=>adv.parts.filter(f).reduce((s,p)=>s+p.a,0);
  const advIn=sumA(p=>p.d>=from&&p.d<=cut), advLater=sumA(p=>p.d>cut), advNone=adv.none.filter(x=>x.left>0);
  const distBase=Math.max(0,rest-advance+advBack+advIn);
  const sortCat=o=>Object.keys(o).map(k=>({name:k,amount:o[k]})).sort((a,b)=>b.amount-a.amount);
  return { from:from, to:to, income:income, gross:gross, refund:refund, expense:expense,
    rest:rest, advance:advance, distBase:distBase, ops:n,
    advIn:advIn, advBack:advBack, loanInt:loanInt, advLater:advLater, advNone:advNone,
    catIn:sortCat(catIn), catOut:sortCat(catOut),
    nonIn:nonIn, nonOut:nonOut, nonNet:nonIn-nonOut, envOut:envOut };
}

/* ── finMonthClosed ── */
function finMonthClosed(period){
  const p=String(period||'').slice(0,10);
  return (_FM()||[]).filter(x=>x&&!x.undone_at&&String(x.period||'').slice(0,10)===p)[0]||null;
}

/* ── fn2EnvMath ── */
function fn2EnvMath(base, envs){
  const R = Math.max(0, Math.round(Number(base)||0));
  const rows = (envs||[]).map(e => ({ env:e, id:e.id, name:e.name, kind:e.kind,
    pct: e.pct!=null ? Number(e.pct) : null, fixed: e.fixed!=null ? Math.round(Number(e.fixed)) : null, amount:0, short:0 }));
  rows.forEach(r => { if(r.pct!=null) r.amount = Math.round(R*r.pct/100); });
  let pctSum = rows.reduce((s,r) => s + (r.pct!=null ? r.amount : 0), 0);
  if(pctSum > R){ const big = rows.filter(r => r.pct!=null).sort((a,b) => b.amount-a.amount)[0]; big.amount -= pctSum-R; pctSum = R; }
  let left = R - pctSum;
  rows.forEach(r => { if(r.fixed!=null){ r.amount = Math.min(r.fixed, left); r.short = r.fixed - r.amount; left -= r.amount; } });
  const given = rows.reduce((s,r) => s+r.amount, 0);
  return { base:R, rows, given, active:R-given, pctTotal: Math.round(100*rows.reduce((s,r) => s+(r.pct||0), 0))/100 };
}

/* ── fn2EnvAcc ── */
function fn2EnvAcc(envs, X, months, balById){
  const out = {};
  (envs||[]).forEach(e => {
    if(e.kind==='account'){ const b = balById && balById[e.account_id]; out[e.id] = b ? Math.round(Number(b.bal)||0) : 0; return; }
    if(e.kind!=='keep'){ out[e.id] = null; return; }
    const put = _finEnvPuts(e, months).reduce((s,p) => s+p.a, 0);
    const since = _finEnvSince(e), nm = _fn2Cat0(_fn2EnvCat(e));
    let spent = 0; (X.ops||[]).forEach(o => { if(!o || o.voided_at || o.kind!=='expense' || finIsDistOut(o)) return;
      if(_fn2Cat0(o.category)!==nm || _fn2D(o) < since) return;
      spent += Math.round(Number(o.amount)||0) - (_finEnvFund().byAccPaid.get(o)||0); });   // покрытое конвертом счёта — не отсюда
    out[e.id] = put - spent;
  });
  return out;
}

/* ── fn2MonthOps ── */
function fn2MonthOps(ops, P, today){
  const cut = (today && today<P.to) ? today : P.to;
  return (ops||[]).filter(o => o && !o.voided_at && Math.round(Number(o.amount)||0)>0 && _fn2D(o)>=P.from && _fn2D(o)<=cut);
}

/* ── fn2Projects ── */
function fn2Projects(X, P, projects, today){
  const byId = {}, own = agOwnIds(); (projects||[]).forEach(p => { if(p && p.id!=null) byId[String(p.id)] = p; });      // свой проект агентства — не среди клиентских
  const rows = {}, order = [];
  const row = (id) => { const k = String(id); if(!rows[k]){ const p = byId[k];
    rows[k] = { id:k, name:(p&&p.name)||'Проект', mrr:Math.round(Number(p&&p.mrr)||0), gross:0, refund:0, advance:0, spent:0, n:0 }; order.push(k); }
    return rows[k]; };
  (projects||[]).forEach(p => { if(p && p.id!=null && !own.has(String(p.id)) && !AG_ARCHIVED_ST[String(p.status||'')]) row(p.id); });
  fn2MonthOps(X.ops, P, today).forEach(o => { if(o.project_id==null || own.has(String(o.project_id))) return;
    const r = row(o.project_id), a = Math.round(Number(o.amount)||0);
    if(o.kind==='income'||o.kind==='prepay'){ r.gross += a; r.n++; if(o.kind==='prepay') r.advance += a; }
    else if(o.kind==='refund_out'){ r.refund += a; r.n++; }
    else if(o.kind==='expense'){ r.spent += a; r.n++; } });
  return order.map(k => { const r = rows[k]; r.got = r.gross - r.refund; r.profit = r.got - r.spent;
    r.margin = r.got>0 ? Math.round(100*r.profit/r.got) : null; return r; });
}

/* ── fn2Win ── */
function fn2Win(P, today, opsTo){
  const t = today||finToday(), base = P.from < _fn2Mon(t) ? P.from : _fn2Mon(t);
  const hz = _fn2MonEnd(finPlus(t,31)), to = P.to > hz ? P.to : hz;
  return { from:_fn2AddMon(base, -FN2_TAIL), to, opsTo: opsTo||to, floor:P.from };
}

/* ── _fn2Born ── */
function _fn2Born(p, floor){
  if(p.starts_on) return _fn2Mon(p.starts_on);
  if(p.every==='once' && p.due_date) return _fn2Mon(p.due_date);
  const c = p.created_at ? new Date(p.created_at) : null;
  return (c && !isNaN(c)) ? _fn2Mon(_finS(c)) : floor;
}

/* ── fn2Alloc ── */
function fn2Alloc(plans, ops, W){
  const live = (plans||[]).filter(p => p && !p.archived_at);
  const prev = finPlanLinks(live).prev, root = p => { for(let q; (q = prev[p.id]); ) p = q; return p; };
  const items = finPlanBoard(live, ops||[], { from:W.from, to:W.to }).items.map(i => { const p = i.plan||{}, j = Object.assign({}, i);
      j.born = _fn2Born(p, W.floor); j.since = _fn2Born(root(p), W.floor);   // since — с какого месяца действует весь платёж, а не строка с новой суммой
      j.key = i.flow==='in' ? (p.project_id!=null ? 'p:'+p.project_id : null) : (i.flow==='out' && _fn2Cat0(p.category) ? 'c:'+_fn2Cat0(p.category) : null);
      j.need = Math.max(0, i.amount - i.paid); j.take = 0; return j; })
    .filter(j => j.date>=j.born)
    .sort((a,b) => String(a.date).localeCompare(String(b.date)) || String(a.title).localeCompare(String(b.title)));
  /* Деньги платят план только с месяца, когда план начал действовать: иначе осенние оплаты
     «закрыли» бы декабрьский план, заведённый в декабре. Строка с новой суммой — продолжение прежней: оплата
     28 декабря за январь её закрывает. */
  const born = {}; items.forEach(i => { if(i.key && (!born[i.key] || i.since<born[i.key])) born[i.key] = i.since; });
  const src = [], neg = {}, adv = {};
  const pById = {}; (plans||[]).forEach(p => { if(p && p.id) pById[p.id] = p; });
  (ops||[]).forEach(o => { if(!o || o.voided_at || finIsDistOut(o)) return;
    if(o.plan_id && (!pById[o.plan_id] || _finPlanLinkOk(pById[o.plan_id], o.kind))) return;   // засчитана планом — не раздаём второй раз
    const d = _fn2D(o), a = Math.round(Number(o.amount)||0); if(d<W.from || d>W.opsTo || !(a>0)) return;
    const k = o.kind==='expense' ? (_fn2Cat0(o.category) ? 'c:'+_fn2Cat0(o.category) : null) : (o.project_id!=null ? 'p:'+o.project_id : null);
    if(!k || !born[k] || d<born[k]) return;
    if(o.kind==='income' && o.project_id!=null) src.push({ o, d, rem:a, key:k });
    else if(o.kind==='refund_out' && o.project_id!=null) neg[k] = (neg[k]||0) + a;
    else if(o.kind==='prepay' && o.project_id!=null) adv[k] = (adv[k]||0) + a;
    else if(o.kind==='expense') src.push({ o, d, rem:a, key:k }); });
  src.sort((a,b) => a.d.localeCompare(b.d));
  const parts = new Map(), give = (s, i, a) => { s.rem -= a; i.take += a;
    if(!parts.has(s.o)) parts.set(s.o, []); parts.get(s.o).push({ i, a }); };
  /* Возврат сперва гасит аванс (его и возвращают), и только остаток — регулярные оплаты */
  Object.keys(neg).forEach(k => { neg[k] = Math.max(0, neg[k] - (adv[k]||0)); });
  /* Точная сумма — только где не было возвратов: вернули часть такой оплаты — план уже не закрыт ею целиком */
  src.forEach(s => { if(neg[s.key]>0) return; const i = items.filter(x => x.key===s.key && x.born<=s.d && x.take===0 && x.need===s.rem)[0]; if(i) give(s, i, s.rem); });
  const keys = {}; src.forEach(s => { keys[s.key] = 1; });
  Object.keys(keys).forEach(k => {
    const ss = src.filter(s => s.key===k);
    let cap = ss.reduce((t,s) => t+s.rem, 0) - (neg[k]||0);
    items.filter(i => i.key===k).forEach(i => { let want = Math.min(i.need - i.take, cap);
      for(const s of ss){ if(want<=0) break; if(s.rem<=0 || s.d<i.since) continue; const a = Math.min(want, s.rem); give(s, i, a); want -= a; cap -= a; } }); });
  items.forEach(i => { i.left = i.need - i.take; i.paid += i.take; });
  const out = [];
  (ops||[]).forEach(o => { const ps = parts.get(o); if(!ps){ out.push(o); return; }
    let rest = Math.round(Number(o.amount)||0);
    ps.forEach((p,n) => { rest -= p.a; out.push(Object.assign({}, o, { id:o.id+'~'+n, amount:p.a, plan_id:p.i.planId, plan_period:p.i.period })); });
    if(rest>0) out.push(Object.assign({}, o, { amount:rest })); });
  return { items, ops:out };
}

/* ── fn2Plans ── */
function fn2Plans(plans, ops, P, today){
  return fn2Alloc(plans, ops, fn2Win(P, today)).items.filter(i => i.date>=P.from && i.date<=P.to);
}

/* ── fn2Debtors ── */
function fn2Debtors(plans, ops, P, view){
  const cut = finPlus(view,-1), end = cut < P.to ? cut : P.to, past = view > P.to;
  /* Деньги — по сегодня включительно (оплата, записанная сегодня, долг гасит); для прошлого
     месяца — на его конец, и с отметкой плана, и без неё одинаково. */
  const base = past ? (ops||[]).filter(o => !o || !o.plan_id || _fn2D(o)<=P.to) : ops;
  return fn2Alloc(plans, base, fn2Win(P, view, past ? P.to : view)).items.filter(i => i.flow==='in' && i.left>0 && i.date<=end)
    .map(i => ({ planId:i.planId, period:i.period, title:i.title, projectId:(i.plan&&i.plan.project_id!=null)?String(i.plan.project_id):null,
      date:i.date, left:i.left, prior: i.date<P.from, days: Math.max(1, Math.round((_finD(view)-_finD(i.date))/864e5)) }));
}

/* ── finRunway ── */
function finRunway(startBal, events){
  /* В один день сначала уходит, потом приходит. Обратный порядок сделал бы
     «свободно» больше на ровном месте: в жизни зарплата уходит утром, а
     оплата клиента приходит вечером — и наоборот тоже бывает, но ошибаться
     здесь можно только в сторону осторожности. */
  const ev=(events||[]).filter(e=>e&&e.date).slice()
    .sort((a,b)=>String(a.date).localeCompare(String(b.date))||((Number(a.delta)||0)-(Number(b.delta)||0)));
  let bal=Math.round(Number(startBal)||0), min=bal, minDate=null, gapDate=null, gapAmt=0;
  const days=[];
  ev.forEach(e=>{ bal+=Math.round(Number(e.delta)||0);
    days.push({date:e.date, label:e.label||'', key:e.key||'', delta:e.delta, bal:bal});
    if(bal<min){ min=bal; minDate=e.date; }
    if(bal<0 && gapDate===null){ gapDate=e.date; gapAmt=-bal; } });
  return { days, end:bal, min, minDate, gapDate, gapAmt, safeNow: Math.max(0, Math.min(...[Math.round(Number(startBal)||0)].concat(days.map(d=>d.bal)))) };
}

/* ── fn2Late ── */
function fn2Late(plans, ops, W, t){
  const y = finPlus(t,-1), live = (plans||[]).filter(p => p && !p.archived_at && p.flow==='out'); if(!live.length) return [];
  return finPlanBoard(live.filter(p => p.every!=='once'), ops, { from:W.from, to:y }).items.filter(i => i.date>=_fn2Born(i.plan||{}, W.floor))
    .concat(...live.filter(p => p.every==='once' && p.due_date && String(p.due_date).slice(0,10)<t).map(p => { const d = String(p.due_date).slice(0,10); return finPlanBoard([p], ops, { from:d, to:d }).items; }))
    .filter(i => i.left>0).sort((a,b) => String(a.date).localeCompare(String(b.date)));
}

/* ── finFree ── */
function finFree(accounts,ops,plans,opt){
  opt=opt||{};
  const today=opt.today||finToday();
  const to=opt.to||finPlus(today,30);
  const m=finMath(accounts,ops,{asOf:today});
  const board=finPlanBoard(plans,ops,{from:today,to:to});
  /* Просроченный неоплаченный платёж никуда не делся: его отдадут, значит он уходит сегодня. Раньше на следующий день после
     срока он выпадал, и «свободно» росло на его сумму. Просроченные поступления не добавляем — на них не рассчитываем. */
  const late=(opt.late||[]).filter(i=>i.flow==='out'&&i.left>0&&i.date<today);
  if(late.length){ board.items=late.concat(board.items); board.openOut+=late.reduce((a,i)=>a+i.left,0); }
  const due=board.items.filter(i=>i.left>0);
  /* Оборотные меняет не всякая операция: расход с резервного счёта их не
     трогает, а перевод между двумя рабочими счетами не меняет ничего. */
  /* Отложенным считается и резерв, и фонд благотворительности: с обоих на
     текущее не тратят, и расход с них оборотные не уменьшает. */
  const res={}; (accounts||[]).forEach(a=>{ if(a&&a.id) res[a.id]=!!a.is_reserve||a.purpose==='charity'; });
  const workDelta=o=>{ const K=FIN_KINDS[o.kind]; if(!K) return 0;
    const amt=Math.round(Number(o.amount)||0); if(!(amt>0)) return 0;
    if(o.kind==='transfer') return (res[o.account_id]?0:-amt)+(res[o.account_to]?0:amt);
    return res[o.account_id]?0:K.money*amt; };
  /* Операция, записанная будущей датой, в остаток на сегодня не входит — но
     деньги по ней уже расписаны, и в прогоне она обязана быть. Иначе платёж,
     занесённый заранее, делал бы «свободно» больше на свою сумму. */
  const fut=(ops||[]).filter(o=>o&&!o.voided_at&&String(o.op_date||'')>today&&String(o.op_date||'')<=to)
    .map(o=>({ date:String(o.op_date).slice(0,10), delta:workDelta(o), key:'op:'+o.id,
      label:((FIN_KINDS[o.kind]||{}).l||'операция') })).filter(e=>e.delta!==0);
  const ev=due.map(i=>({ date:i.date<today?today:i.date, delta:(i.flow==='out'?-1:1)*i.left, label:i.title,
    key:'plan:'+i.planId+'|'+i.period })).concat(fut);
  const r=finRunway(m.working,ev);
  /* Второе число — на случай, если не заплатит никто: столько можно тратить
     без единого ожидаемого поступления. Между ними и живёт вся тревога. */
  const rSolo=finRunway(m.working,ev.filter(e=>e.delta<0));
  const dependsOn=due.filter(i=>i.flow==='in').map(i=>({ title:i.title, date:i.date, amount:i.left }));
  /* Оборотные считаются как «всего минус резерв», и если резерв ушёл в
     минус, они оказываются больше всей кассы. Арифметика верна, читается
     как бессмыслица: «свободно 22 млн» при «есть 15 млн». Ограничиваем
     тем, что реально есть, — и говорим, почему. */
  const cap=v=>Math.max(0,Math.min(v,Math.max(0,m.total)));
  return {
    today, to,
    total:m.total, working:m.working, reserve:m.reserve, resNeg:m.reserve<0,
    free:cap(r.safeNow), freeSolo:cap(rSolo.safeNow),
    end:r.end, min:r.min, minDate:r.minDate, gapDate:r.gapDate, gapAmt:r.gapAmt,
    outSum:board.openOut, inSum:board.openIn,
    dependsOn, days:r.days, board, m
  };
}

/* ── fn2EnvAside ── */
function fn2EnvAside(envs, acc, accounts){
  const keep = (envs||[]).reduce((s,e) => s + (e.kind==='keep' ? Math.max(0, acc[e.id]||0) : 0), 0);
  const seen = {}, byId = {}; (accounts||[]).forEach(a => { if(a && a.id) byId[a.id] = a; });
  const onAcc = (envs||[]).reduce((s,e) => { if(e.kind!=='account' || seen[e.account_id]) return s; seen[e.account_id] = 1;
    const a = byId[e.account_id]; if(!a || a.is_reserve || a.purpose==='charity') return s; return s + Math.max(0, acc[e.id]||0); }, 0);
  return { keep, onAcc, total: keep + onAcc };
}

/* ── finOwnerBoard ── */
function finOwnerBoard(owners, ops, profit){
  const list=(owners||[]).filter(o=>o&&o.id&&!o.archived_at).slice()
    .sort((a,b)=>((a.sort||0)-(b.sort||0))||String(a.name||'').localeCompare(String(b.name||'')));
  const byId={};
  list.forEach(o=>{ byId[o.id]={ src:o, id:o.id, name:o.name||'—', role:o.role_title||'Партнёр',
    color:o.color||'', avatar:o.avatar_url||'', pct:Number(o.share_pct)||0,
    inSum:0, outSum:0, due:0, fair:0, skew:0, saldo:0, n:0 }; });
  let lostIn=0, lostOut=0, totalOut=0, totalIn=0;
  (ops||[]).forEach(op=>{
    if(!op||op.voided_at) return;
    if(op.kind!=='owner_in'&&op.kind!=='owner_out') return;
    const amt=Math.round(Number(op.amount)||0); if(!(amt>0)) return;
    const r=byId[op.owner_id];
    if(op.kind==='owner_in') totalIn+=amt; else totalOut+=amt;
    /* Операция без владельца в лицевые счета не попадает, но и не теряется:
       она видна отдельной строкой «не разнесено», иначе сумма по партнёрам
       молча разошлась бы с журналом. */
    if(!r){ if(op.kind==='owner_in') lostIn+=amt; else lostOut+=amt; return; }
    if(op.kind==='owner_in') r.inSum+=amt; else r.outSum+=amt;
    r.n++;
  });
  const pctSum=list.reduce((s,o)=>s+(Number(o.share_pct)||0),0);
  const P=Math.round(Number(profit)||0);
  list.forEach(o=>{ const r=byId[o.id];
    r.due  = Math.round(P*r.pct/100);
    r.fair = Math.round(totalOut*r.pct/100);
    r.skew = r.outSum-r.fair;
    r.saldo= r.inSum+r.due-r.outSum; });
  const rows=list.map(o=>byId[o.id]);
  const worst=rows.slice().sort((a,b)=>b.skew-a.skew)[0]||null;
  const best =rows.slice().sort((a,b)=>a.skew-b.skew)[0]||null;
  return { rows, byId, pctSum, profit:P, totalIn, totalOut, lostIn, lostOut,
    pctOk: rows.length===0 || Math.abs(pctSum-100)<0.05,
    skewTop: (worst&&best&&worst.id!==best.id&&worst.skew>0)?{ over:worst, under:best, amount:worst.skew }:null };
}

/* ── finReserveMath ── */
function finReserveMath(accounts, ops, cfg, opt){
  opt=opt||{}; cfg=cfg||{};
  const from=opt.from||null, to=opt.to||null, today=opt.today||finToday();
  const pct=Number(cfg.reserve_pct)||0;
  const targetMonths=(cfg.reserve_target_months==null)?3:Number(cfg.reserve_target_months);
  const res={}; const resIds=[];
  (accounts||[]).forEach(a=>{ if(a&&a.id){ res[a.id]=!!a.is_reserve; if(a.is_reserve) resIds.push(a.id); } });
  const live=(ops||[]).filter(o=>o&&!o.voided_at&&Math.round(Number(o.amount)||0)>0
    && String(o.op_date||'').slice(0,10)<=today);
  const m=finMath(accounts,ops,{asOf:today});
  const balance=m.reserve;

  const inPer=o=>{ const d=String(o.op_date||'').slice(0,10);
    return (!from||d>=from)&&(!to||d<=to); };
  let periodIn=0, saved=0, spent=0;
  live.filter(inPer).forEach(o=>{
    const amt=Math.round(Number(o.amount)||0);
    if(o.kind==='income'||o.kind==='prepay') periodIn+=amt;
    if(o.kind==='transfer'){
      if(!res[o.account_id] && res[o.account_to]) saved+=amt;
      if(res[o.account_id] && !res[o.account_to]) spent+=amt;
    } else if(res[o.account_id] && (FIN_KINDS[o.kind]||{}).money<0) spent+=amt;
  });
  /* База отчисления — остаток месяца, тот же, что и в шаге «Распределение»:
     приход минус расход. Раньше процент брался с поступлений, и получалось
     два разных правила под одним числом — «отложить 10% с прихода» и
     «отдать 10% остатка в резерв». В месяц, где потратили всё, первое
     требовало отложить с денег, которых уже нет. */
  const per=(from&&to) ? finMonthMath(ops,{from:from,to:to},{today:today})
                       : { income:periodIn, expense:0, rest:periodIn, distBase:periodIn };
  const base=Math.max(0,per.distBase);
  const shouldSave=Math.round(base*pct/100);
  const owe=Math.max(0,shouldSave-saved);

  /* Средний месячный расход по полным месяцам. Незакрытый месяц выкидываем:
     первого числа он показал бы расход почти в ноль и «запас на сто лет». */
  const byMon={}, offWork={};
  (accounts||[]).forEach(a=>{ if(a&&a.id&&(a.is_reserve||a.purpose==='charity')) offWork[a.id]=1; });
  live.forEach(o=>{ const K=FIN_KINDS[o.kind]; if(!K) return;
    const amt=Math.round(Number(o.amount)||0);
    /* запас — в месяцах трат оборотных денег: трата из конверта на отдельном счёте (фонд, резерв) их не
       тратит, а из конверта «на обороте» — тратит, она в среднем остаётся */
    let e=finIsDistOut(o) ? 0 : K.exp*(amt-(offWork[o.account_id] ? finEnvPaid(o) : 0)); if(o.kind==='loan_repay') e+=Math.round(Number(o.interest)||0);
    if(e<=0) return;
    const k=String(o.op_date||'').slice(0,7); byMon[k]=(byMon[k]||0)+e; });
  const curMon=String(today).slice(0,7);
  const full=Object.keys(byMon).filter(k=>k<curMon).sort();
  const use=full.slice(-6);
  const avg=use.length?Math.round(use.reduce((s,k)=>s+byMon[k],0)/use.length):null;
  const covers=(avg&&avg>0)?Math.round(balance/avg*10)/10:null;
  const target=(avg&&avg>0)?Math.round(avg*targetMonths):null;
  const progress=(target&&target>0)?Math.min(999,Math.round(100*balance/target)):null;

  return { pct, targetMonths, balance, accounts:resIds, base, periodOut:per.expense,
    periodIn, shouldSave, saved, owe, spent,
    avgExpense:avg, monthsUsed:use.length, covers, target, progress,
    gap: (target!=null)?Math.max(0,target-balance):null };
}

/* ── fn2Runway ── */
function fn2Runway(working, avg){
  if(!(avg>0)) return null;
  if(!(working>0)) return { months:0, none:true };
  return { months: Math.round(10*working/avg)/10, none:false };
}

export { FIN_KINDS, finToday, finPlus, _finD, _finS, _fn2Mon, _fn2MonEnd, _fn2AddMon, _fn2D, _fn2Cat, _fn2Cat0, _fn2EnvCat,
  finPlanDates, finPlanBoard, finMath, finIsDistOut, finEnvPaid, finEnvGiven, finMonthMath, finMonthClosed,
  fn2EnvMath, fn2EnvAcc, fn2EnvAside, fn2Projects, fn2Plans, fn2Debtors, fn2Alloc, fn2Win, finFree, fn2Late, _finEnvPuts, _finEnvFund,
  finOwnerBoard, finReserveMath, fn2Runway, _finEnvDay };
