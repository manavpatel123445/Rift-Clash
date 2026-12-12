import * as T from 'three';
import {ElementCast} from './elements.js';
import {Shuriken,WindVortex} from './ultimate-wind.js';

export const WIND='rasenshuriken';
const clamp=T.MathUtils.clamp;
const K=n=>n.toLowerCase().replace(/[^a-z0-9]/g,'');
const V=()=>new T.Vector3(),Q=()=>new T.Quaternion(),Y=new T.Vector3(0,1,0);
function smooth(x){x=clamp(x,0,1);return x*x*(3-2*x);}
const window=(f,a,b)=>smooth((f-a)/(b-a));
const poses=new WeakMap();
function rig(actor){
 let p=poses.get(actor);
 if(!p||p.source!==actor.bones){
  const bone=(...names)=>actor.bones?.find(b=>names.includes(K(b.name)));
  p={source:actor.bones,R:[bone('upperarmr'),bone('forearmr'),bone('handr')],
   L:[bone('upperarml'),bone('forearml'),bone('handl')],chest:bone('chest','spine002','spine001'),
   reach:V(),elbow:V(),support:V(),supportElbow:V(),origin:V(),arm:V(),goal:V(),side:V(),
   rootQuat:Q(),old:Q(),swing:Q(),current:Q(),parentQuat:Q(),roll:Q()
  };
  poses.set(actor,p);
 }
 return p;
}
function turn(p,joint,next,to,a){
 if(!joint||!joint.parent||!next||a<=.001)return;
 joint.getWorldPosition(p.origin);
 next.getWorldPosition(p.arm).sub(p.origin);
 p.goal.copy(to).sub(p.origin);
 if(p.arm.lengthSq()<1e-7||p.goal.lengthSq()<1e-7)return;
 p.old.copy(joint.quaternion);
 p.swing.setFromUnitVectors(p.arm.normalize(),p.goal.normalize());
 joint.getWorldQuaternion(p.current).premultiply(p.swing);
 joint.parent.getWorldQuaternion(p.parentQuat).invert().multiply(p.current);
 joint.quaternion.copy(p.old.slerp(p.parentQuat,a));
 joint.updateMatrixWorld(true);
}
// Runtime presentation only. This arm/chest retarget does not move the root,
// alter the collision capsule or change the selected opponent.
export function windChargePose(actor,progress,out=V(),{weight=1,settle=0}={}){
 const root=actor?.root;if(!root)return out.set(0,0,0);
 const f=clamp(progress,0,1),p=rig(actor),[upper,fore,hand]=p.R,[leftUpper,leftFore,left]=p.L;
 const gather=window(f,.075,.30),raise=window(f,.28,.62),throwing=window(f,.72,.99);
 const hold=raise*(1-.36*throwing);
 const coil=window(f,.12,.54)*(1-throwing);
 const load=window(f,.065,.39)*clamp(weight,0,1),push=window(f,.68,1);
 if(p.chest?.parent&&load>.001){
  root.getWorldQuaternion(p.rootQuat);
  p.side.set(1,0,0).applyQuaternion(p.rootQuat);
  p.swing.setFromAxisAngle(Y,-.15*coil+.19*throwing);
  p.roll.setFromAxisAngle(p.side,.08*gather-.16*hold+.18*push);
  p.chest.getWorldQuaternion(p.current).premultiply(p.swing).premultiply(p.roll);
  p.chest.parent.getWorldQuaternion(p.parentQuat).invert().multiply(p.current);
  p.chest.quaternion.slerp(p.parentQuat,load);p.chest.updateMatrixWorld(true);
 }
 // First bring both hands together below eye level, then lift the lead palm
 // on a curved path. The off hand lowers before the lead arm whips forward.
 root.localToWorld(p.reach.set(-.20+.13*gather-.13*raise+.10*throwing,1.20+.77*raise-.26*throwing-.16*settle,.25-.33*raise+.62*throwing-.14*settle));
 root.localToWorld(p.elbow.set(-.39-.07*raise+.11*throwing,1.35+.22*raise-.13*throwing,.10-.23*raise+.34*throwing));
 root.localToWorld(p.support.set(.00-.15*gather+.09*raise+.22*throwing,1.24+.26*raise-.28*throwing,.34-.06*raise-.23*throwing));
 root.localToWorld(p.supportElbow.set(.41,1.14+.15*raise-.11*throwing,.10-.12*throwing));
 turn(p,upper,fore,p.elbow,.97*load);turn(p,fore,hand,p.reach,.97*load);
 turn(p,leftUpper,leftFore,p.supportElbow,.81*load*(1-.34*throwing));
 turn(p,leftFore,left,p.support,.89*load*(1-.39*throwing));
 if(hand){hand.getWorldPosition(out);out.y+=.105*load;return out;}
 return out.copy(p.reach);
}

// Optional integration hook; blend back to the source clip instead of snapping
// the rig to a neutral arm pose after the projectile has left the hand.
export function windFollowThroughPose(actor,seconds,out=V()){
 const age=clamp(seconds,0,.21);
 return windChargePose(actor,1,out,{weight:1-window(age,.012,.19),settle:window(age,0,.145)});
}

// A split, slightly dished turbine silhouette. Separate pressure filaments
// sit above the deep-blue loaded edges instead of whitening the whole disk.
function bladeLayer(halo=false){
 const positions=[],uv=[],indices=[],n=32;
 for(let blade=0;blade<4;blade++){
  const base=positions.length/3,a0=blade*Math.PI*.5;
  for(let i=0;i<=n;i++){
   const u=i/n,S=Math.sin(Math.PI*u);
   const center=a0+.07+.90*u*u-.10*u;
   const width=(halo?.22:.68)*Math.pow(Math.max(0,S),.79)*(1-.25*u);
   const radius=.195+(halo?1.21:1.03)*u;
   for(let j=0;j<=2;j++){
    const z=j*.5,d=z-.5,w=radius+d*.045*S,theta=center+width*d+(halo?.25:0)*S;
    positions.push(w*Math.cos(theta),.055*Math.sin(u*3.3)+d*.14*S+(halo?.028:0),w*Math.sin(theta));
    uv.push(u,z);
    if(i<n&&j<2){const a=base+i*3+j;indices.push(a,a+3,a+1,a+1,a+3,a+4);}
   }
  }
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);return g;
}
function turbineMaterial(halo=false){
 return new T.ShaderMaterial({
  side:T.DoubleSide,transparent:true,depthWrite:false,toneMapped:false,
  blending:halo?T.AdditiveBlending:T.NormalBlending,
  uniforms:{clock:{value:0},opacity:{value:1},halo:{value:halo?1:0}},
  vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`varying vec2 v;uniform float clock,opacity,halo;
    void main(){
     float u=v.x;
     float middle=max(0.,1.-abs(v.y*2.-1.));
     float beat=.5+.5*sin(u*33.-clock*22.+sin(v.y*19.+u*5.)*1.3);
     float root=smoothstep(.025,.24,u),tip=1.-smoothstep(.82,1.,u);
     float contour=pow(middle,.33);
     float stripe=smoothstep(.68,.93,beat)*smoothstep(.1,.45,middle);
     vec3 ink=mix(vec3(.095,.41,.94),vec3(.76,.96,1.),smoothstep(.03,.82,middle));
     ink=mix(ink,vec3(.95,.99,1.),stripe*.68);
     float a=opacity*root*tip*contour*(.71+.29*beat);
     if(halo>.5){
      ink=mix(vec3(.14,.49,1.),vec3(.60,.91,1.),beat);
      a*=pow(middle,2.2)*.58;
     }
     gl_FragColor=vec4(ink,a);
    }`
 });
}
function gustGround(scene){
 const material=new T.ShaderMaterial({transparent:true,depthWrite:false,toneMapped:false,side:T.DoubleSide,blending:T.AdditiveBlending,
  uniforms:{opacity:{value:0},clock:{value:0}},
  vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`varying vec2 v; uniform float opacity,clock;
   void main(){
    vec2 p=2.*v-1.;float r=length(p),a=atan(p.y,p.x);
    float feather=smoothstep(.62,.74,r)*(1.-smoothstep(.83,1.,r));
    float wake=.36+.64*pow(.5+.5*sin(a*8.+clock*7.),.65);
    gl_FragColor=vec4(mix(vec3(.35,.63,1.),vec3(.92,.98,1.),feather),opacity*feather*wake);
   }`
 });
 const m=new T.Mesh(new T.PlaneGeometry(2,2),material);
 m.rotation.x=-Math.PI*.5;m.visible=false;m.renderOrder=4;m.name='Rasenshuriken | layered pressure front';scene.add(m);return m;
}
export class PlayableWind extends ElementCast{
 constructor(d,options={}){
  // The inherited fixed-substep trace owns the actual contact. This skin just
  // renders the in-hand vortex blades, pressure release and confirmed aftermath.
  super({scene:null},{...options,element:'wind',gain:options.gain??1});
  this.d=d;this.actor=options.actor;
  this.profile={...this.profile,id:WIND,color:0xb5e9ff,speed:12,radius:.175,ttl:.84,releaseSfx:'release',impactSfx:'wind'};
  this.art={...this.art,decay:.96,releaseSpread:.88,wake:.17};
  this.blades=new Shuriken(d.scene);this.vortex=new WindVortex(d.scene);this.contactKind=null;
  this.pressure=gustGround(d.scene);
  const original=this.blades.spin.children.find(mesh=>mesh.material===this.blades.surface);
  if(original){original.removeFromParent();original.geometry.dispose();original.material.dispose();}
  const surface=turbineMaterial();
  surface.uniforms.t=surface.uniforms.clock;
  this.blades.surface=surface;
  this.turbine=new T.Mesh(bladeLayer(),surface);this.turbine.renderOrder=6;this.blades.spin.add(this.turbine);
  this.filaments=new T.Mesh(bladeLayer(true),turbineMaterial(true));this.filaments.renderOrder=7;this.blades.spin.add(this.filaments);
  this.shape={group:this.blades.group};
  this.markAbove=V();
  this.onContact=(p,contact,cast)=>{
   this.contactKind=contact.outcome;
   options.onContact?.(p,contact,cast);
   if(this.goodContact()&&d.settings?.enabled!==false){
    d.vfx.emit('wind',p,{color:0xe4f7ff,scale:.79,intensity:.77,radius:.54,direction:this.dir,ground:false});
    if(!options.onContact)this.burst();
   }
  };
 }
 goodContact(){return ['hit','wall','prop'].includes(this.contactKind);}
 release(p,direction){
  const launched=super.release(p,direction);
  if(launched&&this.d.settings?.enabled!==false){
   this.markAbove.copy(p).addScaledVector(this.dir,.24);
   this.d.vfx.emit('wind',this.markAbove,{color:0xe1f4ff,scale:.49,intensity:.71,radius:.37,direction:this.dir,ground:false});
   this.d.vfx.trail(this.id+'-shear',p,{style:'special',color:0xebf8ff,width:.18,life:.18,intensity:1.05});
  }
  return launched;
 }
 show(phase,age,intensity){
  const fx=this.d.settings?.enabled!==false,tier=this.d.settings?.tier??'High';
  const active=phase==='release'||phase==='travel';
  const held=phase==='charge';
  let size=active?.94+.16*Math.exp(-age*9):held?.85*Math.pow(intensity,.71):phase==='prepare'?.034:phase==='dissipate'?.37*Math.max(0,1-age/.27):0;
  if(phase==='impact'&&age<.10&&this.goodContact())size=.41*(1-age/.10);
  const clock=this.clock+(held?0:age);
  this.blades.step(this.p,size,clock,tier,active,fx);
  if(this.blades.group.visible){
   // Crosswise at first, then bank forward as the disk leaves Naruto's hand.
   const amount=held?smooth(intensity):1;
   const actorYaw=this.actor?.root?.rotation.y??0, yaw=active?Math.atan2(this.dir.x,this.dir.z):actorYaw;
   this.blades.group.rotation.set(active?.51+.61*Math.min(age*5,1):.30+.17*amount,yaw,active?-.93+.28*Math.min(age*5,1):-1.16+.16*amount);
   this.blades.spin.rotation.y=clock*(active?26:16);
   this.filaments.visible=tier!=='Distant';
   this.filaments.material.uniforms.clock.value=clock;
   this.filaments.material.uniforms.opacity.value=held?.55+.38*amount:.87;
   this.blades.surface.uniforms.opacity.value*=held?.50+.50*amount:1;
   this.blades.rings.forEach((r,i)=>{r.material.opacity=(tier==='Ultra'?.52:.43)*(i===0?1:.72)*(.42+.58*amount);});
  }
  const impact=phase==='impact'&&this.goodContact()&&fx;
  this.vortex.step(this.p,impact?age*1.28:0,tier,impact);
  this.pressure.visible=impact&&age>=.012&&age<.54&&tier!=='Distant';
  if(this.pressure.visible){
   this.pressure.position.set(this.p.x,-.003,this.p.z);
   const span=.26+1.71*window(age,0,.49);
   this.pressure.scale.set(span,span,1);
   this.pressure.rotation.z=age*3.6;
   this.pressure.material.uniforms.clock.value=age;
   this.pressure.material.uniforms.opacity.value=(1-window(age,.10,.52))*.69;
  }
  if(this.vortex.mesh.visible){
   const spread=.73+.15*window(age,0,.38);this.vortex.mesh.scale.x*=spread;this.vortex.mesh.scale.z*=spread;
  }
 }
 dispose(){
  this.blades?.dispose();this.vortex?.dispose();
  if(this.pressure){this.pressure.removeFromParent();this.pressure.geometry.dispose();this.pressure.material.dispose();this.pressure=null;}
  this.blades=null;this.vortex=null;this.shape=null;
 }
}

