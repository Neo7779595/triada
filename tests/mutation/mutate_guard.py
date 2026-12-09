#!/usr/bin/env python3
# Мутационная проверка probe_guard + probe_kpimath + probe_dlmath:
# каждый дефект возвращается в index.html, проба обязана покраснеть.
# Зелёная проба на внесённом дефекте означает, что она ничего не проверяет.
import io, pathlib, subprocess, sys

ROOT = pathlib.Path(__file__).resolve().parents[2]  # корень репозитория

IDX = str(ROOT / 'index.html')

M = [
 # ── экранирование внутри JS-строки ──
 ('апостроф в JS-строке снова не экранируется',
  "const _ddJ=v=>String(v==null?'':v).replace(/\\\\/g,'\\\\\\\\').replace(/'/g,\"\\\\'\")",
  "const _ddJ=v=>String(v==null?'':v)"),
 ('обратный слэш экранируется после апострофа',
  "const _ddJ=v=>String(v==null?'':v).replace(/\\\\/g,'\\\\\\\\').replace(/'/g,\"\\\\'\")",
  "const _ddJ=v=>String(v==null?'':v).replace(/'/g,\"\\\\'\").replace(/\\\\/g,'\\\\\\\\')"),
 ('пустое значение снова печатается словом',
  "const _ddJ=v=>String(v==null?'':v)", "const _ddJ=v=>String(v)"),
 ('угловые скобки в JS-строке перестали закрываться',
  "const _ddJ=v=>String(v==null?'':v).replace(/\\\\/g,'\\\\\\\\').replace(/'/g,\"\\\\'\").replace(/&/g,'&amp;').replace(/\"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');",
  "const _ddJ=v=>String(v==null?'':v).replace(/\\\\/g,'\\\\\\\\').replace(/'/g,\"\\\\'\").replace(/&/g,'&amp;').replace(/\"/g,'&quot;');"),
 # ── экранирование в атрибуте ──
 ('кавычки в атрибуте снова не экранируются',
  "const _ddH=v=>String(v==null?'':v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/\"/g,'&quot;').replace(/'/g,'&#39;');",
  "const _ddH=v=>String(v==null?'':v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');"),
 ('undefined снова печатается словом',
  "const _ddH=v=>String(v==null?'':v).replace(/&/g,'&amp;')",
  "const _ddH=v=>String(v).replace(/&/g,'&amp;')"),
 # ── старый отчёт ──
 ('открытие старого отчёта снова обнуляет охват',
  "  if(!_noRows){ m.reels_count=reels.length; m.reels_views=rv; m.reels_reach=rr; }\n  else { rv=N(m.reels_views)||0; rr=N(m.reels_reach)||0; }",
  "  m.reels_count=reels.length; m.reels_views=rv; m.reels_reach=rr;"),
 ('признак «мигрированный отчёт» смотрит только на рилсы',
  "  const _noRows = (reels.length===0 && posts.length===0);",
  "  const _noRows = (reels.length===0);"),
 ('ставки старого отчёта снова стираются',
  "  else if(((_smmCur.reels||[]).length + (_smmCur.posts||[]).length) > 0){ m.er=m.lr=m.tr=m.shr=m.sr=null; }",
  "  else { m.er=m.lr=m.tr=m.shr=m.sr=null; }"),
 ('публикация без охвата держит прежнее число',
  "  else if(((_smmCur.reels||[]).length + (_smmCur.posts||[]).length) > 0){ m.er=m.lr=m.tr=m.shr=m.sr=null; }",
  "  else if(false){ m.er=m.lr=m.tr=m.shr=m.sr=null; }"),
 # ── охват и просмотры ──
 ('посты снова теряются в итоговом охвате',
  "  return (+m.reels_reach||0)+(+m.stories_reach||0)+(+m.posts_reach||0); }",
  "  return (+m.reels_reach||0)+(+m.stories_reach||0); }"),
 ('заполненный итог перестал быть сильнее слагаемых',
  "  const t=Number(m.total_reach); if(isFinite(t)&&t>0) return t;",
  "  const t=Number(m.total_reach); if(false) return t;"),
 ('старые отчёты теряют просмотры сторис',
  "  const sv=(m.stories_views!=null)?(+m.stories_views||0):(+m.stories_reach||0);   // старые отчёты без сторис-просмотров",
  "  const sv=(+m.stories_views||0);"),
 # ── секунды в работе ──
 ('счётчик снова тикает у закрытой задачи',
  "  return _cycFinite(t.time_spent) + (t.status==='active' ? _cycRunSec(t.timer_started,now) : 0); }",
  "  return _cycFinite(t.time_spent) + _cycRunSec(t.timer_started,now); }"),
 ('битая дата таймера снова даёт NaN',
  "  const t=new Date(startedAt).getTime(); if(!isFinite(t)) return 0;",
  "  const t=new Date(startedAt).getTime();"),
 # ── агентские деньги ──
 ('MRR агентства снова показывается срезу по своим проектам',
  "  if (F.scoped) return { value:null, sample_size:0, confidence:null };\n  return { value: F.totalMrr,",
  "  return { value: F.totalMrr,"),
 ('маржа агентства снова показывается срезу',
  "  if (F.marginPct == null || F.scoped){     // срез по своим проектам агентской маржой не является",
  "  if (F.marginPct == null){"),
 ('месячный снимок снова пишет любой',
  "  if (!window.finSnapshotAllowed()) return false;   // через window — чтобы пробa могла проверить сам факт вызова", "  if (false) return false;"),
 ('правило снимка перестало смотреть на срез',
  "function finSnapshotAllowed(){ return !((typeof FINANCE!=='undefined'&&FINANCE) ? FINANCE.scoped : false); }",
  "function finSnapshotAllowed(){ return true; }"),
 # ── дедлайны ──
 ('корзины снова не пересчитываются',
  "  if(Array.isArray(L)) L.forEach(d=>{ if(d) d.bucket=dlBucket(d.due,d.status,d.dueTime); });",
  "  /* не пересчитываем */"),
 ('значок в меню снова считает по своему правилу',
  "      dlOver=_DL.filter(function(d){ return d && (!_vis || (d.pid!=null && _vis.has(d.pid))) && d.bucket==='overdue'; }).length; } }catch(e){}",
  "      const today=new Date(); today.setHours(0,0,0,0);\n      dlOver=_DL.filter(function(d){ return d && d.due && (!_vis || (d.pid!=null && _vis.has(d.pid))) && new Date(String(d.due)+'T00:00:00')<today && d.status!=='done'; }).length; } }catch(e){}"),
 ('момент дедлайна снова игнорирует час',
  "  const hm = (dueTime && /^\\d{1,2}:\\d{2}/.test(String(dueTime))) ? String(dueTime).slice(0,5) : '23:59';\n  const d = new Date(String(due).slice(0,10)+'T'+hm+':59').getTime();\n  return isFinite(d) ? d : null;",
  "  const d = new Date(String(due).slice(0,10)+'T23:59:59').getTime();\n  return isFinite(d) ? d : null;"),
 ('день события в ленте снова берётся по UTC',
  "function _actLocalDay(ts){ const d=new Date(ts); if(isNaN(d.getTime())) return '';\n  return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2); }",
  "function _actLocalDay(ts){ return String(ts).slice(0,10); }"),
 # ── прогресс к цели ──
 ('прогресс снова считается «от нуля» для метрик вниз',
  """  const hasBase = isFinite(b) && (up ? b < t : b > t);
  if (hasBase) return clamp(((up ? v - b : b - v) / (up ? t - b : b - t)) * 100);
  if (up)  return t > 0 ? clamp(v / t * 100) : (v >= t ? 100 : 0);
  if (v <= t) return 100;
  return t > 0 ? clamp(t / v * 100) : 0;""",
  """  const total = up ? (t - b) : (b - t);
  const done = up ? (v - b) : (b - v);
  return total === 0 ? 0 : clamp((done / total) * 100);"""),
 ('окно цели снова скользящие 30 дней',
  "window._kpi3GoalWindow = (g) => {\n  const ps =",
  "window._kpi3GoalWindow = (g) => {\n  if (1) return _kpi3ResolveWindow();\n  const ps ="),
 ('вес взвешенного среднего снова сырое поле',
  "  const TR = window.smmTotalReach || (m => (+m.total_reach||0));\n  let sw=0, sv=0, n=0;",
  "  const TR = (m => (+m.total_reach||0));\n  let sw=0, sv=0, n=0;"),
 ('размер выборки снова считает всех подряд',
  "  return { v: sw ? sv/sw : null, n: n };", "  return { v: sw ? sv/sw : null, n: (rows||[]).length };"),
 # ── рейтинг ──
 ('«нет данных» снова обгоняет реальные замеры',
  "let rows=O.rows.slice(); const gv=r=>{ const v=cfg.get(r); return v==null?(cfg.asc?Infinity:-Infinity):v; };",
  "let rows=O.rows.slice(); const gv=r=>{ const v=cfg.get(r); return v==null?(cfg.asc?Infinity:-1):v; };"),
 ('«в срок» в лидерборде снова до конца дня',
  "        if(isTask && raw.taskDue && raw.taskDue[c.id]){ const _lim=ovDueMoment(raw.taskDue[c.id], raw.taskDueT&&raw.taskDueT[c.id]); if(_lim!=null){ a.withDue++; if(c.ms<=_lim)a.onTime++; } } }",
  "        if(isTask && raw.taskDue && raw.taskDue[c.id]){ const due=raw.taskDue[c.id]; a.withDue++; if(c.ms<=new Date(due+'T23:59:59').getTime())a.onTime++; } }"),
 ('открытая задача снова горит по календарной дате',
  "if(t.status!=='done'){ a.open++; if(ovOverMoment(t.status,t.due_date,t.due_time,now))a.overdue++; } });",
  "if(t.status!=='done'){ a.open++; if(t.due_date && new Date(t.due_date+'T00:00:00')<today)a.overdue++; } });"),
 # Мутации расписания живут в mutate_sch.py: probe_sch поднимает три вкладки
 # браузера, и гонять его на каждую мутацию всего дня — полчаса впустую.
 # ── разбор публикации ──
 ('подписки без охвата снова роняют разбор',
  "  } else if(u.fcr == null){", "  } else if(false){"),
]

only = sys.argv[1] if len(sys.argv) > 1 else None
bak = io.open(IDX, encoding='utf-8').read()
io.open('/tmp/mutguard_backup.html', 'w', encoding='utf-8').write(bak)

def restore(): io.open(IDX, 'w', encoding='utf-8').write(bak)
def probe():
    out = []
    for f in ('probe_guard.js', 'probe_kpimath.js', 'probe_dlmath.js'):
        r = subprocess.run(['node', str(ROOT / 'tests' / f)], capture_output=True, text=True, cwd=str(ROOT))
        out += [l.strip()[2:] for l in r.stdout.splitlines() if l.strip().startswith('✗')]
        if 'fail' not in r.stdout: out.append('проба упала: ' + f)
    return out

restore()
base = probe()
if base:
    print('✗ база не зелёная:', base[:3]); sys.exit(1)
print('база зелёная\n')

bad = []
for i, (name, a, b) in enumerate(M, 1):
    if only and only not in name: continue
    restore()
    src = io.open(IDX, encoding='utf-8').read()
    if src.count(a) != 1:
        print('%2d. %-52s ⚠ якорь %d раз' % (i, name[:52], src.count(a))); bad.append(name); continue
    io.open(IDX, 'w', encoding='utf-8').write(src.replace(a, b))
    red = probe()
    if red: print('%2d. %-52s ✓ красит: %s' % (i, name[:52], '; '.join(red[:2])[:56]))
    else:   print('%2d. %-52s ✗ ПРОБА НЕ ЗАМЕТИЛА' % (i, name[:52])); bad.append(name)

restore()
print('\n' + ('✗ не поймано: ' + '; '.join(bad) if bad else '✓ все мутации пойманы'))
sys.exit(1 if bad else 0)
