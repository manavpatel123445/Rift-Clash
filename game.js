import * as T from "./vendor/three.module.min.js";
import { createRenderer } from "./renderer.js";
import { buildStage, model, piece, ring, disposeScene } from "./stage.js";
import { roster } from "./roster.js";
import { poseNaruto } from "./naruto.js";
import { musicPhase, hitSound, rasenganSound } from "./audio.js";
import { makeClock, HITSTOP, recoilSample, reactionPose, eased } from "./combat-motion.js";
import { rasenganTiming as RT, setupRasengan, showRasengan, rushStep, intersectsRush } from "./rasengan.js";
const $ = (s) => document.querySelector(s),
  V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z),
  UP = V(0, 1, 0);
const maps = [
  {
    KeyJ: "light",
    KeyK: "heavy",
    KeyE: "skill",
    KeyQ: "pulse",
    KeyR: "ult",
    KeyF: "unite",
    Space: "dash",
  },
  {
    Digit1: "light",
    Digit2: "heavy",
    Digit4: "skill",
    Digit5: "pulse",
    Digit6: "ult",
    Digit3: "unite",
    Digit0: "dash",
  },
];
const cooldown = {
    light: 0.25,
    heavy: 0.52,
    skill: 3,
    pulse: 4,
    ult: 8,
    unite: 1,
    dash: 0.85,
  },
  power = {
    light: 300,
    heavy: 600,
    skill: 900,
    pulse: 700,
    ult: 1500,
    unite: 1200,
  };
const freeze = (p) => p.hp <= 0 || !p.foe || p.foe.hp <= 0;
function label(p) {
  return p.ai ? "CPU · " + p.f.name : "P" + (p.i + 1) + " · " + p.f.name;
}
function clampArena(p) {
  const n = Math.hypot(p.x, p.z);
  if (n > 21.4) {
    p.x *= 21.4 / n;
    p.z *= 21.4 / n;
  }
}
let renderer;
export function begin({ picks, pads, onPause, onFinish }) {
  const practice = picks.length === 1 && picks[0] === 0 && new URLSearchParams(location.search).has("rasengan-practice");
  const canvas = $("#arena"),
    hud = $("#hud"),
    notice = $("#notice"),
    scene = new T.Scene();
  if (!renderer) renderer = createRenderer(canvas);
  renderer.setPixelRatio(
    Math.min(devicePixelRatio || 1, picks.length > 2 ? 1.15 : 1.65),
  );
  renderer.setScissorTest(true);
  const props = buildStage(scene),
    effects = [],
    pending = [],
    people = [],
    views = [],
    keys = new Set(),
    previous = [],
    touching = { x: 0, z: 0 };
  const clock=makeClock();
  let practiceShot = false,
    frameHold = 0,
    effectsOn = true,
    paused = false,
    ended = false,
    stopped = false,
    t = 0,
    round = 0,
    delay = 0,
    swapAt = Infinity,
    frame,
    last = performance.now(),
    width = 0,
    height = 0;
  function fx(shape, pos, color, rad = 1, life = 0.28, velocity = null) {
    const m =
      shape === "ring"
        ? ring(scene, color, rad, 0)
        : piece(scene, shape, color, 0, 0, 0, rad, rad, rad, false);
    m.position.copy(pos);
    m.visible=effectsOn;
    effects.push({ m, shape, rad, life, age: 0, velocity });
    return m;
  }
  function hitFx(pos, col, size) {
    fx("ring", pos.clone().setY(0.12), col, size, 0.35);
    for (let i = 0; i < 7; i++) {
      let v = V(Math.sin(i * 2.4) * 4, 2 + (i % 3), Math.cos(i * 2.4) * 4);
      fx("shard", pos.clone().setY(0.7), col, 0.24, 0.3, v);
    }
  }
  function smash(pos, r) {
    for (const p of props) {
      if (p.g.visible && p.g.position.distanceTo(pos) < r + 1) {
        p.g.visible = false;
        for (let i = 0; i < 8; i++)
          fx(
            "box",
            p.g.position.clone().setY(0.9),
            p.c,
            0.34,
            0.55,
            V(Math.sin(i * 2.4) * 4.5, 2 + (i % 4), Math.cos(i * 2.4) * 4.5),
          );
      }
    }
  }
  const ids = [...picks];
  if (ids.length % 2)
    ids.push(
      10 + (picks[0] % 10) + 20 * roster[picks[picks.length - 1]].series,
    );
  ids.forEach((id, i) => {
    let f = roster[id],
      mesh = model(scene, f);
    people.push({
      i,
      f,
      ai: i >= picks.length,
      ...mesh,
      pos: mesh.g.position,
      hp: 10000,
      gauge: 0,
      foe: null,
      cd: {},
      act: 0,
      inv: 0,
      hits: 0,
      comboEnd: 0,
      nextBasic: 0,
      leftArmStrike: false,
      msg: "",
      msgEnd: 0,
      think: 0,
      move: 0,
      step: 0,
      dashEnd: 0,
      dashDir: V(),
      swing: "light",
      targetDir: V(0, 0, 1),
      input: [],
      lastTrail: 0,
      rasVisual: mesh.naruto ? setupRasengan(mesh) : null,
      ras: null,
    });
  });
  const cols = picks.length === 1 ? 1 : picks.length <= 4 ? 2 : 3,
    rows = Math.ceil(picks.length / cols);
  hud.innerHTML = "";
  notice.textContent = "";
  for (let i = 0; i < picks.length; i++) {
    const cam = new T.PerspectiveCamera(49, 1, 0.1, 160),
      el = document.createElement("div");
    el.className = "viewhud";
    el.style.cssText =
      "left:" +
      ((i % cols) * 100) / cols +
      "%;top:" +
      (Math.floor(i / cols) * 100) / rows +
      "%;width:" +
      100 / cols +
      "%;height:" +
      100 / rows +
      "%";
    el.innerHTML =
      '<div class="unit you"></div><div class="unit foe"></div><div class="reticle"></div><div class="banner"></div><div class="status"></div>';
    hud.append(el);
    views.push({
      cam,
      el,
      look: V(),
      owner: people[i],
      you: el.querySelector(".you"),
      op: el.querySelector(".foe"),
      ret: el.querySelector(".reticle"),
      banner: el.querySelector(".banner"),
      status: el.querySelector(".status"),
      a: "",
      b: "",
      s: "",
    });
  }
  function makeRound() {
    round++;
    frameHold=0;
    for (const shot of pending) if (shot.m) scene.remove(shot.m);
    pending.length = 0;
    const alive = people.filter((p) => p.hp > 0);
    if (alive.length === 1) {
      ended = true;
      musicPhase("victory");
      notice.textContent = "";
      onFinish(label(alive[0]) + " wins");
      return;
    }
    people.forEach((p) => {
      p.nextBasic = 0;
      p.foe = null;
      p.input.length = 0;
      p.dashEnd = 0;
      stopRasengan(p);
      p.recoil=null;
    });
    const duels = Math.floor(alive.length / 2);
    for (let j = 0; j < duels; j++) {
      let a = alive[j * 2],
        b = alive[j * 2 + 1],
        angle = (j * Math.PI * 2) / duels,
        center =
          duels === 1 ? V() : V(Math.sin(angle) * 10, 0, Math.cos(angle) * 10),
        offset = V(Math.cos(angle) * 3.2, 0, -Math.sin(angle) * 3.2);
      a.pos.copy(center).add(offset);
      b.pos.copy(center).sub(offset);
      a.foe = b;
      b.foe = a;
      for (let p of [a, b]) {
        p.targetDir.copy(p.foe.pos).sub(p.pos).normalize();
        p.g.rotation.y = Math.atan2(p.targetDir.x, p.targetDir.z);
        p.hits = 0;
        p.inv = t + 1.2;
        p.act = t + 1.2;
        p.think = t + 1.25;
        p.step = 0;
      }
    }
    if (alive.length % 2) alive.at(-1).pos.set(0, 0, 18);
    delay = t + 1.25;
    swapAt = Infinity;
    notice.textContent =
      "Round " + round + " · " + (duels === 1 ? "Duel" : duels + " duels");
    views.forEach((v) => camera(v, 1, true));
  }
  function camera(v, dt, snap = false) {
    const p = spectator(v),
      enemy = p.foe?.hp > 0 ? p.foe : null,
      dir = enemy ? enemy.pos.clone().sub(p.pos) : p.targetDir.clone();
    dir.y = 0;
    if (dir.lengthSq() < 0.001) dir.copy(p.targetDir);
    dir.normalize();
    const right = V().crossVectors(dir, UP).normalize(),
      gap = enemy ? p.pos.distanceTo(enemy.pos) : 3,
      profile = practiceShot && enemy,
      special = p.ras ? T.MathUtils.smoothstep(t-p.ras.start,0,.22) : 0,
      dist = profile ? 1.7 : 5 + Math.min(4, gap * 0.25);
    const aim = p.pos.clone().addScaledVector(dir, profile ? gap*.47 : Math.min(gap*.4,5)).add(V(0,1.2,0));
    const dest = (profile ? aim : p.pos).clone()
      .addScaledVector(dir,-dist)
      .addScaledVector(right, profile ? -7.2 : 1.7 - special*3.35)
      .add(V(0,profile ? 1.68 : 3.5 + Math.min(2,gap*.1),0));
    const a = snap ? 1 : 1 - Math.exp(-(special ? 13 : 7)*dt);
    v.cam.position.lerp(dest, a);
    v.look.lerp(aim, a);
    v.cam.lookAt(v.look);
    v.cam.updateMatrixWorld();
  }
  function spectator(v) {
    return v.owner.hp > 0
      ? v.owner
      : people.find((p) => p.hp > 0 && p.foe?.hp > 0) ||
          people.find((p) => p.hp > 0) ||
          v.owner;
  }
  function queue(i, action) {
    if (
      !paused &&
      !ended &&
      t >= delay &&
      people[i] &&
      !freeze(people[i]) &&
      people[i].input.length < 3
    )
      people[i].input.push(action);
  }
  function mouseAttack(event) {
    if (event.button !== 0 && event.button !== 2) return;
    event.preventDefault();
    if (
      event.button === 0 &&
      (people[0].nextBasic || people[0].input.includes("basic"))
    )
      return;
    queue(0, event.button === 0 ? "basic" : "heavy");
  }
  function suppressArenaMenu(event) {
    event.preventDefault();
  }
  function key(e, down) {
    if (e.target.closest("dialog") || paused || ended) return;
    const code = e.code.replace("Numpad", "Digit");
    if(code==="Digit1" && picks.length===1 && people[0]?.f.id===0){
      e.preventDefault();
      if(down && !e.repeat)queue(0,"skill");
      return;
    }

    if (code === "Escape" && down) {
      e.preventDefault();
      api.pause();
      return;
    }
    if (
      maps[0][code] ||
      maps[1][code] ||
      [
        "ArrowLeft",
        "ArrowRight",
        "ArrowUp",
        "ArrowDown",
        "KeyW",
        "KeyA",
        "KeyS",
        "KeyD",
      ].includes(code)
    ) {
      e.preventDefault();
      if (down) {
        keys.add(code);
        if (!e.repeat)
          maps.forEach((m, i) => {
            if (i < picks.length && m[code]) queue(i, m[code]);
          });
      } else keys.delete(code);
    }
  }
  const kd = (e) => key(e, true),
    ku = (e) => key(e, false);
  function poll(p) {
    let x = 0,
      z = 0;
    if (p.i < 2) {
      const k =
        p.i === 0
          ? ["KeyA", "KeyD", "KeyW", "KeyS"]
          : ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"];
      x = +keys.has(k[1]) - +keys.has(k[0]);
      z = +keys.has(k[2]) - +keys.has(k[3]);
      if (p.i === 0) {
        x += touching.x;
        z += touching.z;
      }
    } else {
      const pad = navigator.getGamepads()[pads[p.i - 2]];
      if (!pad) {
        if (!paused) api.pause();
        return V();
      }
      x = Math.abs(pad.axes[0]) > 0.17 ? pad.axes[0] : 0;
      z = Math.abs(pad.axes[1]) > 0.17 ? -pad.axes[1] : 0;
      let prev = previous[p.i] || [];
      [
        "light",
        "heavy",
        "skill",
        "pulse",
        "dash",
        "unite",
        null,
        "ult",
      ].forEach((a, i) => {
        if (a && pad.buttons[i]?.pressed && !prev[i]) queue(p.i, a);
      });
      previous[p.i] = pad.buttons.map((b) => b.pressed);
    }
    let forward = V();
    views[p.i].cam.getWorldDirection(forward);
    forward.y = 0;
    forward.normalize();
    let right = V().crossVectors(forward, UP);
    return forward
      .multiplyScalar(z)
      .addScaledVector(right, x)
      .clampLength(0, 1);
  }
  function ai(p) {
    const d = p.pos.distanceTo(p.foe.pos);
    if (t >= p.think) {
      p.think = t + 0.32 + Math.random() * 0.36;
      const roll = Math.random();
      if (p.gauge >= 100 && p.hp < 8000 && d < 5) p.input.push("unite");
      else if (d < 2.9)
        p.input.push(roll < 0.52 ? "light" : roll < 0.78 ? "heavy" : "pulse");
      else if (d < p.f.range && roll < 0.45) p.input.push("skill");
      else if (d < 9 && roll < 0.24) p.input.push("ult");
      else if (d > 7 && roll > 0.86) p.input.push("dash");
    }
    return p.targetDir.clone().multiplyScalar(d > 2.1 ? 0.88 : 0);
  }
  function message(p, m) {
    p.msg = m;
    p.msgEnd = t + 0.9;
  }
  function damage(p, q, amount, action, strike = 0) {
    if (q.hp <= 0 || q.inv > t || p.hp <= 0 || p.foe !== q) return false;
    if (t > p.comboEnd) p.hits = 0;
    const scale = [1, 0.85, 0.7][Math.min(2, p.hits)],
      dealt = Math.round(amount * scale);
    q.hp = Math.max(0, q.hp - dealt);
    p.hits++;
    p.comboEnd = t + 0.98;
    if (action !== "unite") {
      p.gauge = Math.min(100, p.gauge + dealt / 90);
      q.gauge = Math.min(100, q.gauge + dealt / 160);
    }
    hitFx(q.pos, p.f.glow, action === "light" ? 0.65 : 1);
    hitSound(action);
    message(
      p,
      (action === "skill"
        ? p.f.move
        : {
            light: strike ? "Basic " + strike + "/4" : "Light",
            heavy: "Heavy",
            pulse: "Pulse",
            ult: "Ultimate",
            unite: "Unite",
          }[action]) +
        " −" +
        dealt,
    );
    let dir = q.pos.clone().sub(p.pos);
    dir.y=0;
    if(dir.lengthSq()<1e-7)dir.copy(p.targetDir);
    dir.normalize();
    const rasengan = action==="skill" && p.f.id===0;
    const knockdown = strike ? strike === 4 : p.hits >= 3 || rasengan;
    if(rasengan && q.hp>0){
      q.recoil={at:t,from:q.pos.clone(),to:q.pos.clone().addScaledVector(dir,2.4),facing:dir.clone().negate()};
      clampArena(q.recoil.to);
      // Do not freeze unrelated fights in split screen.
      if(picks.length===1)frameHold=HITSTOP;
    } else {
      q.pos.addScaledVector(dir, knockdown ? 2.4 : 0.2);clampArena(q.pos);
    }
    if (q.hp <= 0) {
      q.g.visible = false;
      hitFx(q.pos, "#ffcbff", 2);
      q.input.length = 0;
    } else if (knockdown) {
      q.nextBasic = 0;
      q.input.length = 0;
      q.inv = t + 0.78;
      q.act = t + (rasengan ? .60 : .48);
      p.hits = 0;
      p.comboEnd = 0;
      message(q, "Knockdown");
    }
    return true;
  }
  function impact(p, q, point, r, amount, action, strike = 0) {
    smash(point, r);
    hitFx(point, p.f.glow, r * 0.45);
    if (q.pos.distanceTo(point) <= r + 0.4)
      damage(p, q, amount, action, strike);
  }
  function launch(p, q, kind, range, amount, action) {
    const dir = p.targetDir.clone(),
      origin = p.pos.clone(),
      col = p.f.glow;
    if (kind === "rush") {
      const gap = p.pos.distanceTo(q.pos),
        travel = Math.min(range, Math.max(0, gap - 0.85));
      for (let n = 0; n < 4; n++)
        fx(
          "shard",
          origin
            .clone()
            .addScaledVector(dir, (travel * n) / 4)
            .setY(1),
          col,
          0.5,
          0.24,
        );
      if (action === "skill" && p.f.id === 20) {
        const trail = fx(
          "ball",
          origin.clone().lerp(q.pos, 0.5).setY(1.4),
          "#ffbf84",
          1,
          0.2,
        );
        trail.lookAt(q.pos.clone().setY(1.4));
        trail.scale.set(0.32, 0.32, Math.max(1, travel));
      }
      p.pos.addScaledVector(dir, travel);
      clampArena(p.pos);
      impact(
        p,
        q,
        p.pos.clone().addScaledVector(dir, 0.6),
        1.5,
        amount,
        action,
      );
    } else if (kind === "nova") {
      fx("ring", p.pos.clone().setY(0.13), col, range / 3, 0.5);
      impact(p, q, p.pos, range, amount, action);
    } else if (kind === "field") {
      const point = origin
        .clone()
        .addScaledVector(dir, Math.min(range, p.pos.distanceTo(q.pos)));
      fx("ring", point.clone().setY(0.1), col, 1.4, 0.52);
      pending.push({ p, q, at: t + 0.5, point, r: 2.15, amount, action });
    } else {
      const count = kind === "burst" ? 3 : 1;
      for (let j = 0; j < count; j++)
        pending.push({
          p,
          q,
          at: t + j * 0.09,
          origin: origin.clone(),
          dir: dir.clone(),
          range,
          amount: amount / count,
          action,
          travel: 0,
          shot: true,
          r: kind === "wave" ? 1.18 : 0.72,
        });
    }
  }
  function stopRasengan(p) {
    if(p.rasVisual)showRasengan(p,false);
    p.ras=null;
  }
  function beginRasengan(p,q) {
    p.ras={start:t,q,launch:null,from:null,to:null,trail:t,nextSpark:t};
    p.act=t+RT.charge+RT.rush+RT.recovery;
    p.swung=t;p.swing="rasengan";
    message(p,"1 · Rasengan — charging");
    rasenganSound("charge");
  }
  function resolveRasengan(p,q) {
    const contact=q.pos.clone().setY(1.13);
    if(damage(p,q,power.skill,"skill")){
      rasenganSound("impact");
      smash(contact,1.3);
      fx("ball",contact,"#d9f9ff",.68,.12);
      for(let i=0;i<3;i++){
        const m=fx("ring",contact.clone().setY(.1+i*.22),i%2?"#37c6ff":"#bbf7ff",.48+i*.22,.21+i*.045);
        if(i>0)m.rotation.set(.5+i*.48,.7*i,.35*i);
      }
      for(let i=0;i<16;i++){
        const a=i*2.4;
        fx("shard",contact,i%3?"#44cafb":"#e5fbff",.102+i%3*.048,.24+i%4*.035,V(Math.cos(a)*5,1.2+i%3,Math.sin(a)*5));
      }
    }else {p.swing="rasengan-miss";p.swung=t;message(p,"Rasengan — target evaded");}
    stopRasengan(p);
  }
  function advanceRasengan(p) {
    const r=p.ras;if(!r)return;
    if(freeze(p)||r.q!==p.foe||p.inv-t>=.5){stopRasengan(p);return;}
    const age=t-r.start;
    showRasengan(p,effectsOn,age);
    if(age<RT.charge)return;
    if(r.launch===null){
      r.launch=t;r.from=p.pos.clone();
      r.direction=p.targetDir.clone();
      r.to=r.from.clone().addScaledVector(r.direction,Math.min(RT.range,Math.max(0,r.from.distanceTo(r.q.pos)-.68)));
      clampArena(r.to);
      message(p,"Rasengan — rush");
      rasenganSound("rush");
    }
    const u=(t-r.launch)/RT.rush;
    const old=p.pos.clone();
    p.pos.copy(rushStep(r.from,r.to,u));
    if(t>=r.trail){
      r.trail=t+.035;
      fx("shard",p.pos.clone().setY(.92),"#59dfff",.24,.18,V(-r.direction.x*3,1,-r.direction.z*3));
      fx("ring",p.pos.clone().setY(.14),"#aeefff",.23,.16);
    }
    // Contact waits for the forward strike pose, not the initial torso movement.
    if(u>=.64 && intersectsRush(old,p.pos,r.q.pos)){
      resolveRasengan(p,r.q);
    }else if(u>=1){
      stopRasengan(p);p.swing="rasengan-miss";p.swung=t;message(p,"Rasengan — missed");
    }
  }
  function action(p, a, motion) {
    const q = p.foe;
    const strike = a === "basic" ? p.nextBasic || 1 : 0;
    if (strike) a = "light";
    if (!q || p.act > t || (p.cd[a] || 0) > t) return;
    if (strike) {
      p.nextBasic = strike < 4 ? strike + 1 : 0;
      message(p, "Basic " + strike + "/4");
    }
    p.leftArmStrike = strike === 1 || strike === 3;
    if (a === "unite" && p.gauge < 100) {
      message(p, "Unite needs 100%");
      return;
    }
    p.cd[a] = t + (a === "skill" ? p.f.recovery : cooldown[a]);
    p.swing = a;
    p.visualStrike = strike;
    p.swung = t;
    if(a==="skill" && p.rasVisual){beginRasengan(p,q);return;}
    p.act =
      t +
      {
        light: 0.19,
        heavy: 0.4,
        dash: 0.16,
        skill: 0.31,
        pulse: 0.38,
        ult: 0.57,
        unite: 0.42,
      }[a];
    if (a === "dash") {
      p.dashDir
        .copy(motion.lengthSq() > 0.02 ? motion : p.targetDir)
        .normalize();
      p.dashEnd = t + 0.17;
      p.inv = t + 0.15;
      return;
    }
    if (a === "unite") {
      p.gauge = 0;
      p.hp = Math.min(10000, p.hp + 1500);
      message(p, "Unite · heal +1,500");
      launch(p, q, "nova", 5, 1200, a);
      return;
    }
    if (a === "light" || a === "heavy") {
      const r = a === "light" ? 1.35 : 1.8;
      p.pos.addScaledVector(p.targetDir, 0.28);
      clampArena(p.pos);
      const point = p.pos.clone().addScaledVector(p.targetDir, 0.95);
      impact(p, q, point, r, power[a], a, strike);
    } else {
      message(p, a === "skill" ? p.f.move : a === "ult" ? "Ultimate" : "Pulse");
      launch(
        p,
        q,
        a === "skill" ? p.f.kind : a === "pulse" ? "nova" : "wave",
        a === "skill" ? p.f.range : a === "pulse" ? 4 : 17,
        power[a],
        a,
      );
    }
  }
  function updateShots(dt) {
    for (let i = pending.length - 1; i >= 0; i--) {
      let s = pending[i];
      if (s.p.hp <= 0 || s.q.hp <= 0 || s.p.foe !== s.q) {
        if (s.m) scene.remove(s.m);
        pending.splice(i, 1);
        continue;
      }
      if (t < s.at) continue;
      if (!s.shot) {
        impact(s.p, s.q, s.point, s.r, s.amount, s.action);
        pending.splice(i, 1);
        continue;
      }
      let step = Math.min(s.range - s.travel, dt * 21),
        start = s.origin.clone().addScaledVector(s.dir, s.travel);
      s.travel += step;
      let point = s.origin.clone().addScaledVector(s.dir, s.travel),
        proj = T.MathUtils.clamp(
          s.q.pos.clone().sub(start).dot(s.dir),
          0,
          step,
        );
      if (!s.m) {
        const slash = s.action === "skill" && s.p.f.series === 3;
        const beam = s.action === "skill" && s.p.f.series === 2;
        s.m = piece(
          scene,
          slash ? "torus" : beam ? "ball" : "shard",
          s.p.f.glow,
          0,
          0,
          0,
          slash ? 2.5 : s.r,
          slash ? 1.7 : 0.65,
          beam ? 4 : 1.5,
          false,
        );
      }
      s.m.visible=effectsOn;
      s.m.position.copy(point).y = 1.15;
      s.m.rotation.y = Math.atan2(s.dir.x, s.dir.z);
      smash(point, s.r);
      if (
        start.addScaledVector(s.dir, proj).distanceTo(s.q.pos) < s.r + 0.45 ||
        s.travel >= s.range
      ) {
        if (point.distanceTo(s.q.pos) < s.r + 1)
          damage(s.p, s.q, s.amount, s.action);
        scene.remove(s.m);
        pending.splice(i, 1);
      }
    }
  }
  function simulate(dt) {
    t += dt;
    if (t >= swapAt) {
      makeRound();
      if (ended) return;
    }
    if (t > delay && t < swapAt && notice.textContent.startsWith("Round"))
      notice.textContent = "";
    for (let p of people) {
      if (freeze(p)) {stopRasengan(p);continue;}
      if(p.recoil){
        const r=recoilSample(t-p.recoil.at);
        p.pos.copy(p.recoil.from).lerp(p.recoil.to,r.push);
        p.g.rotation.y=Math.atan2(p.recoil.facing.x,p.recoil.facing.z);
        reactionPose(p,r);
        if(r.done)p.recoil=null;
        continue;
      }
      let delta = p.foe.pos.clone().sub(p.pos);
      if (delta.lengthSq() > 0.001) p.targetDir.copy(delta.normalize());
      let motion = p.ai ? (!practice && t >= delay ? ai(p) : V()) : poll(p);
      if (paused) return;
      if (t >= delay && p.inv - t < 0.5) {
        if (p.nextBasic) {
          if (t >= p.cd.light) action(p, "basic", motion);
        } else if (p.input.length && (p.i !== 0 || t >= p.act)) {
          action(p, p.input.shift(), motion);
        }
        if (p.dashEnd > t) {
          p.pos.addScaledVector(p.dashDir, dt * 26);
          if (t > p.lastTrail + 0.027) {
            fx("shard", p.pos.clone().setY(1), p.f.glow, 0.8, 0.2);
            p.lastTrail = t;
          }
        } else if (p.act <= t) p.pos.addScaledVector(motion, dt * 6.7);
        clampArena(p.pos);
      }
      advanceRasengan(p);
      const facing=p.ras?.direction||p.targetDir;
      p.g.rotation.y = Math.atan2(facing.x,facing.z);
      p.step += dt * (motion.lengthSq() > 0.02 ? 11 : 2);
      let swing = Math.sin(p.step) * (motion.lengthSq() > 0.02 ? 0.47 : 0.035),
        atk = Math.max(0, 1 - (t - (p.swung ?? -9)) / 0.32);
      if (p.naruto) {
        poseNaruto(p,{stride:swing,step:p.step,age:t-(p.swung ?? -9),kind:p.swing,strike:p.visualStrike});
      } else {
      p.legs[0].rotation.x = swing;
      p.legs[1].rotation.x = -swing;
      p.arms[0].rotation.x = -swing - 0.22 - (p.leftArmStrike ? atk * 1.5 : 0);
      p.arms[1].rotation.x = swing - 0.28 - (p.leftArmStrike ? 0 : atk * 1.5);
      p.body.rotation.set(0,atk*(p.leftArmStrike?-.52:.52),0);
      p.arms[0].rotation.y=p.arms[1].rotation.y=0;
      p.arms[0].rotation.z=-.15;p.arms[1].rotation.z=.15;
      p.body.position.y = 0.035 * Math.abs(Math.sin(p.step));
      }
      p.clouds.rotation.y += dt * 1.4;
      p.clouds.position.y = Math.sin(t * 3) * 0.09;
    }
    updateShots(dt);
    for (let i = effects.length - 1; i >= 0; i--) {
      let e = effects[i];
      e.age += dt;
      if (e.age >= e.life) {
        scene.remove(e.m);
        effects.splice(i, 1);
        continue;
      }
      let u = e.age / e.life;
      if (e.shape === "ring") e.m.scale.setScalar(e.rad * 2 * (0.38 + u * 2.5));
      else if (e.velocity) {
        e.m.position.addScaledVector(e.velocity, dt);
        e.velocity.y -= dt * 14;
        e.m.rotation.x += dt * 5;
        e.m.scale.setScalar(e.rad * (1 - u * 0.85));
      } else e.m.scale.setScalar(e.rad * (1 - u));
    }
    if (swapAt === Infinity && !people.some((p) => p.hp > 0 && p.foe?.hp > 0)) {
      swapAt = t + 1.1;
      notice.textContent = "Round complete";
    }
    musicPhase(
      people.some((p) => p.hp > 0 && p.hp <= 3333) ? "clutch" : "battle",
    );
  }
  function bar(p) {
    let n = Math.ceil(p.gauge);
    let segments = [
      [0, 3333, "#f56d7f"],
      [3333, 3333, "#ffaa57"],
      [6666, 3334, "#56e5a2"],
    ];
    return (
      "<strong>" +
      label(p) +
      '</strong><div class="hp">' +
      segments
        .map(
          ([base, cap, c]) =>
            '<b style="--c:' +
            c +
            ";--v:" +
            T.MathUtils.clamp(((p.hp - base) / cap) * 100, 0, 100) +
            '%"></b>',
        )
        .join("") +
      "</div><small>" +
      p.hp.toLocaleString("en-US") +
      " HP · " +
      Math.floor(p.gauge) +
      '% Unite</small><div class="gauge"><i style="width:' +
      n +
      '%"></i></div>'
    );
  }
  function render(dt) {
    let w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (w !== width || h !== height) {
      width = w;
      height = h;
      renderer.setSize(w, h, false);
    }
    for (let i = 0; i < views.length; i++) {
      let v = views[i],
        p = spectator(v),
        q = p.foe;
      let left = Math.floor(((i % cols) * w) / cols),
        right = Math.floor((((i % cols) + 1) * w) / cols),
        top = Math.floor((Math.floor(i / cols) * h) / rows),
        bottom = Math.floor(((Math.floor(i / cols) + 1) * h) / rows);
      v.cam.aspect = (right - left) / Math.max(1, bottom - top);
      v.cam.updateProjectionMatrix();
      camera(v, dt);
      renderer.setViewport(left, h - bottom, right - left, bottom - top);
      renderer.setScissor(left, h - bottom, right - left, bottom - top);
      renderer.render(scene, v.cam);
      let a = [p.i, p.hp, p.gauge].join(),
        b = q ? [q.i, q.hp, q.gauge].join() : "";
      if (a !== v.a) {
        v.you.innerHTML = bar(p);
        v.a = a;
      }
      if (b !== v.b) {
        v.op.innerHTML = q ? bar(q) : "";
        v.b = b;
      }
      v.op.hidden = !q;
      v.ret.hidden = !q || q.hp <= 0;
      if (!v.ret.hidden) {
        let dest = q.pos
          .clone()
          .add(V(0, 2.85, 0))
          .project(v.cam);
        v.ret.style.left = (dest.x + 1) * 50 + "%";
        v.ret.style.top = (1 - dest.y) * 50 + "%";
        v.ret.hidden = dest.z > 1 || dest.z < 0;
      }
      v.banner.textContent = effectsOn && p.msgEnd > t ? p.msg : "";
      let s =
        v.owner.hp <= 0
          ? "Eliminated · watching " + label(p)
          : !q
            ? "Bye · next round"
            : q.hp <= 0
              ? "Duel won · waiting"
              : (p.f.id===0 ? "1 · " : "") + p.f.move +
                " · " +
                ((p.cd.skill || 0) > t
                  ? (p.cd.skill - t).toFixed(1) + "s"
                  : "Ready");
      if (v.s !== s) {
        v.status.textContent = s;
        v.s = s;
      }
    }
  }
  function loop(now) {
    if (stopped) return;
    const prev=last, dt=Math.min(.065,Math.max(0,(now-prev)/1000));
    last = now;
    if (!paused && !ended) {
      clock.tick((now-prev)/1000,step=>{
        if(paused||ended)return;
        if(frameHold>0){frameHold=Math.max(0,frameHold-step);return;}
        simulate(step);
      });
      if (!ended) render(frameHold>0?0:dt);
    }
    frame = requestAnimationFrame(loop);
  }
  const api = {
    get ended() {
      return ended;
    },
    pause() {
      if (paused || ended) return;
      paused = true;
      keys.clear();
      people.forEach((p) => {
        p.input.length = 0;
        p.nextBasic = 0;
      });
      touching.x = touching.z = 0;
      musicPhase("lobby");
      onPause();
    },
    resume() {
      paused = false;
      last = performance.now();
      clock.reset();
      musicPhase("battle");
    },
    stop() {
      stopped = true;
      cancelAnimationFrame(frame);
      practiceBar?.remove();
      hud.classList.remove("practice-clean");
      canvas.removeEventListener("mousedown", mouseAttack);
      canvas.removeEventListener("contextmenu", suppressArenaMenu);
      window.removeEventListener("keydown", kd);
      window.removeEventListener("keyup", ku);
      window.removeEventListener("blur", blur);
      document.removeEventListener("visibilitychange", visibility);
      $("#touch").hidden = true;
      disposeScene(scene);
      scene.clear();
      renderer.renderLists.dispose();
      hud.innerHTML = "";
    },
  };
  const blur = () => api.pause(),
    visibility = () => {
      if (document.hidden) api.pause();
    };
  let practiceBar;
  if(practice){
    practiceBar=document.createElement("div");
    practiceBar.className="practice-tools";
    practiceBar.innerHTML='<button type="button">1 · Rasengan (E / 1)</button><button type="button">Reset target</button><button type="button">Save attack clip</button><button type="button" aria-pressed="false">Effects off</button>';
    const [strikeBtn,resetBtn,clipBtn,fxBtn]=practiceBar.children;
    fxBtn.onclick=()=>{
      effectsOn=!effectsOn;
      fxBtn.setAttribute("aria-pressed",String(!effectsOn));
      fxBtn.textContent=effectsOn?"Effects off":"Effects on";
      hud.classList.toggle("practice-clean",!effectsOn);
      for(const p of people){p.clouds.visible=effectsOn;if(!effectsOn&&p.rasVisual)showRasengan(p,false);}
      for(const e of effects)e.m.visible=effectsOn;
      for(const e of pending)if(e.m)e.m.visible=effectsOn;
    };
    strikeBtn.onclick=()=>queue(0,"skill");
    function reset(){
      if(paused||ended||t<delay)return false;
      frameHold=0;
      for(const p of people){
        stopRasengan(p);p.recoil=null;p.swing="";p.swung=-9;p.pos.set(p.i===0?3.2:-3.2,0,0);p.g.visible=true;p.hp=10000;p.gauge=0;p.msgEnd=0;p.inv=0;p.hits=0;p.comboEnd=0;p.cd={};p.input.length=0;p.nextBasic=0;p.act=0;p.dashEnd=0;
      }
      return true;
    }
    resetBtn.onclick=reset;
    if(!window.MediaRecorder||!canvas.captureStream)clipBtn.hidden=true;
    clipBtn.onclick=()=>{
      if(!reset())return;
      clipBtn.disabled=true;practiceShot=true;views.forEach(v=>camera(v,1,true));
      const stream=canvas.captureStream(30),frames=[],rec=new MediaRecorder(stream);
      rec.ondataavailable=e=>{if(e.data.size)frames.push(e.data);};
      rec.onstop=()=>{
        const a=document.createElement("a");a.href=URL.createObjectURL(new Blob(frames,{type:rec.mimeType}));a.download="Rift-Clash-Rasengan.webm";a.click();
        const url=a.href;setTimeout(()=>URL.revokeObjectURL(url),10000);stream.getTracks().forEach(x=>x.stop());clipBtn.disabled=false;practiceShot=false;
      };
      rec.start();setTimeout(()=>queue(0,"skill"),480);setTimeout(()=>rec.stop(),2450);
    };
    $("#battle").append(practiceBar);
  }
  canvas.addEventListener("mousedown", mouseAttack);
  canvas.addEventListener("contextmenu", suppressArenaMenu);
  window.addEventListener("keydown", kd);
  window.addEventListener("keyup", ku);
  window.addEventListener("blur", blur);
  document.addEventListener("visibilitychange", visibility);
  const touch = $("#touch");
  touch.hidden = !(
    matchMedia("(pointer:coarse)").matches && picks.length === 1
  );
  if (!touch.hidden) {
    $("#touchKeys").innerHTML = [
      "light",
      "heavy",
      "dash",
      "skill",
      "pulse",
      "ult",
      "unite",
    ]
      .map((a) => '<button data-act="' + a + '">' + (a==="skill" && picks[0]===0 ? "Rasengan" : a) + "</button>")
      .join("");
    $("#touchKeys").onpointerdown = (e) => {
      if (e.target.dataset.act) {
        e.preventDefault();
        queue(0, e.target.dataset.act);
      }
    };
    let stick = $("#stick");
    function drag(e) {
      let r = stick.getBoundingClientRect();
      touching.x = T.MathUtils.clamp(
        (e.clientX - r.x - r.width / 2) / 30,
        -1,
        1,
      );
      touching.z = -T.MathUtils.clamp(
        (e.clientY - r.y - r.height / 2) / 30,
        -1,
        1,
      );
    }
    stick.onpointerdown = (e) => {
      stick.setPointerCapture(e.pointerId);
      drag(e);
    };
    stick.onpointermove = (e) => {
      if (stick.hasPointerCapture(e.pointerId)) drag(e);
    };
    stick.onpointerup = stick.onpointercancel = () => {
      touching.x = touching.z = 0;
    };
  }
  makeRound();
  render(1);
  frame = requestAnimationFrame(loop);
  return api;
}
