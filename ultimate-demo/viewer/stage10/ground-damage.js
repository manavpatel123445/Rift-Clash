import * as T from 'three';

// All surface geometry lives above the immutable navigation floor. The low center
// is a vertex-painted scuff, not a hole nor a change to the movement collider.
export const GROUND_SURFACES=Object.freeze({
  stone:{mark:0x392d43,edge:0xbaa8bd,rim:0x63526d,dust:0xb3a9b5,debris:0x716681,crack:1,relief:1,chip:1},
  sand:{mark:0x936247,edge:0xe4b487,rim:0xc39367,dust:0xd9ac81,debris:0xc99968,crack:.08,relief:.39,chip:.36},
  grass:{mark:0x534833,edge:0x94a061,rim:0x6a6946,dust:0xa0956e,debris:0x708051,crack:.34,relief:.48,chip:.57},
  ice:{mark:0x42648a,edge:0xc8f2fa,rim:0x7ca6bc,dust:0xd6ecf1,debris:0x8bbece,crack:.87,relief:.55,chip:.82},
});
const pt=(a,r,y=0)=>[Math.cos(a)*r,y,Math.sin(a)*r];
function make(p,c=null){
  const g=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(p,3));
  if(c)g.setAttribute('color',new T.Float32BufferAttribute(c,3));
  return g;
}
export function buildGroundDamage(rs,variant=0){
  const cracks=[], glints=[], terrain=[], colors=[], crackDepth=[], feather=[];
  const add=(p,...v)=>p.push(...v.flat());
  const strip=(a,b,wa,wb,branch=false)=>{
    const dx=b[0]-a[0],dz=b[2]-a[2],l=Math.hypot(dx,dz)||1, ox=-dz/l,oz=dx/l;
    const s=(v,w)=>[v[0]+ox*w,.021+(branch?.0008:0),v[2]+oz*w];
    const q=[s(a,wa),s(a,-wa),s(b,-wb),s(b,wb)];
    const m0=s(a,wa*.22),m1=s(b,-wb*.18);
    for(const [verts,shades] of [
      [[q[0],m0,m1,q[0],m1,q[3]],[.89,.39,.33,.89,.33,.71]],
      [[m0,q[1],q[2],m0,q[2],m1],[.36,.58,.58,.36,.58,.33]],
    ]) {add(cracks,...verts);for(const h of shades)crackDepth.push(h,h,h);}

    add(glints,[q[0][0],.0183,q[0][2]],[q[3][0],.0183,q[3][2]]);
  };
  const rays=5+Math.floor(rs()*3), rotation=rs()*6.28;
  for(let j=0;j<rays;j++){
    let ang=rotation+(j+rs()*.62)*6.283/rays,r=.025+rs()*.073, p=pt(ang,r);
    const cnt=4+Math.floor(rs()*3);
    for(let i=0;i<cnt;i++){
      ang+=(rs()-.45)*.41;r+=(.08+rs()*.17)*(1-i*.06);
      const q=pt(ang,r), w=(.009+rs()*.015)*Math.pow(1-i/cnt,1.55);
      strip(p,q,w,w*(.19+rs()*.65));
      if(i>0&&i<cnt-1&&(rs()>.29)){
        const b=ang+(rs()>.5?1:-1)*(.40+rs()*.86),len=.06+rs()*.16;
        const k=[p[0]+Math.cos(b)*len,0,p[2]+Math.sin(b)*len];
        const e=[k[0]+Math.cos(b+(rs()-.5)*.6)*len*.72,0,k[2]+Math.sin(b+(rs()-.5)*.6)*len*.72];
        strip(p,k,w*.42,w*.25,true);strip(k,e,w*.25,.0004,true);
      }
      p=q;
    }
  }
  // Offset, broken rings, not a perfect polygon. The center is paint above
  // the unchanged floor; explicit raised cross-sections carry the depth cue.
  const rings=[],sides=21+(variant%3);
  for(let j=0;j<sides;j++){
    const a=(j+(rs()-.5)*.37)*6.283/sides;
    const t=rs(),r=(.44+rs()*.15)*(1.+.19*Math.cos(3*a+rotation)+.10*Math.sin(5*a));
    const raw=[
      pt(a,r*.19,.003),pt(a,r*.51,.005+rs()*.002),
      pt(a,r*.75,.012+rs()*.010),pt(a,r*.91,.036+t*.052),
      pt(a,r*1.06,.014+t*.022),pt(a,r*1.38,.0004),
    ];
    // Longer on the impact axis. The caller rotates the pooled mesh accordingly.
    for(const [i,v] of raw.entries()){v[2]*=1.1+v[0]*.46;v[0]+=(i>1?.11:.02)*r;}
    rings.push(raw);
  }
  function top(a,b,c,aa,bb,cc,fa=1,fb=1,fc=1){
    add(terrain,a,b,c);for(const val of [aa,bb,cc])colors.push(val,val,val);feather.push(fa,fb,fc);
  }
  for(let j=0;j<sides;j++){
    const a=rings[j],b=rings[(j+1)%sides];
    const regrain=.73+rs()*.32, defect=j%4===1?.78:1;
    const shades=[.31,.37*regrain,.49*regrain,.90*regrain, .68*defect,.81], alpha=[.83,.88,.95,1,.94,0];
    top([0,.002,0],a[0],b[0],.25,.31,.30);
    for(let k=0;k<5;k++){
      if(k===4&&j%6===2)continue;
      top(a[k],a[k+1],b[k],shades[k],shades[k+1],shades[k]*.95,alpha[k],alpha[k+1],alpha[k]);
      top(a[k+1],b[k],b[k+1],shades[k+1]*.92,shades[k]*.99,shades[k+1],alpha[k+1],alpha[k],alpha[k+1]);
    }
  }
  const surface=make(terrain,colors);surface.setAttribute('feather',new T.Float32BufferAttribute(feather,1));
  return {cracks:make(cracks,crackDepth),glints:make(glints),terrain:surface};
}

// One shared shader variant for the sculpted rim, shaded fracture interiors,
// deterministic weathering/abrasion and feathered contact into intact floor.
export function groundReliefMaterial(){
 const m=new T.MeshBasicMaterial({transparent:true,side:T.DoubleSide,vertexColors:true,depthWrite:false});
 m.onBeforeCompile=shader=>{
   shader.vertexShader=shader.vertexShader.replace('#include <common>',
      '#include <common>\nattribute float feather; varying vec3 vRiftGround; varying float vRiftFeather;')
    .replace('#include <begin_vertex>','#include <begin_vertex>\nvRiftGround=position;vRiftFeather=feather;');
   shader.fragmentShader=shader.fragmentShader.replace('#include <common>',
      '#include <common>\nvarying vec3 vRiftGround; varying float vRiftFeather;')
    .replace('#include <color_fragment>',`#include <color_fragment>
      vec2 p=vRiftGround.xz;
      float stratum=sin(dot(p,vec2(51.7,40.2))+sin(p.x*23.0)*.4+sin(p.y*18.0)*.6);
      float grain=sin(dot(p,vec2(337.0,218.0)))*sin(dot(p,vec2(-209.0,297.0)));
      float cut=1.0-smoothstep(-.40,.23,stratum);
      float lip=smoothstep(.025,.074,vRiftGround.y);
      diffuseColor.rgb *= .91 + grain*.055 - cut*.14 + lip*.20;
      diffuseColor.a *= smoothstep(0.,.91,vRiftFeather+grain*.035);
      `);
 };
 m.customProgramCacheKey=()=> 'rift-10d-ground-relief';
 return m;
}

// One pooled draw for material-dependent puffs; no sprites, post stack or depth reads.
export function groundDustPool(max=144){
  const g=new T.BufferGeometry();
  for(const [k,n] of [['position',3],['vTint',3],['dust',2]])g.setAttribute(k,new T.BufferAttribute(new Float32Array(max*n),n).setUsage(T.DynamicDrawUsage));
  g.setDrawRange(0,0);
  const shader=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{resolution:{value:1}},
    vertexShader:`uniform float resolution; attribute vec3 vTint; attribute vec2 dust; varying vec4 outDust;
    void main(){vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;
      gl_PointSize=clamp(resolution*projectionMatrix[1][1]*dust.x/max(0.2,-p.z),1.,96.);
      outDust=vec4(vTint,dust.y);}`,
    fragmentShader:`varying vec4 outDust;
      void main(){vec2 uv=gl_PointCoord*2.-1.;float f=length(uv*vec2(.96,1.16));
      float c=length((uv+vec2(.17,-.05))*vec2(1.33,1.16));
      float breakup=.74+.18*sin(8.*uv.x+6.*uv.y)*sin(10.*uv.x-7.*uv.y);
      float lobes=.67*(1.-smoothstep(.08,1.,f))+.33*(1.-smoothstep(.02,.83,c));
      gl_FragColor=vec4(outDust.rgb,outDust.a*lobes*breakup);
      #include <colorspace_fragment>
      }`});
  const o=new T.Points(g,shader);o.name='Surface dust pool';o.frustumCulled=false;
  const size=new T.Vector2();o.onBeforeRender=renderer=>{shader.uniforms.resolution.value=renderer.getDrawingBufferSize(size).y;};
  return o;
}
