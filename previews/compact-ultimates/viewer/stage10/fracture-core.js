import * as T from 'three';
import {ConvexGeometry} from './vendor/ConvexGeometry.js';
import {ConvexObjectBreaker} from './vendor/ConvexObjectBreaker.js';

const MAX_CUT=5, MAX_ACTIVE=12, MAX_VERTS=144;
const nativeSplitter=new ConvexObjectBreaker(.11,1e-5);
const vzero=new T.Vector3();
// Vertex-painted break faces stay visible under both lighting tiers. The
// authored hulls reuse these attributes for every pooled instance.
function shade(g,type,seed=756){
 const p=g.getAttribute('position'),n=g.getAttribute('normal');
 const data=new Float32Array(p.count*3),rs=seeded(seed);
 for(let i=0;i<p.count;i+=3){
   const y=(p.getY(i)+p.getY(i+1)+p.getY(i+2))/3;
   const ny=Math.abs(n?.getY(i)??0), nx=Math.abs(n?.getX(i)??0);
   const mineral=.82+.18*rs();
   let q;
   if(type==='wood')q=ny>.63?[1.23,.97,.69]:nx>.8?[.86,.66,.55]:[1.08,.83,.64];
   else if(type==='metal')q=ny>.61?[1.16,1.2,1.23]:[.70,.77,.82];
   else if(type==='vegetation')q=y>.065?[1.15,.92,1.01]:[.72,.50,.59];
   else q=y>.13?[.95,.91,.92]:[.61,.63,.73];
   for(let j=0;j<3;j++)for(let k=0;k<3;k++)data[(i+j)*3+k]=q[k]*mineral;
 }
 g.setAttribute('color',new T.BufferAttribute(data,3));return g;
}
const exportStats={maxCutsPerEvent:MAX_CUT,maxLiveFragments:MAX_ACTIVE,maxVerticesPerCheckedCut:MAX_VERTS,softCutBudgetMs:3.4};

const seeded=(seed)=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
function slabGeometry(){
 const p=[];
 for(const y of [-.44,-.08,.5])for(let i=0;i<8;i++){
  const a=i*Math.PI/4+(y>.1?.11:y<-.3?.31:.18);
  const radius=[.52,.54,.44,.50,.53,.46,.57,.40][i]*(y>.1?.83:y<-.3?.72:1);
  p.push(new T.Vector3(radius*Math.cos(a),y+((i*3)%5)*.041,radius*Math.sin(a)));
 }
 return new ConvexGeometry(p);
}
export function authoredFragments(){
 const p=[
  [-.34,-.51,-.26],[.45,-.41,-.42],[.51,-.02,-.11],[.24,.24,-.44],[-.15,.68,-.18],
  [-.42,-.19,-.45],[-.31,-.49,.20],[.38,-.33,.37],[.27,.08,.48],[-.04,.33,.28],[-.28,.49,.14],[-.49,.13,.40]
 ];
 const wood=new ConvexGeometry(p.map(([x,y,z])=>new T.Vector3(x,y,z)));
 // Torn and sharply folded plate ribbon, not another solid rock proxy.
 const metalp=[], rows=[[-.52,-.29],[-.29,.0],[.04,.07],[.29,.24],[.48,.14]];
 for(const [i,[x,y]] of rows.entries()){
  const z0=[-.22,-.43,-.49,-.41,-.33][i],z1=[.42,.47,.36,.51,.23][i];
  metalp.push([x,y+z0*x*.3,z0],[x,y+z1*x*.3,z1]);
 }
 const mp=[];
 for(let k=0;k<4;k++){
   const a=metalp[k*2],b=metalp[k*2+1],c=metalp[k*2+2],d=metalp[k*2+3];
   mp.push(...a,...b,...c,...b,...d,...c);
 }
 const metal=new T.BufferGeometry();metal.setAttribute('position',new T.Float32BufferAttribute(mp,3));metal.computeVertexNormals();
 // Tapered leaf and branch section with a distinct central crease.
 const leaf=new T.BufferGeometry();
 const Q=[[-.50,0,0],[-.21,.075,-.23],[.16,.11,-.26],[.52,.16,0],[.12,.042,.25],[-.22,-.05,.17]],c=[0,.18,.015], lp=[];
 for(let i=0;i<Q.length;i++)lp.push(...Q[i],...Q[(i+1)%Q.length],...c);
 leaf.setAttribute('position',new T.Float32BufferAttribute(lp,3));leaf.computeVertexNormals();
 return {wood:shade(wood,'wood'),stone:shade(slabGeometry(),'stone'),metal:shade(metal,'metal'),vegetation:shade(leaf,'vegetation')};
}
function convexProxy(kind){
 if(kind==='wall') return new T.BoxGeometry(1.31,.79,.26).translate(0,-.06,0);
 if(kind==='pillar') return new T.CylinderGeometry(.29,.355,1.19,6,1).translate(0,.05,0);
 const p=[];
 for(let i=0;i<6;i++){
  const a=i*Math.PI/3;const r=.34+(i%3)*.035;
  p.push(new T.Vector3(Math.cos(a)*r,-.16+(i%2)*.030,Math.sin(a)*r*.83));
  if(i%2===0)p.push(new T.Vector3(Math.cos(a+.35)*r*.73,.174+(i%2)*.044,Math.sin(a+.35)*r*.68));
 }
 p.push(new T.Vector3(.01,-.27,.06),new T.Vector3(-.061,.25,-.06));
 return new ConvexGeometry(p);
}
export function splitConvex(kind='boulder',{seed=744,impactX=.04,impactZ=-.13,deadline=Infinity}={}){
 const rs=seeded(seed), geom=convexProxy(kind), mat=null, engine=nativeSplitter;
 const started=performance.now();
 const original=new T.Mesh(geom,mat);engine.prepareBreakableObject(original,1,vzero,vzero,true);
 const pieces=[original];let attempts=0;
 const impulse=new T.Vector3(impactX,0,impactZ);
 if(impulse.lengthSq()<.001)impulse.set(.22,0,.35);
 impulse.normalize();
 for(let cut=0;cut<MAX_CUT;cut++){
  if(cut>0&&pieces.length>1&&performance.now()-started>deadline)break;
  for(const el of pieces)el.geometry.computeBoundingBox();
  pieces.sort((a,b)=>b.geometry.boundingBox.getSize(new T.Vector3()).lengthSq()-a.geometry.boundingBox.getSize(new T.Vector3()).lengthSq());
  const t=pieces.findIndex(m=>{const s=m.geometry.boundingBox.getSize(new T.Vector3());return m.userData.breakable&&m.geometry.attributes.position.count<=MAX_VERTS&&Math.max(s.x,s.y,s.z)>.20});
  if(t<0)break;
  const src=pieces[t], scaleBias=(cut%3===1?.82:.14), side=(cut&1)?1:-1;
  const axis=new T.Vector3(impulse.x+(rs()-.5)*2.4,(rs()-.5)*1.8+scaleBias,impulse.z*side+(rs()-.5)*2.2).normalize();
  const center=src.geometry.boundingBox.getCenter(new T.Vector3()).add(src.position).addScaledVector(axis,(rs()-.5)*.061);
  const plane=new T.Plane().setFromNormalAndCoplanarPoint(axis,center);const out={object1:null,object2:null};attempts++;
  try{
   engine.cutByPlane(src,plane,out);
   const shards=[out.object1,out.object2];
   const valid=shards.every(m=>m&&m.geometry.attributes.position.count>=12&&m.geometry.attributes.position.count<=MAX_VERTS&&m.geometry.attributes.position.array.every(Number.isFinite));
   if(!valid){for(const m of shards)m?.geometry.dispose();src.userData.breakable=false;continue;}
   pieces.splice(t,1,...shards);src.geometry.dispose();
  }catch{
   out.object1?.geometry.dispose();out.object2?.geometry.dispose();src.userData.breakable=false;
  }
 }
 if(pieces.length<2){for(const m of pieces)m.geometry.dispose();return {pieces:[],attempts};}
 return {pieces,attempts};
}
// Exact exposed convex-vertex support avoids sinking or hovering as large
// pieces settle. Only the bounded native pool uses this; small debris keeps
// its original cheap radius approximation.
function lowerPoint(b){
 const c=b.support;
 if(!c)return -b.baseR;
 const q=b.m.quaternion, x=q.x,y=q.y,z=q.z,w=q.w;
 const a=2*(x*y+w*z), h=1-2*(x*x+z*z), k=2*(y*z-w*x);
 let low=Infinity;
 for(let i=0;i<c.length;i+=3)low=Math.min(low,a*c[i]+h*c[i+1]+k*c[i+2]);
 return low*b.scale;
}
export class BoundedFracture {
 constructor(parent){
  this.root=new T.Group();this.root.name='Bounded Ultra-only native convex chips';
  parent.add(this.root);
  this.sharedMaterial=new T.MeshStandardMaterial({color:0xbba6b2,roughness:.89,flatShading:true,vertexColors:true});
  this.events=0;this.skipped=0;this.cuts=0;this.maxMs=0;this.collisions=0;this.cooldown=0;this.scratch={delta:new T.Vector3(),rel:new T.Vector3()};
  this.bodies=Array.from({length:MAX_ACTIVE},()=>{
   const m=new T.Mesh(undefined,this.sharedMaterial);m.visible=false;this.root.add(m);
   return {m,p:new T.Vector3(),v:new T.Vector3(),spin:new T.Vector3(),age:0,r:0,baseR:0,life:0,awake:false,bounces:0,geometry:null,support:null};
  });
 }
 start(d,contact,dir,power,rs,floor=-.021){
  const active=this.bodies.reduce((n,b)=>b.life>0?n+1:n,0);
  if(this.cooldown>0||active>MAX_ACTIVE-6){this.skipped++;return 0;}
  const begin=performance.now();
  const local=new T.Vector3(contact.x-d.x,0,contact.z-d.z).applyAxisAngle(new T.Vector3(0,1,0),-(d.ry||0));
  const out=splitConvex(d.kind,{impactX:local.x,impactZ:local.z,seed:Math.floor(rs()*1e7),deadline:3.4});
  this.cuts+=out.attempts;
  this.maxMs=Math.max(this.maxMs,performance.now()-begin);
  if(!out.pieces.length){this.skipped++;return 0;}
  const available=this.bodies.filter(v=>!v.life);
  let added=0;
  const backward=dir?.clone?.()??new T.Vector3(-local.x,0,-local.z);
  backward.y=0;if(backward.lengthSq()<.01)backward.set(.7,0,.3);backward.normalize();
  const yawAxis=new T.Vector3(0,1,0);
  for(let i=0;i<out.pieces.length;i++){
   const src=out.pieces[i],b=available[i];
   if(!b){src.geometry.dispose();continue;}
   b.geometry=shade(src.geometry,'stone',687+i*11);b.m.geometry=b.geometry;b.geometry.computeBoundingBox();
   const sz=b.geometry.boundingBox.getSize(new T.Vector3()),radXZ=Math.max(sz.x,sz.z)*.42*d.scale;
   b.r=Math.max(.061,Math.min(.24,radXZ));b.baseR=Math.max(.054,Math.min(.41,sz.y*.49*d.scale));
   const off=src.position.clone().multiplyScalar(d.scale).applyAxisAngle(yawAxis,d.ry||0);
   const height=d.kind==='pillar'?.77:d.kind==='wall'?.54:.335;
   b.p.set(d.x+off.x,floor+Math.max(b.baseR,off.y+height*d.scale),d.z+off.z);
   const lateral=.77+rs()*.65;
   const push=.8+power*.23;
   b.v.set(backward.x*push+off.x*lateral+((rs()-.5)*.71),.91+rs()*1.51+(i%2)*.31,backward.z*push+off.z*lateral+((rs()-.5)*.71));
   b.spin.set((rs()-.5)*4.7,(rs()-.5)*4.7,(rs()-.5)*4.7);
   b.m.rotation.set(0,d.ry||0,0);b.m.position.copy(b.p);b.m.scale.setScalar(d.scale);
   b.scale=d.scale;b.support=b.geometry.getAttribute('position').array;b.p.y=Math.max(b.p.y,floor-lowerPoint(b));b.m.position.copy(b.p);b.age=0;b.bounces=0;b.life=3.9;b.awake=true;b.m.visible=true;added++;
  }
  if(added){this.cooldown=.28;this.events++;}
  return added;
 }
 update(dt,floor){
  this.cooldown=Math.max(0,this.cooldown-dt);
  for(const b of this.bodies){
   if(!b.life)continue;b.age+=dt;
   if(b.age>=b.life){this.recycle(b);continue;}
   if(!b.awake)continue;
   b.v.y-=10.9*dt;b.p.addScaledVector(b.v,dt);
   b.m.rotation.x+=dt*b.spin.x;b.m.rotation.y+=dt*b.spin.y;b.m.rotation.z+=dt*b.spin.z;
   const ground=floor-lowerPoint(b)+.0006;
   if(b.p.y<ground){
    b.p.y=ground;
    if(b.v.y<0){b.v.y=-b.v.y*.28;b.v.x*=.64;b.v.z*=.64;b.spin.multiplyScalar(.64);b.bounces++;}
    if(b.bounces>=3&&b.v.lengthSq()<.16){b.awake=false;b.v.set(0,0,0);}
   }
  }
  // Only awake, native stone pieces have a bounded sibling collision pass.
  const {delta,rel}=this.scratch;
  for(let i=0;i<this.bodies.length;i++){
   const a=this.bodies[i];if(!a.life||!a.awake)continue;
   for(let j=i+1;j<this.bodies.length;j++){
    const b=this.bodies[j];if(!b.life||!b.awake||a.age<.055||b.age<.055)continue;
    delta.subVectors(a.p,b.p);const l=delta.length(),r=a.r+b.r;
    if(l<1e-5||l>=r)continue; delta.multiplyScalar(1/l);
    const v=rel.subVectors(a.v,b.v).dot(delta);
    const sep=Math.min(.028,(r-l)*.5);
    a.p.addScaledVector(delta,sep);b.p.addScaledVector(delta,-sep);
    if(v<-.18){const jolt=Math.min(2.6,-v*.63);a.v.addScaledVector(delta,jolt);b.v.addScaledVector(delta,-jolt);this.collisions++;}
   }
  }
  for(const b of this.bodies)if(b.life){
   b.p.y=Math.max(b.p.y,floor-lowerPoint(b)+.0006);
   b.m.position.copy(b.p);const fade=Math.min(1,(b.life-b.age)/.53);
   b.m.scale.setScalar(b.scale*fade);
  }
 }
 recycle(b){b.life=0;b.awake=false;b.m.visible=false;b.geometry?.dispose();b.geometry=null;b.support=null;}
 liveCount(){let count=0;for(const b of this.bodies)if(b.life>0)count++;return count;}
 reset(){for(const b of this.bodies)this.recycle(b);this.events=this.skipped=this.cuts=this.maxMs=this.cooldown=this.collisions=0;}
 stats(){return {...exportStats,events:this.events,skipped:this.skipped,cuts:this.cuts,maxMs:this.maxMs,collisions:this.collisions,live:this.bodies.filter(x=>x.life>0).length};}
}
