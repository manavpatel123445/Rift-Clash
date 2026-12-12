import * as T from 'three';
import {ElementShape} from './element-shapes.js';

// These are rendering profiles, not weapons, damage, cooldowns, or shared game state.
export const ELEMENT_PROFILES=Object.freeze(Object.fromEntries([
 ['chakra',0x55beff,'chakra','rasengan-release','rasengan-impact',8.8,.13,1.10,'vortex','release','explosion'],
 ['fire',0xff6c36,'aura','fire','explosion',6.8,.145,1.02,'embers','fire','explosion'],
 ['lightning',0xbf9aff,'spark','lightning','lightning',16,.097,.76,'arc','lightning','lightning'],
 ['wind',0xb3f8dc,'wind','wind','shockwave',9.9,.125,.96,'shear','wind','heavy'],
 ['water',0x4f9fff,'water','water','water',7.9,.15,1.19,'ripple','water','water'],
 ['ice',0x8aedff,'ice','ice','ice',8.7,.121,.99,'shards','ice','stone'],
 ['earth',0xe7ba84,'dust','earth','earth',6.5,.18,1.18,'grit','debris','stone'],
 ['dark',0xbf77ff,'dark','dark','ultimate',10.4,.145,1.08,'crescent','release','ultimate'],
 ['light-energy',0xffebb3,'light-energy','beam','light-energy',14.1,.113,.85,'beam','energy','explosion'],
 ['slash',0x69fee2,'spark','slash','slash',10.9,.105,.84,'blade','dodge','kick']
].map(([id,color,prepare,release,impact,speed,radius,ttl,motion,releaseSfx,impactSfx])=>[id,Object.freeze({
 id,color,prepare,release,impact,speed,radius,ttl,motion,releaseSfx,impactSfx
})])));
// Visual envelopes only; targeting, simulated position, radius and TTL remain in the
// shared cast code. Changing a recipe cannot make a no-contact cast hit its target.
export const ELEMENT_LIFECYCLES=Object.freeze(Object.fromEntries([
 ['chakra',.82,.28,.20,1.06,.37,'vortex',.49,.62],
 ['fire',.58,.29,.26,1.18,.49,'embers',.56,.81],
 ['lightning',1.38,.18,.15,.89,.23,'arc',.36,.33],
 ['wind',1.00,.22,.34,1.35,.43,'shear',.63,.71],
 ['water',.89,.44,.29,1.24,.48,'ripple',.59,.79],
 ['ice',.57,.49,.19,.91,.57,'shards',.42,.69],
 ['earth',.46,.55,.22,1.28,.60,'grit',.54,.78],
 ['dark',.53,.50,.37,1.48,.65,'crescent',.67,.81],
 ['light-energy',1.15,.38,.16,1.42,.33,'beam',.58,.49],
 ['slash',1.72,.16,.13,.98,.26,'blade',.42,.41]
].map(([id,tempo,orbitRadius,wake,releaseSpread,decay,shape,impactSpan,prepareWeight])=>[id,Object.freeze({tempo,orbitRadius,wake,releaseSpread,decay,shape,impactSpan,prepareWeight})])));
export const elementProfile=(key)=>ELEMENT_PROFILES[key]??ELEMENT_PROFILES.chakra;
const Z=new T.Vector3(0,0,1),Y=new T.Vector3(0,1,0);
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const finite=v=>v?.isVector3&&Number.isFinite(v.x)&&Number.isFinite(v.y)&&Number.isFinite(v.z);

export class ElementCast {
 constructor(d,{element='chakra',id='element',gain=1,onContact,onPhase}={}) {
  this.d=d;this.id=id;this.profile=elementProfile(element);this.art=ELEMENT_LIFECYCLES[this.profile.id];this.gain=clamp(gain,.05,2.4);
  this.phase='prepare';this.age=0;this.clock=0;this.beat=-1;this.p=new T.Vector3();this.prev=new T.Vector3();
  this.dir=new T.Vector3(0,0,1);this.side=new T.Vector3();this.up=new T.Vector3();this.mark=new T.Vector3();
  this.onContact=onContact;this.onPhase=onPhase;
  this.shape=d.scene?new ElementShape(d.scene,this.profile.id):null;
 }
 dispose(){this.shape?.dispose();this.shape=null;}
 show(phase,age,intensity){
  this.shape?.step(phase,this.p,this.dir,age,this.d.settings?.enabled===false?0:intensity,this.d.settings?.tier??'High');
 }
 state(phase){if(this.phase!==phase){this.phase=phase;this.onPhase?.(phase,this);}}
 prepare(p){if(!finite(p))return;this.p.copy(p);this.show('prepare',0,.14);this.d.vfx.emit(this.profile.prepare,p,{color:this.profile.color,scale:.28+this.art.prepareWeight*.23,intensity:.49*this.gain});}
 charge(p,progress,clock=0){
  if(!finite(p)||!Number.isFinite(clock))return;
  this.state('charge');this.p.copy(p);this.clock=clock;const a=clamp(progress),q=this.profile;this.show('charge',clock,a);
  const tier=this.d.settings?.tier??'High', lanes=tier==='Ultra'?3:tier==='Distant'?1:2;
  for(let i=0;i<lanes;i++){
   const art=this.art, theta=clock*(i===1?-12.2:10.4)*art.tempo+i*2.0944;
   const r=(art.orbitRadius*(1-.27*a))*Math.min(1,a*7+.045);
   const u=Math.cos(theta),v=Math.sin(theta);
   this.mark.copy(p);
   this.mark.x+=u*r*(q.motion==='blade'?1.44:1);
   this.mark.y+=v*r*(q.motion==='embers'?1.24:q.motion==='grit'?.24:.46);
   this.mark.z+=v*r*(q.motion==='ripple'?1.15:q.motion==='arc'?.27:.66);
   this.d.vfx.trail(this.id+'-orbit-'+i,this.mark,{color:i===1?0xf1eaff:q.color,width:(.026+.054*a)*this.gain,life:.14+.09*a,intensity:.37+.57*a,profile:'special'});
  }
  const beat=Math.floor(clock*(6+this.art.tempo*2));
  if(a>.07&&beat!==this.beat){
   this.beat=beat;
   this.d.vfx.emit(q.prepare,p,{color:q.color,scale:.27+.34*a,intensity:(.34+.32*a)*this.gain,radius:.13+.09*a,duration:.20});
  }
 }
 release(p,direction){
  if(!finite(p)||!finite(direction))return false;
  this.p.copy(p);this.prev.copy(p);this.dir.copy(direction);this.age=0;this.endage=0;
  if(this.dir.lengthSq()<1e-6)this.dir.copy(Z);else this.dir.normalize();
  this.side.crossVectors(Y,this.dir);if(this.side.lengthSq()<1e-6)this.side.set(1,0,0);else this.side.normalize();
  this.up.crossVectors(this.dir,this.side).normalize();this.state('travel');
  const q=this.profile;this.show('release',0,1);
  this.d.vfx.emit(q.release,p,{color:q.color,scale:(.72+.31*this.gain)*this.art.releaseSpread,radius:.30+.10*this.gain*this.art.releaseSpread,direction:this.dir,intensity:.64*this.gain});
  this.d.audio.play(q.releaseSfx,{strength:.58+.38*this.gain,pan:.04});
  return true;
 }
 step(dt,{trace,onMiss}={}){
  if(!Number.isFinite(dt)||dt<=0)return;
  const q=this.profile;
  if(this.phase==='impact'||this.phase==='dissipate'){
   this.endage+=dt;
   const fade=Math.max(0,1-this.endage/this.art.decay);
   this.show(this.phase,this.endage,this.phase==='impact'?fade:fade*.51);
   if(this.endage>this.art.decay){this.state('done');this.dispose();}
   return;
  }
  if(this.phase!=='travel')return;
  let left=Math.min(dt,.24);
  for(;left>1e-6;){
   const h=Math.min(left,1/120);left-=h;this.age+=h;this.prev.copy(this.p);this.p.addScaledVector(this.dir,q.speed*h);
   const contact=trace?.(this.prev,this.p,q.radius*this.gain,this);
   if(contact){
    if(finite(contact.point))this.p.copy(contact.point);
    else if(contact.point&&Number.isFinite(contact.point.x)&&Number.isFinite(contact.point.y)&&Number.isFinite(contact.point.z))this.p.set(contact.point.x,contact.point.y,contact.point.z);
    this.state('impact');this.endage=0;this.show('impact',0,1);
    this.d.audio.play(q.impactSfx,{strength:.63*this.gain});
    if(this.onContact)this.onContact(this.p,contact,this);else this.burst();
    return;
   }
  }
  if(this.age>q.ttl){this.state('dissipate');this.endage=0;this.d.vfx.emit('wind',this.p,{color:q.color,scale:.49,direction:this.dir,intensity:.32*this.gain});onMiss?.(this);return;}
  this.show(this.age<.075?'release':'travel',this.age,1);
  const tier=this.d.settings?.tier??'High',lanes=tier==='Ultra'?3:tier==='Distant'?1:2;
  const broad=q.motion==='beam'||q.motion==='blade'||q.motion==='crescent';
  const scale=(broad?.142:.099)*this.gain;
  for(let i=0;i<lanes;i++){
   const a=this.age*(q.motion==='arc'?68:32)+(i/Math.max(2,lanes))*Math.PI*2;
   this.mark.copy(this.p);
   if(i>0){
    this.mark.addScaledVector(this.side,Math.cos(a)*(broad?.15:.075)*this.gain);
    this.mark.addScaledVector(this.up,Math.sin(a)*(broad?.095:.063)*this.gain);
   }
   this.d.vfx.trail(this.id+'-flight-'+i,this.mark,{color:i===1?0xf2efff:q.color,width:i===0?scale:scale*.73,life:this.art.wake+(broad?.06:.0),intensity:i===0?1.12:.68,profile:q.motion==='blade'?'slash':'special'});
  }
  if(q.motion==='arc')this.d.vfx.lightning(this.prev,this.p,{color:q.color,width:.024*this.gain,duration:.11,intensity:.64});
  if(q.motion==='beam')this.d.vfx.beam(this.prev,this.p,{color:q.color,width:.051*this.gain,duration:.13,intensity:.65});
 }
 burst(){
  const q=this.profile;this.d.vfx.emit(q.impact,this.p,{color:q.color,scale:(.67+this.art.impactSpan*.44)*this.gain,intensity:.74*this.gain,direction:this.dir});

 }
}
