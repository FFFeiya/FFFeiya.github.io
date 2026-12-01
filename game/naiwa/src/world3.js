// 第 3 段「断头路」的景物：崭新的高速（尽头没路）→ 菜地便道 → 村道 → 鱼塘边 → 田埂 → 国道；拖拉机、三轮、大爷的车、鹅、抢路的车。
// 只影响画面；几何全部用现有的 Builder / 墨线材质搭，没有新模型文件。
import * as THREE from 'three';
import { Builder } from './geom.js';
import { VIEW, Z, COL } from './viewconfig.js';
import { Atlas, K, text } from './textures.js';
import { World } from './world.js';
import { Pool } from './vehicles.js';
import { scenery3 } from './scenery3.js';
import { signKeys3, wallKeys3, hills3, chunks } from './country3.js';
import { rivalGeom, rivalFar, RIVAL_KIND, RIVAL_COL } from './rivals3.js';
import { Herd3, herdStatic, herdLayout, herdDraw2D, HERD_COLORS } from './herd3.js';   // FIXGOOSE：赶鹅过路的画面

const P = -1;
const h01 = (a, b, c) => Drive.hash01(a, b, c);

export function frogDriver(b, x, y, z, col, hat) {   // 开车的蛙：身子、两只鼓眼、瞳孔，可以戴草帽
  b.cylY(x, y, z, 0.3, 0.55, Z.paint, col, 10);
  for (const s of [-1, 1]) { b.cylY(x + s * 0.14, y + 0.55, z - 0.1, 0.1, 0.12, Z.trim, COL.frogEye, 8); b.cylY(x + s * 0.14, y + 0.66, z - 0.14, 0.045, 0.02, Z.ink, COL.pupil, 6); }
  if (hat) { b.cylY(x, y + 0.6, z, 0.5, 0.06, Z.trim, COL.straw, 12); b.cylY(x, y + 0.66, z, 0.25, 0.18, Z.trim, COL.straw, 10); b.cylY(x, y + 0.66, z, 0.26, 0.05, Z.black, COL.black, 10); }
}
export function tractorGeom() {   // 拖拉机：机头（格栅、大灯、散热口）、驾驶棚（四柱、顶、后窗）、大后轮（轮毂、挡泥板）、小前轮、排气筒、拖钩、尾灯、牌照、开车的蛙
  const b = new Builder();
  b.box(0, 1.0, -1.1, 0.95, 0.8, 2.0, Z.paint, P); b.box(0, 1.42, -1.1, 0.12, 0.06, 1.9, Z.black, COL.black);
  b.box(0, 1.0, -2.12, 0.8, 0.6, 0.06, Z.black, COL.black); for (const s of [-1, 1]) b.box(s * 0.3, 1.15, -2.17, 0.2, 0.2, 0.05, Z.trim, COL.headLight);
  for (const s of [-1, 1]) for (let i = 0; i < 2; i++) b.box(s * 0.485, 1.05, -1.5 + i * 0.6, 0.02, 0.4, 0.4, Z.black, COL.black);
  b.box(0, 1.2, 0.9, 1.4, 0.9, 1.5, Z.paint, P); b.box(0, 0.55, 0, 0.5, 0.35, 3.4, Z.black, COL.black);
  for (const sx of [-0.72, 0.72]) for (const sz of [0.15, 1.65]) b.box(sx, 2.05, sz, 0.09, 0.95, 0.09, Z.black, COL.black);
  b.box(0, 2.58, 0.9, 1.75, 0.12, 1.85, Z.paint, P); b.box(0, 2.66, 0.9, 1.2, 0.06, 1.2, Z.black, COL.black);
  b.quad([-0.62, 1.75, 1.67], [0.62, 1.75, 1.67], [0.62, 2.45, 1.67], [-0.62, 2.45, 1.67], Z.glass, COL.glass);
  b.box(0, 1.7, 0.2, 0.5, 0.06, 0.06, Z.black, COL.black); frogDriver(b, 0, 1.65, 0.8, COL.frog, false);
  for (const s of [-1, 1]) {
    b.wheel(s * 0.88, 0.8, 1.0, 0.8, 0.36, Z.black, COL.tyre, 12); b.wheel(s * 1.03, 0.8, 1.0, 0.32, 0.1, Z.trim, COL.markYellow, 8);
    b.wheel(s * 0.62, 0.42, -1.5, 0.42, 0.25, Z.black, COL.tyre, 10); b.wheel(s * 0.72, 0.42, -1.5, 0.18, 0.1, Z.trim, COL.markYellow, 6);
    b.box(s * 0.88, 1.68, 1.0, 0.42, 0.08, 1.5, Z.paint, P); b.box(s * 0.5, 1.35, 1.69, 0.26, 0.16, 0.05, Z.trim, COL.tailLight);
  }
  b.cylY(0.32, 1.4, -1.4, 0.07, 0.95, Z.metal, COL.metal, 6); b.box(0.32, 2.4, -1.4, 0.18, 0.1, 0.18, Z.black, COL.black);
  b.box(0, 0.75, 1.75, 1.1, 0.4, 0.12, Z.black, COL.black); b.box(0, 0.55, 1.95, 0.16, 0.12, 0.4, Z.metal, COL.metal); b.box(0, 1.0, 1.7, 0.45, 0.16, 0.04, Z.trim, COL.plate);
  b.flat(-1.1, 1.1, -2.1, 2.1, 0.025, Z.ink, COL.black);
  return b.build();
}
export function trikeGeom(guide) {   // 三轮：车斗（栏板、尾板、尾灯、牌照）、车架、前叉、车把、大灯、座位、开车的蛙；大爷的斗里码着橘子筐、后面挂小黄牌
  const b = new Builder();
  b.box(0, 0.6, 0.7, 1.25, 0.14, 1.6, Z.paint, P); for (const s of [-1, 1]) { b.box(s * 0.6, 0.85, 0.7, 0.07, 0.4, 1.6, Z.paint, P); b.box(s * 0.6, 1.08, 0.7, 0.1, 0.06, 1.66, Z.black, COL.black); }
  b.box(0, 0.85, 1.48, 1.2, 0.4, 0.07, Z.paint, P); b.box(0, 0.85, -0.1, 1.2, 0.4, 0.07, Z.paint, P);
  for (const s of [-1, 1]) b.box(s * 0.48, 0.78, 1.53, 0.18, 0.14, 0.04, Z.trim, COL.tailLight);
  b.box(0, 0.74, 1.53, 0.36, 0.14, 0.03, Z.trim, COL.plate);
  b.box(0, 0.5, -0.6, 0.36, 0.2, 1.4, Z.black, COL.black); b.box(0, 0.72, -0.25, 0.5, 0.18, 0.5, Z.black, COL.black);
  for (const s of [-1, 1]) b.box(s * 0.12, 0.75, -1.28, 0.06, 0.8, 0.08, Z.metal, COL.metal);
  b.wheel(0, 0.38, -1.3, 0.38, 0.14, Z.black, COL.tyre, 10); b.wheel(0, 0.38, -1.3, 0.14, 0.17, Z.trim, COL.trim, 6);
  for (const s of [-1, 1]) { b.wheel(s * 0.64, 0.4, 0.9, 0.4, 0.16, Z.black, COL.tyre, 10); b.wheel(s * 0.73, 0.4, 0.9, 0.16, 0.06, Z.trim, COL.trim, 6); b.box(s * 0.64, 0.86, 0.9, 0.22, 0.06, 0.9, Z.black, COL.black); }
  b.box(0, 1.12, -1.12, 0.85, 0.06, 0.06, Z.black, COL.black); for (const s of [-1, 1]) b.box(s * 0.4, 1.12, -1.05, 0.1, 0.09, 0.2, Z.black, COL.black);
  b.box(0, 0.95, -1.4, 0.22, 0.22, 0.12, Z.trim, COL.headLight); b.box(0, 0.8, -1.3, 0.3, 0.06, 0.7, Z.paint, P);
  frogDriver(b, 0, 0.8, -0.25, guide ? COL.frog : COL.car4, guide);
  if (guide) {
    for (const s of [-1, 1]) for (const z of [0.4, 1.08]) b.box(s * 0.28, 0.95, z, 0.5, 0.45, 0.6, Z.wall, COL.straw);
    for (let i = 0; i < 8; i++) b.box(-0.4 + (i % 4) * 0.27, 1.22 + (i % 2) * 0.05, 0.4 + Math.floor(i / 4) * 0.68, 0.2, 0.18, 0.24, Z.paint, COL.orange);
    b.box(0.5, 1.5, 1.45, 0.05, 0.9, 0.05, Z.metal, COL.metal); b.box(0.22, 1.75, 1.45, 0.55, 0.34, 0.04, Z.trim, COL.markYellow);
  } else { b.box(0, 0.95, 0.7, 0.9, 0.4, 1.2, Z.wall, COL.straw); b.box(0.1, 1.2, 0.6, 0.5, 0.2, 0.6, Z.wall, COL.tree1); }
  b.flat(-0.75, 0.75, -1.7, 1.6, 0.025, Z.ink, COL.black);
  return b.build();
}
function gooseGeom() {   // 鹅：身子、尾巴、两只翅膀、脖子、头、橙嘴、额头的包、眼睛、腿和脚掌
  const b = new Builder();
  b.box(0, 0.44, 0.05, 0.36, 0.32, 0.6, Z.trim, COL.goose); b.box(0, 0.54, 0.4, 0.22, 0.14, 0.2, Z.trim, COL.goose);
  for (const s of [-1, 1]) b.box(s * 0.2, 0.48, 0.1, 0.05, 0.2, 0.48, Z.trim, COL.wall0);
  b.box(0, 0.78, -0.26, 0.12, 0.5, 0.12, Z.trim, COL.goose); b.box(0, 1.04, -0.34, 0.16, 0.16, 0.24, Z.trim, COL.goose);
  b.box(0, 1.0, -0.52, 0.09, 0.06, 0.16, Z.signal, COL.orange); b.box(0, 1.12, -0.44, 0.07, 0.08, 0.07, Z.signal, COL.orange);
  for (const s of [-1, 1]) { b.box(s * 0.085, 1.07, -0.36, 0.02, 0.05, 0.05, Z.ink, COL.pupil); b.box(s * 0.1, 0.16, 0.05, 0.05, 0.26, 0.05, Z.black, COL.orange); b.box(s * 0.1, 0.03, -0.02, 0.13, 0.04, 0.2, Z.black, COL.orange, 'bottom'); }
  return b.build();
}
// 远处的对手车：颜色鲜、没有黑色细件和车底黑影的简单车形（正常的车在远处全被墨线和黑影糊成黑块）
function farCarGeom() {
  const b = new Builder();
  b.box(0, 0.75, 0, 1.9, 0.9, 4.6, Z.trim, P);
  b.box(0, 1.55, 0.3, 1.6, 0.75, 2.5, Z.trim, P, 'bottom');
  for (const s of [-1, 1]) b.box(s * 0.62, 0.85, 2.33, 0.5, 0.36, 0.06, Z.signal, COL.tailLight);
  return b.build();
}
const RIVAL_N = Object.keys(RIVAL_KIND);
const PONDZ = 2060;   // 跟丢卡的鱼塘边（米）
const FAR = 42;   // 离镜头这么远换成简单车形（米）

export class World3 extends World {
  constructor(ink, C, level) {
    super(ink, C, level);
    const mk = (geo) => () => {
      const g = new THREE.Group(), m = new THREE.Mesh(geo, this.factory.mat(COL.car0));
      m.frustumCulled = false; g.add(m); g.userData.body = m; return g;
    };
    this.pools3 = {
      tractor: new Pool(mk(tractorGeom()), this.dyn), trike: new Pool(mk(trikeGeom(false)), this.dyn), guide: new Pool(mk(trikeGeom(true)), this.dyn),
      mtruck: new Pool(() => { const g = this.factory.make('truck'); g.position.y = 0; return g; }, this.dyn),
      goose: new Pool(mk(gooseGeom()), this.dyn), rival: new Pool(() => this.factory.make('car'), this.dyn), rivalFar: new Pool(mk(farCarGeom()), this.dyn),   // 第 6 段用
    };
    if (!level.ownHerd /* FIX6：第 6 段是羊，自己画 */ && (level.config.gates || []).some((g) => g.herd)) { this.herd = new Herd3(this); herdReady = this.herd.ready; }   // FIXGOOSE
    if (level.n === 3) for (const k of new Set(Object.values(RIVAL_KIND))) { this.pools3['rv_' + k] = new Pool(mk(rivalGeom(k)), this.dyn); this.pools3['rf_' + k] = new Pool(mk(rivalFar(k)), this.dyn); }   // FIX3：抢路的车各有车型
  }

  build(G) {
    if (this.static) { this.scene.remove(this.static); this.static.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }
    const C = this.C, LW = this.LW, L = this.level, sb = new Builder(), tb = new Builder(), atlas = new Atlas(2048, 2560);   // POST3：牌子多，2048 高放不下
    this.atlas = atlas; this.camFlash = []; this.signals = []; this.parked = [];
    const END = L.roadEnd, OUT = L.narrowEnd, F = C.trackLen + L.dropOffLen + 60, RH = this.RH, yM = 0.012;
    const wz = (z) => -z;
    // ---- 大地：各段一种颜色 ----
    const ground = (a, b, col) => sb.flat(-420, 420, wz(b), wz(a), -0.04, Z.ground, col);
    ground(-120, END, COL.grass); ground(END, 900, COL.field0); ground(900, 1700, COL.soil);
    ground(1700, 2400, COL.grass); ground(2400, OUT, COL.field1); ground(OUT, F, COL.grass);
    // ---- 新高速 / 国道：正常路面 ----
    const wide = (a, b) => {
      sb.flat(-RH, -0.5 * LW, wz(b), wz(a), 0, Z.roadOnc, COL.roadOnc);
      sb.flat(-0.5 * LW, 1.5 * LW, wz(b), wz(a), 0, Z.road, COL.road);
      sb.flat(1.5 * LW, RH, wz(b), wz(a), 0, Z.road, COL.roadEmerg);
      for (const x of [-0.5 * LW - 0.22, -0.5 * LW + 0.22]) sb.flat(x - 0.09, x + 0.09, wz(b), wz(a), yM, Z.mark, COL.markYellow);
      for (const x of [1.5 * LW, -RH + 0.12, RH - 0.12]) sb.flat(x - 0.09, x + 0.09, wz(b), wz(a), yM, Z.mark, COL.markWhite);
      for (let z = Math.ceil(a / 9) * 9; z + 3 < b; z += 9) for (const x of [0.5 * LW, -1.5 * LW]) sb.flat(x - 0.12, x + 0.12, wz(z + 3), wz(z), yM, Z.mark, COL.markWhite);
    };
    wide(-120, END); wide(OUT, F);
    for (const s of [-1, 1]) sb.box(s * (RH + 0.6), 0.75, wz((END - 120) / 2), 0.12, 0.35, END + 120, Z.metal, COL.metal, 'front,back');
    // ---- 窄路：两条道宽，中间一道短线，车辙，草边，大爷走的路肩 ----
    const xL = -1.5 * LW - 0.35, xR = 0.5 * LW + 0.35;
    sb.flat(xL - 1.6, xR + 3.2, wz(OUT), wz(END), -0.02, Z.ground, COL.grass);
    for (let a = END; a < OUT; a += 60) {
      const b = Math.min(OUT, a + 60);
      sb.flat(xL, xR, wz(b), wz(a), 0, Z.road, a < 900 ? COL.dirt : COL.lane);
      for (let z = a; z < b; z += 7) sb.flat(-0.5 * LW - 0.06, -0.5 * LW + 0.06, wz(z + 2.4), wz(z), yM, Z.mark, COL.markWhite);
      for (const cx of [-LW, 0]) for (const s of [-0.75, 0.75]) sb.flat(cx + s - 0.14, cx + s + 0.14, wz(b), wz(a), yM * 0.6, Z.road, COL.rut);
    }
    sb.flat(xR, xR + 1.8, wz(OUT), wz(END), yM * 0.5, Z.ground, COL.dirt);
    // ---- 路的尽头：土堆、牌子 ----
    for (let k = 0; k < 4; k++) sb.box(this.X(3) + k * 1.1 - 0.5, 0.45, wz(END + 1.5 + k * 0.5), 2.0, 0.9, 1.4, Z.ground, COL.soil);
    for (let k = 0; k < 3; k++) sb.box(this.X(0) - 1 + k * 1.2, 0.45, wz(END + 1.5 + k * 0.4), 2.0, 0.9, 1.4, Z.ground, COL.soil);
    const board = (name, lines, x, y, z, w, h, bg, fg) => {
      const cell = atlas.add(name, 512, Math.round(512 * h / w), (c, cw, ch) => {
        c.fillStyle = bg; c.fillRect(0, 0, cw, ch);
        lines.forEach((s, i) => text(c, s, cw / 2, ch * (0.03 + 0.94 * (i + 0.5) / lines.length), Math.round(ch / lines.length * 0.74), fg, cw - 24));
      });
      for (const s of [-1, 1]) sb.box(x + s * w * 0.35, y / 2, wz(z) - 0.1, 0.14, y, 0.14, Z.metal, COL.metal);
      sb.box(x, y, wz(z) - 0.06, w + 0.12, h + 0.12, 0.1, Z.black, COL.black);
      this._sign(tb, cell, x, y, wz(z), w, h);
    };
    for (const z of [60, 200, 330]) board('new' + z, z === 330 ? ['前方畅通'] : ['新高速已通车', '省 2 小时'], RH + 4.2, 4.6, z, 5.2, 2.6, K.green, K.white);
    board('end', ['道路施工', '绕行'], this.X(0) - 1.6, 1.8, END + 3, 2.6, 1.6, K.yellow, K.black);
    board('stall', ['带路', '三百'], xR + 4.6, 1.7, END + 20, 1.8, 1.4, K.white, K.black);
    // ---- 菜地：一垄一垄 ----
    for (const [a, b, c1] of [[END + 8, 900, COL.veg0], [2400, OUT, COL.veg1]]) for (let z = a; z < b - 8; z += 20) for (const s of [-1, 1]) for (let k = 0; k < 4; k++) {   // 垄拉长、少几条：原来每 100 米 160 多条，全是重复的盒子
      const x = s > 0 ? xR + 6 + k * 5 : xL - 4 - k * 5;
      sb.box(x, 0.12, wz(z + 9), 1.6, 0.32, 17.4, Z.ground, (Math.floor(z / 20) + k) % 3 ? c1 : COL.soil, 'bottom,front');
    }
    // ---- 鱼塘：左边一大片水 ----
    sb.flat(-120, xL - 2.2, wz(2380), wz(1760), -0.015, Z.ground, COL.pond);
    for (let z = 1770; z < 2370; z += 40) sb.box(xL - 2.0, 0.6, wz(z), 0.12, 1.2, 0.12, Z.metal, COL.trunk);
    board('pond', ['鱼塘', '水深'], xL - 4.4, 1.6, 1765, 1.8, 1.2, K.white, K.red);
    board('geese', ['前方有鹅'], xR + 4.8, 2.2, L.geese - 120, 3.0, 1.5, K.yellow, K.black);
    board('gd', ['国道'], RH + 3.4, 4.2, OUT + 40, 4.6, 2.4, K.blue, K.white);
    for (const g of C.gates || []) if (g.herd) herdStatic({ sb, board, xL, xR, wz, gz: g.z, len: g.len, h: g.herd, X: (u) => this.X(u), K });   // FIXGOOSE：鹅圈、塘口、预告牌、脚印
    const K3 = scenery3(this, { sb, tb, atlas, sign: (...q) => this._sign(...q), RH, xL, xR, END, OUT, GEESE: L.geese, F });   // 按第一章的密度和细节补的景物
    // ---- 合成 ----
    const grp = new THREE.Group();
    [[RH + 3.9, OUT + 285, 1], [-RH - 3.9, OUT + 240, 3], [RH + 3.9, OUT + 345, 4]].forEach(([x, z, c]) => { const g = this.factory.make('truck'); g.position.set(x, 0, wz(z)); g.userData.body.material.uniforms.uPaint.value = COL['truck' + c]; grp.add(g); });   // 国道边停着的大车：慢到路上的大车都走了，也看得见
    const add = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; grp.add(m); };
    this.parts3 = []; chunks(sb.build(), THREE, this.ink.material({ obj: 1, clip: true }), grp, this.parts3);
    add(tb.build(), this.ink.material({ obj: 1, map: atlas.texture(), keys: signKeys3(), clip: true }));
    chunks(K3.tb.build(), THREE, this.ink.material({ obj: 1, map: K3.atlas.texture(), keys: wallKeys3(), clip: true }), grp, this.parts3);
    this.static = grp; this.scene.add(grp);
    // 远山：跟着镜头走的一排平涂山（挡住远处地平线上糊成一条黑带的线）
    this.hills = new THREE.Mesh(hills3(), this.ink.material({ obj: 2 })); this.hills.frustumCulled = false; grp.add(this.hills);
  }

  update(G, camZ, pv) {
    // 跟丢卡（seg3_lost）背后的画面：车停在鱼塘边，大爷的三轮从前面骑回来。只换画面，规则里车还在终点
    const pond = this.level.n === 3 && this.view && document.body.dataset.s3 === 'pond';
    if (pond) {
      pv = Object.assign({}, pv, { x: -5.0, z: PONDZ, yaw: Math.PI / 2, roll: 0, blink: false }); camZ = PONDZ - 13;   // FIX3：车头顶着水边（和 seg3_lost 那张图一样）
      this.view.camera.position.set(9, 5.0, -(PONDZ - 3));   // 卡片挡在中间：车放在画面右边露出来，左边是鱼塘
      this.view.camera.lookAt(-14, 0.2, -(PONDZ - 6));
      if (this.ink.clipU) this.ink.clipU.value.set(1, 0, 0, 0);
    }
    super.update(G, camZ, pv);   // 乡道车流在 world.js 里跳过（o.veh），这里画
    const P3 = this.pools3, zMin = camZ - VIEW.drawBehind, zMax = camZ + VIEW.drawAhead, t = G.t;
    this.gooseView(G);
    if (this.parts3) for (const q of this.parts3) q.m.visible = q.b > camZ - 60 && q.a < camZ + VIEW.drawAhead + 60;   // FIX3
    this.hills.position.z = -(camZ + VIEW.drawAhead - 8);
    for (const k in P3) P3[k].begin();
    const put = (g, x, z, yaw, col) => {
      let s = Math.max(0.02, Math.min(1, (zMax - z) / VIEW.popInLen)); s = s * s * (3 - 2 * s);
      g.scale.set(s, s, s); g.position.set(x, 0, -z); g.rotation.set(0, yaw, 0); g.userData.body.material.uniforms.uPaint.value = col;
    };
    for (const o of G.traf) {
      if (!o.veh || o.z < zMin - 10 || o.z > zMax) continue;
      const g = P3[o.veh].take();
      put(g, this.X(Drive.ox(o)), o.z, o.kind === 'onc' ? Math.PI : 0, this.vehCol(o));
      if (o.veh === 'guide') g.position.y = Math.abs(Math.sin(t * 14)) * 0.05 * Math.min(1, o.v / 6);
    }
    if (pond) put(P3.guide.take(), 0.6, PONDZ + 4, Math.PI, COL.car3);   // 骑回来的大爷
    for (const c of G.cars) {
      if (!c.rival || c.out || c.finished || c.z < zMin - 10 || c.z > zMax) continue;
      const far = c.z - camZ > FAR, g = P3[(far ? 'rf_' : 'rv_') + (RIVAL_KIND[c.name] || 'sedan')].take();
      const yaw = c.slide > 0 ? Math.sin(t * 21 + c.id) * 0.2 : c.laneT < 1 ? -(c.lane - c.laneFrom) * Math.sin(Math.PI * c.laneT) * 0.16 : 0;
      put(g, this.X(c.x), c.z, yaw, COL[RIVAL_COL[c.name]] ?? COL['rival' + (c.id % 6)]);
    }
    if (this.herd) this.herd.update(G, zMin, zMax);   // FIXGOOSE：有 herd 的鹅群由 herd3.js 画
    for (const g of G.gates || []) {
      if (g.herd || g.z < zMin - 30 || g.z > zMax) continue;
      for (let i = 0; i < 34; i++) {
        const x = this.gooseX(g, i, t); if (x === null) continue;
        const z = g.z + 1 + (i % 17) * ((g.len - 2) / 16), wob = Math.sin(t * 5 + i * 2.1) * 0.12;
        const b = P3.goose.take();
        b.scale.set(1.3, 1.3, 1.3); b.position.set(x, Math.abs(Math.sin(t * 6 + i)) * 0.04, -z); b.rotation.set(0, -Math.PI / 2 + wob, 0);
      }
    }
    for (const k in P3) P3[k].end();
  }

  // 排在车队后面、看不见鹅的时候：右上角一块朝前的小画面，画的就是规则里这一刻的鹅群和车（位置同 gooseX，不另编）
  gooseView(G) {
    const g = G.gates && G.gates[0], p = G.cars[0];
    if (g && g.herd && typeof document !== 'undefined') {   // FIXGOOSE：排在最前面（没有小画面）时也看得出还要等多久：右上角一行「鹅还有 N 只没过」
      const show = g.st === 'cross' && p.z < g.z && g.z - p.z <= 22 && !p.out && !document.body.classList.contains('cards');
      if (show && !this.gc) { const el = document.createElement('div'); el.style.cssText = 'position:absolute;right:30px;top:185px;padding:4px 12px;background:#111;color:#ffd400;font:700 17px "Microsoft YaHei",sans-serif;border:3px solid #111;box-shadow:4px 4px 0 #111;z-index:3;'; document.getElementById('hud').appendChild(el); this.gc = el; }
      if (this.gc) { this.gc.style.display = show ? 'block' : 'none'; if (show) { const n = herdLayout(g, G.t, p.x).filter((e) => e.k !== 'herder' && e.x >= g.herd.to).length, s = n ? '鹅还有 ' + n + ' 只没过' : '鹅过完了'; if (this.gc.textContent !== s) this.gc.textContent = s; } }
    }
    const on = !!g && (g.herd ? g.st === 'pre' || g.st === 'cross' : g.st === 'shut' || g.st === 'half') && p.z < g.z - 22 && g.z - p.z < 240 && p.v < 7 && !p.out && !document.body.classList.contains('cards');
    if (!this.gv) {
      if (!on) return;
      const el = document.createElement('canvas'); el.width = 600; el.height = 340;
      el.style.cssText = 'position:absolute;right:30px;top:185px;width:300px;height:170px;border:3px solid #111;box-shadow:5px 5px 0 #111;background:#fff;z-index:3;';
      document.getElementById('hud').appendChild(el); this.gv = el;
    }
    this.gv.style.display = on ? 'block' : 'none';
    if (!on) return;
    const c = this.gv.getContext('2d'), W = 600, H = 340, zNear = g.z - (g.herd ? 8 : 14), zFar = g.z + g.len + (g.herd ? 4 : 10);   // FIXGOOSE：赶鹅过路的小画面拉近一点
    const depth = (z) => { const u = (z - zNear) / (zFar - zNear); return u / (u + 0.55) * 1.55; };   // 近大远小
    const pt = (x, z) => { const u = depth(z), k = 1 - 0.55 * u; return [W / 2 + (x + 1.7) * 62 * k, 330 - 215 * u, k]; };
    c.fillStyle = '#cfe0b4'; c.fillRect(0, 0, W, H); c.fillStyle = '#f4dcc0'; c.fillRect(0, 0, W, 112);
    const L0 = -1.5 * 3.4, L1 = 0.5 * 3.4, quad = (a, b, col) => { const q = [pt(a, zNear), pt(b, zNear), pt(b, zFar), pt(a, zFar)]; c.fillStyle = col; c.beginPath(); q.forEach((v, i) => (i ? c.lineTo(v[0], v[1]) : c.moveTo(v[0], v[1]))); c.closePath(); c.fill(); };
    quad(L0, L1, '#8b8a82'); quad(-0.5 * 3.4 - 0.08, -0.5 * 3.4 + 0.08, '#f2f2ee');
    const items = [];
    if (g.herd) { for (const e of herdLayout(g, G.t, p.x)) items.push({ z: e.z, x: this.X(e.x), herd: e }); }   // FIXGOOSE
    else for (let i = 0; i < 34; i++) { const x = this.gooseX(g, i, G.t); if (x !== null) items.push({ z: g.z + 1 + (i % 17) * ((g.len - 2) / 16), x, goose: i }); }
    for (const o of [...G.traf.filter((q) => q.rural), ...G.cars.filter((q) => q.rival && !q.out && !q.finished)]) if (o.z > zNear + 1 && o.z < zFar) items.push({ z: o.z, x: this.X(Drive.ox(o)), car: o });
    items.sort((a, b) => b.z - a.z);
    for (const it of items) {
      const [x, y, k] = pt(it.x, it.z);
      c.lineWidth = 3; c.strokeStyle = '#111';
      if (it.herd) { herdDraw2D(c, it.herd, x, y, k, G.t); continue; }   // FIXGOOSE
      if (it.car) { c.fillStyle = it.car.rival ? it.car.color : '#c14a34'; c.fillRect(x - 46 * k, y - 62 * k, 92 * k, 58 * k); c.strokeRect(x - 46 * k, y - 62 * k, 92 * k, 58 * k); continue; }
      const b = Math.abs(Math.sin(G.t * 6 + it.goose)) * 4 * k, s = k * 1.15;   // 鹅：身子、脖子、头、橙嘴、脚，朝右走
      c.fillStyle = '#f6f5ee'; c.beginPath(); c.ellipse(x, y - 24 * s - b, 22 * s, 14 * s, 0, 0, 7); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(x + 14 * s, y - 28 * s - b); c.lineTo(x + 20 * s, y - 58 * s - b); c.lineWidth = 12 * s; c.stroke(); c.lineWidth = 7 * s; c.strokeStyle = '#f6f5ee'; c.stroke();
      c.lineWidth = 3; c.strokeStyle = '#111'; c.beginPath(); c.arc(x + 21 * s, y - 60 * s - b, 8 * s, 0, 7); c.fill(); c.stroke();
      c.fillStyle = '#f08a24'; c.beginPath(); c.moveTo(x + 28 * s, y - 63 * s - b); c.lineTo(x + 42 * s, y - 58 * s - b); c.lineTo(x + 28 * s, y - 55 * s - b); c.fill(); c.stroke();
      c.strokeStyle = '#f08a24'; c.lineWidth = 4 * s; for (const d of [-6, 6]) { c.beginPath(); c.moveTo(x + d * s, y - 11 * s); c.lineTo(x + d * s + (Math.sin(G.t * 9 + it.goose + d) * 4) * s, y); c.stroke(); }
    }
    c.fillStyle = '#111'; c.fillRect(0, 0, 250, 46); c.fillStyle = '#ffd400'; c.font = '700 28px "Microsoft YaHei", sans-serif'; c.fillText('前面：鹅在过马路', 12, 33);
    if (g.herd && g.st === 'cross') { const n = herdLayout(g, G.t, p.x).filter((e) => e.k !== 'herder' && e.x >= g.herd.to).length; c.fillStyle = '#111'; c.fillRect(W - 190, 0, 190, 46); c.fillStyle = '#fff'; c.fillText('还有 ' + n + ' 只', W - 176, 33); }   // FIXGOOSE：看得出还要等多久
  }

  vehCol(o) { return o.veh === 'guide' ? COL.car3 : o.veh === 'tractor' ? COL.tractor : COL['truck' + (o.color % 5)]; }

  // 一只鹅此刻的横向位置（从左往右走）；已经走下路的不画（null）。
  // 走的时刻和规则对得上：half 秒时左道（1 道）已经空，all 秒时两条道都空
  gooseX(g, i, t) {
    const left = i % 2 === 0, tt = g.t0 === null ? 0 : t - g.t0, v = 1.1;
    const x0 = this.X(left ? 1 : 2) + (Drive.hash01(i, 3, 2) - 0.5) * 2.4;
    const clearX = left ? this.X(1.5) + 0.3 : this.X(2.5) + 0.3;                         // 走过这里，自己那条道就空了
    const start = (left ? g.half : g.all) - (clearX - x0) / v - 0.5 - Drive.hash01(i, 3, 3) * 2;
    const x = x0 + Math.max(0, tt - start) * v;
    return x > this.X(2) + 7 ? null : x;
  }
}

export const COLORS3 = { field0: '#a08a63', field1: '#8f9a5c', soil: '#7d6548', dirt: '#b59f78', lane: '#8b8a82', rut: '#97805c', veg0: '#6f9a4a', veg1: '#82a84e', roof: '#8e4a38', pond: '#6f93a5',
  tractor: '#c14a34', goose: '#f6f5ee', orange: '#f08a24', straw: '#d9b96a', rival0: '#d8d4c8', rival1: '#7a8fa6', rival2: '#b0603f', rival3: '#5f7a5a', rival4: '#54585f', rival5: '#c9a24a' };
// 只有第 3 段用的（第 6、8 段也读 COLORS3，颜色上限 128，不往那边加）
const EXTRA3 = { brick: '#b06a4c', mortar: '#c8bda6', door: '#5f7f8a', roofB: '#5f6670', roofG: '#7a7364', corn: '#7f9a48', cornB: '#9aa84e', film: '#dfe6e2', yard: '#b9ab90', barrier: '#9fb0b4', pondL: '#8fb0b4', pondD: '#55788c', pondW: '#b9d0d6', lotus: '#e29aa8', hill0: '#a9bfae', hill1: '#8fb07c', hill2: '#739a55', hill0b: '#b8cbb6', hill1b: '#a0bf8a', hill2b: '#84a962' };
let herdReady = null;   // FIXGOOSE：鹅和赶鹅人的造型载入完再截图 / 快进（main.js 等 WORLD.loaded）
export const WORLD = { World: World3, init: (w, view) => { w.view = view; }, skipTraf: (w, o) => !!o.veh, colors: Object.assign({}, COLORS3, EXTRA3, HERD_COLORS), loaded: () => herdReady };
