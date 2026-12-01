// 第 7、8 段共用的景物小件：补正法线的面、牌子、电线杆、农家房和院门（带门窗、瓦垄、春联、灯笼）。
// 坐标：X 右为正，Z = -沿路米数；下面的 s 都是沿路米数，sd = -1 左 / +1 右。
import { Z, COL } from './viewconfig.js';
import { K, text } from './textures.js';

const hs = (a, b, c) => Drive.hash01(a, b, c);
const WALLS = [COL.wall0, COL.wall1, COL.wall2, COL.wall3, COL.wall4];
const ROOFS = [COL.car3, COL.tunnelWall, COL.concrete, COL.trunk, COL.cross];

export function makeKit(world, kit) {
  const { sb, tb, atlas } = kit, wz = (s) => -s;
  const face = (a, b, d, h) => {
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    return (e1[1] * e2[2] - e1[2] * e2[1]) * h[0] + (e1[2] * e2[0] - e1[0] * e2[2]) * h[1] + (e1[0] * e2[1] - e1[1] * e2[0]) * h[2] >= 0;
  };
  const Q = (a, b, c, d, zone, col, h) => (face(a, b, d, h) ? sb.quad(a, b, c, d, zone, col) : sb.quad(a, d, c, b, zone, col));
  const T = (a, b, c, zone, col, h) => (face(a, b, c, h) ? sb.tri(a, b, c, zone, col) : sb.tri(a, c, b, zone, col));
  const box = (x, y, s, w, h, d, zone, col, skip) => sb.box(x, y, wz(s), w, h, d, zone, col, skip);
  const flat = (x0, x1, s0, s1, y, zone, col) => sb.flat(Math.min(x0, x1), Math.max(x0, x1), wz(s1), wz(s0), y, zone, col);
  const cone = (cx, y0, cz, r, h, zone, col, seg = 6) => {
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * 6.2832, a1 = ((i + 1) / seg) * 6.2832;
      T([cx + Math.cos(a0) * r, y0, cz + Math.sin(a0) * r], [cx + Math.cos(a1) * r, y0, cz + Math.sin(a1) * r], [cx, y0 + h, cz], zone, col, [Math.cos((a0 + a1) / 2), 0.4, Math.sin((a0 + a1) / 2)]);
    }
  };
  // 一根细杆：从 a 到 b（世界坐标，竖直的薄片，两面都画）
  const wire = (a, b, t = 0.05, col = COL.black, zone = Z.ink) => {
    const p = [[a[0], a[1] - t, a[2]], [b[0], b[1] - t, b[2]], [b[0], b[1] + t, b[2]], [a[0], a[1] + t, a[2]]];
    sb.quad(p[0], p[1], p[2], p[3], zone, col); sb.quad(p[3], p[2], p[1], p[0], zone, col);
  };
  const sag = (a, b, dip, n = 4, t = 0.05) => {
    const at = (u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - 4 * dip * u * (1 - u), a[2] + (b[2] - a[2]) * u];
    for (let i = 0; i < n; i++) wire(at(i / n), at((i + 1) / n), t);
  };
  const uvq = (cell, a, b, c, d) => tb.quad(a, b, c, d, Z.signFace, COL.signWhite, [cell.u0, cell.v0, cell.u1, cell.v0, cell.u1, cell.v1, cell.u0, cell.v1]);
  const signZ = (cell, x, y, s, w, h) => world._sign(tb, cell, x, y, wz(s), w, h);
  // 朝路的牌面：n = 法线的 X 方向
  const signX = (cell, x, y, s, w, h, n) => {
    const z0 = wz(s) + (n < 0 ? -w / 2 : w / 2), z1 = wz(s) + (n < 0 ? w / 2 : -w / 2);
    uvq(cell, [x, y - h / 2, z0], [x, y - h / 2, z1], [x, y + h / 2, z1], [x, y + h / 2, z0]);
  };
  // 立着的牌子：水泥墩、一根或两根杆、背板和抱箍、牌面；y0 = 地面高
  const sign = (cell, x, s, w, h, H, two, y0 = 0) => {
    for (const e of two ? [-1, 1] : [0]) {
      const px = x + e * w * 0.36;
      box(px, y0 + (H + h * 0.4) / 2, s + 0.12, 0.14, H + h * 0.4, 0.14, Z.metal, COL.metal, 'bottom');
      box(px, y0 + 0.12, s + 0.12, 0.5, 0.24, 0.5, Z.concrete, COL.concrete, 'bottom');
      for (const dy of [0.25, 0.75]) box(px, y0 + H + h * dy, s + 0.16, 0.3, 0.1, 0.12, Z.black, COL.black);
    }
    box(x, y0 + H + h / 2, s + 0.06, w + 0.1, h + 0.1, 0.08, Z.metal, COL.metal);
    signZ(cell, x, y0 + H + h / 2, s, w, h);
  };
  // 一段话的牌子图案
  const board = (name, w0, h0, bg, fg, lines, w = Math.round(w0 * 0.6), h = Math.round(h0 * 0.6)) => atlas.add(name, w, h, (c) => {   // 缩小：图集只有 2048 高
    c.fillStyle = bg; c.fillRect(0, 0, w, h); c.strokeStyle = fg; c.lineWidth = 6; c.strokeRect(8, 8, w - 16, h - 16);
    lines.forEach((l, i) => text(c, l, w / 2, h * (i + 0.5) / lines.length + (lines.length > 1 ? (i ? -6 : 6) : 4), h / lines.length * 0.62, fg, w - 36));
  });
  // 电线杆：锥形杆身、横担、瓷瓶、斜撑、变压器（tf）
  const pole = (x, s, H, tf, y0 = 0) => {
    box(x, y0 + H * 0.3, s, 0.3, H * 0.6, 0.3, Z.concrete, COL.concrete, 'bottom'); box(x, y0 + H * 0.8, s, 0.22, H * 0.4, 0.22, Z.concrete, COL.concrete, 'bottom');
    box(x, y0 + H - 0.5, s, 2.6, 0.14, 0.14, Z.metal, COL.metal);
    for (const e of [-1.15, 0, 1.15]) { box(x + e, y0 + H - 0.32, s, 0.16, 0.24, 0.16, Z.trim, COL.trim, 'bottom'); }
    wire([x - 0.9, y0 + H - 0.55, wz(s) + 0.1], [x, y0 + H - 1.4, wz(s) + 0.1], 0.04); wire([x + 0.9, y0 + H - 0.55, wz(s) + 0.1], [x, y0 + H - 1.4, wz(s) + 0.1], 0.04);
    box(x, y0 + 1.2, s, 0.34, 0.7, 0.34, Z.mark, COL.markYellow, 'top,bottom'); box(x, y0 + 1.2, s, 0.36, 0.22, 0.36, Z.black, COL.black, 'top,bottom');   // 防撞黄黑条
    if (tf) {
      box(x, y0 + H - 2.6, s - 0.55, 1.2, 1.3, 0.7, Z.metal, COL.metal); box(x, y0 + H - 1.85, s - 0.55, 1.3, 0.14, 0.8, Z.black, COL.black);
      for (const e of [-0.4, 0, 0.4]) box(x + e, y0 + H - 2.6, s - 0.93, 0.08, 1.1, 0.06, Z.black, COL.black);
      box(x, y0 + H - 3.4, s - 0.4, 1.5, 0.12, 1.0, Z.metal, COL.metal);
    }
  };
  const bush = (x, y, s, r, k) => {
    const c = hs(k, 3, 91) < 0.5 ? COL.tree0 : COL.tree1;
    for (const [dx, dz, q] of [[0, 0, 1], [0.6, 0.35, 0.7], [-0.55, -0.3, 0.75]]) cone(x + dx * r, y - 0.1, wz(s) + dz * r, r * q * 0.75, r * q * 1.25, Z.wall, c, 5);
  };
  const tuft = (x, y, s, k) => {
    for (let i = 0; i < 4; i++) {
      const a = (i - 1.5) * 0.16, x0 = x + (i - 1.5) * 0.14, h = 0.35 + 0.3 * hs(k, i, 92);
      sb.tri([x0 - 0.06, y, wz(s)], [x0 + 0.06, y, wz(s)], [x0 + a * 1.4, y + h, wz(s)], Z.wall, COL.tree0);
    }
  };
  const broadleaf = (x, y, s, H, k) => {   // 阔叶树：分叉的树干 + 三团树冠
    const c = hs(k, 5, 93) < 0.5 ? COL.tree0 : COL.tree1, r = H * 0.24;
    box(x, y + H * 0.27, s, 0.34, H * 0.54, 0.34, Z.ground, COL.trunk, 'top,bottom');
    for (const [dx, dy, dz, q] of [[0, 0.72, 0, 1], [0.7, 0.58, 0.2, 0.75], [-0.65, 0.6, -0.2, 0.8]]) {
      const R = r * q, cx = x + dx * r, cy = y + H * dy, cz = wz(s) + dz * r;
      sb.cylY(cx, cy - R * 0.5, cz, R, R, Z.wall, c, 7); cone(cx, cy + R * 0.5, cz, R, R * 0.55, Z.wall, c, 7);
    }
  };
  const lantern = (x, y, z, r) => {   // 灯笼：上下黑盖、鼓肚、穗子（z 是世界坐标）
    const R = [0.62, 1, 1, 0.62], Y = [-0.8, -0.35, 0.35, 0.8], n = 8;
    for (let k = 0; k < 3; k++) for (let i = 0; i < n; i++) {
      const a0 = (i / n) * 6.2832, a1 = ((i + 1) / n) * 6.2832, P = (a, j) => [x + Math.cos(a) * r * R[j], y + r * Y[j], z + Math.sin(a) * r * R[j]];
      Q(P(a0, k), P(a1, k), P(a1, k + 1), P(a0, k + 1), Z.signal, COL.lampRedOn, [Math.cos((a0 + a1) / 2), 0, Math.sin((a0 + a1) / 2)]);
    }
    for (const e of [-1, 1]) sb.box(x, y + e * r * 0.9, z, r * 0.8, r * 0.22, r * 0.8, Z.signal, COL.lampYelOn);
    sb.box(x, y - r * 1.35, z, r * 0.16, r * 0.7, r * 0.16, Z.signal, COL.lampYelOn, 'top'); sb.box(x, y + r * 1.25, z, r * 0.1, r * 0.5, r * 0.1, Z.ink, COL.black);
  };

  // ---------------- 农家房 ----------------
  let home = false;   // 正在画路通家：只有它的窗用发光的颜色，别家的窗是暗黄
  const strip = (name, s) => atlas.add(name, 48, 288, (c, w, h) => { c.fillStyle = K.red; c.fillRect(0, 0, w, h); [...s].forEach((ch, i) => text(c, ch, w / 2, h * (i + 0.5) / s.length, 40, K.black, 44)); });
  let cells = null;
  const cl = () => cells || (cells = {
    up: strip('cpU', '平安到家门'), dn: strip('cpD', '团圆过大年'), up2: strip('cpU2', '一路顺风归'), dn2: strip('cpD2', '满屋热汤香'),
    top: atlas.add('cpT', 192, 44, (c, w, h) => { c.fillStyle = K.red; c.fillRect(0, 0, w, h); text(c, '回家过年', w / 2, h / 2 + 2, 38, K.black, w - 10); }),
    fu: atlas.add('cpFu', 96, 96, (c, w, h) => { c.fillStyle = K.red; c.fillRect(0, 0, w, h); c.strokeStyle = K.yellow; c.lineWidth = 5; c.strokeRect(5, 5, w - 10, h - 10); text(c, '福', w / 2, h / 2 + 3, 70, K.black, w); }),
  });
  const lampCol = (k) => (!home ? (hs(k, 6, 5) < 0.35 ? COL.tunnelLamp : COL.markYellow) : hs(k, 5, 5) < 0.5 ? COL.tunnelLamp : COL.lampYelOn);
  // 窗：外框、窗台、玻璃、十字窗棂
  const win = (ax, x, y, z, ww, hh, n, lit, k) => {
    const P = ax === 'z' ? (u, v, o) => [x + u, y + v, z + o] : (u, v, o) => [x + n * o, y + v, z + u];
    const N = ax === 'z' ? [0, 0, 1] : [n, 0, 0];
    const r = (u0, u1, v0, v1, o, zn, c) => Q(P(u0, v0, o), P(u1, v0, o), P(u1, v1, o), P(u0, v1, o), zn, c, N);
    const a = ww / 2, b = hh / 2;
    r(-a - 0.1, a + 0.1, -b - 0.1, b + 0.1, 0, Z.trim, COL.trunk);
    r(-a, a, -b, b, 0.015, lit ? (home ? Z.signal : Z.trim) : Z.window, lit ? lampCol(k) : COL.windowC);
    r(-0.035, 0.035, -b, b, 0.03, Z.trim, COL.trunk); r(-a, a, 0.1, 0.17, 0.03, Z.trim, COL.trunk);
    if (ax === 'z') sb.box(x, y - b - 0.12, z + 0.08, ww + 0.4, 0.08, 0.2, Z.concrete, COL.curb); else sb.box(x + n * 0.08, y - b - 0.12, z, 0.2, 0.08, ww + 0.4, Z.concrete, COL.curb);
  };
  // 坡屋顶：alongX = 屋脊沿 X；瓦垄、檐口、屋脊、脊头
  const roof = (x0, x1, z0, z1, y, rh, col, alongX, ov = 0.5) => {
    const X0 = x0 - ov, X1 = x1 + ov, Z0 = z0 - ov, Z1 = z1 + ov, xm = (x0 + x1) / 2, zm = (z0 + z1) / 2, yt = y + rh, up = 0.07;
    if (alongX) {
      for (const [ze, n] of [[Z1, 1], [Z0, -1]]) {
        Q([X0, y, ze], [X1, y, ze], [X1, yt, zm], [X0, yt, zm], Z.concrete, col, [0, 1, n]);
        for (let x = X0 + 0.45; x < X1 - 0.2; x += 0.9) Q([x, y + up, ze], [x + 0.16, y + up, ze], [x + 0.16, yt + up, zm], [x, yt + up, zm], Z.ground, COL.trunk, [0, 1, n]);
        sb.box((X0 + X1) / 2, y - 0.02, ze, X1 - X0, 0.18, 0.12, Z.concrete, COL.curb);
      }
      T([X0, y, Z0], [X0, y, Z1], [X0, yt, zm], Z.wall, COL.wall0, [-1, 0, 0]); T([X1, y, Z0], [X1, y, Z1], [X1, yt, zm], Z.wall, COL.wall0, [1, 0, 0]);
      sb.box((X0 + X1) / 2, yt + 0.1, zm, X1 - X0 + 0.2, 0.28, 0.3, Z.concrete, COL.tunnelWall);
      for (const x of [X0, X1]) sb.box(x, yt + 0.32, zm, 0.26, 0.34, 0.34, Z.concrete, COL.tunnelWall, 'bottom');
    } else {
      for (const [xe, n] of [[X0, -1], [X1, 1]]) {
        Q([xe, y, Z0], [xe, y, Z1], [xm, yt, Z1], [xm, yt, Z0], Z.concrete, col, [n, 1, 0]);
        for (let z = Z0 + 0.45; z < Z1 - 0.2; z += 0.9) Q([xe, y + up, z], [xe, y + up, z + 0.16], [xm, yt + up, z + 0.16], [xm, yt + up, z], Z.ground, COL.trunk, [n, 1, 0]);
        sb.box(xe, y - 0.02, (Z0 + Z1) / 2, 0.12, 0.18, Z1 - Z0, Z.concrete, COL.curb);
      }
      T([X0, y, Z1], [X1, y, Z1], [xm, yt, Z1], Z.wall, COL.wall0, [0, 0, 1]); T([X0, y, Z0], [X1, y, Z0], [xm, yt, Z0], Z.wall, COL.wall0, [0, 0, -1]);
      sb.box(xm, yt + 0.1, (Z0 + Z1) / 2, 0.3, 0.28, Z1 - Z0 + 0.2, Z.concrete, COL.tunnelWall);
      for (const z of [Z0, Z1]) sb.box(xm, yt + 0.32, z, 0.34, 0.34, 0.26, Z.concrete, COL.tunnelWall, 'bottom');
    }
  };
  // 门（朝路，法线 n）：台阶、门框、两扇门、拉手、春联、横批、福字、门灯；red = 贴春联挂灯笼
  const door = (x, s, n, w, h, red, k, y0 = 0) => {
    const z = wz(s), C = cl();
    sb.box(x + n * 0.5, y0 + 0.08, z, 1.0, 0.16, w + 1.2, Z.concrete, COL.curb, 'bottom'); sb.box(x + n * 0.3, y0 + 0.22, z, 0.6, 0.14, w + 0.7, Z.concrete, COL.curb, 'bottom');
    const yb = y0 + 0.28;
    sb.box(x + n * 0.04, yb + h / 2, z, 0.1, h + 0.2, w + 0.3, Z.trim, COL.trunk);
    for (const e of [-1, 1]) { sb.box(x + n * 0.1, yb + h / 2, z + e * w / 4, 0.06, h, w / 2 - 0.06, Z.paint, COL.car3); sb.box(x + n * 0.15, yb + h * 0.45, z + e * 0.12, 0.06, 0.28, 0.06, Z.trim, COL.markYellow); }
    if (red) {
      const two = hs(k, 6, 94) < 0.5;
      signX(two ? C.up : C.up2, x + n * 0.1, yb + h / 2, s + (n < 0 ? -1 : 1) * (w / 2 + 0.38), 0.36, h * 0.92, n);
      signX(two ? C.dn : C.dn2, x + n * 0.1, yb + h / 2, s - (n < 0 ? -1 : 1) * (w / 2 + 0.38), 0.36, h * 0.92, n);
      signX(C.top, x + n * 0.12, yb + h + 0.32, s, w * 1.1, 0.36, n);
      for (const e of [-1, 1]) signX(C.fu, x + n * 0.145, yb + h * 0.66, s + e * w / 4, 0.4, 0.4, n);
      for (const e of [-1, 1]) lantern(x + n * 0.55, yb + h + 0.25, z + e * (w / 2 + 0.45), 0.27);
    }
    sb.box(x + n * 0.3, yb + h + 0.62, z, 0.8, 0.1, w + 1.8, Z.concrete, COL.tunnelWall);   // 雨搭
    sb.box(x + n * 0.18, yb + h + 0.5, z, 0.14, 0.12, 0.3, Z.signal, COL.lampYelOn);
  };
  // 一栋房：sd 左右，xnear 离路中心最近的墙，s 中心位置，w 宽（X），d 深（沿路），floors 层数，pl 亮窗比例
  const house = (sd, xnear, s, w, d, floors, pl, k, opt = {}) => {
    const xc = sd * (xnear + w / 2), cz = wz(s), h = floors * 3.1, big = opt.big, red = opt.red !== false, n = -sd;
    sb.box(xc, h / 2, cz, w, h, d, Z.wall, WALLS[Math.floor(hs(k, 1, 1) * 5)], 'bottom,top');
    sb.box(xc, 0.25, cz, w + 0.12, 0.5, d + 0.12, Z.concrete, COL.concrete, 'bottom');   // 勒脚
    const alongX = hs(k, 4, 1) < 0.4, rh = 1.5 + floors * 0.4 + hs(k, 2, 1) * 0.5;
    roof(xc - w / 2, xc + w / 2, cz - d / 2, cz + d / 2, h, rh, ROOFS[Math.floor(hs(k, 3, 1) * 5)], alongX);
    for (let f = 1; f < floors; f++) sb.box(xc, f * 3.1, cz, w + 0.14, 0.16, d + 0.14, Z.concrete, COL.curb, 'bottom');   // 层线
    const ww = big ? 1.4 : 1.1, hh = big ? 1.3 : 1.1, nz = Math.max(1, Math.floor(w / 3)), ns = Math.max(2, Math.floor(d / 3.2)), xf = xc + n * (w / 2 + 0.06), zf = cz + d / 2 + 0.07;
    const di = Math.floor(ns / 2), at = (i) => cz - d / 2 + (i + 0.5) * d / ns;
    for (let f = 0; f < floors; f++) {
      const y = f * 3.1 + 1.8;
      for (let i = 0; i < nz; i++) win('z', xc - w / 2 + (i + 0.5) * w / nz, y, zf, ww, hh, 1, big || hs(k, 10 + f, i) < pl, k + i);
      for (let i = 0; i < ns; i++) if (f > 0 || i !== di) win('x', xf, y, at(i), ww, hh, n, big || hs(k, 20 + f, i) < pl, k + 7 + i);
    }
    if (!opt.nodoor) door(xc + n * w / 2, -at(di), n, 1.4, 2.2, red, k);
    // 烟囱、空调外机、落水管、太阳能热水器、卫星锅
    const cx = xc + (hs(k, 31, 1) - 0.5) * w * 0.4, cs = cz + (hs(k, 31, 2) - 0.5) * d * 0.5;
    sb.box(cx, h + rh * 0.75 + 0.5, cs, 0.6, rh * 0.7 + 1.0, 0.6, Z.concrete, COL.tunnelWall, 'bottom'); sb.box(cx, h + rh * 1.1 + 1.0, cs, 0.8, 0.16, 0.8, Z.concrete, COL.curb); if (world.chim8) world.chim8.push([cx, h + rh * 1.1 + 1.1, cs]);   // FIX8：烟囱的位置，第 8 段冒炊烟用
    sb.box(xc + n * (w / 2 + 0.1), h / 2, cz + d / 2 - 0.15, 0.12, h, 0.12, Z.metal, COL.metal, 'bottom');
    if (hs(k, 32, 1) < 0.55) { const ax = xc + n * w * 0.28, ay = floors > 1 ? 3.7 : 0.75; sb.box(ax, ay, zf + 0.2, 0.9, 0.65, 0.4, Z.trim, COL.trim); sb.discZ(ax - 0.12, ay, zf + 0.42, 0.24, Z.black, COL.black, 8); }
    if (hs(k, 33, 1) < 0.4) { const X = xc - n * w * 0.1; sb.cylY(X, h + rh * 0.8, cz, 0.25, 0.9, Z.metal, COL.metal, 6); Q([X - 0.8, h + rh * 0.45, cz + 1.4], [X + 0.8, h + rh * 0.45, cz + 1.4], [X + 0.8, h + rh + 0.5, cz + 0.2], [X - 0.8, h + rh + 0.5, cz + 0.2], Z.glass, COL.glass, [0, 1, 1]); }
    if (hs(k, 34, 1) < 0.35) { const dx = xc + n * (w / 2 - 0.4); sb.box(dx, h + 0.7, cz + d / 2 - 0.3, 0.1, 1.2, 0.1, Z.metal, COL.metal); sb.discZ(dx, h + 1.3, cz + d / 2 - 0.1, 0.55, Z.trim, COL.trim, 10); }
    if (red && hs(k, 35, 1) < 0.7) for (let i = 0; i < 5; i++) { const zz = cz - d / 2 + 0.6 + i * 0.28; sb.box(xf + n * 0.08, 2.0, zz, 0.14, 1.0, 0.16, Z.mark, i % 2 ? COL.markYellow : COL.signRed); }   // 檐下挂的玉米和辣椒
    return { xc, cz, h };
  };
  // 院墙：沿路一面（留门口）+ 前后两面；墙脚、压顶瓦、门楼（tile）、对开铁门、春联
  const yard = (sd, s0, s1, xin, YW, k, gate) => {
    const H = 1.7, g = gate || { c: (s0 + s1) / 2 + (hs(k, 6, 1) - 0.5) * 4, w: 2.6 }, x = sd * xin, n = -sd;
    const wl = (X, S, dx, ds) => {
      box(X, H / 2, S, dx, H, ds, Z.wall, COL.wall2, 'bottom'); box(X, 0.22, S, dx + 0.1, 0.44, ds + 0.02, Z.concrete, COL.concrete, 'bottom');
      box(X, H + 0.06, S, dx + (dx > ds ? 0 : 0.28), 0.12, ds + (dx > ds ? 0.28 : 0), Z.concrete, COL.tunnelWall); box(X, H + 0.17, S, dx > ds ? dx : 0.18, 0.12, dx > ds ? 0.18 : ds, Z.concrete, COL.trunk, 'bottom');
    };
    const seg = (a, b) => { if (b - a > 0.2) { wl(x, (a + b) / 2, 0.3, b - a); for (let q = a + 2.5; q < b - 0.5; q += 2.5) box(x + n * 0.1, H / 2, q, 0.24, H, 0.36, Z.wall, COL.wall0, 'bottom'); } };
    seg(s0, g.c - g.w / 2); seg(g.c + g.w / 2, s1);
    for (const e of [-1, 1]) { const q = g.c + e * (g.w / 2 + 0.1); box(x, 1.25, q, 0.6, 2.5, 0.6, Z.concrete, COL.curb, 'bottom'); box(x, 0.3, q, 0.75, 0.6, 0.75, Z.concrete, COL.concrete, 'bottom'); signX(e * -sd > 0 ? cl().up : cl().dn, x + n * 0.31, 1.45, q, 0.34, 1.7, n); signZ(cl().fu, x, 1.9, q - 0.31, 0.42, 0.42); }
    const L = g.w + 1.2;
    box(x, 2.62, g.c, 0.7, 0.24, L, Z.trim, COL.trunk); signX(cl().top, x + n * 0.36, 2.62, g.c, 1.4, 0.3, n);
    roof(x - 0.45, x + 0.45, wz(g.c) - L / 2, wz(g.c) + L / 2, 2.78, 0.6, COL.tunnelWall, false, 0.3);
    for (const e of [-1, 1]) lantern(x + n * 0.5, 2.1, wz(g.c + e * (g.w / 2 - 0.15)), 0.26);
    if (!gate) for (const e of [-1, 1]) { box(x, 1.2, g.c + e * g.w / 4, 0.08, 2.1, g.w / 2 - 0.05, Z.paint, COL.car3); for (const yy of [0.5, 1.2, 1.9]) box(x + n * 0.06, yy, g.c + e * g.w / 4, 0.06, 0.08, g.w / 2 - 0.2, Z.black, COL.black); signX(cl().fu, x + n * 0.1, 1.5, g.c + e * g.w / 4, 0.5, 0.5, n); }
    flat(sd * 14.5, x, g.c - g.w / 2, g.c + g.w / 2, 0.03, Z.concrete, COL.curb);   // 门口的水泥坡
    for (const [s, p] of [[s0, 1], [s1, 2]]) if (hs(k, 7, p) < 0.8) wl(sd * (xin + YW / 2), s, YW, 0.3);
  };
  return { Q, T, box, flat, cone, wire, sag, signZ, signX, sign, board, pole, bush, tuft, broadleaf, lantern, win, roof, door, house, yard, wz, cells: cl, setHome(v) { home = v; } };
}
