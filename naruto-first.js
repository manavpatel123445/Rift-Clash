import * as T from "./vendor/three.module.min.js";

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

  // Proportional jaw and cheek planes, with distinct eyes and fabric headband.
  const head=group(body,0,1.88,.005);
  shape(head,skin,[[0,0],[.115,.015],[.174,.064],[.211,.135],[.224,.234],[.207,.35],[.162,.418],[0,.453]],0,0,0,.89);
  shape(head,gold,[[.20,0],[.226,.081],[.208,.166],[.144,.208],[0,.22]],0,.269,-.037,.91);
  shape(head,ink,[[.214,0],[.235,.025],[.232,.095],[.221,.122]],0,.224,0,.896);
  b(head,"#aebac3",0,.284,.205,.268,.082,.024);
  for(const s of [-1,1]){
    ball(head,shadow,s*.213,.153,-.009,.083,.136,.092);
    ball(head,skin,s*.221,.154,.004,.075,.112,.09);
    const eye=ball(head,"#fff2df",s*.093,.176,.183,.10,.048,.035);eye.rotation.z=s*.20;
    ball(head,"#378ec5",s*.087,.176,.201,.045,.041,.016);
    ball(head,"#172638",s*.087,.176,.211,.020,.031,.008);
    stitch(head,seam,[s*.044,.181,.199],[s*.142,.200,.186],.013);
    stitch(head,"#bc822c",[s*.048,.212,.199],[s*.148,.237,.176],.015);
    for(let i=0;i<3;i++)
      stitch(head,"#8d5650",[s*(.105+i*.009),.124-i*.022,.176],[s*(.176-i*.005),.144-i*.025,.133],.010);
    const tail=shape(head,cloth,[[0,0],[.036,.055],[.043,.31],[.022,.36]],s*.066,-.115,-.218,.36,6);
    tail.rotation.z=s*.27;tail.rotation.x=-.22;
    ball(head,"#667683",s*.102,.282,.222,.022,.022,.012);
  }
  ball(head,skin,0,.126,.206,.057,.077,.080);
  stitch(head,"#91524c",[-.048,.071,.165],[.052,.072,.166],.012);
  for(let i=0;i<12;i++){
    const p=j=>{let a=j*.52,r=.006+j*.0035;return [Math.cos(a)*r,.286+Math.sin(a)*r,.222];};
    stitch(head,"#53606d",p(i),p(i+1),.006);
  }
  const locks=[
    [[-.138,.371,.049],[-.296,.517,.124],.115], [[-.051,.401,.079],[-.125,.615,.109],.101],
    [[.055,.406,.069],[.064,.602,.07],.103], [[.134,.36,.039],[.257,.536,.107],.106],
    [[.15,.356,-.058],[.309,.475,-.095],.119], [[-.143,.345,-.045],[-.299,.437,-.104],.106],
    [[-.096,.392,-.119],[-.155,.595,-.205],.113], [[.078,.374,-.127],[.136,.533,-.277],.116],
    [[0,.314,-.177],[-.038,.388,-.319],.105]
  ];
  locks.forEach(([a,z,r],i)=>cyl(head,i%3===2?"#ffc948":gold,a,z,r,.002,.91,5));

  const arms=[], elbows=[], legs=[], knees=[];
  for(const s of [-1,1]){
    const arm=group(body,s*.364,1.638,0);
    shape(arm,ink,[[0,-.375],[.095,-.375],[.112,-.266],[.139,-.126],[.137,-.022],[.089,.047],[0,.052]],0,0,0,.92);
    const elbow=group(arm,0,-.359,0);
    shape(elbow,orange,[[0,-.36],[.084,-.36],[.101,-.27],[.105,-.19],[.115,-.072],[.101,.035],[0,.047]],0,0,0,.92);
    cyl(elbow,ink,[0,-.369,0],[0,-.312,0],.084,.096,.93);
    ball(elbow,skin,0,-.405,.018,.164,.161,.139);
    ball(elbow,shadow,-s*.058,-.389,.058,.067,.082,.064);
    arms.push(arm);elbows.push(elbow);
    const leg=group(body,s*.156,1.044,0);
    shape(leg,orange,[[.107,-.529],[.127,-.445],[.143,-.325],[.145,-.201],[.157,-.095],[.154,.041],[.105,.074]],0,0,0,.94);
    const knee=group(leg,0,-.467,0);
    shape(knee,orange,[[.096,-.382],[.102,-.305],[.128,-.211],[.118,-.123],[.124,.038],[.098,.064]],0,0,0,.89);
    cyl(knee,shade,[0,-.377,0],[0,-.337,0],.098,.10,.88);
    shape(knee,ink,[[.086,-.493],[.097,-.471],[.103,-.39],[.1,-.358]],0,0,0,.87);
    ball(knee,skin,0,-.483,.115,.169,.12,.295);
    b(knee,seam,0,-.54,.077,.181,.057,.319);
    b(knee,ink,0,-.476,.122,.174,.095,.131);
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
