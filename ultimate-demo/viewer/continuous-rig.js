import * as T from './vendor/three.module.min.js';
const slug=n=>n.toLowerCase().replace(/[^a-z0-9]/g,'');
const upperBone=/^(spine\d*|chest|neck|head|clavicle[lr]|upperarm(?:twist)?[lr]|forearm(?:twist)?[lr]|hand[lr]|(?:thumb|index|middle|ring|pinky)\d+[lr]|bandtail\d+[lr])$/;
const component=name=>T.PropertyBinding.parseTrackName(name);
const experimentalAnchor=new URLSearchParams(location.search).get("mixedAnchor")!=="0";
const clean=(v)=>v.toArray().map(x=>+x.toFixed(6));

export class ContinuousRig{
 constructor(asset){
  this.asset=asset;this.clips=new Map();this.traces=new Map();
  this.bones=new Map(asset.bones.map(b=>[slug(b.name),b]));
  this.morphBind=new Map(asset.meshes.filter(o=>o.morphTargetInfluences).map(o=>[o,o.morphTargetInfluences.slice()]));
  this.bind=new Map(asset.bones.map(b=>[b,[b.position.clone(),b.quaternion.clone(),b.scale.clone()]]));
  this.facial=new Set(asset.morph.flatMap(o=>[slug(o.name),slug(o.uuid)]));this.active=new Map();
  this.probes={};this.ikBackup=new Map();
 }
 upperClip(clip){
  if(this.clips.has(clip))return this.clips.get(clip);
  const t=clip.tracks.filter(track=>{
   const p=component(track.name),name=slug(p.nodeName??'');
   return upperBone.test(name)||p.propertyName==='morphTargetInfluences'&&this.facial.has(name);
  }).map(t=>t.clone());
  const out=new T.AnimationClip(clip.name+' · Upper additive',clip.duration,t,T.AdditiveAnimationBlendMode);
  // Relative to each authored take's own opening pose, never a neutral
  // guess or a second absolute rotation on the animation's lower body.
  T.AnimationUtils.makeClipAdditive(out,0,clip,60);
  this.clips.set(clip,out);return out;
 }
 tracks(clip){
  if(this.traces.has(clip))return this.traces.get(clip);
  const out=new Map();
  for(const track of clip.tracks){
   const p=component(track.name);
   if(!['position','quaternion','scale'].includes(p.propertyName))continue;
   const b=this.bones.get(slug(p.nodeName??''));if(!b)continue;
   const o=out.get(b)??{};o[p.propertyName]=track.createInterpolant();out.set(b,o);
  }
  this.traces.set(clip,out);return out;
 }
 sampleModel(clip,time,end){
  const track=this.tracks(clip), chain=[];for(let p=end;p?.isBone;p=p.parent)chain.push(p);
  const m=new T.Matrix4(),part=new T.Matrix4(),p=new T.Vector3(),q=new T.Quaternion(),s=new T.Vector3();
  for(let i=chain.length-1;i>=0;i--){
   const b=chain[i],f=track.get(b)??{},d=this.bind.get(b);
   f.position?p.fromArray(f.position.evaluate(time)):p.copy(d[0]);
   f.quaternion?q.fromArray(f.quaternion.evaluate(time)):q.copy(d[1]);
   f.scale?s.fromArray(f.scale.evaluate(time)):s.copy(d[2]);
   m.multiply(part.compose(p,q,s));
  }
  return new T.Vector3().setFromMatrixPosition(m);
 }
 blendModel(items,end){
  const clips=items.map(e=>[e,this.tracks(e.info.clip)]),chain=[];
  for(let p=end;p?.isBone;p=p.parent)chain.push(p);
  const m=new T.Matrix4(),part=new T.Matrix4();
  const p=new T.Vector3(),q=new T.Quaternion(),s=new T.Vector3(),pv=new T.Vector3(),qv=new T.Quaternion(),sv=new T.Vector3();
  for(let i=chain.length-1;i>=0;i--){
   const b=chain[i],[bp,bq,bs]=this.bind.get(b);
   let w=0;
   for(const [e,t] of clips){
    const f=t.get(b)??{};
    f.position?pv.fromArray(f.position.evaluate(e.time)):pv.copy(bp);
    f.quaternion?qv.fromArray(f.quaternion.evaluate(e.time)):qv.copy(bq);
    f.scale?sv.fromArray(f.scale.evaluate(e.time)):sv.copy(bs);
    const r=e.weight/(w+e.weight);
    if(!w){p.copy(pv);q.copy(qv);s.copy(sv);}else{p.lerp(pv,r);q.slerp(qv,r);s.lerp(sv,r);}
    w+=e.weight;
   }
   m.multiply(part.compose(p,q,s));
  }
  return new T.Vector3().setFromMatrixPosition(m);
 }
 positionAnchor(anchor,bone,offset,viewYaw){
  // Predict the same mixed gait pose at footfall independently of RAF and
  // deterministic seek frequency; keep the legacy origin for A/B QA.
  this.anchorCache??=new WeakMap();
  let a=this.anchorCache.get(anchor);
  if(!a){
   a=this.sampleModel(anchor.info.clip,anchor.time,bone);
   const u=anchor.blend?.filter(item=>item.gait)??[];
   if(experimentalAnchor&&u.length>1&&u.reduce((sum,item)=>sum+item.weight,0)>.92){
    const shift=this.blendModel(u,bone).sub(a);shift.y=0;
    // Smooth idle/start anchors were too far behind the travelling
    // foot at mid-stance. Only correct underway multi-gait support.
    if(shift.lengthSq()>.018*.018)shift.setLength(.018);
    a.addScaledVector(shift,.8);
   }
   this.anchorCache.set(anchor,a);
  }
  return a.clone()
   .applyAxisAngle(T.Object3D.DEFAULT_UP,anchor.yaw)
   .add(new T.Vector3(anchor.x,0,anchor.z))
   .applyAxisAngle(T.Object3D.DEFAULT_UP,viewYaw)
   .add(new T.Vector3(offset,0,0));
 }
 applyLeg(thigh,shin,foot,target){
  const hip=thigh.getWorldPosition(new T.Vector3()), knee=shin.getWorldPosition(new T.Vector3()), ankle=foot.getWorldPosition(new T.Vector3());
  const lenA=hip.distanceTo(knee),lenB=knee.distanceTo(ankle),aim=target.clone().sub(hip);
  const dist=T.MathUtils.clamp(aim.length(),Math.abs(lenA-lenB)+.0002,lenA+lenB-.0002);
  aim.normalize();
  const bend=knee.clone().sub(hip);bend.addScaledVector(aim,-bend.dot(aim));
  if(bend.lengthSq()<1e-7||!Number.isFinite(dist))return false;
  bend.normalize();
  const d=(lenA*lenA-lenB*lenB+dist*dist)/(2*dist), h=Math.sqrt(Math.max(0,lenA*lenA-d*d));
  const newKnee=hip.clone().addScaledVector(aim,d).addScaledVector(bend,h);
  const newAnkle=hip.clone().addScaledVector(aim,dist), footOrientation=foot.getWorldQuaternion(new T.Quaternion());
  const align=(j,from,to)=>{
   if(from.lengthSq()<1e-8||to.lengthSq()<1e-8)return;
   const swing=new T.Quaternion().setFromUnitVectors(from.normalize(),to.normalize());
   // Bound leg correction so the source bend and twist remain the dominant
   // silhouette. Exceptional reaches are reported rather than force-snapped.
   const rad=swing.angleTo(new T.Quaternion());if(rad>.36)swing.slerp(new T.Quaternion(),1-.36/rad);
   const w=j.getWorldQuaternion(new T.Quaternion()).premultiply(swing);
   if(j.parent)w.premultiply(j.parent.getWorldQuaternion(new T.Quaternion()).invert());
   j.quaternion.copy(w);j.updateMatrixWorld(true);
  };
  align(thigh,knee.clone().sub(hip),newKnee.clone().sub(hip));
  const liveKnee=shin.getWorldPosition(new T.Vector3()), current=foot.getWorldPosition(new T.Vector3());
  align(shin,current.sub(liveKnee),newAnkle.sub(liveKnee));
  if(foot.parent)footOrientation.premultiply(foot.parent.getWorldQuaternion(new T.Quaternion()).invert());
  foot.quaternion.copy(footOrientation);foot.updateMatrixWorld(true);
  return true;
 }
 restoreBind(){
  this.restoreIK();
  for(const [b,[p,q,s]] of this.bind){b.position.copy(p);b.quaternion.copy(q);b.scale.copy(s);}
  for(const [o,weights] of this.morphBind)for(let i=0;i<weights.length;i++)o.morphTargetInfluences[i]=weights[i];
 }
 restoreIK(){
  for(const [b,q] of this.ikBackup)b.quaternion.copy(q);
  this.ikBackup.clear();
 }
 shareIKFrom(other,worldOffsetX){
  // For synchronized clones the authored pose and contact target differ
  // only by root X translation. Copy local solved rotations, not rig objects.
  const updated=[];
  for(const [source] of other.ikBackup){
   const b=this.bones.get(slug(source.name));if(!b)continue;
   this.ikBackup.set(b,b.quaternion.clone());b.quaternion.copy(source.quaternion);
   if(/^thigh/.test(slug(source.name)))updated.push(b);
  }
  for(const b of updated)b.updateMatrixWorld(true);
  const probes={};
  for(const [side,p] of Object.entries(other.probes)){
   const a={...p};
   if(a.position)a.position=[a.position[0]+worldOffsetX,a.position[1],a.position[2]];
   if(a.anchor)a.anchor=[a.anchor[0]+worldOffsetX,a.anchor[1],a.anchor[2]];
   probes[side]=a;
  }
  this.probes=probes;
 }
 lockFeet(plan,offset,viewYaw){
  const probes={};
  for(const side of ['L','R']){
   const leg=plan.feet[side],k=side.toLowerCase();
   const thigh=this.bones.get('thigh'+k),shin=this.bones.get('shin'+k),foot=this.bones.get('foot'+k);
   if(!leg.support||!foot||!thigh||!shin){probes[side]={support:false,phase:leg.phase};continue;}
   const current=foot.getWorldPosition(new T.Vector3()),target=this.positionAnchor(leg.anchor,foot,offset,viewYaw);
   target.y=current.y; // keep authored sole roll and vertical clearance
   const d=target.clone().sub(current),error=d.length(),bounded=error>.095;
   if(plan.footLocks&&leg.weight>.001&&error>.00001){
    for(const b of [thigh,shin,foot])this.ikBackup.set(b,b.quaternion.clone());
    if(bounded)d.setLength(.095);
    this.applyLeg(thigh,shin,foot,current.clone().addScaledVector(d,leg.weight));
   }
   const final=foot.getWorldPosition(new T.Vector3());
   probes[side]={support:true,phase:leg.phase,weight:leg.weight,rawErrorM:error,
    afterErrorM:Math.hypot(final.x-target.x,final.z-target.z),bounded,position:clean(final),anchor:clean(target),clip:leg.anchor.info.clip.name};
  }
  this.probes=probes;return probes;
 }
}
