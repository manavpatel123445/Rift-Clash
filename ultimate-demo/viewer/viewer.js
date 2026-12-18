import {installSageEye} from './stage10/sage-eye.js';
import {ULTIMATES} from './stage10/ultimate-roster.js';
import {chargeTimelineSlice} from './stage10/charge-lifecycle.js';
import {targetAt} from './stage10/training-movement.js';
import {batchStaticExterior,batchBoundary,batchPropShadows} from "./stage10/render-budget.js";
import {applyUppercutReach} from './stage10/uppercut.js';
import {applyComboCReach,restoreComboCReach} from './stage10/combo-c-reach.js';
import { Stage11Camera } from './stage10/stage11-camera.js';
import {locomotionArms} from './locomotion-arms.js';
function armClipEnabled(){return new URLSearchParams(location.search).get('limbEase')==='1';}
const LIMB_EASE_AUDITION=armClipEnabled();
import * as T from "./vendor/three.module.min.js";
import {GLTFLoader} from "./vendor/three-examples/loaders/GLTFLoader.js";
import {clone as cloneSkeleton} from "./vendor/three-examples/utils/SkeletonUtils.js";
import {mergeGeometries} from "./vendor/three-examples/utils/BufferGeometryUtils.js";
import * as stylized from "./shaders.js";
import {makeTrainingTarget} from "./target.js";
import {catalog as sequenceCatalog,compileSequence,evaluateSequence,treadmillAt} from "./animation9d.js";
import {MotionController,controllerDemos as controllerReplayCatalog,demoData,supportedInputs} from "./continuous.js";
import {ContinuousRig} from "./continuous-rig.js";

const $=id=>document.getElementById(id);
const defaults={mode:"full",quality:(["Ultra","Distant"].includes(new URLSearchParams(location.search).get("tier"))?new URLSearchParams(location.search).get("tier"):"High"),expression:"Neutral",strength:1,yaw:0,pitch:0,key:-43,left:0,right:0,blinkL:0,blinkR:0,outline:true,outlinePolicy:"auto",motionBudget:"balanced",wire:false,count:1,background:"dark",clip:"Rest",sequence:"",continuous:false,speed:1,play:false,skeleton:false,socket:false,grid:false,autoFace:true};
let state={...defaults};
const targets=["Confident","Determined","Jaw open","Smile","Angry","Shout"];
const presets={Neutral:{},Confident:{Confident:.84},Determined:{Determined:.92,"Eye close L":.12,"Eye close R":.12},"Jaw open":{"Jaw open":1},Smile:{Smile:1,Confident:.12},Angry:{Angry:1,Determined:.60},Shout:{Shout:1,Determined:.46},Pain:{Angry:.25,"Jaw open":.48,Determined:.22,"Eye close L":.42,"Eye close R":.52}};
const displayClip=name=>name.replace(/^S9D[ .:_-]+/i,"");
const clipKey=name=>displayClip(name).toLowerCase().replace(/[^a-z0-9]/g,"");
function findClip(asset,name){
 const k=clipKey(name);
 return asset.clips.find(c=>c.name===name)
   ??asset.clips.find(c=>c.name.startsWith("S9D ")&&clipKey(c.name)===k)
   ??asset.clips.find(c=>clipKey(c.name)===k)
   ??asset.clips.find(c=>({punch:["Jab","Left Punch","Right Punch"],kick:["Front Kick","Roundhouse Kick"],charge:["Rasengan Charge"],idle:["Combat Idle"]}[k]??[]).some(n=>clipKey(c.name)===clipKey(n)));
}
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x)),rad=T.MathUtils.degToRad;
const scene=new T.Scene();const trainingTarget=makeTrainingTarget(scene);scene.background=new T.Color("#342a37");
const camera=new T.PerspectiveCamera(36,1,.10,20);
const host=$("viewport"),output=$("status");
let stage10=null;
let renderer,statusText="",scenes={},visibleActors=[];
const arenaCamera=new Stage11Camera();
let modelProgress={asset:null,stage:"initializing",loaded:0,total:0,error:null};
window.stage11Render={
 progress:()=>({...modelProgress}),
 camera:()=>arenaCamera.report(),
 resetCamera:()=>arenaCamera.reset()
};
let hostSize=null;
const pools=new Map();
const perfCounters={frames:0,playbackDraws:0,readbacks:0,captureRedraws:0,ikSolves:0,ikReuses:0,lastSimulatedActors:0,lastActorCount:0,lastDistinctMixers:0,lastMixerMs:0,lastIKMs:0,decodeCount:0,sharedStaticBatches:0};
const query=new URLSearchParams(location.search);
const stage10Performance=query.get("stage10")==="1"&&query.get("perfBudget")!=="0";
const captureContext=query.get("capture")==="1",nativeHairBatching=query.get("hairBatch")!=="0";
const INKS={1:0x4a2a2b,2:0x593622,5:0x36232c,6:0x222230,8:0x4c3231};
const INKWIDTHS={1:.93,2:1.09,3:1.11,5:.91,6:.69,7:.63};
const facialNames=[...targets,"Eye close L","Eye close R"];
let sequenceInput=null, sequenceGeneration=0, sequenceClock=0;
let controlGeneration=0, currentReplay="", controlClock=0;
let latestIntent={forward:0,strafe:0,turn:0,gait:"run",guard:false}, lockSetting=true;
let controlUpdateMs=0;
let lastHUD=0, cachedHUD="";
let frameIntervals=[];
const maxClockSamples=420;
let rafTick=0,previousClock=0;const animationCadence=[];
const loader=new GLTFLoader(), templates=new Map(), clothMasks=new Map(); let loadSeq=0, liveTier="", loadedPath="", assetData;
const pixels={High:1,Ultra:1.15,Cinematic:1.35,Distant:.85};
const syncPixel=new Uint8Array(4);
const swayRotation=new T.Matrix4(),swayWorldToView=new T.Matrix4();
const swayA=new T.Quaternion(),swayB=new T.Quaternion();
const isMovableHair=o=>!/contact.core|hair.cap|scalp/i.test(o.name);
const socketGeometry=new T.SphereGeometry(.039,16,12);
const socketMaterial=new T.MeshBasicMaterial({color:0x79edff,transparent:true,opacity:.57,depthTest:false,depthWrite:false});
const gridState={worldY:-.021,spacing:.25,treadSpeed:0,scrollMeters:0};
const gridGeo=new T.PlaneGeometry(14,14).rotateX(-Math.PI/2);
const gridMat=new T.ShaderMaterial({name:"One-pass diagnostic ground grid",transparent:true,depthWrite:false,
 uniforms:{scroll:{value:0},spacing:{value:gridState.spacing},travel:{value:new T.Vector2(0,1)},center:{value:new T.Vector2()}},
 vertexShader:`varying vec2 floorXZ;void main(){floorXZ=(modelMatrix*vec4(position,1.)).xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader:`uniform float scroll;uniform float spacing;uniform vec2 travel;uniform vec2 center;varying vec2 floorXZ;
    void main(){
      vec2 p=vec2(dot(floorXZ,vec2(travel.y,-travel.x)),dot(floorXZ,travel)+scroll);
      vec2 unit=p/spacing, cell=abs(fract(unit-.5)-.5), px=max(fwidth(unit),vec2(.0001));
      vec2 lines=1.-smoothstep(px*.45,px*1.38,cell);
      float alpha=max(lines.x*.38,lines.y*.66)*(1.-smoothstep(1.15,5.5,length(floorXZ-center)))*.60;
      if(alpha<.004)discard;
      gl_FragColor=vec4(.54,.79,.84,alpha);
      #include <colorspace_fragment>
    }`});
const groundGrid=new T.Mesh(gridGeo,gridMat);
groundGrid.name="Diagnostic treadmill · world ground Y=-0.021m";groundGrid.position.y=gridState.worldY;groundGrid.visible=false;
scene.add(groundGrid);
const keyWorld=new T.Vector3(), keyHead=new T.Vector3(), keyView=new T.Vector3(), stage10GlowView=new T.Vector3();
const headBasis=new T.Matrix4(), inverseHead=new T.Matrix4(), transposeView=new T.Matrix4(), viewToHead=new T.Matrix3();
const tint=new T.Color().setRGB(.82,.61,.63),fTint=new T.Color().setRGB(.755,.57,.60);
let renderedFrames=0, latestPresented=null, animation="",animationStart=0,waveStart=0,wave=[];
const emptyInk=new T.DataTexture(Uint8Array.of(0,0,0,255),1,1);emptyInk.needsUpdate=true;
function plain(src){
 const mat=new T.MeshBasicMaterial({color:src.color?.clone()??0xffffff,map:src.map?(src.name.startsWith("V10 eye surface")?src.map.clone():src.map):null,side:src.side,
  transparent:src.transparent,opacity:src.opacity,alphaTest:src.alphaTest});
 mat.name=src.name;return mat;
}
function getRole(source,m,api){
 const r=api.roleFor(source),n=(source.name+" "+m.name).toLowerCase();
 if(!r&&/cheek.mark|lid.ink|lid.crease|lash.upper|rim.lower|nose.under|nose.line|lip.line|brow.rim|band.*strikes/.test(n))return -1;
 return r;
}
function meshList(root){const list=[];root.traverse(o=>{if(o.isMesh)list.push(o)});return list;}
function within(o,parent){for(let x=o;x;x=x.parent)if(x===parent)return true;return false;}
function batchStaticHulls(root,hulls,api,distance,keepIndices,compiled){
 root.updateMatrixWorld(true);
 const statics=hulls.filter(x=>!x.o.parent.isSkinnedMesh&&!x.o.parent.morphTargetInfluences&&within(x.o,root));
 if(statics.length<2)return {hulls,batches:0,sources:0,vertices:0,indices:0};
 let geo=compiled.staticHull;
 if(geo)perfCounters.sharedStaticBatches++;
 else{
 const rootInv=new T.Matrix4().copy(root.matrixWorld).invert();
 const authored=[];
 for(const {o,role} of statics){
  const geo=!keepIndices&&o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();
  geo.applyMatrix4(new T.Matrix4().multiplyMatrices(rootInv,o.matrixWorld));
  const count=geo.getAttribute("position").count;
  if(keepIndices&&!geo.index)geo.setIndex(Array.from({length:count},(_,i)=>i));
  for(const name of Object.keys(geo.attributes))if(!["position","normal","uv"].includes(name))geo.deleteAttribute(name);
  // Repack all accessors to a matching float-only layout.
  for(const name of ["position","normal","uv"]){
   const existing=geo.getAttribute(name),size=name==="uv"?2:3,attr=new Float32Array(count*size);
   if(existing)for(let i=0;i<count;i++){
    attr[i*size]=existing.getX(i);attr[i*size+1]=existing.getY(i);
    if(size===3)attr[i*size+2]=existing.getZ(i);
   }
   geo.setAttribute(name,new T.BufferAttribute(attr,size));
  }
  const packed=new Float32Array(count*4), taper=new Float32Array(count), sway=new Float32Array(count);
  const color=new T.Color(role===1?0x4a2a2b:role===2?0x593622:0x272038),width=role===1?.93:role===2?1.09:role===3?1.11:role===5?.91:role===6?.69:role===7?.63:.78;
  for(let i=0;i<count;i++){packed.set([color.r,color.g,color.b,width],i*4);taper[i]=role===2?1:0;sway[i]=role===2&&isMovableHair(o.parent)?1:0;}
  geo.setAttribute("shellStyle",new T.BufferAttribute(packed,4));
  geo.setAttribute("shellTaper",new T.BufferAttribute(taper,1));
  geo.setAttribute("shellSway",new T.BufferAttribute(sway,1));
  authored.push(geo);
 }
 geo=mergeGeometries(authored,false);
 for(const g of authored)g.dispose();
 if(geo)compiled.staticHull=geo;
 }
 if(!geo)return {hulls,batches:0,sources:0,vertices:0,indices:0};
 for(const {o,m} of statics){o.removeFromParent();m.dispose();}
 const material=api.makeStaticInk(),mesh=new T.Mesh(geo,material);
 mesh.name="Static painted outline batch";mesh.frustumCulled=false;mesh.renderOrder=2;root.add(mesh);
 return {hulls:[...hulls.filter(h=>!statics.includes(h)),{o:mesh,m:material,role:0,batched:true}],batches:1,sources:statics.length,vertices:geo.getAttribute("position").count,indices:geo.index?.count??0};
}
const nativeHairTargets=["S9DF.HairLag","S9DF.HairSway"];
function isNativeHair(o){
 const d=o.morphTargetDictionary;
 return !!d&&Object.keys(d).length===2&&nativeHairTargets.every((n,i)=>d[n]===i)&&o.geometry.morphTargetsRelative;
}
function hairCurves(clips,nodes){
 const names=new Set(nodes),equal=(a,b)=>a===b||!!a&&!!b&&a.length===b.length&&a.every((v,i)=>v===b[i]);
 if(names.size!==nodes.length)return false;
 for(const clip of clips){
  const wi=new Map();
  for(const t of clip.tracks){
   if(!t.name.endsWith(".morphTargetInfluences"))continue;
   const n=T.PropertyBinding.parseTrackName(t.name).nodeName;if(names.has(n))wi.set(n,t);
  }
  if(!wi.size)continue;
  if(wi.size!==names.size)return false;
  const lead=wi.values().next().value;
  for(const t of wi.values())if(t.getInterpolation()!==lead.getInterpolation()||!equal(t.times,lead.times)||!equal(t.values,lead.values))return false;
 }
 return true;
}
function transformedHairGeometry(o,mi,morphLayout){
 const m=new T.Matrix4().multiplyMatrices(mi,o.matrixWorld),g=o.geometry.clone();
 g.applyMatrix4(m);
 // Relative blend shape positions are vectors (never receive translation).
 // Relative normal deltas use the raw inverse transpose, not normalize().
 if(!isNativeHair(o)){
  // Joining a matching static core is safe: add exact zero deltas so the
  // same tracks leave it completely still. No extra base material draw.
  g.morphTargetsRelative=true;
  const n=g.getAttribute("position").count;
  for(const [k,attrs] of Object.entries(morphLayout))g.morphAttributes[k]=attrs.map(a=>new T.BufferAttribute(new a.array.constructor(n*a.itemSize),a.itemSize,a.normalized));
 }
 const positionDelta=new T.Matrix3().setFromMatrix4(m),normalDelta=new T.Matrix3().getNormalMatrix(m);
 for(const a of g.morphAttributes.position??[])a.applyMatrix3(positionDelta);
 for(const a of g.morphAttributes.normal??[])a.applyMatrix3(normalDelta);
 return g;
}
function remapHairTracks(clips,redirect){
 if(!redirect.size)return clips;
 return clips.map(source=>{
  let changed=false;const tracks=[],made=new Set();
  for(const t of source.tracks){
   const target=t.name.endsWith(".morphTargetInfluences")?redirect.get(T.PropertyBinding.parseTrackName(t.name).nodeName):null;
   if(!target){tracks.push(t);continue;}
   changed=true;
   if(made.has(target))continue;
   made.add(target);
   const x=t.clone();x.name=target+".morphTargetInfluences";tracks.push(x);
  }
  return changed?new T.AnimationClip(source.name,source.duration,tracks,source.blendMode):source;
 });
}
function makeAsset(gltf,kind,distance,ink,compiled){
 const {scene:headAsset}=gltf,root=new T.Group();root.add(headAsset);scene.add(root);
 headAsset.updateMatrixWorld(true);
 const api=stylized;
 const mount=headAsset.getObjectByName("Stage_6A_preserved_5F_head_mount")??null;
 const bones=[];headAsset.traverse(o=>{if(o.isBone)bones.push(o)});
 const headBone=bones.find(b=>/(^|[_. :|-])head$/i.test(b.name))??null;
 const canonicalRest=mount?.matrixWorld.clone()??new T.Matrix4().compose(new T.Vector3(0,1.42652,.02934),new T.Quaternion(),new T.Vector3(.292,.292,.292));
 const boneToCanonical=headBone?headBone.matrixWorld.clone().invert().multiply(canonicalRest):null;
 const helper=bones.length?new T.SkeletonHelper(headAsset):null;
 if(helper){helper.visible=false;helper.material.depthTest=false;helper.material.transparent=true;helper.material.opacity=.77;helper.renderOrder=5;scene.add(helper);}
 let clips=gltf.animations??[];const mixer=new T.AnimationMixer(headAsset);
 const clipMeta=gltf.clipMeta??{};
 const headRest=headBone?.getWorldPosition(new T.Vector3())??null;
 const socketNode=headAsset.getObjectByName("RasenganEnergySocket")??null;
 const socketMarker=socketNode?new T.Mesh(socketGeometry,socketMaterial):null;
 if(socketMarker){socketMarker.visible=false;socketMarker.renderOrder=9;}
 if(!bones.length||!clips.some(c=>c.name.startsWith("S9D ")))throw Error("Model is not a rigged Stage 9D export");

 const original=meshList(headAsset),eye={},morph=[],tone=[],flatInk=[],hulls=[],names=new Set();
 let hairBatches=0,hairSources=0,staticBaseBatches=0,staticBaseSources=0;
 const hairRedirect=new Map();let animatedHairSources=0,animatedHairBatches=0;
 {
  // All compatible, static hair locks remain the same vertex positions,
  // normals, pigment and UVs after one merge; their separate shells within
  // the mesh preserve inter-lock linework at overlap.
  const groups=new Map();
  for(const o of original){
   const role=getRole(o.material,o,api);
   const movingHair=role===2&&nativeHairBatching&&isNativeHair(o);
   if(o.isSkinnedMesh||o.morphTargetInfluences&&!movingHair||!(role===2||role===3||role===4)||o.material.transparent||!mount||!within(o,mount))continue;
   const sig=JSON.stringify([o.material.uuid,!!o.geometry.index,
    Object.entries(o.geometry.attributes).map(([k,a])=>[k,a.array.constructor.name,a.itemSize,a.normalized])]);
   if(!groups.has(sig))groups.set(sig,[]);groups.get(sig).push(o);
  }
  for(const arr of groups.values()){
    if(arr.length<2)continue;
    const movers=arr.filter(isNativeHair),moving=movers.length>0,names=movers.map(o=>o.name),layout=movers[0]?.geometry.morphAttributes;
    const layoutSignature=g=>JSON.stringify(Object.entries(g.morphAttributes).map(([k,v])=>[k,v.map(a=>[a.array.constructor.name,a.itemSize,a.normalized])]));
    if(moving&&movers.some(o=>layoutSignature(o.geometry)!==layoutSignature(movers[0].geometry)))continue;
    const sig=arr.map(o=>o.geometry.uuid+":"+o.material.uuid).join(";");
    if(moving){
     if(!compiled.hairCompatible.has(sig))compiled.hairCompatible.set(sig,hairCurves(clips,names));
     if(!compiled.hairCompatible.get(sig))continue;
    }
    let combined=compiled.staticBase.get(sig);
    if(combined)perfCounters.sharedStaticBatches++;
    else{
     const mi=mount.matrixWorld.clone().invert();
     const temp=arr.map(o=>moving?transformedHairGeometry(o,mi,layout):o.geometry.clone().applyMatrix4(new T.Matrix4().multiplyMatrices(mi,o.matrixWorld)));
     combined=mergeGeometries(temp,false);
     // Three r160 tests relative compatibility but does not copy this flag.
     if(combined&&moving)combined.morphTargetsRelative=true;
     for(const tempGeo of temp)tempGeo.dispose();
     if(combined)compiled.staticBase.set(sig,combined);
    }
    if(!combined)continue;
    const mesh=new T.Mesh(combined,arr[0].material),isHair=getRole(arr[0].material,arr[0],api)===2;
    mesh.name=isHair?"Static hair batch":"Matching static fabric or hardware batch";
    if(moving){
     mesh.name="AnimatedHairBatch_"+animatedHairBatches;
     mesh.morphTargetInfluences=movers[0].morphTargetInfluences.slice();
     mesh.morphTargetDictionary={...movers[0].morphTargetDictionary};
     for(const n of names)hairRedirect.set(n,mesh.name);
     animatedHairBatches++;animatedHairSources+=movers.length;
    }
    for(const o of arr)o.removeFromParent();
    mount.add(mesh);
    if(isHair){hairBatches++;hairSources+=arr.length;}else{staticBaseBatches++;staticBaseSources+=arr.length;}
  }
 }
 if(hairRedirect.size){
  if(!compiled.animatedClips)compiled.animatedClips=remapHairTracks(clips,hairRedirect);
  clips=compiled.animatedClips;
 }
 const meshes=meshList(root);
 const usesNativeHair=meshes.some(isNativeHair);
 for(const o of meshes){
  for(const nm of Object.keys(o.morphTargetDictionary??{}))names.add(nm);
  const src=o.material,role=getRole(src,o,api);
  const m=role>0?api.makeToon(src,role,distance,!!o.geometry.getAttribute("color"),ink,!!o.geometry.getAttribute("_s8_fold")):plain(src);
  o.material=m;
  if(role>0)tone.push({o,m,role});
  if(role<0)flatInk.push({m,base:m.color.clone()});
  if(src.name.startsWith("V10 eye surface")){
   const side=src.name.includes("surface L")?"L":"R";
   if(!m.map)throw new Error("eye texture missing for "+side);
   eye[side]=o;installSageEye(m);
  }
  if(o.morphTargetInfluences&&o.morphTargetDictionary&&facialNames.some(n=>Object.hasOwn(o.morphTargetDictionary,n))&&((mount&&within(o,mount))||/^V(?:9|10)[_. ]/i.test(o.name)))morph.push(o);
  if(o.isSkinnedMesh)o.frustumCulled=false;
  if(role>=1&&!(role===6&&/thread|stitch|welt/i.test(src.name))){
   const mat=api.makeInk(src,role,distance);
   mat.uniforms.baseColor.value.set(INKS[role]??0x272038);
   const detail=role===7||role===6&&!/footwear|sandal|tread|sole/i.test(src.name+" "+o.name);
   const hull=o.isSkinnedMesh?new T.SkinnedMesh(o.geometry,mat):new T.Mesh(o.geometry,mat);
   if(o.isSkinnedMesh){
    hull.bindMode=o.bindMode;hull.bind(o.skeleton,o.bindMatrix);
    hull.bindMatrixInverse.copy(o.bindMatrixInverse);
   }
   hull.name=o.name+" / silhouette";
   if(o.morphTargetInfluences){hull.morphTargetInfluences=o.morphTargetInfluences;hull.morphTargetDictionary=o.morphTargetDictionary;}
   hull.frustumCulled=false;hull.renderOrder=2;o.add(hull);hulls.push({o:hull,m:hull.material,role,detail});
  }
 }
 if(!tone.length)throw new Error(kind+": no recognized character materials");
 if(socketMarker)socketNode.add(socketMarker);
 const batched=mount?batchStaticHulls(mount,hulls,api,distance,true,compiled):{hulls,batches:0,sources:0,vertices:0,indices:0};
 return {kind,root,mount,headAsset,headBone,bones,boneToCanonical,canonicalRest,helper,clips,clipMeta,mixer,timeline:null,reviewTime:0,singleClock:0,motionController:null,controlRuntime:null,controlGeneration:-1,controlBudget:"",controlPlan:null,lastControlPlan:null,following:null,actorOffset:0,reviewGeneration:-1,plan:null,planClips:new Map(),clipDetails:new Map(),swayTracks:[],hairSway:new T.Vector3(),headRest,socketNode,socketMarker,bakedFace:new Map(),nativeFaceMesh:new Set(),currentClip:"Rest",action:null,eye,morph,tone,flatInk,hulls:batched.hulls,staticOutlineBatches:batched.batches,staticOutlineSources:batched.sources,staticOutlineVertices:batched.vertices,staticOutlineIndices:batched.indices,staticBaseBatches,staticBaseSources,meshes,names,hairBatches,hairSources,animatedHairBatches,animatedHairSources,usesNativeHair,sourceMeshCount:original.length,distance,ink};
}
function applyMixer(asset,dt){
 // Clear viewer overrides before mixer evaluation; untouched native channels
 // must not accidentally inherit a blink or expression from a previous frame.
 for(const o of asset.morph){const prev=asset.bakedFace.get(o);if(prev)for(let i=0;i<prev.length;i++)o.morphTargetInfluences[i]=prev[i];}
 asset.mixer.update(dt);
 for(const o of asset.morph){
  const a=asset.bakedFace.get(o)??new Array(o.morphTargetInfluences.length);
  for(let i=0;i<a.length;i++)a[i]=o.morphTargetInfluences[i];
  asset.bakedFace.set(o,a);
 }
}
function faceCue(asset){
 const clip=displayClip(asset.currentClip).toLowerCase(),action=asset.action;
 if(!action||clip==="hands fist"||clip==="hands open")return null;
 const t=action.time/Math.max(.001,action.getClip().duration);
 const bell=(a,b,c,d)=>T.MathUtils.smoothstep(t,a,b)*(1-T.MathUtils.smoothstep(t,c,d));
 const blink=(at,w)=>Math.max(0,1-Math.abs(t-at)/w)**1.45;
 if(asset.nativeFaceMesh.size)
   return {from:"Native",to:"Native",u:1,native:true,blink:0};
 if(/hit|knockback|pain|recover/.test(clip))return {from:"Neutral",to:"Pain",u:bell(.04,.17,.46,.88),blink:0};
 if(/rasengan|charge/.test(clip))return {from:"Determined",to:"Shout",u:.64*bell(.49,.58,.69,.85),blink:.74*blink(.125,.04)};
 if(/heavy|uppercut|roundhouse/.test(clip))return {from:"Angry",to:"Shout",u:.86*bell(.22,.40,.56,.79),blink:0};
 if(/punch|jab|cross|kick/.test(clip))return {from:"Determined",to:"Angry",u:.80*bell(.13,.31,.46,.77),blink:0};
 if(/sprint|block|dodge|landing|fall|pivot|turn/.test(clip))return {from:"Confident",to:"Determined",u:/sprint/.test(clip)?.82:.33+.55*bell(.08,.23,.54,.91),blink:0};
 if(/combat/.test(clip))return {from:"Confident",to:"Determined",u:.22,blink:blink(.68,.044)};
 if(/run|jump|crouch/.test(clip))return {from:"Neutral",to:"Determined",u:.57,blink:/run/.test(clip)?.72*blink(.76,.042):0};
 if(/neutral|relaxed|walk/.test(clip))return {from:"Neutral",to:"Confident",u:.16,blink:blink(.57,.045)};
 return null;
}
function applyPose(asset,rootReady=false){
 if(!rootReady){asset.root.rotation.y=rad(state.yaw);asset.root.updateMatrixWorld(true);}
 const cue=state.autoFace?faceCue(asset):null;
 const manual=presets[state.expression]??{}, override=state.expression!=="Neutral";
 for(const o of asset.morph){
  const d=o.morphTargetDictionary,native=state.autoFace&&asset.nativeFaceMesh.has(o)&&!override;
  const baked=asset.bakedFace.get(o);
  for(const target of facialNames){
   const i=d[target];if(i===undefined)continue;
   const side=/^Eye close ([LR])$/.exec(target)?.[1];
   const value=native?(baked?.[i]??0):cue&&!cue.native&&!override?
     (presets[cue.from]?.[target]??0)*(1-cue.u)+(presets[cue.to]?.[target]??0)*cue.u:(manual[target]??0);
   const animatedBlink=side&&!native&&!override?(cue?.blink??0):0;
   o.morphTargetInfluences[i]=clamp(Math.max(value*clamp(state.strength,0,1),animatedBlink,side?state["blink"+side]:0),0,1);
  }
 }
 for(const [side,control] of [["L","left"],["R","right"]]){
  const map=asset.eye[side]?.material.map;if(!map)continue;map.offset.x=.035*clamp(state[control]/100,-1,1);map.updateMatrix();
 }
}
function frameCamera(aspect,asset){
 const full=state.mode==="full"||state.count>1;
 const clip=asset?.timeline?"Jump":displayClip(state.clip);
 const jumpPad=/^(Jump|Fall|Knockback)/i.test(clip)&&full,gaitPad=/Run|Sprint|Rasengan|Kick|Dodge|Pivot/i.test(clip)&&full;
 let mid=full?(asset?.controlPlan?.airborne?1.13:jumpPad?1.03:.89):(state.mode==="torso"?1.263:1.558), wide=state.count===1?0:(state.count-1)*.86;
 let d=full?Math.max(jumpPad?3.78:gaitPad?3.54:3.10,(wide+.66)/(Math.max(.35,aspect)*.62)):(state.mode==="torso"?.82:.86);
 if(state.captureFrame){
  if(Number.isFinite(state.captureFrame.mid))mid=state.captureFrame.mid;
  if(Number.isFinite(state.captureFrame.distance))d=state.captureFrame.distance;
 }
 const target=new T.Vector3(state.captureFrame?.x??0,mid,state.captureFrame?.z??0);
 if(state.continuous&&asset?.controlPlan&&full&&state.captureFrame?.followRoot!==false)
  target.add(new T.Vector3(asset.root.position.x-asset.actorOffset,0,asset.root.position.z));
 if(!full&&asset?.headBone&&asset.headRest&&state.captureFrame?.followHead!==false){
  const p=asset.headBone.getWorldPosition(new T.Vector3());
  const r=asset.headRest.clone().applyQuaternion(asset.root.quaternion);
  target.add(p.sub(r).multiplyScalar(state.mode==="head"?.94:.56));
 }
 const el=rad(clamp(state.pitch,-45,70));const az=rad(state.captureFrame?.orbit??0);
 camera.position.set(target.x+d*Math.cos(el)*Math.sin(az),target.y+d*Math.sin(el),target.z+d*Math.cos(el)*Math.cos(az));camera.lookAt(target);
 camera.aspect=aspect;camera.updateProjectionMatrix();camera.updateMatrixWorld();
}
function animatedHairSway(asset,basis){
 const out=asset.hairSway.set(0,0,0), action=asset.action;
 if(!action||asset.usesNativeHair)return out;
 const weights=asset.controlPlan?[...asset.controlPlan.base,...asset.controlPlan.upper].map(w=>({clip:w.info.clip,time:w.time,weight:w.weight,segment:{loop:!!w.gait}}))
  :(asset.plan?.items??[{clip:action.getClip(),time:action.time,weight:1,segment:{loop:action.loop===T.LoopRepeat}}]);
 for(const item of weights){
  const {time:t,clip,weight:w}=item;
  if(w<=0)continue;
  for(const {curve,weight} of clipDetails(asset,clip).swayTracks){
   // Both tracks contribute while blending; do not snap when the label
   // switches to the dominant take halfway through a transition.
   const earlier=item.segment.loop?T.MathUtils.euclideanModulo(t-.083,clip.duration):Math.max(0,t-.083);
   swayA.fromArray(curve.evaluate(t));swayB.fromArray(curve.evaluate(earlier));
   if(swayA.dot(swayB)<0)swayB.set(-swayB.x,-swayB.y,-swayB.z,-swayB.w);
   swayA.invert().multiply(swayB);
   out.x+=w*weight*(swayA.y*.064+swayA.z*.055);
   out.y+=w*weight*swayA.z*.018;
   out.z+=w*weight*swayA.x*.074;
  }
 }
 if(out.length()>.010)out.setLength(.010);
 return out.applyMatrix4(swayRotation.extractRotation(swayWorldToView.multiplyMatrices(camera.matrixWorldInverse,basis)));
}
function adjust(asset,w,h,ratio,outlineMode,actorIndex=0){
 const mode=state.quality==="Distant"?0:state.quality==="High"?1:2;
 for(const e of Object.values(asset.eye??{}))if(e.material.userData.sageIris)e.material.userData.sageIris.value=asset.sageBlend??0;
 const basis=asset.headBone?headBasis.multiplyMatrices(asset.headBone.matrixWorld,asset.boneToCanonical):
  asset.mount?.matrixWorld??headBasis.multiplyMatrices(asset.root.matrixWorld,asset.canonicalRest);
 inverseHead.copy(basis).invert();
 keyHead.copy(keyWorld).transformDirection(inverseHead);
 keyView.copy(keyWorld).transformDirection(camera.matrixWorldInverse);
 viewToHead.setFromMatrix4(transposeView.multiplyMatrices(inverseHead,camera.matrixWorld));
 const sway=animatedHairSway(asset,basis);
 const glow=stage10?.vfx.chargeLight?.("charge-"+actorIndex);
 if(glow?.position)glow.getWorldPosition(stage10GlowView).applyMatrix4(camera.matrixWorldInverse);
 for(const {o,m,role} of asset.tone){
  m.uniforms.mode.value=mode;m.uniforms.keyHead.value.copy(keyHead);m.uniforms.keyView.value.copy(keyView);
  m.uniforms.viewToHead.value.copy(viewToHead);m.uniforms.meshToHead.value.multiplyMatrices(inverseHead,o.matrixWorld);
  m.uniforms.viewport.value.set(w,h);m.wireframe=state.wire;
  if(m.uniforms.fightTint)m.uniforms.fightTint.value=(stage10?.fight||state.trainingTarget?.duel)&&actorIndex===1?1:0;
  if(m.uniforms.localEffectPower){m.uniforms.localEffectPower.value=glow?.intensity?Math.min(glow.intensity*.10,.4):0;if(glow?.position)m.uniforms.localEffectView.value.copy(stage10GlowView);}
  if(role===2&&isMovableHair(o))m.uniforms.hairOffsetView.value.copy(sway);
 }
 for(const {o,m,role,batched,detail} of asset.hulls){
  o.visible=outlineMode!=="off"&&!(outlineMode==="selective"&&detail);
  if(!o.visible)continue;
  m.uniforms.viewport.value.set(w,h);
  if(batched){m.uniforms.pixelRatio.value=ratio;m.uniforms.hairOffsetView.value.copy(sway);continue;}
  if(role===2&&isMovableHair(o.parent))m.uniforms.hairOffsetView.value.copy(sway);
  // Face line (thin) versus hair/metal/textile (individually tuned).
  m.uniforms.inkPixels.value=(INKWIDTHS[role]??.78)*ratio;
 }
 for(const {m,base} of asset.flatInk)m.color.copy(base).multiply(asset.kind==="old"?tint:fTint);
}
function updateGroundGrid(asset){
 groundGrid.visible=!!state.grid;if(!groundGrid.visible)return;
 const motion=state.continuous?asset.controlPlan:null;
 const centerX=motion?asset.root.position.x-asset.actorOffset:0,centerZ=motion?asset.root.position.z:0;
 groundGrid.position.set(centerX,gridState.worldY,centerZ);
 gridMat.uniforms.center.value.set(centerX,centerZ);
 const metres=asset.timeline?treadmillAt(asset.timeline,asset.reviewTime):null;
 const speed=motion?Math.hypot(...motion.velocity):metres?.speed??Math.max(0,Number(asset.clipMeta[asset.currentClip]?.treadmill_m_s)||0);
 const distance=motion?0:metres?.scroll??(asset.singleClock*speed);
 const yaw=rad(state.yaw)+(motion?.yaw??asset.plan?.heading??0);
 gridMat.uniforms.travel.value.set(Math.sin(yaw),Math.cos(yaw));
 gridMat.uniforms.scroll.value=T.MathUtils.euclideanModulo(distance,gridState.spacing);
gridState.treadSpeed=speed;gridState.scrollMeters=distance;gridState.mode=motion?"world-reference":"authored-treadmill";
}
function setPlayback(s){
 state.play=s;$("play").setAttribute("aria-pressed",String(s));$("play").textContent=s?"Pause":"Play";
}
function drawScene(){
 renderer.info.reset();if(stage10){stage10.updateBatchedShadows?.();stage10.draw();}else renderer.render(scene,camera);renderedFrames++;perfCounters.frames++;
}
const crowdMatrix=new T.Matrix4(), crowdFrustum=new T.Frustum(), crowdBall=new T.Sphere(new T.Vector3(),1.45);
function actorOffsetAt(i,n){return state.trainingTarget?.humanoid&&!stage10?.fight&&i<2?0:(i-(n-1)*.5)*.86;}
function displayedOutline(tier,i,count){
 if(!state.outline||state.wire||tier==="Distant")return "off";
 if(state.outlinePolicy==="full"||state.mode!=="full")return "full";
 if(state.outlinePolicy==="selective")return "selective";
 // A hero pose keeps every shell; the fight group can skip internal
 // garment trim/metal shells without losing its main contours.
 return count>=4&&i!==Math.floor((count-1)*.5)?"selective":"full";
}
function render(draw=true){
 const active=scenes[activeKey()];if(!active)return;
 const box=hostSize??host.getBoundingClientRect();
 const manual=Number.isFinite(state.resolutionScale)?clamp(state.resolutionScale,.5,1.25):null;
 const ceiling=state.stage11Camera?Math.sqrt(3100000/Math.max(1,box.width*box.height)):Infinity;
 const ratio=Math.min(ceiling,manual??(state.fixedRaster?1:(pixels[liveTier]??1)));
 const w=Math.max(1,Math.round(box.width*ratio)),h=Math.max(1,Math.round(box.height*ratio));
 if(renderer.domElement.width!==w||renderer.domElement.height!==h){renderer.setSize(w,h,false);renderer.setViewport(0,0,w,h);}
 const angle=rad(state.key);keyWorld.set(Math.sin(angle),.43,Math.cos(angle)).normalize();
 scene.background.set(stage10?"#19263e":state.background==="gray"?"#686a71":"#211e2b");
 if(visibleActors!==active){
  for(const q of visibleActors)if(!active.includes(q)){q.root.removeFromParent();q.helper?.removeFromParent();}
  for(const q of active)if(q.root.parent!==scene)scene.add(q.root);
  visibleActors=active;
 }
 let mixerMs=0,ikMs=0,distinctMixers=0;const contactSolutions=new Map();
 for(let i=0;i<active.length;i++){
  const q=active[i];q.sageBlend=0;q.root.visible=true;q.actorOffset=actorOffsetAt(i,active.length);
  if(q.helper){
   if(state.skeleton&&q.helper.parent!==scene)scene.add(q.helper);
   else if(!state.skeleton&&q.helper.parent)q.helper.removeFromParent();
   q.helper.visible=state.skeleton;
  }
  if(state.continuous){
   const t=performance.now();ensureController(q);
   const source=state.motionBudget!=="reference"?contactSolutions.get(q.motionController):null;
   // Pose sharing needs the same rig and meshes: never between different fighters.
   if(source&&source.controlPlan===q.controlPlan&&source.fighter===q.fighter)reuseAuthoredPose(q,source);
   else {evaluateContinuous(q);distinctMixers++;}
   applyPose(q,true);
   mixerMs+=performance.now()-t;
   const plan=q.controlPlan,viewYaw=rad(state.yaw);
   const c=Math.cos(viewYaw),s=Math.sin(viewYaw);
   q.root.position.set(q.actorOffset+plan.x*c+plan.z*s,plan.y,plan.z*c-plan.x*s);
   q.root.rotation.set(0,plan.yaw+viewYaw,0);q.root.updateMatrixWorld(true);
   const k=performance.now(),peer=contactSolutions.get(q.motionController);
   if(peer&&state.motionBudget!=="reference"){
    q.controlRuntime.shareIKFrom(peer.controlRuntime,q.actorOffset-peer.actorOffset);
    perfCounters.ikReuses++;
   }else{
    const support=plan.feet.L.support||plan.feet.R.support;
    q.controlRuntime.lockFeet(plan,q.actorOffset,viewYaw);
    if(support&&plan.footLocks)perfCounters.ikSolves++;
    contactSolutions.set(q.motionController,q);
   }
   ikMs+=performance.now()-k;
  }else{
   if(q.controlPlan)exitContinuous(q);
   q.root.position.set(q.actorOffset,0,0);q.root.rotation.set(0,rad(state.yaw),0);
   applyClip(q);applyPose(q);
  }
  if(q.socketMarker)q.socketMarker.visible=state.socket&&/charge|rasengan/i.test(displayClip(q.currentClip));
 }
 const liveTarget=stage10?targetAt(state.trainingTarget,stage10.time+stage10.pendingTime):state.trainingTarget;
 if(stage10&&!stage10.fight&&liveTarget?.humanoid&&!liveTarget.duel&&active[1]){
  stage10.sparTarget=liveTarget;const peer=active[1];
  peer.root.position.set(liveTarget.x,0,liveTarget.z);
  peer.root.rotation.y=Math.PI;peer.root.updateMatrixWorld(true);
 }else if(stage10)stage10.sparTarget=null;
 trainingTarget.place(liveTarget?.humanoid?{...liveTarget,enabled:false}:liveTarget);
 const gameCamera=state.stage11Camera&&state.continuous&&active[0]&&stage10&&!stage10.fight;
 const gameTime=stage10?(stage10.time+stage10.pendingTime):0;
 if(gameCamera)arenaCamera.apply(camera,w/h,active,state.captureFrame,stage10.solid,gameTime);
 else frameCamera(w/h,active[0]);
 updateGroundGrid(active[0]);
 if(!gameCamera&&stage10?.duel.active&&!stage10.fight&&active.length===2){
  const a=active[0].root.position,b=active[1].root.position,framing=state.captureFrame;
  if(framing?.duelFollow!==false){
   const mid=new T.Vector3((a.x+b.x)*.5,Math.max(.82,.86+(a.y+b.y)*.3),(a.z+b.z)*.5);
   const defaultZ=framing?.z??0,defaultX=framing?.x??0;
   // Shift the orbit center, widening when the two fighters separate.
   camera.position.x+=mid.x-defaultX;camera.position.z+=mid.z-defaultZ;
   const span=Math.hypot(a.x-b.x,a.z-b.z);
   const away=camera.position.clone().sub(mid);away.setLength(Math.max(away.length(),2.1+span/(Math.max(.65,w/h)*1.2)));
   camera.position.copy(mid).add(away);camera.lookAt(mid);camera.updateMatrixWorld();
  }
 }
 if(stage10?.fight){
  const dt=stage10.pendingTime;stage10.pendingTime=0;stage10.time+=dt;
  if(dt){stage10.vfx.update(dt,camera,renderer.domElement.height);stage10.props.update(dt);}
  stage10.fight.pose(dt,active);stage10.fight.camera(camera,w/h);stage10.vfx.commit?.();
  const action=active[0]?.motionController?.action;
  const taken=stage10.chargeLifecycle.observe(0,action,stage10.time);
  const f=stage10.fight;
  if(taken&&f.contact!==undefined&&f.mark){
   const id=stage10.chargeLifecycle.release(0,action,f.mark.toArray(),stage10.time);
   stage10.chargeLifecycle.finish(id,'cinematic contact',stage10.time);
  }else if(taken&&f.whiffed)stage10.chargeLifecycle.cancel(0,'cinematic socket did not reach the target',stage10.time);
 }else if(stage10){
  stage10.afterPose(active,liveTarget);
  if(gameCamera&&stage10.settings.actionCamera&&stage10.live.get(active[0]))arenaCamera.protectCinematic(camera,stage10.solid);
 }
 stage10?.animeArena.userData.stage11?.(!!state.stage11Camera,stage10?.vfx.chargeLight(),state.contactShadows===false?undefined:active);
 if(draw===false)return;
 perfCounters.lastDistinctMixers=distinctMixers;perfCounters.lastMixerMs=mixerMs;perfCounters.lastIKMs=ikMs;
 const crowdCull=stage10Performance&&!stage10?.fight&&active.length>=4&&state.mode==="full"&&!state.skeleton;
 if(crowdCull)crowdFrustum.setFromProjectionMatrix(crowdMatrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
 perfCounters.culledActors=0;
 for(let i=0;i<active.length;i++){
  const asset=active[i];
  if(crowdCull&&i>0){
   crowdBall.center.copy(asset.root.position);crowdBall.center.y+=.91;
   if(!crowdFrustum.intersectsSphere(crowdBall)){asset.root.visible=false;perfCounters.culledActors++;continue;}
  }
  const q=asset,mode=displayedOutline(liveTier,i,active.length);q.outlineMode=mode;
  adjust(q,w,h,ratio,mode,i);for(const o of q.meshes)o.material.wireframe=state.wire;
 }
 drawScene();if(state.play)perfCounters.playbackDraws++;
 // FPS labels, DOM controls and transition badges do not need per-frame layout work.
 const now=performance.now(),a=active[0], action=a.action;
 if(!state.play||now-lastHUD>90){
  const motion=state.continuous?a.controlPlan:null;
  const position=motion?.time??(a.timeline?a.reviewTime:a.action?.time??0),len=motion&&currentReplay?demoData(currentReplay).duration:a.timeline?.duration??a.action?.getClip().duration??0;
  const label=(state.mode==="head"?"Face SDF":state.mode==="torso"?"Torso detail":"Motion lab")+" · "+liveTier+" · "+(motion?(currentReplay?demoData(currentReplay).label:"Continuous controls"):a.timeline?a.timeline.label:displayClip(a.currentClip));
  const tr=a.plan?.items.filter(x=>x.weight>.001).map(x=>displayClip(x.clip.name)+" "+Math.round(x.weight*100)+"%").join(" → ")??"";
  if($("labels").textContent!==label)$("labels").textContent=label;
  if($("phase").value!==position.toFixed(2)+" / "+len.toFixed(2)+" s"+(tr?" · "+tr:""))$("phase").value=position.toFixed(2)+" / "+len.toFixed(2)+" s"+(tr?" · "+tr:"");
  $("seek").disabled=motion?!currentReplay:!action;$("seek").value=String(len?clamp(position/len,0,1):0);
  if(motion){
   const v=Math.hypot(...motion.velocity),phase=(motion.phase*100).toFixed(0);
   $("controlStatus").value=(motion.action??"locomotion")+" · "+v.toFixed(2)+" m/s · "+phase+"% stride · "+Object.entries(motion.feet).filter(([,f])=>f.support).map(([k])=>k).join("/")+" support";
  }else $("controlStatus").value="Continuous controls off";
  const hud=statusText+" · "+liveTier+" · "+active.length+" actor"+(active.length!==1?"s":"")+" · "+(latestPresented?latestPresented.toFixed(1)+" FPS rAF · "+(1000/latestPresented).toFixed(1)+" ms · ":"")+renderer.info.render.calls+" draws · "+renderer.info.render.triangles.toLocaleString()+" tris";
  if(hud!==cachedHUD){output.value=hud;cachedHUD=hud;}
  lastHUD=now;
 }
}
function activeKey(){return liveTier+":"+state.count;}
async function select(){
 const ticket=++loadSeq;const tier=state.quality,count=state.count,key=tier+":"+count;
 if(!scenes[key]){
  output.value="Loading "+tier+" · "+count+" actor(s)…";
  const {template,path,digest,compiled}=await fetchTier(tier), pool=pools.get(tier)??[];
  if(template.parser.json.asset?.extras?.revision!=="Rift Clash V10 Stage 9D Continuous"||template.parser.json.asset?.extras?.qualityPass!=="Prebuilt Motion")throw Error(tier+": exact Prebuilt Motion export metadata missing");
  const clipMeta=Object.fromEntries((template.parser.json.animations??[]).map(d=>[d.name,d.extras??{}]));
  const actual=template.animations.filter(c=>c.name.startsWith("S9D ")).map(c=>c.name).sort();
  if(JSON.stringify(actual)!==JSON.stringify((await manifest).clips))throw Error(tier+": Stage 9D clip manifest differs");
  if(!clothMasks.has(tier))clothMasks.set(tier,texture("cloth-mask-"+tier+".png").then(mask=>{mask.flipY=false;mask.needsUpdate=true;return mask;}));
  const cloth=await clothMasks.get(tier);
  stylized.setGearDetail(cloth);
  if(ticket!==loadSeq)return;
  for(let i=pool.length;i<count;i++){
   // Reuse loaded actor instances across 1/2/4/6 actor views. Only bones,
   // morph weights and per-instance state are private; geometry/GLB atlases share.
   const coat=i===0&&playerFighter==="coat"?await fetchCoat(template):null;
   if(ticket!==loadSeq)return;
   const gltf=coat?{scene:cloneSkeleton(coat.template.scene),animations:coat.template.animations,clipMeta}
                  :{scene:cloneSkeleton(template.scene),animations:template.animations,clipMeta};
   const a=makeAsset(gltf,coat?"coat":"new",...assetData,coat?{staticBase:new Map(),staticHull:null,hairCompatible:new Map(),animatedClips:null}:compiled);
   if(coat)a.fighter="coat";
   a.root.removeFromParent();a.helper?.removeFromParent();pool.push(a);
  }
  pools.set(tier,pool);
  const actors=pool.slice(0,count);
  actors.path=path;actors.digest=digest;
  scenes[key]=actors;
 }
 if(ticket===loadSeq){
  liveTier=tier;loadedPath=scenes[key].path;updateClipMenu(scenes[key][0]);
  if(sequenceInput!==null)for(const actor of scenes[key]){
    ensureTimeline(actor);actor.reviewTime=clamp(sequenceClock,0,actor.timeline.duration);evaluateReview(actor);
  }
  render();if(state.play)requestPlayback();
 }
}
function pose(next={}){
 const before=state;
 const explicitClip=Object.hasOwn(next,"clip")&&!Object.hasOwn(next,"sequence");
 if(explicitClip&&!Object.hasOwn(next,"continuous"))next={...next,continuous:false};
 if(explicitClip&&sequenceInput!==null||Object.hasOwn(next,"sequence")&&!next.sequence){sequenceInput=null;sequenceGeneration++;}
 state={...state,...(explicitClip?{sequence:""}:{}),...next};
 $("continuous").checked=state.continuous;$("footLock").checked=lockSetting;
 if(before.play!==state.play){previousClock=0;animationCadence.length=0;latestPresented=null;}
 $("sequence").value=typeof sequenceInput==="string"&&sequenceCatalog().some(x=>x.id===sequenceInput)?sequenceInput:"";
 for(const id of ["mode","quality","expression","yaw","pitch","key","left","right","count","background","speed","outlinePolicy","motionBudget"])$(id).value=String(state[id]);
 $("grid").checked=state.grid;$("outline").checked=state.outline;$("wire").checked=state.wire;$("skeleton").checked=state.skeleton;$("autoFace").checked=state.autoFace;$("socket").checked=state.socket;$("clip").value=state.clip;
 setPlayback(state.play);
 if(state.play)requestPlayback();
 if(state.quality!==before.quality||state.count!==before.count||!scenes[activeKey()])return select().catch(e=>{output.value="Cannot load: "+e.message;console.error(e);throw e;});
 if(state.clip!=="Rest")state.clip=findClip(scenes[activeKey()][0],state.clip)?.name??"Rest";
 $("clip").value=state.clip;render();return Promise.resolve();
}
let manifest;
async function readModelPart(response,bytes,offset,length,onBytes){
 if(!response.body){const part=new Uint8Array(await response.arrayBuffer());if(part.byteLength!==length)throw Error("incomplete download");bytes.set(part,offset);onBytes(length);return;}
 const reader=response.body.getReader();let n=0;
 try{
  for(;;){const {done,value}=await reader.read();if(done)break;
   if(n+value.byteLength>length){await reader.cancel();throw Error("download size mismatch");}
   bytes.set(value,offset+n);n+=value.byteLength;onBytes(n);
  }
 }finally{reader.releaseLock();}
 if(n!==length)throw Error("incomplete download");
}
async function verifiedFile(name,progress){
 if(!manifest){
  manifest=(async()=>{
   const response=await fetch("./assets/stage9d-manifest.json",{cache:"no-store"});
   if(!response.ok)throw Error("Missing asset manifest. Extract the complete Stage 9D viewer ZIP.");
   const m=await response.json();
   if(m.stage!=="9D-Continuous"||m.qualityPass!=="Prebuilt Motion"||!m.sha256||!Array.isArray(m.clips))throw Error("Invalid Stage 9D manifest");
   return m;
  })();
 }
 const expected=(await manifest).sha256[name];
 if(!/^[a-f0-9]{64}$/.test(expected??""))throw Error("Missing Stage 9D hash for "+name);
 if(!globalThis.crypto?.subtle)throw Error("Open the viewer via localhost or HTTPS to verify the assets.");
 const path="./assets/"+name;
 const size={"Ultra.glb":26693904,"High.glb":24440348,"Distant.glb":20648900}[name];
 let buffer;
 if(size){
  const partSize=4500000, bytes=new Uint8Array(size), parts=new Uint32Array(Math.ceil(size/partSize));
  progress?.("download",0,size);
  await Promise.all(Array.from({length:Math.ceil(size/partSize)},async(_,i)=>{
   const length=Math.min(partSize,size-i*partSize);
   for(let attempt=0;attempt<2;attempt++){
    const cancel=new AbortController(),timeout=setTimeout(()=>cancel.abort(),30000);
    try{
     const response=await fetch(path+".part"+i+(attempt?"?retry=duel2":""),{signal:cancel.signal});
     if(!response.ok)throw Error("HTTP "+response.status);
     await readModelPart(response,bytes,i*partSize,length,received=>{
      // Monotonic UI on retry: duplicate transferred bytes never count twice.
      parts[i]=Math.max(parts[i],received);
      progress?.("download",parts.reduce((a,b)=>a+b,0),size);
     });
     break;
    }catch(error){
     if(attempt)throw Error("Couldn't download "+name+" (part "+(i+1)+"): "+(error.name==="AbortError"?"connection timed out":error.message));
    }finally{clearTimeout(timeout);}
   }
  }));
  buffer=bytes.buffer;
 }else{
  const response=await fetch(path);
  if(!response.ok)throw Error("Missing bundled Stage 9D asset: "+name);
  buffer=await response.arrayBuffer();
 }
 progress?.("verify",buffer.byteLength,buffer.byteLength);
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",buffer)),b=>b.toString(16).padStart(2,"0")).join("");
 if(digest!==expected)throw Error(name+" does not match the bundled Stage 9D build");
 return {buffer,path,digest};
}
// Optional player fighter: ?fighter=coat swaps the player (actor 0) for the
// integrity-checked Coat Fighter build. Same 66-bone rig and S9D clip names,
// so the controllers, contact ledger and effects drive it unchanged.
const playerFighter=query.get("fighter")==="coat"?"coat":"naruto";
let coatTemplate=null;
function fetchCoat(naruto){
 if(!coatTemplate)coatTemplate=(async()=>{
  const {buffer,path,digest}=await verifiedFile("CoatFighter.glb");
  const template=await loader.parseAsync(buffer,"./assets/");
  // The duel finds striking vertices by mesh name (hands: "exposed anatomy",
  // feet: "sandals"). Name the coat fighter's skin and shoe meshes the same way.
  template.scene.traverse(o=>{
   if(!o.isSkinnedMesh)return;const m=o.material?.name??"";
   if(/CF body skin \| hands/.test(m))o.name="CF exposed anatomy | hands";
   else if(/CF shoes/.test(m))o.name="CF sandals | shoes";
  });
  // Rasengan socket: Naruto's is a top-level "palm midpoint" node keyed in every
  // clip. Same motion here, so add the node and copy its tracks clip by clip.
  if(!template.scene.getObjectByName("RasenganEnergySocket")){
   const sock=new T.Object3D();sock.name="RasenganEnergySocket";template.scene.add(sock);
   const byName=new Map(naruto.animations.map(c=>[c.name,c]));
   for(const clip of template.animations){
    const src=byName.get(clip.name);if(!src)continue;
    for(const t of src.tracks)if(t.name.startsWith("RasenganEnergySocket."))clip.tracks.push(t.clone());
   }
  }
  const clips=template.animations.filter(c=>c.name.startsWith("S9D ")).map(c=>c.name).sort();
  if(JSON.stringify(clips)!==JSON.stringify((await manifest).clips))throw Error("CoatFighter.glb: clip set differs from Stage 9D");
  return {template,path,digest};
 })().catch(e=>{coatTemplate=null;throw e;});
 return coatTemplate;
}
async function fetchTier(tier){
 if(!["Ultra","High","Distant"].includes(tier))throw Error("Unknown tier: "+tier);
 if(!templates.has(tier)){
  const status={asset:tier,stage:"manifest",loaded:0,total:0,error:null}; modelProgress=status;
  templates.set(tier,(async()=>{
   try{
    const {buffer,path,digest}=await verifiedFile(tier+".glb",(stage,loaded,total)=>Object.assign(status,{stage,loaded,total}));
    status.stage="decode";
    // Keep only the parsed rig; the verified buffer is discarded.
    const template=await loader.parseAsync(buffer,"./assets/");
    perfCounters.decodeCount++;status.stage="ready";
    return {template,path,digest,compiled:{staticBase:new Map(),staticHull:null,hairCompatible:new Map(),animatedClips:null}};
   }catch(error){
    templates.delete(tier);Object.assign(status,{stage:"error",error:error.message});throw error;
   }
  })());
 }
 return templates.get(tier);
}
function updateClipMenu(asset){
 const menu=$("clip"),items=["Rest",...asset.clips.map(c=>c.name)];
 menu.replaceChildren(...items.map(n=>{const o=document.createElement("option");o.textContent=displayClip(n);o.value=n;return o;}));
 state.clip=state.clip==="Rest"?"Rest":findClip(asset,state.clip)?.name??"Rest";
 menu.value=state.clip;
}
function clipDetails(asset,clip){
 let out=asset.clipDetails.get(clip);
 if(out)return out;
 const tracked=clip.tracks.filter(t=>t.name.includes(".morphTargetInfluences")).map(t=>T.PropertyBinding.parseTrackName(t.name).nodeName);
 const facial=asset.morph.filter(mesh=>tracked.includes(mesh.name)||tracked.includes(mesh.uuid));
 const swayTracks=[];
 for(const track of clip.tracks){
  const m=/(?:^|[_. :|-])(head|neck|chest|pelvis)\.quaternion$/i.exec(track.name);
  if(m)swayTracks.push({curve:track.createInterpolant(),weight:{head:.66,neck:.31,chest:.27,pelvis:.18}[m[1].toLowerCase()]});
 }
 out={facial,swayTracks};asset.clipDetails.set(clip,out);return out;
}
function primeAction(asset,clip,looping){
 const action=asset.mixer.clipAction(clip);action.reset();
 action.setLoop(looping?T.LoopRepeat:T.LoopOnce,looping?Infinity:1);
 action.clampWhenFinished=!looping;action.play();return action;
}
function clearPlayback(asset){
 asset.controlRuntime?.restoreIK();applyMixer(asset,0);asset.mixer.stopAllAction();
 asset.currentClip="Rest";asset.action=null;asset.singleClock=0;asset.nativeFaceMesh.clear();
 asset.planClips.clear();asset.plan=null;asset.bakedFace.clear();
}
function ensureTimeline(a){
 if(a.reviewGeneration===sequenceGeneration&&a.timeline)return a.timeline;
 clearPlayback(a);
 a.timeline=compileSequence(sequenceInput,name=>findClip(a,name),a.clipMeta);
 a.reviewTime=clamp(sequenceClock,0,a.timeline.duration);
 a.reviewGeneration=sequenceGeneration;return a.timeline;
}
function evaluateReview(a){
 const plan=evaluateSequence(a.timeline,a.reviewTime);
 // There are at most two live actions. Their transforms, native expressions
 // and cloth corrective weights blend together through one mixer.
 let changed=a.planClips.size!==plan.items.length;
 if(!changed)changed=plan.items.some(x=>!a.planClips.has(x.clip));
 if(changed){
  applyMixer(a,0);
  const next=new Set(plan.items.map(x=>x.clip));
  for(const [clip,action] of a.planClips)if(!next.has(clip)){action.stop();a.planClips.delete(clip);}
  for(const item of plan.items)if(!a.planClips.has(item.clip))a.planClips.set(item.clip,primeAction(a,item.clip,item.segment.loop));
  a.nativeFaceMesh.clear();for(const c of next)for(const m of clipDetails(a,c).facial)a.nativeFaceMesh.add(m);
  a.bakedFace.clear();
 }
 for(const item of plan.items){
  const action=a.planClips.get(item.clip);
  if(!action)continue;
  action.paused=true;action.enabled=true;
  action.time=Math.min(item.time,Math.max(0,item.clip.duration-1e-6));action.setEffectiveWeight(item.weight);
 }
 a.headAsset.position.set(...plan.offset);a.headAsset.rotation.y=plan.heading;
 a.plan=plan;a.currentClip=plan.current.clip.name;
 a.action=a.planClips.get(plan.current.clip);applyMixer(a,0);
}
function applyClip(asset){
 if(sequenceInput!==null){
  ensureTimeline(asset);if(!asset.plan)evaluateReview(asset);
  return;
 }
 if(asset.timeline){
  clearPlayback(asset);asset.timeline=null;asset.reviewTime=0;asset.headAsset.position.set(0,0,0);asset.headAsset.rotation.y=0;
 }
 const clip=state.clip==="Rest"?null:findClip(asset,state.clip),name=clip?.name??"Rest";
 if(asset.currentClip===name)return;
 clearPlayback(asset);asset.currentClip=name;
 if(clip){
  for(const m of clipDetails(asset,clip).facial)asset.nativeFaceMesh.add(m);
  const loop=asset.clipMeta[clip.name]?.loop;
  const looping=typeof loop==="boolean"?loop:/^(neutral|combat idle|walk|run|sprint|fall)$/i.test(displayClip(clip.name));
  asset.action=primeAction(asset,clip,looping);
 }
 applyMixer(asset,0);
}
async function setSequence(name,opts={}){
 sequenceInput=name||null;sequenceClock=0;sequenceGeneration++;
 // Finite takes hold their reviewed final pose. For repeated comparison,
 // explicitly restart with seekSeconds(0); never snap end to start.
 await pose({sequence:!name?"":typeof name==="string"?name:"custom",play:opts.play??false,continuous:false});
 return sequenceMetric();
}
function sequenceMetric(a=scenes[activeKey()]?.[0]){
 const p=a?.plan;
 return p?{id:p.id,seconds:a.reviewTime,duration:a.timeline.duration,transition:p.transition,rootOffset:p.offset,heading:p.heading,clip:a.currentClip,
   weights:p.items.map(q=>({clip:q.clip.name,time:q.time,weight:q.weight})),
   segments:a.timeline.segments.map(q=>({clip:q.clip.name,start:q.start,end:q.end,blend:q.blend,phase:q.phase,phaseMatch:q.phaseMatch,duration:q.duration,loop:q.loop}))}:null;
}
function seekSeconds(seconds,actor=null){
 if(state.continuous&&currentReplay)return seekController(seconds);
 const A=scenes[activeKey()]??[],t=Math.max(0,Number(seconds)||0);
 if(actor===null&&sequenceInput!==null)sequenceClock=t;
 for(let i=0;i<A.length;i++){
  if(actor!==null&&i!==actor)continue;
  const q=A[i];applyClip(q);
  if(q.timeline){q.reviewTime=clamp(t,0,q.timeline.duration);evaluateReview(q);}
  else if(q.action){
   q.action.paused=false;q.action.enabled=true;
   q.action.time=clamp(t,0,Math.max(0,q.action.getClip().duration-1e-6));q.singleClock=q.action.time;applyMixer(q,0);
  }
 }
 render();
}
function seek(fraction,actor=null){
 if(state.continuous&&currentReplay)return seekController(clamp(fraction,0,1)*demoData(currentReplay).duration);
 const a=(scenes[activeKey()]??[])[actor??0];if(!a)return;
 applyClip(a);
 seekSeconds(clamp(fraction,0,1)*(a.timeline?.duration??a.action?.getClip().duration??0),actor);
}
function advance(dt){
 if(state.continuous)return stepController(dt*state.speed);
 const delta=Math.max(0,Number(dt)||0)*state.speed;
 if(sequenceInput!==null)sequenceClock+=delta;
 for(const q of scenes[activeKey()]??[]){
  applyClip(q);
  if(q.timeline){q.reviewTime=clamp(q.reviewTime+delta,0,q.timeline.duration);evaluateReview(q);}
  else {if(q.action)q.singleClock+=delta;applyMixer(q,delta);}
 }
 render();
}
async function measure(n=12){
 if(!scenes[activeKey()]?.length)return null;
 const button=$("sample");if(button.disabled)return null;button.disabled=true;
 const a=scenes[activeKey()][0],oldPlay=state.play,oldClip=state.clip,oldInput=sequenceInput,oldTime=a.timeline?a.reviewTime:a.action?.time??0;
 const testClip=oldInput!==null?(a.timeline?.label??"Transition reel"):(state.clip==="Rest"?"Combat Idle":state.clip);
 try{
  if(oldInput===null)await pose({play:false,clip:testClip});else await pose({play:false});
  const f=[];
  for(let i=-2;i<n;i++){
   const t=performance.now();await new Promise(requestAnimationFrame);
   seek(Math.max(0,i)/n);window.stage9.gpuSync({current:true});if(i>=0)f.push(performance.now()-t);
  }
  const avg=f.reduce((a,b)=>a+b,0)/f.length,p95=[...f].sort((a,b)=>a-b)[Math.ceil(.95*f.length)-1];
  return {clip:testClip,frames:n,meanMs:avg,p95Ms:p95,fps:1000/avg,calls:renderer.info.render.calls,triangles:renderer.info.render.triangles};
 }finally{
  if(oldInput===null)await pose({clip:oldClip,play:oldPlay});
  else await pose({play:oldPlay});
  seekSeconds(oldTime);button.disabled=false;
 }
}
function requestPlayback(){if(!rafTick){previousClock=0;rafTick=requestAnimationFrame(stepClip);}}
function stepClip(now){
 rafTick=0;if(!state.play){previousClock=0;return;}
 if(previousClock){
  const elapsed=Math.max(0,now-previousClock);
  animationCadence.push(elapsed);if(animationCadence.length>20)animationCadence.shift();
  frameIntervals.push(elapsed);if(frameIntervals.length>maxClockSamples)frameIntervals.shift();
  if(animationCadence.length>=4)latestPresented=1000*animationCadence.length/animationCadence.reduce((u,v)=>u+v,0);
  // Real elapsed wall time, never clamp slow frames to a 160 ms budget.
  // At low FPS some poses will not be drawn, but the take stays on time.
  advance(elapsed/1000);
 }
 if(state.continuous){
  if(currentReplay&&controlClock>=demoData(currentReplay).duration){setPlayback(false);previousClock=0;render();return;}
  previousClock=now;rafTick=requestAnimationFrame(stepClip);return;
 }
 const active=scenes[activeKey()]??[],takes=active.filter(a=>a.action);
 if(active.length&&!takes.length){setPlayback(false);previousClock=0;return;}
 if(takes.length&&takes.every(a=>a.timeline?a.reviewTime>=a.timeline.duration:a.action.clampWhenFinished&&a.action.paused)){
  setPlayback(false);previousClock=0;render();return;
 }
 previousClock=now;rafTick=requestAnimationFrame(stepClip);
}
function frameProfile(){
 const q=frameIntervals.filter(i=>i>0),n=q.length;
 if(!n)return {frames:0};
 const totalWallMs=q.reduce((s,v)=>s+v,0),mean=totalWallMs/n, sorted=[...q].sort((a,b)=>a-b);
 return {frames:n,totalWallMs,legacyCappedWallMs:q.reduce((s,v)=>s+Math.min(v,160),0),largestFrameMs:sorted.at(-1),avgFrameMs:mean,p95FrameMs:sorted[Math.min(n-1,Math.ceil(n*.95)-1)],presentedFps:1000/mean,
   slow50ms:q.filter(v=>v>50).length,slow100ms:q.filter(v=>v>100).length};
}
function motionProbe(){
 const active=scenes[activeKey()]??[];
 return active.map(a=>{
  const points={};
  for(const b of a.bones){
   const n=b.name.toLowerCase().replace(/[^a-z0-9]/g,"");
   if(/^(pelvis|head|hand[lr]|foot[lr]|lowerleg[lr]|forearm[lr])$/.test(n))points[n]=b.getWorldPosition(new T.Vector3()).toArray();
  }
  return {points,clip:a.currentClip,seconds:a.timeline?a.reviewTime:a.action?.time??0};
 });
}
function resetControllerRig(a){
 restoreComboCReach(a);
 clearPlayback(a);a.mixer.uncacheRoot(a.headAsset);
 a.controlRuntime.restoreBind();a.controlRuntime.active.clear();
 a.mixer=new T.AnimationMixer(a.headAsset);a.lastControlPlan=null;a.following=null;
}
function ensureController(a){
 if(a.motionController&&a.controlGeneration===controlGeneration&&a.controlBudget===state.motionBudget)return a.motionController;
 clearPlayback(a);a.timeline=null;a.headAsset.position.set(0,0,0);a.headAsset.rotation.y=0;
 const same=state.motionBudget!=="reference"?(scenes[activeKey()]??[]).find(x=>x!==a&&x.fighter===a.fighter&&x.motionController&&x.controlGeneration===controlGeneration&&x.controlBudget===state.motionBudget&&!x.diverged):null;
 a.motionController=same?.motionController??new MotionController(name=>findClip(a,name),a.clipMeta);
 a.diverged=false;
 // Make a rig helper once from the true neutral bind. A reused instance's
 // memoized additive clips are independent of current animation weights.
 if(!a.controlRuntime)a.controlRuntime=new ContinuousRig(a);
 resetControllerRig(a);a.controlGeneration=controlGeneration;a.controlBudget=state.motionBudget;
 const ctl=a.motionController;ctl.footLocks=lockSetting;
 if(!same){
  if(currentReplay)ctl.seekDemo(currentReplay,controlClock);
  else {ctl.setIntent(latestIntent);if(controlClock>0)ctl.advance(controlClock);}
 }
 a.controlPlan=same?.controlPlan??ctl.plan();a.lastControlPlan=null;return ctl;
}
function exitContinuous(a){
 restoreComboCReach(a);
 clearPlayback(a);a.controlRuntime?.active.clear();a.controlPlan=null;a.lastControlPlan=null;a.motionController=null;a.following=null;
 a.headAsset.position.set(0,0,0);a.headAsset.rotation.y=0;
}
function reuseAuthoredPose(a,source){
 if(a.following!==source){
  if(a.controlRuntime.active.size)resetControllerRig(a);
  a.following=source;
 }
 const r=a.controlRuntime,s=source.controlRuntime;
 restoreComboCReach(a);r.restoreIK();
 // Same checked LOD & controller plan: copy the exact current local pose
 // from one solved mixer, excluding any later leg IK modification. Cloned
 // bones and facial arrays remain private so addressing one actor forks.
 for(let i=0;i<a.bones.length;i++){
  const x=a.bones[i],y=source.bones[i];
  x.position.copy(y.position);x.scale.copy(y.scale);
  x.quaternion.copy(s.ikBackup.get(y)??y.quaternion);
 }
 a.nativeFaceMesh.clear();
 for(let i=0;i<a.meshes.length;i++){
  const x=a.meshes[i],y=source.meshes[i];if(!x.morphTargetInfluences||!y.morphTargetInfluences)continue;
  for(let k=0;k<x.morphTargetInfluences.length;k++)x.morphTargetInfluences[k]=y.morphTargetInfluences[k]??0;
  if(source.nativeFaceMesh.has(y))a.nativeFaceMesh.add(x);
  const weights=source.bakedFace.get(y);
  if(weights){
   const own=a.bakedFace.get(x)??new Array(weights.length);
   for(let k=0;k<weights.length;k++)own[k]=weights[k];
   a.bakedFace.set(x,own);
  }else a.bakedFace.delete(x);
 }
 a.headAsset.position.copy(source.headAsset.position);
 if(a.socketNode&&source.socketNode){
  a.socketNode.position.copy(source.socketNode.position);a.socketNode.quaternion.copy(source.socketNode.quaternion);a.socketNode.scale.copy(source.socketNode.scale);
 }
 a.currentClip=source.currentClip;a.action=source.action;a.lastControlPlan=a.controlPlan;
}
function evaluateContinuous(a){
 if(a.following)resetControllerRig(a);
 const q=a.controlPlan??a.motionController.plan(),r=a.controlRuntime;
 r.restoreIK();
 if(a.lastControlPlan===q)return;
 restoreComboCReach(a);
 const mix=r.mixScratch??(r.mixScratch=new Map());mix.clear();
 const add=(v,upper)=>{
  const clip=upper?r.upperClip(v.info.clip):(LIMB_EASE_AUDITION&&v.gait?locomotionArms(v.info.clip):v.info.clip);
  const existing=mix.get(clip);
  if(existing&&Math.abs(existing.time-v.time)>1e-5){
   // A repeated take (e.g. C into C) uses independent interpolants in
   // the outgoing and incoming layers rather than snapping at 50/50.
   const aliases=r.repeatClips??(r.repeatClips=new Map());
   let alt=aliases.get(clip);
   if(!alt){alt=clip.clone();alt.name=clip.name+" · outgoing";aliases.set(clip,alt);}
   mix.set(alt,{clip:alt,time:v.time,weight:v.weight,source:v.info.clip});
  }else if(existing)existing.weight+=v.weight;
  else mix.set(clip,{clip,time:v.time,weight:v.weight,source:v.info.clip});
 };
 for(const b of q.base)add(b,false);for(const b of q.upper)add(b,true);
 // Activate only actual contributing actions. All ordinary body weights
 // sum to one; masked additive clips do not replace the foot/hip layers.
 let changed=false;
 for(const [c,w] of r.active)if(!mix.has(c)){w.stop();r.active.delete(c);changed=true;}
 for(const d of mix.values())if(!r.active.has(d.clip)){r.active.set(d.clip,primeAction(a,d.clip,false));changed=true;}
 if(changed){
  a.bakedFace.clear();a.nativeFaceMesh.clear();
  for(const item of mix.values())for(const m of clipDetails(a,item.source).facial)a.nativeFaceMesh.add(m);
 }
 for(const d of mix.values()){
  const w=r.active.get(d.clip);w.enabled=true;w.paused=true;const poseT=stage10?.fight?stage10.fight.poseTime(a,d.source?.name??d.clip.name,d.time):d.time;
  w.time=Math.min(poseT,Math.max(0,d.clip.duration-1e-6));w.setEffectiveWeight(d.weight);
 }
 const leader=q.base.find(x=>x.info.name===q.current)??q.upper.find(x=>x.info.name===q.current)??q.base[0];
 a.currentClip=leader?.info.clip.name??"Rest";
 a.action=leader?(r.active.get(leader.info.clip)??r.active.get(r.upperClip(leader.info.clip))??[...r.active.values()][0]):null;
 // Directional locomotion uses controlled velocity; action clips with
 // native planar travel transfer their horizontal increments to world.
 a.headAsset.position.set(-q.recenter[0],0,-q.recenter[1]);
 a.lastControlPlan=q;applyMixer(a,0);
 if(stage10&&!stage10.fight){applyUppercutReach(a,mix.values());if(stage10.settings.solid)applyComboCReach(a,mix.values());}
}
async function setControllerEnabled(enabled=true,opts={}){
 if(enabled){
  const replay=opts.replay??"";
  if(replay&&!demoData(replay))throw Error("Unknown continuous replay: "+replay);
  currentReplay=replay;sequenceInput=null;sequenceGeneration++;controlClock=0;controlGeneration++;
  latestIntent={forward:0,strafe:0,turn:0,gait:"run",guard:false};
  $("controllerReplay").value=currentReplay;
  await pose({continuous:true,sequence:"",play:opts.play??false});return controllerState();
 }
 currentReplay="";$("controllerReplay").value="";
 await pose({continuous:false,play:false});return controllerState();
}
async function setControllerReplay(name,opts={}){return setControllerEnabled(true,{replay:name,play:opts.play??false});}
function controllerState(actor=0){
 const a=(scenes[activeKey()]??[])[actor],q=a?.controlPlan;
 if(!state.continuous||!q)return {enabled:false};
 const lean=e=>({clip:e.info.clip.name,seconds:+e.time.toFixed(6),weight:+e.weight.toFixed(6),additive:!!e.additive});
 return {enabled:true,replay:currentReplay||null,time:currentReplay?controlClock:q.time,seconds:currentReplay?controlClock:q.time,simulationSeconds:q.time,duration:currentReplay?demoData(currentReplay).duration:null,
  root:[q.x,q.y,q.z],yaw:q.yaw,velocity:q.velocity,phase:q.phase,stanceFraction:q.duty,stanceFractionRight:q.dutyR,action:q.action,current:a.currentClip,buffered:q.buffered,recovery:q.recovery,
  airborne:q.airborne,guard:q.guard,footLocks:q.footLocks,contacts:a.controlRuntime?.probes??{},worldFloorY:gridState.worldY,
  layers:{body:q.base.map(lean),upper:q.upper.map(lean)},actionLog:q.log,updateMs:controlUpdateMs};
}
function addressedControllers(actor){
 const active=scenes[activeKey()]??[];
 if(actor===null)return active.map(a=>[a,ensureController(a)]);
 const target=active[actor];if(!target)return [];
 let ctl=ensureController(target);
 if(active.some(a=>a!==target&&a.motionController===ctl)){ctl=ctl.fork();target.motionController=ctl;}
 target.diverged=true;return [[target,ctl]];
}
const userInputs=new WeakMap();
function setIntent(properties={},actor=null){
 if(!state.continuous)return {enabled:false};
 if(actor===null)latestIntent={...latestIntent,...properties};
 if(!currentReplay)for(const [a,ctl] of addressedControllers(actor)){
  userInputs.set(a,{...(userInputs.get(a)??{}),...properties});
  if(!stage10?.live.locked(a))ctl.setIntent(properties);
 }
 return controllerState(actor??0);
}
function trigger(name,actor=null,deferDraw=false){
 if(!state.continuous)return {name,status:"rejected",detail:"continuous controls off"};
 if(currentReplay)return {name,status:"rejected",detail:"deterministic replay active"};
 let result=null;const plans=new Map();
 for(const [a,ctl] of addressedControllers(actor)){
  if(stage10?.live.locked(a)&&!/^(hit|knockback|knockdown)$/.test(name)){result={name,status:'rejected',detail:'ultimate choreography active'};continue;}
  if(!plans.has(ctl)){result=ctl.trigger(name);plans.set(ctl,ctl.plan());}
  a.controlPlan=plans.get(ctl);
  if(stage10&&result?.name==='charge'){
   const found=(scenes[activeKey()]??[]).indexOf(a);
   stage10.chargeLifecycle.request(found,result,ctl.action,stage10.time);
  }
 }
 if(result===null)return {name,status:'rejected',detail:'no active fighter'};
 if(!state.play&&!deferDraw)render();return result;
}
function setFootLocks(enabled){
 lockSetting=!!enabled;$("footLock").checked=lockSetting;
 for(const a of (scenes[activeKey()]??[]))if(a.motionController){a.motionController.footLocks=lockSetting;a.controlPlan=a.motionController.plan();}
 if(state.continuous)render();return lockSetting;
}
function stepController(dt,subDraw=true){
 if(!state.continuous)return controllerState();
 if(stage10&&!stage10.fight&&state.trainingTarget?.duel&&dt>.025){
  const n=Math.min(48,Math.ceil(dt*60));
  for(let j=1;j<n;j++)stepController(dt/n,false);
  return stepController(dt/n,subDraw);
 }
 if(stage10?.fight&&stage10.fight.contact===undefined&&subDraw&&dt>.028){
  const take=scenes[activeKey()]?.[0]?.motionController?.action;
  if(take?.entry.id==='charge'&&take.t<1.68&&take.t+dt>1.27){
   const n=Math.min(30,Math.ceil(dt*85));
   for(let j=1;j<n;j++)stepController(dt/n,false);
   return stepController(dt/n,true);
  }
 }
 if(stage10&&!stage10.fight&&subDraw&&dt>.085){
  const active=scenes[activeKey()]??[];
  let remaining=dt;
  // Draw once. Earlier phase samples advance real sockets and collisions.
  for(let n=0;n<10;n++){
   const first=chargeTimelineSlice(active,stage10.orbs,remaining);
   if(remaining-first<1e-7)break;
   stepController(first,false);remaining-=first;
  }
  dt=remaining;
 }
 const start=performance.now(),delta=Math.max(0,Number.isFinite(dt)?dt:0);
 if(stage10)stage10.accumulate(delta);
 const prev=controlClock;controlClock=currentReplay?clamp(prev+delta,0,demoData(currentReplay).duration):prev+delta;
 const shared=new Map(),active=scenes[activeKey()]??[];
 if(stage10){
  if(stage10.fight&&active.length===2)stage10.fight.before(ensureController,active);
  else {
   const foe=targetAt(state.trainingTarget,stage10.time+stage10.pendingTime);
   if(foe?.duel&&active.length===2){
    const ctl=active.map(ensureController);if(ctl[0]===ctl[1])ctl[1]=addressedControllers(1)[0][1];
    stage10.duel.before(foe,active,ctl,delta,rad(state.yaw));
    stage10.setupWorld(null);
   }else{
    if(stage10.duel.active)stage10.duel.reset();
    stage10.setupWorld(foe);
   }
   if(foe?.humanoid&&!foe.duel&&active[1]){
    if(ensureController(active[0])===ensureController(active[1]))addressedControllers(1);
    const ctl=ensureController(active[1]),prior=targetAt(state.trainingTarget,stage10.time);
    ctl.readyUntil=ctl.clock+1;
    ctl.setIntent({strafe:clamp((foe.x-prior.x)/Math.max(delta,.005)*1.8,-.72,.72),
      forward:clamp((prior.z-foe.z)/Math.max(delta,.005)*1.7,-.76,.48),gait:'walk',
      guard:stage10.settings.defense==='guard'||stage10.settings.defense==='parry'});
    if(stage10.sparReaction&&ctl.action?.t!==0){
     const act=stage10.sparReaction==='block'?'block':stage10.sparReaction==='parry'?'parry':'hit';
     ctl.trigger(act);stage10.sparReaction=null;
    }
   }
  }
  const yaw=rad(state.yaw),co=Math.cos(yaw),si=Math.sin(yaw),assigned=new Set();
  for(let i=0;i<Math.max(active.length,stage10.lastActorCount??0);i++){
   const a=active[i],id='fighter'+i,offset=actorOffsetAt(i,active.length);
   if(!a||(!stage10.settings.solid&&!stage10.duel.active)||stage10.fight||(i===1&&state.trainingTarget?.humanoid&&!state.trainingTarget?.duel)){stage10.solid.setActor(id,null);if(a)ensureController(a).worldStep=null;continue;}
   const ctl=ensureController(a),x=ctl.x*co+ctl.z*si+offset,z=ctl.z*co-ctl.x*si;
   stage10.solid.setActor(id,{x,z,feetY:stage10.duel.active?ctl.plan().y-.021:a.root.position.y-.021});
   if(!assigned.has(ctl)){ctl.worldStep=(from,to,y)=>{
    if(!stage10.duel.active)return stage10.resolveWorld(from,to,y,offset,yaw,id);
    const pushed=stage10.duel.movement(i,to.x*co+to.z*si+offset,to.z*co-to.x*si,y);
    const next={x:(pushed.x-offset)*co-pushed.z*si,z:(pushed.x-offset)*si+pushed.z*co};
    const out=stage10.resolveWorld(from,next,y,offset,yaw,id);
    stage10.solid.setActor(id,{x:out.x*co+out.z*si+offset,z:out.z*co-out.x*si,feetY:y-.021});
    return out;
   };assigned.add(ctl);}
  }
  stage10.lastActorCount=active.length;
 }
 for(const a of active){
  const ctl=ensureController(a);
  if(stage10?.live.locked(a)){ctl.setIntent({forward:0,strafe:0,turn:0,guard:false});a.returnUltimateControl=true;}
  else if(a.returnUltimateControl){a.returnUltimateControl=false;ctl.setIntent(userInputs.get(a)??{forward:0,strafe:0,turn:0,guard:false});}
  if(!shared.has(ctl))shared.set(ctl,ctl.advance(controlClock-prev));
  a.controlPlan=shared.get(ctl);
 }
 perfCounters.lastSimulatedActors=shared.size;perfCounters.lastActorCount=active.length;
 controlUpdateMs=performance.now()-start;render(subDraw);return subDraw?controllerState():null;
}
function seekController(t){
 if(!state.continuous||!currentReplay)return controllerState();
 const old=controlClock;controlClock=clamp(Number(t)||0,0,demoData(currentReplay).duration);
 const shared=new Map(),active=scenes[activeKey()]??[],rewind=controlClock<old-1e-8;
 for(const a of active){
  const ctl=ensureController(a);
  if(rewind)resetControllerRig(a);
  if(!shared.has(ctl))shared.set(ctl,rewind?ctl.seekDemo(currentReplay,controlClock):ctl.advance(Math.max(0,controlClock-old)));
  a.controlPlan=shared.get(ctl);
 }
 perfCounters.lastSimulatedActors=shared.size;perfCounters.lastActorCount=active.length;
 render();return controllerState();
}
async function measureController(n=12){
 if(!state.continuous)return null;
 const start=controlClock,oldPlay=state.play;await pose({play:false});
 const f=[],updates=[];
 for(let i=-2;i<n;i++){
  const t=performance.now();await new Promise(requestAnimationFrame);stepController(1/60);window.stage9.gpuSync({current:true});
  if(i>=0){f.push(performance.now()-t);updates.push(controlUpdateMs);}
 }
 const mean=f.reduce((s,x)=>s+x,0)/n;
 const out={frames:n,fps:1000/mean,meanMs:mean,p95Ms:[...f].sort((a,b)=>a-b)[Math.ceil(n*.95)-1],simulationMeanMs:updates.reduce((s,x)=>s+x,0)/n,calls:renderer.info.render.calls,triangles:renderer.info.render.triangles};
 if(currentReplay)seekController(start);
 await pose({play:oldPlay});return out;
}
function pulse(prop){
 const started=performance.now();
 function update(now){const t=clamp((now-started)/232,0,1);pose({[prop]:Math.sin(t*Math.PI)**1.1});if(t<1)requestAnimationFrame(update);}
 requestAnimationFrame(update);
}
function setAnimation(kind){
 animation=animation===kind?"":kind;animationStart=performance.now();waveStart=0;wave=[];
 $("sweep").setAttribute("aria-pressed",String(animation==="sweep"));$("turn").setAttribute("aria-pressed",String(animation==="turn"));
 if(!animation)return;
 const original={yaw:state.yaw,key:state.key};
 const started=animationStart;
 function update(now){
  if(started!==animationStart||animation!==kind)return;
  if(waveStart){wave.push(now-waveStart);if(wave.length>25)wave.shift();}
  waveStart=now;
  if(wave.length>=5)latestPresented=1000*wave.length/wave.reduce((s,x)=>s+x,0);
  const dt=(now-started)/1000;
  if(kind==="turn")pose({yaw:((original.yaw+dt*60+180)%360)-180});
  else pose({key:Math.sin(dt*.95+Math.asin(clamp(original.key/148,-1,1)))*148});
  requestAnimationFrame(update);
 }
 requestAnimationFrame(update);
}
function displacement(name,eye){
 if(!eye.morphTargetInfluences||!eye.morphTargetDictionary)return 0;
 const old=eye.morphTargetInfluences.slice(),i=eye.morphTargetDictionary[name];
 if(i===undefined)return 0;
 eye.morphTargetInfluences.fill(0);let max=0;const a=new T.Vector3(),b=new T.Vector3();
 for(let k=0;k<eye.geometry.getAttribute("position").count;k++){
  eye.morphTargetInfluences[i]=0;eye.getVertexPosition(k,a);
  eye.morphTargetInfluences[i]=1;eye.getVertexPosition(k,b);
  max=Math.max(max,a.distanceTo(b));
 }
 eye.morphTargetInfluences.splice(0,old.length,...old);return max;
}
function hash(){
 if(!captureContext){drawScene();perfCounters.captureRedraws++;}
 perfCounters.readbacks++;
 const gl=renderer.getContext(),c=renderer.domElement, pixels=new Uint8Array(c.width*c.height*4);
 gl.readPixels(0,0,c.width,c.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
 let sum=0x811c9dc5,foreground=0;const bg=pixels.slice(0,3);
 for(let i=0;i<pixels.length;i+=4){
  if(pixels[i]!==bg[0]||pixels[i+1]!==bg[1]||pixels[i+2]!==bg[2])foreground++;
  for(let j=0;j<3;j++)sum=Math.imul(sum^pixels[i+j],0x01000193);
 }
 return {hash:(sum>>>0).toString(16),foreground,width:c.width,height:c.height,area:c.width*c.height};
}
function metric(){
 const gl=renderer.getContext(),ext=gl.getExtension("WEBGL_debug_renderer_info"),a=scenes[activeKey()]?.[0];
 if(!a)return null;
 const eyes=a.eye;
 return {renderer:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),revision:T.REVISION,webgl2:renderer.capabilities.isWebGL2,
  tier:liveTier,assetPath:loadedPath,assetSHA256:scenes[activeKey()].digest,actors:state.count,mount:a.mount?.name??null,headBone:a.headBone?.name??null,
  performance:{...perfCounters,preserveDrawingBuffer:captureContext,decodedTiers:templates.size,
   gpuGeometries:renderer.info.memory.geometries,gpuTextures:renderer.info.memory.textures,
   sceneActorNodes:[...pools.values()].flat().filter(x=>x.root.parent===scene).length,
   outlineModes:(scenes[activeKey()]??[]).map(x=>x.outlineMode),
   authoredIKPerTick:"exact; shared only for identical broadcast controllers"},
  groundGrid:state.grid?{...gridState}:null,
  continuous:controllerState(),
  transition:sequenceMetric(a),
  sequenceSeconds:a.timeline?a.reviewTime:null,sequenceDuration:a.timeline?.duration??null,
  arenaPosition:a.bones.find(b=>b.name.toLowerCase()==="pelvis")?.getWorldPosition(new T.Vector3()).toArray()??null,
  playback:frameProfile(),activePools:Object.fromEntries([...pools].map(([k,v])=>[k,v.length])),
  hairTipViewOffset:a.hairSway.toArray(),
  nativeHair:{batchedMeshes:a.animatedHairBatches,sourceLocks:a.animatedHairSources,
   weights:a.meshes.filter(isNativeHair).map(o=>[o.name,...o.morphTargetInfluences]),
   tracks:(a.action?.getClip().tracks??[]).filter(t=>t.name.startsWith("AnimatedHairBatch_")).map(t=>t.name)},
  rasenganSocket:a.socketNode?.getWorldPosition(new T.Vector3()).toArray()??null,
  headWorldQuaternion:a.headBone?.getWorldQuaternion(new T.Quaternion()).toArray()??null,
  boneTransforms:a.bones.map(o=>[o.name,o.position.toArray(),o.quaternion.toArray()]),
  skinProbe:a.meshes.filter(o=>o.isSkinnedMesh).flatMap(o=>{
   const n=o.geometry.getAttribute("position").count, p=new T.Vector3();
   return [o.name,...[.04,.17,.35,.54,.72,.91].map(i=>o.getVertexPosition(Math.floor(i*n),p).clone().toArray())];
  }),
  correctiveWeights:a.meshes.filter(o=>o.morphTargetInfluences&&!a.morph.includes(o)).map(o=>[o.name,{...o.morphTargetDictionary},o.morphTargetInfluences.slice()]),
  facialCue:state.autoFace?faceCue(a):null,
  nativeFaceMeshes:[...a.nativeFaceMesh].map(o=>o.name),
  faceWeights:a.morph.map(o=>[o.name,Object.fromEntries(Object.entries(o.morphTargetDictionary).map(([k,i])=>[k,o.morphTargetInfluences[i]]))]),
  boneCount:a.bones.length,clips:a.clips.map(c=>({name:c.name,duration:c.duration,tracks:c.tracks.length,loop:a.clipMeta[c.name]?.loop??null})),
  actorTimes:scenes[activeKey()].map(q=>q.action?.time??0),
  independentSkeletons:scenes[activeKey()].every((q,i,A)=>q.bones.length>0&&(i===0||q.bones[0]!==A[0].bones[0])),
  skinnedOutlineMeshes:a.hulls.filter(o=>o.o.isSkinnedMesh).length,
  outlineSkeletonMatch:a.hulls.filter(o=>o.o.isSkinnedMesh).every(({o})=>o.skeleton===o.parent.skeleton&&o.bindMatrix.equals(o.parent.bindMatrix)),
  sourceMeshes:a.sourceMeshCount,meshCount:a.meshes.length,hairBatches:a.hairBatches,hairSources:a.hairSources,outlineMeshes:a.hulls.length,
  clothMeshes:a.tone.filter(o=>[5,6,7].includes(o.role)).length,skinnedMeshes:a.meshes.filter(o=>o.isSkinnedMesh).length,targets:[...a.names],sdfSize:[a.distance.image.width,a.distance.image.height],
  blinks:Object.fromEntries(["L","R"].flatMap(s=>["L","R"].map(t=>[s+t,eyes[s]?displacement("Eye close "+t,eyes[s]):null]))),
  blinkWeights:["L","R"].map(s=>eyes[s]?.morphTargetInfluences?.[eyes[s]?.morphTargetDictionary?.["Eye close "+s]]??null),
  gazeOffsets:["L","R"].map(s=>eyes[s]?.material.map.offset.x??null),worldKey:[...keyWorld],headKey:[...keyHead],
  controls:{...state},renderedFrames,calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,lines:renderer.info.render.lines,
  width:renderer.domElement.width,height:renderer.domElement.height,glError:gl.getError()};

}
async function texture(url){
 const {buffer}=await verifiedFile(url);
 const blob=URL.createObjectURL(new Blob([buffer],{type:"image/png"}));
 let t;try{t=await new T.TextureLoader().loadAsync(blob);}finally{URL.revokeObjectURL(blob);}
 t.colorSpace=T.NoColorSpace;t.flipY=true;
 t.wrapS=t.wrapT=T.ClampToEdgeWrapping;t.minFilter=t.magFilter=T.LinearFilter;t.generateMipmaps=false;t.needsUpdate=true;return t;
}
async function boot(){
 renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:captureContext,alpha:false,powerPreference:"high-performance"});
 if(query.get("stage10")==="1"){const {Stage10Director}=await import("./stage10/director.js");stage10=new Stage10Director(scene,renderer,camera,host);if(stage10Performance){batchStaticExterior(stage10.set);batchBoundary(stage10.boundary);stage10.updateBatchedShadows=batchPropShadows(stage10.props);}host.style.position="relative";renderer.info.autoReset=false;}
 renderer.setPixelRatio(1);renderer.outputColorSpace=T.SRGBColorSpace;renderer.info.autoReset=false;renderer.debug.checkShaderErrors=true;
 host.append(renderer.domElement);
 assetData=await Promise.all([texture("face-sdf.png"),texture("face-ink.png")]);
 const hair=await texture("hair-strand-mask.png");hair.flipY=false;hair.needsUpdate=true;stylized.setHairDetail(hair);
 statusText=(renderer.capabilities.isWebGL2?"WebGL 2":"WebGL")+" · Three.js r"+T.REVISION;
 for(const id of ["mode","quality","expression","yaw","pitch","key","left","right","outline","wire","count","background","speed","clip","skeleton","socket","grid","autoFace","outlinePolicy","motionBudget"]){
  const selector=["mode","quality","expression","count","background","clip","speed","outlinePolicy","motionBudget"].includes(id), bool=id==="outline"||id==="wire"||id==="skeleton"||id==="socket"||id==="grid"||id==="autoFace";
  $(id).addEventListener(selector||bool?"change":"input",e=>pose({[id]:bool?e.target.checked:selector&&id!=="count"&&id!=="speed"?e.target.value:Number(e.target.value)}));
 }
 $("sample").onclick=async()=>{
   const out=$("sampleResult");out.value="Measuring…";
   try{const p=state.continuous?await measureController():await measure();if(p)out.value=(p.clip??"Continuous")+" · "+p.fps.toFixed(1)+" FPS · "+p.meanMs.toFixed(1)+" ms mean · "+p.p95Ms.toFixed(1)+" ms p95 (readback)";}
   catch(e){out.value=e.message;console.error(e);}
 };
 $("play").onclick=()=>{
  if(!state.play&&state.continuous&&currentReplay&&controlClock>=demoData(currentReplay).duration)seekController(0);
  if(!state.continuous&&!state.play&&(scenes[activeKey()]??[]).some(a=>a.timeline?a.reviewTime>=a.timeline.duration:a.action?.clampWhenFinished&&a.action.paused))seek(0);
  pose({play:!state.play});
 };
 $("sequence").replaceChildren(...([{id:"",label:"Single clip"},...sequenceCatalog()].map(({id,label})=>{
  const option=document.createElement("option");option.value=id;option.textContent=label;return option;
 })));
 $("sequence").onchange=e=>setSequence(e.target.value).catch(err=>{output.value=err.message;console.error(err);});
 document.addEventListener("visibilitychange",()=>{previousClock=0;});
 $("seek").oninput=e=>seek(Number(e.target.value));
 $("continuous").onchange=e=>setControllerEnabled(e.target.checked,{play:true});
 $("footLock").onchange=e=>setFootLocks(e.target.checked);
 $("controllerReplay").replaceChildren(...([{id:"",label:"Live inputs"},...controllerReplayCatalog()].map(({id,label})=>{
  const o=document.createElement("option");o.value=id;o.textContent=label;return o;
 })));
 $("controllerReplay").onchange=e=>e.target.value?setControllerReplay(e.target.value,{play:true}):setControllerEnabled(true,{play:true});
 const pressed=new Set(), moveKeys=new Set(["w","a","s","d","q","e","shift","f","c"]);
 const commandKeys={" ":"jump",j:"jab",k:"cross",l:"roundhouse",u:"dodge",r:"charge","1":"parry","2":"sideKick","3":"spinningKick","4":"doubleJump","5":"aerialDodge","6":"aerialAttack","7":"launcher","8":"hit","9":"knockdown","0":"getUp","-":"dash"};
 const emit=()=>setIntent({forward:Number(pressed.has("w"))-Number(pressed.has("s")),strafe:Number(pressed.has("d"))-Number(pressed.has("a")),turn:Number(pressed.has("e"))-Number(pressed.has("q")),gait:pressed.has("shift")?"sprint":pressed.has("c")?"walk":"run",guard:pressed.has("f")});
 addEventListener("keydown",e=>{
  if(!state.continuous||currentReplay||/INPUT|SELECT|TEXTAREA/.test(e.target.tagName))return;
  const k=e.key.toLowerCase();if(!moveKeys.has(k)&&!commandKeys[k])return;e.preventDefault();
  if(moveKeys.has(k)){pressed.add(k);emit();}else if(!e.repeat)trigger(commandKeys[k]);
 });
 addEventListener("keyup",e=>{if(pressed.delete(e.key.toLowerCase()))emit();});
 addEventListener("blur",()=>{if(pressed.size){pressed.clear();emit();}});
 $("controllerAction").replaceChildren(...supportedInputs().map(k=>{const o=document.createElement("option");o.value=k;o.textContent=k;return o;}));
 $("triggerAction").onclick=()=>trigger($("controllerAction").value);
 $("blinkL").onclick=()=>pulse("blinkL");$("blinkR").onclick=()=>pulse("blinkR");
 $("sweep").onclick=()=>setAnimation("sweep");$("turn").onclick=()=>setAnimation("turn");$("reset").onclick=()=>{if(animation)setAnimation(animation);pose(defaults);};
 let start=null;
 host.onpointerdown=e=>{start={x:e.clientX,yaw:state.yaw,id:e.pointerId};host.setPointerCapture(e.pointerId);};
 host.onpointermove=e=>{if(start?.id===e.pointerId)pose({yaw:((start.yaw+(e.clientX-start.x)*.53+900)%360)-180});};
 host.onpointerup=host.onpointercancel=()=>{start=null;};
 new ResizeObserver(entries=>{hostSize=entries[0]?.contentRect??null;render();}).observe(host);
 window.stage10=stage10?{
  configure:o=>stage10.configure(o),reset:()=>stage10.reset(),unlock:()=>stage10.unlock(),
  devContact:()=>stage10.debugContact(scenes[activeKey()][0],state.trainingTarget),
  startFight:async(opts={})=>{const {FightTake}=await import('./stage10/fight-take.js');stage10.stopFight();stage10.reset();stage10.props.root.visible=false;stage10.boundary.visible=false;stage10.solid.setDebug(false);for(const mark of stage10.props.marks)scene.add(mark.group);
   stage10.movedSet=stage10.set.children.filter(o=>o.position.z>=3.95);for(const o of stage10.movedSet)o.position.z+=2.8;
   stage10.duel.reset();stage10.fight=new FightTake(stage10,opts);await pose({count:2,trainingTarget:{enabled:false},play:false,continuous:true,outlinePolicy:"auto"});
   return true;},
  startUltimateTake:async(opts={})=>{
   const {createCinematic}=await import('./stage10/cinematic-session.js');
   stage10.stopFight();stage10.reset();stage10.solid.setDebug(false);
   stage10.movedSet=stage10.set.children.filter(o=>o.position.z>=3.95);
   for(const o of stage10.movedSet)o.position.z+=2.8;
   stage10.duel.reset();stage10.fight=await createCinematic(stage10,opts);stage10.configure();
   await pose({count:2,trainingTarget:{enabled:false},play:false,continuous:true,outlinePolicy:"auto"});
   addressedControllers(0);addressedControllers(1);
   return true;
  },
  stopFight:()=>stage10.stopFight(),
  fightState:()=>{const f=stage10.fight;return f?{phase:f.phase,sequence:f.sequence??null,label:f.sequenceLabel??null,t:f.last,events:f.events,gap:f.gap,brace:f.brace,followThrough:f.followThrough,height:f.height,z:f.defenderZ,defender:controllerState(1).current}:null;},
  debug:()=>stage10.stats(),events:()=>stage10.events.slice(),chargeLedger:o=>stage10.chargeLifecycle.inspect(o),
  profile:on=>stage10.setProfiling(on),
  fireElement:k=>stage10.fireElement(k,scenes[activeKey()]?.[0]),
  liveUltimate:()=>{const a=scenes[activeKey()]?.[0],p=stage10.live.get(a);return p?{id:p.recipe.id,elapsed:stage10.time-p.start,phase:p.outcome??(p.releasedAt===undefined?'charge':'released'),duration:p.recipe.total}:null;},
  ultimateEnergy:()=>Math.min(1,Math.max(0,(stage10.time-stage10.ultimateAt)/8)),
  ultimate:(key='kurama')=>{
   const a=scenes[activeKey()]?.[0];if(!a)return {status:'rejected',reason:'Fighter unavailable'};
   const recipe=ULTIMATES[key];if(!recipe)return {status:'rejected',reason:'Not a playable ultimate'};
   if(stage10.fight)return {status:'rejected',reason:'Exit the replay first'};
   if(stage10.time-stage10.ultimateAt<recipe.recharge)return {status:'rejected',reason:'Ultimate energy is recharging'};
   if(stage10.elementCasts.length>=6)return {status:'rejected',reason:'Active attack limit'};
   if(a.motionController?.action&&a.motionController.action.exit===null)return {status:'rejected',reason:'Finish the current action first'};
   const out=trigger("heavy",0,true);
   if(out?.status==='accepted'){
    stage10.queueSpecial(a,recipe.id);stage10.ultimateAt=stage10.time;stage10.live.begin(a,recipe,a.motionController?.action);
    stage10.record({event:'ultimate-accepted',element:recipe.id,actor:0,cost:100});
   }
   if(!state.play)render();return out;
  },
  benchmarkUltimates:()=>{const actors=scenes[activeKey()]??[];return actors.map(a=>stage10.fireElement("tailed-beast-bomb",a,{ultimate:true,warmup:.625}));},
  benchmarkMixed:()=>{
   const picks=['charge','fire','wind','charge','ice','dark'];
   const active=scenes[activeKey()]??[];
   const outcomes=active.map((a,i)=>{const skill=picks[i%picks.length];return {actor:i,skill,result:skill==='charge'?trigger(skill,i,true):stage10.fireElement(skill,a)};});
   if(!state.play)render();return outcomes;
  },
  benchmarkSpecials:()=>{
   const outcomes=(scenes[activeKey()]??[]).map((q,i)=>trigger("charge",i,true));
   if(!state.play)render();return outcomes;
  },
  duelState:()=>stage10.duel.snapshot(),
  sparringTarget:()=>stage10.sparTarget?{anchor:[stage10.sparTarget.x,stage10.sparTarget.y,stage10.sparTarget.z],humanoid:true,stationary:stage10.sparTarget.motion==='fixed',type:'Humanoid diagnostic hurt volumes'}:null,
  fxProbe:()=>{
   const bounds=new T.Box3(),part=new T.Box3();
   const cameraCount=renderer.info.render.calls;
   return {draws:cameraCount,lighting:scene.children.filter(n=>n.isLight).map(n=>({name:n.name,visible:n.visible,intensity:n.intensity})),
    orbs:[...(stage10.vfx.charges?.entries()??[])].map(([id,c])=>{
     bounds.makeEmpty();const group=c.g??c.group;
     if(group){group.updateMatrixWorld(true);group.traverseVisible(n=>{if(!n.geometry||!n.isMesh)return;
      if(!n.geometry.boundingBox)n.geometry.computeBoundingBox();
      part.copy(n.geometry.boundingBox).applyMatrix4(n.matrixWorld);bounds.union(part);
     });}
     return {id,visible:!!group?.visible,scale:group?.scale.toArray(),size:bounds.isEmpty()?[0,0,0]:bounds.getSize(new T.Vector3()).toArray(),center:group?.getWorldPosition(new T.Vector3()).toArray(),power:c.power??null};
    })};
  },
  renderStats:()=>({calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,points:renderer.info.render.points,memory:{...renderer.info.memory},frame:frameProfile(),controllerMs:controlUpdateMs,mixerMs:perfCounters.lastMixerMs,ikMs:perfCounters.lastIKMs,gpuRenderer:(()=>{const g=renderer.getContext(),e=g.getExtension("WEBGL_debug_renderer_info");return e?g.getParameter(e.UNMASKED_RENDERER_WEBGL):g.getParameter(g.RENDERER);})()}),
 }:null;
 window.stage9Continuous=window.stage9D=window.stage9={targetProbe:()=>trainingTarget.inspect(),
 boneWorld:(names=[])=>{const b=scenes[activeKey()]?.[0]?.bones??[], key=n=>n.toLowerCase().replace(/[^a-z0-9]/g,"");return names.length?Object.fromEntries(names.map(n=>[n,b.find(o=>key(o.name)===key(n))?.getWorldPosition(new T.Vector3()).toArray()??null])):Object.fromEntries(b.map(o=>[o.name,o.getWorldPosition(new T.Vector3()).toArray()]));},setControllerEnabled,setControllerReplay,controllerReplayCatalog,seekController,stepController,setIntent,trigger,controllerState,setFootLocks,measureController,pose,seek,seekSeconds,setSequence,sequenceCatalog,sequenceMetric,advance,metric,measure,motionProbe,frameProfile,resetFrameProfile:()=>{frameIntervals=[];},pixelHash:hash,render,gpuSync:(options={})=>{
  if(!captureContext&&!options.current){drawScene();perfCounters.captureRedraws++;}
  perfCounters.readbacks++;
  const gl=renderer.getContext();gl.readPixels(renderer.domElement.width>>1,renderer.domElement.height>>1,1,1,gl.RGBA,gl.UNSIGNED_BYTE,syncPixel);
  return syncPixel[0]+syncPixel[1]+syncPixel[2]+syncPixel[3];
 }};await pose(defaults);
}
boot().catch(e=>{Object.assign(modelProgress,{stage:"error",error:e.message});output.value="Unable to start: "+e.message;console.error(e);});
