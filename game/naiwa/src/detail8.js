// 第 8 段「村口」的路侧景物和路面细节（按第一段的标准补的）：护栏立柱、路面标线、大棚、水渠、树干刷白的杨树、村口横幅、
// 宣传栏、村委会、篮球架、墙上的标语、路边停的车、灯笼、鞭炮纸屑、路通家的院子。房子和院门在 kit78.js，其余在 scenery8.js。
import { Z, COL } from './viewconfig.js';
import { K, text } from './textures.js';
import { tractorGeom, trikeGeom } from './world3.js';
import * as THREE from 'three';
import { glowText } from './village8.js';

const hs = (a, b, c) => Drive.hash01(a, b, c);

export function dress8(world, G, kit, N, R) {
  const { sb, RH, LW, inInter, atlas } = kit, { Q, box, flat, cone, wire, sag, signZ, signX, sign, board, pole, bush, tuft, broadleaf, lantern, wz } = N;
  const { free, take, SIDE, TS, GZ } = R, yM = 0.012, xEm = 1.5 * LW;
  const inSide = (z, m = 0) => SIDE.some((s) => z > s - 1 - m && z < s + 13 + m);
  const bad = (sd, z, m = 4) => inInter(z, m) || (sd > 0 && inSide(z, m));

  // ---- 1. 护栏立柱（公共的护栏只有一条板）、路边的草和石子、路面补丁、道钉 ----
  for (let z = -96; z < 536; z += 4) for (const s of [-1, 1]) {
    if (inInter(z, 1)) continue;
    if (s > 0 && z > 450) continue;   // 进院的水泥坡：护栏断开
    if (z % 8 === 0) box(s * 13.72, 0.5, z, 0.16, 1.0, 0.16, Z.metal, COL.metal, 'bottom');
    const x = s * 13.53;
    if (z % 16 === 0) box(x - s * 0.04, 0.96, z, 0.14, 0.12, 0.06, Z.signal, COL.lampYelOn);
    if (hs(z, s, 101) < 0.7 && !bad(s, z)) tuft(s * (9.8 + hs(z, s, 102) * 3), 0.16, z + 1, z);
    if (hs(z, s, 103) < 0.2 && !bad(s, z)) box(s * (9.5 + hs(z, s, 104)), 0.26, z + 2, 0.34, 0.2, 0.3, Z.concrete, COL.concrete, 'bottom');
  }
  for (let z = 12; z < 500; z += 18) if (!inInter(z, 4)) for (const x of [0.5 * LW, -0.5 * LW]) box(x, 0.03, z, 0.16, 0.06, 0.16, Z.signal, COL.lampYelOn, 'bottom,front');
  for (let i = 0; i < 26; i++) { const z = -10 + i * 20, x = world.X(Math.floor(hs(i, 1, 105) * 4)) + (hs(i, 2, 105) - 0.5); if (!inInter(z, 10)) flat(x - 1, x + 0.8, z, z + 2 + hs(i, 3, 105) * 2.5, 0.006, Z.roadOnc, COL.roadInt); }
  const slow = atlas.add('slow8', 128, 160, (c, w, h) => { c.fillStyle = K.gray; c.fillRect(0, 0, w, h); text(c, '慢', w / 2, h / 2, 120, K.white, w); });
  for (const L of [2, 3]) { world._flatSign(kit.tb, slow, world.X(L), wz(306), 1.9, 5.2); world._flatSign(kit.tb, slow, world.X(L), wz(222), 1.9, 5.2); }
  for (const z0 of [236, 296, 322]) for (let k = 0; k < 3; k++) flat(-0.5 * LW + 0.4, xEm - 0.2, z0 + k, z0 + k + 0.4, yM, Z.mark, COL.markWhite);
  for (const L of [2, 3]) { const x = world.X(L), z = 248; flat(x - 0.13, x + 0.13, z, z + 3.4, yM, Z.mark, COL.markWhite); sb.tri([x - 0.5, yM, wz(z + 3.2)], [x + 0.5, yM, wz(z + 3.2)], [x, yM, wz(z + 5)], Z.mark, COL.markWhite); }

  // ---- 2. 进村前的田野：水渠、塑料大棚、杨树、稻草人、田埂、井房 ----
  for (const s of [-1, 1]) for (const [a, b] of s > 0 ? [[-90, 146], [164, 186], [206, 250]] : [[-90, 250]]) {   // 路边水渠
    for (let q = a; q < b - 5; q += 6) if (free(s, q, q + 6, 16.5, 18)) { flat(s * 14.9, s * 16.1, q, q + 6, 0.02, Z.glass, COL.terminalGlass); for (const x of [14.8, 16.2]) box(s * x, 0.12, q + 3, 0.2, 0.24, 6, Z.concrete, COL.curb, 'bottom'); }
  }
  const bows = (sd, s0, len, x0, w) => {   // 大棚：半圆筒、骨架、卷帘
    if (!free(sd, s0, s0 + len, x0, x0 + w)) return; take(sd, s0, s0 + len, x0, x0 + w);
    const n = 6, xc = sd * (x0 + w / 2), P = (i, z) => { const a = Math.PI * i / n; return [xc + Math.cos(a) * w / 2, Math.sin(a) * w * 0.42, wz(z)]; };
    for (let z = s0; z < s0 + len - 0.1; z += 4) for (let i = 0; i < n; i++) {
      const a = P(i, z), b = P(i + 1, z), c = P(i + 1, z + 4), d = P(i, z + 4), nx = Math.cos(Math.PI * (i + 0.5) / n), ny = Math.sin(Math.PI * (i + 0.5) / n);
      Q(a, b, c, d, Z.trim, COL.terminalGlass, [nx, ny, 0]);
      const u = (q) => [xc + (q[0] - xc) * 1.02, q[1] * 1.02, q[2]], v = (q) => { const o = u(q); return [o[0], o[1], o[2] - 0.14]; };
      Q(u(a), u(b), v(b), v(a), Z.black, COL.black, [nx, ny, 0]);
    }
    for (let i = 0; i < n; i++) { const a = P(i, s0), b = P(i + 1, s0); N.T(a, b, [xc, 0, wz(s0)], Z.concrete, COL.wall2, [0, 0, 1]); }
    box(xc, 1.0, s0 - 0.04, 1.1, 2.0, 0.08, Z.wall, COL.trunk, 'bottom');
  };
  bows(1, -30, 28, 48, 6); bows(1, 4, 32, 48, 6); bows(1, 4, 32, 56, 6); bows(-1, 120, 36, 48, 6); bows(-1, 120, 36, 56, 6); bows(1, 110, 32, 48, 6); bows(1, 224, 28, 17.5, 6);
  for (let z = -80; z < 250; z += 13) for (const s of [-1, 1]) {   // 杨树：树干下半截刷白
    const zz = z + (s > 0 ? 6 : 0), k = Math.round(zz) * 2 + s; if (bad(s, zz, 3) || hs(k, 1, 106) < 0.2 || !free(s, zz - 1.4, zz + 1.4, 16, 18.4) || (zz > 198 && zz < 228)) continue;
    const x = s * 16.9, H = 7 + hs(k, 2, 106) * 2; box(x, 0.6, zz, 0.36, 1.2, 0.36, Z.trim, COL.trim, 'bottom'); box(x, H * 0.4, zz, 0.28, H * 0.7, 0.28, Z.wall, COL.trunk, 'bottom');
    for (let i = 0; i < 3; i++) cone(x, H * (0.35 + i * 0.19), wz(zz), 1.25 - i * 0.28, H * 0.34, Z.wall, i % 2 ? COL.tree1 : COL.tree0, 6);
  }
  for (const [sd, z, x] of [[-1, 30, 24], [1, 84, 24], [-1, 205, 23]]) {   // 稻草人
    box(sd * x, 1.0, z, 0.12, 2.0, 0.12, Z.wall, COL.trunk, 'bottom'); box(sd * x, 1.4, z, 1.7, 0.12, 0.12, Z.wall, COL.trunk); box(sd * x, 1.25, z, 0.7, 0.8, 0.3, Z.paint, COL.signRed); sb.cylY(sd * x, 1.8, wz(z), 0.22, 0.4, Z.wall, COL.truck1, 7); cone(sd * x, 2.15, wz(z), 0.5, 0.35, Z.wall, COL.truck1, 7);
  }
  for (const [sd, z, x] of [[1, 60, 18.5], [-1, 100, 18.5]]) { box(sd * x, 1.0, z, 2, 2, 2, Z.concrete, COL.wall2, 'bottom'); N.roof(sd * x - 1, sd * x + 1, wz(z) - 1, wz(z) + 1, 2, 0.8, COL.tunnelWall, true, 0.25); box(sd * x, 0.85, z - 1.02, 0.8, 1.5, 0.06, Z.wall, COL.trunk); wire([sd * (x - 1.2), 0.9, wz(z)], [sd * 15.6, 0.3, wz(z)], 0.08); }

  // ---- 3. 右边也立电线杆、路灯；从村口开始灯杆上挂红灯笼 ----
  for (let s = 40; s < 540; s += 40) { if ((s > 440 && s < TS + 45) || inInter(s, 8) || inSide(s, 1) || Math.abs(s - TS) < 24) continue; pole(15.6, s, 8, s === 120 || s === 360); }
  const lamps = [];
  for (let s = 300; s < 500; s += 40) for (const sd of [-1, 1]) lamps.push([sd, sd > 0 ? s + 20 : s]);
  for (const [sd, s] of [[-1, 60], [1, 130], [-1, 170], [1, 215], [-1, 240], ...lamps]) {
    if (bad(sd, s, 2) || (sd > 0 && s > 440) || (sd > 0 && (Math.abs(s - 300) < 12 || Math.abs(s - 420) < 30))) continue;
    const x = sd * (RH + 1.2); box(x, 3.4, s, 0.16, 6.8, 0.16, Z.metal, COL.metal, 'bottom'); box(x, 0.25, s, 0.4, 0.5, 0.4, Z.concrete, COL.concrete, 'bottom'); box(x - sd * 0.8, 6.7, s, 1.7, 0.12, 0.14, Z.metal, COL.metal); box(x - sd * 1.5, 6.6, s, 0.8, 0.16, 0.36, Z.signal, COL.lampYelOn); box(x, 6.95, s, 0.8, 0.06, 0.5, Z.glass, COL.glass);
    if (s >= 290) { box(x, 5.2, s, 1.5, 0.08, 0.08, Z.metal, COL.metal); for (const e of [-0.65, 0.65]) lantern(x + e, 4.62, wz(s), 0.36); }
  }

  // ---- 4. 路口：警示牌、转角桩、配电箱、凸面镜、灯架上的灯笼 ----
  const trf = atlas.add('light8', 128, 160, (c, w, h) => { c.fillStyle = K.white; c.fillRect(0, 0, w, h); c.fillStyle = K.black; c.beginPath(); c.moveTo(w / 2, 4); c.lineTo(w - 3, 112); c.lineTo(3, 112); c.fill(); c.fillStyle = K.yellow; c.beginPath(); c.moveTo(w / 2, 18); c.lineTo(w - 15, 105); c.lineTo(15, 105); c.fill(); for (const [y, q] of [[54, K.red], [72, K.orange], [90, K.green]]) { c.fillStyle = q; c.beginPath(); c.arc(w / 2, y, 8, 0, 7); c.fill(); } text(c, '前方路口', w / 2, 136, 28, K.black, w - 6); });
  sign(trf, 10.4, 208, 1.5, 1.9, 2.0, false, 0.16);
  for (const sd of [-1, 1]) for (const z of [GZ - 4, GZ + 20]) for (let i = 0; i < 3; i++) { const q = z + (z < GZ ? -i : i) * 1.7; box(sd * 9.6, 0.6, q, 0.16, 0.9, 0.16, Z.paint, COL.signRed, 'bottom'); box(sd * 9.6, 0.75, q, 0.18, 0.16, 0.18, Z.trim, COL.trim, 'top,bottom'); }
  box(11.4, 0.75, GZ - 2, 0.8, 1.2, 0.6, Z.metal, COL.metal, 'bottom'); box(11.4, 0.8, GZ - 2.32, 0.6, 0.9, 0.04, Z.trim, COL.markYellow); box(11.4, 1.4, GZ - 2, 1.0, 0.1, 0.8, Z.black, COL.black);
  sb.cylY(-11.4, 0.1, wz(GZ + 18.4), 0.09, 3.2, Z.metal, COL.signOrange, 6); sb.discZ(-11.4, 3.4, wz(GZ + 18), 0.8, Z.paint, COL.signOrange, 14); sb.discZ(-11.4, 3.4, wz(GZ + 18) + 0.05, 0.64, Z.trim, COL.terminalGlass, 14);
  for (const x of [-9.4, -6.6, 8.4, 9.6]) lantern(x, 6.2, wz(GZ + 0.5) + 0.3, 0.5);
  for (const sd of [-1, 1]) for (let x = 20; x < 100; x += 16) for (const e of [-2, 18]) { box(sd * x, 0.45, GZ + e, 0.2, 0.9, 0.2, Z.concrete, COL.trim, 'bottom'); box(sd * x, 0.7, GZ + e, 0.22, 0.18, 0.22, Z.paint, COL.signRed, 'top,bottom'); }

  // ---- 5. 村口：横幅、宣传栏、村委会和红旗、篮球架、石磨和老树 ----
  const ban = (s, name, str) => {   // 横过路面的红布横幅
    for (const e of [-1, 1]) { box(e * 11.2, 3.9, s, 0.16, 7.8, 0.16, Z.wall, COL.trunk, 'bottom'); wire([e * 11.2, 7.6, wz(s)], [e * 8.2, 7.2, wz(s)], 0.03); wire([e * 11.2, 6.2, wz(s)], [e * 8.2, 6.3, wz(s)], 0.03); lantern(e * 11.2, 7.0, wz(s) + 0.4, 0.45); }
    box(0, 6.75, s + 0.06, 16.5, 1.2, 0.04, Z.paint, COL.signRed); glowText(world, str, 0, 6.75, s - 0.03, 16.4, 1.2);
  };
  ban(328, 'ban8', '路家村  欢迎回家过年');
  const news = board('news8', 320, 128, K.blue, K.white, ['村务公开']);
  for (const e of [-2.4, 2.4]) box(-15.9, 1.4, 334 + e, 0.16, 2.8, 0.16, Z.metal, COL.metal, 'bottom'); box(-15.9, 1.7, 334, 0.16, 1.5, 4.8, Z.paint, COL.signBlue); signX(news, -15.8, 1.85, 334, 4.4, 1.1, 1); box(-15.8, 2.6, 334, 0.9, 0.14, 5.4, Z.concrete, COL.tunnelWall);
  {   // 篮球场（scenery8.js 里先占好了地方）
    flat(17.2, 35, 319, 341, 0.04, Z.concrete, COL.curb); for (const x of [17.6, 34.4]) flat(x, x + 0.12, 319.5, 340.5, 0.05, Z.mark, COL.markWhite); for (const z of [319.5, 330, 340.4]) flat(17.6, 34.5, z, z + 0.12, 0.05, Z.mark, COL.markWhite);
    for (const z of [320, 340]) { const d = z < 330 ? 1 : -1; box(26, 1.7, z, 0.24, 3.4, 0.24, Z.metal, COL.metal, 'bottom'); box(26, 3.3, z + d * 0.6, 0.16, 0.16, 1.2, Z.metal, COL.metal); box(26, 3.6, z + d * 1.2, 1.9, 1.2, 0.08, Z.trim, COL.trim); box(26, 3.3, z + d * 1.5, 0.5, 0.06, 0.5, Z.paint, COL.signRed); box(26, 0.2, z, 1.4, 0.4, 1.0, Z.concrete, COL.concrete, 'bottom'); }
  }
  for (const [sd, s] of [[1, 312], [-1, 346]]) { sb.cylY(sd * 18.4, 0.02, wz(s), 1.0, 0.5, Z.concrete, COL.concrete, 10); sb.cylY(sd * 18.4, 0.52, wz(s), 0.7, 0.35, Z.concrete, COL.curb, 10); broadleaf(sd * 20.6, 0, s + 1, 8, s); for (let i = 0; i < 5; i++) lantern(sd * 20.6 + (i - 2) * 0.7, 3.6 + (i % 2) * 0.5, wz(s + 1) + 1.1, 0.24); }
  const flagX = -24; box(flagX, 4.5, 296, 0.12, 9, 0.12, Z.metal, COL.metal, 'bottom'); sb.quad([flagX + 0.1, 7.2, wz(296)], [flagX + 2.3, 7.2, wz(296)], [flagX + 2.3, 8.8, wz(296)], [flagX + 0.1, 8.8, wz(296)], Z.paint, COL.signRed);
  for (const [z, x] of [[299.2, -17.1], [305.2, -17.1]]) { box(x + 0.5, 0.45, z, 0.7, 0.9, 1.0, Z.trim, z < 302 ? COL.signRed : COL.signBlue, 'bottom'); box(x + 0.5, 0.95, z, 0.74, 0.1, 1.04, Z.concrete, COL.concrete); }   // 小卖部门口的冰柜、货箱
  for (let i = 0; i < 4; i++) box(-16.4, 0.3 + Math.floor(i / 2) * 0.42, 302 + (i % 2) * 0.6, 0.5, 0.4, 0.5, Z.wall, COL.truck1);
  for (const e of [-1.6, 1.6]) lantern(-16.4, 2.9, wz(302 + e), 0.34);

  // ---- 6. 村里：墙上的标语、门口停的车、柴垛、晾衣绳、石狮一样的门墩、鞭炮纸屑、彩旗 ----
  for (const [sd, z, a] of [[-1, 372, '酒后不开车 回家才算到'], [1, 356, '要想富 先修路'], [-1, 452, '平安过年']]) {
    box(sd * 15.4, 0.9, z, 0.3, 1.8, 9, Z.wall, COL.wall0, 'bottom'); box(sd * 15.4, 1.86, z, 0.5, 0.14, 9.2, Z.concrete, COL.tunnelWall);
    signX(atlas.add('slo8' + z, 384, 64, (c, w, h) => { c.fillStyle = K.white; c.fillRect(0, 0, w, h); text(c, a, w / 2, h / 2 + 2, 52, K.red, w - 16); }), sd * 15.4 - sd * 0.17, 1.0, z, 8.4, 1.3, -sd);
  }
  for (const [x, z, c] of [[12.0, 338, 2], [-12.0, 360, 3], [-12.0, 396, 1], [12.0, 372, 4], [-12.0, 430, 0], [12.0, 428, 3]]) world.parked.push({ x: x / LW + 2, z, color: c, y: 0.16 });
  if (!world.still8) world.still8 = [[tractorGeom(), COL.tractor || COL.signRed, -18.0, 322, 0.5], [trikeGeom(false), COL.truck3, 12.0, 352, 0.1], [trikeGeom(false), COL.truck2, -12.0, 412, -0.1]].map(([geo, col, x, z, ry]) => { const m = new THREE.Mesh(geo, world.factory.mat(col)); m.frustumCulled = false; m.position.set(x, x < -15 || Math.abs(x) > 14.5 ? 0 : 0.16, -z); m.rotation.y = ry; world.scene.add(m); return m; });
  for (let i = 0; i < 9; i++) {   // 柴垛
    const sd = i % 2 ? 1 : -1, z = 300 + i * 22, x = 15.6; if (bad(sd, z, 3) || Math.abs(z - TS) < 20 || (sd > 0 && z > 425)) continue;
    for (let r = 0; r < 3; r++) for (let c = 0; c < 5 - r; c++) sb.cylY(sd * x, 0.02 + r * 0.32, wz(z + c * 0.34 + r * 0.17), 0.16, 0.31, Z.wall, r % 2 ? COL.truck1 : COL.trunk, 5);
    box(sd * x, 1.05, z + 0.6, 0.9, 0.06, 1.9, Z.wall, COL.trunk);
  }
  for (let i = 0; i < 130; i++) {   // 鞭炮的红纸屑：院门口和路通家门口最多
    const near = i < 50, sd = near ? 1 : hs(i, 1, 108) < 0.5 ? -1 : 1, z = near ? TS - 14 + hs(i, 2, 108) * 26 : 300 + hs(i, 2, 108) * 190, x = sd * (9.2 + hs(i, 3, 108) * 4.6), r = 0.1 + hs(i, 4, 108) * 0.12;
    if (!bad(sd, z, 2) && !(sd > 0 && z > 455)) flat(x - r, x + r, z, z + r * 1.6, 0.175, Z.paint, COL.signRed);
  }
  for (const s of [352, 384]) {   // 彩旗：两边杆子之间拉一道
    for (const e of [-1, 1]) box(e * 11.0, 3.7, s, 0.14, 7.4, 0.14, Z.wall, COL.trunk, 'bottom');
    for (let i = 0; i < 18; i++) { const t = (i + 0.5) / 18, x = -11 + 22 * t, y = 7.3 - 3 * t * (1 - t); sb.tri([x - 0.32, y, wz(s)], [x, y - 0.75, wz(s)], [x + 0.32, y, wz(s)], Z.paint, [COL.signRed, COL.markYellow, COL.signBlue, COL.signGreen][i % 4]); }
    sag([-11, 7.35, wz(s)], [11, 7.35, wz(s)], 0.75, 8, 0.025);
  }
  for (const [sd, z, x] of [[-1, 366, 18.4], [1, 396, 18.4], [-1, 440, 18.4]]) {   // 晾衣绳
    for (const e of [-1.6, 1.6]) box(sd * x, 1.0, z + e, 0.1, 2.0, 0.1, Z.wall, COL.trunk, 'bottom'); wire([sd * x, 1.9, wz(z - 1.6)], [sd * x, 1.9, wz(z + 1.6)], 0.02);
    for (let i = 0; i < 4; i++) box(sd * x, 1.5, z - 1.2 + i * 0.8, 0.05, 0.75, 0.55, Z.paint, [COL.signRed, COL.car2, COL.trim, COL.markYellow][i]);
  }

}
