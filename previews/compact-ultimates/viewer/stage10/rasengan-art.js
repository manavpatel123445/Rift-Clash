// Rift Clash original GLSL, no external assets. Object-local trajectories.
export const orbVertex=`
uniform float time;uniform float charge;uniform float quality;
varying vec3 vN;varying vec3 vV;varying vec3 vPos;
void main(){
 vec3 q=normalize(position);
 float wave=.011*sin(dot(q,vec3(13.5,6.,8.9))+time*14.)
           +.011*sin(dot(q,vec3(2.,16.5,9.2))-time*17.)
           +quality*.006*sin(dot(q,vec3(19.4,-13.,8.3))+time*28.);
 vec4 mv=modelViewMatrix*vec4(position*(1.+wave*charge),1.);
 vN=normalize(normalMatrix*normal);vV=normalize(-mv.xyz);vPos=q;
 gl_Position=projectionMatrix*mv;
}`;
export const orbFragment=`
uniform float time;uniform float charge;uniform float quality;uniform vec3 tint;
varying vec3 vN;varying vec3 vV;varying vec3 vPos;
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
float ridge(float p,float k){return pow(clamp(.5+.5*cos(p),0.,1.),k);}
void main(){
 vec3 q=normalize(vPos), n=normalize(vN), v=normalize(vV);
 float face=max(0.,dot(n,v)), t=time;
 // Ribbons share a dominant turning axis. The secondary volume rolls against them.
 vec3 primary=q;primary.xy=rot(.43)*primary.xy;
 vec3 second=q;second.yz=rot(-.72)*second.yz;
 float a=atan(primary.z,primary.x), s=atan(second.z,second.x);
 // Nested bands span several harmonics; all close around the sphere without seams.
 float folds=sin(a*3.+primary.y*4.1-t*12.)*.59+sin(a*5.+primary.y*12.+t*18.)*.28;
 float front=primary.y*24.+a*3.+folds+t*18.;
 float back=second.y*21.-s*4.+sin(s*3.+second.y*10.-t*15.)*.69-t*22.;
 float plank=ridge(front,1.9), blueRidge=ridge(front+.57,7.5), bright=ridge(front+.25,26.);
 float sub=ridge(back,4.), splines=ridge(back+.8,26.);
 float ripple=sin(q.x*15.-q.y*19.+q.z*9.+t*17.)*sin(q.z*20.+q.x*16.-t*20.);
 float heat=ridge(front*2.+ripple*.6,19.)*.13+quality*ridge(back*2.-ripple,19.)*.15;
 float envelope=.64+.36*cos(a*2.+t*6.+primary.y*10.);
 vec3 ink=vec3(.006,.080,.33);
 vec3 azure=vec3(.018,.39,.96);
 vec3 ice=vec3(.11,.71,1.0);
 vec3 paper=vec3(.91,1.04,1.12);
 vec3 col=mix(ink,azure,clamp(plank*.75+sub*.40,0.,1.));
 col=mix(col,ice,clamp(blueRidge*.82+sub*.28,0.,1.));
 col=mix(col,paper,clamp(bright*envelope*.85+splines*.56+heat+face*face*.12,0.,1.));
 col+=vec3(.015,.11,.23)*pow(1.-face,3.)*(.15+plank);
 gl_FragColor=vec4(col*(.59+.47*charge)*(.94+.06*tint),1.);
}`;
export const filamentVertex=`
attribute vec3 orbitParam; uniform float time;uniform float charge;varying vec2 vUV;varying float vGroup;
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
void main(){
 float u=orbitParam.x, side=orbitParam.y, g=orbitParam.z;
 float outer=step(3.5,g), t=time;
 float strand=mod(g,2.);
 float a=u*(4.75+outer*1.34)+g*2.39+t*mix(4.4,-2.45,outer)+.135*sin(g*6.1+t*10.);
 float rad=1.06+outer*.21+.23*u*u+.048*sin(a*2.5+t*13.+g)+.10*strand*outer;
 float pitch=(u-.5)*(.77+outer*.49)+.17*sin(a*1.47-g*.84)+.14*(strand-.5)+.06*sin(a*3.3+g);
 float lane=side*(.095-outer*.050)*pow(max(.02,sin(u*3.141593)),.63);
 vec3 p=vec3((rad+lane)*cos(a)*cos(pitch),(rad+lane)*sin(pitch),(rad+lane)*sin(a)*cos(pitch));
 p.xy=rot(.18+(g-1.5)*.245+outer*.23+.14*cos(g*.8+t*1.8))*p.xy;
 p.yz=rot(.21+g*.44+.27*sin(g+t*1.3))*p.yz;
 vUV=vec2(u,side);vGroup=g;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
}`;
export const filamentFragment=`
uniform float time;uniform float charge;uniform vec3 tint;
varying vec2 vUV;varying float vGroup;
void main(){
 float taper=smoothstep(0.,.13,vUV.x)*(1.-smoothstep(.71,1.,vUV.x));
 float width=1.-smoothstep(.03,1.,abs(vUV.y));
 float flow=.47+.53*smoothstep(-.65,.74,cos(vUV.x*18.-time*(9.+vGroup*.9)+vGroup));
 float core=pow(width,3.), a=taper*width*flow*(.38+.62*charge)*mix(1.,.64,step(3.5,vGroup));
 vec3 col=mix(vec3(.015,.41,1.12),vec3(.82,1.05,1.25),core);
 gl_FragColor=vec4(col*(.8+.20*tint),a);
}`;

// Focused twisting release on the actual contact axis. Five sheets are a single draw.
import * as T from 'three';
export class RasenganPressure {
 constructor(scene){
  const pos=[], data=[], index=[];
  for(let g=0;g<5;g++)for(let i=0;i<=36;i++){
   for(let j of [-1,1]){pos.push(0,0,0);data.push(i/36,j,g);}
   const a=(g*37+i)*2;if(i<36)index.push(a,a+1,a+2,a+1,a+3,a+2);
  }
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setAttribute('curveParam',new T.Float32BufferAttribute(data,3));geo.setIndex(index);
  const template=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,blending:T.AdditiveBlending,
   uniforms:{age:{value:0},power:{value:0}},
   vertexShader:`
    attribute vec3 curveParam;uniform float age;varying vec3 p;
    void main(){
     p=curveParam;float u=p.x,g=p.z;
     float r=(.046+.22*u+.36*age)*(1.+.035*sin(8.*u+g));
     float a=u*10.9+g*1.256637+age*15.;
     r+=p.y*(.055-.029*u)*sin(3.14159*u);
     gl_Position=projectionMatrix*modelViewMatrix*vec4(r*cos(a),r*sin(a),u*.68+age*.90-.20,1.);
    }`,
   fragmentShader:`
    uniform float age;uniform float power;varying vec3 p;
    void main(){
     float core=pow(clamp(1.-abs(p.y),0.,1.),2.5);
     float dist=smoothstep(0.,.09,p.x)*(1.-smoothstep(.69,1.,p.x));
     dist*=.63+.37*cos(p.x*21.-age*20.+p.z*.5);
     float a=dist*pow(1.-age,2.)*mix(.2,1.,core)*power;
     gl_FragColor=vec4(mix(vec3(.045,.50,1.),vec3(.77,1.,1.3),core),a);
    }`});
  this.axis=new T.Vector3(0,0,1);this.direction=new T.Vector3();this.i=0;
  this.pool=Array.from({length:6},(_,i)=>{
   const mat=template.clone(),mesh=new T.Mesh(geo,mat);mesh.visible=false;mesh.frustumCulled=false;mesh.renderOrder=12;scene.add(mesh);
   return {mesh,mat,start:0,duration:0};
  });
  template.dispose();
 }
 emit(pos,dir,time,{tier='High',power=1,duration=.305}={}){
  if(tier==='Distant')return;
  const s=this.pool[this.i++%this.pool.length];
  this.direction.copy(dir).normalize();
  s.mesh.position.copy(pos);s.mesh.quaternion.setFromUnitVectors(this.axis,this.direction);s.mesh.scale.setScalar(tier==='Ultra'?1:.82);
  s.start=time;s.duration=duration;s.mat.uniforms.age.value=0;s.mat.uniforms.power.value=power;s.mesh.visible=true;
 }
 update(now){for(const s of this.pool)if(s.mesh.visible){const age=(now-s.start)/s.duration;s.mesh.visible=age<1&&age>=0;s.mat.uniforms.age.value=Math.max(0,Math.min(1,age));}}
 reset(){for(const s of this.pool)s.mesh.visible=false;}
 dispose(){this.pool[0]?.mesh.geometry.dispose();for(const s of this.pool){s.mesh.removeFromParent();s.mat.dispose();}}
}
