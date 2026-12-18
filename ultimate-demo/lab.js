import {ULTIMATES} from './viewer/stage10/ultimate-roster.js';
import {createMatch} from './stage11-bridge.js';
const $=id=>document.getElementById(id);
const iframe=$('scene');
const query=new URLSearchParams(location.search);
const stage11=query.get('stage11')==='1';
let matchError=null, difficulty='normal', lockOn=true, matchSettings={}, keyMap={};
const recording=query.get('record')==='1', playMode=query.get('lab')!=='1'&&!recording&&!stage11;
let started=!playMode&&!stage11, roundOver=false;
if(playMode)document.body.classList.add('play-mode');
else {$('startLayer').hidden=true;$('modeLink').href='./?duel=1&scenery=shrine';$('modeLink').textContent='Back to fight';}
const initialTier=['Distant','Ultra'].includes(query.get('tier'))?query.get('tier'):'High';
$('tier').value=initialTier;
function focusFight(){iframe.contentWindow.focus();}
function startScreen(title,note,action){
 $('startTitle').textContent=title;$('startNote').textContent=note;$('startLayer').hidden=false;
 $('startFight').hidden=!action;$('startFight').textContent=action||'Start fight';
}
function beginFight(){
 if(!ready||pending)return;
 if(roundOver){roundOver=false;reset();}
 started=true;$('startLayer').hidden=true;focusFight();
}
$('startFight').onclick=beginFight;
$('retryFight').onclick=()=>location.reload();
$('lightFight').onclick=()=>{const url=new URL(location.href);url.searchParams.set('tier','Distant');location.href=url;};
const fx=()=>iframe.contentWindow.stage10;
const stations={
 duel:Object.freeze({x:.06,y:-.021,z:1.045,humanoid:true,duel:true,id:'fighter1'}),
 standard:Object.freeze({x:.06,y:-.021,z:.97}),
 left:Object.freeze({x:1.35,y:-.021,z:.90}),
 right:Object.freeze({x:-1.35,y:-.021,z:1.22}),
 far:Object.freeze({x:.06,y:-.021,z:2.14}),
 spar:Object.freeze({x:.06,y:-.021,z:1.045,humanoid:true,id:'sparring-opponent'}),
};
const presets={quarter:119,front:12,side:90,rear:174};
let orbit=stage11?0:103,pitch=1,distance=4.04,api=null,ready=false,pending=false,drag=null,lastFeed=null;
let returnAfterKurama=false;
const keys=new Set();
const motion=new Set(['KeyW','KeyA','KeyS','KeyD','ShiftLeft','ShiftRight','KeyC','KeyF','ArrowLeft','ArrowRight']);
const moves={KeyJ:'comboC',KeyK:'comboB',KeyL:'comboA',KeyX:'dash',KeyU:'dodge',Space:'jump',KeyH:'aerialAttack',KeyE:'charge',KeyR:'ultimate',KeyI:'hit',KeyO:'parry',KeyP:'heavy',KeyT:'ultimate',KeyG:'element'};
const valid=k=>motion.has(k)||k in moves;
const {min,max,hypot}=Math;
function showError(e){
 const message=String(e?.message??e);pending=false;document.body.classList.remove('booting');if(stage11)matchError=message;
 $('status').textContent=message;
 if(!window.riftLab){
  ready=false;const gpu=/webgl|graphics context/i.test(message);
  startScreen(gpu?'3D graphics could not start':'The arena could not load',gpu?'Enable graphics acceleration in your browser, restart it, then retry. Chrome or Edge are also options.':message);
  $('retryFight').hidden=false;$('lightFight').hidden=gpu||initialTier==='Distant';
 }
}
function fighterCount(){if($('station').value==='duel')return 2;return Math.max($('station').value==='spar'?2:1,Number($('crowd').value));}
function options(){
 const p=stations[$('station').value];
 const n=fighterCount();
 return {trainingTarget:{enabled:!!p,...p,duelMode:$('duelMode')?.value,motion:$('targetMotion')?.value??'fixed',...(stage11?{stage11:true,difficulty}:{})},...(stage11?{stage11Camera:!!p?.duel,resolutionScale:matchSettings.resolutionScale??1,contactShadows:matchSettings.shadows!==false}:{}),captureFrame:{orbit,mid:.88,z:.53,distance:distance+(n-1)*.46,followRoot:n<2,...(stage11?{lockOn}:{})},pitch,socket:$('energy').checked};
}
function caps(s){return String(s??'').replace(/^S9D /,'').replace('Combo C - Licensed Adaptation','Combo C');}
function syncIntent(){
 if(!ready||pending||!started||roundOver||window.riftMatch?.paused||fx()?.fightState())return;
 const f=Number(keys.has('KeyF'));
 api.setIntent({forward:Number(keys.has('KeyW'))-Number(keys.has('KeyS')),strafe:Number(keys.has('KeyD'))-Number(keys.has('KeyA')),
 turn:0,guard:!!f,gait:(keys.has('ShiftLeft')||keys.has('ShiftRight'))?'sprint':keys.has('KeyC')?'walk':'run'},0);
}
function loose(){keys.clear();syncIntent();drag=null;}
const blockedStage11Keys=new Set(['KeyI','KeyG']);
const clearMatch=()=>{keys.clear();drag=null;if(api&&started)api.setIntent({forward:0,strafe:0,turn:0,guard:false,gait:'run'},0);};
const setBindings=b=>{
 clearMatch();keyMap={};
 if(!b||typeof b!=='object')return;
 const rows=Object.entries(b).filter(([key,canonical])=>key!=='Escape'&&valid(canonical));
 for(const [physical,canonical] of rows)if(physical!==canonical)keyMap[canonical]=false;
 for(const [physical,canonical] of rows)keyMap[physical]=canonical;
};
let orbitFrame=0,lastOrbit=0;
function orbitHeld(now){
 orbitFrame=0;
 if(!started||window.riftMatch?.paused||pending)return;
 const side=Number(keys.has('ArrowLeft'))-Number(keys.has('ArrowRight'));
 if(!side)return;
 if(!lastOrbit||now-lastOrbit>=28){
  const dt=lastOrbit?Math.min(.075,(now-lastOrbit)*.001):.016;
  orbit=(orbit+side*100*dt+360)%360;lastOrbit=now;renderPose();
 }
 orbitFrame=requestAnimationFrame(orbitHeld);
}
function cmd(action){
 if(!ready||pending||!started||roundOver||window.riftMatch?.paused||(stage11&&['hit','element'].includes(action))||fx()?.fightState())return null;
 fx()?.unlock();
 if(action==='ultimate'){
  const k=$('ultimateSelect').value,o=fx().ultimate(k);
  $('ultimateStatus').textContent=o?.status==='accepted'?(ULTIMATES[k].label+' · Activated'):(o?.reason??o?.detail??'Ultimate unavailable');
  return o;
 }if(action==='element')return fx().fireElement($('element').value);
 return api.trigger(action,0);
}
function digit(e,down,child){
 const physical=e.code, code=stage11?(keyMap[physical]??physical):physical;
 if(stage11&&code==='Escape'&&down&&!e.repeat){e.preventDefault();e.stopImmediatePropagation();parent.dispatchEvent(new CustomEvent('rift-match-escape'));return;}
 if(code==='Escape'&&down&&ready&&fx()?.fightState()){e.preventDefault();e.stopImmediatePropagation();return finishCinematic();}
 if(!valid(code)||(stage11&&blockedStage11Keys.has(code))||((e.metaKey||e.ctrlKey)&&(stage11||!child))||['INPUT','SELECT','TEXTAREA','BUTTON'].includes(e.target?.tagName)&&code==='Space')return;
 if(!ready||pending||!started||roundOver||window.riftMatch?.paused)return;
 e.preventDefault();e.stopImmediatePropagation();
 if(motion.has(code)){
  if(down){keys.add(code);if(code==='KeyF'&&!e.repeat)cmd('block');if(stage11&&code.startsWith('Arrow')&&!orbitFrame){lastOrbit=0;orbitFrame=requestAnimationFrame(orbitHeld);}}
  else keys.delete(code);
  syncIntent();
 }else if(down&&!e.repeat)cmd(code==='Space'&&api.controllerState().airborne?'doubleJump':moves[code]);
}
async function renderPose(o={}){if(!api)return;try{await api.pose({...options(),...o});}catch(e){showError(e);}}
async function reset({paused=stage11,strict=false}={}){
 if(!ready||pending)return;pending=true;keys.clear();returnAfterKurama=false;
 try{fx().stopFight();fx().reset();await api.setControllerEnabled(true,{play:false});api.setFootLocks(true);
 await api.pose({...options(),...(stage11?{yaw:0}:{}),background:'dark',grid:false,mode:'full',count:fighterCount(),quality:$('tier').value,play:!recording&&!paused,
   outlinePolicy:'auto',fixedRaster:true,motionBudget:'balanced',continuous:true});api.resetFrameProfile();lastFeed=null;}
 catch(e){showError(e);if(strict)throw e;}
 finally{pending=false;}
}
async function setTier(){
 if(!ready||pending)return;
 pending=true;keys.clear();api.setIntent({forward:0,strafe:0,turn:0,guard:false,gait:'run'});
 try {fx().stopFight();fx().reset();configure();await api.pose({quality:$('tier').value,count:fighterCount(),...options(),play:false,continuous:true});await api.setControllerEnabled(true,{play:!recording});api.resetFrameProfile();lastFeed=null;}
 catch(e){showError(e);}
 finally{pending=false;}
}
function sceneBindings(){
 const w=iframe.contentWindow,doc=w.document;
 const style=doc.createElement('style');style.textContent=`
 html,body{width:100%;height:100%;margin:0!important;padding:0!important;overflow:hidden;background:#686a71}
 body>header,.controls,.controller-tools,#labels,#sampleResult{display:none!important}
 body>main,main>#stage{width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;min-height:0!important;margin:0!important;padding:0!important;border:0!important;display:block!important}
 #viewport{margin:0!important;padding:0!important;width:100%!important;height:100%!important;max-height:none!important;min-height:0!important;border:0!important;border-radius:0!important;touch-action:none;cursor:crosshair}
 #viewport canvas{display:block;width:100%!important;height:100%!important}
 `;doc.head.append(style);
 w.addEventListener('keydown',e=>digit(e,true,true),true);
 w.addEventListener('keyup',e=>digit(e,false,true),true);
 w.addEventListener('blur',loose);
 const vp=doc.querySelector('#viewport');
 vp.addEventListener('contextmenu',e=>e.preventDefault(),true);
 w.addEventListener('pointerdown',e=>{
  if(!vp.contains(e.target)||(stage11&&(!started||window.riftMatch?.paused)))return;
  e.preventDefault();e.stopImmediatePropagation();w.focus();
  if(e.button===2||e.altKey){drag={id:e.pointerId,x:e.clientX,y:e.clientY};try{vp.setPointerCapture(e.pointerId);}catch{}}
  else if(e.button===0)cmd('comboC');
 },true);
 w.addEventListener('pointermove',e=>{
  if(!drag||drag.id!==e.pointerId)return;
  orbit=(orbit+(drag.x-e.clientX)*.36+360)%360;
  pitch=max(-18,min(33,pitch+(e.clientY-drag.y)*.24));drag.x=e.clientX;drag.y=e.clientY;
  renderPose();
 },true);
 for(const name of ['pointercancel','pointerup'])w.addEventListener(name,e=>{if(drag?.id===e.pointerId)drag=null;},true);
 w.addEventListener('wheel',e=>{if(!vp.contains(e.target))return;e.preventDefault();distance=max(2.9,min(6.4,distance+e.deltaY*.0019));renderPose();},{passive:false,capture:true});
}
function finishCinematic(){
 if(!ready||pending||!fx()?.fightState())return;
 returnAfterKurama=false;pending=true;keys.clear();try{
  fx().stopFight();
  api.setControllerEnabled(true,{play:false}).then(()=>api.pose({...options(),count:fighterCount(),play:!recording,continuous:true})).catch(showError).finally(()=>{pending=false;});
 }catch(e){showError(e);}
}
let last=0,intervals=[];
function tick(time){
 if(last&&time-last<500)intervals.push(time-last);last=time;if(intervals.length>120)intervals.shift();
 if(ready&&!pending){
  if(returnAfterKurama&&fx().fightState()?.phase==='Complete'){
   finishCinematic();
  }
  if(keys.has('ArrowLeft')||keys.has('ArrowRight')){orbit=(orbit+(Number(keys.has('ArrowLeft'))-Number(keys.has('ArrowRight')))*1.4+360)%360;renderPose();}
  if(!lastFeed||time-lastFeed>145){
   lastFeed=time;
   const q=api.controllerState();
   const f=fx().debug();const r=fx().renderStats();
   $('vfxCounts').textContent=r.calls+' draws · '+r.triangles.toLocaleString()+' triangles · '+f.effect.particles+' particles · '+f.arena.activeBodies+' debris';
   const liveUlt=fx().liveUltimate?.();
   $('ultimateEnergy').textContent='Ultimate energy: '+Math.floor(100*fx().ultimateEnergy())+'%'+(liveUlt?' · '+liveUlt.phase:'');
   const hit=f.latest.findLast(e=>['contact','impact','break','element-impact','element-miss'].includes(e.event));
   const duel=fx().fightState(),spar=fx().duelState();
   $('duelScore').hidden=!spar;
   if(spar){
    $('duelScore').textContent='YOU · NARUTO  '+spar.health[0]+'  /  RIVAL  '+spar.health[1];
    if(playMode&&started&&!roundOver&&spar.health.some(h=>h<=0)){
     loose();roundOver=true;started=false;
     startScreen(spar.health[1]<=0?'You win!':'Rival wins', 'Start another round to try a new combo or ultimate.', 'Rematch');
    }
   }
   $('collisionEvent').textContent=duel?(duel.label??'Duel')+' · '+duel.phase:f.collision?.lastMove?.blocked?'Stopped by '+f.collision.lastMove.contacts.join(', '):f.settings.solid?'Solid collision on':'Solid collision off';
   if(spar)$('collisionEvent').textContent='Duel · '+spar.mode+' · two independent colliders';
   $('vfxEvent').textContent=hit?(hit.strike||hit.prop||hit.action||hit.element)+' · '+(hit.outcome||(hit.event==='element-miss'?'miss':'broken')):'No contacts yet';
   let ms=zeros=>zeros.toFixed(1)+' ms';
   const g=api.frameProfile();
   if(g?.sampleCount||g?.presentedFrames||intervals.length>6){
    const sorted=intervals.slice().sort((a,b)=>a-b);
    if(sorted.length>6){$('ms').textContent=ms(sorted[Math.floor(sorted.length/2)]);$('p95').textContent=ms(sorted[Math.min(sorted.length-1,Math.floor(sorted.length*.95))]);}
   }
   $('speed').textContent=hypot(...(q.velocity??[0,0])).toFixed(2)+' m/s';
   $('action').textContent=caps(q.current||'Idle')+(q.buffered?' / '+q.buffered+' queued':'');
   $('log').replaceChildren(...(q.actionLog?.slice(-4)??[]).reverse().map(a=>{const l=document.createElement('li');l.textContent=a.action+' · '+a.status+' · '+a.detail;return l;}));
   if(!$('log').children.length){const l=document.createElement('li');l.textContent='No actions yet.';$('log').append(l);}
  }
 }
 requestAnimationFrame(tick);
}
window.addEventListener('keydown',e=>digit(e,true,false),true);
window.addEventListener('keyup',e=>digit(e,false,false),true);
window.addEventListener('blur',loose);
document.addEventListener('visibilitychange',()=>{if(document.hidden)loose();});
$('reset').onclick=()=>{if(!ready||pending)return;roundOver=false;started=true;$('startLayer').hidden=true;return reset().then(focusFight);};
$('tier').onchange=setTier;$('crowd').onchange=setTier;
$('station').onchange=()=>setTier();$('duelMode').onchange=()=>reset();$('targetMotion').onchange=()=>renderPose();
$('energy').onchange=()=>renderPose();
$('camera').onchange=()=>{orbit=presets[$('camera').value];pitch=1;renderPose();};
for(const b of document.querySelectorAll('[data-action]'))b.onclick=()=>cmd(b.dataset.action);
function configure(){const val=Number($('strength').value);$('strengthValue').textContent=val+'%';if(!ready)return;
 fx().configure({...(stage11?{combatVolume:matchSettings.combatVolume,shadows:matchSettings.shadows}:{}),tier:$('tier').value,scenery:$('scenery').value,solid:$('solid').checked,destruction:$('destruction').value,surface:$('surface').value,breakables:$('breakables').checked,enabled:$('vfx').checked,audio:$('sfx').checked,actionCamera:$('actionCamera').checked,shake:$('shake').checked,flash:$('flash').checked,distortion:$('distortion').checked,glow:$('glow').checked,debug:$('physics').checked,strength:val/100,defense:$('defense').value,element:$('element').value});
 if(recording)api.render();}
for(const k of ['vfx','sfx','actionCamera','shake','flash','distortion','glow','physics','solid','breakables','destruction','surface','strength','defense','element','scenery'])$(k).addEventListener('input',configure);
$('strikeFire').onclick=()=>cmd($('strike').value);$('ultimate').onclick=()=>cmd('ultimate');$('elementFire').onclick=()=>cmd('element');
$('fightTake').onclick=async()=>{
 if(!ready||pending)return;const f=fx();pending=true;keys.clear();f.unlock();try{
 await api.setControllerEnabled(true,{play:false});api.setFootLocks(true);await f.startFight();
 api.trigger('charge',0);await api.pose({play:!recording});
 }catch(e){showError(e);}finally{pending=false;}
};
async function playCinematic(sequence){
 if(!ready||pending)return;const f=fx();pending=true;keys.clear();f.unlock();
 try{await api.setControllerEnabled(true,{play:false});api.setFootLocks(true);
  await f.startUltimateTake({sequence,branch:$('cinematicBranch').value});await api.pose({play:!recording});returnAfterKurama=!recording;
 }catch(e){showError(e);}finally{pending=false;}
}
for(const [id,key] of [['ultimateTake','kurama'],['barrageTake','barrage'],['windTake','wind'],['megaTake','mega']])$(id).onclick=()=>playCinematic(key);
$('cancelTake').onclick=finishCinematic;
try{const last=localStorage.getItem('rift-ultimate-v1');if(ULTIMATES[last])$('ultimateSelect').value=last;}catch{}
$('ultimateSelect').onchange=()=>{
 const k=$('ultimateSelect').value;
 if(ULTIMATES[k]){$('ultimateStatus').textContent='Equipped '+ULTIMATES[k].label;try{localStorage.setItem('rift-ultimate-v1',k);}catch{}}
};
$('specials').onclick=()=>{if(!ready)return;fx().unlock();return fx().benchmarkSpecials();};
$('mixed').onclick=()=>{if(!ready)return;fx().unlock();return fx().benchmarkMixed();};
if(stage11){
 const s=document.createElement('style');s.textContent='html,body,.grid,.arena,.fightView,#scene{width:100%!important;height:100%!important;max-width:none!important;min-height:0!important;margin:0!important;padding:0!important;border:0!important;border-radius:0!important;overflow:hidden!important;background:#0a111d}.grid,.arena,.fightView{display:block!important}.mast,.tools,.arenaBar,.metrics,.fightKeys,footer,.startLayer,#duelScore{display:none!important}';document.head.append(s);
 $('station').value='none';$('scenery').value='shrine';
 window.riftMatch=createMatch({
  get ready(){return ready&&!pending},get error(){return matchError},
  api:()=>api,fx,$,options,focus:focusFight,clear:clearMatch,quality:initialTier,reset,command:cmd,input:digit,bindings:setBindings,
  locked:()=>lockOn&&$('station').value==='duel'&&(iframe.contentWindow.stage11Render?.camera?.()?.locked??true), progress:()=>iframe.contentWindow.stage11Render?.progress?.()??null,
  started:value=>{started=value;},settings:s=>{matchSettings={...s};if(typeof s.lockOn==='boolean')lockOn=s.lockOn;},
  camera:o=>{
   if(Number.isFinite(o.orbit))orbit=((o.orbit%360)+360)%360;
   if(Number.isFinite(o.pitch))pitch=max(-18,min(33,o.pitch));
   if(Number.isFinite(o.distance))distance=max(2.9,min(6.4,o.distance));
   if(typeof o.lockOn==='boolean')lockOn=o.lockOn;
  },
  setup:o=>{
   matchError=null;started=false;roundOver=false;clearMatch();setBindings(o.bindings);
   matchSettings={...o.settings};lockOn=matchSettings.lockOn!==false;
   difficulty=['easy','normal','hard'].includes(o.difficulty)?o.difficulty:'normal';
   $('tier').value=matchSettings.quality??initialTier;
   $('station').value=o.opponent==='dummy'?'spar':o.opponent==='none'?'none':'duel';
   $('duelMode').value=['reactive','open','guard','parry','evade','counter'].includes(o.opponent)?o.opponent:'reactive';
   $('scenery').value=o.arena==='lab'?'lab':'shrine';
   if(ULTIMATES[o.ultimate])$('ultimateSelect').value=o.ultimate;
   const ids={enabled:'vfx',shake:'shake',flash:'flash',glow:'glow',distortion:'distortion',audio:'sfx',actionCamera:'actionCamera',breakables:'breakables',solid:'solid'};
   for(const [k,id] of Object.entries(ids))if(typeof matchSettings[k]==='boolean')$(id).checked=matchSettings[k];
   orbit=0;pitch=1;distance=4.04;iframe.contentWindow.stage11Render?.resetCamera?.();configure();
  }
 });
}
iframe.src='./viewer/index.html?stage10=1&embed=1&boot=duel2'+(stage11?'&stage11=1':'')+'&tier='+initialTier+(recording?'&capture=1':'')+(query.get('fighter')==='coat'?'&fighter=coat':'')+'&limbEase='+query.get('limbEase')+'&perfBudget='+query.get('perfBudget');
if(playMode){$('station').value='duel';$('duelMode').value='open';$('scenery').value='shrine';}
const slowNotice=setTimeout(()=>{if(!ready){$('startNote').textContent='The model is still downloading. You can retry or try lighter graphics.';$('retryFight').hidden=false;$('lightFight').hidden=initialTier==='Distant';}},12000);
async function init(){
 if(location.protocol==='file:'){showError('Open the extracted folder over localhost. See the README.');return;}
 try{
  for(let attempt=0;attempt<1000;attempt++){
   const w=iframe.contentWindow;const status=w.document?.querySelector('#status')?.value;
   if(status?.startsWith('Unable')||status?.startsWith('Cannot load'))throw Error(status);
   if(w.stage9?.metric()?.boneCount){api=w.stage9;break;}
   await new Promise(r=>setTimeout(r,80));
  }
  if(!api)throw Error('The fighter did not finish loading. Retry or try lighter graphics.');
  if(!stage11&&query.get('duel')==='1')$('station').value='duel';
  if(new URLSearchParams(location.search).get('scenery')==='shrine')$('scenery').value='shrine';
  sceneBindings();ready=true;configure();if(!stage11)await reset();
  document.body.classList.remove('booting');
  $('retryFight').hidden=true;$('lightFight').hidden=true;
  if(playMode){$('status').textContent='Ready to fight';startScreen('Naruto vs. Rival','You control Naruto. Press J to combo and R to use your equipped ultimate.','Start fight');}
  else $('status').textContent='Ready · keyboard and pointer controls active';
  window.riftLab={
   get ready(){return ready&&!pending},recording,
   step:(dt,draw=true)=>{if(!recording)throw Error('Manual stepping is diagnostic-only');return api.stepController(dt,draw);},
   state:()=>api.controllerState(),metric:()=>api.metric(),fixture:()=>fx().sparringTarget?.()??api.targetProbe(),pose:opts=>renderPose(opts),reset,
   duel:()=>fx().duelState(),
   intent:o=>api.setIntent(o,0),
   recentInput:()=>Array.from(keys),command:cmd,fx:()=>fx().debug(),events:()=>fx().events(),profile:on=>fx().profile(on),fight:()=>fx().fightState(),renderStats:()=>fx().renderStats(),settings:o=>fx().configure(o),specials:()=>fx().benchmarkSpecials(),mixed:()=>fx().benchmarkMixed(),chargeLedger:o=>fx().chargeLedger(o),
  };
  if(stage11)parent.dispatchEvent(new CustomEvent('rift-match-ready'));else requestAnimationFrame(tick);
 } catch(e){showError(e);} finally {clearTimeout(slowNotice);}
}
init();
