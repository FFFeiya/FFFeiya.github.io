// 第 4、5 段共用的景物零件：头顶大牌、路面导流线、行道树、电线杆、门面、停着的车……全部用 Builder 的盒子和面片搭，和第一章同一种做法。
// 坐标：X 右为正（路中心附近为 0），z 参数 = 沿路米数（世界 Z = -z）。s = ±1 是路的哪一边。
import { Z, COL } from './viewconfig.js';
import * as THREE from 'three';
import { Builder } from './geom.js';
import { Atlas, SIGN_KEYS, K, text } from './textures.js';

export const hsh = (a, b, c) => Drive.hash01(a, b, c);

export class Props {
  constructor(world, kit) { Object.assign(this, kit); this.w = world; this.wz = (z) => -z; this.atlas = new Atlas(2048, 3072); this.tb = new Builder(); }   // 牌子多，自己一张图集（公共的那张放不下）
  // 建完：牌面合成一个网格挂到 deco 上（再开一局时换掉旧的）
  finish() {
    const o = this.w.props45; if (o) { this.w.scene.remove(o); o.geometry.dispose(); if (this.w.props45Tex) this.w.props45Tex.dispose(); }
    if (this.atlas.y + this.atlas.rowH > 3072) console.error('牌子图集放不下：' + (this.atlas.y + this.atlas.rowH));
    const tex = (this.w.props45Tex = this.atlas.texture()), m = (this.w.props45 = new THREE.Mesh(this.tb.build(), this.w.ink.material({ obj: 1, map: tex, keys: SIGN_KEYS, clip: true })));
    m.frustumCulled = false; this.w.scene.add(m);
  }

  // 按朝向补正绕序的四边形
  Q(a, b, c, d, zone, col, h) {
    const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
    if (n[0] * h[0] + n[1] * h[1] + n[2] * h[2] < 0) this.sb.quad(a, d, c, b, zone, col); else this.sb.quad(a, b, c, d, zone, col);
  }
  cell(key, w, h, bg, lines, draw) {
    return this.atlas.add(key, w, h, (c, W, H) => {
      c.fillStyle = bg; c.fillRect(0, 0, W, H);
      const fg = bg === K.white || bg === K.yellow ? K.black : bg === K.black ? K.yellow : K.white;
      if (draw) draw(c, W, H, fg);
      else lines.forEach((s, i) => text(c, s, W / 2, H * (i + 0.5) / lines.length, Math.min(110, H / lines.length * 0.7), fg, W - 30));
    });
  }
  // 贴在楼上、朝路的牌面：s 边、x 面、沿路中心 z、宽 w（沿路）、高 h
  faceSign(cell, s, x, y, z, w, h) {
    const a = -(z + w / 2), b = -(z - w / 2), u = [cell.u0, cell.v0, cell.u1, cell.v0, cell.u1, cell.v1, cell.u0, cell.v1];
    const [l, r] = s > 0 ? [a, b] : [b, a];
    this.tb.quad([x, y - h / 2, l], [x, y - h / 2, r], [x, y + h / 2, r], [x, y + h / 2, l], Z.signFace, COL.signWhite, u);
  }
  // 朝路的窗 / 门（贴面）
  faceQuad(s, x, y0, y1, z0, z1, zone, col) { this.Q([x, y0, -z0], [x, y0, -z1], [x, y1, -z1], [x, y1, -z0], zone, col, [-s, 0, 0]); }
  backQuad(z, x0, x1, y0, y1, zone, col) { this.sb.quad([x0, y0, -z], [x1, y0, -z], [x1, y1, -z], [x0, y1, -z], zone, col); }   // 迎着玩家的面

  // ---- 牌 ----
  sign(key, z, x, y, w, h, bg, lines, draw) {
    const cell = this.cell(key, 288, Math.round(288 * h / w), bg, lines, draw);
    for (const d of [-w * 0.35, w * 0.35]) this.sb.box(x + d, (y - h / 2) / 2, -z - 0.1, 0.18, y - h / 2, 0.18, Z.metal, COL.metal);
    this.sb.box(x, y, -z - 0.08, w + 0.16, h + 0.16, 0.1, Z.metal, COL.metal);
    this.w._sign(this.tb, cell, x, y, -z, w, h);
  }
  // 头顶大牌（和第一章的机场大牌同一种架子）
  gantry(key, z, bg, lines, draw) {
    const H = 7.6, px = this.RH + 1.6;
    const cell = this.cell(key, 512, 205, bg, lines, draw || ((c, W, Hh, fg) => {
      c.strokeStyle = fg; c.lineWidth = 7; c.strokeRect(9, 9, W - 18, Hh - 18);
      lines.forEach((s, i) => text(c, s, W / 2, Hh * (i + 0.62) / (lines.length + 0.24), i ? 58 : 76, fg, W - 50));
    }));
    for (const s of [-1, 1]) { this.sb.box(s * px, H / 2, -z, 0.45, H, 0.45, Z.metal, COL.metal); this.sb.box(s * px, 0.25, -z, 0.9, 0.5, 0.9, Z.concrete, COL.concrete); }
    this.sb.box(0, H + 0.2, -z, px * 2 + 0.4, 0.4, 0.4, Z.metal, COL.metal);
    this.sb.box(0, H - 0.6, -z, px * 2, 0.2, 0.2, Z.metal, COL.metal);
    for (let x = -px + 2; x < px; x += 2.4) this.sb.box(x, H - 0.2, -z, 0.14, 0.7, 0.14, Z.metal, COL.metal);
    this.sb.box(1.7, H + 1.6, -z - 0.15, 7.7, 3.2, 0.2, Z.metal, COL.metal);
    this.w._sign(this.tb, cell, 1.7, H + 1.6, -z + 0.06, 7.5, 3.0);
  }
  // 三角警告牌（黄底黑边）
  warn(key, z, x, ch) {
    this.sb.box(x, 1.4, -z - 0.06, 0.14, 2.8, 0.14, Z.metal, COL.metal);
    const cell = this.cell('w' + ch, 160, 144, K.white, [], (c, W, H) => {
      c.fillStyle = K.black; c.beginPath(); c.moveTo(W / 2, 4); c.lineTo(W - 4, H - 6); c.lineTo(4, H - 6); c.fill();
      c.fillStyle = K.yellow; c.beginPath(); c.moveTo(W / 2, 26); c.lineTo(W - 22, H - 17); c.lineTo(22, H - 17); c.fill();
      text(c, ch, W / 2, H * 0.66, 62, K.black, 70);
    });
    this.sb.box(x, 3.4, -z - 0.05, 1.8, 1.64, 0.06, Z.metal, COL.metal);
    this.w._sign(this.tb, cell, x, 3.4, -z, 1.7, 1.54);
  }

  // ---- 路面 ----
  flat(x0, x1, z0, z1, y, zone, col) { this.sb.flat(Math.min(x0, x1), Math.max(x0, x1), -z1, -z0, y, zone, col); }
  // 横向减速标线：n 组，每组 3 道
  rumble(z, n, step = 14) {
    for (let k = 0; k < n; k++) for (let j = 0; j < 3; j++) { const zz = z + k * step + j * 0.9; this.flat(-1.4, 5.0, zz, zz + 0.4, this.yM * 1.2, Z.mark, COL.markWhite); }
  }
  // 路面字（写在同向两条道上，字拉长）
  roadText(key, z, ch, lanes = [2, 3]) {
    const cell = this.cell('rt' + key, 128, 256, K.gray, [], (c, W, H) => { c.save(); c.scale(1, 2); text(c, ch, W / 2, H / 4, 118, K.white, W); c.restore(); });
    for (const l of lanes) this.w._flatSign(this.tb, cell, this.w.X(l), -z, 1.7, 4.2);
  }
  // 路面箭头（直行）
  arrow(z, lanes = [2, 3]) {
    const y = this.yM * 1.2;
    for (const l of lanes) { const x = this.w.X(l); this.flat(x - 0.1, x + 0.1, z, z + 3.2, y, Z.mark, COL.markWhite); this.sb.tri([x - 0.5, y, -(z + 3)], [x + 0.5, y, -(z + 3)], [x, y, -(z + 5)], Z.mark, COL.markWhite); }
  }
  // 人行横道预告的菱形
  diamond(z, lanes = [2, 3]) {
    const y = this.yM * 1.2;
    for (const l of lanes) { const x = this.w.X(l), L = (x0, z0, x1, z1) => this.Q([x0 - 0.09, y, -z0], [x0 + 0.09, y, -z0], [x1 + 0.09, y, -z1], [x1 - 0.09, y, -z1], Z.mark, COL.markWhite, [0, 1, 0]); L(x, z, x - 0.7, z + 1.6); L(x, z, x + 0.7, z + 1.6); L(x - 0.7, z + 1.6, x, z + 3.2); L(x + 0.7, z + 1.6, x, z + 3.2); }
  }
  // 路边开口：从路肩到外面的一块路面（前后斜角），带边线和导流线。xOut 外沿
  bay(s, z0, z1, xOut, taper = 10, col = COL.roadEmerg) {
    const xi = s * this.RH, xo = s * xOut, y = 0.176, ym = 0.188;
    this.Q([xi, y, -z0], [xi, y, -z1], [xo, y, -(z1 - taper)], [xo, y, -(z0 + taper)], Z.road, col, [0, 1, 0]);
    const ln = (xa, za, xb, zb, t = 0.14) => this.Q([xa - t / 2, ym, -za], [xa + t / 2, ym, -za], [xb + t / 2, ym, -zb], [xb - t / 2, ym, -zb], Z.mark, COL.markWhite, [0, 1, 0]);
    ln(xi + s * 0.6, z0 + 0.6, xo - s * 0.2, z0 + taper); ln(xo - s * 0.2, z0 + taper, xo - s * 0.2, z1 - taper); ln(xo - s * 0.2, z1 - taper, xi + s * 0.6, z1 - 0.6);
    for (let z = z0 + 4; z < z1 - 4; z += 5) this.flat(xi + s * 0.12, xi + s * 0.28, z, z + 2.5, ym, Z.mark, COL.markWhite);
  }
  // 导流区：三角形边 + 人字斜线（x0..x1 宽，从 z0 张开到 z1）
  chevron(x0, x1, z0, z1, y) {
    const xm = (x0 + x1) / 2, at = (z) => (z - z0) / (z1 - z0) * (x1 - x0) / 2;
    for (const s of [-1, 1]) this.Q([xm - 0.07, y, -z0], [xm + 0.07, y, -z0], [xm + s * (x1 - x0) / 2 + 0.07, y, -z1], [xm + s * (x1 - x0) / 2 - 0.07, y, -z1], Z.mark, COL.markWhite, [0, 1, 0]);
    for (let z = z0 + 4; z < z1 - 0.6; z += 2) for (const s of [-1, 1]) { const w = at(z); this.Q([xm, y, -(z - 1.2)], [xm, y, -(z - 0.6)], [xm + s * w, y, -(z + 0.6)], [xm + s * w, y, -z], Z.mark, COL.markWhite, [0, 1, 0]); }
  }
  parkLines(x0, x1, z0, z1, step, y = 0.188) { for (let z = z0; z <= z1; z += step) this.flat(x0, x1, z - 0.06, z + 0.06, y, Z.mark, COL.markWhite); }

  // ---- 护栏立柱、轮廓标 ----
  railPosts(a, b, step, skip) {
    for (let z = a; z < b; z += step) for (const s of [-1, 1]) {
      if (skip(z, s)) continue;
      this.sb.box(s * 13.75, 0.45, -z, 0.16, 0.9, 0.16, Z.metal, COL.metal, 'bottom');
      this.sb.box(s * 13.5, 0.78, -(z - 0.1), 0.1, 0.14, 0.04, Z.trim, COL.signWhite);
    }
  }
  delineator(x, z) {
    this.sb.box(x, 0.5, -z, 0.16, 1.0, 0.12, Z.trim, COL.signWhite, 'bottom'); this.sb.box(x, 0.74, -z + 0.01, 0.18, 0.2, 0.14, Z.black, COL.black, 'bottom');
  }
  kmPost(z, x, n) {
    const cell = this.cell('km' + n, 96, 128, K.blue, [], (c, W, H, fg) => { text(c, 'G31', W / 2, 34, 34, fg, 80); text(c, String(n), W / 2, 90, 58, fg, 80); });
    this.sb.box(x, 0.35, -z - 0.05, 0.1, 0.7, 0.1, Z.metal, COL.metal); this.sb.box(x, 1.1, -z - 0.05, 0.74, 0.94, 0.06, Z.metal, COL.metal); this.w._sign(this.tb, cell, x, 1.1, -z, 0.66, 0.86);
  }
  sos(x, z) {   // 路边求助电话
    this.sb.box(x, 0.75, -z, 0.34, 1.5, 0.34, Z.trim, COL.signOrange, 'bottom'); this.sb.box(x, 1.2, -z + 0.18, 0.22, 0.3, 0.04, Z.black, COL.black); this.sb.box(x, 1.8, -z, 0.5, 0.4, 0.1, Z.paint, COL.signBlue);
  }

  // ---- 植物 ----
  poplar(x, z, h, w, tc) {
    this.sb.box(x, h * 0.2, -z, 0.28, h * 0.4, 0.28, Z.wall, COL.trunk, 'bottom'); this.sb.box(x, 0.45, -z, 0.32, 0.9, 0.32, Z.wall, COL.signWhite, 'bottom,top');
    const y = 2.45, c = h * 1.02 - y;   // 树冠全在头顶裁剪高度以上：镜头旁边的树被裁掉以后只剩树干，不会剩一个空盒子
    this.sb.box(x, y + c * 0.26, -z, w, c * 0.52, w, Z.wall, tc); this.sb.box(x, y + c * 0.66, -z, w * 0.78, c * 0.32, w * 0.78, Z.wall, tc, 'bottom'); this.sb.box(x, y + c * 0.91, -z, w * 0.45, c * 0.18, w * 0.45, Z.wall, tc, 'bottom');
  }
  tree(x, z, h, w, tc) {
    this.sb.box(x, h * 0.35, -z, 0.4, h * 0.7, 0.4, Z.metal, COL.trunk, 'bottom'); this.sb.box(x, h * 0.75, -z, w, h * 0.5, w, Z.wall, tc); this.sb.box(x, h * 1.08, -z, w * 0.62, h * 0.28, w * 0.62, Z.wall, tc, 'bottom');
  }
  streetTree(x, z, h, w, tc) {   // 市区：树池 + 树
    this.sb.box(x, 0.24, -z, 1.4, 0.2, 1.4, Z.concrete, COL.curb, 'bottom'); this.sb.box(x, h * 0.35, -z, 0.3, h * 0.7, 0.3, Z.metal, COL.trunk, 'bottom'); this.sb.box(x, h * 0.78, -z, w, h * 0.45, w, Z.wall, tc);
  }
  bush(x, z, w, h, tc) { this.sb.box(x, 0.16 + h / 2, -z, w, h, w * 1.4, Z.wall, tc, 'bottom'); this.sb.box(x + w * 0.1, 0.16 + h, -z, w * 0.55, h * 0.5, w * 0.8, Z.wall, tc, 'bottom'); }
  planter(x, z, w, len) { this.sb.box(x, 0.4, -z, w, 0.5, len, Z.concrete, COL.curb, 'bottom'); this.sb.box(x, 0.85, -z, w - 0.2, 0.5, len - 0.2, Z.wall, COL.tree1, 'bottom'); }

  // ---- 电线杆（两根横担）和电线 ----
  poles(x, a, b, step, skip) {
    let last = null;
    for (let z = a; z < b; z += step) {
      if (skip(z)) { last = null; continue; }
      this.sb.box(x, 4.2, -z, 0.26, 8.4, 0.26, Z.concrete, COL.concrete, 'bottom');
      for (const y of [7.6, 8.1]) this.sb.box(x, y, -z, 2.0, 0.14, 0.14, Z.metal, COL.metal);
      for (const d of [-0.9, 0, 0.9]) this.sb.box(x + d, 8.28, -z, 0.14, 0.24, 0.14, Z.trim, COL.signWhite);
      if (last !== null) for (const d of [-0.9, 0.9]) {
        const m = (last + z) / 2, n = 8.38, q = 7.95;
        for (const [p, u, yp, yu] of [[last, m, n, q], [m, z, q, n]]) this.Q([x + d - 0.03, yp, -p], [x + d + 0.03, yp, -p], [x + d + 0.03, yu, -u], [x + d - 0.03, yu, -u], Z.black, COL.black, [0, -1, 0]);
      }
      last = z;
    }
  }
  pylon(x, z, H = 26) {   // 高压铁塔：四条斜腿 + 三层横担
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const p = (k) => [x + sx * (2.6 * (1 - k) + 0.3 * k), H * k, -z + sz * (2.6 * (1 - k) + 0.3 * k)], a = p(0), b = p(1);
      this.Q([a[0] - 0.12, a[1], a[2]], [a[0] + 0.12, a[1], a[2]], [b[0] + 0.12, b[1], b[2]], [b[0] - 0.12, b[1], b[2]], Z.metal, COL.metal, [0, 0, 1]);
    }
    for (const [k, w] of [[0.25, 4.2], [0.5, 2.9], [0.66, 9], [0.8, 11], [0.94, 7]]) this.sb.box(x, H * k, -z, w, 0.3, 0.3, Z.metal, COL.metal);
  }

  // ---- 街边小件 ----
  bin(x, z) { this.sb.box(x, 0.6, -z, 0.6, 0.85, 0.5, Z.trim, COL.signGreen, 'bottom'); this.sb.box(x, 1.06, -z, 0.68, 0.1, 0.58, Z.black, COL.black); }
  ebike(x, z, col) {
    for (const d of [-0.55, 0.55]) this.sb.wheel(x, 0.44, -z + d, 0.27, 0.1, Z.black, COL.tyre, 8);
    this.sb.box(x, 0.66, -z, 0.22, 0.28, 0.9, Z.paint, col); this.sb.box(x, 0.88, -z + 0.3, 0.26, 0.12, 0.5, Z.black, COL.black); this.sb.box(x, 0.9, -z - 0.5, 0.1, 0.6, 0.1, Z.metal, COL.metal); this.sb.box(x, 1.2, -z - 0.46, 0.6, 0.06, 0.06, Z.black, COL.black);
  }
  tyres(x, z, n = 3) { for (let k = 0; k < n; k++) { this.sb.cylY(x, 0.17 + k * 0.25, -z, 0.42, 0.24, Z.black, COL.tyre, 10); this.sb.cylY(x, 0.18 + k * 0.25, -z, 0.2, 0.245, Z.trim, COL.trim, 8); } }
  crates(x, z, n, col) { for (let k = 0; k < n; k++) this.sb.box(x + (k % 2) * 0.66, 0.36 + Math.floor(k / 2) * 0.4, -z, 0.6, 0.38, 0.5, Z.trim, col, 'bottom'); }
  table(x, z) { this.sb.box(x, 0.85, -z, 0.9, 0.08, 0.9, Z.trim, COL.signWhite); this.sb.box(x, 0.5, -z, 0.14, 0.66, 0.14, Z.metal, COL.metal); for (const [a, b] of [[-0.8, 0], [0.8, 0], [0, 0.8]]) this.sb.box(x + a, 0.38, -z + b, 0.34, 0.44, 0.34, Z.trim, COL.signRed, 'bottom'); }
  cone(x, z) { this.sb.box(x, 0.2, -z, 0.5, 0.08, 0.5, Z.black, COL.black); this.sb.box(x, 0.5, -z, 0.3, 0.56, 0.3, Z.trim, COL.signOrange, 'bottom'); this.sb.box(x, 0.56, -z, 0.32, 0.14, 0.32, Z.trim, COL.signWhite, 'bottom'); }
  busStop(s, z, x, name) {   // 候车亭：两根柱、顶、背板、凳子、站牌
    this.sb.box(x, 2.7, -z, 1.7, 0.16, 5.4, Z.concrete, COL.signBlue);
    for (const d of [-2.4, 2.4]) this.sb.box(x + s * 0.7, 1.4, -z + d, 0.14, 2.6, 0.14, Z.metal, COL.metal);
    this.faceQuad(s, x + s * 0.68, 0.7, 2.4, z - 2.2, z + 0.3, Z.glass, COL.terminalGlass);
    const c = this.cell('bus' + name, 128, 160, K.blue, [name, '公交站']);
    this.faceSign(this.cell('busad' + name, 160, 128, K.yellow, ['速通', '驾校']), s, x + s * 0.66, 1.55, z + 1.4, 1.9, 1.5);
    this.sb.box(x + s * 0.3, 0.55, -z, 0.4, 0.1, 3.6, Z.trim, COL.trim); for (const d of [-1.4, 1.4]) this.sb.box(x + s * 0.3, 0.33, -z + d, 0.3, 0.34, 0.12, Z.metal, COL.metal);
    this.sb.box(x - s * 0.3, 1.3, -(z - 3.6) - 0.06, 0.12, 2.3, 0.12, Z.metal, COL.metal); this.sb.box(x - s * 0.3, 2.6, -(z - 3.6) - 0.05, 1.1, 1.3, 0.08, Z.metal, COL.metal);
    this.w._sign(this.tb, c, x - s * 0.3, 2.6, -(z - 3.6), 1.0, 1.2);
  }
  // 底商门面：贴在楼朝路的那一面。x 墙面；一间一间：橱窗 / 卷帘门 / 门、门头牌、雨棚
  shopfront(s, x, z0, z1, names, seed, mode = 0) {
    const n = Math.max(1, Math.floor((z1 - z0) / 5)), w = (z1 - z0) / n, e = s * -0.03;
    for (let i = 0; i < n; i++) {
      const a = z0 + i * w + 0.25, b = z0 + (i + 1) * w - 0.25, r = hsh(seed, i, 51), nm = names[Math.floor(hsh(seed, i, 52) * names.length)], bg = [K.red, K.blue, K.yellow, K.green][Math.floor(hsh(seed, i, 53) * 4)];
      if (r < 0.28) { this.faceQuad(s, x + e, 0.2, 2.7, a, b, Z.metal, COL.metal); for (let y = 0.7; y < 2.6; y += 0.5) this.faceQuad(s, x + e * 2, y, y + 0.05, a, b, Z.black, COL.black); }   // 卷帘门
      else { const m = a + (b - a) * 0.62; this.faceQuad(s, x + e, 0.7, 2.6, a, m - 0.2, Z.glass, COL.glass); this.faceQuad(s, x + e, 0.2, 2.6, m, b, Z.glass, COL.terminalGlass); this.faceQuad(s, x + e * 2, 1.2, 1.3, m + 0.1, m + 0.4, Z.trim, COL.trim); }
      const c = this.cell('sf' + nm + bg, 192, 56, bg, [nm]);
      this.sb.box(x - s * 0.08, 3.1, -(a + b) / 2, 0.14, 0.85, b - a, Z.trim, COL.trim); this.faceSign(c, s, x - s * 0.17, 3.1, (a + b) / 2, b - a - 0.1, 0.75);
      if (hsh(seed, i, 54) < 0.5) {   // 雨棚（斜面，迎着玩家那一侧补三角）
        const xo = x - s * 1.2, cc = [COL.signRed, COL.signBlue, COL.signGreen][Math.floor(hsh(seed, i, 55) * 3)];
        this.Q([x, 2.72, -a], [x, 2.72, -b], [xo, 2.3, -b], [xo, 2.3, -a], Z.paint, cc, [0, 1, 0]); this.Q([xo, 2.3, -a], [xo, 2.3, -b], [xo, 2.1, -b], [xo, 2.1, -a], Z.trim, COL.trim, [-s, 0, 0]);
        this.sb.quad([x, 2.3, -a], [xo, 2.3, -a], [xo, 2.305, -a], [x, 2.72, -a], Z.paint, cc);
      }
      if (mode && hsh(seed, i, 56) < 0.6) { this.faceQuad(s, x + e, 4.4, 5.8, a + 0.5, a + 2.0, Z.glass, COL.windowC); this.faceQuad(s, x + e, 4.4, 5.8, b - 2.0, b - 0.5, Z.glass, COL.windowC); this.sb.box(x - s * 0.22, 4.0, -(b - 0.6), 0.4, 0.6, 0.8, Z.trim, COL.trim); }
    }
  }
  // 停着的大货车（静态，和 vehicles.js 的货车同一种画法，简化）
  lorry(x, z, col, L = 8.5, W = 2.4) {
    const b = this.sb, Zc = -z, y = 0.17;
    b.box(x, y + 0.6, Zc + 0.3, W - 0.5, 0.5, L - 0.6, Z.black, COL.black); b.box(x, y + 1.7, Zc - L / 2 + 1.1, W - 0.1, 2.2, 2.2, Z.paint, COL.truckCab);
    b.box(x, y + 2.2, Zc + 1.2, W, 2.8, L - 2.4, Z.paint, col); b.box(x, y + 2.2, Zc + L / 2 + 0.02, 0.06, 2.5, 0.04, Z.black, COL.black);
    for (const s of [-1, 1]) { b.box(x + s * (W / 2 - 0.25), y + 0.75, Zc + L / 2 + 0.03, 0.34, 0.2, 0.04, Z.trim, COL.tailLight); for (const d of [-L / 2 + 1.3, L / 2 - 2.4, L / 2 - 1.3]) b.wheel(x + s * (W / 2 - 0.2), y + 0.48, Zc + d, 0.48, 0.3, Z.black, COL.tyre); }
    for (let d = -L / 2 + 2.6; d < L / 2; d += 1.4) b.box(x, y + 3.66, Zc + d, W, 0.12, 0.12, Z.black, COL.black, 'bottom');
  }
}
