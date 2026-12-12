// Original, offline shot blocking layered on the existing S9D keyframed rig.
// No retargeted proprietary animation, no new joint names and no root motion.
import * as T from 'three';
const normalize=s=>s.toLowerCase().replace(/[^a-z0-9]/g,'');
const keys=/^(pelvis|spine\d*|chest|neck|head|clavicle[lr]|upperarm[lr]|forearm[lr]|hand[lr]|thigh[lr]|shin[lr]|foot[lr]|toe[lr])$/;
const packs=new WeakMap(), scratch=new T.Quaternion();
function tracks(a,name){
 let p=packs.get(a);
 if(!p)packs.set(a,p={ref:new Map((a.bones??[]).map(b=>[normalize(b.name),b])),clips:new Map()});
 if(p.clips.has(name))return p.clips.get(name);
 const clip=a.clips?.find(c=>c.name==='S9D '+name);
 const rows=(clip?.tracks??[]).flatMap(t=>{
  if(!t.name.endsWith('.quaternion'))return [];
  const n=normalize(t.name.slice(0,-11)), b=p.ref.get(n);
  return b&&keys.test(n)?[{n,b,e:t.createInterpolant()}]:[];
 });
 const res={rows,d:clip?.duration??1};p.clips.set(name,res);return res;
}
const clamp=T.MathUtils.clamp;
function blend(a,name,time,weight,lower){
 const {rows,d}=tracks(a,name);
 if(weight<.001||!rows.length)return false;
 for(const {n,b,e} of rows){
  if(!lower&&/^(pelvis|thigh|shin|foot|toe)/.test(n))continue;
  scratch.fromArray(e.evaluate(clamp(time,0,d-1e-5)));
  b.quaternion.slerp(scratch,weight);
 }
 return true;
}
const ease=x=>{x=clamp(x,0,1);return x*x*(3-2*x)};
const phase=(t,a,b)=>ease((t-a)/(b-a));
function envelope(t,start,peak,end){
 return phase(t,start,peak)*(1-phase(t,peak,end));
}
const success={
 bomb:['Recovery',.44,.13,.40,.78,.34,false],
 wind:['Heavy Punch',.73,.02,.20,.49,.38,false],
 barrage:['Heavy Kick',.64,1.44,1.98,2.51,.47,true],
 mega:['Aerial Attack',.58,.85,1.31,1.83,.45,true],
};
export function finishActing(a,s,age,releaseAge){
 if(!s.resolved&&s.style==='wind'&&releaseAge>=0){
  return blend(a,'Heavy Punch',.50+releaseAge*.86,envelope(releaseAge,0,.12,.42)*.34,false);
 }
 if(s.outcome!=='hit'||!s.victim)return false;
 const q=success[s.style];
 if(!q)return false;
 const [name,sample,start,peak,end,w,lower]=q;
 return blend(a,name,sample+(age-peak)*.74,envelope(age,start,peak,end)*w,lower);
}
const victims={
 bomb:['Knockback',.67,.39],
 wind:['Aerial Dodge Right',.50,.38],
 barrage:['Fall',.46,.44],
 mega:['Hit React',.42,.36],
};
export function receiveActing(a,s,u){
 const set=victims[s.style];if(!set)return false;
 const [name,pos,w]=set;
 return blend(a,name,Math.max(.02,pos+(u-.51)*.48),envelope(u,.04,.47,.91)*w,true);
}
