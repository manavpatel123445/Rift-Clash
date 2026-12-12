import * as T from 'three';
import {createShrineArchitecture} from './shrine-architecture.js';

const Y=-.021;
const rnd0=(i)=>{const n=Math.sin(i*12.9898+32.914)*43758.5453;return n-Math.floor(n);};
const color=x=>new T.Color(x);
const matrixHelper=new T.Object3D();
const sizeHelper=new T.Vector3();
const rotationHelper=new T.Quaternion();
const cylinderAxis=new T.Vector3(0,1,0);

function box(x,y,z,w,h,d,tilt=0,yaw=0){return {xyz:[x,y,z],size:[w,h,d],rotation:[0,yaw,tilt]};}
function batch(root,geo,material,items,name){
 if(!items.length)return;
 const mesh=new T.InstancedMesh(geo,material,items.length);
 items.forEach((a,i)=>{
  matrixHelper.position.fromArray(a.xyz);matrixHelper.scale.fromArray(a.size);
  if(a.q)matrixHelper.quaternion.copy(a.q);else matrixHelper.rotation.fromArray(a.rotation??[0,0,0]);
  matrixHelper.updateMatrix();mesh.setMatrixAt(i,matrixHelper.matrix);if(a.color)mesh.setColorAt(i,color(a.color));
 });
 mesh.name=name;root.add(mesh);mesh.computeBoundingSphere();return mesh;
}
function lineBox(a,b,w,depth=w){const u=new T.Vector3(...a),v=new T.Vector3(...b);sizeHelper.subVectors(v,u);
 return {xyz:u.clone().lerp(v,.5).toArray(),size:[w,sizeHelper.length(),depth],q:rotationHelper.setFromUnitVectors(cylinderAxis,sizeHelper.normalize()).clone()};}

// Palette, composition, geometry and GLSL are original and require no remote files.
export function createAnimeArena(scene,bounds){
 const g=new T.Group();g.name='Stage 10D • Amberwind Shrine';scene.add(g);g.visible=false;
 const groundUniforms={stage11:{value:0},energyPosition:{value:new T.Vector2()},energyColor:{value:new T.Color(0x42adff)},energyStrength:{value:0},feet:{value:Array.from({length:4},()=>new T.Vector3(0,0,0))}};
 const floorMat=new T.ShaderMaterial({uniforms:groundUniforms,vertexShader:`
 varying vec2 p;
 void main(){p=(modelMatrix*vec4(position,1.)).xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
 `,fragmentShader:`
 varying vec2 p;
 uniform float stage11,energyStrength;
 uniform vec2 energyPosition;
 uniform vec3 energyColor;
 uniform vec3 feet[4];
 float hash(vec2 v){return fract(sin(dot(v,vec2(127.1,311.7)))*43758.5453);}
 float n(vec2 p){vec2 g=floor(p), f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(g),hash(g+vec2(1,0)),f.x),mix(hash(g+vec2(0,1)),hash(g+vec2(1,1)),f.x),f.y);}
 float band(float d,float w){return 1.-smoothstep(w,w+max(.0008,fwidth(d)),abs(d));}
 void main(){
  vec2 world=p, tile=p*vec2(1.06,1.47);tile.x+=.5*mod(floor(tile.y),2.);
  vec2 id=floor(tile), f=fract(tile);
  float rim=min(min(f.x,1.-f.x),min(f.y,1.-f.y));
  float grout=1.-smoothstep(.010,.022+fwidth(rim),rim+(n(world*26.)-.5)*.013);
  float bevel=smoothstep(.013,.022,rim)*(1.-smoothstep(.034,.055,rim));
  float broadNoise=n(world*2.7), speck=n(world*48.);
  float brokenEdge=n(world*18. + id*2.5);
  float moss=smoothstep(.53,.75,n(world*1.76)+.075*brokenEdge)*smoothstep(1.31,5.75,length(world));
  float grass=moss*(.2+.48*grout+.13*speck);
  vec3 light=vec3(.438,.337,.262), shade=vec3(.158,.207,.273);
  float dapple=smoothstep(.31,.58,n((world+vec2(world.y*.99,0.))*vec2(.75,1.5)));
  float warm=.39+.36*dapple+.18*smoothstep(-4.,3.,world.x);
  vec3 base=mix(shade,light,warm);
  base*=.86+hash(id)*.20+broadNoise*.095+(speck-.5)*.085;
  base+=vec3(.06,.038,.031)*(sin((f.x-f.y*.37)*34.+brokenEdge*3.+hash(id)*9.)*.5+.5)*smoothstep(.48,.91,broadNoise)*.35;
  base=mix(base,vec3(.115,.178,.094),grass);
  float lamplight=0.;
  lamplight+=exp(-2.*dot(world-vec2(-4.3,5.9),world-vec2(-4.3,5.9)));
  lamplight+=exp(-2.*dot(world-vec2(4.3,5.9),world-vec2(4.3,5.9)));
  lamplight+=exp(-1.8*dot(world-vec2(-5.7,-3.2),world-vec2(-5.7,-3.2)));
  lamplight+=exp(-1.8*dot(world-vec2(5.7,-3.2),world-vec2(5.7,-3.2)));
  base+=vec3(.18,.085,.027)*clamp(lamplight,0.,1.);
  float crack=band(abs(f.x-.5-.18*n(vec2(id.y,f.y*6.)))-.006,.004)*smoothstep(.69,.9,hash(id+19.))*smoothstep(.47,.65,f.y);
  base=mix(base,shade*.65,crack*.63);
  base+=bevel*vec3(.041,.028,.014)*(f.x+f.y>.6?.78:-.38);
  base=mix(base,vec3(.064,.078,.080),grout*.79);
  vec2 q=(world-vec2(0.,.42));float r=length(q);
  float motif=band(r-2.48,.012)+band(r-2.59,.023)+band(r-.48,.025);
  motif+=band(r-2.72,.060)*step(.929,cos(16.*atan(q.y,q.x)));
  motif+=band(abs(q.x)+abs(q.y)-.38,.016);
  float angle=atan(q.y,q.x);
  motif+=band(r-2.76,.013)*step(.91,cos(32.*angle));
  motif+=band(r-2.690+.049*cos(12.*angle),.010);
  float a1=abs(q.x*.9239+q.y*.3827)+abs(-q.x*.3827+q.y*.9239);
  motif+=band(a1-.36,.009)+band(r-.64,.007)*step(.78,cos(16.*angle));
  base=mix(base,vec3(.66,.494,.279)*(.77+broadNoise*.17),clamp(motif*.58,0.,1.));
  float dirt=smoothstep(5.1,7.0,max(abs(world.x),abs(world.y-.4)));
  base=mix(base,mix(vec3(.087,.103,.115),vec3(.143,.191,.143),n(world*.86))+vec3(lamplight*.022,lamplight*.010,0.),dirt);
  if(stage11>.5){
   // Broad slabs read at normal fight distance. High-frequency grain is
   // derivative-damped so the floor will not shimmer when orbiting quickly.
   float grainAA=1.-smoothstep(.04,.15,length(fwidth(world)));
   float vein=n(vec2(world.x*.68+world.y*1.89,world.y*7.4+world.x*.52));
   float streak=smoothstep(.37,.74,vein);
   float aggregate=(n(world*35.+id*3.)-.51)*grainAA;
   float bevelWarm=bevel*max(0.,f.x-f.y)*.53;
   float weather=smoothstep(.49,.80,n(world*6.1)+grout*.11);
   base+=vec3(.07,.050,.041)*(streak-.48)+vec3(.041,.038,.034)*aggregate;
   base+=vec3(.13,.082,.039)*bevelWarm;
   base=mix(base,mix(vec3(.122,.155,.171),vec3(.134,.156,.090),moss),weather*.12);
   vec2 lit=world-energyPosition; float halo=exp(-dot(lit,lit)*4.8);
   base+=energyColor*(halo*.17*energyStrength);
   float contact=0.;
   for(int i=0;i<4;i++){
    vec2 d=(world-feet[i].xy)*vec2(1.25,.79);
    contact+=exp(-dot(d,d)*34.)*feet[i].z*.31;
   }
   base*=1.-min(.56,contact);
  }
  float fog=1.-exp(-max(0.,distance(cameraPosition.xz,world)-7.)*.075);
  base=mix(base,vec3(.31,.27,.32),fog*.68);
  gl_FragColor=vec4(base,1.);
  #include <colorspace_fragment>
 }
 `});
 const floor=new T.Mesh(new T.PlaneGeometry(84,84).rotateX(-Math.PI/2),floorMat);floor.position.y=Y-.0014;g.add(floor);
 const flat=(col)=>new T.MeshPhongMaterial({color:col,shininess:0,specular:0x000000,flatShading:true});
 const masonry=flat(0xffffff), wood=flat(0xffffff), earth=flat(0xffffff), leaf=flat(0xffffff);
 leaf.emissive.set('#7a3956');leaf.emissiveIntensity=.30;
 const lightMat=new T.MeshBasicMaterial({color:0xffce7e}), glowMat=new T.ShaderMaterial({
  transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,
  vertexShader:`varying vec2 p;void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec2 p;void main(){float d=length(p);gl_FragColor=vec4(1.,.45,.08,.13*exp(-6.*d*d)*(1.-smoothstep(.68,1.,d)));}`,
 });
 const boxGeo=new T.BoxGeometry(1,1,1), trunkGeo=new T.CylinderGeometry(.36,.52,1,6,1), rockGeo=new T.IcosahedronGeometry(1,0), canopyGeo=new T.IcosahedronGeometry(1,1);
 const groups=[];
 const architecture=createShrineArchitecture(g,bounds);
 const minX=bounds.minX,maxX=bounds.maxX,minZ=bounds.minZ,maxZ=bounds.maxZ;
 // Keep the four physical edges visibly marked at the original collision coordinates.
 for(const [horizontal,end,from,to] of [[true,minZ,minX,maxX],[true,maxZ,minX,maxX],[false,minX,minZ,maxZ],[false,maxX,minZ,maxZ]]){
  const side=new T.Group();g.add(side);groups.push({horizontal,end,side});
  const shapes=[], length=to-from,count=Math.ceil(length/.69), step=length/count;
  const put=(a,y,l,h,d,col)=>{
   const out=end+(end===(horizontal?minZ:minX)?-.5:.5)*d;
   const i=horizontal?box(a,y,out,l,h,d):box(out,y,a,d,h,l);
   i.color=col;shapes.push(i);
  };
  for(let j=0;j<count;j++){
   const a=from+(j+.5)*step;
   put(a,.17,step-.017,.34,.37,['#635961','#575a66','#65606a','#73676a'][j%4]);
   put(a,.376,step-.014,.12,.46,j%2?'#858080':'#79747c');
   if(j%4===1){put(a,.61,.38,.46,.44,'#6a646b');put(a,.847,.45,.075,.51,'#978581');}
  }
  batch(side,boxGeo,masonry,shapes,'Calibrated arena boundary');
 }
 const pillars=[],red=[],roofs=[],sigils=[],lanterns=[],branches=[],canopy=[],blooms=[],land=[];
 const mark=(array,col,shape)=>{shape.color=col;array.push(shape);};
 const stone=(x,y,z,w,h,d,c='#746b69')=>mark(pillars,c,box(x,y,z,w,h,d));
 const drawGate=(gateZ,rotation=0)=>{
 const targets=[pillars,red,roofs,sigils], starts=targets.map(q=>q.length);
 for(const side of [-1,1]){
  const x=side*2.15;
  stone(x,.18,gateZ,.86,.39,.84,'#8a8076');
  stone(x,.45,gateZ,.63,.23,.67,'#9f8c79');
  mark(red,'#943d34',box(x,1.77,gateZ,.44,2.69,.48,-.023*side));
  mark(red,'#bd6448',box(x+side*.13,1.79,gateZ-.242,.05,2.65,.027,-.023*side));
  mark(roofs,'#333e50',box(x,.63,gateZ,.61,.15,.58));
 }
 mark(red,'#ad5343',box(0,2.56,gateZ,5.31,.22,.40));
 mark(red,'#c9664a',box(0,3.03,gateZ,5.92,.31,.57));
 mark(red,'#8b3d35',box(0,2.99,gateZ,5.90,.12,.62));
 mark(roofs,'#3b4357',box(0,3.24,gateZ,6.16,.16,.70));
 for(const sx of [-1,1]){
  mark(roofs,'#43526a',box(sx*3.24,3.31,gateZ,.48,.16,.69,sx*.23));
  mark(roofs,'#526072',box(sx*3.49,3.39,gateZ,.21,.14,.62,sx*.31));
 }
 mark(red,'#654637',box(0,2.80,gateZ-.23,.48,.47,.085));
 mark(sigils,'#d8b277',box(0,2.80,gateZ-.288,.26,.25,.019,Math.PI/4));
 mark(sigils,'#63413b',box(0,2.80,gateZ-.302,.13,.13,.020,Math.PI/4));
 let last=null;
 for(let i=0;i<=12;i++){
  const x=(i-6)*.33, y=2.47+.15*(x/1.98)**2;const p=[x,y,gateZ-.24];
  if(last)mark(sigils,'#b49064',lineBox(last,p,.046));last=p;
  if(i%3===1){const f=box(x-.04,y-.12,gateZ-.254,.095,.204,.012,-.25);mark(sigils,'#dac9a0',f);}
 }
 for(let j=0;j<6;j++)stone(0,.025*(6-j),gateZ-.42-j*.245,2.31,.061,.265,j%2?'#696975':'#807b83');
 if(rotation){
  const q=new T.Quaternion().setFromAxisAngle(cylinderAxis,rotation), v=new T.Vector3();
  for(let i=0;i<targets.length;i++)for(const o of targets[i].slice(starts[i])){
   o.xyz=v.fromArray(o.xyz).applyQuaternion(q).toArray();
   o.q=(o.q??new T.Quaternion().setFromEuler(new T.Euler(...o.rotation))).premultiply(q);
  }
 }
 };
 drawGate(6.65);drawGate(7.58,Math.PI*.5);
 for(const [x,z] of [[-4.3,5.9],[4.3,5.9],[-6.2,1.4],[6.2,1.4],[-5.7,-3.2],[5.7,-3.2]]){
  stone(x,.13,z,.53,.24,.54);stone(x,.46,z,.28,.51,.29);stone(x,.71,z,.54,.16,.53,'#9a8070');
  lanterns.push(box(x,.94,z,.32,.27,.31));
  for(let k=0;k<4;k++)stone(x+(k%2?.166:-.166),.96,z+(k>1?.163:-.163),.055,.34,.055,'#585363');
  stone(x,1.14,z,.52,.10,.49,'#5b5260');
  const peak=box(x,1.26,z,.27,.205,.27);mark(roofs,'#6a6471',peak);
 }
 for(const [tx,tz,ht,k] of [[-4.8,7.5,2.6,0],[4.9,7.9,2.8,1],[-7.3,5.58,2.72,2],[7.1,4.1,2.48,3],[-7.89,-3.08,2.92,4],[7.5,-1.8,2.52,5],[-6.7,-5.7,2.5,6],[6.3,-6.0,2.56,7]]){
  const lean=(k%2?-.46:.48),top=[tx+lean,ht,tz+.14];
  const bark=['#4c343f','#5a3b45','#654047','#77494a'];
  const barkLine=(a,b,w,c)=>mark(branches,bark[c%4],lineBox(a,b,w));
  const bole=[[tx,Y,tz],[tx-lean*.08,ht*.23,tz-.052],[tx+lean*.30,ht*.53,tz+.06],[tx+lean*.58,ht*.77,tz-.06],top];
  for(let j=1;j<bole.length;j++)barkLine(bole[j-1],bole[j],.53/(1+(j-1)*.5),j+k);
  for(let j=0;j<5;j++){
   const a=j*2.399+k*.781, l=.84+rnd0(j+17*k)*.56;
   const start=[tx+lean*.47,ht*(.41+j*.058),tz];
   const elbow=[tx+lean*.75+Math.cos(a)*l*.61,ht*(.72+j*.045),tz+Math.sin(a)*l*.51];
   const end=[top[0]+Math.cos(a)*l,ht+.22+rnd0(j+13*k)*.57,tz+Math.sin(a)*l];
   barkLine(start,elbow,.21-j*.011,j+k);barkLine(elbow,end,.14-j*.0055,j+1+k);
   for(const side of [-1,1]){
    const a2=a+side*(.42+rnd0(k+j*21)*.38);
    const split=[elbow[0]*.54+end[0]*.46,elbow[1]*.54+end[1]*.46,elbow[2]*.54+end[2]*.46];
    barkLine(split,[end[0]+Math.cos(a2)*.43,end[1]-.15*side,end[2]+Math.sin(a2)*.43],.061,j+2*k);
   }
   // Larger cool under-canopy plates, with smaller translucent-looking porcelain-pink sunlit sprays.
   for(let m=0;m<6;m++){
    const i=k*47+j*7+m;
    const cx=end[0]+.47*(rnd0(i*4+8)-.5)+Math.cos(a)*(.26+m*.052),cz=end[2]+.71*(rnd0(i*3+66)-.5),cy=end[1]+.47*rnd0(i*7+2);
    const shape=box(cx,cy,cz,.43+rnd0(i+30)*.49,.19+rnd0(i+51)*.19,.49+rnd0(i+10)*.31,.03*Math.sin(i),a);
    mark(canopy,['#9a5370','#b86581','#c57089','#d0808d','#a85c7a'][Math.floor(rnd0(i+97)*5)],shape);
    if(m%2===0)for(let f=0;f<7;f++){
     const z=f+11*i, t=f*2.4+a;
     mark(blooms,['#ed9f9f','#de8c99','#f2b4a5','#da8192'][Math.floor(rnd0(z+14)*4)],
       box(cx+Math.cos(t)*(.33+rnd0(z)*.27),cy+.12+rnd0(z+31)*.17,cz+Math.sin(t)*(.32+rnd0(z+21)*.25),
       .16+rnd0(z+9)*.16,.11+rnd0(z+17)*.085,.13+rnd0(z+25)*.12,.05,a));
    }
   }
  }
  for(let j=0;j<5;j++){
   const a=j*2.39+k*.85,side=.39+rnd0(j+k*8)*.31;
   barkLine([tx,.19,tz],[tx+Math.cos(a)*side,Y+.032,tz+Math.sin(a)*side],.15,j+k);
  }
 }
 for(let j=0;j<94;j++){
  const a=j*2.399963,r=6.15+rnd0(j+121)*4.45, x=Math.cos(a)*r,z=Math.sin(a)*r;
  if((x>minX-.3&&x<maxX+.3)&&(z>minZ-.3&&z<maxZ+.3))continue;
  if(Math.abs(x)<2.6&&z>maxZ)continue;
  const v=.16+rnd0(j+98)*.55;
  mark(land,['#676477','#5d5569','#757382','#7d707d'][j%4],box(x,.04+rnd0(j+10)*.13,z,v*1.55,v*.77,v,.29*rnd0(j),a));
  if(j%5===0&&r>7.15&&!(x<minX&&z>-1.95&&z<5.1)){
    mark(land,['#5f576f','#5d6376','#645a74'][j%3],box(x,.45+rnd0(j+89)*.79,z,1.10+v, .84+v, .88+v,-.24+rnd0(j+15)*.46,a));
    mark(land,'#857284',box(x+.47,.40+rnd0(j+35)*.25,z-.15,.74+v,.62+v,.64+v,.3,a));
  }
 }
 batch(g,boxGeo,masonry,pillars,'Shrine masonry');batch(g,boxGeo,wood,red,'Lacquer beams');batch(g,boxGeo,masonry,roofs,'Tile caps');
 batch(g,boxGeo,masonry,sigils,'Rope and original shrine sigil');batch(g,boxGeo,lightMat,lanterns,'Amber lantern cores');
 batch(g,trunkGeo,wood,branches,'Cherrywood branches');batch(g,canopyGeo,leaf,canopy,'Layered cherry canopy');const bloomBatch=batch(g,rockGeo,leaf,blooms,'Cherry blossom clusters');batch(g,rockGeo,earth,land,'Eroded exterior boulders and cliffs');
 const blades=[], heights=[], shades=[];
 for(let j=0;j<440;j++){
  const a=j*2.399963,r=5.32+rnd0(j+51)*3.82,x=Math.cos(a)*r,z=Math.sin(a)*r;
  if((x>minX-.23&&x<maxX+.23)&&(z>minZ-.23&&z<maxZ+.23))continue;
  if(Math.abs(x)<1.35&&z>maxZ&&z<8.3)continue;
  for(let k=0;k<4;k++){
   const h=.10+rnd0(j*6+k)*.19,b=.082+rnd0(j+k)*.042,s=(rnd0(j+5*k)-.5)*.38,z1=z+k*.037;
   blades.push(x-b*.5,Y,z1,x+b*.5,Y,z1+.023,x+s,Y+h,z1+.07);
   heights.push(0,0,1);const palette=rnd0(j*9+k);shades.push(palette,palette,palette);
  }
 }
 const bladeGeo=new T.BufferGeometry();bladeGeo.setAttribute('position',new T.Float32BufferAttribute(blades,3));
 bladeGeo.setAttribute('bend',new T.Float32BufferAttribute(heights,1));bladeGeo.setAttribute('variation',new T.Float32BufferAttribute(shades,1));
 const turfMat = new T.ShaderMaterial({side:T.DoubleSide, uniforms:{uTime:{value:0},uBreeze:{value:1}},
 vertexShader:`attribute float bend;attribute float variation;uniform float uTime,uBreeze;varying vec2 seed;
  void main(){vec3 pos=position;float wave=sin(uTime*2.2+pos.x*1.63+pos.z*.92)+sin(uTime*3.7+pos.z*2.25)*.41;
   pos.x+=bend*wave*.105*uBreeze;pos.z-=bend*wave*.067*uBreeze;seed=vec2(bend,variation);gl_Position=projectionMatrix*modelViewMatrix*vec4(pos,1.0);}`,
 fragmentShader:`varying vec2 seed; void main(){vec3 col=mix(vec3(.037,.067,.050),vec3(.155,.188,.094),seed.x*.62+seed.y*.3);
  gl_FragColor=vec4(col,1.);
  #include <colorspace_fragment>
 }`});
 g.add(new T.Mesh(bladeGeo,turfMat));
 // Mountains are a painted-on-sky silhouette, not depth-blocking navigation geometry.
 const skyMat=new T.ShaderMaterial({depthWrite:false,side:T.BackSide,uniforms:{uTime:{value:0},uTier:{value:1}},vertexShader:`
 varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
 `,fragmentShader:`
 varying vec3 d;
 uniform float uTime,uTier;
 float crest(float a,float p){return (sin(a*5.+p)*.5+.5)*.055+(sin(a*11.+p*2.)*.5+.5)*.03+(sin(a*24.+p*3.)*.5+.5)*.012;}
 void main(){
  vec3 v=normalize(d);float a=atan(v.x,v.z),h=v.y;
  float horizon=smoothstep(-.03,.36,h);
  vec3 sky=mix(vec3(.93,.45,.305),vec3(.122,.192,.41),horizon);
  vec3 sunDir=normalize(vec3(-.95,.135,-.28));
  float ds=length(v-sunDir);
  sky=mix(sky,vec3(1.,.78,.50),exp(-ds*ds*26.)*.77);
  sky=mix(sky,vec3(1.,.91,.64),1.-smoothstep(.049,.052,ds));
  float stream=sin(a*4.+h*61.+sin(a*9.)*.6)+.55*sin(a*13.-h*91.);
  float cirrus=smoothstep(.87,1.48,stream)*smoothstep(.13,.24,h)*(1.-smoothstep(.25,.42,h));
  sky=mix(sky,vec3(.80,.50,.42),cirrus*.30);
  // Stylized cloud underpaint / peach crown; slowly advects above the mountain silhouettes.
  float ca=a+uTime*.006;
  float fields=sin(ca*10.+h*38.+sin(ca*7.5)*1.6)+sin(ca*17.-h*59.)*.55+sin(ca*33.+h*89.)*.29;
  float cloudMask=smoothstep(.69,1.23,fields)*smoothstep(.19,.243,h)*(1.-smoothstep(.38,.58,h));
  float upperTint=smoothstep(.98,1.38,fields+.1*sin(ca*47.-h*43.));
  sky=mix(sky,mix(vec3(.29,.214,.367),vec3(.88,.635,.561),upperTint),cloudMask*(.40+.13*uTier));
  float r1=.028+crest(a,1.7), r2=-.019+crest(a,4.9), r3=-.057+crest(a,2.6);
  sky=mix(sky,mix(vec3(.333,.327,.392),vec3(.55,.402,.37),exp(-ds*ds*9.)),1.-smoothstep(r1-.002,r1+.003,h));
  sky=mix(sky,vec3(.226,.259,.329),1.-smoothstep(r2-.002,r2+.002,h));
  sky=mix(sky,vec3(.135,.158,.232),1.-smoothstep(r3-.003,r3+.002,h));
  float ridgeGlow=exp(-abs(h-r2)*32.)*.09+exp(-abs(h+.02)*49.)*.18;
  sky=mix(sky,vec3(.95,.59,.51),ridgeGlow*(.35+.65*exp(-ds*ds*8.)));
  // No giant god ray or fog card crosses the fighters: this glow is a sky-only component.
  float veil=max(0.,sin((a+.71+h*1.68)*19.))*.75+max(0.,sin((a+.63+h*2.1)*24.))*.25;
  sky=mix(sky,vec3(1.,.71,.48),veil*exp(-ds*ds*11.)*(1.-smoothstep(.1,.35,h))*.09*uTier);
  gl_FragColor=vec4(sky,1.);
  #include <colorspace_fragment>
 }
 `});
 const sky=new T.Mesh(new T.SphereGeometry(12,32,16),skyMat);sky.renderOrder=-100;sky.frustumCulled=false;g.add(sky);
 const petalsGeo=new T.Shape();petalsGeo.moveTo(-.064,0);petalsGeo.quadraticCurveTo(-.025,.030,.037,.022);petalsGeo.quadraticCurveTo(.059,.017,.043,.003);petalsGeo.quadraticCurveTo(.069,-.001,.047,-.013);petalsGeo.quadraticCurveTo(.010,-.035,-.064,0);
 const motes=new T.InstancedMesh(new T.ShapeGeometry(petalsGeo,3),new T.MeshBasicMaterial({color:0xffffff,side:T.DoubleSide,transparent:true,opacity:.87,depthWrite:false}),56);
 motes.frustumCulled=false;g.add(motes);
 for(let i=0;i<56;i++)motes.setColorAt(i,color(['#ed9a9b','#ffbdb0','#da879d','#ffd3b4'][i%4]));
 const lamps=batch(g,new T.PlaneGeometry(1.04,1.04),glowMat,lanterns.map(a=>({xyz:a.xyz,size:[1,1,1]})),'Batched amber lantern glow');
 g.userData.select=(enabled)=>{g.visible=enabled;};
 const energyWorld=new T.Vector3(),footWorld=new T.Vector3(),feet=new WeakMap();
 g.userData.stage11=(enabled,energy,actors=[])=>{
  groundUniforms.stage11.value=enabled?1:0;
  if(!enabled||!g.visible)return;
  for(let i=0;i<2;i++){
   const actor=actors[i];
   if(actor&&!feet.has(actor))feet.set(actor,["L","R"].map(side=>{
    const find=label=>actor.bones.find(b=>b.name.toLowerCase().replace(/[^a-z]/g,'')===label+side.toLowerCase());
    return find("toe")??find("foot");
   }));
   const nodes=feet.get(actor);
   for(let j=0;j<2;j++){
    const f=groundUniforms.feet.value[i*2+j],bone=nodes?.[j];
    if(bone&&actor.root.visible){
     bone.getWorldPosition(footWorld);
     f.set(footWorld.x,footWorld.z,1-T.MathUtils.smoothstep(footWorld.y-Y,.052,.43));
    }else f.z=0;
   }
  }
  groundUniforms.energyStrength.value=enabled&&energy?.intensity?Math.min(1.4,energy.intensity*.22):0;
  if(groundUniforms.energyStrength.value>0){
   energy.getWorldPosition(energyWorld);
   groundUniforms.energyPosition.value.set(energyWorld.x,energyWorld.z);
   groundUniforms.energyColor.value.copy(energy.color);
  }
 };
 g.userData.view=(camera,elapsed,solid,quality='High')=>{
  if(!g.visible)return;
  camera.getWorldPosition(sky.position);
  architecture.update(camera,quality);
  skyMat.uniforms.uTime.value=elapsed;skyMat.uniforms.uTier.value=quality==='Ultra'?1.25:quality==='Distant'?.22:.75;
  turfMat.uniforms.uTime.value=elapsed;turfMat.uniforms.uBreeze.value=quality==='Distant'?.35:1.;
  bloomBatch.visible=quality!=='Distant';
  motes.count=quality==='Ultra'?56:quality==='Distant'?17:35;
  for(const q of groups)q.side.visible=solid&&(q.horizontal?(q.end===minZ?camera.position.z>q.end:camera.position.z<q.end):(q.end===minX?camera.position.x>q.end:camera.position.x<q.end));
  matrixHelper.scale.setScalar(1);matrixHelper.quaternion.copy(camera.quaternion);
  lanterns.forEach((l,i)=>{matrixHelper.position.fromArray(l.xyz);matrixHelper.updateMatrix();lamps.setMatrixAt(i,matrixHelper.matrix);});lamps.instanceMatrix.needsUpdate=true;
  for(let i=0;i<motes.count;i++){
   const a=elapsed*(.29+rnd0(i+4)*.17)+rnd0(i+12)*10;
   matrixHelper.position.set(-6.6+((a+rnd0(i+44)*13.2)%13.2)+Math.sin(a*1.89)*.36,3.52-((elapsed*(.23+rnd0(i+37)*.21)+rnd0(i)*3.52)%3.52),-4.8+10.*rnd0(i+66)+Math.sin(a*1.5)*.66);
   matrixHelper.rotation.set(a*1.66+i,a*.9,Math.sin(a*2.1+i)*.8);
   matrixHelper.scale.setScalar(.40+.56*rnd0(i+129));matrixHelper.updateMatrix();motes.setMatrixAt(i,matrixHelper.matrix);
  }
  motes.instanceMatrix.needsUpdate=true;
 };
 return g;
}
