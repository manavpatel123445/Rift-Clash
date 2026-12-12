const fs=require('node:fs/promises'),path=require('node:path');
const {run,out,snapshot,capture,snap}=require('./harness.cjs');
const {view,click,choose,signal,confirmUltimate}=require('./journey.cjs');
async function quality(browser,url){
 const report={device:'SwiftShader software renderer; not a physical GPU benchmark',viewport:[960,540],resolutionScale:.6,warmupSeconds:3,samples:[],result:null};
 for(const tier of ['High','Ultra']){
  const p=await browser.newPage({viewport:{width:960,height:540}});
  await p.goto(url+'?fast=1');
  await click(p,'settings');
  await p.locator('[data-setting=quality]').selectOption(tier);
  await p.locator('[data-setting=resolutionScale]').fill('0.6');
  await click(p,'menu');
  await choose(p,{ultimate:'mega'});
  await p.waitForTimeout(3000);
  const sample=await snapshot(p);
  const frames=await p.evaluate(async()=>{
   const samples=[];let prev=performance.now();
   const end=prev+5500;
   return new Promise(resolve=>function next(t){samples.push(Math.max(0,t-prev));prev=t;if(t<end)requestAnimationFrame(next);else resolve(samples);}(prev));
  });
  const sorted=frames.slice(1).sort((a,b)=>a-b);
  const mean=sorted.reduce((a,b)=>a+b,0)/sorted.length;
  report.samples.push({tier,drawCalls:sample.drawCalls,triangles:sample.triangles,renderer:sample.gpuRenderer,compositorSamples:sorted.length,meanFrameIntervalMs:mean,p95FrameIntervalMs:sorted[Math.min(sorted.length-1,Math.floor(sorted.length*.95))]});
  await fs.writeFile(path.join(out,'performance-report.json'),JSON.stringify(report,null,2));
  await snap(p,'Stage11-Graphics-'+tier);
  await capture(p,'Stage11-Quality-'+tier,async()=>{
   await p.waitForTimeout(475);await confirmUltimate(p,'mega');
   await signal(p,()=>!window.frames[0]?.riftMatch?.snapshot?.().ultimatePhase);
   await p.waitForTimeout(560);
  },{maxWidth:960,maxHeight:540});
  console.log('PASS graphics comparison',tier,report.samples.at(-1));await p.close();
 }
 const p=await browser.newPage({viewport:{width:960,height:540}});
 await p.goto(url+'?fast=1');
 await click(p,'settings');await p.locator('[data-setting=quality]').selectOption('Distant');await p.locator('[data-setting=time]').selectOption('60');await p.locator('[data-setting=difficulty]').selectOption('hard');await p.locator('[data-setting=resolutionScale]').fill('0.6');await click(p,'menu');
 await choose(p,{match:'quick',ultimate:'wind'});
 await p.keyboard.press('KeyR');
 await view(p,'result');report.result=(await p.evaluate(()=>riftGame.getState())).result;
 await fs.writeFile(path.join(out,'performance-report.json'),JSON.stringify(report,null,2));
 await snap(p,'Stage11-Actual-Round-Result');
 await capture(p,'Stage11-Result-and-Rematch',async()=>{
   await p.waitForTimeout(950); await click(p,'rematch');await view(p,'fight');
   await p.waitForTimeout(1050); await click(p,'pause');await click(p,'menu');await view(p,'menu');await p.waitForTimeout(650);
 },{maxWidth:960,maxHeight:540});
 console.log('PASS actual round result and rematch',report.result);
 await p.close();
}
run(quality).catch(e=>{console.error(e);process.exitCode=1;});
