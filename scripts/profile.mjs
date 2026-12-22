#!/usr/bin/env node
// Which code is responsible for slow frames? CPU-profiles the game open in a real Chrome.
//
//   npm run fps            says whether there are hitches
//   node scripts/profile.mjs [seconds] [slow frame ms]    says what caused them
//
// Needs a Chrome with remote debugging on port 9222, like fps.mjs. Build with
// `vite build --minify false` so that function names survive. Mostly "(idle)" in a slow frame
// means the graphics card or the rest of the machine was the holdup, not our code.
process.env.PLAYWRIGHT_BROWSERS_PATH='0';
const { chromium } = await import('playwright');
const [secs='12', cut='40']=process.argv.slice(2);
const b=await chromium.connectOverCDP('http://127.0.0.1:9222',{timeout:5000}); const p=b.contexts().flatMap(c=>c.pages()).find(p=>p.url().startsWith('http')); await p.bringToFront();
const c=await p.context().newCDPSession(p); await c.send('Profiler.enable'); await c.send('Profiler.setSamplingInterval',{interval:500});
await p.evaluate(()=>{window.__f=[];let l=0;const s=t=>{const n=performance.now();if(l)window.__f.push([l,n,window.__gameState?.().tick]);l=n;window.__r=requestAnimationFrame(s)};s()});
const t0=await p.evaluate(()=>performance.now()); await c.send('Profiler.start'); await p.waitForTimeout(secs*1000); const {profile}=await c.send('Profiler.stop');
const f=await p.evaluate(()=>{cancelAnimationFrame(window.__r);return window.__f});
const N=new Map(profile.nodes.map(n=>[n.id,n])); for(const n of profile.nodes) for(const k of n.children??[]) N.get(k).parent=n;
// profile clock in us; align on page clock via start
const pt=[];let t=profile.startTime; profile.samples.forEach((s,i)=>{t+=profile.timeDeltas[i];pt.push([(t-profile.startTime)/1000+t0,s])});
const long=f.filter(([a,z])=>z-a>+cut); console.log(`frames ${f.length}, over ${cut}ms: ${long.length}: ${long.map(([a,z,k])=>Math.round(z-a)+'@'+k).join(' ')}`);
const rank=(ws,label)=>{const self={},incl={};let tot=0;for(let i=1;i<pt.length;i++){const [x,s]=pt[i];if(!ws.some(([a,z])=>x>=a-1&&x<=z+1))continue;const d=pt[i][0]-pt[i-1][0];tot+=d;let n=N.get(s);const nm=n=>`${n.callFrame.functionName||'(anon)'}:${n.callFrame.lineNumber+1}`;self[nm(n)]=(self[nm(n)]??0)+d;const seen=new Set();for(;n;n=n.parent){const k=nm(n);if(!seen.has(k)){seen.add(k);incl[k]=(incl[k]??0)+d}}}
const top=(o,k)=>Object.entries(o).sort((a,b)=>b[1]-a[1]).slice(0,k).map(([n,v])=>`${n} ${v.toFixed(0)}`).join(' | ');console.log(`\n${label} (${tot.toFixed(0)} ms)\n SELF ${top(self,14)}\n INCL ${top(incl,34)}`)};
for(const w of [...long].sort((a,b)=>(b[1]-b[0])-(a[1]-a[0])).slice(0,4)) rank([w],`frame ${Math.round(w[1]-w[0])} ms at tick ${w[2]}`);
rank([[0,1e12]],'whole run'); process.exit(0);
