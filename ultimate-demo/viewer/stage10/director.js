import {ChargeLifecycle,CHARGE_RELEASE} from './charge-lifecycle.js';
import * as T from 'three';
import {ElementCast,elementProfile} from './elements.js';
import {BOMB,BeastBombCast,bombImpact,bombOrigin} from './kurama.js';
import {PlayableBarrage} from './playable-barrage.js';
import {PlayableWind,WIND,windChargePose} from './playable-wind.js';
import {ultimateByElement} from './ultimate-roster.js';
import {PlayableMega} from './playable-mega.js';
import {LiveUltimateDirection} from './live-ultimate-direction.js';
import {attackStyle,IMPACT_STYLE} from './impact-style.js';
import {CombatVFX} from './effects.js';
import {ArenaDestruction,ARENA_PROPS} from './destruction.js';
import {SolidArena} from './collision.js';
import {CombatAudio} from './audio.js';
import {strikeCues} from './events.js';
import {backlot} from './presentation.js';
import {createAnimeArena} from './anime-arena.js';
import {ArenaDuel,duelMargin} from './duel.js';
import {PresentationPasses} from './post.js';

const clamp=(v,l,h)=>Math.max(l,Math.min(h,v)),FLOOR=-.021;
const LEVEL={
 normal:{scale:.80,damage:.25,radius:.23,kick:.64},
 heavy:{scale:1.10,damage:.85,radius:.56,kick:1},
 special:{scale:1.37,damage:1.52,radius:1.32,kick:1.44},
 ultimate:{scale:1.60,damage:5.1,radius:3.12,kick:2.1},
};
const PALETTE={fire:0xff6236,lightning:0x9f83ff,wind:0x81f9cb,water:0x49a9ff,ice:0x92edff,earth:0xd29156,chakra:0x33cfff,dark:0xc274ff,'light-energy':0xffed9e,slash:0xffdef0};
const keyName=n=>n.toLowerCase().replace(/[^a-z0-9]/g,'');
function bones(actor,n){const k=keyName(n);return actor.bones.find(o=>keyName(o.name)===k);}
function socketVector(actor,name,v){
 const b=bones(actor,name);if(!b)return v.copy(actor.root.position);
 if(name.startsWith('hand')){
  const end=bones(actor,'index.01.'+name.at(-1))??bones(actor,'Index1.'+name.at(-1));
  if(end)return v.setFromMatrixPosition(b.matrixWorld).lerp(scratch.setFromMatrixPosition(end.matrixWorld),.7);
 }
 return v.setFromMatrixPosition(b.matrixWorld);
}
// FX endpoints are independent of the unchanged collision sample. Follow the
// actual animated knuckle / forefoot, not the ankle pivot or an artificial arc.
const trailSocketCache=new WeakMap();
function trailSocket(actor,name,v){
 let sockets=trailSocketCache.get(actor);if(!sockets){sockets=new Map();trailSocketCache.set(actor,sockets);}
 if(!sockets.has(name)){
  const side=name.at(-1),hand=name.startsWith('hand');
  sockets.set(name,[bones(actor,name),hand?(bones(actor,'index.01.'+side)??bones(actor,'Index1.'+side)):bones(actor,'toe.'+side)]);
 }
 const [base,tip]=sockets.get(name);
 if(!base)return v.copy(actor.root.position);
 v.setFromMatrixPosition(base.matrixWorld);
 if(tip&&tip!==base)v.lerp(scratch.setFromMatrixPosition(tip.matrixWorld),name.startsWith('hand')?.93:.76);
 return v;
}
const visualTips=new T.Vector3();
const trailTune=Object.freeze({
 jab:[.125,.12,.13,1.09],cross:[.165,.15,.18,1.12],heavy:[.255,.19,.23,1.31],
 uppercut:[.245,.21,.23,1.34],kick:[.183,.16,.19,1.14],roundhouse:[.298,.26,.245,1.34],
 spin:[.296,.32,.249,1.38],aerial:[.295,.34,.254,1.53],
});
const mobilitySockets=['hand.L','hand.R','foot.L','foot.R'];
const scratch=new T.Vector3(),p0=new T.Vector3(),p1=new T.Vector3(),p2=new T.Vector3(),proj=new T.Vector3();
const contactCache=new WeakMap();
function vertices(actor,effector){
 let m=contactCache.get(actor);if(!m){m=new Map();contactCache.set(actor,m);}
 if(m.has(effector))return m.get(effector);
 const side=effector.at(-1),digit=effector.startsWith('hand');
 const checks=[];
 for(const mesh of actor.meshes){
  if(!mesh.isSkinnedMesh||!(digit?/exposed.anatomy/i.test(mesh.name):/sandals|anatomy/i.test(mesh.name)))continue;
  const ids=mesh.geometry.getAttribute('skinIndex'), weights=mesh.geometry.getAttribute('skinWeight');if(!ids||!weights)continue;
  const target=new Set(mesh.skeleton.bones.flatMap((b,i)=>{
   const n=b.name.toLowerCase();return keyName(n).endsWith(side.toLowerCase())&&(digit?/hand|index|thumb|pinky|middle|ring/.test(n):/toe|foot/.test(n))?[i]:[];
  }));
  const keep=[];
  for(let i=0;i<ids.count;i++){
   let w=0;for(let j=0;j<4;j++)if(target.has(ids.array[i*4+j]))w+=weights.getComponent?weights.getComponent(i,j):[weights.getX(i),weights.getY(i),weights.getZ(i),weights.getW(i)][j];
   if(w>=.51)keep.push(i);
  }
  if(keep.length)checks.push([mesh,keep]);
 }
 m.set(effector,checks);return checks;
}
// Same elliptical capsule as the untouched target.js fixture. Vertices are CPU-skinned
// using each mesh's attached Skeleton and bind matrices; only during the contact window.
function targetMargin(v,t){
 if(t.duel)return duelMargin(v,t).distance;
 if(t.humanoid){
  const x=v.x-t.x,z=v.z-t.z,y=v.y-t.y;
  const ell=(height,rx,ry,rz,seg=0)=>{
   const yy=y-height;return (Math.hypot(x/rx,(yy-clamp(yy,-seg,seg))/ry,z/rz)-1)*Math.min(rx,ry,rz);
  };
  return Math.min(ell(1.05,.23,.19,.16,.22),ell(1.56,.129,.163,.117),ell(.65,.23,.16,.16,.1));
 }
 const x=v.x-t.x,y=v.y-t.y-1.105,z=(v.z-t.z+.047)/.51;
 const body=(Math.hypot(x,y-clamp(y,-.17,.17),z)-.192)*.51;
 const head=(Math.hypot(x/.97,(v.y-t.y-1.606)/1.14,(v.z-t.z-.01)/.88)-.137)*.88;
 return Math.min(body,head);
}
function findContact(actor,effector,target){
 if(!target?.enabled)return null;
 let distance=Infinity;const points=vertices(actor,effector);const pos=new T.Vector3(),best=new T.Vector3();
 for(const [m,indices] of points)for(const i of indices){
  m.getVertexPosition(i,pos).applyMatrix4(m.matrixWorld);const d=targetMargin(pos,target);
  if(d<distance){distance=d;best.copy(pos);}
 }
 return {distance,position:best,vertices:points.reduce((n,[,v])=>n+v.length,0)};
}

export class Stage10Director{
 constructor(scene,renderer,camera,container){
  this.scene=scene;this.renderer=renderer;this.camera=camera;this.ultimateAt=-Infinity;
  const original=new Set(scene.children);this.vfx=new CombatVFX(scene);
  const sources=scene.children.filter(x=>!original.has(x)&&!x.isLight);
  this.props=new ArenaDestruction(scene);this.solid=new SolidArena({scene,props:ARENA_PROPS});this.lastWorldBlock=null;
  const wall=new T.MeshBasicMaterial({color:0x202d42,side:T.FrontSide});
  const edge=new T.MeshBasicMaterial({color:0x3e727e,side:T.FrontSide});
  this.boundary=new T.Group();this.scene.add(this.boundary);const b=this.solid.bounds;
  const build=(x,z,w,rot)=>{const mesh=new T.Mesh(new T.PlaneGeometry(w,2.9),wall);mesh.position.set(x,1.43,z);mesh.rotation.y=rot;this.boundary.add(mesh);
   const lip=new T.Mesh(new T.PlaneGeometry(w,.026),edge);lip.position.set(x+Math.sin(rot)*.005,1.08,z+Math.cos(rot)*.005);lip.rotation.y=rot;this.boundary.add(lip);};
  build(b.minX,(b.minZ+b.maxZ)/2,b.maxZ-b.minZ,Math.PI/2);build(b.maxX,(b.minZ+b.maxZ)/2,b.maxZ-b.minZ,-Math.PI/2);
  build((b.minX+b.maxX)/2,b.minZ,b.maxX-b.minX,0);build((b.minX+b.maxX)/2,b.maxZ,b.maxX-b.minX,Math.PI);
  this.audio=new CombatAudio({maxVoices:24,volume:.60});
  this.set=backlot(scene);this.animeArena=createAnimeArena(scene,b);this.post=new PresentationPasses(renderer,scene,camera,sources);
  this.gl=renderer.getContext();this.timer=this.gl.getExtension('EXT_disjoint_timer_query_webgl2');this.queries=[];this.gpuSamples=[];this.profiling=false;
  this.duel=new ArenaDuel(this);this.live=new LiveUltimateDirection(this);
  this.settings={enabled:true,actionCamera:true,shake:true,flash:true,distortion:true,glow:true,audio:true,strength:1,defense:'open',element:'lightning',debug:false,solid:true,breakables:true,destruction:'physical',surface:'stone',tier:'High',scenery:'lab',benchmark:false};
  this.chargeLifecycle=new ChargeLifecycle();
  this.elementCasts=[];this.moves=new WeakMap();this.pending=new WeakMap();this.events=[];this.orbs=[];this.time=0;this.pendingTime=0;
  this.jolt=0;this.lastCPU=0;this.flash=0;this.distortion=0;this.screenCenter=new T.Vector2(.5,.5);
  this.overlay=document.createElement('div');this.overlay.className='stage10-flash';Object.assign(this.overlay.style,{position:'absolute',inset:'0',pointerEvents:'none',background:'white',opacity:'0',zIndex:'4'});container.append(this.overlay);
 }
 configure(o={}){
  const prev=this.settings.tier;Object.assign(this.settings,o);const s=this.settings;
  if(s.tier!==prev){this.vfx.setTier(s.tier);this.props.setTier(s.tier);}
  this.vfx.setEnabled?.(s.enabled);this.vfx.setStrength?.(s.strength);this.props.setDebug(s.debug);this.props.setCollisionMode?.(s.destruction);this.props.setGroundSurface?.(s.surface);this.solid.setDebug(s.debug&&s.solid&&!this.fight);this.set.visible=s.scenery!=='shrine';this.animeArena.userData.select(!this.set.visible);this.boundary.visible=s.solid&&!this.fight&&this.set.visible;
  this.audio.setEnabled(s.audio&&s.enabled);
  if(Number.isFinite(o.combatVolume))this.audio.setVolume(o.combatVolume);
  if(!s.enabled){for(const e of this.elementCasts??[]){if(e.cast.shape?.group)e.cast.shape.group.visible=false;if(e.cast.spirit){e.cast.spirit.root.visible=false;e.cast.spirit.light.visible=false;}}this.vfx.reset();this.clearPresentation();}
  return this.stats();
 }
 unlock(){return this.audio.unlock();}
 clearPresentation(){this.ultimateAccent=null;this.jolt=0;this.flash=0;this.distortion=0;this.overlay.style.opacity='0';}
 reset(){
  this.chargeLifecycle.reset('arena reset or mode switch',this.time);
  this.live.reset();this.duel.reset();this.vfx.reset();this.props.reset();this.solid.reset();this.lastWorldBlock=null;this.set.userData.reset?.();this.audio.reset?.();this.events=[];this.orbs=[];this.sparReaction=null;for(const e of this.elementCasts??[])e.cast.dispose?.();this.elementCasts=[];this.moves=new WeakMap();this.pending=new WeakMap();this.time=0;this.ultimateAt=-Infinity;this.pendingTime=0;this.clearPresentation();
 }
 setupWorld(target){
  if(this.fight||(!this.settings.solid&&!this.duel.active))return;
  this.solid.setTarget(target);this.solid.syncDestruction(this.props);
 }
 resolveWorld(from,to,feetY,offset,yaw,actor){
  const co=Math.cos(yaw),si=Math.sin(yaw),tx=x=>({x:x.x*co+x.z*si+offset,z:x.z*co-x.x*si});
  const out=this.solid.resolve(tx(from),tx(to),{feetY:feetY+FLOOR,height:1.65,radius:.24,actor});
  if(out.blocked&&(actor==='fighter0'||!this.lastWorldBlock)){const key=out.contacts.join(',');if(!this.lastWorldBlock||key!==this.lastWorldBlock.key||this.time-this.lastWorldBlock.t>.58){
   this.lastWorldBlock={key,t:this.time};this.record({event:'movement-block',solid:out.contacts,point:[out.x,out.z]});
  }}
  return {x:(out.x-offset)*co-out.z*si,z:(out.x-offset)*si+out.z*co,blocked:out.blocked};
 }
 stopFight(){
  if(!this.fight)return;
  this.fight.dispose?.();
  for(const p of this.fight.shards??[])p.m.removeFromParent();
  for(const o of this.movedSet??[])o.position.z-=2.8;this.movedSet=[];
  for(const mark of this.props.marks)this.props.root.add(mark.group);
  this.fight=null;this.props.root.visible=true;this.configure();
 }
 queueSpecial(actor,type){if(actor)this.pending.set(actor,type);}
 accumulate(dt){this.pendingTime+=Math.max(0,Number(dt)||0);}
 record(data){
  if(this.sparTarget&&data.actor!==1&&['contact','impact'].includes(data.event)&&['hit','parry','block'].includes(data.outcome))this.sparReaction=data.outcome;
  this.events.push({labTime:+this.time.toFixed(4),...data});if(this.events.length>160)this.events.shift();}
 result(kind,position,{level='normal',direction,kick=false,material,contact=true,color,style,terrain}={}){
  const profile=LEVEL[level],s=this.settings.strength;
  const art=IMPACT_STYLE[kind==='hit'?(style??(kick?'kick':level==='heavy'?'heavy':'jab')):kind];
  if(kind!=='miss')this.vfx.emit(art?.preset??kind,position,{scale:art?.scale??profile.scale,direction,color:art?.color??color,radius:art?.radius??profile.radius,groundY:FLOOR});
  if(art?.accent)this.vfx.emit(art.accent,position,{color:art.color,scale:.67,intensity:.66,direction});
  const pan=clamp((proj.copy(position).project(this.camera)).x,-.75,.75);
  const audioKind=art?.sound??(kind==='rasengan-impact'?'explosion':kind);
  if(kind!=='miss')this.audio.play(audioKind,{strength:s*profile.kick,pan});
  if(!contact||kind==='block'||kind==='miss'||kind==='parry')return;
  if(this.settings.enabled){this.jolt=Math.max(this.jolt,profile.kick*.022*s);this.flash=Math.max(this.flash,level==='ultimate'?.20:level==='special'?.17:level==='heavy'?.075:.025);
  this.distortion=Math.max(this.distortion,level==='ultimate'?.030:level==='special'?.019:level==='heavy'?.008:0);
  this.screenCenter.set(.5+proj.x*.5,.5+proj.y*.5);}
  if(level!=='normal'){
   const impactPoint=new T.Vector3(position.x,FLOOR,position.z);
   this.vfx.emit('dust',impactPoint,{scale:profile.scale*.9,direction});
   if(level!=='heavy')this.vfx.emit('shockwave',impactPoint,{scale:profile.radius,color});
   const r=terrain?.radius??profile.radius;
   if(!this.settings.motionReview)this.set.userData.impact?.(impactPoint,r,kind,direction,s);
   const broken=this.settings.breakables&&!this.settings.motionReview?this.props.impact(impactPoint,{radius:r,strength:(terrain?.force??profile.damage)*s,direction}):[];
   for(const e of broken){
    this.audio.play(e.material,{strength:clamp(e.strength??1,.5,1.7),pan:clamp(e.position.x*.28,-.8,.8)});
    const tint={wood:0xd3a470,stone:0xb3c5d8,metal:0xfdd37e,vegetation:0x8eda79}[e.material];
    this.vfx.emit(e.material==='metal'?'spark':'dust',e.position,{color:tint,scale:.85});
    this.record({event:'break',material:e.material,prop:e.id});
   }
   return broken;
  }
 }
 afterPose(actors,target){
  const now=performance.now(),dt=this.pendingTime;this.pendingTime=0;
  const duel=this.duel.active?this.duel:null;
  this.live.pose(actors,dt);
  if(duel){duel.sample(actors);target=null;}
  if(dt>0){
   this.time+=dt;this.set.userData.step?.(dt);
   // Fixed elapsed units for physics / particle updates, independent of presented FPS.
   for(let left=Math.min(dt,.24);left>1e-6;){const h=Math.min(left,1/90);this.vfx.update(h,this.camera,this.renderer.domElement.height);this.props.update(h);left-=h;}
   this.jolt*=Math.exp(-dt*15);this.flash*=Math.exp(-dt*38);this.distortion*=Math.exp(-dt*12);
   for(let at=this.orbs.length-1;at>=0;at--){
    const o=this.orbs[at];const travel=Math.min(dt,.24);let hit=false,surface=null,bodyHit=null;
    for(let left=travel;left>1e-6;){const h=Math.min(left,1/120);o.age+=h;
     const old=surface?o.p:new T.Vector3().copy(o.p);o.p.addScaledVector(o.dir,h*5.5);left-=h;
     if(this.settings.solid||duel){
      const tr=this.solid.traceStrike(old,o.p,{radius:.12});
      const d=duel?.victim(o.index);
      const plane=d?duel.traceBody(old,o.p,d,.055):null;
      if(plane&&((tr.outcome!=='prop'&&tr.outcome!=='wall')||plane.t<tr.t)){
       bodyHit=d;o.p.copy(plane.point);hit=true;break;
      }
      if(tr.outcome==='prop'||tr.outcome==='wall'){surface=tr;hit=true;o.p.set(tr.point.x,tr.point.y,tr.point.z);break;}
     }
     if(target?.enabled&&targetMargin(o.p,target)<.055){hit=true;break;}}
    if(hit||o.age>=.38){
     const def=bodyHit?duel.guard(o.index,bodyHit.index):null;
     const outcome=hit?(surface?.outcome??def?.outcome??(this.settings.defense==='parry'?'parry':this.settings.defense==='guard'?'block':'hit')):'miss';
     if(hit){
      this.result(outcome==='block'||outcome==='parry'?outcome:'rasengan-impact',o.p,{level:'special',direction:o.dir,color:0x47c9ff});
      if(bodyHit)duel.landed(o.index,bodyHit.index,def,{force:'special',action:'rasengan'});
     }else this.vfx.emit('wind',o.p,{scale:.65,color:0x51baff});
     this.record({event:'impact',action:'rasengan',outcome,shape:surface?.id??bodyHit?.id,actor:o.index,castId:o.castId});
     this.chargeLifecycle.finish(o.castId,outcome,this.time);
     this.orbs.splice(at,1);
    }else if(this.settings.enabled){this.vfx.trail(o.id,o.p,{style:'special',width:.13,life:.17,color:0x61dfff});if(this.settings.tier!=='Distant')this.vfx.charge(o.p,.63,true,{id:o.id,radius:.102,intensity:.72,gather:false});}
   }
  }
  const activeBeasts=this.elementCasts.filter(e=>e.beast);
  // Prioritize the nearest two manifestations in heavy crowds. Every
  // caster keeps its own projectile, charge, block/miss and impact events.
  const avatarBudget=activeBeasts.length>=4
   ?new Set(activeBeasts.slice().sort((a,b)=>a.actor.root.position.distanceToSquared(this.camera.position)-b.actor.root.position.distanceToSquared(this.camera.position)).slice(0,2))
   :null;
  if(dt>0)for(let k=this.elementCasts.length-1;k>=0;k--){
   const e=this.elementCasts[k],age=this.time-e.started,a=e.actor;
   if(!e.released&&e.action&&a.motionController?.action!==e.action){
    e.cast.dispose();this.elementCasts.splice(k,1);this.live.cancel(a);this.record({event:'ability-cancel',action:e.cast.profile.id,reason:'charge interrupted'});continue;
   }
   const p=e.beast?bombOrigin(a,e.dir,new T.Vector3()):
    e.wind&&!e.released?windChargePose(a,clamp(age/e.warmup,0,1),new T.Vector3()):socketVector(a,'hand.R',new T.Vector3());
   if(e.wind&&!e.released)a.sageBlend=clamp(age/e.warmup*2,0,1);
   if(e.beast){
    const f=clamp(age/e.warmup,0,1),fading=1-clamp((age-e.warmup-.04)/.36,0,1);
    // Keep every flight/collision owner independent. Only the optional
    // nearby avatar presentation yields space during simultaneous casts.
    const crowd=avatarBudget!==null;
    const scale=crowd?(k%2===0?.61:.72):1;
    const visibility=crowd?(avatarBudget.has(e)?1:0):1;
    const later=Math.max(0,age-e.warmup);
    const breath=e.committed?Math.sin(Math.PI*clamp(f,0,1))*.45:0;
    const recoil=e.released?Math.sin(Math.PI*clamp(later/.53,0,1)):0;
    const drive=Math.sin(Math.PI*clamp((age-e.warmup+.14)/.40,0,1));
    const aura=e.committed?1-clamp((later-.20)/.73,0,1):fading;
    e.cast.frame(a,e.dir,Math.sin(f*Math.PI*.5)*aura*visibility,age,e.released,{crowdScale:scale,awakening:clamp(f*1.8,0,1)*(1-clamp((f-.60)/.37,0,1)),roar:breath,brace:f*(1-drive),drive,recoil,liveStance:e.committed});
    if(e.committed&&e.cast.spirit&&!e.released)e.cast.spirit.muzzle(p);

   }
   if(age<e.warmup)e.cast.charge(p,clamp((age-.026)/Math.max(.03,e.warmup-.026),0,1),age);
   else {
    if(!e.released){
     e.released=true;const s=this.live.get(a);if(s){s.releasedAt=this.time;s.releaseTime=this.time;}
     if(e.beast&&e.committed){
      e.dir.y=0;e.dir.normalize();
      const mouthProjection=(p.x-a.root.position.x)*e.dir.x+(p.z-a.root.position.z)*e.dir.z;
      e.dir.y=clamp((1.045-p.y)/Math.max(.30,.90-mouthProjection),-.78,.68);e.dir.normalize();
     }
     if(e.wind){e.dir.y=0;e.dir.normalize();e.dir.y=clamp((1.23-p.y)/.83,-.77,-.12);e.dir.normalize();}
     e.cast.release(p,e.dir);
     if(e.committed)this.audio.play(e.beast?'cinema-bomb':e.wind?'cinema-wind':e.cast.profile.id==='uzumaki-barrage'?'cinema-clone':'cinema-mega',{strength:.75});
     this.record({event:'element-release',element:e.cast.profile.id,position:p.toArray(),direction:e.dir.toArray(),ultimate:e.ultimate,actor:actors.indexOf(a)});
    }
    e.cast.step(dt,{trace:(from,to,r)=>{
     if(duel){
      const h=this.solid.traceStrike(from,to,{radius:r});
      const i=actors.indexOf(a),v=duel.victim(i),hit=v?duel.traceBody(from,to,v,r):null;
      if(hit&&(h.t===null||hit.t<h.t)){const d=duel.guard(i,v.index);duel.landed(i,v.index,d,{force:'special',action:e.cast.profile.id,profile:e.committed?ultimateByElement(e.cast.profile.id):null});return {...hit,outcome:d.outcome};}
      return h.outcome==='miss'?null:h;
     }
     if(this.settings.solid){
      const h=this.solid.traceStrike(from,to,{radius:r,guard:this.settings.defense==='guard',parry:this.settings.defense==='parry'});
      return h?.outcome&&h.outcome!=='miss'?h:null;
     }
     return target?.enabled&&targetMargin(to,target)<r?{outcome:'hit',id:'target',point:to}:null;
    },onMiss:()=>{this.live.cancel(a,'miss',.56);this.record({event:'element-miss',element:e.cast.profile.id,actor:actors.indexOf(a)});}});
   }
   if(e.cast.phase==='done')this.elementCasts.splice(k,1);
  }
  let charging=false,chargePoint=null,progress=0;
  for(let i=0;i<actors.length;i++){
   const a=actors[i],action=a.motionController?.action,name=action?.entry.id,t=action?.t??0;
   this.chargeLifecycle.observe(i,action,this.time);
   if(!action){this.moves.delete(a);continue;}
   let m=this.moves.get(a);
   if(!m||m.action!==action){
    m={action,last:0,outcomes:new Set(),attempts:new Set(),sweeps:new Map(),trajectories:new Map(),surface:new Set(),special:this.pending.get(a),released:false,dust:-1,near:new Map()};this.moves.set(a,m);this.pending.delete(a);
    if(strikeCues[name]||name==='charge'||m.special)this.record({event:'start',action:m.special??name,actor:i});
   }
   const dir=p0.set(0,0,1).applyQuaternion(a.root.quaternion);
   if(name==='charge'&&a.socketNode){
    const p=p1.setFromMatrixPosition(a.socketNode.matrixWorld);
    const release=CHARGE_RELEASE;
    if(t<release){
     const f=clamp((t-.18)/1.22,0,1);
     if(i===0||!chargePoint){charging=t>.13;progress=f;chargePoint=p.clone();}
     // All accepted actors show a socket-mounted charge. Budget the secondary
     // layer down first, not the cast itself or all of its visual feedback.
     const lite=i>0&&(this.settings.tier==='Distant'||this.settings.tier==='High'&&i>=3);
     this.vfx.charge(p,f,t>.13,{id:'charge-'+i,radius:i===0?.197:.147,intensity:i===0?1:.74,ground:p2.set(a.root.position.x,FLOOR,a.root.position.z),direction:dir,simple:lite,gather:!lite});
     const beat=Math.floor(t*5);
     if(t>.26&&beat>m.dust){m.dust=beat;this.vfx.emit('dust',p2.set(a.root.position.x,FLOOR,a.root.position.z),{scale:.49+f*.31,direction:dir});}
    }else if(!m.released){
     m.released=true;this.vfx.emit('rasengan-release',p,{scale:.88,direction:dir,color:0x55cbff});
     const socket=p.toArray(),castId=this.chargeLifecycle.release(i,action,socket,this.time);
     this.audio.play('release',{strength:1.18});this.orbs.push({id:'orb-'+i+'-'+this.time,p:p.clone(),dir:dir.clone(),age:0,index:i,castId});
     this.record({event:'release',action:'rasengan',actor:i,socket,clipSeconds:t,castId});
    }
   }else if(name==='charge'){
    this.chargeLifecycle.cancel(i,'validated Rasengan socket unavailable',this.time);
   }else if(m.special&&ultimateByElement(m.special)){
    const recipe=ultimateByElement(m.special);
    if(t<recipe.warmup&&!charging){charging=this.settings.enabled;progress=clamp(t/recipe.warmup,0,1);}
    if(!m.released){
     m.released=true;
     if(!this.fireElement(recipe.id,a,{ultimate:true,warmup:recipe.warmup,action,owner:i}))this.record({event:'ability-cancel',action:recipe.id,actor:i,reason:'maximum concurrent casts'});
    }
   }else if(strikeCues[name]){
    const cues=strikeCues[name];
    for(let ci=0;ci<cues.length;ci++){
     const [mark,part,label]=cues[ci],kick=!part.startsWith('hand'),isHeavy=ci>=2||['heavy','uppercut','launcher','aerialAttack','roundhouse','spinningKick','sideKick'].includes(name);
     const p=socketVector(a,part,p1), id=i+'-'+name+'-'+ci, style=attackStyle(name,label,isHeavy,kick);
     let strikeDir=dir;
     if(t>=mark-.25&&t<=mark+.12&&dt>0){
      const older=m.trajectories.get(ci);
      if(older&&p.distanceToSquared(older)>1e-7)strikeDir=new T.Vector3().subVectors(p,older).normalize();
      m.trajectories.set(ci,p.clone());
     }
     const [width,lead,life,intensity]=trailTune[style]??trailTune.jab;
     if(t>=mark-lead&&t<=mark+(style==='spin'?.155:.095)&&dt>0){
      this.vfx.trail(id,trailSocket(a,part,visualTips),{style,width,life,intensity,teleportDistance:.72});
      // The torso can occlude the near foot at the fight camera angle;
      // use an independently sampled counterbalancing wrist for the airy wake.
      if(style==='aerial'&&this.settings.tier!=='Distant')
       this.vfx.trail(id+'-counter',trailSocket(a,'hand.L',visualTips),{style:'aerial',width:.145,life:.205,intensity:.99,color:0x86c0f9,teleportDistance:.66});
      if(!m.attempts.has(ci)){
       m.attempts.add(ci);this.audio.play('whiff',{strength:.30});
       this.record({event:'trail',action:name,strike:label,actor:i,clipSeconds:t,socket:part});
      }
     }
     if(m.outcomes.has(ci))continue;
     if((this.settings.solid&&i===0||duel)&&t>=mark-.105&&t<=mark+.057&&dt>0){
      const prevTrace=m.sweeps.get(ci)??p, hit=this.solid.traceStrike(prevTrace,p,{radius:kick?.10:.074,ignore:m.surface,guard:this.settings.defense==='guard',parry:this.settings.defense==='parry'});
      if(hit.outcome==='prop'||hit.outcome==='wall'){
       m.surface.add(hit.id);m.outcomes.add(ci);const point=new T.Vector3(hit.point.x,hit.point.y,hit.point.z);
       this.result('hit',point,{level:isHeavy?'heavy':'normal',direction:strikeDir,kick,style,contact:false});
       if(hit.outcome==='prop'&&this.settings.breakables){for(const br of this.props.impact(point,{radius:.18,strength:isHeavy?.96:.48,direction:dir})){this.solid.setPropBroken(br.id,br.colliderRemoved??true);this.record({event:'break',prop:br.id,material:br.material});}}
       this.record({event:'contact',action:name,strike:label,outcome:hit.outcome,shape:hit.id,clipSeconds:t});continue;
      }
      m.sweeps.set(ci,p.clone());
     }
     if(t>=mark-(duel?.083:.025)&&t<=mark+.081&&dt>0){
      const victim=duel?.victim(i),c=findContact(a,part,victim??target),prev=m.near.get(ci);
      if(c&&(!prev||c.distance<prev.distance))m.near.set(ci,c);
      if(c&&c.distance<=.008&&(duel||t>=mark-.012||c.distance<-.003)){
       m.outcomes.add(ci);const def=victim?duel.guard(i,victim.index):null,outcome=def?def.outcome:this.settings.defense==='parry'?'parry':this.settings.defense==='guard'?'block':'hit';
       this.result(outcome,c.position,{level:isHeavy?'heavy':'normal',direction:strikeDir,kick,style});
       this.record({event:'contact',action:name,strike:label,actor:i,outcome,clipSeconds:t,marginMM:+(c.distance*1000).toFixed(2),sampledVertices:c.vertices,...(victim?{victim:victim.id,hurtPart:duelMargin(c.position,victim).part,frontGuard:def.facing,guardDot:+def.alignment.toFixed(4)}:{})});
       if(victim)duel.landed(i,victim.index,def,{force:isHeavy?'heavy':'normal',action:name});
      }
     }
     if(!m.outcomes.has(ci)&&m.last<mark+.084&&t>=mark+.084){
      m.outcomes.add(ci);this.result('miss',p,{direction:dir,contact:false});
      this.record({event:'contact',action:name,strike:label,actor:i,outcome:'miss',clipSeconds:t,nearestMM:m.near.has(ci)?+(m.near.get(ci).distance*1000).toFixed(2):null});
     }
    }
   }else if(['dash','dodge','aerialDodge'].includes(name)&&t>.025&&t<(name==='aerialDodge'?.62:.49)&&dt>0){
    const isDash=name==='dash',air=name==='aerialDodge',style=isDash?'dash':'dodge';
    for(let j=0;j<mobilitySockets.length;j++){
     if(this.settings.tier==='Distant'&&j%2===0)continue;
     const sock=mobilitySockets[j],point=trailSocket(a,sock,visualTips);
     this.vfx.trail('mobility-'+i+'-'+name+'-'+j,point,{style,width:air?.24:isDash?.265:.226,life:air?.265:isDash?.284:.245,intensity:j<2?.98:1.24,teleportDistance:.68});
    }
    const distance=this.settings.tier==='Distant';
    // An elongated dash lane from rendered chest/pelvis motion reads behind
    // the shorter hand/foot tracks. Stops automatically if motion is clipped.
    if(isDash&&!distance) {
     const hip=bones(a,'pelvis')??bones(a,'hips'), chest=bones(a,'chest')??bones(a,'spine.02');
     if(hip&&chest){
      const lane=visualTips.setFromMatrixPosition(hip.matrixWorld).lerp(scratch.setFromMatrixPosition(chest.matrixWorld),.35);
      this.vfx.trail('mobility-'+i+'-'+name+'-body',lane,{style:'dash',width:.33,life:.30,intensity:.64,color:0x3979d8,teleportDistance:.65});
     }
    }
    // Limited screen-readable stamps from the actual skinned mesh. Do not
    // duplicate a rig or cast an impact from a mobility action.
    if(!isDash&&this.settings.enabled){
     const stampTimes=distance?[.10]:air?[.095,.185,.29]:[.072,.155];
     for(const mark of stampTimes)if(m.last<mark&&t>=mark){
      const points=this.vfx.afterimage(a.root,{color:air?0x8299ff:0xa482fa,points:distance?34:air?105:123,life:air?.284:.252,size:distance?.051:air?.074:.079,ghost:true});
      if(points)this.record({event:'dodge-afterimage',action:name,actor:i,clipSeconds:t,points});
     }
    }
    if(m.last<.12&&t>=.12){
     this.vfx.emit('dash',trailSocket(a,'foot.R',visualTips),{scale:air?.53:.84,direction:dir});
     if(isDash)this.vfx.afterimage(a.root,{color:0x65bbff,points:distance?30:72,life:.149,size:.025});
     this.audio.play('whiff',{strength:.43});this.record({event:'trail',action:name,actor:i,clipSeconds:t,socket:'hands+feet'});
    }
   }
   if(action.exit!==null&&!m.recovery){m.recovery=true;if(strikeCues[name]||name==='charge'||m.special)this.record({event:'recovery',action:m.special??name,actor:i,clipSeconds:t});}
   m.last=t;
  }
  // Lower graphics tiers keep charge ribbons for far extras without another layered orb.
  this.audio.charge(charging,progress);
  this.live.camera(this.camera,actors[0]);this.accentCamera();
  this.overlay.style.opacity=this.settings.flash&&this.settings.enabled?this.flash.toFixed(3):'0';
  if(this.settings.enabled&&this.settings.shake){
   const amp=this.jolt;this.camera.position.addScaledVector(p1.setFromMatrixColumn(this.camera.matrixWorld,0),amp*Math.sin(this.time*89));
   this.camera.position.y+=amp*.55*Math.sin(this.time*117);
   this.camera.position.addScaledVector(p1.setFromMatrixColumn(this.camera.matrixWorld,2),-amp*.35);
   this.camera.updateMatrixWorld();
  }
  this.vfx.commit?.();const v=this.vfx.stats();this.hasActiveGlow=v.rings+v.charges+v.ribbons+v.particles>0;
  this.lastCPU=performance.now()-now;
 }
 accentCamera(){
  const shot=this.ultimateAccent;if(!shot)return;
  const age=this.time-shot.at, span=shot.id===BOMB?.58:shot.id===WIND?.49:.33;
  if(age>=span){this.ultimateAccent=null;this.record({event:'ultimate-camera-restored',element:shot.id});return;}
  if(!this.settings.actionCamera||this.fight||shot.live)return;
  const weight=Math.sin(Math.PI*clamp(age/span,0,1))**1.32;
  const camera=this.camera,delta=shot.p.clone().sub(camera.position);
  const forward=camera.getWorldDirection(new T.Vector3());
  const aim=camera.position.clone().addScaledVector(forward,delta.length()).lerp(shot.p,weight*.35);
  camera.position.addScaledVector(forward,.24*weight);
  camera.position.y+=weight*(shot.id===WIND?.11:.045);
  camera.lookAt(aim);camera.updateMatrixWorld();
 }
 fireElement(element,actor,{ultimate=false,warmup=.50,action,owner=0}={}){
  if(!actor||this.elementCasts.length>=6)return false;
  const beast=element===BOMB,wind=element===WIND,barrage=element==='uzumaki-barrage',mega=element==='massive-rasengan-mega-barrage',committed=!!action&&ultimate,dir=new T.Vector3(0,0,1).applyQuaternion(actor.root.quaternion);
  const p=beast?bombOrigin(actor,dir,new T.Vector3()):socketVector(actor,'hand.R',new T.Vector3());
  if(beast){dir.y=-.31;dir.normalize();}
  if(wind){dir.y=-.43;dir.normalize();}
  const Type=beast?BeastBombCast:wind?PlayableWind:barrage?PlayableBarrage:mega?PlayableMega:ElementCast;
  const cast=new Type(this,{element,actor,target:()=>this.live.get(actor)?.victim??null,id:'element-'+this.time+'-'+this.elementCasts.length,onContact:(p,h,cast)=>{
   const q=cast.profile,s=this.live.get(actor);
   const victim=h.id?.startsWith('fighter')?this.duel.actors?.[Number(h.id.slice(7))]:null;
   if(committed&&s&&!this.live.accept(s,h,p,victim))return;
   const defended=h.outcome==='block'||h.outcome==='parry';
   if(beast&&!defended)bombImpact(this,p,dir,{readable:committed&&h.outcome==='hit'});
   else if(wind&&!defended){
    this.result('wind',p,{level:'special',direction:dir,color:0xb5e9ff});
    this.vfx.emit('wind',p,{color:0xaee9ff,scale:1.01,radius:1.24,direction:dir,ground:false});
   }else if(barrage&&!defended){
    this.result('hit',p,{level:'normal',style:'heavy',direction:dir,color:0xffcd9d});
   }else if(mega&&!defended){
    this.result('rasengan-impact',p,{level:'special',direction:dir,color:0x78dbff});
   }else this.result(defended?h.outcome:ultimate?'ultimate':q.impact,p,{level:ultimate&&!defended?'ultimate':'special',direction:dir,color:q.color});
   if(ultimate&&action&&owner===0&&this.settings.actionCamera&&h.outcome==='hit'&&/^fighter/.test(h.id??'')){
    this.ultimateAccent={id:q.id,at:this.time,p:p.clone(),live:!!s};this.record({event:'ultimate-camera-accent',element:q.id});
   }
   this.record({event:'element-impact',element:q.id,outcome:h.outcome,shape:h.id??null,position:p.toArray(),ultimate,actor:owner});
  }});
  if(beast&&committed)cast.profile={...cast.profile,radius:.255};
  cast.prepare(p);
  const entry={cast,actor,dir,started:this.time,released:false,warmup,ultimate,beast,wind,action,committed};
  this.elementCasts.push(entry);const s=this.live.get(actor);if(s)s.cast=entry;
  this.record({event:'element-prepare',element:cast.profile.id,position:p.toArray(),ultimate,actor:owner});return true;
 }
 draw(){
  this.animeArena.userData.view(this.camera,this.time,this.settings.solid&&!this.fight,this.settings.tier);
  const g=this.gl,e=this.timer;
  if(g&&e&&this.profiling){
   if(g.getParameter(e.GPU_DISJOINT_EXT)){for(const q of this.queries)g.deleteQuery(q);this.queries=[];this.gpuSamples=[];}
   for(let i=this.queries.length-1;i>=0;i--){const q=this.queries[i];if(g.getQueryParameter(q,g.QUERY_RESULT_AVAILABLE)){this.gpuSamples.push(g.getQueryParameter(q,g.QUERY_RESULT)/1e6);g.deleteQuery(q);this.queries.splice(i,1);}}
  }
  let q=null;if(g&&e&&this.profiling&&this.queries.length<12){q=g.createQuery();g.beginQuery(e.TIME_ELAPSED_EXT,q);}
  try{this.post.draw({tier:this.settings.tier,enabled:this.settings.enabled,glow:this.settings.glow&&this.hasActiveGlow,distortion:this.settings.distortion?this.distortion:0,center:this.screenCenter,cinema:this.fight?.direct?1:0});}
  finally{if(q){g.endQuery(e.TIME_ELAPSED_EXT);this.queries.push(q);}}
 }
 setProfiling(on){this.profiling=!!on;this.gpuSamples=[];for(const q of this.queries)this.gl.deleteQuery(q);this.queries=[];}
 debugContact(a,target){return Object.fromEntries(['hand.L','hand.R','foot.R','toe.R'].map(p=>{const c=findContact(a,p,target);return [p,c?{distance:c.distance,xyz:c.position.toArray(),v:c.vertices}:null];}));}
 stats(){
  return {settings:{...this.settings},collision:this.solid.inspect(),latest:this.events.slice(-8),effect:this.vfx.stats(),arena:this.props.stats(),audio:this.audio.stats(),
   cpuEffectMs:this.lastCPU,gpuSamplesMs:this.gpuSamples.slice(-240),gpuTimerAvailable:!!this.timer,post:this.post.stats(),time:this.time};
 }
}
