// Review-only deterministic choreography. No gameplay or ability logic.
export const cleanName=(name)=>name.replace(/^S9D[ .:_-]+/i,"");
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const smooth=(x)=>{x=clamp(x,0,1); return x*x*x*(x*(x*6-15)+10);};
const mod=(x,n)=>((x%n)+n)%n;
const speedNames=/^walk$|^run$|^sprint$/i;
const isTravel=/pivot|turn|start|stop|dodge|jump|land|knockback|step/i;
const limits={
 locomotion:{label:"Neutral → walk → run → sprint → stop",steps:[
  {clip:["Neutral","Combat Idle"],loop:true,seconds:.96},
  {clip:"Walk",loop:true,cycles:1.65,blend:.28},
  {clip:"Run",loop:true,cycles:2.20,blend:.23},
  {clip:"Sprint",loop:true,cycles:2.25,blend:.20},
  {clip:["Sprint Stop","Run Stop","Walk"],alias:["Walk"],blend:.22},
  {clip:"Neutral",loop:true,seconds:1.0,blend:.30}
 ]},
 direction:{label:"Move → left pivot → right pivot → settle",steps:[
  {clip:"Combat Idle",loop:true,seconds:.75},
  {clip:"Run",loop:true,cycles:1.72,blend:.24},
  {clip:["Pivot Left","Turn Left"],blend:.20},
  {clip:"Walk",loop:true,cycles:1.10,blend:.21},
  {clip:["Pivot Right","Turn Right"],blend:.20},
  {clip:"Combat Idle",loop:true,seconds:.86,blend:.24}
 ]},
 air:{label:"Run → dip → jump → fall → land",steps:[
  {clip:"Combat Idle",loop:true,seconds:.70},
  {clip:"Run",loop:true,cycles:1.18,blend:.20},
  {clip:["Jump Rise","Jump Takeoff","Jump"],fraction:.69,blend:.16},
  {clip:"Fall",seconds:.39,blend:.13},
  {clip:"Landing",blend:.13},
  {clip:"Combat Idle",loop:true,seconds:.90,blend:.20}
 ]},
 combo:{label:"Guard → connected jab / cross / roundhouse → recovery",nativeSteps:[
  {clip:"Combat Idle",loop:true,seconds:.75},
  {clip:"Combat Combination",blend:.18},
  {clip:"Recovery",seconds:.61,blend:.17},
  {clip:"Combat Idle",loop:true,seconds:.85,blend:.20}
 ],steps:[
  {clip:"Combat Idle",loop:true,seconds:.75},
  {clip:["Punch Left","Jab"],fraction:.80,blend:.14},
  {clip:["Punch Right","Cross"],fraction:.90,blend:.12},
  {clip:"Heavy Punch",blend:.14},
  {clip:["Recovery","Combat Idle"],seconds:.72,blend:.19},
  {clip:"Combat Idle",loop:true,seconds:.85,blend:.19}
 ]},
 defense:{label:"Guard → block → dodge → recoil → recovery",steps:[
  {clip:"Combat Idle",loop:true,seconds:.72},
  {clip:"Block",blend:.15},
  {clip:"Dodge",blend:.17},
  {clip:["Hit React","Knockback"],blend:.16},
  {clip:"Recovery",blend:.18},
  {clip:"Combat Idle",loop:true,seconds:.84,blend:.21}
 ]},
 charge:{label:"Guard → Rasengan → settle",steps:[
  {clip:"Combat Idle",loop:true,seconds:.76},
  {clip:"Rasengan Charge",blend:.22},
  {clip:"Combat Idle",loop:true,seconds:1.04,blend:.25}
 ]},
 stress:{label:"Transition stress reel",steps:[
  {clip:"Neutral",loop:true,seconds:.64},{clip:"Walk",loop:true,cycles:1.17,blend:.23},
  {clip:"Run",loop:true,cycles:1.40,blend:.22},{clip:"Sprint",loop:true,cycles:1.52,blend:.19},
  {clip:["Pivot Left","Turn Left"],blend:.17},{clip:"Jump",fraction:.69,blend:.16},
  {clip:"Fall",seconds:.39,blend:.13},{clip:"Landing",blend:.13},
  {clip:["Punch Left","Jab"],fraction:.82,blend:.15},
  {clip:["Punch Right","Cross"],fraction:.88,blend:.11},{clip:"Heavy Punch",blend:.15},
  {clip:"Block",blend:.16},{clip:"Dodge",blend:.16},
  {clip:["Hit React","Knockback"],blend:.14},{clip:"Recovery",blend:.20},
  {clip:"Neutral",loop:true,seconds:.80,blend:.23}
 ]}
};
limits.transition=limits.locomotion;
limits.turn=limits.direction;
limits.jump=limits.air;
limits.jab=limits.combo;

export function catalog(){
 return Object.entries(limits).slice(0,7).map(([id,q])=>({id,label:q.label}));
}
export function phaseAt(segment,time){
 const t=segment.phase+clamp(time-segment.start,0,segment.duration);
 if(segment.loop)return mod(t,Math.max(.001,segment.clip.duration));
 return Math.min(t,Math.max(0,segment.clip.duration-1e-6));
}
const heading=q=>Math.atan2(2*(q[3]*q[1]+q[0]*q[2]),1-2*(q[1]*q[1]+q[0]*q[0]));
const angle=x=>Math.atan2(Math.sin(x),Math.cos(x));
function rotateXZ(x,z,yaw){
 const c=Math.cos(yaw),s=Math.sin(yaw);return [c*x+s*z,-s*x+c*z];
}
function blendRoot(prev,next,t){
 if(!prev.rootTrack||!next.rootTrack||!(prev.travel||next.travel))return [...prev.offset];
 // Recenter the incoming clip horizontally in model space at the blend
 // start. Height is left in its real animation to keep jumps/landings honest.
 const a=prev.rootTrack.evaluate(phaseAt(prev,t));
 const [ax,az]=rotateXZ(a[0],a[2],prev.heading);
 const b=next.rootTrack.evaluate(phaseAt(next,t));
 const [bx,bz]=rotateXZ(b[0],b[2],next.heading);
 return [prev.offset[0]+ax-bx,0,prev.offset[2]+az-bz];
}
// Half-cycle contact phases: left begins at 0, right at .5. Match the
// active foot's relative stance/swing progress, not just normalized time.
// Walk can overlap double support, while a fast gait can have flight. Those
// regimes have no exact correspondence within one half; clamp at its end.
export function remapGaitPhase(p,fromDuty,toDuty){
 if(!(fromDuty>0&&fromDuty<1&&toDuty>0&&toDuty<1))return mod(p,1);
 const n=mod(p,1),half=Math.floor(n*2)*.5,u=n-half;
 const mapped=u<fromDuty?u/fromDuty*toDuty:
   toDuty>=.5?.5-1e-6:toDuty+(u-fromDuty)/Math.max(.001,.5-fromDuty)*(.5-toDuty);
 return half+clamp(mapped,0,.5-1e-6);
}
export function compileSequence(input,resolve,extras={}){
 const id=typeof input==="string"?input:"custom", def=typeof input==="string"?limits[input]:input;
 if(!def?.steps?.length)throw Error("Unknown review sequence: "+id);
 const roster=[];
 const steps=def.nativeSteps&&resolve("Combat Combination")?def.nativeSteps:def.steps;
 for(const item of steps){
  const options=Array.isArray(item.clip)?item.clip:[item.clip], clip=options.map(resolve).find(Boolean);
  if(!clip){if(item.optional)continue;throw Error("Missing animation for "+id+" sequence: "+options.join(" or "));}
  const prev=roster.at(-1), full=clip.duration;
  if(prev?.clip===clip)throw Error("Adjacent sequence steps must use distinct clips: "+clip.name);
  if(!(full>0))throw Error("Invalid animation duration: "+clip.name);
  const name=cleanName(clip.name);
  const preferFallback=options[0]!==name&&(item.alias??[]).includes(name);
  const loop=preferFallback?speedNames.test(name):item.loop??speedNames.test(name);
  let duration=item.seconds??full*(item.cycles??item.fraction??1);
  if(!loop&&item.seconds!==undefined)duration=Math.min(duration,full);
  const blend=prev?clamp(item.blend??.18,0,Math.min(duration*.50,prev.duration*.50)):0;
  if(prev&&/^(Sprint|Run) Stop$/i.test(name)&&prev.name.toLowerCase()===name.split(" ")[0].toLowerCase()){
   // The native stop authors left-foot contact at phase zero. Pick the
   // closest prior touchdown for the blend entry rather than chopping the
   // running pose halfway through a swing.
   const cycle=prev.clip.duration, count=Math.max(1,Math.round((prev.phase+prev.duration-blend)/cycle));
   prev.duration=count*cycle-prev.phase+blend;prev.end=prev.start+prev.duration;
  }
  const start=prev?prev.end-blend:0;
  // Match the same foot and progress at the midpoint where both clips
  // contribute equally. This is phase matching, not a live planted-foot IK lock.
  let phase=clamp(item.phase??0,0,1)*full,phaseMatch=null;
  if(prev&&speedNames.test(name)&&speedNames.test(prev.name)){
   const from=phaseAt(prev,start+blend*.5)/prev.clip.duration;
   const fromDuty=Number(extras[prev.clip.name]?.stance_fraction)||null,toDuty=Number(extras[clip.name]?.stance_fraction)||null;
   const to=remapGaitPhase(from,fromDuty,toDuty);
   phase=mod(to*full-blend*.5,full);
   phaseMatch={sourcePhase:from,targetPhase:to,sourceDuty:fromDuty,targetDuty:toDuty,dominantFoot:from<.5?"L":"R"};
  }
  const rootTrack=clip.tracks.find(t=>/(?:^|[_. :|-])pelvis\.position$/i.test(t.name))?.createInterpolant()??null;
  const rootYaw=clip.tracks.find(t=>/(?:^|[_. :|-])pelvis\.quaternion$/i.test(t.name))?.createInterpolant()??null;
  const treadmill=Math.max(0,Number(extras[clip.name]?.treadmill_m_s)||0);
  const node={clip,name,start,duration,end:start+duration,blend,phase,phaseMatch,loop,offset:[0,0,0],heading:prev?.heading??0,rootTrack,rootYaw,treadmill,travel:isTravel.test(name)};
  if(prev){
   // Retain a deliberate pivot's new facing instead of cross-fading it
   // back to world-forward, while leaving authored leans/twists intact.
   if(/pivot|turn/i.test(prev.name)&&prev.rootYaw&&rootYaw){
    const src=heading(prev.rootYaw.evaluate(phaseAt(prev,prev.end)));
    const dst=heading(rootYaw.evaluate(phaseAt(node,start+blend)));
    node.heading=prev.heading+angle(src-dst);
   }
   node.offset=blendRoot(prev,node,start);
  }
  roster.push(node);
 }
 return {id,label:def.label??id,segments:roster,duration:roster.at(-1).end};
}
export function evaluateSequence(timeline,clock){
 const t=clamp(clock,0,timeline.duration), a=timeline.segments;
 let j=a.findLastIndex(s=>s.start<=t);j=Math.max(j,0);
 const b=a[j],p=a[j-1], u=p&&b.blend>0?smooth((t-b.start)/b.blend):1;
 const x=(s,w)=>({segment:s,clip:s.clip,time:phaseAt(s,t),weight:w});
 const items=u<1&&p?[x(p,1-u),x(b,u)]:[x(b,1)];
 const offset=[0,0,0];let heading=0;
 for(const q of items){
  heading+=q.weight*q.segment.heading;
  for(let i=0;i<3;i++)offset[i]+=q.weight*q.segment.offset[i];
 }
 return {t,id:timeline.id,items,offset,heading,current:u<.5&&p?p:b,transition:items.length===2};
}

// Integral of the quintic transition ramp. The grid does not reset at gait
// loop seams and can be sampled in any order at 60 FPS or slow-motion.
const inArea=u=>u**6-3*u**5+2.5*u**4;
export function treadmillAt(timeline,clock){
 const t=clamp(clock,0,timeline.duration);let scroll=0;
 for(let i=0;i<timeline.segments.length;i++){
  const a=timeline.segments[i];if(a.start>t)break;if(a.treadmill<=0)continue;
  const fadeOut=timeline.segments[i+1]?.blend??0,e=clamp(t-a.start,0,a.duration);
  const b=a.blend,tailAt=a.duration-fadeOut;
  const namedIn=b>0?b*inArea(clamp(e/b,0,1)):0;
  const flat=clamp(e-b,0,Math.max(0,tailAt-b));
  const u=fadeOut?clamp((e-tailAt)/fadeOut,0,1):0;
  scroll+=a.treadmill*(namedIn+flat+fadeOut*(u-inArea(u)));
 }
 const plan=evaluateSequence(timeline,t);
 return {scroll,speed:plan.items.reduce((v,item)=>v+item.segment.treadmill*item.weight,0)};
}
