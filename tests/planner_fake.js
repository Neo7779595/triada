/* Память вместо базы для проб Планёрки: те же правила, что в миграции
   20261210235000_planner_core (дата выполнения — по колонке «готово»,
   из «готово» в «готово» дата не меняется, снятие пометки — не сделано).
   Подключается в пробе через page.evaluate(fs.readFileSync(...)). */
// память вместо базы: те же правила, что в миграции (дата выполнения по колонке «готово»)
window.__plFake = function(seed){
  const db={cols:[],cats:[],tasks:[],moves:[],logs:[]}; let n=0; const id=()=>'id'+(++n);
  const now=()=>new Date(window.__plNow||Date.now()).toISOString();
  const clone=x=>JSON.parse(JSON.stringify(x));
  /* ключи объекта — как отдаёт jsonb: короче раньше, при равной длине — по алфавиту ({id,title,done} → {id,done,title}) */
  const jb=o=>o&&typeof o==='object'&&!Array.isArray(o)?Object.keys(o).sort((a,b)=>a.length-b.length||(a<b?-1:a>b?1:0)).reduce((r,k)=>(r[k]=o[k],r),{}):o;
  const jbTask=t=>{ if(Array.isArray(t.subtasks)) t.subtasks=t.subtasks.map(jb); return t; };
  const colOf=cid=>db.cols.find(c=>c.id===cid);
  window.__plDB=db; window.__plCalls=[];
  const io={
    async load(){ window.__plCalls.push(['load']); db.tasks.forEach(jbTask); return clone({cols:db.cols,cats:db.cats,tasks:db.tasks,logs:db.logs}); },
    /* таймер — как planner_timer_start / stop: время ставит «база», один идущий, конец ≤ план и 16 ч */
    async timerStart(tid,kind,planned){ window.__plCalls.push(['timerStart',tid,kind,planned]); const t=db.tasks.find(x=>x.id===tid);
      if(!t) throw new Error('planner_task_not_yours'); if(t.completed_at) throw new Error('planner_task_done');
      const end=l=>{ const s=new Date(l.started_at).getTime(), n=new Date(now()).getTime(); return new Date(Math.min(n,s+(l.planned_min||960)*6e4,s+16*36e5)).toISOString(); };
      db.logs.filter(l=>!l.ended_at).forEach(l=>{ l.ended_at=end(l); });
      const l={id:id(),task_id:tid,kind:kind||'timer',planned_min:planned==null?null:planned,started_at:now(),ended_at:null}; db.logs.push(l); return clone(l); },
    /* своя запись времени — удалить (planner_time_logs_own_delete) */
    async delLog(lid){ window.__plCalls.push(['delLog',lid]); db.logs=db.logs.filter(l=>l.id!==lid); },
    async timerStop(lid){ window.__plCalls.push(['timerStop',lid]); const l=db.logs.find(x=>!x.ended_at&&x.id===lid); if(!l) return null;
      const s=new Date(l.started_at).getTime(), n=new Date(now()).getTime(); l.ended_at=new Date(Math.min(n,s+(l.planned_min||960)*6e4,s+16*36e5)).toISOString(); return clone(l); },
    async bootstrap(t){ window.__plCalls.push(['bootstrap',t]);
      if(!db.cols.some(c=>c.kind==='inbox')){
        const names={gtd:['Следующие','Жду','Когда-нибудь','Готово'],time:['Сегодня','На неделе','Позже','Готово']}[t]||['Сегодня','В работе','Готово'];
        db.cols.push({id:id(),kind:'inbox',name:'Входящие',idx:0,is_done:false,color:'#8A8FFF',icon:null,wip_limit:null,automations:[],gates:[],stale_days:null,done_days:null,created_at:now()});
        names.forEach((nm,i)=>db.cols.push({id:id(),kind:'custom',name:nm,idx:i+1,is_done:i===names.length-1,color:i===names.length-1?'#43D88C':null,icon:null,wip_limit:null,automations:[],gates:[],stale_days:null,done_days:null,created_at:now()}));
        if(!db.cats.length) [['Семья','👨‍👩‍👧','#F2785C'],['Карьера','💼','#6AA9FF'],['Здоровье','🏃','#43D88C'],['Финансы','💰','#E3B567'],['Учёба','📚','#8A8FFF'],['Отдых','🌴','#37E6C8']]
          .forEach((c,i)=>db.cats.push({id:id(),name:c[0],emoji:c[1],color:c[2],idx:i,archived_at:null,created_at:now()}));
      } return clone(db.cols); },
    async addTask(r){ window.__plCalls.push(['addTask',clone(r)]); const c=colOf(r.column_id); if(!c) throw new Error('planner_column_not_yours');
      const t=Object.assign({id:id(),category_id:null,description:null,subtasks:[],links:[],due_date:null,due_time:null,priority:null,difficulty:null,pos:0},r,{created_at:now(),column_since:now(),completed_at:c.is_done?now():null});
      jbTask(t); db.tasks.push(t); db.moves.push({task_id:t.id,from_column:null,to_column:t.column_id,at:now()}); return clone(t); },
    async updTask(i,p){ window.__plCalls.push(['updTask',i,clone(p)]); const t=db.tasks.find(x=>x.id===i); if(!t) throw new Error('not found');
      const was=colOf(t.column_id); Object.assign(t,p); jbTask(t); t._touched=true;        // как updated_at ≠ created_at в базе
      const wasDone=!!t.completed_at;
      if(p.column_id && p.column_id!==was.id){ const c=colOf(t.column_id); t.column_since=now(); t.completed_at=c.is_done?((was.is_done&&t.completed_at)?t.completed_at:now()):null;
        db.moves.push({task_id:t.id,from_column:was.id,to_column:t.column_id,at:now()}); }
      if(!wasDone && t.completed_at) db.logs.filter(l=>l.task_id===t.id&&!l.ended_at).forEach(l=>{ const s=new Date(l.started_at).getTime(), n=new Date(now()).getTime();
        l.ended_at=new Date(Math.max(s,Math.min(n,s+(l.planned_min||960)*6e4,s+16*36e5))).toISOString(); });   // как planner_tasks_timer_stop
      /* повтор — как триггер planner_tasks_recur (упрощённо: каждый день / по будням / по дням недели) */
      if(!wasDone && t.completed_at && t.recur && t.due_date && !(t.recur_next && db.tasks.some(x=>x.id===t.recur_next))){
        const today=window.__plToday||'2026-12-10', base=t.due_date>today?t.due_date:today, r=t.recur, e=r.every||1;
        const D=x=>new Date(x+'T12:00:00'), K=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
        let d=D(base), nx=null;
        for(let i=0;i<800&&!nx;i++){ d.setDate(d.getDate()+1); const iso=((d.getDay()+6)%7)+1;
          if(r.freq==='daily'&&Math.round((d-D(t.due_date))/864e5)%e===0) nx=K(d);
          if(r.freq==='weekdays'&&iso<=5) nx=K(d);
          if(r.freq==='weekly'&&(r.days||[]).indexOf(iso)>=0) nx=K(d); }
        if(nx && (!r.until || nx<=r.until)){
          const col=(!was.is_done&&was.id)||db.cols.find(c=>c.kind==='inbox').id, ts=now();
          const n={id:id(),owner_id:t.owner_id,column_id:col,category_id:t.category_id,title:t.title,description:t.description,
            subtasks:(t.subtasks||[]).map(x=>Object.assign({},x,{done:false})),links:t.links||[],due_date:nx,due_time:t.due_time,priority:t.priority,
            difficulty:t.difficulty,recur:t.recur,recur_next:null,my_day:null,my_day_pos:0,pos:-1e6,created_at:ts,updated_at:ts,column_since:ts,completed_at:null};
          db.tasks.push(n); t.recur_next=n.id; }
      } else if(wasDone && !t.completed_at && t.recur_next){
        const n=db.tasks.find(x=>x.id===t.recur_next);
        if(n && !n.completed_at && !n._touched) db.tasks=db.tasks.filter(x=>x!==n);
        if(!db.tasks.some(x=>x.id===t.recur_next)) t.recur_next=null;
      }
      return clone(t); },
    async delTask(i){ window.__plCalls.push(['delTask',i]); db.tasks=db.tasks.filter(x=>x.id!==i); },
    async addCol(r){ window.__plCalls.push(['addCol',clone(r)]); if(db.cols.length>=20) throw new Error('planner_too_many_columns');
      const c=Object.assign({id:id(),kind:'custom',is_done:false,color:null,icon:null,wip_limit:null,automations:[],gates:[],stale_days:null,done_days:null,created_at:now()},r); db.cols.push(c); return clone(c); },
    async updCol(i,p){ window.__plCalls.push(['updCol',i,clone(p)]); const c=colOf(i); Object.assign(c,p);
      if('is_done' in p) db.tasks.filter(t=>t.column_id===i).forEach(t=>{ t.completed_at=c.is_done?(t.completed_at||t.column_since):null; });
      return clone(c); },
    async delCol(i,tg){ window.__plCalls.push(['delCol',i,tg]); const inbox=db.cols.find(c=>c.kind==='inbox'); const to=colOf(tg||inbox.id);
      db.tasks.filter(t=>t.column_id===i).forEach(t=>{ const was=colOf(i); t.column_id=to.id; t.column_since=now(); t.completed_at=to.is_done?((was.is_done&&t.completed_at)?t.completed_at:now()):null; });
      db.cols=db.cols.filter(c=>c.id!==i); },
    async reorderCols(ids){ window.__plCalls.push(['reorderCols',ids.slice()]); ids.forEach((x,k)=>{ const c=colOf(x); c.idx=c.kind==='inbox'?0:k; }); return clone(db.cols); },
    async addCat(r){ window.__plCalls.push(['addCat',clone(r)]); if(db.cats.some(c=>!c.archived_at&&c.name.toLowerCase()===r.name.toLowerCase())) throw new Error('duplicate key value violates unique constraint "planner_categories_name"');
      const c=Object.assign({id:id(),archived_at:null,created_at:now()},r); db.cats.push(c); return clone(c); },
    async updCat(i,p){ window.__plCalls.push(['updCat',i,clone(p)]); const c=db.cats.find(x=>x.id===i); Object.assign(c,p); return clone(c); },
    async delCat(i){ window.__plCalls.push(['delCat',i]); db.cats=db.cats.filter(c=>c.id!==i); db.tasks.forEach(t=>{ if(t.category_id===i) t.category_id=null; }); },
    /* откуда задача пришла в колонку (последний перенос) — как select из planner_task_moves */
    async task(id){ window.__plCalls.push(['task',id]); const t=db.tasks.find(x=>x.id===id); return t?clone(t):null; },
    async lastFrom(tid,cid){ window.__plCalls.push(['lastFrom',tid,cid]); const m=db.moves.filter(x=>x.task_id===tid&&x.to_column===cid); return m.length?m[m.length-1].from_column:null; },
    /* рабочие задачи — как запрос к project_tasks: свои (исполнитель или в составе), не сделанные, срок не позже сегодня, проект не в архиве */
    async work(uid,today){ window.__plCalls.push(['work',uid,today]); if(window.__plWorkErr) throw new Error(window.__plWorkErr);
      return clone((window.__plWork||[]).filter(r=>(r.assignee_id===uid||(Array.isArray(r.assignees)&&r.assignees.indexOf(uid)>=0))
        &&r.status!=='done'&&r.due_date&&r.due_date<=today&&!(r.projects&&['done','archived','closed'].indexOf(r.projects.status)>=0))); },
    /* сводка в Telegram — как planner_tg_state / planner_tg_set: состояние в window.__plTg
       ({linked, on, tail, linked_at, reason}); __plTgFail — отказ базы, __plTgWait — медленный ответ (мс) */
    async tgState(){ window.__plCalls.push(['tgState']); if(window.__plTgWait) await new Promise(z=>setTimeout(z,window.__plTgWait));
      if(window.__plTgFail) throw new Error(window.__plTgFail); return clone(window.__plTg||{linked:false,on:false}); },
    async tgSet(on){ window.__plCalls.push(['tgSet',on]); if(window.__plTgWait) await new Promise(z=>setTimeout(z,window.__plTgWait));
      if(window.__plTgFail) throw new Error(window.__plTgFail); const st=window.__plTg||(window.__plTg={linked:false,on:false});
      if(on&&!st.linked) throw new Error('planner_tg_not_linked'); st.on=!!on&&st.linked&&!st.blocked; st.reason=(on&&st.blocked)||null; return clone(st); },
    async reorderCats(ids){ window.__plCalls.push(['reorderCats',ids.slice()]); ids.forEach((x,k)=>{ db.cats.find(c=>c.id===x).idx=k; }); return clone(db.cats); }
  };
  Object.assign(PL_IO, io);                                              // кабинет ходит в базу только через PL_IO
  return io;
};
