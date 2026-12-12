import * as T from 'three';

const TAU=Math.PI*2,Z=new T.Vector3(0,0,1);
const V=(x,y,z)=>new T.Vector3(x,y,z);
const polyline=(fn,n=28)=>Array.from({length:n+1},(_,i)=>fn(i/n));
const orbit=(axis,r=1)=>polyline(t=>axis===0?V(Math.cos(t*TAU)*r,Math.sin(t*TAU)*r,0):V(Math.cos(t*TAU)*r,0,Math.sin(t*TAU)*r));
const tube=(points,r=.024)=>new T.TubeGeometry(new T.CatmullRomCurve3(points),points.length*2,r,4,false);
const models={
 chakra:()=>[0,1,2].map((k)=>tube(polyline(t=>{const a=t*TAU*1.28+k*TAU/3,r=.33+.59*Math.sin(Math.PI*t);return V(r*Math.cos(a),r*Math.sin(a),t*1.6-.8);}),.028)),
 fire:()=>[0,1,2].map(k=>tube(polyline(t=>{const a=k*TAU/3+t*.9,r=.68*(1-t);return V(r*Math.cos(a),r*Math.sin(a),1-2*t);}),.095)),
 lightning:()=>[0,1,2].map(k=>tube(Array.from({length:8},(_,i)=>V(Math.sin(i*17+k*13)*.57,Math.sin(i*9+k*12)*.52,1-i*.32)),.044)),
 wind:()=>[0,1,2].map(k=>tube(polyline(t=>{const a=t*4.2+k*TAU/3,r=.60+.24*Math.sin(Math.PI*t);return V(r*Math.cos(a),r*Math.sin(a),1-t*1.21);}),.048)),
 water:()=>[.48,.73,.95].map(r=>tube(orbit(0,r).map((v,i)=>V(v.x,v.y,Math.sin(i*3/28*TAU)*.12+r*.55-.30)),.075)),
 ice:()=>[0,1,2].map((k)=>{const g=new T.OctahedronGeometry(.53,0);g.scale(.56,.62,1.96);g.rotateZ(k*.67);g.translate(Math.cos(k*TAU/3)*.41,Math.sin(k*TAU/3)*.41,0);return g;}),
 earth:()=>[0,1,2].map((k)=>{const g=new T.DodecahedronGeometry(.47,0);g.scale(.88,.75,1.34).rotateX(k*.29);g.translate(Math.cos(k*TAU/3)*.55,Math.sin(k*TAU/3)*.47,k===0?.31:-.12);return g;}),
 dark:()=>[0,1,2].map((k)=>{const p=(t)=>{const a=t*4.23+k*TAU/3,r=.42+.54*Math.sin(Math.PI*t);return V(Math.cos(a)*r,Math.sin(a)*r,(t-.4)*1.3);};return tube(polyline(p),k===0?.087:.051);}),
 'light-energy':()=>[new T.ConeGeometry(.25,2.6,5).rotateX(-Math.PI/2),tube(orbit(0,.65),.055),new T.OctahedronGeometry(.50,0)],
 slash:()=>[0,1,2].map(k=>{const g=new T.RingGeometry(.74+k*.07,1.02+k*.07,30,1,-.8,2.63-k*.29);return g.rotateY(Math.PI/2).rotateZ(k*.43-.40);})
};
const palettes={
 chakra:[0x11aaff,0x7ce8ff,0xe4fbff],fire:[0xff3915,0xffab35,0xfff2a0],lightning:[0xcb91ff,0xffeeff,0x7a79ff],wind:[0x7efcc6,0xe8fff6,0x27bda5],water:[0x309fff,0xbdfaff,0x53cefe],ice:[0x69cfff,0xe6fcff,0x93deff],earth:[0xb17b52,0xdfae78,0x906447],dark:[0x7227d9,0xbf49ff,0xe5b9ff],'light-energy':[0xfff8d3,0xffd45d,0xffffff],slash:[0x91f9f8,0xffffff,0x29cdd8]
};
const shaping={
 chakra:[7.8,3.3,.19,.62],fire:[2.1,1.2,.23,.72],lightning:[.8,15,.18,.51],wind:[12,-8,.29,.73],water:[4.2,8,.30,.72],ice:[2,1.8,.24,.65],earth:[1.17,-2.1,.32,.78],dark:[5,-7.2,.37,.95],'light-energy':[3,8,.23,.76],slash:[1.2,9,.31,.64],
};
// Per-profile transforms are art directed at the five visible phases. Translation
// is mesh-local only: the authoritative swept head of the cast stays unchanged.
const motion={
 chakra:[.16,1.07,.13,1.37,1.27],fire:[.32,.90,.29,1.50,.71],
 lightning:[.04,1.25,.12,.94,.81],wind:[.15,.98,.23,1.72,.74],
 water:[.21,.79,.30,1.46,1.04],ice:[.03,.73,.18,.94,.91],
 earth:[.05,.80,.16,1.37,.84],dark:[.28,1.05,.34,1.72,.64],
 'light-energy':[.08,1.47,.17,1.49,.87],slash:[.16,.54,.12,1.14,.75]
};
const CACHE=new Map();
const meshData=id=>{if(!CACHE.has(id))CACHE.set(id,models[id]());return CACHE.get(id);};
function stageMaterial(id,hex,i){
 const stone=id==='earth'||id==='ice',color=new T.Color(hex);
 return new T.ShaderMaterial({
  uniforms:{base:{value:color},alpha:{value:0},clock:{value:0},hard:{value:stone?1:0}},
  vertexShader:`varying vec3 wp;varying vec3 vn;void main(){wp=position;vn=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`uniform vec3 base;uniform float alpha,clock;uniform int hard;varying vec3 wp;varying vec3 vn;void main(){
   float fl=sin(14.*wp.z+9.*wp.x+5.*wp.y-clock*10.)*.5+.5;
   float nd=dot(normalize(vn),normalize(vec3(.5,.9,.55)));
   float k=hard==1?(.34+.49*step(.04,nd)+.32*step(.71,nd)):(.68+.32*fl);
   vec3 col=base*k;
   if(hard==0)col=mix(col,vec3(.91,.97,1.),smoothstep(.78,.99,fl)*.34);
   gl_FragColor=vec4(col,alpha*(hard==1?1.:(.62+.38*fl)));
   #include <colorspace_fragment>
  }`,
  side:id==='slash'?T.DoubleSide:T.FrontSide,transparent:true,depthWrite:false,blending:stone?T.NormalBlending:T.AdditiveBlending,toneMapped:false
 });
}

// Reusable per-cast geometry; all ten elemental profiles use separate authored silhouettes, not recolored spheres.
export class ElementShape {
 constructor(scene,id){
  this.id=id;this.group=new T.Group();this.group.name='Element shape / '+id;this.group.visible=false;scene.add(this.group);
  this.parts=meshData(id).map((g,i)=>new T.Mesh(g,stageMaterial(id,palettes[id][i],i)));
  if(id==='dark'){
   const darkCore=new T.ShaderMaterial({toneMapped:false,transparent:true,depthWrite:false,
    uniforms:{clock:{value:0},power:{value:0}},
    vertexShader:`varying vec3 n,q,v;void main(){
      vec4 p=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;q=position;v=-p.xyz;gl_Position=projectionMatrix*p;
    }`,
    fragmentShader:`uniform float clock,power;varying vec3 n,q,v;void main(){
      vec3 p=normalize(q);float facing=clamp(dot(normalize(n),normalize(v)),0.,1.);
      float a=atan(p.z,p.x);float line=.5+.5*cos(a*3.+p.y*16.+sin(a*4.+p.y*8.-clock*10.)*.67+clock*9.);
      float curl=smoothstep(.77,.99,line)*(.55+.45*sin(p.y*10.+clock*4.));
      vec3 deep=vec3(.055,.009,.14);vec3 violet=vec3(.30,.045,.56);vec3 hot=vec3(.78,.43,1.);
      vec3 col=mix(deep,violet,(1.-facing)*(1.-facing)+.17*line+curl*.11);
      col=mix(col,hot,curl*.64*smoothstep(.28,.91,facing)+pow(1.-facing,6.)*.35);
      gl_FragColor=vec4(col,.96*power);
    }`});
   const core=new T.Mesh(new T.SphereGeometry(.57,20,16),darkCore);
   this.core=core;this.group.add(core);
  }
  this.group.add(...this.parts);this.q=new T.Quaternion();this.local=new T.Quaternion();
 }
 step(phase,p,heading,clock,a,tier){
  const i=this.id,[rate,spin,base,impact]=shaping[i],[chargeLift, flightStretch, burstRise, expansion, retention]=motion[i];
  const castPhase=phase==='release'||phase==='travel';
  const impactPhase=phase==='impact'||phase==='dissipate';
  this.group.visible=a>.005;
  if(!this.group.visible)return;
  this.group.position.copy(p);
  if(impactPhase)this.group.position.y+=burstRise*Math.min(1,clock*3)*a;
  this.q.setFromUnitVectors(Z,heading);
  this.local.setFromAxisAngle(Z,clock*spin);this.group.quaternion.copy(this.q).multiply(this.local);
  const onset=phase==='prepare'?.34:phase==='charge'?.20+a*.80:phase==='release'?1.12+Math.max(0,.075-clock)*4:phase==='travel'?1+.24*a:1+impact*(1-a)*2.8*expansion;
  let s=base*onset;
  if(i==='lightning'&&phase!=='impact')s*=.88+.12*Math.sin(clock*80);
  this.group.scale.setScalar(s);
  if(castPhase)this.group.scale.z*=flightStretch;
  if(impactPhase){this.group.scale.z*=i==='earth'?1.01:.57;this.group.scale.y*=i==='fire'?1.24:i==='wind'?.70:1;}
  if(phase==='prepare'||phase==='charge'){this.group.scale.y*=1+chargeLift;this.group.scale.z*=1-chargeLift*.4;}
  this.parts.forEach((part,k)=>{
   part.visible=k<(tier==='Ultra'?3:tier==='Distant'?1:2);
   part.material.uniforms.alpha.value=Math.pow(a,impactPhase?retention:1)*(k===0?.95:.76);
   part.material.uniforms.clock.value=clock*rate+k*.5;
   part.rotation.z=(i==='fire'||i==='wind'||i==='dark')?sign(k)*clock*(k+.2):0;
   part.rotation.y=impactPhase?sign(k)*clock*(i==='ice'||i==='earth'?2.9:1.9):0;
   part.position.z=phase==='release'?(.045-k*.047)*flightStretch:0;
   part.scale.set(1,1,phase==='charge'&&i==='lightning'?.74:1);
  });
  if(this.core){this.core.visible=!impactPhase&&a>.15;this.core.material.uniforms.power.value=a*.91;this.core.material.uniforms.clock.value=clock;}
 }
 dispose(){this.group.removeFromParent();for(const p of this.parts)p.material.dispose();if(this.core){this.core.material.dispose();this.core.geometry.dispose();}}
}
const sign=i=>i%2?-1:1;
