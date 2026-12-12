// Rift Clash Stage 10. Original synthesis only; no audio files or dependencies.
// Oscillator: [wave, startHz, endHz, attack, span, amplitude, delay].
// Noise: [filter, startHz, endHz, Q, attack, span, amplitude, delay].
const PROFILES = {
  'cinema-bomb': {tone:[['sine',78,43,.006,.31,.26,0],['triangle',198,98,.012,.18,.088,0]],noise:[['lowpass',881,217,.68,.009,.23,.17,0]]},
  'cinema-clone': {tone:[['triangle',180,115,.004,.098,.16,0]],noise:[['bandpass',1800,560,.91,.005,.092,.24,0],['highpass',2760,1300,.71,.003,.084,.12,.021]]},
  'cinema-wind': {tone:[['sine',1040,480,.003,.15,.104,0],['triangle',1387,649,.007,.21,.08,.014]],noise:[['bandpass',4250,1190,1.95,.005,.23,.19,0]]},
  'cinema-mega': {tone:[['sine',495,225,.010,.26,.14,0],['triangle',277,109,.008,.26,.16,.019]],noise:[['bandpass',1780,690,.93,.013,.22,.16,0]]},

  punch: {tone:[['sine',175,64,.003,.145,.31,0],['triangle',510,117,.002,.078,.10,0]], noise:[['bandpass',2100,580,1.08,.001,.114,.29,0],['highpass',4900,2700,.7,.001,.037,.12,0]]},
  heavy: {tone:[['sine',132,37,.004,.245,.39,0],['triangle',295,86,.004,.135,.15,.004]], noise:[['lowpass',1850,430,.9,.002,.21,.22,0],['bandpass',3350,730,.8,.002,.099,.22,0]]},
  kick: {tone:[['sine',112,43,.003,.197,.36,0],['triangle',330,164,.004,.079,.077,0]], noise:[['bandpass',650,2150,.7,.013,.098,.19,0],['bandpass',1060,260,1.3,.002,.175,.22,.014],['highpass',4300,2200,.7,.001,.034,.115,.009]]},
  block: {tone:[['triangle',589,380,.001,.123,.14,0],['sine',972,744,.002,.095,.09,.008],['sine',148,76,.002,.12,.123,0]], noise:[['bandpass',4900,1320,1.85,.001,.11,.26,0]]},
  whiff: {tone:[], noise:[['bandpass',440,2750,1.2,.037,.15,.18,0],['highpass',3600,1180,.7,.007,.105,.105,.038]]},
  parry: {tone:[['sine',1060,620,.001,.16,.17,0],['triangle',1441,1028,.002,.18,.097,0],['sine',1914,1457,.002,.21,.04,.02]],noise:[['bandpass',5300,2050,1.2,.001,.084,.13,0]]},
  release: {tone:[['triangle',270,74,.009,.26,.18,0],['sine',815,174,.003,.18,.14,.012]], noise:[['bandpass',1400,4500,.65,.022,.19,.29,0],['lowpass',2030,340,.8,.006,.24,.22,.018]]},
  explosion: {tone:[['sine',100,29,.005,.49,.47,.008],['triangle',232,65,.006,.18,.082,0]], noise:[['lowpass',2030,220,.75,.003,.49,.32,0],['bandpass',5300,430,.9,.003,.255,.205,0],['bandpass',2700,1180,1,.015,.24,.10,.09]]},
  'beast-roar': {tone:[['sawtooth',88,41,.016,.37,.085,0],['triangle',190,48,.010,.36,.22,0],['sine',68,31,.008,.46,.42,0],['sine',875,199,.003,.22,.09,.03]],noise:[['bandpass',760,1970,1.25,.008,.31,.32,.01],['lowpass',1810,290,.74,.006,.41,.26,.016]]},
  'beast-pin': {tone:[['triangle',214,117,.002,.089,.15,0],['sine',126,72,.002,.109,.18,0]],noise:[['bandpass',2250,895,1.7,.003,.091,.21,0]]},
  ultimate: {tone:[['sine',89,27,.007,.78,.48,.006],['triangle',195,46,.007,.38,.16,0],['sine',590,162,.017,.40,.095,.02],['sine',970,312,.003,.24,.075,.031]], noise:[['lowpass',3200,160,.78,.004,.72,.39,0],['bandpass',5800,420,1,.006,.37,.245,0],['bandpass',1800,330,.9,.028,.48,.19,.13]]},
  lightning: {tone:[['sawtooth',216,103,.002,.10,.106,0],['square',423,187,.001,.047,.07,.062]], noise:[['bandpass',6600,830,2.1,.001,.115,.24,0],['highpass',5400,2090,.707,.001,.047,.17,.078],['bandpass',4000,1480,1,.003,.117,.12,.11]]},
  wood: {tone:[['triangle',317,111,.002,.105,.17,0],['triangle',238,97,.002,.09,.085,.045]], noise:[['bandpass',2200,720,1.7,.002,.095,.22,0],['bandpass',3420,1090,1.9,.002,.08,.145,.032],['highpass',3500,2650,.7,.004,.128,.086,.067]]},
  stone: {tone:[['sine',129,60,.003,.16,.19,0],['triangle',314,144,.002,.096,.075,.021]], noise:[['bandpass',1350,370,1.35,.002,.215,.235,0],['bandpass',3000,1330,1.2,.001,.092,.103,.057],['highpass',2850,1250,.7,.005,.15,.068,.086]]},
  metal: {tone:[['sine',629,612,.002,.29,.125,0],['sine',973,963,.002,.326,.097,.001],['sine',1433,1410,.002,.22,.079,0],['triangle',485,464,.001,.16,.066,.027]],noise:[['highpass',4180,2240,.74,.001,.107,.2,0]]},
  debris: {tone:[['triangle',264,113,.002,.09,.076,0]],noise:[['bandpass',2090,770,.82,.004,.13,.154,0],['highpass',3500,1900,.7,.004,.12,.109,.043]]},
  foliage: {tone:[],noise:[['bandpass',930,1810,.85,.009,.147,.148,0],['highpass',5400,1920,.7,.022,.24,.133,.01]]},
  water: {tone:[['sine',780,282,.002,.105,.083,.018],['sine',640,221,.002,.166,.079,.066]],noise:[['bandpass',2400,710,.82,.008,.33,.248,0]]},
  ice: {tone:[['sine',1460,1100,.002,.16,.13,.01],['sine',2230,1190,.002,.26,.057,0]],noise:[['highpass',6040,3070,.76,.002,.19,.16,0]]},
  fire: {tone:[['triangle',235,78,.007,.239,.124,0]],noise:[['bandpass',930,3120,1.08,.009,.195,.21,0],['lowpass',1730,260,.74,.004,.29,.20,.031]]},
  wind: {tone:[],noise:[['bandpass',690,3240,1,.039,.31,.147,0],['lowpass',2200,520,.71,.031,.35,.197,.024]]},
  energy: {tone:[['triangle',255,507,.005,.185,.15,0],['sine',676,371,.007,.215,.087,.025]],noise:[['bandpass',1910,820,1,.022,.22,.172,0]]},
  charge: {tone:[['triangle',100,211,.03,.265,.095,0],['sine',276,442,.03,.255,.066,0]],noise:[['bandpass',712,1650,.85,.027,.214,.098,0]]}
};
const ALIASES = Object.freeze({
  hit:'punch', impact:'punch', jab:'punch', cross:'punch', punchHeavy:'heavy', heavyPunch:'heavy',
  uppercut:'heavy', roundhouse:'kick', aerialKick:'kick', guard:'block', blocked:'block', miss:'whiff', dash:'whiff', dodge:'whiff',
  rasengan:'explosion', special:'explosion', burst:'explosion', ground:'stone', crate:'wood', pillar:'stone',
  rock:'stone', tree:'foliage', vegetation:'foliage', earth:'stone', dark:'energy', light:'energy', chakra:'energy', weapon:'whiff'
});
const cl = (n,min,max,d) => Number.isFinite(n) ? Math.max(min,Math.min(max,n)) : d;
const tail = .0001;

export class CombatAudio {
  constructor({maxVoices=24,volume=.65,enabled=true,context=null}={}) {
    this.maxVoices = Math.floor(cl(maxVoices,1,64,24));
    this.volume = cl(volume,0,1,.65);
    this.enabled = Boolean(enabled);
    this.ctx = context;
    this.master = null;
    this.noise = null;
    this.voices = new Set();
    this.tails = new Set();
    this.held = null;
    this.seed = 0x8ae445d1;
    this.destination = null;
  }
  async unlock() {
    if (!this.ctx) {
      const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!Audio) return false;
      try { this.ctx = new Audio(); } catch { return false; }
    }
    this._init();
    try { if (this.ctx.state !== 'running') await this.ctx.resume(); } catch {return false;}
    return this.ctx.state === 'running';
  }
  _rnd() {
    let s=this.seed; s^=s<<13; s^=s>>>17; s^=s<<5; this.seed=s>>>0;
    return this.seed/4294967296;
  }
  _init() {
    if (this.master) return;
    const c=this.ctx;
    this.master=c.createGain();
    this.master.gain.value=this.enabled?this.volume:0;
    const compressor=c.createDynamicsCompressor();
    compressor.threshold.value=-16; compressor.knee.value=13; compressor.ratio.value=5;
    compressor.attack.value=.002;compressor.release.value=.16;
    this.master.connect(compressor);compressor.connect(c.destination);
    this.destination=compressor;
    const size=Math.ceil(c.sampleRate*2.2);
    this.noise=c.createBuffer(1,size,c.sampleRate);
    const samples=this.noise.getChannelData(0);
    for(let i=0;i<samples.length;i++) samples[i]=this._rnd()*2-1;
  }
  setEnabled(enabled) {
    this.enabled=Boolean(enabled);
    if(this.master) {
      const t=this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(t);
      this.master.gain.setTargetAtTime(this.enabled?this.volume:0,t,.013);
    }
    if(!this.enabled) this.reset();
  }
  setVolume(v) {
    this.volume=cl(v,0,1,this.volume);
    if(this.master && this.enabled) this.master.gain.setTargetAtTime(this.volume,this.ctx.currentTime,.02);
  }
  _pan(pan) {
    if(this.ctx.createStereoPanner) {
      const node=this.ctx.createStereoPanner();
      node.pan.value=cl(pan,-1,1,0);
      return node;
    }
    return this.ctx.createGain();
  }
  _stop(v) {
    const t=this.ctx.currentTime;
    this.voices.delete(v);
    this.tails.add(v);
    // Retain a short bounded anti-click tail when replacing a voice.
    if(this.tails.size>this.maxVoices) {
      const oldest=this.tails.values().next().value;
      this.tails.delete(oldest);
      oldest.out.disconnect();
      for(const s of oldest.sources) {
        try {s.stop(t);} catch { /* already ended */ }
      }
    }
    v.out.gain.cancelScheduledValues(t);
    v.out.gain.setTargetAtTime(0,t,.0028);
    for(const src of v.sources) {
      try { src.stop(t+.014); } catch { /* already ended */ }
    }
  }
  _gain(node,t,attack,span,amp) {
    node.gain.setValueAtTime(tail,t);
    node.gain.exponentialRampToValueAtTime(Math.max(tail,amp),t+attack);
    node.gain.exponentialRampToValueAtTime(tail,t+span);
  }
  play(kind, {strength=1,pan=0,pitch=1,when=0}={}) {
    if(!this.enabled || !this.ctx || this.ctx.state!=='running') return false;
    this._init();
    const name=Object.hasOwn(ALIASES,kind)?ALIASES[kind]:kind;
    const profile=Object.hasOwn(PROFILES,name)?PROFILES[name]:null;
    const level=cl(strength,0,1.7,1);
    if(!profile || level===0) return false;
    while(this.voices.size>=this.maxVoices) this._stop(this.voices.values().next().value);
    const c=this.ctx, t=c.currentTime+cl(when,0,.5,0), ratio=cl(pitch,.60,1.65,1);
    const jitter=(name==='ultimate'||name==='release')?1:(.955+this._rnd()*.09);
    const out=c.createGain(), stereo=this._pan(pan);
    out.gain.value=level;
    out.connect(stereo);stereo.connect(this.master);
    const v={out,sources:[]};
    this.voices.add(v);
    const outlets=[];
    const collect=(src,...nodes)=>{
      v.sources.push(src);outlets.push(...nodes);
      src.onended=()=>{
        if(--remaining===0) {
          this.voices.delete(v);
          this.tails.delete(v);
          for(const n of [...outlets,out,stereo]) n.disconnect();
        }
      };
    };
    let remaining=profile.tone.length+profile.noise.length;
    for(const [wave,hz0,hz1,attack,span,amp,delay] of profile.tone) {
      const o=c.createOscillator(), g=c.createGain(), start=t+delay;
      o.type=wave;
      o.frequency.setValueAtTime(hz0*ratio*jitter,start);
      o.frequency.exponentialRampToValueAtTime(hz1*ratio*jitter,start+span);
      this._gain(g,start,attack,span,amp);
      o.connect(g);g.connect(out);collect(o,g);
      o.start(start);o.stop(start+span+.012);
    }
    for(const [mode,hz0,hz1,q,attack,span,amp,delay] of profile.noise) {
      const n=c.createBufferSource(), f=c.createBiquadFilter(), g=c.createGain(), start=t+delay;
      n.buffer=this.noise;f.type=mode;f.Q.value=q;
      f.frequency.setValueAtTime(Math.min(c.sampleRate*.47,hz0*ratio*jitter),start);
      f.frequency.exponentialRampToValueAtTime(Math.min(c.sampleRate*.47,hz1*ratio*jitter),start+span);
      this._gain(g,start,attack,span,amp);
      n.connect(f);f.connect(g);g.connect(out);collect(n,f,g);
      n.start(start,this._rnd()*Math.max(0,1.8-span));n.stop(start+span+.012);
    }
    return true;
  }
  charge(active, progress=0, {pan=0}={}) {
    if(!active||!this.enabled) {
      if(!this.held) return false;
      const {out,nodes,src}=this.held, t=this.ctx.currentTime;
      this.held=null;
      out.gain.setTargetAtTime(0,t,.035);
      let remaining=src.length;
      for(const s of src) {
        s.onended=()=>{if(--remaining===0) for(const n of nodes) n.disconnect();};
        s.stop(t+.19);
      }
      return false;
    }
    if(!this.ctx||this.ctx.state!=='running') return false;
    this._init();
    const c=this.ctx,t=c.currentTime,p=cl(progress,0,1,0),hz=81+95*p+36*p*p;
    if(!this.held) {
      const out=c.createGain(), stereo=this._pan(pan), low=c.createOscillator(), bright=c.createOscillator(), noise=c.createBufferSource(), filter=c.createBiquadFilter();
      const l=c.createGain(), b=c.createGain(), n=c.createGain();
      out.gain.value=0;
      l.gain.value=.42;b.gain.value=.20;n.gain.value=.35;
      low.type='sine';bright.type='triangle';low.frequency.value=hz;bright.frequency.value=hz*2.018;noise.buffer=this.noise;noise.loop=true;filter.type='bandpass';filter.Q.value=1.16;filter.frequency.value=510+1850*p;
      low.connect(l);bright.connect(b);noise.connect(filter);filter.connect(n);
      l.connect(out);b.connect(out);n.connect(out);out.connect(stereo);stereo.connect(this.master);
      const src=[low,bright,noise];
      for(const s of src) s.start(t);
      this.held={out,stereo,low,bright,filter,src,nodes:[l,b,n,out,stereo,filter]};
    }
    const h=this.held;
    h.out.gain.setTargetAtTime(.075+.21*p,t,.056);
    h.low.frequency.setTargetAtTime(hz,t,.046);
    h.bright.frequency.setTargetAtTime(hz*2.018,t,.05);
    h.filter.frequency.setTargetAtTime(510+1850*p,t,.059);
    if(h.stereo.pan)h.stereo.pan.setTargetAtTime(cl(pan,-1,1,0),t,.03);
    return true;
  }
  reset() {
    if(!this.ctx) return;
    this.charge(false);
    for(const v of this.voices) this._stop(v);
  }
  stats() {
    return {voices:this.voices.size, fading:this.tails.size,maxVoices:this.maxVoices,charging:!!this.held,enabled:this.enabled,state:this.ctx?.state??'uninitialized'};
  }
}
export const combatSoundNames = Object.freeze(Object.keys(PROFILES));
