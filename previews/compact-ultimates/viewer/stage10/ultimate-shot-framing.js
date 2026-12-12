// A game-clock driven cinema rig: native Three.js, no independent tween clock.
// Motion's object/uniform tools offer similar easing; fixed-step playback here
// also serves deterministic collision reviews and interrupted input.
import * as T from 'three';
const C=T.MathUtils.clamp;
const smooth=(a,b,t)=>{const x=C((t-a)/(b-a),0,1);return x*x*(3-2*x);};
const profiles={
 bomb:{orbit:-.17,charge:.55,side:.26,follow:.88,bridge:.43},
 barrage:{orbit:.28,charge:-.08,side:.50,follow:.93,bridge:.72},
 wind:{orbit:-.24,charge:-.14,side:.34,follow:1,bridge:.57},
 mega:{orbit:.23,charge:.13,side:.46,follow:.97,bridge:.74},
};
const V=()=>new T.Vector3(),base=V(),arm=V(),focus=V(),actor=V(),victim=V(),heading=V(),look=V(),sight=V(),up=new T.Vector3(0,1,0);
const projected=V();
function obscures(props,live,eye,at){
 for(const p of props??[]){
  if(!live?.has(p.id))continue;
  const h=p.shape==='circle'?p.r:Math.max(p.hx,p.hz);
  if(!(h>0))continue;
  const dx=at.x-eye.x,dz=at.z-eye.z,L=dx*dx+dz*dz;
  if(L<1e-4)continue;
  const u=((p.x-eye.x)*dx+(p.z-eye.z)*dz)/L;
  if(u<.07||u>.93)continue;
  const x=eye.x+u*dx-p.x,z=eye.z+u*dz-p.z,y=eye.y+u*(at.y-eye.y);
  if(x*x+z*z<(h+.10)**2&&y<p.y+p.height+.04&&y>p.y-.04)return true;
 }
 return false;
}
export function frameUltimateShot(c,d,s,a){
 const q=profiles[s.style];if(!q)return;
 const t=d.time-s.start,age=s.contact===undefined?-1:d.time-s.contact,w=s.recipe.warmup,span=s.recipe.flight;
 const charge=smooth(.07,.57,t)*(1-smooth(w-.08,w+.27,t));
 const hit=s.outcome==='hit',shock=hit?smooth(0,.045,age)*(1-smooth(.09,.27,age)):0;
 const follow=hit?smooth(.13,.49,age)*(1-smooth(Math.max(.64,span-.25),span+.32,age)):0;
 const finish=1-smooth(s.until-s.start-.56,s.until-s.start,t);
 const bridge=smooth(w-.32,w-.04,t)*(1-smooth(.18,.51,age))*
  (s.outcome&&s.outcome!=='hit'?1-smooth(0,.25,age):1);
 const active=(1-(1-charge)*(1-.58*shock)*(1-follow)*(1-q.bridge*bridge))*finish;
 if(active<.001)return;
 a.root.getWorldPosition(actor);actor.y+=1.06;
 heading.copy(s.dir).setY(0).normalize();
 c.getWorldDirection(look);
 base.copy(c.position);sight.copy(base).addScaledVector(look,base.distanceTo(actor));
 focus.copy(actor);
 if(s.victim&&hit){s.victim.root.getWorldPosition(victim);victim.y+=1.0;focus.lerp(victim,(.44+q.side*.20*follow)*smooth(0,.22,age));}
 if(s.style==='bomb')focus.addScaledVector(heading,-.49*charge);
 if(s.style==='wind')focus.y+=.25*charge;
 if(shock)focus.lerp(s.p,.29*shock);
 arm.copy(base).sub(focus).applyAxisAngle(up,q.orbit*active);
 arm.multiplyScalar(1+q.charge*charge*finish+(.12*bridge+.24*q.follow*follow)*finish-.025*shock);
 c.position.copy(focus).add(arm);
 c.position.y+=(.08*charge-.13*bridge+.37*follow)*finish;
 sight.lerp(focus,Math.min(.75,.58*active+.15*follow));
 if(obscures(d.solid?.props,d.solid?.live,c.position,sight))c.position.y+=.40*active;
 c.lookAt(sight);c.updateMatrixWorld(true);
 // Push back conservatively if an actual live subject hits a safe-frame edge.
 if(s.victim&&hit){
  projected.copy(victim).project(c);
  if(Math.max(Math.abs(projected.x),Math.abs(projected.y))>.85){
   arm.copy(c.position).sub(sight).multiplyScalar(1+.17*active);
   c.position.copy(sight).add(arm);c.lookAt(sight);c.updateMatrixWorld(true);
  }
 }
}
