import * as T from 'three';
const LAYER=6;
const useIsolatedMask=new URLSearchParams(location.search).get('perfBudget')!=='0';
export class PresentationPasses{
 constructor(renderer,scene,camera,roots=[]){
  Object.assign(this,{renderer,scene,camera,roots});this.mode='direct';this.draws=0;
  const make=()=>new T.WebGLRenderTarget(1,1,{minFilter:T.LinearFilter,magFilter:T.LinearFilter,depthBuffer:true});
  this.base=make();this.glow=make();
  // The mask view reads only the already-updated VFX roots. It never reparents
  // them, changes camera layers, or traverses the animated fighters/arena.
  this.maskScene=new T.Scene();this.maskScene.matrixWorldAutoUpdate=false;
  this.maskScene.children=roots;
  this.black=new T.Color(0x000000);this.oldClear=new T.Color();
  this.screen=new T.Scene();this.ortho=new T.OrthographicCamera(-1,1,1,-1,0,1);
  this.material=new T.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{
   beauty:{value:this.base.texture},glowMask:{value:this.glow.texture},pixel:{value:new T.Vector2(.001,.002)},center:{value:new T.Vector2(.5,.5)},
   blur:{value:0},distort:{value:0},cinema:{value:0},
  },vertexShader:`varying vec2 p;void main(){p=uv;gl_Position=vec4(position.xy,0.,1.);}`,
  fragmentShader:`varying vec2 p;uniform sampler2D beauty,glowMask;uniform vec2 pixel,center;uniform float blur,distort,cinema;
   vec3 s(vec2 q){vec3 c=texture2D(glowMask,q).rgb;return c*smoothstep(.21,.72,max(max(c.r,c.g),c.b));}
   void main(){vec2 k=p-center;float r=length(k);vec2 q=p+k*distort*(1.-smoothstep(0.,.67,r))*sin(r*31.-1.6)*6.;
   vec3 c=texture2D(beauty,q).rgb;
   if(blur>.0){vec2 a=pixel*2.1,b=pixel*4.8;vec3 h=s(p)*.12;
    h+=(s(p+vec2(a.x,0.))+s(p-vec2(a.x,0.))+s(p+vec2(0.,a.y))+s(p-vec2(0.,a.y)))*.13;
    h+=(s(p+b)+s(p-b)+s(p+vec2(b.x,-b.y))+s(p+vec2(-b.x,b.y)))*.09;
    c+=h*blur;}
   if(cinema>.5){
    float l=dot(c,vec3(.2126,.7152,.0722));
    float dist=length((p-.5)*vec2(1.06,.86));
    c=mix(vec3(l),c,1.15);
    c=max(vec3(0.),(c-.08)*1.065+.071);
    c*=1.-.41*smoothstep(.12,.62,dist);
    c*=mix(.81,.984,smoothstep(.15,.69,max(max(c.r,c.g),c.b)));
    c=mix(c,vec3(.008,.004,.009),1.-smoothstep(.040,.041,min(p.y,1.-p.y)));
   }
   gl_FragColor=vec4(c,1.);
   #include <colorspace_fragment>
  }`});
  const screen=new T.Mesh(new T.PlaneGeometry(2,2),this.material);screen.frustumCulled=false;this.screen.add(screen);
 }
 draw({tier,enabled,glow,distortion,center,cinema=0}){
  const r=this.renderer,cam=this.camera,sc=this.scene;const useGlow=enabled&&glow&&tier!=='Distant'&&this.roots.length>0;
  const useWarp=enabled&&distortion>.001;
  if(!useGlow&&!useWarp&&!cinema){this.mode='direct';this.draws=1;r.render(sc,cam);return;}
  this.mode=cinema?'cutscene grade':useGlow?'effects-only bloom':'radial screen distortion';this.draws=useGlow?3:2;
  const w=r.domElement.width,h=r.domElement.height,ratio=tier==='Ultra'?.50:.33;
  if(this.base.width!==w||this.base.height!==h)this.base.setSize(w,h);
  if(useGlow&&(this.glow.width!==Math.ceil(w*ratio)||this.glow.height!==Math.ceil(h*ratio)))this.glow.setSize(Math.ceil(w*ratio),Math.ceil(h*ratio));
  const u=this.material.uniforms;u.cinema.value=cinema;u.blur.value=useGlow?(tier==='Ultra'?.30:.23):0;u.distort.value=useWarp?distortion:0;u.center.value.copy(center);u.pixel.value.set(1/this.glow.width,1/this.glow.height);
  const originalTarget=r.getRenderTarget();
  r.setRenderTarget(this.base);r.render(sc,cam);
  if(useGlow&&useIsolatedMask){
    r.getClearColor(this.oldClear);const oldAlpha=r.getClearAlpha();
    try{r.setClearColor(this.black,0);r.setRenderTarget(this.glow);r.render(this.maskScene,cam);}
    finally{r.setClearColor(this.oldClear,oldAlpha);r.setRenderTarget(originalTarget);}
  }
  if(useGlow&&!useIsolatedMask){
   // The mask receives registered effects only. The local soft halo can leak around silhouettes.
   const background=sc.background;sc.background=null;
   const mask=cam.layers.mask;cam.layers.set(LAYER);
   const changed=[];
   for(const root of this.roots)root.traverse(o=>{
    if(!o.visible||!(o.isMesh||o.isPoints||o.isLine))return;
    if(!o.layers.isEnabled(LAYER)){o.layers.enable(LAYER);changed.push(o);}
   });
   const previous=r.getClearAlpha();r.setClearAlpha(0);r.setRenderTarget(this.glow);
   try{r.render(sc,cam);}finally{for(const o of changed)o.layers.disable(LAYER);cam.layers.mask=mask;sc.background=background;r.setClearAlpha(previous);}
  }
  r.setRenderTarget(originalTarget);r.render(this.screen,this.ortho);
 }
 stats(){return {mode:this.mode,passes:this.draws,bloomWidth:this.glow.width,bloomHeight:this.glow.height,distortionQuality:'radial refraction; no material re-render',outlineCostIncludedInRender:true,isolatedMask:useIsolatedMask};}
}
