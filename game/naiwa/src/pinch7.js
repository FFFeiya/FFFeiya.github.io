// 第 7 段的窄处景物（规则在 level7.js 的 pinch）：故障大车、落石、限高杆、窄桥、倒下的树、长下坡的牌子。
// 静态的全进 kit.sb / tb；动态的（双闪灯、冒烟、横梁、树枝）自己建网格，每帧只改变换 / 显隐，状态只从 G 读。
import * as THREE from 'three';
import { Builder } from './geom.js';
import { Z, COL } from './viewconfig.js';
import { K, text } from './textures.js';
import { makeKit } from './kit78.js';

export const pinchCols = {
  p7rock: '#8e887b',     // 落石
  p7soot: '#2b2724',     // 焦黑（刹车痕、油渍、烟熏）
  p7smoke: '#c4c2bd',    // 烟
  p7dirt: '#6f5a42',     // 泥土、根盘
  p7rubble: '#47443f',   // 桥外的碎石面
  p7leaf: '#a89a45',     // 枯叶
};

const hs = (a, b, c) => Drive.hash01(a, b, c);
const rnd = (k, i, lo, hi) => lo + (hi - lo) * hs(k, i, 61);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------------- 向量和朝向 ----------------
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const nrm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const faceOk = (a, b, d, h) => { const n = cross(sub(b, a), sub(d, a)); return n[0] * h[0] + n[1] * h[1] + n[2] * h[2] >= 0; };
const qh = (B, a, b, c, d, zone, col, h) => (faceOk(a, b, d, h) ? B.quad(a, b, c, d, zone, col) : B.quad(a, d, c, b, zone, col));
const th = (B, a, b, c, zone, col, h) => (faceOk(a, b, c, h) ? B.tri(a, b, c, zone, col) : B.tri(a, c, b, zone, col));
const UP = [0, 1, 0];
const M4 = (x, y, z, ry = 0, rx = 0, rz = 0) => {
  const m = new THREE.Matrix4().makeTranslation(x, y, z);
  if (ry) m.multiply(new THREE.Matrix4().makeRotationY(ry));
  if (rx) m.multiply(new THREE.Matrix4().makeRotationX(rx));
  if (rz) m.multiply(new THREE.Matrix4().makeRotationZ(rz));
  return m;
};
// 在 B 当前的矩阵上再叠一个变换，跑完 fn 再还原
const xf = (B, m, fn) => { const o = B.m; B.setMatrix(o ? o.clone().multiply(m) : m); fn(); B.setMatrix(o); };

// ---------------- 不规则体 ----------------
const ICO = (() => {
  const t = (1 + Math.sqrt(5)) / 2;
  const v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(nrm);
  const f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  return { v, f };
})();
// 一块歪歪扭扭的多面体：椭球半径 rx ry rz、每个顶点随机缩放 jit；base 以下压平；bx = [xmin, xmax] 把 x 夹住
function blob(B, cx, cy, cz, rx, ry, rz, zone, cols, seed, jit = 0.3, base = null, bx = null) {
  const V = ICO.v.map((p, i) => {
    const j = 1 + (hs(seed, i, 41) - 0.5) * 2 * jit;
    let x = cx + p[0] * rx * j, y = cy + p[1] * ry * j;
    if (base !== null && y < base) y = base;
    if (bx) x = clamp(x, bx[0], bx[1]);
    return [x, y, cz + p[2] * rz * j];
  });
  ICO.f.forEach((f, k) => {
    const a = V[f[0]], b = V[f[1]], c = V[f[2]], n = cross(sub(b, a), sub(c, a));
    if (Math.hypot(n[0], n[1], n[2]) < 1e-5) return;
    const m = [(a[0] + b[0] + c[0]) / 3 - cx, (a[1] + b[1] + c[1]) / 3 - cy, (a[2] + b[2] + c[2]) / 3 - cz];
    const col = cols.length === 1 || hs(seed, k, 42) < 0.5 ? cols[0] : cols[1 + Math.floor(hs(seed, k, 43) * (cols.length - 1))];
    th(B, a, b, c, zone, col, m);
  });
}
// 一段渐细的多棱柱（树干、树枝、杆）：p0 → p1，半径 r0 → r1
function limb(B, p0, p1, r0, r1, seg, zone, col, caps = 3, jit = 0) {
  const u = nrm(sub(p1, p0)), h = Math.abs(u[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], e1 = nrm(cross(u, h)), e2 = cross(u, e1);
  const ring = (p, r, k) => { const o = []; for (let i = 0; i < seg; i++) { const a = (i / seg) * 6.2832, q = r * (1 + (hs(k, i, 44) - 0.5) * jit); o.push([p[0] + (e1[0] * Math.cos(a) + e2[0] * Math.sin(a)) * q, p[1] + (e1[1] * Math.cos(a) + e2[1] * Math.sin(a)) * q, p[2] + (e1[2] * Math.cos(a) + e2[2] * Math.sin(a)) * q]); } return o; };
  const k0 = Math.floor(p0[0] * 31 + p0[2] * 17), A = ring(p0, r0, k0), Bq = ring(p1, r1, k0 + 5);
  for (let i = 0; i < seg; i++) {
    const j = (i + 1) % seg, a = ((i + 0.5) / seg) * 6.2832, h2 = [e1[0] * Math.cos(a) + e2[0] * Math.sin(a), e1[1] * Math.cos(a) + e2[1] * Math.sin(a), e1[2] * Math.cos(a) + e2[2] * Math.sin(a)];
    qh(B, A[i], A[j], Bq[j], Bq[i], zone, col, h2);
    if (caps & 1) th(B, p0, A[i], A[j], zone, col, [-u[0], -u[1], -u[2]]);
    if (caps & 2) th(B, p1, Bq[i], Bq[j], zone, col, u);
  }
}
// 平躺在地上的小叶子 / 碎片（菱形）：中心、朝向、长宽
function leaf(B, x, y, z, ang, l, w, zone, col) {
  const c = Math.cos(ang), s = Math.sin(ang), P = (a, b) => [x + a * c - b * s, y, z + a * s + b * c];
  qh(B, P(-l, 0), P(0, -w), P(l, 0), P(0, w), zone, col, UP);
}
// 贴地的一条带子（沿路方向），宽 w，x 随沿路米数变化
function strip(B, xAt, s0, s1, w, y, zone, col, n = 6) {
  for (let i = 0; i < n; i++) {
    const a = s0 + (s1 - s0) * i / n, b = s0 + (s1 - s0) * (i + 1) / n, xa = xAt(a), xb = xAt(b);
    qh(B, [xa - w / 2, y, -a], [xa + w / 2, y, -a], [xb + w / 2, y, -b], [xb - w / 2, y, -b], zone, col, UP);
  }
}

// 动态网格的材质（每个网格自己一个物体号，才有轮廓线）
const dynMat = (world, clip = false) => world.ink.material({ obj: world.factory.objId++, clip });
const addMesh = (world, geo, clip) => { const m = new THREE.Mesh(geo, dynMat(world, clip)); m.frustumCulled = false; world.scene.add(m); return m; };


export function gantry7(world, kit, N, name, lines, bg, fg, s, o = {}) {
  const { atlas } = kit, B = N.box, PPM = Math.max(16, o.ppm || 0),   /* POST7：小格子里笔画糊成一团（靠右像靠石、前方像前万），一律 16 像素一米 */ GAP = 0.15, PAD = 0.3, x0 = o.x === undefined ? 1.7 : o.x;
  const len = (t) => [...t].reduce((w, ch) => w + (/[0-9.]/.test(ch) ? 0.55 : 1), 0);
  const bw = Math.max(...lines.map(([tx, em]) => len(tx) * em)) + 0.8, bh = lines.reduce((a, [, em]) => a + em, 0) + GAP * (lines.length - 1) + PAD * 2;
  const k = Math.max(1, Math.min(1.8, bh / 3.0));   // 牌面大了，立柱、弦杆跟着粗
  const cell = atlas.add('g7_' + name, Math.round(bw * PPM), Math.round(bh * PPM), (c, w, h) => {
    c.fillStyle = bg; c.fillRect(0, 0, w, h); c.strokeStyle = fg; c.lineWidth = 3; c.strokeRect(2, 2, w - 4, h - 4);
    let y = PAD; lines.forEach(([tx, em]) => { text(c, tx, w / 2, (y + em * 0.54) * PPM, em * PPM * 0.92, fg, w - 8); y += em + GAP; });
  });
  const yb = o.yb || 7.7, yc = yb + bh / 2, yt = yb + bh, XC = 10.1;
  N.signZ(cell, x0, yc, s, bw, bh);
  B(x0, yc, s + 0.14, bw + 0.2, bh + 0.2, 0.12, Z.metal, COL.metal);                       // 牌子背板
  for (const e of [-1, 1]) {
    const x = e * XC;
    B(x, 0.15, s, 0.9 * k, 0.3, 0.9 * k, Z.concrete, COL.concrete, 'bottom'); B(x, (yt + 0.6) / 2, s, 0.45 * k, yt + 0.6, 0.45 * k, Z.metal, COL.metal, 'bottom');   // 墩子、立柱
    for (const [y, cc] of [[0.7, COL.black], [1.1, COL.markYellow], [1.5, COL.black]]) B(x, y, s, 0.52 * k, 0.2, 0.52 * k, Z.paint, cc);               // 黄黑防撞条
    B(x, yt + 0.7, s, 0.6 * k, 0.16, 0.6 * k, Z.metal, COL.metal); B(x, 2.3, s, 0.1, 0.5, 0.1, Z.black, COL.black);
  }
  const tk = 0.22 * k, tl = 0.3 * k;
  B(0, yb - 0.2, s + 0.05, XC * 2, tk, tl, Z.metal, COL.metal); B(0, yt + 0.2, s + 0.05, XC * 2, tk, tl, Z.metal, COL.metal);               // 下弦、上弦
  const nb = 10, bwid = XC * 2 / nb;
  for (let i = 0; i <= nb; i++) { const x = -XC + i * bwid; B(x, (yb - 0.2 + yt + 0.2) / 2, s + 0.5, 0.12 * k, yt - yb + 0.4, 0.12 * k, Z.metal, COL.metal); }   // 竖杆（和斜杆都在牌面后面，不压字）
  for (let i = 0; i < nb; i++) { const xa = -XC + i * bwid, xb = xa + bwid, up = i % 2; N.wire([xa, up ? yt + 0.2 : yb - 0.2, -(s + 0.5)], [xb, up ? yb - 0.2 : yt + 0.2, -(s + 0.5)], 0.06 * k, COL.metal, Z.metal); }   // 斜杆
  for (const dx of [-bw * 0.3, bw * 0.3]) { B(x0 + dx, yb - 0.3, s + 0.06, 0.08, 0.24, 0.08, Z.metal, COL.metal); }   // 牌背吊杆
  for (const dx of [-bw * 0.35, 0, bw * 0.35]) { B(x0 + dx, yt + 0.55, s - 0.35, 0.1, 0.1, 0.7, Z.metal, COL.metal); B(x0 + dx, yt + 0.5, s - 0.75, 0.5, 0.14, 0.2, Z.paint, COL.black); B(x0 + dx, yt + 0.43, s - 0.75, 0.4, 0.04, 0.16, Z.signal, COL.tunnelLamp); }   // 牌上的照明灯
  return cell;
}

export function buildPinch7(world, G, kit) {
  const C = world.C, PC = (id) => (C.pinch || []).find((p) => p.id === id);
  const { sb, tb, atlas } = kit, LW = kit.LW, X = (l) => world.X(l);
  const N = makeKit(world, kit), { box: B, board, sign, signZ } = N, bd = (name, bg, fg, lines, w = 68, h = lines.length > 1 ? 44 : 28) => { w *= 2; h *= 2; return atlas.add(name, w, h, (c) => { c.fillStyle = bg; c.fillRect(0, 0, w, h); c.strokeStyle = fg; c.lineWidth = 4; c.strokeRect(4, 4, w - 8, h - 8); lines.forEach((l, k) => text(c, l, w / 2, h * (k + 0.5) / lines.length + 1, h / lines.length * 0.62, fg, w - 8)); }); };   // 牌子贴图很小：图集快满了，全部塞进最后一行剩下的宽度里
  const F = (x0, x1, s0, s1, y, zone, col) => N.flat(x0, x1, s0, s1, y, zone, col);
  const D = world.pinch7 || (world.pinch7 = { smoke: [], G: null, n: 0, bar: null });
  const dyn = (key, fn) => { if (!D[key]) D[key] = fn(); return D[key]; };

  // 一个路锥、一块三角警示牌
  const cone = (x, s) => {
    B(x, 0.025, s, 0.44, 0.05, 0.44, Z.black, COL.black, 'bottom');
    N.cone(x, 0.05, -s, 0.18, 0.66, Z.paint, COL.signOrange, 6);
    sb.cylY(x, 0.27, -s, 0.108, 0.07, Z.trim, COL.flashWhite, 6); sb.cylY(x, 0.4, -s, 0.082, 0.05, Z.trim, COL.flashWhite, 6);
  };
  const warnTri = (x, s) => {
    const z = -s;
    for (const e of [-1, 1]) B(x + e * 0.26, 0.03, s, 0.05, 0.05, 0.5, Z.metal, COL.metal, 'bottom');
    B(x, 0.03, s - 0.24, 0.5, 0.05, 0.05, Z.metal, COL.metal, 'bottom'); B(x, 0.28, s - 0.02, 0.04, 0.5, 0.04, Z.metal, COL.metal, 'bottom');
    th(sb, [x - 0.42, 0.3, z], [x + 0.42, 0.3, z], [x, 1.04, z], Z.signal, COL.signRed, [0, 0, 1]);
    th(sb, [x - 0.29, 0.38, z + 0.012], [x + 0.29, 0.38, z + 0.012], [x, 0.9, z + 0.012], Z.trim, COL.flashWhite, [0, 0, 1]);
    th(sb, [x - 0.2, 0.42, z + 0.024], [x + 0.2, 0.42, z + 0.024], [x, 0.78, z + 0.024], Z.signal, COL.signRed, [0, 0, 1]);
    th(sb, [x - 0.13, 0.45, z + 0.036], [x + 0.13, 0.45, z + 0.036], [x, 0.7, z + 0.036], Z.trim, COL.flashWhite, [0, 0, 1]);
  };
  // 烟：几团不规则的灰团在 update 里上升、变大、左右飘
  const smokeSet = (key, x, y, z, size, rise, rate, n) => dyn('sm_' + key, () => {
    const g = new Builder();
    blob(g, 0, 0, 0, size, size * 0.85, size, Z.wall, [COL.p7smoke, COL.wall1], key.length * 7 + 3, 0.22);
    const geo = g.build(), puffs = [];
    for (let i = 0; i < n; i++) puffs.push(addMesh(world, geo, false));
    const s = { x, y, z, rise, rate, puffs }; D.smoke.push(s); return s;
  });
  // 一圈碎石渣
  const chips = (cx, cs, w, d, n, seed, lo, hi, xr, cols) => {
    for (let i = 0; i < n; i++) {
      const x = clamp(cx + (hs(seed, i, 51) - 0.5) * w, xr[0], xr[1]), s = cs + (hs(seed, i, 52) - 0.5) * d, r = lo + (hi - lo) * hs(seed, i, 53);
      blob(sb, x, r * 0.4, -s, r, r * 0.7, r * 0.9, Z.concrete, cols || [COL.p7rock, COL.concrete, COL.tunnelWall], seed * 100 + i, 0.35, 0.0, xr);
    }
  };

  // =====================================================================
  // 1. 抛锚的大货车（堵 2、3 道，口子 4 道）
  // =====================================================================
  {
    const P = PC('truck');
    if (P) {
      const cs = P.z + P.len / 2, b0 = P.block[0], b1 = P.block[P.block.length - 1], cx = (X(b0) + X(b1)) / 2, W = (b1 - b0 + 1) * LW;
      const Lt = 11, Wt = 2.5;
      let ang = 0.4;
      for (let a = 0.05; a < 1.2; a += 0.005) if (Lt * Math.sin(a) + Wt * Math.cos(a) >= W + 0.1) { ang = a; break; }
      const c = Math.cos(ang), sn = Math.sin(ang), loc = (u, v) => [cx + u * c + v * sn, cs - u * sn + v * c];
      const CAB = COL.truck3, CAB2 = COL.truckCab, TARP = COL.truck2, WOOD = COL.trunk, BLK = COL.black, MET = COL.metal;
      const T = M4(cx, 0, -cs, -ang);
      const Lb = (u, y, v, w, h, d, zone, col, skip) => sb.box(u, y, -v, w, h, d, zone, col, skip);
      const Lq = (a, b2, c2, d2, zone, col, h) => qh(sb, [a[0], a[1], -a[2]], [b2[0], b2[1], -b2[2]], [c2[0], c2[1], -c2[2]], [d2[0], d2[1], -d2[2]], zone, col, [h[0], h[1], -h[2]]);   // 点用 (u, y, v)，法线提示也用 (u, y, v)
      xf(sb, T, () => {
        // 底盘：两根纵梁、横梁、传动轴、油箱、气罐
        for (const e of [-1, 1]) Lb(e * 0.8, 0.95, -0.3, 0.2, 0.22, 10.4, Z.black, BLK);
        for (const v of [-5.2, -4.0, -2.8, -1.6, -0.3, 1.2, 2.8, 4.4]) Lb(0, 0.95, v, 1.7, 0.14, 0.14, Z.black, BLK);
        Lb(0, 0.8, 0.4, 0.14, 0.14, 4.4, Z.metal, MET);
        Lb(-1.18, 1.0, 0.7, 0.45, 0.55, 1.3, Z.metal, MET); for (const v of [0.3, 1.1]) Lb(-1.18, 1.0, v, 0.5, 0.58, 0.06, Z.black, BLK);
        // 货厢：木底板、侧板、立柱、篷布（盖顶、绑绳、扯开的一角）
        Lb(0, 1.17, -1.85, 2.5, 0.14, 7.4, Z.concrete, WOOD);
        for (const e of [-1, 1]) {
          Lb(e * 1.24, 1.55, -1.85, 0.06, 0.62, 7.4, Z.concrete, WOOD);
          for (const y of [1.4, 1.7]) Lb(e * 1.275, y, -1.85, 0.02, 0.03, 7.4, Z.ink, BLK);
          for (const v of [-5.4, -4.2, -3.0, -1.8, -0.6, 0.6, 1.7]) Lb(e * 1.27, 2.3, v, 0.09, 2.2, 0.12, Z.metal, MET);
        }
        Lb(0, 2.6, -1.85, 2.44, 1.4, 7.2, Z.paint, TARP, 'bottom');
        Lb(0, 3.42, -1.85, 2.1, 0.24, 7.0, Z.paint, TARP); Lb(0, 3.6, -1.85, 1.5, 0.14, 6.8, Z.paint, TARP);
        for (const v of [-5.0, -3.7, -2.4, -1.1, 0.2, 1.4]) { Lb(0, 3.69, v, 1.7, 0.03, 0.14, Z.ink, BLK); for (const e of [-1, 1]) Lb(e * 1.23, 2.75, v, 0.03, 1.2, 0.1, Z.ink, BLK); }
        for (const e of [-1, 1]) for (const v of [-4.6, -3.1, -1.6, -0.1]) Lq([e * 1.225, 1.95, v], [e * 1.225, 1.95, v + 0.7], [e * 1.225, 3.3, v + 1.3], [e * 1.225, 3.3, v + 0.6], Z.ink, BLK, [e, 0, 0]);   // 斜绑绳
        Lq([1.225, 3.3, 0.9], [1.225, 3.3, 1.7], [1.5, 2.2, 1.9], [1.35, 2.3, 0.8], Z.paint, TARP, [1, 0, 0]); Lq([1.225, 3.3, 0.9], [1.35, 2.3, 0.8], [1.5, 2.2, 1.9], [1.225, 3.3, 1.7], Z.paint, TARP, [1, 0, 0]);   // 扯开垂下来的一角篷布
        // 货厢尾：后挡板、后保险杠（红白反光条）、牌照、泥挡、爬梯
        Lb(0, 2.6, -5.5, 2.44, 1.4, 0.06, Z.paint, TARP); Lb(0, 1.55, -5.58, 2.5, 0.62, 0.08, Z.concrete, WOOD);
        Lb(0, 0.8, -5.7, 2.4, 0.22, 0.22, Z.black, BLK);
        for (let i = 0; i < 7; i++) Lb(-1.0 + i * 0.33, 0.8, -5.82, 0.28, 0.14, 0.02, Z.signal, i % 2 ? COL.flashWhite : COL.tailLight);
        for (const e of [-1, 1]) { Lb(e * 1.0, 1.4, -5.6, 0.24, 0.18, 0.06, Z.trim, COL.hazardOff); Lb(e * 0.95, 0.5, -5.4, 0.5, 0.55, 0.04, Z.black, BLK); }
        Lb(0, 1.0, -5.83, 0.52, 0.14, 0.02, Z.trim, COL.plate);
        for (const e of [-1, 1]) Lb(-0.75 + e * 0.2, 2.3, -5.6, 0.04, 2.3, 0.04, Z.metal, MET);
        for (let i = 0; i < 6; i++) Lb(-0.75, 1.4 + i * 0.4, -5.6, 0.44, 0.04, 0.04, Z.metal, MET);
        // 车轮：前一轴、后两轴（双胎）、轮毂、泥瓦
        const wheel = (u, v, w, r) => { sb.wheel(u, r, -v, r, w, Z.black, COL.tyre, 9); sb.wheel(u + Math.sign(u) * (w / 2 + 0.01), r, -v, r * 0.45, 0.04, Z.metal, COL.metal, 8); };
        for (const e of [-1, 1]) { wheel(e * 1.02, 4.6, 0.3, 0.52); for (const v of [-4.4, -3.2]) { wheel(e * 0.9, v, 0.26, 0.52); wheel(e * 1.22, v, 0.26, 0.52); } }
        for (const v of [4.6, -4.4, -3.2]) Lb(0, 0.52, v, 2.0, 0.13, 0.13, Z.metal, MET);
        for (const e of [-1, 1]) { Lb(e * 1.12, 1.18, 4.6, 0.5, 0.08, 1.3, Z.paint, CAB); Lb(e * 1.4, 0.68, -3.8, 0.04, 0.5, 2.6, Z.metal, MET); }
        // 驾驶室：车身、顶、遮阳板、挡风玻璃、侧窗、门缝、把手、踏板、后视镜、排气管
        Lb(0, 2.05, 2.95, 2.4, 1.9, 1.9, Z.paint, CAB, 'bottom'); Lb(0, 3.08, 2.95, 2.3, 0.14, 2.0, Z.paint, CAB2); Lb(0, 3.0, 3.98, 2.34, 0.08, 0.3, Z.paint, CAB2);
        Lq([-0.98, 2.0, 3.905], [0.98, 2.0, 3.905], [0.98, 2.88, 3.905], [-0.98, 2.88, 3.905], Z.glass, COL.glass, [0, 0, 1]);
        Lb(0, 2.44, 3.915, 0.05, 0.9, 0.03, Z.black, BLK); Lb(0, 2.92, 3.915, 2.0, 0.07, 0.03, Z.black, BLK); Lb(0, 1.96, 3.915, 2.0, 0.07, 0.03, Z.black, BLK);
        for (const e of [-1, 1]) {
          Lq([e * 1.205, 2.1, 2.2], [e * 1.205, 2.1, 3.7], [e * 1.205, 2.86, 3.7], [e * 1.205, 2.86, 2.2], Z.glass, COL.glass, [e, 0, 0]);
          Lb(e * 1.21, 2.5, 2.95, 0.02, 0.8, 0.05, Z.black, BLK); Lb(e * 1.215, 1.7, 3.3, 0.04, 0.05, 0.28, Z.metal, MET);
          Lb(e * 1.21, 1.52, 2.95, 0.02, 0.1, 1.9, Z.trim, COL.trim); Lb(e * 1.21, 1.35, 2.95, 0.02, 0.05, 1.9, Z.mark, COL.markOrange);
          for (const v of [2.1, 3.8]) Lb(e * 1.21, 1.9, v, 0.02, 1.9, 0.03, Z.ink, BLK);
          for (const y of [0.8, 1.0]) Lb(e * 1.28, y, 3.4, 0.3, 0.06, 0.55, Z.metal, MET);
          Lb(e * 1.42, 2.56, 3.7, 0.4, 0.04, 0.04, Z.metal, MET); Lb(e * 1.58, 2.5, 3.7, 0.1, 0.46, 0.22, Z.black, BLK); Lb(e * 1.64, 2.5, 3.7, 0.02, 0.38, 0.16, Z.glass, COL.glass);
        }
        sb.cylY(1.15, 1.2, -1.9, 0.09, 2.9, Z.metal, MET, 8); sb.cylY(1.15, 4.1, -1.9, 0.11, 0.1, Z.black, BLK, 8); Lb(1.15, 1.9, 2.1, 0.1, 0.1, 0.18, Z.metal, MET);
        Lb(0.5, 3.24, 2.9, 0.6, 0.12, 0.4, Z.trim, COL.hazardOff);
        // 发动机舱：前脸、格栅、大灯、保险杠、挡泥板、发动机、水箱、风扇、电瓶
        Lb(0, 1.6, 5.45, 2.0, 1.0, 0.14, Z.metal, MET);
        for (let i = -3; i <= 2; i++) Lb(i * 0.3 + 0.15, 1.6, 5.54, 0.07, 0.8, 0.04, Z.black, BLK);
        for (const y of [1.35, 1.85]) Lb(0, y, 5.56, 1.9, 0.05, 0.03, Z.black, BLK);
        for (const e of [-1, 1]) { Lb(e * 0.82, 2.05, 5.55, 0.38, 0.22, 0.06, Z.trim, COL.headLight); Lb(e * 0.82, 1.62, 5.55, 0.38, 0.1, 0.06, Z.trim, COL.hazardOff); Lb(e * 1.0, 1.6, 4.7, 0.1, 0.9, 1.6, Z.paint, CAB); Lb(e * 0.55, 0.95, 5.85, 0.1, 0.14, 0.3, Z.metal, MET); }
        Lb(0, 0.95, 5.68, 2.4, 0.3, 0.26, Z.black, BLK); Lb(0, 1.13, 5.75, 2.3, 0.06, 0.08, Z.metal, MET);
        Lb(0, 1.1, 4.7, 2.0, 0.1, 1.6, Z.black, BLK);
        Lb(0, 1.5, 4.55, 0.9, 0.55, 1.0, Z.metal, COL.tunnelWall); Lb(0, 1.82, 4.55, 0.7, 0.12, 0.9, Z.black, BLK);
        for (let i = 0; i < 4; i++) sb.cylY(-0.3 + i * 0.2, 1.88, -4.45, 0.045, 0.22, Z.metal, MET, 6);
        Lb(0, 1.6, 5.15, 1.6, 0.9, 0.16, Z.metal, COL.concrete); for (let i = -3; i <= 3; i++) Lb(i * 0.22, 1.6, 5.06, 0.03, 0.82, 0.04, Z.black, BLK);
        Lb(0, 1.55, 4.95, 0.08, 0.7, 0.7, Z.black, BLK);
        Lb(0.8, 1.35, 4.2, 0.3, 0.25, 0.4, Z.black, BLK); Lb(0.8, 1.5, 4.2, 0.1, 0.06, 0.1, Z.signal, COL.signRed);
        Lq([-0.9, 1.7, 4.0], [-0.6, 1.9, 4.5], [-0.55, 1.9, 4.5], [-0.85, 1.7, 4.0], Z.black, BLK, [0, 1, 0]);
        limb(sb, [-0.45, 1.75, -4.2], [0.3, 2.0, -4.9], 0.05, 0.05, 5, Z.black, BLK);   // 水管
        limb(sb, [0.5, 1.75, -4.1], [0.3, 1.45, -5.0], 0.05, 0.05, 5, Z.black, BLK);
        blob(sb, 0, 1.96, -4.55, 0.5, 0.06, 0.5, Z.ink, [COL.p7soot], 11, 0.2);   // 发动机上的烟熏
        // 掀开的盖：铰在驾驶室一侧，转到几乎立起来；撑杆、内衬
        xf(sb, M4(0, 2.1, -3.97, 0, 1.2), () => {
          sb.box(0, 0.04, -0.8, 2.0, 0.08, 1.6, Z.paint, CAB);
          for (const e of [-1, 0, 1]) sb.box(e * 0.6, -0.04, -0.8, 0.08, 0.08, 1.5, Z.black, BLK);
          sb.box(0, 0.09, -0.8, 0.5, 0.02, 1.4, Z.mark, COL.markOrange);
        });
        Lb(0.7, 2.75, 4.85, 0.05, 1.3, 0.05, Z.metal, MET);
      });
      // 车下的水渍 / 机油、刹车痕
      xf(sb, T, () => { blob(sb, 0.2, 0, -4.6, 1.3, 0.012, 0.9, Z.ink, [COL.p7soot], 21, 0.25, 0.0); blob(sb, -0.7, 0, -6.1, 0.7, 0.012, 0.5, Z.ink, [COL.p7soot], 22, 0.3, 0.0); });
      for (const e of [-0.8, 0.8]) strip(sb, (q) => 0.2 + e + (q - (cs - 30)) * 0.012, cs - 30, cs - 6.5, 0.24, 0.016, Z.ink, COL.p7soot, 10);
      // 掉出来的货：木箱、纸箱、油桶，都在 2、3 道范围里（x 不出 -2.0 ~ 5.4）
      const crate = (x, s, ang, w, h, d, k) => xf(sb, M4(x, 0, -s, ang), () => {
        sb.box(0, h / 2, 0, w, h, d, Z.concrete, WOOD, 'bottom');
        for (const [ex, ez] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) sb.box(ex * (w / 2), h / 2, ez * (d / 2), 0.08, h + 0.02, 0.08, Z.concrete, COL.wall2);
        sb.box(0, h + 0.02, 0, w - 0.1, 0.04, 0.1, Z.concrete, COL.wall2); sb.box(0, h + 0.02, 0.3, w - 0.1, 0.04, 0.1, Z.concrete, COL.wall2);
        for (const y of [h * 0.3, h * 0.7]) sb.box(0, y, d / 2 + 0.005, w - 0.1, 0.06, 0.02, Z.ink, BLK);
        sb.box(0, h * 0.5, d / 2 + 0.01, w * 0.5, 0.04, 0.02, Z.ink, BLK);
      });
      crate(-0.2, 514.8, 0.4, 1.1, 0.9, 1.0, 1); crate(1.3, 516.6, -0.3, 1.0, 0.8, 0.9, 2); crate(3.6, 517.6, 0.9, 0.9, 0.9, 0.9, 3); crate(0.9, 515.4, 1.2, 0.8, 0.45, 0.8, 4);
      crate(4.6, 523.6, 0.5, 0.7, 0.6, 0.7, 5);
      for (let i = 0; i < 7; i++) { const x = rnd(7, i, -1.5, 4.8), s = rnd(7, i + 9, 512, 520); xf(sb, M4(x, 0, -s, rnd(7, i + 30, 0, 3)), () => { sb.box(0, 0.18, 0, 0.5, 0.36, 0.4, Z.paint, COL.wall4); sb.box(0, 0.19, 0, 0.52, 0.04, 0.1, Z.ink, COL.tyre); sb.box(0, 0.37, 0, 0.5, 0.01, 0.02, Z.ink, BLK); }); }
      for (const [x, s, k] of [[2.4, 513.6, 1], [4.4, 519.8, 2], [-1.3, 518.4, 3]]) {   // 倒着的油桶
        xf(sb, M4(x, 0.3, -s, k * 1.3, 0, 1.5708), () => {
          sb.cylY(0, -0.45, 0, 0.3, 0.9, Z.paint, COL.signBlue, 9); for (const y of [-0.25, 0.25]) sb.cylY(0, y - 0.02, 0, 0.31, 0.05, Z.black, BLK, 9);
          sb.cylY(0, 0.45, 0, 0.2, 0.03, Z.metal, MET, 8);
        });
      }
      blob(sb, 1.6, 0.0, -513.0, 1.1, 0.012, 0.8, Z.ink, [COL.p7soot], 23, 0.3, 0.0);   // 货箱底下洇出来的油
      // 双闪灯：静态的暗灯在车上，亮的是动态网格；烟从翻开的盖里冒出来
      dyn('truckLamp', () => {
        const g = new Builder(), at = [[-1.0, 1.4, -5.64], [1.0, 1.4, -5.64], [-0.82, 1.62, 5.58], [0.82, 1.62, 5.58], [-1.08, 3.24, 2.9], [1.08, 3.24, 2.9]];
        for (const [u, y, v] of at) g.box(u, y, -v, 0.3, 0.2, 0.08, Z.signal, COL.hazardOn);
        const m = addMesh(world, g.build(), false); m.position.set(cx, 0, -cs); m.rotation.y = -ang; return m;
      });
      const [hx, hz] = loc(0, 4.55);
      smokeSet('truck', hx, 2.3, -hz, 0.5, 4.2, 0.28, 5);
      for (let i = 0; i < 2; i++) smokeSet('truck' + i, hx + 0.3, 2.3, -hz, 0.3, 3.0, 0.4 + i * 0.1, 3);
      // 提示牌：60 米、30 米
      gantry7(world, kit, N, 'truckA', [['前方事故', 2.4]], K.yellow, K.black, P.z - 110, { ppm: 7 }); gantry7(world, kit, N, 'truckB', [['靠右慢行', 2.4]], K.yellow, K.black, P.z - 45, { ppm: 7 });
      // 车后的三角牌、路锥：一排三角牌，路锥从远处斜着收向右边
      [[-0.6, P.z - 8.5], [0.8, P.z - 16], [2.2, P.z - 24]].forEach(([x, s]) => warnTri(x, s));
      for (let i = 0; i < 8; i++) cone(-1.0 + i * 0.7 + (i % 2) * 0.1, P.z - 3.5 - (i % 3) * 0.2);   // 贴着货车尾巴的一排
      for (let i = 0; i < 6; i++) cone(clamp(-1.2 + i * 1.0, -1.4, 5.0), P.z - 36 + i * 4.2);   // 远处斜着收的
      cone(4.3, P.z - 5.5); cone(5.0, P.z - 10); cone(5.0, P.z + P.len + 1.2); cone(3.2, P.z + P.len + 3);
      // 口子外侧的挡墙：墙面上一长条一长条的剐痕、蹭上去的红漆和黄漆
      const wx = 9.1, w0 = P.z - 18, w1 = P.z + P.len + 14;
      for (let s = w0; s < w1; s += 4) {
        B(wx, 0.3, s + 2, 0.7, 0.6, 4.02, Z.concrete, COL.concrete, 'bottom'); B(wx - 0.02, 0.9, s + 2, 0.46, 0.7, 4.02, Z.concrete, COL.curb, 'bottom'); B(wx - 0.02, 1.27, s + 2, 0.56, 0.06, 4.02, Z.concrete, COL.tunnelWall);
        B(wx - 0.3, 0.62, s, 0.02, 0.06, 0.2, Z.signal, (s / 4) % 2 ? COL.lampYelOn : COL.flashWhite);
      }
      const xs = wx - 0.265, face = (s0, y0, s1, y1, h, zone, col) => qh(sb, [xs - 0.005, y0 - h / 2, -s0], [xs - 0.005, y0 - h / 2, -s1], [xs - 0.005, y1 + h / 2, -s1], [xs - 0.005, y1 + h / 2, -s0], zone, col, [-1, 0, 0]);
      for (const [a, b, ya, yb, h, col] of [[2, 14, 0.5, 0.58, 0.06, COL.p7soot], [4, 12, 0.7, 0.64, 0.05, COL.p7soot], [5, 15, 0.86, 0.9, 0.05, COL.p7soot], [8, 17, 0.57, 0.5, 0.04, COL.p7soot], [0, 7, 0.4, 0.46, 0.05, COL.p7soot], [10, 19, 0.8, 0.88, 0.04, COL.p7soot]]) face(P.z + a, ya, P.z + b, yb, h, Z.ink, col);
      face(P.z + 3, 0.66, P.z + 9, 0.7, 0.07, Z.paint, COL.truck3); face(P.z + 6, 0.8, P.z + 11, 0.77, 0.04, Z.paint, COL.markYellow); face(P.z + 9, 0.6, P.z + 14, 0.55, 0.05, Z.paint, COL.truck3);
      for (const [s, y, r] of [[P.z + 5, 0.75, 0.09], [P.z + 9.5, 0.65, 0.12], [P.z + 13, 0.8, 0.08]]) blob(sb, xs, y, -s, 0.05, r, r * 1.3, Z.ink, [COL.p7soot], Math.floor(s), 0.3);   // 蹭掉的坑
    }
  }

  // =====================================================================
  // 2. 落石（堵 2、3 道，口子 4 道）
  // =====================================================================
  {
    const P = PC('rock');
    if (P) {
      const s0 = P.z, XR = [X(P.block[0]) - LW / 2 - 0.25, X(P.block[P.block.length - 1]) + LW / 2 + 0.3];   // 口子这边最多伸出 0.3 米
      const RC = [COL.p7rock, COL.concrete, COL.tunnelWall];
      // 大、中、小三级
      const big = [[0.4, s0 + 9.5, 2.1, 1.9, 2.0], [3.3, s0 + 13.0, 1.8, 1.55, 1.6], [1.5, s0 + 4.6, 1.7, 1.3, 1.6], [4.7, s0 + 7.4, 1.3, 1.15, 1.25], [-0.3, s0 + 14.6, 1.4, 1.2, 1.3], [1.8, s0 + 16.2, 1.5, 1.0, 1.1], [3.4, s0 + 2.6, 1.0, 0.8, 1.0]];
      const top = [1.3, s0 + 10.2, 1.4, 1.2, 1.3, 3.1];   // 压在最大那块上面的
      const heights = [];
      big.forEach(([x, s, rx, ry, rz], i) => { blob(sb, x, ry * 0.62, -s, rx, ry, rz, Z.concrete, RC, 300 + i, 0.3, 0.0, XR); heights.push([x, s, rx, rz, ry * 0.62, ry]); });
      blob(sb, top[0], top[5], -top[1], top[2], top[3], top[4], Z.concrete, RC, 311, 0.28, null, XR); heights.push([top[0], top[1], top[2], top[4], top[5], top[3]]);
      for (let i = 0; i < 14; i++) {   // 中的
        const x = rnd(31, i, -1.2, 4.9), s = rnd(32, i, s0 + 1.5, s0 + 16.5), r = rnd(33, i, 0.6, 1.05);
        blob(sb, x, r * 0.5, -s, r, r * 0.8, r * 0.9, Z.concrete, RC, 320 + i, 0.32, 0.0, XR); heights.push([x, s, r, r * 0.9, r * 0.5, r * 0.8]);
      }
      chips(1.7, s0 + 8, 7.0, 17, 26, 41, 0.22, 0.5, XR);   // 小的
      chips(1.7, s0 + 8, 7.2, 21, 34, 42, 0.07, 0.19, XR);   // 碎渣
      chips(1.7, s0 - 4.5, 6.6, 8, 20, 43, 0.05, 0.14, [-1.5, 5.0]);   // 滚到前面的
      // 路面上的灰土
      for (let i = 0; i < 6; i++) { const x = rnd(34, i, -0.8, 4.0), s = rnd(35, i, s0 - 5, s0 + 15); blob(sb, x, 0.0, -s, rnd(36, i, 0.9, 1.6), 0.014, rnd(37, i, 0.7, 1.3), Z.concrete, [COL.p7rubble], 340 + i, 0.3, 0.0, XR); }
      // 山上滚下来的路径：路外的泥痕和几块路外的石头
      for (let i = 0; i < 5; i++) blob(sb, rnd(38, i, 9.6, 14), 0.17, -rnd(39, i, s0 + 5, s0 + 17), rnd(40, i, 1.4, 2.4), 0.014, rnd(44, i, 1.0, 1.8), Z.ground, [COL.p7dirt], 350 + i, 0.3, 0.17);
      for (let i = 0; i < 8; i++) { const r = rnd(45, i, 0.3, 0.8); blob(sb, rnd(46, i, 9.2, 13.8), 0.17 + r * 0.4, -rnd(47, i, s0 + 1, s0 + 18), r, r * 0.75, r * 0.9, Z.concrete, RC, 360 + i, 0.32, 0.17); }
      // 压在石头上的防护网：顺着石头的高度铺（两个方向的钢绳）
      const H = (x, s) => { let h = 0; for (const [cx, cs, rx, rz, cy, ry] of heights) { const d = ((x - cx) / (rx * 0.95)) ** 2 + ((s - cs) / (rz * 0.95)) ** 2; if (d < 1) h = Math.max(h, cy + ry * 0.92 * Math.sqrt(1 - d)); } return h; };
      const gx0 = 0.0, gx1 = 4.6, gs0 = s0 + 6.0, gs1 = s0 + 15.0, nx = 7, ns = 7;
      const pt = (i, j) => { const x = gx0 + (gx1 - gx0) * i / nx, s = gs0 + (gs1 - gs0) * j / ns; return [x, Math.max(0.05, H(x, s) + 0.07), -s]; };
      const wire = (a, b) => { qh(sb, [a[0], a[1] - 0.012, a[2]], [b[0], b[1] - 0.012, b[2]], [b[0], b[1] + 0.012, b[2]], [a[0], a[1] + 0.012, a[2]], Z.metal, COL.metal, [1, 0, 1]); qh(sb, [a[0] - 0.015, a[1], a[2]], [b[0] - 0.015, b[1], b[2]], [b[0] + 0.015, b[1], b[2]], [a[0] + 0.015, a[1], a[2]], Z.metal, COL.metal, UP); };
      const BLK = COL.black;
      for (let j = 0; j <= ns; j++) for (let i = 0; i < nx; i++) if ((i + j) % 4 !== 3) wire(pt(i, j), pt(i + 1, j));
      for (let i = 0; i <= nx; i++) for (let j = 0; j < ns; j++) if ((i * 2 + j) % 5 !== 4) wire(pt(i, j), pt(i, j + 1));
      for (let i = 0; i <= nx; i += 3) { const p = pt(i, 0); B(p[0], p[1], -p[2], 0.14, 0.14, 0.14, Z.metal, COL.metal); }
      // 立柱：一排还立着的（网挂在上面一段，断口在中间）、被砸断的、倒在路外的
      const px = 9.6, post = (s, h, lean) => { xf(sb, M4(px, 0.17, -s, 0, 0, lean), () => { sb.box(0, h / 2, 0, 0.12, h, 0.12, Z.metal, COL.metal, 'bottom'); sb.box(0, 0.12, 0, 0.4, 0.24, 0.4, Z.concrete, COL.concrete); sb.box(0.0, h - 0.08, 0, 0.3, 0.08, 0.08, Z.metal, COL.metal); }); };
      [s0 - 5, s0 - 1, s0 + 3].forEach((s) => post(s, 2.4, 0));
      for (const [a, b] of [[s0 - 5, s0 - 1], [s0 - 1, s0 + 3]]) for (let k = 0; k < 6; k++) {   // 横拉的钢绳（中间下垂）
        const y = 0.5 + k * 0.38; for (let q = 0; q < 4; q++) { const sa = a + (b - a) * q / 4, sb2 = a + (b - a) * (q + 1) / 4, dip = (u) => 0.12 * Math.sin(u * Math.PI) * (b === s0 + 3 ? 2.2 : 1); wire([px - 0.02, y + 0.17 - dip(q / 4), -sa], [px - 0.02, y + 0.17 - dip((q + 1) / 4), -sb2]); }
      }
      for (let q = 0; q <= 8; q++) { const s = s0 - 5 + q * 0.5 + (q > 4 ? 0.5 : 0); wire([px - 0.02, 0.6, -s], [px - 0.02, 2.4 - (q > 4 ? 0.2 + q * 0.04 : 0), -s]); }
      post(s0 + 7, 0.8, 0); blob(sb, px, 0.95, -(s0 + 7), 0.1, 0.14, 0.1, Z.metal, [COL.tunnelWall], 71, 0.35);   // 砸断的桩：留一截茬
      xf(sb, M4(10.3, 0.2, -(s0 + 9.5), 1.25, 0, 0.12), () => { sb.box(0, 0, 0, 0.12, 0.12, 2.3, Z.metal, COL.metal); sb.box(0.0, 0.0, 1.0, 0.4, 0.06, 0.4, Z.concrete, COL.concrete); });   // 倒在路外的桩
      xf(sb, M4(10.9, 0.19, -(s0 + 12.4), 0.4, 0, 0.08), () => { sb.box(0, 0, 0, 0.12, 0.12, 1.5, Z.metal, COL.metal); });
      for (let i = 0; i < 6; i++) { const a = [9.4 + i * 0.18, 0.2, -(s0 + 6.4 + i * 0.5)], b = [9.6 + i * 0.5, 0.2, -(s0 + 7.6 + i * 0.9)]; wire(a, b); }   // 拖在地上的钢绳头
      // 倒下的警示牌：杆躺着，牌面斜靠在石头上
      const cellR = bd('p7rockf', K.yellow, K.black, ['前方落石', '谨慎驾驶'], 48, 32), sx = 9.5, ss = s0 - 2.8;
      xf(sb, M4(sx - 1.1, 0.19, -ss - 0.2, 0.3, 0, 0.05), () => { sb.box(0, 0, 0, 2.2, 0.1, 0.1, Z.metal, COL.metal); sb.box(0.9, -0.1, 0, 0.5, 0.18, 0.5, Z.concrete, COL.concrete); });
      const y0 = 0.2, y1 = 0.95, zn = -ss + 0.5, zf = -ss - 0.5, x0 = sx - 0.2, x1 = sx + 1.3;
      tb.quad([x0, y0, zn], [x1, y0, zn], [x1, y1, zf], [x0, y1, zf], Z.signFace, COL.signWhite, [cellR.u0, cellR.v0, cellR.u1, cellR.v0, cellR.u1, cellR.v1, cellR.u0, cellR.v1]);
      qh(sb, [x0, y0 - 0.02, zn - 0.01], [x0, y1 - 0.02, zf - 0.01], [x1, y1 - 0.02, zf - 0.01], [x1, y0 - 0.02, zn - 0.01], Z.metal, COL.metal, [0, -1, 0]);
      blob(sb, sx + 0.55, 0.45, -(ss - 1.0), 0.6, 0.5, 0.5, Z.concrete, RC, 372, 0.3, 0.17);
      // 提示牌：远处
      gantry7(world, kit, N, 'rock', [['前方落石', 2.4]], K.yellow, K.black, s0 - 95, { ppm: 7 });
    }
  }

  // =====================================================================
  // 3. 限高杆门架
  // =====================================================================
  {
    const P = PC('bar');
    if (P) {
      const s = P.z + P.len / 2, xl = -1.8, xr = X(4) + LW / 2 + 0.4, yH = 3.3, yU = 1.45, hb = 0.36;
      const YEL = COL.markYellow, BLK = COL.black;
      // 门架：两根立柱（黄黑相间）、柱脚、顶梁、斜撑、顶上的警示灯座
      for (const x of [xl, xr]) {
        B(x, 1.75, s, 0.26, 3.5, 0.26, Z.paint, YEL, 'bottom');
        for (let i = 0; i < 6; i++) B(x, 0.4 + i * 0.6, s, 0.272, 0.3, 0.272, Z.black, BLK, 'top,bottom');
        B(x, 0.14, s, 0.4, 0.28, 0.4, Z.concrete, COL.concrete, 'bottom'); B(x, 0.32, s, 0.34, 0.08, 0.34, Z.metal, COL.metal);
        for (const [ex, ez] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B(x + ex * 0.15, 0.4, s + ez * 0.15, 0.05, 0.1, 0.05, Z.metal, COL.metal);
        B(x, 3.62, s, 0.3, 0.2, 0.3, Z.metal, COL.metal);
      }
      B((xl + xr) / 2, yH + 0.14, s, xr - xl, 0.28, 0.3, Z.paint, YEL);
      for (let i = 0; i < 14; i++) B(xl + 0.4 + i * (xr - xl - 0.8) / 13, yH + 0.14, s, 0.5 * (xr - xl) / 14, 0.285, 0.31, Z.black, BLK, 'back,front');
      for (const [x, d] of [[xl + 0.13, 1], [xr - 0.13, -1]]) xf(sb, M4(x + d * 0.5, 2.75, -s, 0, 0, -d * 0.78), () => sb.box(0, 0, 0, 0.1, 1.15, 0.1, Z.metal, COL.metal));
      for (const x of [xl, xr]) { B(x, 3.8, s, 0.18, 0.14, 0.18, Z.signal, COL.hazardOff); }
      // 链子挂的牌子：两根短链挂在顶梁上，牌子在横梁上方，不会碰到车顶
      const cellH = bd('p7bar', K.yellow, K.black, ['限高', '1.4 米']), cx = (xl + xr) / 2;
      for (const e of [-0.7, 0.7]) for (let i = 0; i < 4; i++) B(cx + e, 3.2 - i * 0.1, s - 0.18, i % 2 ? 0.07 : 0.02, 0.1, i % 2 ? 0.02 : 0.07, Z.black, BLK);
      B(cx, 2.4, s - 0.18, 1.7, 0.78, 0.06, Z.metal, COL.metal); signZ(cellH, cx, 2.4, s - 0.22, 1.6, 0.7);
      for (const e of [-0.7, 0.7]) B(cx + e, 2.82, s - 0.18, 0.06, 0.06, 0.06, Z.metal, COL.metal);
      // 路面：横向的减速震荡线、门架下的黄线
      for (let i = 0; i < 6; i++) F(xl + 0.2, xr - 0.4, P.z - 20 + i * 2.6, P.z - 19.55 + i * 2.6, 0.02, Z.mark, COL.markYellow);
      F(xl, xr, s - 0.2, s + 0.2, 0.02, Z.mark, COL.markYellow);
      // 提示牌：100 米、40 米
      gantry7(world, kit, N, 'bar', [['限高1.4米', 3.3]], K.yellow, K.black, P.z - 100, { ppm: 12, x: 0.6 });
      // 动态：横梁带链子，绕顶梁摆
      dyn('barBeam', () => {
        const g = new Builder(), x0 = xl + 0.2, x1 = xr - 0.2, w = x1 - x0, y0 = yU - yH, y1 = y0 + hb;
        g.box((x0 + x1) / 2, (y0 + y1) / 2, 0, w, hb, 0.3, Z.paint, YEL);
        const n = Math.round(w / 0.62);
        for (let i = 0; i < n; i++) {   // 斜纹
          const a = x0 + i * w / n, b = a + w / n * 0.5, sk = 0.2;
          qh(g, [a, y0, 0.153], [b, y0, 0.153], [b + sk, y1, 0.153], [a + sk, y1, 0.153], Z.black, BLK, [0, 0, 1]);
          qh(g, [a, y1 + 0.003, 0.15], [b, y1 + 0.003, 0.15], [b, y1 + 0.003, -0.15], [a, y1 + 0.003, -0.15], Z.black, BLK, UP);
        }
        for (const e of [x0, x1]) g.box(e, (y0 + y1) / 2, 0, 0.06, hb + 0.04, 0.34, Z.black, BLK);
        for (let i = 0; i < 7; i++) g.box(x0 + (i + 0.5) * w / 7, y0 - 0.004, 0, w / 14, 0.01, 0.3, Z.signal, i % 2 ? COL.signRed : COL.flashWhite);
        for (const cxx of [x0 + 0.5, (x0 + x1) / 2, x1 - 0.5]) {
          for (let i = 0; i < 9; i++) g.box(cxx, -0.1 - i * 0.16, 0, i % 2 ? 0.08 : 0.025, 0.17, i % 2 ? 0.025 : 0.08, Z.black, BLK);
          g.box(cxx, y1 + 0.02, 0, 0.18, 0.06, 0.18, Z.metal, COL.metal);
        }
        const m = addMesh(world, g.build(), true); m.position.set(0, yH, -s); return m;
      });
      dyn('barLamp', () => { const g = new Builder(); for (const x of [xl, xr]) g.box(x, 3.8, 0, 0.26, 0.2, 0.26, Z.signal, COL.hazardOn); const m = addMesh(world, g.build(), false); m.position.set(0, 0, -s); return m; });
    }
  }

  // =====================================================================
  // 4. 长下坡：牌子、刹车痕、路边的刹车片和碎轮胎皮
  // =====================================================================
  {
    const P = PC('slope');
    if (P) {
      const s0 = P.z, s1 = P.z + P.len;
      [[s0 - 45, '连续下坡', K.yellow, K.black], [s0 + 20, '低挡慢行', K.yellow, K.black], [s0 + 85, '禁止空挡', K.yellow, K.black], [s0 + 140, '刹车过热', K.yellow, K.black]]
        .forEach(([s, tx, bg, fg], k) => gantry7(world, kit, N, 'slope' + k, [[tx, k < 3 ? 3.3 : 2.4]], bg, fg, s, { ppm: k < 3 ? 12 : 8 }));
      // 路面上的焦黑长刹车痕：三条路线，每条一对
      const skid = (xA, xB, sa, sb2, off, k) => {
        const xAt = (s) => xA + (xB - xA) * ((s - sa) / (sb2 - sa)) + 0.18 * Math.sin((s - sa) * 0.11 + k);
        for (const e of [-off, off]) {
          let a = sa + hs(k, e * 7, 81) * 3;
          while (a < sb2 - 2) { const l = 6 + hs(k, Math.floor(a), 82) * 14, b = Math.min(sb2, a + l); strip(sb, (s) => xAt(s) + e, a, b, 0.26 + 0.1 * hs(k, Math.floor(a), 83), 0.018, Z.ink, COL.p7soot, Math.max(2, Math.round((b - a) / 2.5))); a = b + (hs(k, Math.floor(a), 84) < 0.4 ? 1.5 : 0.0); }
        }
      };
      skid(3.1, 4.5, s0 + 38, s0 + 118, 0.8, 1); skid(0.2, 1.4, s0 + 78, s0 + 160, 0.78, 2); skid(3.6, 6.3, s0 + 130, s0 + 218, 0.82, 3);
      for (const [x, s, r] of [[4.5, s0 + 119, 1.2], [1.4, s0 + 161, 1.0], [6.3, s0 + 219, 1.4]]) blob(sb, x, 0, -s, r, 0.012, r * 0.8, Z.ink, [COL.p7soot], Math.floor(s), 0.3, 0.0);   // 痕的尽头一团烧焦的
      // 路边的堆：刹车片、碎轮胎皮、轮胎碎圈、油渍
      const pile = (cx, cs, k) => {
        blob(sb, cx, 0.17, -cs, 1.3, 0.012, 0.95, Z.ink, [COL.p7soot], 500 + k, 0.3, 0.17);
        for (let i = 0; i < 9; i++) {
          const x = cx + (hs(k, i, 85) - 0.5) * 1.8, s = cs + (hs(k, i, 86) - 0.5) * 1.5, a = hs(k, i, 87) * 3.14, y = 0.17 + (i > 6 ? 0.05 : 0);
          xf(sb, M4(x, y, -s, a), () => { sb.box(0, 0.02, 0, 0.3, 0.04, 0.14, Z.metal, COL.metal); sb.box(0, 0.05, 0, 0.26, 0.04, 0.12, Z.black, COL.black); sb.box(0.0, 0.03, 0, 0.04, 0.05, 0.14, Z.ink, COL.p7soot); });
        }
        for (let i = 0; i < 4; i++) {   // 撕下来的胎皮：一条一条拐弯的
          const x = cx + (hs(k, i, 88) - 0.5) * 2.2, s = cs + (hs(k, i, 89) - 0.5) * 1.6, a = hs(k, i + 4, 87) * 6.28, l = 0.8 + hs(k, i, 90) * 1.0;
          const p0 = [x, 0.2, -s], p1 = [x + Math.cos(a) * l * 0.5, 0.2, -s - Math.sin(a) * l * 0.5], p2 = [p1[0] + Math.cos(a + 0.7) * l * 0.5, 0.2, p1[2] - Math.sin(a + 0.7) * l * 0.5];
          for (const [u, v] of [[p0, p1], [p1, p2]]) { const d = nrm([v[0] - u[0], 0, v[2] - u[2]]), pw = [-d[2] * 0.07, 0, d[0] * 0.07]; qh(sb, [u[0] - pw[0], 0.2, u[2] - pw[2]], [u[0] + pw[0], 0.2, u[2] + pw[2]], [v[0] + pw[0], 0.2, v[2] + pw[2]], [v[0] - pw[0], 0.2, v[2] - pw[2]], Z.black, COL.tyre, UP); }
        }
        for (let i = 0; i < 2; i++) {   // 一段轮胎圈（半个圆，用短盒子拼）
          const x = cx + (i ? 1.1 : -0.9), s = cs + (i ? -0.7 : 0.6), a0 = hs(k, i, 91) * 3;
          for (let j = 0; j < 7; j++) { const a = a0 + j * 0.45, px = x + Math.cos(a) * 0.5, pz = -s - Math.sin(a) * 0.5; xf(sb, M4(px, 0.24, pz, a + 1.5708), () => sb.box(0, 0, 0, 0.34, 0.14, 0.16, Z.black, COL.tyre)); }
        }
      };
      [[9.8, s0 + 36], [10.2, s0 + 112], [9.6, s0 + 196]].forEach(([x, s], k) => pile(x, s, k));
      // 路肩上也掉了几片
      for (let i = 0; i < 14; i++) { const x = rnd(92, i, 8.7, 9.6), s = rnd(93, i, s0 + 20, s1 - 10); xf(sb, M4(x, 0.17, -s, rnd(94, i, 0, 3)), () => { sb.box(0, 0.02, 0, 0.28, 0.04, 0.13, Z.metal, COL.metal); sb.box(0, 0.05, 0, 0.24, 0.04, 0.11, Z.black, COL.black); }); }
      // 路边烧着烟的碎胎堆：一点点烟
      smokeSet('slope', 10.2, 0.5, -(s0 + 112), 0.22, 2.2, 0.35, 3);
      // 路边一块被烧黑的挡墙段
      for (let i = 0; i < 4; i++) blob(sb, 9.2 + i * 0.1, 0.17, -(s0 + 190 + i * 3), 0.02, 0.5, 1.2, Z.ink, [COL.p7soot], 520 + i, 0.2, 0.17);
    }
  }

  // =====================================================================
  // 5. 窄桥（只有 1、2 道能走）
  // =====================================================================
  {
    const P = PC('bridge');
    if (P) {
      const nw = (C.narrow || []).find((n) => n.a === P.z) || { lo: 1, hi: 2 }, s0 = P.z, s1 = P.z + P.len, len = P.len, sm = (s0 + s1) / 2;
      const xA = X(nw.lo) - LW / 2 - 0.2, xB = X(nw.hi) + LW / 2 + 0.2;   // 左 / 右桥栏的内侧面
      const side = (sd) => {
        const xi = sd > 0 ? xB : xA, xc = xi + sd * 0.3, xp = xi + sd * 0.22;
        B(xc, 0.15, sm, 0.6, 0.3, len, Z.concrete, COL.concrete, 'bottom');
        B(xi + sd * 0.05, 0.32, sm, 0.12, 0.04, len, Z.black, COL.black);
        const nP = Math.round(len / 3.2), step = len / nP;
        for (let i = 0; i <= nP; i++) {
          const s = s0 + i * step;
          B(xp, 0.8, s, 0.34, 1.0, 0.34, Z.concrete, COL.tunnelWall, 'bottom'); B(xp, 1.34, s, 0.46, 0.08, 0.46, Z.concrete, COL.curb); B(xp, 1.4, s, 0.38, 0.04, 0.38, Z.concrete, COL.tunnelWall);
          B(xi + sd * 0.025, 0.98, s, 0.05, 0.2, 0.14, Z.signal, i % 2 ? COL.lampYelOn : COL.flashWhite);
          if (i < nP) {
            B(xp, 1.17, s + step / 2, 0.14, 0.12, step - 0.3, Z.metal, COL.metal); B(xp, 0.74, s + step / 2, 0.11, 0.1, step - 0.3, Z.metal, COL.metal);
            for (let k = 1; k <= 3; k++) B(xp, 0.95, s + step * k / 4, 0.06, 0.5, 0.06, Z.metal, COL.metal, 'top,bottom');
            B(xp, 0.43, s + step / 2, 0.08, 0.2, step - 0.3, Z.concrete, COL.tunnelWall);
          }
        }
        // 桥头、桥尾的石墩；桥头的墩上嵌桥名牌
        for (const [s, head] of [[s0 - 0.5, true], [s1 + 0.5, false]]) {
          const xq = xi + sd * 0.55;
          B(xq, 1.45, s, 1.1, 2.9, 0.9, Z.concrete, COL.tunnelWall, 'bottom'); B(xq, 2.96, s, 1.3, 0.14, 1.1, Z.concrete, COL.curb); B(xq, 0.12, s, 1.3, 0.24, 1.1, Z.concrete, COL.concrete, 'bottom');
          for (const y of [0.9, 1.5, 2.1, 2.7]) B(xq, y, s - 0.0, 1.14, 0.03, 0.94, Z.ink, COL.black, 'top,bottom');
          B(xq, 3.2, s, 0.2, 0.34, 0.2, Z.signal, COL.lampYelOn); B(xq, 3.46, s, 0.3, 0.1, 0.3, Z.metal, COL.metal);
          if (head && sd > 0) { signZ(bd('p7bridge', K.white, K.black, ['断肠桥']), xq, 2.15, s - 0.46, 0.92, 0.5); }
          if (head && sd < 0) { signZ(bd('p7bridge', K.white, K.black, ['断肠桥']), xq, 2.15, s - 0.46, 0.92, 0.5); }
        }
        // 桥外：桥栏外面 3、4 道和路肩的路面上，盖一层深色碎石、碎块、裂缝
        const x0 = sd > 0 ? xi + 0.6 : -11.3, x1 = sd > 0 ? 11.3 : xi - 0.6;
        F(x0, x1, s0, s1, 0.045, Z.roadOnc, COL.p7rubble);
        if (sd > 0) F(8.9, 11.3, s0, s1, 0.2, Z.roadOnc, COL.p7rubble); else F(-11.3, -8.9, s0, s1, 0.2, Z.roadOnc, COL.p7rubble);
        for (let i = 0; i < 46; i++) {
          const x = x0 + (x1 - x0) * hs(sd + 3, i, 95), s = s0 + len * hs(sd + 3, i, 96), r = rnd(sd + 3, i, 0.08, 0.3), yb = Math.abs(x) > 8.9 ? 0.2 : 0.045;
          blob(sb, x, yb + r * 0.3, -s, r * 1.3, r * 0.7, r, Z.concrete, [COL.p7rubble, COL.tunnelWall, COL.p7rock], 600 + i + (sd > 0 ? 100 : 0), 0.35, yb);
        }
        for (let i = 0; i < 9; i++) { const x = x0 + (x1 - x0) * hs(sd + 5, i, 97), s = s0 + 2 + (len - 4) * hs(sd + 5, i, 98); strip(sb, (q) => x + (q - s) * 0.5, s, s + 3 + hs(i, 3, 99) * 4, 0.07, 0.052, Z.ink, COL.black, 3); }
      };
      side(1); side(-1);
      // 桥面两头的伸缩缝
      for (const s of [s0, s1]) { F(xA + 0.3, xB - 0.3, s - 0.08, s + 0.08, 0.02, Z.ink, COL.black); F(xA + 0.3, xB - 0.3, s - 0.2, s - 0.14, 0.02, Z.mark, COL.markWhite); }
      // 桥头收窄的导流线：在 3、4 道上画一条斜线，斜线外面画横向的黄色阴影线，线边上立反光桩
      const taper = (xS, xE, sa, sd2) => {
        const dx = xE - xS, ds = s0 - sa, L = Math.hypot(dx, ds), nx = -ds / L, nz = dx / L;
        const P_ = (t) => [xS + dx * t, sa + ds * t];
        for (let i = 0; i < 12; i++) { const [xa, sa1] = P_(i / 12), [xb, sb1] = P_((i + 1) / 12); qh(sb, [xa - nx * 0.1, 0.02, -(sa1 + nz * 0.1)], [xa + nx * 0.1, 0.02, -(sa1 - nz * 0.1)], [xb + nx * 0.1, 0.02, -(sb1 - nz * 0.1)], [xb - nx * 0.1, 0.02, -(sb1 + nz * 0.1)], Z.mark, COL.markWhite, UP); }
        for (let t = 0.04; t < 1.0; t += 0.075) { const [x, s] = P_(t), xe = sd2 > 0 ? 8.4 : -8.4; F(Math.min(x, xe), Math.max(x, xe), s, s + 0.3, 0.022, Z.mark, COL.markYellow); }
        for (let t = 0.0; t < 1.0; t += 0.16) {
          const [x, s] = P_(t), xx = x + sd2 * 0.45;
          B(xx, 0.5, s, 0.1, 1.0, 0.1, Z.paint, COL.markWhite, 'bottom'); B(xx, 0.82, s, 0.105, 0.2, 0.105, Z.signal, COL.signRed); B(xx, 0.28, s, 0.3, 0.06, 0.3, Z.black, COL.black, 'bottom');
        }
      };
      taper(X(4) + LW / 2, xB, s0 - 52, 1); taper(X(0) - LW / 2, xA, s0 - 36, -1);
      // 牌子：窄桥 会车让行；桥前 100 米提醒
      gantry7(world, kit, N, 'narrowA', [['窄桥', 3.3]], K.yellow, K.black, s0 - 95, { ppm: 12 }); gantry7(world, kit, N, 'narrowB', [['会车让行', 3.3]], K.yellow, K.black, s0 - 25, { ppm: 12 });
      // 桥上的碎玻璃、掉落的栏杆一截（桥外的碎石上）
      for (let i = 0; i < 3; i++) xf(sb, M4(5.4 + i * 0.9, 0.12, -(s0 + 12 + i * 20), 0.5 + i, 0, 0.1), () => sb.box(0, 0, 0, 0.12, 0.12, 1.8, Z.metal, COL.metal));
    }
  }

  // =====================================================================
  // 6. 被风刮倒的大树（堵 2、3 道，口子 4 道）
  // =====================================================================
  {
    const P = PC('tree');
    if (P) {
      const s0 = P.z, sc = P.z + P.len / 2, XL = X(P.block[0]) - LW / 2 - 0.25, XR = X(P.block[P.block.length - 1]) + LW / 2 + 0.3;
      gantry7(world, kit, N, 'tree', [['前方倒树', 2.4]], K.yellow, K.black, P.z - 100, { ppm: 8 });
      const WOODc = COL.trunk, LC = [COL.tree0, COL.tree1, COL.p7leaf];
      const path = [[-1.5, 0.74, sc - 3.6, 0.78], [0.1, 0.66, sc - 2.6, 0.68], [1.8, 0.56, sc - 1.5, 0.57], [3.3, 0.46, sc - 0.6, 0.46], [3.95, 0.42, sc - 0.1, 0.4]];
      for (let i = 0; i < path.length - 1; i++) { const a = path[i], b = path[i + 1]; limb(sb, [a[0], a[1], -a[2]], [b[0], b[1], -b[2]], a[3], b[3], 9, Z.ground, WOODc, i === path.length - 2 ? 2 : 0, 0.12); }
      // 树皮的竖纹、一道道的疤
      for (let i = 0; i < path.length - 1; i++) for (let k = 0; k < 4; k++) {
        const a = path[i], b = path[i + 1], an = 0.3 + k * 1.2 + i * 0.5, ra = a[3] * 1.012, rb = b[3] * 1.012;
        sb.tri([a[0], a[1] + Math.sin(an) * ra, -a[2] + Math.cos(an) * ra], [b[0], b[1] + Math.sin(an) * rb, -b[2] + Math.cos(an) * rb], [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + Math.sin(an + 0.07) * (ra + rb) / 2, -(a[2] + b[2]) / 2 + Math.cos(an + 0.07) * (ra + rb) / 2], Z.ink, COL.p7soot);
      }
      // 断口：浅色的茬面、一圈劈开的木刺
      const E = path[path.length - 1], eP = [E[0], E[1], -E[2]];
      for (let i = 0; i < 10; i++) { const a0 = (i / 10) * 6.2832, a1 = ((i + 1) / 10) * 6.2832, q = E[3] * 0.97; th(sb, [E[0] + 0.004, E[1], -E[2]], [E[0] + 0.004, E[1] + Math.sin(a0) * q, -E[2] + Math.cos(a0) * q], [E[0] + 0.004, E[1] + Math.sin(a1) * q, -E[2] + Math.cos(a1) * q], Z.concrete, i % 4 ? COL.wall4 : COL.wall2, [1, 0, 0]); }   // 浅色的茬面
      for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.2832, r = E[3] * (0.75 + 0.3 * hs(77, i, 3)); limb(sb, [E[0], E[1] + Math.sin(a) * E[3] * 0.8, -E[2] + Math.cos(a) * E[3] * 0.8], [E[0] + 0.25 + 0.5 * hs(77, i, 4), E[1] + Math.sin(a) * r * 0.5, -E[2] + Math.cos(a) * r * 0.5], 0.09, 0.02, 4, Z.concrete, COL.wall2, 1); }
      for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.2832 + 0.3; sb.tri([E[0] + 0.004, E[1] + Math.sin(a) * E[3] * 0.55, -E[2] + Math.cos(a) * E[3] * 0.55], [E[0] + 0.004, E[1] + Math.sin(a + 0.5) * E[3] * 0.7, -E[2] + Math.cos(a + 0.5) * E[3] * 0.7], [E[0] + 0.004, E[1], -E[2]], Z.ink, COL.p7soot); }   // 年轮的暗线
      // 根盘：竖着的一块土饼 + 带土的根
      const rx0 = -1.78, ry = 1.3, rz = -(sc - 3.8), R = 1.35;
      const ringP = (r, a, x) => [x, ry + Math.sin(a) * r, rz + Math.cos(a) * r];
      for (let i = 0; i < 12; i++) {
        const a0 = (i / 12) * 6.2832, a1 = ((i + 1) / 12) * 6.2832, rr = (k) => R * (0.9 + 0.2 * hs(78, k % 12, 5));
        qh(sb, ringP(rr(i), a0, rx0 - 0.22), ringP(rr(i + 1), a1, rx0 - 0.22), ringP(rr(i + 1), a1, rx0 + 0.22), ringP(rr(i), a0, rx0 + 0.22), Z.ground, COL.p7dirt, [0, Math.sin((a0 + a1) / 2), Math.cos((a0 + a1) / 2)]);
        th(sb, [rx0 - 0.22, ry, rz], ringP(rr(i), a0, rx0 - 0.22), ringP(rr(i + 1), a1, rx0 - 0.22), Z.ground, i % 3 ? COL.p7dirt : COL.trunk, [-1, 0, 0]);
        th(sb, [rx0 + 0.22, ry, rz], ringP(rr(i), a0, rx0 + 0.22), ringP(rr(i + 1), a1, rx0 + 0.22), Z.ground, COL.p7dirt, [1, 0, 0]);
      }
      for (let i = 0; i < 11; i++) {   // 根：从盘面往外翘，伸出去不超过 0.3 米
        const a = (i / 11) * 6.2832 + 0.2, r0 = R * 0.2 + 0.4 * hs(79, i, 6), r1 = R * (0.85 + 0.2 * hs(79, i, 7));
        limb(sb, [rx0 - 0.2, ry + Math.sin(a) * r0, rz + Math.cos(a) * r0], [rx0 - 0.23 + 0.03 * hs(79, i, 8), ry + Math.sin(a + 0.12) * r1, rz + Math.cos(a + 0.12) * r1], 0.1, 0.03, 5, Z.ground, WOODc, 3, 0.2);
      }
      for (let i = 0; i < 9; i++) { const a = hs(80, i, 9) * 6.2832, r = R * 0.8 * hs(80, i, 10); blob(sb, rx0 - 0.2, ry + Math.sin(a) * r, rz + Math.cos(a) * r, 0.14, 0.2, 0.18, Z.ground, [COL.p7dirt], 700 + i, 0.3, null, [-2.0, 0]); }   // 盘面上的土块
      for (const [x, y, s, rr] of [[-1.7, 0.0, sc - 3.2, 1.0], [-1.0, 0.0, sc - 4.8, 0.9], [-1.3, 0.0, sc - 2.0, 0.7]]) blob(sb, x, 0.05, -s, rr, 0.18, rr * 0.8, Z.ground, [COL.p7dirt], Math.floor(s), 0.3, 0.0, [-2.0, 1]);   // 盘根底下翻出来的土堆
      for (let i = 0; i < 12; i++) blob(sb, rnd(81, i, -1.5, 3.6), 0.04, -rnd(82, i, sc - 5, sc + 1.5), rnd(83, i, 0.15, 0.4), 0.05, rnd(84, i, 0.12, 0.3), Z.ground, [COL.p7dirt], 720 + i, 0.3, 0.0);   // 散在路上的土块
      // 树冠：这一段的树是松（和路边的树一个样），躺着，一层一层的锥冠绕着树干，越往梢越小
      const axisAt = (x) => { let k = 0; while (k < path.length - 2 && x > path[k + 1][0]) k++; const a = path[k], b2 = path[k + 1], u = clamp((x - a[0]) / (b2[0] - a[0]), 0, 1); return [a[1] + (b2[1] - a[1]) * u, -(a[2] + (b2[2] - a[2]) * u)]; };
      const tiers = [[-0.5, 2.25], [0.4, 2.2], [1.3, 2.0], [2.1, 1.75], [2.8, 1.35]];
      tiers.forEach(([x0, R], i) => {
        const [yc, zc] = axisAt(x0), ap = [x0 + 1.5, axisAt(x0 + 1.5)[0] + 0.1, axisAt(x0 + 1.5)[1]], n = 10;
        const ring = []; for (let k = 0; k < n; k++) { const a = (k / n) * 6.2832, q = R * (0.82 + 0.3 * hs(95, i * 20 + k, 6)); ring.push([x0 + 0.3 * hs(95, i * 20 + k, 7), yc + Math.sin(a) * q * 0.85, zc + Math.cos(a) * q]); }
        for (let k = 0; k < n; k++) { const m = (k + 1) % n, ha = ((k + 0.5) / n) * 6.2832; th(sb, ring[k], ring[m], ap, Z.wall, LC[(i + k) % 3 === 2 ? 2 : (i + k) % 2], [0.6, Math.sin(ha), Math.cos(ha)]); }
        const ring2 = ring.map((p) => [p[0] + 0.5, yc + (p[1] - yc) * 0.62, zc + (p[2] - zc) * 0.62]);   // 里面再一圈小的，增加层次
        for (let k = 0; k < n; k++) { const m = (k + 1) % n, ha = ((k + 0.5) / n) * 6.2832; th(sb, ring2[k], ring2[m], ap, Z.wall, LC[(k + 1) % 2], [0.6, Math.sin(ha), Math.cos(ha)]); }
      });
      // 断掉的侧枝（光秃秃的枝杈）
      [[0.6, 1.0, 1.3, 0.9], [1.8, -0.9, 1.5, 1.0], [2.6, 0.8, 1.2, -1.0], [-0.2, -0.8, 1.2, 0.9]].forEach(([x, dz, dy, dz2], i) => {
        const [yc, zc] = axisAt(x), p0 = [x, yc + 0.2, zc + dz * 0.4], p1 = [clamp(x + 0.9, XL, XR - 0.4), yc + dy * 0.9, zc + dz2 * 1.5];
        limb(sb, p0, p1, 0.1, 0.03, 5, Z.ground, WOODc, 3, 0.15); limb(sb, [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2], [p1[0] + 0.3, p1[1] - 0.25, p1[2] + 0.45], 0.04, 0.015, 4, Z.ground, WOODc, 3);
      });
      // 满地的叶子、断枝
      for (let i = 0; i < 110; i++) { const x = rnd(86, i, XL + 0.1, XR - 0.2), s = rnd(87, i, s0 - 3, s0 + P.len + 4.5); leaf(sb, x, 0.025 + 0.001 * (i % 5), -s, rnd(88, i, 0, 6.28), rnd(89, i, 0.1, 0.22), rnd(90, i, 0.05, 0.1), Z.wall, LC[i % 3]); }
      for (let i = 0; i < 13; i++) { const x = rnd(91, i, XL + 0.3, XR - 0.7), s = rnd(92, i, s0 - 2, s0 + P.len + 2), a = rnd(93, i, 0, 6.28), l = rnd(94, i, 0.4, 1.1); limb(sb, [x, 0.06, -s], [clamp(x + Math.cos(a) * l, XL, XR - 0.1), 0.06, -s - Math.sin(a) * l], 0.035, 0.015, 4, Z.ground, WOODc, 3); }
      // 动态：口子这一侧伸出来的树枝（高度在引擎盖那么高），慢慢晃
      dyn('treeBranch', () => {
        const g = new Builder(), tip = Math.min(XR - 0.4, 5.0) - 3.4;
        limb(g, [0, 0, 0], [tip * 0.55, 0.28, 0.05], 0.14, 0.09, 6, Z.ground, WOODc, 3, 0.15); limb(g, [tip * 0.55, 0.28, 0.05], [tip, 0.4, 0.0], 0.09, 0.03, 5, Z.ground, WOODc, 3);
        limb(g, [tip * 0.4, 0.2, 0.03], [tip * 0.6, 0.55, 0.45], 0.05, 0.02, 4, Z.ground, WOODc, 3); limb(g, [tip * 0.6, 0.33, 0.04], [tip * 0.75, 0.62, -0.4], 0.04, 0.015, 4, Z.ground, WOODc, 3); limb(g, [tip * 0.25, 0.15, 0.02], [tip * 0.4, 0.45, -0.5], 0.05, 0.02, 4, Z.ground, WOODc, 3);
        for (const [fx, fy, fz, r, k] of [[tip, 0.42, 0, 0.3, 1], [tip * 0.78, 0.65, -0.4, 0.28, 2], [tip * 0.62, 0.58, 0.45, 0.3, 3], [tip * 0.42, 0.5, -0.5, 0.25, 4], [tip * 0.85, 0.3, 0.2, 0.22, 5]]) blob(g, fx, fy, fz, r, r * 0.7, r * 0.85, Z.wall, LC, 800 + k, 0.3);
        const m = addMesh(world, g.build(), false); m.position.set(3.4, 0.5, -(sc - 0.4)); D.treeAt = [3.4, 0.5, -(sc - 0.4)]; return m;
      });
    }
  }
}

// ---------------- 每帧：只改变换 / 显隐，状态只从 G 读 ----------------
export function updatePinch7(world, G) {
  const D = world.pinch7;
  if (!D) return;
  const t = G.t || 0;
  if (D.truckLamp) D.truckLamp.visible = (t * 1.15) % 1 < 0.5;
  if (D.barLamp) D.barLamp.visible = (t * 1.0) % 1 < 0.5;
  for (const s of D.smoke) s.puffs.forEach((m, i) => {
    const ph = (t * s.rate + i / s.puffs.length) % 1, k = (0.35 + ph * 1.25) * clamp((1 - ph) / 0.25, 0, 1) + 0.001;
    m.scale.set(k, k, k);
    m.position.set(s.x + Math.sin(t * 0.8 + i * 2.1) * 0.25 * ph + ph * 0.9, s.y + ph * s.rise, s.z + Math.cos(t * 0.7 + i * 1.7) * 0.2 * ph);
  });
  if (D.treeBranch) { D.treeBranch.rotation.y = 0.035 * Math.sin(t * 1.3) + 0.015 * Math.sin(t * 3.1); D.treeBranch.rotation.z = 0.025 * Math.sin(t * 1.7 + 1); }
  if (D.barBeam) {   // 玩家的车顶在这里剐掉的那一刻起，横梁前后摆，越摆越小；没有这个事件就静止
    if (D.G !== G || D.n !== G.events.length) {
      D.G = G; D.n = G.events.length; D.bar = null;
      for (let j = G.events.length - 1; j >= 0; j--) { const e = G.events[j]; if (e.kind === 'scrape' && e.id === 'bar') { D.bar = e; break; } }
    }
    const tau = D.bar ? t - D.bar.t : -1;
    D.barBeam.rotation.x = tau < 0 ? 0 : 0.55 * Math.exp(-0.65 * tau) * Math.sin(2.25 * tau);
  }
}
