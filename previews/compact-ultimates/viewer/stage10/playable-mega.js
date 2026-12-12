import * as T from 'three';
import {clone as cloneRig} from '../vendor/three-examples/utils/SkeletonUtils.js';
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z), F=-.021, blue=0x77dfff;
const sat=x=>Math.max(0,Math.min(1,x)), W=(x,a,b)=>{const z=sat((x-a)/(b-a));return z*z*(3-2*z);};
const norm=x=>String(x??'').toLowerCase().replace(/[^a-z0-9]/g,'');
function donor(a,side){
 if(!a?.headAsset)return null;
 const root=cloneRig(a.headAsset),clipset=a.clips??[],bones=new Map(),drops=[];
 root.traverse(o=>{if(o.isBone){bones.set(norm(o.name),o);if(o.userData.name)bones.set(norm(o.userData.name),o);}if(o.isMesh&&!o.children.length&&/outline|silhouette/i.test(o.name))drops.push(o);});
 drops.forEach(o=>o.removeFromParent());
 const hand=bones.get('hand'+side),elbow=bones.get('forearm'+side),upper=bones.get('upperarm'+side);
 const mixer=new T.AnimationMixer(root),actions=new Map();
 const get=n=>{const clip=clipset.find(c=>c.name==='S9D '+n);if(!clip)return null;
  if(!actions.has(clip)){const ac=mixer.clipAction(clip).play();ac.paused=true;actions.set(clip,ac);}return actions.get(clip);
 };
 return {root,hand,elbow,upper,mixer,sample(n,t,m='Combat Idle',otherTime=0,w=1){
  const b=get(m),a=get(n)??b;if(!a)return;
  for(const p of actions.values())p.setEffectiveWeight(0);
  if(b&&b!==a){b.setEffectiveWeight(1-w);b.time=T.MathUtils.euclideanModulo(otherTime,b.getClip().duration);}
  a.setEffectiveWeight(b&&b!==a?w:1);a.time= n==='Run'?T.MathUtils.euclideanModulo(t,a.getClip().duration):T.MathUtils.clamp(t,.0001,a.getClip().duration-.0001);
  mixer.update(0);root.updateMatrixWorld(true);
 }};
}
const x=V(),y=V(),z=V(),q=new T.Quaternion(),p=new T.Quaternion(),m=new T.Quaternion();
function reach(r,goal,u){
 if(!r?.hand||!r.elbow||!r.upper||u<.01)return;
 for(let i=0;i<4;i++)for(const j of [r.elbow,r.upper]){
  j.getWorldPosition(x);r.hand.getWorldPosition(y);y.sub(x);z.copy(goal).sub(x);
  if(y.lengthSq()<1e-7||z.lengthSq()<1e-7)continue;
  j.parent.getWorldQuaternion(p);j.getWorldQuaternion(q);m.setFromUnitVectors(y.normalize(),z.normalize());q.premultiply(m).premultiply(p.invert());j.quaternion.slerp(q,u*.62);j.updateMatrixWorld(true);
 }
}
function orbMat(){return new T.ShaderMaterial({toneMapped:false,uniforms:{clock:{value:0},detail:{value:1}},
 vertexShader:`varying vec3 p,n;uniform float clock;void main(){
  p=position;n=normalize(normalMatrix*normal);
  float f=sin(position.x*23.+position.y*13.-clock*11.)*sin(position.z*19.+clock*5.);
  float d=sin(position.z*42.+position.y*39.+clock*13.)*sin(position.x*37.-clock*17.);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position*(1.+.016*f+.008*d),1.);
 }`,
 fragmentShader:`uniform float clock,detail;varying vec3 p,n;
 float hash(vec3 a){a=fract(a*.3183099+.1);a*=17.;return fract(a.x*a.y*a.z*(a.x+a.y+a.z));}
 float flow(vec3 a){vec3 i=floor(a),f=fract(a);f=f*f*(3.-2.*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
   mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);
 }
 void main(){
  vec3 q=normalize(p);float rim=pow(1.-abs(normalize(n).z),2.05);float t=clock;
  float curl=t*3.1+q.y*2.8+1.9*flow(q*2.75+vec3(0.,t*.8,0.));
  float c=cos(curl),s=sin(curl);vec3 a=vec3(c*q.x-s*q.z,q.y,s*q.x+c*q.z);
  vec3 v=a*vec3(4.1,10.7,4.3)+vec3(0.,0.,t*.83);
  float w0=flow(v*.61+vec3(.0,t*.84,1.2));float w1=flow(v*.74+vec3(8.1,1.1,t*.63));
  v+=vec3(w0-.5,w1-.5,w0-w1)*vec3(3.2,3.3,3.1);
  float bulk=flow(v);float fibers=flow(v*2.56+vec3(5.2,-t*1.62,8.4));
  float bright=0.;if(detail>.60)bright=flow(v*5.7+vec3(t*1.9,1.8,4.8));
  float v0=(bulk*.60+fibers*.40);
  float strands=pow(1.-min(1.,abs(v0-.65)*8.6),2.4)*smoothstep(.29,.80,w1);
  float ticks=smoothstep(.59,.81,fibers)*smoothstep(.53,.77,bright)*smoothstep(.38,.65,bulk);
  vec3 col=mix(vec3(.017,.10,.52),vec3(.074,.63,.98),smoothstep(.15,.81,bulk));
  col=mix(col,vec3(.032,.41,.97),rim*.43);
  col=mix(col,vec3(.61,.92,1.),clamp(strands*1.01+ticks*.72+rim*smoothstep(.43,.78,fibers)*.62,0.,1.));
  col=mix(col,vec3(.94,.995,1.),clamp(strands*strands*.82+ticks*.79,0.,1.));
  gl_FragColor=vec4(col,1.);
 }`
});}
export class PlayableMega{
 constructor(d,{actor,onContact,range=2.25,source=actor}={}){
  this.profile=Object.freeze({id:'massive-rasengan-mega-barrage',color:blue,impact:'rasengan-impact',range});
  this.d=d;this.actor=actor;this.onContact=onContact;this.range=range;this.phase='prepare';this.age=0;this.dir=V(0,0,1);this.side=V(1,0,0);this.origin=V();this.p=V();this.point=V();this.group=new T.Group();this.group.name='Playable Mega Barrage';d.scene.add(this.group);
  const tier=d.settings.tier,count=tier==='Distant'?1:2;
  this.geom=new T.SphereGeometry(1,tier==='Distant'?16:28,tier==='Distant'?10:18);this.mat=orbMat();
  this.parts=Array.from({length:count},(_,i)=>{const s=i?1:-1,r=donor(source,i?'l':'r'),orb=new T.Mesh(this.geom,this.mat);orb.visible=false;this.group.add(orb);if(r){r.root.visible=false;this.group.add(r.root);}return {r,s,orb,goal:V(),center:V(),prev:V(),base:V(),prevSet:false};});
  this.mat.uniforms.detail.value=tier==='Ultra'?1.25:tier==='Distant'?.48:.82;
 }
 at(out,x,y,z){return out.copy(this.origin).addScaledVector(this.side,x).addScaledVector(this.dir,z).add(V(0,y,0));}
 groundFrame(){
  if(this.actor?.root){this.origin.copy(this.actor.root.position);this.dir.set(0,0,1).applyQuaternion(this.actor.root.quaternion);this.dir.y=0;this.dir.normalize();}
  else this.origin.copy(this.p).setY(F);
  this.side.set(this.dir.z,0,-this.dir.x);
 }
 prepare(p){this.phase='prepare';this.p.copy(p);this.groundFrame();this.d.audio.play('chakra',{strength:.54,pitch:1.17});}
 charge(p,progress,clock){
  this.phase='charge';this.p.copy(p);this.groundFrame();this.mat.uniforms.clock.value=clock;
  this.parts.forEach((e,i)=>{
   if(progress<.23+i*.11)return;
   if(!e.shown){e.shown=true;this.d.vfx.emit('smoke',this.at(e.base,e.s*.78,.22,.23),{color:0xf2f8fc,radius:.62,scale:.95});}
   const t=W(progress,.23+i*.12,.98);this.draw(e,i,clock,e.s*(.89-.08*t),0,.19+i*.14,.19*t,0,false);
  });
 }
 release(p,dir){
  if(this.phase==='done')return false;
  this.p.copy(p);this.groundFrame();this.dir.copy(dir).setY(0);
  if(this.dir.lengthSq()<1e-7)this.dir.set(0,0,1);this.dir.normalize();this.side.set(this.dir.z,0,-this.dir.x);
  this.age=0;this.phase='travel';this.parts.forEach(e=>{e.prevSet=false;});
  this.d.audio.play('release',{strength:.80,pitch:1.23});return true;
 }
 draw(e,i,clock,px,py,pz,sz,drive,flight,follow=0){
  if(e.r){
   const a=e.r.root;a.visible=true;this.at(a.position,px,py,pz);a.rotation.set(.17*drive*(1-follow)-.11*Math.sin(follow*Math.PI),Math.atan2(this.dir.x,this.dir.z)-e.s*.44*drive+e.s*.61*follow,-.08*e.s*drive+.15*e.s*Math.sin(follow*Math.PI));a.updateMatrixWorld(true);
   if(follow>0)e.r.sample(i?'Aerial Attack':'Punch Right',.73+.35*follow,'Recovery',clock*.28,1-W(follow,.12,.86));
   else if(flight&&drive>.61){e.r.sample(i?'Aerial Attack':'Punch Right',.31+Math.min(.5,(drive-.61)*1.08),'Run',clock*1.6,W(drive,.61,.88));}
   else if(flight&&drive>.10)e.r.sample('Run',clock*1.73+i*.24,'Combat Idle',clock*.42,W(drive,.10,.28));
   else e.r.sample('Combat Idle',clock*.52+i*.23);
  }
  this.at(e.goal,px-e.s*(.24+.20*drive),py+1.10+.16*drive,pz+.42+.19*drive);
  reach(e.r,e.goal,.87*(1-W(follow,0,.54)));
  if(e.r?.hand){e.r.hand.getWorldPosition(e.center);x.copy(this.dir);x.y=.16;x.normalize();e.center.addScaledVector(x,sz*.76);}
  else e.center.copy(e.goal);
  e.orb.visible=this.d.settings.enabled!==false&&sz>.012;e.orb.position.copy(e.center);e.orb.scale.setScalar(sz);e.orb.rotation.set(.25+i*.7,clock*(i?-4.8:6.2),.17);
 }
 resolve(e,h){
  if(this.resolved)return;this.resolved=true;this.result=h.outcome;const p=h.point;
  this.point.set(p?.x??p?.[0]??e.center.x,p?.y??p?.[1]??e.center.y,p?.z??p?.[2]??e.center.z);this.p.copy(this.point);
  this.phase='impact';this.impactAt=this.age;this.onContact?.(this.point,h,this);
  if(h.outcome==='hit'||h.outcome==='prop'||h.outcome==='wall'){
   this.d.vfx.emit('chakra',this.point,{color:blue,scale:.93,intensity:.9,ground:false,direction:this.dir});
   this.d.vfx.emit('wind',this.point,{color:0xc6f5ff,scale:1.08,intensity:.81,ground:false,direction:this.dir});
  }
 }
 step(dt,{trace,onMiss}={}){
  if(!['travel','impact','dissipate'].includes(this.phase)||!Number.isFinite(dt)||dt<=0)return;
  const from=this.age;this.age+=dt;const t=this.age;this.mat.uniforms.clock.value=t+.8;
  this.parts.forEach((e,i)=>{
   const start=.10+i*.37,active=.76+i*.42,drive=W(t,start,active),exit=W(t,active+.14,active+.80);
   const impactAge=this.impactAt===undefined?0:t-this.impactAt,stopped=this.resolved&&this.result!=='hit';
   const converge=stopped?Math.min(drive,.68):drive;
   const dY=i?.44*Math.sin(Math.PI*drive):.13*Math.sin(Math.PI*drive);
   const scale=(.19+(.24+.13*i)*W(t,start,active-.11))*(1-W(t,active+.12,active+.36))*(stopped?1-W(impactAge,.04,.32):1);
   if(t>active+.93){
    if(!e.closed){e.closed=true;this.d.vfx.emit('smoke',e.center,{color:0xc9e5fc,scale:.72,radius:.49});}
    e.orb.visible=false;if(e.r)e.r.root.visible=false;return;
   }
   const follow=W(t,active+.147,active+.68);
   this.draw(e,i,t+.8,e.s*(.83-.76*W(converge,0,.58)+.86*exit),dY+Math.sin(Math.PI*follow)*(i?.17:.07),.19+(this.range-.57)*Math.pow(converge,1.55)-.22*i+.22*exit,scale,drive,true,follow);
   if(t>start&&t<active+.18&&e.orb.visible)this.d.vfx.trail('mega-play-'+this.group.id+'-'+i,e.center,{style:'special',color:blue,width:.133+i*.029,life:.15,intensity:.93});
   if(!this.resolved&&t>=start+.025&&from<=active+.12&&scale>.08&&e.prevSet){
    const h=trace?.(e.prev,e.center,scale*.71,this);
    if(h?.outcome&&h.outcome!=='miss')this.resolve(e,h);
   }
   e.prev.copy(e.center);e.prevSet=true;
  });
  if(!this.resolved&&t>1.55){this.resolved=true;this.result='miss';this.phase='dissipate';onMiss?.(this);}
  if(this.result==='hit'&&!this.aftershock&&t-this.impactAt>.32){
   this.aftershock=true;const p=this.point.clone().setY(F);
   this.d.vfx.emit('dust',p,{color:0xa5bddf,scale:1.04,groundY:F,direction:this.dir});
   this.d.vfx.emit('shockwave',p,{color:0xb9f1ff,scale:1.18,radius:1.49,groundY:F});
  }
  if(t>2.56){this.phase='done';this.dispose();}
 }
 dispose(){if(this.disposed)return;this.disposed=true;for(const e of this.parts)e.r?.mixer.stopAllAction();this.group.removeFromParent();this.mat.dispose();this.geom.dispose();this.phase='done';}
}
