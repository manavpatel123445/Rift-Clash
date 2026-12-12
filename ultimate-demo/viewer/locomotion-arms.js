import * as T from './vendor/three.module.min.js';
const name=n=>n.toLowerCase().replace(/[^a-z0-9]/g,'');
const fade=(x)=>{const t=Math.max(0,Math.min(1,x));return t*t*(3-2*t)};
const policy={upperarm:1.5,forearm:4,hand:2.5};
const cache=new WeakMap();
// Private viewer stance refinement. Offline source and the skeleton are never written.
export function locomotionArms(clip){
 if(!/^S9D Run$/i.test(clip.name))return clip;
 if(cache.has(clip))return cache.get(clip);
 const a=new T.Quaternion(), b=new T.Quaternion(), c=new T.Quaternion(), center=new T.Quaternion(), inv=new T.Quaternion();
 const avg=new T.Vector3(),degs=Math.PI/180;
 const tracks=clip.tracks.map(track=>{
  const p=T.PropertyBinding.parseTrackName(track.name), n=name(p.nodeName??'').replace(/[lr]$/,'');
  if(p.propertyName!=='quaternion'||!(n in policy)||track.times.length<12)return track;
  const out=track.clone(), vals=track.values,last=track.times.length-1;
  for(let i=2;i<last-1;i++){
   center.fromArray(vals,i*4).normalize(); inv.copy(center).invert();avg.set(0,0,0);
   for(const [k,w] of [[-2,.145],[-1,.24],[1,.24],[2,.145]]){
    b.fromArray(vals,(i+k)*4).normalize();a.multiplyQuaternions(inv,b).normalize();
    if(a.w<0)a.set(-a.x,-a.y,-a.z,-a.w);
    const l=Math.hypot(a.x,a.y,a.z);if(l<1e-8)continue;
    avg.addScaledVector(new T.Vector3(a.x,a.y,a.z),w*2*Math.atan2(l,a.w)/l);
   }
   const tn=track.times[i],u=fade(Math.min(tn-track.times[0],track.times[last]-tn)/.09);
   const r=avg.length();if(r<1e-8)continue;
   c.setFromAxisAngle(avg.multiplyScalar(1/r),Math.min(r,policy[n]*degs)*u);
   center.multiply(c).normalize().toArray(out.values,i*4);
  }
  return out;
 });
 const out=new T.AnimationClip(clip.name,clip.duration,tracks,clip.blendMode);cache.set(clip,out);return out;
}
