const $=id=>document.getElementById(id), frame=$('battle'), screen=$('screen');
const params=new URLSearchParams(location.search);
const ultimates={
 kurama:{name:'Kurama’s Tailed Beast Bomb',type:'Chakra projectile',detail:'Manifest the Nine-Tails and release a compressed chakra blast.',short:'Tailed Beast Bomb'},
 barrage:{name:'5K Uzumaki Barrage',type:'Clone assault',detail:'Coordinated clones launch the rival into a finishing slam.',short:'Uzumaki Barrage'},
 wind:{name:'True Wind Style: Rasenshuriken',type:'Wind projectile',detail:'Hurl a spinning wind blade that opens into a pressure vortex.',short:'Rasenshuriken'},
 mega:{name:'Massive Rasengan Mega Barrage',type:'Clone chakra assault',detail:'Crossing clone attacks converge with giant Rasengan vortices.',short:'Mega Barrage'}
};
const arenas={shrine:{name:'Amberwind Shrine',type:'Cedar shrine · stone courtyard',detail:'Breakable props in a shrine courtyard.'},lab:{name:'Training Backlot',type:'Open combat yard',detail:'Open sightlines and destructible practice props.'}};
const keys={KeyW:'Move forward',KeyA:'Move left',KeyS:'Move back',KeyD:'Move right',ShiftLeft:'Sprint',KeyJ:'Combo C',KeyK:'Combo B',KeyL:'Combo A',KeyE:'Rasengan',KeyR:'Ultimate',KeyF:'Guard',KeyU:'Dodge',KeyX:'Dash',Space:'Jump',KeyH:'Aerial attack',KeyO:'Parry',KeyP:'Heavy attack'};
const fallback={quality:'High',difficulty:'normal',time:90,resolutionScale:1,shake:true,flash:false,glow:true,shadows:true,distortion:true,breakables:true,actionCamera:true,lockOn:true,audio:true,masterVolume:1,combatVolume:.6,uiVolume:.28,fps:false,scale:1,reduced:false};
function read(k,d){try{return JSON.parse(localStorage.getItem('rift-stage11-'+k))??d}catch{return d}}
function save(k,v){try{localStorage.setItem('rift-stage11-'+k,JSON.stringify(v))}catch{}}
const settings={...fallback,...read('settings',{})},bindings={...read('keys',{})};
const fighters={naruto:{name:'Naruto Uzumaki',short:'Naruto',type:'Shinobi',detail:'Close-range combos, clone tactics and chakra techniques.'},
 coat:{name:'Coat Fighter',short:'Coat Fighter',type:'Original · trench coat',detail:'Same moves as Naruto in a long trench coat that swings with every kick.'}};
const selected=read('loadout',{ultimate:'kurama',arena:'shrine',fighter:'naruto'});
if(!fighters[selected.fighter])selected.fighter='naruto';
const fighterName=()=>fighters[selected.fighter].short;
function showFighter(){
 const img=document.querySelector('.combatant:not(.rival) .portrait'),label=document.querySelector('.combatant:not(.rival) .fighterLabel b');
 if(img){img.src='./art/'+selected.fighter+'.svg';img.className='portrait '+selected.fighter;}
 if(label)label.textContent=fighterName().toUpperCase();
}
let view='menu',matchMode='quick',drill='open',returnView='menu',yaw=0,wins=[0,0],round=0,until=0,lastFrame=0,budget=90,loadToken=0,settingKey='',result=null,audioContext=null,feedbackUntil=0,lastFeedbackKey='',lastCountdown='',lastDraw='',readySeen=false;
let frameGeneration=0;
function currentFrame(){
 try{
  const child=frame.contentWindow;
  if(child&&new URLSearchParams(child.location.search).get('stage11Boot')===String(frameGeneration))return child;
 }catch{}
 return null;
}
const battle=()=>currentFrame()?.riftMatch;
const bindLabel=canonical=>formatKey(Object.keys(bindings).find(k=>bindings[k]===canonical)||canonical);
const formatKey=key=>key.replace(/^Key|^Digit/,'').replace(/(Left|Right)$/,(s)=>key.startsWith('Shift')?'':s).replace(/^Arrow/,'');
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
function sound(chime=0){if(!settings.audio||!settings.uiVolume)return;try{
 const a=audioContext??=new AudioContext(),o=a.createOscillator(),g=a.createGain();a.resume().catch(()=>{});o.type='sine';o.frequency.setValueAtTime(chime?500:330,a.currentTime);o.frequency.exponentialRampToValueAtTime(chime?820:450,a.currentTime+.075);g.gain.setValueAtTime(.027*settings.uiVolume*settings.masterVolume,a.currentTime);g.gain.exponentialRampToValueAtTime(.0001,a.currentTime+.12);o.connect(g).connect(a.destination);o.start();o.stop(a.currentTime+.13);
}catch{}}
const esc=s=>String(s??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const button=(t,a,cls='quiet',extra='')=>`<button type="button" class="${cls}" data-act="${a}" ${extra}>${t}</button>`;
const title=(small,big,summary='')=>`<p class="kicker">${small}</p><h2>${big}</h2>${summary?`<p class="subcopy">${summary}</p>`:''}`;
const back=a=>button('‹ Back',a,'back');
const menuItems=[['Quick Battle','quick','Reactive rival'],['Training','training','Practice drills'],['Character Select','character','Choose loadout'],['Settings','settings','Graphics & audio'],['Controls','controls','Keyboard'],['Credits','credits','Credits & licenses']];
function draw(next,autofocus=true){
 view=next;document.body.classList.remove('fighting','paused','loading','result');
 document.body.classList.toggle('fighting',view==='fight');
 document.body.classList.toggle('paused',['pause','pause-settings','pause-controls'].includes(view));
 document.body.classList.toggle('loading',['loading','countdown'].includes(view));
 document.body.classList.toggle('result',view==='result');
 $('hud').hidden=!['countdown','fight','pause','pause-settings','pause-controls','result'].includes(view);
 if(view==='menu')screen.innerHTML=`<p class="kicker">Arena fighters · shrine circuit</p><h1 class="title">Rift <em>Clash</em></h1><p class="subcopy">Choose your ultimate. Step into the shrine. Break the rival’s guard.</p><nav class="menu" aria-label="Main menu">${menuItems.map(([n,a,d],i)=>button(`<span>0${i+1}</span>${n}<small>${d}</small>`,a,'choice')).join('')}</nav>`;
 if(view==='character')screen.innerHTML=back('menu')+title('01 / Fighter','Character Select')+cards(fighters,selected.fighter,'fighter')+`<div class="character"><p><kbd>${bindLabel('KeyJ')}</kbd> 4-hit combo <kbd>${bindLabel('KeyE')}</kbd> Rasengan <kbd>${bindLabel('KeyR')}</kbd> Ultimate</p><p class="subcopy">The Shrine Rival is a prototype CPU opponent, not a second selectable character.</p><label class="settingRow">Rotate fighter <input id="rotation" type="range" min="-180" max="180" value="${yaw}"></label></div><div class="bottom">${button('Confirm '+esc(fighterName()),'ultimate','primary')}</div>`;
 if(view==='ultimate')screen.innerHTML=back('character')+title('02 / Loadout','Equip an ultimate','Choose one technique for this fight. Use the Ultimate key in combat.')+cards(ultimates,selected.ultimate,'ultimate')+`<div class="bottom">${button('Equip and continue','arena','primary')}</div>`;
 if(view==='arena')screen.innerHTML=back('ultimate')+title('03 / Battleground','Choose the arena')+cards(arenas,selected.arena,'arena')+(matchMode==='training'?`<label class="settingRow">Practice drill <select id="drill">${[['open','Open practice'],['guard','Block practice'],['parry','Parry practice'],['evade','Evasive footwork'],['reactive','Reactive rival']].map(([k,v])=>opt(k,v,drill)).join('')}</select></label>`: '')+`<div class="bottom">${button('Enter arena','start','primary')}</div>`;
 if(view==='loading')screen.innerHTML=`<div class="panel">${title('Entering arena',esc(arenas[selected.arena].name))}<p id="assetStatus">Connecting to the arena…</p><div class="loadingBar" id="loadingProgress" hidden><i id="loadingFill"></i></div><p class="subcopy">Tip: ${bindLabel('KeyF')} guards. ${bindLabel('KeyU')} dodges.</p><p id="errorText" role="alert" hidden></p><div class="bottom" id="recoveryOptions" hidden>${button('Retry','retry','primary')}${button('Try lighter graphics','lighter')}</div>${button('Back to menu','menu')}</div>`;
 if(view==='countdown')screen.innerHTML=`<div class="panel">${title(matchMode==='training'?'Training':'Round '+round,'<span id="countdown">3</span>')}<p>${esc(fighterName())} vs. Shrine Rival</p></div>`;
 if(view==='fight')screen.innerHTML='';
 if(view==='pause')screen.innerHTML=`<div class="panel">${title('Match suspended','Paused')}<div class="menu">${button('Resume','resume','primary')}${button('Restart match','rematch')}${button('Settings','pause-settings')}${button('Controls','pause-controls')}${button('Main menu','menu')}</div></div>`;
 if(view==='result')screen.innerHTML=`<div class="panel">${title(result.reason,result.winner===0?fighterName()+' wins':result.winner===1?'Rival wins':'Draw')}<p>${esc(result.health.join(' – '))} HP remaining · ${wins[0]} – ${wins[1]} round wins</p><div class="menu">${button('Rematch','rematch','primary')}${button('Main menu','menu')}</div></div>`;
 if(view==='settings'||view==='pause-settings')screen.innerHTML=back(view==='settings'?'menu':'pause')+title('Options','Settings')+settingsHTML();
 if(view==='controls'||view==='pause-controls')screen.innerHTML=back(view==='controls'?'menu':'pause')+title('Input','Controls','Select a key to rebind it. Escape cancels a change.')+controlsHTML();
 if(view==='credits')screen.innerHTML=back('menu')+title('Rift Clash','Credits')+`<div class="panel"><p>Unofficial, non-commercial fan-game preview. Not affiliated with the owners of Naruto.</p><p>Rift Clash art, UI, shaders and effects. Three.js r160 (MIT). Animation attribution and donor licenses are listed in the <a href="../README.md">asset credits</a>.</p><a href="../?lab=1">Open developer lab</a></div>`;
 if(view==='character'&&battle()?.ready)battle().preview?.({yaw});
 if(autofocus&&view!=='fight')requestAnimationFrame(()=>screen.querySelector('button,select')?.focus({preventScroll:true}));
}
function opt(k,v,current){return `<option value="${k}"${k===current?' selected':''}>${v}</option>`}
function cards(data,active,type){return `<div class="cards ${type==='arena'?'arenaCards':''}">${Object.entries(data).map(([key,o])=>`<button type="button" class="card" aria-pressed="${key===active}" data-act="pick-${type}" data-key="${key}"><img src="./art/${key==='lab'?'backlot':key}.svg" alt=""><span class="details"><small>${o.type}</small><strong>${o.name}</strong><span>${o.detail}</span></span></button>`).join('')}</div>`;}
function settingSelect(k,label,values){return `<label>${label}<select data-setting="${k}">${values.map(([v,t])=>opt(String(v),t,String(settings[k]))).join('')}</select></label>`}
function toggle(k,label){return `<label>${label}<input type="checkbox" data-setting="${k}" ${settings[k]?'checked':''}></label>`}
function slider(k,label,min,max,step){return `<label>${label}<input type="range" data-setting="${k}" min="${min}" max="${max}" step="${step}" value="${settings[k]}"></label>`}
function settingsHTML(){return `<div class="settings"><fieldset><legend>Match and graphics</legend>${settingSelect('difficulty','Rival difficulty',[['easy','Easy'],['normal','Normal'],['hard','Hard']])}${settingSelect('time','Round seconds',[[60,'60'],[90,'90'],[120,'120']])}${settingSelect('quality','Graphics quality',[['Distant','Low'],['High','High'],['Ultra','Ultra']])}${slider('resolutionScale','Resolution scale',.6,1.25,.05)}${toggle('shadows','Contact shadows')}${toggle('glow','Bloom')}${toggle('distortion','Distortion')}${toggle('breakables','Prop destruction')}${toggle('fps','Show frame rate')}${button('Toggle fullscreen','fullscreen')}</fieldset><fieldset><legend>Sound and accessibility</legend>${toggle('audio','Sound')}${slider('masterVolume','Master volume',0,1,.05)}${slider('combatVolume','Combat effects',0,1,.05)}${slider('uiVolume','Menu effects',0,1,.05)}${toggle('shake','Camera shake')}${toggle('flash','Flashes')}${toggle('actionCamera','Ultimate camera')}${toggle('reduced','Reduced interface motion')}${slider('scale','Interface size',.85,1.2,.05)}</fieldset></div>`;}
function controlsHTML(){return `<div class="panel controlGrid">${Object.entries(keys).map(([code,label])=>`<label class="settingRow">${label} ${button(esc(settingKey===code?'Press a key':bindLabel(code)),'bind','quiet',`data-key="${code}" aria-label="Rebind ${label}"`)}</label>`).join('')}<p>Right drag or wheel to change the arena camera. Escape pauses.</p>${button('Reset keys','reset-keys')}</div>`;}
function matchPrefs(){return {...settings,combatVolume:settings.combatVolume*settings.masterVolume};}
function applyPrefs(){
 document.documentElement.style.setProperty('--scale',settings.scale);
 document.body.classList.toggle('reduced',settings.reduced);
 $('performance').hidden=!settings.fps;
 for(const k of document.querySelectorAll('[data-display-key]'))k.textContent=bindLabel(k.dataset.displayKey);
 save('settings',settings);
}
function loadFrame(){
 readySeen=false;document.body.classList.remove('scene-ready');
 frame.src='../index.html?stage11=1'+(selected.fighter==='coat'?'&fighter=coat':'')+'&tier='+encodeURIComponent(settings.quality)+'&stage11Boot='+String(++frameGeneration);
}
function goMenu(){
 loadToken++;battle()?.clear?.();Promise.resolve(battle()?.pause?.()).catch(()=>{});
 wins=[0,0];round=0;result=null;draw('menu');if(battle()?.ready)battle().preview?.({yaw:0});
}
async function waitReady(run){
 const begin=performance.now();
 while(run===loadToken){
  const api=battle();
  if(api?.ready)return api;
  if(api?.error)throw Error(api.error);
  if(performance.now()-begin>76000)throw Error('The fighter did not finish loading. Try lighter graphics or reload.');
  await new Promise(r=>setTimeout(r,100));
 }
 return null;
}
async function start(resetRecord=false){
 const run=++loadToken; if(resetRecord){wins=[0,0];round=0;}round++;budget=Number(settings.time);lastFrame=0;result=null;lastFeedbackKey='';feedbackUntil=0;lastDraw='';
 draw('loading');if(!frame.getAttribute('src'))loadFrame();
 try{
  const api=await waitReady(run);if(!api||run!==loadToken)return;
  if(!await Promise.race([Promise.resolve(api.start({arena:selected.arena,ultimate:selected.ultimate,opponent:matchMode==='training'?drill:'reactive',difficulty:settings.difficulty,settings:matchPrefs(),bindings:{...bindings},hold:true})).then(()=>true),new Promise(r=>setTimeout(()=>r(false),60000))]))throw Error('Unable to prepare the match. Try lighter graphics.');
  if(run!==loadToken)return;
  $('equippedName').textContent=ultimates[selected.ultimate].short; $('feedback').textContent='';
  until=performance.now()+(params.has('fast')?350:3000);lastCountdown='';
  draw('countdown');
 }catch(error){if(run===loadToken){round=Math.max(0,round-1);$('assetStatus').textContent='The arena could not open.';$('errorText').hidden=false;$('errorText').textContent=/webgl|graphics context/i.test(error.message)?'3D graphics could not start. Enable browser graphics acceleration and restart your browser.':error.message;$('recoveryOptions').hidden=false;}}
}
async function resume(){
 if(!battle()?.ready||view==='fight')return;
 draw('fight',false);lastFrame=performance.now();battle().setBindings?.({...bindings});await battle().resume({focus:true});
}
function pause(){
 if(view!=='fight')return;
 battle()?.clear?.();draw('pause');Promise.resolve(battle()?.pause?.()).catch(()=>{});lastFrame=0;
}
async function end(winner,reason,health){
 if(view!=='fight')return;
 if(winner!==null)wins[winner]++;
 result={winner,reason,health};draw('result');
 const api=battle();api?.clear?.();
 try {await api?.finish?.({winner});} finally {if(view==='result')await api?.pause?.();}
}
function backFrom(){if(view==='ultimate')draw('character');else if(view==='arena')draw('ultimate');else if(view==='pause')resume();else if(view.startsWith('pause-'))draw('pause');else if(view==='fight')pause();else goMenu();}
async function action(a,k){
 sound(['quick','start','resume','rematch'].includes(a));
 if(a==='menu')return goMenu();
 if(a==='quick'||a==='training'){matchMode=a;return draw('character');}
 if(['character','ultimate','arena','pause','settings','controls','credits','pause-settings','pause-controls'].includes(a)){settingKey='';return draw(a);}
 if(a==='pick-fighter'){if(selected.fighter!==k&&fighters[k]){selected.fighter=k;save('loadout',selected);showFighter();loadFrame();}return draw(view,false);}
 if(a==='pick-ultimate'||a==='pick-arena'){selected[a.slice(5)]=k;save('loadout',selected);return draw(view,false);}
 if(a==='start')return start(true);
 if(a==='rematch'||a==='retry'||a==='lighter'){if(a==='lighter'){settings.quality='Distant';applyPrefs();loadFrame();}if(a==='retry'&&!battle()?.ready)loadFrame();return start(false);}
 if(a==='resume')return resume();
 if(a==='lock'&&view==='fight'){settings.lockOn=!settings.lockOn;applyPrefs();await battle()?.camera?.({lockOn:settings.lockOn});battle()?.focus?.();return;}
 if(a==='fullscreen'){try{return document.fullscreenElement?await document.exitFullscreen():await document.documentElement.requestFullscreen();}catch{return;}}
 if(a==='bind'){settingKey=k;draw(view,false);screen.querySelector(`[data-key="${k}"]`)?.focus();}
 if(a==='reset-keys'){settingKey='';for(const k of Object.keys(bindings))delete bindings[k];save('keys',bindings);applyPrefs();draw(view);}
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-act],[data-command]');if(!b)return;
 if(b.dataset.act==='pause'&&view==='fight')return pause();
 if(b.dataset.command&&view==='fight'){battle()?.command?.(b.dataset.command);battle()?.focus?.();return;}
 if(b.dataset.act)action(b.dataset.act,b.dataset.key);
});
document.addEventListener('input',e=>{
 const el=e.target;
 if(el.id==='rotation'){yaw=+el.value;battle()?.preview?.({yaw});}
 if(el.id==='drill')drill=el.value;
 const k=el.dataset.setting;if(!k)return;
 settings[k]=el.type==='checkbox'?el.checked:typeof fallback[k]==='number'?Number(el.value):el.value;
 applyPrefs();
 if(view.startsWith('pause-')&&k!=='quality'){battle()?.configure?.(matchPrefs());}
});
document.addEventListener('change',e=>{
 if(e.target.dataset.setting==='quality'){
  if(view.startsWith('pause-'))battle()?.configure?.(matchPrefs());else loadFrame();
 }
});
window.addEventListener('rift-match-escape',backFrom);
window.addEventListener('rift-match-status',()=>{});
window.addEventListener('keydown',e=>{
 if(settingKey){
  e.preventDefault();if(e.repeat)return;
  if(e.code!=='Escape'&&!['Tab','Enter','ControlLeft','AltLeft','MetaLeft'].includes(e.code)){
   for(const [k,v] of Object.entries(bindings))if(v===settingKey)delete bindings[k];
   if(e.code!==settingKey)bindings[e.code]=settingKey;else delete bindings[e.code];
   save('keys',bindings);applyPrefs();
  }
  settingKey='';draw(view,false);return;
 }
 if(e.code==='Escape'&&view!=='menu'){e.preventDefault();if(!e.repeat)backFrom();return;}
 if(view==='fight'&&!(e.metaKey||e.ctrlKey||e.altKey)&&!(e.target?.closest('button,select,input')&&e.code==='Space')){
  if(e.code in keys||e.code in bindings){e.preventDefault();battle()?.input?.(e.code,true,e.repeat);}
 }else if(['ArrowUp','ArrowDown'].includes(e.code)&&!e.target.closest('select,input')){
  const nodes=[...screen.querySelectorAll('button:not([disabled])')].filter(el=>el.offsetWidth);
  if(nodes.length){e.preventDefault();const x=nodes.indexOf(document.activeElement);nodes[(x+(e.code==='ArrowDown'?1:-1)+nodes.length)%nodes.length].focus();}
 }
});
window.addEventListener('keyup',e=>{if(view==='fight')battle()?.input?.(e.code,false,e.repeat);});
window.addEventListener('blur',()=>{if(document.activeElement!==frame)battle()?.clear?.();});
document.addEventListener('visibilitychange',()=>{if(document.hidden){battle()?.clear?.();if(view==='fight')pause();}});
function frameProgress(){
 try{
  const load=currentFrame()?.document.getElementById('scene')?.contentWindow?.stage11Render?.progress?.();
  if(!load)return;
  const out=$('assetStatus');if(!out)return;
  const fmt=n=>(n/1048576).toFixed(1);
  out.textContent=load.total&&load.loaded!==undefined?`${load.asset||'Fighter'} · ${fmt(load.loaded)} / ${fmt(load.total)} MB`:load.stage||'Preparing arena…';
  $('loadingProgress').hidden=!load.total;$('loadingFill').style.width=load.total?clamp(load.loaded/load.total*100,0,100)+'%':'0%';
 }catch{}
}
function hud(snapshot,now){
 if(!snapshot)return;
 const h=snapshot.health;
 if(!Array.isArray(h)||h.length!==2)return;
 const vals=h.map(x=>clamp(Math.round(x),0,100));
 const energy=Number.isFinite(snapshot.energy)?clamp(Math.round(snapshot.energy*100),0,100):null;
 const format=`${vals}|${energy}|${wins}|${Math.ceil(budget)}`;
 if(format!==lastDraw){
  lastDraw=format;
  ['p','r'].forEach((k,i)=>{for(const e of [k+'Health',k+'Trail'])$(e).style.width=vals[i]+'%';});
  $('playerHp').textContent=vals[0];$('rivalHp').textContent=vals[1];
  $('playerWins').textContent=wins[0]?'●'.repeat(Math.min(wins[0],5)):'';$('rivalWins').textContent=wins[1]?'●'.repeat(Math.min(wins[1],5)):'';
  $('clock').textContent=matchMode==='training'?'∞':Math.max(0,Math.ceil(budget));
  $('energy').textContent=energy===null?'':energy+'%';$('energyFill').style.width=(energy??0)+'%';
 }
 if(typeof snapshot.lockOn==='boolean'){$('lockButton').setAttribute('aria-pressed',snapshot.lockOn);$('lockButton').lastChild.textContent=snapshot.lockOn?' Lock on':' Free camera';}
 const hit=snapshot.lastHit;
 const tag=hit&&[hit.time,hit.at,hit.action,hit.event,hit.outcome,hit.actor].join('|');
 if(tag&&tag!==lastFeedbackKey){lastFeedbackKey=tag;feedbackUntil=now+940;const count=Number(snapshot.combo)||0;$('feedback').textContent=count>1?count+' HIT COMBO':hit.outcome==='block'?'Blocked':hit.outcome==='parry'?'Parry':hit.outcome==='hit'?'Hit':'';}
 if(now>feedbackUntil&&$('feedback').textContent)$('feedback').textContent='';
 if(settings.fps){const f=snapshot.frame??{};const fps=Number(f.presentedFps??f.fps);$('performance').textContent=[fps>0?Math.round(fps)+' FPS':'',snapshot.drawCalls!=null?snapshot.drawCalls+' draws':''].filter(Boolean).join(' · ');}
 if(view==='fight'&&matchMode!=='training'&&(vals.some(x=>x<=0)||budget<=0)){
  const win=vals[0]===vals[1]?null:vals[0]>vals[1]?0:1;end(win,vals.some(x=>x<=0)?'Knockout':'Time limit',vals);
 }
}
let lastUpdate=0;
function loop(now){
 requestAnimationFrame(loop);
 if(!readySeen&&battle()?.ready){readySeen=true;document.body.classList.add('scene-ready');if(['menu','character','ultimate','arena'].includes(view))battle()?.preview?.({yaw});}
 if(view==='loading'){if(now-lastUpdate>125){frameProgress();lastUpdate=now;}return;}
 if(view==='countdown'){
  const n=Math.max(0,Math.ceil((until-now)/1000));
  if(lastCountdown!==n){lastCountdown=n;$('countdown').textContent=n||'Fight!';sound(n===0);}
  if(now>until+220){resume();return;}
 }
 if(view==='fight'){if(lastFrame&&matchMode!=='training')budget=Math.max(0,budget-Math.min((now-lastFrame)/1000,.25));lastFrame=now;}
 if(!$('hud').hidden&&now-lastUpdate>65){hud(battle()?.snapshot?.(),now);lastUpdate=now;}
}
applyPrefs();showFighter();draw('menu',false);loadFrame();requestAnimationFrame(loop);
window.riftGame=Object.freeze({getState:()=>({view,matchMode,settings:{...settings},selected:{...selected},round,wins:wins.slice(),seconds:budget,result:result&&{...result}})});
