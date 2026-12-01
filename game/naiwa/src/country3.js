// 第 3 段的「墙」和细节（FIX3）：第一段市区两边是连续的楼，这里两边是连续的房子院墙、玉米地、大棚、成排的树；
// 房子的墙和屋顶有贴图，水面有波纹和倒影，远山分三层。只影响画面，规则不读。抢路的车在 rivals3.js。
import { Z, COL } from './viewconfig.js';
import { K, text, Atlas } from './textures.js';
import { Builder } from './geom.js';

const h01 = (a, b, c) => Drive.hash01(a, b, c), wz = (z) => -z;
// 牌子用的钥匙色：底色不带网点（第一段的绿底、蓝底按玻璃的网点画，字小的时候和网点糊在一起）
export const signKeys3 = () => [
  { rgb: K.white, zone: Z.signFace, col: COL.signWhite }, { rgb: K.black, zone: Z.signFace, col: COL.signBlack }, { rgb: K.red, zone: Z.signFace, col: COL.signRed },
  { rgb: K.blue, zone: Z.signFace, col: COL.signBlue }, { rgb: K.green, zone: Z.signFace, col: COL.signGreen }, { rgb: K.orange, zone: Z.signFace, col: COL.signOrange },
  { rgb: K.yellow, zone: Z.signFace, col: COL.markYellow }, { rgb: K.gray, zone: Z.signFace, col: COL.metal }];
// 墙面用的：白 = 这面墙自己的颜色
export const wallKeys3 = () => [
  { rgb: K.white, zone: Z.wall, col: -1 }, { rgb: K.black, zone: Z.window, col: COL.windowC }, { rgb: K.gray, zone: Z.concrete, col: COL.concrete }, { rgb: K.red, zone: Z.signFace, col: COL.signRed },
  { rgb: K.orange, zone: Z.wall, col: COL.brick }, { rgb: K.yellow, zone: Z.signFace, col: COL.markYellow }, { rgb: K.blue, zone: Z.wall, col: COL.door }, { rgb: K.green, zone: Z.wall, col: COL.mortar }];

const fr = (c, col, x, y, w, h) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
const win = (c, x, y, w, h) => { fr(c, K.gray, x - 5, y - 5, w + 10, h + 12); fr(c, K.black, x, y, w, h); fr(c, K.gray, x + w / 2 - 2, y, 4, h); fr(c, K.gray, x, y + h * 0.4, w, 4); };
const door = (c, x, h, w, dh, couplet) => { fr(c, K.gray, x - 6, h - dh - 6, w + 12, dh + 6); fr(c, K.blue, x, h - dh, w, dh); fr(c, K.gray, x + w / 2 - 2, h - dh, 4, dh); if (couplet) { fr(c, K.red, x - 22, h - dh + 6, 12, dh - 24); fr(c, K.red, x + w + 10, h - dh + 6, 12, dh - 24); fr(c, K.red, x - 8, h - dh - 22, w + 16, 12); } };
const bricks = (c, w, y0, h) => { fr(c, K.orange, 0, y0, w, h); for (let y = y0, r = 0; y < y0 + h; y += 14, r++) { fr(c, K.green, 0, y, w, 2); for (let x = (r % 2) * 16; x < w; x += 32) fr(c, K.green, x, y, 2, 14); } };
const stains = (c, w, h, k) => { for (let i = 0; i < 5; i++) { const x = 14 + h01(k, i, 1) * (w - 40), y = h * (0.12 + h01(k, i, 2) * 0.4); fr(c, K.green, x, y, 16 + h01(k, i, 3) * 18, 3); fr(c, K.green, x + 6, y + 7, 12, 3); } const x = 20 + h01(k, 9, 1) * (w - 90); for (let i = 0; i < 3; i++) fr(c, K.orange, x + (i % 2) * 8, h * 0.62 + i * 8, 22, 5); };
const FACES = {   // 朝路那一面
  pingfang: [256, 96, (c, w, h) => { fr(c, K.white, 0, 0, w, h); stains(c, w, h, 1); bricks(c, w, h - 16, 16); win(c, 24, 28, 44, 34); win(c, 188, 28, 44, 34); door(c, 108, h, 40, 62, true); }],
  zhuan: [256, 96, (c, w, h) => { bricks(c, w, 0, h); win(c, 22, 28, 34, 32); win(c, 84, 28, 34, 32); door(c, 168, h, 46, 64, true); }],
  liangceng: [256, 168, (c, w, h) => { fr(c, K.white, 0, 0, w, h); for (let x = 0; x < w; x += 32) fr(c, K.green, x, 0, 2, h); fr(c, K.green, 0, 84, w, 4); for (const x of [20, 106, 192]) win(c, x, 22, 44, 40); win(c, 20, 110, 44, 36); win(c, 192, 110, 44, 36); door(c, 100, h, 56, 64, true); }],
  xiaomaibu: [256, 96, (c, w, h) => { fr(c, K.white, 0, 0, w, h); fr(c, K.red, 0, 0, w, 26); text(c, '小卖部 烟酒 橘子', w / 2, 14, 22, K.yellow, w - 16); fr(c, K.gray, 14, 36, 108, 60); for (let y = 40; y < 96; y += 8) fr(c, K.black, 14, y, 108, 2); fr(c, K.black, 142, 38, 100, 40); for (let i = 0; i < 5; i++) fr(c, K.yellow, 148 + i * 19, 60, 12, 14); for (let i = 0; i < 4; i++) fr(c, K.red, 150 + i * 22, 44, 14, 10); }],
  canghu: [256, 96, (c, w, h) => { bricks(c, w, 0, h); fr(c, K.white, 20, 32, 216, 36); text(c, '颗粒归仓', w / 2, 51, 32, K.red, 200); for (const x of [40, 110, 180]) fr(c, K.black, x, 10, 34, 12); }],
  xiuche: [256, 110, (c, w, h) => { fr(c, K.white, 0, 0, w, h); fr(c, K.blue, 0, 0, w, 28); text(c, '补胎 加水 修车', w / 2, 15, 24, K.yellow, w - 16); for (const x of [12, 134]) { fr(c, K.black, x, 40, 110, 70); fr(c, K.gray, x, 40, 110, 16); } }],
  fandian: [256, 168, (c, w, h) => { fr(c, K.white, 0, 0, w, h); fr(c, K.red, 0, 76, w, 30); text(c, '国道饭店 住宿', w / 2, 92, 26, K.yellow, w - 16); for (const x of [16, 76, 136, 196]) win(c, x, 22, 40, 36); fr(c, K.black, 14, 116, 84, 40); door(c, 112, h, 40, 56, false); fr(c, K.black, 166, 116, 76, 40); }],
  yuanqiang: [256, 48, (c, w, h) => { fr(c, K.white, 0, 0, w, h); bricks(c, w, h - 14, 14); fr(c, K.gray, 0, 0, w, 6); stains(c, w, h, 4); }],
  biaoyu: [256, 48, (c, w, h) => { fr(c, K.white, 0, 0, w, h); fr(c, K.gray, 0, 0, w, 6); text(c, '要想富 先修路', w / 2, 28, 34, K.red, w - 20); }],
  menlou: [96, 96, (c, w, h) => { bricks(c, w, 0, h); door(c, 22, h, 52, 66, true); fr(c, K.red, 18, 6, 60, 14); }],
  shanqiang: [160, 96, (c, w, h) => { fr(c, K.white, 0, 0, w, h); bricks(c, w, h - 14, 14); stains(c, w, h, 7); win(c, 60, 34, 34, 30); }],
  zhuanshan: [160, 96, (c, w, h) => { bricks(c, w, 0, h); fr(c, K.black, 66, 24, 26, 12); }],
  wa: [256, 96, (c, w, h) => { fr(c, K.white, 0, 0, w, h); for (let x = 0; x < w; x += 16) fr(c, K.gray, x, 0, 4, h); for (let y = 12; y < h; y += 22) fr(c, K.gray, 0, y, w, 3); }],
  yumi: [256, 96, (c, w, h) => { fr(c, K.white, 0, 0, w, h); for (let i = 0; i < 24; i++) { const x = i * 10.7; fr(c, K.green, x + 3, 4 + h01(i, 5, 1) * 14, 3, h); for (let j = 0; j < 3; j++) { const y = 22 + j * 26 + h01(i, 5, j) * 8, d = h01(i, 6, j) < 0.5 ? -1 : 1; c.beginPath(); c.moveTo(x + 4, y); c.lineTo(x + 4 + d * 10, y - 8); c.lineTo(x + 4 + d * 11, y - 2); c.fill(); } if (i % 3 === 1) fr(c, K.yellow, x + 5, 42 + h01(i, 7, 1) * 12, 4, 11); } }],
  peng: [256, 64, (c, w, h) => { fr(c, K.white, 0, 0, w, h); for (let x = 0; x < w; x += 21) fr(c, K.gray, x, 0, 3, h); fr(c, K.gray, 0, h * 0.45, w, 3); fr(c, K.green, 0, h - 10, w, 10); }],
};
const uv = (c) => [c.u0, c.v0, c.u1, c.v0, c.u1, c.v1, c.u0, c.v1];
// 房子：[墙高, 进深, 屋顶]。屋顶 0 斜瓦、1 平顶带阳台水箱、2 平顶带雨棚货摊、3 仓房拱顶
const HOUSE = { pingfang: [3.3, 8, 0], zhuan: [3.2, 7, 0], liangceng: [6.2, 8, 1], xiaomaibu: [3.4, 7, 2], canghu: [4.4, 9, 3], xiuche: [4.0, 9, 2], fandian: [6.4, 9, 1] };

export class Country {
  constructor(sb, k3) { this.tb = new Builder(); this.atlas = new Atlas(1024, 1024); this.sb = sb; this.k3 = k3; }
  cell(n) { const [w, h, f] = FACES[n]; return this.atlas.add('w_' + n, w, h, f); }
  box(x, y, z, sx, sy, sz, zn, col, skip) { this.sb.box(x, y, wz(z), sx, sy, sz, zn, col, skip); }
  // 朝路的一面（s = 在路的哪一边），左右不反（字能读）
  side(n, x, y0, z, len, h, s, col, rep = 1) {
    const c = this.cell(n), L = len / rep;
    for (let i = 0; i < rep; i++) { const a = z - len / 2 + i * L, b = a + L, [p, q] = s > 0 ? [b, a] : [a, b]; this.tb.quad([x, y0, wz(p)], [x, y0, wz(q)], [x, y0 + h, wz(q)], [x, y0 + h, wz(p)], Z.wall, col, uv(c)); }
  }
  end(n, x0, x1, y0, z, h, col) { this.tb.quad([x0, y0, wz(z)], [x1, y0, wz(z)], [x1, y0 + h, wz(z)], [x0, y0 + h, wz(z)], Z.wall, col, uv(this.cell(n))); }
  slope(a, b, c, d, col) { this.tb.quad(a, b, c, d, Z.wall, col, uv(this.cell('wa'))); }
  gable(A, B, m, y, top, z0, z1, rc) {   // 两面坡
    this.slope([A, y, wz(z0)], [A, y, wz(z1)], [m, top, wz(z1)], [m, top, wz(z0)], rc);
    this.slope([B, y, wz(z1)], [B, y, wz(z0)], [m, top, wz(z0)], [m, top, wz(z1)], rc);
  }
  house(kind, x, z, s, len, k) {
    const { sb } = this, [h, d, roof] = HOUSE[kind], xf = x, xb = x + s * d, x0 = Math.min(xf, xb), x1 = Math.max(xf, xb), xm = (x0 + x1) / 2, z0 = z - len / 2, z1 = z + len / 2;
    const brick = kind === 'zhuan' || kind === 'canghu', col = brick ? COL.brick : COL['wall' + Math.floor(h01(k, 33, 4) * 5)], rc = [COL.roof, COL.roofB, COL.roofG][Math.floor(h01(k, 33, 7) * 3)];
    this.box(xm, h / 2, z, d - 0.04, h, len - 0.04, Z.wall, col, 'bottom');
    this.side(kind, xf - s * 0.02, 0, z, len, h, s, col); this.end(brick ? 'zhuanshan' : 'shanqiang', x0, x1, 0, z0 - 0.02, h, col);
    this.box(xm, 0.1, z, d + 0.5, 0.2, len + 0.3, Z.concrete, COL.concrete, 'bottom');
    const A = x0 - 0.6, B = x1 + 0.6;
    if (roof === 0) {
      const y = h + 1.6; this.gable(A, B, xm, h, y, z0 - 0.4, z1 + 0.4, rc);
      sb.tri([x0, h, wz(z0)], [x1, h, wz(z0)], [xm, y - 0.2, wz(z0)], Z.wall, col); this.box(xm, y + 0.06, z, 0.4, 0.2, len + 0.9, Z.concrete, COL.roofB); this.box(xm + s * d * 0.25, h + 1.2, z + len * 0.25, 0.7, 1.5, 0.7, Z.concrete, COL.concrete, 'bottom');
    } else if (roof === 1) {
      this.box(xm, h + 0.1, z, d + 0.8, 0.2, len + 0.6, Z.concrete, COL.curb); for (const e of [x0, x1]) this.box(e, h + 0.5, z, 0.2, 0.7, len, Z.concrete, COL.concrete, 'bottom');
      this.box(xf - s * 0.6, 3.1, z, 1.2, 0.16, len * 0.9, Z.concrete, COL.curb); for (let i = 0; i <= 6; i++) this.box(xf - s * 1.15, 3.55, z - len * 0.44 + i * len * 0.147, 0.08, 0.8, 0.08, Z.metal, COL.metal, 'bottom'); this.box(xf - s * 1.15, 3.96, z, 0.1, 0.08, len * 0.9, Z.metal, COL.metal);
      sb.cylY(xm + s * 1.5, h + 0.2, wz(z + len * 0.2), 0.8, 1.3, Z.metal, COL.metal, 10); this.box(xm, h + 1.0, z - len * 0.25, 2.2, 1.6, 2.6, Z.wall, col, 'bottom');
    } else if (roof === 2) {
      this.box(xm, h + 0.14, z, d + 1.0, 0.28, len + 0.8, Z.concrete, COL.roofB); this.box(xf - s * 0.7, h + 0.02, z, 1.4, 0.1, len * 0.92, Z.paint, k % 2 ? COL.signRed : COL.signBlue); for (const e of [-1, 1]) this.box(xf - s * 1.3, h / 2, z + e * len * 0.45, 0.1, h, 0.1, Z.metal, COL.metal, 'bottom');
      for (let i = 0; i < 4; i++) this.box(xf - s * 0.8, 0.3, z - len * 0.36 + i * 0.75, 0.6, 0.6, 0.6, Z.paint, [COL.orange, COL.veg0, COL.straw, COL.signRed][i], 'bottom');
      if (kind === 'xiuche') for (let i = 0; i < 4; i++) sb.cylY(xf - s * 0.9, i * 0.24, wz(z + len * 0.36), 0.42, 0.24, Z.black, COL.tyre, 10);
    } else for (let i = 0; i < 4; i++) {
      const a0 = i / 4 * Math.PI, a1 = (i + 1) / 4 * Math.PI, X = (a) => xm - Math.cos(a) * (d / 2 + 0.4), Y = (a) => h + Math.sin(a) * 1.8;
      this.slope([X(a0), Y(a0), wz(z0 - 0.3)], [X(a0), Y(a0), wz(z1 + 0.3)], [X(a1), Y(a1), wz(z1 + 0.3)], [X(a1), Y(a1), wz(z0 - 0.3)], rc); sb.tri([X(a0), Y(a0), wz(z0)], [X(a1), Y(a1), wz(z0)], [xm, h, wz(z0)], Z.wall, COL.brick);
    }
  }
  wall(x, z, s, len, name = 'yuanqiang', h = 2.1) { this.box(x + s * 0.17, h / 2, z, 0.3, h, len, Z.wall, COL.wall0, 'bottom'); this.side(name, x - s * 0.02, 0, z, len, h, s, COL.wall0, Math.max(1, Math.round(len / 12))); this.box(x + s * 0.17, h + 0.08, z, 0.6, 0.16, len, Z.concrete, COL.roofB, 'bottom'); }
  gate(x, z, s) {   // 门楼
    this.box(x + s * 0.7, 1.6, z, 1.4, 3.2, 3.4, Z.wall, COL.brick, 'bottom'); this.side('menlou', x - s * 0.02, 0, z, 3.4, 3.2, s, COL.brick);
    this.gable(x - s * 0.6, x + s * 2.0, x + s * 0.7, 3.2, 4.1, z - 2.1, z + 2.1, COL.roofG); for (const e of [-1, 1]) this.sb.cylY(x - s * 0.5, 2.3, wz(z + e * 1.3), 0.24, 0.42, Z.signal, COL.signRed, 8);
  }
  corn(x, a, b, s, k, depth = 14, h = 2.5) {   // 玉米地：一整片，朝路一面和端头有贴图，顶上几排穗
    this.box(x + s * depth / 2, (h - 0.5) / 2, (a + b) / 2, depth - 0.06, h - 0.5, b - a - 0.06, Z.wall, COL.corn, 'bottom');
    const n = Math.max(1, Math.round((b - a) / 7)), c = this.cell('yumi'), vm = c.v0 + (c.v1 - c.v0) * 0.6;
    this.side('yumi', x, 0, (a + b) / 2, b - a, h, s, COL.corn, n);
    for (let i = 0; i < depth / 7 - 0.01; i++) this.end('yumi', Math.min(x + s * i * 7, x + s * Math.min(depth, (i + 1) * 7)), Math.max(x + s * i * 7, x + s * Math.min(depth, (i + 1) * 7)), 0, a, h, COL.corn);
    for (let r = 1; r < depth / 2.8; r++) for (let i = 0; i < n; i++) { const X = x + s * r * 2.8, p = a + i * (b - a) / n, q = p + (b - a) / n, y = h + 0.1 + h01(k, r, i) * 0.35; this.tb.quad([X, h - 0.6, wz(p)], [X, h - 0.6, wz(q)], [X, y, wz(q)], [X, y, wz(p)], Z.wall, r % 2 ? COL.corn : COL.cornB, [c.u0, vm, c.u1, vm, c.u1, c.v1, c.u0, c.v1]); }   // 一行一行的穗
  }
  cabbages(x, a, b, k) { for (let z = a, i = 0; z < b; z += 1.9, i++) { const u = h01(k, i, 71) * 6, r = 0.34 + h01(k, i, 72) * 0.16; for (let j = 0; j < 4; j++) { const t = u + j * 1.57, dx = Math.cos(t) * r, dz = Math.sin(t) * r; this.sb.tri([x - dz * 0.6, 0.27, wz(z) + dx * 0.6], [x + dz * 0.6, 0.27, wz(z) - dx * 0.6], [x + dx, 0.62, wz(z) + dz], Z.wall, (i + j) % 3 ? COL.veg0 : COL.veg1); } } }   // 垄上的菜
  shed(x, a, b, s) {   // 大棚：弧顶、骨架贴图、端头的门；顺着路一座接一座
    const c = this.cell('peng'), n = Math.max(1, Math.round((b - a) / 14)), L = (b - a) / n, pts = [[0, 0], [0, 1.1], [1.1, 2.0], [3, 2.4], [4.9, 2.0], [6, 1.1], [6, 0]];
    for (let j = 0; j < n; j++) for (let i = 0; i < 6; i++) { const p = pts[i], q = pts[i + 1]; this.tb.quad([x + s * p[0], p[1], wz(a + j * L)], [x + s * p[0], p[1], wz(a + (j + 1) * L)], [x + s * q[0], q[1], wz(a + (j + 1) * L)], [x + s * q[0], q[1], wz(a + j * L)], Z.wall, COL.film, uv(c)); }
    for (let i = 1; i < 6; i++) this.sb.tri([x, 0, wz(a)], [x + s * pts[i][0], pts[i][1], wz(a)], [x + s * pts[i + 1][0], pts[i + 1][1], wz(a)], Z.wall, COL.film);
    this.box(x + s * 3, 0.9, a - 0.04, 1.2, 1.8, 0.06, Z.window, COL.door, 'bottom'); this.box(x + s * 0.5, 0.1, (a + b) / 2, 0.3, 0.2, b - a, Z.ground, COL.soil, 'bottom');
  }
  poplars(x, a, b, step, k, skip) {   // 成排的杨树，树干下半截刷白
    for (let z = a, i = 0; z < b; z += step, i++) {
      if (skip && skip(z)) continue;
      const h = 8 + h01(k, i, 21) * 3, w = 1.7 + h01(k, i, 22) * 0.6, c = h01(k, i, 23) < 0.5 ? COL.tree0 : COL.tree1, X = x + (h01(k, i, 24) - 0.5) * 0.6;
      this.box(X, 1.2, z, 0.3, 2.4, 0.3, Z.trim, COL.trunk, 'bottom'); this.box(X, 0.55, z, 0.33, 1.1, 0.33, Z.trim, COL.trim, 'bottom');
      for (let j = 0; j < 3; j++) this.box(X, 2.4 + h * (0.13 + j * 0.25), z, w * (1 - j * 0.22), h * 0.27, w * (1 - j * 0.22), Z.wall, c, 'bottom');
    }
  }
  barrier(x, a, b) {   // 隔音屏
    for (let z = a; z < b; z += 4) { this.box(x, 1.5, z + 2, 0.12, 1.6, 3.8, Z.wall, Math.floor(z / 4) % 4 ? COL.barrier : COL.signGreen, 'bottom'); this.box(x, 2.7, z + 2, 0.1, 0.8, 3.8, Z.wall, COL.terminalGlass, 'bottom'); this.box(x, 1.65, z, 0.24, 3.3, 0.2, Z.metal, COL.metal, 'bottom'); }
    this.box(x, 0.4, (a + b) / 2, 0.3, 0.7, b - a, Z.concrete, COL.concrete, 'bottom,front,back');
  }
}

export function country3(world, o) {
  const { sb, k3, RH, xL, xR, END, OUT, GEESE, F } = o, C = new Country(sb, k3), near = (z, m) => Math.abs(z - (GEESE + 5)) < m;
  const mark = (x0, x1, a, b, col = COL.markWhite) => sb.flat(x0, x1, wz(b), wz(a), 0.015, Z.mark, col);
  const box = (...a) => C.box(...a);
  // ---- 新高速：隔音屏（左右错开，留几段看得见田）、绿篱、防护林、玉米地 ----
  for (const [s, a, b] of [[1, -20, 88], [-1, 84, 196], [1, 192, 300], [-1, 284, 400]]) C.barrier(s * (RH + 2.9), a, b);
  for (const s of [-1, 1]) {
    C.poplars(s * (RH + 14), -40, END - 6, 9, 11 + s); C.corn(s * (RH + 18), -60, END - 14, s, 70 + s, 30, 2.6);
    for (let z = -10; z < END - 8; z += 5) box(s * (RH + 1.9), 0.3, z, 0.7, 0.6, 3.6, Z.wall, Math.floor(z / 5) % 3 ? COL.tree0 : COL.tree1, 'bottom');
  }
  // ---- 菜地便道：近处是菜，菜后面大棚、玉米地接成一排，最后一排杨树 ----
  for (const s of [-1, 1]) {
    const x = s > 0 ? xR + 25 : xL - 23;
    for (let z = END + 8, k = 0; z < 900; z += 48, k++) { const e = Math.min(z + 44, 898); if (h01(k, s, 51) < 0.55) C.shed(x, z, e, s); else C.corn(x, z, e, s, k, 10); }
    C.poplars(x + s * 13, END + 6, 900, 10, 31 + s); C.poplars(s > 0 ? xR + 5.0 : xL - 2.9, END + 34, 890, 28, 35 + s);
  }
  for (const [a, b] of [[END + 9, 898], [2402, OUT - 9]]) for (const s of [-1, 1]) for (let k = 0; k < 3; k++) for (let z = a, i = 0; z < b - 18; z += 20, i++) if ((Math.floor((z - 1) / 20) + k) % 3) C.cabbages(s > 0 ? xR + 6 + k * 5 : xL - 4 - k * 5, z, z + 17, i * 7 + k + s);
  // ---- 村道：房子、院墙、门楼一家挨一家，两边都不断；门前是水泥院地 ----
  const KINDS = ['pingfang', 'liangceng', 'zhuan', 'pingfang', 'xiaomaibu', 'zhuan', 'liangceng', 'canghu'];
  for (const s of [-1, 1]) {
    const x = s > 0 ? xR + 8.2 : xL - 5.6; let k = s > 0 ? 3 : 0;
    sb.flat(Math.min(s > 0 ? xR + 5.0 : xL - 1.6, x), Math.max(s > 0 ? xR + 5.0 : xL - 1.6, x), wz(1640), wz(908), -0.012, Z.ground, COL.yard);
    for (let z = 912; z < 1628; k++) {
      const q = h01(k, s, 52), kind = KINDS[(k * 3 + (s > 0 ? 1 : 0)) % 8];
      if (q < 0.68) { const len = kind === 'liangceng' || kind === 'canghu' ? 13 : 11.5; C.house(kind, x + s * (h01(k, s, 53) * 1.2), z + len / 2, s, len, k * 3 + s); z += len + 0.6; if (q < 0.25) { C.wall(x, z + 3, s, 6); z += 6; } }
      else { C.wall(x, z + 5, s, 10, k % 4 === 1 ? 'biaoyu' : 'yuanqiang'); C.gate(x, z + 11.7, s); C.house(k % 2 ? 'pingfang' : 'zhuan', x + s * 9, z + 9, s, 12, k * 5 + s); C.wall(x, z + 16, s, 5.2); z += 18.8; }
    }
    C.poplars(x + s * 20, 910, 1640, 11, 41 + s);
    for (let z = 920, i = 0; z < 1630; z += 17, i++) {
      if (s > 0 && [1010, 1120, 1580].some((q) => Math.abs(z - q) < 9)) continue;   // 牌子旁边不放东西
      const q = h01(i, s, 55), xe = x - s * 1.7;
      if (q < 0.2) k3.tree(xe, z, i + 800, 0); else if (q < 0.32) k3.bike(xe, z); else if (q < 0.42) k3.bench(xe, z); else if (q < 0.5) k3.bin(xe, z); else if (q < 0.6) k3.dry(xe, z); else if (q < 0.7) k3.haystack(xe + s * 0.2, z);
      else if (q < 0.85) for (let j = 0; j < 5; j++) box(xe, 0.2 + (j % 2) * 0.36, z + Math.floor(j / 2) * 0.6, 0.5, 0.34, 0.5, Z.paint, j % 2 ? COL.orange : COL.veg0, 'bottom');
    }
  }
  // ---- 鹅群前后：玉米地和树接到鹅那里，中间空出鹅走的路 ----
  for (const s of [-1, 1]) { const x = s > 0 ? xR + 7.5 : xL - 4.2; C.corn(x, 1642, GEESE - 10, s, 90 + s, 12, 2.4); C.corn(x, GEESE + 22, 1758, s, 93 + s, 12, 2.4); C.poplars(x + s * 14, 1642, 1758, 9, 44 + s, (z) => near(z, 10)); }
  // ---- 塘边路：左边柳树和塘埂，右边玉米地、养鱼人的房子、大棚接成一排 ----
  for (let z = 1764, k = 0; z < 2392; k++) {
    const x = xR + 8.4, q = h01(k, 1, 56), e = Math.min(z + 34, 2396);
    if (q < 0.42 || e - z < 30) C.corn(x, z, e, 1, 120 + k, 16); else if (q < 0.62) C.shed(x, z, e, 1);
    else { C.house(['zhuan', 'pingfang', 'canghu', 'liangceng'][k % 4], x, z + 7, 1, 12, 130 + k); C.wall(x, z + 23.5, 1, e - z - 14); C.house('zhuan', x + 7, z + 24, 1, 11, 150 + k); }
    z = e + 1.5;
  }
  C.poplars(xR + 6.2, 1768, 2392, 13, 46); C.poplars(xR + 27, 1764, 2398, 8, 47);
  for (let z = 1772, k = 0; z < 2376; z += 23, k++) {   // 垂柳
    const h = 4.4 + h01(k, 2, 57), x = xL - 2.9; box(x, h * 0.35, z, 0.36, h * 0.7, 0.36, Z.wall, COL.trunk, 'bottom'); box(x, h * 0.98, z, 2.0, 0.9, 2.0, Z.wall, COL.tree1, 'bottom'); box(x, h * 0.82, z, 3.0, 0.8, 3.0, Z.wall, COL.tree1, 'bottom');
    for (let j = 0; j < 12; j++) { const t = j / 12 * Math.PI * 2, r = 1.4 + (j % 2) * 0.25, L = 1.6 + h01(k, j, 73) * 1.5, X = x + Math.cos(t) * r, q = z + Math.sin(t) * r; box(X, h * 0.8 - L / 2 + 0.2, q, 0.42, L, 0.42, Z.wall, j % 3 ? COL.tree1 : COL.tree0); }
  }
  // ---- 水面：泥边、近岸浅水、远处深水、一道一道的波纹、荷叶荷花、鸭子、渔网桩、对岸一排树和倒影 ----
  const P0 = 1762, P1 = 2378, W0 = xL - 2.2, fl = (x0, x1, a, b, y, col, zn = Z.mark) => sb.flat(x0, x1, wz(b), wz(a), y, zn, col);
  fl(W0 - 1.1, W0, P0, P1, -0.011, COL.soil, Z.ground); fl(W0 - 5, W0 - 1.1, P0, P1, -0.012, COL.pondL, Z.ground); fl(-120, W0 - 60, P0, P1, -0.012, COL.pondD, Z.ground);
  for (let z = P0 + 3, k = 0; z < P1; z += 2.6, k++) for (let j = 0; j < 5; j++) {
    const x = W0 - 3 - h01(k, j, 58) * (8 + j * 22), L = 1.2 + h01(k, j, 59) * (1.6 + j * 1.5), d = 0.07 + j * 0.05;
    sb.quad([x - L, 0.004, wz(z + d)], [x, 0.004, wz(z - 0.04)], [x + L, 0.004, wz(z + d)], [x, 0.004, wz(z + d * 2.4)], Z.mark, j % 3 === 2 ? COL.pondD : COL.pondW);
  }
  for (let z = P0 + 6, k = 0; z < P1 - 4; z += 15, k++) {
    const cx = W0 - 6 - h01(k, 1, 60) * 16;
    for (let i = 0; i < 7; i++) { const x = cx + (h01(k, i, 61) - 0.5) * 6, y = z + (h01(k, i, 62) - 0.5) * 7; sb.cylY(x, 0.01, wz(y), 0.45 + h01(k, i, 63) * 0.3, 0.05, Z.mark, i % 2 ? COL.tree0 : COL.tree1, 8); if (i % 4 === 0) { box(x, 0.5, y, 0.06, 0.9, 0.06, Z.mark, COL.tree0); box(x, 0.98, y, 0.3, 0.26, 0.3, Z.paint, COL.lotus); } }
    if (k % 2) for (let i = 0; i < 4; i++) { const x = cx - 7 + i * 1.1, y = z + 6 + (i % 2); box(x, 0.14, y, 0.3, 0.24, 0.5, Z.trim, i === 0 ? COL.pondD : COL.goose); box(x, 0.38, y + 0.2, 0.13, 0.3, 0.13, Z.trim, COL.goose); box(x, 0.46, y + 0.36, 0.1, 0.06, 0.16, Z.paint, COL.orange); }
  }
  for (let z = P0 + 40; z < P1; z += 110) { for (let i = 0; i < 6; i++) box(W0 - 22 - i * 3.4, 0.7, z, 0.1, 1.6, 0.1, Z.metal, COL.trunk, 'bottom'); box(W0 - 30.5, 0.75, z, 17, 0.5, 0.04, Z.mark, COL.metal); }
  C.poplars(-112, P0, P1, 8, 48); for (let z = P0; z < P1; z += 34) box(-114, 1.6, z + 17, 4, 3.2, 33, Z.wall, Math.floor(z / 34) % 2 ? COL.tree0 : COL.corn, 'bottom'); fl(-110, -96, P0, P1, 0.002, COL.tree0);
  // ---- 田埂路 ----
  for (const s of [-1, 1]) {
    const x = s > 0 ? xR + 25 : xL - 23;
    for (let z = 2406, k = 0; z < OUT - 20; z += 62, k++) { if (h01(k, s, 64) < 0.7) C.corn(x, z, Math.min(z + 60, OUT - 8), s, 160 + k, 14); else C.shed(x, z, Math.min(z + 56, OUT - 8), s); }
    C.poplars(s > 0 ? xR + 4.9 : xL - 2.9, 2412, OUT - 10, 17, 49 + s); C.poplars(x + s * 17, 2406, OUT - 6, 10, 52 + s);
  }
  // ---- 国道：两边的铺面接成排，后面杨树；三处路口 ----
  for (const s of [-1, 1]) {
    const x = s * (RH + 8.5); sb.flat(Math.min(s * (RH + 1), x), Math.max(s * (RH + 1), x), wz(F), wz(OUT + 14), -0.012, Z.ground, COL.yard);
    for (let z = OUT + 16, k = 0; z < F - 6; k++) { const kind = ['xiuche', 'fandian', 'xiaomaibu', 'liangceng', 'zhuan'][(k + (s > 0 ? 0 : 2)) % 5], len = kind === 'fandian' ? 16 : 13; C.house(kind, x, z + len / 2, s, len, k * 7 + s + 300); z += len + 0.8; if (k % 4 === 3) { C.wall(x, z + 4, s, 8, 'biaoyu'); z += 8.6; } }
    C.poplars(x + s * 13, OUT + 4, F, 9, 56 + s); C.poplars(s * (RH + 3.4), OUT + 22, F, 22, 58 + s, (z) => (s > 0 ? [57, 285, 345] : [240, 254]).some((q) => Math.abs(z - OUT - q) < 17));
  }
  for (const a of [OUT + 90, OUT + 210, OUT + 330]) {   // 停止线、人行横道、黄网格线、箭头、菱形
    for (let x = -RH + 0.4; x < RH - 0.4; x += 1.1) mark(x, x + 0.55, a, a + 3.2); mark(-1.5, RH - 0.3, a - 2.2, a - 1.7); mark(-RH + 0.3, -2, a + 5, a + 5.5);
    for (let i = 0; i < 12; i++) { const x = -RH + 1 + i * ((2 * RH - 2.5) / 12); for (const [p, q] of [[0, 1.36], [1.36, 0]]) sb.quad([x + p, 0.016, wz(a + 7)], [x + p + 0.14, 0.016, wz(a + 7)], [x + q + 0.14, 0.016, wz(a + 12)], [x + q, 0.016, wz(a + 12)], Z.mark, COL.markYellow); }
    for (const l of [0, 1]) { k3.arrow(l * 3.4, a - 12); sb.quad([l * 3.4 - 0.5, 0.014, wz(a - 30)], [l * 3.4, 0.014, wz(a - 32)], [l * 3.4 + 0.5, 0.014, wz(a - 30)], [l * 3.4, 0.014, wz(a - 28)], Z.mark, COL.markWhite); }
  }
  for (let z = OUT + 6; z < F; z += 4) for (const x of [1.5 * 3.4 + 0.45, -RH + 0.45]) mark(x - 0.05, x + 0.05, z, z + 2);
  // ---- 窄路的标线：两侧短线、中线两边的黄线、每 45 米一处横的减速标线 ----
  for (let z = END + 18, k = 0; z < OUT - 6; z += 9, k++) {
    if (near(z, 12)) continue;
    for (const x of [xL + 0.2, xR - 0.2]) mark(x - 0.045, x + 0.045, z, z + 1.2, k % 2 ? COL.markWhite : COL.markYellow);
    mark(-1.92, -1.84, z, z + 1.6, COL.markYellow); mark(-1.56, -1.48, z + 2, z + 3.6, COL.markYellow);
    if (k % 5 === 2) for (const x of [0, -3.4]) for (let i = 0; i < 3; i++) mark(x - 0.8, x + 0.8, z + 4 + i * 0.9, z + 4.3 + i * 0.9);
  }
  return C;
}

// 远山：三层，近的深、远的浅；山脊上一排树影、山腰梯田线、一座塔和几处房子
export function hills3() {
  const b = new Builder();
  for (let L = 0; L < 3; L++) for (let k = 0; k < 17; k++) {
    const x = (k - 8) * 58 + L * 21, h = [33, 23, 12][L] + h01(k, 9, L) * [17, 12, 6][L], w = 44 + h01(k, 10, L) * 26, z = L * 1.2 - 2.4, n = 6, pts = [];
    for (let i = 0; i <= n; i++) { const u = i / n; pts.push([x - w + 2 * w * u, -2 + (h + 2) * Math.sin(Math.PI * u) ** 0.85 * (0.86 + h01(k, i + 20, L) * 0.2)]); }
    for (let i = 0; i < n; i++) b.quad([pts[i][0], -2, z], [pts[i + 1][0], -2, z], [pts[i + 1][0], pts[i + 1][1], z], [pts[i][0], pts[i][1], z], Z.ground, i >= n / 2 ? COL['hill' + L] : COL['hill' + L + 'b']);
    if (L === 2) for (let i = 1; i < n; i++) for (let j = 0; j < 3; j++) { const px = pts[i][0] + (j - 1) * 4, py = pts[i][1] - 0.8; b.tri([px - 1.7, py - 1, z + 0.02], [px + 1.7, py - 1, z + 0.02], [px, py + 2.6 + (j % 2), z + 0.02], Z.ground, COL.tree0); }
    if (L === 1 && k % 2) for (let j = 1; j < 5; j++) b.quad([x - w * 0.5 + j * 3, h * 0.14 * j, z + 0.1], [x + w * 0.3 - j * 2, h * 0.14 * j + 0.5, z + 0.1], [x + w * 0.3 - j * 2, h * 0.14 * j + 1.1, z + 0.1], [x - w * 0.5 + j * 3, h * 0.14 * j + 0.6, z + 0.1], Z.ground, COL.hill2);
    if (L === 1 && k === 11) for (let j = 0; j < 5; j++) { b.box(x, h * 0.9 + j * 3, z + 0.3, 4 - j * 0.5, 2.2, 0.4, Z.wall, COL.wall2); b.box(x, h * 0.9 + 1.4 + j * 3, z + 0.35, 6 - j * 0.6, 0.7, 0.5, Z.wall, COL.roofB); }
    if (L === 2 && k % 4 === 2) for (let j = 0; j < 4; j++) { b.box(x - 8 + j * 6, 2.6 + (j % 2), z + 0.4, 4.4, 2.4, 0.3, Z.wall, COL['wall' + j]); b.box(x - 8 + j * 6, 4.2 + (j % 2), z + 0.45, 5, 1, 0.4, Z.wall, j % 2 ? COL.roof : COL.roofB); }
  }
  return b.build();
}

// 静态网格按 100 米切块：太远和身后的块不画（这一段比第一段密，整条路每帧全画不划算）
export function chunks(geo, THREE, mat, group, out, size = 100) {
  const A = Object.entries(geo.attributes), pos = geo.attributes.position, bins = new Map();
  for (let i = 0; i < pos.count; i += 3) { const a = -Math.max(pos.getZ(i), pos.getZ(i + 1), pos.getZ(i + 2)), c = -Math.min(pos.getZ(i), pos.getZ(i + 1), pos.getZ(i + 2)), k = c - a > size ? 'long' : Math.floor((a + c) / 2 / size); if (!bins.has(k)) bins.set(k, []); bins.get(k).push(i, i + 1, i + 2); }
  for (const [k, ix] of bins) {
    const g = new THREE.BufferGeometry();
    for (const [n, at] of A) { const s = at.itemSize, arr = new Float32Array(ix.length * s); ix.forEach((v, j) => { for (let c = 0; c < s; c++) arr[j * s + c] = at.array[v * s + c]; }); g.setAttribute(n, new THREE.BufferAttribute(arr, s)); }
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; group.add(m); if (k !== 'long') out.push({ m, a: k * size - 60, b: (k + 1) * size + 60 });
  }
}
