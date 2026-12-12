import * as T from 'three';
import {KuramaAvatar} from './kurama-avatar.js';
import {ElementCast} from './elements.js';

export const BOMB_COLOR=0xffaf4c;
export const BOMB='tailed-beast-bomb';
const UP=new T.Vector3(0,1,0);
const clamp=T.MathUtils.clamp, smooth=(x)=>{x=clamp(x,0,1);return x*x*(3-2*x);};
const floor=-.021;
const v=(x,y,z)=>new T.Vector3(x,y,z);

// A spiralling, opaque chakra core; never uses the shared Rasengan pool.
class BombHead {
 constructor(scene,cinematic){
  this.cinematic=cinematic;
  this.light=new T.PointLight(0x9e61ff,0,4.3,2);scene.add(this.light);
  this.group=new T.Group();scene.add(this.group);this.group.visible=false;
  const uniforms={clock:{value:0},fade:{value:1},edgeDrift:{value:.04}};
  const core=new T.ShaderMaterial({uniforms,toneMapped:false,
   vertexShader:`varying vec3 p,n;uniform float clock,edgeDrift;void main(){p=position;n=normalize(normalMatrix*normal);vec3 q=normalize(position);float wave=sin(q.x*17.+q.z*11.-clock*12.)*sin(q.y*19.+clock*8.)+.58*sin(q.x*31.+q.y*14.+q.z*17.+clock*9.);gl_Position=projectionMatrix*modelViewMatrix*vec4(position+q*edgeDrift*wave,1.);}`,
   fragmentShader:`uniform float clock,fade;varying vec3 p,n;void main(){
    vec3 q=normalize(p);
    float az=atan(q.z,q.x),el=asin(clamp(q.y,-1.,1.));
    float shear=6.*el+2.*sin(az*4.+clock*9.)+.72*sin(az*9.-el*5.);
    float hot=sin(az*4.+shear-clock*13.)*.64+.36*sin(az*9.-el*8.+clock*16.);
    float edge=pow(1.-abs(n.z),2.);
    vec3 tint=mix(vec3(.016,.004,.040),vec3(.21,.030,.32),smoothstep(-.26,.64,hot));
    tint=mix(tint,mix(vec3(.64,.055,.20),vec3(.26,.34,.96),smoothstep(-.1,.6,sin(el*11.+az*2.))), smoothstep(.68,.88,hot)*.74 + .13*edge);
    tint=mix(tint,vec3(.90,.56,1.),smoothstep(.90,.995,hot)*.68+edge*.43);
    gl_FragColor=vec4(tint*fade,1.);
   }`});
  this.core=new T.Mesh(new T.SphereGeometry(1,36,24),core);this.group.add(this.core);
  this.arcs=[.74,1.02,1.25].map((rad,i)=>{
   const mat=new T.MeshBasicMaterial({color:[0xa37fff,0xff427d,0x57aaff][i],blending:T.AdditiveBlending,transparent:true,depthWrite:false,toneMapped:false});
   const mesh=new T.Mesh(new T.TorusGeometry(rad,.025-i*.005,5,50,4.20-i*.35),mat);
   this.group.add(mesh);return mesh;
  });
  this.shock=new T.Mesh(new T.SphereGeometry(1,24,16),new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,toneMapped:false,uniforms:{alpha:{value:0}},
   vertexShader:`varying vec3 n;void main(){n=normalize(normalMatrix*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
   fragmentShader:`uniform float alpha;varying vec3 n;void main(){float rim=pow(1.-abs(normalize(n).z),3.);gl_FragColor=vec4(1.,.46,.077,alpha*(.85*rim+.13));}`}));
  this.group.add(this.shock);
 }
 step(phase,p,dir,t,a,tier){
  const held=phase==='hold', exploding=phase==='impact', dying=phase==='dissipate';
  this.group.visible=a>.012 && !(exploding&&t>.40);
  this.light.visible=this.group.visible&&tier!=='Distant';
  if(!this.group.visible)return;
  this.light.position.copy(p);this.light.intensity=(tier==='Ultra'?3.55:1.35)*a*a;
  this.group.position.copy(p);
  const isCharge=phase==='prepare'||phase==='charge';
  const rad=this.cinematic?.43:.285;
  const scale=isCharge?T.MathUtils.lerp(.022,rad,smooth(a)):exploding?rad+t*(this.cinematic?3.8:1.34):held?rad*(.87-.33*smooth(t/.15)):dying?rad*a:rad;
  this.group.scale.setScalar(scale);
  this.core.visible=!exploding && (!dying||a>.24);
  this.core.rotation.set(.15,t*(held?14:4),.15);
  this.core.material.uniforms.clock.value=t;
  this.core.material.uniforms.fade.value=dying?a:1;
  this.core.material.uniforms.edgeDrift.value=tier==='Ultra'?.051:.026;
  this.shock.visible=exploding;
  this.shock.material.uniforms.alpha.value=Math.pow(Math.max(0,1-t/.40),2.3)*.62;
  this.arcs.forEach((m,i)=>{m.visible=i<(tier==='Ultra'?3:tier==='Distant'?1:2);m.rotation.set(.53+i*.76+.19*Math.sin(t*4),.38+i*.41,t*(i%2?-8:12)+i*2.2);m.material.opacity=(exploding?.60:1)*a*(1-i*.19);});
 }
 dispose(){this.light.removeFromParent();this.group.removeFromParent();for(const m of this.group.children){m.geometry.dispose();m.material.dispose();}}
}

export function bombOrigin(actor,direction,out){
 const s=.39/Math.max(.001,Math.hypot(direction.x,direction.z));
 return out.set(actor.root.position.x+direction.x*s,actor.root.position.y+1.58,actor.root.position.z+direction.z*s);
}
export function bombImpact(d,p,dir,{showcase=false,readable=false}={}){
 if(readable){
  // Reserve the largest effect for the ground aftermath. At contact, keep
  // both reacting bodies legible: one hard spark and a floor-level wake.
  d.result('heavy',p,{level:'heavy',direction:dir,color:BOMB_COLOR});
  return; // the live director stages the ground wake after the recoil
 }
 if(showcase){
   // Put the strongest shockwave on the floor. Avoid filling the defender's
   // silhouette with the all-purpose translucent ultimate volume.
   d.result('heavy',p,{level:'ultimate',direction:dir,color:0xffce86});
   d.audio.play('ultimate',{strength:1.28,pan:-.22});
 }else d.result('ultimate',p,{level:'ultimate',direction:dir,color:BOMB_COLOR});
 d.vfx.emit('fire',p,{color:0xff9041,scale:showcase?.55:.93,intensity:showcase?.53:.79,direction:dir,ground:false});
 const ground=new T.Vector3(p.x,floor,p.z);
 d.vfx.emit('shockwave',ground,{color:0xffde90,scale:1.55,radius:1.65,intensity:.72,direction:dir});
 if(showcase){
   d.vfx.emit('earth',ground,{color:0xd8945c,scale:.94,direction:dir});
   d.vfx.emit('dust',ground,{color:0x917276,scale:1.08,intensity:.79,direction:dir});
   d.vfx.emit('wind',p,{color:0xffcb85,scale:.84,intensity:.68,ground:false,direction:dir});
 }
}

export class BeastBombCast extends ElementCast{
 constructor(d,opts={}){
  super(d,{...opts,element:'light-energy'});
  this.shape?.dispose();this.shape=new BombHead(d.scene,opts.cinematic);
  this.profile={id:BOMB,color:BOMB_COLOR,prepare:'spark',release:'fire',impact:'ultimate',speed:opts.cinematic?5.7:12.4,radius:.17,ttl:.86,motion:'vortex',releaseSfx:'beast-roar',impactSfx:'beast-pin'};
  this.cinematic=!!opts.cinematic;this.art={tempo:.75,orbitRadius:.40,wake:.21,releaseSpread:1.12,decay:.65,impactSpan:.55,prepareWeight:.55};
  this.spirit=new KuramaAvatar(d.scene,{cinematic:opts.cinematic});this.actor=opts.actor;this.avatarClock=0;this.facing=new T.Vector3(0,0,1);
 }
 show(phase,age,intensity){
  if(phase==='impact'&&this.cinematic){
   const dwell=.15;
   if(age<dwell)return super.show('hold',age,.81);
   return super.show('impact',age-dwell,intensity);
  }
  return super.show(phase,age,intensity);
 }
 frame(actor,dir,a,t,released=false,pose={}){
  this.actor=actor;this.facing.copy(dir);this.facing.y=0;this.facing.normalize();this.avatarClock=t;
  this.spirit?.step(actor,this.facing,a,t,released,this.d.settings.motionReview?'Distant':this.d.settings.tier,this.d.settings.enabled||this.d.settings.motionReview,pose);
 }
 charge(p,progress,clock){
  super.charge(p,progress,clock);
  if(!this.d.settings.enabled||progress<.22||this.d.settings.tier==='Distant')return;
  const n=Math.floor(clock*13);if(n===this.compressionBeat)return;this.compressionBeat=n;
  this.d.vfx.emit('chakra',p,{color:n%2?0xee3866:0x639dff,scale:.26+progress*.45,
    intensity:.48+progress*.35,direction:this.facing,ground:false,radius:.35+progress*.31});
 }
 release(p,dir){
  const fired=super.release(p,dir);
  if(fired){const v=this.d.vfx;
   v.emit('wind',p,{color:0xffe0a4,scale:.85,intensity:.72,direction:dir});
   v.emit('shockwave',p,{color:BOMB_COLOR,scale:.68,radius:.45,ground:false,direction:dir});
  }
  return fired;
 }
 dispose(){super.dispose();this.spirit?.dispose();this.spirit=null;}
}
