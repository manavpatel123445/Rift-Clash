import {Quaternion,Vector3} from 'three';

// A tiny, baked-in-time articulation adjustment of the final right uppercut only.
// This layer never consumes a target position, enlarges a collider or translates the fighter.
const center = 1.8847441714204334, radius = .137;
const vertical = new Vector3(0,1,0), localUp = new Vector3();
const qp = new Quaternion(), dq = new Quaternion();
const forearms = new WeakMap();
export function applyUppercutReach(actor, mixedClips){
  let d;
  for(const item of mixedClips)
    if(item.source?.name === 'S9D Combo A' && (!d || item.weight > d.weight)) d=item;
  if(!d || d.weight <= 0 || Math.abs(d.time-center) >= radius) return;
  let fore=forearms.get(actor);
  if(fore===undefined){fore=actor.bones.find(b=>b.name.replace(/[^a-z]/gi,'').toLowerCase()==='forearmr')??null;forearms.set(actor,fore);}
  if(!fore?.parent)return;
  const u=Math.abs(d.time-center)/radius;
  const weight=(.5+.5*Math.cos(Math.PI*u))*d.weight;
  fore.parent.getWorldQuaternion(qp);
  localUp.copy(vertical).applyQuaternion(qp.invert()).normalize();
  dq.setFromAxisAngle(localUp,-.117*weight);
  fore.quaternion.premultiply(dq).normalize();
}
