import * as T from 'three';

const ease=t=>{let a=Math.max(0,Math.min(1,t));return a*a*(3-2*a);};
const mix=(a,b,t)=>a+(b-a)*t;
const rasengan=[
 [0,{}],
 [.40,{pelvis:[.045,-.047,-.035],spine001:[.046,.027,.012],chest:[.05,-.062,.041],head:[-.08,.06,-.023]}],
 [.84,{pelvis:[.072,-.054,-.056],spine001:[.058,.036,.018],chest:[.06,-.045,.048],head:[-.12,.05,-.046]}],
 [1.14,{pelvis:[.055,-.048,-.032],spine001:[.028,.023,0],chest:[.035,-.035,.022],head:[-.095,.031,-.037]}],
 [1.30,{}],[1.70,{}],
 [1.88,{spine001:[.065,.044,.02],chest:[.044,.086,-.05],head:[-.061,-.05,.04],clavicleL:[0,.04,-.09],upperarmL:[-.11,.048,-.15]}],
 [2.11,{spine001:[.037,.032,.014],chest:[.02,.047,-.025],head:[-.024,-.042,.017],clavicleL:[0,.027,-.054]}],
 [2.52,{}]
];
const E=new T.Euler(0,0,0,'XYZ'),q=new T.Quaternion();

// Authored, non-destructive offsets on the rig, in local bone space.
// Timestamps are take time; each stage can be shaped independently of the source animation.
export const beats=[
 [0,    {pelvis:[0,0,0],chest:[0,0,0]}],
 [.30,  {pelvis:[.10,-.22,.045],chest:[.12,.22,.075],head:[-.08,-.10,.04],
          clavicleL:[0,0,-.13],clavicleR:[0,0,.08],upperarmL:[-.32,.04,-.17],forearmL:[.14,-.28,-.11],
          upperarmR:[.10,-.12,.21],forearmR:[-.17,.29,.24],handR:[.11,.26,.28],thighL:[-.18,.06,.04],thighR:[-.15,-.03,-.04],shinL:[.25,.04,-.025],shinR:[.18,-.02,.024],footL:[-.08,0,-.025],footR:[-.06,0,.013]}],
 [.68,  {pelvis:[.14,-.16,-.02],chest:[.18,-.11,.05],neck:[-.11,.09,-.03],head:[-.18,.14,.035],
          clavicleL:[.05,.09,.12],upperarmL:[-.17,.20,-.11],forearmL:[-.09,-.15,-.05],handL:[-.02,-.14,.11],
          clavicleR:[0,-.04,.11],upperarmR:[.12,-.14,.12],forearmR:[-.09,.37,.21],handR:[-.06,.30,.18],thighL:[-.15,.08,.05],thighR:[-.12,-.04,-.04],shinL:[.22,.04,-.03],shinR:[.19,-.02,.027],footL:[-.10,0,-.025],footR:[-.08,0,.013]}],
 [1.08, {pelvis:[.13,-.26,-.08],spine001:[.09,.12,-.10],chest:[.10,-.28,.12],head:[-.125,.29,-.095],
          clavicleL:[.12,0,.09],upperarmL:[-.26,.12,-.22],forearmL:[0,-.2,-.12],handL:[-.06,.12,-.05],
          clavicleR:[.09,-.14,.10],upperarmR:[.24,.19,.05],forearmR:[-.13,-.27,.18],handR:[-.12,.29,.08],thighL:[-.12,.11,.09],thighR:[-.19,-.05,-.04],shinL:[.14,.07,-.07],shinR:[.26,-.04,.06],footL:[-.05,.04,-.025],footR:[-.10,0,.03]}],
 [1.40, {pelvis:[.09,-.31,-.13],spine002:[-.10,-.10,.08],chest:[-.09,-.24,.09],head:[.03,.34,-.05],
          clavicleL:[-.15,.08,.14],upperarmL:[-.24,.17,-.18],forearmL:[.11,.14,-.08],handL:[.04,.22,-.06],
          clavicleR:[0,-.14,.14],upperarmR:[.11,.11,.12],forearmR:[-.29,-.29,.09],handR:[.25,.17,.29],thighL:[-.09,.14,.11],thighR:[-.23,-.07,-.09],shinL:[.08,.09,-.085],shinR:[.28,-.05,.065],footL:[-.02,-.043,-.033],footR:[-.10,.036,.04]}],
 [1.70, {pelvis:[.07,-.13,.055],chest:[.17,.22,-.17],head:[-.16,-.17,.10],
          clavicleL:[.02,.02,.09],upperarmL:[-.14,.14,-.13],forearmL:[.04,.14,.12],
          clavicleR:[.11,.03,.04],upperarmR:[.03,.07,.10],handR:[.15,-.20,-.10],thighL:[-.05,.08,.03],thighR:[-.14,-.08,-.05],shinL:[.07,.03,-.03],shinR:[.16,-.025,.03]}],
 [1.8167,{pelvis:[.04,.07,-.02],chest:[.11,.07,-.05],head:[-.105,-.08,.05],
          clavicleL:[.02,.04,.07],upperarmL:[-.12,.06,.05],handR:[.08,-.07,.08]}],
 [2.02, {pelvis:[.07,.17,.05],chest:[.15,.20,-.14],head:[-.13,-.16,.09],
          clavicleR:[.07,.05,.07],upperarmR:[.18,.05,-.1],forearmR:[.15,-.13,-.02],handR:[.18,.12,-.14],
          clavicleL:[-.14,.04,.03],upperarmL:[-.18,-.04,.06],forearmL:[.10,.08,.12],thighL:[-.05,.04,.035],thighR:[-.08,-.09,-.045],shinL:[.05,.03,-.03],shinR:[.12,-.025,.03]}],
 [2.25, {pelvis:[.05,.07,.075],chest:[.07,.15,-.085],head:[-.14,-.08,.08],
          clavicleR:[.03,.07,.03],upperarmR:[.12,.09,-.09],forearmR:[.16,-.12,-.03],handR:[.11,.08,-.07]}],
 [2.72, {pelvis:[-.02,-.06,.015],chest:[.04,.05,-.03],head:[.05,-.03,-.01]}],
 [3.12, {}]
];
const receive=[
 [0,{}],
 [.075,{chest:[-.26,.15,.16],neck:[-.17,-.05,.12],head:[-.27,-.16,.08],clavicleL:[.09,0,-.18],clavicleR:[.07,0,.15],upperarmL:[-.23,.12,-.16],upperarmR:[-.26,-.12,.17]}],
 [.29,{chest:[-.29,-.32,-.31],head:[-.15,.19,.20],upperarmL:[-.11,.24,-.27],upperarmR:[-.11,-.21,.28],forearmL:[-.17,.06,.15],forearmR:[-.15,.16,-.11],thighL:[.17,-.09,.15],thighR:[-.14,.10,-.14]}],
 [.51,{pelvis:[.11,.22,-.12],chest:[.23,-.04,.18],head:[-.12,-.14,-.07],forearmL:[-.20,-.04,.15],forearmR:[-.18,.19,-.11],thighR:[.15,.19,-.15],shinL:[-.18,.12,.14]}],
 [.70,{chest:[-.17,.10,-.20],head:[-.23,.22,.12],upperarmL:[-.13,-.12,-.14],upperarmR:[-.12,.16,.18]}],
 [.88,{chest:[.01,.09,-.08],head:[-.05,.11,.07]}],
 [1.18,{}]
];
const missing=[0,0,0],norm=s=>s.toLowerCase().replace(/[^a-z0-9]/g,'');
const armNames=new Set([...beats,...receive,...rasengan].flatMap(([,obj])=>Object.keys(obj)).map(norm));
function apply(actor,t,keys,cache){
 let i=0;while(i+1<keys.length&&t>keys[i+1][0])i++;
 const [s,a]=keys[i],[end,b]=keys[Math.min(i+1,keys.length-1)],p=ease((t-s)/Math.max(.0001,end-s));
 if(!cache.bones)cache.bones=actor.bones.filter(j=>armNames.has(norm(j.name))).map(b=>[b,new T.Quaternion(),new T.Quaternion()]);
 for(const [bone,last,base] of cache.bones){
  const n=norm(bone.name),lookup=(obj)=>{for(const key in obj)if(norm(key)===n)return obj[key];return missing;};
  const l=lookup(a),r=lookup(b);
  if(Math.abs(bone.quaternion.dot(last))>.999999999)bone.quaternion.copy(base);
  base.copy(bone.quaternion);
  E.set(mix(l[0],r[0],p),mix(l[1],r[1],p),mix(l[2],r[2],p));
  bone.quaternion.multiply(q.setFromEuler(E));last.copy(bone.quaternion);
 }
}
function digits(a,t,cache,ultimate){
 if(!cache.digits)cache.digits=a.bones.map(b=>[b,b.name.match(/^(thumb|index|middle|ring|pinky)\.0([123])\.([LR])$/),new T.Quaternion(),new T.Quaternion()]).filter(v=>v[1]);
 for(const [b,m,last,base] of cache.digits){
  if(Math.abs(b.quaternion.dot(last))>.999999999)b.quaternion.copy(base);
  base.copy(b.quaternion);
  const digit=['thumb','index','middle','ring','pinky'].indexOf(m[1]), joint=+m[2], side=m[3]==='L'?1:-1;
  const onset=ease((t-.20-digit*.026-(side>0?.05:0))/.42), release=1-ease((t-(ultimate?1.36:1.20)+digit*.038)/(ultimate?.31:.12));
  const drive=ultimate?ease((t-1.52-digit*.017)/.36)*(1-ease((t-2.09-digit*.030)/.5)):0;
  const fold=(ultimate?.20:.083)*onset*release;
  const shape=joint===1?.69:joint===2?1:.72;
  E.set((fold*(digit===0?.63:1)+drive*.12*(digit===0?.65:1))*shape,side*fold*(digit===0?.65:.13),side*fold*(digit===0?.55:(digit-2.1)*.18));
  b.quaternion.multiply(q.setFromEuler(E));last.copy(b.quaternion);
 }
}
export function overlayUltimateAttacker(a,t,cache){apply(a,t,beats,cache);digits(a,t,cache,true);}
export function overlayRasenganAttacker(a,t,cache){apply(a,t,rasengan,cache);digits(a,t,cache,false);}
export function overlayUltimateReceiver(b,t,cache){apply(b,t,receive,cache);}
