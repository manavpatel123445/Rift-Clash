// Player-facing adapter. Uses the same authored Stage 10 simulation as the lab.
export function createMatch(host){
 const {api,fx,$,options,focus,clear,quality}=host;
 let paused=true, error=null, active=false, settings={}, cache=null, measured=-Infinity, generation=0;
 const ranges=(n,a,b)=>Math.max(a,Math.min(b,n));
 function update(s={}){
  for(const k of ['shake','flash','glow','distortion','audio','actionCamera','breakables','solid','shadows','enabled','lockOn'])
   if(typeof s[k]==='boolean')settings[k]=s[k];
  if(['Distant','High','Ultra'].includes(s.quality))settings.quality=s.quality;
  if(Number.isFinite(s.resolutionScale))settings.resolutionScale=ranges(s.resolutionScale,.5,1.25);
  if(Number.isFinite(s.combatVolume))settings.combatVolume=ranges(s.combatVolume,0,1);
  return {...settings};
 }
 function effects(){
  const config={...settings};
  delete config.quality;
  delete config.resolutionScale;
  delete config.lockOn;
  return config;
 }
 const match={
  get ready(){return host.ready},get error(){return error??host.error},get paused(){return paused},
  async start(o={}){
   if(!host.ready)throw Error(match.error??'The arena is still loading');
   generation++;error=null;active=false;paused=true;cache=null;update(o.settings);
   await api().pose({play:false});
   try{
    host.setup({...o,settings:{...settings}},quality);
    fx().configure(effects());
    await host.reset({paused:true,strict:true});
    // Populate real hurt volumes and health without spending countdown time.
    api().stepController(0);
    active=true;host.started(true);
    if(o.hold!==true)await match.resume({focus:o.focus!==false});
    return match.snapshot();
   }catch(e){error=e.message;throw e;}
  },
  async pause(){
   if(!active||paused)return;
   clear();paused=true;cache=null;fx().configure({audio:false});
   await api().pose({play:false});
  },
  async resume({focus:shouldFocus=true}={}){
   if(!active||!host.ready)return;
   paused=false;cache=null;fx().configure({audio:settings.audio!==false});fx().unlock();if(shouldFocus)focus();
   await api().pose({play:true});
  },
  async finish({winner=null}={}){
   if(!active||!host.ready)return;
   const round=generation, v=api(), state=options(), outcome=winner==='player'||winner===0?0:['rival','opponent','enemy','cpu',1].includes(winner)?1:null;
   clear();host.started(false);active=false;paused=true;cache=null;
   await v.pose({trainingTarget:{...state.trainingTarget,stage11Finished:true},play:true});
   if(round!==generation)return;
   if(outcome!==null){
    const loser=1-outcome;
    // No authored "victory" clip ships in this GLB. Preserve the winner's
    // natural combat recovery and use the actual loser knockdown action.
    if(v.controllerState(loser).action!=='knockdown')v.trigger('knockdown',loser);
   }
   const end=(v.controllerState().simulationSeconds??0)+1.48, cutoff=performance.now()+4500;
   const settle=now=>{
    if(round!==generation)return;
    if((v.controllerState().simulationSeconds??0)>=end||now>=cutoff){v.pose({play:false}).catch(console.error);return;}
    requestAnimationFrame(settle);
   };
   requestAnimationFrame(settle);
  },
  async preview({yaw=0}={}){
   if(!host.ready)return;
   generation++;clear();active=false;host.started(false);paused=true;cache=null;
   const v=api(),angle=Number.isFinite(yaw)?yaw:0;
   fx().stopFight();fx().reset();fx().configure({scenery:'shrine'});
   await v.pose({play:false});
   await v.pose({stage11Camera:false,count:1,quality:settings.quality??quality,trainingTarget:{enabled:false},mode:'full',
    yaw:angle,pitch:2,resolutionScale:settings.resolutionScale??1,captureFrame:{x:0,z:0,mid:.93,distance:2.9,orbit:24,followRoot:false},
    clip:'S9D Combat Idle',continuous:false,play:true});
  },
  async configure(s={}){
   update(s);
   if(!host.ready)return;
   // Apply model LOD at the next match reset so changes do not heal fighters.
   fx().configure({...effects(),audio:!paused&&settings.audio!==false});host.settings(settings);
   await api().pose({resolutionScale:settings.resolutionScale??1,
    ...(active?options():{})});
  },
  async camera(o={}){
   if(!active||!host.ready)return;
   host.camera(o);await api().pose(options());
  },
  snapshot(){
   const progress=host.progress();
   if(!host.ready)return {ready:false,error:match.error,progress,paused};
   const now=performance.now();
   if(cache&&now-measured<75)return {...cache,progress,paused};
   const f=fx(),d=f.duelState(),actor=api().controllerState(),r=f.renderStats(),events=f.events();
   const lastHit=events.findLast(e=>['contact','impact','element-impact','element-miss'].includes(e.event));
   let combo=0,latest=actor.simulationSeconds??0;
   for(let i=events.length-1;i>=0;i--){
    const e=events[i];if(e.event!=='duel-reaction'||!['hit','parry'].includes(e.outcome))continue;
    // Health-credit reactions record the defender. VFX and prop hits do not count.
    if(e.actor!==1||e.outcome!=='hit'||latest-e.labTime>1.65)break;
    combo++;latest=e.labTime;
   }
   measured=now;
   return cache={ready:true,error:match.error,progress,paused,health:d?.health??null,energy:f.ultimateEnergy(),
    combo,lastHit:lastHit?{...lastHit,time:lastHit.labTime}:null,time:actor.simulationSeconds??0,ultimatePhase:f.liveUltimate?.()??null,
    actor,opponent:d?.fighters?.[1]??null,mode:d?.mode??null,difficulty:d?.difficulty??null,
    frame:r.frame,drawCalls:r.calls,triangles:r.triangles,gpuRenderer:r.gpuRenderer,
    lockOn:host.locked(),position:d?.fighters?.[0]?.xyz??actor?.root??null};
  },
  input(code,down=true,repeat=false){
   if(!active||paused)return;
   host.input({code:String(code),repeat:!!repeat,preventDefault(){},stopImmediatePropagation(){}},!!down,false);
  },
  command:a=>active&&!paused?host.command(a):null,
  clear,focus,events:()=>fx()?.events()??[],unlock:()=>fx()?.unlock(),setBindings:host.bindings
 };
 match.reset=match.start;
 return match;
}
