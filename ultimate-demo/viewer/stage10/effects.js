import {orbVertex,orbFragment,filamentVertex,filamentFragment,RasenganPressure} from './rasengan-art.js';
import * as THREE from 'three';

/* Rift Clash Stage 10 diagnostics. Original GLSL & VFX; Three.js r160.
   CombatVFX is a visual observer, never a source of gameplay damage. */
export const VFX_TIERS = Object.freeze({
  Distant:{particles:384,ribbons:16,points:12,life:.73,rings:12,charges:6,layers:1,light:false},
  High:{particles:2048,ribbons:32,points:24,life:1,rings:24,charges:6,layers:2,light:true},
  Ultra:{particles:4096,ribbons:48,points:36,life:1.15,rings:40,charges:6,layers:3,light:true}
});
export const EFFECT_PRESETS = Object.freeze({
  jab:{color:0xffd07c,sparks:14,speed:3.2,size:.10,ring:.22,life:.26,dust:4},
  impact:{color:0xffcc72,sparks:24,speed:4.3,size:.13,ring:.47,life:.29,dust:9},
  heavy:{color:0xffad6b,sparks:39,speed:5.4,size:.16,ring:.70,life:.36,dust:18,directional:true},
  kick:{color:0xffb67b,sparks:30,speed:5.65,size:.137,ring:.60,life:.31,dust:10,crescent:true,directional:true},
  uppercut:{color:0x94edff,sparks:35,speed:5.8,size:.14,ring:.63,life:.35,dust:11,crescent:true,directional:true},
  roundhouse:{color:0xffbb71,sparks:27,speed:6.4,size:.12,ring:.46,life:.32,dust:8,crescent:true,directional:true},
  'spin-impact':{color:0xc5a8ff,sparks:31,speed:5.6,size:.11,ring:.50,life:.34,dust:6,crescent:true,directional:true},
  'aerial-impact':{color:0xa0eeff,sparks:25,speed:5.1,size:.11,ring:.39,life:.31,dust:3,crescent:true,directional:true},
  parry:{color:0xeea9ff,sparks:14,speed:4.8,size:.094,ring:.31,life:.23,dust:0,arc:true},
  'ground-slam':{color:0xb0d7ef,sparks:33,speed:4.25,size:.135,ring:1.18,life:.57,dust:42,ground:true},
  block:{color:0x4ae0ff,sparks:18,speed:3.1,size:.11,ring:.42,life:.27,dust:0},
  miss:{color:0xc3e8ff,sparks:0,speed:0,size:.07,ring:0,life:.18,dust:0},
  dust:{color:0xb49d87,sparks:0,speed:1.6,size:.31,ring:0,life:.7,dust:24},
  shockwave:{color:0xa4e9ff,sparks:10,speed:4,size:.13,ring:1.6,life:.48,dust:22,ground:true},
  explosion:{color:0xff922e,sparks:68,speed:6.8,size:.26,ring:1.8,life:.52,dust:36,ground:true},
  'rasengan-impact':{color:0x36c5ff,sparks:80,speed:6.9,size:.19,ring:1.52,life:.49,dust:36,ground:true,vortex:true},
  'rasengan-release':{color:0x65d9ff,sparks:35,speed:5.5,size:.13,ring:.52,life:.3,dust:10,vortex:true},
  ultimate:{color:0xc4dcff,sparks:138,speed:10,size:.26,ring:3.2,life:.65,dust:60,ground:true,vortex:true},
  lightning:{color:0xb4aaff,sparks:34,speed:5.8,size:.13,ring:.64,life:.29,dust:3,arc:true},
  fire:{color:0xff742f,sparks:34,speed:3.8,size:.18,ring:.71,life:.47,dust:10,flame:true},
  wind:{color:0xc1fff5,sparks:21,speed:4.8,size:.09,ring:1.1,life:.34,dust:12},
  water:{color:0x259fff,sparks:29,speed:3.3,size:.11,ring:.94,life:.45,dust:0,ground:true},
  ice:{color:0x88e6ff,sparks:33,speed:3.9,size:.13,ring:.72,life:.54,dust:1},
  earth:{color:0xd4a77e,sparks:24,speed:3.4,size:.13,ring:.86,life:.43,dust:26,ground:true},
  chakra:{color:0x6aa9ff,sparks:27,speed:3.6,size:.15,ring:.74,life:.47,dust:0,vortex:true},
  dark:{color:0xad75ff,sparks:29,speed:4.7,size:.18,ring:.76,life:.42,dust:0,vortex:true},
  'light-energy':{color:0xffedb2,sparks:28,speed:5.7,size:.15,ring:.92,life:.36,dust:0},
  slash:{color:0x67fff4,sparks:32,speed:5.5,size:.12,ring:.67,life:.30,dust:5,crescent:true},
  dash:{color:0xc7e8ff,sparks:12,speed:4.5,size:.085,ring:0,life:.26,dust:14},
  aura:{color:0xffda58,sparks:16,speed:1.4,size:.15,ring:.61,life:.54,dust:0,flame:true},
  spark:{color:0xffde9c,sparks:6,speed:3.5,size:.08,ring:0,life:.23,dust:0},
  smoke:{color:0x968ea0,sparks:0,speed:1.1,size:.36,ring:0,life:.92,dust:28},
  speed:{color:0xbce7ff,sparks:38,speed:6,size:.13,ring:0,life:.24,dust:0},
  afterimage:{color:0x61b2ff,sparks:0,speed:0,size:.1,ring:0,life:.21,dust:0},
  beam:{color:0x8ceaff,sparks:30,speed:5,size:.16,ring:.91,life:.42,dust:1,beam:true}
});
const TRAIL_STYLES=Object.freeze({
 jab:{index:0,width:.109,life:.18,tip:.48,flow:.8,color:0x9fdeff},cross:{index:1,width:.131,life:.193,tip:.53,flow:.73,color:0xa7e8ff},
 uppercut:{index:2,width:.174,life:.23,tip:.64,flow:.59,color:0x7ff7ff},heavy:{index:3,width:.181,life:.238,tip:.65,flow:.60,color:0xff9954},
 roundhouse:{index:4,width:.222,life:.245,tip:.73,flow:.53,color:0xffbd71},spin:{index:5,width:.224,life:.25,tip:.74,flow:.51,color:0xcabaff},
 aerial:{index:6,width:.235,life:.264,tip:.62,flow:.51,color:0x67dffd},dash:{index:7,width:.255,life:.26,tip:.44,flow:1.12,color:0x4194e9},
 dodge:{index:8,width:.192,life:.24,tip:.70,flow:.87,color:0x8c9df5},special:{index:9,width:.192,life:.208,tip:.69,flow:.76,color:0x45c8ff},
 kick:{index:10,width:.159,life:.189,tip:.68,flow:.62,color:0xffddae},ultimate:{index:11,width:.24,life:.25,tip:.72,flow:.70,color:0xceb7ff}
});
function guessStyle(id,width){
 const n=String(id).toLowerCase();
 if(n.includes('roundhouse')||n.includes('sidekick'))return 'roundhouse';
 if(n.includes('spin'))return 'spin';if(n.includes('aerial'))return 'aerial';if(n.includes('uppercut')||n.includes('launcher'))return 'uppercut';
 if(n.includes('dodge'))return 'dodge';if(n.includes('mobility')||n.includes('dash'))return 'dash';
 if(/charge|orb|fight-drive|flying-opponent|rasengan/.test(n))return 'special';
 return width>=.18?'roundhouse':width>=.126?'heavy':n.endsWith('-1')?'cross':'jab';
}
function cubic(a,b,c,d,t){
 const tt=t*t, ttt=tt*t;
 return clamp(.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*tt+(-a+3*b-3*c+d)*ttt), Math.min(b,c)-.011,Math.max(b,c)+.011);
}
function curve(out,a,b,c,d,t){return out.set(cubic(a.x,b.x,c.x,d.x,t),cubic(a.y,b.y,c.y,d.y,t),cubic(a.z,b.z,c.z,d.z,t));}
const aliases={light:'jab',hit:'impact',punch:'jab',release:'rasengan-release',rasengan:'rasengan-impact',ultimateImpact:'ultimate',white:'light-energy',crater:'earth'};
const clamp=THREE.MathUtils.clamp, TWO_PI=Math.PI*2, BASE=new THREE.Vector3(0,0,1), UP=new THREE.Vector3(0,1,0);
const positionOK=v=>v?.isVector3 && Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z);
const normColor=(v,fallback)=>new THREE.Color(v??fallback);
const upload=(attr,n)=>{
 attr.clearUpdateRanges();
 attr.addUpdateRange(0,n*attr.itemSize);
 attr.needsUpdate=true;
};

const particleVertex=`
attribute vec3 pColor; attribute vec3 pMeta; attribute vec2 pShape;
uniform float pixelScale;
varying vec3 vColor; varying vec2 vShape; varying float vFade;
void main(){
  vColor=pColor; vShape=pShape; vFade=pMeta.y;
  vec4 mv=modelViewMatrix*vec4(position,1.);
  gl_Position=projectionMatrix*mv;
  gl_PointSize=clamp(pMeta.x*pixelScale*projectionMatrix[1][1]/max(.30,-mv.z),1.,100.);
}`;
const particleFragment=`
uniform sampler2D spriteAtlas;
varying vec3 vColor; varying vec2 vShape; varying float vFade;
void main(){
  vec2 q=gl_PointCoord-.5;
  float cs=cos(vShape.x), sn=sin(vShape.x);
  q=mat2(cs,-sn,sn,cs)*q;
  float kind=vShape.y;
  // Soft-cut solid pose samples read as a trailing silhouette, not sparks.
  // They use the existing additive points draw and are bounded by the caller.
  if(kind>3.5) {
    float r=length(q*vec2(1.72,2.40));
    float shape=1.-smoothstep(.37,.78,r);
    float edge=smoothstep(.37,.53,r)*(1.-smoothstep(.57,.76,r));
    if(shape<.008) discard;
    gl_FragColor=vec4(vColor*(.68+.48*edge),vFade*shape*.47); return;
  }
  float col=mod(kind,2.);
  float row=floor(kind/2.);
  vec2 uv=(vec2(col,row)+clamp(q+.5,.014,.986))*.5;
  vec3 mask=texture2D(spriteAtlas,uv).rgb;
  float a=mask.r*vFade;
  if(a<.008) discard;
  gl_FragColor=vec4(vColor*(.66+1.45*mask.g),a);
}`;
const ribbonVertex=`
attribute float fade; attribute vec3 trailInk; attribute vec2 trailMeta;
varying float vFade; varying vec2 vUV; varying vec3 vInk; varying vec2 vMeta;
void main(){vFade=fade;vUV=uv;vInk=trailInk;vMeta=trailMeta;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
`;
const ribbonFragment=`
uniform float time;uniform float ultra;
varying float vFade; varying vec2 vUV; varying vec3 vInk; varying vec2 vMeta;
void main(){
  float y=2.*vUV.y-1., p=vMeta.x, speed=vMeta.y;
  float x=vUV.x*8.;
  float curve=step(1.5,p)*(1.-step(6.5,p));
  float aerial=1.-step(.25,abs(p-6.));
  float spin=1.-step(.25,abs(p-5.));
  float roundhouse=1.-step(.25,abs(p-4.));
  float dash=1.-step(.25,abs(p-7.));
  float dodge=1.-step(.25,abs(p-8.));
  float cross=1.-step(.25,abs(p-1.));
  float energy=max(1.-step(.25,abs(p-9.)),step(10.5,p));
  float wind=max(aerial,max(dodge,dash));
  float center=(.023+curve*.05+energy*.06)*sin(x*2.3-time*15.+p*1.5)-curve*.22;
  float o=abs(y-center);
  float outer=(1.-smoothstep(.11,1.,o))*(1.-smoothstep(.76,1.,abs(y)));
  float core=exp(-mix(24.,12.,max(max(curve,energy),wind*.55))*o*o);
  float stride=pow(.5+.5*cos(x*(2.75+dash*.7)-time*(26.+speed*11.)+y*.68),1.7);
  // An offset bright lip plus separated internal strand, not an all-over glow.
  float lip=exp(-130.*pow(y-center-.34-.055*sin(x*2.6-time*12.),2.));
  float rail=exp(-105.*pow(y-center+.38+.048*sin(x*3.4-time*17.),2.));
  float broken=mix(1.,.31+.69*stride,wind*.80);
  float secondary=(.14+.29*max(curve,wind)+.20*energy)*(lip+rail*(.32+.26*ultra))*mix(.52,1.,stride);
  float split=.22*cross*exp(-110.*pow(y-.2,2.))*stride;
  float plates=(.22*roundhouse+.19*spin)*lip;
  float rim=exp(-58.*pow(o-(.69-.06*dodge),2.))*(1.-smoothstep(.82,1.,abs(y)));
  float a=clamp((outer*.22+core*.74*broken+secondary+split+plates+rim*.24)*vFade,0.,.93);
  if(a<.008)discard;
  vec3 edge=vInk*vec3(.20,.32,.57);
  vec3 col=mix(edge,vInk*(.64+speed*.24),clamp(outer*.42+core*.72+secondary*.87+plates,0.,1.));
  col=mix(col,vec3(.84,.98,1.),clamp(core*core*(.60+.27*stride)+lip*.20,0.,.93));
  gl_FragColor=vec4(col,a);
}`;
const discVertex=`varying vec2 vUV;void main(){ vUV=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
const discFragment=`
uniform vec3 ink;uniform float age;uniform float power;uniform float mode;uniform float seed;
varying vec2 vUV;
float line(float d,float w){return 1.-smoothstep(.002,w,abs(d));}
void main(){
 vec2 p=2.*vUV-1.;float r=length(p);float a=atan(p.y,p.x);
 float edge=.67+.055*sin(11.*a+seed)+.029*sin(22.*a+seed*3.)+.023*sin(37.*a+age*7.);
 float weight=(1.-age);float shape=0.; float core=0.;
 if(mode<.5){
   shape=line(r-edge,.034+weight*.044)*.71+line(r-edge*.83,.024)*.43;
   shape*=.72+.28*cos(20.*a+seed);
   shape+=line(r-edge*.93,.104)*.19;
   core=line(r-edge,.023)*.55;
 }else if(mode<1.5){
   float spikes=pow(.5+.5*cos(8.*a+seed+2.*r),8.)+pow(.5+.5*cos(13.*a-seed),18.)*.55;
   shape=(exp(-14.*r*r)+spikes*exp(-3.8*r))*weight;
   core=exp(-23.*r*r)*weight*weight;
 }else if(mode<2.5){
   float wedge=smoothstep(-1.62,-.30,a)*(1.-smoothstep(1.92,2.5,a));
   shape=line(r-(.66+.11*sin(a)),.19)*wedge;
   core=line(r-(.70+.10*sin(a)),.054)*wedge;
 }else{
   float wave=.036*sin(29.*p.x+seed)+.024*sin(58.*p.x+seed*2.)+.023*sin(131.*p.x+a);
   shape=line(p.y-wave,.046)*(1.-smoothstep(.70,1.,abs(p.x)));
   core=line(p.y-wave,.013);
 }
 float alpha=(shape+core*.35)*weight*power*(1.-smoothstep(.88,1.02,r));
 if(alpha<.008)discard;
 gl_FragColor=vec4(ink*(.8+core*1.5)+vec3(.66,.82,1.)*core*.65,alpha);
}`;
function makeFilamentGeometry(max=6,count=35){
 const params=new Float32Array(max*count*2*3), xyz=new Float32Array(params.length), inds=new Uint16Array(max*(count-1)*6);
 let k=0,j=0;
 for(let f=0;f<max;f++)for(let i=0;i<count;i++){
  const u=i/(count-1);
  params.set([u,-1,f,u,1,f],k*3);
  if(i<count-1){inds.set([k,k+1,k+2,k+1,k+3,k+2],j);j+=6;}
  k+=2;
 }
 const g=new THREE.BufferGeometry();
 g.setAttribute('position',new THREE.BufferAttribute(xyz,3));g.setAttribute('orbitParam',new THREE.BufferAttribute(params,3));
 g.setIndex(new THREE.BufferAttribute(inds,1));g.boundingSphere=new THREE.Sphere(new THREE.Vector3(),1.68);
 return g;
}

function attrs(g, name, size, n) {
 const a=new THREE.BufferAttribute(new Float32Array(size*n),size);
 a.setUsage(THREE.DynamicDrawUsage);g.setAttribute(name,a);return a;
}
const barFragment=`
uniform vec3 ink;uniform float age;uniform float power;varying vec2 vUV;
void main(){
 float along=sin(3.14159*vUV.y);
 float line=pow(max(0.,.5+.5*cos(vUV.x*37.699+vUV.y*6.-age*18.)),5.);
 float core=.29+line*.71;
 gl_FragColor=vec4(ink*(1.+core*.63),clamp(along*core*(1.-age)*power,0.,1.));
}`;
function mkAtlas(){
  const N=128, bytes=new Uint8Array(N*N*4);
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){
   const col=x>>6,row=y>>6,kind=col+2*row;
   const u=((x&63)+.5)/32-1, v=((y&63)+.5)/32-1;
   const r=Math.hypot(u,v), d=Math.atan2(v,u);
   let a=0,c=0;
   if(kind===0){
    const l=Math.abs(v), w=.035+.19*Math.max(0.,1.-Math.abs(u));
    a=Math.exp(-Math.pow(l/w,1.5)*3.)*Math.pow(Math.max(0.,1.-Math.abs(u)),.55);
    c=Math.exp(-Math.pow(l/(w*.47),2.)*1.8)*.94;
   }else if(kind===1){
    a=Math.max(0.,1.-r+Math.sin(d*9.)*.055+Math.sin(d*17.+r*8.)*.036);
    a=Math.pow(a,.92)*Math.max(0.,1.-r*r);
    a*=.74+.16*Math.sin(u*12.+v*18.)+.10*Math.sin(v*27.-u*13.);
    c=.05*(1.-Math.min(1,r));
   }else if(kind===2){
    a=Math.exp(-r*r*5.1)*Math.max(0.,1.-r);
    c=Math.exp(-r*r*24.);
   }else{
    const q=Math.abs(u+.14*Math.sin(v*5.));
    a=Math.exp(-q*q*8.)*Math.pow(Math.max(0.,1.-Math.abs(v)),1.23)*(.46+.54*Math.max(0.,1.-r));
    c=Math.exp(-q*q*36.-(v+.22)*(v+.22)*9.);
   }
   const k=(y*N+x)*4;
   bytes[k]=Math.round(clamp(a,0,1)*255);bytes[k+1]=Math.round(clamp(c,0,1)*255);bytes[k+2]=0;bytes[k+3]=255;
  }
  const tex=new THREE.DataTexture(bytes,N,N,THREE.RGBAFormat);
  tex.magFilter=THREE.LinearFilter;tex.minFilter=THREE.LinearFilter;tex.needsUpdate=true;
  tex.name='Rift Clash original combat particle atlas';return tex;
}

export class CombatVFX{
 constructor(scene,tier='High'){
  this.root=new THREE.Group();this.root.name='Stage 10 combat effects';scene.add(this.root);this.pressure=new RasenganPressure(this.root);
  this.enabled=true;this.strength=1;this.time=0;this.camera=null;this.seed=78131;this.silhouetteCache=new WeakMap();
  this.scrA=new THREE.Vector3();this.scrB=new THREE.Vector3();this.scrC=new THREE.Vector3();this.scrD=new THREE.Vector3();
  this.pCount=4096;this.pNext=0;this.pUsed=0;
  this.particles=Array.from({length:this.pCount},()=>({p:new THREE.Vector3(),v:new THREE.Vector3(),c:new THREE.Color(),age:0,life:0,size:0,rotation:0,style:0,drag:0,gravity:0,kind:0}));
  this.atlas=mkAtlas();
  this.streams=[this.makeParticles(false),this.makeParticles(true)];this.pCounts=new Uint32Array(2);
  this.discGeometry=new THREE.PlaneGeometry(2,2);
  this.discs=Array.from({length:40},()=>this.makeDisc());this.discIndex=0;
  this.ribbonDirty=false;this.ribbonBatch=this.makeRibbonBatch();this.ribbons=new Map();this.ribbonPool=Array.from({length:48},()=>this.makeRibbon());
  this.orbGeometry=new THREE.SphereGeometry(1,28,20);
  this.filamentGeometry=makeFilamentGeometry();this.gatherDust=new THREE.Color(0x8c9eab);
  this.lowOrbGeometry=new THREE.SphereGeometry(1,16,10);
  
  this.barGeometry=new THREE.CylinderGeometry(1,1,1,10,1,true);
  this.bars=Array.from({length:24},()=>this.makeBar());this.barIndex=0;
  this.charges=new Map();this.chargePool=Array.from({length:6},()=>this.makeCharge());
  this.setTier(tier);
 }
 rng(){this.seed=(1664525*this.seed+1013904223)>>>0;return this.seed/4294967296;}
 setTier(tier){
  this.tier=VFX_TIERS[tier]?tier:'High';this.config=VFX_TIERS[this.tier];
  this.filamentGeometry.setDrawRange(0,(this.tier==='Ultra'?6:4)*34*6);
  for(const c of this.charges.values())this.commitCharge(c);
  this.ribbonDirty=true;
  if(this.pNext>=this.config.particles)this.pNext=0;
  for(let i=this.config.particles;i<this.pCount;i++)this.particles[i].life=0;
  for(let i=this.config.rings;i<this.discs.length;i++){this.discs[i].age=99;this.discs[i].mesh.visible=false;}
  while(this.ribbons.size>this.config.ribbons){
   const [k,r]=this.ribbons.entries().next().value;
   r.count=0;r.last=-99;r.visible=false;r.triangles=0;this.ribbons.delete(k);this.ribbonPool.push(r);
  }
 }
 setEnabled(enabled){this.enabled=!!enabled;this.root.visible=this.enabled;if(!this.enabled)this.reset();}
 setStrength(n){this.strength=Number.isFinite(n)?clamp(n,0,3):1;}
 chargeLight(id='Rasengan'){const c=this.charges.get(id);return c?.g.visible?c.light:null;}
 setCamera(camera, drawingBufferHeight){this.camera=camera??null;if(Number.isFinite(drawingBufferHeight)){for(const st of this.streams)st.material.uniforms.pixelScale.value=clamp(drawingBufferHeight*.5,100,1200);}}
 reset(){
  this.pressure.reset();this.seed=78131;
  this.pNext=0;this.pUsed=0;
  for(const p of this.particles)p.life=0;
  for(const s of this.streams){s.mesh.visible=false;s.g.setDrawRange(0,0);}
  for(const d of this.discs){d.mesh.visible=false;d.age=99;}
  for(const b of this.bars){b.mesh.visible=false;b.age=99;}
  this.barIndex=0;
  this.discIndex=0;
  for(const [,r] of this.ribbons){r.count=0;r.last=-99;r.visible=false;r.triangles=0;this.ribbonPool.push(r);}
  this.ribbons.clear();this.ribbonBatch.mesh.visible=false;this.ribbonBatch.g.setDrawRange(0,0);this.ribbonDirty=false;
  for(const [,c] of this.charges){this.clearCharge(c);this.chargePool.push(c);}
  this.charges.clear();
 }
 makeParticles(soft){
  const g=new THREE.BufferGeometry();
  const pp=attrs(g,'position',3,this.pCount), cc=attrs(g,'pColor',3,this.pCount);
  const mm=attrs(g,'pMeta',3,this.pCount), ss=attrs(g,'pShape',2,this.pCount);
  const material=new THREE.ShaderMaterial({vertexShader:particleVertex,fragmentShader:particleFragment,transparent:true,
   uniforms:{pixelScale:{value:420},spriteAtlas:{value:this.atlas}},depthWrite:false,blending:soft?THREE.NormalBlending:THREE.AdditiveBlending});
  const mesh=new THREE.Points(g,material);mesh.frustumCulled=false;mesh.renderOrder=soft?5:8;mesh.visible=false;
  this.root.add(mesh);g.setDrawRange(0,0);
  return {g,pp,cc,mm,ss,mesh,material};
 }
 makeDisc(){
  const mat=new THREE.ShaderMaterial({vertexShader:discVertex,fragmentShader:discFragment,transparent:true,depthWrite:false,
   blending:THREE.AdditiveBlending,side:THREE.DoubleSide,uniforms:{ink:{value:new THREE.Color()},age:{value:1},power:{value:0},mode:{value:0},seed:{value:0}}});
  const mesh=new THREE.Mesh(this.discGeometry,mat);mesh.visible=false;mesh.renderOrder=6;
  this.root.add(mesh);return {mesh,age:99,life:0,scale:1,mode:0,billboard:false,twist:0};
 }
 makeRibbonBatch(){
  const capacity=48*36*3, g=new THREE.BufferGeometry();
  const pp=attrs(g,'position',3,capacity*2), ff=attrs(g,'fade',1,capacity*2), uv=attrs(g,'uv',2,capacity*2),
   cc=attrs(g,'trailInk',3,capacity*2), meta=attrs(g,'trailMeta',2,capacity*2);
  const ind=new THREE.BufferAttribute(new Uint16Array(capacity*6),1);ind.setUsage(THREE.DynamicDrawUsage);
  g.setIndex(ind);g.setDrawRange(0,0);
  const mat=new THREE.ShaderMaterial({vertexShader:ribbonVertex,fragmentShader:ribbonFragment,transparent:true,depthWrite:false,
    blending:THREE.NormalBlending,side:THREE.DoubleSide,forceSinglePass:true,
    uniforms:{time:{value:0},ultra:{value:0}}});
  const mesh=new THREE.Mesh(g,mat);mesh.visible=false;mesh.frustumCulled=false;mesh.renderOrder=7;this.root.add(mesh);
  return {g,pp,ff,uv,cc,meta,ind,mesh,mat};
 }
 makeRibbon(){
  const history=Array.from({length:36},()=>({p:new THREE.Vector3(),edge:new THREE.Vector3(),t:0,hasEdge:false,speed:0,distance:0}));
  return {history,ink:new THREE.Color(),style:TRAIL_STYLES.jab,power:1,width:.16,life:.19,head:-1,count:0,last:-99,interval:.013,visible:false,triangles:0};
 }
 makeCharge(){
  const g=new THREE.Group();
  const core=new THREE.Mesh(this.orbGeometry,new THREE.ShaderMaterial({
   vertexShader:orbVertex,fragmentShader:orbFragment,transparent:false,depthWrite:true,
   uniforms:{time:{value:0},charge:{value:0},quality:{value:0},tint:{value:new THREE.Color(0x85dbff)}}
  }));
  core.renderOrder=9;g.add(core);
  const filament=new THREE.Mesh(this.filamentGeometry,new THREE.ShaderMaterial({
   vertexShader:filamentVertex,fragmentShader:filamentFragment,transparent:true,depthWrite:false,
   side:THREE.DoubleSide,forceSinglePass:true,blending:THREE.AdditiveBlending,
   uniforms:{time:{value:0},charge:{value:0},tint:{value:new THREE.Color(0x85dbff)}}
  }));
  filament.renderOrder=11;g.add(filament);
  const light=new THREE.PointLight(0x42adff,0,1.1,1.65);g.add(light);
  light.visible=false;
  this.root.add(g);g.visible=false;g.scale.setScalar(0);core.visible=false;filament.visible=false;
  return {g,core,filament,light,target:0,power:0,t:0,next:0,dustNext:0,last:-99,base:0,extra:1,
   token:0,floor:new THREE.Vector3(),worldCenter:new THREE.Vector3(),gather:false,ink:new THREE.Color(0x85dbff)};
 }
 clearCharge(c){
  // Nothing visible can carry unit or stale scale, rotation, power, or light into reuse.
  c.g.visible=false;c.g.scale.setScalar(0);c.g.position.set(0,0,0);c.g.rotation.set(0,0,0);
  c.core.visible=false;c.filament.visible=false;c.light.intensity=0;c.light.visible=false;
  c.core.rotation.set(0,0,0);c.filament.rotation.set(0,0,0);
  for(const m of [c.core,c.filament]){
   const u=m.material.uniforms;u.time.value=0;u.charge.value=0;
  }
  c.power=0;c.target=0;c.base=0;c.extra=1;c.t=0;c.next=0;c.dustNext=0;c.last=-99;c.gather=false;c.simple=false;c.token++;
 }
 commitCharge(c, dt=0){
  const visibility=Math.sqrt(Math.max(0,c.power));
  const scale=c.base*visibility*(1+.026*Math.sin(c.t*28)+.014*Math.sin(c.t*47));
  const live=Number.isFinite(scale)&&scale>.0038&&c.power>.00032;
  c.g.scale.setScalar(live?scale:0);
  c.core.visible=live;
  c.filament.visible=live&&!c.simple&&this.tier!=='Distant'&&c.power>.016;
  c.g.visible=live;
  c.core.geometry=this.tier==='Distant'||c.simple?this.lowOrbGeometry:this.orbGeometry;
  c.core.rotation.set(.22+c.t*.83,-c.t*1.17,c.t*.31);
  const u=c.core.material.uniforms;u.time.value=c.t;u.charge.value=Math.min(1,c.power);u.quality.value=this.tier==='Distant'||c.simple?0:this.tier==='High'?.58:1;u.tint.value.copy(c.ink);
  const f=c.filament.material.uniforms;f.time.value=c.t;f.charge.value=Math.min(1,c.power);f.tint.value.copy(c.ink);
  c.light.color.copy(c.ink);c.light.intensity=live&&this.config.light?c.power*3.68*Math.min(1.65,c.extra)*this.strength:0;
  // The view shader can sample every local chargeLight; only primary casts an arena light.
  c.light.visible=live&&c.arenaLight&&this.config.light&&c.power>.016;
  c.light.distance=.85+.61*visibility;
 }
 spawn(pos,color,style,life,size,speed,gravity,flow) {
  const p=this.particles[this.pNext];
  this.pNext=(this.pNext+1)%this.config.particles;
  p.p.copy(pos);p.c.copy(color);p.style=style;p.kind=style===1?1:0;
  p.life=life;p.age=0;p.size=size;p.gravity=gravity;p.source=null;p.gather=0;
  const a=this.rng()*TWO_PI, lift=this.rng(), push=speed*(.38+.74*this.rng());
  const s=Math.sqrt(Math.max(0,1-lift*lift))*push;
  p.v.set(Math.cos(a)*s,(lift-.13)*push,Math.sin(a)*s);
  if(flow)p.v.addScaledVector(flow,speed*.48);
  p.rotation=a;p.drag=style===1?1.9:style===3?1.55:.68;return p;
 }
 disc(pos,color,scale,life,power,mode=0,ground=false,direction=null){
  const d=this.discs[this.discIndex++%this.config.rings];
  d.mesh.visible=true;d.mesh.position.copy(pos);d.age=0;d.life=life;d.scale=scale;d.mode=mode;
  d.billboard=!ground&&!direction;d.twist=this.rng()*TWO_PI;
  if(ground){d.mesh.quaternion.setFromUnitVectors(BASE,UP);d.mesh.translateZ(.012);}
  else if(direction){d.mesh.quaternion.setFromUnitVectors(BASE,this.scrD.copy(direction).normalize());}
  else if(this.camera)d.mesh.quaternion.copy(this.camera.quaternion);
  else d.mesh.rotation.set(0,0,0);
  if(mode!==3)d.mesh.rotateZ(d.twist);
  d.mesh.scale.setScalar(Math.max(.032,scale*.13));
  const u=d.mesh.material.uniforms;
  u.ink.value.copy(color);u.age.value=0;u.power.value=power;u.mode.value=mode;u.seed.value=this.rng()*22;
  return d;
 }
 makeBar(){
  const m=new THREE.ShaderMaterial({vertexShader:discVertex,fragmentShader:barFragment,transparent:true,depthWrite:false,
    side:THREE.DoubleSide,blending:THREE.AdditiveBlending,
    uniforms:{age:{value:0},ink:{value:new THREE.Color()},power:{value:1}}});
  const mesh=new THREE.Mesh(this.barGeometry,m);mesh.visible=false;mesh.renderOrder=7;this.root.add(mesh);
  return {mesh,age:99,life:0,width:.08};
 }
 segment(from,to,color,width,life,power){
  if(from.distanceToSquared(to)<.0000001)return;
  const poolSize=this.tier==='Distant'?6:this.tier==='High'?16:this.bars.length;
  const b=this.bars[this.barIndex++%poolSize], 
   d=this.scrD.subVectors(to,from),length=d.length(),mesh=b.mesh;
  b.age=0;b.life=life;b.width=width;
  mesh.position.copy(from).lerp(to,.5);mesh.quaternion.setFromUnitVectors(UP,d.multiplyScalar(1/length));
  mesh.scale.set(width,length,width);mesh.visible=true;
  mesh.material.uniforms.ink.value.copy(color);
  mesh.material.uniforms.age.value=0;mesh.material.uniforms.power.value=power;
 }
 beam(from,to,opts={}){
  if(!this.enabled||this.strength<=0||!positionOK(from)||!positionOK(to))return;
  const color=normColor(opts.color,0x73d9ff), life=clamp(opts.duration??.32,.04,3),
   width=clamp(opts.width??.095,.012,1.2),power=clamp((opts.intensity??1)*this.strength,0,2);
  this.segment(from,to,color,width,life,power);
  if(this.config.layers>1)this.segment(from,to,new THREE.Color(0xc9f5ff),width*.39,life*.84,power*.85);
 }
 lightning(from,to,opts={}){
  if(!this.enabled||this.strength<=0||!positionOK(from)||!positionOK(to))return;
  const color=normColor(opts.color,0xb4aaff), life=clamp(opts.duration??.3,.04,3),
   width=clamp(opts.width??.039,.009,.3),power=clamp((opts.intensity??1)*this.strength,0,2);
  const line=this.scrC.subVectors(to,from),len=line.length(); if(len<.02)return;
  const normal=this.scrA.crossVectors(line,UP); if(normal.lengthSq()<.000001)normal.crossVectors(line,BASE);
  normal.normalize();
  const count=this.tier==='Distant'?3:this.tier==='High'?5:7;
  const p=new THREE.Vector3().copy(from), q=new THREE.Vector3();
  for(let i=1;i<=count;i++){
   const a=i/count;
   q.copy(from).addScaledVector(line,a);
   if(i<count){q.addScaledVector(normal,Math.sin(Math.PI*a)*(this.rng()-.5)*Math.min(len,.85)*.75);q.y+=(this.rng()-.5)*Math.min(len,.85)*.30;}
   this.segment(p,q,color,width*(.89+.2*this.rng()),life,power);
   p.copy(q);
  }
 }
 emit(kind,pos,opts={}){
  if(!this.enabled||this.strength<=0||!positionOK(pos)||kind==='miss')return;
  if(kind==='beam'&&positionOK(opts.end))this.beam(pos,opts.end,opts);
  if(kind==='lightning'&&positionOK(opts.end))this.lightning(pos,opts.end,opts);
  const p=EFFECT_PRESETS[aliases[kind]??kind]??EFFECT_PRESETS.impact,
   density=this.tier==='Ultra'?1.46:this.tier==='Distant'?.43:1;
  const color=normColor(opts.color,p.color), scale=clamp(opts.scale??opts.size??1,.1,5);
  const power=clamp((opts.intensity??1)*this.strength,0,3);
  if(power<=0)return;
  const life=clamp(opts.duration??p.life,.04,3), radius=opts.radius??p.ring*scale,
   flow=positionOK(opts.direction)?this.scrC.copy(opts.direction).normalize():null;
  const ras=aliases[kind]??kind;
  if(ras==='rasengan-impact'||ras==='rasengan-release'){
   const exit=ras==='rasengan-release';
   this.pressure.emit(this.root.worldToLocal(this.scrD.copy(pos)),flow??BASE,this.time,{tier:this.tier,power:Math.min(1.12,power)*(exit?.54:1),duration:exit?.18:.35});
  }
  const mult=density*Math.sqrt(power);
  const sparks=Math.round(p.sparks*mult), dust=Math.round(p.dust*mult);
  for(let i=0;i<sparks;i++)this.spawn(pos,color,p.flame?3:i%6===0?2:0,life*(.52+.95*this.rng()),p.size*scale*(.65+this.rng()),
    p.speed*scale*(.66+.60*this.rng()),p.flame?-1.2:7.8,flow);
  if(dust){
   const shade=normColor(opts.dustColor,0xb4a08a);
   for(let i=0;i<dust;i++)this.spawn(pos,shade,1,Math.max(.24,life*(.85+1.10*this.rng())),scale*(.16+.31*this.rng()),
    (1.0+this.rng()*1.5)*scale,1.7,flow);
  }
  if(radius>0){
   const ground=!!(opts.ground??p.ground);
   const align=p.directional&&flow&&!ground?this.scrB.copy(flow):null;
   if(align&&this.camera){
    this.scrD.setFromMatrixPosition(this.camera.matrixWorld).sub(pos).normalize();
    // A depth-aligned accent should never flatten into an edge-on single pixel.
    if(Math.abs(align.dot(this.scrD))<.47)align.lerp(this.scrD,.44).normalize();
   }
   const r=this.disc(pos,color,radius,life,Math.min(1.22,power),p.crescent?2:0,ground,align);
   if(ground&&Number.isFinite(opts.groundY))r.mesh.position.y=opts.groundY+.018;
   if(ground&&this.config.layers>1){
    const echo=this.disc(pos,color,radius*1.35,life*1.27,Math.min(.66,power*.56),0,true);
    if(Number.isFinite(opts.groundY))echo.mesh.position.y=opts.groundY+.023;
   }
  }
  if(sparks && !['wind','earth','water','dash','spark','speed','aura','smoke'].includes(kind)){
   if(kind!=='parry')this.disc(pos,color,Math.max(.26,radius*.68)*Math.min(1.5,scale),life*.74,Math.min(1.15,power),1,false);
  }
  if(p.vortex&&this.config.layers>1) this.disc(pos,color,Math.max(.34,radius*.8),life*.86,Math.min(.82,power*.71),2,false);
  if(p.arc||p.beam){
   const d=this.disc(pos,color,Math.max(.45,radius),life*.79,Math.min(1.1,power),3,false);
   d.twist=opts.angle??.31;if(flow)d.twist=Math.atan2(flow.y,flow.x);
  }
 }
 afterimage(model,opts={}){
  if(!this.enabled||this.strength<=0||!model?.isObject3D)return 0;
  let list=this.silhouetteCache.get(model);
  if(!list){
   list=[];
   model.traverse(m=>{const p=m.geometry?.attributes?.position;
    if(m.isMesh&&m.visible&&p?.count>=96&&!m.material?.transparent&&!m.userData?.isOutline&&
     !/outline|lash|pupil|teeth|eyelid|face_ink|whisker/i.test(m.name))list.push([m,p.count]);
   });
   list.sort((x,y)=>y[1]-x[1]);list.length=Math.min(9,list.length);
   this.silhouetteCache.set(model,list);
  }
  let stamped=0;
  const limit=opts.points??(this.tier==='Distant'?68:this.tier==='High'?136:245);
  const life=clamp(opts.life??.20,.05,.70),size=clamp(opts.size??.026,.008,.15),
   ink=normColor(opts.color,0x79b9ff);
  if(list.length===0)return 0;
  model.updateWorldMatrix(true,true);
  const total=list.reduce((n,m)=>n+m[1],0);
  for(const [m,max] of list){
   const active=Math.max(2,Math.round(limit*max/total));
   for(let j=0;j<active;j++){
    // One sparse, real posed surface sample, not a repeated render of the rig.
    const v=Math.floor((j+.46)*max/active);
    m.getVertexPosition(v,this.scrA).applyMatrix4(m.matrixWorld);
    const pp=this.spawn(this.scrA,ink,opts.ghost?4:2,life*(.68+.31*this.rng()),size*(.76+.57*this.rng()),.05,opts.ghost?0:.13,null);
    pp.v.multiplyScalar(.12);if(opts.ghost)pp.rotation=0;
    stamped++;
   }
  }
  return stamped;
 }
 trail(id,pos,opts={}){
  if(!this.enabled||this.strength<=0||!positionOK(pos))return;
  let r=this.ribbons.get(id);
  if(!r){
   if(this.ribbons.size>=this.config.ribbons || !this.ribbonPool.length) return;
   r=this.ribbonPool.pop();r.count=0;r.head=-1;r.last=-99;this.ribbons.set(id,r);
  }
  const style=TRAIL_STYLES[opts.style??opts.profile]??TRAIL_STYLES[guessStyle(id,opts.width??.1)];r.style=style;
  r.width=clamp(Math.max(opts.width??0,style.width)*(this.tier==='Distant'?.79:1.08),.015,.54);
  r.life=clamp((opts.life??style.life)*this.config.life,.05,.36);
  const ink=opts.color??style.color;
  if(r.inkValue!==ink||typeof ink==='object'){r.ink.set(ink);r.inkValue=ink;}
  r.power=clamp((opts.intensity??1)*this.strength,0,2);
  r.interval=clamp(opts.interval??(this.tier==='Distant'?.018:.009),.002,.07);
  const prev=r.count?r.history[r.head]:null, delta=prev?pos.distanceTo(prev.p):0, age=this.time-r.last;
  if(prev){
   if(age>r.life || delta>(opts.teleportDistance??1.1))r.count=0;
   else if(age>=0&&age<.001){prev.p.copy(pos);prev.hasEdge=positionOK(opts.edge);if(prev.hasEdge)prev.edge.copy(opts.edge);this.ribbonDirty=true;return;}
   else if(age<r.interval || delta<.0016)return;
  }
  r.head=(r.head+1)%r.history.length;r.last=this.time;
  const slot=r.history[r.head];slot.p.copy(pos);slot.t=this.time;
  slot.speed=r.count?Math.min(18,delta/Math.max(.007,age)):0;slot.distance=r.count?prev.distance+delta:0;
  slot.hasEdge=positionOK(opts.edge);if(slot.hasEdge)slot.edge.copy(opts.edge);
  r.count=Math.min(r.count+1,this.config.points);this.ribbonDirty=true;
 }
 commit(){if(this.ribbonDirty)this.updateRibbons();}

 charge(pos,progress,active=true,opts={}){
  if(!this.enabled||this.strength<=0||!positionOK(pos))return;
  const id=opts.id??'Rasengan';let c=this.charges.get(id), fresh=false;
  if(!c){
   if(!active||!this.chargePool.length)return;
   c=this.chargePool.pop();this.clearCharge(c);this.charges.set(id,c);fresh=true;
  }
  const f=clamp(Number.isFinite(progress)?progress:0,0,1);
  c.target=active?f:0;c.last=this.time;c.simple=opts.simple===true;
  c.base=clamp(Number.isFinite(opts.radius)?opts.radius:.155,.035,.7);
  c.extra=clamp(Number.isFinite(opts.intensity)?opts.intensity:1,.12,3);
  c.ink.set(opts.color??0x85dbff);
  c.arenaLight=opts.arenaLight??(id==='charge-0'||id==='Rasengan');
  c.gather=active&&(opts.gather??(id==='Rasengan'||String(id).startsWith('charge-')));
  c.worldCenter.copy(pos);this.root.worldToLocal(c.g.position.copy(pos));
  if(positionOK(opts.ground))c.floor.copy(opts.ground);
  else c.floor.set(pos.x,-.014,pos.z);
  // A tiny priming pulse makes a positive activation visible in this exact render,
  // without exposing yesterday's pool state. Zero progress must remain hidden.
  if(fresh)c.power=active?Math.min(.018,f*.11):0;
  this.commitCharge(c);
 }
 update(dt,camera=null,drawingBufferHeight=null){
  if(camera||Number.isFinite(drawingBufferHeight))this.setCamera(camera??this.camera,drawingBufferHeight);
  if(!this.enabled)return;
  dt=clamp(Number.isFinite(dt)?dt:0,0,.25);
  this.time+=dt;this.pressure.update(this.time);
  this.updateParticles(dt);this.updateDiscs(dt);this.updateBars(dt);this.updateRibbons();this.updateCharges(dt);
 }
 updateParticles(dt){
  const counts=this.pCounts;counts.fill(0);this.pUsed=0;
  for(let k=0;k<this.config.particles;k++){
   const p=this.particles[k];if(p.life<=0)continue;
   p.age+=dt;if(p.age>=p.life){p.life=0;continue;}
   if(p.gather&&p.source?.token===p.token&&p.source.g.visible){
    const c=p.source,to=this.scrA.subVectors(p.gather===2?c.floor:c.worldCenter,p.p);
    if(p.gather===2){to.y=0;const swirl=p.v.lengthSq()*.23; p.v.x-=to.z*dt*swirl; p.v.z+=to.x*dt*swirl;}
    const d=to.length();
    if(d<.012&&p.gather===1){p.life=0;continue;}
    if(d>.001)p.v.addScaledVector(to,dt*(p.gather===2?2.6:5.2)/Math.max(.12,d));
   }
   p.v.multiplyScalar(Math.exp(-p.drag*dt));p.v.y-=p.gravity*dt;p.p.addScaledVector(p.v,dt);
   const s=this.streams[p.kind], i=counts[p.kind]++, a=p.age/p.life,
    fade=(1-a)*(p.kind===1?.51:Math.min(1,1.36-a*.44));
   s.pp.setXYZ(i,p.p.x,p.p.y,p.p.z);s.cc.setXYZ(i,p.c.r,p.c.g,p.c.b);
   s.mm.setXYZ(i,p.size*(p.kind===1?(1+a*1.32):p.style===4?1-a*.20:1-a*.64),fade,0);
   s.ss.setXY(i,p.style===0?Math.atan2(p.v.y,Math.sqrt(p.v.x*p.v.x+p.v.z*p.v.z))+p.rotation*.72:p.rotation+a*.56,p.style);
  }
  for(let j=0;j<2;j++){
   const s=this.streams[j],n=counts[j];
   s.g.setDrawRange(0,n);s.mesh.visible=n>0;this.pUsed+=n;
   if(n){upload(s.pp,n);upload(s.cc,n);upload(s.mm,n);upload(s.ss,n);}
  }
 }
 updateDiscs(dt){
  for(const d of this.discs){
   if(!d.mesh.visible)continue;
   d.age+=dt;let a=d.age/d.life;
   if(a>=1){d.mesh.visible=false;continue;}
   const u=d.mesh.material.uniforms;u.age.value=a;
   const scale=d.scale*(d.mode===1?.39+.82*Math.sin(a*Math.PI*.65):.14+.91*(1-Math.pow(1-a,2.9)));
   d.mesh.scale.setScalar(scale);
   if(d.billboard&&this.camera){d.mesh.quaternion.copy(this.camera.quaternion);d.mesh.rotateZ(d.twist);}
  }
 }
 updateBars(dt){
  for(const b of this.bars){
   if(!b.mesh.visible)continue;
   b.age+=dt;
   if(b.age>=b.life){b.mesh.visible=false;continue;}
   const a=b.age/b.life;
   b.mesh.material.uniforms.age.value=a;
   b.mesh.scale.x=b.mesh.scale.z=b.width*(.63+.37*(1-a))*(.94+.06*Math.sin(a*42));
  }
 }
 updateRibbons(){
  const b=this.ribbonBatch, shaft=this.scrA, dir=this.scrB, n=this.scrC, center=this.scrD;
  const sub=this.tier==='Ultra'?3:this.tier==='High'?2:1;
  let index=0,write=0;
  for(const [id,r] of this.ribbons){
   const N=r.history.length;
   while(r.count&&this.time-r.history[(r.head-r.count+1+N)%N].t>r.life)r.count--;
   if(r.count<2){
    r.visible=false;r.triangles=0;
    if(!r.count||this.time-r.last>r.life){this.ribbons.delete(id);this.ribbonPool.push(r);}
    continue;
   }
   const first=write,totalSteps=(r.count-1)*sub,ink=r.ink;
   const idx=j=>(r.head-r.count+1+Math.min(r.count-1,Math.max(0,j))+N)%N;
   const start=r.history[idx(0)].distance;
   let px=0,py=0,pz=0;
   for(let j=0;j<=totalSteps;j++){
    const step=Math.min(r.count-2,Math.floor(j/sub)), s=j/sub-step,u=j/totalSteps;
    const a=r.history[idx(step-1)], c=r.history[idx(step)], d=r.history[idx(step+1)], e=r.history[idx(step+2)];
    curve(center,a.p,c.p,d.p,e.p,s);
    dir.subVectors(d.p,c.p).normalize();
    if(c.hasEdge&&d.hasEdge){
     shaft.copy(c.edge).lerp(d.edge,s).sub(center);if(shaft.lengthSq()>.0000001)shaft.normalize();else shaft.copy(UP);
    }else{
     if(this.camera)n.setFromMatrixPosition(this.camera.matrixWorld).sub(center).normalize();else n.copy(BASE);
     shaft.crossVectors(dir,n);if(shaft.lengthSq()<.00001)shaft.crossVectors(dir,UP);if(shaft.lengthSq()<.00001)shaft.copy(UP);shaft.normalize();
    }
    if(j&&shaft.x*px+shaft.y*py+shaft.z*pz<0)shaft.negate();
    px=shaft.x;py=shaft.y;pz=shaft.z;
    const age=clamp((this.time-(c.t+(d.t-c.t)*s))/r.life,0,1);
    const speed=clamp((c.speed+(d.speed-c.speed)*s)/5.6,0,1);
    const taper=Math.pow(u,.57)*Math.pow(clamp((1.12-u)*2.92,0,1),r.style.tip);
    const profile=r.style.index, wake=profile>=6&&profile<=8;
    const width=r.width*((wake?.60:.49)+(wake?.64:.72)*speed)*Math.pow(1-age,wake?.37:.53)*(.06+.94*taper);
    const fade=Math.pow(1-age,wake?.76:1.16)*Math.min(1,u*5.1)*(1-(wake?.39:.56)*Math.pow(u,7))*r.power;
    const du=(c.distance+(d.distance-c.distance)*s-start)/Math.max(.37,r.style.flow);
    const base=write*2;
    for(let k=0;k<2;k++){
     const ck=k?1:-1,j=base+k;
     b.pp.setXYZ(j,center.x+shaft.x*width*.5*ck,center.y+shaft.y*width*.5*ck,center.z+shaft.z*width*.5*ck);
     b.ff.setX(j,fade);b.uv.setXY(j,du,k);b.cc.setXYZ(j,ink.r,ink.g,ink.b);b.meta.setXY(j,r.style.index,speed);
    }
    if(write>first){const prev=base-2;b.ind.array[index++]=prev;b.ind.array[index++]=prev+1;b.ind.array[index++]=base;
     b.ind.array[index++]=prev+1;b.ind.array[index++]=base+1;b.ind.array[index++]=base;}
    write++;
   }
   r.visible=true;r.triangles=totalSteps*2;
  }
  b.g.setDrawRange(0,index);b.mesh.visible=index>0;b.mat.uniforms.time.value=this.time;b.mat.uniforms.ultra.value=this.tier==='Ultra'?1:0;
  if(write){for(const a of [b.pp,b.ff,b.uv,b.cc,b.meta])upload(a,write*2);upload(b.ind,index);}
  this.ribbonDirty=false;
 }
 updateCharges(dt){
  for(const [id,c] of this.charges){
   if(this.time-c.last>.135)c.target=0;
   c.power+=(c.target-c.power)*(1-Math.exp(-dt*(c.target>c.power?16:24)));
   c.t+=dt;c.next-=dt;c.dustNext-=dt;
   if(c.power<.001&&c.target===0&&this.time-c.last>.135){
    this.charges.delete(id);this.clearCharge(c);this.chargePool.push(c);continue;
   }
   this.commitCharge(c,dt);
   if(c.gather&&c.power>.085&&c.next<=0){
    c.next=this.tier==='Ultra'?.013:this.tier==='High'?.024:.068;
    const a=this.rng()*TWO_PI, h=(this.rng()-.5)*c.base*3.7, vol=c.base*(1.70+this.rng()*2.15);
    this.scrA.set(Math.cos(a)*vol,h,Math.sin(a)*vol).add(c.worldCenter);
    this.scrB.subVectors(c.worldCenter,this.scrA).normalize();
    const p=this.spawn(this.scrA,c.ink,2,.17+this.rng()*.115,.022+this.rng()*.018,0,0,null);
    p.v.copy(this.scrB).multiplyScalar(.46+c.power*.65);
    p.v.x+=-Math.sin(a)*.49;p.v.z+=Math.cos(a)*.49;
    p.source=c;p.token=c.token;p.gather=1;
   }
   if(c.gather&&c.power>.16&&c.dustNext<=0){
    c.dustNext=this.tier==='Ultra'?.055:this.tier==='High'?.085:.17;
    const a=this.rng()*TWO_PI, r=c.base*(1.85+this.rng()*3.7), x=Math.cos(a),z=Math.sin(a);
    this.scrA.copy(c.floor).add(this.scrB.set(x*r,.014,z*r));
    const p=this.spawn(this.scrA,this.gatherDust,1,.28+this.rng()*.19,.13+this.rng()*.09,0,-.057,null);
    p.v.set(-x*.58-z*.19,.05,-z*.58+x*.19);
    p.source=c;p.token=c.token;p.gather=2;
   }
  }
 }
 stats(){
  let rings=0, trails=0, charges=0, batches=0, trailTriangles=0, beams=0,orbDraws=0;
  for(const d of this.discs)if(d.mesh.visible)rings++;
  for(const [,r] of this.ribbons)if(r.visible){trails++;trailTriangles+=r.triangles;}
  for(const [,c] of this.charges)if(c.g.visible){charges++;orbDraws+=c.filament.visible?2:1;}
  for(const st of this.streams)if(st.mesh.visible)batches++;
  for(const b of this.bars)if(b.mesh.visible)beams++;
  return {tier:this.tier,beams,particles:this.pUsed,particleCapacity:this.config.particles,ribbons:trails,ribbonDraws:this.ribbonBatch.mesh.visible?1:0,trailTriangles,rings,charges,orbDraws,particleDraws:batches};
 }
}
