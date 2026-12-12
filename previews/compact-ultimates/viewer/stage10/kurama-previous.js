import * as T from 'three';
import {mergeGeometries} from '../vendor/three-examples/utils/BufferGeometryUtils.js';

// Original hand-authored shape, no licensed game mesh or sprite. +Z is forward.
const V=(x,y,z)=>new T.Vector3(x,y,z), X=V(1,0,0), Y=V(0,1,0), PI=Math.PI;
const s=x=>{x=T.MathUtils.clamp(x,0,1);return x*x*(3-2*x);};
const c=(x)=>new T.Color(x).convertLinearToSRGB();
const COL={skin:0xff831b,ears:0x9c3317,teeth:0xffe9b8,ink:0x2d1017,mark:0x221014,eye:0xffdf71,pupil:0x140610,tail:0xf78516};
function geometry(pts,ind,uv){
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pts,3));g.setIndex(ind);g.setAttribute('uv',new T.Float32BufferAttribute(uv??new Float32Array(pts.length/3*2),2));g.computeVertexNormals();return g;
}
function patch(points,order){
 return geometry(points.flatMap(p=>p),order??points.slice(2).flatMap((_,i)=>[0,i+1,i+2]));
}
function mirror(p,d){return p.map(([x,y,z])=>[x*d,y,z]);}
function loft(rows,res=12,power=.84){
 // Profile endpoints are centered and the front ring is rounded into the nose wedge.
 const xyz=[],uv=[],ix=[];
 rows.forEach(([z,y,w,h],j)=>{
  for(let i=0;i<res;i++){
   const q=2*PI*i/res,u=Math.cos(q),v=Math.sin(q);
   xyz.push(w*Math.sign(u)*Math.abs(u)**power,y+h*Math.sign(v)*Math.abs(v)**power,z);
   uv.push(i/res,j/(rows.length-1));
   if(j<rows.length-1){const a=j*res+i,b=j*res+(i+1)%res;ix.push(a,b,a+res,b,b+res,a+res);}
  }
 });
 return geometry(xyz,ix,uv);
}
// Back and underside have independent contours: high tucked waist, deep
// sternum, forward shoulder blade, and a low, tapering pelvis.
function trunk(sections,res=24){
 const bands=sections.map(([z,w,back,belly])=>V(w,back,belly));
 // Interpolate each authored section at its actual longitudinal location.
 const path=new T.CatmullRomCurve3(bands,false,'catmullrom',.45);
 return loft(Array.from({length:51},(_,j)=>{
  const t=j/50, i=Math.min(sections.length-2,Math.floor(t*(sections.length-1)));
  const u=t*(sections.length-1)-i;
  const z=T.MathUtils.lerp(sections[i][0],sections[i+1][0],u);
  const v=path.getPoint(t);
  return [z,(v.y+v.z)/2,Math.max(.014,v.x),(v.y-v.z)/2];
 }),res,1.12);
}
function tube(points,shape,segments=18,k=10,id=.5){
 const road=new T.CatmullRomCurve3(points),f=road.computeFrenetFrames(segments,false);
 const pts=[],ix=[],uv=[];
 for(let i=0;i<=segments;i++){
  const t=i/segments,p=road.getPointAt(t),[w,h]=shape(t);
  for(let j=0;j<k;j++){
   const a=j/k*2*PI, q=p.clone().addScaledVector(f.normals[i],w*Math.cos(a)).addScaledVector(f.binormals[i],h*Math.sin(a));
   pts.push(...q.toArray());uv.push(t,id);
   if(i<segments){const m=i*k+j,n=i*k+(j+1)%k;ix.push(m,n,m+k,n,n+k,m+k);}
  }
 }
 return geometry(pts,ix,uv);
}
function taper(points,width,depth=width,k=8){
 return tube(points,(t)=>[(.008+width*(1-t)**.63),(.008+depth*(1-t)**.69)],12,k);
}
function batch(parts){
 const out=mergeGeometries(parts);for(const p of parts)p.dispose();return out;
}
function plantedGeometry(g){
 const positions=g.getAttribute('position');
 const weights=new Float32Array(positions.count);
 for(let i=0;i<positions.count;i++)weights[i]=1-s((positions.getY(i)-.15)/1.00);
 g.setAttribute('plantWeight',new T.BufferAttribute(weights,1));return g;
}
function solid(color,{band=true,twist=0,edge=.42,fine=0}={}){
 const m=new T.ShaderMaterial({side:T.DoubleSide,toneMapped:false,
 uniforms:{ink:{value:c(color)},alpha:{value:0},tick:{value:0},band:{value:band?1:0},rim:{value:edge},twist:{value:twist},trail:{value:fine},plantPose:{value:new T.Matrix4()}},
 vertexShader:`uniform float tick,twist;uniform mat4 plantPose;attribute float plantWeight;varying vec3 N,P;varying vec2 U;void main(){
  U=uv;vec3 p=position;float tip=uv.x*uv.x*twist;
  p.x+=sin(tick*5.+uv.y*28.+uv.x*5.1)*.19*tip;
  p.y+=sin(tick*4.3-uv.y*32.+uv.x*4.4)*.135*tip;
  p.z+=cos(tick*5.7+uv.y*21.+uv.x*4.5)*.19*tip;
  p=mix(p,(plantPose*vec4(p,1.)).xyz,plantWeight);
  N=normalize(mat3(modelMatrix)*mix(normal,mat3(plantPose)*normal,plantWeight));P=(modelMatrix*vec4(p,1.)).xyz;
  gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);}`,
 fragmentShader:`uniform vec3 ink;uniform float alpha,tick,band,rim,trail;varying vec3 N,P;varying vec2 U;
  float hash(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
  void main(){
   if(alpha<.999 && hash(floor(gl_FragCoord.xy))>alpha)discard;
   vec3 n=normalize(N)*(gl_FrontFacing?1.:-1.);
   vec3 eye=normalize(cameraPosition-P);
   float l=dot(n,normalize(vec3(-.51,.73,.41)));
   float light=mix(.42,.70,smoothstep(.04,.095,l));light=mix(light,1.02,smoothstep(.47,.535,l));
   float r=pow(1.-clamp(dot(n,eye),0.,1.),2.4);
   float edge=smoothstep(.54,.73,r)*rim;
   vec3 color=mix(ink,ink*vec3(light*1.13,light*.67,light*.43),band);
   color=mix(color,vec3(1.,.68,.22),edge);
   float bands=.5+.5*sin(6.6*U.x-.77*tick+2.1*sin(U.y*64.)+3.1*sin(U.x*10.+U.y*23.));
   color=mix(color,vec3(1.,.63,.19),trail * smoothstep(.91,.97,bands) * .3);
   gl_FragColor=vec4(color,1.);
  }`});
 m.defaultAttributeValues.plantWeight=[0];return m;
}
function mesh(g,m){return new T.Mesh(g,m);}
export class KuramaAvatar {
 constructor(scene,{cinematic=false}={}){
  this.cinematic=cinematic;
  this.root=new T.Group();this.root.name='Kurama / original angular nine-tail avatar';this.root.visible=false;scene.add(this.root);
  this.torso=new T.Group();this.root.add(this.torso);
  this.head=new T.Group();this.head.position.set(0,1.78,.11);this.torso.add(this.head);
  this.jaw=new T.Group();this.jaw.position.set(0,-.16,-.04);this.head.add(this.jaw);
  const skin=solid(COL.skin),tail=solid(COL.tail,{twist:1,edge:.74,fine:1}),amber=solid(COL.ears,{edge:.28}),ink=solid(COL.mark,{band:false,edge:0}),ivory=solid(COL.teeth,{edge:.15}),eyes=solid(COL.eye,{band:false,edge:.1}),pupil=solid(COL.pupil,{band:false,edge:0});
  this.materials=[skin,tail,amber,ink,ivory,eyes,pupil];
  this.plantPose=new T.Matrix4();skin.uniforms.plantPose.value=ivory.uniforms.plantPose.value=this.plantPose;
  const all=(group,g,m)=>{const my=mesh(g,m);group.add(my);return my;};
  const rear=[];
  for(let k=0;k<9;k++){
   const f=(k-4)/4, curl=1-Math.abs(f), wave=Math.sin(k*1.79);
   rear.push(tube([
    V(.16*f,1.06+.055*wave,-1.84),V(.58*f,1.01+.18*curl,-2.21),
    V(f*(1.47+.10*wave),1.10+.71*curl,-2.65+.24*wave),
    V(f*(2.39+.16*wave),1.62+1.18*curl,-2.43+.42*wave),
    V(f*(2.40+.19*wave),1.86+1.57*curl,-1.80+.53*wave),
   ],t=>{const r=(.115+.23*Math.sin(PI*t*.93))*(1-t)**.72+.004;return [r,r*.70]},22,9,k/8));
  }
  this.tailFan=all(this.torso,batch(rear),tail);
  const clawParts=[];
  for(const side of [-1,1]){
   const stagger=side===1?.18:-.13;
   const x=.52+(.025*side), z=.52+stagger;
   const fore=[
    V(side*.39,1.45,-.21+stagger*.3), V(side*.58,1.17,-.27+stagger*.36),
    V(side*.61,.83,-.19+stagger*.45), V(side*x,.47,.14+stagger*.76),
    V(side*x,.21,z-.05), V(side*x,.103,z+.03)
   ];
   const hip=side*(.38+.025*side), hz=-1.65-stagger;
   const hind=[
    V(side*.27,1.22,-1.48),V(hip,.99,-1.53-stagger*.4),
    V(side*.55,.67,-1.24-stagger*.55),V(side*.57,.34,hz-.21),
    V(side*.55,.17,hz+.005),V(side*.56,.105,hz+.16)
   ];
   const frontWidth=t=>.076+.175*(1-t)**1.48+.018*Math.exp(-(((t-.28)/.16)**2));
   const rearWidth=t=>.073+.209*(1-t)**1.50+.045*Math.exp(-(((t-.23)/.18)**2));
   for(const [id,p,w] of [['fore',fore,frontWidth],['hind',hind,rearWidth]]){
    const leg=all(this.torso,plantedGeometry(tube(p,t=>[w(t),w(t)*.79],24,13)),skin);
    leg.name=id+(side<0?'_L':'_R');
    // Give digits their own sculpted wedges; the paw itself has a flat pad.
    const end=p.at(-1), paw=loft([
     [end.z-.17,.115,.059,.065],[end.z-.09,.120,.132,.094],
     [end.z+.03,.107,.167,.081],[end.z+.145,.078,.147,.057],
     [end.z+.218,.062,.100,.038],[end.z+.228,.059,.024,.019]
    ],14,.77).translate(end.x,0,0);
    const pawMesh=all(this.torso,plantedGeometry(paw),skin);pawMesh.name=leg.name+'_paw';
    for(const j of [-1,0,1]){
     const px=end.x+j*.102, pz=end.z+(j===0?.212:.192);
     const claw=taper([V(px,.069,pz-.038),V(px,.054,pz+.022),V(px,.035,pz+.055)],.029,.028,6);
     clawParts.push(claw);
    }
   }
  }
  this.bodySkin=all(this.torso,batch([
   trunk([[-1.98,.027,1.06,1.01],[-1.88,.25,1.21,.89],[-1.66,.39,1.36,.87],
     [-1.40,.36,1.39,.98],[-1.15,.30,1.43,1.05],[-.86,.35,1.49,.97],
     [-.60,.43,1.58,.80],[-.32,.51,1.67,.72],[-.08,.49,1.69,.87],
     [.15,.36,1.68,1.12],[.39,.28,1.74,1.34],[.56,.17,1.75,1.52],[.62,.025,1.68,1.64]]),
   ...[-1,1].flatMap(d=>[
    taper([V(d*.36,1.52,.12),V(d*.49,1.47,-.18),V(d*.57,1.31,-.53),V(d*.54,1.19,-.65)],.132,.11),
    taper([V(d*.23,1.54,.40),V(d*.37,1.51,.16),V(d*.43,1.36,-.14)],.143,.115),
   ])
  ]),skin);
  this.bodySkin.name='Canine trunk / dorsal ridge and abdominal tuck';
  const headSkin=[
   loft([[-.67,.045,.08,.15],[-.52,.11,.41,.33],[-.34,.12,.51,.37],[-.095,.12,.51,.359],[.14,.095,.461,.308],[.36,.038,.358,.242],[.57,-.015,.259,.157],[.82,-.042,.203,.102],[.966,-.056,.129,.063],[.996,-.056,.017,.023]],16),
  ];
  for(const d of [-1,1]){
   headSkin.push(tube([V(d*.287,.356,-.26),V(d*.407,.641,-.32),V(d*.464,.903,-.45),V(d*.503,1.125,-.49)],t=>{const a=.008+.266*(1-t)**.85;return [a,a*.41]},14,6));
   headSkin.push(taper([V(d*.35,.023,-.265),V(d*.54,.024,-.37),V(d*.71,-.025,-.64)],.207,.18));
   headSkin.push(taper([V(d*.385,-.115,-.23),V(d*.569,-.125,-.37),V(d*.687,-.16,-.675)],.162,.11));
   headSkin.push(taper([V(d*.447,.177,-.31),V(d*.55,.198,-.50),V(d*.643,.233,-.654)],.144,.105));
   all(this.head,patch(mirror([[.184,.385,-.14],[.365,.41,-.117],[.477,.987,-.437],[.311,.673,-.238]],d)),amber);
   // Planar slanted eye mask, located a fraction beyond the visible cheek.
   const markings=[[.248,.110,.568],[.288,.225,.490],[.424,.288,.209],[.504,.325,-.093],[.510,.361,-.298],[.449,.113,-.168],[.353,.035,.321]];
   const eye=[[.261,.134,.561],[.350,.192,.442],[.445,.224,.232],[.390,.138,.349]];
   all(this.head,patch(mirror(markings,d),[0,1,6,1,2,6,2,3,5,2,5,6,3,4,5]),ink);
   all(this.head,patch(mirror([[.322,.324,-.154],[.487,.301,-.139],[.466,.742,-.310],[.370,.503,-.206]],d)),ink);
   all(this.head,patch(mirror(eye,d),[0,1,3,1,2,3]),eyes);
   all(this.head,patch(mirror([[.350,.183,.446],[.373,.202,.406],[.363,.142,.414],[.346,.144,.445]],d)),pupil);
   for(let j=0;j<3;j++)all(this.head,patch(mirror([[.315+j*.021,.044-j*.044,.527-j*.049],[.464+j*.021,.013-j*.037,.036-j*.035],[.527+j*.018,-.020-j*.042,-.097-j*.028],[.456+j*.029,-.012-j*.039,.038-j*.037]],d)),ink);
  }
  all(this.head,batch(headSkin),skin);
  all(this.head,patch([[0,.015,1.010],[-.156,-.032,1.005],[-.08,-.092,1.003],[.069,-.092,1.004],[.156,-.030,1.005]]),ink);
  all(this.head,loft([[.16,-.14,.224,.07],[.32,-.147,.312,.066],[.59,-.14,.225,.06],[.82,-.137,.168,.057],[.97,-.121,.089,.02]],12),ink);
  all(this.jaw,loft([[.14,-.045,.12,.025],[.36,-.062,.29,.09],[.57,-.068,.23,.075],[.81,-.042,.160,.068],[.96,-.030,.103,.042],[.986,-.030,.014,.015]],12),skin);
  const upperFangs=[],lowerFangs=[];
  for(const d of [-1,1]){
   upperFangs.push(taper([V(d*.217,-.132,.684),V(d*.211,-.244,.683),V(d*.181,-.280,.622)],.051,.048,7));
   lowerFangs.push(taper([V(d*.185,.012,.620),V(d*.193,.097,.587),V(d*.180,.112,.525)],.039,.048,6));
   for(let n=0;n<4;n++){
    const z=.27+n*.086,x=.282-n*.014;
    upperFangs.push(taper([V(d*x,-.133,z),V(d*(x-.004),-.167,z+.012),V(d*(x-.02),-.193-n*.003,z+.018)],.022,.022,5));
   }
  }
  all(this.head,batch(upperFangs),ivory);all(this.jaw,batch(lowerFangs),ivory);all(this.torso,plantedGeometry(batch(clawParts)),ivory);
  this.light=new T.PointLight(0xff7335,0,3.7,2);scene.add(this.light);this.light.visible=false;
 }
 step(actor,dir,a,t,released,tier,enabled){
  this.root.visible=enabled&&a>.009;this.light.visible=this.root.visible&&tier!=='Distant';
  const scale=(this.cinematic?1.58:.95)*(.960+.038*s(a));
  this.root.position.copy(actor.root.position).addScaledVector(dir,this.cinematic?-1.29:-.59);
  this.root.position.y=-.021;
  this.root.quaternion.setFromAxisAngle(Y,Math.atan2(dir.x,dir.z));
  this.root.scale.setScalar(scale);
  const pull=this.cinematic?s((t-1.11)/.32)*(1-s((t-1.53)/.27)):0;
  const pounce=this.cinematic?s((t-1.54)/.29)*(1-s((t-1.87)/.32)):released?.65:0;
  this.torso.position.set(0,-.14*pull+.04*pounce,-.16*pull+.235*pounce);
  this.torso.rotation.x=-.12*pull+.095*pounce;
  this.head.position.y=1.78+.027*Math.sin(t*5)+.073*pull-.047*pounce;
  this.head.rotation.x=-.12*pull+.174*pounce;
  this.jaw.rotation.x=.048+.29*pull+.32*pounce+(released?.12:0);
  this.torso.updateMatrix();
  this.plantPose.copy(this.torso.matrix).invert();
  this.root.updateMatrixWorld(true);
  if(!this.root.visible)return;
  const ink=this.cinematic?Math.min(1,a*1.47):Math.min(1,a*1.08);
  this.materials.forEach(mat=>{mat.uniforms.alpha.value=ink;mat.uniforms.tick.value=t;});
  this.light.position.copy(actor.root.position).addScaledVector(dir,.65);this.light.position.y=1.35;
  this.light.intensity=a*(released?3.7:2.2);
 }
 muzzle(out){return this.head.localToWorld(out.set(0,-.225,1.11));}
 dispose(){this.root.removeFromParent();this.root.traverse(x=>x.geometry?.dispose());this.light.removeFromParent();this.materials.forEach(m=>m.dispose());}
}
