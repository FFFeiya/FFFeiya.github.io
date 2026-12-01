// 第 7 段的加油站景物（规则在 level7.js 的 station：a 入口、b 出口、pump 泵的位置、lanes [4,5]）。
// 路的右边：4 道（应急车道）、5 道（第二条队）、再往右是水泥场地（到 x≈24 米）：泵岛 + 雨棚、便利店、价格牌、各种小牌子。
// 静态部分在 buildStation7 里加进 kit.sb / tb（会被自动切块弯曲）；动态部分（油枪软管、屏幕闪、加油员）是 world.st7 里的几个网格，每帧只改变换 / 可见性。
// 公共的草地、护栏、立柱、山坡在场地范围内先被剔掉（carve），山坡在场地两头缓缓放低，接到场地边上。
import * as THREE from 'three';
import { Builder } from './geom.js';
import { Z, COL } from './viewconfig.js';
import { K, text } from './textures.js';
import { makeKit } from './kit78.js';
import { gantry7 } from './pinch7.js';

export const stationCols = { s7Cream: '#efe6cf', s7Teal: '#3f8f8c', s7Vest: '#ffb21e', s7Rust: '#b8552f' };

const hs = (a, b, c) => Drive.hash01(a, b, c);
const sst = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

const APX = 24;          // 场地右边缘（米）
const Y0 = 0.03;         // 场地高度
const IY = 0.2;          // 泵岛高度
const XCUT = 8.2, XFAR = 40;   // 场地范围内，x 在 [XCUT, XFAR) 里的公共东西全剔掉

// ---------------------------------------------------------------- 剔掉场地范围里公共的草地、护栏、立柱、树石；山坡放低
// bd：一个 Builder；[A0, A1] 场地沿路米数；[R0, R1] 山坡剖面行（12 米一行）里场地覆盖的范围
function carve(bd, A0, A1, R0, R1, mount) {
  const P = bd.p, Nn = bd.n, UV = bd.uv, ZC = bd.zc, out = { p: [], n: [], uv: [], zc: [] };
  const zlo = -A1, zhi = -A0, nT = P.length / 9;
  const gv = (t, k) => { const i = t * 3 + k; return { p: [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], n: [Nn[i * 3], Nn[i * 3 + 1], Nn[i * 3 + 2]], uv: [UV[i * 2], UV[i * 2 + 1]], zc: [ZC[i * 2], ZC[i * 2 + 1]] }; };
  const mix = (a, b, t) => ({ p: a.p.map((v, j) => v + (b.p[j] - v) * t), n: a.n.map((v, j) => v + (b.n[j] - v) * t), uv: a.uv.map((v, j) => v + (b.uv[j] - v) * t), zc: a.zc });
  const clip = (poly, ax, val, keepLess) => {
    const r = [];
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length], a = p.p[ax] - val, b = q.p[ax] - val, ia = keepLess ? a <= 0 : a >= 0, ib = keepLess ? b <= 0 : b >= 0;
      if (ia) r.push(p);
      if (ia !== ib && Math.abs(a - b) > 1e-9) r.push(mix(p, q, a / (a - b)));
    }
    return r;
  };
  const push = (poly, renorm) => {
    for (let k = 1; k + 1 < poly.length; k++) {
      const tri = [poly[0], poly[k], poly[k + 1]];
      let n = null;
      if (renorm) {
        const a = tri[0].p, b = tri[1].p, c = tri[2].p, e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
        n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
        const l = Math.hypot(...n) || 1; n = n.map((v) => v / l);
        if (n[1] < 0) n = n.map((v) => -v);
      }
      for (const v of tri) { out.p.push(...v.p); out.n.push(...(n || v.n)); out.uv.push(...v.uv); out.zc.push(...v.zc); }
    }
  };
  const cen = (poly, ax) => poly.reduce((s, v) => s + v.p[ax], 0) / poly.length;
  const wS = (s) => (s < R0 ? sst((s - (R0 - 12)) / 12) : s <= R1 ? 1 : sst(1 - (s - R1) / 12));
  const lo = Math.min(A0, R0 - 12) - 0.5, hi = Math.max(A1, R1 + 12) + 0.5;
  for (let t = 0; t < nT; t++) {
    const poly = [gv(t, 0), gv(t, 1), gv(t, 2)];
    let zmin = 1e9, zmax = -1e9, xmin = 1e9, xmax = -1e9;
    for (const v of poly) { zmin = Math.min(zmin, v.p[2]); zmax = Math.max(zmax, v.p[2]); xmin = Math.min(xmin, v.p[0]); xmax = Math.max(xmax, v.p[0]); }
    if (-zmax > hi || -zmin < lo) { push(poly); continue; }
    const zone = poly[0].zc[0], ext = zmax - zmin;
    const isMount = mount && (zone === Z.ground || zone === Z.concrete) && ext >= 11.5 && xmin > 16.4 && xmin < 17.7 && xmax > 26;
    const zsplit = (pl) => [clip(pl, 2, zlo, true), clip(clip(pl, 2, zlo, false), 2, zhi, true), clip(pl, 2, zhi, false)];   // 后面（s 大）、场地内、前面（s 小）
    if (isMount) {
      for (const [xa, side] of [[clip(poly, 0, APX, true), 0], [clip(poly, 0, APX, false), 1]]) {
        if (xa.length < 3) continue;
        zsplit(xa).forEach((pc, zi) => {
          if (pc.length < 3) return;
          if (side === 0 && zi === 1) return;   // 场地盖住的那块：不要
          for (const v of pc) if ((side === 0 || v.p[0] <= APX + 1e-4) && v.p[1] > Y0) v.p[1] = lerp(v.p[1], Y0, wS(-v.p[2]));
          push(pc, true);
        });
      }
      continue;
    }
    if (-zmax >= A1 || -zmin <= A0) { push(poly); continue; }   // 和场地没有交
    const drop = (pc) => { let lo2 = 1e9, hi2 = -1e9; for (const v of pc) { lo2 = Math.min(lo2, v.p[0]); hi2 = Math.max(hi2, v.p[0]); } return lo2 >= XCUT - 0.01 && hi2 <= XFAR; };
    if (ext <= 1.2) { const cs = -cen(poly, 2); if (cs > A0 && cs < A1 && drop(poly)) continue; push(poly); continue; }
    zsplit(poly).forEach((pc, zi) => { if (pc.length < 3) return; if (zi === 1 && drop(pc)) return; push(pc); });
  }
  bd.p = out.p; bd.n = out.n; bd.uv = out.uv; bd.zc = out.zc;
}

// ---------------------------------------------------------------- 加油员（奶蛙）、油枪、软管、屏幕闪：动态网格，建一次
function makeDyn(world) {
  const f = world.factory, mk = (geo, col) => { const m = new THREE.Mesh(geo, f.mat(col)); m.frustumCulled = false; m.visible = false; world.scene.add(m); return m; };
  const P = -1; void P;
  // 加油员：站姿，脚在原点，脸朝 +Z
  const body = new Builder(), b = body;
  for (const e of [-1, 1]) {
    b.box(e * 0.12, 0.05, 0.07, 0.15, 0.1, 0.28, Z.black, COL.black);                 // 鞋
    b.cylY(e * 0.12, 0.09, 0, 0.075, 0.42, Z.paint, COL.signBlue, 8);                  // 裤腿
    b.box(e * 0.12, 0.2, 0.0, 0.16, 0.03, 0.16, Z.black, COL.black);                  // 裤脚反光边
  }
  b.cylY(0, 0.48, 0, 0.27, 0.12, Z.paint, COL.signBlue, 10);                           // 臀
  b.cylY(0, 0.54, 0, 0.275, 0.05, Z.black, COL.black, 10); b.box(0, 0.57, 0.275, 0.07, 0.05, 0.02, Z.metal, COL.metal);   // 腰带、带扣
  b.cylY(0, 0.58, 0, 0.25, 0.5, Z.paint, COL.trim, 10);                                // 衬衫
  b.cylY(0, 0.6, 0, 0.285, 0.4, Z.paint, COL.s7Vest, 10);                              // 马甲
  for (const y of [0.7, 0.9]) b.cylY(0, y, 0, 0.292, 0.05, Z.trim, COL.trim, 10);   // 反光条
  b.box(0, 0.86, 0.25, 0.04, 0.5, 0.06, Z.black, COL.black); b.box(-0.14, 0.78, 0.27, 0.12, 0.1, 0.03, Z.black, COL.black);   // 拉链、口袋
  b.box(0.12, 0.92, 0.29, 0.1, 0.05, 0.02, Z.trim, COL.trim);                          // 胸牌
  b.cylY(0, 1.05, 0, 0.12, 0.1, Z.paint, COL.frog, 8);                                  // 脖子
  b.box(-0.34, 0.82, 0, 0.1, 0.3, 0.12, Z.paint, COL.s7Vest);                           // 左袖
  b.box(-0.34, 0.48, 0.02, 0.09, 0.34, 0.1, Z.paint, COL.frog); b.cylY(-0.34, 0.3, 0.02, 0.07, 0.1, Z.paint, COL.frog, 6);   // 左臂、左手
  b.cylY(0, 1.0, 0, 0.33, 0.24, Z.paint, COL.frog, 12);                                // 头（扁宽）
  for (const e of [-1, 1]) {
    b.cylY(e * 0.2, 1.08, 0.2, 0.1, 0.16, Z.trim, COL.frogEye, 8); b.box(e * 0.2, 1.17, 0.29, 0.07, 0.07, 0.03, Z.ink, COL.pupil);   // 眼、瞳孔
    b.cylY(e * 0.27, 0.99, 0.2, 0.06, 0.08, Z.paint, COL.s7Rust, 6);                  // 腮红
    b.box(e * 0.05, 1.04, 0.325, 0.03, 0.03, 0.02, Z.ink, COL.pupil);                  // 鼻孔
  }
  b.box(0, 1.0, 0.31, 0.4, 0.03, 0.03, Z.ink, COL.pupil);                              // 嘴
  b.cylY(0, 1.2, -0.02, 0.33, 0.1, Z.paint, COL.signBlue, 12); b.cylY(0, 1.3, -0.02, 0.26, 0.06, Z.paint, COL.signBlue, 12);   // 帽
  b.box(0, 1.22, 0.33, 0.36, 0.03, 0.2, Z.paint, COL.signBlue); b.box(0, 1.28, 0.32, 0.12, 0.08, 0.02, Z.signal, COL.markYellow);   // 帽檐、帽徽
  b.cylY(0, 1.3, -0.02, 0.265, 0.02, Z.paint, COL.trim, 12);                           // 帽顶白边
  const att = mk(body.build(), COL.frog);
  // 右臂：单位长度沿 +Z，按距离拉长
  const arm = new Builder();
  arm.box(0, 0, 0.5, 0.1, 0.1, 1, Z.paint, COL.frog); arm.box(0, 0, 0.12, 0.13, 0.13, 0.24, Z.paint, COL.s7Vest); arm.box(0, 0, 0.96, 0.11, 0.11, 0.1, Z.paint, COL.frog);
  const armM = mk(arm.build(), COL.frog);
  // 油枪：枪口朝 +Z
  const gn = new Builder();
  gn.box(0, -0.1, 0, 0.05, 0.2, 0.06, Z.black, COL.black); gn.box(0, 0, 0.07, 0.06, 0.08, 0.3, Z.black, COL.black); gn.box(0, 0.02, -0.1, 0.05, 0.05, 0.08, Z.metal, COL.metal);
  gn.box(0, 0, 0.32, 0.03, 0.03, 0.26, Z.metal, COL.metal); gn.box(0, 0, 0.2, 0.05, 0.05, 0.1, Z.paint, COL.signGreen); gn.box(0, -0.05, 0.08, 0.015, 0.05, 0.12, Z.black, COL.black); gn.box(0, 0.045, 0.1, 0.02, 0.012, 0.14, Z.paint, COL.signRed);
  const gun = mk(gn.build(), COL.black);
  const gunB = mk(gn.build(), COL.black);   // 5 道那台机器挂的
  const gun2 = mk(gn.build(), COL.black);   // 加油员平时手里拿的那把
  // 软管：9 段，单位长度沿 +Z
  const hg = new Builder(); hg.box(0, 0, 0.5, 0.055, 0.055, 1.02, Z.black, COL.black);
  const hgeo = hg.build(), hose = [];
  for (let i = 0; i < 9; i++) { const m = new THREE.Mesh(hgeo, i ? hose[0].material : f.mat(COL.black)); m.frustumCulled = false; m.visible = false; world.scene.add(m); hose.push(m); }
  // 屏幕闪
  const fl = new Builder(); fl.box(0, 0, 0, 0.03, 0.2, 0.46, Z.signal, COL.digitGrn); fl.box(0, 0, 0, 0.032, 0.05, 0.3, Z.signal, COL.lampYelOn);
  const flash = mk(fl.build(), COL.digitGrn);
  return { att, armM, gun, gunB, gun2, hose, flash, k: 0, lastT: 0 };
}

// ---------------------------------------------------------------- 静态景物
export function buildStation7(world, G, kit) {
  const St = world.C.station;
  if (!St) return;
  const { sb, bb, tb, atlas } = kit, RH = kit.RH, wz = (s) => -s;
  const N = makeKit(world, kit), { Q, T, cone, wire, signX, signZ, sign, bush, tuft, broadleaf } = N;
  const a = St.a, b = St.b, pump = St.pump, L4 = world.X(4), L5 = world.X(5), RX = 12.8;   // RX：5 道右边灭火器箱、垃圾桶、沙桶的中线
  const A0 = a - 7, A1 = b + 1, R0 = Math.floor(A0 / 12) * 12, R1 = Math.ceil(A1 / 12) * 12;

  const nv0 = sb.count + tb.count + bb.count;
  // ---- 0. 剔掉场地范围里公共的东西
  carve(sb, A0, A1, R0, R1, true); carve(tb, A0, A1, R0, R1, false); carve(bb, A0, A1, R0, R1, false);

  // ---- 小工具（y0 = 底面高度）
  const bx = (x, y0, s, w, h, d, zone, col, skip) => sb.box(x, y0 + h / 2, wz(s), w, h, d, zone, col, skip);
  const cyl = (x, y0, s, r, h, zone, col, seg = 8) => sb.cylY(x, y0, wz(s), r, h, zone, col, seg);
  const fl = (x0, x1, s0, s1, y, zone, col) => sb.flat(Math.min(x0, x1), Math.max(x0, x1), wz(Math.max(s0, s1)), wz(Math.min(s0, s1)), y, zone, col);
  const dq = (p, q, r, t, zone, col) => { sb.quad(p, q, r, t, zone, col); sb.quad(t, r, q, p, zone, col); };
  const tq = (cell, p, q, r, t, sub) => {   // 贴图四边形：sub = [x0, x1, y0, y1] 取格子的一部分
    const s = sub || [0, 1, 0, 1], u0 = lerp(cell.u0, cell.u1, s[0]), u1 = lerp(cell.u0, cell.u1, s[1]), v0 = lerp(cell.v0, cell.v1, s[2]), v1 = lerp(cell.v0, cell.v1, s[3]);
    tb.quad(p, q, r, t, Z.signFace, COL.signWhite, [u0, v0, u1, v0, u1, v1, u0, v1]);
  };
  const faceX = (cell, x, y, s, w, h, n, sub) => {   // 朝 ±x 的牌面（n 是法线方向）
    const z0 = wz(s) + (n < 0 ? -w / 2 : w / 2), z1 = wz(s) + (n < 0 ? w / 2 : -w / 2);
    tq(cell, [x, y - h / 2, z0], [x, y - h / 2, z1], [x, y + h / 2, z1], [x, y + h / 2, z0], sub);
  };
  const faceZ = (cell, x, y, s, w, h, sub) => tq(cell, [x - w / 2, y - h / 2, wz(s)], [x + w / 2, y - h / 2, wz(s)], [x + w / 2, y + h / 2, wz(s)], [x - w / 2, y + h / 2, wz(s)], sub);
  const gtex = (cell, x, s, w, h, y) => tb.quad([x - w / 2, y, wz(s) + h / 2], [x + w / 2, y, wz(s) + h / 2], [x + w / 2, y, wz(s) - h / 2], [x - w / 2, y, wz(s) - h / 2], Z.mark, COL.markYellow, [cell.u0, cell.v0, cell.u1, cell.v0, cell.u1, cell.v1, cell.u0, cell.v1]);
  const discX = (x, y, s, r, n, zone, col, seg = 10) => {   // 朝 n（±1）方向的圆片
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * 6.2832, a1 = ((i + 1) / seg) * 6.2832, c = [x, y, wz(s)], p = [x, y + Math.cos(a0) * r, wz(s) + Math.sin(a0) * r], q = [x, y + Math.cos(a1) * r, wz(s) + Math.sin(a1) * r];
      n > 0 ? sb.tri(c, p, q, zone, col) : sb.tri(c, q, p, zone, col);
    }
  };
  const arrow = (x, s, ang, len, y, col = COL.markWhite) => {   // 地面箭头：ang 偏离前进方向的弧度（负 = 偏左）
    const dx = Math.sin(ang), ds = Math.cos(ang), px = ds, ps = -dx, hw = 0.18, hl = len * 0.35, P = (u, v) => [x + dx * u + px * v, y, wz(s + ds * u + ps * v)];
    sb.quad(P(0, -hw), P(0, hw), P(len - hl, hw), P(len - hl, -hw), Z.mark, col);
    sb.tri(P(len - hl, -0.55), P(len - hl, 0.55), P(len, 0), Z.mark, col);
  };

  // ---- 贴图
  const frame = (c, w, h, bg, fg, t = 2) => { c.fillStyle = bg; c.fillRect(0, 0, w, h); c.strokeStyle = fg; c.lineWidth = t; c.strokeRect(t, t, w - 2 * t, h - 2 * t); };
  function signFar(c, w, h, dist) {   // 白底绿字绿框（黄昏里深绿底看不清）：加油机图标 + 「加油站」 + 距离
    frame(c, w, h, K.white, K.green, 4); c.fillStyle = K.green; c.fillRect(9, 9, 15, 22); c.fillStyle = K.white; c.fillRect(12, 12, 9, 6); c.fillStyle = K.green; c.fillRect(24, 14, 4, 3); c.fillRect(27, 11, 3, 14); c.fillRect(6, 31, 21, 3);
    text(c, '加油站', 63, 14, 16, K.green, 56); text(c, dist, 63, 31, 16, K.green, 56);
  }
  // 图集只剩很窄一块：格子都做小（先 7 个放第一行，后面的自动换到第二行）
  const add2 = (n, w, h, f) => atlas.add(n, w * 2, h * 2, (c) => { c.scale(2, 2); f(c, w, h); });   // POST7：图集加高了，放大一倍画
  const cells = {
    shop: add2('s7shop', 140, 28, (c, w, h) => { c.fillStyle = K.red; c.fillRect(0, 0, w, h); c.fillStyle = K.yellow; c.fillRect(0, h - 3, w, 3); text(c, '翻山加油站', w / 2, h / 2 - 1, 22, K.white, w - 8); }),
    price: add2('s7price', 80, 68, (c, w, h) => { frame(c, w, h, K.black, K.yellow); text(c, '今日油价', w / 2, 11, 12, K.white, w - 10); text(c, '92# 8.13', w / 2, 28, 17, K.yellow, w - 8); text(c, '95# 8.65', w / 2, 46, 17, K.yellow, w - 8); text(c, '元/升', w / 2, 61.5, 8, K.white, w - 10); }),
    store: add2('s7store', 84, 26, (c, w, h) => { frame(c, w, h, K.blue, K.white); text(c, '便利店', w / 2, h / 2 + 1, 18, K.white, w - 10); }),
    wash: add2('s7wash', 48, 48, (c, w, h) => { frame(c, w, h, K.blue, K.white); c.fillStyle = K.white; c.beginPath(); c.moveTo(w / 2, 5); c.lineTo(w / 2 + 8, 20); c.arc(w / 2, 22, 8, 0, 3.1416); c.lineTo(w / 2 - 8, 20); c.closePath(); c.fill(); text(c, '洗车', w / 2, 38, 14, K.white, w - 8); }),
    wc: add2('s7wc', 48, 48, (c, w, h) => { frame(c, w, h, K.green, K.white); text(c, 'WC', w / 2, 15, 16, K.white, w - 8); text(c, '厕所', w / 2, 35, 14, K.white, w - 8); }),
    queue: add2('s7queue', 80, 28, (c, w, h) => { c.fillStyle = K.gray; c.fillRect(0, 0, w, h); text(c, '排队加油', w / 2, h / 2 + 1, 22, K.white, w - 4); }),
    grades: add2('s7grades', 90, 26, (c, w, h) => { c.fillStyle = K.gray; c.fillRect(0, 0, w, h); text(c, '92 / 95 / 0#', w / 2, h / 2 + 1, 20, K.white, w - 2); }),
    enter: add2('s7in', 56, 26, (c, w, h) => { frame(c, w, h, K.green, K.white); text(c, '入口', w / 2, h / 2 + 1, 18, K.white, w - 8); }),
    exit: add2('s7out', 56, 26, (c, w, h) => { frame(c, w, h, K.green, K.white); text(c, '出口', w / 2, h / 2 + 1, 18, K.white, w - 8); }),
    grade: add2('s7grade', 72, 18, (c, w, h) => {
      [['92#', K.green, K.white], ['95#', K.red, K.white], ['0#', K.orange, K.black]].forEach(([t, bg, fg], i) => { c.fillStyle = bg; c.fillRect(i * 24, 0, 24, h); text(c, t, i * 24 + 12, h / 2 + 1, 12, fg, 22); });
    }),
    air: add2('s7air', 40, 18, (c, w, h) => { c.fillStyle = K.yellow; c.fillRect(0, 0, w, h); text(c, '充气', w / 2, h / 2 + 1, 13, K.black, w - 4); }),
  };

  // ---- 1. 地面：场地（4、5 道之外铺到 x = APX）、5 道路面、场地两头的路缘
  const xr = RH;                                    // 5 道左边缘 = 路面右缘 8.5
  const xl5 = xr + world.LW;                        // 5 道右边缘 11.9
  fl(xr, xl5, A0, A1, Y0, Z.road, COL.roadEmerg);   // 5 道
  fl(xl5, APX, A0, A1, Y0, Z.ground, COL.walk);     // 水泥场地
  for (let s = A0 + 3; s < A1; s += 6) fl(xl5 + 0.05, APX, s, s + 0.07, Y0 + 0.01, Z.ground, COL.tunnelWall);                // 伸缩缝（横）
  for (const x of [15.4, 19.0, 22.6]) fl(x, x + 0.07, A0, A1, Y0 + 0.01, Z.ground, COL.tunnelWall);                          // 伸缩缝（纵）
  for (const [s0, s1] of [[A0 - 0.01, A0 + 0.0], [A1, A1 + 0.01]]) fl(xl5, APX, s0, s1, Y0, Z.ground, COL.tunnelWall);
  for (const s of [A0 + 0.5, A1 - 0.5]) bx(lerp(xl5 + 0.3, APX, 0.5), Y0, s, APX - xl5 - 0.3, 0.14, 0.3, Z.concrete, COL.curb, 'bottom');   // 场地两头的路缘
  for (let i = 0; i < 9; i++) {   // 油渍
    const s = 2140 + hs(i, 1, 801) * 150, x = lerp(12.6, 22, hs(i, 2, 801)), r = 0.5 + hs(i, 3, 801) * 0.7;
    if (s > pump - 3 && s < pump + 14 && x < 19.5) continue;
    for (let k = 0; k < 6; k++) { const a0 = k / 6 * 6.2832, a1 = (k + 1) / 6 * 6.2832; sb.tri([x, Y0 + 0.012, wz(s)], [x + Math.cos(a0) * r * 1.5, Y0 + 0.012, wz(s) + Math.sin(a0) * r], [x + Math.cos(a1) * r * 1.5, Y0 + 0.012, wz(s) + Math.sin(a1) * r], Z.road, COL.roadInt); }
  }
  // 车道线：4/5 道之间的虚线、5 道右边的实线、停车线（泵前）、导向箭头、地面字
  const yL = Y0 + 0.022;
  for (let s = A0 + 2; s < A1 - 6; s += 6) fl(xr - 0.12, xr + 0.12, s, s + 3, yL, Z.mark, COL.markWhite);
  fl(xl5 - 0.14, xl5 + 0.02, A0 + 1, A1 - 1, yL, Z.mark, COL.markWhite);
  const sl = pump + 3.6;
  fl(xr + 0.45, xl5 - 0.1, sl, sl + 0.45, yL, Z.mark, COL.markWhite);    // 停车线（5 道，岛的右边）
  fl(L4 - 1.7 + 0.1, xr - 0.45, sl, sl + 0.45, 0.014, Z.mark, COL.markWhite);   // 停车线（4 道，在路面上，岛的左边）
  for (const s of [a + 8, a + 24, a + 40, a + 56, a + 72]) { arrow(L5, s, 0, 3.0, yL); arrow(L4, s + 8, 0, 3.0, 0.014); }
  arrow(L4, a + 2, 0.32, 5.0, 0.014);   // 4 道里往右并向 5 道的斜箭头
  for (const s of [b - 22, b - 12]) arrow(L5, s, -0.3, 4.0, yL);   // 5 道末端往左并回 4 道
  gtex(cells.queue, L5, a + 36, 3.0, 1.1, yL + 0.003); gtex(cells.queue, L4, a + 44, 3.0, 1.1, 0.016);
  gtex(cells.grades, L5, a + 52, 3.0, 0.85, yL + 0.003); gtex(cells.grades, L4, a + 60, 3.0, 0.85, 0.016);
  // 停车位：一排斜线车位 + 车挡
  for (let i = 0; i <= 12; i++) { const s = 2127 + i * 2.7; fl(14.6, 19.6, s, s + 0.12, Y0 + 0.012, Z.mark, COL.markWhite); if (i < 12) bx(19.2, Y0, s + 1.35, 0.16, 0.14, 1.3, Z.concrete, COL.curb); }
  fl(19.5, 19.65, 2127, 2127 + 12 * 2.7 + 0.12, Y0 + 0.012, Z.mark, COL.markWhite);

  // ---- 2. 泵岛：4、5 道中间一座窄岛（宽 0.7 米，从泵前 isle[0] 到泵后 isle[1]；两边是车身之间 1.5 米的缝）：路缘、黄黑条、护柱、岛头防撞挡
  const IXc = (L4 + L5) / 2, IHW = 0.35, IX0 = IXc - IHW, IX1 = IXc + IHW, IS0 = pump + St.isle[0], IS1 = pump + St.isle[1], ISc = (IS0 + IS1) / 2;
  bx(IXc, Y0, ISc, IX1 - IX0, IY - Y0, IS1 - IS0, Z.concrete, COL.curb, 'bottom');
  fl(IX0, IX1, IS0, IS1, IY + 0.002, Z.concrete, COL.concrete);
  for (const [xa, xb] of [[IX0, IX0 + 0.1], [IX1 - 0.1, IX1]]) for (let s = IS0; s < IS1 - 0.4; s += 1.0) {   // 两条长边的黄黑条
    fl(xa, xb, s, s + 0.5, IY + 0.006, Z.mark, COL.markYellow); fl(xa, xb, s + 0.5, Math.min(s + 1.0, IS1), IY + 0.006, Z.ink, COL.black);
  }
  for (const s of [IS0 + 0.5, IS1 - 0.5]) for (const x of [IXc - 0.2, IXc + 0.2]) { cyl(x, IY, s, 0.1, 0.8, Z.paint, COL.markYellow, 8); cyl(x, IY + 0.35, s, 0.105, 0.1, Z.black, COL.black, 8); cyl(x, IY + 0.8, s, 0.1, 0.03, Z.metal, COL.metal, 8); }   // 黄色护柱：每头两根
  for (const s of [IS0 + 0.12, IS1 - 0.12]) bx(IXc, IY, s, IX1 - IX0 - 0.04, 0.3, 0.1, Z.paint, COL.signRed, 'bottom');   // 岛头红色防撞挡
  for (const s of [IS0 + 2.2, IS1 - 2.2]) for (const x of [IX0 + 0.05, IX1 - 0.05]) bx(x, IY, s, 0.04, 0.02, 0.5, Z.signal, COL.signRed);   // 岛边反光条

  // ---- 3. 加油机：2 台，背靠背错开摆在岛的前半段。A 面向 4 道（朝 -x），B 面向 5 道（朝 +x）；岛的后半段留给加油员走动
  const mdepth = 0.5;
  const MC = [{ s: pump + 1.2, d: -1 }, { s: pump + 2.5, d: 1 }].map((m) => Object.assign(m, { FX: IXc + m.d * mdepth / 2 }));
  const nozzle = (x, y, s, d) => {   // 挂着的油枪（枪口朝下）；d = 朝向（±1）
    bx(x, y, s, 0.09, 0.22, 0.07, Z.black, COL.black); bx(x + d * 0.02, y + 0.14, s, 0.08, 0.08, 0.06, Z.metal, COL.metal); bx(x, y - 0.3, s, 0.03, 0.3, 0.03, Z.metal, COL.metal);
    bx(x, y - 0.12, s, 0.05, 0.1, 0.05, Z.paint, COL.signGreen); bx(x + d * 0.045, y + 0.02, s, 0.02, 0.12, 0.03, Z.black, COL.black);
  };
  MC.forEach(({ s, d, FX }, id) => {
    const o = (k) => FX + d * k, bk = (k) => IXc - d * (mdepth / 2 + k);   // o：从正面往外 k 米；bk：从背面往外 k 米
    bx(IXc, IY, s, 0.64, 0.14, 1.2, Z.concrete, COL.concrete);                                   // 底座
    bx(IXc, IY + 0.14, s, mdepth, 1.1, 1.0, Z.paint, COL.trim);                                  // 下身
    bx(IXc, IY + 1.24, s, mdepth, 0.55, 1.1, Z.paint, COL.trim);                                 // 腰
    bx(IXc, IY + 1.79, s, mdepth + 0.1, 0.4, 1.3, Z.paint, COL.signRed);                         // 红色机头
    bx(IXc, IY + 2.19, s, mdepth + 0.14, 0.06, 1.38, Z.metal, COL.metal);                        // 顶板
    bx(o(0.04), IY + 1.86, s, 0.03, 0.26, 1.0, Z.signal, COL.lampYelOn);                         // 灯箱（亮）
    for (const e of [-1, 1]) bx(o(0.06), IY + 1.86, s + e * 0.2, 0.02, 0.22, 0.04, Z.ink, COL.black);   // 灯箱上的格线
    bx(bk(0.04), IY + 1.86, s, 0.03, 0.26, 1.0, Z.signal, COL.lampYelOn);                        // 背面灯箱
    bx(IXc, IY + 1.0, s, mdepth + 0.04, 0.14, 1.04, Z.paint, COL.signRed);                       // 腰线
    bx(o(0.02), IY + 1.34, s, 0.04, 0.3, 0.64, Z.black, COL.black);                              // 屏框
    bx(o(0.035), IY + 1.34, s, 0.02, 0.24, 0.56, Z.glass, COL.glass);                            // 屏
    bx(o(0.05), IY + 1.38, s - 0.12, 0.01, 0.09, 0.22, Z.signal, COL.digitGrn); bx(o(0.05), IY + 1.38, s + 0.15, 0.01, 0.09, 0.16, Z.signal, COL.digitYel); bx(o(0.05), IY + 1.29, s, 0.01, 0.05, 0.5, Z.signal, COL.digitRed);   // 屏上的数字
    bx(o(0.02), IY + 1.2, s + 0.38, 0.04, 0.12, 0.2, Z.black, COL.black);                        // 键盘
    for (let i = 0; i < 6; i++) bx(o(0.045), IY + 1.2 + (i >> 1) * 0.04, s + 0.31 + (i & 1) * 0.07 + 0.03, 0.02, 0.025, 0.05, Z.trim, COL.trim);
    bx(o(0.03), IY + 1.2, s - 0.4, 0.05, 0.1, 0.18, Z.paint, COL.markYellow); bx(o(0.05), IY + 1.2, s - 0.4, 0.02, 0.05, 0.05, Z.paint, COL.signRed);   // 急停（黄盖红钮）
    faceX(cells.grade, o(0.025), IY + 0.62, s, 0.96, 0.24, d);                                  // 油品牌（92# 95# 0#）
    for (const e of [-1, 1]) { bx(o(0.07), IY + 0.82, s + e * 0.3, 0.12, 0.26, 0.2, Z.black, COL.black); bx(o(0.12), IY + 0.84, s + e * 0.3, 0.02, 0.2, 0.16, Z.metal, COL.metal); }   // 挂枪口和护套
    nozzle(o(0.1), IY + 0.84, s + 0.3, d);                                                       // 静止的油枪（s-0.3 那把是动态的）
    for (const e of [-1, 1]) { const y0 = IY + 0.9; wire([o(0.1), y0 + 0.14, wz(s + e * 0.3)], [o(0.15), y0 - 0.2, wz(s + e * 0.38)], 0.03); wire([o(0.15), y0 - 0.2, wz(s + e * 0.38)], [o(0.12), y0 - 0.36, wz(s + e * 0.3)], 0.03); }   // 软管（挂着时的弧）
    for (let i = 0; i < 4; i++) bx(bk(0.01), IY + 0.4 + i * 0.1, s, 0.02, 0.04, 0.5, Z.black, COL.black);   // 背面散热格
    bx(IXc, IY + 1.8, s - 0.67, 0.5, 0.1, 0.03, Z.black, COL.black);                             // 侧面标贴
    bx(IXc, IY + 0.55, s + 0.52, 0.5, 0.4, 0.04, Z.paint, COL.trim); bx(IXc, IY + 0.8, s - 0.52, 0.5, 0.06, 0.04, Z.paint, COL.signRed);   // 侧板
    bx(o(0.03), IY + 2.0, s + 0.4, 0.03, 0.14, 0.4, Z.paint, id ? COL.signGreen : COL.signBlue);   // 机头上的道号色块（4 道蓝、5 道绿）
  });

  // ---- 4. 雨棚：2 根立柱都在泵岛上（离岛头 0.8 米），出挑盖住 4、5 道；棚下灯、灯箱「翻山加油站」、下沿 ≥ 4.6 米
  const CX0 = 5.4, CX1 = 11.6, CS0 = pump - 8.5, CS1 = pump + 8.5, CYb = 5.1, CXc = (CX0 + CX1) / 2, CSc = (CS0 + CS1) / 2;
  bx(CXc, CYb, CSc, CX1 - CX0, 0.3, CS1 - CS0, Z.paint, COL.trim);                                  // 棚板
  for (const s of [CS0, CS1]) bx(CXc, CYb - 0.1, s, CX1 - CX0 + 0.1, 0.8, 0.12, Z.paint, COL.signRed);   // 前后檐板
  for (const x of [CX0, CX1]) bx(x, CYb - 0.1, CSc, 0.12, 0.8, CS1 - CS0, Z.paint, COL.signRed);   // 左右檐板
  for (const s of [CS0, CS1]) bx(CXc, CYb - 0.12, s, CX1 - CX0 + 0.1, 0.06, 0.14, Z.paint, COL.markYellow);   // 檐下黄边
  for (const x of [CX0, CX1]) bx(x, CYb - 0.12, CSc, 0.14, 0.06, CS1 - CS0, Z.paint, COL.markYellow);
  bx(CXc, CYb + 0.3, CSc, CX1 - CX0 + 0.3, 0.1, CS1 - CS0 + 0.3, Z.paint, COL.trim);                // 顶边
  bx(CXc, CYb + 0.4, CSc, CX1 - CX0 - 0.4, 0.1, CS1 - CS0 - 0.4, Z.concrete, COL.tunnelWall);       // 棚顶的凸起
  for (let s = CS0 + 2; s < CS1 - 1; s += 2.4) bx(CXc, CYb + 0.5, s, CX1 - CX0 - 0.6, 0.04, 0.08, Z.metal, COL.metal);   // 顶上的压条
  for (let x = CX0 + 1.2; x < CX1 - 0.8; x += 1.8) bx(x, CYb + 0.5, CSc, 0.08, 0.04, CS1 - CS0 - 0.6, Z.metal, COL.metal);
  bx(CXc, CYb - 0.05, CS0 - 0.06, 5.2, 0.95, 0.08, Z.signal, COL.lampYelOn);                                  // 前檐灯箱
  faceZ(cells.shop, CXc, CYb + 0.425, CS0 - 0.12, 4.6, 0.85);
  for (const sc of [pump - 5.5, pump + 5.5]) { bx(CX0 - 0.07, CYb - 0.05, sc, 0.06, 0.95, 5.2, Z.signal, COL.lampYelOn); faceX(cells.shop, CX0 - 0.12, CYb + 0.425, sc, 4.6, 0.85, -1); }   // 路这一边的灯箱
  for (const s of [CS0 + 2, CS1 - 2]) { bx(CX1 + 0.07, CYb + 0.3, s, 0.06, 0.5, 1.2, Z.paint, COL.signRed); }
  // 棚下灯：每条道上方一排灯盘（x = 两条道的中心）；路这一侧和前沿的檐下还挂一排亮着的灯罩（离地 4.55 米）
  for (let i = 0; i < 4; i++) for (const x of [L4, L5]) {
    const s = CS0 + 2.5 + i * 4.2;
    bx(x, CYb - 0.16, s, 0.7, 0.07, 0.7, Z.paint, COL.trim); bx(x, CYb - 0.2, s, 0.55, 0.05, 0.55, Z.signal, COL.tunnelLamp);
  }
  for (let s = CS0 + 1.5; s < CS1 - 1; s += 3) { bx(CX0 + 0.5, CYb - 0.4, s, 0.06, 0.3, 0.06, Z.metal, COL.metal); bx(CX0 + 0.5, CYb - 0.55, s, 0.34, 0.2, 0.34, Z.signal, COL.tunnelLamp); bx(CX0 + 0.5, CYb - 0.36, s, 0.4, 0.06, 0.4, Z.paint, COL.trim); }
  for (let x = CX0 + 1.5; x < CX1 - 1; x += 2.5) { bx(x, CYb - 0.4, CS0 + 0.5, 0.06, 0.3, 0.06, Z.metal, COL.metal); bx(x, CYb - 0.55, CS0 + 0.5, 0.34, 0.2, 0.34, Z.signal, COL.tunnelLamp); bx(x, CYb - 0.36, CS0 + 0.5, 0.4, 0.06, 0.4, Z.paint, COL.trim); }
  // 立柱：只有两根，立在岛上、离岛头 0.8 米（加油员的走道在两根柱子之间）；柱头四面各一根斜撑托住出挑的棚板
  const colAt = (x, s) => {
    bx(x, IY, s, 0.6, 0.18, 0.6, Z.concrete, COL.concrete, 'bottom'); bx(x, IY + 0.18, s, 0.44, 0.9, 0.44, Z.paint, COL.signRed);
    bx(x, IY + 1.08, s, 0.38, CYb - IY - 1.2, 0.38, Z.paint, COL.trim); bx(x, CYb - 0.5, s, 0.56, 0.4, 0.56, Z.paint, COL.trim);   // 柱身、柱头
    for (let y = 0.35; y < 1.0; y += 0.3) bx(x, IY + y, s, 0.48, 0.12, 0.48, Z.paint, y < 0.6 ? COL.black : COL.markYellow);       // 黄黑防撞条
    bx(x - 0.2, IY + 2.2, s, 0.03, 0.8, 0.1, Z.metal, COL.metal);                                                                  // 落水管
    for (const e of [-1, 1]) { wire([x, CYb - 1.1, wz(s)], [x, CYb - 0.12, wz(s + e * 2.2)], 0.07, COL.metal, Z.metal); wire([x + e * 0.2, CYb - 1.1, wz(s)], [x + e * 2.0, CYb - 0.12, wz(s)], 0.07, COL.metal, Z.metal); }
  };
  for (const s of [pump + St.isle[0] + 0.8, pump + St.isle[1] - 0.8]) colAt(IXc, s);


  // ---- 5. 价格牌立柱（入口边）、入口 / 出口牌、旗子
  const priceAt = (x, s) => {
    for (const e of [-1, 1]) bx(x + e * 0.9, Y0, s + 0.32, 0.22, 7.0, 0.22, Z.metal, COL.metal);
    bx(x, Y0, s + 0.32, 2.4, 0.4, 0.5, Z.concrete, COL.concrete, 'bottom');
    bx(x, 6.9, s + 0.06, 2.5, 3.1, 0.12, Z.metal, COL.metal); faceZ(cells.price, x, 6.9, s - 0.01, 2.3, 2.9); bx(x, 8.5, s + 0.06, 2.6, 0.16, 0.2, Z.paint, COL.signRed);
    for (const e of [-1, 1]) { bx(x + e * 1.0, 8.6, s + 0.06, 0.2, 0.2, 0.2, Z.signal, COL.lampYelOn); bx(x + e * 1.2, 3.1, s, 0.1, 0.1, 0.3, Z.metal, COL.metal); }
  };
  priceAt(13.4, a + 5);
  for (const [s, c] of [[a + 1, cells.enter], [b - 5, cells.exit]]) sign(c, 13.5, s, 1.9, 0.9, 1.7, false, Y0);
  const flagAt = (x, s, col, k) => {
    cyl(x, 0.16, s, 0.06, 6.0, Z.metal, COL.metal, 6); cyl(x, 6.16, s, 0.1, 0.1, Z.signal, COL.lampYelOn, 6); cyl(x, 0.16, s, 0.14, 0.3, Z.concrete, COL.concrete, 6);
    let y = 5.9;
    for (let i = 0; i < 4; i++) {   // 旗面：4 段，微微起伏
      const x0 = x + i * 0.42, x1 = x0 + 0.42, d0 = Math.sin(i * 1.3 + k) * 0.12, d1 = Math.sin((i + 1) * 1.3 + k) * 0.12, w0 = 1.0 - i * 0.07, w1 = 1.0 - (i + 1) * 0.07;
      dq([x0, y - w0, wz(s) + d0], [x1, y - w1, wz(s) + d1], [x1, y, wz(s) + d1], [x0, y, wz(s) + d0], Z.paint, i === 1 || i === 2 ? COL.trim : col);
    }
    sb.box(x + 0.9, y - 0.5, wz(s), 0.04, 0.1, 0.04, Z.paint, COL.trim);
  };
  [[2090, COL.signRed], [2096, COL.markYellow], [2102, COL.signRed], [2108, COL.markYellow]].forEach(([s, c], i) => flagAt(12.3, s, c, i));

  // ---- 6. 来车方向的指示牌：300 米、100 米
  for (const d of [300, 100]) gantry7(world, { atlas }, N, 'fuel' + d, [['加油站', 3.5], [d + '米', 3.1]], K.white, K.black, a - d, { ppm: 12, yb: 7.2 });

  // ---- 7. 便利店
  const SX0 = 21.0, SX1 = 24.0, SS0 = 2240, SS1 = 2264, SSc = (SS0 + SS1) / 2, SXc = (SX0 + SX1) / 2, SH = 3.6, dc = 2252;
  bx(SXc, Y0, SSc, SX1 - SX0, SH, SS1 - SS0, Z.wall, COL.s7Cream, 'bottom');         // 主体
  bx(SXc, Y0, SSc, SX1 - SX0 + 0.1, 0.5, SS1 - SS0 + 0.1, Z.concrete, COL.concrete, 'bottom');       // 勒脚
  bx(SXc, Y0 + SH, SSc, SX1 - SX0 + 0.5, 0.2, SS1 - SS0 + 0.5, Z.paint, COL.s7Teal);                 // 屋面板
  bx(SXc, Y0 + SH + 0.2, SSc, SX1 - SX0 + 0.5, 0.5, 0.2, Z.paint, COL.s7Teal);                       // 女儿墙（后）
  for (const s of [SS0 - 0.25, SS1 + 0.25]) bx(SXc, Y0 + SH + 0.2, s, SX1 - SX0 + 0.5, 0.5, 0.2, Z.paint, COL.s7Teal);
  bx(SX0 - 0.25, Y0 + SH + 0.2, SSc, 0.2, 0.9, SS1 - SS0 + 0.5, Z.paint, COL.s7Teal);                 // 女儿墙（前，高一点放招牌）
  faceX(cells.store, SX0 - 0.36, Y0 + SH + 0.65, dc, 4.4, 1.0, -1); bx(SX0 - 0.35, Y0 + SH + 0.65, dc, 0.05, 1.1, 4.6, Z.metal, COL.metal);   // 招牌
  faceX(cells.store, SX0 - 0.39, Y0 + SH + 0.65, dc, 4.4, 1.0, -1);
  for (const e of [-1.9, -0.6, 0.6, 1.9]) bx(SX0 - 0.42, Y0 + SH + 1.2, dc + e, 0.14, 0.12, 0.3, Z.signal, COL.lampYelOn);   // 射灯
  // 窗：4 扇（门两边各 2）
  const WIN = [dc - 8.2, dc - 4.2, dc + 4.2, dc + 8.2];
  WIN.forEach((s, i) => {
    bx(SX0 - 0.03, Y0 + 0.75, s, 0.08, 2.0, 3.0, Z.metal, COL.metal);                                  // 窗框
    bx(SX0 - 0.07, Y0 + 0.85, s, 0.05, 1.8, 2.8, Z.glass, COL.glass);                                  // 玻璃
    bx(SX0 - 0.1, Y0 + 0.85, s, 0.04, 1.8, 0.06, Z.metal, COL.metal); bx(SX0 - 0.1, Y0 + 1.7, s, 0.04, 0.06, 2.8, Z.metal, COL.metal);   // 窗棂
    bx(SX0 - 0.15, Y0 + 0.7, s, 0.3, 0.08, 3.2, Z.concrete, COL.curb);                                 // 窗台
    for (let k = 0; k < 3; k++) bx(SX0 - 0.1, Y0 + 1.05 + k * 0.2, s - 0.9 + k * 0.9, 0.03, 0.16 + (k % 2) * 0.1, 0.5, Z.paint, [COL.signRed, COL.markYellow, COL.signBlue][(k + i) % 3]);   // 窗上贴的海报
  });
  bx(SX0 - 0.04, Y0 + 0.6, dc, 0.1, 2.3, 2.7, Z.metal, COL.metal);                                    // 门框
  for (const e of [-1, 1]) { bx(SX0 - 0.09, Y0 + 0.7, dc + e * 0.64, 0.05, 2.1, 1.22, Z.glass, COL.glass); bx(SX0 - 0.13, Y0 + 1.2, dc + e * 0.12, 0.04, 0.8, 0.04, Z.metal, COL.metal); bx(SX0 - 0.1, Y0 + 0.7, dc + e * 0.64, 0.05, 0.3, 1.22, Z.paint, COL.s7Teal); }   // 两扇玻璃门、拉手、踢脚板
  bx(SX0 - 0.7, Y0, dc, 1.2, 0.05, 2.6, Z.black, COL.black); bx(SX0 - 0.4, Y0, dc, 0.6, 0.12, 3.0, Z.concrete, COL.curb);   // 门垫、台阶
  bx(SX0 - 0.1, Y0 + 2.85, dc, 0.06, 0.28, 0.9, Z.signal, COL.lampRedOn);                              // 「营业」灯
  // 遮阳篷：红白条，从墙上斜下来
  for (let i = 0; i < 24; i++) {
    const s0 = SS0 + i, s1 = s0 + 1, c = i % 2 ? COL.trim : COL.signRed;
    dq([SX0 - 1.4, 2.75, wz(s0)], [SX0 - 1.4, 2.75, wz(s1)], [SX0 - 0.05, 3.3, wz(s1)], [SX0 - 0.05, 3.3, wz(s0)], Z.paint, c);
    bx(SX0 - 1.4, 2.55, s0 + 0.5, 0.06, 0.22, 1.0, Z.paint, c);
  }
  for (const s of [SS0, dc - 3, dc + 3, SS1]) bx(SX0 - 1.4, 2.7, s, 0.06, 0.06, 0.06, Z.metal, COL.metal);
  for (const s of [SS0 + 0.1, SS1 - 0.1]) wire([SX0 - 1.4, 2.7, wz(s)], [SX0 - 0.05, 3.2, wz(s)], 0.04);   // 篷架斜撑
  // 空调外机 ×3（装在屋面前沿的架子上）和排水管
  for (const s of [dc - 5.5, dc - 1.6, dc + 4.8]) {
    bx(SX0 + 0.5, Y0 + SH + 0.2, s, 1.0, 0.1, 0.9, Z.metal, COL.metal); bx(SX0 + 0.5, Y0 + SH + 0.3, s, 0.7, 0.75, 0.85, Z.paint, COL.trim);
    discX(SX0 + 0.14, Y0 + SH + 0.68, s, 0.3, -1, Z.black, COL.black, 10); for (let k = -1; k <= 1; k += 1) bx(SX0 + 0.13, Y0 + SH + 0.68 + k * 0.2, s, 0.02, 0.03, 0.6, Z.metal, COL.metal);
    bx(SX0 + 0.5, Y0 + SH + 1.1, s, 0.74, 0.05, 0.88, Z.metal, COL.metal);
  }
  for (const s of [SS0 + 0.3, SS1 - 0.3]) bx(SX0 - 0.1, Y0, s, 0.12, SH + 0.5, 0.12, Z.metal, COL.metal, 'bottom');
  // 货架 ×2、塑料凳和小桌、垃圾桶、冰柜
  const shelf = (x, s, k) => {
    for (const ex of [-0.28, 0.28]) for (const es of [-0.8, 0.8]) bx(x + ex, Y0, s + es, 0.05, 1.8, 0.05, Z.metal, COL.metal);
    for (let i = 0; i < 4; i++) {
      const y = Y0 + 0.1 + i * 0.5; bx(x, y, s, 0.62, 0.04, 1.7, Z.metal, COL.metal);
      for (let j = 0; j < 4; j++) { const hh = 0.18 + hs(k, i * 4 + j, 810) * 0.14; bx(x, y + 0.04, s - 0.64 + j * 0.42, 0.4, hh, 0.34, Z.paint, [COL.signRed, COL.markYellow, COL.signBlue, COL.s7Teal, COL.signOrange][Math.floor(hs(k, i * 4 + j, 811) * 5)]); }
    }
    bx(x, Y0 + 1.9, s, 0.7, 0.05, 1.8, Z.metal, COL.metal);
  };
  shelf(20.55, dc - 5.6, 1); shelf(20.55, dc + 5.8, 2);
  const stool = (x, s, col) => { bx(x, Y0 + 0.36, s, 0.4, 0.05, 0.4, Z.paint, col); for (const ex of [-0.15, 0.15]) for (const es of [-0.15, 0.15]) bx(x + ex, Y0, s + es, 0.05, 0.36, 0.05, Z.paint, col); bx(x, Y0 + 0.16, s, 0.34, 0.03, 0.34, Z.paint, col); };
  for (const s of [dc + 1.6, dc + 2.6]) stool(20.4, s, COL.signRed);
  stool(20.4, dc - 1.8, COL.s7Teal); stool(20.4, dc - 2.8, COL.s7Teal);
  bx(20.2, Y0 + 0.62, dc + 2.1, 0.6, 0.05, 0.7, Z.paint, COL.trim); bx(20.2, Y0, dc + 2.1, 0.08, 0.62, 0.08, Z.metal, COL.metal);   // 小桌
  bx(20.2, Y0, dc - 2.3, 0.7, 0.05, 0.05, Z.metal, COL.metal);
  bx(SX0 - 0.45, Y0, SS0 + 4.1 + 0.0, 0.8, 1.1, 0.9, Z.paint, COL.trim); bx(SX0 - 0.45, Y0 + 1.1, SS0 + 4.1, 0.82, 0.05, 0.92, Z.paint, COL.signBlue); bx(SX0 - 0.88, Y0 + 0.5, SS0 + 4.1, 0.04, 0.5, 0.7, Z.glass, COL.glass);   // 冰柜
  const bin = (x, s, col) => {   // 垃圾桶：桶身、盖、投口、脚踏、箍
    cyl(x, Y0 + 0.04, s, 0.3, 0.8, Z.paint, col, 8); cyl(x, Y0 + 0.84, s, 0.33, 0.1, Z.paint, col, 8); cyl(x, Y0 + 0.94, s, 0.2, 0.06, Z.paint, col, 8);
    bx(x - 0.31, Y0 + 0.6, s, 0.03, 0.14, 0.3, Z.ink, COL.black); bx(x - 0.31, Y0 + 0.12, s, 0.06, 0.04, 0.2, Z.black, COL.black); cyl(x, Y0 + 0.4, s, 0.315, 0.05, Z.black, COL.black, 8);
    for (const e of [-1, 1]) bx(x, Y0, s + e * 0.2, 0.5, 0.06, 0.06, Z.black, COL.black);
  };
  bin(20.55, dc - 0.0 + 4.0, COL.signGreen); bin(20.55, dc + 4.9, COL.metal);
  // 5 道右边：垃圾桶、灭火器箱、沙桶（岛以外只留这几样）
  bin(RX, pump - 4.6, COL.signGreen); bin(RX, pump - 3.7, COL.metal);
  const SAFE = pump + 2.7;
  bx(RX, Y0, SAFE, 0.7, 1.5, 1.2, Z.paint, COL.signRed); bx(RX, Y0 + 1.5, SAFE, 0.8, 0.12, 1.3, Z.paint, COL.signRed);   // 灭火器箱
  for (const e of [-0.3, 0.3]) { cyl(RX - 0.37, Y0 + 0.1, SAFE + e, 0.1, 0.55, Z.paint, COL.signRed, 8); cyl(RX - 0.37, Y0 + 0.65, SAFE + e, 0.05, 0.1, Z.metal, COL.metal, 6); bx(RX - 0.37, Y0 + 0.7, SAFE + e, 0.14, 0.05, 0.05, Z.black, COL.black); bx(RX - 0.4, Y0 + 0.4, SAFE + e, 0.03, 0.15, 0.04, Z.black, COL.black); wire([RX - 0.37, Y0 + 0.66, wz(SAFE + e)], [RX - 0.5, Y0 + 0.3, wz(SAFE + e)], 0.02); }   // 灭火器：罐身、阀、手柄、压力表、软管
  bx(RX - 0.37, Y0 + 1.2, SAFE, 0.03, 0.35, 0.9, Z.paint, COL.trim); bx(RX - 0.36, Y0 + 1.2, SAFE, 0.02, 0.3, 0.8, Z.signal, COL.signRed);   // 箱面「消防」红标
  for (let i = 0; i < 3; i++) {   // 沙桶：红桶、沙堆、桶架
    const s = SAFE - 1.5 - i * 0.9, x = RX;
    cyl(x, Y0 + 0.05, s, 0.25, 0.45, Z.paint, COL.signRed, 8); cone(x, Y0 + 0.5, wz(s), 0.22, 0.14, Z.ground, COL.markYellow, 8); cyl(x, Y0 + 0.4, s, 0.26, 0.04, Z.paint, COL.black, 8);
    bx(x + 0.27, Y0 + 0.2, s, 0.03, 0.2, 0.02, Z.black, COL.black);
  }
  bx(RX, Y0, SAFE - 2.4, 0.7, 0.05, 3.2, Z.metal, COL.metal);   // 沙桶架
  for (const s of [SAFE - 0.9, SAFE - 3.9]) bx(RX, Y0, s, 0.6, 0.55, 0.05, Z.metal, COL.metal);
  // 轮胎充气机、洗车牌、厕所牌
  const AIRS = 2268;
  bx(20.4, Y0, AIRS, 0.5, 1.4, 0.5, Z.paint, COL.signBlue); bx(20.4, Y0 + 1.4, AIRS, 0.56, 0.08, 0.56, Z.paint, COL.trim); bx(20.07, Y0 + 1.05, AIRS, 0.03, 0.3, 0.4, Z.glass, COL.glass);
  bx(20.06, Y0 + 1.07, AIRS, 0.02, 0.1, 0.2, Z.signal, COL.digitGrn); bx(20.06, Y0 + 0.75, AIRS - 0.12, 0.04, 0.12, 0.12, Z.metal, COL.metal); bx(20.06, Y0 + 0.75, AIRS + 0.12, 0.04, 0.12, 0.12, Z.metal, COL.metal);
  faceX(cells.air, 20.06, Y0 + 1.25, AIRS, 0.46, 0.2, -1);
  for (let k = 0; k < 10; k++) { const t = k / 9; wire([20.1 - t * 0.7, Y0 + 0.5 - Math.sin(t * 3.14) * 0.25 + 0.0, wz(AIRS + 0.2 + t * 0.6)], [20.1 - (t + 0.11) * 0.7, Y0 + 0.5 - Math.sin((t + 0.11) * 3.14) * 0.25, wz(AIRS + 0.2 + (t + 0.11) * 0.6)], 0.03); }
  bx(19.5, Y0, AIRS + 0.9, 0.07, 0.07, 0.07, Z.black, COL.black);   // 气嘴头
  sign(cells.wash, 21.5, 2272, 1.6, 1.6, 2.0, false, Y0); sign(cells.wc, 22.9, 2272, 1.5, 1.5, 2.0, false, Y0);
  // 路灯：场地边上 4 根
  for (const [x, s] of [[19.8, 2130], [19.8, 2166], [19.8, 2200], [19.8, 2278]]) {
    bx(x, Y0, s, 0.45, 0.3, 0.45, Z.concrete, COL.concrete, 'bottom'); cyl(x, Y0 + 0.3, s, 0.08, 7.2, Z.metal, COL.metal, 6); bx(x - 0.7, Y0 + 7.3, s, 1.5, 0.08, 0.1, Z.metal, COL.metal);
    bx(x - 1.3, Y0 + 7.2, s, 0.6, 0.12, 0.3, Z.paint, COL.black); bx(x - 1.3, Y0 + 7.14, s, 0.5, 0.04, 0.24, Z.signal, COL.tunnelLamp); bx(x, Y0 + 3.0, s, 0.12, 0.3, 0.12, Z.paint, COL.markYellow);
  }
  // 挡墙：场地右缘、店两头；墙顶、墙垛、花坛里的灌木和树
  for (const [s0, s1] of [[A0, SS0 - 0.5], [SS1 + 0.5, A1]]) {
    bx(APX + 0.2, Y0, (s0 + s1) / 2, 0.4, 1.0, s1 - s0, Z.concrete, COL.tunnelWall, 'bottom'); bx(APX + 0.2, Y0 + 1.0, (s0 + s1) / 2, 0.55, 0.1, s1 - s0, Z.concrete, COL.concrete);
    for (let s = s0 + 1; s < s1; s += 3) bx(APX - 0.1, Y0, s, 0.3, 1.2, 0.3, Z.concrete, COL.concrete, 'bottom');
    for (let s = s0 + 2.5; s < s1 - 1; s += 5.5) { bush(APX - 1.0, Y0, s, 0.7 + hs(s, 1, 820) * 0.3, s); tuft(APX - 0.7, Y0, s + 1.6, s); tuft(APX - 0.6, Y0, s - 1.4, s + 1); }
    for (let s = s0 + 6 + (s0 > 2200 ? 2 : 0); s < s1 - 3; s += 14) broadleaf(APX - 1.4, Y0, s, 4.8, s);
  }
  // 入口 / 出口：路缘缺口处的两块反光桩
  for (const s of [A0 + 0.3, A1 - 0.3]) for (const x of [xl5 + 0.35, xl5 + 1.0]) { cyl(x, Y0, s, 0.06, 0.8, Z.paint, COL.trim, 6); bx(x, Y0 + 0.5, s, 0.14, 0.14, 0.06, Z.signal, COL.signRed); }

  // ---- 动态网格（建一次）
  if (!world.st7) world.st7 = makeDyn(world);
  world.st7.sc = { IXc, MC, IS0, IS1, rest: pump + St.isle[0] + 1.6, walk: [pump + St.isle[0] + 1.6, pump + 0.1] };   // rest：加油员平时站的地方（岛后端）；walk：他能走的范围
  world.st7.nTri = (sb.count + tb.count + bb.count - nv0) / 3;   // 调试用：这次加了多少三角形（剔掉的不算）
}

// ---------------------------------------------------------------- 每帧：只读 G，改变换 / 可见性
const _v = new THREE.Vector3();
export function updateStation7(world, G) {
  const D = world.st7, St = world.C.station;
  if (!D || !St || !G.station) return;
  const p = G.cars[0], { att, armM, gun, gunB, gun2, hose, flash } = D, sc = D.sc;
  const svc = G.station.svc, on = svc > 0 && svc < St.own && !p.stDone && !p.out;
  let dt = G.t - D.lastT; if (!(dt >= 0 && dt < 0.5)) dt = 0; D.lastT = G.t;
  D.k = on ? Math.min(1, svc / 0.8) : Math.max(0, D.k - dt / 0.6);
  const k = D.k, ease = sst(k);
  // 加油员：平时站在岛的后端（脸朝来车）；加油时顺着岛走到玩家车的油箱盖旁，站在岛上靠玩家那一侧（4 道在左、5 道在右），脸朝车
  const S = p.x > 4.5 ? 1 : -1, M = sc.MC[S > 0 ? 1 : 0], guns = [gun, gunB];   // S：从岛看玩家车的方向（-1 = 4 道、+1 = 5 道）；M：服务这一道的那台加油机
  const px = world.X(p.x), door = [px - S * 0.95, 0.95, p.z - 1.55];   // 玩家车靠岛一侧后面的油箱盖（x, 高, 沿路米数）
  const as0 = sc.rest, asT = Math.max(sc.walk[0], Math.min(sc.walk[1], door[2] - S * 0.35));
  const ax = lerp(sc.IXc, sc.IXc + S * 0.03, ease), as = lerp(as0, asT, ease), yaw = lerp(0, S * Math.PI / 2, ease);
  att.visible = true; att.position.set(ax, IY, -as); att.rotation.set(0, yaw, 0);
  // 右臂：肩 → 手（平时垂在腰边，加油时伸向油箱盖）
  const cy = Math.cos(yaw), sy = Math.sin(yaw), loc = (x, y, z) => [ax + x * cy + z * sy, IY + y, -as - x * sy + z * cy];   // 局部 → 世界（x 右手方向、z 朝向）
  const gx = door[0] - S * 0.3;   // 枪口插在油箱盖上：从岛这一边插进去
  const sh = loc(0.33, 0.95, 0.02), rest = loc(0.36, 0.45, 0.2), tgt = [lerp(rest[0], gx, ease), lerp(rest[1], door[1], ease), lerp(rest[2], -door[2], ease)];
  _v.set(tgt[0] - sh[0], tgt[1] - sh[1], tgt[2] - sh[2]); const dist = _v.length();
  const len = Math.min(dist, lerp(0.5, 1.0, ease));
  armM.visible = true; armM.position.set(sh[0], sh[1], sh[2]); armM.scale.set(1, 1, len); armM.lookAt(sh[0] + _v.x, sh[1] + _v.y, sh[2] + _v.z);
  const hand = [sh[0] + _v.x / dist * len, sh[1] + _v.y / dist * len, sh[2] + _v.z / dist * len];
  gun2.visible = k < 0.5; gun2.position.set(hand[0], hand[1] - 0.04, hand[2]); gun2.rotation.set(0.5, yaw, 0);
  // 动态油枪和软管：平时两台机器各挂一把（软管收着），加油时那一台的枪口插在油箱盖上、软管从机身顺着岛这一侧伸过去（不过岛的另一边）
  guns.forEach((g, i) => { const m = sc.MC[i]; g.visible = true; g.position.set(m.FX + m.d * 0.1, IY + 0.78, -(m.s - 0.3)); g.rotation.set(Math.PI / 2, 0, 0); });
  let hx0 = 1e9, hx1 = -1e9;
  if (on) {
    const g = guns[S > 0 ? 1 : 0]; g.position.set(gx, door[1], -door[2]); g.rotation.set(0, S * Math.PI / 2, 0);
    const p0 = [M.FX + M.d * 0.1, IY + 1.0, -(M.s + 0.32)], p1 = [gx - S * 0.1, door[1] + 0.02, -door[2]], n = hose.length, pt = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n, e = sst(Math.min(1, k)), x = lerp(p0[0], p1[0], u), z = lerp(p0[2], p1[2], u) + Math.sin(u * 3.1416) * 0.25;
      const y = lerp(p0[1], p1[1], u) - 0.55 * Math.sin(u * 3.1416) * (0.3 + 0.7 * e);
      pt.push([x, Math.max(0.3, y), z]); hx0 = Math.min(hx0, x); hx1 = Math.max(hx1, x);
    }
    for (let i = 0; i < n; i++) {
      const m = hose[i], A = pt[i], B = pt[i + 1];
      m.visible = true; m.position.set(A[0], A[1], A[2]); m.scale.set(1, 1, Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2])); m.lookAt(B[0], B[1], B[2]);
    }
  } else for (const m of hose) m.visible = false;
  // 屏幕闪：开始加油时快闪几下，之后一直亮；加完收回
  flash.visible = on && (svc > 0.8 || Math.floor(svc * 8) % 2 === 0);
  flash.position.set(M.FX + M.d * 0.06, IY + 1.34, -M.s);
}
