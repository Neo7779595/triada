#!/usr/bin/env python3
# Мутационная проверка расписания: только probe_sch — он один знает про «весь день».
# Отдельным харнессом, потому что probe_sch поднимает три вкладки браузера и
# гонять его на каждую мутацию всего дня слишком долго.
import io, pathlib, subprocess, sys

ROOT = pathlib.Path(__file__).resolve().parents[2]  # корень репозитория

IDX = str(ROOT / 'index.html')
M = [
 ('«весь день» снова читается местной полуночью отметки',
  "  const t=new Date(b.startsAt);\n  const d=new Date(t); d.setHours(0,0,0,0);\n  /* больше полудня — значит отметка «принадлежит» следующему дню */\n  if(t.getTime()-d.getTime() > 43200000) d.setDate(d.getDate()+1);\n  return d.getTime();",
  "  const d=new Date(b.startsAt); d.setHours(0,0,0,0);\n  return d.getTime();"),
 ('округление до ближайшего дня стало округлением вверх',
  "  if(t.getTime()-d.getTime() > 43200000) d.setDate(d.getDate()+1);",
  "  if(t.getTime()-d.getTime() > 0) d.setDate(d.getDate()+1);"),
 ('«весь день» снова пишется местной полуночью',
  "    s=Date.UTC(y,mo,da,0,0,0); e=Date.UTC(y,mo,da,23,59,0);",
  "    s=new Date(y,mo,da,0,0,0).getTime(); e=new Date(y,mo,da,23,59,0).getTime();"),
 ('день «весь день» перестал занимать сутки',
  "  if(b.allDay) return schDayStart(b)+86400000;", "  if(b.allDay) return schDayStart(b)+43200000;"),
 ('встреча через полночь снова схлопывается',
  "  if(e.getTime()<=s.getTime()) e=new Date(e.getTime()+86400000);", "  /* конец не переносим */"),
 ('перенос конца срабатывает и у обычной встречи',
  "  if(e.getTime()<=s.getTime()) e=new Date(e.getTime()+86400000);", "  e=new Date(e.getTime()+86400000);"),
 ('день события берётся у обычной встречи не по началу',
  "  if(!b.allDay){ const d=new Date(b.startsAt); d.setHours(0,0,0,0); return d.getTime(); }",
  "  if(!b.allDay){ const d=new Date(b.endsAt); d.setHours(0,0,0,0); return d.getTime(); }"),
]
bak = io.open(IDX, encoding='utf-8').read()
io.open('/tmp/mutsch_backup.html','w',encoding='utf-8').write(bak)
def restore(): io.open(IDX,'w',encoding='utf-8').write(bak)
def probe():
    r = subprocess.run(['node', str(ROOT / 'tests' / 'probe_sch.js')], capture_output=True, text=True,
                       cwd=str(ROOT), timeout=240)
    out = [l.strip()[2:] for l in r.stdout.splitlines() if l.strip().startswith('✗')]
    if 'fail' not in r.stdout: out.append('проба упала')
    return out
restore()
base = probe()
if base: print('✗ база не зелёная:', base[:3]); sys.exit(1)
print('база зелёная\n')
bad=[]
for i,(name,a,b) in enumerate(M,1):
    restore()
    src = io.open(IDX, encoding='utf-8').read()
    if src.count(a)!=1:
        print('%2d. %-52s ⚠ якорь %d раз'%(i,name[:52],src.count(a))); bad.append(name); continue
    io.open(IDX,'w',encoding='utf-8').write(src.replace(a,b))
    try: red = probe()
    except subprocess.TimeoutExpired: red = ['проба зависла']
    if red: print('%2d. %-52s ✓ красит: %s'%(i,name[:52],'; '.join(red[:2])[:56]))
    else:   print('%2d. %-52s ✗ ПРОБА НЕ ЗАМЕТИЛА'%(i,name[:52])); bad.append(name)
restore()
print('\n' + ('✗ не поймано: '+'; '.join(bad) if bad else '✓ все мутации пойманы'))
sys.exit(1 if bad else 0)
