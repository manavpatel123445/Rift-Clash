import * as T from "./vendor/three.module.min.js";

// An original static training prop only: no opponent rig, hitbox, impulse or gameplay code.
export function makeTrainingTarget(scene) {
 const root=new T.Group();root.name="Stationary training target · review fixture"; scene.add(root);
 const shell=new T.MeshStandardMaterial({color:0x274960,roughness:.79});
 const rim=new T.MeshStandardMaterial({color:0x233542,roughness:.72});
 const pad=new T.MeshStandardMaterial({color:0x7194a8,roughness:.80});
 const amber=new T.MeshStandardMaterial({color:0xd29256,roughness:.69});
 const shine=new T.MeshBasicMaterial({color:0xffd391,depthTest:false});
 const mesh=(geo,mat,x,y,z)=>{
   const m=new T.Mesh(geo,mat);m.position.set(x,y,z);root.add(m);return m;
 };
 const box=(mat,x,y,z,a,b,c)=>mesh(new T.BoxGeometry(a,b,c), mat,x,y,z);
 const cyl=(mat,x,y,z,a,b,h)=>mesh(new T.CylinderGeometry(a,b,h,20), mat,x,y,z);
 cyl(rim,0,-.001,0,.27,.30,.055);
 cyl(shell,0,.05,0,.20,.22,.064);
 cyl(rim,0,.43,0,.065,.074,.76);
 box(rim,0,1.102,.014,.423,.68,.20);
 const strike=new T.CapsuleGeometry(.192,.34,8,20);strike.scale(1,1,.51);
 mesh(strike,pad,0,1.105,-.047);
 box(amber,0,1.320,-.141,.25,.020,.012);
 box(amber,0,.901,-.141,.25,.020,.012);
 const head=new T.SphereGeometry(.137,20,12);head.scale(.97,1.14,.88);
 mesh(head,shell,0,1.606,.01);
 const light=new T.HemisphereLight(0xcce6ff,0x3f2430,2.45);light.name="Arena sky light (independent of target)";scene.add(light);
 const point=new T.DirectionalLight(0xffd2a5,1.1);point.name="Arena key light (independent of target)";point.position.set(-.94,2.979,1.97);scene.add(point);
 const pip=mesh(new T.TorusGeometry(.029,.004,6,24),shine,0,0,-.16);pip.renderOrder=10;
 const materials=[shell,rim,pad,amber];
 root.visible=false;
 return {
   place(config) {
    root.visible=!!config?.enabled;
    if(!root.visible)return;
    for(const mat of materials){const a=config.translucent?.38:1;const tr=a<1;if(mat.transparent!==tr){mat.transparent=tr;mat.needsUpdate=true;}mat.opacity=a;mat.depthWrite=!tr;}
    root.position.set(config.x??0,config.y??-.021,config.z??1.13);root.rotation.y=config.yaw??0;
    pip.visible=Array.isArray(config.marker);
    if(pip.visible){const p=new T.Vector3().fromArray(config.marker);root.updateMatrixWorld(true);root.worldToLocal(p);pip.position.set(p.x,p.y,p.z-.015);}
   },
   inspect(){return root.visible?{anchor:root.position.toArray(),stationary:true,type:"static visual pad; diagnostic only"}:null;}
 };
}
