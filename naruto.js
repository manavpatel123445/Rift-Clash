import * as T from "./vendor/three.module.min.js";
import { mixKeys, rushPose } from "./combat-motion.js";

// Dedicated low-poly silhouette and articulated pivots, in the old fighter's scale.
export function buildNaruto(body, mat, piece, group) {
  const ink="#252835", seam="#141823", cloth="#343947", orange="#f18529",
    shade="#c65221", skin="#ecb684", shadow="#cb835c", gold="#f3bd39";
  const cyl=(p,c,a,b,r0,r1,depth=1,sides=10)=>{
    const start=new T.Vector3(...a), delta=new T.Vector3(...b).sub(start);
    const mesh=new T.Mesh(new T.CylinderGeometry(r1,r0,delta.length(),sides),mat(c));
    mesh.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),delta.clone().normalize());
    mesh.position.copy(start).addScaledVector(delta,.5);
    mesh.scale.z=depth;p.add(mesh);return mesh;
  };
  function shape(p,c,profile,x=0,y=0,z=0,depth=.75,sides=14){
    const m=new T.Mesh(new T.LatheGeometry(profile.map(v=>new T.Vector2(...v)),sides),mat(c));
    m.position.set(x,y,z);m.scale.z=depth;p.add(m);return m;
  }
  const b=(p,c,x,y,z,w,h,d,rz=0)=>{const m=piece(p,"box",c,x,y,z,w,h,d);m.rotation.z=rz;return m;};
  const ball=(p,c,x,y,z,w,h,d)=>piece(p,"ball",c,x,y,z,w,h,d);
  const stitch=(p,c,a,z,w=.013)=>cyl(p,c,a,z,w/2,w/2,1,5);

  // Fitted waist, folded jacket hem, and a cut-in dark shoulder yoke.
  shape(body,orange,[[0,0],[.27,0],[.319,.055],[.301,.16],[.283,.28],[.335,.47]],0,.99,0,.70);
  shape(body,ink,[[.335,0],[.383,.11],[.365,.18],[.249,.243],[.147,.272]],0,1.46,0,.70);
  shape(body,shade,[[.28,0],[.318,.025],[.319,.06],[.30,.081]],0,1.016,0,.718);
  shape(body,ink,[[.13,0],[.151,.025],[.149,.124],[.135,.14]],0,1.69,0,.86);
  cyl(body,skin,[0,1.69,0],[0,1.884,0],.111,.104,.88);
  stitch(body,seam,[0,1.09,.226],[0,1.75,.129],.034);
  stitch(body,"#8c8b83",[0,1.101,.249],[0,1.594,.267],.010);
  b(body,"#d4d5cb",0,1.55,.286,.032,.058,.024);
  for(const s of [-1,1]){
    stitch(body,shade,[s*.103,1.177,.202],[s*.236,1.275,.200],.023);
    stitch(body,"#e37324",[s*.208,1.371,-.158],[s*.298,1.27,-.120],.013);
  }
  const crest=piece(body,"torus","#cc4340",0,1.434,-.239,.38,.38,1,false);
  crest.rotation.y=Math.PI;
  cyl(body,"#a52e33",[0,1.434,-.244],[0,1.434,-.257],.162,.162,1,14);
  for(let i=0;i<13;i++){
    const val=j=>{let a=j*.49,r=.018+j*.007;return [Math.cos(a)*r,1.434+Math.sin(a)*r,-.266];};
    stitch(body,"#e56b53",val(i),val(i+1),.014);
  }

  // The face is a single continuous surface. Eyes, brows and markings follow
  // its curvature instead of sitting on boxes or on separate bulging spheres.
  const head=group(body,0,1.842,.017);
  const profile=[
    [0,.004,.004,.055], [.020,.079,.080,.048], [.048,.132,.117,.031],
    [.091,.169,.146,.018], [.135,.190,.168,.010], [.177,.199,.174,.004],
    [.219,.202,.177,-.005], [.273,.198,.180,-.008],
    [.325,.180,.158,-.022], [.374,.135,.115,-.032], [.413,.002,.002,-.038]
  ];
  const warp=(n,e=.77)=>Math.sign(n)*Math.pow(Math.abs(n),e);
  function meshData(parent,c,vertices,indices,lit=true){
    const g=new T.BufferGeometry();
    g.setAttribute("position",new T.Float32BufferAttribute(vertices.flat(),3));
    g.setIndex(indices);g.computeVertexNormals();
    const m=new T.Mesh(g,mat(c,lit));parent.add(m);return m;
  }
  function skinSurface(parent,c,rings,sides=24,exponent=.77){
    const vert=[],tri=[];
    for(const [y,w,d,z] of rings)for(let n=0;n<sides;n++){
      const a=n*Math.PI*2/sides;
      vert.push([w*warp(Math.sin(a),exponent),y,z+d*warp(Math.cos(a),exponent)]);
    }
    for(let i=0;i<rings.length-1;i++)for(let j=0;j<sides;j++){
      const a=i*sides+j,b=i*sides+(j+1)%sides;
      tri.push(a,b,a+sides,b,b+sides,a+sides);
    }
    return meshData(parent,c,vert,tri);
  }
  skinSurface(head,"#ebb88f",profile,28);
  const contour=(x,y)=>{
    const i=Math.min(profile.length-2,Math.max(0,profile.findIndex((p,i)=>i<profile.length-1&&y<=profile[i+1][0])));
    const [a,w,d,z]=profile[i],[b,w2,d2,z2]=profile[i+1], t=T.MathUtils.clamp((y-a)/(b-a),0,1);
    const W=T.MathUtils.lerp(w,w2,t),D=T.MathUtils.lerp(d,d2,t),Z=T.MathUtils.lerp(z,z2,t);
    return Z+D*Math.pow(Math.max(.01,1-Math.pow(Math.abs(x)/W,2/.77)),.77/2);
  };
  function decal(parent,poly,color,bias=.008,zAt=contour){
    const pts=poly.map(([x,y])=>[x,y,zAt(x,y)+bias]);
    const area=poly.reduce((a,[x,y],i)=>{const b=poly[(i+1)%poly.length];return a+x*b[1]-y*b[0];},0);
    const index=[];
    for(let i=1;i<pts.length-1;i++)index.push(0,...(area>0?[i,i+1]:[i+1,i]));
    return meshData(parent,color,pts,index,false);
  }
  const complexEllipsoid=(parent,c,x,y,z,w,h,d)=>{
    const g=new T.BufferGeometry().copy(new T.SphereGeometry(.5,14,9)); // keep the face detail in the fallback renderer
    const m=new T.Mesh(g,mat(c));m.position.set(x,y,z);m.scale.set(w,h,d);parent.add(m);return m;
  };
  for(const s of [-1,1]){
    const flip=pts=>pts.map(([x,y])=>[s*x,y]);
    complexEllipsoid(head,"#d49672",s*.194,.157,-.020,.071,.133,.094);
    complexEllipsoid(head,"#edbb90",s*.202,.157,.001,.055,.103,.075);
    const eye=[[.035,.173],[.068,.194],[.122,.207],[.162,.205],[.139,.177],[.081,.163]];
    decal(head,flip(eye),"#2c2228",.012);
    decal(head,flip([[.043,.174],[.073,.188],[.121,.198],[.149,.200],[.134,.180],[.082,.169]]),"#fff2e6",.016);
    const oval=(x,y,rw,rh)=>Array.from({length:14},(_,i)=>[x+Math.cos(i*Math.PI/7)*rw,y+Math.sin(i*Math.PI/7)*rh]);
    decal(head,flip(oval(.091,.182,.020,.017)),"#205283",.020);
    decal(head,flip(oval(.092,.180,.014,.011)),"#55a7d0",.023);
    decal(head,flip(oval(.089,.184,.007,.013)),"#101e2c",.025);
    decal(head,flip(oval(.084,.190,.0045,.0045)),"#fbf8e8",.029);
    decal(head,flip([[.042,.203],[.068,.219],[.154,.238],[.160,.228],[.070,.210],[.046,.199]]),"#714721",.014);
    const lines=[
      [[.123,.145],[.174,.168],[.176,.161],[.125,.139]],
      [[.118,.125],[.178,.137],[.179,.131],[.120,.118]],
      [[.108,.106],[.166,.108],[.168,.102],[.109,.100]]
    ];
    lines.forEach(l=>decal(head,flip(l),"#825151",.011));
  }
  // Pitched bridge and nose-tip planes, no button nose.
  const v=[[0,.189,contour(0,.189)+.005],[-.033,.11,.166],[0,.126,.217],[.033,.11,.166],[0,.098,.197]];
  meshData(head,"#e4a67d",v,[0,1,2,0,2,3,2,1,4,2,4,3]);
  decal(head,[[-.038,.073],[-.017,.075],[.016,.075],[.046,.080],[.047,.074],[.018,.068],[-.018,.068],[-.039,.069]],"#8a504c",.010);
  decal(head,[[-.020,.059],[.021,.059],[.012,.055],[-.012,.055]],"#d39777",.009);

  // Wrap, curved metal plate, rivets, and a knot with attached cloth tails.
  skinSurface(head,ink,[[.239,.198,.185,-.008],[.251,.216,.192,-.009],[.310,.215,.193,-.014],[.329,.190,.170,-.017]],28);
  const plate=(x,y)=>.193-.81*x*x-.16*(y-.285)*(y-.285);
  decal(head,[[-.139,.258],[-.123,.247],[.117,.247],[.139,.258],[.139,.305],[.123,.316],[-.126,.316],[-.139,.306]],"#434e63",.010,plate);
  decal(head,[[-.130,.259],[-.115,.253],[.115,.253],[.131,.262],[.131,.302],[.117,.310],[-.121,.310],[-.130,.302]],"#b8c3ca",.017,plate);
  decal(head,[[-.120,.303],[.117,.303],[.110,.306],[-.115,.306]],"#d9e1e0",.020,plate);
  for(const x of [-.108,.108])
    complexEllipsoid(head,"#4d5b70",x,.281,plate(x,.281)+.022,.017,.017,.008);
  for(let i=0;i<15;i++){
    const p=j=>{const a=j*.47,r=.003+j*.0026,x=Math.cos(a)*r,y=.280+Math.sin(a)*r;return [x,y,plate(x,y)+.026];};
    stitch(head,"#48586a",p(i),p(i+1),.006);
  }
  stitch(head,"#48586a",[.031,.297,.219],[.058,.309,.215],.006);
  complexEllipsoid(head,ink,0,.265,-.200,.131,.083,.085);
  for(const s of [-1,1]){
    const ribbon=[
      [s*.018,.285,-.227],[s*.071,.274,-.226],[s*.102,.150,-.255],
      [s*.142,.030,-.276],[s*.090,.047,-.278],[s*.060,.160,-.255]
    ];
    const doubled=ribbon.concat(ribbon.map(([x,y,z])=>[x,y,z+.013]));
    const tris=[0,1,2,0,2,5,5,2,3,5,3,4,6,8,7,6,11,8,11,9,8,11,10,9];
    for(let i=0;i<6;i++){const j=(i+1)%6;tris.push(i,j,i+6,j,j+6,i+6);}
    meshData(head,cloth,doubled,tris);
  }

  // Swept clumps with a broad root, a bend and a pointed end; visible highlights
  // follow the hair direction without reverting to evenly spaced cone spikes.
  skinSurface(head,"#d6942d",[[.309,.184,.177,-.048],[.350,.214,.191,-.058],[.404,.175,.153,-.062],[.466,.067,.089,-.060],[.472,.001,.001,-.060]],22);
  function tuft(a,k,b,w,d,color){
    const A=new T.Vector3(...a),K=new T.Vector3(...k),B=new T.Vector3(...b);
    const f=B.clone().sub(A).normalize(),x=new T.Vector3().crossVectors(f,new T.Vector3(0,0,1)).normalize(),z=new T.Vector3().crossVectors(x,f).normalize();
    const verts=[],tri=[],sides=7;
    for(const [p,s] of [[A,1],[K,.55],[B,.016]])for(let n=0;n<sides;n++){
      const t=n*2*Math.PI/sides;
      verts.push(p.clone().addScaledVector(x,Math.cos(t)*w*s).addScaledVector(z,Math.sin(t)*d*s).toArray());
    }
    for(let i=0;i<2;i++)for(let n=0;n<sides;n++){const p=i*sides+n,q=i*sides+(n+1)%sides;tri.push(p,p+sides,q,q,p+sides,q+sides);}
    meshData(head,color,verts,tri);
  }
  [
    [[-.144,.350,.041],[-.226,.429,.069],[-.304,.468,.083],.095,.075],
    [[-.102,.383,.094],[-.158,.471,.129],[-.216,.529,.144],.088,.069],
    [[-.051,.408,.048],[-.082,.519,.080],[-.101,.591,.082],.097,.077],
    [[.024,.413,.065],[.063,.513,.105],[.085,.567,.126],.092,.071],
    [[.099,.397,.080],[.172,.464,.116],[.224,.500,.127],.100,.062],
    [[.143,.357,.019],[.227,.398,.004],[.306,.414,-.009],.092,.066],
    [[.142,.357,-.092],[.219,.405,-.160],[.277,.436,-.222],.089,.079],
    [[.078,.392,-.133],[.106,.458,-.203],[.129,.501,-.270],.098,.078],
    [[-.040,.400,-.138],[-.069,.471,-.208],[-.122,.547,-.249],.101,.083],
    [[-.120,.360,-.098],[-.216,.391,-.154],[-.277,.432,-.192],.092,.075],
    [[.016,.337,-.183],[.009,.379,-.256],[-.033,.401,-.302],.114,.062]
  ].forEach(([a,k,b,w,d],i)=>tuft(a,k,b,w,d,["#edaf32","#f5bd3b","#fbc345","#e4a332"][i%4]));

  function bone(parent,x,y,z,name){
    const b=new T.Bone();b.position.set(x,y,z);b.name=name;parent.add(b);return b;
  }
  // Continuous fabric blends across a moving joint. The hand and sandal
  // stay rigid; the sleeve and pant leg share weights at the bend.
  function weightedTube(color,profile,proximal,distal,depth){
    const g=new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),12);
    const origin=proximal.position, joint=distal.position.y, pos=g.attributes.position;
    const indices=new Uint16Array(pos.count*4),weights=new Float32Array(pos.count*4);
    for(let i=0;i<pos.count;i++){
      const y=pos.getY(i), w=1-T.MathUtils.smoothstep(y,joint-.12,joint+.11);
      pos.setXYZ(i,pos.getX(i)+origin.x,y+origin.y,pos.getZ(i)*depth+origin.z);
      indices[i*4+1]=1;weights[i*4]=1-w;weights[i*4+1]=w;
    }
    g.computeVertexNormals();
    g.setAttribute("skinIndex",new T.Uint16BufferAttribute(indices,4));
    g.setAttribute("skinWeight",new T.Float32BufferAttribute(weights,4));
    const mesh=new T.SkinnedMesh(g,mat(color));mesh.name="Weighted "+proximal.name;mesh.frustumCulled=false;
    body.add(mesh);body.updateWorldMatrix(true,true);
    mesh.bind(new T.Skeleton([proximal,distal]));return mesh;
  }
  const arms=[], elbows=[], legs=[], knees=[];
  for(const s of [-1,1]){
    const side=s<0?"L":"R";
    const arm=bone(body,s*.364,1.638,0,"Shoulder."+side);
    const elbow=bone(arm,0,-.359,0,"Elbow."+side);
    weightedTube(ink,[[.110,-.319],[.121,-.241],[.137,-.126],[.137,-.022],[.089,.047],[0,.052]],arm,elbow,.92);
    weightedTube(orange,[[0,-.719],[.084,-.719],[.101,-.629],[.105,-.549],[.115,-.431],[.110,-.319]],arm,elbow,.92);
    cyl(elbow,ink,[0,-.369,0],[0,-.312,0],.084,.096,.93);
    ball(elbow,skin,0,-.405,.018,.164,.161,.139);
    ball(elbow,shadow,-s*.058,-.389,.058,.067,.082,.064);
    arms.push(arm);elbows.push(elbow);
    const leg=bone(body,s*.156,1.044,0,"Hip."+side);
    const knee=bone(leg,0,-.467,0,"Knee."+side);
    weightedTube(orange,[[.096,-.849],[.102,-.772],[.128,-.678],[.118,-.590],[.113,-.47],[.139,-.38],[.145,-.201],[.157,-.095],[.154,.041],[.105,.074]],leg,knee,.92);
    cyl(knee,shade,[0,-.377,0],[0,-.337,0],.098,.10,.88);
    shape(knee,ink,[[.086,-.493],[.097,-.471],[.103,-.39],[.1,-.358]],0,0,0,.87);
    // Solid curved sole and snug upper around the toes; raise the
    // outsole clear of the fake contact-shadow plane in the guard stance.
    const soleRings=[
      [-.526,.081,.153,.071],[-.515,.095,.169,.072],
      [-.485,.096,.170,.074],[-.477,.089,.158,.074]
    ];
    skinSurface(knee,seam,soleRings,16,.65);
    complexEllipsoid(knee,"#e8aa81",0,-.466,.081,.163,.101,.291);
    skinSurface(knee,ink,[[-.487,.088,.122,.048],[-.448,.086,.096,.021],[-.416,.075,.072,-.014]],16,.72);
    for(const side of [-1,1]){
      const t=b(knee,cloth,side*.045,-.440,.116,.087,.024,.066,side*.14);
      t.rotation.x=-.19;
    }
    stitch(knee,"#596070",[-.078,-.499,.166],[.078,-.499,.166],.008);
    if(s===1){
      for(let i=0;i<3;i++)cyl(leg,"#e9dfc7",[0,-.248+i*.039,0],[0,-.219+i*.039,0],.148,.149,.98);
      b(leg,cloth,.128,-.208,-.005,.106,.157,.144);
    }
    legs.push(leg);knees.push(knee);
  }
  return { arms, legs, naruto:{elbows,knees,head} };
}

// Follow-through drives only the visual pivots; battle data stays in game.js.
export function poseNaruto(p,{stride=0,step=0,age=10,kind="",strike=0}={}){
  const {elbows,knees,head}=p.naruto, [l,r]=p.arms;
  const breath=Math.sin(step*1.7)*.028, moving=Math.abs(stride)>.075;
  p.body.rotation.set(.05, .16, -.025);
  p.body.position.y=moving?.032*Math.abs(Math.sin(step)):breath-.014;
  l.rotation.set(-.67-stride,.08,.20);r.rotation.set(-.47+stride,-.13,-.19);
  elbows[0].rotation.x=-1.10;elbows[1].rotation.x=-1.30;
  p.legs[0].rotation.set(-.14+stride,.02,-.085);p.legs[1].rotation.set(.19-stride,-.04,.09);
  knees[0].rotation.x=.19+Math.max(0,-stride*.62);
  knees[1].rotation.x=.22+Math.max(0,stride*.62);
  head.rotation.set(-.03,-.15,breath*.3);
  if(kind==="rasengan" && age<.95){
    const charge=T.MathUtils.smoothstep(age,0,.13);
    const u=T.MathUtils.clamp((age-.34)/.34,0,1);
    const [drive,left,right]=rushPose(u);
    const pull=1-T.MathUtils.smoothstep(age,.70,.95);
    const [pitch,turn,shoulder,bend,handRoll,lift]=mixKeys([
      [0,0,.16,-.47,-1.30,-.19,0],[.12,.35,-.42,-.26,-1.45,.43,-.15],
      [.25,.26,-.48,-.35,-1.45,.48,-.14],[.34,.45,-.23,-.57,-1.29,.38,-.07],
      [.5,.59,-.18,-1.17,-.58,.22,.025],[.68,.46,-.19,-1.52,-.12,.07,-.022],
      [.75,.25,-.23,-1.36,-.37,.15,-.075],[.95,.05,.16,-.47,-1.30,-.19,0]
    ],age);
    p.body.rotation.set(pitch,turn,-.12*drive*pull);
    p.body.position.y=lift-.013;
    r.rotation.set(shoulder,.13*pull,handRoll);
    elbows[1].rotation.x=bend;
    l.rotation.set(-.66-.38*charge*(1-drive)+.81*drive*pull,-.38*charge*(1-drive),.21+.14*charge);
    elbows[0].rotation.x=-1.12+.37*drive;
    p.legs[0].rotation.x=T.MathUtils.lerp(-.14,left-.24*charge,pull);
    p.legs[1].rotation.x=T.MathUtils.lerp(.19,right*.84-.27*charge,pull);
    knees[0].rotation.x=.20+.39*charge*(1-drive)+.43*Math.max(0,left)*pull;
    knees[1].rotation.x=.22+.34*charge*(1-drive)+.46*Math.max(0,right)*pull;
    return;
  }
  if(kind==="rasengan-miss" && age<.26){
    const u=age/.26,a=1-T.MathUtils.smoothstep(u,0,1);
    p.body.rotation.x+=.33*a;p.body.position.y-=.13*a;
    r.rotation.x-=.55*a;l.rotation.x+=.42*a;
    p.legs[0].rotation.x-=.50*a; knees[0].rotation.x+=.55*a;
    p.legs[1].rotation.x+=.23*a; knees[1].rotation.x+=.34*a;
    return;
  }
  const heavy=kind==="heavy", light=kind==="light";
  if(!heavy&&!light)return;
  const duration=heavy?.41:.235, x=Math.max(0,1-age/duration), a=x*x*(3-2*x);
  if(!a)return;
  const idx=heavy?4:Math.max(0,strike-1);
  const cues=[
    [-1.55, .16,.11,-.07,-.40,.03],  // Lead jab
    [-1.46,-.34,-.30,-.20, .50,-.04], // Rear cross
    [-1.14, .63,.48,-1.02,-.61,.13],  // Tight lead hook
    [-2.23,-.19,-.37,-.48, .76,.17], // Rising rear finisher
    [-2.41,-.62,-.35,-.94, .88,.26]  // Lifting heavy
  ];
  const [pitch,yaw,roll,bend,turn,lean]=cues[idx], side=idx===0||idx===2?0:1, active=p.arms[side], other=p.arms[1-side];
  active.rotation.x=T.MathUtils.lerp(active.rotation.x,pitch,a);
  active.rotation.y=T.MathUtils.lerp(active.rotation.y,yaw,a);
  active.rotation.z=T.MathUtils.lerp(active.rotation.z,roll,a);
  elbows[side].rotation.x=T.MathUtils.lerp(elbows[side].rotation.x,bend,a);
  other.rotation.x+=.44*a;
  p.body.rotation.y+=turn*a;p.body.rotation.x+=lean*a;p.body.rotation.z+=(side===0?-.12:.14)*a;
  p.body.position.y+=(idx>=3?.095:-.053)*a;
  p.legs[side].rotation.x-=.24*a;knees[1-side].rotation.x+=.29*a;
  head.rotation.y-=turn*a*.66;
}
