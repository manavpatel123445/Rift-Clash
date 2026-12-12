const {chromium}=require('playwright');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');

const repo=path.resolve(__dirname,'../../..');
const out=process.env.RIFT_QA_OUT||path.join(repo,'stage11-qa-out');
const entry='/ultimate-demo/stage11/index.html';
const deadline=180000;

async function run(callback) {
 const port=process.env.RIFT_QA_PORT||'8226';
 const origin=process.env.RIFT_QA_BASE||'http://127.0.0.1:'+port;
 const server=process.env.RIFT_QA_BASE?null:spawn('python3',['-m','http.server',port,'--bind','127.0.0.1'],{cwd:repo,stdio:'ignore'});
 let browser;
 try{
  for(let i=0;i<50;i++){
   try{if((await fetch(origin+entry)).ok)break;}catch{}
   if(i===49)throw Error('Stage 11 entry did not respond: '+origin+entry);
   await new Promise(r=>setTimeout(r,160));
  }
  await fs.mkdir(out,{recursive:true});
  const executablePath=process.env.CHROMIUM;
  browser=await chromium.launch({executablePath,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox','--num-raster-threads=2']});
  await callback(browser,origin+entry);
 }finally{await browser?.close();server?.kill();}
}
function btn(page,label) { return page.getByRole('button',{name:label,exact:true}); }
async function activate(page,label){
 const clickable=page.getByRole('button',{name:typeof label==='string'?label:label,exact:typeof label==='string'});
 await clickable.click({timeout:deadline});
}
async function ready(page) {
 await page.waitForFunction(()=>window.frames[0]?.riftMatch?.ready||window.frames[0]?.riftMatch?.error,null,{timeout:deadline});
 const e=await page.evaluate(()=>window.frames[0].riftMatch.error);
 assert(!e,typeof e==='string'?e:JSON.stringify(e));
}
async function state(page){return page.evaluate(()=>window.riftGame?.getState());}
async function snapshot(page){return page.evaluate(()=>window.frames[0]?.riftMatch?.snapshot());}
async function scene(page) {
 await page.waitForFunction(()=>{
  try{
   const doc=window.frames[0]?.frames[0]?.document;
   return Boolean(doc?.querySelector('canvas')?.getBoundingClientRect().height);
  }catch{return false;}
 },null,{timeout:deadline});
}
function monitor(page){
 const errors=[],requests=[];
 page.on('pageerror',e=>errors.push(e.stack||e.message));
 page.on('requestfailed',r=>requests.push({url:r.url(),reason:r.failure()?.errorText}));
 page.on('response',r=>{if(r.status()>=400)requests.push({url:r.url(),status:r.status()});});
 return {errors,requests};
}
async function snap(page,name){ await page.screenshot({path:path.join(out,name+'.png'),animations:'disabled'}); }
async function auditLayout(page){
 return page.evaluate(()=>{
  const viewport=[window.innerWidth,window.innerHeight];
  const visible=el=>{
   const r=el.getBoundingClientRect(),s=getComputedStyle(el);
   return r.width>0&&r.height>0&&s.visibility!=='hidden'&&Number(s.opacity)>0;
  };
  const bodyWidth=Math.max(document.body.scrollWidth,document.documentElement.scrollWidth);
  const clipped=[...document.querySelectorAll('button, select, input, a')].filter(visible).filter(el=>{
   const r=el.getBoundingClientRect();return r.right>viewport[0]+2||r.left< -2;
  }).map(el=>el.textContent.trim()||el.id);
  return {viewport,bodyWidth,clipped};
 });
}
async function capture(page,name,task,{maxWidth=1280,maxHeight=720,quality=83}={}){
 const dir=path.join(out,'capture-'+name);
 await fs.rm(dir,{recursive:true,force:true});
 await fs.mkdir(dir,{recursive:true});
 const frames=[];
 const writing=new Set();
 const cdp=await page.context().newCDPSession(page);
 cdp.on('Page.screencastFrame',({data,metadata,sessionId})=>{
  const i=frames.length;
  const file=path.join(dir,String(i).padStart(6,'0')+'.jpg');
  frames.push({file,t:metadata.timestamp??Date.now()/1000});
  cdp.send('Page.screencastFrameAck',{sessionId}).catch(()=>{});
  const work=fs.writeFile(file,Buffer.from(data,'base64')).finally(()=>writing.delete(work));
  writing.add(work);
 });
 await cdp.send('Page.startScreencast',{format:'jpeg',quality,maxWidth,maxHeight,everyNthFrame:1});
 try{await task();}finally{
  await cdp.send('Page.stopScreencast');
  await Promise.all(writing);
  await cdp.detach();
 }
 assert(frames.length>=3,'Insufficient browser capture frames for '+name);
 // Preserve the timestamps produced by the browser. This recording is not a GPU/FPS benchmark.
 const normalized=frames.map(({file,t},i)=>{
  const next=frames[i+1],d=next?Math.max(1/120,next.t-t):1/30;
  return "file '"+file+"'\nduration "+d.toFixed(6);
 });
 normalized.push("file '"+frames.at(-1).file+"'");
 const list=path.join(dir,'frames.txt');
 await fs.writeFile(list,normalized.join('\n')+'\n');
 const mp4=path.join(out,name+'.mp4');
 const ff=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','concat','-safe','0','-i',list,'-vf','fps=30,scale=trunc(iw/2)*2:trunc(ih/2)*2','-c:v','libx264','-preset','fast','-crf','20','-pix_fmt','yuv420p','-movflags','+faststart',mp4],{stdio:'inherit'});
 const [exit]=await once(ff,'exit');
 assert.equal(exit,0);
 return {file:mp4,sourceFrames:frames.length,sourceSeconds:+(frames.at(-1).t-frames[0].t).toFixed(3),audio:false};
}
module.exports={assert,run,out,deadline,btn,activate,ready,state,snapshot,scene,monitor,snap,auditLayout,capture};
