import * as T from "./vendor/three.module.min.js";
import { model, piece } from "./stage.js";
import { poseNaruto } from "./naruto.js";
import { createRenderer } from "./renderer.js";
import { roster } from "./roster.js";
const canvas=document.querySelector("#compare"),cue=document.querySelector("#cue");
const renderer=createRenderer(canvas); renderer.setPixelRatio(1);renderer.setScissorTest(true);
const lights=s=>{
  s.background=new T.Color("#8b7ba5");s.add(new T.HemisphereLight(0xf3defd,0x64587e,2.1));
  for(const [color,power,x,y,z] of [[0xffe3bd,2.3,-20,35,-18],[0x99c8ff,1.1,20,12,12]]){
    const l=new T.DirectionalLight(color,power);l.position.set(x,y,z);s.add(l);
  }
};
const views=[true,false].map(old=>{
  const s=new T.Scene();lights(s);
  piece(s,"disc","#9898ad",0,-.16,0,26,.28,26);
  const p=model(s,roster[0],{firstPrototype:old});p.clouds.visible=false;
  return {s,p,old,cam:new T.PerspectiveCamera(49,1,.1,60)};
});
const angles={fight:[[-1.7,3.8,-5.75],[0,1.2,1.2]],front:[[0,1.45,3.55],[0,1.22,0]],face:[[.19,2.12,1.46],[0,2.12,0]],side:[[3.55,1.45,0],[0,1.22,0]],back:[[0,1.45,-3.55],[0,1.22,0]],detail:[[2.65,1.65,3.35],[0,1.23,0]]};
let angle="fight",active=null,shown="",size=[0,0],recorder;
const mark=a=>{angle=a;for(const e of document.querySelectorAll("[data-angle]"))e.setAttribute("aria-pressed",String(e.dataset.angle===a));};
for(const b of document.querySelectorAll("[data-angle]"))b.onclick=()=>mark(b.dataset.angle);
function play(kind,speed=1){active={kind,speed,start:performance.now()+190};}
document.querySelector("#combo").onclick=()=>play("light");
document.querySelector("#heavy").onclick=()=>play("heavy");
const beats=["Lead jab","Rear cross","Lead hook","Rising finisher"];
const clip=document.querySelector("#clip");
if(!window.MediaRecorder||!canvas.captureStream)clip.hidden=true;
clip.onclick=()=>{
  if(recorder?.state==="recording")return;
  mark("face");active=null;const stream=canvas.captureStream(24), chunks=[];
  const type=["video/webm;codecs=vp8","video/webm"].find(v=>MediaRecorder.isTypeSupported(v));
  recorder=new MediaRecorder(stream,type?{mimeType:type}:{});
  recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
  recorder.onstop=()=>{
    const url=URL.createObjectURL(new Blob(chunks,{type:"video/webm"}));
    const a=document.createElement("a");a.href=url;a.download="Rift-Clash-Naruto-combo.webm";a.click();
    setTimeout(()=>URL.revokeObjectURL(url),10000);stream.getTracks().forEach(t=>t.stop());clip.disabled=false;clip.textContent="Download combo clip";
  };
  clip.disabled=true;clip.textContent="Recording…";recorder.start();
  setTimeout(()=>{if(recorder.state==="recording"){mark("fight");play("light",.65);}},1700);
  setTimeout(()=>{if(recorder.state==="recording")recorder.stop();mark("fight");},4950);
};
function draw(now){
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(w!==size[0]||h!==size[1]){renderer.setSize(w,h,false);size=[w,h];}
  const elapsed=active?(now-active.start)/1000*active.speed:-1,d=active?.kind==="heavy"?.52:.25;
  const index=elapsed<0?-1:Math.floor(elapsed/d);
  const hit=index>=0&&index<(active?.kind==="heavy"?1:4);
  const age=hit?elapsed-index*d:10, kind=hit?active.kind:"";
  let desc=hit?(kind==="heavy"?"Heavy · rising strike":(index+1)+"/4 · "+beats[index]):"Idle stance";
  if(desc!==shown){shown=desc;cue.textContent=desc;}
  for(const [i,{s,p,cam,old}] of views.entries()){
    const [pos,aim]=angles[angle];cam.position.set(...pos);cam.lookAt(...aim);
    const left=Math.floor(i*w/2),viewW=Math.floor((i+1)*w/2)-left;
    cam.aspect=viewW/Math.max(1,h);cam.updateProjectionMatrix();
    poseNaruto(p,{step:now*.003,age,kind,strike:index+1});
    if(angle!=="fight"&&!kind){
      p.body.rotation.set(0,0,0);p.body.position.y=0;
      p.naruto.head.rotation.set(0,0,0);
      p.arms.forEach((a,j)=>a.rotation.set(-.04,0,j===0?-.15:.15));
      p.naruto.elbows.forEach(e=>e.rotation.set(-.12,0,0));
      p.legs.forEach((a,j)=>a.rotation.set(0,0,j===0?-.045:.045));
      p.naruto.knees.forEach(e=>e.rotation.set(0,0,0));
    }
    renderer.setViewport(left,0,viewW,h);renderer.setScissor(left,0,viewW,h);renderer.render(s,cam);
  }
  requestAnimationFrame(draw);
}
requestAnimationFrame(draw);
