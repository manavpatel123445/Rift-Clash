import * as T from 'three';

// Isolated training physics: geometry proxies only; no damage, stats, I/O, or live mod.
const FLOOR=-.021, EPS=1e-6, SKIN=.0015;
export const BODY_RADIUS=.24;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const finite=(n,alt=0)=>Number.isFinite(n)?n:alt;
const valid=(v)=>v&&Number.isFinite(v.x)&&Number.isFinite(v.z);
const overlaps=(lo,hi,s)=>hi>s.y+EPS && lo<s.y+s.height-EPS;
const setOf=(v)=>v==null?new Set():typeof v==='string'?new Set([v]):v instanceof Set?v:new Set(v);
const circle=(id,x,z,r,y,height,kind='wall')=>({id,x,z,r,y,height,kind,shape:'circle',a:0});
const rect=(id,x,z,hx,hz,y,height,a=0,kind='wall')=>({id,x,z,hx,hz,y,height,kind,shape:'rect',a});
const rot=(x,z,a)=>({x:Math.cos(a)*x-Math.sin(a)*z,z:Math.sin(a)*x+Math.cos(a)*z});
function local(s,x,z){return rot(x-s.x,z-s.z,s.a);}
function worldNormal(s,x,z){return rot(x,z,-s.a);}
function shapeFor(d){
 const sc=d.scale??1, a=d.ry??0, h=d.height;
 switch(d.kind){
 case 'crate':return rect(d.id,d.x,d.z,.447*sc,.451*sc,FLOOR,h,a,'prop');
 case 'pillar':return rect(d.id,d.x,d.z,.435*sc,.435*sc,FLOOR,h,a,'prop');
 case 'wall':return rect(d.id,d.x,d.z,.665*sc,.185*sc,FLOOR,Math.min(h,.95*sc),a,'prop');
 case 'tree':return circle(d.id,d.x,d.z,.183*sc,FLOOR,h,'prop');
 case 'dummy':return circle(d.id,d.x,d.z,.325*sc,FLOOR,h,'prop');
 default:return circle(d.id,d.x,d.z,d.radius,FLOOR,h,'prop');
 }
}
function penetration(s,x,z,r){
 const p=local(s,x,z);
 if(s.shape==='circle'){
  const bound=r+s.r,d=Math.hypot(p.x,p.z);
  if(d>=bound-EPS)return null;
  return {n:worldNormal(s,d>EPS?p.x/d:1,d>EPS?p.z/d:0),amount:bound-d};
 }
 const cx=clamp(p.x,-s.hx,s.hx),cz=clamp(p.z,-s.hz,s.hz),dx=p.x-cx,dz=p.z-cz,d=Math.hypot(dx,dz);
 if(d>EPS)return d<r-EPS?{n:worldNormal(s,dx/d,dz/d),amount:r-d}:null;
 const ox=s.hx-Math.abs(p.x),oz=s.hz-Math.abs(p.z);
 return ox<oz?{n:worldNormal(s,Math.sign(p.x)||1,0),amount:ox+r}:{n:worldNormal(s,0,Math.sign(p.z)||1),amount:oz+r};
}
function timeDisk(x,z,dx,dz,r){
 const aa=dx*dx+dz*dz, bb=x*dx+z*dz, cc=x*x+z*z-r*r;
 if(aa<EPS*EPS||bb>=0)return null;
 const dd=bb*bb-aa*cc;if(dd<0)return null;
 const t=(-bb-Math.sqrt(dd))/aa;
 return t>=-EPS&&t<=1+EPS?clamp(t,0,1):null;
}
function sweep(s,x,z,dx,dz,r){
 const p=local(s,x,z), v=rot(dx,dz,s.a);
 let best=null;
 const keep=(t,nx,nz)=>{if(t!==null&&t>=-EPS&&t<=1+EPS&&(v.x*nx+v.z*nz)<-EPS&&(!best||t<best.t)){best={t:clamp(t,0,1),n:worldNormal(s,nx,nz)};}};
 if(s.shape==='circle'){
  const rr=s.r+r,t=timeDisk(p.x,p.z,v.x,v.z,rr);
  if(t!==null)keep(t,(p.x+t*v.x)/rr,(p.z+t*v.z)/rr);
 }else{
  for(const sign of [-1,1]){
   if(sign*v.x<-EPS){const t=(sign*(s.hx+r)-p.x)/v.x;if(Math.abs(p.z+t*v.z)<=s.hz+EPS)keep(t,sign,0);}
   if(sign*v.z<-EPS){const t=(sign*(s.hz+r)-p.z)/v.z;if(Math.abs(p.x+t*v.x)<=s.hx+EPS)keep(t,0,sign);}
  }
  if(r>EPS)for(const a of [-1,1])for(const b of [-1,1]){
   const cx=s.hx*a,cz=s.hz*b,k=timeDisk(p.x-cx,p.z-cz,v.x,v.z,r);
   if(k===null)continue;
   const x=p.x+k*v.x-cx,z=p.z+k*v.z-cz;
   if(a*x>=-EPS&&b*z>=-EPS)keep(k,x/r,z/r);
  }
 }
 return best;
}
function slab(ay,by,lo,hi){
 const dy=by-ay;
 if(Math.abs(dy)<EPS)return ay>=lo&&ay<=hi?[0,1]:null;
 const u=(lo-ay)/dy,v=(hi-ay)/dy,enter=Math.max(0,Math.min(u,v)),exit=Math.min(1,Math.max(u,v));
 return enter<=exit?[enter,exit]:null;
}
function point(a,b,t){return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t};}
function propStrike(a,b,r,s){
 const win=slab(a.y,b.y,s.y-r,s.y+s.height+r);
 if(!win)return null;
 const [u,v]=win,q=point(a,b,u),w=point(a,b,v);
 if(penetration(s,q.x,q.z,r+EPS))return u;
 const h=sweep(s,q.x,q.z,w.x-q.x,w.z-q.z,r);
 return h?u+h.t*(v-u):null;
}
function quadraticFirst(qx,qy,qz,dx,dy,dz,range){
 const [min,max]=range,A=dx*dx+dy*dy+dz*dz,B=qx*dx+qy*dy+qz*dz,C=qx*qx+qy*qy+qz*qz-1;
 if((A*min+2*B)*min+C<=EPS)return min;
 if(A<EPS*EPS)return null;
 const disc=B*B-A*C;if(disc<0)return null;
 const u=(-B-Math.sqrt(disc))/A;return u>=min-EPS&&u<=max+EPS?clamp(u,min,max):null;
}
function hurtStrike(a,b,c,r){
 const sa=local(c,a.x,a.z),sb=local(c,b.x,b.z),x=sa.x,z=sa.z,y=a.y-c.y,x1=sb.x,z1=sb.z,y1=b.y-c.y;
 const dx=(x1-x)/(c.rx+r),dy=(y1-y)/(c.ry+r),dz=(z1-z)/(c.rz+r);
 let first=null;
 const pieces=c.segment>0?[[-Infinity,-c.segment,-c.segment],[-c.segment,c.segment,null],[c.segment,Infinity,c.segment]]:[[-Infinity,Infinity,0]];
 for(const [lo,hi,cap] of pieces){
   const win=slab(y,y1,lo,hi);if(!win)continue;
   const t=quadraticFirst(x/(c.rx+r),cap===null?0:(y-cap)/(c.ry+r),z/(c.rz+r),dx,cap===null?0:dy,dz,win);
   if(t!==null&&(first===null||t<first))first=t;
 }
 return first;
}
function targetParts(d){
 const base={id:d.id??'target', x:d.x, z:d.z,a:d.yaw??0, kind:'target'};
 const put=(part,lx,hy,lz,rx,ry,rz,segment=0)=>{
   const p=rot(lx,lz,-base.a);return {...base,part,x:base.x+p.x,y:finite(d.y,FLOOR)+hy,z:base.z+p.z,rx,ry,rz,segment};
 };
 if(d.humanoid)return [
   put('torso',0,1.05,0,.23,.19,.16,.22),put('head',0,1.56,0,.129,.163,.117),put('hips',0,.65,0,.23,.16,.16,.1),
 ];
 return [put('pad',0,1.105,-.047,.192,.192,.09792,.17),put('head',0,1.606,.01,.13289,.15618,.12056)];
}

export class SolidArena{
 constructor({scene,props=[],bounds={minX:-5.35,maxX:5.35,minZ:-4.1,maxZ:4.9},bodyRadius=BODY_RADIUS}={}){
  this.scene=scene;this.props=props.map(shapeFor);this.live=new Set(this.props.map(s=>s.id));this.bodyRadius=bodyRadius;this.target=null;this.pad=null;this.hurt=[];
  this.bounds=bounds;
  const w=(bounds.maxX-bounds.minX)/2,d=(bounds.maxZ-bounds.minZ)/2,x=(bounds.minX+bounds.maxX)/2,z=(bounds.minZ+bounds.maxZ)/2;
  this.walls=[
   rect('wall-west',bounds.minX-1,z,1,d+2,FLOOR,3),rect('wall-east',bounds.maxX+1,z,1,d+2,FLOOR,3),
   rect('wall-south',x,bounds.minZ-1,w+2,1,FLOOR,3),rect('wall-north',x,bounds.maxZ+1,w+2,1,FLOOR,3),
  ];
  this.root=new T.Group();this.root.name='Solid Arena collision debug';this.root.visible=false;if(scene)scene.add(this.root);
  this.debugProp=new Map();this.debugWall=new Map();this.debugTarget=[];
  for(const s of [...this.walls,...this.props])(s.kind==='wall'?this.debugWall:this.debugProp).set(s.id,this.makeSolid(s));
  this.debugTrace=new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(),new T.Vector3()]),new T.LineBasicMaterial({color:0xffd87e,depthTest:false}));this.debugTrace.visible=false;this.root.add(this.debugTrace);
  this.debugBody=new Map();this.identities=new Map();
  this.lastMove=null;this.lastStrike=null;
 }
 setTarget(d){
  const next=d&&(d.enabled??true)&&valid(d)?{...d,y:finite(d.y,FLOOR)}:null;
  const old=this.target, changed=next?.x!==old?.x||next?.z!==old?.z||next?.y!==old?.y||next?.yaw!==old?.yaw||next?.humanoid!==old?.humanoid||next?.id!==old?.id||next?.radius!==old?.radius||next?.height!==old?.height;
  if(!changed)return this.target;
  this.target=next;
  this.pad=next?circle(next.id??'target',next.x,next.z,next.radius??(next.humanoid?.25:.285),next.y,next.height??(next.humanoid?1.72:1.78),'target'):null;
  this.hurt=next?targetParts(next):[];
  if(this.root.visible)this.updateTargetDebug();
  return this.target;
 }
 syncDestruction(arena){for(const a of arena?.actors??[])this.setPropBroken(a?.d?.id,a.colliderBroken??a.broken);}
 setPropBroken(id,broken){if(!this.debugProp.has(id))return false;if(broken)this.live.delete(id);else this.live.add(id);this.debugProp.get(id).visible=!broken;return true;}
 reset(){for(const s of this.props)this.setPropBroken(s.id,false);this.setTarget(null);this.identities.clear();this.updateTargetDebug();this.lastMove=null;this.lastStrike=null;this.debugTrace.visible=false;for(const x of this.debugBody.values())x.visible=false;}
 active(ignore=new Set()){return [...this.walls,...this.props.filter(s=>this.live.has(s.id)),...(this.pad?[this.pad]:[]),...this.identities.values()].filter(s=>!ignore.has(s.id));}
 setActor(id,d){
  if(!valid(d)){this.identities.delete(id);return;}
  this.identities.set(id,circle(id,d.x,d.z,d.radius??this.bodyRadius,finite(d.feetY,FLOOR),d.height??1.62,'fighter'));
 }
 resolve(from,to,{radius=this.bodyRadius,feetY=FLOOR,height=1.60,ignore,actor,id}={}){
  if(!valid(from)||!valid(to))throw new TypeError('resolve expects finite {x,z} positions');
  const excluded=new Set(setOf(ignore));if(actor!=null)excluded.add(actor);if(id!=null)excluded.add(id);
  const parts=this.active(excluded).filter(s=>overlaps(feetY,feetY+height,s));
  let x=from.x,z=from.z,rx=to.x-from.x,rz=to.z-from.z;
  const contacts=[];
  if(feetY<FLOOR+3){
   const b=this.bounds,l=b.minX+radius+SKIN,h=b.maxX-radius-SKIN,n=b.minZ+radius+SKIN,m=b.maxZ-radius-SKIN;
   if(x<l){x=l;contacts.push('wall-west');}else if(x>h){x=h;contacts.push('wall-east');}
   if(z<n){z=n;contacts.push('wall-south');}else if(z>m){z=m;contacts.push('wall-north');}
  }
  for(let i=0;i<5;i++){
   let q=null,part=null;
   for(const s of parts){const k=penetration(s,x,z,radius);if(k&&(!q||k.amount>q.amount)){q=k;part=s;}}
   if(!q)break;
   x+=q.n.x*(q.amount+SKIN);z+=q.n.z*(q.amount+SKIN);contacts.push(part.id);
  }
  for(let i=0;i<4&&Math.hypot(rx,rz)>EPS;i++){
   let next=null,part=null;
   for(const s of parts){const h=sweep(s,x,z,rx,rz,radius);if(h&&(!next||h.t<next.t)){next=h;part=s;}}
   if(!next){x+=rx;z+=rz;break;}
   const {t,n}=next;x+=rx*t+n.x*SKIN;z+=rz*t+n.z*SKIN;
   contacts.push(part.id);rx*=1-t;rz*=1-t;
   const entering=Math.min(0,rx*n.x+rz*n.z);rx-=entering*n.x;rz-=entering*n.z;
  }
  const move={x,z,blocked:contacts.length>0,contacts:[...new Set(contacts)]};
  this.lastMove=move;
  if(this.root.visible)this.showBody(id??actor??'f',x,z,radius,feetY,height);
  return move;
 }
 knockback(from,direction,distance,options={}){
  const len=Math.hypot(direction.x,direction.z)||1;
  return this.resolve(from,{x:from.x+direction.x*distance/len,z:from.z+direction.z*distance/len},options);
 }
 traceStrike(a,b,{radius=.055,guard=false,parry=false,alreadyHit,ignore}={}){
  if(!valid(a)||!valid(b)||!Number.isFinite(a.y)||!Number.isFinite(b.y))throw new TypeError('traceStrike expects finite {x,y,z}');
  const used=setOf(alreadyHit),excluded=setOf(ignore);
  let best=null;
  const keep=(t,id,outcome,part)=>{
   if(t!==null&&(!best||t<best.t-EPS))best={t,id,outcome,part};
  };
  for(const s of this.active(excluded)){if(s.kind==='target'||s.kind==='fighter')continue;keep(propStrike(a,b,radius,s),s.id,s.kind==='prop'?'prop':'wall',s.kind);}
  for(const c of this.hurt)if(!used.has(c.id)&&!excluded.has(c.id))keep(hurtStrike(a,b,c,radius),c.id,parry?'parry':guard?'block':'hit',c.part);
  const event=best?{...best,point:point(a,b,best.t)}:{outcome:'miss',id:null,point:null,t:null,part:null};
  this.lastStrike=event;
  if(this.root.visible){const p=this.debugTrace.geometry.attributes.position;p.setXYZ(0,a.x,a.y,a.z);p.setXYZ(1,(event.point??b).x,(event.point??b).y,(event.point??b).z);p.needsUpdate=true;this.debugTrace.frustumCulled=false;this.debugTrace.visible=true;this.debugTrace.material.color.setHex({hit:0xff8453,block:0x69dbff,parry:0xff8bee,prop:0xacd966,wall:0x8a9ab1,miss:0x6b7789}[event.outcome]);}
  return event;
 }
 setDebug(on){this.root.visible=!!on;if(on)this.updateTargetDebug();}
 makeSolid(s){
  // Arena bounds are debugged as inner planes, not their artificial exterior thickness.
  const edge=!!s.id.startsWith('wall-'), fill=s.kind==='prop'?0x50cca2:0x7e8caa;
  const geo=s.shape==='circle'?new T.CylinderGeometry(s.r,s.r,s.height,14):new T.BoxGeometry(s.hx*2,s.height,s.hz*2);
  const wire=new T.LineSegments(new T.EdgesGeometry(geo,18),new T.LineBasicMaterial({color:fill,transparent:true,opacity:edge?.27:.65,depthWrite:false}));
  geo.dispose();wire.position.set(s.x,s.y+s.height/2,s.z);wire.rotation.y=s.a;this.root.add(wire);return wire;
 }
 updateTargetDebug(){
  // Moving diagnostic opponents reuse their mesh buffers; only mode/shape changes rebuild.
  const wanted=this.pad?JSON.stringify([this.pad.r,this.pad.height,this.hurt.map(c=>[c.ry,c.segment])]):'';
  if(wanted!==this.debugSignature){
   while(this.debugTarget.length){const m=this.debugTarget.pop();this.root.remove(m);m.geometry.dispose();m.material.dispose();}
   this.debugSignature=wanted;
   if(this.pad){
    this.debugTarget.push(this.makeSolid(this.pad));
    for(const c of this.hurt){
     const g=c.segment?new T.CapsuleGeometry(1,2*c.segment/c.ry,5,10):new T.SphereGeometry(1,12,9);
     const m=new T.Mesh(g,new T.MeshBasicMaterial({color:0xfc627e,wireframe:true,transparent:true,opacity:.55,depthWrite:false}));
     this.root.add(m);this.debugTarget.push(m);
    }
   }
  }
  if(!this.pad)return;
  this.debugTarget[0].position.set(this.pad.x,this.pad.y+this.pad.height/2,this.pad.z);
  for(let i=0;i<this.hurt.length;i++){
   const c=this.hurt[i], m=this.debugTarget[i+1];m.position.set(c.x,c.y,c.z);m.scale.set(c.rx,c.ry,c.rz);m.rotation.y=c.a;
  }
 }
 showBody(id,x,z,r,y,h){
  let mesh=this.debugBody.get(id);
  if(!mesh){mesh=new T.Mesh(new T.CylinderGeometry(1,1,1,12,1,true),new T.MeshBasicMaterial({color:0x72f6ff,wireframe:true,transparent:true,opacity:.4,depthWrite:false}));this.debugBody.set(id,mesh);this.root.add(mesh);}
  mesh.visible=true;mesh.position.set(x,y+h/2,z);mesh.scale.set(r,h,r);
 }
 inspect(){return {bounds:{...this.bounds},activePropIds:[...this.live],target:this.target?{...this.target}:null,lastMove:this.lastMove,lastStrike:this.lastStrike,debug:this.root.visible};}
}
