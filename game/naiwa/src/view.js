// 驾驶画面：追尾镜头 + 世界 + 墨线渲染。
// 给后面的模块用：
//   view.shake(强度米, 秒)            镜头抖动（撞车时 main.js 已经接上）
//   view.project(沿路米, 车道坐标, 高) 3D 点 → 画布像素坐标 { x, y, visible }，用来在 DOM 叠加层上贴标签、气泡
//   view.setMode('own' | 'dusk' | 'bw') / view.cycleMode()
//   view.camera / view.world.scene    想加第二个 3D 视图（例如角色小窗）时：另建一个 InkRenderer 和相机，画另一个 scene；
//                                     或者往 world.scene 里加物体（材质用 view.ink.material({ paint: COL.xxx })，几何要带 zc 属性，见 geom.js）
import * as THREE from 'three';
import { InkRenderer } from './renderer.js';
import { World } from './world.js';
import { VIEW } from './viewconfig.js';
import { Events } from './events.js';

const MODES = ['own', 'dusk', 'bw'];
const smooth = (t) => t * t * (3 - 2 * t);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export class View {
  constructor(canvas, level) {
    this.canvas = canvas; this.level = level;
    this.ink = new InkRenderer(canvas);
    if (VIEW.driveInk) { this.ink.over = VIEW.driveInk.params; this.ink.duskKeep = VIEW.driveInk.keep; this.ink.syncUniforms(); }   // L2：夜色只盖驾驶画面自己的渲染器（level2.js 的 view.driveInk）
    // F1：world<N>.js 的 WORLD（关卡框架放进 level.world）：World = 继承 World 的类（整个换掉），init(world, view) 建好后调一次
    const H = level.world || {};
    this.world = new (H.World || World)(this.ink, CONFIG, level);
    if (H.init) H.init(this.world, this);
    this.camera = new THREE.PerspectiveCamera(VIEW.fov, 16 / 9, 1.0, VIEW.drawAhead + 80);
    this.cam = { x: 0, zOff: VIEW.camBack, snap: true, shakeA: 0, shakeT: 0 };
    this.arriveClock = 0;   // 到达后过了多少秒（只影响画面：车滑进落客区）
    this.mode = VIEW.colorMode;
    this.seat = 0;   // MP：镜头跟哪辆车（多人里是「我的座位」；单人一直是 0）
    this.resize();
  }

  resize(w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight) {
    this.ink.setSize(w, h, VIEW.ss);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }

  setGame(G) { this.world.build(G); this.cam.snap = true; this.arriveClock = 0; }

  setMode(m) { this.mode = m; VIEW.colorMode = m; this.ink.setMode(m); Events.emit({ kind: 'colorMode', src: 'game', t: 0, mode: m, text: '' }); }
  cycleMode() { this.setMode(MODES[(MODES.indexOf(this.mode) + 1) % MODES.length]); }

  shake(amp = 0.35, dur = 0.5) { this.cam.shakeA = Math.max(this.cam.shakeA, amp); this.cam.shakeT = Math.max(this.cam.shakeT, dur); }
  // D5：镜头往一边「甩」一下再回来（擦身而过）。dir = ±1，amp = 看的点横向偏多少米，dur = 秒
  whip(dir = 1, amp = 1.2, dur = 0.3) { this.cam.whipD = dir * amp; this.cam.whipT = dur; this.cam.whipDur = dur; }

  // 玩家的画面位置：换道时车头偏一点，打滑时左右摆，到达后滑进落客区
  playerPose(G, dt) {
    const p = G.cars[this.seat], W = this.world, t = G.t;   // MP：按座位取自己的车
    let x = W.X(p.x), z = p.z, yaw = 0, roll = 0;
    if (p.laneT < 1) yaw = -(p.lane - p.laneFrom) * Math.sin(Math.PI * p.laneT) * 0.16;
    if (p.slide > 0) { yaw += Math.sin(t * 22) * 0.18; roll = Math.sin(t * 17) * 0.03; }
    if (p.home) return { x, z, yaw: -Math.atan(p.home.vx * W.LW), roll: 0, blink: false, hazard: false, home: true };   // FIX8：开进院门（规则 homeGate）：到达以后停在原地，不滑进落客区
    if (p.finished) {
      this.arriveClock += dt;
      const s = clamp(this.arriveClock / 2.6, 0, 1), D = Math.min(this.level.dropOffLen - 30, Math.max(14, p.v * 1.3));
      z = p.z + D * (1 - (1 - s) * (1 - s));
      const dl = this.level.dropLane ?? 3.55;   // FIX6：停在哪条道（只有两条道的路没有 3.55）
      x = x + (W.X(dl) - x) * smooth(s);
      yaw = -Math.sin(Math.PI * s) * 0.12 * Math.sign(W.X(dl) - W.X(p.x));
    }
    const blink = p.invuln > 0 && p.slide <= 0 && Math.floor(t / 0.08) % 2 === 1;
    return { x, z, yaw, roll, blink, hazard: p.finished };
  }

  frame(G, dt) {
    const p = G.cars[this.seat], pose = this.playerPose(G, dt), c = this.cam;   // MP：按座位取自己的车
    this.world.seat = this.seat;   // MP：世界里「玩家车」（车况、双闪）也按这个座位
    this.pose = pose;   // D5：效果层（fx.js）读玩家车在画面里的位置
    // 镜头：车后上方；横向平滑跟随，车速越快拉得越远
    const tx = 1.7 + (pose.x - 1.7) * (pose.home ? 0.92 : VIEW.camLeadX);   // FIX8：院门在路外面，镜头跟过去
    // 警车跟着 / 亮灯 / 拦停时镜头往后上方拉，把身后的警车也框进来
    const copBehind = !p.finished && !p.out && (p.tailBy || p.chase || p.pull > 0) ? 1 : 0;
    const tzOff = VIEW.camBack + (p.finished ? 0 : p.v) * VIEW.camSpeedBack + copBehind * VIEW.copPullBack;
    const tUp = copBehind * VIEW.copPullUp;
    if (c.snap) { c.x = tx; c.zOff = tzOff; c.up = tUp; c.snap = false; }
    else { const k = 1 - Math.exp(-VIEW.camFollowX * dt), k2 = 1 - Math.exp(-2 * dt); c.x += (tx - c.x) * k; c.zOff += (tzOff - c.zOff) * k2; c.up += (tUp - c.up) * k2; }
    const camZ = pose.z - c.zOff;
    let sx = 0, sy = 0;
    if (c.shakeT > 0) {
      c.shakeT -= dt; const a = c.shakeA * clamp(c.shakeT * 2, 0, 1);
      sx = Math.sin(G.t * 61) * a; sy = Math.cos(G.t * 47) * a * 0.6;
      if (c.shakeT <= 0) c.shakeA = 0;
    }
    let wx = 0;
    if (c.whipT > 0) {   // 甩一下：快出去、慢回来
      const u = 1 - c.whipT / c.whipDur;
      wx = c.whipD * (u < 0.25 ? u / 0.25 : 1 - (u - 0.25) / 0.75);
      c.whipT -= dt;
    }
    this.camera.position.set(c.x + sx, VIEW.camHeight + c.up + sy, -camZ);
    this.camera.lookAt(c.x + (pose.x - c.x) * 0.3 + wx, VIEW.lookHeight, -(pose.z + VIEW.lookAhead));
    this.camZ = camZ;
    if (this.ink.clipU) {
      if (VIEW.clipOn) this.ink.clipU.value.set(camZ - 3, pose.z + VIEW.clipAhead, VIEW.clipY, VIEW.clipHalfW);
      else this.ink.clipU.value.set(1, 0, 0, 0);
    }
    this.world.update(G, camZ, pose);
    this.ink.render(this.world.scene, this.camera);
  }

  // 3D 点 → 画布像素（DOM 叠加层用）
  project(trackZ, laneX, h = 0) {
    const bo = this.ink.bend ? this.ink.bend.offset(trackZ) : { x: 0, y: 0 };   // L6
    const v = new THREE.Vector3(this.world.X(laneX) + bo.x, h + bo.y, -trackZ).project(this.camera);
    const w = this.canvas.clientWidth, hh = this.canvas.clientHeight;
    return { x: (v.x * 0.5 + 0.5) * w, y: (-v.y * 0.5 + 0.5) * hh, visible: v.z > -1 && v.z < 1 };
  }

  // 同上，但横向用画面里的米（x）而不是车道坐标
  projectW(x, h, trackZ) {
    const bo = this.ink.bend ? this.ink.bend.offset(trackZ) : { x: 0, y: 0 };   // L6
    const v = new THREE.Vector3(x + bo.x, h + bo.y, -trackZ).project(this.camera);
    return { x: (v.x * 0.5 + 0.5) * this.canvas.clientWidth, y: (-v.y * 0.5 + 0.5) * this.canvas.clientHeight, visible: v.z > -1 && v.z < 1 };
  }

  // 等 GPU 画完（截图、测帧时间用）
  finish() { const gl = this.ink.r.getContext(); const px = new Uint8Array(4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }
}
