import * as T from 'three';
import {clone as skeletonClone} from '../vendor/three-examples/utils/SkeletonUtils.js';
import {BarrageTake} from './ultimate-barrage.js';

// An original cinematic-only Sage Art take. Bone-bound spheres use the
// lab's real swept diagnostic volumes, never live health or game damage.
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const floor=-.021, tau=Math.PI*2, sat=x=>Math.max(0,Math.min(1,x));
const lerp=T.MathUtils.lerp;
const handArt=await fetch(new URL('../../Hand-Pose-Library.json',import.meta.url)).then(r=>r.ok?r.json():null).catch(()=>null);
const fingerTargets=Object.fromEntries(['cup','open'].map(p=>[p,Object.entries(handArt?.poses?.[p]??{}).filter(([n])=>/^(thumb|index|middle|ring|pinky)\./.test(n)).map(([n,q])=>[n,new T.Quaternion().fromArray(q)])]));
const W=(t,a,b)=>{const q=sat((t-a)/(b-a));return q*q*(3-2*q);};
// Compress the held setup / recovery most, not the actual lunge. Monotone
// Hermite preserves continuous velocity at the authored pacing changes.
const pace=[[0,0],[.63,1.35],[1.39,2.90],[2.04,3.70],[2.55,4.38],[3.40,5.40],[4.05,6.31],[4.58,7.43]];
const velocities=pace.slice(1).map(([x,y],i)=>(y-pace[i][1])/(x-pace[i][0]));
const slopes=pace.map((_,i)=>i===0?velocities[0]:i===pace.length-1?velocities.at(-1):2/(1/velocities[i-1]+1/velocities[i]));
function sequenceClock(t){
 let i=pace.findIndex(([x])=>t<x)-1;if(i<0)return t<=0?0:7.43+(t-4.58);
 const [x,y]=pace[i],[nx,ny]=pace[i+1],span=nx-x,u=(t-x)/span,u2=u*u,u3=u2*u;
 return y*(2*u3-3*u2+1)+slopes[i]*span*(u3-2*u2+u)+ny*(-2*u3+3*u2)+slopes[i+1]*span*(u3-u2);
}
function plantFoot(rig,o,t){
 const at=o.at- .18;
 if(t<at||t>o.at+.095)return;
 const foot=side=>rig.bones.get('foot'+side);
 const state=(o.stepAnchor??={});
 if(!state.pos){
  const left=foot('l'),right=foot('r');if(!left||!right)return;
  const l=left.getWorldPosition(V()),r=right.getWorldPosition(V());
  state.side=l.y<=r.y?'l':'r';state.pos=(state.side==='l'?l:r);
  state.pos.y=Math.max(.055,Math.min(.135,state.pos.y));
 }
 const ankle=foot(state.side),knee=rig.bones.get('shin'+state.side),hip=rig.bones.get('thigh'+state.side);
 if(!ankle||!knee||!hip)return;
 const weight=W(t,at,at+.045)*(1-W(t,o.at+.01,o.at+.095));
 for(let turn=0;turn<5;turn++)for(const b of [knee,hip]){
  const origin=b.getWorldPosition(V()),a=ankle.getWorldPosition(V()).sub(origin),z=state.pos.clone().sub(origin);
  if(a.lengthSq()<1e-7||z.lengthSq()<1e-7)continue;
  const world=b.getWorldQuaternion(new T.Quaternion());
  const rot=new T.Quaternion().setFromUnitVectors(a.normalize(),z.normalize());
  const local=b.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(world.premultiply(rot));
  b.quaternion.slerp(local,.59*weight);b.updateMatrixWorld(true);
 }
}
const clean=n=>String(n??'').toLowerCase().replace(/[^a-z0-9]/g,'');
function getBones(root){
 const bones=new Map();root.traverse(o=>{if(o.isBone){bones.set(clean(o.name),o);if(o.userData.name)bones.set(clean(o.userData.name),o);}});
 return bones;
}
function newClone(actor){
 const model=skeletonClone(actor.headAsset),root=new T.Group();root.add(model);const hide=[];
 model.traverse(o=>{if(o.isMesh&&/outline|silhouette/i.test(o.name)&&!o.children.length)hide.push(o);});hide.forEach(o=>o.removeFromParent());
 const mx=new T.AnimationMixer(model), actions=new Map();
 const action=name=>{
  if(!actions.has(name)){
   const found=actor.clips.find(c=>c.name==='S9D '+name)??actor.clips.find(c=>c.name==='S9D Combat Idle');
   if(!found)return null;
   const act=mx.clipAction(found).play();act.paused=true;actions.set(name,act);
  }
  return actions.get(name);
 };
 const clock=(a,t,loop)=>{const d=a.getClip().duration;return loop?T.MathUtils.euclideanModulo(t,d):T.MathUtils.clamp(t,.001,d-.001);};
 return {root,bones:getBones(model),mx,sample(name,t,base='',baseT=0,weight=1){
  const main=action(name),under=base?action(base):null;
  for(const a of actions.values())a.setEffectiveWeight(0);
  if(!main)return;
  if(under&&under!==main){under.setEffectiveWeight(1-weight);under.time=clock(under,baseT,true);}
  main.setEffectiveWeight(under&&under!==main?weight:1);
  main.time=clock(main,t,name==='Run'||name==='Combat Idle');
  mx.update(0);root.updateMatrixWorld(true);
 }};
}
function aimPalm(rig,side,goal,amount){
 if(amount<=0)return;
 const arm=rig.bones.get('upperarm'+side),elbow=rig.bones.get('forearm'+side),hand=rig.bones.get('hand'+side);
 if(!arm||!elbow||!hand)return;
 const x=V(), y=V(), z=V(), p=new T.Quaternion(), q=new T.Quaternion(), base=new T.Quaternion();
 for(let i=0;i<5;i++)for(const j of [elbow,arm]){
  j.getWorldPosition(x);hand.getWorldPosition(y);y.sub(x).normalize();z.copy(goal).sub(x).normalize();
  j.parent.getWorldQuaternion(p);j.getWorldQuaternion(q);base.setFromUnitVectors(y,z);q.premultiply(base).premultiply(p.invert());
  j.quaternion.slerp(q,amount*.61);j.updateMatrixWorld(true);
 }
}
function fingerPose(rig,side,drive,weight){
 const cup=fingerTargets.cup,open=fingerTargets.open;
 if(!cup?.length||!open?.length||weight<.01)return;
 const q=new T.Quaternion(),suffix='.'+side.toUpperCase();
 const out=new Map(open);
 for(const [n,p] of cup)if(n.endsWith(suffix)){
  const b=rig.bones.get(clean(n));if(!b)continue;
  q.copy(p).slerp(out.get(n)??p,drive);
  b.quaternion.slerp(q,weight);
 }
 rig.root.updateMatrixWorld(true);
}
class EnergySet{
 constructor(scene){
  this.group=new T.Group();scene.add(this.group);
  this.coreGeometry=new T.SphereGeometry(1,36,24);this.haloGeometry=new T.SphereGeometry(1.13,24,16);
  this.coreMaterial=new T.ShaderMaterial({toneMapped:false,uniforms:{clock:{value:0},detail:{value:1}},
   vertexShader:`varying vec3 p,n;void main(){p=position;n=normalize(normalMatrix*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
   fragmentShader:`varying vec3 p,n;uniform float clock,detail;void main(){
    vec3 q=normalize(p);float a=atan(q.z,q.x),h=asin(clamp(q.y,-1.,1.));
    // A dense inner vortex with uneven short filaments, not a grid wrapped
    // around a translucent ball. Counter-rotation only disturbs the rim.
    float drift=1.14*sin(a*5.-h*8.+clock*5.)+.64*sin(a*9.+h*11.-clock*8.);
    float twist=a*4.+h*12.+drift-clock*17.;
    float body=.5+.5*sin(twist+1.9*sin(h*3.+a*2.));
    float veil=.5+.5*sin(a*9.-h*21.+clock*15.+1.63*sin(a*5.+h*4.));
    float wisps=pow(max(0.,sin(twist*1.8)),9.)*smoothstep(.24,.73,veil);
    wisps+=detail*.38*pow(veil,10.)*smoothstep(.36,.96,body);
    float ray=max(0.,abs(normalize(n).z)),core=pow(ray,1.9);
    vec3 depth=mix(vec3(.026,.32,.76),vec3(.12,.72,.97),.2+.65*body);
    vec3 col=mix(depth,vec3(.72,.96,1.),.25+.63*core);
    float edge=(1.-smoothstep(.11,.36,ray))*(.48+.32*veil);
    col=mix(col,vec3(.95,.995,1.),clamp(wisps*.63+pow(ray,4.)*.47+edge*.42,0.,1.));
    gl_FragColor=vec4(col,1.);}`});
  this.haloMaterial=new T.ShaderMaterial({toneMapped:false,depthWrite:false,transparent:true,blending:T.AdditiveBlending,side:T.BackSide,uniforms:{clock:{value:0}},
   vertexShader:`varying vec3 p,n;void main(){p=position;n=normalize(normalMatrix*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
   fragmentShader:`varying vec3 p,n;uniform float clock;void main(){float r=pow(1.-abs(n.z),2.1);float f=.46+.54*sin(clock*8.+p.y*14.+p.x*6.);gl_FragColor=vec4(.12,.72,1.,r*(.16+.23*f));}`});
  this.nodes=Array.from({length:3},()=>{
   const root=new T.Group(),core=new T.Mesh(this.coreGeometry,this.coreMaterial),halo=new T.Mesh(this.haloGeometry,this.haloMaterial);halo.renderOrder=8;root.add(core,halo);root.visible=false;this.group.add(root);return {root,halo};
  });
  this.light=new T.PointLight(0x4abaff,0,5.8,2);scene.add(this.light);
 }
 draw(orbs,t,tier,fx){
  this.coreMaterial.uniforms.clock.value=t;this.haloMaterial.uniforms.clock.value=t;
  this.coreMaterial.uniforms.detail.value=tier==='Ultra'?1.25:tier==='Distant'?.38:.75;
  let hottest=null;
  this.nodes.forEach(({root,halo},i)=>{
   const o=orbs[i];root.visible=fx&&o.shown&&o.size>.009;if(!root.visible)return;
   root.position.copy(o.center);const press=o.pin??0;
   root.scale.set(o.size*(1+press*.09),o.size*(1+press*.07),o.size*(1-press*.20));
   root.rotation.set(.35+i*.44,t*(2.1+i*.71)+i*2.3,t*.6+i*.8);
   halo.visible=tier!=='Distant';if(!hottest||hottest.size<o.size)hottest=o;
  });
  this.light.visible=fx&&tier!=='Distant'&&!!hottest;
  if(hottest){this.light.position.copy(hottest.center);this.light.intensity=(tier==='Ultra'?7.8:4.6)*hottest.size;}
 }
 dispose(){this.group.removeFromParent();this.light.removeFromParent();for(const o of [this.coreGeometry,this.haloGeometry,this.coreMaterial,this.haloMaterial])o.dispose();}
}
const oldShots=[
 [0,.78,'Resolve',[1.44,1.54,1.44],[0,1.26,-.30],36],
 [.78,2.22,'Twin formation',[3.75,2.71,1.80],[0,1.22,.3],55],
 [2.22,2.70,'Build-up',[-3.52,1.99,1.36],[0,1.30,.76],46],
 [2.70,3.41,'Palm chamber',[-1.35,1.62,.80],[-.25,1.29,-.54],40],
 [3.42,4.61,'Crossing run',[3.85,2.77,1.63],[0,1.17,2.06],48],
 [4.61,5.60,'Overhead dive',[3.57,2.62,3.42],[0,1.48,2.04],49],
 [5.60,6.87,'Crater',[3.76,4.94,2.23],[0,1.02,2.63],54],
 [6.87,7.70,'Recovery',[4.05,3.15,-.87],[0,1.15,1.70],48]
];
const routes=[
 [0,[1.54,1.61,1.48],[-.07,1.22,-.43],37],
 [.93,[3.69,2.68,1.56],[-.03,1.15,.48],48],
 [2.18,[3.28,2.55,.30],[-.22,1.20,-.13],41],
 [2.90,[3.12,2.37,.12],[-.18,1.21,-.42],41],
 [3.45,[3.85,2.89,.37],[0,1.17,1.82],45],
 [4.41,[4.32,3.08,.76],[0,1.17,2.12],47],
 [5.17,[4.24,3.15,1.06],[0,1.40,2.23],48],
 [5.86,[4.76,3.52,2.14],[.02,1.08,2.73],50],
 [6.63,[4.73,3.08,1.39],[.06,.96,2.66],49],
 [7.43,[3.62,2.18,.76],[.04,1.02,2.03],46]
];
function bridge(t,field,out){
 let i=Math.max(0,routes.findLastIndex(k=>t>=k[0]));
 if(i>=routes.length-1)return out.set(...routes.at(-1)[field]);
 const p=routes[Math.max(0,i-1)],a=routes[i],b=routes[i+1],n=routes[Math.min(routes.length-1,i+2)];
 const span=b[0]-a[0],u=sat((t-a[0])/span),u2=u*u,u3=u2*u;
 return out.set(...a[field].map((y,k)=>{
  const d1=(b[field][k]-p[field][k])/Math.max(.01,b[0]-p[0]),d2=(n[field][k]-a[field][k])/Math.max(.01,n[0]-a[0]);
  return y*(2*u3-3*u2+1)+d1*span*(u3-2*u2+u)+b[field][k]*(-2*u3+3*u2)+d2*span*(u3-u2);
 }));
}
const lanes=[
 {side:'r',spawn:.91,charge:1.37,run:2.92,at:3.72,x:-1.88,z:.16,clip:'Punch Right',sample:.48,r:.43},
 {side:'l',spawn:1.16,charge:1.57,run:3.40,at:4.29,x:1.84,z:.43,clip:'Punch Left',sample:.46,r:.43},
 {side:'r',spawn:0,charge:2.65,run:4.37,at:5.38,x:0,z:-.38,clip:'Aerial Attack',sample:.52,r:.60}
];
export class MegaTake extends BarrageTake{
 constructor(d,opts={}){
  super(d,{...opts,targetZ:opts.targetZ??2.56});
  this.compact=opts.compact!==false;this.clock=0;
  this.element='massive-rasengan-mega-barrage';this.take='mega';this.phase='Sage resolve';this.audioPan=0;
  this.energy=new EnergySet(d.scene);this.handSource=null;
  this.orbs=lanes.map(l=>({...l,center:V(),previous:V(),goal:V(),shown:false,size:0,touched:false,contacted:false}));
 }
 emit(name,extra={}){
  this.events.push({name,t:+(this.clock??0).toFixed(4),sourceT:+(this.last??0).toFixed(4),...extra});
 }
 dispose(){this.energy.dispose();super.dispose();}
 before(ctl,actors){
  super.before(ctl,actors);
  if(actors.length!==2)return;const c=ctl(actors[0]);
  const n=this.last;
  for(const [at,name] of [[.73,'block'],[2.56,'charge'],[4.36,'jump'],[5.11,'heavy'],[6.56,'block']]){
   this.once('body-'+name+'-'+at,at,()=>{const a=c.clipFor(name);if(a)c.start(a,'Sage Art Mega Barrage staged motion');});
  }
 }
 buildMega(a){
  this.handSource={bones:getBones(a.headAsset),root:a.root};
  for(let i=0;i<2;i++){const c=newClone(a);c.root.visible=false;this.g.add(c.root);this.cast.push({...c,mixer:c.mx});}
 }
 impact(o,h,i){
  const type=h?.outcome??'miss',p=h?.point?V(h.point.x,h.point.y,h.point.z):o.center.clone(),inward=V(0,.08,1);
  const body=h?.id==='mega-opponent'&&type==='hit', guard=['block','parry'].includes(type);
  this.emit('contact',{seq:i,source:i===2?'Naruto':'clone '+(i+1),outcome:type,shape:h?.id??null,point:p.toArray(),verified:body||guard});
  if(!body){
   if(guard){this.d.result(type,p,{level:'special',direction:inward,color:0x6ae5ff});this.pending.push(type);}
   if(i===2)this.emit(guard?'blocked':'miss',{reason:guard?'guarded by diagnostic target':'no body contact'});
   return;
  }
  this.lastTouch=this.last;this.reactSide=i===0?1:-1;this.lastHit=i;
  if(i===2){
   this.finishAt=this.last;this.point=p;this.emit('impact',{outcome:'hit',shape:h.id,point:p.toArray()});this.pending.push('knockback');
   this.d.result('special',p,{level:'special',contact:false,direction:inward,color:0x72d9ff});
   this.d.audio.play('release',{strength:.87,pitch:.96,pan:0});
  }else{
   this.d.result('hit',p,{level:'normal',style:'heavy',contact:false,direction:V(this.reactSide,.15,0),color:0x74deff});
   this.d.vfx.emit('wind',p,{color:0x70d9ff,scale:.85,ground:false,direction:V(this.reactSide,.05,0)});
   this.pending.push('hit');
  }
 }
 pose(dt,actors){
  if(actors.length!==2)return;
  const [a,b]=actors,d=this.d,real=this.clock=d.time,t=this.last=this.compact?sequenceClock(real):real,fx=d.settings.enabled;
  a.sageBlend=d.settings.motionReview?0:Math.min(1,t/.61)*(1-Math.max(0,Math.min(1,(t-6.2)/.8)));
  if(!this.handSource)this.buildMega(a);
  const takeoff=W(t,4.37,4.80),dive=W(t,4.81,5.39),rush=.34*takeoff+.66*dive;
  const jumparc=Math.sin(Math.PI*W(t,4.20,5.61))*1.03,recovery=W(t,5.94,7.25);
  const gather=W(t,2.58,3.16)*(1-W(t,4.10,4.45)),load=W(t,4.09,4.36)*(1-W(t,4.36,4.65));
  a.root.position.set(-.10-.08*rush+jumpArcLean(jumparc),jumparc-.064*gather-.19*load,-.74+2.70*rush-.44*recovery);
  a.root.rotation.set(.23*rush*(1-recovery)-.13*jumparc+.16*load,.12+.22*jumparc-.12*gather,-.067*rush+.06*load);a.root.updateMatrixWorld(true);
  const face={Determined:.80*W(t,.22,.55)*(1-recovery),Shout:.82*W(t,4.87,5.22)*(1-W(t,5.32,5.71))};
  for(const m of a.morph??[])for(const [name,value] of Object.entries(face)){
   const ix=m.morphTargetDictionary?.[name];if(ix!==undefined)m.morphTargetInfluences[ix]=Math.max(m.morphTargetInfluences[ix],value);
  }
  this.sign(a,t);
  const stagger=t>=this.lastTouch?Math.exp(-(t-this.lastTouch)*8.3):0;
  const elapsed=this.finishAt===undefined?-1:t-this.finishAt;
  const compression=W(elapsed,0,.062)*(1-W(elapsed,.067,.24));
  const air=Math.max(0,elapsed-.131),af=elapsed<.131?0:W(air,0,.88),kick=elapsed<.131?0:Math.sin(Math.PI*sat(air/.89))*.76;
  const miss=this.opts.outcome==='miss', blocked=this.opts.outcome==='block';
  const bx=this.target.x+(miss?2.35*W(t,2.75,3.12):0)+(this.reactSide??0)*.12*stagger+.30*af;
  b.root.position.set(bx,kick-.102*compression,this.target.z+.97*af+.11*stagger+.046*compression);
  b.root.rotation.set(-.25*stagger+.45*kick-.18*compression,Math.PI-.31*stagger*(this.reactSide??1)+1.24*af,.18*kick);
  b.root.updateMatrixWorld(true);this.height=kick;this.defenderZ=b.root.position.z;
  d.solid.setTarget({enabled:true,id:'mega-opponent',x:bx,y:floor+kick,z:b.root.position.z,humanoid:true,radius:.26,height:1.72});
  for(const [p,beg,end] of [['Sage resolve',0,.83],['Twin manifestation',.83,1.53],['Massive Rasengan formation',1.53,2.95],['Crossing charge',2.95,4.49],['Overhead finisher',4.49,5.51],['Aftershock',5.51,6.53],['Recovery',6.53,7.42],['Complete',7.42,Infinity]])if(t>=beg&&t<end){this.enter(p);break;}
  this.once('hand-sign-lock',.39,()=>d.audio.play('chakra',{strength:.56,pitch:1.19}));
  d.audio.charge(fx&&t>1.37&&t<5.35,.38+.53*W(t,1.4,4.43),{pan:0});
  const targetV=V(this.target.x,this.target.y,this.target.z);
  this.orbs.forEach((o,i)=>{
   const hero=i===2, root=hero?a.root:this.cast[i].root, rig=hero?this.handSource:this.cast[i];
   if(!hero){
    this.once('spawn'+i,o.spawn,()=>{
     this.emit('clone-spawn',{clone:i,background:0});d.vfx.emit('smoke',V(o.x,.3,o.z),{color:0xd8e9f7,scale:1.12});d.audio.play('release',{strength:.51,pan:o.x*.28});
    });
    this.once('fade'+i,o.at+.54,()=>{
     this.emit('clone-despawn',{clone:i});d.vfx.emit('smoke',root.position.clone().add(V(0,.40,0)),{color:0xc3e5fc,scale:1.14});
    });
    root.visible=t>o.spawn+.06&&t<o.at+.55;if(!root.visible){o.shown=false;return;}
    const approach=W(t,o.run,o.at-.16),plant=W(t,o.at-.17,o.at-.042), lunge=W(t,o.at-.075,o.at+.05);
    const close=.86*approach+.14*lunge,away=W(t,o.at+.08,o.at+.51),swingX=Math.sign(o.x)*.53;
    const step=Math.sin(Math.PI*approach);
    root.position.set(lerp(o.x,Math.sign(o.x)*.72,close)+swingX*away,.014+.085*step-.083*plant*(1-lunge),lerp(o.z,this.target.z-.30+i*.12,close)-.22*away);
    root.rotation.set(.12*approach+.18*plant+.08*lunge*(1-away),Math.atan2(targetV.x-root.position.x,targetV.z-root.position.z),-.12*Math.sign(o.x)*close);
    const attack=W(t,o.at-.25,o.at+.15),gait=(t-o.run)*1.16+i*.17;
    const gaitWeight=W(t,o.run,o.run+.15);
    if(t<o.run)rig.sample('Combat Idle',(t+o.spawn)*.58);
    else if(t<o.at-.22)rig.sample('Run',gait,'Combat Idle',(t+o.spawn)*.58,gaitWeight);
    else rig.sample(o.clip,o.sample-.19+.42*attack,'Run',gait,W(t,o.at-.225,o.at-.057));
    if(this.compact)plantFoot(rig,o,t);
   }
   const charged=W(t,o.charge+.04,o.charge+.66),close=W(t,o.run,o.at-.07);
   const drive=W(t,o.at-.24,o.at-.027),release=W(t,o.at+.032,o.at+.23);
   if(t<o.charge-.09||t>o.at+.25){o.shown=false;return;}
   const reservedYaw=hero?0:Math.sign(o.x), rx=root.position.x,ry=root.position.y,rz=root.position.z;
   const chamber=V(rx-reservedYaw*.17,ry+(hero?lerp(1.09,1.58,W(t,4.10,4.89)):lerp(1.06,1.19,close)),rz+.29);
   const witness=V(targetV.x+reservedYaw*.14,1.075,targetV.z-.035);
   o.goal.copy(chamber).lerp(witness,drive*(hero?.89:.93));
   const load=W(t,o.charge-.10,o.charge+.41)*(1-W(t,o.at+.10,o.at+.36));
   aimPalm(rig,o.side,o.goal,load);
   const guide=chamber.clone();guide.x+=o.side==='r'?.18:-.18;guide.y+=.14;guide.z+=.08;
   aimPalm(rig,o.side==='r'?'l':'r',guide,.67*load*(1-drive));
   fingerPose(rig,o.side,drive,.81*load);
   fingerPose(rig,o.side==='r'?'l':'r',.15,.55*load*(1-drive));
   const hand=rig.bones.get('hand'+o.side);
   const inflation=W(t,o.run-.28,o.at-.064);
   const pinAge=o.hitAt===undefined?-1:t-o.hitAt;
   const pulse=pinAge<0?1:1-.18*W(pinAge,.005,.10);
   const nominal=(.10+.068*charged+(o.r-.168)*inflation)*charged;
   o.size=nominal*pulse*(1-release);
   o.pin=pinAge<0?0:W(pinAge,0,.048)*(1-W(pinAge,.065,.19));
   if(hand){
    // Use the wrist plus its finger-side tangent, not the difference
    // between an IK goal and the wrist (which flips around zero).
    hand.getWorldPosition(o.center);
    const out=V(targetV.x-o.center.x,.08,targetV.z-o.center.z).normalize();
    const natural=V(reservedYaw?-.30*reservedYaw:.03,.75,.46).normalize();
    out.lerp(natural,.73*(1-drive)).normalize();
    o.center.addScaledVector(out,Math.max(.037,o.size*.91+.025));
   }else o.center.copy(o.goal);
   o.shown=o.size>.012;
   if(dt&&fx&&t>=o.run&&o.shown)d.vfx.trail('mega-rush-'+i,o.center,{style:'special',width:.142+o.size*.16,life:.17,intensity:.90,color:0x6be3ff});
   if(t>=o.charge&&dt&&fx){
    const pulse=Math.floor(t*9);
    if(o.pulse!==pulse){o.pulse=pulse;d.vfx.emit('chakra',o.center,{color:0x7cddff,ground:false,scale:.24+o.size*.42,intensity:.36});}
   }
   if(dt&&t>o.at-.15&&!o.touched&&o.size>.05){
    const first=o.lastVec??o.center;
    const h=d.solid.traceStrike(first,o.center,{radius:o.size*.79,guard:blocked,ignore:d.solid.props.map(x=>x.id)});
    if(h?.outcome&&h.outcome!=='miss'){o.touched=true;o.hitAt=t;this.impact(o,h,i);}
    else if(t>o.at+.085){o.touched=true;this.impact(o,null,i);}
   }
   (o.lastVec??=V()).copy(o.center);
  });
  this.energy.draw(this.orbs,t,d.settings.tier,fx);
  if(elapsed>.14)this.once('detonation',this.finishAt+.14,()=>{
   this.emit('detonation');
   const ground=this.point.clone().setY(floor+.008);
   d.result('ultimate',this.point,{level:'ultimate',direction:V(.12,-.58,1),color:0x76dbff});
   d.vfx.emit('wind',ground,{color:0xd5f7ff,direction:V(0,1,.16),scale:1.22,radius:.96,ground:false,intensity:.73});
   d.vfx.emit('shockwave',ground,{color:0xc5f4ff,radius:1.55,scale:1.31,groundY:floor,intensity:.81});
   d.vfx.emit('dust',ground,{color:0xa6c3e4,radius:1.25,scale:1.11,groundY:floor,direction:V(.27,0,.95)});
   d.audio.play('explosion',{strength:1.13,pitch:1.03});
  });
  if(elapsed>1.021)this.once('ground-slam',this.finishAt+1.021,()=>{
   const pos=b.root.position.clone().setY(floor);
   this.emit('ground-slam',{world:pos.toArray()});d.result('ground-slam',pos,{level:'special',color:0x7dbbea,direction:V(.34,-.41,.91)});this.pending.push('knockdown');
  });
  const v=d.vfx.stats();d.hasActiveGlow=v.rings+v.charges+v.ribbons+v.particles>0;
 }
 camera(c,aspect){
  this.cam=c;this.baseFov??=c.fov;
  if(this.opts.lockedReviewCamera){
   c.position.set(3.85,2.51,2.72);c.fov=49;c.aspect=aspect;
   c.lookAt(.03,1.08,2.09);c.updateProjectionMatrix();c.updateMatrixWorld();return;
  }
  const t=this.last,shots=oldShots;
  if(this.compact){
    bridge(t,1,this.cameraPos);bridge(t,2,this.look);
    const k=routes[Math.max(0,routes.findLastIndex(x=>t>=x[0]))];
    const n=routes[Math.min(routes.length-1,routes.indexOf(k)+1)];
    const pinch=this.finishAt===undefined?0:Math.max(0,1-Math.abs(t-this.finishAt-.11)/.19);
    c.position.copy(this.cameraPos);c.position.y+=pinch*.038;
    const f=lerp(k[3],n[3],W(t,k[0],n[0]));
    c.fov=f+Math.max(0,1.50-aspect)*18-pinch*1.7;c.aspect=aspect;c.lookAt(this.look);c.updateProjectionMatrix();c.updateMatrixWorld();
    this.d.distortion=this.d.settings.enabled&&this.d.settings.distortion?pinch*.008:0;
    return;
  }
  const i=Math.max(0,shots.findLastIndex(x=>t>=x[0])),frame=shots[i];
  const [start,end,name,pos,look,fov]=frame,u=W(t,start,end),blend=i&&i!==2&&i!==3&&i!==4?W(t,start,start+.16):1;
  this.once('camera'+i,start,()=>this.emit('camera-'+name.toLowerCase().replace(/\W+/g,'-')));
  this.cameraPos.set(...pos).add(V(.47*u,.12*u,-.32*u));this.look.set(...look);
  if(name==='Overhead dive')this.look.y+=.18*Math.sin(Math.PI*u);
  if(blend<1){this.cameraPos.lerp(V(...shots[i-1][3]).add(V(.47,.12,-.32)),1-blend);this.look.lerp(V(...shots[i-1][4]),1-blend);}
  if(this.d.settings.shake&&this.finishAt!==undefined){const x=t-this.finishAt, shake=Math.exp(-x*8.7)*Math.sin(x*71)*.073;this.cameraPos.y+=shake;}
  c.position.copy(this.cameraPos);c.fov=lerp(shots[Math.max(0,i-1)][5],fov,blend)+Math.max(0,1.52-aspect)*18;c.aspect=aspect;c.lookAt(this.look);c.updateProjectionMatrix();c.updateMatrixWorld();
  this.d.distortion=this.d.settings.enabled&&this.d.settings.distortion&&this.finishAt!==undefined?.011*Math.exp(-(t-this.finishAt)*5):0;
 }
}
function jumpArcLean(y){return y*.17;}
