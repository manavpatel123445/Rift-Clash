import * as T from 'three';

const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),clamp=T.MathUtils.clamp,lerp=T.MathUtils.lerp,PI=Math.PI;
const S=x=>{x=clamp(x,0,1);return x*x*(3-2*x)}, W=(t,a,b)=>S((t-a)/(b-a));
const floor=-.021, white=0xbcecff, blue=0x65beff;
const key=n=>n.toLowerCase().replace(/[^a-z0-9]/g,'');
function named(a,...names){
 return a?.bones?.find(b=>names.includes(key(b.name)));
}
function orient(b,tip,to,q,tmp1,tmp2){
 if(!b||!tip)return;
 const origin=b.getWorldPosition(tmp1),delta=tmp2.copy(to).sub(origin);
 if(delta.lengthSq()<1e-7)return;
 const dir=tip.getWorldPosition(V()).sub(origin).normalize();
 q.setFromUnitVectors(dir,delta.normalize());
 const current=b.getWorldQuaternion(new T.Quaternion()).premultiply(q);
 const local=b.parent.getWorldQuaternion(q).invert().multiply(current);
 b.quaternion.copy(local);b.updateMatrixWorld(true);
}
function miniClone(src){
 if(!src?.root)return null;
 const root=src.root.clone(true),old=[],copied=[],match=new Map(),bonePairs=[];
 src.root.traverse(o=>old.push(o));root.traverse(o=>copied.push(o));
 old.forEach((o,i)=>match.set(o,copied[i]));
 for(const [o,c] of match){
  if(o.isBone)bonePairs.push([o,c]);
  if(o.isSkinnedMesh){
   const b=o.skeleton.bones.map(x=>match.get(x));if(b.some(x=>!x))return null;
   c.bind(new T.Skeleton(b,o.skeleton.boneInverses.map(m=>m.clone())),o.bindMatrix);
  }
 }
 root.name='Sage shadow clone • portable existing rig';
 return {root,bonePairs,bones:bonePairs.map(p=>p[1])};
}
export class Shuriken {
 constructor(scene){
  this.group=new T.Group();this.spin=new T.Group();this.group.add(this.spin);scene.add(this.group);
  this.group.name='True Wind Style | solid core, four recurved blades, separate filament arcs';
  this.group.visible=false;this.fades=[];
  this.light=new T.PointLight(0x8edcff,0,4.0,2);scene.add(this.light);
  const surf=new T.ShaderMaterial({transparent:true,side:T.DoubleSide,depthWrite:false,toneMapped:false,blending:T.AdditiveBlending,
   uniforms:{t:{value:0},opacity:{value:1},uLayer:{value:0}},
   vertexShader:'varying vec2 v;varying vec3 p;void main(){v=uv;p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:'uniform float t,opacity,uLayer;varying vec2 v;varying vec3 p;void main(){float edge=sin(3.1415926*v.y);float grain=.63+.37*sin(v.x*34.-t*28.+sin(v.y*14.)*2.7);float hot=pow(max(0.,edge),.35);vec3 c=mix(vec3(.20,.59,1.),vec3(.83,.98,1.),hot*grain);float tip=smoothstep(0.,.13,v.x)*(1.-smoothstep(.83,1.,v.x));gl_FragColor=vec4(c,tip*pow(max(edge,0.),.34)*opacity*(.66+grain*.34));}'
  });
  this.surface=surf;
  // A curved silhouette, drawn as radial ribbons with real tapered outer edges.
  const bladePos=[],bladeUv=[],bladeIndex=[];
  for(let blade=0;blade<4;blade++){
   const n=26,base=bladePos.length/3,spin=blade*PI/2;
   for(let i=0;i<=n;i++){
    const u=i/n, r=.16+.99*u, turn=.16+Math.pow(u,1.83)*.73;
    const width=Math.pow(Math.sin(u*PI),.86)*(.94-.23*u)*.93;
    for(let edge=0;edge<=1;edge++){
     const angle=spin+turn+width*(edge-.5),rr=r+(edge-.5)*.095*Math.sin(PI*u);
     bladePos.push(rr*Math.cos(angle),.034*(edge-.5)*Math.sin(PI*u),rr*Math.sin(angle));
     bladeUv.push(u,edge);
    }
    if(i<n){const a=base+i*2;bladeIndex.push(a,a+2,a+3,a,a+3,a+1);}
   }
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(bladePos,3));g.setAttribute('uv',new T.Float32BufferAttribute(bladeUv,2));g.setIndex(bladeIndex);
  const blades=new T.Mesh(g,surf);blades.renderOrder=6;this.spin.add(blades);
  const core=new T.ShaderMaterial({toneMapped:false,
   uniforms:{t:{value:0}},
   vertexShader:'varying vec3 p,n;void main(){p=position;n=normalize(normalMatrix*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:'uniform float t;varying vec3 p,n;void main(){vec3 q=normalize(p);float w=sin(18.*q.y+10.*q.z+4.*sin(q.x*9.-t*9.)+t*14.);float stripes=smoothstep(-.2,.62,w);float rim=pow(1.-abs(n.z),2.);vec3 c=mix(vec3(.06,.35,.85),vec3(.58,.96,1.),stripes);gl_FragColor=vec4(mix(c,vec3(.96,1.,1.),rim*.76),1.);}'});
  this.core=core;this.coreMesh=new T.Mesh(new T.SphereGeometry(.166,24,16),core);this.spin.add(this.coreMesh);
  this.rings=[];
  for(let i=0;i<4;i++){
   const r=new T.Mesh(new T.TorusGeometry(.27+i*.085-i*.025,.013+i*.005,5,48,PI*(1.28+i*.11)),new T.MeshBasicMaterial({transparent:true,depthWrite:false,opacity:.51,blending:T.AdditiveBlending,color:i%2===0?0xa6edff:0x449dfa,toneMapped:false}));
   this.rings.push(r);this.group.add(r);r.renderOrder=8;
  }
 }
 step(position,size,t,tier,flight,enabled){
  const ultra=tier==='Ultra';this.group.visible=enabled&&size>.006;this.light.visible=this.group.visible&&tier!=='Distant';if(!this.group.visible)return;
  this.group.position.copy(position);this.group.scale.setScalar(size);
  this.group.rotation.set((flight?.91:.56)+.09*Math.sin(t*4),0,flight?-.41:-.55);
  this.spin.rotation.y=t*(flight?34:21);
  this.spin.rotation.x=.10*Math.sin(t*12);this.surface.uniforms.t.value=t;this.surface.uniforms.opacity.value=ultra?1:.87;this.core.uniforms.t.value=t;
  this.rings.forEach((r,i)=>{r.visible=i<(ultra?4:tier==='Distant'?1:2);r.rotation.set(PI/2-.59+.46*i,t*(i%2?-6:6),t*(i%2?11:-8)+i);});
  this.light.position.copy(position);this.light.intensity=size*(flight?3.6:4.5);
 }
 dispose(){
  this.group.removeFromParent();this.group.traverse(o=>{o.geometry?.dispose();o.material?.dispose()});this.light.removeFromParent();
 }
}

export class WindVortex{
 constructor(scene){
  const p=[],uv=[],idx=[],steps=58;
  for(let j=0;j<6;j++){
   const off=p.length/3;
   for(let i=0;i<=steps;i++){
    const q=i/steps,theta=j*PI/3+q*(PI*1.75+j*.14);
    for(let k=0;k<2;k++){
     const rad=.67+.46*q+.078*Math.sin(q*PI*2+j), y=.14+q*2.13;
     p.push(Math.cos(theta)*rad,y+(k-.5)*(.14+.10*Math.sin(PI*q)),Math.sin(theta)*rad);uv.push(q,k);
    }
    if(i<steps){const a=off+i*2;idx.push(a,a+2,a+3,a,a+3,a+1);}
   }
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);
  const m=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,toneMapped:false,
   uniforms:{uT:{value:0},uA:{value:0}},
   vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:'uniform float uT,uA; varying vec2 v;void main(){float tip=smoothstep(0.,.18,v.x)*(1.-smoothstep(.76,1.,v.x));float width=pow(max(0.,sin(3.141593*v.y)),1.7);float wave=0.58+0.42*sin(uT*14.-v.x*12.);gl_FragColor=vec4(mix(vec3(.24,.57,1.),vec3(.83,.97,1.),width),tip*width*wave*uA);}'
  });
  this.mesh=new T.Mesh(g,m);this.mesh.name='Rasenshuriken • six tapering turbine ribbons';this.mesh.visible=false;this.mesh.renderOrder=7;scene.add(this.mesh);
  const rocks=new T.InstancedMesh(new T.DodecahedronGeometry(.075,0),new T.MeshBasicMaterial({color:0x606a84}),18);
  rocks.frustumCulled=false;rocks.visible=false;this.rocks=rocks;this.tmp=new T.Object3D();scene.add(rocks);
 }
 step(point,age,tier,fx){
  const a=W(age,.02,.24)*(1-W(age,.95,1.67));this.mesh.visible=fx&&a>.006;this.rocks.visible=this.mesh.visible&&tier!=='Distant';if(!this.mesh.visible)return;
  const g=this.mesh;g.position.set(point.x,floor,point.z);const rad=.36+W(age,.02,.61)*.88+.12*W(age,.65,1.2);
  g.scale.set(rad,.62+.52*W(age,0,.69),rad);g.rotation.y=age*12.4;g.material.uniforms.uA.value=a*(tier==='Ultra'?.59:.46);g.material.uniforms.uT.value=age;
  if(!this.rocks.visible)return;this.rocks.count=tier==='Ultra'?18:11;
  for(let j=0;j<this.rocks.count;j++){
   const phase=(age*.86+j*.217)%1,theta=age*6.4+j*2.519,rad=.21+phase*1.27;
   this.tmp.position.set(point.x+Math.cos(theta)*rad,floor+phase*phase*1.65,point.z+Math.sin(theta)*rad);
   this.tmp.rotation.set(theta*.48,theta,theta*.83);this.tmp.scale.setScalar((.34+(j%6)*.20)*a*Math.sin(phase*PI));
   this.tmp.updateMatrix();this.rocks.setMatrixAt(j,this.tmp.matrix);
  }
  this.rocks.instanceMatrix.needsUpdate=true;
 }
 dispose(){for(const o of [this.mesh,this.rocks]){o.removeFromParent();o.geometry.dispose();o.material.dispose();}}
}

export class WindTake{
 constructor(d,{targetX=0,targetZ=3.4,targetEnabled=true,defense='open',aimOffset=0,aimHeight=1.19}={}){
  this.d=d;this.targetX=targetX;this.targetZ=targetZ;this.targetEnabled=targetEnabled;this.defense=defense;this.aimOffset=aimOffset;this.aimHeight=aimHeight;
  this.phase='Sage focus';this.last=0;this.height=0;this.defenderZ=targetZ;this.events=[];this.direct=true;this.cinematic=true;this.take='wind';this.element='rasenshuriken';
  this.orb=new Shuriken(d.scene);this.vortex=new WindVortex(d.scene);this.charge=new T.Vector3();this.projectile=new T.Vector3();this.origin=new T.Vector3();this.previous=new T.Vector3();this.point=new T.Vector3();this.heading=new T.Vector3(0,0,1);
  this.camAim=V();this.camPos=V();this.scratch=V();this.tmp=V();this.tmp2=V();this.swing=new T.Quaternion();this.done=new Set();
 }
 emit(name,more={}){this.events.push({name,t:+this.last.toFixed(4),...more});}
 once(name,fn){if(this.done.has(name))return;this.done.add(name);this.emit(name);fn?.();}
 sound(k,strength=1,pan=0){this.d.audio.play?.(k,{strength,pan});}
 enter(phase){this.phase=phase;}
 dispose(){
  this.orb.dispose();this.vortex.dispose();this.clone?.root.removeFromParent();this.d.audio.charge(false,0);
  this.d.solid.setTarget(null);
  if(this.activeCamera&&this.oldFov!==undefined){this.activeCamera.fov=this.oldFov;this.activeCamera.updateProjectionMatrix();}
 }
 poseTime(actor,clip,t){return t;}
 before(ctl,actors){
  if(actors.length!==2)return;
  let [a,b]=[ctl(actors[0]),ctl(actors[1])];
  if(a===b&&typeof b.fork==='function'){b=b.fork();actors[1].motionController=b;actors[1].diverged=true;}
  const start=(c,id)=>{const x=c.clipFor(id);if(x)c.start(x,'isolated Sage wind ultimate');};
  const t=this.d.time;
  const bmark=(key,test,target,move)=>{if(test&&!this.done.has('motion-'+key)){this.done.add('motion-'+key);start(target,move);}};
  bmark('ready',t>=.22&&t<.9,a,'block');bmark('charge',t>=.92,a,'charge');
  bmark('approach',t>=2.77,a,'dash');bmark('throw',t>=3.29,a,'heavy');bmark('recover',t>=6.58,a,'block');
  if(this.impactAt!==undefined){
   bmark('reaction',t>=this.impactAt,b,'knockback');bmark('drop',t>=this.impactAt+1.26,b,'knockdown');
  }else b.readyUntil=Math.max(b.readyUntil??0,6);
 }
 setFace(a,styles){
  for(const o of a.morph??[])for(const [n,v] of Object.entries(styles)){
   const idx=o.morphTargetDictionary?.[n];if(idx!==undefined&&o.morphTargetInfluences)o.morphTargetInfluences[idx]=Math.max(o.morphTargetInfluences[idx],v);
  }
 }
 arm(a,side,upper,fore,amount){
  if(amount<.01)return;
  const sh=named(a,'upperarm'+side,'arm'+side,'shoulder'+side),el=named(a,'forearm'+side,'lowerarm'+side,'elbow'+side),hand=named(a,'hand'+side,'wrist'+side);
  if(!sh||!el||!hand)return;
  const start=sh.quaternion.clone();orient(sh,el,upper,this.swing,this.tmp,this.tmp2);sh.quaternion.copy(start.slerp(sh.quaternion,amount));sh.updateMatrixWorld(true);
  const next=el.quaternion.clone();orient(el,hand,fore,this.swing,this.tmp,this.tmp2);el.quaternion.copy(next.slerp(el.quaternion,amount));el.updateMatrixWorld(true);
 }
 placeClone(a,t){
  const d=this.d;
  if(!this.clone){this.clone=miniClone(a);if(this.clone)d.scene.add(this.clone.root);}
  const c=this.clone;if(!c)return;
  c.root.visible=t>=1.08&&t<3.24;
  if(!c.root.visible)return;
  for(const [x,y] of c.bonePairs){y.position.copy(x.position);y.quaternion.copy(x.quaternion);y.scale.copy(x.scale);}
  c.root.position.set(a.root.position.x+.67-.10*W(t,1.15,2.2),a.root.position.y-.055,a.root.position.z+.62);
  c.root.rotation.set(.14,.90+.29*W(t,1.3,2.6),.17);c.root.updateMatrixWorld(true);
  const p=c.root.position;
  this.arm(c,'l',V(p.x-.17,1.42,p.z+.24),V(p.x-.31,1.73,p.z+.40),.83);
  this.arm(c,'r',V(p.x-.04,1.22,p.z+.34),V(p.x-.30,1.57,p.z+.39),.89);
 }
 pose(dt,actors){
  if(actors.length!==2)return;
  const [a,b]=actors,d=this.d,t=this.last=d.time,fx=d.settings.enabled;
  this.attacker=a;this.defender=b;a.sageBlend=d.settings.motionReview?0:W(t,.18,.68)*(1-W(t,6.01,6.96));
  const approach=W(t,2.68,3.43),lift=W(t,2.98,3.63)*(1-W(t,3.65,4.23)),windup=W(t,.73,1.57)*(1-W(t,2.57,3.34));
  const throwDrive=W(t,3.38,3.59)*(1-W(t,3.68,4.34)),relax=W(t,5.88,6.90);
  const arc=lift*(.26+.19*lift);
  a.root.position.set(-.18-.14*approach+.30*relax,-.05*windup+arc,-1.02+.83*approach+.28*throwDrive-.16*relax);
  a.root.rotation.set(.175*approach*(1-relax)+.20*throwDrive-.11*windup,-.46*windup+.51*throwDrive,-.10*windup+.16*throwDrive);
  a.root.updateMatrixWorld(true);
  this.placeClone(a,t);
  const p=a.root.position,chargeLift=W(t,1.18,3.41),high=W(t,2.64,3.43);
  const handX=p.x+.02+.25*high-.15*throwDrive,handY=lerp(1.18,2.00,high)+arc-.42*W(t,3.70,4.20),handZ=p.z+.33-.44*high+.97*throwDrive;
  const hold=W(t,.55,1.52)*(1-W(t,4.00,4.34));
  this.arm(a,'r',V(p.x-.33,handY-.21,p.z-.13+.39*throwDrive),V(handX,handY,handZ),hold);
  this.arm(a,'l',V(p.x+.43,1.19+arc,p.z+.16),V(p.x-.07,1.39+arc,p.z+.49-.17*high),windup*.87);
  this.setFace(a,{Determined:W(t,.26,.79)*.9*(1-relax),Angry:high*.7*(1-relax),Shout:throwDrive});
  const right=named(a,'handr','wristr');
  this.charge.set(handX,handY+.10,handZ+.04);
  if(right&&t<3.59)this.charge.lerp(right.getWorldPosition(this.tmp).add(this.tmp2.set(0,.16,.05)),.76);
  const age=this.impactAt===undefined?0:t-this.impactAt;
  const airtime=age>0&&age<1.59?Math.sin(PI*clamp(age/1.59,0,1)):0;
  const shift=this.impactAt===undefined?0:1.12*W(age,0,1.53);
  this.height=.87*airtime;this.defenderZ=this.targetZ+shift;
  b.root.position.set(this.targetX+.37*W(age,0,1.55),this.height-.06*W(age,0,.1)*(1-W(age,.10,.26)),this.defenderZ);
  b.root.rotation.set(.36*airtime+.27*W(age,.08,.42)*(1-W(age,.50,1.56)),PI+1.85*airtime,-.29*airtime);
  b.root.updateMatrixWorld(true);
  if(this.impactAt!==undefined)this.setFace(b,{Pain:airtime,Shout:airtime*.64,'Eye close L':airtime*.45,'Eye close R':airtime*.45});
  if(!this.releaseAt)d.solid.setTarget({enabled:this.targetEnabled,id:'ultimate-opponent',x:b.root.position.x,y:floor,z:b.root.position.z,humanoid:true,radius:.24});
  if(t>=.35)this.once('sage-awakening',()=>{
   this.sound('charge',.44,-.12);
   d.vfx.emit('wind',p.clone().add(V(0,.11,0)),{direction:this.heading,color:0xdff6c5,scale:.85,intensity:.7,ground:true,radius:.61});
  });
  if(t>=1.10)this.once('clone-manifestation',()=>{
   this.sound('whiff',1.02,.11);d.vfx.emit('dust',V(p.x+.67,floor,p.z+.62),{color:0xe2e6fc,scale:1.01,radius:.75,intensity:.86,groundY:floor});
  });
  if(t>=1.72)this.once('charging',()=>{this.enter('Wind compression');});
  if(t>=2.76)this.once('overhead-windup',()=>{this.enter('Overhead throw');this.sound('whiff',.66,-.2);});
  if(t>=3.17)this.once('clone-dissipation',()=>{d.vfx.emit('dust',V(p.x+.55,floor,p.z+.62),{scale:.81,color:0xd5e4fa});});
  const charged=W(t,1.24,3.30);
  d.audio.charge(fx&&t>=1.24&&t<3.59,charged,{pan:.15});
  if(t>=1.25&&t<3.59&&dt&&fx){
   const beat=Math.floor(t*10);
   if(beat!==this.wrapBeat){this.wrapBeat=beat;d.vfx.emit('wind',this.charge,{color:blue,scale:.38+.38*charged,intensity:.5+.16*charged,ground:false,direction:this.heading});}
  }
  if(t>=3.59&&this.releaseAt===undefined){
   this.releaseAt=t;this.origin.copy(this.charge);this.projectile.copy(this.origin);this.previous.copy(this.origin);
   this.heading.set(this.targetX+this.aimOffset,this.aimHeight,this.targetZ).sub(this.origin).normalize();
   this.enter('Wind projectile');this.emit('launch',{element:'rasenshuriken',socket:this.origin.toArray()});this.sound('release',1.18,-.11);
   d.vfx.emit('wind',this.origin,{color:white,scale:1.08,intensity:.9,direction:this.heading,ground:false});
  }
  const travel=this.releaseAt===undefined?0:t-this.releaseAt;
  if(this.releaseAt!==undefined&&this.impactAt===undefined&&!this.missed&&dt){
   this.previous.copy(this.projectile);
   this.projectile.addScaledVector(this.heading,dt*12.5);
   const h=d.solid.traceStrike(this.previous,this.projectile,{radius:.18,guard:this.defense==='guard',parry:this.defense==='parry'});
   if(h?.outcome&&h.outcome!=='miss'){
    const hit=h.point;this.point.set(hit.x??hit[0],hit.y??hit[1],hit.z??hit[2]);
    const isBody=h.id==='ultimate-opponent'&&h.outcome==='hit';
    this.emit('impact',{outcome:h.outcome,shape:h.id??null,point:this.point.toArray()});
    this.enter(isBody?'Wind contact':h.outcome==='block'?'Guarded':h.outcome==='parry'?'Parried':'Environmental impact');
    if(isBody)this.impactAt=t;else{this.missed=true;this.travelDone=t;}
    if(!['block','parry'].includes(h.outcome))d.vfx.emit('wind',this.point,{color:0xceefff,scale:1.39,intensity:1.15,direction:this.heading,ground:false});
    if(isBody)d.result('hit',this.point,{level:'normal',style:'heavy',contact:false,direction:this.heading,color:white});
    else d.result(['block','parry'].includes(h.outcome)?h.outcome:'ultimate',this.point,{level:'ultimate',direction:this.heading,color:white});
   }else if(travel>1.18){this.missed=true;this.travelDone=t;this.emit('miss',{reason:'no diagnostic contact'});this.enter('Recovery');}
   if(fx)d.vfx.trail('wind-ultimate-travel',this.projectile,{style:'special',color:0xc9f2ff,width:.235,life:.21,intensity:.95});
  }
  let size=1.04*Math.pow(charged,.58),pos=this.charge,flying=false;
  if(this.releaseAt!==undefined){size=this.missed?0:this.impactAt===undefined?1.25:1.29*(1-W(age,.01,.25));pos=this.projectile;flying=true;}
  this.orb.step(pos,size,t,d.settings.tier,flying,fx);
  this.vortex.step(b.root.position,age,d.settings.tier,fx&&this.impactAt!==undefined);
  if(this.impactAt!==undefined&&dt){
   const beat=Math.floor(age*14);
   if(age<1.39&&beat!==this.vortexBeat){
    this.vortexBeat=beat;
    const center=this.scratch.set(b.root.position.x,.43+this.height*.55,b.root.position.z);
    const angle=age*17;
    const dir=this.tmp.set(Math.cos(angle),.22,Math.sin(angle));
    d.vfx.emit('wind',center,{color:beat%3?white:blue,scale:1.35+.55*W(age,0,1),intensity:.72-W(age,.98,1.42)*.58,direction:dir,ground:false});
    if(beat%4===0)d.vfx.emit('dust',this.tmp2.copy(center).setY(floor),{color:0xacc8e9,scale:1.1,radius:1.2,groundY:floor,direction:dir});
   }
   if(age>.145)this.once('detonation',()=>{
    this.enter('Wind vortex');d.result('ultimate',this.point,{level:'ultimate',direction:this.heading,color:white});
    d.vfx.emit('shockwave',this.scratch.copy(this.point).setY(floor),{color:0xd9f7ff,scale:1.35,intensity:.70,radius:1.65,groundY:floor});this.sound('heavy',.84,.12);
   });
   if(age>=1.6)this.once('ground-slam',()=>{
    this.enter('Dust and recovery');const p=this.scratch.copy(b.root.position).setY(floor);
    d.vfx.emit('earth',p,{color:0x9baac2,scale:1.41,intensity:1.02,groundY:floor});
    if(d.settings.breakables)d.props.impact(p,{radius:1.05,strength:1.42,direction:this.heading});this.sound('heavy',1.05,.27);
   });
  }
  if(t>=6.61)this.once('recovery',()=>this.enter('Recovery'));
  if(t>=7.33)this.once('complete',()=>this.enter('Complete'));
  const v=d.vfx.stats();d.hasActiveGlow=v.rings+v.charges+v.ribbons+v.particles>0||(fx&&size>.05);
 }
 camera(c,aspect){
  const t=this.last,a=this.attacker?.root.position??V(0,0,-1),b=this.defender?.root.position??V(0,0,this.targetZ);
  this.activeCamera=c;this.oldFov??=c.fov;
  const frames=[
   [0,'sage-close',1.10,1.48,-.06,0,1.25,-.82,36],
   [.66,'sage-close',1.31,1.38,.32,.05,1.28,-.77,33],
   [1.36,'clone-wide',2.71,2.57,2.43,.18,1.14,-.42,46],
   [2.45,'wind-formation',2.86,2.44,1.72,.18,1.39,-.35,44],
   [3.27,'overhead',3.73,1.20,.85,-.03,1.50,-.20,45],
   [3.63,'release',4.35,2.37,1.48,-.14,1.28,1.25,50],
   [4.03,'projectile-track',4.16,2.18,2.34,-.11,1.35,2.26,38],
   [4.43,'wind-vortex',4.20,2.1,2.30,.05,1.18,3.48,52],
   [5.73,'impact-wide',5.31,3.16,2.02,.12,.84,3.01,53],
   [7.30,'recovery',5.09,2.58,1.80,.06,.88,2.04,47],
  ];
  const i=Math.max(0,Math.min(frames.length-2,frames.findIndex((x,k)=>k<frames.length-1&&t<frames[k+1][0])));
  const k=t>=frames.at(-1)[0]?frames.length-2:i,lo=frames[k],hi=frames[k+1],m=S((t-lo[0])/(hi[0]-lo[0]));
  this.once('camera-'+lo[1]);
  this.camPos.set(lerp(lo[2],hi[2],m),lerp(lo[3],hi[3],m),lerp(lo[4],hi[4],m));
  this.camAim.set(lerp(lo[5],hi[5],m),lerp(lo[6],hi[6],m),lerp(lo[7],hi[7],m));
  if(t>3.65&&t<4.10&&this.releaseAt!==undefined)this.camAim.lerp(this.projectile,.57);
  if(t>4.39&&t<5.72)this.camAim.y+=b.y*.45;
  const contact=this.impactAt===undefined?-1:t-this.impactAt,amp=contact>=0&&this.d.settings.shake?.035*Math.exp(-contact*7):0;
  this.camPos.x+=Math.sin(t*99)*amp;this.camPos.y+=Math.sin(t*137)*amp;
  c.position.copy(this.camPos);c.fov=Math.min(70,lerp(lo[8],hi[8],m)+Math.max(0,1.4-aspect)*17);c.aspect=aspect;c.lookAt(this.camAim);c.updateProjectionMatrix();c.updateMatrixWorld();
  this.d.distortion=this.d.settings.distortion&&this.d.settings.enabled&&contact>=0?.025*Math.exp(-contact*4):0;
  if(this.d.distortion){this.scratch.copy(this.point).project(c);this.d.screenCenter.set(.5+.5*this.scratch.x,.5+.5*this.scratch.y);}
 }
}

