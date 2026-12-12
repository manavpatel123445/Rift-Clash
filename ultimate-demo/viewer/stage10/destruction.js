import * as T from 'three';
import {BoundedFracture, authoredFragments} from './fracture-core.js';

import {GROUND_SURFACES,buildGroundDamage,groundReliefMaterial,groundDustPool} from './ground-damage.js';

export const FLOOR = -.021;
const BUDGET = {
  Distant:{bodies:20,spawn:4,marks:5,life:1.8,detail:1},
  High:{bodies:72,spawn:12,marks:12,life:3.3,detail:2},
  Ultra:{bodies:144,spawn:20,marks:24,life:4.8,detail:3},
};
const REMAINS_PER_PROP=3;
const PROP_DUST=Object.freeze({wood:{color:0xbd926b,span:.73,billow:.94},stone:{color:0xb4a3ac,span:1,billow:1.19},metal:{color:0x648c98,span:.42,billow:.43},vegetation:{color:0xe6a1b2,span:.89,billow:.73}});
const PHYSICS = {
  wood:{threshold:.56,drag:.69,bounce:.27,spread:1.15,spin:7.4,colors:[0xa36543,0x633b2e,0xd49862]},
  stone:{threshold:1.6,drag:.63,bounce:.21,spread:.82,spin:4.4,colors:[0x736f8a,0x464253,0xa8a2af]},
  metal:{threshold:2.1,drag:.85,bounce:.44,spread:1,spin:11,colors:[0x395867,0x243641,0x8ba4a9]},
  vegetation:{threshold:1.12,drag:.43,bounce:.1,spread:.9,spin:5.3,colors:[0x934c64,0x573f4d,0xf3a4b2]},
};

export const ARENA_PROPS = Object.freeze([
  {id:'left-box', kind:'crate', material:'wood', x:-1.72,z:1.2,scale:1, radius:.52,height:.86},
  {id:'right-box', kind:'crate', material:'wood', x:1.82,z:1.43,scale:.86,radius:.46,height:.74,ry:.34},
  {id:'stone-post', kind:'pillar', material:'stone', x:2.69,z:2.47,scale:1.17,radius:.49,height:1.64},
  {id:'stone-wall', kind:'wall', material:'stone', x:3.55,z:3.91,scale:1,radius:.75,height:1.13,ry:-.38},
  {id:'boulder', kind:'boulder', material:'stone', x:-2.96,z:1.75,scale:.94,radius:.54,height:.75},
  {id:'canister', kind:'barrel', material:'metal', x:-2.95,z:3.25,scale:1.1,radius:.40,height:.98},
  {id:'cherry', kind:'tree', material:'vegetation', x:-4.35,z:3.36,scale:1,radius:.9,height:2.35,ry:.32},
  {id:'training-post', kind:'dummy', material:'wood', x:4.46,z:1.6,scale:1.02,radius:.54,height:1.7,ry:-.28},
]);

function rng(seed) { let x=Math.trunc(seed)>>>0; return ()=>((x=(Math.imul(1664525,x)+1013904223)>>>0)/4294967296); }
const meshMat=(c,flatShading=false)=>new T.MeshStandardMaterial({color:c,flatShading,roughness:.81});
const verts={
  box:new T.BoxGeometry(1,1,1),
  ico:new T.IcosahedronGeometry(.63,0),
  oct:new T.OctahedronGeometry(.62),
  cyl:new T.CylinderGeometry(1,1,1,12),
  tapered:new T.CylinderGeometry(.76,1,1,8),
  ring:new T.RingGeometry(.56,1,36),
  disk:new T.CircleGeometry(1,30),
  cylDebug:new T.CylinderGeometry(1,1,1,16,1,true),
};
const palette=new Map();
function mat(color,flat){ const key=color+'|'+flat; if(!palette.has(key)) palette.set(key,meshMat(color,flat)); return palette.get(key); }
function make(parent,geo,col,p,s,r,flat=false) {
  const mesh=new T.Mesh(verts[geo],mat(col,flat)); mesh.position.set(...p); mesh.scale.set(...s);
  if (r) mesh.rotation.set(...r); parent.add(mesh); return mesh;
}
function plank(g,c,x,y,z,w,h,d,rx=0,ry=0,rz=0) {return make(g,'box',c,[x,y,z],[w,h,d],[rx,ry,rz]);}
function woodFiber(material){
  material.onBeforeCompile=(shader)=>{
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vBrokenFiber;').replace('#include <begin_vertex>','#include <begin_vertex>\nvBrokenFiber=position;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vBrokenFiber;').replace('#include <color_fragment>',`#include <color_fragment>
      float grain = sin(104.0*vBrokenFiber.x + 47.0*vBrokenFiber.z + sin(20.0*vBrokenFiber.y)*1.8);
      float sliver = sin(191.0*vBrokenFiber.z - 73.0*vBrokenFiber.x + 12.0*vBrokenFiber.y);
      diffuseColor.rgb *= 0.90 + 0.16 * smoothstep(-.6,.6,grain) + .09 * smoothstep(.58,.91,sliver);`);
  };
  material.customProgramCacheKey=()=> 'rift-10c-wood-fiber-1';
}
const propMat=new T.MeshStandardMaterial({color:0xffffff,vertexColors:true,roughness:.81});
function packStatic(group, children) {
  if(!children.length)return;
  const pos=[],normal=[],colors=[];
  const v=new T.Vector3(),n=new T.Vector3(),matrixNormal=new T.Matrix3();
  for(const entry of children){
    entry.updateMatrix();
    const g=entry.geometry,p=g.getAttribute('position'),nn=g.getAttribute('normal'),idx=g.getIndex(),c=entry.material.color;
    matrixNormal.getNormalMatrix(entry.matrix);
    for(let i=0;i<(idx?idx.count:p.count);i++){
      const j=idx?idx.getX(i):i;
      v.fromBufferAttribute(p,j).applyMatrix4(entry.matrix);
      n.fromBufferAttribute(nn,j).applyNormalMatrix(matrixNormal);
      pos.push(v.x,v.y,v.z);normal.push(n.x,n.y,n.z);colors.push(c.r,c.g,c.b);
    }
    group.remove(entry);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('normal',new T.Float32BufferAttribute(normal,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.computeBoundingSphere();
  const mesh=new T.Mesh(geo,propMat);group.add(mesh);
  return mesh;
}
function buildProp(d) {
  const group=new T.Group(), wind=[]; const seed=rng(d.id.length*911);
  if (d.kind==='crate') {
    for(let i=0;i<5;i++) {
      const k=i*.158+.118, col=[0x916148,0x9c6448,0x875645,0x936048,0x94654b][i];
      for(const z of [-.411,.411]) plank(group,col,0,k,z,.781,.149,.044);
      for(const x of [-.411,.411]) plank(group,col,x,k,0,.044,.149,.781);
    }
    for(const x of [-.397,.397]) for(const z of [-.397,.397]) plank(group,0x573624,x,.425,z,.09,.85,.09);
    for(const z of [-.429,.429]) {
      for(const y of [.083,.747]) plank(group,0x533732,0,y,z,.826,.102,.042);
      plank(group,0xc38b60,0,.414,z,.12,.85,.025,0,0,z>0?-.81:.81);
      for(const x of [-.35,.35]) for(const y of [.13,.73]) make(group,'cyl',0x575766,[x,y,z*1.035],[.023,.019,.023],[Math.PI/2,0,0]);
    }
    for(let i=0;i<5;i++) plank(group,i%2?0xa26c4e:0x86573f,(i-2)*.154,.834,0,.151,.052,.8);
  } else if (d.kind==='pillar') {
    plank(group,0x53526b,0,.08,0,.87,.16,.87);
    plank(group,0x777186,0,.21,0,.76,.1,.76);
    for(let i=0;i<3;i++) make(group,'tapered',[0x6c6479,0x81798b,0x706b7d][i],[0,.402+i*.34,0],[.31,.33,.31],[0,Math.PI/8,0],true);
    plank(group,0x4f4b63,0,1.269,0,.61,.105,.61);
    plank(group,0x8b8394,0,1.353,0,.74,.066,.74);
    const g=new T.Mesh(new T.RingGeometry(.102,.141,6),new T.MeshBasicMaterial({color:0xbfa58b,side:T.DoubleSide}));
    g.position.set(0,.811,-.292);group.add(g);
  } else if (d.kind==='wall') {
    for(let y=0;y<3;y++) for(let x=0;x<4;x++){
      const l=y%2?.28:.33, off=y%2?.049:0;
      plank(group,[0x646177,0x7d7084,0x77717f,0x514c66][Math.floor(seed()*4)],(x-1.5)*.319+off,.16+y*.288,0,l,.27,.26,0,(seed()-.5)*.1,(seed()-.5)*.07);
    }
    plank(group,0x45445f,0,.905,0,1.32,.08,.36);
  } else if (d.kind==='boulder') {
    make(group,'ico',0x686277,[0,.344,0],[.89,.64,.78],[.19,.51,.31],true);
    make(group,'ico',0x8f7f8d,[-.31,.2,.12],[.41,.35,.41],[.03,.88,.38],true);
    make(group,'ico',0x4f4d64,[.34,.143,-.2],[.42,.29,.43],[.49,.18,.76],true);
  } else if(d.kind==='barrel') {
    make(group,'cyl',0x3c6070,[0,.433,0],[.331,.84,.331],null,true);
    for(const y of [.065,.215,.644,.82]) make(group,'cyl', y===.215||y===.644?0x708d95:0x263d4c,[0,y,0],[.354,.059,.354],null,true);
    make(group,'cyl',0x75949c,[0,.849,0],[.3,.021,.3]);
    make(group,'cyl',0x253d41,[.12,.866,0],[.059,.026,.059]);
    for(let i=0;i<6;i++){const a=i*Math.PI/3;plank(group,0x467287,.33*Math.sin(a),.425,.33*Math.cos(a),.026,.414,.016,0,a);}
  } else if(d.kind==='tree') {
    make(group,'tapered',0x623e4c,[0,.749,0],[.18,1.5,.155],[0,0,-.078],true);
    make(group,'tapered',0x614351,[.31,1.419,.1],[.09,.78,.09],[.19,0,-.66],true);
    make(group,'tapered',0x76505b,[-.23,1.366,.04],[.082,.68,.082],[0,0,.68],true);
    for(let i=0;i<14;i++){
      const a=i*2.399,rad=i<10?.61:.35;
      const v=make(group,'ico',[0xb85876,0xd47691,0x99405f,0xc95d7b][i%4],
        [Math.cos(a)*rad,1.83+(i/14)*.55,Math.sin(a)*rad],
        [.59+seed()*.19,.42+seed()*.19,.6+seed()*.27],[seed(),a,seed()],true);
      wind.push({obj:v,z:v.rotation.z,x:v.rotation.x,phase:a});
    }
  } else if(d.kind==='dummy'){
    make(group,'tapered',0x59352d,[0,.61,0],[.13,1.23,.13],null,true);
    make(group,'cyl',0x7e473d,[0,1.218,0],[.325,.25,.325],[Math.PI/2,0,0],true);
    make(group,'cyl',0xc3a88a,[0,1.217,-.136],[.298,.03,.298],[Math.PI/2,0,0],true);
    for(const rad of [.25,.17,.08]) {
      const r=new T.Mesh(new T.RingGeometry(rad,rad+.022,24),new T.MeshBasicMaterial({color:0x9e4c47,side:T.DoubleSide}));
      r.position.set(0,1.216,-.154);group.add(r);
    }
  }
  const moving=new Set(wind.map(w=>w.obj));
  packStatic(group,group.children.filter(x=>!moving.has(x)&&x.material?.isMeshStandardMaterial));
  // Two crown clusters share render submissions, each rotating slightly around its authored root.
  if(wind.length){
    const clusters=[];
    for(let i=0;i<2;i++){
      const node=new T.Group();node.position.y=1.51+i*.18;group.add(node);
      const parts=wind.filter((_,j)=>j%2===i).map(w=>w.obj);
      for(const piece of parts){group.remove(piece);piece.position.y-=node.position.y;node.add(piece);}
      packStatic(node,parts);
      clusters.push({obj:node,x:0,z:0,phase:i*2.11+.46});
    }
    wind.splice(0,wind.length,...clusters);
  }
  group.scale.setScalar(d.scale);group.position.set(d.x,FLOOR,d.z);group.rotation.y=d.ry??0;
  return {group,wind};
}

export class ArenaDestruction {
  constructor(scene,tier='High',props=ARENA_PROPS) {
    this.root=new T.Group(); this.root.name='Stage10 independent environmental FX';scene.add(this.root);
    this.actors=[];this.t=0;this.n=0;this.simStep=1/120;this.accumulator=0;this.tier='High';this.config=BUDGET.High;
    this.debug=new T.Group();this.debug.visible=false;this.root.add(this.debug);
    this.debris=[];this.marks=[];this.groundSurface='stone';this.markCursor=0;this.collisionMode='physical';
    this.fracture=new BoundedFracture(this.root);this.runtimeFracture=true;this.breakAlloc=0;
    this.temp=new T.Object3D();
    for(const d of props) {
      const {group,wind}=buildProp(d);this.root.add(group);
      const sh=new T.Mesh(verts.disk,new T.MeshBasicMaterial({transparent:true, opacity:.17,color:0x171029,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}));
      sh.position.set(d.x,FLOOR+.003,d.z);sh.rotation.x=-Math.PI/2;sh.scale.set(d.radius*1.19,d.radius*.78,1);this.root.add(sh);
      const wire=new T.Mesh(verts.cylDebug,new T.MeshBasicMaterial({wireframe:true,color:0x4be3d0,transparent:true,opacity:.45,depthWrite:false}));
      wire.position.set(d.x,FLOOR+d.height*.5,d.z);wire.scale.set(d.radius,d.height,d.radius);this.debug.add(wire);
      const rand=rng(d.id.split('').reduce((h,c)=>Math.imul(h,31)+c.charCodeAt(0),167));
      const remains=Array.from({length:REMAINS_PER_PROP},(_,i)=>{
        const angle=i*2.399+rand()*.8,r=d.radius*(.15+.45*rand()), stretch=d.material==='wood'?1.9:1;
        return {
          pos:new T.Vector3(d.x+Math.cos(angle)*r,FLOOR+.025,d.z+Math.sin(angle)*r),
          rot:new T.Euler((rand()-.5)*.42,angle,(rand()-.5)*.33),
          size:new T.Vector3(d.radius*(.28+.24*rand())*stretch,d.radius*(.10+.10*rand()),d.radius*(.23+.14*rand())),
          color:new T.Color(PHYSICS[d.material].colors[i%3]).multiplyScalar(.71+i*.16),
        };
      });
      this.actors.push({d,group,wind,sh,wire,remains,broken:false,colliderBroken:false,damage:0,shake:0,threshold:PHYSICS[d.material].threshold*(d.kind==='wall'?1.32:1)});
    }
    const shapes=authoredFragments();
    this.tileBatch=new T.InstancedMesh(shapes.stone,new T.MeshBasicMaterial({color:0xffffff,vertexColors:true}),BUDGET.Ultra.marks*8);
    this.tileBatch.frustumCulled=false;this.tileBatch.count=0;this.tileBatch.instanceMatrix.setUsage(T.DynamicDrawUsage);this.tileBatch.name='Pooled displaced floor tile edges (cosmetic)';scene.add(this.tileBatch);
    this.tileColor=new T.Color();this.surfaceDust=groundDustPool(240);scene.add(this.surfaceDust);
    this.propDust=Array.from({length:16},()=>({age:1,x:0,y:0,z:0,angle:0,strength:0,profile:PROP_DUST.stone}));this.propDustCursor=0;
    for(const material in PHYSICS){
      const batch=new T.InstancedMesh(shapes[material],new T.MeshStandardMaterial({color:0xffffff,roughness:material==='metal'?.46:.82,side:material==='vegetation'||material==='metal'?T.DoubleSide:T.FrontSide,flatShading:true,metalness:material==='metal'?.64:0,vertexColors:true}),BUDGET.Ultra.bodies+props.length*REMAINS_PER_PROP);
      if(material==='wood')woodFiber(batch.material);
      batch.frustumCulled=false;batch.count=0;batch.instanceMatrix.setUsage(T.DynamicDrawUsage);this.root.add(batch);
      const debugBatch=new T.InstancedMesh(verts.box,new T.MeshBasicMaterial({wireframe:true,color:0xf6c972}),BUDGET.Ultra.bodies);
      debugBatch.frustumCulled=false;debugBatch.count=0;debugBatch.instanceMatrix.setUsage(T.DynamicDrawUsage);this.debug.add(debugBatch);
      this.debris.push({material,batch,debugBatch,bodies:Array.from({length:BUDGET.Ultra.bodies},()=>({
        active:false, sleeping:false, age:0, life:0, slot:-1, debugSlot:-1, pos:new T.Vector3(), vel:new T.Vector3(),
        scale:new T.Vector3(),rot:new T.Euler(),omega:new T.Vector3(),falls:0,color:new T.Color(), r:0
      }))});
    }
    // Geometry is reused; each slot stores an authored procedural crack pattern and a ground scorch disk.
    for(let i=0;i<BUDGET.Ultra.marks;i++) {
      const group=new T.Group();group.visible=false;this.root.add(group);
      const rs=rng(1834+i*812);
      const ground=buildGroundDamage(rs,i);
      const cracks=new T.Mesh(ground.cracks,new T.MeshBasicMaterial({transparent:true,side:T.DoubleSide,depthWrite:false,vertexColors:true}));
      const glint=new T.LineSegments(ground.glints,new T.LineBasicMaterial({transparent:true,depthWrite:false}));
      const outer=new T.Mesh(ground.terrain,groundReliefMaterial());
      const scorch=new T.Mesh(verts.disk,new T.MeshBasicMaterial({depthWrite:false,transparent:true,opacity:0}));
      scorch.position.y=.0008;scorch.rotation.x=-Math.PI/2;scorch.scale.set(.48,.38,1);
      scorch.renderOrder=2;outer.renderOrder=3;cracks.renderOrder=4;glint.renderOrder=5;
      group.add(scorch,outer,cracks,glint);
      const tile=Array.from({length:8},(_,t)=>{
        const theta=t*Math.PI/4+rs()*.39;
        const r=.35+rs()*.22;
        return {x:Math.cos(theta)*r,z:Math.sin(theta)*r,theta,tilt:.12+rs()*.29,w:.17+rs()*.12,d:.13+rs()*.16,c:[0x5d5361,0x494954,0x6f6370,0x4e4c62][t%4]};
      });
      this.marks.push({group,cracks,glint,outer,scorch,tile,strength:0,life:0,age:0});
    }
    this.setTier(tier);
  }
  setGroundSurface(surface){this.groundSurface=Object.hasOwn(GROUND_SURFACES,surface)?surface:'stone';return this.groundSurface;}
  setCollisionMode(mode) {
    this.collisionMode=mode==='cosmetic'?'cosmetic':'physical';
    for(const a of this.actors){
      a.colliderBroken=a.broken&&this.collisionMode==='physical';
      a.group.visible=a.sh.visible=!a.colliderBroken;
      a.wire.material.color.setHex(a.broken&&(a.colliderBroken)?0xff8b70:0x4be3d0);
    }
    this.flush();return this.collisionMode;
  }
  setRuntimeFracture(on){this.runtimeFracture=!!on;if(!on)this.fracture.reset();}
  setTier(tier) {
    this.tier=Object.hasOwn(BUDGET,tier)?tier:'High';this.config=BUDGET[this.tier];
    if(this.tier!=='Ultra')this.fracture.reset();
    while(this.liveCount()>this.config.bodies) this.evict();
    for(let i=this.config.marks;i<this.marks.length;i++){this.marks[i].life=0;this.marks[i].group.visible=false;}
    this.markCursor%=this.config.marks;
    this.flush();
  }
  setDebug(val) {if(this.debug.visible!==!!val){for(const s of this.debris)for(const b of s.bodies)b.debugSlot=-1;}this.debug.visible=!!val;this.flush();}
  reset() {
    this.t=0;this.n=0;this.accumulator=0;this.markCursor=0;this.breakAlloc=0;this.propDustCursor=0;for(const d of this.propDust)d.age=1;this.fracture.reset();this.tileBatch.count=0;this.surfaceDust.geometry.setDrawRange(0,0);
    for(const a of this.actors){a.broken=false;a.colliderBroken=false;a.damage=0;a.shake=0;a.group.visible=a.sh.visible=true;a.group.rotation.set(0,a.d.ry||0,0);a.wire.material.color.setHex(0x4be3d0);}
    for(const {batch,debugBatch,bodies} of this.debris){for(const b of bodies){b.active=false;b.sleeping=false;}batch.count=debugBatch.count=0;batch.instanceMatrix.needsUpdate=true;}
    for(const m of this.marks){m.life=0;m.group.visible=false;}
  }
  liveCount(){let n=0; for(const s of this.debris)for(const b of s.bodies)if(b.active)n++;return n;}
  evict(){
    let picked=null;let score=-Infinity;
    for(const s of this.debris)for(const b of s.bodies)if(b.active){const p=b.age/b.life+(b.sleeping?1:0);if(p>score){score=p;picked=b;}}
    if(picked)picked.active=false;return !!picked;
  }
  impact(position,{radius=1,strength=1,direction,mark=true,surface=this.groundSurface}={}){
    const breaks=[];let runtimeUsed=false;const rs=rng((++this.n*617)^Math.floor(this.t*173173));
    if(!Number.isFinite(radius)||!Number.isFinite(strength)||radius<=0||strength<=0||
       !Number.isFinite(position?.x)||!Number.isFinite(position?.y)||!Number.isFinite(position?.z))return breaks;
    radius=Math.min(radius,9);strength=Math.min(strength,6);
    if(mark&&strength>=.88)this.mark(position,strength,rs,surface,strength>=1.25,direction);
    for(const a of this.actors){
      if(a.broken)continue;
      const d=a.d,dist=Math.hypot(position.x-d.x,position.z-d.z,Math.max(0,FLOOR-position.y,position.y-(FLOOR+d.height))*.85);
      if(dist>radius+d.radius)continue;
      const power=strength*(.36+.64*Math.max(0,1-Math.max(0,dist-d.radius)/radius));
      if(power<.13)continue;
      a.shake=Math.min(.36,.06+power*.14);
      a.damage+=power;
      if(a.damage>=a.threshold){
        a.broken=true;a.colliderBroken=this.collisionMode==='physical';
        a.group.visible=a.sh.visible=!a.colliderBroken;
        if(a.colliderBroken)a.wire.material.color.setHex(0xff8b70);
        let convexShards=0;
        if(a.colliderBroken&&this.tier==='Ultra'&&this.runtimeFracture&&!runtimeUsed&&d.material==='stone'&&power>=2.55){
          // One native cut job per impact, with a time guard and fixed global pool.
          runtimeUsed=true;convexShards=this.fracture.start(d,position,direction,power,rs,FLOOR);
          while(this.liveCount()+this.fracture.liveCount()>this.config.bodies&&this.evict()){}

        }
        this.breakProp(a,position,direction,power,rs,convexShards);
        this.breakAlloc++;
        breaks.push({id:d.id,material:d.material,position:new T.Vector3(d.x,FLOOR+d.height*.36,d.z),strength:power,colliderRemoved:a.colliderBroken,convexShards});
      }
    }
    return breaks;
  }
  mark(position,strength,rs,surface=this.groundSurface,emitRubble=false,direction=null){
    const m=this.marks[this.markCursor];this.markCursor=(this.markCursor+1)%this.config.marks;
    const profile=GROUND_SURFACES[surface]||GROUND_SURFACES.stone;
    m.age=0;m.strength=strength;m.profile=profile;m.surface=Object.hasOwn(GROUND_SURFACES,surface)?surface:'stone';
    m.life=strength>=1.46?Infinity:this.config.life*1.65;m.group.visible=true;
    m.group.position.set(position.x,FLOOR+.006+(this.markCursor%3)*.0007,position.z);
    const random=rs();m.group.rotation.y=direction&&Math.hypot(direction.x,direction.z)>.1?Math.atan2(-direction.z,direction.x)+(random-.5)*.56:random*Math.PI*2;
    const impactRadius=Math.max(.32,Math.min(1.93,.25+strength*.34));
    m.group.scale.set(impactRadius,impactRadius,impactRadius*(m.surface==='sand'?1.16:m.surface==='ice'?.93:1));
    m.cracks.material.color.setHex(profile.mark);m.glint.material.color.setHex(profile.edge);
    m.outer.material.color.setHex(profile.rim);m.outer.scale.y=profile.relief;
    m.scorch.material.color.setHex(profile.mark);
    this.fadeMark(m,1);
    m.dust=emitRubble;
    if(emitRubble)this.groundRubble(m,rs);
    return m;
  }
  fadeMark(m,f){
    const profile=m.profile||GROUND_SURFACES.stone;
    m.cracks.material.opacity=f*.92*profile.crack;
    m.glint.material.opacity=f*(.32+.25*Math.exp(-3*m.age))*profile.crack;
    m.outer.material.opacity=f*(.68+.20*Math.exp(-2*m.age))*Math.min(1,m.strength*.63);
    m.scorch.material.opacity=f*(.16+Math.min(.20,m.strength*.047));
  }
  claim(storage){
    if(this.liveCount()+this.fracture.liveCount()>=this.config.bodies&&!this.evict())return;
    return storage.bodies.find(b=>!b.active);
  }
  groundRubble(m,rs){
    const p=m.profile,storage=this.debris.find(s=>s.material==='stone');
    const amount=Math.round(this.config.spawn*(.32+p.chip*.40));
    for(let i=0;i<amount;i++){
      const b=this.claim(storage);if(!b)return;
      const a=rs()*Math.PI*2,r=.055+rs()*.21;const dx=Math.cos(a),dz=Math.sin(a);const w=(.025+rs()*.058)*p.chip;
      b.active=true;b.sleeping=false;b.slot=b.debugSlot=-1;b.falls=b.age=0;b.life=this.config.life*(.49+rs()*.34);b.r=Math.max(.012,w*.35);
      b.scale.set(w*(.87+rs()*.25),w*(.41+rs()*.49),w*(.69+rs()*.34));
      b.pos.set(m.group.position.x+dx*r,FLOOR+b.r+.012,m.group.position.z+dz*r);
      const push=(.28+rs()*1.02)*Math.min(2,m.strength*.8);
      b.vel.set(dx*push,.34+rs()*1.05*p.relief,dz*push);
      b.rot.set(rs()*6,rs()*6,rs()*6);b.omega.set((rs()-.5)*5,(rs()-.5)*6,(rs()-.5)*5);
      b.color.setHex(p.debris).multiplyScalar(.73+rs()*.57);
    }
  }
  breakProp(a,hit,direction,power,rs,convexShards=0){
    const d=a.d,p=PHYSICS[d.material],storage=this.debris.find(s=>s.material===d.material);
    const away=new T.Vector3(d.x-hit.x,0,d.z-hit.z);
    if(away.lengthSq()<.01){if(direction)away.set(direction.x,0,direction.z);if(away.lengthSq()<.01)away.set(d.x<0?-1:1,0,.28);}
    away.normalize();
    const dust=this.propDust[this.propDustCursor++%this.propDust.length];
    Object.assign(dust,{age:0,x:d.x,z:d.z,y:FLOOR+Math.min(.16,d.height*.16),angle:Math.atan2(away.z,away.x),strength:Math.min(power,4),profile:PROP_DUST[d.material]});
    const spawn=Math.max(3,Math.round(this.config.spawn*(d.kind==='wall'||d.kind==='tree'?1.2:1))-convexShards);
    for(let i=0;i<spawn;i++){
      const b=this.claim(storage);if(!b)break;
      const theta=rs()*Math.PI*2,k=rs()*d.radius*.81, width=.06+rs()*.13;
      let x=width,y=width,z=width;
      if(d.material==='wood'){const sliver=i%3!==0;x=width*(sliver?.36:1.38);y=.22+rs()*(sliver?.61:.43);z=width*(sliver?.24:.43);}
      if(d.material==='metal'){const shell=i%4===0;x=.14+rs()*(shell?.42:.19);y=width*(shell?.84:.43);z=.13+rs()*(shell?.40:.15);}
      if(d.material==='stone'){const slab=i%4===0;x*=slab?2.29:1.34;y*=slab?.53:1.40;z*=slab?1.89:1.16;}
      if(d.material==='vegetation'){x*=1.66;y*=.57;z*=1.58;if(i%5===0){y*=2;x*=1.8;z*=.27;}}
      b.active=true;b.sleeping=false;b.slot=-1;b.debugSlot=-1;b.falls=0;b.age=0;b.life=this.config.life*(.79+rs()*.21);b.scale.set(x,y,z);b.r=Math.max(.036,Math.min(.16,Math.max(x,y,z)*.32));
      b.pos.set(d.x+Math.cos(theta)*k,FLOOR+Math.max(b.r,(d.kind==='pillar'?.18+.82*i/spawn:.08+rs()*.81)*d.height),d.z+Math.sin(theta)*k);
      const s=(.49+rs()*1.35)*(1+Math.min(3,power)*.38)*p.spread;
      b.vel.set(away.x*s+Math.cos(theta)*.94,.83+rs()*2.24+(power*.21)+(i<3?.49:0),away.z*s+Math.sin(theta)*.94);
      b.rot.set(rs()*6,rs()*6,rs()*6);b.omega.set((rs()-.5)*p.spin,(rs()-.5)*p.spin,(rs()-.5)*p.spin);
      if(d.kind==='pillar'&&i<Math.min(4,spawn)){
        b.pos.set(d.x+away.x*i*.035,FLOOR+d.height*(.21+i*.19),d.z+away.z*i*.035);
        b.scale.set(d.radius*(.43+rs()*.23),d.height*(.23+rs()*.15),d.radius*(.41+rs()*.17));
        b.r=Math.min(.18,d.radius*.37);b.vel.set(away.x*(.39+i*.28),.18+i*.18,away.z*(.39+i*.28));
        b.rot.set(0,rs()*6,.08*i);b.omega.set(away.z*(2+i*.22),.3,-away.x*(2+i*.22));
      }
      b.color.setHex(p.colors[i%p.colors.length]).multiplyScalar(.86+rs()*.27);
    }
    this.flush();
  }
  update(dt) {
    if(!Number.isFinite(dt)||dt<=0)return;
    this.accumulator+=Math.min(.15,dt);
    while(this.accumulator>=this.simStep){this.step(this.simStep);this.accumulator-=this.simStep;}
    this.flush();
  }
  step(dt) {
    this.t+=dt;this.fracture.update(dt,FLOOR);for(const puff of this.propDust)if(puff.age<1)puff.age+=dt;
    for(const a of this.actors)if(!a.colliderBroken){
      a.shake=Math.max(0,a.shake-dt*1.27);
      const a1=a.shake*.105;
      a.group.rotation.x=Math.sin(this.t*54)*a1;a.group.rotation.z=Math.cos(this.t*60)*a1;
      for(const w of a.wind){w.obj.rotation.z=w.z+Math.sin(this.t*1.62+w.phase)*(.022+a.shake*.28);w.obj.rotation.x=w.x+Math.cos(this.t*1.9+w.phase)*(.021+a.shake*.065);}
    }
    for(const {material,bodies} of this.debris) {
      const p=PHYSICS[material];
      for(const b of bodies) if(b.active) {
        b.age+=dt;
        if(b.age>=b.life){b.active=false;continue;}
        if(b.sleeping)continue;
        b.vel.y-=((material==='vegetation')?7.6:10.3)*dt;
        b.pos.addScaledVector(b.vel,dt);b.rot.x+=b.omega.x*dt;b.rot.y+=b.omega.y*dt;b.rot.z+=b.omega.z*dt;
        if(b.pos.y<FLOOR+b.r){b.pos.y=FLOOR+b.r;
          if(b.vel.y<0){b.vel.y=-b.vel.y*p.bounce;b.vel.x*=p.drag;b.vel.z*=p.drag;b.omega.multiplyScalar(p.drag);b.falls++;}
          if(b.falls>2&&b.vel.y<.35&&Math.abs(b.vel.x)+Math.abs(b.vel.z)<.62)b.sleeping=true;
        }
      }
    }
    for(const m of this.marks)if(m.life){
      m.age+=dt;
      if(m.age>=m.life){m.group.visible=false;m.life=0;continue;}
      const f=Math.min(1,(m.life-m.age)/1.1);
      this.fadeMark(m,f);
    }
  }
  flushTiles(){
    let count=0;
    for(const m of this.marks){
      if(!m.life||m.strength<1.12||!m.group.visible||m.group.parent?.visible===false)continue;
      const amount=Math.round((this.tier==='Ultra'?8:this.tier==='High'?5:0)*(m.profile?.chip??1));
      const s=m.group.scale.x, angle=m.group.rotation.y, c=Math.cos(angle),n=Math.sin(angle);
      const fade=Math.min(1,(m.life-m.age)/.34);
      const lift=Math.min(1,m.age/.065)*Math.exp(-Math.max(0,m.age-.063)*3.3);
      for(let i=0;i<amount;i++){
        const t=m.tile[i],ox=t.x*c+t.z*n,oz=-t.x*n+t.z*c;
        this.temp.position.set(m.group.position.x+ox*s*(.82+lift*.31),FLOOR+.028+Math.min(.035,m.strength*.009)+(.057+Math.min(.12,m.strength*.021))*lift,m.group.position.z+oz*s*(.82+lift*.31));
        this.temp.rotation.set(Math.cos(t.theta)*t.tilt*(.65+lift),angle+t.theta,Math.sin(t.theta)*t.tilt*(.57+lift*.7));
        this.temp.scale.set(t.w*s*fade,(m.surface==='ice'?.068:m.surface==='sand'?.045:.101)*s*fade,t.d*s*fade);this.temp.updateMatrix();
        this.tileBatch.setMatrixAt(count,this.temp.matrix);
        this.tileBatch.setColorAt(count,this.tileColor.setHex(m.profile?.debris??t.c).multiplyScalar(.76+i%4*.11));
        count++;
      }
    }
    this.tileBatch.count=count;
    if(count){this.tileBatch.instanceMatrix.needsUpdate=true;this.tileBatch.instanceColor.needsUpdate=true;}
  }
  flushDust(){
    let n=0;
    const g=this.surfaceDust.geometry,p=g.getAttribute('position'),c=g.getAttribute('vTint'),d=g.getAttribute('dust');
    const max=this.tier==='Ultra'?6:this.tier==='High'?4:2;
    for(const m of this.marks){
      if(!m.dust||!m.life||!m.group.visible||m.age>.57||m.group.parent?.visible===false)continue;
      const t=m.age/.57,s=Math.max(.6,m.group.scale.x);this.tileColor.setHex(m.profile.dust);
      const size=m.surface==='sand'?1.35:m.surface==='ice'?.66:1;
      for(let i=0;i<max;i++){
        const a=i*2.39996+m.group.rotation.y, dist=s*(.095+t*(.45+i*.045));
        p.setXYZ(n,m.group.position.x+Math.cos(a)*dist,FLOOR+.053+t*(.24+i%3*.038),m.group.position.z+Math.sin(a)*dist);
        c.setXYZ(n,this.tileColor.r,this.tileColor.g,this.tileColor.b);
        d.setXY(n++,s*size*(.085+t*.21),Math.min(1,t*8)*(1-t)**1.7*.48*size);
      }
    }
    for(const puff of this.propDust){
      if(puff.age>.72||n>=p.count)continue;
      const t=puff.age/.72,profile=puff.profile;this.tileColor.setHex(profile.color);
      for(let i=0;i<max&&n<p.count;i++){
        const a=puff.angle+(i-(max-1)*.5)*.67, dist=profile.span*(.04+t*(.24+i*.09)+puff.strength*.08);
        p.setXYZ(n,puff.x+Math.cos(a)*dist,puff.y+t*(.24+i%3*.055),puff.z+Math.sin(a)*dist);
        c.setXYZ(n,this.tileColor.r,this.tileColor.g,this.tileColor.b);
        d.setXY(n++,profile.billow*(.095+t*.24+.035*puff.strength),Math.min(1,t*9)*(1-t)**1.65*.46*profile.billow);
      }
    }
    if(n)p.needsUpdate=c.needsUpdate=d.needsUpdate=true;
    g.setDrawRange(0,n);return n;
  }
  flush() {
    this.flushTiles();this.flushDust();
    for(const {material,batch,debugBatch,bodies} of this.debris){
      let i=0,moved=false,newColor=false,showDebug=false;
      for(const b of bodies)if(b.active){
        const f=Math.min(1,(b.life-b.age)/.53);
        const changed=b.slot!==i;
        if(changed||!b.sleeping||f<1){
          this.temp.position.copy(b.pos);this.temp.rotation.copy(b.rot);this.temp.scale.copy(b.scale).multiplyScalar(f);
          this.temp.updateMatrix();batch.setMatrixAt(i,this.temp.matrix);moved=true;
        }
        if(changed){batch.setColorAt(i,b.color);newColor=true;}
        if(this.debug.visible&&(b.debugSlot!==i||!b.sleeping)){
          this.temp.position.copy(b.pos);this.temp.rotation.set(0,0,0);this.temp.scale.setScalar(b.r*2);
          this.temp.updateMatrix();debugBatch.setMatrixAt(i,this.temp.matrix);b.debugSlot=i;showDebug=true;
        }
        b.slot=i;i++;
      }
      // Blend non-interactive remnants into the existing material draw. They
      // persist after the dynamic fragments expire and clear on arena reset.
      const flying=i;
      for(const a of this.actors)if(a.colliderBroken&&a.d.material===material){
        for(const r of a.remains){
          this.temp.position.copy(r.pos);this.temp.rotation.copy(r.rot);this.temp.scale.copy(r.size);
          this.temp.updateMatrix();batch.setMatrixAt(i,this.temp.matrix);batch.setColorAt(i++,r.color);
          moved=newColor=true;
        }
      }
      if(moved)batch.instanceMatrix.needsUpdate=true;
      if(newColor&&batch.instanceColor)batch.instanceColor.needsUpdate=true;
      if(showDebug)debugBatch.instanceMatrix.needsUpdate=true;
      batch.count=i;debugBatch.count=this.debug.visible?flying:0;
    }
  }
  stats(){
    let awake=0,sleeping=0;
    for(const {bodies} of this.debris)for(const b of bodies)if(b.active){if(b.sleeping)sleeping++;else awake++;}
    const f=this.fracture.stats(),nativeAwake=this.fracture.bodies.filter(b=>b.life>0&&b.awake).length;
    return {props:this.actors.length,broken:this.actors.filter(a=>a.broken).length,physicalBreaks:this.actors.filter(a=>a.colliderBroken).length,activeBodies:awake+sleeping+f.live,prefracturedBodies:awake+sleeping,awakeBodies:awake+nativeAwake,sleepingBodies:sleeping+f.live-nativeAwake,maxBodies:this.config.bodies,groundMarks:this.marks.filter(m=>m.life>0).length,persistentMarks:this.marks.filter(m=>m.life===Infinity).length,persistentRemnants:this.actors.reduce((n,a)=>n+(a.colliderBroken?a.remains.length:0),0),displacedTiles:this.tileBatch.count,surfaceDust:this.surfaceDust.geometry.drawRange.count,fracture:f,destructionMode:this.collisionMode};
  }
}
