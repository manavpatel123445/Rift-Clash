import * as T from 'three';
import {clone as cloneRig} from '../vendor/three-examples/utils/SkeletonUtils.js';
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z), F=-.021, clip=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)), s=x=>(x=clip(x),x*x*(3-2*x)), phase=(t,a,b)=>s((t-a)/(b-a));
const turn=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z);
const R=[
[0,'Punch Right','hand.R',2.58,.53,1.10,0],
[1,'Side Kick','foot.R',3.06,.42424,-1.63,0],
[2,'Uppercut','hand.R',3.57,.41379,2.62,0],
[0,'Aerial Attack','foot.R',4.32,.39024,1.78,1],
[1,'Roundhouse Kick','foot.R',4.84,.4,-1.45,1],
[2,'Heavy Kick','foot.R',5.61,.49,.47,1]
];
const strips=(o)=>o.isMesh&&/silhouette|outline/i.test(o.name);
const norm=n=>String(n??'').toLowerCase().replace(/[^a-z0-9]/g,'');
const boneBy=(root,k)=>{let found;root.traverse(o=>{if(o.isBone&&(norm(o.userData.name)===norm(k)||norm(o.name)===norm(k)))found=o;});return found;};
function makeClone(a){
 const model=cloneRig(a.headAsset), root=new T.Group();root.add(model);const remove=[];
 model.traverse(o=>{if(strips(o)&&o.children.length===0)remove.push(o);});for(const o of remove)o.removeFromParent();
 const mixer=new T.AnimationMixer(model), actions=new Map();
 const get=n=>{if(actions.has(n))return actions.get(n);const c=a.clips.find(c=>c.name===`S9D ${n}`)??a.clips.find(c=>c.name.endsWith(n));if(!c)return null;
 const x=mixer.clipAction(c);x.play();x.setEffectiveWeight(0);x.paused=true;return actions.set(n,x),x;};
 const sample=(name,t,weight=1,background='Combat Idle',clock=0)=>{
  const a=get(name), base=get(background);for(const x of actions.values())x.setEffectiveWeight(0);
  if(base&&base!==a){base.setEffectiveWeight(1-weight);base.time=clock%base.getClip().duration;}
  if(a){a.setEffectiveWeight(weight);a.time=clip(t,0,a.getClip().duration-.00001);}else if(base)base.setEffectiveWeight(1);
  mixer.update(0);root.updateMatrixWorld(true);
 };
 return {root,model,mixer,get,sample,bones:Object.fromEntries(['hand.R','hand.L','foot.L','foot.R'].map(k=>[k,boneBy(model,k)]))};
}
function crowdTex(){
 const c=document.createElement('canvas');c.width=64;c.height=96;const g=c.getContext('2d');g.lineJoin='round';g.strokeStyle='#1c1d35';g.lineWidth=3;
 const poly=(p,color)=>{g.fillStyle=color;g.beginPath();g.moveTo(...p[0]);p.slice(1).forEach(x=>g.lineTo(...x));g.closePath();g.fill();g.stroke();};
 poly([[22,58],[42,58],[46,83],[49,88],[39,90],[31,70],[24,89],[14,88]],'#ae653e');
 poly([[22,30],[41,30],[51,45],[60,60],[52,64],[42,48],[45,64],[20,64],[21,46],[11,66],[3,61],[13,43]],'#e1a365');
 poly([[21,11],[26,13],[31,6],[33,13],[44,9],[41,17],[46,21],[42,32],[29,36],[23,29],[20,22],[16,18]],'#d9b36f');
 poly([[21,21],[43,18],[44,24],[22,26]],'#596881');return new T.CanvasTexture(c);
}
const SHOTS=[
 [0,.98,'Hand sign',[1.59,1.50,1.89],[-.02,1.22,.11],33],
 [.98,2.04,'Army reveal',[4.55,3.12,-4.28],[0,1.08,1.95],49],
 [2.04,3.53,'Encirclement',[4.12,1.82,.05],[0,1.08,2.12],43],
 [3.53,4.82,'Air chase',[-3.55,2.19,.55],[0,1.6,2.18],45],
 [4.82,5.76,'Finisher',[3.48,1.46,4.11],[0,1.75,2.28],48],
 [5.76,6.67,'Ground impact',[-4.26,2.82,4.76],[.45,.82,2.86],49],
 [6.67,7.96,'Aftermath',[3.55,2.43,-2.86],[.18,.94,1.86],48]
];
const pan=x=>clip(x*.24,-.63,.63);
export class BarrageTake{
 constructor(d,opts={}){
  this.d=d;this.direct=true;this.take='ultimate';this.element='uzumaki-barrage';this.opts=opts;this.last=0;this.events=[];this.phase='Stand-off';this.target=V(opts.targetX??0,0,opts.targetZ??2.18);
  this.g=new T.Group();this.g.name='Uzumaki Barrage · bounded cinematic clones';d.scene.add(this.g);this.cast=[];this.beats=[];this.one=new Set();this.tmp=V();this.dir=V();this.cameraPos=V();this.look=V();this.obj=new T.Object3D();this.src=null;this.lastTouch=-10;this.reaction=V();this.launch=null;this.slam=null;this.pending=[];
 }
 dispose(){if(this.cam&&this.baseFov!==undefined){this.cam.fov=this.baseFov;this.cam.updateProjectionMatrix();}for(const c of this.cast)c.mixer.stopAllAction();this.g.removeFromParent();this.crowd?.geometry.dispose();this.crowd?.material.map.dispose();this.crowd?.material.dispose();this.d.solid.setTarget(null);this.d.audio.charge(false,0);}
 emit(name,extra={}){this.events.push({name,t:+this.last.toFixed(4),...extra});}
 once(k,when,fn){if(this.last<when||this.one.has(k))return;this.one.add(k);fn?.();}
 enter(name){if(this.phase!==name){this.phase=name;this.emit(name.toLowerCase().replace(/\W+/g,'-'));}}
 before(ctl,actors){if(actors.length!==2)return;const a=ctl(actors[0]);let b=ctl(actors[1]);if(a===b&&typeof b.fork==='function'){b=b.fork();actors[1].motionController=b;actors[1].diverged=true;}
  this.once('sign-start',.09,()=>a.trigger('block'));for(const name of this.pending.splice(0))b.trigger(name);
 }
 targetPose(t){
  const p=this.target.clone();if(this.opts.outcome==='miss'){p.x=2.75;return p;}
  if(t<3.57||this.opts.outcome==='block')return p.addScaledVector(this.reaction,Math.exp(-(t-this.lastTouch)*7));
  if(t<5.61){p.y=.96*phase(t,3.57,4.10)-.20*phase(t,4.82,5.61);return p;}
  p.x+=.69*phase(t,5.61,6.21);p.z+=.91*phase(t,5.61,6.21);p.y=.76*(1-clip((t-5.61)/.60)**1.65);return p;
 }
 build(a){
  this.src=a;const donor=this.opts.cloneSource??a;
  for(let i=0;i<3;i++){const c=makeClone(donor);c.root.visible=false;this.g.add(c.root);this.cast.push(c);}
  this.crowdCount=this.d.settings.tier==='Ultra'?72:this.d.settings.tier==='Distant'?28:48;
  const tex=crowdTex();this.crowd=new T.InstancedMesh(new T.PlaneGeometry(.85,1.32),new T.MeshBasicMaterial({map:tex,transparent:true,alphaTest:.44,depthWrite:true,side:T.DoubleSide,color:0xae9ca0}),this.crowdCount);
  this.crowd.frustumCulled=false;this.crowd.visible=false;this.g.add(this.crowd);
  for(const [id,n,bone,at,f,angle,air] of R){
   const c=this.cast[id], act=c.get(n);if(!act)continue;
   const d=act.getClip().duration, yaw=angle+Math.PI, p=this.targetPose(at), marker=c.bones[bone];if(!marker)continue;if(this.opts.outcome==='miss')p.copy(this.target);
   c.root.position.set(0,0,0);c.root.rotation.set(0,yaw,0);c.sample(n,d*f);
   const limb=marker.getWorldPosition(V()), incoming=V(Math.sin(angle),0,Math.cos(angle));
   const end=p.clone().addScaledVector(incoming,.09).sub(limb);end.y=air?Math.max(.29,p.y+1.05-limb.y):0;
   const start=end.clone().addScaledVector(incoming,air?.88:1.24);start.y=air?.16:0;
   const recover=end.clone().addScaledVector(incoming,air?.73:.58);recover.y=0;
   this.beats.push({c,id,n,bone,at,d,f,angle,air,yaw,incoming,start,end,recover,marker,prev:null,logged:false});
  }
 }
 crowdStep(t){
  if(!this.crowd)return;this.crowd.visible=t>.99&&t<5.86;
  if(!this.crowd.visible)return;let count=0;
  for(let i=0;i<this.crowdCount;i++){
   const row=i%3, progress=phase(t,1+(i%13)*.035,1.45+(i%13)*.035),fade=1-phase(t,5.5+(i%7)*.03,5.68+(i%7)*.03);
   if(progress*fade<.03)continue;
   const j=i/this.crowdCount, a=(.08+j*.84)*Math.PI*2,r=3.12+row*.71+.23*Math.sin(i*34.5);
   const x=Math.sin(a)*r,z=this.target.z+Math.cos(a)*r;
   // Crowd stands behind the action, not between the camera and foreground fighters.
   if((x*this.cameraPos.x+(z-this.target.z)*(this.cameraPos.z-this.target.z))>r*1.65)continue;
   this.obj.position.set(x,.66+.034*Math.sin(t*6+i),z);this.obj.rotation.set(0,Math.atan2(this.cameraPos.x-x,this.cameraPos.z-z),.035*Math.cos(t*4+i));this.obj.scale.setScalar(.69*progress*fade);
   this.obj.updateMatrix();this.crowd.setMatrixAt(count++,this.obj.matrix);
  }
  this.crowd.count=count;this.crowd.instanceMatrix.needsUpdate=true;
 }
 poseTime(actor,action,t){return t;}
 sign(a,t){
  const w=phase(t,.18,.43)*(1-phase(t,.87,1.18));if(w<=0)return;
  for(const tag of ['L','R']){
   const hand=boneBy(a.headAsset,`hand.${tag}`);if(!hand)continue;
   const goal=a.root.localToWorld(V(tag==='L'?-.036:.036,1.22,.335));
   const q0=new T.Quaternion(),q1=new T.Quaternion(),q2=new T.Quaternion(),x=V(),y=V(),z=V();
   for(let k=0;k<4;k++)for(const name of [`forearm.${tag}`,`upper_arm.${tag}`]){
    const joint=boneBy(a.headAsset,name);if(!joint)continue;
    joint.getWorldPosition(x);hand.getWorldPosition(y);y.sub(x).normalize();z.copy(goal).sub(x).normalize();
    joint.parent.getWorldQuaternion(q0);joint.getWorldQuaternion(q1);q2.setFromUnitVectors(y,z);q1.premultiply(q2).premultiply(q0.invert());
    joint.quaternion.slerp(q1,.52*w);joint.updateMatrixWorld(true);
   }
  }
 }
 react(e,hit){
  const seq=this.beats.indexOf(e), outcome=hit?.outcome??'miss', p=hit?.point?V(hit.point.x,hit.point.y,hit.point.z):e.marker.getWorldPosition(V());
  this.emit('contact',{seq,clone:e.id,clip:e.n,sourceBone:e.bone,outcome,point:p.toArray(),target:hit?.id??null,verified:outcome==='hit'||outcome==='block'});
  if(outcome==='block'||outcome==='parry'){this.d.result(outcome,p,{direction:e.incoming.clone().negate()});this.pending.push(outcome==='block'?'block':'parry');return;}
  if(outcome!=='hit'){this.d.audio.play('whiff',{strength:.51,pitch:1.16,pan:pan(p.x)});return;}
  this.lastTouch=this.last;this.reaction.copy(e.incoming).multiplyScalar(-.067);
  const style=e.n==='Uppercut'?'uppercut':e.n==='Roundhouse Kick'?'roundhouse':e.air?'aerial':e.bone.startsWith('foot')?'kick':'cross';
  this.d.result('hit',p,{level:'normal',style,kick:e.bone.startsWith('foot'),direction:e.incoming.clone().negate(),color:0xffc17a});
  this.d.vfx.emit(e.air?'speed':'spark',p,{scale:e.air?1.03:.46,color:0xffd08b,direction:e.incoming.clone().negate()});
  if(seq===2){this.launch=this.last;this.emit('launch',{phase:'uppercut',target:hit.id});this.pending.push('knockback');}
  else if(seq===5){this.finisher=this.last;this.emit('impact',{outcome:'hit',shape:'barrage-opponent',point:p.toArray()});this.pending.push('knockdown');}
  else this.pending.push('hit');
 }
 pose(dt,actors){
  if(actors.length!==2)return;const d=this.d,[a,b]=actors,t=this.last=d.time;if(!this.src)this.build(a);
  this.a=a;this.b=b;a.root.position.set(-.09+.25*phase(t,1.83,2.52),0,.03+.49*phase(t,1.94,2.61));a.root.rotation.set(0,.07,0);a.root.updateMatrixWorld(true);this.sign(a,t);
  const scripted=this.targetPose(t);if(this.opts.outcome!=='miss'&&this.opts.outcome!=='block'&&(t>=3.57&&!this.launch||t>=5.61&&!this.finisher)){
    if(!this.launch)scripted.copy(this.target);else{scripted.x=this.target.x;scripted.z=this.target.z;scripted.y=.76*(1-phase(t,5.66,6.68));}
  }
  const p=b.root.position;p.copy(scripted);const recoil=t>=this.lastTouch?Math.exp(-(t-this.lastTouch)*7.5):0;
  b.root.rotation.set(-.12*recoil,Math.PI+(this.launch?phase(t,3.59,5.62)*1.95:0),.16*recoil);
  b.root.updateMatrixWorld(true);this.height=p.y;this.defenderZ=p.z;
  d.solid.setTarget({enabled:true,id:'barrage-opponent',x:p.x,y:F+p.y,z:p.z,radius:.26,height:1.71,humanoid:true,yaw:b.root.rotation.y});
  if(t<.96)this.enter('Hand sign');else if(t<2.11)this.enter('Summon');else if(t<3.57)this.enter('Encircle');else if(t<5.27)this.enter('Aerial barrage');else if(t<6.18)this.enter('Finisher');else if(t<6.70)this.enter('Landing');else if(t<7.61)this.enter('Recovery');else this.enter('Complete');
  this.once('hand-sign',.38,()=>{this.emit('hand-sign-lock');d.audio.play('chakra',{strength:.55,pitch:1.32});});
  this.crowdStep(t);
  for(const c of this.cast){
   const id=this.cast.indexOf(c), set=this.beats.filter(x=>x.c===c);if(!set.length)continue;
   const vis=.98+id*.156,close=6.2+id*.097;
   this.once('smoke'+id,vis,()=>{this.emit('clone-spawn',{clone:id,background:this.crowdCount});d.vfx.emit('smoke',set[0].start.clone().add(V(0,.25,0)),{color:0xe0e5ef,scale:1.03});d.audio.play('release',{strength:.55,pitch:.73+id*.13,pan:pan(set[0].start.x)});});
   this.once('fade'+id,close,()=>{this.emit('clone-despawn',{clone:id});d.vfx.emit('smoke',c.root.position.clone().add(V(0,.56,0)),{color:0xb8d3ed,scale:1.00});d.audio.play('whiff',{strength:.38,pitch:.70+id*.09,pan:pan(c.root.position.x)});});
   c.root.visible=t>=vis+.115&&t<close;
   if(!c.root.visible)continue;
   const q=set.find(x=>t<x.at+.46)??set.at(-1);const i=set.indexOf(q),home=i?set[i-1].recover:set[0].start;
   const begin=q.at-(q.air?.55:.59),arrive=phase(t,begin,q.at),exit=phase(t,q.at+.018,q.at+.43);
   c.root.position.copy(home).lerp(q.end,arrive).lerp(q.recover,exit);
   if(q.air)c.root.position.y+=.29*Math.sin(Math.PI*arrive)+.22*Math.sin(Math.PI*exit);
   c.root.rotation.set(0,q.yaw,0);
   const at=q.d*q.f+(t-q.at)*1.40, w=phase(t,begin,begin+.19)*(1-phase(t,q.at+.12,q.at+.43));
   if(w>.0001)c.sample(q.n,at,w,arrive<.66&&!q.air?'Run':'Combat Idle',t*1.17+id*.22);else c.sample('Combat Idle',(t+id*.25)%1.1,1);
   const strikeAt=q.marker.getWorldPosition(V());
   if(dt>0&&t>=q.at-.085&&t<=q.at+.075)d.vfx.trail(`barrage-${id}`,strikeAt,{style:q.air?'aerial':q.bone.startsWith('foot')?'roundhouse':'cross',width:q.air?.15:.087,life:.16,intensity:.96,color:0xffc884});
   if(t>=q.at&&!q.logged){q.logged=true;const h=d.solid.traceStrike(q.prev??strikeAt,strikeAt,{radius:q.air?.13:.12,guard:this.opts.outcome==='block',ignore:d.solid.props.map(x=>x.id)});this.react(q,h);}
   q.prev=strikeAt;
  }
  this.once('landing',6.21,()=>{if(!this.finisher)return;const point=V(p.x,F+.014,p.z);this.emit('ground-slam',{world:point.toArray()});d.result('ground-slam',point,{level:'special',color:0xffd099,direction:this.dir.set(.36,0,.92)});d.vfx.emit('shockwave',point,{color:0xffdeb4,radius:1.48,scale:1.35});d.audio.play('stone',{strength:.93,pitch:.83});});
  const v=d.vfx.stats();d.hasActiveGlow=v.rings+v.charges+v.ribbons+v.particles>0;
 }
 camera(c,aspect){
  this.cam=c;this.baseFov??=c.fov;const t=this.last;
  let i=SHOTS.findIndex(x=>t>=x[0]&&t<x[1]);if(i<0)i=SHOTS.length-1;
  const [start,end,name,xyz,look,fov]=SHOTS[i],q=phase(t,start,end),w=i?phase(t,start,start+.13):1;
  this.once('cam'+i,start,()=>this.emit('camera-'+name.toLowerCase().replace(/\W+/g,'-')));
  this.cameraPos.set(...xyz).add(V(.39*q,.08*q,-.32*q));this.look.set(...look);
  if(i===3||i===4){this.look.y+=Math.min(.31,(this.height??0)*.23);this.look.z+=.16*q;}
  if(w<1){this.cameraPos.lerp(V(...SHOTS[i-1][3]).add(V(.39,.08,-.32)),1-w);this.look.lerp(V(...SHOTS[i-1][4]),1-w);}
  if(this.d.settings.shake&&this.finisher&&t>=6.21){const h=Math.exp(-(t-6.21)*14);this.cameraPos.y+=Math.sin((t-6.21)*114)*.063*h;}
  c.position.copy(this.cameraPos);c.fov=T.MathUtils.lerp(SHOTS[Math.max(0,i-1)][5],fov,w)+Math.max(0,1.45-aspect)*18;c.aspect=aspect;c.lookAt(this.look);c.updateProjectionMatrix();c.updateMatrixWorld();
  this.d.distortion=0;
 }
}
