// 「架子再撞一次就散」的演出（规则 C.wreckFrame，见 notes/wreck.md）：警告、散架那一下、战败卡的字、声音。
// 只看 game.G，不改规则的局面：规则在撞散那一步就停了，其间别的车由这里接着开——只在画一帧的时候临时挪，画完放回去。
import * as THREE from 'three';
import { Builder } from './geom.js';
import { Z, COL, VIEW } from './viewconfig.js';
import { loadFrog } from './artpics.js';
import { Events } from './events.js';
import { SPEAKERS, CARDS } from './lines.js';
import { STORY } from './storyconfig.js';
import { AUDIO } from './audioconfig.js';
import { SYNTH } from './audio.js';
import { addWreckSynth } from './wrecksnd.js';
import { WRECK_TEXT, WRECK_CARDS } from './storywreck.js';

const POP = 0.3, SETTLE = 0.2;           // 轮子离开车的时刻、底盘落地用多久
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), ease = (u) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
// 四个轮子：往哪滚（车的坐标，-z 是前），初速，衰减；loop = 绕着他们转一圈再躺下
const WHEELS = [
  { sx: -1, sz: -1, dir: [-0.28, -1], v: 9, k: 0.55 },
  { sx: 1, sz: -1, dir: [0.75, -0.8], v: 5, k: 0.8 },
  { sx: -1, sz: 1, dir: [-1, 1.3], v: 3.6, k: 1.0 },
  { sx: 1, sz: 1, loop: true },
];
const CSS = `
#wreckWarn { position: absolute; left: 50%; top: 23%; transform: translateX(-50%) rotate(-2deg); display: none; padding: 4px 18px 6px; background: #fff3a0;
  border: 4px solid #d8322a; color: #d8322a; font-size: 24px; font-weight: 900; letter-spacing: 2px; white-space: nowrap; pointer-events: none; }
#wreckWarn.on { display: block; animation: wreckBeat 1s steps(2) infinite; }
#wreckWarn.new { font-size: 34px; animation: wreckPop .35s steps(4); }
body.cards #wreckWarn { display: none; }
@keyframes wreckBeat { 50% { background: #fff; box-shadow: 0 0 0 4px #d8322a; } }
@keyframes wreckPop { from { transform: translateX(-50%) scale(2.2) rotate(6deg); } }
#story .wreck-how { color: #d8322a; font-size: 22px; font-weight: 900; }
#story .c-scrap::after, #story .c-scrap .stamp { content: '散架'; }
#wreckCap { position: fixed; z-index: 5; left: 50%; bottom: 7%; transform: translateX(-50%) rotate(-1.5deg); display: none; padding: 6px 26px 9px; background: #fff; border: 5px solid #111; color: #d8322a; font-size: 36px; font-weight: 900; letter-spacing: 3px; white-space: nowrap; pointer-events: none; }
#wreckCap.on { display: block; animation: wreckPop .3s steps(4); }
body.cards #wreckCap { display: none; }
body.scrapping #hud, body.scrapping #cockpit { visibility: hidden; }
#hud .wreck-frame { color: #d8322a; font-weight: 900; }`;

export function installWreck({ game, story, view, hud, sound, level }) {
  if (!level.wreckFrame) return null;
  const C = CONFIG, W = C.carW, L = C.carLen, ink = view.ink, world = view.world;
  CARDS.scrap = Object.assign({ hint: CARDS.arrested.hint, score: WRECK_TEXT.score }, WRECK_CARDS[level.id]);
  addWreckSynth(SYNTH, AUDIO);

  // ---------- 警告 ----------
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const warn = document.createElement('div'); warn.id = 'wreckWarn'; warn.textContent = WRECK_TEXT.warn;
  document.getElementById('hud').appendChild(warn);
  const cap = document.createElement('div'); cap.id = 'wreckCap'; cap.textContent = WRECK_TEXT.scene; document.body.appendChild(cap);
  let warnT = -99, said = 0, run = null, lastHit = -99;
  const frameNow = (G) => !!C.wreckFrame && Drive.dmgLevel(G.cars[0]) >= C.dmgMax;
  Events.on('crash', () => {
    const G = game.G; if (!C.wreckFrame || !G) return;
    if (run !== G) { run = G; said = 0; warnT = -99; }
    if (G.cars[0].out || !frameNow(G)) return;
    sound.sfx('wreckwarn'); lastHit = G.t;
    if (warnT < 0) { warnT = G.t; said = 1; }
    else story.dlg.say({ who: SPEAKERS.lutong, text: WRECK_TEXT.merged, prio: STORY.prio.scream + 1, keep: 3, tag: 'wreck_merged' });
  });
  game.observers.push((G) => {   // 撞车那一声「我箱子！」说完再说
    if (said !== 1 || run !== G || G.cars[0].out || G.t < warnT + 0.9) return;
    said = 2;
    WRECK_TEXT.said.forEach((text, i) => story.dlg.say({ who: SPEAKERS.lutong, text, prio: STORY.prio.scream + 1 /* 别让「红灯红灯」把它顶掉 */, keep: 6, dur: 1.6, tag: 'wreck_said' + i }));
  });
  const hudUp = hud.update.bind(hud);
  hud.update = (s) => {
    hudUp(s);
    const on = !!(game.G && s.state === 'driving' && story.phase === 'play' && frameNow(game.G));
    const cls = !on ? '' : run === game.G && game.G.t - lastHit < 1.6 ? 'on new' : 'on';
    if (warn.className !== cls) warn.className = cls;
    if (hud.el.dmg) { hud.el.dmg.classList.toggle('wreck-frame', on); if (on) hud.set('dmg', WRECK_TEXT.hud); }
  };

  // ---------- 散架的模型（架子拆成一件一件；尺寸同 vehicles.js 的 5 级） ----------
  const root = new THREE.Group(); root.visible = false; world.scene.add(root);
  const mat = ink.material({ paint: COL.player, obj: 1 });
  const piece = (fn, parent = root) => {
    const b = new Builder(); fn(b);
    const m = new THREE.Mesh(b.build(), mat), g = new THREE.Group(); m.frustumCulled = false; g.add(m); parent.add(g); g.userData.m = m; return g;
  };
  const chassis = piece((b) => {
    b.box(0, 0, 0, W - 0.2, 0.12, L - 0.3, Z.metal, COL.metal);
    for (const s of [-1, 1]) b.box(s * (W / 2 - 0.3), -0.05, 0, 0.14, 0.14, L - 0.5, Z.black, COL.black);
    for (const z of [-1.55, 1.55]) b.box(0, -0.03, z, W - 0.1, 0.1, 0.12, Z.black, COL.black);
    b.box(0, 0.16, -1.5, 0.7, 0.28, 0.7, Z.black, COL.black); b.box(0, 0.32, -1.5, 0.5, 0.06, 0.5, Z.metal, COL.metal);   // 发动机
    for (const sx of [-0.42, 0.42]) { b.box(sx, 0.2, 0.3, 0.55, 0.3, 0.55, Z.black, COL.black); b.box(sx, 0.58, 0.6, 0.55, 0.62, 0.12, Z.black, COL.black); }
    b.box(0.2, 0.3, 1.6, 0.8, 0.48, 0.55, Z.concrete, COL.signBlue); b.box(0.2, 0.56, 1.6, 0.3, 0.05, 0.08, Z.black, COL.black);   // 路通的箱子
  });
  const shadow = piece((b) => b.flat(-W / 2 - 0.12, W / 2 + 0.12, -L / 2 + 0.1, L / 2 + 0.15, 0.025, Z.ink, COL.black));
  const wheels = WHEELS.map((w) => {
    const g = piece((b) => { b.wheel(0, 0, 0, 0.33, 0.24, Z.black, COL.tyre, 16); for (const s of [-1, 1]) { b.wheel(s * 0.125, 0, 0, 0.17, 0.02, Z.metal, COL.metal, 10); b.box(s * 0.14, 0.09, 0, 0.02, 0.1, 0.05, Z.black, COL.black); } });
    const m = g.userData.m, lean = new THREE.Group(); g.remove(m); lean.add(m); g.add(lean);
    return Object.assign({ g, m, lean, x0: w.sx * (W / 2 - 0.14), z0: w.sz * (L / 2 - 0.85) }, w);
  });
  const posts = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) posts.push({ sx, sz, g: piece((b) => b.box(0, 0.55, 0, 0.08, 1.1, 0.08, Z.metal, COL.metal)), t: 1.05 + posts.length * 0.28 });
  const bars = [
    ...[-1, 1].map((s) => ({ g: piece((b) => b.box(0, 0, 0, W - 0.3, 0.08, 0.08, Z.metal, COL.metal)), at: [0, 1.55, s * (L / 2 - 0.6) + 0.3], to: [0.15 * s, 0.07, s * (L / 2 + 0.5)], yaw: 0.25 * s })),
    ...[-1, 1].map((s) => ({ g: piece((b) => b.box(0, 0, 0, 0.08, 0.08, L - 1.2, Z.metal, COL.metal)), at: [s * (W / 2 - 0.2), 1.55, 0.3], to: [s * (W / 2 + 0.55), 0.07, 0.2], yaw: -0.2 * s })),
  ];
  bars.forEach((b, i) => { b.t = 0.6 + i * 0.14; });
  const grip = piece((b) => {   // 方向盘：一圈 + 辐条，断了的转向柱
    const n = 14;
    for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * Math.PI * 2; b.setMatrix(new THREE.Matrix4().makeRotationZ(a).setPosition(Math.cos(a) * 0.2, Math.sin(a) * 0.2, 0)); b.box(0, 0, 0, 0.045, 0.1, 0.045, Z.black, COL.black); }
    b.setMatrix(null); b.box(0, 0, 0, 0.36, 0.05, 0.03, Z.black, COL.black); b.box(0, -0.08, 0, 0.05, 0.16, 0.03, Z.black, COL.black); b.box(0, 0, 0, 0.11, 0.11, 0.06, Z.black, COL.black); b.box(0, 0, -0.14, 0.04, 0.04, 0.26, Z.metal, COL.metal);
  });
  // 两只：圆柱替身先顶着，真模型到了换上（loadFrog 走 loader 的 fetchBytes）。第 5 段后座还有家长和孩子
  const near = (hex) => { const v = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), a = v(hex); return Object.entries(VIEW.colors).filter(([k, h]) => k !== 'frog' && k !== 'player' && /^#/.test(h)).filter(([, h]) => v(h)[0] - v(h)[2] > 50 && v(h)[1] > 150 /* 别挑到灰的 */).map(([k, h]) => [v(h).reduce((s, x, i) => s + (x - a[i]) ** 2, 0), COL[k]]).sort((x, y) => x[0] - y[0])[0][1]; };   // 路通的淡黄绿：取这一段颜色表里最近的
  const FROGS = [['naiwa_drive.glb', COL.frog, -0.42], ['lutong_calm.glb', near('#d8d080'), 0.42]];
  if (level.id === 'level5') FROGS.push(['parent_baby.glb', COL.cross, -0.5]);
  const people = new THREE.Group(); root.add(people);
  const stub = piece((b) => { for (const x of [-0.42, 0.42]) { b.cylY(x, 0.02, 0.2, 0.31, 0.58, Z.paint, COL.frog, 12); for (const e of [-1, 1]) b.cylY(x + e * 0.15, 0.57, 0.15, 0.1, 0.12, Z.trim, COL.frogEye, 8); } }, people);
  const who = {};
  const ready = Promise.all(FROGS.map(async ([f, col, x]) => {
    const n = f.replace('.glb', ''), back = n.startsWith('parent'), g = await loadFrog({ view, world, scene: world.scene }, n, col);
    g.scale.setScalar(back ? 1.05 : 1.1); g.position.set(x, back ? -0.2 : 0, back ? 1.35 : 0.25); g.rotation.y = Math.PI;
    people.add(g); who[n] = g;
  })).then(() => { stub.visible = false; }, (e) => { console.warn('散架用的模型没载到：' + (e && e.message)); for (const k in who) who[k].visible = false; });

  // ---------- 那一下 ----------
  let S = null;   // { G, t, cue, pose, side, cars }
  const at = (w, t) => {   // 轮子在车坐标里的位置、朝向、滚了多远
    const u = Math.max(0, t - POP);
    if (w.loop) {
      const T = 3.0, q = ease(u / T), dir = -S.side, a = Math.atan2(w.z0, w.x0) + q * Math.PI * 2.25 * dir, r0 = Math.hypot(w.x0, w.z0), r = r0 + (2.7 - r0) * ease(u / 0.8);
      return { x: Math.cos(a) * r, z: Math.sin(a) * r, head: -a, d: q * 18 * dir, fall: u - T };
    }
    const d = (w.v / w.k) * (1 - Math.exp(-w.k * u)), n = Math.hypot(w.dir[0], w.dir[1]);
    return { x: w.x0 + (w.dir[0] / n) * d, z: w.z0 + (w.dir[1] / n) * d, head: Math.atan2(-w.dir[0], -w.dir[1]), d, fall: w.v > 8 ? -1 : u - 2.6 };
  };
  function pose(t) {
    const fall = clamp((t - POP) / SETTLE, 0, 1), drop = 0.27 * fall * fall, b0 = t - POP - SETTLE;
    const bounce = b0 > 0 ? Math.abs(Math.sin(b0 * 13)) * 0.1 * Math.exp(-b0 * 6) : 0, y = 0.42 - drop + bounce;
    chassis.position.set(0, y, 0); chassis.rotation.z = t < POP ? Math.sin(t * 70) * 0.03 : 0; shadow.visible = t < POP;
    people.position.y = y + 0.02 + bounce * 0.8;
    const steer = t < 1.9 ? 0 : Math.sin((t - 1.9) * 3.4) * 0.85;   // 车没了，他还在打方向
    grip.position.set(-0.42, y + 0.6, -0.07); grip.rotation.set(-0.5, 0, steer);
    if (who.naiwa_drive) who.naiwa_drive.rotation.z = steer * -0.12;
    if (who.lutong_calm) who.lutong_calm.rotation.y = Math.PI + ease((t - 2.4) / 0.5) * 0.75;   // 路通转过头看他
    for (const w of wheels) {
      const q = at(w, t), tip = clamp(q.fall / 0.45, 0, 1), k = tip * tip, hop = t > POP && t < POP + 0.5 ? Math.sin(((t - POP) / 0.5) * Math.PI) * 0.35 : 0;
      w.g.position.set(q.x, 0.33 - 0.2 * k + hop, q.z); w.g.rotation.y = t < POP ? 0 : q.head;
      w.lean.rotation.z = t < POP ? w.sx * 0.12 * (t / POP) : k * Math.PI / 2; w.m.rotation.x = -q.d / 0.33;
    }
    for (const p of posts) {
      const u = clamp((t - p.t) / 0.55, 0, 1);
      p.g.position.set(p.sx * (W / 2 - 0.2 + 0.14 * u), y + 0.04 - (y - 0.02) * u * 0.8, p.sz * (L / 2 - 0.6) + 0.3); p.g.rotation.z = -p.sx * u * u * 1.53;
    }
    for (const b of bars) {
      const u = clamp((t - b.t) / 0.5, 0, 1), k = u * u, y0 = b.at[1] - drop;
      b.g.position.set(b.at[0] + (b.to[0] - b.at[0]) * u, y0 + (b.to[1] - y0) * k, b.at[2] + (b.to[2] - b.at[2]) * u); b.g.rotation.set(0, b.yaw * u, Math.sin(u * Math.PI) * 0.5);
    }
  }
  // 别的车：接着开；同一条道上的停在残骸前面，红灯前停，跟着前车；旁边道的照走；已经过了残骸的不管
  const X = (o) => (o.x !== undefined ? o.x : o.lane), len = (o) => o.len || C.carLen;
  function startCars(G) {
    const p = G.cars[0];
    return [...G.traf, ...G.cars.slice(1).filter((c) => !c.out && !c.finished) /* 第 3 段的对手车 */].filter((o) => o.z > -1000 && Math.abs(o.z - p.z) < 320).map((o) => ({ o, d: 0, v: Math.abs(o.v || 0), v0: Math.abs(o.v || 0), dir: o.kind === 'onc' || (o.rural && o.rural.dir < 0) ? -1 : 1 }));
  }
  function moveCars(dt) {
    const p = S.G.cars[0];
    for (const c of S.cars) {
      if (c.push) { c.v = 0; if (Math.abs(c.d) < 4) c.d += c.push * 12 * dt * Math.max(0.1, 1 - Math.abs(c.d) / 4); continue; }
      const z = c.o.z + c.d; let gap = 1e9;
      const see = (oz, l, ox, w) => { const q = (oz - z) * c.dir; if (q > 0 && Math.abs(ox - X(c.o)) < w) gap = Math.min(gap, q - (l + len(c.o)) / 2); };
      see(p.z, L + 8, p.x, 1.1);
      for (const e of S.cars) if (e !== c) see(e.o.z + e.d, len(e.o) + 3, X(e.o), 0.7);
      if (c.dir > 0) for (const it of S.G.W.inters) if (!it.noCross && Drive.lightState(it, S.G.t + S.t).phase !== 'g') see(it.z - 3, 2, X(c.o), 9);
      const want = gap < 1e8 ? Math.min(c.v0, Math.sqrt(Math.max(0, 12 * gap))) : c.v0;
      c.v = gap <= 0.05 ? 0 : c.v > want ? Math.max(want, c.v - 14 * dt) : Math.min(want, c.v + 2.5 * dt);
      c.d += c.v * c.dir * dt;
    }
  }
  const CUES = [[0.02, 'scrapclang'], [POP + SETTLE, 'scrapdrop'], [0.75, 'scrapbar'], [1.2, 'scrapbar'], [1.6, 'scrapbar'], [2.0, 'scrapbar'], [POP + 3.2, 'scraphub']];
  function begin(G) {
    const p = G.cars[0], x = world.X(p.x);
    S = { G, t: 0, cue: 0, pose: { x, z: p.z, yaw: 0, roll: 0, blink: false, hazard: false }, side: x > world.X(2) ? -1 : 1, cars: startCars(G) };
    root.position.set(x, 0, -p.z); root.visible = true; document.body.classList.add('scrapping');
    for (const c of S.cars) { const q = c.o.z - p.z; if (Math.abs(q) < (len(c.o) + L) / 2 + 0.8 && Math.abs(X(c.o) - p.x) < 0.8) c.push = Math.sign(q) || 1; }   // 撞上的那辆往后弹开，别压着残骸
  }
  function end() { S = null; root.visible = false; document.body.classList.remove('scrapping'); cap.className = ''; }
  const pp = view.playerPose.bind(view);
  view.playerPose = (G, dt) => (S ? Object.assign({}, S.pose) : pp(G, dt));
  // 镜头：从车后绕到侧前方，落在两只的正面
  const END = { x: 2.3, y: 1.7, z: -3.6 };
  const camOf = (t) => ease((t - 0.35) / 1.5);
  const up = world.update.bind(world);
  world.update = (G, camZ, pv) => {
    if (!S) return up(G, camZ, pv);
    const keep = S.cars.map((c) => c.o.z), u = camOf(S.t), cx = S.pose.x + S.side * END.x, cz = S.pose.z - END.z, t = G.t;
    S.cars.forEach((c, i) => { const z = keep[i] + c.d; c.o.z = u > 0.1 && Math.abs(z - cz) < len(c.o) / 2 + 1.5 && Math.abs(world.X(X(c.o)) - cx) < 2.2 ? -5000 : z; });   // 挡在镜头上的那辆不画
    G.t = S.t + S.t0;   // 路口的横向车、灯接着走
    try { up(G, camZ, Object.assign({}, pv, { x: pv.x + 500 }) /* 夜里、雾里的车灯跟着车走：车没了，灯挪到看不见的地方 */); } finally { G.t = t; S.cars.forEach((c, i) => { c.o.z = keep[i]; }); }
    world.player.visible = false;
  };
  const rd = ink.render.bind(ink);
  ink.render = (scene, camera, ...a) => {
    if (S && scene === world.scene) {
      const u = camOf(S.t), sx = S.t < 0.6 ? Math.sin(S.t * 61) * 0.22 * (1 - S.t / 0.6) : 0, fx = camera.position.x, fy = camera.position.y, r0 = camera.position.z + S.pose.z;
      const th = u * Math.atan2(S.side * END.x, END.z), r = r0 + (Math.hypot(END.x, END.z) - r0) * u;
      camera.position.set(S.pose.x + Math.sin(th) * r + (fx - S.pose.x) * (1 - u) + sx, fy + (END.y - fy) * u, -S.pose.z + Math.cos(th) * r);
      camera.lookAt(S.pose.x, 1.2 - 0.5 * u, -S.pose.z - 3 * (1 - u));
    }
    return rd(scene, camera, ...a);
  };
  const vf = view.frame.bind(view);
  view.frame = (G, dt) => {
    if (!(G && game.G === G && game.endInfo && game.endInfo.kind === 'scrap')) { if (S) end(); return vf(G, dt); }
    if (!S || S.G !== G) { begin(G); S.t0 = G.t; }
    S.t += dt; if (dt > 0) moveCars(dt);
    while (S.cue < CUES.length && S.t >= CUES[S.cue][0]) { if (dt > 0 && dt < 0.2) sound.sfx(CUES[S.cue][1]); S.cue++; }
    cap.className = S.t > 0.7 ? 'on' : '';
    pose(S.t);
    const t = G.t; G.t = S.t0 + S.t;   // 效果层（「咣」的字、烟）的钟接着走
    try { vf(G, dt); } finally { G.t = t; }
  };
  const api = {   // 截图、核对用：seek(秒) 直接跳到失败后这一秒
    get S() { return S; }, ready, warn, who,
    seek(t) { if (!S || S.G !== game.G) { begin(game.G); S.t0 = game.G.t; } while (S.t < t) { S.t += 1 / 60; moveCars(1 / 60); } view.frame(game.G, 0); hud.update(game.snapshot()); view.finish(); },
  };
  window.__wreck = api;
  return api;
}
