// Measured training scenarios. Fixed mode returns the original calibration
// object without touching its anchor, timing, body collider or hurt volumes.
export function targetAt(target, seconds) {
 if (!target?.enabled || !target.motion || target.motion === "fixed") return target;
 const t=Number.isFinite(seconds)?Math.max(0,seconds):0, s=t*2*Math.PI;
 const sideways=.24*Math.sin(s*.48), slip=.06*Math.sin(s*.29);
 if(target.motion==="lateral")return {...target,x:target.x+sideways,z:target.z+slip};
 if(target.motion==="retreat"){
  const u=Math.max(0,Math.min(1,(t-.42)/1.15)), shift=.83*u*u*(3-2*u);
  return {...target,x:target.x+.08*Math.sin(s*.5),z:target.z+shift};
 }
 return target;
}
