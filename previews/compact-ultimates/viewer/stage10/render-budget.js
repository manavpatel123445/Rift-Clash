import * as T from 'three';
import {mergeGeometries} from '../vendor/three-examples/utils/BufferGeometryUtils.js';
export function batchStaticExterior(root){
 if(!root)return;
 const grouped=new Map(),pivot=4.2;
 for(const o of root.children){
  if(!o.isMesh||o.position.z<3.95||o.geometry.type!=='BoxGeometry'||!o.material||o.material.transparent)continue;
  if(!grouped.has(o.material))grouped.set(o.material,[]);
  grouped.get(o.material).push(o);
 }
 for(const [mat,arr] of grouped){
  if(arr.length<2)continue;
  const temp=arr.map(o=>{
   o.updateMatrix();
   const g=o.geometry.clone().applyMatrix4(o.matrix);g.translate(0,0,-pivot);return g;
  });
  const g=mergeGeometries(temp,false);
  for(const x of temp)x.dispose();
  if(!g)continue;
  const m=new T.Mesh(g,mat);m.position.z=pivot;root.add(m);
  for(const o of arr)o.removeFromParent();
 }
}

// Same material and transforms; the planes are double-ended room boundaries,
// not individual destructibles. One geometry per shared material.
export function batchBoundary(root){
 if(!root)return;
 const groups=new Map();
 for(const o of root.children){if(!o.isMesh||o.material.transparent)continue;if(!groups.has(o.material))groups.set(o.material,[]);groups.get(o.material).push(o);}
 for(const [mat,arr] of groups){
  if(arr.length<2)continue;
  const tmp=arr.map(o=>{o.updateMatrix();return o.geometry.clone().applyMatrix4(o.matrix);});
  const geo=mergeGeometries(tmp,false);for(const g of tmp)g.dispose();if(!geo)continue;
  for(const o of arr){o.removeFromParent();o.geometry.dispose();}
  const batch=new T.Mesh(geo,mat);batch.name='Stage 10B · boundary batch';root.add(batch);
 }
}
// Cosmetic shadows share exactly the same geometry and material. Suppress
// only their original submissions, letting prop code keep sh.visible intact.
export function batchPropShadows(props){
 if(!props?.actors)return ()=>{};
 const parent=props.root,shadows=props.actors.map(a=>a.sh);
 if(!parent||shadows.length<2)return ()=>{};
 const first=shadows[0],mat=first.material;
 if(!first.isMesh||shadows.some(s=>!s?.isMesh||s.parent!==parent||s.geometry!==first.geometry||
  s.material.opacity!==mat.opacity||!s.material.color.equals(mat.color)||
  s.material.side!==mat.side||s.material.depthWrite!==mat.depthWrite||s.material.polygonOffset!==mat.polygonOffset||
  s.material.polygonOffsetFactor!==mat.polygonOffsetFactor))return ()=>{};
 const batch=new T.InstancedMesh(first.geometry,mat,shadows.length);batch.name='Stage 10B · pooled contact shadows';
 batch.frustumCulled=false;batch.count=0;batch.instanceMatrix.setUsage(T.DynamicDrawUsage);parent.add(batch);
 for(const s of shadows)s.layers.disable(0);
 let last=-1;
 return ()=>{
  let mask=0;for(let i=0;i<shadows.length;i++)if(shadows[i].visible)mask|=1<<i;
  if(mask===last)return;last=mask;
  let count=0;for(const s of shadows)if(s.visible){s.updateMatrix();batch.setMatrixAt(count++,s.matrix);}
  batch.count=count;batch.instanceMatrix.needsUpdate=true;
 };
}
