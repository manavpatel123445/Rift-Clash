// Simulation time is independent of the display refresh rate. Cap catch-up
// after a background tab or a slow frame so an old attack cannot play a burst.
export const STEP = 1/120;
export const HITSTOP = 5/60;
export function makeClock(step=STEP,maxSteps=12){
  let carry=0;
  return {
    reset(){carry=0;},
    tick(elapsed,update){
      carry+=Math.max(0,Math.min(step*maxSteps,elapsed));
      let n=0;
      while(n<maxSteps&&carry+1e-9>=step){
        carry-=step;n++;update(step);
      }
      return n;
    }
  };
}
const sat = n=>Math.max(0,Math.min(1,n));
const lerp=(a,b,t)=>a+(b-a)*t;
export const eased=x=>{x=sat(x);return x*x*(3-2*x);};

// Deliberately held anticipation, two visible foot contacts, then a braking plant.
// Progress is not linear, and the body motion is keyed to the simulated rush.
export function rushPose(u){
  return mixKeys([
    [0,0,-.15,.65], [.18,.04,-.28,.73],
    [.40,.27,.04,-.41], [.66,.68,.46,-.32],
    [.82,.92,-.43,.23], [1,1,-.49,.30]
  ],u);
}
export function mixKeys(keys,t){
  if(t<=keys[0][0])return keys[0].slice(1);
  for(let i=1;i<keys.length;i++){
    const b=keys[i],a=keys[i-1];
    if(t<=b[0]){
      const u=eased((t-a[0])/(b[0]-a[0]));
      return a.slice(1).map((x,n)=>lerp(x,b[n+1],u));
    }
  }
  return keys.at(-1).slice(1);
}
export function recoilSample(age){
  const [push,lift,pitch,roll,left,right,arm]=mixKeys([
    [0,0,0,.38,-.12,-.35,.28,.64], [0.09,.13,.13,-.32,.17,-.63,.35,.95],
    [.22,.63,.23,-.52,.25,-.67,.56,1.12], [.36,.91,.04,-.35,.12,-.45,.30,.58],
    [.45,.985,-.11,.52,-.09,-.50,.37,.22], [.60,1,0,0,0,0,0,0]
  ],Math.max(0,age));
  return {push,lift,pitch,roll,left,right,arm,done:age>=.6};
}
export function reactionPose(p,r){
  p.body.rotation.set(r.pitch,0,r.roll);p.body.position.y=r.lift;
  p.arms[0].rotation.set(-r.arm*.68,.12*r.arm,-.15-r.arm*.37);
  p.arms[1].rotation.set(-r.arm*.45,-.15*r.arm,.15+r.arm*.62);
  p.legs[0].rotation.x=r.left;p.legs[1].rotation.x=r.right;
  if(p.naruto){
    p.naruto.elbows[0].rotation.x=-.22-r.arm*.56;p.naruto.elbows[1].rotation.x=-.25-r.arm*.29;
    p.naruto.knees[0].rotation.x=Math.max(0,r.arm*.28);
    p.naruto.knees[1].rotation.x=Math.max(0,r.arm*.39);
  }
}
