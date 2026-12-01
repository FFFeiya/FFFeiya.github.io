// 第 8 段「村口」的静态景物（夜里，村道 500 米）：农家院、田地、电线杆、树、村名碑、小卖部、路通家、远山、星月。
// 坐标：X 右为正，Y 高，世界 Z = -沿路米数（下面的 s 都是沿路米数）。路面半宽 kit.RH。
// 路面、草地、路口、龙门架红绿灯、护栏由 world.js 画好，这里只加景物。
import * as THREE from 'three';
import { Builder } from './geom.js';
import { Z, COL } from './viewconfig.js';
import { K, text } from './textures.js';
import { makeKit } from './kit78.js';
import { dress8 } from './detail8.js';
import { rows8, home8 } from './village8.js';

const hs = (a, b, c) => Drive.hash01(a, b, c);
const SIDE = [150, 190];   // 拖拉机拐进去的小土路（右侧）
const TS = 500;   // 路通家的位置（沿路米数）


export function buildVillage(world, G, kit) {
  const { sb, tb, atlas, RH } = kit;
  const wz = (s) => -s;

  // ---- 小工具：按给定朝向补正法线的四边形 / 三角形 ----
  const Q = (a, b, c, d, zone, col, h) => {
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    if (n[0] * h[0] + n[1] * h[1] + n[2] * h[2] < 0) sb.quad(a, d, c, b, zone, col); else sb.quad(a, b, c, d, zone, col);
  };
  const T = (a, b, c, zone, col, h) => {
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    if (n[0] * h[0] + n[1] * h[1] + n[2] * h[2] < 0) sb.tri(a, c, b, zone, col); else sb.tri(a, b, c, zone, col);
  };
  const cone = (cx, y0, cz, r, h, zone, col, seg = 5) => {
    const ap = [cx, y0 + h, cz];
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * 6.2832, a1 = ((i + 1) / seg) * 6.2832;
      T([cx + Math.cos(a0) * r, y0, cz + Math.sin(a0) * r], [cx + Math.cos(a1) * r, y0, cz + Math.sin(a1) * r], ap, zone, col,
        [Math.cos((a0 + a1) / 2), 0.4, Math.sin((a0 + a1) / 2)]);
    }
  };

  // ---- 哪些地方不能放东西 ----
  const occ = [];   // 已占用的矩形 {sd, s0, s1, x0, x1}
  const free = (sd, s0, s1, x0, x1) => !occ.some((o) => o.sd === sd && s1 > o.s0 && s0 < o.s1 && x1 > o.x0 && x0 < o.x1);
  const blocked = (s0, s1, sd, xin) => {
    if (s1 > 262 && s0 < 294) return true;
    if (s1 > 200 && s0 < 226 && xin < 40) return true;                             // 鹅过路的地方：左边塘、右边鹅圈                                         // 路口（270–286）和两边留空
    if (sd > 0 && xin < 46 && SIDE.some((z) => s1 > z - 4 && s0 < z + 16)) return true;   // 拖拉机小土路
    if (sd < 0 && s1 > 294 && s0 < 312 && xin < 30) return true;                   // 小卖部
    if (sd > 0 && s1 > 300 && s0 < 312 && xin < 24) return true;                   // 村名碑
    if (sd > 0 && s1 > 450 && s0 < TS + 45 && xin < 42) return true;   // 进院的水泥坡和路通家的院子（village8.js）
    return false;
  };

  // ---- 房子、院墙、窗在 kit78.js（和第 7 段共用）----
  const N = makeKit(world, kit);
  const house = (sd, xnear, at, w, d, floors, pl, k, big, nodoor) => N.house(sd, xnear, at, w, d, floors, pl, k, { big, nodoor });
  const yard = N.yard;

  // ---- 树、草垛 ----
  const tree = (x, s, hg, k) => {
    const z = wz(s), c = hs(k, 8, 1) < 0.5 ? COL.tree0 : COL.tree1;
    sb.box(x, hg * 0.2, z, 0.3, hg * 0.4, 0.3, Z.wall, COL.trunk, 'top,bottom');
    cone(x, hg * 0.28, z, hg * 0.34, hg * 0.5, Z.concrete, c);
    cone(x, hg * 0.55, z, hg * 0.24, hg * 0.45, Z.concrete, c);
  };
  const hay = (x, s) => {
    sb.cylY(x, 0, wz(s), 1.15, 1.3, Z.wall, COL.truck1, 6);
    cone(x, 1.3, wz(s), 1.35, 1.4, Z.wall, COL.truck1, 6);
  };

  occ.push({ sd: 1, s0: 316, s1: 344, x0: 17, x1: 36 });   // 篮球场（detail8.js）
  // ---- 1. 农家院：两排 ----
  for (const sd of [-1, 1]) for (let r = 0; r < 2; r++) {
    const xin = r === 0 ? 17 : 36;
    let s = -112 + hs(sd, r, 9) * 8;
    while (s < 536) {
      const k = (sd + 2) * 1000 + r * 5000 + Math.floor(s);
      const dense = (s >= 240 ? 0.92 : 0.82) * (r === 0 ? 1 : 0.55);
      const d = 6.5 + hs(k, 11, 1) * 3, w = 6.5 + hs(k, 12, 1) * 3, YD = d + 5 + hs(k, 13, 1) * 6, YW = 3.5 + w + 3;
      if (hs(k, 14, 1) < dense && !blocked(s, s + YD, sd, xin) && free(sd, s, s + YD, xin, xin + YW)) {
        const floors = s > 300 && hs(k, 15, 1) < 0.35 ? 2 : 1;
        house(sd, xin + 3.5 + hs(k, 16, 1) * 1.5, s + YD / 2, w, d, floors, 0.4 + hs(k, 17, 1) * 0.35, k);
        if (r === 0) yard(sd, s, s + YD, xin, YW, k);
        occ.push({ sd, s0: s, s1: s + YD, x0: xin, x1: xin + YW });
        if (hs(k, 18, 1) < 0.55) tree(sd * (xin + 1.6), s + 1.8, 4 + hs(k, 19, 1) * 2, k);
        if (r === 1 && s < 240 && hs(k, 19, 2) < 0.6) hay(sd * (xin + YW - 2), s + YD - 2);
        s += YD + hs(k, 20, 1) * (s >= 240 ? 5 : 7);
      } else s += 9;
    }
  }

  // ---- 田地：田垄条纹（0–240 米）----
  const field = (sd, s0, s1, x0, x1) => {
    sb.flat(Math.min(sd * x0, sd * x1), Math.max(sd * x0, sd * x1), wz(s1), wz(s0), 0.03, Z.ground, COL.walk);
    for (let x = x0 + 0.5; x + 1.2 < x1; x += 2.4) sb.flat(Math.min(sd * x, sd * (x + 1.2)), Math.max(sd * x, sd * (x + 1.2)), wz(s1), wz(s0), 0.045, Z.concrete, COL.tree0);
  };
  for (const sd of [-1, 1]) for (const [x0, x1, p] of [[19, 49, 0.8], [53, 85, 0.6], [89, 117, 0.45]]) {
    for (let i = 0; i < 6; i++) {
      const k = sd * 77 + i * 13 + x0, s0 = -90 + i * 56 + hs(k, 1, 2) * 6, s1 = s0 + 32 + hs(k, 2, 2) * 14;
      if (hs(k, 3, 2) < p && s1 < 252 && !blocked(s0, s1, sd, x0) && free(sd, s0, s1, x0, x1)) {
        field(sd, s0, s1, x0, x1); occ.push({ sd, s0, s1, x0, x1 });
        if (hs(k, 4, 2) < 0.5) hay(sd * (x0 + 4 + hs(k, 5, 2) * (x1 - x0 - 8)), s1 + 2.6);
      }
    }
  }

  // ---- 树（稀疏）----
  for (const sd of [-1, 1]) for (let s = -100; s < 540; s += 7) {
    const k = sd * 31 + Math.floor(s / 7), x = 18 + hs(k, 21, 3) * 60, ss = s + hs(k, 22, 3) * 6;
    if (hs(k, 23, 3) < (ss < 240 ? 0.16 : 0.3) && !blocked(ss - 2, ss + 2, sd, x) && free(sd, ss - 2, ss + 2, x - 2, x + 2)) tree(sd * x, ss, 4.2 + hs(k, 24, 3) * 3, k);
  }

  // ---- 2. 电线杆 + 横担 + 线，少数村路灯（左侧）----
  const px = -15.2;
  for (let s = 20, i = 0; s < 540; s += 40, i++) {
    const z = wz(s);
    N.pole(px, s, 8, i % 5 === 3);
    if (s + 40 < 540) for (const dx of [0.9]) sb.box(px + dx, 7.7, wz(s + 20), 0.05, 0.05, 40, Z.ink, COL.black, 'front,back');
    if (i % 4 === 2) {
      sb.box(px + 1.2, 7.0, z, 2.4, 0.1, 0.1, Z.wall, COL.trunk);
      sb.box(px + 2.4, 6.85, z, 0.8, 0.22, 0.5, Z.signal, COL.lampYelOn);
    }
  }
  for (const s of [110, 250, 410]) {   // 右侧偶尔一根村路灯
    if (kit.inInter(s, 8)) continue;
    const x = 15.2, z = wz(s);
    sb.box(x, 3.5, z, 0.2, 7, 0.2, Z.wall, COL.trunk, 'top,bottom');
    sb.box(x - 1.2, 6.9, z, 2.4, 0.1, 0.1, Z.wall, COL.trunk);
    sb.box(x - 2.4, 6.75, z, 0.8, 0.22, 0.5, Z.signal, COL.lampYelOn);
  }

  // ---- 村道小土路（拖拉机拐弯口，参考小区门口）----
  for (const sz of SIDE) {
    sb.flat(RH + 0.3, 40, wz(sz + 12), wz(sz), 0.175, Z.road, COL.roadInt);
    for (const zz of [sz - 0.6, sz + 12.6]) sb.box(RH + 2.2, 0.5, wz(zz), 0.4, 1.0, 0.4, Z.concrete, COL.concrete);
  }

  // ---- 3. 村名碑（右侧 300 米）、小卖部（左侧路口边）----
  const vill = atlas.add('village8', 320, 160, (c, w, h) => {
    c.fillStyle = K.white; c.fillRect(0, 0, w, h);
    c.fillStyle = K.black; c.fillRect(0, 0, w, 8); c.fillRect(0, h - 8, w, 8); c.fillRect(0, 0, 8, h); c.fillRect(w - 8, 0, 8, h);
    text(c, '路家村', w / 2, h / 2, 100, K.black, w - 40);
  });
  {
    const x = 17.6, z = wz(306);
    sb.box(x, 0.25, z, 2.8, 0.5, 1.3, Z.concrete, COL.concrete, 'bottom');
    sb.box(x, 1.7, z, 2.3, 2.4, 0.7, Z.concrete, COL.curb, 'bottom');
    sb.box(x, 3.0, z, 2.5, 0.22, 0.9, Z.concrete, COL.concrete);
    world._sign(tb, vill, x, 1.85, z + 0.37, 2.0, 1.0);
  }
  const shut = atlas.add('shutter8', 256, 128, (c, w, h) => {
    c.fillStyle = K.gray; c.fillRect(0, 0, w, h); c.fillStyle = K.black;
    for (let y = 6; y < h; y += 14) c.fillRect(0, y, w, 4);
  });
  const shopSign = atlas.add('shop8', 256, 96, (c, w, h) => { c.fillStyle = K.blue; c.fillRect(0, 0, w, h); text(c, '小卖部', w / 2, h / 2, 74, K.white, w - 20); });
  {
    const xc = -20.5, s = 302, cz = wz(s), w = 7, d = 7, h = 3.4, xr = xc + w / 2;   // xr = 朝路那面
    sb.box(xc, h / 2, cz, w, h, d, Z.wall, COL.wall2, 'bottom');
    sb.box(xc, h + 0.15, cz, w + 0.8, 0.3, d + 0.8, Z.concrete, COL.concrete);
    sb.box(xc, 0.1, cz, w + 0.8, 0.2, d + 0.8, Z.concrete, COL.curb, 'bottom,top');
    const cell = (cl, x, cy, zz, ww, hh, n) => tb.quad([x, cy - hh / 2, zz + ww / 2], [x, cy - hh / 2, zz - ww / 2], [x, cy + hh / 2, zz - ww / 2], [x, cy + hh / 2, zz + ww / 2],
      Z.signFace, COL.signWhite, [cl.u0, cl.v0, cl.u1, cl.v0, cl.u1, cl.v1, cl.u0, cl.v1]);
    cell(shut, xr + 0.05, 1.3, cz, 4.4, 2.3);
    cell(shopSign, xr + 0.06, 3.0, cz, 4.0, 0.9);
    world._sign(tb, shopSign, xc + 1.2, 2.7, cz + d / 2 + 0.06, 3.2, 0.9);
    sb.box(xr + 0.3, 3.3, cz + 2.6, 0.3, 0.2, 0.4, Z.signal, COL.lampYelOn);
    N.win('z', xc - 2, 1.8, cz + d / 2 + 0.06, 1.1, 1.1, 1, true, 1);
  }

  // ---- 4. 路通家（右侧 500 米，院门正对来车）：village8.js ----
  home8(world, G, kit, N, { TS, tree });

  // ---- 村尾：路在 540 米以后被院墙和房子挡住 ----
  sb.box(0, 1.75, wz(546), 76, 3.5, 0.6, Z.concrete, COL.concrete, 'bottom');
  sb.box(0, 0.4, wz(545.6), 17.4, 0.8, 0.3, Z.concrete, COL.curb, 'bottom');
  house(1, -9, 552, 18, 14, 2, 0.15, 9001, false, true);
  house(-1, 14, 548, 9, 8, 1, 0.3, 9002); house(1, 14, 548, 9, 8, 1, 0.3, 9003);
  for (const x of [-30, -22, 24, 31]) tree(x, 538, 5 + hs(x, 1, 9) * 2, x);

  dress8(world, G, kit, N, { SIDE, TS, GZ: 270, free, take: (sd, s0, s1, x0, x1) => occ.push({ sd, s0, s1, x0, x1 }) });

  rows8(world, G, kit, N, { SIDE, TS, free, take: (sd, s0, s1, x0, x1) => occ.push({ sd, s0, s1, x0, x1 }), tree, hay });

  // ---- 5. 地面延伸、远山、星月 ----
  for (const sd of [-1, 1]) sb.flat(Math.min(sd * 119, sd * 520), Math.max(sd * 119, sd * 520), wz(900), wz(-240), 0.0, Z.ground, COL.grass);
  sb.flat(-120, 120, wz(900), wz(620), 0.0, Z.ground, COL.grass);
  const ridge = (sd, xc, wd, base, amp, k) => {   // 沿路的山脊，只画朝路的一面
    const pts = [];
    for (let s = -160, i = 0; s <= 900; s += 24, i++) pts.push([s, base * (0.5 + 0.5 * hs(i, k, 1)) + amp * Math.sin(s / 53 + k) + amp * 0.6 * hs(i, k, 2)]);
    for (let i = 0; i + 1 < pts.length; i++) {
      const [sa, ha] = pts[i], [sb2, hb] = pts[i + 1];
      Q([sd * (xc - wd), 0, wz(sa)], [sd * (xc - wd), 0, wz(sb2)], [sd * xc, hb, wz(sb2)], [sd * xc, ha, wz(sa)], Z.ink, COL.glass, [-sd, 1, 0]);
    }
  };
  ridge(-1, 200, 75, 40, 12, 3); ridge(1, 215, 80, 44, 12, 5);
  const cross = (s, wd, base, amp, k, col) => {   // 路尽头的横向山
    for (let x = -520, i = 0; x < 520; x += 28, i++) {
      const ha = base * (0.45 + 0.55 * hs(i, k, 1)) + amp * Math.sin(x / 71 + k), hb = base * (0.45 + 0.55 * hs(i + 1, k, 1)) + amp * Math.sin((x + 28) / 71 + k);
      Q([x, 0, wz(s - wd)], [x + 28, 0, wz(s - wd)], [x + 28, hb, wz(s)], [x, ha, wz(s)], Z.concrete, col, [0, 1, 1]);
    }
  };
  cross(760, 150, 34, 12, 2, COL.tunnelWall);
  cross(690, 110, 22, 8, 7, COL.glass);

  // 星：沿路每隔一段放一组，落在镜头前 250~330 米、高 25~90 米
  for (let s = 236, i = 0; s < 770; s += 8, i++) for (let j = 0; j < 4; j++) {
    const k = i * 4 + j, x = (hs(k, 31, 4) - 0.5) * 420, y = 26 + Math.pow(hs(k, 32, 4), 1.3) * 64, z = wz(s + hs(k, 33, 4) * 8), r = 0.3 + hs(k, 34, 4) * 0.3;
    sb.quad([x - r, y - r, z], [x + r, y - r, z], [x + r, y + r, z], [x - r, y + r, z], Z.signal, hs(k, 35, 4) < 0.7 ? COL.flashWhite : COL.lampYelOn);
  }

  // 月亮：一个白圆片，每次绘制前跟着镜头走，永远在前方偏右的天上
  if (world.moon8) { world.scene.remove(world.moon8); world.moon8.geometry.dispose(); }
  const mb = new Builder(); mb.discZ(0, 0, 0, 9, Z.trim, COL.trim, 18);
  const moon = new THREE.Mesh(mb.build(), world.ink.material({ obj: 1 }));
  moon.frustumCulled = false;
  moon.onBeforeRender = (rd, sc, cam) => { moon.position.set(cam.position.x + 70, 64, cam.position.z - 300); moon.updateMatrixWorld(); };
  world.moon8 = moon; world.scene.add(moon);
}
