import * as T from 'three';
import {mergeGeometries} from '../vendor/three-examples/utils/BufferGeometryUtils.js';

// Original authoring. +Z faces the opponent. All surfaces remain editable geometry.
const V=(x,y,z)=>new T.Vector3(x,y,z), Y=V(0,1,0), TAU=2*Math.PI;
const smooth=(x)=>{x=T.MathUtils.clamp(x,0,1);return x*x*(3-2*x)};
const MOUTH=V(0,-.225,1.145);
const lerp=T.MathUtils.lerp;
const C={fur:0xffb341,light:0xffd16a,tail:0xffaf35,inner:0xa34117,lip:0x250f16,gums:0x631a20,tongue:0x9b2f32,claw:0xffe0a0,black:0x241217,eye:0xffd45f,iris:0xf68a27,pupil:0x260d15};
function geometry(pts,ix,uv){
 const out=new T.BufferGeometry();out.setAttribute('position',new T.Float32BufferAttribute(pts,3));out.setIndex(ix);out.setAttribute('uv',new T.Float32BufferAttribute(uv??new Float32Array(pts.length*2/3),2));out.computeVertexNormals();return out;
}
function batch(p){const g=mergeGeometries(p);for(const x of p)x.dispose();return g;}
function profile(rows,z){
 const i=Math.max(0,Math.min(rows.length-2,rows.findIndex((r,k)=>k+1<rows.length&&z<=rows[k+1][0])));
 const a=rows[i],b=rows[i+1],p=rows[Math.max(0,i-1)],n=rows[Math.min(rows.length-1,i+2)];
 const d=b[0]-a[0],t=T.MathUtils.clamp((z-a[0])/d,0,1);
 return a.slice(1).map((v,j)=>{const k=j+1,h=t*t,q=h*t;
  const d0=.85*d*(b[k]-p[k])/(b[0]-p[0]),d1=.85*d*(n[k]-a[k])/(n[0]-a[0]);
  return (2*q-3*h+1)*v+(q-2*h+t)*d0+(-2*q+3*h)*b[k]+(q-h)*d1;
 });
}
function section(rows,z,angle,power=1){
 const [w,bottom,top]=profile(rows,z),x=Math.cos(angle),y=Math.sin(angle);
 return [Math.sign(x)*Math.abs(x)**power*Math.max(.005,w), (top+bottom)/2+(top-bottom)/2*Math.sign(y)*Math.abs(y)**power,z];
}
function rings(rows,n=32,k=22,power=1){
 const p=[],q=[],ix=[],a=rows[0][0],b=rows.at(-1)[0];
 for(let i=0;i<=n;i++){
  const u=i/n,z=lerp(a,b,u);
  for(let j=0;j<k;j++){
   p.push(...section(rows,z,j/k*TAU,power));q.push(u,0);
   if(i<n){const f=i*k+j,g=i*k+(j+1)%k;ix.push(f,g,f+k,g,g+k,f+k);}
  }
 }
 return geometry(p,ix,q);
}
// Elliptical sweep with a true rounded cross-section, not flattened cards.
function sweep(points,rad,n=20,k=12,id=0){
 const c=new T.CatmullRomCurve3(points.map(x=>Array.isArray(x)?V(...x):x),false,'catmullrom',.45);
 const f=c.computeFrenetFrames(n,false),p=[],uv=[],ix=[];
 for(let i=0;i<=n;i++){const t=i/n,x=c.getPointAt(t),r=rad(t);
  for(let j=0;j<k;j++){const a=j/k*TAU,y=x.clone().addScaledVector(f.normals[i],Math.cos(a)*r[0]).addScaledVector(f.binormals[i],Math.sin(a)*r[1]);
   p.push(...y.toArray());uv.push(t,id);
   if(i<n){const h=i*k+j,g=i*k+(j+1)%k;ix.push(h,g,h+k,g,g+k,h+k);}
  }
 }
 return geometry(p,ix,uv);
}
function wick(p,w,h=w,k=9){return sweep(p,t=>[(.003+w*(1-t)**.76),(.003+h*(1-t)**.84)],14,k);}
function surf(p,ix){return geometry(p.flat(),ix??p.slice(2).flatMap((_,i)=>[0,i+1,i+2]));}
function mirror(p,d){return p.map(([x,y,z])=>[x*d,y,z]);}
// Tail centerlines lead while their tips lag. The same deformation serves both
// opaque lighting and the thin, back-face-only chakra mantle, keeping their
// silhouettes synchronized. No second alpha-transparent fur diffuse coat.
const warpGLSL=`
vec3 shiftTail(vec3 p,vec2 u){
  float s=clamp(u.x,0.,1.),i=u.y*8.;
  float w=tail*s*s*(.43+tier*.16);
  float phase=time*(3.50+i*.17)-s*(4.8+i*.34)+i*(1.57+i*.031);
  // Delay the energy through the nine tails, preserving the fixed roots.
  float chase=sin((1.-s)*2.42-i*.31);
  float recoil=max(pose.z*(1.-s*.48),wake*s)*chase;
  p.x+=w*(sin(phase)*(.102+pulse*.068)+sin(phase*.63+i)*.026+.103*recoil);
  p.y+=w*(sin(phase-1.3)*(.125+pulse*.115)+cos(phase*1.29)*.034-.219*recoil);
  p.z+=w*(cos(phase-.5)*(.127+pulse*.092)+.203*recoil);
  return p;
}
float noise3(vec3 p){return .53*sin(dot(p,vec3(1.61,2.91,1.97)))+
 .31*sin(dot(p,vec3(3.43,-1.27,2.29)))+.16*sin(dot(p,vec3(-2.87,1.83,4.21)));}
`;
function shader(color,{simple=0,edge=.3,tail=0,paw=0,detail=.6,mantle=0}={}){
 return new T.ShaderMaterial({side:mantle?T.BackSide:T.DoubleSide,toneMapped:false,transparent:!!mantle,
  blending:mantle?T.AdditiveBlending:T.NormalBlending,depthWrite:!mantle,
  uniforms:{
  ink:{value:new T.Color(color).convertLinearToSRGB()},alpha:{value:0},time:{value:0},tier:{value:1},pulse:{value:0},
  simple:{value:simple},edge:{value:edge},tail:{value:tail},twist:{value:tail},paw:{value:paw},detail:{value:detail},
  mantle:{value:mantle},wake:{value:0},pose:{value:new T.Vector4()},undo:{value:new T.Matrix4()}},
  vertexShader:`uniform float time,tail,pulse,paw,tier,mantle,wake;uniform vec4 pose;uniform mat4 undo;
  varying vec2 U;varying vec3 W,N,L; ${warpGLSL}
  void main(){
   U=uv;vec3 p=shiftTail(position,uv);
   // Place toes and lowest pad rings exactly in the pre-load frame. Fade
   // the lock up the ankle, with localized elbow/stifle compression.
   float lock=(1.-smoothstep(.135,.91,p.y))*paw;
   p=mix(p,(undo*vec4(p,1.)).xyz,lock);
   float knee=pow(max(0.,1.-abs(p.y-.72)*2.48),2.)*paw;
   float above=pow(max(0.,1.-abs(p.y-1.09)*2.05),2.)*paw;
   float left=smoothstep(-.031,.36,p.x);
   float front=smoothstep(-1.25,-.32,p.z);
   p.z+=knee*(pose.x*(-.065+.121*front)-pose.y*(.033+.115*front)+pose.z*(.065-.114*front));
   p.x+=knee*sign(p.x)*(.029*pose.x+.027*pose.z-.021*pose.y);
   p.y-=knee*(.048*pose.x+.061*pose.z);
   p.z+=above*(.049*pose.x*front*(left-.30)-.051*pose.z*(1.-left)*front);
   p.y-=above*pose.z*front*(.031+.045*left);
   p.x+=knee*pose.z*front*sign(p.x)*(.021+.026*left);
   // The VFX shell is a narrow silhouette halo, not translucent coloring
   // across the eyes or the top of the character.
   float beat=noise3(position*5.+vec3(0.,-time*4.,time*1.8));
   p+=normal*mantle*(.010+(.014+.046*pulse)*max(0.,beat+.19))*(.37+.32*tier);
   p.y+=mantle*max(0.,beat-.15)*(.015+.027*pulse);
   N=normalize(mat3(modelMatrix)*normal);W=(modelMatrix*vec4(p,1.)).xyz;L=p;
   gl_Position=projectionMatrix*viewMatrix*vec4(W,1.);
  }`,
  fragmentShader:`uniform vec3 ink;uniform float alpha,time,tier,pulse,simple,edge,tail,detail,mantle;uniform vec4 pose;
  varying vec2 U;varying vec3 W,N,L; float noise3(vec3 p){return .53*sin(dot(p,vec3(1.61,2.91,1.97)))+
    .31*sin(dot(p,vec3(3.43,-1.27,2.29)))+.16*sin(dot(p,vec3(-2.87,1.83,4.21)));}
   float rnd(vec2 x){return fract(52.9829189*fract(dot(x,vec2(.06711056,.00583715))));}
   void main(){
    float manifest=alpha-(1.-smoothstep(-2.7,2.6,L.z+L.y*.64))*max(0.,.14*(1.-alpha));
    if(alpha<.999&&rnd(floor(gl_FragCoord.xy))>manifest)discard;
    vec3 n=normalize(N)*(gl_FrontFacing?1.:-1.),v=normalize(cameraPosition-W);
    float r=1.-max(0.,dot(n,v));
    vec3 flowing=vec3(L.x*2.16,L.y*4.87-time*4.31,L.z*3.16+time*2.47);
    float f=noise3(flowing);
    float warp=f*.91;
    if(tier>1.5){warp+=noise3(flowing*2.27+vec3(time*2.1,0.,0.))*.26;}
    float stream=sin(L.z*7.7+L.y*6.9-time*5.56+warp*5.0);
    float settle=sin(dot(flowing,vec3(.71,-1.27,.86))*2.65+warp*1.6-time*2.45);
    float threads=smoothstep(.61,.88,settle)*smoothstep(.11,.89,f);
    float ribbon=sin(U.x*28.5-time*6.1+U.y*37.+warp*2.2);
    float t=smoothstep(.54,.98,mix(stream,ribbon,tail));
    float veins=pow(t,2.85)*smoothstep(-.23,.73,f);
    veins=mix(veins,max(veins,threads*.48),.24*tier);
    if(mantle>.5){
      float flicker=.47+.46*max(0.,f)+.2*veins;
      float outside=smoothstep(.58,.98,r);
      gl_FragColor=vec4(vec3(1.,.45+.19*pulse,.06+.10*pulse),
        alpha*outside*flicker*(.17+.48*pulse)*min(1.,.45+tier*.35));
      return;
    }
    // Graphic folds and cool deep amber shadow. Energized warm rim is
    // independent of cel light, so it reads against bright sky scenes.
    float key=dot(n,normalize(vec3(-.48,.75,.44)));
    float bodyH=clamp(L.y*.42,0.,1.0);
    vec3 shadow=ink*vec3(.30,.22,.31)*(.82+.18*bodyH);
    vec3 middle=ink*vec3(.76,.60,.35);
    vec3 lit=mix(ink*vec3(1.,.94,.77),vec3(1.,.92,.59),.44);
    float blend=tail*.075;
    vec3 body=mix(shadow,middle,smoothstep(-.17-blend,-.082+blend,key));
    body=mix(body,lit,smoothstep(.48-blend,.59+blend,key));
    // Chirality follows each tail's birth order; energy runs to every tip.
    float filament=veins*(detail+.14)*(.12+.40*pulse+.129*tier);
    float tip=tail*smoothstep(.73,.995,U.x)*(.22+.16*pulse);
    float rim=smoothstep(.50,.91,r)*edge*(.37+.68*pulse)*(1.+.19*veins);
    float copperRim=smoothstep(.73,.99,r)*(.055+.18*pulse)*smoothstep(-.34,.33,key);
    float screenFlicker=smoothstep(.53,1.,mix(f,stream,.22));
    body=mix(body,vec3(1.,.88,.52),rim);
    body+=vec3(.95,.39,.06)*copperRim;
    body=mix(body,vec3(1.,.91,.62),filament+tip*.85);
    body+=vec3(1.,.39,.034)*(.025+.071*pulse)*screenFlicker;
    // Ink and pupils remain stable regardless of energy concentration.
    gl_FragColor=vec4(mix(body,ink,simple),1.);
  }`});
}
const SKULL=[
 [-.79,.030,-.15,.20],[-.67,.28,-.22,.36],[-.49,.42,-.235,.43],[-.30,.483,-.243,.432],
 [-.12,.470,-.231,.39],[.06,.420,-.211,.326],[.22,.346,-.197,.224],
 [.40,.283,-.196,.126],[.59,.234,-.190,.084],[.80,.197,-.169,.060],[.98,.143,-.143,.038],[1.07,.033,-.115,-.016]
];
const BODY=[[-2.20,.022,1.02,1.07],[-2.04,.253,.877,1.26],[-1.80,.363,.843,1.39],[-1.56,.342,.920,1.424],[-1.29,.283,.994,1.461],[-1.05,.312,.984,1.51],[-.78,.384,.883,1.615],[-.52,.462,.721,1.715],[-.28,.492,.698,1.778],[-.06,.425,.85,1.795],[.18,.354,1.05,1.804],[.39,.294,1.22,1.835],[.59,.252,1.362,1.871],[.77,.16,1.54,1.793],[.88,.021,1.606,1.663]];
function cheekPoint(d,z,u,off=.006){
 const ang=u*Math.PI*.53,[x,y]=section(SKULL,z,ang,.91);
 return [d*(x+off*Math.cos(ang)),y+off*Math.sin(ang),z];
}
function cheekPatch(d,seq,off=.006,order){
 const ix=order??seq.slice(2).flatMap((_,i)=>[0,i+1,i+2]),out=[],tri=[];
 // Densely map each artwork patch to its curved underlying skull, so
 // dark mask or eye triangles do not cut through the cheek at oblique angles.
 for(let f=0;f<ix.length;f+=3){
  const [a,b,c]=ix.slice(f,f+3).map(i=>seq[i]),n=6,m=out.length/3;
  for(let j=0;j<=n;j++)for(let k=0;k<=n-j;k++){
   const x=j/n,y=k/n,t=1-x-y;out.push(...cheekPoint(d,a[0]*t+b[0]*x+c[0]*y,a[1]*t+b[1]*x+c[1]*y,off));
  }
  const idx=(j,k)=>m+j*(n+1)-j*(j-1)/2+k;
  for(let j=0;j<n;j++)for(let k=0;k<n-j;k++){
   const A=idx(j,k),B=idx(j+1,k),C=idx(j,k+1);tri.push(A,B,C);
   if(k<n-j-1)tri.push(B,idx(j+1,k+1),C);
  }
 }
 return geometry(out,tri);
}
function lowerLeg(t,scale){return (.063+.166*(1-t)**1.54+.032*Math.exp(-Math.pow((t-.29)/.21,2)))*scale;}
const TAILS=[
 [[-.28,.98,-1.93],[-.64,.89,-2.48],[-1.37,.81,-3.00],[-2.23,.94,-3.02],[-3.13,1.08,-2.62],[-3.48,1.37,-1.99]],
 [[-.225,1.11,-1.99],[-.56,1.16,-2.51],[-1.42,1.34,-3.28],[-2.50,1.55,-3.44],[-3.06,1.89,-2.96],[-3.17,2.30,-2.56]],
 [[-.175,1.21,-1.99],[-.40,1.39,-2.66],[-.99,1.64,-3.64],[-1.69,2.17,-3.93],[-2.28,2.68,-3.21],[-2.42,3.15,-2.67]],
 [[-.082,1.29,-2.045],[-.24,1.52,-2.74],[-.50,2.15,-3.48],[-.92,2.77,-3.88],[-1.27,3.40,-3.47],[-1.59,3.69,-2.71]],
 [[.028,1.34,-2.02],[.035,1.59,-2.60],[.082,2.27,-3.23],[.052,3.10,-3.44],[.14,3.73,-3.29],[.29,4.11,-2.62]],
 [[.11,1.27,-2.055],[.29,1.55,-2.88],[.68,2.06,-3.72],[1.07,2.61,-4.08],[1.39,3.21,-3.81],[1.49,3.57,-3.19]],
 [[.177,1.19,-1.99],[.50,1.38,-2.57],[1.19,1.74,-3.27],[1.87,2.17,-3.79],[2.34,2.60,-3.43],[2.57,2.92,-2.92]],
 [[.229,1.09,-1.98],[.66,1.10,-2.53],[1.56,1.28,-3.22],[2.40,1.54,-3.34],[2.86,1.81,-2.80],[3.10,2.07,-2.16]],
 [[.284,.98,-1.91],[.77,.88,-2.43],[1.66,.83,-2.83],[2.58,.89,-2.75],[3.25,1.02,-2.30],[3.61,1.28,-1.75]],
];
function tailShape(i,t){
 const size=[.97,1.03,1.15,1.07,1.14,.94,1.01,.97,.87][i];
 const swell=Math.pow(Math.max(0,Math.sin(Math.PI*t)),.85);
 const r=(.092*(1-t)**1.1+.242*swell*Math.pow(Math.max(.001,1-t),.35))*size+.005;
 return [r,r*(.94+.06*Math.sin(i*1.17))];
}
export class KuramaAvatar {
 constructor(scene,{cinematic=false}={}){
  this.cinematic=cinematic;this.root=new T.Group();this.root.name='Kurama / original long-frame Nine Tails';this.root.visible=false;scene.add(this.root);
  this.torso=new T.Group();this.torso.name='Body';this.root.add(this.torso);
  this.head=new T.Group();this.head.name='Head';this.head.position.set(0,1.775,.075);this.torso.add(this.head);
  this.jaw=new T.Group();this.jaw.name='Jaw';this.jaw.position.set(0,-.204,-.265);this.head.add(this.jaw);
  const skin=shader(C.fur),under=shader(C.light,{edge:.2,detail:.45}),tail=shader(C.tail,{tail:1,edge:.47,detail:1}),
   furLeg=shader(C.fur,{paw:1}),underLeg=shader(C.light,{paw:1,edge:.19}),inner=shader(C.inner,{edge:.12}),
   ink=shader(C.black,{edge:0,simple:.91}),wet=shader(C.lip,{edge:.05,simple:.93}),gum=shader(C.gums,{edge:.05,simple:.5}),
   tongue=shader(C.tongue,{edge:.08,simple:.42}),fang=shader(C.claw,{edge:.12,simple:.65}),claw=shader(C.claw,{edge:.12,simple:.65,paw:1}),
   eye=shader(C.eye,{simple:1,edge:0}),iris=shader(C.iris,{simple:1,edge:0}),pupil=shader(C.pupil,{simple:1,edge:0});
  this.materials=[skin,under,tail,furLeg,underLeg,inner,ink,wet,gum,tongue,fang,claw,eye,iris,pupil];
  this.mantleBody=shader(0xffc66a,{mantle:1});this.mantleTail=shader(0xffc66a,{mantle:1,tail:1});
  this.materials.push(this.mantleBody,this.mantleTail);
  this._inv=new T.Matrix4();
  this._savedMouth=V(0,0,0);this._newMouth=V(0,0,0);this._wake=0;this._lastT=-Infinity;this._q=new T.Quaternion();this._dir=V(0,0,1);
  const add=(group,g,m,name='')=>{const obj=new T.Mesh(g,m);obj.name=name;group.add(obj);return obj;};
  this.tailFan=add(this.torso,batch(TAILS.map((p,i)=>sweep(p,t=>tailShape(i,t),34,14,i/8))),tail,'Nine distinct tail structures');
  this.bodySkin=add(this.torso,rings(BODY,48,28,1.01),skin,'Lean torso • ribcage and narrow flank');
  this.edgeCoat=[
   add(this.torso,rings(BODY,24,16,1.01),this.mantleBody,'Chakra mantle • outside rim'),
   add(this.torso,batch(TAILS.map((p,i)=>sweep(p,t=>tailShape(i,t),20,10,i/8))),this.mantleTail,'Chakra mantle • tail rim')
  ];
  for(const coat of this.edgeCoat){coat.userData.coat=true;coat.renderOrder=2;}

  const bodies=[], paws=[], claws=[];
  for(const d of [-1,1]){
   const stance=d===1?.155:-.122,x=.52+.02*d,z=.48+stance,hz=-1.63-.85*stance;
   const f=[[d*.30,1.55,-.22],[d*.475,1.35,-.34],[d*.575,1.05,-.445+.24*stance],[d*.60,.74,-.24+.40*stance],
     [d*(x+.009),.39,.12+.78*stance],[d*x,.160,z],[d*x,.095,z+.074]];
   const h=[[d*.235,1.22,-1.63],[d*.385,1.07,-1.59],[d*.54,.81,-1.245+stance*.31],
    [d*.522,.61,-1.23+stance*.32],[d*.555,.354,hz-.25],[d*.555,.172,hz-.07],[d*.56,.099,hz+.108]];
   const sx=d<0?'L':'R';
   add(this.torso,sweep(f,t=>{const r=lowerLeg(t,1);return [r,r*.86]},28,16),furLeg,'Forequarter_'+sx);
   add(this.torso,sweep(h,t=>{const r=lowerLeg(t,1.06)+.061*Math.exp(-Math.pow((t-.235)/.17,2));return [r,r*.94]},26,15),furLeg,'Haunch_'+sx);
   for(const p of [f,h]){
    const [px,_,pz]=p.at(-1);
    paws.push(rings([[pz-.134,.025,.065,.14],[pz-.10,.10,.026,.171],[pz+.002,.154,.021,.184],
     [pz+.115,.157,.026,.133],[pz+.183,.124,.036,.110],[pz+.214,.027,.047,.078]],18,15,.87).translate(px,0,0));
    for(let j=-1;j<=1;j++){const k=px+j*.091,y=pz+.141-.02*Math.abs(j);
     claws.push(wick([[k,.080,y],[k,.069,y+.054],[k,.044,y+.087]],.024,.024,8));
    }
   }
   // These coupled collar/shoulder tufts break the circular mannequin silhouette.
   bodies.push(wick([[d*.28,1.52,.53],[d*.354,1.45,.29],[d*.414,1.39,.015],[d*.48,1.28,-.306]],.152,.091,12));
   bodies.push(wick([[d*.37,1.56,.14],[d*.501,1.47,-.094],[d*.568,1.39,-.36],[d*.54,1.31,-.59]],.108,.092,10));
  }
  add(this.torso,batch(bodies),skin,'Flowing shoulder crests');
  add(this.torso,batch(paws),furLeg,'Paws and digit pads');
  add(this.torso,batch(claws),claw,'Anatomical claws');

  add(this.head,rings(SKULL,41,28,.91),skin,'Sloped canid cranium and nasal bridge');
  const cheeks=[], upperTeeth=[],lowerTeeth=[], ears=[],eyeMakes=[];
  const upperLips=[], lowerLips=[];
  for(const d of [-1,1]){
   const sg=d<0?'L':'R',ear=new T.Group();ear.name='Ear_'+sg;ear.position.set(d*.286,.31,-.43);this.head.add(ear);ears.push(ear);
   add(ear,sweep([[0,0,0],[d*.099,.23,-.045],[d*.163,.455,-.117],[d*.207,.645,-.196],[d*.217,.747,-.232]],
    t=>{const r=(.235-.094*t)*(1-t)**.66+.004;return [r,r*.44]},22,12),skin,'Tapered ear_'+sg);
   add(ear,surf(mirror([[.009,.028,.078],[.189,.109,.021],[.199,.641,-.144],[.104,.367,-.031]],d),[0,1,2,0,2,3]),inner,'Ear bowl_'+sg);
   // Layered cheek ruff, drawing the line of action backward into neck.
   cheeks.push(wick([[d*.347,.096,-.14],[d*.461,.089,-.31],[d*.592,.087,-.58],[d*.686,.123,-.79]],.136,.14,13));
   cheeks.push(wick([[d*.327,-.071,-.024],[d*.471,-.106,-.27],[d*.571,-.126,-.55],[d*.668,-.179,-.76]],.166,.114,13));
   cheeks.push(wick([[d*.375,.215,-.28],[d*.49,.237,-.49],[d*.538,.282,-.711],[d*.558,.349,-.80]],.089,.089,10));
   // Surface-conforming strokes; large tapered crest joins lower ear and strict eye mask.
   add(this.head,cheekPatch(d,[[.55,.06],[.48,.30],[.32,.47],[.15,.57],[-.02,.69],[-.26,.845],[-.47,.95],[-.63,.84],[-.47,.55],[-.34,.37],[-.12,.17],[.11,-.02],[.37,-.10]],
    .008,[0,1,12,1,2,12,2,3,11,2,11,12,3,4,10,3,10,11,4,5,9,4,9,10,5,6,8,5,8,9,6,7,8]),ink,'Ink mask_'+sg);
   const eyeSeq=[[.449,.215],[.319,.355],[.194,.391],[.051,.483],[-.085,.526],[.018,.305],[.180,.225],[.338,.148]];
   const eo=add(this.head,cheekPatch(d,eyeSeq,.034,[0,1,7,1,2,7,2,6,7,2,3,6,3,5,6,3,4,5]),eye,'Glowing narrow eye_'+sg);
   eyeMakes.push(eo);
   add(this.head,cheekPatch(d,[[.310,.314],[.246,.365],[.190,.337],[.202,.275],[.268,.226],[.305,.239]],.043,[0,1,2,0,2,3,0,3,4,0,4,5]),iris,'Iris_'+sg);
   add(this.head,cheekPatch(d,[[.279,.328],[.247,.351],[.249,.232],[.278,.230]],.049,[0,1,2,0,2,3]),pupil,'Slit pupil_'+sg);
   cheeks.push(wick([[d*.20,.041,.54],[d*.276,.146,.321],[d*.343,.221,.155],[d*.44,.302,-.204]],.042,.049,10));
   for(const k of [0,1,2]){
    const p=.470-k*.043;
    add(this.head,cheekPatch(d,[[p,-.18-k*.116],[p-.20,-.21-k*.116],[p-.49,-.18-k*.15],[p-.57,-.206-k*.14],[p-.17,-.242-k*.14]],.010),ink,'Cheek mark_'+sg+k);
   }
   const up=[[d*.127,-.145,1.027],[d*.190,-.179,.783],[d*.227,-.189,.575],[d*.283,-.205,.346],[d*.329,-.207,.096],[d*.359,-.204,-.142]];
   upperLips.push(sweep(up,t=>[.027*(.85+.15*Math.sin(Math.PI*t)),.018],22,9));
   lowerLips.push(sweep([[d*.077,.002,1.254],[d*.141,-.012,1.042],[d*.192,-.016,.830],[d*.240,-.009,.576],[d*.242,.01,.399]],()=>[.024,.017],20,9));
   for(let k=0;k<6;k++){
    const z=.806-k*.104,x=d*(.184+k*.024),y=-.153-k*.009,canine=k===1,la=canine?.179:(.057+(k%3)*.009);
    upperTeeth.push(wick([[x,y,z],[x*.986,y-la*.52,z-.018],[x*.876,y-la,z-.046]],canine?.053:.029,canine?.046:.027,10));
    if(k>0){const zz=1.171-k*.108,xx=d*(.129+k*.019),c=k===2,sa=c?.127:.051+(k%2)*.015;
     lowerTeeth.push(wick([[xx,-.009,zz],[xx*.98,sa*.48,zz-.014],[xx*.89,sa,zz-.026]],c?.044:.024,c?.037:.022,9));
    }
   }
  }
  this.ears=ears;
  add(this.head,batch(cheeks),skin,'Brow ridges and cheek ruff');
  const noseRoll=rings([[.954,.077,-.092,.016],[.986,.135,-.138,.030],[1.042,.123,-.142,.033],[1.085,.095,-.120,.021],[1.103,.014,-.067,-.040]],14,16,.72);
  add(this.head,noseRoll,wet,'Shaped rhinarium');
  add(this.head,batch(upperLips),wet,'Upper lip line');
  add(this.jaw,batch(lowerLips),wet,'Lower lip line');
  add(this.head,rings([[.02,.225,-.226,-.162],[.23,.287,-.232,-.163],[.44,.247,-.215,-.166],
   [.67,.19,-.202,-.157],[.86,.135,-.177,-.143],[1.013,.054,-.159,-.133]],21,16,.79),gum,'Upper gum and palate');
  add(this.jaw,rings([[.11,.078,-.081,.048],[.28,.223,-.130,.061],[.47,.265,-.150,.034],[.70,.232,-.141,.015],
   [.89,.180,-.107,.018],[1.09,.127,-.067,.022],[1.252,.077,-.048,.019],[1.287,.028,-.020,.005]],36,22,.86),skin,'Mandible silhouette');
  add(this.jaw,rings([[.34,.180,-.029,.049],[.55,.217,-.039,.031],[.75,.197,-.031,.022],[.95,.144,-.018,.024],[1.17,.091,-.012,.019],[1.247,.028,-.003,.013]],22,15,.82),gum,'Lower gum arc');
  add(this.jaw,sweep([[0,.022,.38],[0,.060,.56],[0,.046,.74],[0,.041,.89],[0,.027,1.025]],t=>[.12*(1-.55*t),.020*(1-t)+.006],19,12),tongue,'Tongue');
  add(this.head,batch(upperTeeth),fang,'Upper fangs and molars');add(this.jaw,batch(lowerTeeth),fang,'Lower fangs and molars');
  this.light=new T.PointLight(0xff8937,0,4.0,2.0);scene.add(this.light);this.light.visible=false;
 }
 step(actor,dir,a,t,released,tier,enabled,pose={}){
  const long=pose.awakening!==undefined||pose.roar!==undefined||pose.drive!==undefined;
  const awaken=smooth(pose.awakening??0),roar=smooth(pose.roar??0),brace=smooth(pose.brace??0),drive=smooth(pose.drive??0),recoil=smooth(pose.recoil??0);
  this.root.visible=enabled&&a>.009;this.light.visible=this.root.visible&&tier!=='Distant';
  const crowd=T.MathUtils.clamp(Number( pose.crowdScale??1 )||1,.44,1.25);
  const scale=(this.cinematic?1.58:.95)*(.955+.043*smooth(a))*crowd;
  this.root.position.copy(actor.root.position).addScaledVector(dir,this.cinematic?-1.29:pose.liveStance?-1.06:-.59);this.root.position.y=-.021;
  this.root.quaternion.setFromAxisAngle(Y,Math.atan2(dir.x,dir.z));this.root.scale.setScalar(scale);
  const lp=this.cinematic?smooth((t-1.11)/.32)*(1-smooth((t-1.53)/.27)):0;
  const ld=this.cinematic?smooth((t-1.54)/.29)*(1-smooth((t-1.87)/.32)):released?.65:0;
  const b=Math.max(brace,lp*.72),d=Math.max(drive,ld),r=Math.max(recoil,released?.12:0);
  const lateral=.023*Math.sin(t*3.7)*(1-d);
  this.torso.position.set(lateral-.033*b+.048*d-.028*r,
   -.192*b+.058*d-.086*r-.26*awaken,-.097*b+.204*d-.184*r);
  this.torso.rotation.set(-.097*b+.105*d-.118*r+.101*roar+.12*awaken,
    -.054*b+.082*d-.061*r,.035*b*Math.sin(t*3.65)+.020*d-.030*r);

  this.torso.updateMatrix();this._inv.copy(this.torso.matrix).invert();
  this.head.position.set(-lateral+.018*b,1.775+.018*Math.sin(t*5)+.119*b-.071*d+.112*roar,
   .075+.026*d+.018*r);
  this.head.rotation.set(-.085*b+.182*d-.21*roar-.090*r,
    -this.torso.rotation.y+.054*Math.sin(3.1*t)*(1-d)*awaken,-.022*b);
  this.jaw.rotation.set(.054+.176*b+.281*d+.575*roar+.145*r+(!long&&released?.10:0),
    .018*roar*Math.sin(12*t),-.012*r);

  // Freeze the previous exact attachment in root-local space, then act
  // the weight shift around it. Collision, aim, and shot/FX bindings keep
  // seeing the same muzzle even when the shoulders push or rise further.
  this.head.updateMatrix();
  this._savedMouth.copy(MOUTH).applyMatrix4(this.head.matrix).applyMatrix4(this.torso.matrix);
  const show=long?1:.64, l=b*.052, shove=d*.108, settle=r*.162;
  this.torso.position.x+=(-l+shove*.38-settle*.24)*show;
  this.torso.position.y+=(-l+shove*.42-settle*.36)*show;
  this.torso.position.z+=(shove-settle-l*.52)*show;
  this.torso.rotation.x+=(b*.018+d*.074-r*.122)*show;
  this.torso.rotation.y+=(-b*.039+d*.064-r*.046)*show;
  this.torso.rotation.z+=(b*.022-d*.029+r*.058)*show;
  this.torso.updateMatrix();this._inv.copy(this.torso.matrix).invert();
  this.head.rotation.x+=(b*.03-d*.073+r*.103)*show;
  this.head.rotation.y-=(-b*.039+d*.064-r*.046)*show*.83;
  this.head.rotation.z+=(r*.045-d*.027)*show;
  this._newMouth.copy(MOUTH).applyQuaternion(this.head.quaternion);
  this.head.position.copy(this._savedMouth).applyMatrix4(this._inv).sub(this._newMouth);
  const absolute=t+(pose.clock??0),dt=absolute-this._lastT;
  if(dt<0||dt>.38){this._wake=r*.31;}
  else{
    const kick=Math.max(r,d*.54);
    this._wake=Math.max(kick*(1-Math.exp(-dt*18))+this._wake*Math.exp(-dt*18),this._wake*Math.exp(-dt*3.67));
  }
  this._lastT=absolute;
  for(let i=0;i<2;i++){
   this.ears[i].rotation.set(-.077*b+.25*roar+.29*d+.205*r+.079*this._wake,0,(i===0?-1:1)*(.062*b+.13*d+.045*Math.sin(t*4.1+i*.6)), 'XYZ');
  }
  this.root.updateMatrixWorld(true);
  if(!this.root.visible)return;
  const opacity=this.cinematic?Math.min(1,a*1.26):Math.min(1,a*1.08),detail=tier==='Ultra'?2:tier==='Distant'?0:1;
  const energy=Math.min(1,.13+.53*b+.62*d+.37*roar+.22*r);
  for(const coat of this.edgeCoat)coat.visible=detail>0&&(this.cinematic||energy>.33);
  for(const m of this.materials){
    m.uniforms.alpha.value=opacity;m.uniforms.time.value=t+(pose.clock??0);
    m.uniforms.tier.value=detail;m.uniforms.pulse.value=energy;
    m.uniforms.pose.value.set(b,d,r,roar);m.uniforms.wake.value=this._wake;m.uniforms.undo.value.copy(this._inv);
  }
  this.light.position.copy(actor.root.position).addScaledVector(dir,.57);this.light.position.y=1.34;
  this.light.intensity=a*(1.75+energy*.76+d*.86);
 }
 muzzle(out){return this.head.localToWorld(out.copy(MOUTH));}
 dispose(){this.root.removeFromParent();const seen=new Set();this.root.traverse(x=>{if(x.geometry&&!seen.has(x.geometry)){seen.add(x.geometry);x.geometry.dispose();}});this.light.removeFromParent();this.materials.forEach(m=>m.dispose());}
}
