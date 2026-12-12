const {run,assert,deadline,state,snapshot}=require('./harness.cjs');
const route=(page,name)=>page.locator(`[data-act="${name}"]:visible`).first();
const click=(page,name)=>route(page,name).click({timeout:25000});
const view=(page,key)=>page.waitForFunction(k=>window.riftGame?.getState()?.view===k,key,{timeout:25000});
run(async(browser,url)=>{
 for(const test of (process.env.ONLY?[process.env.ONLY]:['cold','retry','lighter'])){
  const context=await browser.newContext({viewport:{width:1280,height:720}});
  try{
   const page=await context.newPage();let attempts=0;
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   if(test!=='cold')await context.route(/High\.glb\.part0(?:\?|$)/,r=> ++attempts<=2?r.fulfill({status:404,body:'intentionally unavailable'}):r.continue());
   const t=performance.now(); await page.goto(url);await view(page,'menu');const menuMs=Math.round(performance.now()-t);
   await click(page,'quick');await click(page,'ultimate');
   await page.locator('[data-act="pick-ultimate"][data-key="mega"]').click();
   await click(page,'arena');await click(page,'start');
   if(test!=='cold'){
    await route(page,test).waitFor({timeout:deadline});assert.equal(attempts,2);
    console.log(test,'visible recovery',Math.round(performance.now()-t), (await route(page,test).textContent()).trim());
    await click(page,test);
   }
   await view(page,'countdown').catch(async e=>{throw Error(await page.locator('#errorText').textContent().catch(()=>e.message))});const count=performance.now(); await view(page,'fight');
   const start=await snapshot(page);assert.equal(start.mode,'reactive');
   await page.keyboard.down('KeyA');
   await page.waitForFunction(old=>{const a=window.frames[0]?.riftMatch?.snapshot()?.actor?.root;return a&&Math.hypot(a[0]-old[0],a[2]-old[2])>.05},start.actor.root,{timeout:10000});
   await page.keyboard.up('KeyA');
   const ms=Math.round(performance.now()-t);
   await page.keyboard.press('Escape');await view(page,'pause');await click(page,'resume');await view(page,'fight');
   if(test==='retry')assert.equal(attempts,3);
   if(test==='lighter')assert.equal((await state(page)).settings.quality,'Distant');
   assert.deepEqual(errors,[]);
   console.log(JSON.stringify({test,menuMs,realCountdownMs:Math.round(performance.now()-count),firstMovementMs:ms,quality:(await state(page)).settings.quality,attempts,errors}));
  }finally{await context.close();}
 }
}).catch(e=>{console.error(e);process.exitCode=1});
