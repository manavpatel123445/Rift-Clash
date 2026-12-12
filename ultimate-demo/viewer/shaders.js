import * as T from "./vendor/three.module.min.js";

let detailAtlas=null,hairAtlas=null;
export function setGearDetail(texture){detailAtlas=texture;}
export function setHairDetail(texture){hairAtlas=texture;}
const commonVertex=`
#include <common>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
uniform mat4 meshToHead;
uniform vec2 viewport;
uniform float inkPixels;
uniform vec3 hairOffsetView;
uniform int role;
varying vec3 N;
varying vec3 P;
varying vec3 V;
varying vec3 pigment;
varying vec2 strand;
varying float folds;
#ifdef S8_FOLD
attribute float _s8_fold;
#endif
void main(){
  #include <beginnormal_vertex>
  #include <morphnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <morphtarget_vertex>
  #include <skinning_vertex>
  #include <project_vertex>
  P=(meshToHead*vec4(transformed,1.)).xyz;
  N=normalize(transformedNormal);
  V=-mvPosition.xyz;
  strand=uv;
  if(role==2){
    float swing=smoothstep(.25,.98,strand.y);
    mvPosition.xyz+=hairOffsetView*swing;
    gl_Position=projectionMatrix*mvPosition;
  }
  folds=0.;
  #ifdef S8_FOLD
  folds=_s8_fold;
  #endif
  #ifdef USE_COLOR
    pigment=color.rgb;
  #else
    pigment=vec3(1.);
  #endif
  if(inkPixels>0.){
    vec3 outward=N;
    #ifdef FLIP_SIDED
      outward=-N;
    #endif
    vec2 dir=(projectionMatrix*vec4(outward,0.)).xy*viewport;
    float taper=role==2?(.73+.27*smoothstep(.08,.29,strand.y))*(1.-.26*smoothstep(.78,.995,strand.y)):1.;
    if(length(dir)>.0001) gl_Position.xy+=normalize(dir)*inkPixels*taper*2.*gl_Position.w/viewport;
    gl_Position.z+=.00005*gl_Position.w;
  }
}`;
const fragment=`
uniform int mode;
uniform int role;
uniform vec3 baseColor;
uniform vec3 keyView;
uniform vec3 keyHead;
uniform vec3 localEffectView;
uniform float localEffectPower;
uniform float fightTint;
uniform mat3 viewToHead;
uniform sampler2D faceDistance;
uniform sampler2D faceInk;
uniform sampler2D clothColor;
uniform sampler2D clothDetail;
uniform sampler2D hairDetail;
uniform float hasHairDetail;
uniform float hasClothColor;
uniform float hasClothDetail;
varying vec3 N;
varying vec3 P;
varying vec3 V;
varying vec3 pigment;
varying vec2 strand;
varying float folds;
float ramp(float x,float at,float width) { return smoothstep(at-width,at+width,x); }
// Pixel-footprint attenuation keeps a crisp authored boundary without
// flickering patterned creases on bent, foreshortened clothing.
float inkBand(float x,float at,float width){
  float aa=max(width,min(.13,fwidth(x)*.70));
  return smoothstep(at-aa,at+aa,x);
}
vec3 faceField(vec3 p,vec3 light){
  float u=clamp(.5+p.x/.70,0.,1.), v=clamp((p.y+.08)/.815,0.,1.);
  vec3 authoredA=texture2D(faceDistance,vec2(u,v)).rgb;
  vec3 authoredB=texture2D(faceDistance,vec2(1.-u,v)).rgb;
  float th=.49+.24*max(light.z,0.)-.22*max(-light.z,0.);
  float side=1.-smoothstep(.22,.88,abs(light.z));
  float blend=smoothstep(-.18,.18,light.x);
  vec3 field=mix(authoredA,authoredB,blend);
  float bias=(field.g-.18)*side*.060;
  return vec3(1.-smoothstep(th+bias-.022,th+bias+.022,field.r),field.gb);
}
void main(){
  vec3 n=normalize(N),v=normalize(V),h=normalize(v+keyView);
  float ndl=dot(n,keyView);
  float rim=1.-clamp(dot(n,v),0.,1.);
  vec3 c=baseColor;
  if(role==1){
    vec3 localGeom=normalize(viewToHead*n);
    vec3 frontProxy=normalize(vec3(P.x/.35,(P.y-.40)*.38,1.));
    float proxyWeight=smoothstep(.09,.18,P.z)*(1.-smoothstep(.245,.345,abs(P.x)))
       *smoothstep(.07,.20,P.y)*(1.-smoothstep(.55,.70,P.y));
    float broad=dot(normalize(mix(localGeom,frontProxy,.91*proxyWeight)),keyHead);
    float raw=ramp(broad,.058,.055);
    float wrap=.20+.80*raw;
    float directional=smoothstep(-.12,.42,localGeom.z)*smoothstep(-.115,.10,P.z);
    vec3 field=faceField(P,keyHead);
    float rear=smoothstep(.17,.85,-keyHead.z);
    float sdf=mix(field.r,.20+.39*raw,rear*.67);
    // Underplane is broad: no individual lip/nose-normal speckles.
    float under=1.-smoothstep(.017,.096,P.y + .11*max(P.z,0.));
    float jawCast=field.b*(.05+.055*(1.-abs(keyHead.z)));
    sdf=clamp(sdf-jawCast,0.,1.);
    float fill=mix(wrap,sdf,directional);
    vec3 shadow=vec3(.625,.475,.505), mid=vec3(.849,.687,.624), sun=vec3(1.045,.954,.862);
    c*=mix(mix(shadow,mid,inkBand(fill,.32,.046)),sun,inkBand(fill,.63,.059));
    c*=mix(vec3(.91,.80,.75),vec3(1.),1.-under*.72);
    if(mode==2)c+=vec3(.012,.006,.004)*ramp(rim,.85,.059)*ramp(ndl,.31,.12)*(1.-field.g);
    float sampleY=clamp((P.y+.08)/.815,0.,1.);
    float cheek=texture2D(faceInk,vec2(clamp(.5+P.x/.70,0.,1.),sampleY)).r;
    float ear=texture2D(faceInk,vec2(clamp((-P.z-.10)/.21,0.,1.),sampleY)).g;
    cheek*=smoothstep(-.02,.11,P.z)*smoothstep(-.04,.42,localGeom.z);
    ear*=smoothstep(.266,.319,abs(P.x))*smoothstep(.31,.72,abs(localGeom.x));
    c=mix(c,vec3(.22,.094,.055),clamp(cheek*.88+ear*.37,0.,.94));
  }else if(role==2){
    // One broad shadow cap, a golden middle tone, and a distinctly
    // cut warm light. A lock's UV follows its own length rather than
    // adding screen-space stripes as the head turns.
    float u=fract(strand.x), t=clamp(strand.y,0.,1.);
    vec3 lg=normalize(viewToHead*n);
    vec3 crown=normalize(vec3(.60*P.x,.29+.40*P.y,.45*P.z));
    float dl=dot(normalize(mix(lg,crown,.26)),keyHead);
    float envelope=smoothstep(.09,.28,t)*(1.-smoothstep(.75,.98,t));
    float side=.5+.5*cos(6.283185*(u-.29+.035*t));
    float authoredStrand=hasHairDetail>.5?texture2D(hairDetail,vec2(u,t)).r:.5;
    float silhouetteLight=dl+.061*envelope*side+.040*(authoredStrand-.5)*envelope;
    float primary=inkBand(silhouetteLight,.18,.032);
    float crownLit=inkBand(silhouetteLight,mode==2?.58:.65,.031);
    vec3 orangeShade=vec3(.363,.173,.040), honey=vec3(.647,.337,.070), gold=vec3(.872,.582,.181);
    c=mix(mix(orangeShade,honey,primary),gold,crownLit*.91);
    float pigmentStrength=dot(pigment,vec3(.2126,.7152,.0722));
    c*=mix(.947,1.044,clamp(pigmentStrength,0.,1.));
    float rootOcclusion=(1.-smoothstep(.025,.25,t))*(.36+.64*(1.-primary));
    c*=1.-.13*rootOcclusion;
    // Narrow pigment stripe with pointed ends. Draw once, only on the
    // visible light-side without a generic specular lobe or noise.
    float path=abs(fract(u-(.30+.033*sin(t*4.6)-.047*t)+.5)-.5);
    float width=.010+.039*envelope;
    float inkLine=(1.-smoothstep(width*.65,width,path))*envelope*primary;
    c=mix(c,c*vec3(.85,.77,.70),inkLine*(.39+.13*crownLit));
  }else if(role==3){
    c*=mix(vec3(.59,.56,.74),vec3(1.17,1.15,1.23),ramp(ndl,.05,.066));
  }else if(role>=5 && role<=8){
    vec4 detail=hasClothDetail>.5?texture2D(clothDetail,strand):vec4(0.);
    vec3 dye=hasClothColor>.5?texture2D(clothColor,strand).rgb*c:c;
    float crease=clamp(folds*.43+detail.g*.58,0.,1.);
    float field=ndl-.27*crease;
    float first=inkBand(field,-.095,.038),light=inkBand(field,.46,.039);
    vec3 dim=role==8?vec3(.585,.430,.405):vec3(.551,.510,.622);
    vec3 mid=vec3(.85,.77,.79),bright=role==8?vec3(1.12,1.04,.966):vec3(1.10,1.045,1.016);
    c=dye*mix(mix(dim,mid,first),bright,light);
    if(mode==0)c=dye*mix(dim,bright,first);
    c*=1.-.21*detail.r-.165*crease;
    if(mode==2)c+=dye*(.052+.025*detail.b)*ramp(rim,.79,.10)*ramp(ndl,.19,.16)*(1.-.54*crease);
    if(role==7)c+=vec3(.042)*ramp(dot(n,h),.84,.071)*first;
  }else if(role==4){
    c*=mix(vec3(.60,.61,.67),vec3(1.03,1.015,.96),ramp(ndl,.07,.049));
    c+=vec3(.045,.044,.040)*ramp(dot(n,h),.85,.075);
  }
  if(fightTint>.5&&role>=5&&role<=8&&c.r>c.b*1.35){float lum=dot(c,vec3(.34,.50,.16));c=mix(c,vec3(.34,.60,1.13)*lum,.94);}
  if(localEffectPower>.0001){vec3 d=localEffectView+V;float dist=length(d);float facing=.22+.78*smoothstep(-.08,.87,dot(n,d/max(.001,dist)));float falloff=1.-smoothstep(.04,.77,dist);c+=vec3(.08,.43,.98)*localEffectPower*falloff*falloff*facing;}
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const inkFragment=`uniform vec3 baseColor;
void main(){
 gl_FragColor=vec4(baseColor,1.);
 #include <colorspace_fragment>
}`;
export function roleFor(mat){
 const s=mat.name.toLowerCase();
 if(s.includes("peach parchment"))return 1;
 if(s.includes("hair")&&s.includes("pigment"))return 2;
 if(s.startsWith("fabric"))return 3;
 if(s.startsWith("plate")||s.startsWith("fasteners"))return 4;
 if(/body skin|exposed anatomy/.test(s))return 8;
 if(/rc_gear|^s[78] /.test(s)){
   if(/hardware|metal|zip|stud/.test(s))return 7;
   if(/trim|welts|edge|stitch|thread|footwear|tread|bound|pouch/.test(s))return 6;
   return 5;
 }
 return 0;
}
function uniforms(src,role,distance,hasColors,ink){return {
  mode:{value:0}, role:{value:role}, baseColor:{value:(hasColors?new T.Color(1,1,1):src.color?.clone()??new T.Color(1,1,1))},
  keyView:{value:new T.Vector3()},keyHead:{value:new T.Vector3()}, localEffectView:{value:new T.Vector3()},localEffectPower:{value:0},fightTint:{value:0}, viewToHead:{value:new T.Matrix3()},
  meshToHead:{value:new T.Matrix4()},faceDistance:{value:distance},faceInk:{value:ink??distance},
  viewport:{value:new T.Vector2(1,1)},inkPixels:{value:0},hairOffsetView:{value:new T.Vector3()},
  clothColor:{value:src.map??distance},clothDetail:{value:detailAtlas??distance},
  hasClothColor:{value:role>=5&&role<=8&&src.map?1:0},hairDetail:{value:hairAtlas??distance},hasHairDetail:{value:role===2&&hairAtlas?1:0},
  hasClothDetail:{value:role>=5&&role<=7&&/rc_gear/i.test(src.name)&&detailAtlas?1:0}
};}
export function makeToon(src,role,distance,hasColors,ink,hasFold=false){
 return new T.ShaderMaterial({name:`Stage5 toon ${role} · ${src.name}`,
   defines:hasFold?{S8_FOLD:1}:{},uniforms:uniforms(src,role,distance,hasColors,ink),vertexShader:commonVertex,fragmentShader:fragment,vertexColors:hasColors,side:src.side});
}
export function makeInk(src,role,distance){
 return new T.ShaderMaterial({name:"Stage5 outline · "+src.name,side:T.BackSide,
  uniforms:uniforms(src,role,distance,false),vertexShader:commonVertex,fragmentShader:inkFragment});
}

// One back-face draw for all compatible static hulls. The per-vertex
// authored style preserves each part's color, screen width and hair taper.
export function makeStaticInk(){
 return new T.ShaderMaterial({name:"5D static ink batch",side:T.BackSide,
 uniforms:{viewport:{value:new T.Vector2(1,1)},pixelRatio:{value:1},hairOffsetView:{value:new T.Vector3()}},
 vertexShader:`
 uniform vec2 viewport;uniform float pixelRatio;uniform vec3 hairOffsetView;
 attribute vec4 shellStyle;attribute float shellTaper;attribute float shellSway;varying vec3 shade;
 void main(){
   vec3 n=normalize(normalMatrix*normal);
   vec4 mvPosition=modelViewMatrix*vec4(position,1.);
   mvPosition.xyz+=hairOffsetView*smoothstep(.25,.98,uv.y)*shellSway;
   gl_Position=projectionMatrix*mvPosition;
   vec2 dir=(projectionMatrix*vec4(n,0.)).xy*viewport;
   float taper=mix(1.,(.73+.27*smoothstep(.08,.29,uv.y))*(1.-.26*smoothstep(.78,.995,uv.y)),shellTaper);
   if(length(dir)>.0001) gl_Position.xy+=normalize(dir)*shellStyle.w*pixelRatio*taper*2.*gl_Position.w/viewport;
   gl_Position.z+=.00005*gl_Position.w;shade=shellStyle.rgb;
 }`,
 fragmentShader:`varying vec3 shade;void main(){gl_FragColor=vec4(shade,1.);
 #include <colorspace_fragment>
 }`});
}
