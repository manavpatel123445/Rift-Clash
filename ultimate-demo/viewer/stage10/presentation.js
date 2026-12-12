import * as T from 'three';
const FLOOR=-.021;
export function backlot(scene){
 const g=new T.Group();g.name='Stage 10 original diagnostic backlot';scene.add(g);
 const floor=new T.Mesh(new T.PlaneGeometry(180,180).rotateX(-Math.PI/2),new T.ShaderMaterial({
  vertexShader:`varying vec2 p;void main(){p=(modelMatrix*vec4(position,1.)).xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec2 p;
  float line(vec2 xy){vec2 v=abs(fract(xy-.5)-.5);vec2 aa=fwidth(xy);vec2 q=1.-smoothstep(vec2(.001),aa*1.15+.008,v);return max(q.x,q.y);}
  void main(){vec2 tile=floor(p*.62+.0001);float n=fract(sin(dot(tile,vec2(127.1,311.7)))*43758.5453);
  float fade=1.-smoothstep(3.,17.,length(p));float l=line(p*.62);float radial=length(p-vec2(0.,.68));float ring=1.-smoothstep(.006,.024,abs(radial-2.08));
  vec3 c=mix(vec3(.011,.021,.037),vec3(.057,.089,.123),fade);
  c+=(n-.5)*.013*fade; c-=vec3(.029,.037,.046)*l*fade;
  c+=ring*vec3(.003,.093,.107); gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
  }`}));
 floor.position.y=FLOOR-.0015;g.add(floor);
 const baseMat=new T.MeshStandardMaterial({color:0x27334b,roughness:.92}),lineMat=new T.MeshBasicMaterial({color:0x30949e});
 const geo=new T.BoxGeometry(1,1,1);
 function cube(mat,x,y,z,a,b,c){const q=new T.Mesh(geo,mat);q.position.set(x,y,z);q.scale.set(a,b,c);g.add(q);return q;}
 for(let i=-3;i<=3;i++){cube(baseMat,i*1.44,.36,4.4,1.37,.73,.32);cube(lineMat,i*1.44,.61,4.2,1.19,.016,.04);}
 for(const x of [-3.25,3.25]){cube(baseMat,x,1.06,4.25,.34,2.12,.49);cube(lineMat,x,1.38,3.99,.09,1.08,.035);}
 cube(baseMat,0,2.19,4.27,6.82,.22,.42);cube(lineMat,0,2.16,4.02,5.94,.019,.025);
 const water=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{time:{value:0},ripple:{value:0},origin:{value:new T.Vector2(.5,.5)},pulse:{value:0},light:{value:new T.Color(0x68bdfa)}},
  vertexShader:`varying vec2 p;void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec2 p;uniform float time,ripple,pulse;uniform vec2 origin;uniform vec3 light;
  void main(){vec2 q=p-.5;float d=length(q);if(d>.50)discard;
   float edge=1.-smoothstep(.45,.50,d);float f=length((p-origin)*vec2(1.34,1.));float r=sin(15.*q.x+q.y*8.+time);
   float a=cos(72.*f-(time-pulse)*10.);float window=(1.-smoothstep(.045,.24,abs(f-(time-pulse)*.44)))*ripple;
   float shimmer=smoothstep(.65,.99,r*.50+a*.50)*window;
   vec3 c=vec3(.042,.155,.175)+vec3(.036,.15,.20)*max(0.,a)*window+vec3(.005,.023,.031)*r+light*shimmer*.29;
   gl_FragColor=vec4(c,.88*edge);
   #include <colorspace_fragment>
  }`});
 const pool=new T.Mesh(new T.PlaneGeometry(2.35,1.55).rotateX(-Math.PI/2),water);pool.position.set(3.37,FLOOR+.002,3.32);g.add(pool);
 const leaves=[];
 const grassGeo=new T.BufferGeometry();const xyz=[];
 for(let j=0;j<23;j++){const x=(Math.sin(j*8.157)*.5+.5)*1.45-.73,z=(Math.cos(j*3.379)*.5+.5)*.74-.37,h=.11+(Math.sin(j*5.8)*.5+.5)*.23;
  xyz.push(x-.025,0,z,x+.024,0,z+.03,x+Math.sin(j*1.6)*.10,h,z+.16);}
 grassGeo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));grassGeo.computeVertexNormals();
 const grass=new T.MeshBasicMaterial({color:0x526e61,side:T.DoubleSide});
 for(const x of [-3.65,2.85]){const leaf=new T.Mesh(grassGeo,grass);leaf.position.set(x,FLOOR+.003,2.65);g.add(leaf);leaves.push(leaf);}
 const foliage=new T.InstancedMesh(new T.PlaneGeometry(1,.42),new T.MeshBasicMaterial({color:0xa16b91,side:T.DoubleSide}),14);
 foliage.frustumCulled=false;foliage.count=0;g.add(foliage);
 const helper=new T.Object3D(), drift=new T.Vector3(0,0,1), leafOrigin=new T.Vector3(), footprint=new T.Vector3();
 const puffs=Array.from({length:14},(_,j)=>({angle:j*2.39996, delay:(j%4)*.044, v:.73+(j*.13)%1.0}));
 let wave=0,wind=0,time=0,leafBegin=-99;
 g.userData.step=dt=>{time+=dt;wave*=Math.exp(-dt*2.7);wind*=Math.exp(-dt*4.3);water.uniforms.time.value=time;water.uniforms.ripple.value=wave;
  for(const leaf of leaves){leaf.rotation.x=-wind*.24*drift.z*Math.sin(time*19);leaf.rotation.z=wind*.29*drift.x*Math.sin(time*17);}
  let j=0;
  for(const s of puffs){
   const a=time-leafBegin-s.delay;if(a<0||a>1.29)continue;
   helper.position.copy(leafOrigin).addScaledVector(drift,a*s.v);
   helper.position.x+=Math.cos(s.angle)*(.14+a*.26);
   helper.position.z+=Math.sin(s.angle)*(.12+a*.30);
   helper.position.y+=Math.max(0,a*(s.v+1.1)-1.55*a*a);
   helper.rotation.set(a*5.5+s.angle,s.angle,a*4.3);helper.scale.setScalar(.075*(1.-Math.max(0,a-.83)*1.68));helper.updateMatrix();
   foliage.setMatrixAt(j++,helper.matrix);
  }
  foliage.count=j;if(j)foliage.instanceMatrix.needsUpdate=true;
 };
 g.userData.impact=(p,r,element,direction,strength=1)=>{
  if(direction&&direction.lengthSq()>0)drift.set(direction.x,0,direction.z).normalize();
  else drift.set(.5,0,1).normalize();
  if(Math.hypot(p.x-pool.position.x,p.z-pool.position.z)<r+1.08||element==='water'){
   wave=Math.min(1.28,.66+strength*.31);water.uniforms.pulse.value=time;
   water.uniforms.origin.value.set(T.MathUtils.clamp(.5+(p.x-pool.position.x)/2.35,.08,.92),
    T.MathUtils.clamp(.5-(p.z-pool.position.z)/1.55,.08,.92));
  }
  const leaf=leaves.find(s=>Math.hypot(p.x-s.position.x,p.z-s.position.z)<r+1.02);
  if(leaf||element==='wind'){wind=Math.min(1.35,.65+strength*.33);leafBegin=time;leafOrigin.copy(leaf?.position??p);leafOrigin.y=Math.max(leafOrigin.y,.095);}
 };
 g.userData.reset=()=>{wave=wind=0;leafBegin=-99;foliage.count=0;g.userData.step(0);};
 const banner=new T.CanvasTexture(label());banner.colorSpace=T.SRGBColorSpace;
 const b=new T.Mesh(new T.PlaneGeometry(2.6,.455),new T.MeshBasicMaterial({map:banner,transparent:true,depthWrite:false,side:T.DoubleSide}));b.position.set(0,1.86,4.03);b.rotation.y=Math.PI;g.add(b);
 return g;
}
function label(){const c=document.createElement('canvas');c.width=768;c.height=136;const x=c.getContext('2d');x.textAlign='center';x.fillStyle='#789eaa';x.font='26px monospace';x.fillText('R I F T   C L A S H   /   1 0',384,54);x.fillStyle='#9eeaed';x.font='bold 38px system-ui';x.fillText('K I N E T I C   L A B',384,102);return c;}
