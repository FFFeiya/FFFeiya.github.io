// 车辆：全部用代码搭的简单方块几何（车身、驾驶室、车窗、车轮、灯）。车头朝 -Z（前进方向），车中心在原点，轮胎着地 y = 0。
// 每种车的几何只建一次；每辆车一个网格 + 自己的材质（uPaint = 车漆颜色编号）。顶点颜色编号 -1 的部分用车漆色。
import * as THREE from 'three';
import { Builder } from './geom.js';
import { Z, COL } from './viewconfig.js';

const P = -1;   // 「用车漆色」

// 小轿车 / 两厢车的车身。hatch = 两厢（驾驶室一直到车尾）
function carBody(b, L, W, opts = {}) {
  const hatch = !!opts.hatch, cabCol = opts.cabCol ?? P;
  b.box(0, 0.62, 0, W, 0.62, L, Z.paint, P);                                  // 下车身（0.31~0.93）
  const cz0 = hatch ? -0.55 : -0.75, cz1 = hatch ? L / 2 - 0.12 : L / 2 - 1.05; // 驾驶室前后（-Z 是车头）
  const cl = cz1 - cz0, cc = (cz0 + cz1) / 2, cw = W * 0.86, ch = 0.58;
  b.box(0, 0.93 + ch / 2, cc, cw, ch, cl, Z.paint, cabCol, 'bottom');        // 驾驶室
  const gy0 = 1.0, gy1 = 0.93 + ch - 0.07, e = 0.012;
  // 车窗：贴在驾驶室表面、略微浮出（不产生遮挡线，只有分区线）
  b.quad([-cw / 2 + 0.1, gy0, cz1 + e], [cw / 2 - 0.1, gy0, cz1 + e], [cw / 2 - 0.1, gy1, cz1 + e], [-cw / 2 + 0.1, gy1, cz1 + e], Z.glass, COL.glass);   // 后窗
  b.quad([cw / 2 - 0.1, gy0, cz0 - e], [-cw / 2 + 0.1, gy0, cz0 - e], [-cw / 2 + 0.1, gy1, cz0 - e], [cw / 2 - 0.1, gy1, cz0 - e], Z.glass, COL.glass); // 前窗
  for (const s of [-1, 1]) {
    const x = s * (cw / 2 + e);
    const za = cz0 + 0.12, zb = cz1 - 0.12, zm = (za + zb) / 2;
    const q = (z0, z1) => (s > 0 ? b.quad([x, gy0, z1], [x, gy0, z0], [x, gy1, z0], [x, gy1, z1], Z.glass, COL.glass) : b.quad([x, gy0, z0], [x, gy0, z1], [x, gy1, z1], [x, gy1, z0], Z.glass, COL.glass));
    q(za, zm - 0.06); q(zm + 0.06, zb);
  }
  // 车轮
  const wx = W / 2 - 0.14, wz = L / 2 - 0.85;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.wheel(sx * wx, 0.33, sz * wz, 0.33, 0.24, Z.black, COL.tyre);
  // 车尾：尾灯、牌照、保险杠；车头：大灯
  b.box(0, 0.38, L / 2 + 0.03, W - 0.1, 0.16, 0.08, Z.black, COL.black);
  for (const s of [-1, 1]) {
    b.box(s * (W / 2 - 0.22), 0.8, L / 2 + 0.01, 0.34, 0.14, 0.04, Z.trim, COL.tailLight);
    b.box(s * (W / 2 - 0.25), 0.78, -L / 2 - 0.01, 0.36, 0.14, 0.04, Z.trim, COL.headLight);
  }
  b.box(0, 0.62, L / 2 + 0.01, 0.5, 0.14, 0.03, Z.trim, COL.plate);
  // 车底的黑影（贴地，实黑）
  b.flat(-W / 2 - 0.12, W / 2 + 0.12, -L / 2 + 0.1, L / 2 + 0.15, 0.025, Z.ink, COL.black);
}

function sedanGeom(L, W) { const b = new Builder(); carBody(b, L, W); return b.build(); }

function policeGeom(L, W) {
  const b = new Builder();
  carBody(b, L, W);
  for (const s of [-1, 1]) {   // 车身侧面的蓝色腰线
    const x = s * (W / 2 + 0.012);
    const a = [x, 0.55, L / 2 - 0.2], c = [x, 0.55, -L / 2 + 0.2], d = [x, 0.75, -L / 2 + 0.2], f = [x, 0.75, L / 2 - 0.2];
    if (s > 0) b.quad(a, c, d, f, Z.glass, COL.policeStripe); else b.quad(c, a, f, d, Z.glass, COL.policeStripe);
  }
  b.box(0, 1.56, 0.05, 1.2, 0.06, 0.4, Z.black, COL.black);   // 警灯底座
  return b.build();
}

function truckGeom(L, W, bus) {
  const b = new Builder();
  if (bus) {   // 大巴：一个长箱 + 一圈车窗带
    b.box(0, 1.75, 0, W, 2.9, L, Z.paint, P);
    for (const s of [-1, 1]) {
      const x = s * (W / 2 + 0.012);
      for (let z = -L / 2 + 0.8; z < L / 2 - 1.2; z += 1.6) {
        const z0 = z, z1 = z + 1.3;
        if (s > 0) b.quad([x, 1.6, z1], [x, 1.6, z0], [x, 2.7, z0], [x, 2.7, z1], Z.glass, COL.glass); else b.quad([x, 1.6, z0], [x, 1.6, z1], [x, 2.7, z1], [x, 2.7, z0], Z.glass, COL.glass);
      }
    }
    b.quad([-W / 2 + 0.2, 1.7, L / 2 + 0.012], [W / 2 - 0.2, 1.7, L / 2 + 0.012], [W / 2 - 0.2, 2.8, L / 2 + 0.012], [-W / 2 + 0.2, 2.8, L / 2 + 0.012], Z.glass, COL.glass);
    // L7：车顶的行李架边和天窗（刚超过去时镜头就在车顶上面，一整块平板看着像路面上没贴图的补丁）
    for (const s of [-1, 1]) b.box(s * (W / 2 - 0.25), 3.22, 0, 0.12, 0.08, L - 0.6, Z.black, COL.black, 'bottom');
    for (const z of [-3, 0, 3]) { b.box(0, 3.28, z, 1.3, 0.16, 1.0, Z.trim, COL.trim, 'bottom'); b.box(0, 3.38, z, 0.9, 0.04, 0.6, Z.glass, COL.glass, 'bottom'); }
  } else {     // 大货车：车头在前（-Z），后面是货箱
    const cabL = 2.3, cz = -L / 2 + cabL / 2;
    b.box(0, 0.6, 0.3, W - 0.5, 0.5, L - 0.6, Z.black, COL.black);                // 底盘
    b.box(0, 1.75, cz, W - 0.1, 2.3, cabL, Z.paint, COL.truckCab);                 // 驾驶室
    b.quad([W / 2 - 0.25, 2.0, -L / 2 - 0.012], [-W / 2 + 0.25, 2.0, -L / 2 - 0.012], [-W / 2 + 0.25, 2.75, -L / 2 - 0.012], [W / 2 - 0.25, 2.75, -L / 2 - 0.012], Z.glass, COL.glass);
    b.box(0, 2.25, cz + cabL / 2 + (L - cabL) / 2 + 0.05, W, 2.9, L - cabL - 0.1, Z.paint, P);   // 货箱
    b.box(0, 2.25, L / 2 + 0.02, 0.06, 2.6, 0.04, Z.black, COL.black);              // 后门缝
    // L7：货箱顶的黑边和横梁（同上）
    const z0 = -L / 2 + cabL + 0.15, yT = 3.72;
    for (const s of [-1, 1]) b.box(s * (W / 2 - 0.08), yT, (z0 + L / 2) / 2, 0.16, 0.12, L / 2 - z0, Z.black, COL.black, 'bottom');
    for (let z = z0 + 0.1; z < L / 2; z += 1.2) b.box(0, yT, z, W, 0.14, 0.14, Z.black, COL.black, 'bottom');
  }
  const wx = W / 2 - 0.2;
  for (const sx of [-1, 1]) for (const z of [-L / 2 + 1.3, L / 2 - 2.6, L / 2 - 1.4]) b.wheel(sx * wx, 0.5, z, 0.5, 0.32, Z.black, COL.tyre);
  for (const s of [-1, 1]) b.box(s * (W / 2 - 0.25), 0.75, L / 2 + 0.03, 0.34, 0.2, 0.04, Z.trim, COL.tailLight);
  b.flat(-W / 2 - 0.15, W / 2 + 0.15, -L / 2 + 0.1, L / 2 + 0.2, 0.025, Z.ink, COL.black);
  return b.build();
}

// 两侧双闪 / 警灯条：单独的小网格，颜色每帧改（uPaint）
function lampPair(W, y, z, w = 0.3, h = 0.14) {
  const l = new Builder(), r = new Builder();
  l.box(-(W / 2 - 0.2), y, z, w, h, 0.06, Z.signal, P);
  r.box(W / 2 - 0.2, y, z, w, h, 0.06, Z.signal, P);
  return [l.build(), r.build()];
}

// ---------------- 玩家的两厢小车（带战损等级 0~5） ----------------
function playerParts(L, W) {
  const body = new Builder();
  carBody(body, L, W, { hatch: true });
  // 蛙头：从天窗探出来的一小截（黄色圆柱 + 两只鼓眼），让镜头一眼认出是谁的车
  const frog = new Builder();
  frog.cylY(0, 1.48, 0.55, 0.36, 0.3, Z.paint, COL.frog, 12);
  for (const s of [-1, 1]) { frog.cylY(s * 0.17, 1.74, 0.5, 0.12, 0.13, Z.trim, COL.frogEye, 8); frog.cylY(s * 0.17, 1.86, 0.45, 0.055, 0.02, Z.ink, COL.pupil, 6); }
  const d = [null, new Builder(), new Builder(), new Builder(), new Builder()];
  // 1 级：车身侧面划痕（黑色斜条）
  for (const s of [-1, 1]) {
    const x = s * (W / 2 + 0.015);
    for (let k = 0; k < 3; k++) {
      const z0 = -1.2 + k * 0.9, a = [x, 0.5, z0], c = [x, 0.78, z0 + 0.7], c2 = [x, 0.82, z0 + 0.7], a2 = [x, 0.54, z0];
      if (s > 0) d[1].quad(a, a2, c2, c, Z.ink, COL.black); else d[1].quad(a, c, c2, a2, Z.ink, COL.black);
    }
  }
  // 2 级：后保险杠掉下来一边、斜挂着
  d[2].setMatrix(new THREE.Matrix4().makeRotationZ(0.28).setPosition(0.25, -0.12, 0));
  d[2].box(0, 0.4, L / 2 + 0.12, W - 0.2, 0.16, 0.1, Z.black, COL.black);
  d[2].setMatrix(null);
  // 3 级：后窗裂纹（几道折线）+ 车顶凹一块
  const zr = L / 2 - 0.12 + 0.03;
  const crack = [[-0.5, 1.05, 0.1, 1.4], [0.1, 1.4, 0.5, 1.15], [0.1, 1.4, -0.15, 1.42], [-0.2, 1.12, 0.35, 1.3]];
  for (const [x0, y0, x1, y1] of crack) {
    const nx = -(y1 - y0), ny = x1 - x0, l = Math.hypot(nx, ny), tx = (nx / l) * 0.025, ty = (ny / l) * 0.025;
    d[3].quad([x0 - tx, y0 - ty, zr], [x1 - tx, y1 - ty, zr], [x1 + tx, y1 + ty, zr], [x0 + tx, y0 + ty, zr], Z.trim, COL.trim);
  }
  d[3].box(0.35, 1.52, -0.1, 0.6, 0.04, 0.8, Z.black, COL.black);
  // 4 级：后备箱盖翘起、冒烟用的黑块
  d[4].setMatrix(new THREE.Matrix4().makeRotationX(-0.6).setPosition(0, 0.95, L / 2 - 0.2));
  d[4].box(0, 0.05, 0.35, W * 0.84, 0.05, 0.8, Z.paint, P);
  d[4].setMatrix(null);
  d[4].box(-0.4, 0.95, -L / 2 + 0.5, 0.7, 0.06, 0.6, Z.black, COL.black);
  // 5 级：只剩个架子（车身、驾驶室都没了，只有底盘、座椅、方向盘、四根柱子和车轮）
  const fr = new Builder();
  fr.box(0, 0.42, 0, W - 0.2, 0.12, L - 0.3, Z.metal, COL.metal);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) fr.box(sx * (W / 2 - 0.2), 1.0, sz * (L / 2 - 0.6) + 0.3, 0.08, 1.1, 0.08, Z.metal, COL.metal);
  for (const sz of [-1, 1]) fr.box(0, 1.55, sz * (L / 2 - 0.6) + 0.3, W - 0.3, 0.08, 0.08, Z.metal, COL.metal);
  for (const sx of [-1, 1]) fr.box(sx * (W / 2 - 0.2), 1.55, 0.3, 0.08, 0.08, L - 1.2, Z.metal, COL.metal);
  for (const sx of [-0.42, 0.42]) { fr.box(sx, 0.7, 0.3, 0.55, 0.4, 0.55, Z.black, COL.black); fr.box(sx, 1.05, 0.6, 0.55, 0.7, 0.12, Z.black, COL.black); }
  fr.box(-0.42, 1.0, -0.45, 0.4, 0.4, 0.06, Z.black, COL.black);
  const wx = W / 2 - 0.14, wz = L / 2 - 0.85;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) fr.wheel(sx * wx, 0.33, sz * wz, 0.33, 0.24, Z.black, COL.tyre);
  fr.flat(-W / 2 - 0.12, W / 2 + 0.12, -L / 2 + 0.1, L / 2 + 0.15, 0.025, Z.ink, COL.black);
  const frogLow = new Builder();   // 只剩架子时蛙坐在座椅上
  frogLow.cylY(-0.42, 0.9, 0.35, 0.34, 0.55, Z.paint, COL.frog, 12);
  for (const s of [-1, 1]) { frogLow.cylY(-0.42 + s * 0.16, 1.42, 0.3, 0.11, 0.12, Z.trim, COL.frogEye, 8); frogLow.cylY(-0.42 + s * 0.16, 1.53, 0.26, 0.05, 0.02, Z.ink, COL.pupil, 6); }
  return { body: body.build(), frog: frog.build(), frogLow: frogLow.build(), dmg: d.map((x) => (x ? x.build() : null)), frame: fr.build() };
}

// 车辆工厂：按种类出网格，带对象池。renderer.material() 负责建 G-buffer 材质。
export class VehicleFactory {
  constructor(ink, C) {
    this.ink = ink;
    const L = C.carLen, W = C.carW;
    this.geo = {
      car: sedanGeom(L, W),
      police: policeGeom(L, W),
      truck: truckGeom(C.truckLen, C.truckW, false),
      bus: truckGeom(C.truckLen, C.truckW, true),
      cross: sedanGeom(C.crossLen, C.crossW),
    };
    this.hazard = lampPair(W, 0.8, L / 2 + 0.05);
    this.hazardBig = lampPair(C.truckW, 0.95, C.truckLen / 2 + 0.06, 0.36, 0.22);   // AI2：大货车、大巴也有尾灯 / 转向灯
    this.bar = lampPair(1.5, 1.68, 0.05, 0.5, 0.16);
    this.player = playerParts(L, W);
    this.objId = 2;
  }

  mat(paint) { return this.ink.material({ paint, obj: this.objId++ }); }

  // 普通车 / 警车 / 货车 / 大巴 / 横向车；lights：警灯条或双闪的两个小网格（没有就是 null）
  make(kind) {
    const g = new THREE.Group();
    const m = new THREE.Mesh(this.geo[kind], this.mat(COL.car0));
    m.frustumCulled = false;
    g.add(m); g.userData.body = m; g.userData.kind = kind;
    if (kind === 'police' || kind === 'car' || kind === 'truck' || kind === 'bus') {
      const src = kind === 'police' ? this.bar : kind === 'car' ? this.hazard : this.hazardBig;
      g.userData.lamps = src.map((geo) => { const x = new THREE.Mesh(geo, this.mat(COL.barOff)); x.frustumCulled = false; g.add(x); return x; });
    }
    return g;
  }

  makePlayer() {
    const g = new THREE.Group(), pp = this.player, mat = this.mat(COL.player);
    const mk = (geo) => { const x = new THREE.Mesh(geo, mat); x.frustumCulled = false; g.add(x); return x; };
    g.userData.body = mk(pp.body);
    g.userData.frog = mk(pp.frog);
    g.userData.frogLow = mk(pp.frogLow);
    g.userData.dmg = pp.dmg.map((geo) => (geo ? mk(geo) : null));
    g.userData.frame = mk(pp.frame);
    g.userData.lamps = this.hazard.map((geo) => { const x = new THREE.Mesh(geo, this.mat(COL.hazardOff)); x.frustumCulled = false; g.add(x); return x; });
    g.userData.mat = mat;
    this.setDamage(g, 0);
    return g;
  }

  // 战损等级 0~5（规则里的 dmgLevel）。5 = 只剩个架子
  setDamage(g, lvl) {
    const u = g.userData;
    if (u.dmgLvl === lvl) return;
    u.dmgLvl = lvl;
    const frameOnly = lvl >= 5;
    u.body.visible = !frameOnly; u.frog.visible = !frameOnly;
    u.frame.visible = frameOnly; u.frogLow.visible = frameOnly;
    for (let k = 1; k <= 4; k++) u.dmg[k].visible = !frameOnly && lvl >= k;
    u.lamps.forEach((x) => { x.visible = !frameOnly; });
  }
}

// 简单对象池：每帧 begin()，要用就 take()，最后 end() 把没用到的藏起来
export class Pool {
  constructor(make, parent) { this.make = make; this.parent = parent; this.items = []; this.used = 0; }
  begin() { this.used = 0; }
  take() {
    if (this.used >= this.items.length) { const o = this.make(); this.parent.add(o); this.items.push(o); }
    const o = this.items[this.used++]; o.visible = true; return o;
  }
  end() { for (let i = this.used; i < this.items.length; i++) this.items[i].visible = false; }
}
