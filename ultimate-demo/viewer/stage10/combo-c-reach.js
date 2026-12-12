// Stage 10C, solid-collision take. Donor approach, legs and global root are
// untouched. Add two brief, authored reaches after collision stops the advance:
// low cross rolls through right clavicle and forearm; left finisher drives
// through spine and lead shoulder. Angles are character-local, not target aim.
import {Quaternion,Vector3} from 'three';
const boneMap=new WeakMap(), authored=new WeakMap();
const right=new Vector3(1,0,0),up=new Vector3(0,1,0),axis=new Vector3();
const rootRotation=new Quaternion(),parent=new Quaternion(),offset=new Quaternion(),wristBefore=new Quaternion();
const clean=s=>s.replace(/[^a-z0-9]/gi,'').toLowerCase();
const smooth=(v,a,b)=>{const u=Math.max(0,Math.min(1,(v-a)/(b-a)));return u*u*u*(u*(u*6-15)+10);};
const envelope=(t,start,peak,hold,end)=>smooth(t,start,peak)*(1-smooth(t,hold,end));
function edit(bone,direction,angle){
 if(!bone?.parent||Math.abs(angle)<1e-7)return;
 bone.parent.getWorldQuaternion(parent).invert();
 axis.copy(direction).applyQuaternion(rootRotation).applyQuaternion(parent).normalize();
 bone.quaternion.premultiply(offset.setFromAxisAngle(axis,angle)).normalize();
}
export function restoreComboCReach(actor){
 const saved=authored.get(actor);
 if(saved?.active){for(const [bone,q] of saved.rotations)bone.quaternion.copy(q);saved.active=false;}
}
export function applyComboCReach(actor,clipMix){
 let cross=0,finish=0;
 for(const d of clipMix){
  if(!d.source?.name.startsWith('S9D Combo C')||!d.weight)continue;
  cross+=d.weight*envelope(d.time,.99,1.155,1.169,1.37);
  finish+=d.weight*envelope(d.time,1.315,1.56,1.599,1.87);
 }
 if(cross+finish<.0001)return;
 let m=boneMap.get(actor);
 if(!m){m=Object.fromEntries(actor.bones.map(b=>[clean(b.name),b]));boneMap.set(actor,m);}
 let saved=authored.get(actor);
 if(!saved){saved={active:false, rotations:[m.clavicler,m.forearmr,m.handr,m.spine001,m.spine002,m.claviclel].filter(Boolean).map(b=>[b,new Quaternion()])};authored.set(actor,saved);}
 for(const [bone,q] of saved.rotations)q.copy(bone.quaternion);
 saved.active=true;
 actor.root.getWorldQuaternion(rootRotation);
 if(cross>.0001){
  m.handr.getWorldQuaternion(wristBefore);
  edit(m.clavicler,up,-.075*cross);
  edit(m.forearmr,up,-.145*cross);
  m.handr.parent.getWorldQuaternion(parent).invert();
  m.handr.quaternion.copy(parent.multiply(wristBefore)).normalize();
 }
 if(finish>.0001){
  edit(m.spine001,right,.092*finish);
  edit(m.spine002,right,.022*finish);
  edit(m.claviclel,up,-.045*finish);
 }
}
