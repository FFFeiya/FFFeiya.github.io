// 剧情第 2 段「盯上」的景物（world2.js 调）：只画，不改规则、不动车的位置。
// 沿路的东西按 250 米一块分开建网格，镜头附近的几块才画；远处的城市跟着镜头走。
// 警车都停在路肩 x = 10.9 米：立柱、牌、桶一律放到 x ≥ 12.2（护栏前后），路肩上只留锥桶和施工灯，不能挡住他。
import * as THREE from 'three';
import { Builder } from './geom.js';
import { VIEW, Z, COL } from './viewconfig.js';

const CH = 250, RAIL = 13.6;
const EXITS = [1895, 4295];                     // 两个出口匝道（并排的大货车在这里之前就往右下去了）
const BRIDGES = [1180, 3700, 4720];             // 跨线桥
const WORK = [2700, 3500];
const h01 = (a, b, c) => Drive.hash01(a, b, c);

// world.js：右边护栏断开的地方；不种树的地方（楼、服务区、匝道）
const RAIL_GAPS = [...EXITS.map((z) => [z + 70, z + 160]), [5418, 9999]];
export function rail(s, a, b) {   // WORLD.rail：这一截护栏留下哪几段
  const out = []; let p = a;
  if (s > 0) for (const [ga, gb] of RAIL_GAPS) { if (gb <= p || ga >= b) continue; if (ga > p) out.push([p, ga]); p = gb; }
  if (b > p) out.push([p, b]);
  return out;
}
const onRamp = (x, z, m) => x > 0 && EXITS.some((e) => z > e - m && z < e + 190);
export function noTree(x, z) {
  if (z < 900 && Math.abs(x) > 24) return true;
  if (z > 150 && z < 400 && x > 14) return true;
  if (z > 5400 && x > 12) return true;
  if (z > 5470) return true;
  if (z > WORK[0] && z < WORK[1] && x > 12 && x < 30) return true;
  if (Math.abs(x) > 38 && z > 900) return true;   // 外侧留给村子、大棚、电塔
  return onRamp(x, z, 0);
}

export class Scenery2 {
  build(w, G, deco) {
    this.w = w; this.deco = deco; this.ch = new Map();
    const end = w.C.trackLen;
    this._ground(end); this._rails(end); this._edge(); this._country(end); this._pylons(end); this._trees(end);
    this._mile(end); this._bridges(); this._exits(); this._road(end); this._work(); this._toll(w, G); this._service(w, end); this._ads(w, end);
  }
  b(z) { const k = Math.floor(z / CH); if (!this.ch.has(k)) this.ch.set(k, new Builder()); return this.ch.get(k); }
  box(x, y, z, sx, sy, sz, zone, col, skip) { this.b(z).box(x, y, -z, sx, sy, sz, zone, col, skip || (y - sy / 2 < 0.05 ? 'bottom,front' : 'front')); }
  flat(x0, x1, z0, z1, y, zone, col) { this.b((z0 + z1) / 2).flat(x0, x1, -z1, -z0, y, zone, col); }
  mark(x0, x1, z0, z1, col = COL.markWhite) { this.flat(x0, x1, z0, z1, 0.013, Z.mark, col); }
  pool(x, z, rx, rz, y = 0.006) {   // 地上一片光
    this.deco.glow.pool(x, z, rx * 1.15, rz * 1.15, '#e8cf94', 0.42, y + 0.014);
  }
  // 朝镜头的一小片（灯、窗）
  face(x, y, z, W, H, zone, col) { this.b(z).quad([x - W / 2, y - H / 2, -z], [x + W / 2, y - H / 2, -z], [x + W / 2, y + H / 2, -z], [x - W / 2, y + H / 2, -z], zone, col); }
  // 朝路的一小片
  side(x, y, z, L, H, zone, col) { this.b(z).quad([x, y - H / 2, -z - L / 2], [x, y - H / 2, -z + L / 2], [x, y + H / 2, -z + L / 2], [x, y + H / 2, -z - L / 2], zone, col); }

  _ground(end) {   // 第一段的地面只到 120 米宽，夜里远处会露出一条空的
    for (let z = -120; z < end + 700; z += CH) for (const s of [-1, 1]) this.flat(Math.min(s * 120, s * 420), Math.max(s * 120, s * 420), z, z + CH, 0, Z.ground, COL.grass);
  }
  _gap(z) { return RAIL_GAPS.some(([a, b]) => z > a && z < b); }
  _rails(end) {   // 护栏的立柱、反光片
    for (let z = -40; z < end; z += 48) for (const s of [-1, 1]) {
      if (s > 0 && this._gap(z)) continue;
      this.box(s * (RAIL + 0.1), 0.45, z, 0.14, 0.9, 0.14, Z.metal, COL.metal);
      this.face(s * (RAIL - 0.02), 1.06, z - 0.1, 0.2, 0.26, Z.signal, s > 0 ? COL.markYellow : COL.signRed);
    }
  }
  win(r) { return r < 0.3 ? [Z.signal, COL.lampWarm] : r < 0.4 ? [Z.signal, COL.winCool] : [Z.window, COL.windowC]; }
  // 楼：亮着一小半窗
  block(x, z, W, D, H, k) {
    const b = this.b(z);
    b.box(x, H / 2, -z, W, H, D, Z.wall, COL['wall' + (k % 5)], 'bottom,front');
    b.box(x, H + 0.3, -z, W + 0.6, 0.6, D + 0.6, Z.concrete, COL.concrete, 'bottom,front');
    const s = Math.sign(x), xf = x - s * (W / 2 + 0.05), zf = z - D / 2 - 0.05;
    for (let y = 2.2, f = 0; y < H - 1; y += 3.4, f++) {
      for (let i = 0, n = Math.floor((W - 1.5) / 3); i < n; i++) this.face(x - W / 2 + 2.2 + i * 3, y, zf, 1.5, 1.7, ...this.win(h01(k * 31 + f, i, 71)));
      for (let i = 0, n = Math.floor((D - 1.5) / 3); i < n; i++) this.side(xf, y, z - D / 2 + 2.2 + i * 3, 1.5, 1.7, ...this.win(h01(k * 31 + f, i, 72)));
    }
    if (k % 3 === 0) { this.box(x, H + 1.6, z, 2.2, 2.2, 2.2, Z.metal, COL.metal); this.box(x + 2, H + 3, z, 0.2, 5, 0.2, Z.metal, COL.metal); this.face(x + 2, H + 5.6, z - 0.15, 0.6, 0.6, Z.signal, COL.barRed); }
  }
  _edge() {   // 出城：收费站前后到 900 米，路两边的楼越往外越矮、越稀
    let k = 0;
    for (let z = 6; z < 880; z += z < 420 ? 30 : 64) for (const s of [-1, 1]) {
      k++;
      if (s > 0 && z > 170 && z < 380) continue;   // 收费站的办公楼在这里
      if (h01(k, 73, 1) < (z < 420 ? 0.12 : 0.3)) continue;
      const W = 10 + h01(k, 73, 2) * 8, D = 14 + h01(k, 73, 3) * 8, fl = z < 420 ? 3 + Math.floor(h01(k, 73, 4) * 5) : 2 + Math.floor(h01(k, 73, 4) * 3);
      this.block(s * (29 + W / 2 + h01(k, 73, 5) * 10), z + (s > 0 ? 12 : 0), W, D, fl * 3.4 + 1.4, k);
    }
    for (let z = 560; z < 800; z += 6) {   // 隔音屏：出城那一段左边
      this.box(-RAIL - 0.9, 1.9, z, 0.16, 3.8, 0.24, Z.metal, COL.metal);
      this.b(z).box(-RAIL - 0.95, 1.8, -(z + 3), 0.08, 3.2, 5.7, Z.wall, Math.floor(z / 6) % 4 === 0 ? COL.signBlue : COL.wall1, 'bottom,front');
    }
  }
  house(x, z, k) {
    const b = this.b(z), W = 7 + h01(k, 81, 1) * 4, D = 8 + h01(k, 81, 2) * 4, H = 3.4 + (h01(k, 81, 3) < 0.4 ? 3 : 0), R = H + 2.2, s = Math.sign(x);
    b.box(x, H / 2, -z, W, H, D, Z.wall, COL.vill2, 'bottom,top,front');
    const x0 = x - W / 2 - 0.5, x1 = x + W / 2 + 0.5, a = -z + D / 2 + 0.4, c = -z - D / 2 - 0.4;
    b.quad([x0, H - 0.2, a], [x, R, a], [x, R, c], [x0, H - 0.2, c], Z.concrete, COL.roofTile);
    b.quad([x, R, a], [x1, H - 0.2, a], [x1, H - 0.2, c], [x, R, c], Z.concrete, COL.roofTile);
    b.tri([x0 + 0.5, H, a - 0.4], [x1 - 0.5, H, a - 0.4], [x, R, a - 0.4], Z.wall, COL.vill2);
    const lit = h01(k, 81, 4) < 0.88, on = lit ? [Z.signal, COL.lampWarm] : [Z.window, COL.windowC], zf = z - D / 2 - 0.05, xf = x - s * (W / 2 + 0.05);
    this.face(x - W * 0.25, 1.8, zf, 1.3, 1.3, ...on);
    this.face(x + W * 0.2, 1.15, zf, 1.0, 2.2, Z.black, COL.black); this.face(x + W * 0.2, 2.65, zf - 0.02, 0.5, 0.22, Z.signal, COL.lampWarm); this.pool(x + W * 0.1, z - D / 2 - 2.4, W * 0.7, 3);
    for (const d of [-2, 1.4]) this.side(xf, 1.8, z + d, 1.3, 1.3, ...on);
    if (H > 5) { this.face(x - W * 0.25, 4.8, zf, 1.2, 1.2, ...on); this.face(x + W * 0.2, 4.8, zf, 1.2, 1.2, Z.window, COL.windowC); }
    if (k % 2) this.box(x + W * 0.25, R - 0.2, z, 0.7, 1.8, 0.7, Z.concrete, COL.concrete);   // 烟囱
  }
  _country(end) {   // 夜间高速两边：村子、大棚、仓库和水塔、田埂
    let k = 0;
    for (let z = 930; z < end - 190; z += 210) for (const s of [-1, 1]) {
      k++;
      const t = h01(k, 82, 1), x = s * (33 + h01(k, 82, 2) * 9), zz = z + h01(k, 82, 3) * 50;
      if (t < 0.5) {   // 村子：三四户、一盏路灯
        const n = 2 + Math.floor(h01(k, 82, 4) * 2);
        for (let i = 0; i < n; i++) this.house(x + s * (i % 2) * 15 + h01(k, i, 83) * 4, zz + i * 14, k * 7 + i);
        this.box(x - s * 10, 2.6, zz + 8, 0.16, 5.2, 0.16, Z.metal, COL.metal); this.face(x - s * 9.6, 5.1, zz + 7.8, 0.9, 0.36, Z.signal, COL.lampWarm); this.pool(x - s * 9.6, zz + 8, 6, 8);
      } else if (t < 0.75) {   // 大棚：一排长的圆拱，棚头透着光
        for (let i = 0; i < 2; i++) {
          const gx = x + s * i * 8, b = this.b(zz), L = 30, r = 3, n = 5;
          for (let j = 0; j < n; j++) {
            const a0 = Math.PI * (j / n), a1 = Math.PI * ((j + 1) / n), p = [gx - Math.cos(a0) * r, Math.sin(a0) * r * 0.8], q = [gx - Math.cos(a1) * r, Math.sin(a1) * r * 0.8];
            b.quad([p[0], p[1], -zz], [q[0], q[1], -zz], [q[0], q[1], -zz - L], [p[0], p[1], -zz - L], Z.wall, j % 2 ? COL.hoop2 : COL.hoopLit2);
            b.tri([gx, 0, -zz], [q[0], q[1], -zz], [p[0], p[1], -zz], i % 2 ? Z.wall : Z.signal, i % 2 ? COL.hoop2 : COL.lampDim);
          }
          this.pool(gx, zz - 2.5, 3.4, 3.4); for (let d = 3; d < L; d += 6) this.box(gx, 2.46, zz + d, 0.5, 0.08, 0.5, Z.signal, COL.lampWarm);
        }
      } else {   // 仓库：一盏门灯；水塔
        this.box(x + s * 8, 3.6, zz, 20, 7.2, 24, Z.wall, COL['wall' + (k % 5)]); this.box(x + s * 8, 7.4, zz, 21, 0.5, 25, Z.concrete, COL.roofTile);
        this.face(x + s * 8, 2, zz - 12.1, 5, 3.8, Z.window, COL.windowC); this.face(x + s * 8, 5.0, zz - 12.2, 1.6, 0.5, Z.signal, COL.lampWarm); this.pool(x + s * 8, zz - 18, 8, 6);
        for (const dx of [-1.4, 1.4]) for (const dz of [-1.4, 1.4]) this.box(x - s * 11 + dx, 5, zz + dz, 0.25, 10, 0.25, Z.metal, COL.metal);
        this.b(zz).cylY(x - s * 11, 10, -zz, 2.4, 3.6, Z.concrete, COL.concrete, 10); this.face(x - s * 11, 14.1, zz - 0.2, 0.5, 0.5, Z.signal, COL.barRed);
      }
      for (let i = 0; i < 2; i++) { const fx = s * (19 + i * 9); if (onRamp(fx, z, 100) || (s > 0 && z > WORK[0] - 100 && z < WORK[1])) continue; this.flat(fx - 0.5, fx + 0.5, z + 8, z + 90, 0.02, Z.ground, COL.field); }   // 田埂
    }
  }
  _trees(end) {   // noTree 拿掉的树在近处补回来：0~900 米是一排行道树，后面一簇一簇，棵数不少于第一段快速路
    for (let z = 12; z < end - 70; z += z < 900 ? 24 : 18) for (const s of [-1, 1]) {
      const k = Math.floor(z), town = z < 900, work = s > 0 && z > WORK[0] - 10 && z < WORK[1] + 10;
      if (s > 0 && z > 160 && z < 400) continue;
      if (s > 0 && z > 5390) continue;
      if (!town && h01(k, s + 5, 86) > 0.42) continue;
      const x = s * (town ? 19 + h01(k, s + 5, 87) * 2 : work ? 32 + h01(k, s + 5, 87) * 5 : 17 + h01(k, s + 5, 87) * 18), zz = z + h01(k, s + 5, 88) * 6;
      if (onRamp(x, zz, 0)) continue;
      const h = 3.5 + h01(k, s + 5, 89) * (town ? 1 : 3), W = 2.2 + h01(k, s + 5, 90) * 1.4, c = h01(k, s + 5, 92) < 0.5 ? COL.tree0 : COL.tree1;
      this.box(x, h * 0.35, zz, 0.4, h * 0.7, 0.4, Z.metal, COL.trunk); this.box(x, h * 0.75, zz, W, h * 0.5, W, Z.wall, c, 'bottom,front'); this.box(x, h * 1.08, zz, W * 0.62, h * 0.28, W * 0.62, Z.wall, c, 'bottom,front');
    }
  }
  _pylons(end) {   // 高压线塔：左边一条线，塔顶红灯
    const x = -86;
    for (let z = 960; z < end; z += 280) {
      for (const s of [-1, 1]) for (const d of [-1.6, 1.6]) this.b(z).quad([x + s * 2.6 - 0.2, 0, -z + d], [x + s * 2.6 + 0.2, 0, -z + d], [x + s * 0.5 + 0.2, 24, -z + d * 0.3], [x + s * 0.5 - 0.2, 24, -z + d * 0.3], Z.metal, COL.metal);
      for (const [y, wd] of [[8, 4.2], [15, 8], [20, 11]]) this.box(x, y, z, wd, 0.35, 0.35, Z.metal, COL.metal);
      this.box(x, 24.4, z, 0.3, 1.4, 0.3, Z.metal, COL.metal); this.face(x, 25.4, z - 0.3, 0.8, 0.8, Z.signal, COL.barRed);
    }
  }
  post(x, z, H, W, HH, col, rows, fg) {   // 路边单柱牌（牌底抬到 2.4 米以上：镜头和车之间的头顶裁剪要么整块裁掉、要么整块留着）
    H = Math.max(H, 2.5 + HH / 2);
    this.box(x, H / 2, z, 0.14, H, 0.14, Z.metal, COL.metal); this.box(x, H, z + 0.06, W + 0.1, HH + 0.1, 0.08, Z.metal, COL.metal);
    this.deco._clear(x, H, -z + 0.12, W, HH, col, fg ?? COL.signWhite, rows, 96);
  }
  _mile(end) {   // 百米桩、公里牌、紧急电话
    const x = RAIL - 0.7;
    for (let z = 100; z < end - 60; z += 100) {
      if (z > 130 && z < 345) continue;
      this.box(x, 0.45, z, 0.16, 0.9, 0.16, Z.mark, COL.signWhite); this.face(x, 0.75, z - 0.1, 0.3, 0.3, Z.signal, COL.signGreen);
      if (z % 500 === 0) this.post(RAIL + 1, z + 12, 2.3, 1.0, 1.2, COL.signGreen, [['K' + Math.floor(z / 1000), 0.34, 0.42], ['+' + String(z % 1000).padStart(3, '0'), 0.74, 0.3]]);
    }
    for (const z of [760, 1460, 2240, 3600, 4880]) for (const s of [1]) {
      this.box(s * (RAIL - 0.5), 0.9, z, 0.5, 1.3, 0.5, Z.mark, COL.signOrange); this.face(s * (RAIL - 0.5), 1.1, z - 0.27, 0.36, 0.36, Z.signal, COL.signWhite);
      this.box(s * (RAIL - 0.5), 2.2, z, 0.1, 1.4, 0.1, Z.metal, COL.metal); this.face(s * (RAIL - 0.5), 2.9, z - 0.08, 0.7, 0.6, Z.signal, COL.signBlue);
    }
  }
  _bridges() {   // 跨线桥：桥台、桥墩、桥面、护栏、桥上的灯、限高条、路名牌
    BRIDGES.forEach((z, i) => {
      const RH = this.w.RH, A = RAIL + 2.2;
      for (const s of [-1, 1]) {
        this.box(s * (RAIL + 3.2), 4, z + 4, 2.2, 8, 8, Z.concrete, COL.concrete);
        for (const d of [1, 7]) this.box(s * (RH + 4.2), 3.9, z + d, 0.8, 7.8, 0.8, Z.concrete, COL.concrete);
        const a = s * A, c = s * (RAIL + 44), b = this.b(z);   // 引桥的土坡
        for (const zz of [z + 0.4, z + 7.6]) b.tri([a, 0, -zz], [c, 0, -zz], [a, 8.5, -zz], Z.ground, COL.grass);
        b.quad([a, 8.6, -z - 0.4], [c, 0, -z - 0.4], [c, 0, -z - 7.6], [a, 8.6, -z - 7.6], Z.road, COL.roadInt);
        this.box(s * (RH + 4), 11.4, z + 0.4, 0.14, 4, 0.14, Z.metal, COL.metal); this.face(s * (RH + 3.4), 13.3, z + 0.3, 1.2, 0.36, Z.signal, COL.lampWarm);
      }
      this.b(z).box(0, 8.3, -(z + 4), A * 2, 1.2, 8, Z.concrete, COL.concrete);
      for (const d of [0.1, 7.9]) { this.box(0, 9.7, z + d, A * 2, 0.16, 0.12, Z.metal, COL.metal); for (let x = -14; x <= 14; x += 3.5) this.box(x, 9.3, z + d, 0.1, 0.8, 0.1, Z.metal, COL.metal); }
      for (let j = 0; j < 16; j++) this.face(-15 + j * 2, 7.95, z - 0.05, 1, 0.4, Z.mark, j % 2 ? COL.signBlack : COL.markYellow);
      this.deco._clear(5.1, 8.75, -z + 0.14, 3.2, 1.0, COL.signBlue, COL.signWhite, [[['奶北路', '奶坝路', '奶山路'][i], 0.52, 0.62]], 96);
    });
  }
  _exits() {   // 出口：匝道、导流线、防撞桶、预告牌、出口牌、匝道灯、路面箭头
    const RH = this.w.RH;
    EXITS.forEach((e, i) => {
      const P = [[0, RH - 0.1, 0.2], [45, RH - 0.1, 4.2], [60, RH + 0.8, 4.4], [80, RH + 2.8, 4.6], [100, RH + 5.8, 4.8], [125, RH + 11, 5], [150, RH + 18, 5.2], [180, RH + 29, 5.4]], y = 0.18;
      for (let j = 0; j + 1 < P.length; j++) {
        const [za, xa, wa] = P[j], [zb, xb, wb] = P[j + 1], b = this.b(e + za), A = -(e + za), B = -(e + zb);
        b.quad([xa, y, A], [xa + wa, y, A], [xb + wb, y, B], [xb, y, B], Z.road, COL.roadInt);
        if (j) for (const f of [0.04, 0.94]) b.quad([xa + wa * f, y + 0.01, A], [xa + wa * f + 0.16, y + 0.01, A], [xb + wb * f + 0.16, y + 0.01, B], [xb + wb * f, y + 0.01, B], Z.mark, COL.markWhite);
      }
      for (let d = 66; d < 100; d += 5) {   // 导流线
        const z = e + d, x1 = RH + 0.7 + (d - 60) * 0.1, b = this.b(z), c = (RH + x1) / 2, h = 0.19;
        b.quad([RH + 0.35, h, -z], [c, h, -z - 2.4], [c, h, -z - 3.6], [RH + 0.35, h, -z - 1.2], Z.mark, COL.markWhite);
        b.quad([c, h, -z - 2.4], [x1, h, -z], [x1, h, -z - 1.2], [c, h, -z - 3.6], Z.mark, COL.markWhite);
      }
      for (const [dx, dz] of [[4.2, 112], [5.0, 114], [5.8, 116]]) { this.b(e + dz).cylY(RH + dx, 0.16, -(e + dz), 0.45, 1.0, Z.mark, COL.markYellow, 8); this.box(RH + dx, 0.7, e + dz - 0.42, 0.6, 0.2, 0.06, Z.black, COL.black); }
      this.post(RH + 6, e + 122, 3.2, 2.4, 1.5, COL.signGreen, [['出口 ↗', 0.52, 0.5]]);
      for (const [d, dx] of [[70, 8.4], [120, 16.6], [165, 31]]) { const x = RH + dx; this.box(x, 3.5, e + d, 0.16, 7, 0.16, Z.metal, COL.metal); this.face(x - 0.7, 6.9, e + d - 0.1, 1.4, 0.3, Z.signal, COL.lampWarm); this.pool(x - 2.6, e + d, 2.4, 5, 0.186); }
      for (const d of [-70, -45, -20]) this.arrow(this.w.X(3), e + d, 1);
      for (const d of i ? [700, 200] : [950, 500]) this.gantry(e - d, [['奶州东', '奶山镇'][i] + ' 出口', 0.34, 0.36], [d + ' 米', 0.74, 0.32]);
    });
  }
  gantry(z, a, c) {   // 门架：立柱和墩、双梁、斜撑、射灯、绿底大牌
    const px = RAIL - 0.9, H = 7.6;
    for (const s of [-1, 1]) { this.box(s * px, H / 2, z, 0.45, H, 0.45, Z.metal, COL.metal); this.box(s * px, 0.4, z, 1.0, 0.8, 1.0, Z.concrete, COL.concrete); }
    for (const y of [H + 0.2, H + 1.1]) this.box(0, y, z, px * 2 + 0.4, 0.25, 0.3, Z.metal, COL.metal);
    for (let x = -px + 1; x < px; x += 4) this.box(x, H + 0.65, z, 0.12, 0.9, 0.12, Z.metal, COL.metal);
    this.box(1.7, H + 2.1, z + 0.1, 9.4, 4.1, 0.2, Z.metal, COL.metal);
    this.spots(1.7, H - 0.1, z - 0.9, 9);
    this.deco._clear(1.7, H + 2.1, -z + 0.22, 9.2, 3.9, COL.signGreen, COL.signWhite, [a, c]);
  }
  spots(x, y, z, W) { for (let i = 0; i < 2; i++) { const xx = x - W / 2 + W * (i + 0.5) / 2; this.box(xx, y, z, 0.6, 0.2, 0.3, Z.signal, COL.lampWarm); } }
  arrow(x, z, right, y = 0.014) {
    const b = this.b(z), P = (dx, dz) => [x + dx, y, -(z + dz)];
    b.quad(P(-0.12, 0), P(0.12, 0), P(0.12, 3), P(-0.12, 3), Z.mark, COL.markWhite);
    if (right) { b.quad(P(0.12, 2), P(0.8, 3.2), P(0.6, 3.5), P(0.12, 2.6), Z.mark, COL.markWhite); b.tri(P(0.45, 3.8), P(1.05, 2.9), P(1.15, 4.4), Z.mark, COL.markWhite); } else b.tri(P(-0.45, 3), P(0.45, 3), P(0, 5), Z.mark, COL.markWhite);
  }
  digits(x, z, str) {   // 路面上的限速数字：七段笔画拼的（贴图会在车灯的光上盖出一块方底）
    const w = 0.56, L = 5, t = 0.15, T = 0.7, n = str.length, SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 6: 'afgedc', 8: 'abcdefg' };
    [...str].forEach((ch, i) => {
      const c = x + (i - (n - 1) / 2) * 0.86, l = c - w / 2, r = c + w / 2, m = z + L / 2;
      const S = { a: [l, r, z + L - T, z + L], g: [l, r, m - T / 2, m + T / 2], d: [l, r, z, z + T], b: [r - t, r, m, z + L], c: [r - t, r, z, m], f: [l, l + t, m, z + L], e: [l, l + t, z, m] };
      for (const k of SEG[ch]) this.mark(...S[k]);
    });
  }
  _road(end) {   // 路面：限速数字、减速横线、车距确认、补丁、刹车印、井盖、伸缩缝
    const X = (l) => this.w.X(l), RH = this.w.RH;
    for (const [z, s] of [[440, '88'], [940, '120'], [2640, '80'], [3540, '120'], [5125, '60']]) for (const l of [2, 3]) this.digits(X(l), z, s);
    for (const [a, n] of [[96, 6], [2560, 8], [5150, 8]]) for (let i = 0; i < n; i++) for (const l of [2, 3]) for (const d of [0, 0.8]) this.mark(X(l) - 1.45, X(l) + 1.45, a + i * 9 + d, a + i * 9 + d + 0.35);
    for (const [z, s] of [[2120, '0 m'], [2170, '50 m'], [2220, '100 m']]) { this.post(RAIL + 1, z, 2.6, 1.5, 1.0, COL.signGreen, [[s, 0.52, 0.52]]); for (const l of [2, 3]) this.mark(X(l) - 1.4, X(l) + 1.4, z, z + 0.4); }
    this.post(RAIL + 1, 2070, 2.8, 2.0, 1.3, COL.signGreen, [['车距确认', 0.34, 0.3], ['前方 50 米', 0.74, 0.24]]);
    for (let z = 480, k = 0; z < end - 40; z += 41, k++) {
      const r = h01(k, 91, 1), l = Math.floor(h01(k, 91, 2) * 4);
      if (r < 0.2) this.flat(X(l) - 1.3, X(l) + 1.3, z, z + 4 + r * 30, 0.004, l < 2 ? Z.roadOnc : Z.road, COL.patch);
      else if (r < 0.32) for (const s of [-0.75, 0.75]) this.flat(X(2 + (k % 2)) + s - 0.08, X(2 + (k % 2)) + s + 0.08, z, z + 8 + r * 20, 0.009, Z.roadOnc, COL.black);
      else if (r < 0.4) this.flat(X(l) - 0.4, X(l) + 0.4, z, z + 0.8, 0.005, Z.black, COL.black);
    }
    for (let z = 60; z < end; z += 250) this.flat(-RH + 0.25, RH - 0.25, z, z + 0.18, 0.005, Z.ink, COL.black);
  }
  cone(x, z) { this.box(x, 0.3, z, 0.5, 0.06, 0.5, Z.black, COL.black); this.box(x, 0.62, z, 0.3, 0.6, 0.3, Z.mark, COL.signOrange); this.box(x, 0.68, z, 0.32, 0.14, 0.32, Z.mark, COL.signWhite); }
  _work() {   // 施工：锥桶、水马、预告牌、挖掘机、压路机、土堆、照明灯、料堆、收尾牌（闪的灯和箭头车在 dynamic）
    const RH = this.w.RH, Y = COL.markYellow;
    for (let z = WORK[0] + 12; z < WORK[1] - 10; z += 8) if ((z - 2712) % 24 !== 0) this.cone(RH + 0.15, z);
    for (let i = 0; i < 223; i++) { const z = 2720 + i * 3.4; if (Math.floor(z / 40) % 3 === 0) continue; this.box(RAIL + 1.3, 0.5, z, 0.5, 0.9, 2.8, Z.mark, i % 2 ? COL.signRed : COL.signWhite); }
    for (const [z, a, c] of [[2400, '前方施工', '300 米'], [2500, '前方施工', '200 米'], [2600, '道路施工', '减速慢行'], [2680, '限速 80', '注意安全']]) this.post(RAIL + 1, z, 3.0, 2.2, 1.7, COL.signOrange, [[a, 0.34, 0.34], [c, 0.74, 0.27]], COL.signBlack);
    this.post(RAIL + 1, 3505, 3.0, 2.4, 1.7, COL.signGreen, [['施工结束', 0.34, 0.34], ['谢谢配合', 0.74, 0.27]]);
    for (const z of [2790, 3060, 3330]) {
      const x = 23;   // 挖掘机
      for (const s of [-1, 1]) { this.box(x + s * 1.3, 0.5, z, 0.7, 1.0, 4.2, Z.black, COL.black); this.box(x + s * 1.3, 1.04, z, 0.76, 0.1, 4.0, Z.metal, COL.metal); }
      this.box(x, 1.8, z, 2.8, 1.4, 3.4, Z.paint, Y); this.box(x - 0.8, 3.1, z + 0.5, 1.2, 1.4, 1.6, Z.paint, Y); this.face(x - 0.8, 3.2, z - 0.32, 0.9, 0.9, Z.glass, COL.glass);
      this.box(x + 0.3, 3.6, z + 1.4, 0.5, 3.4, 0.6, Z.paint, Y); this.box(x - 1.6, 5.1, z + 1.4, 4.0, 0.5, 0.55, Z.paint, Y); this.box(x - 3.4, 3.8, z + 1.4, 0.4, 2.4, 0.45, Z.paint, Y); this.box(x - 3.4, 2.4, z + 1.4, 1.1, 0.9, 1.2, Z.metal, COL.metal);
      this.box(x - 5.5, 0.7, z + 4, 5, 1.4, 5, Z.ground, COL.dirt); this.box(x - 5.5, 1.7, z + 4, 2.6, 1.0, 2.8, Z.ground, COL.dirt);
      this.box(x - 3, 3.6, z + 12, 0.2, 7.2, 0.2, Z.metal, COL.metal); this.box(x - 3, 0.6, z + 12, 1.8, 1.0, 2.4, Z.paint, COL.signOrange); for (const s of [-0.7, 0.7]) this.face(x - 3 + s, 7.1, z + 11.8, 1.1, 0.8, Z.signal, COL.lampWarm); this.pool(x - 2, z + 4, 6, 12, 0.04);
      const r = x - 1, zr = z + 24;   // 压路机
      this.box(r, 1.6, zr, 2.0, 1.4, 2.6, Z.paint, Y); this.b(zr).wheel(r, 0.8, -(zr - 1.6), 0.8, 2.2, Z.metal, COL.metal, 12); this.b(zr).wheel(r, 0.8, -(zr + 1.8), 0.8, 2.2, Z.black, COL.black, 12); this.box(r, 3.3, zr, 2.0, 0.14, 2.4, Z.paint, Y);
      for (const s of [-0.9, 0.9]) this.box(r + s, 2.75, zr, 0.1, 1.0, 0.1, Z.metal, COL.metal);
      for (let j = 0; j < 4; j++) this.box(x - 5, 0.4 + (j % 2) * 0.7, z + 36 + Math.floor(j / 2) * 3, 1.0, 0.6, 2.6, Z.concrete, COL.concrete);
    }
    this.flat(15.2, 30, 2740, 3000, 0.03, Z.ground, COL.dirt); this.flat(15.2, 30, 3000, 3250, 0.03, Z.ground, COL.dirt); this.flat(15.2, 30, 3250, 3460, 0.03, Z.ground, COL.dirt);
  }
  _toll(w, G) {
    if (!G.toll) return;
    const X = (l) => w.X(l), tz = G.toll.z, RH = w.RH, b = this.b(tz);
    for (const ix of [1.5, 2.5, 3.5]) {   // 收费岛：岛头导流线、缘石黄黑条、岛头闪灯、栏杆机箱、监控杆、亭上的空调和门框
      const x = X(ix);
      if (ix > 1.5) for (let k = 0; k < 5; k++) { const z = tz - 34 + k * 3, hw = 0.12 + k * 0.1, y = 0.013; b.quad([x - hw, y, -z], [x, y, -z - 1.2], [x, y, -z - 2.2], [x - hw, y, -z - 1], Z.mark, COL.markYellow); b.quad([x, y, -z - 1.2], [x + hw, y, -z], [x + hw, y, -z - 1], [x, y, -z - 2.2], Z.mark, COL.markYellow); }
      for (let k = 0; k < 11; k++) for (const s of [-1, 1]) b.box(x + s * 0.46, 0.14, -(tz - 16 + k * 2), 0.04, 0.18, 1, Z.mark, k % 2 ? COL.signBlack : COL.markYellow, 'bottom,front');
      this.face(x, 1.1, tz - 17.1, 0.5, 0.4, Z.signal, COL.hazardOn);
      this.box(x, 0.9, tz - 3.2, 0.36, 1.3, 0.3, Z.metal, COL.metal); this.face(x, 1.3, tz - 3.4, 0.28, 0.3, Z.signal, COL.lampGrnOn);
      this.box(x, 3.0, tz + 3.6, 0.5, 0.3, 0.5, Z.black, COL.black);
      for (let j = 0; j < 4; j++) this.box(x, 0.8 + j * 1.0, tz + 3, 0.34, 0.5, 0.34, Z.mark, j % 2 ? COL.signBlack : COL.markYellow);
      if (ix > 1.5) { const bz = tz - 8.5; this.box(x, 2.55, bz, 0.5, 0.35, 0.7, Z.trim, COL.trim); this.face(x, 0.95, bz - 1.33, 0.6, 0.4, Z.signal, COL.signRed); for (const d of [-1.27, 1.27]) this.box(x, 2.12, bz + d, 0.8, 0.08, 0.08, Z.black, COL.black); this.box(x, 0.3, bz, 0.84, 0.16, 2.7, Z.mark, COL.signBlue); }
    }
    // 顶棚：前沿一圈灯带、桁架、棚顶的红灯；左边对向也有一半顶棚（对向车从下面开过来）
    const xa = X(0.9), xb = X(4.3), xl = X(-0.75);
    b.box((xl + xa) / 2, 6.9, -(tz + 1), xa - xl, 0.7, 14, Z.concrete, COL.concrete);
    this.box((xl + xb) / 2, 6.48, tz - 6.1, xb - xl, 0.14, 0.2, Z.signal, COL.lampWarm);
    for (const z of [tz - 3, tz + 5]) this.box(xl + 0.3, 3.4, z, 0.4, 6.8, 0.4, Z.metal, COL.metal);
    for (const z of [tz - 4, tz + 1, tz + 6]) b.box((xl + xb) / 2, 7.5, -z, xb - xl, 0.2, 0.2, Z.metal, COL.metal, 'bottom');
    for (const x of [xl + 0.4, X(0.5), xa]) this.face(x, 7.6, tz - 6.3, 0.4, 0.4, Z.signal, COL.barRed);
    for (const l of [0, 1]) this.deco._clear(X(l), 5.9, -(tz - 6.2), 1.9, 0.8, COL.signRed, COL.signWhite, [['禁止驶入', 0.52, 0.6]], 96);
    // 收费广场：高杆灯、办公楼、旗杆、车位线、公示牌、预告牌、减速带
    for (const [x, z] of [[-18, 210], [18, 210], [-18, 350], [18, 350]]) {
      this.b(z).cylY(x, 0, -z, 0.28, 20, Z.metal, COL.metal, 8); this.b(z).cylY(x, 19.4, -z, 1.6, 0.5, Z.metal, COL.metal, 10);
      for (let i = 0; i < 4; i++) this.face(x - 1.5 + i, 19.1, z - 1.2, 0.8, 0.5, Z.signal, COL.lampWarm);
    }
    this.block(33, 300, 18, 26, 9.4, 300); this.deco._clear(33, 8.4, -(300 - 13.4), 13, 1.6, COL.signBlue, COL.signWhite, [['奶州北收费所', 0.52, 0.68]], 48);
    for (const [x0, x1, za, zb] of [[14.7, 14.7, 250, 345], [60, 60, 250, 345], [14.7, 60, 345, 345], [22, 60, 250, 250], [15, 22, 287, 287], [22, 22, 250, 287]]) this.b((za + zb) / 2).box((x0 + x1) / 2, 0.1, -(za + zb) / 2, Math.max(0.28, x1 - x0), 0.2, Math.max(0.28, zb - za), Z.concrete, COL.curb, 'bottom');   // 收费所院子的路缘
    this.flat(14.7, 60, 250, 345, 0.02, Z.road, COL.roadInt); for (let z = 252; z < 285; z += 3.4) this.flat(16, 21, z, z + 0.14, 0.03, Z.mark, COL.markWhite);
    this.pool(24, 278, 8, 7, 0.026);
    for (const i of [0, 1, 2]) { this.box(23 + i * 2.4, 4.5, 270, 0.12, 9, 0.12, Z.metal, COL.metal); this.face(23.9 + i * 2.4, 8.2, 269.9, 1.6, 1.0, Z.signal, i === 1 ? COL.signRed : COL.signBlue); }
    this.post(RAIL + 1, 100, 3.4, 2.8, 1.9, COL.signGreen, [['收费站', 0.34, 0.38], ['前方 200 米', 0.74, 0.28]]);
    this.post(RAIL + 1, 190, 3.2, 2.6, 2.2, COL.signBlue, [['小客车 20 元', 0.3, 0.24], ['大货车 80 元', 0.7, 0.24]]);
    this.post(RAIL + 1, 356, 3.0, 2.4, 1.6, COL.signBlue, [['一路平安', 0.52, 0.4]]);
    for (const l of [2, 3]) { this.arrow(X(l), 160, 0); this.arrow(X(l), 225, 0); }
    for (const z of [tz + 9, tz + 9.7]) for (let j = 0; j < 8; j++) this.box(X(2.5) - 2.8 + j * 0.8, 0.04, z, 0.8, 0.06, 0.35, Z.mark, j % 2 ? COL.markYellow : COL.signBlack);
    for (let z = 314; z < 345; z += 5) this.cone(RH + 0.5, z);   // 查车那一块路边的锥桶
  }
  _service(w, end) {
    const RH = w.RH, z0 = end + w.level.dropOffLen + 8;
    const curb = (x0, x1, z0, z1, n = 1) => { for (let i = 0; i < n; i++) { const a = z0 + (z1 - z0) * i / n, b = z0 + (z1 - z0) * (i + 1) / n; this.b((a + b) / 2).box((x0 + x1) / 2, 0.1, -(a + b) / 2, Math.max(0.28, x1 - x0), 0.2, Math.max(0.28, b - a), Z.concrete, COL.curb, 'bottom'); } };
    curb(14.5, 14.5, 5330, 5400, 2); curb(60, 60, 5400, end + 4, 1); curb(14.5, 60, 5400, 5400); curb(-60, -60, end + 2, z0 - 2); curb(-60, -20, end + 2, end + 2); curb(-30, 30, z0 - 5.6, z0 - 5.6);   // 减速道、停车场、正面车位的路缘
    for (const [x, z] of [[34.6, 5406], [34.6, 5424], [34.6, 5442], [48.4, 5406], [48.4, 5442]]) { curb(x - 0.8, x + 0.8, z - 1.6, z - 1.6); curb(x - 0.8, x + 0.8, z + 1.6, z + 1.6); curb(x - 0.8, x - 0.8, z - 1.6, z + 1.6); curb(x + 0.8, x + 0.8, z - 1.6, z + 1.6); this.box(x, 0.5, z, 1.0, 0.8, 2.4, Z.wall, COL.tree1); }   // 停车场里的绿化岛
    for (let x = -16.4; x <= 16; x += 3.2) this.box(x, 0.08, z0 - 3.4, 1.6, 0.14, 0.2, Z.mark, COL.markYellow);   // 车轮挡
    this.flat(RH + 0.3, 14.5, 5330, end, 0.175, Z.road, COL.roadEmerg); this.flat(14.5, 60, 5400, end + 4, 0.03, Z.road, COL.roadEmerg);   // 减速道、右边一片停车场
    for (let z = 5340; z < end; z += 9) this.flat(RH + 0.45, RH + 0.61, z, z + 4, 0.185, Z.mark, COL.markWhite);
    for (let z = 5345; z < 5400; z += 18) this.arrow(11.5, z, 0, 0.19);
    this.gantry(5310, ['服务区', 0.34, 0.42], ['靠右进入 ↗', 0.74, 0.32]);
    // 超市正面：货架、门、柱、檐灯、二楼的窗；餐厅和厕所的牌；花坛、充电桩、旗杆
    for (let x = -28; x <= 28; x += 7) {
      const c = [COL.signRed, COL.signBlue, COL.signGreen, COL.signOrange], i = (x + 28) / 7, on = h01(i, 95, 1) < 0.6;
      for (const d of [-1.9, 1.9]) this.box(x + d, 1.5, z0 - 0.12, 0.9, 1.6, 0.06, Z.mark, c[(i + (d > 0 ? 1 : 0)) % 4]);
      this.box(x, 0.2, z0 - 0.2, 6.4, 0.4, 0.3, Z.concrete, COL.concrete); this.box(x + 3.5, 1.9, z0 - 0.4, 0.4, 3.8, 0.4, Z.concrete, COL.concrete);
      this.face(x, 5.6, z0 - 0.06, 3.2, 1.5, on ? Z.signal : Z.window, on ? COL.lampWarm : COL.windowC);
      this.box(x, 4.0, z0 - 3.3, 5.4, 0.3, 0.1, Z.signal, COL.lampWarm);
    }
    this.box(0, 1.3, z0 - 0.25, 3.2, 2.6, 0.1, Z.glass, COL.glass); this.box(0, 1.3, z0 - 0.32, 0.12, 2.6, 0.06, Z.metal, COL.metal);
    for (const [s, x] of [['餐厅', -22], ['厕所', 22]]) this.deco._clear(x, 8.9, -(z0 - 0.2), 6, 2.2, COL.signBlue, COL.signWhite, [[s, 0.52, 0.66]], 64);
    for (const x of [-26, -21, -16, 17, 22, 27]) { this.box(x, 0.45, z0 - 4.6, 2.2, 0.9, 0.9, Z.concrete, COL.concrete); this.box(x, 1.2, z0 - 4.6, 1.9, 0.8, 0.8, Z.wall, COL.tree1); }
    for (const x of [-12, -8, 8, 12]) { this.box(x, 0.8, z0 - 3.8, 0.6, 1.6, 0.5, Z.trim, COL.signWhite); this.face(x, 1.2, z0 - 4.1, 0.4, 0.5, Z.signal, COL.lampGrnOn); }
    for (const x of [16, 18.4, 20.8]) { this.box(x, 6, end + 2, 0.12, 12, 0.12, Z.metal, COL.metal); this.face(x + 0.8, 11.2, end + 1.9, 1.5, 1.0, Z.signal, COL.signRed); }
    for (const x of [-48, 50]) this.block(x, z0 + 14, 22, 18, 12, Math.abs(x));
    // 右边停车场：车位线、灯；油价牌；加油机、加油站的小店
    for (let z = 5408; z < 5440; z += 3.4) { this.flat(36, 41, z, z + 0.14, 0.04, Z.mark, COL.markWhite); this.flat(50, 58, z, z + 0.14, 0.04, Z.mark, COL.markWhite); }
    for (const [x, z, y] of [[18, 5410, 0.04], [44, 5416, 0.04], [44, 5468, 0.04], [-18, 5460, 0.006], [-18, 5505, 0.012], [18, 5518, 0.012]]) { this.box(x, 4, z, 0.18, 8, 0.18, Z.metal, COL.metal); for (const s of [-1, 1]) { this.box(x + s * 0.8, 7.9, z, 1.6, 0.12, 0.14, Z.metal, COL.metal); this.face(x + s * 1.3, 7.7, z - 0.1, 1.0, 0.3, Z.signal, COL.lampWarm); } this.pool(x, z, 5, 7, y); }
    const px = RH + 8, pz = 5400; this.box(px, 3.8, pz, 2.6, 7.6, 0.5, Z.metal, COL.signBlue); this.deco._clear(px, 4.6, -pz + 0.32, 2.3, 5.4, COL.signBlue, COL.signWhite, [['油价', 0.14, 0.13], ['92# 7.5', 0.38, 0.13], ['95# 8.0', 0.6, 0.13], ['柴油 7.2', 0.82, 0.13]], 64);
    const gx = RH + 13, gz = end - 28;
    for (const d of [-6, 0, 6]) { this.face(gx, 1.4, gz + d - 0.34, 0.6, 0.34, Z.signal, COL.lampGrnOn); this.box(gx, 0.1, gz + d, 1.6, 0.2, 3.4, Z.concrete, COL.concrete); for (const s of [-1, 1]) this.box(gx + s * 0.7, 0.6, gz + d - 1.5, 0.14, 1.0, 0.14, Z.mark, COL.markYellow); }
    this.box(gx + 11, 2.2, gz + 2, 7, 4.4, 18, Z.wall, COL.wall4); this.box(gx + 11, 4.6, gz + 2, 8, 0.5, 19, Z.concrete, COL.signRed); this.side(gx + 7.45, 1.9, gz + 2, 12, 2.4, Z.signal, COL.lampWarm); this.face(gx + 11, 1.9, gz - 7.05, 4.6, 2.2, Z.signal, COL.lampWarm);
    this.pool(gx, gz, 6, 13, 0.04);
  }
  _ads(w, end) {   // 第一段的高杆广告牌（world.js，位置同一套算法）：夜里给它们打灯
    let n = 0;
    for (let z = 0; z < end; z += 9) for (const s of [-1, 1]) if (s > 0 === (n % 2 === 0) && Math.floor(z / 9) % 26 === 13) { n++; const x = s * (w.RH + 9); this.spots(x, 6.6, z - 1.0, 7); }
  }

  // ---------------- 网格和每帧 ----------------
  dynamic(w, G, grp) {
    const ink = w.ink; this.parts = [];
    for (const [k, b] of this.ch) { const m = new THREE.Mesh(b.build(), ink.material({ obj: 1, clip: true })); m.frustumCulled = false; grp.add(m); this.parts.push({ m, k }); }
    this.ch = null;
    const add = (b, o) => { const m = new THREE.Mesh(b.build(), ink.material(Object.assign({ obj: 1 }, o))); m.frustumCulled = false; grp.add(m); return m; };
    // 远处的城市：跟着镜头走；楼身和窗都不描线（远处的描线会把窗糊成一片黑）
    const c = new Builder(), Q = (x, y, d, hw, hh, col) => c.quad([x - hw, y, d], [x + hw, y, d], [x + hw, y + hh, d], [x - hw, y + hh, d], Z.mark, col);
    for (let i = 0; i < 116; i++) {
      const x = -840 + i * 14.5 + h01(i, 101, 1) * 6, mid = Math.abs(x) < 40, H = (mid ? 7 : 9) + h01(i, 101, 2) * (mid ? 9 : 30), W = 8 + h01(i, 101, 3) * 9, d = h01(i, 101, 4) * 8;
      c.box(x, H / 2 - 3, -d, W, H + 6, 4, Z.roadOnc, COL.farCity, 'bottom,front');
      for (let y = 4, f = 0; y < H - 1; y += 2.6, f++) for (let q = -W / 2 + 1.4, j = 0; q < W / 2 - 0.8; q += 2.2, j++) { const r = h01(i * 37 + f, j, 102); if (r < 0.4) Q(x + q, y, -d + 2.2, 0.55, 1.1, r < 0.28 ? COL.farWin : COL.winCool); }
      if (H > 30) Q(x, H + 1, -d + 2.2, 0.7, 1.4, COL.barRed);
    }
    this.city = add(c);
    // 施工的闪灯、箭头车
    const RH = w.RH, lamps = [new Builder(), new Builder()], arrow = new Builder(), car = new Builder();
    for (let z = WORK[0] + 20, i = 0; z < WORK[1] - 20; z += 32, i++) { car.box(RH + 0.6, 0.7, -z, 0.1, 1.4, 0.1, Z.metal, COL.metal); lamps[i % 2].box(RH + 0.6, 1.5, -z, 0.32, 0.36, 0.2, Z.signal, -1); }
    for (const z of [2706, 3010, 3300]) {
      const x = RAIL + 4.2;
      car.box(x, 1.0, -z, 2.2, 1.2, 4.6, Z.paint, COL.signOrange); car.box(x, 2.0, -z - 1.6, 2.0, 1.2, 1.4, Z.paint, COL.signOrange); car.box(x, 0.35, -z, 2.0, 0.4, 4.4, Z.black, COL.black);
      for (const s of [-1, 1]) for (const d of [-1.4, 1.4]) car.wheel(x + s, 0.42, -z + d, 0.42, 0.28, Z.black, COL.tyre);
      car.box(x, 3.6, -z + 2.0, 3.2, 2.0, 0.2, Z.black, COL.black); car.box(x, 2.2, -z + 2.0, 0.2, 1.4, 0.2, Z.metal, COL.metal);
      const zz = -z + 2.14;
      arrow.quad([x - 0.5, 3.45, zz], [x + 1.3, 3.45, zz], [x + 1.3, 3.75, zz], [x - 0.5, 3.75, zz], Z.signal, -1); arrow.tri([x - 1.3, 3.6, zz], [x - 0.5, 2.9, zz], [x - 0.5, 4.3, zz], Z.signal, -1);
    }
    add(car, { clip: true });
    this.lamps = lamps.map((b) => add(b, { paint: COL.hazardOn, clip: true })); this.arr = add(arrow, { paint: COL.hazardOn, clip: true });
    this.chk = [];   // 停车检查牌上的红蓝灯
    if (G.toll) for (const s of [-1, 1]) { const b = new Builder(); b.box(w.X(3.5) + s * 0.4, 2.65, -(G.toll.z + 6), 0.5, 0.22, 0.22, Z.signal, -1); this.chk.push(add(b, { paint: COL.barRed, clip: true })); }
  }
  // 老费的车上多的东西：尾杠黄黑斜条、后窗顶灯、天线、侧面金线、后视镜（跟着车走；不改 vehicles.js）
  feiKit(w, grp) {
    const b = new Builder(), L = w.C.carLen / 2, W = w.C.carW / 2;
    for (let i = 0; i < 6; i++) b.box(-W + 0.22 + i * (2 * W - 0.44) / 5, 0.4, L + 0.08, (2 * W - 0.3) / 6, 0.12, 0.03, Z.mark, i % 2 ? COL.signBlack : COL.markYellow);
    for (const s of [-1, 1]) { b.box(s * (W + 0.02), 0.8, 0, 0.02, 0.05, L * 2 - 0.5, Z.mark, COL.markYellow); b.box(s * (W + 0.1), 1.02, -0.65, 0.22, 0.16, 0.12, Z.black, COL.black); }
    b.box(0.5, 1.95, L - 1.2, 0.03, 0.9, 0.03, Z.black, COL.black); b.box(0, 1.42, L - 0.98, 0.7, 0.06, 0.06, Z.signal, COL.barBlue);
    const m = new THREE.Mesh(b.build(), w.ink.material({ obj: 1 })); m.frustumCulled = false; grp.add(m); return m;
  }
  update(w, G, camZ) {
    for (const p of this.parts) p.m.visible = (p.k + 1) * CH > camZ - 40 && p.k * CH < camZ + VIEW.drawAhead + 170;
    const t = G.t, ph = Math.floor(t / 0.4) % 2;
    const cs = 0.5 + 0.95 * Math.max(0, Math.min(1, camZ / w.C.trackLen)); this.city.position.z = -(camZ + 440); this.city.scale.set(cs, cs, 1);   // 越开越近（从半大长到近三倍），画在服务区后面，一直在
    this.lamps.forEach((m, i) => { m.material.uniforms.uPaint.value = ph === i ? COL.hazardOn : COL.hazardOff; });
    this.arr.material.uniforms.uPaint.value = Math.floor(t / 0.6) % 3 ? COL.hazardOn : COL.hazardOff;
    this.chk.forEach((m, i) => { m.material.uniforms.uPaint.value = Math.floor(t / 0.3) % 2 === i ? COL.barRed : COL.barBlue; });
  }
}
