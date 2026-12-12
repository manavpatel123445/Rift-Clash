import * as T from 'three';
import {clone as cloneSkin} from '../vendor/three-examples/utils/SkeletonUtils.js';
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z), s=(t)=>{t=T.MathUtils.clamp(t,0,1);return t*t*(3-2*t);};
const sat=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const END=3.06;
const mixYaw=(a,b,w)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*w;
const liftPulse=(u,peak)=>Math.sin((Math.PI/2)*(u<peak?u/peak:1+(u-peak)/(1-peak)));
const PROFILE=Object.freeze({id:'uzumaki-barrage',color:0xffca8b,impact:'ground-slam',range:2.54});
const data=[
 {side:-1,name:'Punch Right',marker:'hand.R',at:.39,pose:.39,reach:1.20,stick:.02,width:.18},
 {side: 1,name:'Side Kick',marker:'foot.R',at:.88,pose:7/12,reach:2.30,stick:.065,width:.17}
];
const norm=x=>String(x??'').toLowerCase().replace(/[^a-z0-9]/g,'');
let nextId=0;
const timing=Object.freeze({chase:.50,riseStrike:1.02,airStrike:1.61,finisher:2.19,landing:2.59});
const followSpecs=[
 {side:-1,clip:'Aerial Attack',bone:'foot.R',peak:.667,at:timing.riseStrike,load:.43,tail:.43,label:'rising kick',height:.88,yaw:-.84,curve:.24,hop:.47,top:.77,bank:.16,lean:-.12,inRate:1.56,outRate:1.23,ramp:.14,tint:0xffd29a},
 {side:1,clip:'Roundhouse Kick',bone:'foot.R',peak:.583,at:timing.airStrike,load:.49,tail:.49,label:'aerial roundhouse',height:.97,yaw:.85,curve:.64,hop:.29,top:.55,bank:-.24,lean:.04,inRate:1.29,outRate:1.36,ramp:.18,tint:0xffeece},
 {side:-1,clip:'Heavy Kick',bone:'shin.R',peak:.80,at:timing.finisher,load:.52,tail:.45,label:'descending finisher',height:.59,yaw:-.33,curve:.13,hop:.82,top:.56,bank:.10,lean:.27,inRate:1.43,outRate:1.62,ramp:.10,tint:0xffad73}
];
function puppet(asset,beat){
 const {headAsset,clips}=asset;if(!headAsset||!clips)return null;
 const model=cloneSkin(headAsset), wrapper=new T.Group();wrapper.add(model);
 const strip=[],bones=new Map();let witness=null;
 model.traverse(o=>{if(o.isBone)bones.set(norm(o.userData?.name??o.name),o);if(o.isMesh&&!o.children.length&&/silhouette|outline/i.test(o.name))strip.push(o);
   if(o.isBone&&(norm(o.name)===norm(beat.marker)||norm(o.userData?.name)===norm(beat.marker)))witness=o;
 });strip.forEach(o=>o.removeFromParent());
 const donor=clips.find(c=>c.name==='S9D '+beat.name), base=clips.find(c=>c.name==='S9D Combat Idle');if(!donor||!witness)return null;
 const mixer=new T.AnimationMixer(model), move=mixer.clipAction(donor), idle=base&&mixer.clipAction(base);
 move.play();move.paused=true;if(idle){idle.play();idle.paused=true;}
 const runClip=clips.find(c=>c.name==='S9D '+(beat.side<0?'Run Start':'Pivot Left'));
 const run=runClip&&mixer.clipAction(runClip);
 if(run){run.play();run.paused=true;run.setEffectiveWeight(0);}
 const extras=new Map();
 for(const a of followSpecs.filter(a=>a.side===beat.side)){
  const clip=clips.find(c=>c.name==='S9D '+a.clip),socket=bones.get(norm(a.bone))??witness;
  if(clip&&socket){const action=mixer.clipAction(clip);action.play();action.paused=true;action.setEffectiveWeight(0);extras.set(a.clip,{action,dur:clip.duration,socket});}
 }
 const sample=(t,w=1,clock=0,extra=null,pre=0)=>{
  const picked=extras.get(extra),current=picked?.action??move;
  for(const {action} of extras.values())action.setEffectiveWeight(0);move.setEffectiveWeight(0);
  current.time=sat(t,0,(picked?.dur??donor.duration)-.00001);current.setEffectiveWeight(w);
  const prep=run?sat(pre)*(1-w):0;
  if(run){run.time=(.06+clock*.89)%runClip.duration;run.setEffectiveWeight(prep);}
  if(idle){idle.time=clock%base.duration;idle.setEffectiveWeight(1-w-prep);}
  mixer.update(0);wrapper.updateMatrixWorld(true);
 };
 return {wrapper,mixer,sample,extras,witness,beat,old:V(),point:V(),hasOld:false,spawned:false,hidden:false,start:V(),end:V(),exit:V()};
}
export class PlayableBarrage{
 constructor(d,{actor,source=actor,onContact,target}={}){
  this.d=d;this.actor=actor;this.onContact=onContact;this.profile=PROFILE;this.dir=V(0,0,1);this.side=V(1,0,0);this.origin=V();this.age=0;this.phase='prepare';this.id=++nextId;this.target=target;this.choreography=timing;this.endAge=END;this.followBeats=followSpecs.map(q=>({...q}));this.mark=V();
  this.live=new T.Group();this.live.name='Playable 5K Barrage '+this.id;this.live.visible=false;d.scene.add(this.live);
  this.clones=data.map(beat=>puppet(source,beat)).filter(Boolean);for(const c of this.clones){c.wrapper.visible=false;this.live.add(c.wrapper);}
 }
 prepare(p){if(p?.isVector3)this.origin.copy(p);return this;}
 charge(p,progress){
  if(this.phase!=='prepare')return;
  const root=this.actor?.root,q=root?root.getWorldPosition(V()):this.origin.clone(),enhanced=this.d.settings.enabled;
  const face=V(0,0,1).applyQuaternion(root?root.getWorldQuaternion(new T.Quaternion()):new T.Quaternion());face.y=0;face.normalize();
  const right=V(face.z,0,-face.x),yaw=Math.atan2(face.x,face.z);
  if(progress>=.28&&!this.wound){this.wound=true;if(enhanced){this.d.vfx.emit('smoke',q.clone().add(V(0,.49,0)),{scale:.63,intensity:.72,color:0xe2e4ee});this.d.audio.play('whiff',{strength:.61,pitch:.81});}}
  const c=this.clones[0];
  if(progress>=.68&&c){
   this.live.visible=c.wrapper.visible=true;c.wrapper.position.copy(q).addScaledVector(face,-.13).addScaledVector(right,-.37);c.wrapper.rotation.y=yaw+.31;
   c.sample(.045,.34+(progress-.68)*.45,progress*.72,null,.64*s((progress-.68)/.23));
   if(!c.spawned){c.spawned=true;this.d.record?.({event:'barrage-beat',stage:'shadow clone sign',visualOnly:true,actor:c.beat.side});
    if(enhanced){this.d.vfx.emit('smoke',c.wrapper.position.clone().add(V(0,.57,0)),{scale:.94,color:0xf1e8e4});this.d.audio.play('release',{strength:.54,pan:-.32,pitch:.78});}}
  }
 }
 release(p,direction){
  if(this.phase!=='prepare')return false;
  if(this.actor?.root)this.actor.root.getWorldPosition(this.origin);else if(p?.isVector3)this.origin.copy(p);
  this.dir.copy(direction??V(0,0,1));this.dir.y=0;if(this.dir.lengthSq()<1e-6)this.dir.set(0,0,1);else this.dir.normalize();
  this.side.set(this.dir.z,0,-this.dir.x);
  const yaw=Math.atan2(this.dir.x,this.dir.z);
  for(const c of this.clones){const q=c.beat;
   c.wrapper.rotation.y=yaw-q.side*.31;c.wrapper.position.set(0,0,0);c.sample(q.pose);
   const hand=c.witness.getWorldPosition(V());hand.y=0;
   c.end.copy(this.origin).addScaledVector(this.dir,q.reach).addScaledVector(this.side,q.side*q.stick).sub(hand);
   c.start.copy(this.origin).addScaledVector(this.dir,q.side<0?-.13:.22).addScaledVector(this.side,q.side*(q.side<0?.37:.72));
   c.exit.copy(c.end).addScaledVector(this.dir,.32).addScaledVector(this.side,q.side*.57);
  }
  this.age=0;this.phase='travel';return true;
 }
 follow(t,enhanced){
  const u=t-this.hitAge,subject=this.target?.(),p=subject?.root?.getWorldPosition(V());
  const frame=sat(t-(this.followAt??t-1/60),.001,.10);this.followAt=t;
  const gain=1-Math.exp(-frame*24),distant=this.d.settings.tier==='Distant';
  if(p)this.mark.lerp(p,gain);
  this.phase=this.landing?'recovery':u>=1.7?'finisher':u>=timing.chase?'chase':'impact';
  for(const c of this.clones){
   const available=this.followBeats.filter(q=>q.side===c.beat.side&&c.extras.has(q.clip));
   let active=null;
   for(const q of available){
    const earliest=Math.max(q.at-q.load,c.beat.at+.44-this.hitAge);
    if(u>=earliest&&u<=q.at+q.tail){active={q,earliest};break;}
   }
   if(!active){
    if(t<c.beat.at+.44)continue;
    const fadeAt=timing.landing+.16+(c.beat.side>0?.12:0);
    if(u>=fadeAt){
     if(c.wrapper.visible&&enhanced)this.d.vfx.emit('smoke',c.wrapper.position.clone().add(V(0,.54,0)),{scale:.83,color:0xeddfd4});
     c.wrapper.visible=false;continue;
    }
    const reset=s((u-(timing.finisher+.13))/.46);c.wrapper.position.y=T.MathUtils.lerp(c.wrapper.position.y,this.origin.y,reset);
    c.wrapper.visible=true;c.sample(.10,0,t+c.beat.side*.08);continue;
   }
   const {q,earliest}=active,{socket}=c.extras.get(q.clip),yaw=Math.atan2(this.dir.x,this.dir.z)-q.yaw;
   if(!q.ready){
    q.ready=true;q.start=c.wrapper.position.clone();q.yawStart=c.wrapper.rotation.y;q.smoothEnd=V();q.off=V();
    c.wrapper.rotation.set(0,yaw,0);c.sample(q.peak,1,u,q.clip);
    socket.getWorldPosition(q.off).sub(c.wrapper.getWorldPosition(V()));
    this.d.record?.({event:'barrage-beat',stage:q.label+' approach',visualOnly:true});
    if(enhanced){this.d.audio.play('whiff',{strength:.62,pan:q.side*.27,pitch:.86});this.d.vfx.emit('speed',q.start.clone().add(V(0,.62,0)),{scale:.50,intensity:.47,direction:this.dir,color:0xffd4a0});}
   }
   const tip=this.mark.clone().add(V(0,q.height,0)).addScaledVector(this.side,q.side*.10);
   const end=tip.clone().sub(q.off);
   const dx=end.x-this.mark.x,dz=end.z-this.mark.z,clearance=Math.hypot(dx,dz);
   if(clearance<.45){const a=clearance>.001?dx/clearance:q.side,b=clearance>.001?dz/clearance:0;end.x=this.mark.x+a*.45;end.z=this.mark.z+b*.45;}
   const wall=this.d.solid?.bounds;
   if(wall){end.x=sat(end.x,wall.minX+.26,wall.maxX-.26);end.z=sat(end.z,wall.minZ+.26,wall.maxZ-.26);}
   end.y=sat(end.y,this.origin.y+.16,this.origin.y+2.40);
   if(!q.endReady){q.endReady=true;q.smoothEnd.copy(end);}else q.smoothEnd.lerp(end,gain);
   const transit=sat((u-earliest)/Math.max(.13,q.at-earliest)),jump=s(transit),land=s((u-q.at)/q.tail),arc=Math.sin(Math.PI*transit);
   c.wrapper.visible=true;c.wrapper.rotation.set(q.lean*arc,mixYaw(q.yawStart,yaw,s(transit/.78)),q.bank*arc);
   c.wrapper.position.copy(q.start).lerp(q.smoothEnd,jump)
    .addScaledVector(this.side,q.side*q.curve*arc).addScaledVector(this.dir,-.14*q.curve*arc);
   c.wrapper.position.y+=q.hop*liftPulse(transit,q.top);
   if(u>q.at){c.wrapper.position.addScaledVector(this.side,q.side*.31*land);c.wrapper.position.addScaledVector(this.dir,.29*land);c.wrapper.position.y=T.MathUtils.lerp(c.wrapper.position.y,this.origin.y,land);}
   const blend=s((u-earliest)/q.ramp)*(1-s((u-q.at-.065)/(q.tail-.065)));
   const local=q.peak+(u-q.at)*(u<=q.at?q.inRate:q.outRate);
   c.sample(local,blend,t,q.clip,0);socket.getWorldPosition(c.point);
   if(enhanced&&!distant&&!q.ghost&&transit>=.57&&transit<.95){
    q.ghost=true;this.d.vfx.afterimage?.(c.wrapper,{color:q.tint,ghost:true,points:this.d.settings.tier==='Ultra'?92:54,life:.18,size:.028});
   }
   if(enhanced&&u>=q.at-.18&&u<=q.at+.16)this.d.vfx.trail('p5k-follow'+this.id+q.clip,c.point,{style:q.at===timing.airStrike?'roundhouse':'aerial',width:distant?.13:q.at===timing.finisher?.25:.185,life:distant?.13:.18,intensity:1.13,color:q.tint});
   if(!q.peakPassed&&u>=q.at){q.peakPassed=true;const near=c.point.distanceTo(tip)<.64;
    this.d.record?.({event:'barrage-beat',stage:q.label,visualOnly:true,near,position:c.point.toArray()});
    if(enhanced&&near){const direction=tip.clone().sub(c.wrapper.position).normalize();this.d.vfx.emit('speed',c.point,{scale:.83,intensity:.86,direction,color:0xfee4b8});this.d.audio.play('kick',{strength:.43,pan:q.side*.25,pitch:.92});}}
  }
  if(u>=timing.landing&&!this.landing){this.landing=true;const floor=this.mark.clone();floor.y=-.015;
   this.d.record?.({event:'barrage-beat',stage:'ground finish',visualOnly:true,position:floor.toArray()});
   if(enhanced){this.d.vfx.emit('dust',floor,{color:0xbda58c,scale:1.11,direction:this.dir});this.d.vfx.emit('shockwave',floor,{color:0xffce98,radius:1.10,scale:1.15,groundY:-.021});this.d.audio.play('stone',{strength:.68,pitch:.83});}
  }
 }
 step(dt,{trace,onMiss}={}){
  if(this.phase==='done'||this.phase==='prepare'||!(dt>0))return false;
  const before=this.age;this.age+=Math.min(.10,dt);const t=this.age, enhanced=this.d.settings.enabled;
  this.live.visible=true;
  let found=null;
  for(const c of this.clones){
   const q=c.beat, i=q.side<0?0:1, appear=i? .40:0, leave=q.at+.44;
   if(t<appear)continue;
   if(!c.spawned){c.spawned=true;if(enhanced){this.d.vfx.emit('smoke',c.start.clone().add(V(0,.52,0)),{scale:.84,intensity:1.0,color:0xeeeaf2});this.d.audio.play('release',{strength:.55,pan:.37*q.side,pitch:.82+i*.15});}}
   if(t>=leave){
    if(this.hitAge===undefined&&!c.hidden){c.hidden=true;c.wrapper.visible=false;if(enhanced)this.d.vfx.emit('smoke',c.wrapper.position.clone().add(V(0,.6,0)),{scale:.77,color:0xdfe6f1});}continue;
   }
   c.wrapper.visible=true;
   const run=s((t-appear)/(q.at-appear)), fade=s((t-q.at)/.39), load=s((t-appear)/.13)*(1-s((t-q.at-.09)/.29));
   c.wrapper.position.copy(c.start).lerp(c.end,run).lerp(c.exit,fade);
   const prep=1-s((t-appear-.035)/.105);
   c.sample(q.pose+(t-q.at)*1.6,load,t+i*.28,null,prep);
   if(enhanced&&!c.planted&&t>=appear+(i?.19:.13)){
    c.planted=true;const floor=c.wrapper.position.clone().setY(-.013);
    this.d.vfx.emit('dust',floor,{color:0xcab69b,scale:i?.56:.43,intensity:.66,direction:this.dir});
   }
   c.witness.getWorldPosition(c.point);
   if(t>=q.at-.15&&t<=q.at+.11&&enhanced)this.d.vfx.trail('p5k'+this.id+'-'+i,c.point,{style:i?'roundhouse':'cross',width:i?.225:.14,life:.155,intensity:1.18,color:PROFILE.color});
   if(!this.resolved&&!found&&typeof trace==='function'&&t>=q.at-(i?.144:.225)&&before<=q.at+.12){
    const h=trace(c.hasOld?c.old:c.point,c.point,q.width);
    if(h?.outcome&&h.outcome!=='miss')found={h,p:h.point?V(h.point.x,h.point.y,h.point.z):c.point.clone()};
   }
   c.old.copy(c.point);c.hasOld=true;
  }
  if(found&&!this.resolved){
   this.resolved=true;this.phase='impact';this.contact=found.h;
   this.onContact?.(found.p,found.h,this);
   if(found.h.outcome==='hit'){this.hitAge=t;this.mark.copy(found.p).setY(this.origin.y);this.endAge=Math.min(3.75,Math.max(END,t+timing.landing+.41));}
   if(enhanced&&found.h.outcome==='hit')this.d.vfx.emit('speed',found.p,{scale:.86,intensity:1.07,direction:this.dir,color:PROFILE.color});
  }
  if(t>1.24&&!this.resolved&&!this.miss){this.miss=true;this.phase='recovery';onMiss?.();}
  if(this.hitAge!==undefined)this.follow(t,enhanced);
  if(t>=this.endAge){this.dispose();return false;}
  return true;
 }
 dispose(){if(this.phase==='done')return;this.phase='done';for(const c of this.clones)c.mixer.stopAllAction();this.live.removeFromParent();}
}
