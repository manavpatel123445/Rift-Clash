// Presentation follows a live, once-resolved combat event. All collision,
// movement authority and health remain in the director and duel controllers.
import * as T from 'three';
import {overlayUltimateAttacker,overlayUltimateReceiver} from './ultimate-choreo.js';
import {finishActing,receiveActing} from './cinematic-acting.js';
import {frameUltimateShot} from './ultimate-shot-framing.js';
import {windFollowThroughPose} from './playable-wind.js';
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),C=T.MathUtils.clamp;
const ease=x=>{x=C(x,0,1);return x*x*(3-2*x)};
const band=(t,a,b)=>ease((t-a)/(b-a));
const known=/^(hit|knockdown|knockback|getUp)$/;
const k=s=>s.toLowerCase().replace(/[^a-z0-9]/g,'');
const E=new T.Euler(),local=new T.Quaternion(),prior=new WeakMap();
function bones(a){a.ultimateBones??=new Map(a.bones.map(o=>[k(o.name),o]));return a.ultimateBones;}
function offset(a,name,x,y,z,w){
 const b=bones(a).get(name);if(!b||w<.0001)return;
 let q=prior.get(b);if(!q)prior.set(b,q={base:new T.Quaternion(),prev:new T.Quaternion(0,0,0,0)});
 if(Math.abs(b.quaternion.dot(q.prev))>.999999999)b.quaternion.copy(q.base);
 q.base.copy(b.quaternion);b.quaternion.multiply(local.setFromEuler(E.set(x*w,y*w,z*w)));q.prev.copy(b.quaternion);
}
const signProfiles={
 barrage:{chest:[.17,-.15,.035],upperarml:[-.19,.15,-.19],upperarmr:[-.17,-.13,.17],forearml:[-.29,-.40,-.22],forearmr:[-.28,.41,.24]},
 mega:{chest:[.16,.13,-.05],upperarml:[-.22,.16,-.16],upperarmr:[-.26,-.10,.11],forearml:[-.27,-.27,-.24],forearmr:[-.40,.37,.17]}
};
const styles={'tailed-beast-bomb':'bomb','uzumaki-barrage':'barrage','rasenshuriken':'wind','massive-rasengan-mega-barrage':'mega'};
// A short post-hit blend on Mega's visible arm/recovery handoff. The
// hit has already resolved; don't filter collision or the world-space root.
// Filter the airborne knee/foot only until its recovery plant.
function softenMegaSettle(a,s,age,dt){
 if(s.style!=='mega'||s.outcome!=='hit'||age<1.47||age>2.11||!(dt>0))return;
 if(!s.settleRig){
  s.settleRig=Array.from(bones(a),([key,b])=>({key,b,q:b.quaternion.clone()}))
   .filter(v=>/^(spine|chest|clavicle|upperarm|forearm|hand|thigh|shin|foot)/.test(v.key));
  return;
 }
 for(const {key,b,q} of s.settleRig){
  const lower=/^(thigh|shin|foot)/.test(key);
  const blend=T.MathUtils.lerp(lower?8:7,lower?116:68,band(age,lower?1.84:1.96,2.11));
  q.slerp(b.quaternion,1-Math.exp(-Math.min(dt,.05)*blend));
  b.quaternion.copy(q);
 }
}
function face(a,n,x){for(const m of a.morph??[]){const ix=m.morphTargetDictionary?.[n];if(ix!==undefined)m.morphTargetInfluences[ix]=Math.max(m.morphTargetInfluences[ix],C(x,0,1));}}
export class LiveUltimateDirection {
 constructor(d){this.d=d;this.actions=new Map();this.uid=0;this.receiver=new WeakMap();this.center=V();this.forward=V();this.aim=V();}
 begin(a,recipe,action){
  const p={id:++this.uid,recipe,style:styles[recipe.id],a,action,start:this.d.time,until:this.d.time+recipe.total,finished:false,resolved:false,p:V(),pose:{},dir:V(0,0,1).applyQuaternion(a.root.quaternion)};
  this.actions.set(a,p);
  this.d.record({event:'ultimate-choreography-start',element:recipe.id,castId:p.id});return p;
 }
 get(a){return this.actions.get(a);}
 reset(){this.actions.clear();this.receiver=new WeakMap();}
 locked(a){const s=this.get(a);return !!s&&this.d.time<Math.min(s.until,s.unlockAt??Infinity)&&!s.finished;}
 accept(s,h,p,v){
  if(!s||s.resolved)return false;
  s.resolved=true;s.outcome=h.outcome;s.contact=this.d.time;s.p.copy(p);s.victim=v??null;
  if(h.outcome==='hit'&&v){this.receiver.set(v,s);s.unlockAt=this.d.time+s.recipe.flight+.32;}
  else s.until=Math.min(s.until,this.d.time+(h.outcome==='block'||h.outcome==='parry'?.58:1.03));
  return true;
 }
 cancel(a,why='interrupted',delay=.33){
  const s=this.get(a);if(!s||s.resolved)return;
  s.resolved=true;s.contact=this.d.time;s.outcome=why;s.until=Math.min(s.until,this.d.time+delay);
 }
 pose(actors,dt){
  const d=this.d,t=d.time;
  for(const [a,s] of this.actions){
   if(!actors.includes(a)){this.actions.delete(a);continue;}
   const u=t-s.start,tail=1-band(t,s.until-.62,s.until);
   if(t>=s.until){
    this.actions.delete(a);s.finished=true;d.record({event:'ultimate-choreography-end',element:s.recipe.id,castId:s.id,outcome:s.outcome??'finished',elapsed:+u.toFixed(3)});
    continue;
   }
   const name=a.motionController?.action?.entry.id??'';
   if(!s.resolved&&known.test(name)&&s.action!==a.motionController?.action&&!s.cast?.released)this.cancel(a);
   if(s.outcome==='interrupted'||known.test(name)||(s.unlockAt!==undefined&&t>=s.unlockAt))continue;
   const charge=band(u,.05,s.recipe.warmup*.78)*(1-band(u,s.recipe.warmup-.03,s.recipe.warmup+.20))*tail;
   const launch=band(u,s.recipe.warmup-.20,s.recipe.warmup+.05)*(1-band(u,s.recipe.warmup+.095,s.recipe.warmup+.45))*tail;
   const age=s.contact===undefined?-1:t-s.contact;
   const drive=s.outcome==='hit'?band(age,.61,1.32)*(1-band(age,1.78,2.10))*tail:0;
   const recover=s.outcome==='hit'?band(age,s.recipe.flight-.37,s.recipe.flight-.10)*(1-band(age,s.recipe.flight+.02,s.recipe.flight+.29))*tail:0;
   if(s.style==='bomb'){
    overlayUltimateAttacker(a,C(u/s.recipe.warmup*1.82,.0,3.12),s.pose);
    offset(a,'pelvis',.13,-.07,.051,charge);offset(a,'head',-.16,.11,0,charge);
    offset(a,'chest',.18,.32,-.18,launch);
   }else if(s.style==='wind'){
    offset(a,'pelvis',.12,-.31,-.074,charge);offset(a,'chest',-.19,.41,.16,charge);
    offset(a,'shinl',.23,.05,-.03,charge);
    offset(a,'spine001',.19,-.47,-.13,launch);offset(a,'head',-.17,.24,.058,launch);
    a.sageBlend=tail*band(u,.04,.30);
   }else{
    for(const [b,rot] of Object.entries(signProfiles[s.style]))offset(a,b,...rot,charge);
    // Authored profile offsets ride on the existing skinned heavy/locomotion
    // clips. Body anticipation remains readable even with VFX disabled.
    offset(a,'chest',.20,-.30,-.11,launch);
    if(drive>0){
     const kick=band(age,.83,1.49)*(1-band(age,1.58,2.13));
     a.root.position.y+=kick*(s.style==='mega'?.52:.68);
     a.root.rotation.x+=.19*kick;
     offset(a,'pelvis',.11,-.26,-.09,drive);
     offset(a,'chest',.23,.35,.11,drive);
     offset(a,'upperarmr',-.48,.14,.26,drive);offset(a,'forearmr',-.22,.35,.05,drive);
     offset(a,'upperarml',.19,-.25,-.28,drive);offset(a,'thighr',-.28,.06,.08,drive);
    }
    if(s.style==='mega')a.sageBlend=tail*band(u,.05,.36);
   }
   offset(a,'pelvis',.11,.04,.025,recover);offset(a,'chest',.13,-.13,.04,recover);
   offset(a,'upperarmr',.10,.09,-.12,recover);offset(a,'upperarml',-.12,-.08,.10,recover);
   const donor=finishActing(a,s,age,s.releaseTime===undefined?-1:t-s.releaseTime);
   if(s.style==='wind'&&s.releaseTime!==undefined&&t-s.releaseTime<=.205)windFollowThroughPose(a,t-s.releaseTime);
   if(donor&&!s.donorLogged){s.donorLogged=true;d.record({event:'ultimate-donor-finish',element:s.recipe.id,castId:s.id});}
   softenMegaSettle(a,s,age,dt);
   face(a,'Determined',.88*charge+.70*drive);face(a,'Shout',.82*launch+.61*drive);
   a.root.updateMatrixWorld(true);
  }
  for(const a of actors){
   const s=this.receiver.get(a);if(!s)continue;
   const elapsed=t-s.contact,span=s.recipe.flight;
   if(elapsed<-.01)continue;
   if(elapsed>span+.03){this.receiver.delete(a);continue;}
   const hold=s.style==='barrage'?.085:s.style==='wind'?.105:.115;
   const u=C((elapsed-hold)/Math.max(.01,span-hold-.04),0,1);
   // Rapid takeoff, a brief readable apex, then a distinctly faster descent
   // for the barrage finish. Storm-style weight comes from ground resistance.
   const apex=s.style==='barrage'?.66:s.style==='mega'?.55:.37;
   const arc=u<apex?1-Math.pow(1-u/apex,1.75):1-Math.pow((u-apex)/(1-apex),s.style==='barrage'?2.9:1.72);
   const lift=Math.max(0,arc)*s.recipe.launch;
   const torque=Math.sin(Math.PI*u)*(s.style==='wind'?.39:s.style==='mega'?.25:.18);
   const buckle=band(elapsed,0,.039)*(1-band(elapsed,hold*.70,hold+.05));
   const bite=band(elapsed,0,.025)*(1-band(elapsed,.028,.096));
   const brace=s.style==='barrage'?.75:1;
   // Planar push and collision still run in ArenaDuel. The same raised root
   // is sampled by duel hurt volumes, not drawn as a disconnected ghost.
   a.root.position.y+=lift-.075*buckle*brace;
   a.root.rotation.x+=.22*buckle-.24*lift;
   offset(a,'pelvis',-.12,0,.10,buckle);offset(a,'chest',-.44*brace,.14,-.09,buckle);
   offset(a,'head',.29,-.14,.10,bite);offset(a,'claviclel',-.12,0,-.21,buckle);
   offset(a,'clavicler',-.15,0,.20,buckle);offset(a,'thighl',-.25,.07,0,buckle);
   offset(a,'thighr',-.23,-.07,0,buckle);offset(a,'shinl',.46,0,0,buckle);offset(a,'shinr',.42,0,0,buckle);
   a.root.rotation.z+=torque;
   s.reactionPose??={};overlayUltimateReceiver(a,elapsed/span*1.12,s.reactionPose);
   receiveActing(a,s,u);
   const pain=.77*Math.sin(Math.PI*u)+.62*buckle;
   face(a,'Angry',pain*.46);face(a,'Jaw open',pain*.57);
   face(a,'Eye close L',pain*.50);face(a,'Eye close R',pain*.43);a.root.updateMatrixWorld(true);
   if(dt>0&&elapsed>=s.recipe.pressure&&!s.pressureShown){
    s.pressureShown=true;
    if(d.settings.enabled){
     const floor=V(s.p.x,-.021,s.p.z),profiles={bomb:[0xffd995,1.24],barrage:[0xf0cc9b,.74],wind:[0xc6efff,1.09],mega:[0x8cdcff,.94]},[color,radius]=profiles[s.style];
     d.vfx.emit('shockwave',floor,{color,radius,scale:.90,intensity:.56,direction:s.dir});
     d.vfx.emit('dust',floor,{color,scale:.66,intensity:.52,direction:s.dir});
    }
    d.audio.play(s.style==='wind'?'wind':s.style==='barrage'?'stone':'chakra',{strength:s.style==='bomb'?.79:.54,pitch:s.style==='bomb'?.63:s.style==='mega'?1.14:1});
    d.record({event:'ultimate-pressure',element:s.recipe.id,castId:s.id});
   }
   if(dt>0&&elapsed>=span-.025&&!s.landed){
    s.landed=true;
    const p=a.root.position.clone().setY(-.021);
    d.record({event:'ultimate-ground-recovery',element:s.recipe.id,castId:s.id,world:p.toArray()});
    // No second hit, damage, or contact query at the slam.
    const land={bomb:[2.48,2.41,0xffc183],wind:[1.80,1.39,0xd9f8ff],barrage:[1.21,1.31,0xeac096],mega:[1.87,1.63,0x80e9ff]}[s.style];
    const debris=d.result('ground-slam',p,{level:'special',direction:s.dir,color:land[2],terrain:{radius:land[0],force:land[1]}});
    d.record({event:'ultimate-local-destruction',element:s.recipe.id,position:p.toArray(),broken:(debris??[]).map(x=>x.id)});
    d.duel.controllers?.[actors.indexOf(a)]?.trigger('knockdown');
   }
  }
 }
 camera(c,a){
  const s=this.get(a),d=this.d;if(!s||!d.settings.actionCamera||d.fight)return;
  frameUltimateShot(c,d,s,a);
 }
}
