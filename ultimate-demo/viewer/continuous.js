// Isolated reference implementation: deterministic review inputs, not game logic.
import {cleanName,remapGaitPhase} from './animation9d.js';
const TAU=Math.PI*2,H=1/120,clamp=(v,l,h)=>Math.max(l,Math.min(h,v)),mod=(v,n)=>((v%n)+n)%n;
const ease=x=>{x=clamp(x,0,1);return x*x*(3-2*x);};
const angle=x=>Math.atan2(Math.sin(x),Math.cos(x));
const rotate=(x,z,a)=>[x*Math.cos(a)+z*Math.sin(a),z*Math.cos(a)-x*Math.sin(a)];
const actions={
 comboC:{clips:['Combo C - Licensed Adaptation'],fixed:true,root:true,reviewCombo:true,exitTail:.205},
 comboB:{clips:['Combo B'],fixed:true,root:true,reviewCombo:true,exitTail:.25},
 comboA:{clips:['Combo A'],fixed:true,root:true,reviewCombo:true,exitTail:.25},
 jab:{clips:['Punch Left','Jab'],chain:'cross'},cross:{clips:['Punch Right','Cross'],chain:'roundhouse'},
 roundhouse:{clips:['Roundhouse Kick'],heavy:true},heavy:{clips:['Heavy Punch'],heavy:true},
 uppercut:{clips:['Uppercut'],heavy:true},frontKick:{clips:['Front Kick'],heavy:true},
 sideKick:{clips:['Side Kick'],heavy:true},spinningKick:{clips:['Spinning Kick','Heavy Kick'],heavy:true},
 parry:{clips:['Parry','Block'],fixed:true}, launcher:{clips:['Launcher','Uppercut'],heavy:true},
 dodge:{clips:['Dodge'],fixed:true,root:true,mobility:true},
 dash:{clips:['Dash Forward','Dodge'],fixed:true,root:true,mobility:true},
 jump:{clips:['Jump'],fixed:true,air:true,root:true,mobility:true},
 doubleJump:{clips:['Double Jump','Jump'],fixed:true,air:true,root:true,mobility:true},
 aerialDodge:{clips:['Aerial Dodge Forward','Dodge'],fixed:true,air:true,root:true,mobility:true},
 aerialAttack:{clips:['Aerial Attack','Front Kick'],fixed:true,air:true}, fall:{clips:['Fall'],fixed:true,air:true},
 land:{clips:['Landing'],fixed:true}, block:{clips:['Block'],fixed:true}, hit:{clips:['Hit React'],fixed:true,root:true,priority:true},
 knockback:{clips:['Knockback'],fixed:true,root:true,priority:true},
 knockdown:{clips:['Knockdown','Knockback'],fixed:true,root:true,priority:true}, getUp:{clips:['Get Up','Recovery'],fixed:true},
 recovery:{clips:['Recovery','Combat Idle'],fixed:true},charge:{clips:['Rasengan Charge'],fixed:true,root:true,heavy:true}
};
export const supportedInputs=()=>Object.keys(actions);
const laneNames=[
 ['Walk','Run','Sprint'],['Walk Forward Right','Strafe Right','Walk'],['Strafe Right','Walk'],
 ['Walk Backward Right','Strafe Right','Walk Backward'],['Walk Backward','Walk'],
 ['Walk Backward Left','Strafe Left','Walk Backward'],['Strafe Left','Walk'],['Walk Forward Left','Strafe Left','Walk']
];
const directions=['Forward','Right','Backward','Left'];
const normalized=(x,z)=>{const n=Math.hypot(x,z);return n>1?[x/n,z/n]:[x,z];};
const slug=s=>s.replace(/[^a-z0-9]/gi,'').toLowerCase();
const number=(v,fallback=0)=>Number.isFinite(Number(v))?Number(v):fallback;

function event(time,type,data={}){return {time,type,data};}
const I=(t,forward=0,strafe=0,gait='run',turn=0,guard=false)=>event(t,'intent',{forward,strafe,gait,turn,guard});
const A=(t,name)=>event(t,'action',{name});
const replays={
 blockAttack:{label:'Block → buffered jab → combat idle',duration:3.55,events:[I(0,0,0,'run',0,true),A(.35,'block'),A(.95,'jab')]},
 jumpAerial:{label:'Jump → aerial attack → landing → combat idle',duration:5.25,events:[I(0,0,0,'run',0,true),A(.38,'jump'),A(.94,'aerialAttack')]},
 attackRun:{label:'Grounded jab → running → brake',duration:4.35,events:[I(0,0,0,'run',0,true),A(.44,'jab'),I(.81,1,0,'run'),I(3.16)]},
 comboRepeat:{label:'Lead C twice → combat idle',duration:6.15,events:[I(0),A(.32,'comboC'),A(2.225,'comboC')]},
 runAttack:{label:'Running → left jab → right cross',duration:4.65,events:[I(0),I(.32,1,0,'run'),I(1.48),A(1.52,'jab'),A(1.83,'cross')]},
 dodgeAttack:{label:'Dodge → front jab → recovery',duration:4.05,events:[I(0,0,0,'run',0,true),A(.4,'dodge'),I(1.2),A(1.23,'jab')]},
 gaitRun:{label:'Athletic run with live acceleration and braking',duration:4.65,events:[I(0),I(.32,1,0,'run'),I(3.42)]},
 gaitSprint:{label:'Ninja sprint with live acceleration and braking',duration:4.65,events:[I(0),I(.32,1,0,'sprint'),I(3.42)]},
 comboIdle:{label:'Lead C → combat idle',duration:4.45,events:[I(0),A(.32,'comboC')]},
 comboChain:{label:'Lead C → B → combat idle',duration:7.00,events:[I(0),A(.32,'comboC'),A(2.225,'comboB')]},
 comboRun:{label:'Lead C → running → combat idle',duration:5.35,events:[I(0),A(.32,'comboC'),I(2.18,1,0,'run'),I(4.10)]},
 comboDodge:{label:'Lead C → dodge → combat idle',duration:4.85,events:[I(0),A(.32,'comboC'),A(2.21,'dodge')]},
 comboBlock:{label:'Lead C → guard block → combat idle',duration:4.65,events:[I(0),A(.32,'comboC'),A(2.20,'block')]},
 comboAttack:{label:'Lead C → right cross → combat idle',duration:4.65,events:[I(0),A(.32,'comboC'),A(2.20,'cross')]},
 comboAIdle:{label:'Alternative A → combat idle',duration:4.45,events:[I(0),A(.32,'comboA')]},
 comboBIdle:{label:'Backup B → combat idle',duration:4.85,events:[I(0),A(.32,'comboB')]},
 locomotion:{label:'Idle, graded speed, strafe, diagonal, reverse, turn and stop',duration:13.0,events:[
  I(0),I(.8,.65,0,'walk'),I(2.0,1,0,'run'),I(3.2,1,0,'sprint'),I(4.6,.5,.8,'run'),
  I(5.8,0,1,'run'),I(6.9,-.7,.7,'walk'),I(8,-1,0,'run'),I(9.3,0,-1,'run',.30),I(10.7,.6,0,'run',-.33),I(11.5)
 ]},
 combat:{label:'Moving guard, parry, buffered jab/cross/kick and recovery',duration:13.65,events:[
  I(0,0,0,'run',0,true),I(.7,.6,.35,'run',0,true),A(1.8,'parry'),I(2.55,.80,.30,'run'),
  A(3.43,'jab'),A(3.68,'cross'),A(4.20,'roundhouse'),I(5.70,0,0,'run',0,true),
  I(6.10,.18,-.8,'run'),A(6.40,'sideKick'),I(7.94),A(8.38,'spinningKick'),A(10.72,'heavy'),
  I(12.60,.58,0,'run'),I(13.17)
 ]},
 air:{label:'Run, jump, double jump, aerial dodge, falling attack and landing',duration:14.65,events:[
  I(0,1,0,'run'),A(1.05,'jump'),A(1.65,'doubleJump'),I(2.01,0,1,'run'),A(2.05,'aerialDodge'),
  A(2.55,'aerialAttack'),I(3.55),I(4.86,-.75,0,'run'),A(5.52,'dash'),I(6.70,1,0,'run'),A(7.32,'jump'),
  A(7.77,'aerialAttack'),I(8.75),A(10.82,'launcher'),A(12.66,'hit')
 ]},
 rapid:{label:'Rapid requests, interruption priority, knockdown and get up',duration:11.2,events:[
  I(0,.75,0,'run'),A(.9,'jab'),A(.93,'roundhouse'),A(1.06,'cross'),A(1.17,'cross'),A(1.24,'dodge'),
  A(1.35,'hit'),A(1.36,'knockback'),A(1.63,'jab'),I(2.02,0,-1),A(2.2,'dodge'),I(3.2,1,0),
  A(3.35,'charge'),A(3.39,'heavy'),A(3.85,'knockdown'),I(4.2),A(4.22,'getUp'),A(6.4,'heavy'),A(6.6,'hit'),
  A(7.4,'jab'),A(7.64,'cross'),A(8.18,'roundhouse'),I(9.1,-.6,0),I(10.2)
 ]},
 charge:{label:'Moving entry, held root, charge release and resumed gait',duration:8.9,events:[
  I(0,.7,.3,'run'),I(1.35,0),A(1.58,'charge'),I(3,1,0,'run'),I(5.9,.25,-.7,'run'),I(7.7)
 ]}
};
export function controllerDemos(){return Object.entries(replays).map(([id,q])=>({id,label:q.label,duration:q.duration}));}
export function demoData(name){return replays[name]??null;}
export class MotionController{
 constructor(resolve,extras={}){
  this.resolve=resolve;this.extras=extras;this.infoCache=new Map();this.lanes=laneNames.map((names,i)=>{
   const candidates=names.map(resolve).filter(Boolean);
   return (i===0?candidates:[candidates[0]]).filter(Boolean).map(c=>this.info(c)).sort((a,b)=>a.speed-b.speed);
  });
  this.neutral=this.info(resolve('Neutral')??resolve('Combat Idle'));
  this.combatIdle=this.info(resolve('Combat Idle')??resolve('Neutral'));
  this.reset();
 }
 info(c){
  if(!c)return null;
  if(this.infoCache.has(c))return this.infoCache.get(c);
  const m=this.extras[c.name]??{},name=cleanName(c.name);
  const known={Walk:.429,Run:1.441,Sprint:2.441}[name];
  const speed=Math.max(0,number(m.treadmill_m_s,known??Math.hypot(number(m.preview_velocity_x),number(m.preview_velocity_y))));
  const root=c.tracks.find(t=>/(?:^|[_. :|-])pelvis\.position$/i.test(t.name))?.createInterpolant();
  const info={clip:c,name,meta:m,speed,duty:clamp(number(m.stance_fraction,.5),.05,.95),dutyR:clamp(number(m.stance_fraction_right,number(m.stance_fraction,.5)),.05,.95),root};this.infoCache.set(c,info);return info;
 }
 reset(){
  this.clock=0;this.accum=0;this.x=0;this.z=0;this.yaw=0;this.vx=0;this.vz=0;this.vturn=0;
  this.phase=0;this.phaseDuty=.5;this.phaseDutyR=.5;this.tread=0;this.action=null;this.outgoing=null;this.queue=null;
  this.recovery=0;this.guard=0;this.armed=0;this.readyUntil=0;this.airborne=false;this.knockedDown=false;this.airUsed=new Set();this.log=[];
  this.input={forward:0,strafe:0,turn:0,gait:'run',guard:false};this.feet={L:null,R:null};this.footLocks=true;
  this.stand=0;this.demo=null;this.eventIndex=0;this.tickCount=0;
 }
 fork(){
  // Immutable source clips, lane maps and interpolation caches are shared.
  // Dynamic controls, queues and contact records split only when targeted.
  const x=Object.assign(Object.create(MotionController.prototype),this);
  x.input={...this.input};x.action=this.action?{...this.action}:null;
  x.outgoing=this.outgoing?{...this.outgoing}:null;x.queue=this.queue?{...this.queue}:null;
  x.feet={L:this.feet.L?{...this.feet.L}:null,R:this.feet.R?{...this.feet.R}:null};
  x.airUsed=new Set(this.airUsed);x.log=this.log.map(e=>({...e}));return x;
 }
 setIntent(o={}){
  for(const k of ['forward','strafe','turn'])if(k in o)this.input[k]=clamp(number(o[k]),-1,1);
  if('gait'in o&&['walk','run','sprint','auto'].includes(o.gait))this.input.gait=o.gait;
  if('guard'in o)this.input.guard=!!o.guard;
  return {...this.input};
 }
 clipFor(name){
  const d=actions[name];if(!d)return null;
  let names=d.clips;
  if(['dash','aerialDodge','dodge'].includes(name)){
   const a=mod(Math.atan2(this.input.strafe,this.input.forward),TAU);
   const i=Math.hypot(this.input.strafe,this.input.forward)>.10?Math.round(a/(Math.PI*.5))%4:0;
   const prefix=name==='aerialDodge'?'Aerial Dodge':'Dash';
   if(name!=='dodge'||i!==0)names=[prefix+' '+directions[i],...names];
  }
  const c=names.map(this.resolve).find(Boolean);
  if(!c)return null;
  const info=this.info(c);
  const rootHint=info.meta.root_motion;
  const root=rootHint===false||typeof rootHint==="string"&&/^(none|in.place|inplace)$/i.test(rootHint)?false:d.root||!!rootHint;
  return {...info,id:name,cfg:{...d,root}};
 }
 push(name,status,detail=''){
  this.log.push({time:+this.clock.toFixed(4),action:name,status,detail});if(this.log.length>80)this.log.shift();
  return {name,status,detail};
 }
 trigger(n){
  let name=Object.keys(actions).find(k=>slug(k)===slug(n));
  if(!name&&['kick','attack','combo'].includes(n))name=n==='kick'?'roundhouse':n==='combo'?'comboC':'jab';
  const entry=this.clipFor(name);if(!entry)return this.push(n,'rejected','unknown or unavailable');
  const now=this.action, cfg=entry.cfg;
  if(now?.entry.id===name&&this.clock-now.started<.19)return this.push(name,'rejected','duplicate action');
  if(['doubleJump','aerialDodge','aerialAttack','fall'].includes(name)){
   if(!this.airborne)return this.push(name,'rejected','grounded');
   if(this.airUsed.has(name))return this.push(name,'rejected','air action already spent');
  }
  if(name==='jump'&&this.airborne)return this.push(name,'rejected','already airborne');
  if(name==='getUp'&&now?.entry.id!=='knockdown'&&this.knockedDown!==true)return this.push(name,'rejected','not knocked down');
  if(cfg.priority){
   if(now?.entry.cfg.priority&&this.clock-now.started<.095)return this.push(name,'rejected','reaction protection');
   this.queue=null;return this.start(entry,'priority reaction');
  }
  if(this.knockedDown&&name!=='getUp')return this.push(name,'rejected','knocked down');
  if(now){
   const t=now.t, len=now.entry.clip.duration;
   if(now.entry.cfg.reviewCombo&&['comboA','comboB','comboC','jab','cross','heavy','uppercut','block','dodge'].includes(name)&&t>=Math.max(.65,this.releaseAt(now)-.48)){
    if(now.exit!==null){this.queue=null;return this.start(entry,'direct recovery handoff');}
    if(this.queue)return this.push(name,'rejected','buffer already occupied');
    this.queue={entry,expires:this.clock+Math.max(.6,len-t+.18),reviewHandoff:true};return this.push(name,'buffered','post-contact recovery window');
   }
   if(now.entry.id==='dodge'&&['jab','cross','heavy','uppercut','comboA','comboB','comboC'].includes(name)&&t>=.75*len){
    if(now.exit!==null){this.queue=null;return this.start(entry,'late dodge recovery');}
    if(this.queue)return this.push(name,'rejected','buffer already occupied');
    this.queue={entry,expires:this.clock+Math.max(.27,len-t+.12),dodgeHandoff:true};
    return this.push(name,'buffered','dodge recovery window');
   }
   if(now.entry.id==='block'&&['jab','cross','heavy','uppercut','comboA','comboB','comboC'].includes(name)&&t>=.71*len){
    if(now.exit!==null){this.queue=null;return this.start(entry,'late guard recovery');}
    if(this.queue)return this.push(name,'rejected','buffer already occupied');
    this.queue={entry,expires:this.clock+Math.max(.24,len-t+.12),guardHandoff:true};
    return this.push(name,'buffered','guard recovery window');
   }
   if(cfg.air&&this.airborne&&name!=='jump'&&t>.19*len&&t<.92*len)return this.start(entry,'air-chain cancel');
   if(name==='getUp'&&t>.60*len)return this.start(entry,'knockdown recovery');
   if(now.entry.cfg.chain===name&&t>.12*len&&t<.88*len){
    if(this.queue)return this.push(name,'rejected','buffer already occupied');
    this.queue={entry,expires:this.clock+.25};return this.push(name,'buffered','legal chain');
   }
   if(cfg.mobility&&!now.entry.cfg.air&&!now.entry.cfg.priority&&!now.entry.cfg.heavy&&t>.72*len)return this.start(entry,'late mobility cancel');
   return this.push(name,'rejected','action busy or illegal chain');
  }
  if(this.recovery>0&&!cfg.priority)return this.push(name,'rejected','recovery window');
  return this.start(entry,'accepted');
 }
 start(entry,why){
  let lift=0;
  if(this.action){
   const old=this.action;
   this.outgoing={...old,blendAge:0,direct:(!!old.entry.cfg.reviewCombo||why==='dodge recovery handoff'||why==='guard recovery handoff'||(old.entry.cfg.air&&(entry.cfg.air||entry.id==='land')))&&!old.upper};
   if(entry.cfg.air&&old.entry.cfg.air&&entry.id!=="jump"&&old.entry.root&&entry.root){
    // Keep follow-up airborne takes at approximately the existing body
    // height, then ease the inherited offset out before the native land.
    const y0=old.entry.root.evaluate(old.t)[1]+this.airLift(old);
    lift=clamp(y0-entry.root.evaluate(0)[1],0,.34);
   }
  }
  if(entry.cfg.reviewCombo)this.readyUntil=this.clock+entry.clip.duration+2.0;
  const moving=Math.hypot(this.vx,this.vz)>.22;
  this.action={entry,t:0,started:this.clock,exit:null,lift,upper:!entry.cfg.fixed&&!entry.cfg.heavy&&moving,rootLast:null,weight:0};
  if(entry.cfg.air){
   if(entry.id==='jump')this.airUsed.clear();else this.airUsed.add(entry.id);
   this.airborne=true;
  }
  if(entry.id==='knockdown')this.knockedDown=true;
  if(entry.id==='getUp')this.knockedDown=false;
  if(!this.action.upper){this.feet.L=null;this.feet.R=null;}
  return this.push(entry.id,'accepted',why);
 }
 laneBlend(vx,vz){
  const a=mod(Math.atan2(vx,vz),TAU)/(TAU/8), i=Math.floor(a), w=a-i;
  return [[i,1-w],[(i+1)%8,w]].filter(q=>q[1]>.0001&&this.lanes[q[0]]?.length);
 }
 directionalTop(vx,vz,gait){
  const level={walk:0,run:1,sprint:2,auto:2}[gait]??1;
  const lanes=this.laneBlend(vx,vz);
  return lanes.reduce((s,[i,w])=>s+w*this.lanes[i][Math.min(level,this.lanes[i].length-1)].speed,0)||1.2;
 }
 gaitItems(){
  const v=Math.hypot(this.vx,this.vz),slices=v>.015?this.laneBlend(this.vx,this.vz):[],weights=new Map();
  let idle=1-slices.reduce((s,p)=>s+p[1],0);
  const add=(info,w)=>{if(info&&w>.000001)weights.set(info,(weights.get(info)??0)+w);};
  for(const [i,w] of slices){
   const lane=this.lanes[i], k=lane.findIndex(q=>q.speed>=v);
   if(k===0){const mix=clamp(v/Math.max(.03,lane[0].speed),0,1);idle+=w*(1-mix);add(lane[0],w*mix);}
   else if(k<0)add(lane[lane.length-1],w);
   else{const a=lane[k-1],b=lane[k],f=clamp((v-a.speed)/Math.max(.01,b.speed-a.speed),0,1);add(a,w*(1-f));add(b,w*f);}
  }
  add(this.neutral,idle*(1-this.armed));add(this.combatIdle,idle*this.armed);
  let items=[...weights].map(([info,w])=>({info,weight:w,time:info.speed>.02?remapGaitPhase(this.phase,this.phase<.5?this.phaseDuty:this.phaseDutyR,this.phase<.5?info.duty:info.dutyR)*info.clip.duration:
   mod(this.clock,info.clip.duration),gait:info.speed>.02}));
  if(!items.length&&this.neutral)items=[{info:this.neutral,weight:1,time:mod(this.clock,this.neutral.clip.duration),gait:false}];
  return {v,items};
 }
 airLift(q){return (q.lift??0)*(1-ease(q.t/Math.max(.1,q.entry.clip.duration*.78)));}
 releaseAt(q){
  if(!q.entry.cfg.reviewCombo)return q.entry.clip.duration;
  const len=q.entry.clip.duration, markers=q.entry.meta.markers??[];
  const last=Math.max(0,...markers.map(x=>number(x.seconds,0)));
  return clamp(Math.max(last+.23,len-q.entry.cfg.exitTail),.3,len-.09);
 }
 fadeLen(q){return q.entry.cfg.reviewCombo?Math.min(.23,Math.max(.13,q.entry.clip.duration-this.releaseAt(q))):.17;}
 entryWeight(q){
  const enter=this.outgoing?.direct ? .19 : .14;
  return ease(q.t/enter)*(q.exit===null?1:1-ease(q.exit/this.fadeLen(q)));
 }
 sampleRoot(info,t){
  if(!info.root)return [0,0];
  const a=info.root.evaluate(0),x=a[0],z=a[2],b=info.root.evaluate(clamp(t,0,info.clip.duration));
  return [b[0]-x,b[2]-z];
 }
 comboWindow(q){
  const len=q.entry.clip.duration,m=q.entry.meta.markers??[];
  const strike=m.find(o=>/contact|impact/i.test(o.name));
  return [Math.max(.18*len,number(strike?.seconds,.38*len)),.78*len];
 }
 tick(){
  const old=this.worldStep?{x:this.x,z:this.z}:null;
  this.tickCount++;this.clock=this.tickCount*H;
  if(this.demo)while(this.eventIndex<this.demo.events.length&&this.demo.events[this.eventIndex].time<=this.clock+1e-8){
   const e=this.demo.events[this.eventIndex++];if(e.type==='intent')this.setIntent(e.data);else this.trigger(e.data.name);
  }
  const [x,z]=normalized(this.input.strafe,this.input.forward);
  const max=this.directionalTop(x,z,this.input.gait),active=this.action;
  let suppress=active&&!active.upper?(active.entry.cfg.air?.32:active.entry.cfg.root?0:.14):1;
  if(active?.entry.cfg.reviewCombo&&!active.upper){const e=active.t-this.releaseAt(active);suppress=ease((e+.035)/.22);}
  this.vturn+=(this.input.turn*2.70-this.vturn)*(1-Math.exp(-H*13));this.yaw=angle(this.yaw+H*this.vturn);
  const easeVel=1-Math.exp(-H*(Math.hypot(x,z)>.02?8.6:12));
  this.vx+=(x*max*suppress-this.vx)*easeVel;this.vz+=(z*max*suppress-this.vz)*easeVel;
  if(Math.abs(this.vx)<.0001)this.vx=0;if(Math.abs(this.vz)<.0001)this.vz=0;
  // Controls are actor-relative right/forward. In this glTF bind pose
  // the actor faces +Z, so anatomical right is world −X at zero yaw.
  // Authored root tracks are already in glTF axes and must not be inverted.
  const [dx,dz]=rotate(-this.vx*H,this.vz*H,this.yaw);this.x+=dx;this.z+=dz;
  let q=this.action;
  if(q){
   const len=q.entry.clip.duration,t0=q.t;q.t=Math.min(len,q.t+H);
   if(q.entry.cfg.root&&!q.upper){
    const a=this.sampleRoot(q.entry,t0),b=this.sampleRoot(q.entry,q.t),w=this.entryWeight(q);
    const [u,v]=rotate((b[0]-a[0])*w,(b[1]-a[1])*w,this.yaw);this.x+=u;this.z+=v;
   }
   if(this.queue&&this.queue.expires<this.clock){this.push(this.queue.entry.id,'expired','not released before timeout');this.queue=null;}
   if(this.queue&&q.entry.cfg.chain===this.queue.entry.id){
    const [lo,hi]=this.comboWindow(q);
    if(q.t>=lo&&q.t<=hi){const cmd=this.queue.entry;this.queue=null;this.start(cmd,'released queued chain');q=this.action;}
   }
   if(q===this.action&&q.entry.id==='dodge'&&this.queue?.dodgeHandoff&&q.t>=Math.max(.80*len,len-.10)&&q.exit===null){
    const cmd=this.queue.entry;this.queue=null;this.start(cmd,'dodge recovery handoff');q=this.action;
   }
   if(q===this.action&&q.entry.id==='block'&&this.queue?.guardHandoff&&q.t>=Math.max(.81*len,len-.095)&&q.exit===null){
    const cmd=this.queue.entry;this.queue=null;this.start(cmd,'guard recovery handoff');q=this.action;
   }
   if(q===this.action&&q.entry.cfg.reviewCombo&&q.t>=this.releaseAt(q)&&q.exit===null){
    if(this.queue?.reviewHandoff){const cmd=this.queue.entry;this.queue=null;this.start(cmd,'direct recovery handoff');q=this.action;}
    else q.exit=0;
   }
   if(q.t>=q.entry.clip.duration&&q.exit===null){
    const after=q.entry.cfg.air?'land':q.entry.id==='knockdown'?'getUp':null;
    if(q.entry.cfg.air)this.airborne=false;
    const next=after?this.clipFor(after):null;
    if(next){this.start(next,'automatic recovery');}
    else q.exit=0;
   }
   if(q===this.action&&q.exit!==null){
    q.exit+=H;
    if(q.exit>=this.fadeLen(q)){this.action=null;this.queue=null;this.recovery=q.entry.cfg.reviewCombo?0:.12;}
   }
  }
  if(old&&this.worldStep){
   const active=this.action;
   let height=active?this.airLift(active):0;
   if(active?.entry.cfg.air&&active.entry.root){const up=active.entry.root.evaluate(active.t)[1]-active.entry.root.evaluate(0)[1];height+=Math.max(0,up);}
   const resolved=this.worldStep(old,{x:this.x,z:this.z},height);
   this.x=resolved.x;this.z=resolved.z;
   if(resolved.blocked&&(!this.action||this.action.upper)){
    const [mx,mz]=rotate((this.x-old.x)/H,(this.z-old.z)/H,-this.yaw);
    if(Math.abs(this.vx)>.04)this.vx=this.vx*.44-mx*.56;
    if(Math.abs(this.vz)>.04)this.vz=this.vz*.44+mz*.56;
   }
  }
  if(this.outgoing){this.outgoing.blendAge+=H;this.outgoing.t=Math.min(this.outgoing.entry.clip.duration,this.outgoing.t+H);if(this.outgoing.blendAge>=(this.outgoing.direct ? .19 : .14))this.outgoing=null;}
  this.recovery=Math.max(0,this.recovery-H);
  this.guard+=(Number(this.input.guard)-this.guard)*(1-Math.exp(-H*15));
  this.armed+=(Number(this.input.guard||!!this.action||this.clock<this.readyUntil)-this.armed)*(1-Math.exp(-H*8));
  const d=this.gaitItems(),g=d.items.filter(q=>q.gait);
  if(g.length){
   const mass=g.reduce((s,q)=>s+q.weight,0);
   const nextDuty=g.reduce((s,q)=>s+q.weight*q.info.duty,0)/mass;
   const nextDutyR=g.reduce((s,q)=>s+q.weight*q.info.dutyR,0)/mass;
   const cycles=g.reduce((s,q)=>s+q.weight/Math.max(.05,q.info.clip.duration),0)/mass;
   const rate=clamp(d.v/Math.max(.03,g.reduce((s,q)=>s+q.weight*q.info.speed,0)/mass),.25,1.3);
   // The master support duty follows the mixture without resetting phase.
   this.phaseDuty+=clamp(nextDuty-this.phaseDuty,-H*.49,H*.49);
   this.phaseDutyR+=clamp(nextDutyR-this.phaseDutyR,-H*.49,H*.49);
   this.phase=mod(this.phase+H*cycles*rate,1);
  }
  const anchorItems=this.gaitItems().items;
  this.tread+=d.v*H;
  const eligible=d.v>.08&&g.length>0&&!this.airborne&&(!this.action||this.action.upper);
  for(const [side,off] of [['L',0],['R',.5]]){
   const p=mod(this.phase+off,1),support=eligible&&p<(side==="L"?this.phaseDuty:this.phaseDutyR);
   if(!support){this.feet[side]=null;continue;}
   if(!this.feet[side]){
    const strongest=g.reduce((a,b)=>a.weight>b.weight?a:b);
    this.feet[side]={x:this.x,z:this.z,yaw:this.yaw,info:strongest.info,time:strongest.time,at:this.clock,phase:p,blend:anchorItems};
   }
  }
 }
 advance(s){
  this.accum+=Math.max(0,number(s));
  const n=Math.floor((this.accum+1e-9)/H);this.accum=Math.max(0,this.accum-n*H);
  for(let i=0;i<n;i++)this.tick();
  return this.plan();
 }
 plan(){
  const gait=this.gaitItems(),base=[],upper=[],rec=[0,0];
  let actionMass=0,worldY=0;
  if(this.action){
   const q=this.action,w=this.entryWeight(q);
   if(q.upper){upper.push({info:q.entry,time:q.t,weight:w,additive:true});}
   else {base.push({info:q.entry,time:q.t,weight:w});actionMass+=w;worldY+=this.airLift(q)*w;if(q.entry.cfg.root){const a=this.sampleRoot(q.entry,q.t);rec[0]+=a[0]*w;rec[1]+=a[1]*w;}}
  }
  if(this.outgoing){
   const q=this.outgoing,w=q.direct?(1-actionMass):this.entryWeight(q)*(1-ease(q.blendAge/.14))*(1-actionMass);
   if(q.upper)upper.push({info:q.entry,time:q.t,weight:w,additive:true});
   else {base.push({info:q.entry,time:q.t,weight:w});actionMass+=w;worldY+=this.airLift(q)*w;if(q.entry.cfg.root){const a=this.sampleRoot(q.entry,q.t);rec[0]+=a[0]*w;rec[1]+=a[1]*w;}}
  }
  const requestBlock=this.guard>.003&&(gait.v>.08||this.duelGuard)&&(!this.action||this.action.upper);
  if(requestBlock){
   const block=this.clipFor('block');if(block)upper.push({info:block,time:Math.min(.57*block.clip.duration,.31),weight:this.guard*(this.action?.upper?.44:.92),additive:true,guard:true});
  }
  for(const g of gait.items)base.push({...g,weight:g.weight*(1-actionMass)});
  const current=this.action?.entry.name??base.reduce((a,b)=>!a||b.weight>a.weight?b:a,null)?.info.name;
  const feet={};for(const [side,off] of [['L',0],['R',.5]]){
   const a=this.feet[side],p=mod(this.phase+off,1),or=side==="L"?this.phaseDuty:this.phaseDutyR;
   feet[side]=a?{anchor:a,phase:p,support:true,weight:ease(p/.065)*ease((or-p)/.085)}:{support:false,phase:p,weight:0};
  }
  return {base:base.filter(q=>q.weight>1e-6),upper:upper.filter(q=>q.weight>1e-6),x:this.x,z:this.z,y:worldY,yaw:this.yaw,recenter:rec,velocity:[this.vx,this.vz],
   tread:this.tread,phase:this.phase,duty:this.phaseDuty,dutyR:this.phaseDutyR,feet,time:this.clock,footLocks:this.footLocks,action:this.action?.entry.id??null,current,airborne:this.airborne,
   buffered:this.queue?.entry.id??null,recovery:this.recovery,guard:this.guard,log:this.log.slice()};
 }
 startDemo(name){
  const q=demoData(name);if(!q)throw Error('Unknown continuous replay: '+name);
  const locks=this.footLocks;this.reset();this.footLocks=locks;this.demo=q;return this.plan();
 }
 seekDemo(name,t){
  this.startDemo(name);return this.advance(clamp(number(t),0,this.demo.duration));
 }
}
