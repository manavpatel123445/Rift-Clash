const fs=require('node:fs/promises');
const path=require('node:path');
const {assert,run,out,deadline,ready,state,snapshot,scene,monitor,snap,auditLayout}=require('./harness.cjs');
const card=(page,type,key)=>page.locator(`[data-act="pick-${type}"][data-key="${key}"]`);
const action=(page,name)=>page.locator(`[data-act="${name}"]:visible`).first();
const click=(p,a)=>action(p,a).click({timeout:deadline});
const view=(p,name)=>p.waitForFunction(v=>window.riftGame?.getState().view===v,name,{timeout:deadline});
const mode=(p,name)=>p.waitForFunction(m=>window.frames[0]?.riftMatch?.snapshot()?.mode===m,name,{timeout:deadline});
const signal=(p,predicate,arg)=>p.waitForFunction(predicate,arg,{timeout:deadline});
const safe=s=>JSON.parse(JSON.stringify(s??null));
const results={browser:'Chromium with SwiftShader (software). Not a desktop GPU benchmark.',checks:[],assets:[],viewport:[]};

async function checkLayout(page,slot,tag){
 const l=await auditLayout(page);assert(l.bodyWidth<=l.viewport[0]+2,tag+' horizontal document overflow: '+JSON.stringify(l));
 assert(!l.clipped.length,tag+' clipped visible interactive controls: '+JSON.stringify(l));
 slot.layouts.push({stage:tag,...l});
}
async function choose(page,{match='training',ultimate='kurama',arena='shrine',drill='open'}={},after={}){
 await view(page,'menu');await click(page,match);await view(page,'character');await after.character?.();
 await click(page,'ultimate');await view(page,'ultimate');
 await card(page,'ultimate',ultimate).click();await after.ultimate?.();
 await click(page,'arena');await view(page,'arena');await card(page,'arena',arena).click();
 if(match==='training')await page.locator('#drill').selectOption(drill);
 await after.arena?.();await click(page,'start');
 await view(page,'fight');await ready(page);await scene(page);
 await mode(page,match==='quick'?'reactive':drill);
 assert.equal((await state(page)).selected.ultimate,ultimate);
 assert.equal((await state(page)).selected.arena,arena);
 if(match==='training')assert.deepEqual((await snapshot(page)).health.map(Number),[100,100]);
 else assert((await snapshot(page)).health.every(h=>Number.isFinite(h)&&h>=0&&h<=100));
}
async function confirmUltimate(page,key,{requireHit=true}={}){
 const ids={kurama:'tailed-beast-bomb',barrage:'uzumaki-barrage',wind:'rasenshuriken',mega:'massive-rasengan-mega-barrage'};
 await page.keyboard.press('KeyR');
 await signal(page,id=>{
  const bridge=window.frames[0]?.riftMatch;
  return bridge?.events?.().some(x=>x.event==='ultimate-accepted'&&x.element===id)||bridge?.snapshot?.().ultimatePhase?.id===id;
 },ids[key]);
 if(requireHit)await signal(page,id=>window.frames[0]?.riftMatch?.events?.().some(x=>x.event==='element-impact'&&x.outcome==='hit'&&x.element===id)||window.frames[0]?.riftMatch?.snapshot?.().health?.[1]===75,ids[key]);
 const after=await snapshot(page);
 const cost=await page.evaluate(id=>window.frames[0]?.riftMatch?.events?.().find(x=>x.event==='ultimate-accepted'&&x.element===id)?.cost,ids[key]);
 assert.equal(cost,100,'The live combat event must report one full meter spent.');
 assert(Number.isFinite(after.energy)&&after.energy>=0&&after.energy<=1,'Energy snapshot outside authoritative range: '+after.energy);
 if(requireHit)assert.equal(after.health[1],75,'Expected exact single 25 HP hit');
 return {key,id:ids[key],health:after.health,energy:after.energy,acceptedCost:cost,phase:safe(after.ultimatePhase),drawCalls:after.drawCalls,triangles:after.triangles,runtime:after.gpuRenderer};
}
async function quality(page,value){
 await click(page,'settings');await page.locator('[data-setting=quality]').selectOption(value);
 await click(page,'menu');await view(page,'menu');
}
async function suite(browser,url) {
 const quick=process.env.RIFT_QA_QUICK==='1';
 for(const [w,h] of (quick?[[1280,720]]:[[1280,720],[1920,1080],[2560,1440]])){
  const context=await browser.newContext({viewport:{width:w,height:h}});
  const page=await context.newPage(),log=monitor(page),slot={width:w,height:h,layouts:[]};
  results.viewport.push(slot);
  await page.goto(url+'?fast=1');await view(page,'menu');await checkLayout(page,slot,'main menu');
  if(w===1280)await snap(page,'01-main-menu');
  await click(page,'settings');
  await page.locator('[data-setting=time]').selectOption('60');
  await page.locator('[data-setting=quality]').selectOption(w===1920?'High':'Distant');
  await page.locator('[data-setting=difficulty]').selectOption('easy');
  await checkLayout(page,slot,'settings');
  await click(page,'menu');await view(page,'menu');
  await choose(page,{match:'quick',ultimate:'kurama',arena:'shrine'},{
   character:async()=>{await checkLayout(page,slot,'character');if(w===1280){await ready(page);await snap(page,'02-character-select');}},
   ultimate:async()=>{await checkLayout(page,slot,'ultimate');if(w===1280)await snap(page,'03-ultimate-select');},
   arena:async()=>{await checkLayout(page,slot,'arena');if(w===1280)await snap(page,'04-arena-select');}
  });
  await checkLayout(page,slot,'battle HUD');
  const frame=await page.locator('#battle').boundingBox();
  assert(frame.width>=w-2&&frame.height>=h-2,'Fight does not occupy full viewport '+JSON.stringify(frame));
  const before=await snapshot(page);
  await page.keyboard.down('KeyA');
  await signal(page,root=>{
   const a=window.frames[0]?.riftMatch?.snapshot?.()?.actor?.root;
   return a&&root&&Math.hypot(a[0]-root[0],a[2]-root[2])>.05;
  },before.actor?.root);
  await page.keyboard.up('KeyA');
  assert.equal((await snapshot(page)).difficulty,'easy');
  if(w===1280)await snap(page,'05-reactive-quick-battle');
  await page.keyboard.press('Escape');await view(page,'pause');
  const t=(await state(page)).seconds,sim=(await snapshot(page)).time;
  await page.waitForTimeout(550);
  assert(Math.abs((await state(page)).seconds-t)<.04,'Round clock advances while paused');
  assert(Math.abs((await snapshot(page)).time-sim)<.09,'World simulation advances while paused');
  if(w===1280)await snap(page,'06-pause');
  await click(page,'resume');await view(page,'fight');await signal(page,t=>window.riftGame.getState().seconds<t-.15,t);
  await click(page,'pause');await click(page,'menu');await view(page,'menu');
  await page.reload();await view(page,'menu');assert.equal((await state(page)).settings.difficulty,'easy');
  slot.errors=log.errors;slot.requests=log.requests.filter(r=>!r.reason?.includes('ERR_ABORTED'));
  assert.deepEqual(slot.errors,[]);assert.deepEqual(slot.requests,[]);
  console.log('PASS viewport',w,h);await context.close();
 }
 results.checks.push('Actual UI: main menu → character → ultimate → arena → reactive battle; movement, pause and resume, settings persistence.');
 const p=await browser.newPage({viewport:{width:1280,height:720}}),log=monitor(p);
 await p.goto(url+'?fast=1');
 for(const [i,key] of ['kurama','barrage','wind','mega'].entries()){
  if(quick&&i>0)break;
  await quality(p,'High');await choose(p,{ultimate:key});
  if(i===0){
   await p.keyboard.press('KeyE');
   await signal(p,()=>window.frames[0]?.riftMatch?.events?.().some(x=>x.event==='rasengan-hit'||x.event==='charge-release'||x.event==='charge-impact'||x.action==='charge'&&x.outcome==='hit')||window.frames[0]?.riftMatch?.snapshot?.().health?.[1]<100);
   await click(p,'pause');await click(p,'rematch');await view(p,'fight');
  }
  results.assets.push(await confirmUltimate(p,key));console.log('PASS confirmed ultimate',key);await snap(p,`07-ultimate-${key}`);
  await click(p,'pause');await click(p,'menu');await view(p,'menu');
 }
 results.checks.push('Actual keypresses confirmed Rasengan and each tested ultimate against an open training opponent.');
 const errors=log.errors,requests=log.requests.filter(x=>!x.reason?.includes('ERR_ABORTED'));
 assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
 results.quality={note:'Renderer counters at matched resolution; FPS is not a physical GPU benchmark.'};
 if(!quick)for(const value of ['High','Ultra']){
  await quality(p,value);await choose(p,{ultimate:'mega'});
  await p.waitForTimeout(800);const f=await snapshot(p);
  results.quality[value]={drawCalls:f.drawCalls,triangles:f.triangles,frame:f.frame,renderer:f.gpuRenderer};await snap(p,'08-'+value.toLowerCase()+'-graphics');
  await click(p,'pause');await click(p,'menu');await view(p,'menu');
 }
 if(process.env.RIFT_QA_RESULT==='1'){
  // No state writes or synthetic health: let the reactive round reach a genuine KO/time limit.
  await choose(p,{match:'quick',ultimate:'wind'});
  await p.keyboard.press('KeyR');
  await view(p,'result');
  assert((await state(p)).result?.reason);results.result=(await state(p)).result;
  await snap(p,'09-round-result');
  await click(p,'rematch');await view(p,'fight');
  assert.equal((await state(p)).round,2);
  await signal(p,()=>window.frames[0]?.riftMatch?.events?.().some(e=>e.event==='duel-ready'));
  assert((await snapshot(p)).health.every(h=>Number.isFinite(h)&&h>0&&h<=100));
  await click(p,'pause');await click(p,'menu');await view(p,'menu');
 }
 await p.close();
}
if(require.main===module)run(suite).then(async()=>{await fs.writeFile(path.join(out,'stage11-qa-report.json'),JSON.stringify(results,null,2));console.log(JSON.stringify(results,null,2));}).catch(async e=>{results.failure=e.stack||e.message;await fs.writeFile(path.join(out,'stage11-qa-report.json'),JSON.stringify(results,null,2));console.error(e);process.exitCode=1;});
module.exports={choose,confirmUltimate,view,mode,signal,click,quality};
