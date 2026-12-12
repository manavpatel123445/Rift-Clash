const fs=require('node:fs/promises'),path=require('node:path');
const {run,out,ready,snapshot,capture,snap}=require('./harness.cjs');
const {view,click,choose,quality,signal,confirmUltimate}=require('./journey.cjs');
const hold=(p,ms=750)=>p.waitForTimeout(ms);
async function clips(browser,url){
 const p=await browser.newPage({viewport:{width:1280,height:720}});
 const videos=[];
 await p.goto(url);
 await ready(p);
 await p.waitForFunction(()=>document.body.classList.contains('scene-ready'));
 await snap(p,'01-live-main-menu');
 videos.push(await capture(p,'Stage11-Gameplay-Menu-and-Pause',async()=>{
  await hold(p,1200);
  await click(p,'settings');await view(p,'settings');await hold(p,1050);
  await p.locator('[data-setting=fps]').check();await click(p,'menu');
  await choose(p,{match:'quick',arena:'shrine',ultimate:'mega'},{
   character:async()=>{await hold(p,550);await p.locator('#rotation').fill('39');await hold(p,850);},
   ultimate:async()=>{await hold(p,1200);},
   arena:async()=>{await hold(p,1050);}
  });
  await hold(p,800);
  await p.keyboard.down('KeyD');await hold(p,530);await p.keyboard.up('KeyD');
  await p.keyboard.press('KeyJ');await hold(p,1200);
  await p.keyboard.press('Escape');await view(p,'pause');await hold(p,950);
  await click(p,'pause-settings');await view(p,'pause-settings');await hold(p,900);
  await click(p,'pause');await click(p,'resume');await view(p,'fight');await hold(p,1100);
  await click(p,'pause');await click(p,'menu');await view(p,'menu');await hold(p,950);
 }));
 for(const key of ['kurama','barrage','wind','mega']){
  await choose(p,{match:'training',arena:'shrine',ultimate:key});
  videos.push(await capture(p,'Stage11-Ultimate-'+key,async()=>{
   await hold(p,650);
   await confirmUltimate(p,key);
   await signal(p,()=>!window.frames[0]?.riftMatch?.snapshot?.().ultimatePhase);
   await hold(p,800);
  }));
  await click(p,'pause');await click(p,'menu');await view(p,'menu');
 }
 if(process.env.RIFT_DEMO_QUALITY==='1')for(const qualityName of ['High','Ultra']){
  await quality(p,qualityName);await choose(p,{match:'training',arena:'shrine',ultimate:'mega'});
  videos.push(await capture(p,'Stage11-Mega-'+qualityName,async()=>{
   await hold(p,650);await confirmUltimate(p,'mega');
   await signal(p,()=>!window.frames[0]?.riftMatch?.snapshot?.().ultimatePhase);
  }));
  await click(p,'pause');await click(p,'menu');await view(p,'menu');
 }
 await fs.writeFile(path.join(out,'stage11-demo-recordings.json'),JSON.stringify({recordingNote:'Actual browser frames, wall-clock timing preserved, 30 fps output, no performance claims; no audio captured.',videos},null,2));
 console.log(videos);
 await p.close();
}
run(clips).catch(e=>{console.error(e);process.exitCode=1;});
