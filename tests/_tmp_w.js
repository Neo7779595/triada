const { chromium } = require('playwright'); const { seed } = require('./_finactions_lib');
(async()=>{ const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1280,height:900}});
await p.clock.install({ time: new Date('2026-12-13T12:00:00+05:00') });
await p.goto('http://127.0.0.1:8897/index.html',{waitUntil:'domcontentloaded'}); await p.waitForTimeout(1400); await seed(p,'full');
const r=await p.evaluate(async ()=>{ const out={}; for(const t of ['dash','in','pl','out']){ window._FN2TAB=t; renderFinance(); await new Promise(z=>setTimeout(z,60));
  const w=document.querySelector('#fn2-panel .fnv-tw');
  out[t]=w.clientWidth+'/'+w.scrollWidth+' '+Array.from(w.querySelectorAll('.fnv-c2 > *, .fnv-sp > *, button')).filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.textContent.trim().slice(0,24)+' '+e.scrollWidth+'>'+e.clientWidth).slice(0,6).join(' | '); } return out; });
console.log(JSON.stringify(r,null,1)); await b.close(); })();
