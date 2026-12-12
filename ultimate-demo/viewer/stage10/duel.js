import * as T from 'three';

const floor=-.021, body=.24, hz=1/120;
const clamp=(x,l,h)=>Math.max(l,Math.min(h,x));
const angle=x=>Math.atan2(Math.sin(x),Math.cos(x));
const modes=new Set(['reactive','open','guard','parry','evade','counter']);
const difficultyProfiles=Object.freeze({
 easy:{windup:.30, opening:1.0,think:.92,reach:.76,guard:[false,false,true,false],attacks:['jab','cross','frontKick','jab'],dash:false},
 normal:{windup:.16,opening:.72,think:.63,reach:.83,guard:['block',false,'dodge','block',false],attacks:['jab','cross','frontKick','comboA','charge','roundhouse'],dash:true},
 hard:{windup:.09,opening:.54,think:.39,reach:.91,guard:['block','parry','dodge','block','counter',false],attacks:['jab','comboB','roundhouse','cross','charge','comboC','heavy'],dash:true}
});
const isAttack=id=>/^(combo[ABC]|jab|cross|heavy|uppercut|launcher|.+Kick|aerialAttack|roundhouse|charge)$/.test(id??'');
const profiles=[
 ['torso','spine.002','chest',.48,.214,.260,.149],
 ['head','head',null,0,.124,.132,.109],
 ['hips','pelvis','spine.001',.05,.181,.164,.142],
 ['thigh.L','thigh.L','shin.L',.47,.089,.147,.083],
 ['thigh.R','thigh.R','shin.R',.47,.089,.147,.083],
];
const ups=new T.Vector3(0,1,0);
const key=x=>x?.toLowerCase().replace(/[^a-z0-9]/g,'');
const duelBoneMaps=new WeakMap();
export function duelMargin(p,target){
 let best=Infinity,part=null;
 for(const v of target.volumes){
  // World => local yaw. Profiles follow bone positions; thigh ellipsoids
  // also follow the direction from thigh to shin and are not inflated on a whiff.
  const x=p.x-v.p.x,y=p.y-v.p.y,z=p.z-v.p.z;
  const m=Math.hypot(x*v.axes[0]/v.r[0]+y*v.axes[1]/v.r[0]+z*v.axes[2]/v.r[0],
   (x*v.axes[3]+y*v.axes[4]+z*v.axes[5])/v.r[1],(x*v.axes[6]+y*v.axes[7]+z*v.axes[8])/v.r[2]);
  const d=(m-1)*v.minR;
  if(d<best){best=d;part=v.id;}
 }
 return {distance:best,part};
}
function vec(b){return new T.Vector3().setFromMatrixPosition(b.matrixWorld);}
function makeVolumes(actor){
 let by=duelBoneMaps.get(actor);if(!by){by=new Map(actor.bones.map(b=>[key(b.name),b]));duelBoneMaps.set(actor,by);}
 const out=[],yaw=actor.root.rotation.y,co=Math.cos(yaw),si=Math.sin(yaw);
 for(const [id,start,end,k,rx,ry,rz] of profiles){
  const from=by.get(key(start)),to=end&&by.get(key(end));
  if(!from)continue;
  const p=vec(from),q=to&&vec(to),h=new T.Vector3(co,0,-si),u=ups.clone();
  if(id==='head')p.y+=.081;
  if(q){
   if(id.startsWith('thigh'))u.subVectors(p,q).normalize();
   p.lerp(q,k);
  }
  const z=new T.Vector3().crossVectors(h,u).normalize();
  h.crossVectors(u,z).normalize();
  out.push({id,p,r:[rx,ry,rz],minR:Math.min(rx,ry,rz),axes:[...h,...u,...z]});
 }
 return out;
}
export class ArenaDuel {
 constructor(director){
  this.director=director;this.controllers=null;this.actors=null;this.targets=null;
  this.mode='reactive';this.active=false;this.next=0;this.seenThreat=null;this.response=0;this.responseThreat=null;this.resetAI();
  this.health=[100,100];this.velocity=[{x:0,z:0},{x:0,z:0}];this.pendingLaunch=[null,null];this.grounded=[true,true];this.actions=[null,null];
  this.closest=Infinity;this.steps=0;this.yawDiff=[0,0];this.bodySpan=2*body;this.debugDraw=[];
  this.marker=new T.Group();this.marker.name='Independent duel hurtbox display';director.scene.add(this.marker);
  const g=new T.SphereGeometry(1,12,8),m=new T.MeshBasicMaterial({wireframe:true,transparent:true,opacity:.29,color:0xf09a67,depthWrite:false});
  for(let i=0;i<profiles.length*2;i++){
   const mesh=new T.Mesh(g,m);mesh.visible=false;mesh.renderOrder=1;this.marker.add(mesh);this.debugDraw.push(mesh);
  }
  this.marker.visible=false;
 }
 reset(){
  for(const c of this.controllers??[])c.duelGuard=false;
  this.controllers=null;this.actors=null;this.targets=null;this.next=0;this.seenThreat=null;this.response=0;this.responseThreat=null;
  this.health=[100,100];this.velocity=[{x:0,z:0},{x:0,z:0}];this.pendingLaunch=[null,null];this.grounded=[true,true];this.actions=[null,null];
  this.closest=Infinity;this.steps=0;this.marker.visible=false;this.active=false;this.resetAI();
 }
 resetAI(){
  this.difficulty=null;this.finished=false;this.decision=0;this.defenseChoice=null;this.threatStart=null;this.mobilityAt=-Infinity;this.specialAt=-Infinity;
 }
 chooseOpponent(p,q,d){
  const profile=difficultyProfiles[this.difficulty],attack=p.action;
  const threatening=isAttack(attack?.entry.id)&&attack.exit===null&&d<1.15;
  const facing=Math.abs(this.yawDiff[1])<.53, free=!q.action&&!q.knockedDown&&!q.airborne;
  const now=q.clock;
  const stepIn=profile.reach-.095;
  let forward=d>stepIn?clamp((d-stepIn)*2.45,.13,1):d<.51?-.4:0;
  let strafe=0,guard=false,gait=d>2.15&&this.difficulty==='hard'?'sprint':d>1.17?'run':'walk';
  if(threatening){
   if(attack!==this.responseThreat){
    this.responseThreat=attack;this.threatStart=now;
    this.defenseChoice=profile.guard[this.response++%profile.guard.length];
   }
   forward=d>.97?.13:0;
   if(now-this.threatStart>=profile.windup&&free&&facing){
    if(this.defenseChoice==='block'||this.defenseChoice===true)guard=true;
    if(this.seenThreat!==attack&&d<1.06){
     this.seenThreat=attack;
     if(this.defenseChoice==='parry'){this.order(q,'parry');this.next=now+.42;}
     else if(this.defenseChoice==='dodge'){forward=-.33;strafe=this.response%2?.91:-.91;this.order(q,'dodge',{forward,strafe});this.next=now+.44;}
     else if(this.defenseChoice==='counter'&&attack.t>.24){this.order(q,'jab');this.next=now+.38;}
    }
   }
  }else if(free&&facing&&now>=this.next){
   if(profile.dash&&d>1.62&&d<3.1&&now-this.mobilityAt>2.25){
    this.mobilityAt=now;this.next=now+.33;this.order(q,'dash',{forward:1,strafe:0});
   }else if(d<profile.reach){
    let action=profile.attacks[this.decision++%profile.attacks.length];
    // Use the ordinary validated projectile and charge clip, not an
    // untracked opponent ultimate that would bypass the player's ledger.
    if(action==='charge'){
     if(now-this.specialAt<8)action='frontKick';else this.specialAt=now;
    }
    this.next=now+profile.think;this.order(q,action);
   }
  }
  // Ease around a stationary rival instead of pushing its collider forever.
  if(!threatening&&d<1.08&&d>.69&&facing&&free&&now<this.next&&this.difficulty!=='easy')strafe=(Math.floor(now*1.5)%2?-.27:.27);
  return {forward,strafe,guard,gait};
 }
 before(spec,actors,controllers,dt,worldYaw){
  if(!spec?.duel||actors.length!==2){if(this.active)this.reset();return;}
  this.active=true;this.actors=actors;this.mode=modes.has(spec.duelMode)?spec.duelMode:'reactive';
  this.difficulty=spec.stage11?(Object.hasOwn(difficultyProfiles,spec.difficulty)?spec.difficulty:'normal'):null;
  const p=controllers[0],q=controllers[1];
  if(!this.controllers||this.controllers[0]!==p||this.controllers[1]!==q){
   this.controllers=controllers;const co=Math.cos(worldYaw),si=Math.sin(worldYaw);
   // All scenarios use the same initial 0.86m separation. Long range and
   // flank examples get there using ordinary movement.
   q.x=-si*.86;q.z=co*.86;q.yaw=angle(Math.PI-worldYaw);
   p.x=0;p.z=0;p.yaw=angle(-worldYaw);
   p.feet={L:null,R:null};q.feet={L:null,R:null};
   this.director.record({event:'duel-ready',spacing:.86,mode:this.mode,...(this.difficulty?{difficulty:this.difficulty}:{})});this.next=this.difficulty?difficultyProfiles[this.difficulty].opening:.49;
  }
  this.finished=spec.stage11Finished===true;
  if(this.finished){
   for(const c of controllers)c.setIntent({forward:0,strafe:0,turn:0,guard:false});
   this.steps++;return;
  }
  const dx=q.x-p.x,dz=q.z-p.z,d=Math.hypot(dx,dz);
  const desired=[Math.atan2(dx,dz),Math.atan2(-dx,-dz)];
  this.yawDiff=controllers.map((ctr,i)=>angle(desired[i]-ctr.yaw));
  for(let i=0;i<2;i++){
   const c=controllers[i];c.duelGuard=true;const lock=isAttack(c.action?.entry.id)||c.knockedDown;
   c.setIntent({turn:lock?0:clamp(this.yawDiff[i]*1.8,-1,1)});
   c.readyUntil=Math.max(c.readyUntil,c.clock+.3);
  }
  const veil=this.director.live?.receiver.get(actors[1]);
  if(veil?.contact!==undefined&&this.director.time-veil.contact<veil.recipe.flight-.04){
   q.setIntent({forward:0,strafe:0,turn:0,guard:false});this.steps++;return;
  }
  const attack=p.action,mode=this.mode;let forward=0,strafe=0,guard=false;
  if(this.difficulty&&this.health.some(h=>h<=0)){
   q.setIntent({forward:0,strafe:0,turn:0,guard:false});this.steps++;return;
  }
  if(this.difficulty&&mode==='reactive'){
   q.setIntent(this.chooseOpponent(p,q,d));this.steps++;return;
  }
  if(mode==='guard')guard=true;
  else if(mode==='parry'){
   guard=true;
   if(isAttack(attack?.entry.id)&&attack!==this.seenThreat&&attack.t>=.047){this.seenThreat=attack;this.order(q,'parry');}
  }else if(mode==='evade'){
   if(q.clock>.03){strafe=.88;forward=-.37;}
   if(isAttack(attack?.entry.id)&&attack.t>.026&&attack!==this.seenThreat){this.seenThreat=attack;this.order(q,'dodge',{forward:-1,strafe:0});}
  }else if(mode==='reactive'||mode==='counter'){
   forward=d>.79?clamp((d-.74)*2,0,1):d<.54?-.5:0;
   if(mode==='reactive'&&attack&&isAttack(attack.entry.id)){
    forward=d>.91?.22:0;
    if(attack!==this.responseThreat){this.responseThreat=attack;this.response=(this.response+1)%6;}
    const response=this.response;
    guard=response<4||q.action?.entry.id==='parry';
    if(!q.action&&attack!==this.seenThreat&&attack.t>.095&&d<1.10&&q.clock>=this.next){
     this.seenThreat=attack;this.next=q.clock+.62;
     if(response===4)this.order(q,'parry');
     else if(response===5){strafe=q.clock%2<1?.9:-.9;forward=-.15;this.order(q,'dodge',{forward,strafe});}
    }
   }else if(!q.action&&Math.abs(this.yawDiff[1])<.56&&q.clock>=this.next&&(d<(mode==='counter'?.94:.80))){
    this.next=q.clock+.83;
    this.order(q,mode==='counter'?'heavy':q.clock%3<1.1?'jab':q.clock%3<2.2?'frontKick':'cross');
   }
  }
  q.setIntent({forward,strafe,guard,gait:d>1.25?'run':'walk'});
  this.steps++;
 }
 order(c,action,intent){
  if(intent)c.setIntent(intent);
  const out=c.trigger(action);
  this.director.record({event:'duel-opponent-input',actor:1,action,status:out.status,reason:out.detail});return out;
 }
 movement(i,x,z,feetY){
  const pending=this.pendingLaunch[i];
  if(pending&&this.director.time+1e-7>=pending.time){this.velocity[i]=pending.velocity;this.pendingLaunch[i]=null;
   this.director.record({event:'duel-ultimate-launch',actor:i,source:pending.source,velocity:[pending.velocity.x,pending.velocity.z]});
  }
  const v=this.velocity[i], decay=Math.exp(-hz*8.5);
  const pos={x:x+v.x*hz,z:z+v.z*hz};
  v.x*=decay;v.z*=decay;return pos;
 }
 sample(actors){
  if(!this.active||!this.controllers||actors.length!==2){this.marker.visible=false;return null;}
  this.targets=actors.map((o,index)=>{
   const p=o.root.position;
   return {enabled:true,humanoid:true,duel:true,id:'fighter'+index,index,x:p.x,y:p.y+floor,z:p.z,yaw:o.root.rotation.y,volumes:makeVolumes(o)};
  });
  const dist=Math.hypot(this.targets[0].x-this.targets[1].x,this.targets[0].z-this.targets[1].z);
  this.closest=Math.min(this.closest,dist);
  for(let i=0;i<2;i++){
   const c=this.controllers[i],g=!c.airborne,old=this.grounded[i],name=c.action?.entry.id;
   if(g&&!old)this.director.record({event:'duel-grounded',actor:i,action:name??'neutral'});
   if(name!==this.actions[i]){
    if(['getUp','land','recovery'].includes(name)||name===undefined&&['hit','knockback','getUp','land'].includes(this.actions[i]))
     this.director.record({event:'duel-recovery',actor:i,action:name??'neutral'});
    this.actions[i]=name;
   }
   this.grounded[i]=g;
  }
  this.marker.visible=this.director.settings.debug;
  if(this.marker.visible){
   const mat=new T.Matrix4(),w=new T.Vector3(),u=new T.Vector3(),v=new T.Vector3();
   const all=this.targets.flatMap(t=>t.volumes);
   this.debugDraw.forEach((mesh,i)=>{const x=all[i];mesh.visible=!!x;if(!x)return;mesh.position.copy(x.p);mesh.scale.fromArray(x.r);
    mesh.quaternion.setFromRotationMatrix(mat.makeBasis(w.fromArray(x.axes,0),u.fromArray(x.axes,3),v.fromArray(x.axes,6)));});
  }
  return this.targets;
 }
 victim(i){return this.targets?.[1-i]??null;}
 guard(attacker,victim){
  const a=this.targets?.[attacker],v=this.targets?.[victim],c=this.controllers?.[victim];
  if(!a||!v||!c)return {outcome:'hit',facing:false};
  const dx=a.x-v.x,dz=a.z-v.z;
  const alignment=(dx*Math.sin(v.yaw)+dz*Math.cos(v.yaw))/(Math.hypot(dx,dz)||1);
  const facing=alignment>=.47;
  if(!facing)return {outcome:'hit',facing,alignment};
  const q=c.action,n=q?.entry.id;
  if(n==='parry'&&q.t>=.08&&q.t<=.34)return {outcome:'parry',facing,alignment};
  if((c.guard>.23||n==='block')&&!isAttack(n)&&!c.knockedDown&&!['dodge','hit','knockback','knockdown','getUp'].includes(n))
   return {outcome:'block',facing,alignment};
  return {outcome:'hit',facing,alignment};
 }
 landed(attacker,victim,def,{force='normal',action,profile}={}){
  if(this.finished||!this.active||!this.controllers||!this.targets)return;
  const ai=def.outcome==='parry'?attacker:victim;
  const q=this.controllers[ai],prev=q.action?.entry.id;
  if(def.outcome==='block')return;
  // The defender never moves on a miss. A confirmed hit can interrupt the
  // current clip, triggering the existing priority / recovery animation.
  const move=def.outcome==='parry'||profile?'hit':(force==='special'?'knockdown':force==='heavy'?'knockback':'hit');
  const result=q.trigger(move);
  if(result.status!=='accepted')return;
  if(q.airborne)q.airborne=false;
  const harmed=this.targets[ai],other=this.targets[1-ai],dx=harmed.x-other.x,dz=harmed.z-other.z,d=Math.hypot(dx,dz)||1;
  const boost=def.outcome==='hit'&&profile?profile.push:force==='special'?2.15:force==='heavy'?1.17:.47;
  const impulse={x:boost*dx/d,z:boost*dz/d};
  if(def.outcome==='hit'&&profile){
   const delay=profile.id==='uzumaki-barrage'?.085:profile.id==='rasenshuriken'?.105:.115;
   this.pendingLaunch[ai]={time:this.director.time+delay,velocity:impulse,source:action};
   this.director.record({event:'duel-ultimate-compress',actor:ai,source:action,delay});
  }else this.velocity[ai]=impulse;
  if(def.outcome==='hit')this.health[victim]=Math.max(0,this.health[victim]-(force==='special'?25:force==='heavy'?13:7));
  this.director.record({event:'duel-reaction',actor:ai,from:prev??'neutral',action:move,source:action,outcome:def.outcome,
   interrupted:isAttack(prev),push:[impulse.x,impulse.z]});
 }
 traceBody(from,to,target,r=0){
  if(!target)return null;
  const n=Math.max(1,Math.ceil(from.distanceTo(to)/.024)),p=new T.Vector3();
  for(let i=0;i<=n;i++){
   const f=i/n;p.copy(from).lerp(to,f);const hit=duelMargin(p,target);
   if(hit.distance<=r)return {t:f,point:p.clone(),id:target.id,part:hit.part};
  }
  return null;
 }
 snapshot(){
  if(!this.active||!this.targets)return null;
  return {mode:this.mode,...(this.difficulty?{difficulty:this.difficulty}:{}),health:this.health.slice(),minCentreDistance:+this.closest.toFixed(4),bodyWidth:this.bodySpan,
   fighters:this.targets.map((o,i)=>({id:o.id,xyz:[o.x,o.y-floor,o.z],yaw:o.yaw,targets:'fighter'+(1-i),action:this.actions[i]??'neutral',controller:this.controllers[i]?.input,grounded:this.grounded[i],
    volumes:o.volumes.map(x=>({id:x.id,center:x.p.toArray(),radii:x.r}))}))};
 }
}
