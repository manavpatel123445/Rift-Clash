import * as T from 'three';
const sat=x=>T.MathUtils.clamp(x,0,1),s=x=>{x=sat(x);return x*x*(3-2*x);};
export class KuramaCamera{
 constructor(take){this.take=take;this.aim=new T.Vector3();this.pos=new T.Vector3();this.project=new T.Vector3();this.eyeAt=new T.Vector3();this.records=new Set();}
 step(c,aspect){
  const f=this.take, raw=f.last,t=raw-(f.prologue??0),a=f.attacker?.root?.position??{x:0,y:0,z:-.42},b=f.defender?.root?.position??{x:0,y:0,z:2.36},
    pin=f.contactAt===undefined?-5:raw-f.contactAt, after=f.blastAt===undefined?-5:raw-f.blastAt;
  let name, fov, roll=0;
  if(t<0){
   if(raw<.78){
    const u=s(raw/.78);name='Resolve';this.pos.set(a.x+1.45-.48*u,1.22+.13*u,a.z+1.68-.4*u);
    this.aim.set(a.x,1.08+.27*u,a.z+.055);fov=39-7*u;
   }else if(raw<1.36){
    const u=s((raw-.78)/.58);name='Eyes';
    this.eyeBone??=f.attacker?.bones?.find(o=>/^head$/i.test(o.name));
    if(this.eyeBone)this.eyeAt.setFromMatrixPosition(this.eyeBone.matrixWorld).add(this.eyeAdjust??=new T.Vector3(0,.08,.078));
    else this.eyeAt.set(a.x+.02,1.52,a.z+.09);
    this.aim.copy(this.eyeAt);this.pos.copy(this.eyeAt).add(this.eyePush??=new T.Vector3(.31,.052,.67));fov=29-2*u;roll=.025;
   }else if(raw<2.93){
    const u=s((raw-1.36)/1.57);name='Manifest';
    this.pos.set(a.x+3.2+3.35*u,1.14+.66*u,a.z+2.9+1.14*u);
    this.aim.set(a.x-.17,1.28+1.04*u,a.z-.58-1.27*u);fov=54+3*u;
   }else if(raw<3.72){
    const u=s((raw-2.93)/.79);name='Roar';
    this.pos.set(a.x+3.35-.27*u,1.75+.16*u,a.z+2.72-.22*u);
    this.aim.set(a.x-.18,2.58+.19*u,a.z-.37+.09*u);fov=41-2*u;roll=.033*(1-u);
   }else{
    const u=s((raw-3.72)/.63);name='Nine tails';
    this.pos.set(a.x+6.3-.51*u,1.99+.31*u,a.z+3.0-.23*u);
    this.aim.set(a.x-.36,2.05+.26*u,a.z-1.81);fov=58-2*u;
   }
  }else if(t<1.12){
   const q=s(t/1.12);name='Gather';
   this.pos.set(a.x+3.78-.52*q,2.65+.10*q,a.z+2.35-.26*q);
   this.aim.set(a.x-.03,2.51-.18*q,a.z-.25+.28*q);fov=44-7*q;
  }else if(t<1.79){
   const q=s((t-1.34)/.45);
   name='Compression';this.pos.set(a.x+3.95-.36*q,2.64+.08*q,a.z+1.78-.18*q);
   this.aim.set(a.x-.02,2.28-.18*q,a.z-.53+.40*q);fov=43-3*q;
  }else if(pin<0){
   const q=s((t-1.79)/.29);
   const travel=f.cast?.phase==='travel'?f.cast.p:null;
   name=travel?'Tracking':'Release';
   this.pos.set(4.29+q*.53,2.51-.11*q,.79+q*.28);
   this.aim.set(-.10,1.46+.11*q,1.03+.44*q);
   if(travel){this.aim.lerp(travel,.55);this.pos.z+=q*.72;}
   fov=46+2*q;
  }else if(after<.026){
   const q=s(pin/.144);
   name='Contact';this.pos.set(b.x+1.89,1.78+.16*q,b.z-.96+.20*q);
   this.aim.set(b.x-.17,1.12+.17*q+(f.height??0)*.51,b.z-.14);fov=53;roll=.06*s(pin/.07);
  }else if(raw>8.63){
   const q=s((raw-8.63)/1.37);name='Recovery';
   this.pos.set(a.x+3.76-.48*q,1.71+.14*q,a.z+2.58-.09*q);
   this.aim.set(a.x-.04,1.04+.13*q,a.z+.49-.24*q);fov=42-3*q;
  }else{
   const q=s(after/.57),slam=f.slamAt===undefined?0:s((raw-f.slamAt)/.65);
   name=slam>.02?'Aftermath':'Launch';
   this.pos.set(4.27+q*.98+slam*.42,2.13+.47*q+.14*slam,1.17+q*.63+slam*.25);
   this.aim.set(-.14,1.01+(f.height??0)*.27-.24*slam,1.96+(b.z-2.36)*.63-.38*slam);
   fov=46+2.6*q;roll=-.028*Math.exp(-Math.max(0,after-.075)*6.2)*(1-slam);
  }
  if(!this.records.has(name)){this.records.add(name);f.emit('camera-'+name.toLowerCase().replace(/\W+/g,'-'));}
  // Narrow layouts stay composed by widening the optical framing, not by cropping.
  fov=Math.min(71,fov+Math.max(0,1.48-aspect)*25);
  const pulse=(after>=0?Math.exp(-after*13):0),
    landing=f.slamAt!==undefined?Math.exp(-(raw-f.slamAt)*16):0;
  if(f.d.settings.enabled&&f.d.settings.shake){
   this.pos.x+=Math.sin(t*105)*(.048*pulse+.024*landing);
   this.pos.y+=Math.sin(t*149)*(.053*pulse+.030*landing);
  }
  c.position.copy(this.pos);c.fov=fov;c.aspect=aspect;c.lookAt(this.aim);c.rotateZ(roll);c.updateProjectionMatrix();c.updateMatrixWorld();
  f.d.distortion=f.d.settings.enabled&&f.d.settings.distortion?.013*pulse:0;
  if(pulse>.007){this.project.copy(f.point).project(c);f.d.screenCenter.set(.5+.5*this.project.x,.5+.5*this.project.y);}
 }
}
