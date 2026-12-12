import * as T from 'three';

// Original Stage 10D set dressing. All elements are outside the unchanged fighting rectangle.
// Materials and instance groups are shared; the tile ribs and joinery do not create per-piece draws.
const Y=-.021;
const palette={soot:'#26222a', oak:'#7d4b3e', mid:'#a65948', red:'#ac5146', trim:'#d59a6d',
  brass:'#c49a63', black:'#403642', ivory:'#e5cc9f', shadow:'#65414a', paper:'#ffd59c'};
const position=new T.Vector3(),transform=new T.Object3D(),tint=new T.Color();
const hue=(c,i,s=.08)=>new T.Color(c).offsetHSL(0,0,(Math.sin(i*7.456)-.15)*s*.5);
const shaderFloorGlow = {
 transparent:true, depthWrite:false, blending:T.AdditiveBlending,
 vertexShader:`varying vec2 v; void main(){v=uv*2.0-1.0;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
 fragmentShader:`varying vec2 v; void main(){float r=dot(v,v);float a=(1.0-smoothstep(.05,1.0,r))*exp(-r*2.0);gl_FragColor=vec4(.78,.31,.072,.075*a);}`
};
function instance(parent,geo,mat,items,name){
 const m=new T.InstancedMesh(geo,mat,items.length);m.name=name;
 for(let i=0;i<items.length;i++){
  const o=items[i];transform.position.set(...o.p);transform.scale.set(...o.s);transform.rotation.set(...o.r);
  transform.updateMatrix();m.setMatrixAt(i,transform.matrix);m.setColorAt(i,tint.set(o.c));
 }
 parent.add(m);m.computeBoundingSphere();return m;
}
const put=(a,p,s,c,r=[0,0,0])=>a.push({p,s,c,r});
function roofY(v,rise){return rise*(1.-Math.pow(Math.abs(v),.66));}
function flare(u){return .22*Math.pow(Math.max(0,(Math.abs(u)-.68)/.32),2.2);}
function makeRoof({width,depth,height,rise},tier){
 const nx=tier==='Distant'?20:36,nz=tier==='Ultra'?16:12,vertices=[],colors=[];
 const hue0=new T.Color(),a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),d=new T.Vector3();
 const v=(i,j,vv)=>{
   const u=i/nx*2.-1.,z=j/nz*2.-1.;
   vv.set(u*width*.5,height+roofY(z,rise)+flare(u)*(.38+.62*Math.abs(z)),
      z*(depth*.5+.12*Math.abs(u)));return vv;
 };
 const tri=(aa,bb,cc,h)=>{for(const p of [aa,bb,cc]){vertices.push(p.x,p.y,p.z);colors.push(h.r,h.g,h.b);}};
 for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){
   v(i,j,a);v(i,j+1,b);v(i+1,j+1,c);v(i+1,j,d);
   const row=j<nz/2?j:nz-j-1;
   hue0.set('#48576d').offsetHSL(.005*Math.sin(i+j),.025*Math.cos(i*2+j),.030*Math.sin(i*1.55+j*.9)+.012*(row%3));
   tri(a,b,c,hue0);tri(a,c,d,hue0);
 }
 const surface=new T.BufferGeometry();
 surface.setAttribute('position',new T.Float32BufferAttribute(vertices,3));surface.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 surface.computeVertexNormals();return surface;
}
export function createShrineArchitecture(parent,bounds){
 const g=new T.Group();g.name='10D • Phoenix Roof Shrine';parent.add(g);
 // Rotating local front (+Z) toward the courtyard keeps the full building in its far-west vista.
 g.rotation.y=Math.PI*.5;g.position.set(bounds.minX-4.12,Y,1.72);
 const wood=[],paper=[],tile=[],stone=[],glow=[];
 const building=[{width:8.4,depth:4.6,height:3.07,rise:1.18},{width:5.5,depth:3.07,height:4.34,rise:.84}];
 const shape=(p,s,c,r)=>put(wood,p,s,c,r);
 const plinth=(p,s,c)=>put(stone,p,s,c);
 // Raised foundation, age varied granite blocks, and split entrance steps.
 plinth([0,.11,0],[7.5,.24,4.31],'#776e78');
 plinth([0,.32,0],[7.24,.2,4.09],'#9a8282');
 plinth([0,.50,0],[6.96,.18,3.92],'#665564');
 for(const z of [-2.041,2.041])for(let i=0;i<15;i++){
   const x=(i-7)*.485;
   plinth([x,.334,z],[.474,.181,.052],hue('#8e7e81',i,.11));
 }
 for(let k=0;k<4;k++)plinth([0,.065+.057*k,2.88-k*.26],[2.95-.11*k,.12+.112*k,.32],hue('#8e8185',k*4,.11));
 for(const x of [-3.26,3.26]){
   for(const z of [-1.61,1.61]){
     shape([x,1.69,z],[.265,2.33,.275],palette.red);
     shape([x,.65,z],[.378,.185,.36],palette.black);
     shape([x,2.72,z],[.413,.18,.378],palette.oak);
     shape([x,2.87,z],[.68,.14,.62],palette.shadow);
   }
   // Side gallery caissons and support framework.
   shape([x-.015,1.46,0],[.13,1.95,3.35],palette.shadow);
   for(const z of [-1.29,-.86,-.43,0,.43,.86,1.29]){
     shape([x*.998,1.48,z],[.168,1.70,.345],hue('#9e6455',z*13,.075));
     shape([x*1.018,1.49,z],[.055,1.76,.027],palette.oak);
   }
   shape([x,1.06,0],[.23,.115,3.54],palette.red);
   shape([x,2.48,0],[.22,.15,3.53],palette.red);
 }
 shape([0,1.65,-1.60],[6.52,2.3,.18],palette.shadow);
 // Dim interior (not a solid exterior rectangle) with backlit paper lattice panels.
 shape([0,1.58,1.25],[6.52,2.14,.11],palette.soot);
 for(const x of [-2.67,-1.91,-1.15,1.15,1.91,2.67]){
   put(paper,[x,1.80,1.325],[.666,1.47,.047],hue('#ffc17d',x*9,.11));
   for(const u of [-.331,-.11,.11,.331])shape([x+u,1.79,1.358],[.035,1.51,.026],palette.oak);
   for(const y of [1.068,1.337,1.586,1.837,2.086,2.333,2.541])shape([x,y,1.362],[.685,.034,.030],palette.oak);
   shape([x,.885,1.364],[.674,.37,.071],palette.red);
   shape([x,.882,1.406],[.534,.237,.014],palette.trim);
   shape([x,.888,1.414],[.474,.175,.018],palette.red);
 }
 for(const x of [-.56,.56]){
   shape([x,1.64,1.44],[1.06,1.94,.13],palette.oak);
   shape([x,1.62,1.518],[.91,1.82,.032],palette.red);
   for(const y of [1.14,1.56,1.98,2.4]){
     shape([x,y,1.546],[.84,.071,.062],palette.oak);
     for(const h of [-.27,-.10,.10,.27])shape([x+h,y,1.585],[.036,.036,.018],palette.brass,[0,0,.7854]);
   }
   shape([x*.37,1.64,1.587],[.06,.19,.04],palette.brass);
 }
 for(const x of [-3.03,-2.56,-1.22,1.22,2.56,3.03]){
   shape([x,1.77,1.66],[.105,2.27,.122],palette.red);
   shape([x,2.47,1.66],[.175,.09,.145],palette.trim);
 }
 for(const z of [-1.60,1.69]){
   shape([0,.68,z],[6.74,.13,.215],palette.oak);
   shape([0,2.60,z],[6.82,.18,.245],palette.red);
   shape([0,2.72,z],[6.96,.065,.265],palette.trim);
   shape([0,2.87,z],[7.07,.19,.31],palette.shadow);
   for(let i=0;i<25;i++){
     const x=(i-12)*.285;
     shape([x,2.92,z],[.145,.138,.52],hue('#845060',i,.085));
     if(i%3===0)shape([x,2.76,z],[.235,.065,.28],palette.trim);
   }
 }
 // Gallery lantern pair and shoulder-level railings.
 for(const s of [-1,1]){
   const x=s*2.3,z=2.06;
   put(paper,[x,2.37,z],[.232,.252,.222],'#ffce85');
   for(const k of [-1,1])for(const j of [-1,1])shape([x+k*.117,2.37,z+j*.117],[.033,.29,.034],palette.soot);
   shape([x,2.52,z],[.318,.055,.312],palette.black);shape([x,2.216,z],[.295,.053,.295],palette.black);
   shape([x,2.69,z],[.04,.29,.046],palette.shadow);
   shape([s*2.64,1.02,2.14],[1.72,.077,.145],palette.red);
   shape([s*2.64,.82,2.14],[1.72,.059,.12],palette.trim);
   for(let i=0;i<7;i++)shape([s*(1.84+i*.266),.83,2.14],[.076,.45,.09],palette.red);
   glow.push({p:[x,2.34,z+.031],s:[1.58,1.58,1.58],c:'#ffffff',r:[0,0,0]});
 }
 // Upper vent tower and its overhanging layered roof.
 shape([0,3.95,0],[4.61,.95,2.58],palette.shadow);
 shape([0,4.21,0],[4.73,.12,2.61],palette.red);
 for(const z of [-1.312,1.312])for(let i=0;i<13;i++){
   const x=(i-6)*.337;
   shape([x,4.00,z],[.29,.45,.045],hue('#754553',i,.10));
   shape([x+.159,4.00,z],[.049,.48,.065],palette.red);
 }
 const baseGeo=new T.BoxGeometry(1.,1.,1.);
 const solid=new T.MeshPhongMaterial({color:0xffffff,flatShading:true,shininess:0,specular:0});
 const windowMat=new T.MeshBasicMaterial({color:0xffffff});
 const roofMat=new T.MeshPhongMaterial({color:0xffffff,flatShading:true,shininess:8,specular:0x142031,vertexColors:true,side:T.DoubleSide});
 const roofTiers={}; const ribs=new T.Group();g.add(ribs);
 for(const dim of building){
   const {width,depth,height,rise}=dim;
   const dz=depth*.5;
   for(const k of [-1,1]){
     // Layered eaves, with capped end curls. Each piece is still instanced.
     shape([0,height-.085,k*(dz-.06)],[width*.94,.116,.17],palette.black);
     shape([0,height-.15,k*(dz-.151)],[width*.91,.069,.13],palette.red);
     for(const side of [-1,1]){
       const x=side*width*.454;
       shape([x,height+.04,k*(dz+.02)],[width*.132,.128,.161],palette.black,[0,0,side*.30]);
       shape([side*width*.51,height+.175,k*(dz-.03)],[.30,.117,.139],palette.brass,[0,0,side*.53]);
     }
   }
   shape([0,height+rise+.06,0],[width+.04,.147,.31],palette.black);
   shape([0,height+rise+.144,0],[width-.24,.042,.151],palette.trim);
   for(const side of [-1,1])shape([side*(width*.49),height+rise+.12,0],[.40,.115,.33],palette.black,[0,0,side*.47]);
 }
 for(const quality of ['Distant','High','Ultra']){
   const p=[],q=new T.Group();q.name=quality+' • curved eaves and ceramic tile ribs';
   for(const dim of building){
     const m=new T.Mesh(makeRoof(dim,quality),roofMat);m.name='Curved glazed ceramic roof';q.add(m);
     const {width,depth,height,rise}=dim, n=quality==='Distant'?22:quality==='High'?39:53;
     const rows=quality==='Distant'?2:quality==='High'?6:8;
     for(let i=0;i<n;i++)for(let j=0;j<rows;j++)for(const sign of [-1,1]){
       const u=i/(n-1)*2.-1., z0=j/rows,z1=(j+1)/rows,h0=roofY(z0,rise),h1=roofY(z1,rise),
          x=u*width*.5,dz=(depth*.5+.12*Math.abs(u))*(z1-z0);
       const arc=flare(u)*(.38+.62*(z0+z1)*.5);
       put(p,[x,height+(h0+h1)*.5+arc+.016,sign*(z0+z1)*.5*(depth*.5+.12*Math.abs(u))],
         [.047,.039,Math.hypot(dz,h1-h0)*1.03],hue('#647085',i*2+j,.09),[Math.atan2(h0-h1,dz)*sign,0,0]);
     }
   }
   instance(q,baseGeo,solid,p,'Glazed overlapping roof courses');ribs.add(q);roofTiers[quality]=q;
 }
 instance(g,baseGeo,solid,wood,'Carved cedar, lacquer beams and rain-screen joinery');
 instance(g,baseGeo,solid,stone,'Stone plinth and finished entry stairs');
 instance(g,baseGeo,windowMat,paper,'Translucent backlit shoji and amber paper lanterns');
 const lanternGlow=instance(g,new T.PlaneGeometry(1,1),new T.ShaderMaterial(shaderFloorGlow),glow,'Cinematic warm paper light');
 lanternGlow.frustumCulled=false;
 const q=new T.Quaternion(),qc=new T.Quaternion();
 return {
   root:g,
   update(camera,quality='High'){
     // When orbiting behind the exterior, avoid a cut-to-black wall hiding a duel.
     g.visible=camera.position.x>bounds.minX-1.0;
     if(!g.visible)return;
     for(const t of Object.keys(roofTiers))roofTiers[t].visible=t===(roofTiers[quality]?quality:'High');
     g.getWorldQuaternion(q).invert();camera.getWorldQuaternion(qc);qc.premultiply(q);
     for(let i=0;i<glow.length;i++){
       const o=glow[i];
       transform.position.set(...o.p);transform.scale.set(...o.s);transform.quaternion.copy(qc);transform.updateMatrix();
       lanternGlow.setMatrixAt(i,transform.matrix);
     }
     lanternGlow.instanceMatrix.needsUpdate=true;
   }
 };
}
