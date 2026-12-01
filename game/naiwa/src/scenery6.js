// 第 6 段「回头」的景物：一条两道的单行山路。A 组 = 去程样式（左边山壁、右边悬崖护栏），B 组 = 回程样式（整个左右镜像，牌子背面朝玩家）。
// 路是弯的（bend.js 在顶点着色器按 z 挪），所以所有几何沿路方向不超过 8 米一段。只影响画面，规则不读。
// 一次画一小段 [a, b)：world6.js 把整条路切成几块，只显示镜头附近的。
import * as THREE from 'three';
import { Builder } from './geom.js';
import { Z, COL } from './viewconfig.js';
import { K, text } from './textures.js';
import { kit3 } from './scenery3.js';

const h01 = (a, b, c) => Drive.hash01(a, b, c);
const wz = (z) => -z;
export const S = 8, A0 = -120;   // 地形每格 8 米，从 -120 起
export const SPOT = 800;         // 羊群过路的地方（去程 800；回程画在终点，同一个样子）

// 镜像画法：整个世界绕路中线左右翻。贴图的字不翻（顶点顺序换了，uv 不变）
export class MirBuilder extends Builder {
  constructor(cx) { super(); this.cx = cx; }
  quad(a, b, c, d, zone, col, uvs) { const m = (p) => [2 * this.cx - p[0], p[1], p[2]]; super.quad(m(b), m(a), m(d), m(c), zone, col, uvs); }
  tri(a, b, c, zone, col) { const m = (p) => [2 * this.cx - p[0], p[1], p[2]]; super.tri(m(a), m(c), m(b), zone, col); }
}

// o: { sb, tb, atlas, sign, a, b, back, bridge:[a,b], bays, TURN, END, track, worse }
export function chunk6(world, o) {
  const { sb, tb, atlas, sign, a, b, back, bridge, bays, track } = o;
  const k3 = kit3(sb, tb, atlas, sign), { box, quadX, quadZ, kmPost, cone, bench, house, pole, bin, limitSign, lamp } = k3;
  const X = (l) => world.X(l);
  const X0 = X(0.5), X1 = X(2.5), CL = X0 - 0.5, CR = X1 + 0.5, XW = CL - 1.6, RAIL = CR + 0.35, XC = (X0 + X1) / 2, VY = -16;
  const rs = (k, n) => h01(k, 61, n);
  const inBr = (z) => z >= bridge[0] && z < bridge[1];
  const nearBr = (z, m) => z > bridge[0] - m && z < bridge[1] + m;
  const hasZ = (z0, z1) => z1 > a && z0 < b;
  const inCurve = (z) => (track.curves || []).find((c) => z > c[0] + 8 && z < c[1] - 8);
  const rockH = (k) => 8 + h01(k, 3, 1) * 14;
  const ramp = (z, z0, z1, w) => Math.max(0, Math.min(1, Math.min((z - z0) / w, (z1 - z) / w)));
  const bayW = (z) => { for (const [p, q] of bays) if (z > p && z < q) return 3.4 * ramp(z, p, q, 10); return 0; };
  const SP = back ? o.END : SPOT;                                    // 羊过路的地方
  const gullyW = (z) => 7 * ramp(z, SP - 6, SP + 26, 8);             // 山壁在这里让出一个口
  const noRail = (z) => !back && z > SP - 12 && z < SP + 30;         // 去程这里右边是草滩，没有护栏
  const atY = (y, fn) => { sb.setMatrix(new THREE.Matrix4().makeTranslation(0, y, 0)); fn(); sb.setMatrix(null); };
  const dfam = (z, off, step) => { const r = ((z - off) % step + step) % step; return Math.min(r, step - r); };
  const each = (step, off, fn) => { for (let z = Math.ceil((a - off) / step) * step + off, i = Math.round((z - off) / step); z < b; z += step, i++) fn(z, i); };
  // ---- 多面体：锥、球 ----
  const cone2 = (x, y, z, r, h, zone, col, n = 7) => { for (let i = 0; i < n; i++) { const t0 = i / n * 6.2832, t1 = (i + 1) / n * 6.2832; sb.tri([x + Math.cos(t0) * r, y, wz(z) + Math.sin(t0) * r], [x, y + h, wz(z)], [x + Math.cos(t1) * r, y, wz(z) + Math.sin(t1) * r], zone, col); } };
  const ball = (x, y, z, r, col, k) => {   // 多面球：上下两环 + 顶盖，每环 7 个角、半径略有高低
    const n = 7, ring = (yy, rr, ph) => Array.from({ length: n }, (_, i) => { const t = i / n * 6.2832 + ph, q = rr * (0.85 + h01(k, i + ph * 10 | 0, 71) * 0.3); return [x + Math.cos(t) * q, y + yy, wz(z) + Math.sin(t) * q]; });
    const e0 = ring(-r * 0.3, r * 0.8, 0), e1 = ring(r * 0.35, r * 0.95, 0.4), e2 = ring(r * 0.85, r * 0.45, 0.2);
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; sb.quad(e0[i], e0[j], e1[j], e1[i], Z.wall, col); sb.quad(e1[i], e1[j], e2[j], e2[i], Z.wall, col === COL.tree0 ? COL.tree1 : COL.tree0); sb.tri(e2[i], e2[j], [x, y + r * 1.1, wz(z)], Z.wall, col); }
  };
  const pine = (x, y, z, k) => { const h = 6 + rs(k, 62) * 5, w = 1.4 + rs(k, 63) * 0.9; box(x, y + h * 0.15, z, 0.34, h * 0.3, 0.34, Z.metal, COL.trunk, 'bottom'); for (let i = 0; i < 3; i++) cone2(x, y + h * (0.22 + i * 0.22), z, w * (1 - i * 0.26), h * 0.36, Z.wall, i === 1 ? COL.tree1 : COL.tree0, 7); };
  const broad = (x, y, z, k) => { const h = 3 + rs(k, 64) * 2.5; box(x, y + h * 0.3, z, 0.3, h * 0.6, 0.3, Z.metal, COL.trunk, 'bottom'); ball(x, y + h * 0.5, z, 1.5 + rs(k, 65) * 1.1, rs(k, 66) < 0.5 ? COL.tree0 : COL.tree1, k); };
  const poplar = (x, y, z, k) => { const h = 7 + rs(k, 69) * 4; box(x, y + 0.6, z, 0.26, 1.2, 0.26, Z.metal, COL.trunk, 'bottom'); cone2(x, y + 1.0, z, 0.95, h * 0.62, Z.wall, COL.tree1, 6); cone2(x, y + 1.0 + h * 0.3, z, 0.8, h * 0.7, Z.wall, COL.tree0, 6); };   // 杨树：窄高
  const umbrella = (x, y, z, k) => { const h = 2.6 + rs(k, 74) * 1.2; box(x, y + h * 0.5, z, 0.3, h, 0.3, Z.metal, COL.trunk, 'bottom'); cone2(x, y + h - 0.2, z, 2.9 + rs(k, 75), 1.1, Z.wall, COL.tree1, 8); cone2(x, y + h + 0.5, z, 1.7, 1.0, Z.wall, COL.tree0, 8); };   // 伞形树：宽扁
  const tree = (x, y, z, k) => { const r = rs(k, 67); if (r < 0.3) pine(x, y, z, k); else if (r < 0.62) broad(x, y, z, k); else if (r < 0.82) poplar(x, y, z, k); else umbrella(x, y, z, k); };
  const shrub = (x, y, z, r, k) => ball(x, y + r * 0.3, z, r, rs(k, 73) < 0.5 ? COL.tree0 : COL.veg0, k);
  const bush = (x, z, k, y = 0) => shrub(x, y, z, 0.5 + rs(k, 72) * 0.55, k);
  const tuft = (x, y, z, k) => { cone2(x, y, z, 0.26, 0.6 + rs(k, 76) * 0.3, Z.wall, COL.veg1, 5); cone2(x + 0.25, y, z + 0.1, 0.2, 0.45, Z.wall, COL.tree1, 5); };
  // 岩石：多面体（三圈顶点、随机错开；顶面浅、侧面灰褐交替），底在 y；flat 时是平顶（给人坐）
  const rockP = (x, y, z, rx, ry, rz, k, flat, n = 7) => {
    const rg = flat ? [[0, 1], [0.55, 1.08], [1, 0.86]] : [[0, 1], [0.4, 1.1], [0.78, 0.8]], ctr = [x, y + ry * 0.4, wz(z)], cols = [COL.concrete, COL.rut, COL.concrete, COL.dirt, COL.trunk];
    const rings = rg.map(([hy, rr], j) => Array.from({ length: n }, (_, i) => { const t = (i + (rs(k, 200 + j * 9 + i) - 0.5) * 0.45) / n * 6.2832 + k * 0.7, q = rr * (0.82 + rs(k, 210 + j * 9 + i) * 0.36); return [x + Math.cos(t) * rx * q, y + ry * hy * (flat ? 1 : 0.88 + rs(k, 230 + j * 9 + i) * 0.24), wz(z) + Math.sin(t) * rz * q]; }));
    const top = flat ? [x, y + ry, wz(z)] : [x + (rs(k, 250) - 0.5) * rx * 0.4, y + ry * (1.02 + rs(k, 251) * 0.14), wz(z) + (rs(k, 252) - 0.5) * rz * 0.4];
    let c = 0; const T = (p, q, r) => { const u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], v = [r[0] - p[0], r[1] - p[1], r[2] - p[2]], nn = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], d = nn[0] * (p[0] - ctr[0]) + nn[1] * (p[1] - ctr[1]) + nn[2] * (p[2] - ctr[2]), s = d >= 0 ? 1 : -1, len = Math.hypot(nn[0], nn[1], nn[2]) || 1, col = s * nn[1] / len > 0.55 ? COL.curb : cols[Math.floor(rs(k, 260 + c++) * 5)]; if (s > 0) sb.tri(p, q, r, Z.concrete, col); else sb.tri(p, r, q, Z.concrete, col); };
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; for (let g = 0; g < 2; g++) { const A = rings[g], B = rings[g + 1]; T(A[i], A[j], B[j]); T(A[i], B[j], B[i]); } T(rings[2][i], rings[2][j], top); }
  };
  const boulder = (x, y, z, k, s0 = 1) => { const s = (0.5 + rs(k, 68) * 0.9) * s0; rockP(x, y, z, s * 0.85, s * 0.7, s * 0.75, k); };
  // 山壁剖面：按 z 连续变化的函数（每 8 米一格接得上）。4 层水平岩层，层与层之间一道草台阶；顶上接长草的斜坡
  const FB = [0, 0.3, 0.55, 0.78, 1];
  const prof = (z) => {
    const H = (9.5 + 2.6 * Math.sin(z * 0.019) + 1.6 * Math.sin(z * 0.061 + 1.3)) * (1 - 0.65 * Math.min(1, gullyW(z) / 4)); let x = XW - bayW(z) - gullyW(z); const Lr = [];
    const f = (n) => (n === 0 ? 0 : n === 4 ? 1 : FB[n] + 0.035 * Math.sin(z * (0.083 + 0.017 * n) + n * 1.9));
    for (let n = 0; n < 4; n++) { const xt = x - 0.3 - 0.12 * Math.sin(z * 0.3 + n), xl = xt - (0.9 + 0.45 * Math.sin(z * 0.23 + n * 2.3)); Lr.push({ xb: x, yb: H * f(n), xt, yt: H * f(n + 1), xl }); x = xl; }
    return Lr;
  };
  // ---- 牌子：front = 正面朝玩家（有字）；背面朝玩家的只画灰背板、立柱、横撑 ----
  const post = (x, y, z, w, h, front, name, draw, bg) => {
    for (const s of [-1, 1]) box(x + s * w * 0.36, y / 2, z + 0.12, 0.13, y, 0.13, Z.metal, COL.metal, 'bottom');
    if (front) {
      const cell = atlas.add(name, 320, Math.round(320 * h / w), draw, draw.keys);   // keys：只吸附到这块牌自己的颜色，字边上的过渡色不变成灰
      box(x, y, z + 0.06, w + 0.12, h + 0.12, 0.1, Z.black, COL.black); sign(tb, cell, x, y, wz(z), w, h);
    } else {
      box(x, y, z + 0.06, w + 0.1, h + 0.1, 0.1, Z.concrete, bg || COL.lane);   // 灰背板
      for (const dy of [-h * 0.3, h * 0.3]) box(x, y + dy, z + 0.16, w * 0.9, 0.1, 0.08, Z.metal, COL.metal);   // 横撑
      box(x, y, z + 0.16, 0.1, h * 0.9, 0.08, Z.metal, COL.metal);
    }
  };
  const bg = (c, w, h, col) => { c.fillStyle = col; c.fillRect(0, 0, w, h); };
  const drawOneWay = (c, w, h) => {
    bg(c, w, h, K.blue); c.strokeStyle = K.white; c.lineWidth = 8; c.strokeRect(8, 8, w - 16, h - 16);
    c.fillStyle = K.white; const cx = w / 2, t = h * 0.1; c.beginPath(); c.moveTo(cx, t); c.lineTo(cx + w * 0.24, h * 0.40); c.lineTo(cx + w * 0.09, h * 0.40); c.lineTo(cx + w * 0.09, h * 0.60); c.lineTo(cx - w * 0.09, h * 0.60); c.lineTo(cx - w * 0.09, h * 0.40); c.lineTo(cx - w * 0.24, h * 0.40); c.closePath(); c.fill();
    text(c, '单行路', cx, h * 0.8, Math.round(h * 0.27), K.white, w - 30);
  };
  const drawNoTurn = (c, w, h) => {
    bg(c, w, h, K.white); const cx = w / 2, cy = h * 0.42, r = h * 0.36;
    c.strokeStyle = K.red; c.lineWidth = 20; c.beginPath(); c.arc(cx, cy, r, 0, 7); c.stroke();
    c.strokeStyle = K.black; c.lineWidth = 16; c.beginPath(); c.moveTo(cx - r * 0.32, cy + r * 0.55); c.lineTo(cx - r * 0.32, cy - r * 0.1); c.arc(cx, cy - r * 0.1, r * 0.32, Math.PI, 0); c.lineTo(cx + r * 0.32, cy + r * 0.25); c.stroke();
    c.fillStyle = K.black; c.beginPath(); c.moveTo(cx + r * 0.32 - r * 0.28, cy + r * 0.25); c.lineTo(cx + r * 0.32 + r * 0.28, cy + r * 0.25); c.lineTo(cx + r * 0.32, cy + r * 0.62); c.fill();
    c.strokeStyle = K.red; c.lineWidth = 18; c.beginPath(); c.moveTo(cx - r * 0.72, cy - r * 0.72); c.lineTo(cx + r * 0.72, cy + r * 0.72); c.stroke();
    text(c, '禁止掉头', cx, h * 0.9, Math.round(h * 0.15), K.black, w - 30);
  };
  const txt = (lines, bgc, fg) => (c, w, h) => { bg(c, w, h, bgc); c.strokeStyle = fg; c.lineWidth = 6; c.strokeRect(6, 6, w - 12, h - 12); lines.forEach((s, i) => text(c, s, w / 2, h * (0.08 + 0.84 * (i + 0.5) / lines.length), Math.round(h * 0.84 / lines.length * 0.74), fg, w - 34)); };
  const board = (name, lines, x, y, z, w, h, bgc, fg, front = true) => post(x, y, z, w, h, front, name, Object.assign(txt(lines, bgc, fg), { keys: [bgc, fg] }));
  drawOneWay.keys = [K.blue, K.white]; drawNoTurn.keys = [K.white, K.red, K.black];
  const oneWay = (x, z, i) => { post(x, 3.6, z, 2.3, 2.3, !back, 'ow', drawOneWay); };
  const noTurn = (x, z) => { post(x, 3.6, z, 2.3, 2.3, !back, 'nt', drawNoTurn); };
  const noEntry = (x, z) => {   // 红圆白横杠 + 下面小牌（正面朝玩家：回程玩家是逆行的）
    box(x, 1.8, z + 0.1, 0.13, 3.6, 0.13, Z.metal, COL.metal, 'bottom'); sb.discZ(x, 3.7, wz(z) + 0.06, 0.95, Z.signFace, COL.signWhite); sb.discZ(x, 3.7, wz(z) + 0.09, 0.8, Z.signal, COL.signRed); box(x, 3.7, z - 0.12, 1.25, 0.28, 0.04, Z.signFace, COL.signWhite);
    post(x, 2.2, z, 2.6, 0.95, true, 'nye', Object.assign((c, w, h) => { bg(c, w, h, K.white); c.strokeStyle = K.black; c.lineWidth = 7; c.strokeRect(7, 7, w - 14, h - 14); text(c, '您已逆行', w / 2, h / 2 + 2, Math.round(h * 0.5), K.black, w - 60); }, { keys: [K.white, K.black] }));
  };
  const flatTex = (name, w, h, draw, x, z) => { const cell = atlas.add(name, 256, Math.round(256 * h / w), draw), y = 0.02; tb.quad([x - w / 2, y, wz(z) + h / 2], [x + w / 2, y, wz(z) + h / 2], [x + w / 2, y, wz(z) - h / 2], [x - w / 2, y, wz(z) - h / 2], Z.mark, COL.markWhite, [cell.u0, cell.v0, cell.u1, cell.v0, cell.u1, cell.v1, cell.u0, cell.v1]); };
  const arrow = (x, z, dir) => {
    const y = 0.02, zs = dir > 0 ? z : z + 1.7, zh = dir > 0 ? z + 3.2 : z + 1.7;
    sb.flat(x - 0.14, x + 0.14, wz(zs + 3.2 - (dir > 0 ? 0 : 0.0)), wz(zs), y, Z.mark, COL.markWhite);
    if (dir > 0) sb.tri([x - 0.6, y, wz(zh)], [x + 0.6, y, wz(zh)], [x, y, wz(zh + 1.6)], Z.mark, COL.markWhite);
    else sb.tri([x + 0.6, y, wz(zh)], [x - 0.6, y, wz(zh)], [x, y, wz(zh - 1.7)], Z.mark, COL.markWhite);
  };
  // ---- 小物件 ----
  const chevron = (x, z, dir) => { box(x, 0.9, z + 0.06, 0.12, 1.8, 0.12, Z.metal, COL.metal, 'bottom'); box(x, 1.75, z + 0.04, 0.9, 1.0, 0.06, Z.black, COL.black); for (const s of [-1, 1]) sb.quad([x - dir * 0.28, 1.75 + s * 0.4, wz(z) + 0.01], [x + dir * 0.1, 1.75 + s * 0.4, wz(z) + 0.01], [x + dir * 0.38, 1.75, wz(z) + 0.01], [x, 1.75, wz(z) + 0.01], Z.signFace, COL.markYellow); };
  const mirror = (x, z) => { box(x, 1.4, z, 0.12, 2.8, 0.12, Z.metal, COL.signOrange, 'bottom'); sb.discZ(x, 3.0, wz(z) + 0.12, 0.62, Z.signal, COL.signOrange); sb.discZ(x, 3.0, wz(z) + 0.14, 0.48, Z.glass, COL.terminalGlass); };
  const net = (x, z) => { for (const d of [-2.4, 2.4]) box(x, 1.6, z + d, 0.14, 3.2, 0.14, Z.metal, COL.metal, 'bottom'); for (const y of [0.6, 1.5, 2.4, 3.1]) box(x, y, z, 0.05, 0.05, 4.8, Z.metal, COL.metal); for (const d of [-1.2, 0, 1.2]) box(x, 1.7, z + d, 0.05, 3.0, 0.05, Z.metal, COL.metal); };
  const retaining = (x, z) => {   // 挡土墙：石块格缝（短线错缝）、泄水孔
    box(x + 0.1, 1.1, z, 0.5, 2.2, 7.6, Z.concrete, COL.concrete, 'bottom'); box(x + 0.1, 2.26, z, 0.7, 0.14, 7.6, Z.concrete, COL.curb, 'bottom');
    const fx = x + 0.355, ln = (zz0, zz1, y0, y1) => sb.quad([fx, y0, wz(zz0)], [fx, y0, wz(zz1)], [fx, y1, wz(zz1)], [fx, y1, wz(zz0)], Z.ink, COL.black);
    for (let r = 0; r < 4; r++) for (let i = 0; i < 4; i++) { const z0 = z - 3.8 + i * 1.9 + 0.08; ln(z0, z0 + 1.74, 0.5 + r * 0.5, 0.535 + r * 0.5); if (i || r % 2) { const zj = z - 3.8 + i * 1.9 + (r % 2) * 0.95; if (zj > z - 3.7 && zj < z + 3.7) ln(zj, zj + 0.035, r * 0.5, 0.5 + r * 0.5); } }
    for (const d of [-2.4, 0, 2.4]) quadX(fx + 0.01, 0.28, z + d, 0.2, 0.2, Z.black, COL.black);
  };
  const drain = (x, z) => { box(x + 0.2, 0.9, z, 0.36, 0.36, 0.36, Z.concrete, COL.curb, 'bottom'); quadX(x + 0.39, 0.9, z, 0.22, 0.22, Z.black, COL.black); sb.quad([x + 0.395, 0.7, wz(z) - 0.05], [x + 0.395, 0.7, wz(z) + 0.05], [x + 0.395, 0, wz(z) + 0.1], [x + 0.395, 0, wz(z) - 0.1], Z.ink, COL.soil); };
  const bollard = (x, z) => { box(x, 0.35, z, 0.5, 0.7, 0.5, Z.concrete, COL.concrete, 'bottom'); box(x, 0.5, z, 0.52, 0.16, 0.52, Z.paint, COL.signRed); };
  const sheepModel = (x, z, yaw) => { box(x, 0.72, z, 0.62, 0.56, 1.0, Z.trim, COL.goose); box(x, 0.98, z + 0.9 * yaw, 0.3, 0.32, 0.36, Z.black, COL.black); for (const e of [-0.3, 0.3]) for (const s of [-0.2, 0.2]) box(x + s, 0.24, z + e, 0.1, 0.48, 0.1, Z.black, COL.black, 'bottom'); };
  const fence = (x, z0, z1) => { for (let z = z0; z <= z1; z += 2.4) box(x, 0.6, z, 0.14, 1.2, 0.14, Z.metal, COL.trunk, 'bottom'); for (const y of [0.45, 0.95]) box(x, y, (z0 + z1) / 2, 0.08, 0.12, z1 - z0, Z.metal, COL.trunk); };

  const rightTerrain = (k, m, za, zb) => {
    const strip = (x0, x1, y, zone, col) => sb.flat(x0, x1, zb, za, y, zone, col);
    { const ys = (x) => -(x - CR - 1.5) * 16 / 10.5, BC = [COL.tree1, COL.veg0, COL.field1, COL.veg1, COL.tree0];   // 护栏外的陡坡：分 3 条深浅不同的草带 + 带界线 + 草丛短划
      for (let i = 0; i < 3; i++) { const xa = CR + 1.5 + i * 3.5, xb = i === 2 ? CR + 12 : xa + 3.5; sb.quad([xa, ys(xa), zb], [xa, ys(xa), za], [xb, ys(xb), za], [xb, ys(xb), zb], Z.ground, BC[Math.floor(rs(k + i * 5, 640 + i) * 5)]); if (i) sb.quad([xa - 0.05, ys(xa) + 0.03, zb], [xa - 0.05, ys(xa) + 0.03, za], [xa + 0.1, ys(xa + 0.1) + 0.03, za], [xa + 0.1, ys(xa + 0.1) + 0.03, zb], Z.ink, COL.black); }
      for (let i = 0; i < 6; i++) { const x = CR + 2.5 + rs(k, 650 + i) * 8.5, zz = m - 3.8 + rs(k, 660 + i) * 7.6, y = ys(x) + 0.04; for (const d of [-0.18, 0.18]) sb.quad([x + d, y, wz(zz)], [x + d * 1.8, y + 0.42, wz(zz)], [x + d * 1.8 + 0.05, y + 0.42, wz(zz)], [x + d + 0.05, y, wz(zz)], Z.ink, COL.black); } }
    strip(CR + 12, CR + 24, VY, Z.ground, COL.grass);
    const PL = [COL.veg0, COL.field1, COL.veg1, COL.field0, COL.tree1, COL.field0];
    for (let i = 0; i < 5; i++) {   // 梯田：一级一级往上；每级每格切成 4 块不同的田，田埂横着隔开，垄沟顺着路，田坎上有灌木
      const x0 = CR + 24 + i * 14, y = VY + i * 1.3;
      for (let s = 0; s < 2; s++) for (let q = 0; q < 2; q++) sb.flat(x0 + s * 7, x0 + s * 7 + 7, za + (zb - za) * (q + 1) / 2, za + (zb - za) * q / 2, y, Z.ground, PL[Math.floor(rs(k * 11 + i * 3 + s, 400 + q * 7 + (k >> 2)) * 6)]);
      sb.quad([x0, y - 1.3, za], [x0, y - 1.3, zb], [x0, y, zb], [x0, y, za], Z.wall, COL.soil);
      if (rs(k, 410 + i) < 0.7) sb.flat(x0, x0 + 14, zb, zb + 0.32, y + 0.04, Z.ground, COL.dirt);
      for (const dx of [3.5, 10.5]) if (rs(k * 3 + i, 415 + (dx > 5 ? 1 : 0)) < 0.6) sb.flat(x0 + dx, x0 + dx + 0.2, zb, za, y + 0.03, Z.ground, COL.trunk);
      if (rs(k, 420 + i) < 0.4) shrub(x0 + 0.7, y, m + (rs(k, 425 + i) - 0.5) * 5, 0.45 + rs(k, 430 + i) * 0.35, k * 5 + i);
    }
    strip(CR + 24 + 70, CR + 260, VY + 6.5, Z.ground, COL.tree0);
    { const xr = CR + 14 + Math.sin(k * 0.3) * 1.5; strip(xr, xr + 4, VY + 0.04, Z.ground, COL.pond); sb.flat(xr + 0.5 + (k % 3) * 0.4, xr + 2.6, wz(m + 1 + (k % 2)), wz(m + 0.8 + (k % 2)), VY + 0.07, Z.mark, COL.markWhite); }   // 河：带波纹线
  };
  // ================= 地形：每 8 米一格 =================
  for (let z0 = Math.max(A0, a); z0 < b; z0 += S) {
    const z1 = z0 + S, m = z0 + S / 2, k = Math.round((z0 - A0) / S), za = wz(z0), zb = wz(z1), br = inBr(m);
    const strip = (x0, x1, y, zone, col) => sb.flat(x0, x1, zb, za, y, zone, col);
    const wb0 = bayW(z0), wb1 = bayW(z1), wg0 = gullyW(z0), wg1 = gullyW(z1), wbm = (wb0 + wb1) / 2, wgm = (wg0 + wg1) / 2;
    if (br) {   // 危桥：只剩一条边，另一边是断茬，下面是河谷
      const worse = !!o.worse, d0 = X(1.5) - 0.2 + (worse ? 0.9 : 0), bw = 0.35 + rs(k, 5) * 1.1 + (worse ? 0.5 : 0);
      strip(d0, CR, 0, Z.road, COL.lane);
      sb.quad([d0, 0, za], [d0, 0, zb], [d0, -0.9, zb], [d0, -0.9, za], Z.concrete, COL.concrete);
      sb.quad([d0, -0.9, za], [d0, -0.9, zb], [CR, -0.9, zb], [CR, -0.9, za], Z.concrete, COL.concrete);
      box(d0 - bw / 2 + 0.05, -0.3, wz(m), bw, 0.5, S * 0.75, Z.concrete, COL.concrete);
      if (k % 2 === 0) for (const dx of [0.3, 0.7]) box(d0 - bw - 0.3 + dx * 0.2, -0.28 + dx * 0.05, wz(m) + (dx - 0.5), 0.05, 0.05, 0.9 + rs(k, 6) * 0.6, Z.ink, COL.black);   // 钢筋
      if (worse && k % 3 === 1) { sb.setMatrix(new THREE.Matrix4().makeTranslation(d0 - 1.6, -1.7, wz(m)).multiply(new THREE.Matrix4().makeRotationZ(0.55))); box(0, 0, 0, 2.6, 0.5, S * 0.7, Z.concrete, COL.concrete); box(0, 0.28, 0, 2.4, 0.06, S * 0.66, Z.road, COL.lane); sb.setMatrix(null); }   // 更破：又塌下来一截，悬着的桥板
      strip(-260, CR + 12.2, VY, Z.ground, COL.pond); strip(CR, CR + 1.5, 0, Z.ground, COL.grass); rightTerrain(k, m, za, zb);   // 水面一直铺到右坡脚、桥面右边补上路肩草：原来坡面下面是空的，从桥上斜着看过去露出一大块背景白
      sb.flat(-34, -6, zb, za, VY + 0.06, Z.ground, COL.onc1); sb.flat(-6, CR + 5, zb, za, VY + 0.1, Z.ground, COL.onc4); sb.flat(CR + 5, CR + 9.5, zb, za, VY + 0.08, Z.ground, COL.onc1);   // 水面分层：浅处、深槽、近岸
      for (let i = 0; i < 6; i++) { const x = -60 + rs(k, 100 + i) * (CR + 66), wl = 3 + rs(k, 110 + i) * 8, zz = m - 3.5 + rs(k, 120 + i) * 7; sb.flat(x, x + wl, wz(zz + 0.09), wz(zz), VY + 0.14, Z.mark, i % 2 ? COL.markWhite : COL.trim); }   // 深槽上的长水纹
      for (let i = 0; i < 12; i++) { const x = -90 + rs(k, 20 + i) * (CR + 96), wl = 1.5 + rs(k, 40 + i) * 6, zz = m - 3.5 + rs(k, 60 + i) * 7; sb.flat(x, x + wl, wz(zz + 0.13), wz(zz), VY + 0.03, Z.mark, i % 3 ? COL.markWhite : COL.glass); }   // 水波纹：长短不一，深浅两种
      sb.flat(CR + 10.8, CR + 12.4, zb, za, VY + 0.05, Z.mark, COL.markWhite); if (k % 2) sb.flat(CR + 9.2, CR + 10.2, wz(m + 3), wz(m - 3), VY + 0.04, Z.mark, COL.markWhite);   // 右岸岸线 + 浪花
      sb.quad([-70, VY, za], [-70, VY, zb], [-150, VY + 10, zb], [-150, VY + 10, za], Z.ground, k % 2 ? COL.tree1 : COL.grass); sb.quad([-150, VY + 10, za], [-150, VY + 10, zb], [-300, VY + 38, zb], [-300, VY + 38, za], Z.ground, COL.tree0); sb.flat(-71.8, -69.4, zb, za, VY + 0.05, Z.mark, COL.markWhite);   // 左岸坡和岸线
      for (let i = 0; i < 3; i++) boulder(rs(k, 70 + i) < 0.5 ? -72 + rs(k, 73 + i) * 14 : CR + 4 + rs(k, 76 + i) * 7, VY, m - 3 + i * 3, k * 3 + i + 500, 1.3 + rs(k, 79 + i));   // 岸边和水里的石头
      if (k % 3 === 0) box(XC + 0.1, VY / 2 - 0.5, wz(m), 2.4, -VY - 1, 1.6, Z.concrete, COL.concrete);   // 桥墩
      box(CR - 0.3, 0.55, wz(m), 0.14, 1.1, S, Z.metal, COL.metal, 'front,back'); if (k % 2) box(CR - 0.3, 0.45, wz(m), 0.18, 0.9, 0.18, Z.concrete, COL.concrete, 'bottom');
      continue;
    }
    // 路面、路肩、边线（白实线）
    strip(CL - wbm * 0 - wb0, CL, 0, Z.road, COL.road);
    strip(CL, X0, 0, Z.road, COL.roadEmerg); strip(X0, X1, 0, Z.road, COL.road); strip(X1, CR, 0, Z.road, COL.roadEmerg);
    for (const x of [X0 + 0.12, X1 - 0.12]) strip(x - 0.07, x + 0.07, 0.02, Z.mark, COL.markWhite);
    if (wbm > 0.1) sb.flat(CL - wbm - 0.07, CL - wbm + 0.07, zb, za, 0.02, Z.mark, COL.markWhite);
    // ---- 左边：山壁。整面一个主色（中褐），沿路连续的 4 层水平岩层，每层上沿一道草台阶；层线的高低按 z 的函数算（prof），8 米一格接得上 ----
    const P0 = prof(z0), P1 = prof(z1), dlc = CL - wb0 - 0.7, drc = dlc + 0.45, xw0 = P0[0].xb, xw1 = P1[0].xb;
    sb.quad([dlc, 0, za], [dlc, 0, zb], [Math.min(xw0, xw1) - 1, 0, zb], [Math.min(xw0, xw1) - 1, 0, za], Z.ground, COL.grass);   // 坡脚到排水沟：草 + 灌木 + 碎石
    sb.quad([dlc, 0, za], [dlc, 0, zb], [dlc, -0.28, zb], [dlc, -0.28, za], Z.concrete, COL.concrete); sb.quad([drc, 0, za], [drc, 0, zb], [drc, -0.28, zb], [drc, -0.28, za], Z.concrete, COL.curb);   // 排水沟
    sb.quad([drc, -0.28, za], [drc, -0.28, zb], [dlc, -0.28, zb], [dlc, -0.28, za], Z.concrete, COL.curb); sb.quad([drc - 0.13, -0.26, za], [drc - 0.13, -0.26, zb], [dlc + 0.13, -0.26, zb], [dlc + 0.13, -0.26, za], Z.ink, COL.black);
    sb.quad([CL - wb0, 0, za], [CL - wb0, 0, zb], [drc, 0, zb], [drc, 0, za], Z.ground, COL.grass);
    { const xm0 = Math.max(xw0, xw1), span = dlc - xm0 - 0.5, nb = 1 + (rs(k, 480) < 0.55 ? 1 : 0);
      if (span > 0.6) { for (let i = 0; i < nb; i++) shrub(xm0 + 0.3 + rs(k, 481 + i) * span, 0, m + (i ? 2.3 : -1.6) + (rs(k, 485) - 0.5), 0.35 + rs(k, 486 + i) * 0.4, k * 3 + i);
        for (let i = 0; i < 3; i++) rockP(xm0 + 0.2 + rs(k, 490 + i) * span, 0, m - 3 + i * 2.6 + rs(k, 494), 0.2 + rs(k, 495 + i) * 0.2, 0.14 + rs(k, 498 + i) * 0.12, 0.2 + rs(k, 501 + i) * 0.15, k * 5 + i, false, 5);
        if (rs(k, 504) < 0.7) tuft(xm0 + 0.2 + rs(k, 505) * span, 0, m + 0.5, k); } }
    for (let n = 0; n < 4; n++) {
      const a0 = P0[n], a1 = P1[n];
      sb.quad([a0.xb, a0.yb, za], [a1.xb, a1.yb, zb], [a1.xt, a1.yt, zb], [a0.xt, a0.yt, za], Z.wall, COL.rut);   // 岩面
      sb.quad([a0.xt, a0.yt, za], [a1.xt, a1.yt, zb], [a1.xl, a1.yt, zb], [a0.xl, a0.yt, za], Z.ground, n < 3 ? COL.grass : COL.tree1);   // 台阶（草）
      const ln = (v, th) => { const at = (a) => [a.xb + (a.xt - a.xb) * v + 0.03, a.yb + (a.yt - a.yb) * v]; const p0 = at(a0), p1 = at(a1); sb.quad([p0[0], p0[1], za], [p1[0], p1[1], zb], [p1[0], p1[1] + th, zb], [p0[0], p0[1] + th, za], Z.ink, COL.black); };
      ln(0.92, 0.12); ln(0.42 + 0.1 * Math.sin(m * 0.17 + n * 1.1), 0.055);   // 层线：台阶下的暗缝 + 层中一条
      if (rs(k, 440 + n) < 0.17) { const u = 0.15 + rs(k, 445 + n) * 0.5, v = 0.2 + rs(k, 450 + n) * 0.35, len = 0.5 + rs(k, 455 + n) * 0.7, sl = rs(k, 460 + n) < 0.5 ? -1 : 1;   // 少数短、细、斜的裂缝
        const yb = a0.yb + (a1.yb - a0.yb) * u, yt = a0.yt + (a1.yt - a0.yt) * u, xb = a0.xb + (a1.xb - a0.xb) * u, xt = a0.xt + (a1.xt - a0.xt) * u, px = xb + (xt - xb) * v + 0.03, py = yb + (yt - yb) * v, pz = za + (zb - za) * u;
        sb.quad([px, py, pz], [px, py + len * 0.9, pz + sl * len * 0.5], [px, py + len * 0.9 + 0.05, pz + sl * len * 0.5], [px, py + 0.05, pz], Z.ink, COL.black); }
      { const at = (u, v) => { const yb = a0.yb + (a1.yb - a0.yb) * u, yt = a0.yt + (a1.yt - a0.yt) * u, xb = a0.xb + (a1.xb - a0.xb) * u, xt = a0.xt + (a1.xt - a0.xt) * u; return [xb + (xt - xb) * v + 0.02, yb + (yt - yb) * v, za + (zb - za) * u]; };
        for (let q = 0; q < 2; q++) if (rs(k, 520 + n * 4 + q) < 0.8) {   // 岩面上深浅不同的斑块：贴在面上，不凸出
          const u0 = rs(k, 530 + n * 4 + q) * 0.6, u1 = u0 + 0.2 + rs(k, 540 + n * 4 + q) * 0.3, v0 = 0.08 + rs(k, 550 + n * 4 + q) * 0.45, v1 = v0 + 0.18 + rs(k, 560 + n * 4 + q) * 0.25;
          sb.quad(at(u0, v0), at(u1, v0 + (rs(k, 570 + q) - 0.5) * 0.1), at(u1, v1), at(u0, v1 + (rs(k, 575 + q) - 0.5) * 0.1), Z.wall, [COL.soil, COL.dirt, COL.trunk, COL.field0][Math.floor(rs(k, 580 + n * 4 + q) * 4)]); }
        for (let q = 0; q < 3; q++) { const u = rs(k, 590 + n * 4 + q) * 0.7, v = 0.1 + rs(k, 600 + n * 4 + q) * 0.75, A = at(u, v), B = at(u + 0.12 + rs(k, 610 + q) * 0.2, v + 0.015);   // 短横纹
          sb.quad(A, B, [B[0], B[1] + 0.05, B[2]], [A[0], A[1] + 0.05, A[2]], Z.ink, COL.black); } }
      if (n < 3) { const xm = (a0.xt + a0.xl) / 2;
        if (rs(k, 470 + n) < 0.5) shrub(xm + (rs(k, 471) - 0.5) * 0.4, a0.yt, m + (rs(k, 472 + n) - 0.5) * 5, 0.32 + rs(k, 473 + n) * 0.25, k * 4 + n);
        if (rs(k, 475 + n) < 0.55) tuft(xm, a0.yt, m + (rs(k, 476 + n) - 0.5) * 6, k + n); }
    }
    { const Q0 = P0[3], Q1 = P1[3];   // 最上面：长草的斜坡（树在 each 里种）
      sb.quad([Q0.xl, Q0.yt, za], [Q1.xl, Q1.yt, zb], [Q1.xl - 60, Q1.yt + 24, zb], [Q0.xl - 60, Q0.yt + 24, za], Z.ground, COL.tree0);
      sb.quad([Q0.xl - 60, Q0.yt + 24, za], [Q1.xl - 60, Q1.yt + 24, zb], [Q1.xl - 160, Q1.yt + 50, zb], [Q0.xl - 160, Q0.yt + 50, za], Z.ground, COL.tree1); }
    // ---- 右边：护栏、陡坡、谷地（梯田、河）----
    strip(CR, CR + 1.5, 0, Z.ground, COL.grass);
    if (noRail(m)) box(CR + 3.8, -0.4, wz(m), 4.6, 0.8, S, Z.ground, COL.grass, 'bottom');   // 去程羊群这里：右边没有护栏，路肩外多一块草滩
    else { box(RAIL, 0.62, wz(m), 0.1, 0.32, S, Z.metal, COL.metal, 'front,back'); box(RAIL, 0.95, wz(m), 0.1, 0.1, S, Z.metal, COL.metal, 'front,back'); }
    rightTerrain(k, m, za, zb);
    { // 护栏后面一排矮树、灌木、石头：贴着坡面排，连续不断
      const ys = (x) => -(x - CR - 1.5) * 16 / 10.5, lowTree = (x, y, zz, kk) => (rs(kk, 77) < 0.55 ? broad(x, y, zz, kk) : umbrella(x, y, zz, kk));
      if (!noRail(m)) {
        const tx = CR + 3.2 + rs(k, 420) * 1.0; lowTree(tx, ys(tx) - 0.3, m + (rs(k, 421) - 0.5) * 3, k + 600);
        const sx = CR + 2.0 + rs(k, 422) * 0.4; shrub(sx, ys(sx) - 0.1, m - 2.4 + rs(k, 423) * 4.8, 0.5 + rs(k, 424) * 0.4, k + 610);
        if (rs(k, 429) < 0.6) { const sx2 = CR + 2.6 + rs(k, 430) * 0.8; shrub(sx2, ys(sx2) - 0.1, m + (rs(k, 431) < 0.5 ? -3 : 3), 0.4 + rs(k, 432) * 0.3, k + 615); }
        if (rs(k, 427) < 0.6) { const tx2 = CR + 6 + rs(k, 428) * 4; tree(tx2, ys(tx2) - 0.4, m - 1.5, k + 630); }
        if (rs(k, 425) < 0.4) { const bx = CR + 4.4 + rs(k, 426) * 2; boulder(bx, ys(bx) - 0.2, m + 2.2, k + 620, 0.8); }
      }
      shrub(CR + 12.8 + rs(k, 433) * 0.8, VY, m + (rs(k, 434) - 0.5) * 5, 0.5 + rs(k, 435) * 0.4, k + 640);   // 谷底河边的灌木带
      if (k % 4 === 1) atY(VY, () => k3.haystack(CR + 18 + rs(k, 436) * 4, m + 1));
    }
  }
  // 桥两头的岸壁：6 层横向岩层、层线、短斜裂缝、草台阶、伸出来的大岩块（和壁连成一体）、岸边石头灌木
  const [ba, bb] = bridge;
  if (a <= bb && b >= ba - 8) for (const z of [ba, bb]) if (z >= a && z <= b) {
    const sg = z === ba ? 1 : -1, zf = (d) => wz(z + sg * d), XR = CR + 1.4, NL = 6, LH = -VY / NL;
    const yl = (j, x) => VY + j * LH + (j > 0 && j < NL ? Math.sin(x * 0.21 + j * 2.1) * 0.35 + Math.sin(x * 0.07 + j) * 0.3 : 0);
    const LCs = [COL.rut, COL.soil, COL.rut, COL.dirt, COL.soil, COL.rut];
    for (let x = -100; x < XR; x += 6) {   // 一段 6 米宽：每层一块色带 + 层线 + 草台阶
      const x1 = Math.min(x + 6, XR), xi = Math.floor(x);
      for (let j = 0; j < NL; j++) {
        const y0a = yl(j, x), y0b = yl(j, x1), y1a = yl(j + 1, x), y1b = yl(j + 1, x1);
        sb.quad([x, y0a, zf(0.02)], [x1, y0b, zf(0.02)], [x1, y1b, zf(0.02)], [x, y1a, zf(0.02)], Z.wall, LCs[(j + Math.floor((x + 100) / 6) % 3 * 2) % 6]);
        if (j < NL - 1) { sb.quad([x, y1a - 0.09, zf(0.05)], [x1, y1b - 0.09, zf(0.05)], [x1, y1b + 0.02, zf(0.05)], [x, y1a + 0.02, zf(0.05)], Z.ink, COL.black); sb.quad([x, y1a, zf(0.02)], [x1, y1b, zf(0.02)], [x1, y1b, zf(-0.9)], [x, y1a, zf(-0.9)], Z.ground, j > 1 ? COL.grass : COL.tree1); }
        const e = xi * 7 + j * 13;
        if (rs(e, 300) < 0.5) { const cx = x + rs(e, 301) * 4, cy = y0a + 0.4 + rs(e, 302) * (LH - 1), s = rs(e, 303) < 0.5 ? -1 : 1, len = 0.7 + rs(e, 304) * 0.8; sb.quad([cx, cy, zf(0.07)], [cx + s * len * 0.5, cy + len, zf(0.07)], [cx + s * len * 0.5 + 0.05, cy + len, zf(0.07)], [cx + 0.05, cy, zf(0.07)], Z.ink, COL.black); }
        if (j > 1 && rs(e, 305) < 0.55) shrub(x + 1 + rs(e, 306) * 4, y1a, z - sg * 0.6, 0.4 + rs(e, 307) * 0.35, e);
      }
      if (rs(xi, 310) < 0.18) rockP(x + 3, VY, z + sg * 0.3, 2.2 + rs(xi, 311) * 1.2, 3.5 + rs(xi, 312) * 2.5, 2.4, xi + 320);
    }
    for (let i = 0; i < 5; i++) boulder(-30 + i * 9, VY, z - sg * 1.5, i + 300, 1.3);
    for (let i = 0; i < 4; i++) bush(-12 - i * 7, z - sg * 1.8, i + 40, VY);
    for (let i = 0; i < 4; i++) boulder(CR + 4 + i * 2.4, VY + 1, z - sg * 1.2, i + 350, 1.1);
  }

  // ================= 路面标线和箭头 =================
  each(9, 0, (z) => { if (!nearBr(z + 1.5, 0)) sb.flat(X(1.5) - 0.07, X(1.5) + 0.07, wz(z + 3), wz(z), 0.02, Z.mark, COL.markWhite); });
  const stepA = back ? 60 : 70;
  each(stepA, back ? 14 : 10, (z) => { if (z > -80 && !nearBr(z, 14) && !(z > 800 - 20 && z < 830 && !back)) for (const x of [X(1), X(2)]) arrow(x, z, back ? -1 : 1); });
  for (const c of track.curves || []) for (let i = 0; i < 4; i++) { const z = c[0] - 24 + i * 4; if (z >= a && z < b && z > 0 && !nearBr(z, 6)) for (const x of [X(1), X(2)]) sb.flat(x - 1.2, x + 1.2, wz(z + 0.4), wz(z), 0.02, Z.mark, COL.markWhite); }
  each(26, 7, (z, k) => { if (!nearBr(z, 8) && rs(k, 1) < 0.45) { const x = X0 + 0.3 + rs(k, 2) * 5.6; sb.flat(x, x + 1 + rs(k, 3), wz(z + 2 + rs(k, 4) * 3), wz(z), 0.008, Z.road, COL.roadInt); } });   // 补丁
  // ---- 护栏立柱、反光片、里程碑、路灯（山壁侧每 48 米）、电线杆 ----
  each(4, 0, (z, k) => { if (nearBr(z, 0) || noRail(z)) return; box(RAIL, 0.4, z, 0.16, 0.8, 0.16, Z.concrete, COL.concrete, 'bottom'); if (k % 4 === 0) box(RAIL - 0.08, 0.82, z, 0.05, 0.12, 0.16, Z.trim, COL.signRed); });
  each(100, 0, (z) => { if (!nearBr(z, 6) && z > 0) kmPost(CR + 0.6, z); });
  each(48, 5, (z) => { if (!nearBr(z, 6) && z > -60 && !(z > SP - 6 && z < SP + 26) && !(back && bays.some((q) => z > q[0] - 12 && z < q[1] + 12))) lamp(CL - 0.1, z, -1, 9, 1.8); });
  // ---- 单行路的牌：去程正面朝玩家、回程背面朝玩家；入口 24、40 两边各一块 ----
  const OWZ = back ? [] : [[24, 'ow', -1], [24, 'nt', 1], [40, 'nt', -1], [40, 'ow', 1]];
  for (const [z, kd, s] of OWZ) if (z >= a && z < b) (kd === 'ow' ? oneWay : noTurn)(s < 0 ? CL - 0.9 : CR + 1.0, z);
  each(220, back ? 90 : 20, (z, i) => { if (z < 60 || nearBr(z, 30) || (z > SP - 30 && z < SP + 40)) return; const kd = (i + (back ? 1 : 0)) % 2; (kd ? oneWay : noTurn)(i % 3 === 0 ? CR + 1.0 : CL - 0.9, z); });
  if (back) each(400, 0, (z, i) => { if (z > 1560 && !nearBr(z, 40) && !bays.some((q) => z > q[0] - 8 && z < q[1] + 8) && !(z > SP - 30 && z < SP + 40)) noEntry(i % 2 ? CL - 0.4 : CR + 1.0, z); });
  const TZ = (o.TURN || 1520) + 22;   // 掉头处：玩家停车点前方 22 米、右边一块很大的「禁止掉头」（单独一份网格，停下来以后才显示）
  if (!back && o.xsb && hasZ(TZ, TZ + 0.1)) { const bx = CR + 2.2; for (const sx of [-1, 1]) o.xsb.box(bx + sx * 1.9, 2.9, -TZ - 0.12, 0.24, 5.8, 0.24, Z.metal, COL.metal, 'bottom'); o.xsb.box(bx, 6.3, -TZ - 0.07, 4.6, 4.6, 0.12, Z.black, COL.black); sign(o.xtb, atlas.add('ntBig', 320, 320, drawNoTurn), bx, 6.3, -TZ, 4.4, 4.4); }
  // ================= 山壁一侧 =================
  each(25, 12, (z, k) => {
    if (nearBr(z, 10) || dfam(z, 0, 400) < 9 || dfam(z, back ? 90 : 20, 220) < 8) return; const g = gullyW(z) + bayW(z), r = rs(k, 20), xw = XW - g;
    if (g < 0.5) { if (r < 0.16) retaining(XW + 0.1, z); else if (r < 0.3) net(XW + 0.7, z); else if (r < 0.66) { boulder(XW + 0.7, 0, z, k); boulder(XW + 1.2, 0, z + 1.6, k + 90); } else if (r < 0.8) bush(XW + 0.8, z, k); else if (r < 0.9) drain(XW + 0.3, z); }
    const Q = prof(z)[3], sy = (x) => Q.yt + (Q.xl - x) * 0.4;   // 顶上草坡的高度
    if (rs(k, 21) < 0.85) { const x = Q.xl - 3 - rs(k, 22) * 10; tree(x, sy(x) - 0.4, z, k + 40); }
    if (rs(k, 23) < 0.6) { const x = Q.xl - 1.5 - rs(k, 25) * 5; shrub(x, sy(x) - 0.2, z + 3, 0.6 + rs(k, 26) * 0.5, k); }
    if (rs(k, 24) < 0.5) { const x = Q.xl - 14 - rs(k, 25) * 20; tree(x, sy(x) - 0.4, z + 6, k + 70); }
  });
  each(46, 9, (z, k) => {   // 每 40~60 米一块伸出来的大岩块：底在地上、一半嵌进墙里，和墙连成一体
    if (nearBr(z, 14) || gullyW(z) + bayW(z) > 0.5 || rs(k, 790) < 0.15) return; const P = prof(z)[0];
    rockP(P.xb - 0.75, 0, z, 1.5 + rs(k, 791) * 0.5, 3.0 + rs(k, 792) * 1.6, 2.5 + rs(k, 793) * 0.8, k + 800); rockP(P.xb - 0.9, 0, z + 3.6, 1.2, 1.8 + rs(k, 794), 1.5, k + 830);
  });
  // ================= 谷地：房子、树、电线杆 =================
  const yTer = (x) => VY + 1.3 * Math.min(4, Math.floor(Math.max(0, x - CR - 24) / 14));
  const yard = (x, z, w, d) => { const hs = 1.3; box(x - w / 2 - 3.2, hs / 2, z, 0.3, hs, d + 5, Z.concrete, COL.concrete, 'bottom'); box(x - w / 2 - 3.2, hs + 0.06, z, 0.44, 0.12, d + 5, Z.concrete, COL.curb, 'bottom'); for (const s of [-1, 1]) box(x - 1.0, hs / 2, z + s * (d / 2 + 2.5), w + 4.4, hs, 0.3, Z.concrete, COL.concrete, 'bottom'); };
  each(18, 6, (z, k) => {   // 成排的房子 + 院墙（路肩外 26~40 米）、中间夹着稻草垛和树
    if (nearBr(z, 22)) return; const r = rs(k, 13), x = CR + 31 + rs(k, 17) * 1.5;
    atY(yTer(x), () => {
      if (r < 0.55) { house(x, z, 1, k + 7); yard(x, z, 8 + h01(k + 7, 33, 1) * 4, 9 + h01(k + 7, 33, 2) * 4); tree(x + 9, 0, z + 2, k); }
      else if (r < 0.8) { k3.haystack(x - 4, z); k3.haystack(x - 3.5, z + 4); shrub(x - 6, 0, z - 3, 0.8, k); tree(x + 3, 0, z + 1, k + 3); }
      else { for (let i = 0; i < 3; i++) tree(x - 5 + i * 5, 0, z + (i - 1) * 3, k * 3 + i); }
    });
  });
  each(40, 21, (z, k) => { if (nearBr(z, 22)) return; const x = CR + 52 + rs(k, 18) * 6; atY(yTer(x), () => { house(x, z, 1, k + 17); yard(x, z, 8 + h01(k + 17, 33, 1) * 4, 9 + h01(k + 17, 33, 2) * 4); }); });
  each(9, 2, (z, k) => { if (!nearBr(z, 10)) { const x = CR + 19.5 + rs(k, 19) * 2; tree(x, VY, z, k + 11); } });
  each(40, 9, (z, k) => { if (nearBr(z, 10)) return; const x = CR + 20 + rs(k, 15) * 70; atY(VY + 1.3 * Math.min(4, Math.floor(Math.max(0, x - CR - 24) / 14)), () => tree(x, 0, z, k + 11)); });
  each(32, 4, (z) => { if (!nearBr(z, 12)) atY(VY, () => pole(CR + 22, z)); });
  each(60, 22, (z, k) => { if (!nearBr(z, 14)) { const x = CR + 112 + rs(k, 16) * 44; atY(VY + 5.2, () => { house(x, z, 1, k + 21); tree(x + 7, 0, z, k + 2); }); } });
  // ================= 路边的杂物（放在直路段上）=================
  each(25, 3, (z, k) => { if (nearBr(z, 20) || noRail(z)) return; const r = rs(k, 10); if (r < 0.5) { const x = CR + 4.5 + rs(k, 11) * 3; boulder(x, -1.524 * (x - CR - 1.5) - 0.2, z, k, 0.9); } });
  each(270, 250, (z, k) => { if (nearBr(z, 70) || z < 100 || (z > SP - 36 && z < SP + 44) || dfam(z, back ? 90 : 20, 220) < 18) return; const t = ['急弯', '落石', '连续弯路', '下坡', '鸣笛', '慢'][k % 6]; board('mt' + (k % 6), [t], CR + 1.0, 2.4, z, 2.1, 1.3, K.yellow, K.black); });
  each(22, 20, (z, k) => { const c = inCurve(z); if (c && !nearBr(z, 14) && k % 2 === 0 && !(back && c[2] > 0 && bays.some((q) => z > q[0] - 6 && z < q[1] + 6))) chevron(c[2] > 0 ? CL - 0.1 : CR + 0.75, z, c[2] > 0 ? 1 : -1); });
  each(430, 180, (z) => { if (!nearBr(z, 40)) mirror(CL - 0.5, z); });
  each(320, 150, (z, k) => { if (!nearBr(z, 30) && z > 100 && dfam(z, 250, 270) > 26 && dfam(z, back ? 90 : 20, 220) > 20) limitSign('lh' + k, '30', CR + 0.8, z); });
  each(300, 40, (z, k) => { const c = inCurve(z) || inCurve(z + 12); if (!c && !nearBr(z, 30) && !(z > SP - 30 && z < SP + 30)) { bench(XW + 0.7, z + 3); k3.shed(XW + 0.9, z + 9, -1); bin(XW + 1.1, z - 2); } });   // 直路段上的棚、长凳
  // ================= 危桥的路上物件 =================
  if (nearBr(bb, 200) || nearBr(ba, 200)) {
    const d0 = X(1.5) - 0.2 + (o.worse ? 0.9 : 0);
    for (const z of [ba - 3, bb + 3]) if (z >= a && z < b) { for (const x of [X(1) - 0.3, X(1.5) + 0.2, X(2) + 0.3]) { box(x, 0.45, z, 1.2, 0.9, 0.5, Z.paint, COL.signRed); box(x, 0.5, z, 1.22, 0.22, 0.52, Z.trim, COL.trim); box(x, 1.0, z, 0.2, 0.22, 0.2, Z.signal, COL.hazardOn); } for (let i = 0; i < 4; i++) cone(X(0.5) - 0.4 + i * 1.0, z - 1.6); }
    if (ba - 6 >= a && ba - 6 < b) { for (const x of [X(1), X(2)]) sb.flat(x - 1.3, x + 1.3, wz(ba - 6), wz(ba - 6.5), 0.02, Z.mark, COL.markWhite); flatTex('rang', 2.4, 2.4, (c, w, h) => { bg(c, w, h, K.gray); text(c, '让', w / 2, h / 2, h * 0.9, K.white); }, X(2), ba - 12); }
    if (ba - 60 >= a && ba - 60 < b) board('bw', ['危桥', '限一车通过'], CR + 1.0, 2.8, ba - 60, 2.8, 1.8, K.yellow, K.black);
    if (ba - 40 >= a && ba - 40 < b) board('bd', ['桥面塌陷', '减速慢行'], CL - 1.0, 2.6, ba - 40, 2.6, 1.6, K.red, K.white);
    // 回程：桥塌了半边。桥头迎面两块牌、断边上一排红白桩和断头的护栏、垂下来的钢筋，缺口里是水
    if (o.worse) {
      for (const [dz, x] of [[-70, CR + 0.8], [-34, CL - 0.5], [-5, CL - 1.6]]) if (ba + dz >= a && ba + dz < b) board('one' + dz, dz === -70 ? ['单边通行', '只能走左边'] : ['← 单边通行'], x, dz === -5 ? 1.9 : 2.7, ba + dz, dz === -5 ? 3.2 : 2.8, dz === -70 ? 1.7 : 1.1, K.orange, K.black);
      for (let z = ba + 1, i = 0; z < bb; z += 3, i++) if (z >= a && z < b) {
        box(d0 + 0.2, 0.42, z, 0.22, 0.84, 0.22, Z.paint, COL.signRed, 'bottom'); box(d0 + 0.2, 0.5, z, 0.24, 0.2, 0.24, Z.trim, COL.trim);
        if (i % 2) box(d0 - 0.5, -0.5, z, 0.07, 1.5, 0.07, Z.ink, COL.black);
      }
      for (const z of [ba + 0.5, bb - 0.5]) if (z >= a && z < b) for (let i = 0; i < 3; i++) box(d0 - 0.4 - i * 0.7, 0.5 - i * 0.28, z + i * 0.5, 0.9, 0.14, 0.14, Z.metal, COL.metal);
    }
    if (ba - 20 >= a && ba - 20 < b) limitSign('bl', '20', CR + 0.9, ba - 20);
    for (let z = ba + 2; z < bb; z += 4) if (z >= a && z < b) { if (Math.round(z / 4) % 2) box(d0 - 0.75, -0.3, z, 1.9, 0.07, 0.07, Z.metal, COL.trunk); }
    for (let z = ba + 5, i = 0; z < bb - 3; z += 7, i++) if (z >= a && z < b) sb.quad([d0 + 0.1, 0.022, wz(z)], [d0 + 0.1, 0.022, wz(z + 0.18)], [d0 + 1.4 + rs(i, 65), 0.022, wz(z + 1.1)], [d0 + 1.3 + rs(i, 65), 0.022, wz(z + 1.0)], Z.ink, COL.black);   // 裂缝
    for (let z = ba + 8; z < bb; z += 16) if (z >= a && z < b) { box(XC + 0.1, -1.2, z, X1 - d0 + 1.2, 0.8, 2.0, Z.concrete, COL.concrete); for (const s of [-1, 1]) box(XC + 0.1 + s * 1.2, -8.6, z, 0.7, 14.4, 0.9, Z.concrete, COL.concrete); }
    for (let z = ba + 4; z < bb; z += 8) if (z >= a && z < b) sb.flat(d0 + 0.05, d0 + 0.25, wz(z + 3.5), wz(z), 0.024, Z.mark, COL.markWhite);
  }
  // ================= 港湾（回程，山壁一侧）=================
  if (back) for (const [p, q] of bays) if (q > a - 20 && p < b + 90) {
    const xi = CL - 3.4;
    each(8, 0, (z) => { if (z > p + 6 && z < q - 6) { sb.flat(xi + 0.1, CL - 0.2, wz(z + 0.12), wz(z), 0.02, Z.mark, COL.markWhite); } if (z > p + 8 && z < q - 8) { bollard(xi - 0.3, z + 3); } });
    if (p + 10 >= a && p + 10 < b) { sb.flat(xi + 0.1, xi + 0.22, wz(q - 10), wz(p + 10), 0.02, Z.mark, COL.markWhite); sb.flat(CL - 0.32, CL - 0.2, wz(q - 10), wz(p + 10), 0.02, Z.mark, COL.markWhite); flatTex('cuo', 2.4, 3.4, (c, w, h) => { bg(c, w, h, K.gray); text(c, '错', w / 2, h * 0.27, h * 0.4, K.white, w - 20); text(c, '车', w / 2, h * 0.73, h * 0.4, K.white, w - 20); }, XC - 0.0 + (CL - 1.7 - XC), (p + q) / 2); mirror(xi - 1.0, q - 10); }
    for (const [dz, nm] of [[-80, 'bay80'], [-1, 'bay0']]) { const z = p + dz; if (z >= a && z < b) board(nm, ['错车道', '→'], CR + 1.0, 2.7, z, 2.4, 1.7, K.blue, K.white); if (z >= a && z < b && dz === -1) board(nm + 'm', ['错车道'], CL - 0.9, 2.7, z, 2.4, 1.2, K.blue, K.white); }
    if (p - 80 >= a && p - 80 < b) board('bay80m', ['前方 80 米', '错车道'], CL - 0.9, 2.7, p - 80, 2.6, 1.7, K.blue, K.white);
  }
  // ================= 认得的东西 =================
  const rock = (x, z, big) => { rockP(x, 0, z, big * 1.5, big * 1.9, big * 1.3, 901); rockP(x + big * 1.1, 0, z + big * 0.7, big * 0.9, big * 1.0, big * 0.9, 902); rockP(x - big * 0.5, big * 1.2, z - big * 0.3, big * 0.8, big * 0.9, big * 0.7, 903); };
  // 羊群过路的地方：木栏、羊圈棚、「注意羊群」黄牌、大石头（去程在 800~815，回程在终点；同一块石头、同一个木栏）
  if (hasZ(SP - 60, SP + 40)) {
    const sx = CL - 1.3;
    fence(sx, SP - 24, SP - 3); fence(sx, SP + 28, SP + 40); fence(XW - 9, SP - 4, SP + 28); fence(XW - 4, SP + 28, SP + 28.1); for (let z = SP - 4; z < SP + 28; z += 8) fence(XW - 9 + (z - SP + 4) * 0, z, z + 0.1);
    k3.shed(XW - 6.5, SP + 6, -1); box(XW - 6.5, 3.2, SP + 6, 4.4, 0.18, 4.8, Z.metal, COL.roof);   // 羊圈棚
    k3.shed(XW - 6.5, SP + 14, -1); haystackLike(XW - 10.5, SP + 20);
    rock(CL - 4.8, SP + 19.5, 1.1); rockP(CL - 1.6, 0, SP + 13.5, 0.85, 0.24, 0.7, 905, true);   // 大石头（多面体），石头前面一块矮的平顶石（路通坐在上面：屁股落在石面、脚踩地）
    board('shp', ['注意羊群'], CR + 1.0, 2.6, SP - 50, 2.6, 1.5, K.yellow, K.black); board('shp2', ['注意', '羊群'], CL - 0.72, 2.6, SP - 30, 1.3, 1.9, K.yellow, K.black);   // FIX6：山壁脚在 CL - 1.6，路边只有 1.6 米：竖牌两行，连框 CL - 1.43 ~ CL - 0.01，不插进山壁、不伸到路上

  }
  function haystackLike(x, z) { sb.cylY(x, 0, wz(z), 1.3, 1.1, Z.wall, COL.straw, 10); sb.cylY(x, 1.1, wz(z), 0.95, 0.7, Z.wall, COL.straw, 10); }
  // ② 大石头 + 红字「平安」
  const peace = back ? 5040 : 1180;
  if (hasZ(peace - 10, peace + 10)) { rock(XW + 1.2, peace, 2.0); const cell = atlas.add('peace', 256, 256, (c, w, h) => { bg(c, w, h, K.white); text(c, '平安', w / 2, h / 2, 130, K.red, w - 20); }); for (const s of [-1, 1]) box(XW + 1.2 + s * 1.1, 1.2, peace - 3.3, 0.14, 2.4, 0.14, Z.metal, COL.trunk, 'bottom'); box(XW + 1.2, 2.4, peace - 3.3 - 0.1, 2.7, 2.7, 0.1, Z.black, COL.black); sign(tb, cell, XW + 1.2, 2.4, wz(peace) + 3.3, 2.6, 2.6); }
  // ④ 小土地庙 / 小亭子
  const temple = back ? 5180 : 1040;
  if (hasZ(temple - 8, temple + 8)) {
    const x = XW + 0.4;
    box(x - 1.2, 0.2, temple, 4.4, 0.4, 4.4, Z.concrete, COL.concrete, 'bottom'); for (const dx of [-1.8, 1.8]) for (const dz of [-1.8, 1.8]) box(x - 1.2 + dx, 1.6, temple + dz, 0.3, 2.4, 0.3, Z.metal, COL.signRed, 'bottom');
    for (let i = 0; i < 3; i++) box(x - 1.2, 3.0 + i * 0.32, temple, 5.4 - i * 1.6, 0.3, 5.4 - i * 1.6, Z.wall, COL.roof); box(x - 1.2, 3.95, temple, 0.4, 0.5, 0.4, Z.metal, COL.trunk); box(x - 1.2, 0.8, temple, 0.9, 0.8, 0.7, Z.wall, COL.wall2);
    for (const d of [-2.6, 2.6]) { box(x + 1.9, 1.1, temple + d, 0.14, 2.2, 0.14, Z.metal, COL.trunk, 'bottom'); sb.discZ(x + 1.9, 2.2, wz(temple + d) + 0.1, 0.3, Z.signal, COL.signRed); }   // 红灯笼
  }
  // ③ 山货摊（红棚）、⑤ 瀑布（只在去程）
  if (!back && hasZ(620 - 6, 620 + 6)) { const x = XW + 0.6, z = 620; for (const d of [-1.7, 1.7]) for (const e of [-1.1, 1.1]) box(x + e, 1.2, z + d, 0.1, 2.4, 0.1, Z.metal, COL.trunk, 'bottom'); box(x, 2.46, z, 2.8, 0.14, 4.0, Z.paint, COL.signRed); box(x, 2.56, z, 2.8, 0.1, 0.4, Z.paint, COL.markWhite); box(x, 0.8, z, 1.2, 0.1, 3.0, Z.wall, COL.trunk); for (let i = 0; i < 5; i++) box(x, 0.98, z - 1.2 + i * 0.6, 0.4, 0.22, 0.4, Z.paint, i % 2 ? COL.orange : COL.signGreen); board('stall', ['山货', '橘子 核桃'], x + 0.2, 3.4, z - 2.4, 2.2, 1.2, K.yellow, K.black); }
  if (!back && hasZ(300 - 4, 300 + 4)) { const z = 300, hh = 14; sb.quad([XW + 0.05, 0.1, wz(z)], [XW + 0.05, 0.1, wz(z + 2.4)], [XW - 1.4, hh, wz(z + 2.0)], [XW - 1.4, hh, wz(z + 0.4)], Z.trim, COL.pond); for (const d of [0.4, 1.2, 1.9]) sb.quad([XW + 0.1, 0.1, wz(z + d)], [XW + 0.1, 0.1, wz(z + d + 0.16)], [XW - 1.36, hh, wz(z + d + 0.12)], [XW - 1.36, hh, wz(z + d + 0.02)], Z.trim, COL.trim); sb.flat(XW - 0.3, XW + 0.9, wz(z + 3.2), wz(z - 0.8), 0.02, Z.ground, COL.pond); for (let i = 0; i < 4; i++) boulder(XW + 0.8 + (i % 2) * 0.6, 0, z - 1 + i * 1.3, i + 7); }
  // 回程中段：放羊的人自己钉的木牌「距羊圈 N km」，正面朝玩家
  if (back) for (const [z, n] of [[2700, 3], [3600, 2], [4400, 1]]) if (z >= a && z < b) { for (const s of [-1, 1]) box(CR + 1.0 + s * 0.8, 1.0, z, 0.16, 2.0, 0.16, Z.metal, COL.trunk, 'bottom'); box(CR + 1.0, 1.9, z + 0.02, 2.2, 0.9, 0.1, Z.wall, COL.trunk); const cell = atlas.add('km' + n, 320, 130, (c, w, h) => { bg(c, w, h, K.yellow); text(c, '距羊圈 ' + n + ' km', w / 2, h / 2, 56, K.black, w - 20); }); sign(tb, cell, CR + 1.0, 1.9, wz(z) + 0.09, 2.0, 0.8); }
}

// 远山：三层（深浅不同），跟着镜头走
export function hills6() {
  const hb = new Builder(), H = (a, b, c) => Drive.hash01(a, b, c);
  // 每座山的轮廓都不一样：1~3 个峰（尖的 / 圆的 / 带肩的），宽窄高矮不同；三层由远到近：淡蓝、浅绿、深绿；每个峰右边一面再压一块暗面
  [[COL.pond, 0, 70, 90, COL.tree1], [COL.tree1, 8, 52, 66, COL.tree0], [COL.tree0, 16, 38, 50, COL.veg0]].forEach(([col, zo, hh, ww, dark], L) => {
    let x = -600 + L * 37, k = 0;
    while (x < 600) {
      const w = ww * (0.7 + H(k, 9 + L, 1) * 1.2), np = 1 + Math.floor(H(k, 9 + L, 2) * 3), shape = H(k, 9 + L, 3);
      const pk = Array.from({ length: np }, (_, i) => ({ u: (i + 0.25 + H(k, 20 + i, L) * 0.5) / np, h: hh * (0.5 + H(k, 30 + i, L) * 0.8) * (i ? 0.78 : 1), pw: (0.3 + H(k, 40 + i, L) * 0.3) * (shape < 0.3 ? 0.6 : 1) }));
      const ridge = (u) => { let r = 0; for (const p of pk) { const d = Math.abs(u - p.u) / p.pw; r = Math.max(r, d < 1 ? p.h * (shape > 0.65 ? Math.sqrt(1 - d * d) * 0.55 + (1 - d) * 0.45 : 1 - d) : 0); } return r; };
      const n = 12, xs = Array.from({ length: n + 1 }, (_, j) => x + (j / n) * 2 * w), rs_ = xs.map((_, j) => ridge(j / n));
      for (let j = 0; j < n; j++) if (rs_[j] > 0 || rs_[j + 1] > 0) hb.quad([xs[j], -60, zo], [xs[j + 1], -60, zo], [xs[j + 1], rs_[j + 1], zo], [xs[j], rs_[j], zo], Z.ground, col);
      for (const p of pk) { const j0 = Math.round(p.u * n), j1 = Math.min(n, j0 + 2 + Math.floor(H(k, 50, L) * 2)); for (let j = j0; j < j1; j++) if (rs_[j] > 1 && rs_[j + 1] > 0) hb.quad([xs[j], -60, zo + 0.5], [xs[j + 1], -60, zo + 0.5], [xs[j + 1], rs_[j + 1], zo + 0.5], [xs[j], rs_[j], zo + 0.5], Z.ground, dark); }
      x += w * (1.1 + H(k, 60, L) * 0.5); k++;
    }
  });
  return hb.build();
}
