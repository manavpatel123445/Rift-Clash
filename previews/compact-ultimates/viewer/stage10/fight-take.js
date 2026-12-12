import {RasenganPressure} from './rasengan-art.js';
import {overlayRasenganAttacker} from './ultimate-choreo.js';
import * as T from 'three';
const clamp=(v)=>Math.min(1,Math.max(0,v)),ease=x=>{x=clamp(x);return x*x*(3-2*x);};
const forward=new T.Vector3(0,0,1), F=-.021;
const bones=(a,n)=>a.bones.find(b=>b.name.toLowerCase()===n);
export class FightTake{
 constructor(d,{followThrough=true, closeup=false}={}){this.d=d;this.followThrough=followThrough;this.closeup=closeup;this.pending=[];this.p=new T.Vector3();this.chest=new T.Vector3();this.mark=new T.Vector3();this.sole=new T.Vector3();this.last=0;this.z0=.902;this.phase='Stand-off';this.gap=999;this.events=[];this.seed=20418;this.shards=[];this.attackerPose={};this.pressure=new RasenganPressure(d.scene);
  const geometry=new T.DodecahedronGeometry(1,0);
  const pos=geometry.attributes.position,normal=geometry.attributes.normal, rgb=new Float32Array(pos.count*3);
  for(let i=0;i<pos.count;i++){const v=.16+.13*Math.max(0,normal.getY(i))+.07*Math.abs(normal.getX(i));rgb.set([v*.77,v*.93,v*1.15],i*3);}
  geometry.setAttribute('color',new T.BufferAttribute(rgb,3));
  const mat=new T.MeshBasicMaterial({vertexColors:true});
  for(let i=0;i<17;i++){const m=new T.Mesh(geometry,mat);m.visible=false;d.scene.add(m);this.shards.push({m,start:new T.Vector3(),vel:new T.Vector3(),spin:new T.Vector3(),time:-1,r:.1});}
 }
 dispose(){this.pressure.dispose();if(this.shards.length){this.shards[0].m.geometry.dispose();this.shards[0].m.material.dispose();}for(const s of this.shards)s.m.removeFromParent();this.d.audio.charge(false,0);}
 r(){this.seed=(1664525*this.seed+1013904223)>>>0;return this.seed/4294967296;}
 rubble(z,count,offset,level){
  if(!this.d.settings.enabled)return;
  const ground=new T.Vector3(offset,F,z);this.d.props.mark(ground,level,()=>this.r());
  for(let i=0;i<count;i++){
   const s=this.shards.find(x=>x.time<0);if(!s)break;
   const a=(i/count)*2*Math.PI+(this.r()-.5)*.47, vx=Math.cos(a),vz=Math.sin(a);
   const speed=.72+this.r()*1.85;
   s.time=this.last;s.r=.045+this.r()*.088;
   s.start.set(ground.x+vx*.32,F+s.r*.73,ground.z+vz*.42);
   s.vel.set(vx*speed,1.20+1.8*this.r(),vz*speed);
   s.spin.set(3.5+this.r()*6,2.0+this.r()*7,4.3+this.r()*5);
   s.m.scale.set(s.r,s.r*(.63+this.r()*.44),s.r*(1+this.r()*.36));
  }
 }
 updateRubble(now){
  for(const s of this.shards){
   const age=now-s.time;if(s.time<0||age>1.5){s.m.visible=false;continue;}s.m.visible=true;
   const land=2*s.vel.y/10.9,G=Math.min(land,age),slide=G+.108*(1-Math.exp(-Math.max(0,age-land)*8));
   s.m.position.copy(s.start).addScaledVector(s.vel,slide);s.m.position.y=s.start.y+Math.max(0,s.vel.y*G-5.45*G*G);
   s.m.rotation.set(s.spin.x*G+.35,s.spin.y*G,s.spin.z*G);
   if(age>1.16)s.m.position.y-=.3*(age-1.16);
  }
 }
 poseTime(actor,clip,t){
  if(!this.followThrough||actor!==this.attacker||!this.contactClip||clip!=='S9D Rasengan Charge'||t<this.contactClip)return t;
  const x=t-this.contactClip;
  // Keep the driven pose through the burst, then close the gap before the
  // authored recovery handoff. This is a diagnostic replay-only time map.
  const lag=.182*ease(x/.28)*(1-ease((x-.36)/.41));
  return Math.max(this.contactClip,t-lag);
 }
 event(name,extra={}){const t=this.last;this.events.push({name,t:+t.toFixed(4),...extra});}
 before(ctl,a){if(this.contact===undefined)ctl(a[1]).readyUntil=2.0;for(const x of this.pending.splice(0))ctl(a[x.i]).trigger(x.move);}
 pose(dt,actors){
  if(actors.length!==2)return;
  const d=this.d,[a,b]=actors;this.attacker=a;const act=a.motionController?.action,aT=act?.entry.id==='charge'?act.t:null;
  if(aT!==null){if(this.start===undefined){this.start=d.time;this.event('charge');}this.t=aT;}
  const at=this.t??0, now=d.time;d.audio.charge(aT!==null&&at>.15&&this.contact===undefined,Math.min(1,at/1.36),{pan:.17});
  const moveAge=this.startedRun?Math.min(1,Math.max(0,(now-(this.start??now)-1.07)/.33)):0;
  if(at>1.06&&!this.startedRun){this.startedRun=true;this.phase='Drive';this.event('rush');d.audio.play('release',{strength:.58,pan:.23});}
  const advance=at<.08?0:.42*ease((at-1.055)/.385);
  // The attack remains visibly attached to the palm socket. World placement is only
  // for this review take; it never changes the actual fighter or animation assets.
  const pushAge=this.contact===undefined?0:Math.max(0,now-this.contact);
  const brace=this.followThrough&&this.contact!==undefined?ease(pushAge/.14)*(1-ease((pushAge-.23)/.48)):0;
  const plant=this.followThrough&&this.contact!==undefined?.066*ease(pushAge/.24):0;
  const crouch=ease(at/.47)*(1-ease((at-.82)/.38));
  a.root.position.set(0,.018*brace-.034*crouch,-.36+advance+plant);
  a.root.rotation.set(.178*brace+.082*crouch,.082*brace,-.047*brace+.028*crouch);
  overlayRasenganAttacker(a,at,this.attackerPose);a.root.updateMatrixWorld(true);
  this.brace=brace;
  let u=this.launch===undefined?0:clamp((now-this.launch)/.66), distance=2.31*(1-Math.pow(1-u,1.59));
  const late=this.land===undefined?0:ease((now-this.land)/.29);
  const floorLift=4*.76*u*(1-u);
  const awakeZ=this.z0+distance+.31*late;
  this.flight=u;this.height=floorLift;this.defenderZ=awakeZ;
  b.root.position.set(.016-.30*u,floorLift,awakeZ);
  const recoil=this.followThrough&&this.contact!==undefined?
    .145*ease(pushAge/.064)*(1-ease((pushAge-.085)/.23)):0;
  const air=Math.sin(Math.PI*u);
  b.root.rotation.set(this.followThrough?.44*air+recoil:-.37*air,
   Math.PI+Math.PI*2*ease(u)*.73,.31*air-recoil*.70);
  b.root.updateMatrixWorld(true);
  this.last=now;this.updateRubble(now);if(!d.settings.enabled)this.pressure.reset();this.pressure.update(now);
  if(aT!==null&&this.contact===undefined&&a.socketNode){
   this.p.setFromMatrixPosition(a.socketNode.matrixWorld);
   if(at>.13&&at<1.59){
    const progress=.94*ease((at-.15)/1.13);
    if(!this.startedRun)this.phase='Charge';
    d.vfx.charge(this.p,progress,true,{id:'charge-0',radius:.160,intensity:1.04,ground:this.sole.set(a.root.position.x,F,a.root.position.z),direction:forward});
    if(at>1.11)d.vfx.trail('fight-drive',this.p,{color:0xa1ebff,width:.162,life:.164,profile:'special'});
   }
   const cb=bones(b,'chest')??bones(b,'spine')??b.root;
   this.chest.setFromMatrixPosition(cb.matrixWorld);this.chest.z-=.075;
   this.chest.y-=.025;
   const gap=Math.hypot((this.p.x-this.chest.x)*1.10,(this.p.y-this.chest.y)*.86,(this.p.z-this.chest.z)*1.18)-.316;
   if(at>1.16)this.gap=Math.min(gap,this.gap);
   if(at>=1.345&&at<=1.65&&gap<.018){
    this.contact=now;this.contactClip=at;this.phase='Contact';this.mark.copy(this.p);
    this.pending.push({i:1,move:'hit'});
    d.audio.play('block',{strength:.55,pan:.02});this.event('contact',{clipTime:+at.toFixed(4),ball:this.p.toArray(),chest:this.chest.toArray(),marginMM:+(gap*1000).toFixed(1)});
    d.vfx.emit('jab',this.mark,{color:0x60cfff,scale:.46,intensity:.51,direction:forward});
    if(d.settings.enabled)this.pressure.emit(this.mark,forward,now,{tier:d.vfx.tier,power:.4,duration:.13});
   }else if(at>1.65){
    this.phase='Whiff';if(!this.whiffed){this.whiffed=true;this.event('whiff',{minimumMM:this.gap*1000});}
   }
  }
  if(this.contact!==undefined&&this.launch===undefined){
   const age=now-this.contact;
   if(age<.10){const p=this.sole.setFromMatrixPosition(a.socketNode.matrixWorld);d.vfx.charge(p,.96,true,{id:'charge-0',radius:.164,intensity:1.18,gather:false});}
   else{
    this.launch=now;this.phase='Launch';
    const palm=this.sole.setFromMatrixPosition(a.socketNode.matrixWorld);
    d.vfx.charge(palm,0,false,{id:'charge-0',radius:.164,intensity:1.10,gather:false});
    if(d.settings.enabled)this.pressure.emit(this.mark,forward,now,{tier:d.vfx.tier,power:.87,duration:.28});this.pending.push({i:1,move:'knockback'});
    this.event('burst');d.audio.play('explosion',{strength:1.16,pan:-.04});
    d.vfx.emit('rasengan-impact',this.mark,{color:0x62caff,scale:.66,intensity:.64,radius:.61,direction:forward,ground:false});
    d.vfx.emit('shockwave',this.sole.set(this.mark.x,F,this.mark.z),{color:0x8bc8ef,scale:1.04,intensity:.76,radius:1.43,direction:forward,groundY:F});
    this.rubble(this.mark.z,11,this.mark.x,2.05);
    if(d.settings.breakables&&d.props.root.visible){
     const broken=d.props.impact(this.mark,{radius:1.30,strength:1.44,direction:forward});
     for(const prop of broken)d.solid.setPropBroken(prop.id,prop.colliderRemoved??true);
     if(broken.length)this.event('prop-break',{props:broken.map(p=>p.id)});
    }

   }
  }
  if(this.launch!==undefined&&u<1&&u>.02){
   this.sole.set(b.root.position.x,b.root.position.y+1.05,b.root.position.z);
   d.vfx.trail('flying-opponent',this.sole,{color:0x8fcbff,width:.082,life:.19,intensity:.61});
   if(u>.25&&!this.apex){this.apex=true;this.event('airborne');}
   if(u>.18&&!this.fallPose){this.fallPose=true;this.pending.push({i:1,move:'knockdown'});}
  }
  if(this.launch!==undefined&&u>=1&&this.land===undefined){
   this.land=now;this.phase='Landing';
   this.event('slam');d.audio.play('heavy',{strength:.90,pan:-.38});this.rubble(b.root.position.z,6,b.root.position.x,1.75);
   this.sole.set(b.root.position.x,F,b.root.position.z);
   d.vfx.emit('dust',this.sole,{color:0xa2bbc5,scale:1.0,intensity:1.10,direction:forward});
   d.vfx.emit('shockwave',this.sole,{color:0xc3d9e4,scale:.56,radius:.69,intensity:.56,groundY:F});
  }
  // Once the strike finishes, stay at the planted end position instead of snapping to start.
  if(dt>0){const v=this.d.vfx.stats();this.d.hasActiveGlow=v.rings+v.charges+v.ribbons+v.particles>0;}
 }
 camera(c,aspect){
  const age=this.launch===undefined?-1:this.last-this.launch;
  const pull=ease((age+.025)/.55), contact=this.contact===undefined?0:Math.exp(-Math.max(0,age)*18)*(age>=0?1:0);
  const target=new T.Vector3(-.08,1.01+pull*.07,.32+pull*1.06);
  const az=(78+pull*9)*Math.PI/180,d=3.86+1.46*pull, y=1.58+.47*pull;
  c.position.set(target.x+d*Math.sin(az)+.018*contact*Math.sin(this.last*102),y+.023*contact*Math.sin(this.last*117),target.z+d*Math.cos(az));
  if(this.closeup&&this.start!==undefined&&this.attacker?.socketNode){
   const focus=ease(((this.t??0)-.24)/.37)*(1-ease(((this.t??0)-.83)/.32));
   const palm=this.sole.setFromMatrixPosition(this.attacker.socketNode.matrixWorld);
   c.position.lerp(this.chest.copy(palm).add(new T.Vector3(1.69,.43,.72)),focus);
   target.lerp(palm,focus*.89);
  }
  c.lookAt(target);c.aspect=aspect;c.updateProjectionMatrix();c.updateMatrixWorld();
  if(this.d.settings.enabled&&this.d.settings.distortion){
   const charge=(this.contact===undefined)?ease(((this.t??0)-.70)/.56)*.004:0;
   const hit=age>=0?.025*Math.exp(-age*11):0;this.d.distortion=Math.max(charge,hit);
   if(this.d.distortion>0){const q=this.sole.copy(hit>.001?this.mark:this.p).project(c);this.d.screenCenter.set(q.x*.5+.5,q.y*.5+.5);}
  }
 }
}
