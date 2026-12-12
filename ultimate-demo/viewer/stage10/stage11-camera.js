import * as T from 'three';

const {clamp,degToRad}=T.MathUtils;
const pad=.15;
// Camera-only sweep against the same solid proxies as player movement. The
// rounded camera clearance is deliberately conservative at prop corners.
function hitShape(a,b,s) {
 const c=Math.cos(s.a??0),d=Math.sin(s.a??0);
 const ax=(a.x-s.x)*c-(a.z-s.z)*d, az=(a.x-s.x)*d+(a.z-s.z)*c;
 const vx=(b.x-a.x)*c-(b.z-a.z)*d, vz=(b.x-a.x)*d+(b.z-a.z)*c;
 const y=a.y-s.y, vy=b.y-a.y;
 let t0=0,t1=1;
 function slab(p,v,lo,hi) {
   if(Math.abs(v)<1e-9)return p>=lo&&p<=hi;
   let l=(lo-p)/v,h=(hi-p)/v;if(l>h)[l,h]=[h,l];
   t0=Math.max(t0,l);t1=Math.min(t1,h);return t0<=t1;
 }
 if(!slab(y,vy,-pad,s.height+pad))return null;
 if(s.shape==='circle'){
   const r=s.r+pad,A=vx*vx+vz*vz,B=ax*vx+az*vz,C=ax*ax+az*az-r*r;
   if(A<1e-9)return C<=0?t0:null;
   const D=B*B-A*C;if(D<0)return null;
   t0=Math.max(t0,(-B-Math.sqrt(D))/A);t1=Math.min(t1,(-B+Math.sqrt(D))/A);
   return t0<=t1?t0:null;
 }
 return slab(ax,vx,-s.hx-pad,s.hx+pad)&&slab(az,vz,-s.hz-pad,s.hz+pad)?t0:null;
}
export function cameraClearance(aim,eye,solids) {
 let fraction=1;
 for(const s of solids) {
   const t=hitShape(aim,eye,s);
   // A sight point inside a prop is possible when airborne fighters straddle
   // it. Leave that proxy while resolving all other walls and props.
   if(t!==null&&t>.005)fraction=Math.min(fraction,t);
 }
 return fraction;
}
export class Stage11Camera {
 constructor(){
  const v=()=>new T.Vector3();
  this.point=v();this.eye=v();this.target=v();this.desired=v();this.tryEye=v();this.delta=v();this.look=v();this.rawEye=v();
  this.reset();
 }
 reset(){this.actor=null;this.clock=null;this.length=null;this.heading=null;this.signal=null;}
 apply(camera,aspect,actors,frame,solid,time){
  const a=actors[0],r=actors[1],p=a.root.position,q=r?.root.position;
  const locked=!!q&&frame?.lockOn!==false;
  const dx=(q?.x??p.x)-p.x,dz=(q?.z??p.z)-p.z,span=locked?Math.hypot(dx,dz):0;
  const aim=this.target.set(p.x+dx*(locked?.48:0),.91+p.y*.62+(locked?(q.y-p.y)*.32:0),p.z+dz*(locked?.48:0));
  const yaw=locked&&span>.26?Math.atan2(dx,dz):a.root.rotation.y;
  const dt=this.clock===null?0:clamp(time-this.clock,0,.075);
  const snap=this.actor!==a||this.clock===null||time<this.clock-.025||this.point.distanceToSquared(aim)>16;
  if(snap){this.point.copy(aim);this.heading=yaw;this.actor=a;this.length=null;}
  this.clock=time;
  const k=1-Math.exp(-dt*10);
  this.point.lerp(aim,k);
  this.heading+=Math.atan2(Math.sin(yaw-this.heading),Math.cos(yaw-this.heading))*(1-Math.exp(-dt*8));
  const user=degToRad((Number(frame?.orbit)||0)+(locked?27:21));
  const rate=Math.hypot(...(a.controlPlan?.velocity??[0,0]));
  const distance=clamp(3.30+span*.66/Math.max(.9,aspect/1.28)+Math.min(.42,rate*.12),3.2,7);
  const solids=solid?[...solid.walls,...solid.props.filter(p=>solid.live.has(p.id))]:[];
  let score=-Infinity;
  for(const offset of [0,.34,-.34,.72,-.72,1.21,-1.21]){
   const angle=this.heading+user+offset;
   this.tryEye.set(this.point.x-Math.sin(angle)*distance,this.point.y+1.1+span*.17+Math.abs(offset)*.27,this.point.z-Math.cos(angle)*distance);
   const clear=cameraClearance(this.point,this.tryEye,solids);
   const s=clear-Math.abs(offset)*.13;
   if(s>score){score=s;this.desired.copy(this.tryEye);}
   if(offset===0&&clear>.99)break;
  }
  // Smooth the direction first, then sweep again so interpolation can never
  // carry the camera into a pillar; contraction is immediate, release eases.
  if(snap)this.rawEye.copy(this.desired);else this.rawEye.lerp(this.desired,k);
  this.delta.copy(this.rawEye).sub(this.point);const full=this.delta.length()||1;
  const fraction=cameraClearance(this.point,this.rawEye,solids);
  const distanceNow=fraction<1?Math.max(.18,full*fraction-.07):full;
  if(this.length===null||distanceNow<this.length)this.length=distanceNow;
  else this.length+=(distanceNow-this.length)*(1-Math.exp(-dt*5));
  this.eye.copy(this.point).addScaledVector(this.delta,this.length/full);
  this.eye.y=Math.max(.19,this.eye.y);
  camera.position.copy(this.eye);camera.lookAt(this.point);camera.aspect=aspect;
  camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
  this.signal={locked,blocked:fraction<.999,distance:this.length};
 }
 // The existing cinematic director owns its camera curves; trim only a shot
 // obstructed by a live arena proxy, keeping its actual look direction.
 protectCinematic(camera,solid){
  if(!solid||!this.signal)return;
  const dist=camera.position.distanceTo(this.point);
  camera.getWorldDirection(this.look).multiplyScalar(dist).add(camera.position);
  const solids=[...solid.walls,...solid.props.filter(p=>solid.live.has(p.id))];
  const fraction=cameraClearance(this.look,camera.position,solids);
  if(fraction<1){
   camera.position.lerpVectors(this.look,camera.position,Math.max(.02,fraction-.025));
   camera.lookAt(this.look);camera.updateMatrixWorld(true);
  }
 }
 report(){return this.signal?{...this.signal,position:this.eye.toArray(),target:this.point.toArray()}:null;}
}
