import * as T from "./vendor/three.module.min.js";
import { piece } from "./stage.js";
import { rushPose } from "./combat-motion.js";
export const rasenganTiming = Object.freeze({charge:.34,rush:.34,recovery:.27,range:7,radius:1.18});
const smooth = x => x*x*(3-2*x);
const clamp = x => T.MathUtils.clamp(x,0,1);
export function setupRasengan(p) {
  const orb = new T.Group();
  // Anchor just beyond the right fist. The ball follows the real animation
  // through charge and dash, instead of appearing on the opponent.
  p.naruto.elbows[1].add(orb);
  orb.position.set(.015,-.59,.02);
  piece(orb,"ball","#237acb",0,0,0,.64,.64,.64,false);
  piece(orb,"ball","#93e9ff",.007,-.014,0,.563,.563,.564,false);
  piece(orb,"ball","#c2f1ff",-.034,.008,.035,.522,.51,.518,false);
  const trails=[];
  for(let i=0;i<4;i++){
    const path = new T.Curve();
    path.getPoint = (u,result=new T.Vector3()) => {
      const a = u*5.5+i*.76, bend=(u-.5)*1.65, r=.327;
      return result.set(r*Math.cos(bend)*Math.cos(a),r*Math.sin(bend),r*Math.cos(bend)*Math.sin(a));
    };
    const mesh=new T.Mesh(new T.TubeGeometry(path,24,i%2?.014:.025,4,false),new T.MeshBasicMaterial({color:i%2?"#ffffff":"#45c9ff"}));
    mesh.rotation.set(i*.55,i*.61,i*.84);orb.add(mesh);trails.push(mesh);
  }
  orb.visible=false;
  return {orb,trails};
}
export function showRasengan(p,enabled,age=0) {
  const {orb,trails}=p.rasVisual;
  orb.visible=enabled;
  if(!enabled)return;
  const size=.14+.89*smooth(clamp(age/rasenganTiming.charge));
  orb.scale.setScalar(size*(1+.045*Math.sin(age*42)));
  orb.rotation.y=age*14;
  for(const [i,m] of trails.entries()){
    m.rotation.x=i*.55+age*(5+i);
    m.rotation.z=i*.84-age*(4+i*.7);
  }
}
export function rushStep(previous,end,t) {
  return previous.clone().lerp(end,rushPose(t)[0]);
}
export function intersectsRush(a,b,target,r=rasenganTiming.radius) {
  const d=b.clone().sub(a), l=d.lengthSq();
  const u=l?clamp(target.clone().sub(a).dot(d)/l):0;
  return a.clone().addScaledVector(d,u).distanceTo(target)<=r;
}
