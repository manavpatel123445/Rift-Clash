let ctx,
  master,
  timer,
  beat = 0,
  next = 0,
  enabled = false;
let phase = "lobby";
const scales = {
  lobby: [55, 62, 65, 69, 67, 65, 62, 58],
  battle: [50, 57, 62, 65, 60, 57, 65, 67],
  clutch: [53, 60, 65, 68, 67, 63, 60, 58],
  victory: [55, 59, 62, 67, 71, 67, 62, 59],
};
function tone(t, f, d, wave, vol, end = f) {
  const o = ctx.createOscillator(),
    g = ctx.createGain();
  o.type = wave;
  o.frequency.setValueAtTime(f, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(15, end), t + d);
  g.gain.setValueAtTime(0.001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.009);
  g.gain.exponentialRampToValueAtTime(0.001, t + d);
  o.connect(g);
  g.connect(master);
  o.start(t);
  o.stop(t + d + 0.015);
  o.onended = () => {
    g.disconnect();
    o.disconnect();
  };
}
function schedule() {
  if (!enabled || ctx.state !== "running") return;
  const bpm = { lobby: 88, battle: 126, clutch: 156, victory: 102 }[phase];
  if (next < ctx.currentTime) next = ctx.currentTime + 0.02;
  while (next < ctx.currentTime + 0.16) {
    const n = scales[phase][beat % 8],
      f = 440 * 2 ** ((n - 69) / 12);
    if (phase !== "lobby" || beat % 2 === 0)
      tone(next, f, 0.19, "triangle", 0.12);
    if (beat % 4 === 0) tone(next, f / 2, 0.28, "sine", 0.19);
    if (phase !== "lobby" && beat % 2 === 0)
      tone(next, 110, 0.14, "sine", 0.23, 33);
    if (phase === "clutch") tone(next, 1800, 0.035, "square", 0.014, 680);
    beat++;
    next += 30 / bpm;
  }
}
export function musicPhase(value) {
  phase = value;
}
export async function setSound(on) {
  if (on) {
    if (!ctx) {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return false;
      ctx = new Audio();
      master = ctx.createGain();
      master.gain.value = 0.38;
      master.connect(ctx.destination);
    }
    await ctx.resume();
    enabled = true;
    next = ctx.currentTime + 0.02;
    clearInterval(timer);
    timer = setInterval(schedule, 50);
    schedule();
  } else {
    enabled = false;
    clearInterval(timer);
    if (ctx) await ctx.suspend();
  }
  return enabled;
}
export function hitSound(kind) {
  if (!enabled || !ctx) return;
  const f = kind === "unite" ? 170 : kind === "heavy" ? 95 : 220;
  tone(ctx.currentTime, f, 0.15, "triangle", 0.23, 40);
}

// Original synthesized cue; no audio is taken from the anime.
export function rasenganSound(phase) {
  if(!enabled||!ctx||ctx.state!=="running")return;
  const t=ctx.currentTime;
  if(phase==="charge"){
    tone(t,230,.30,"triangle",.13,680);
    tone(t+.035,143,.28,"sawtooth",.047,475);
  }else if(phase==="rush")tone(t,850,.18,"triangle",.12,390);
  else {
    tone(t,160,.24,"triangle",.33,38);
    tone(t+.012,1050,.13,"sawtooth",.056,160);
  }
}
