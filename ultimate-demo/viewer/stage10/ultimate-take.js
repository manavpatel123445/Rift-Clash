import * as T from 'three';
import {ElementCast,elementProfile} from './elements.js';
import {KuramaCamera} from './kurama-camera.js';
import {BOMB,BOMB_COLOR,BeastBombCast,bombOrigin,bombImpact} from './kurama.js';
import {overlayUltimateAttacker,overlayUltimateReceiver} from './ultimate-choreo.js';

const floor=-.021, bound=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const smooth=x=>{const a=bound(x);return a*a*(3-2*a);};
const chargeHandoff=1.045, heavyRelease=.58333333;
const cutMix=(a,b,x)=>a+(b-a)*smooth(x);
const bone=(a,n)=>a.bones.find(b=>b.name.toLowerCase().replace(/[^a-z0-9]/g,'')===n);
const flash=(x)=>smooth(x/.10)*(1-smooth((x-.17)/.3));

class ChargingSeal {
 constructor(scene){
  this.group=new T.Group();this.group.name='Ultimate: directional world charge arcs';scene.add(this.group);
  const rings=[
   [.93,.023,4.8,0xc995ff,.39,.45],
   [.75,.018,3.9,0x904fff,-.55,.63],
   [1.07,.012,2.7,0xfaf0ff,.74,.26]
  ];
  this.arcs=rings.map(([r,t,len,color,a,o],i)=>{
   const geometry=new T.TorusGeometry(r,t,4,64,len);
   const material=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,
    uniforms:{ink:{value:new T.Color(color)},weight:{value:0},clock:{value:0},lengthRad:{value:len},drift:{value:i%2?-1:1}},
    vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform vec3 ink;uniform float weight,clock,lengthRad,drift;varying vec2 v;
      void main(){
       float tip=smoothstep(0.,.18,v.x)*(1.-smoothstep(.80,1.,v.x));
       float sweep=.63+.37*cos(v.x*lengthRad*4.2+clock*12.*drift);
       float razor=pow(.5+.5*cos(v.y*6.2831853),2.0);
       gl_FragColor=vec4(mix(ink,vec3(.99,.91,1.02),.52*razor*sweep),weight*tip*sweep);
      }`});
   const m=new T.Mesh(geometry,material);m.rotation.set(Math.PI/2+a,.19*i,.53*i);
   this.group.add(m);return {m,a,o};
  });this.group.visible=false;
 }
 step({root,progress,time,tier}){
  const a=bound(progress);this.group.visible=a>.015;
  if(!this.group.visible)return;
  this.group.position.set(root.x,floor+.13+.54*a,root.z-.048);
  const r=.92-.31*Math.sin(a*Math.PI*.78);
  this.group.scale.set(r,r*.65,r);
  this.group.rotation.y=1.8*time;
  this.arcs.forEach(({m,a:tilt,o},i)=>{m.visible=tier==='Ultra'||i<(tier==='Distant'?1:2);m.rotation.set(Math.PI/2+tilt*a,i*.23,.53*i+time*(i%2?-4.50:4.20));m.material.uniforms.weight.value=bound(o*a*1.28);m.material.uniforms.clock.value=time;});
 }
 dispose(){this.group.removeFromParent();for(const {m} of this.arcs){m.geometry.dispose();m.material.dispose();}}
}

export class UltimateTake{
 constructor(d,{element=BOMB,targetX=0,targetZ=2.36,cinematic=true,targetEnabled=true,defense='open',aimHeight=1.14}={}){
  this.d=d;this.cinematic=cinematic;this.isBomb=element===BOMB;this.direct=this.isBomb&&cinematic;this.element=this.isBomb?BOMB:elementProfile(element).id;this.prologue=this.direct?4.35:0;this.events=[];this.pending=[];this.last=0;this.phase='Stand-off';this.take='ultimate';
  this.targetEnabled=targetEnabled;this.defense=defense;this.aimHeight=aimHeight;this.targetX=targetX;this.targetZ=targetZ;this.heading=new T.Vector3(0,0,1);
  this.hand=new T.Vector3();this.point=new T.Vector3();this.base=new T.Vector3();this.view=new T.Vector3();this.shards=[];
  this.seal=new ChargingSeal(d.scene);this.shots=this.direct?new KuramaCamera(this):null;this.cast=new (this.isBomb?BeastBombCast:ElementCast)(d,{element:this.element,id:'ult',cinematic:this.direct,gain:this.isBomb?1.12:1.52,onContact:(p,c,cast)=>this.contact(p,c,cast)});
  this.attackerPose={};this.receiverPose={};this.liftAt=undefined;
  this.burstAt=undefined;this.contactAt=undefined;this.launchAt=undefined;this.recovery=undefined;this.sampleAt=-1;
 }
 dispose(){if(this.cameraNode&&this.baseFov!==undefined){this.cameraNode.fov=this.baseFov;this.cameraNode.updateProjectionMatrix();}this.cast.dispose();this.seal.dispose();this.d.solid.setTarget(null);this.d.audio.charge(false,0);}
 emit(name,extra={}){this.events.push({name,t:+this.last.toFixed(4),...extra});}
 enter(name){if(this.phase!==name){this.phase=name;this.emit(name.toLowerCase().replace(/\s+/g,'-'));}}
 before(ctl,actors){
  if(actors.length!==2)return;
  let [a,b]=[ctl(actors[0]),ctl(actors[1])];
  if(a===b&&typeof b.fork==='function'){b=b.fork();actors[1].motionController=b;actors[1].diverged=true;}
  if(this.opened===undefined&&this.d.time>=this.prologue+.18){
   const move=a.clipFor('charge');if(move){this.opened=this.d.time;a.start(move,'isolated ultimate preparation');}
  }
  if(this.loadAt===undefined&&a.action?.entry?.id==='charge'&&a.action.t>=chargeHandoff){
   const move=a.clipFor('heavy');if(move){this.loadAt=this.d.time;a.start(move,'isolated ultimate release transition');}
  }
  if(this.contactAt===undefined)b.readyUntil=3;
  for(const {i,kind} of this.pending.splice(0))ctl(actors[i]).trigger(kind);
 }
 poseTime(actor,clip,t){
  if(actor!==this.attacker||clip!=='S9D Heavy Punch'||this.burstAt===undefined||t<heavyRelease)return t;
  const age=t-heavyRelease;
  return Math.max(heavyRelease,t-.085*smooth(age/.19)*(1-smooth((age-.22)/.35)));
 }
 setFace(actor,delta){
  for(const o of actor.morph??[])for(const [k,value] of Object.entries(delta)){
   const index=o.morphTargetDictionary[k];if(index!==undefined&&o.morphTargetInfluences)o.morphTargetInfluences[index]=bound(Math.max(o.morphTargetInfluences[index],value));
  }
 }
 contact(p,contact,cast){
  this.contactAt=this.last;
  this.emit('impact',{outcome:contact.outcome,shape:contact.id??null,point:p.toArray()});
  const body=contact.id==='ultimate-opponent'&&contact.outcome==='hit';
  this.phase=body?(this.isBomb?'Contact':'Impact'):'Environment impact';
  this.point.copy(p);
  if(this.isBomb&&body){
   this.d.vfx.emit(this.direct?'spark':'impact',p,{color:0xffbd7a,scale:this.direct?.36:.63,intensity:this.direct?.51:.75,ground:false,direction:cast.dir});
   this.blastAt=this.last+(this.direct?.15:.115);
  }else if(this.isBomb&&(contact.outcome==='block'||contact.outcome==='parry')){
   this.d.result(contact.outcome,p,{level:'special',direction:cast.dir,color:0xafd9ff});
   this.pending.push({i:1,kind:contact.outcome==='block'?'block':'parry'});
   this.enter('Defended');
  }else if(this.isBomb)bombImpact(this.d,p,cast.dir,{showcase:true});
  else{this.d.result('ultimate',p,{level:'ultimate',direction:cast.dir,color:cast.profile.color});
   this.d.vfx.emit('dark',p,{color:cast.profile.color,scale:.62,intensity:.55,radius:.48,direction:cast.dir,ground:false});}
  if(body){
   this.launchAt=this.last;this.liftAt=this.last+(this.direct?.15:.105);this.pending.push({i:1,kind:'knockback'});
   this.d.vfx.afterimage?.(this.defender?.root,{color:cast.profile.color,intensity:.49,life:.18});
  }
 }
 pose(dt,actors){
  if(actors.length!==2)return;
  const d=this.d,[a,b]=actors;this.attacker=a;this.defender=b;this.last=d.time;const now=this.last;
  const act=a.motionController?.action,mode=act?.entry?.id??'',t=act?.t??0;
  const before=this.opened===undefined, charging=mode==='charge', loading=mode==='heavy'&&this.burstAt===undefined;
  if(charging&&!this.prepared){
   this.prepared=true;this.enter('Preparation');this.emit('gesture',{beat:'right hand opens, left hand frames, staggered compression'});this.cast.prepare(this.hand.setFromMatrixPosition((a.socketNode??a.root).matrixWorld));
  }
  if(charging&&t>.24)this.enter('Charging');
  if(loading)this.enter('Body load');

  if(this.direct&&now<this.prologue){
   const a0=smooth(now/.7), weight=flash(now-.46), body=smooth((now-1.35)/.7), roar=flash((now-3.10)*1.09);
   a.root.position.set(-.085,-.022*body,-.42);a.root.rotation.set(.055*a0+.04*body,-.11*weight,.038*weight);
   a.root.updateMatrixWorld(true);
   b.root.position.set(this.targetX,0,this.targetZ);b.root.rotation.set(0,Math.PI,0);b.root.updateMatrixWorld(true);
   const key=now<1.36?'Awakening':now<2.92?'Manifestation':now<3.90?'Roar':'Bracing';
   this.enter(key);
   this.setFace(a,{Determined:.75*a0,Angry:.37*body,Shout:.33*roar,'Eye close L':.55*weight,'Eye close R':.55*weight});
   const alpha=smooth((now-1.30)/1.45);
   this.cast.frame(a,this.heading,alpha,now,false,{awakening:alpha,roar,brace:body*.55});
   // Distinct first act: rising aura around Naruto, dust pushed by the
   // descending avatar, then a mouth-centred roar without a projectile.
   if(dt>0){
    for(const [k,t,sfx,kind,strength] of [['chakra-awaken',.20,'energy','aura',.78],['avatar-emerge',1.43,'wind','wind',1],['paws-land',2.42,'heavy','earth',1.1],['kurama-roar',3.15,'beast-roar','shockwave',1.22]]){
     this.opening??=new Set();
     if(now>=t&&!this.opening.has(k)){
      this.opening.add(k);this.emit(k);
      const p=this.base.copy(a.root.position);p.y=kind==='aura'?.32:floor;
      if(k==='kurama-roar'){this.cast.spirit?.muzzle(p);d.vfx.emit('wind',p,{color:0xffdc8f,direction:this.heading,ground:false,radius:.75,scale:1.2});p.y=floor;}
      d.vfx.emit(kind,p,{color:0xffc878,direction:this.heading,scale:strength,radius:strength,ground:kind!=='aura'});
      d.audio.play(sfx,{strength,pan:-.12});
     }
    }
    if(now>.26&&now<2.78){const beat=Math.floor(now*9);if(this.wakeBeat!==beat){
     this.wakeBeat=beat;this.base.copy(a.root.position).y=floor+.07+now*.13;
     d.vfx.emit(beat%3===0?'dust':'wind',this.base,{color:0xfcc078,scale:.34+alpha*.59,radius:.29+alpha*.68,intensity:.47,ground:beat%3===0});
    }}
   }
   const vs=d.vfx.stats();d.hasActiveGlow=vs.rings+vs.charges+vs.ribbons+vs.particles>0;
   return;
  }
  const progress=charging?smooth((t-.06)/.99):loading?.92:0;
  const launchAge=this.launchAt===undefined?0:now-this.launchAt, flight=bound((launchAge-(this.direct?.15:.105))/(this.direct?1.15:.82)), recoil=smooth(launchAge/.05)*(1-smooth((launchAge-.05)/.19));
  const attackerAfter=this.burstAt===undefined?0:now-this.burstAt;
  const drive=mode==='heavy'?smooth((t-.13)/.48):this.burstAt!==undefined?1:0;
  const knees=charging?smooth(t/.35)*(1-smooth((t-.80)/.3)):loading?.48*(1-smooth(t/.54)):0;
  const shift=.57*drive-.09*knees, brace=this.burstAt===undefined?drive*.61:flash(attackerAfter+.09);
  a.root.position.set(-.085-.044*knees, .014*brace-.038*knees, -.42+shift);
  a.root.rotation.set(.105*brace+.033*knees,.065*brace-.051*knees,-.032*brace+.073*knees);
  if(this.isBomb||this.element==='dark')overlayUltimateAttacker(a,Math.max(0,now-this.prologue),this.attackerPose);
  a.root.updateMatrixWorld(true);
  const airtime=4*flight*(1-flight), slide=this.launchAt===undefined?0:(this.direct?3.25:2.31)*(1-(1-flight)**1.53);
  const ground=this.slamAt===undefined?0:.26*smooth((now-this.slamAt)/.30);
  this.height=(this.direct?1.27:.87)*airtime;this.defenderZ=this.targetZ+slide+ground;
  b.root.position.set(this.targetX+.18*flight,this.height-.041*recoil,this.defenderZ);
  b.root.rotation.set(.36*airtime+(this.direct?.38:.26)*recoil,Math.PI+.97*airtime+1.11*smooth(flight),-.33*airtime-.13*recoil);
  if(this.launchAt!==undefined)overlayUltimateReceiver(b,launchAge,this.receiverPose);
  b.root.updateMatrixWorld(true);
  if(this.contactAt===undefined){
   d.solid.setTarget({enabled:this.targetEnabled,id:'ultimate-opponent',x:b.root.position.x,y:floor,z:b.root.position.z,humanoid:true,radius:.24});
  }
  this.hand.setFromMatrixPosition((charging?a.socketNode:bone(a,'handr')??a.socketNode??a.root)?.matrixWorld??a.root.matrixWorld);
  if(this.isBomb){
   bombOrigin(a,new T.Vector3(0,0,1),this.hand);
   const s0=now-this.prologue,buildup=this.direct?1:smooth((s0-.43)/.60), dissipate=this.burstAt===undefined?1:1-smooth((attackerAfter-.18)/.85);
   this.cast.frame(a,this.castAim??=new T.Vector3(0,0,1),buildup*dissipate,s0,this.burstAt!==undefined,{
    brace:loading?smooth(t/.34):charging?progress*.65:0,
    drive:loading?smooth((t-.25)/.34):0,
    recoil:this.burstAt===undefined?0:flash(attackerAfter*1.25)
   });
   if(this.direct && this.cast.spirit){
    const mouth=this.cast.spirit.muzzle(this.muzzlePoint??=new T.Vector3());
    this.hand.lerp(mouth,smooth((now-this.prologue-(this.direct?.12:.65))/(this.direct?.33:.46)));
   }
   if(this.blastAt!==undefined&&now>=this.blastAt&&!this.burstDone){this.burstDone=true;this.enter('Detonation');bombImpact(d,this.point,this.heading,{showcase:true});
    if(this.direct&&d.settings.breakables){
     const impactGround=this.base.copy(this.point);impactGround.y=floor;
     const hitProps=d.props.impact(impactGround,{radius:2.12,strength:2.16,direction:this.heading});
     this.emit('arena-burst',{breaks:hitProps??[]});
    }}
  }
  if(charging||loading){
   d.audio.charge(d.settings.enabled&&progress>.12,progress,{pan:.12});
   if(dt>0)this.cast.charge(this.hand,charging?progress:.93,charging?t:chargeHandoff+t);
   this.seal.step({root:a.root.position,progress:!this.isBomb&&d.settings.enabled?(charging?progress:.92*(1-smooth(t/heavyRelease))):0,time:now,tier:d.settings.tier});
   this.setFace(a,{Determined:.52+.43*progress,Angry:loading?.55:.18*progress,Shout:loading?.68*smooth(t/.52):0});
   if(dt>0&&charging&&progress>.47){const beat=Math.floor(t*5);if(this.sampleAt!==beat){this.sampleAt=beat;
    d.vfx.emit('wind',this.base.set(a.root.position.x,floor+.027,a.root.position.z),{color:this.cast.profile.color,scale:.50+progress*.26,intensity:.39,ground:true,radius:.55+.22*progress});}}
  }else{
   this.seal.step({root:a.root.position,progress:0,time:now,tier:d.settings.tier});
   d.audio.charge(false,0);
   if(mode==='heavy'&&this.burstAt!==undefined)this.setFace(a,{Determined:.78*(1-smooth(attackerAfter/.6)),Shout:.92*(1-smooth(attackerAfter/.32)),Angry:.57*(1-smooth(attackerAfter/.79))});
  }

  if(mode==='heavy'&&t>=heavyRelease&&this.burstAt===undefined){
   this.burstAt=now;this.enter('Release');this.emit('launch',{clipSeconds:+t.toFixed(4),socket:this.hand.toArray(),element:this.element});
   if(this.direct)this.heading.set(this.targetX,this.aimHeight,this.targetZ-.03).sub(this.hand).normalize();
   else this.heading.set(this.isBomb?.009:.047,this.isBomb?-.26:-.052,1).normalize();this.cast.release(this.hand,this.heading);
   d.vfx.beam(this.hand,this.base.copy(this.hand).addScaledVector(this.heading,this.direct?1.08:.54),{color:this.isBomb?0xffcf84:0xdebaff,width:this.direct?.085:this.isBomb?.19:.113,intensity:this.direct?.78:1.14,duration:.15});
   if(this.direct)d.vfx.emit('wind',this.hand,{color:0xffe7bf,direction:this.heading,scale:1.18,intensity:.79,ground:false});
  }
  if(dt>0){
   this.cast.step(dt,{trace:(from,to,r)=>{
    const h=d.solid.traceStrike(from,to,{radius:r,guard:this.defense==='guard',parry:this.defense==='parry'});return h?.outcome&&h.outcome!=='miss'?h:null;
   },onMiss:()=>{this.emit('miss',{reason:'no diagnostic contact'});this.enter('Recovery');}});
  }
  if(this.launchAt!==undefined){
   if(this.isBomb&&flight>.18&&flight<1&&this.phase==='Detonation')this.enter('Airborne');
   if(flight>.08&&flight<1&&dt>0)d.vfx.trail('ultima-flight',this.base.copy(b.root.position).add(new T.Vector3(0,1.00,0)),{color:this.cast.profile.color,width:.089,life:.19,intensity:.63,profile:'special'});
   if(flight>.48&&!this.fall){this.fall=true;this.pending.push({i:1,kind:'knockdown'});}
   this.setFace(b,{Pain:airtime,Angry:.47*airtime,Shout:.65*airtime,'Eye close L':.34*airtime,'Eye close R':.38*airtime});
   if(flight>=1&&this.slamAt===undefined){
    this.slamAt=now;if(this.isBomb)this.enter('Landing');this.emit('ground-slam',{world:[b.root.position.x,floor,b.root.position.z]});
    const p=this.base.set(b.root.position.x,floor,b.root.position.z);
    d.vfx.emit('earth',p,{color:0xa29aaf,scale:1.03,intensity:.82,groundY:floor});
    d.vfx.emit('shockwave',p,{color:this.isBomb?0xffdba0:0xf2d8ff,scale:.77,intensity:.71,radius:.87,groundY:floor});
    if(d.settings.breakables)d.props.impact(p,{radius:1.05,strength:1.43,direction:this.heading});
    d.audio.play('heavy',{strength:.99,pan:-.18});
   }
  }
  if(this.burstAt!==undefined){if(now-this.burstAt>(this.direct?3.63:2.15))this.enter('Complete');else if(now-this.burstAt>(this.direct?1.70:1.32))this.enter('Recovery');}
  const v=d.vfx.stats();d.hasActiveGlow=v.rings+v.charges+v.ribbons+v.particles>0;
 }
 camera(c,aspect){
  if(this.shots){this.baseFov??=c.fov;this.cameraNode=c;return this.shots.step(c,aspect);}
  const age=this.burstAt===undefined?0:this.last-this.burstAt;
  const t=this.last,push=smooth((t-.18)/.65)*(1-smooth((t-1.19)/.55)),pull=smooth(age/.61), cut=this.contactAt===undefined?0:Math.exp(-(t-this.contactAt)*12);
  const receive=this.launchAt===undefined?0:smooth((t-this.launchAt-.07)/.48);
  this.view.set(-.10-.10*push,1.04+.15*pull+.16*receive,cutMix(1.04,.58,push)+1.34*pull+.29*receive);
  const drama=this.cinematic?1:.15;
  if(this.isBomb){
   const reveal=smooth((t-.30)/.59)*(1-pull);
   this.view.y+=.20*reveal;this.view.z-=.35*reveal;this.view.x-=.10*reveal;
  }
  const angle=(this.isBomb?78-5*push*drama+18*pull*drama:125+14*push*drama-19*pull*drama)*Math.PI/180,dist=(4.55+(this.isBomb?.81:-1.02)*push*drama+(this.isBomb?.20:0)+1.29*pull)*Math.max(1,1.43/aspect);
  const clearProps=this.isBomb?(.86+.14*push)*(1-pull):0;
  c.position.set(this.view.x+dist*Math.sin(angle),1.85+clearProps+(this.isBomb?.30*push:-.36*push)+.41*pull+.22*receive,this.view.z+dist*Math.cos(angle));
  this.baseFov??=c.fov;this.cameraNode=c;
  c.fov=44+(this.isBomb?1.3:-6.2)*push*drama+3.5*pull;
  if(this.d.settings.shake&&this.d.settings.enabled){c.position.x+=Math.sin(this.last*89)*.036*cut;c.position.y+=Math.sin(this.last*123)*.027*cut;}
  c.lookAt(this.view);c.aspect=aspect;c.updateProjectionMatrix();c.updateMatrixWorld();
  const d=this.d;d.distortion=d.settings.distortion&&d.settings.enabled?.024*cut:0;
  if(cut>.007){this.base.copy(this.point).project(c);d.screenCenter.set(this.base.x*.5+.5,this.base.y*.5+.5);}
 }
}
