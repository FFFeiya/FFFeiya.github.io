// 尾声的静态景物（清晨）：村里的院子（0~230 米）→ 田、大棚、菜地 → 第一个路口 → 河堤和杨树。沿路的字按 credits9.js 画。
// 坐标：X 右为正，沿路米数 s（世界 Z = -s）。路面半宽 kit.RH，站着的人在 people9.js。
import * as THREE from 'three';
import { Z, COL } from './viewconfig.js';
import { K, text } from './textures.js';
import { makeKit } from './kit78.js';
import { Country } from './country3.js';
import { CREDITS9 } from './credits9.js';
import { PEOPLE, FEI, SPOTS } from './people9.js';

const hs = (a, b, c) => Drive.hash01(a, b, c);
const END = 1640;
const P = -1;

function emptyTrike(Builder) {   // 停在路边的货三轮（没人）：车斗、栏板、车架、前叉、车把、座、三个轮、斗里的筐
  const b = new Builder();
  b.box(0, 0.6, 0.7, 1.25, 0.14, 1.6, Z.paint, P); for (const s of [-1, 1]) { b.box(s * 0.6, 0.85, 0.7, 0.07, 0.4, 1.6, Z.paint, P); b.box(s * 0.6, 1.08, 0.7, 0.1, 0.06, 1.66, Z.black, COL.black); }
  for (const z of [1.48, -0.1]) b.box(0, 0.85, z, 1.2, 0.4, 0.07, Z.paint, P); for (const s of [-1, 1]) b.box(s * 0.48, 0.78, 1.53, 0.18, 0.14, 0.04, Z.trim, COL.tailLight); b.box(0, 0.74, 1.53, 0.36, 0.14, 0.03, Z.trim, COL.plate);
  b.box(0, 0.5, -0.6, 0.36, 0.2, 1.4, Z.black, COL.black); b.box(0, 0.72, -0.25, 0.5, 0.18, 0.5, Z.black, COL.black); for (const s of [-1, 1]) b.box(s * 0.12, 0.75, -1.28, 0.06, 0.8, 0.08, Z.metal, COL.metal);
  b.wheel(0, 0.38, -1.3, 0.38, 0.14, Z.black, COL.tyre, 10); for (const s of [-1, 1]) { b.wheel(s * 0.64, 0.4, 0.9, 0.4, 0.16, Z.black, COL.tyre, 10); b.wheel(s * 0.73, 0.4, 0.9, 0.16, 0.06, Z.trim, COL.trim, 6); b.box(s * 0.64, 0.86, 0.9, 0.22, 0.06, 0.9, Z.black, COL.black); }
  b.box(0, 1.12, -1.12, 0.85, 0.06, 0.06, Z.black, COL.black); b.box(0, 0.95, -1.4, 0.22, 0.22, 0.12, Z.trim, COL.headLight); b.box(0, 0.8, -1.3, 0.3, 0.06, 0.7, Z.paint, P);
  for (const s of [-1, 1]) for (const z of [0.4, 1.08]) b.box(s * 0.28, 0.95, z, 0.5, 0.45, 0.6, Z.wall, COL.straw ?? COL.truck1); for (let i = 0; i < 8; i++) b.box(-0.4 + (i % 4) * 0.27, 1.22, 0.4 + Math.floor(i / 4) * 0.68, 0.2, 0.18, 0.24, Z.paint, COL.orange ?? COL.signOrange);
  return b.build();
}

export function scenery9(world, G, kit) {
  const { sb, tb, atlas, RH, LW } = kit, N = makeKit(world, kit), { Q, T, box, flat, cone, wire, sag, signZ, signX, sign, board, pole, bush, tuft, broadleaf, lantern, wz } = N;
  const C = new Country(sb, null); world.texts9 = [];   // texts9：每块字牌的位置、大小、单字高（米），tools/measure9.mjs 量字用
  const yM = 0.012, occ = [], take = (sd, s0, s1, x0, x1) => occ.push([sd, s0, s1, x0, x1]);
  const free = (sd, s0, s1, x0, x1) => !occ.some(([d, a, b, p, q]) => d === sd && s1 > a && s0 < b && x1 > p && x0 < q);
  const cross = (s, m = 0) => s > FEI.cross[0] - m && s < FEI.cross[1] + m;
  const person = (sd, s, m = 4) => PEOPLE.some((p) => Math.sign(p.x) === sd && Math.abs(p.at - s) < m);
  // 字的前面不放挡视线的高东西：来车方向 70 米、路边到 26 米以内
  const clear = (sd, s) => CREDITS9.some((c) => ((c.side || sd) === sd) && s > c.at - 75 && s < c.at + 6) || PEOPLE.some((p) => Math.sign(p.x) === sd && s > p.at - 45 && s < p.at + 3) || (sd > 0 && (SPOTS.some((q) => s > q - 60 && s < q + 4) || (s > FEI.at - 70 && s < FEI.at + 2)));

  // ---------------- 沿路的字 ----------------
  const K2 = { red: [K.red, K.white], blue: [K.blue, K.white], white: [K.white, K.red], paper: [K.white, K.black] };
  const face = (name, w, h, style, lines, scale = 0.8) => atlas.add(name, w, h, (c) => {
    const [bg, fg] = K2[style]; c.fillStyle = bg; c.fillRect(0, 0, w, h); c.strokeStyle = fg; c.lineWidth = 6; c.strokeRect(8, 8, w - 16, h - 16);
    lines.forEach((l, i) => text(c, l, w / 2, h * (i + 0.5) / lines.length + 3 + (lines.length > 1 ? (i ? -h * 0.03 : h * 0.03) : 0), h / lines.length * scale, fg, w - 44));
    const m = c.measureText(lines[lines.length - 1]); face.k = (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) / h;
  });
  const put9 = (name, cell, x, y, s, w, h, k) => { signZ(cell, x, y, s, w, h); world.texts9.push({ name, x, y, s, w, h, glyph: h * (k ?? face.k) }); };
  const MAKE = {
    arch(c, id) {   // 村口牌坊：四根柱、三道瓦檐、中间一块大匾、门柱上的春联
      const s = c.at, X = 9.6;
      for (const e of [-1, 1]) {
        box(e * X, 4.6, s, 1.0, 9.2, 1.0, Z.concrete, COL.wall2, 'bottom'); box(e * X, 0.5, s, 1.7, 1.0, 1.7, Z.concrete, COL.concrete, 'bottom'); box(e * X, 1.08, s, 1.4, 0.16, 1.4, Z.concrete, COL.curb);
        box(e * 12.6, 3.0, s, 0.8, 6.0, 0.8, Z.concrete, COL.wall2, 'bottom'); box(e * 12.6, 0.4, s, 1.3, 0.8, 1.3, Z.concrete, COL.concrete, 'bottom');
        box(e * 11.1, 5.6, s, 2.6, 0.8, 0.6, Z.paint, COL.signRed); N.roof(e * 11.4 - 1.9, e * 11.4 + 1.9, wz(s) - 0.7, wz(s) + 0.7, 6.1, 0.8, COL.tunnelWall, true, 0.4);
        const str = e < 0 ? c.left : c.right;
        if (str) { const cell = atlas.add(id + 'cp' + e, 104, 400, (g, w, h) => { g.fillStyle = K.red; g.fillRect(0, 0, w, h); [...str].forEach((ch, i) => text(g, ch, w / 2, h * (i + 0.5) / str.length + 2, 78, K.white, w)); }); put9('春联 ' + str, cell, e * (X + 0.2), 5.1, s - 1.3, 2.4, 8.6, 0.155); box(e * (X + 0.2), 5.1, s - 1.23, 2.5, 8.7, 0.06, Z.trim, COL.markYellow); }
        lantern(e * 5.6, 5.9, wz(s) + 0.5, 0.55);
      }
      box(0, 7.0, s, 2 * X, 0.5, 0.7, Z.paint, COL.signRed); box(0, 10.6, s, 2 * X, 0.5, 0.7, Z.paint, COL.signRed); box(0, 8.7, s + 0.05, 2 * X, 3.6, 0.4, Z.concrete, COL.wall0);
      N.roof(-X - 1, X + 1, wz(s) - 1, wz(s) + 1, 10.9, 1.5, COL.tunnelWall, true, 0.6);
      for (let i = -4; i <= 4; i++) if (i) sb.box(i * 2.1, 6.62, wz(s) + 0.2, 0.22, 0.3, 0.3, Z.trim, COL.markYellow);
      put9(c.text, face(id, 640, 168, 'blue', [c.text], 0.92), 0, 8.75, s - 0.2, 13.6, 3.5);
    },
    banner(c, id) {
      for (const e of [-1, 1]) { box(e * 10.6, 4.4, c.at, 0.2, 8.8, 0.2, Z.wall, COL.trunk, 'bottom'); wire([e * 10.6, 8.5, wz(c.at)], [e * 8.6, 8.1, wz(c.at)], 0.03); }
      box(0, 7.2, c.at + 0.08, 17.3, 1.8, 0.04, Z.paint, COL.signRed); put9(c.text, face(id, 768, 80, 'red', [c.text], 0.86), 0, 7.2, c.at, 17.2, 1.75);
    },
    road(c, id) {   // 头顶的蓝路牌：两根杆、桁架、牌背筋
      const s = c.at; for (const e of [-9.6, 9.6]) { box(e, 4.6, s + 0.3, 0.34, 9.2, 0.34, Z.metal, COL.metal, 'bottom'); box(e, 0.3, s + 0.3, 0.9, 0.6, 0.9, Z.concrete, COL.concrete, 'bottom'); }
      for (const y of [6.0, 8.9]) box(0, y, s + 0.3, 19.2, 0.2, 0.2, Z.metal, COL.metal); for (let x = -9; x < 9; x += 1.5) wire([x, 6.0, wz(s + 0.3)], [x + 1.5, 8.9, wz(s + 0.3)], 0.05, COL.metal, Z.metal);
      box(2.2, 7.4, s + 0.12, 12.6, 6.0, 0.12, Z.metal, COL.metal); put9(c.lines.join(' '), face(id, 560, 262, 'blue', c.lines, 0.94), 2.2, 7.4, s, 12.4, 5.8);
    },
    shop(c, id) {   // 小卖部：门脸朝来车，棚、冰柜、货箱、条凳、一口煮面的锅
      const sd = c.side, s = c.at, xc = sd * 15.2; take(sd, s - 22, s + 12, 8, 24);
      box(xc, 1.9, s + 4, 9, 3.8, 8, Z.wall, COL.wall2, 'bottom'); box(xc, 0.3, s + 4, 9.2, 0.6, 8.2, Z.concrete, COL.concrete, 'bottom'); N.roof(xc - 4.5, xc + 4.5, wz(s + 8), wz(s), 3.8, 1.7, COL.roof || COL.car3, true);
      box(xc, 1.25, s - 0.04, 3.0, 2.5, 0.1, Z.black, COL.black); for (const x of [-3, 3]) N.win('z', xc + x, 1.7, wz(s) + 0.08, 1.6, 1.4, 1, true, 3);
      box(xc - sd * 0.6, 5.2, s - 0.3, 12.2, 3.4, 0.3, Z.metal, COL.metal); put9(c.text, face(id, 560, 156, 'red', [c.text], 0.92), xc - sd * 0.6, 5.2, s - 0.48, 11.8, 3.2);
      Q([xc - 4.6, 3.0, wz(s - 0.2)], [xc + 4.6, 3.0, wz(s - 0.2)], [xc + 4.6, 2.5, wz(s - 2.6)], [xc - 4.6, 2.5, wz(s - 2.6)], Z.paint, COL.signBlue, [0, 1, 0.3]);
      for (const x of [-4.4, 4.4]) box(xc + x, 1.25, s - 2.5, 0.1, 2.5, 0.1, Z.metal, COL.metal, 'bottom');
      box(xc - 2.6, 0.5, s - 1, 1.8, 1.0, 0.9, Z.trim, COL.trim, 'bottom'); box(xc - 2.6, 1.02, s - 1, 1.7, 0.06, 0.8, Z.glass, COL.glass);
      for (let i = 0; i < 6; i++) box(xc + 2.2 + (i % 3) * 0.65, 0.25 + Math.floor(i / 3) * 0.45, s - 0.8, 0.58, 0.42, 0.5, Z.paint, [COL.signRed, COL.markYellow, COL.car2][i % 3]);
      box(sd * 8.9, 0.42, s - 15, 1.6, 0.84, 0.8, Z.trim, COL.trunk, 'bottom'); sb.cylY(sd * 8.6, 0.84, wz(s - 15), 0.34, 0.3, Z.metal, COL.metal, 12); sb.cylY(sd * 9.2, 0.84, wz(s - 15), 0.12, 0.28, Z.paint, COL.signRed, 10);
      signZ(board(id + 'm', 240, 120, K.white, K.red, ['泡面十块'], 240, 120), sd * 9.6, 2.3, s - 15.5, 3.4, 1.7); for (const e of [-1.4, 1.4]) box(sd * 9.6 + e, 0.9, s - 15.4, 0.08, 1.8, 0.08, Z.wall, COL.trunk, 'bottom');   // 煮面桌前的牌子
      for (const e of [-1, 1]) lantern(xc + e * 5.0, 2.6, wz(s - 0.6), 0.36); flat(sd * 8.9, sd * 21, s - 18, s + 9, 0.17, Z.concrete, COL.curb);
    },
    shed(c, id) {   // 大棚：山墙朝来车，字刷在塑料布上；后面再跟两栋没字的
      const sd = c.side, x0 = 9.6; for (let j = 0; j < 2; j++) {
        const s0 = c.at + j * 42, len = j ? 36 : 38, w = j ? 8 : 13, xc = sd * (x0 + (j ? 4 : 0) + w / 2), n = 8, H = j ? 0.42 : 0.48; take(sd, s0 - 2, s0 + len + 2, x0 - 1, x0 + w + 1);
        const A = (i, z, k = 1) => { const a = Math.PI * i / n; return [xc + Math.cos(a) * w / 2 * k, Math.sin(a) * w * H * k, wz(z)]; };
        for (let z = s0; z < s0 + len - 0.1; z += 4) for (let i = 0; i < n; i++) {
          const m = Math.PI * (i + 0.5) / n, h = [Math.cos(m), Math.sin(m), 0]; Q(A(i, z), A(i + 1, z), A(i + 1, z + 4), A(i, z + 4), Z.trim, COL.terminalGlass, h);
          Q(A(i, z, 1.015), A(i + 1, z, 1.015), A(i + 1, z + 0.16, 1.015), A(i, z + 0.16, 1.015), Z.black, COL.black, h);
        }
        for (let i = 0; i < n; i++) T(A(i, s0), A(i + 1, s0), [xc, 0, wz(s0)], Z.trim, COL.trim, [0, 0, 1]);
        if (!j) { box(xc, 3.2, s0 - 0.06, 9.6, 3.2, 0.06, Z.trim, COL.trim); put9(c.text, face(id, 448, 148, 'white', [c.text], 0.94), xc, 3.2, s0 - 0.12, 9.4, 3.1); box(xc, 0.7, s0 - 0.08, 1.6, 1.4, 0.06, Z.trim, COL.trunk, 'bottom'); }
        else box(xc, 1.0, s0 - 0.05, 1.2, 2.0, 0.08, Z.wall, COL.trunk, 'bottom');
      }
    },
    wall(c, id) {   // 白灰墙上的大标语：墙横在路边，对着来车；后面是院子和房
      const sd = c.side, s = c.at, xc = sd * 16.4; take(sd, s - 2, s + 22, 8, 34);
      box(xc, 3.6, s + 0.2, 15.0, 7.2, 0.4, Z.wall, COL.wall0, 'bottom'); box(xc, 0.3, s + 0.2, 15.2, 0.6, 0.6, Z.concrete, COL.concrete, 'bottom'); box(xc, 7.3, s + 0.2, 15.5, 0.22, 0.9, Z.concrete, COL.tunnelWall); box(xc, 7.46, s + 0.2, 15.2, 0.14, 0.4, Z.concrete, COL.trunk);
      put9(c.lines.join(''), face(id, 620, 270, 'white', c.lines, 0.92), xc, 3.8, s - 0.06, 14.2, 6.2);
      N.house(sd, 16, s + 12, 9, 10, 2, 0.4, 771);
    },
  };
  CREDITS9.forEach((c, i) => MAKE[c.kind](c, 'cr9_' + i));

  // ---------------- 路面：道钉、补丁、落叶、路边的草和石子 ----------------
  for (let s = -90; s < END; s += 4) for (const e of [-1, 1]) {
    if (cross(s, 1)) continue;
    if (hs(s, e, 101) < 0.75) tuft(e * (9.1 + hs(s, e, 102) * 4.6), 0.16, s + hs(s, e, 100) * 3, s);
    if (hs(s, e, 103) < 0.22) box(e * (9.2 + hs(s, e, 104) * 2), 0.24, s + 2, 0.32, 0.18, 0.3, Z.concrete, COL.concrete, 'bottom');
    if (hs(s, e, 110) < 0.12 && !clear(e, s)) bush(e * (12.6 + hs(s, e, 111) * 1.4), 0.1, s, 0.7, s);
    if (hs(s, e, 112) < 0.5) { const x = e * (6.2 + hs(s, e, 113) * 2); flat(x - 0.12, x + 0.12, s + hs(s, e, 114) * 3, s + hs(s, e, 114) * 3 + 0.2, 0.02, Z.paint, hs(s, e, 115) < 0.5 ? COL.markYellow : COL.trunk); }   // 落叶
  }
  for (let s = 6; s < END; s += 18) if (!cross(s, 3)) for (const x of [0.5 * LW, -0.5 * LW]) box(x, 0.03, s, 0.16, 0.06, 0.16, Z.signal, COL.lampYelOn, 'bottom,front');
  for (let i = 0; i < 60; i++) { const s = -10 + i * 27, x = world.X(Math.floor(hs(i, 1, 105) * 4)) + (hs(i, 2, 105) - 0.5); if (!cross(s, 8)) flat(x - 1, x + 0.8, s, s + 2 + hs(i, 3, 105) * 2.5, 0.006, Z.road, COL.roadInt); }

  // ---------------- 村里（-60~230 米）：院子、房、柴垛、晾的衣服、停着的三轮、鞭炮纸屑、灯笼 ----------------
  const HOME = 190;   // 路通家：右边，他妈站在门口
  take(1, HOME - 13, HOME + 13, 12, 36);
  {
    const s = HOME, x = 17.5; N.yard(1, s - 11, s + 11, x, 17, 4242, { c: s + 1, w: 4.2 }); N.setHome(true); N.house(1, 23, s, 11, 11, 2, 1, 4242, { big: true }); N.setHome(false);
    box(x, 1.2, s - 0.05, 0.08, 2.1, 2.0, Z.paint, COL.car3); sb.box(x + 0.7, 1.2, wz(s + 2.6), 1.6, 2.1, 0.08, Z.paint, COL.car3);   // 门开着一条缝：一扇关着、一扇推开
    signZ(board('home9', 300, 120, K.blue, K.white, ['路家'], 300, 120), 15.0, 3.2, s - 4.6, 3.4, 1.36); box(15.0, 1.4, s - 4.4, 0.12, 2.8, 0.12, Z.metal, COL.metal, 'bottom');
    for (let i = 0; i < 150; i++) { const X = 9.2 + hs(i, 3, 108) * 7.6, S = s - 9 + hs(i, 2, 108) * 19, r = 0.09 + hs(i, 4, 108) * 0.12; flat(X - r, X + r, S, S + r * 1.6, 0.175, Z.paint, COL.signRed); }   // 鞭炮屑
    for (let i = 0; i < 24; i++) { const a = i * 0.7, r = 0.5 * hs(i, 1, 109); flat(12.4 + Math.cos(a) * r, 12.6 + Math.cos(a) * r, s - 0.6 + Math.sin(a) * r, s - 0.4 + Math.sin(a) * r, 0.19 + i * 0.004, Z.paint, COL.signRed); }   // 扫成的一堆
    for (let i = 0; i < 10; i++) sb.box(16.9, 2.5 - i * 0.17, wz(s - 3.4), 0.16, 0.14, 0.16, Z.signal, i % 2 ? COL.lampRedOn : COL.signRed);
  }
  for (const sd of [-1, 1]) for (let r = 0; r < 2; r++) {
    const xin = r ? 37 : 17; let s = -58 + hs(sd, r, 9) * 8;
    while (s < 226) {
      const k = (sd + 2) * 1000 + r * 5000 + Math.floor(s), d = 6.5 + hs(k, 11, 1) * 3, w = 6.5 + hs(k, 12, 1) * 3, YD = d + 5 + hs(k, 13, 1) * 5, YW = 3.5 + w + 3;
      if (hs(k, 14, 1) < (r ? 0.6 : 0.94) && free(sd, s, s + YD, xin, xin + YW) && !(s + YD > 78 && s < 112 && xin < 20)) {
        N.house(sd, xin + 3.5 + hs(k, 16, 1) * 1.5, s + YD / 2, w, d, hs(k, 15, 1) < 0.35 ? 2 : 1, 0.15, k); if (!r) N.yard(sd, s, s + YD, xin, YW, k);
        take(sd, s, s + YD, xin, xin + YW); if (hs(k, 18, 1) < 0.5) broadleaf(sd * (xin + 2), 0, s + 1.8, 4.5 + hs(k, 19, 1) * 2, k); s += YD + hs(k, 20, 1) * 4;
      } else s += 7;
    }
  }
  for (let i = 0; i < 16; i++) {   // 柴垛、晾衣绳、石墩
    const sd = i % 2 ? 1 : -1, s = -30 + i * 17, x = 15.2; if (person(sd, s, 12) || (s > 80 && s < 112)) continue;
    if (i % 3 === 0) { for (let r = 0; r < 3; r++) for (let c = 0; c < 5 - r; c++) sb.cylY(sd * x, 0.02 + r * 0.32, wz(s + c * 0.34 + r * 0.17), 0.16, 0.31, Z.wall, r % 2 ? COL.truck1 : COL.trunk, 6); box(sd * x, 1.05, s + 0.6, 0.9, 0.06, 1.9, Z.wall, COL.trunk); }
    else if (i % 3 === 1) { for (const e of [-1.6, 1.6]) box(sd * x, 1.0, s + e, 0.1, 2.0, 0.1, Z.wall, COL.trunk, 'bottom'); wire([sd * x, 1.9, wz(s - 1.6)], [sd * x, 1.9, wz(s + 1.6)], 0.02); for (let q = 0; q < 4; q++) box(sd * x, 1.5, s - 1.2 + q * 0.8, 0.05, 0.75, 0.55, Z.paint, [COL.signRed, COL.car2, COL.trim, COL.markYellow][q]); }
    else { sb.cylY(sd * x, 0, wz(s), 0.55, 0.5, Z.concrete, COL.concrete, 10); sb.cylY(sd * x, 0.5, wz(s), 0.8, 0.14, Z.concrete, COL.curb, 12); }
  }
  for (let i = 0; i < 90; i++) { const sd = hs(i, 1, 120) < 0.5 ? -1 : 1, s = -40 + hs(i, 2, 120) * 260, x = sd * (9.2 + hs(i, 3, 120) * 5), r = 0.08 + hs(i, 4, 120) * 0.1; flat(x - r, x + r, s, s + r * 1.6, 0.175, Z.paint, COL.signRed); }
  for (const s of [20, 140, 222]) { for (const e of [-1, 1]) box(e * 10.4, 4.0, s, 0.16, 8, 0.16, Z.wall, COL.trunk, 'bottom'); sag([-10.4, 7.9, wz(s)], [10.4, 7.9, wz(s)], 0.9, 8, 0.025); for (let i = 1; i < 10; i++) { const t = i / 10; lantern(-10.4 + 20.8 * t, 7.9 - 3.6 * t * (1 - t) - 0.5, wz(s), 0.3); } }   // 灯笼串
  for (const [x, s, c] of [[-12, 36, 2], [12, 52, 3], [-12, 168, 1], [-12, 214, 4]]) world.parked.push({ x: x / LW + 2, z: s, color: c });
  if (!world.still9) world.still9 = [[emptyTrike(sb.constructor), COL.truck3, 12.4, 66, 0.1], [emptyTrike(sb.constructor), COL.car2, -12.6, 122, -0.2], [emptyTrike(sb.constructor), COL.truck3, 10.6, 353, 0.2]].map(([g, c, x, s, r]) => { const m = new THREE.Mesh(g, world.factory.mat(c)); m.position.set(x, 0.05, -s); m.rotation.y = r; m.frustumCulled = false; world.scene.add(m); return m; });

  // ---------------- 出村（230 米以后）：水渠、田、菜畦、大棚、草垛、稻草人、杨树、坟样的土堆不要 ----------------
  for (const sd of [-1, 1]) for (const [a, b] of [[236, FEI.cross[0] - 2], [FEI.cross[1] + 2, END]]) {
    const shop = CREDITS9.find((c) => c.kind === 'shop' && c.side === sd);
    for (const [p, q] of shop ? [[a, Math.min(b, shop.at - 14)], [Math.max(a, shop.at + 9), b]] : [[a, b]]) if (q - p > 1) { flat(sd * 14.2, sd * 15.2, p, q, 0.02, Z.glass, COL.terminalGlass); for (const x of [14.1, 15.3]) box(sd * x, 0.1, (p + q) / 2, 0.18, 0.24, q - p, Z.concrete, COL.curb, 'bottom'); }
  }
  const FC = [COL.field0, COL.field1, COL.veg0, COL.veg1].map((c) => c ?? COL.tree0);
  for (const sd of [-1, 1]) for (const [x0, x1, pr] of [[47, 78, 0.85], [81, 116, 0.75]]) for (let s = 238, i = 0; s < END; i++) {
    const k = sd * 77 + i * 13 + x0, len = 24 + hs(k, 1, 2) * 22;
    if (!cross(s, 0) && !cross(s + len, 0) && !(s < FEI.cross[0] && s + len > FEI.cross[1]) && hs(k, 3, 2) < pr && free(sd, s, s + len, x0, x1)) {
      const veg = hs(k, 5, 2) < 0.4; flat(sd * x0, sd * x1, s, s + len, 0.12, Z.ground, x0 > 40 ? FC[Math.floor(hs(k, 6, 2) * 4)] : hs(k, 4, 2) < 0.5 ? COL.soil ?? COL.walk : FC[0]);
      if (x0 < 40) for (let x = x0 + 0.5; x + 1.3 < x1; x += 2.6) flat(sd * x, sd * (x + 1.3), s, s + len, 0.22, Z.concrete, FC[Math.floor(hs(k, 6, 2) * 4)]);
      if (veg && x0 < 20) for (let x = x0 + 1; x < x0 + 10; x += 2.6) for (let z = s + 1; z < s + len - 1; z += 2.4) cone(sd * x, 0.04, wz(z), 0.42, 0.45, Z.wall, hs(x, z, 7) < 0.5 ? COL.veg0 ?? COL.tree0 : COL.veg1 ?? COL.tree1, 5);
      if (hs(k, 7, 2) < 0.4 && !(clear(sd, s + len / 2) && x0 < 20)) { const X = sd * (x0 + 5 + hs(k, 8, 2) * 16), S = s + len - 3; sb.cylY(X, 0, wz(S), 1.2, 1.3, Z.wall, COL.truck1, 8); cone(X, 1.3, wz(S), 1.45, 1.4, Z.wall, COL.truck1, 8); }
    }
    s += len + 3;
  }
  for (const [sd, s, x] of [[-1, 262, 22], [1, 470, 23], [-1, 590, 22], [1, 740, 24], [-1, 940, 22]]) {   // 稻草人
    box(sd * x, 1.0, s, 0.12, 2.0, 0.12, Z.wall, COL.trunk, 'bottom'); box(sd * x, 1.4, s, 1.7, 0.12, 0.12, Z.wall, COL.trunk); box(sd * x, 1.25, s, 0.7, 0.8, 0.3, Z.paint, COL.signRed); sb.cylY(sd * x, 1.75, wz(s), 0.24, 0.36, Z.trim, COL.frog, 8); sb.cylY(sd * x, 2.1, wz(s), 0.55, 0.06, Z.trim, COL.straw ?? COL.markYellow, 10); cone(sd * x, 2.14, wz(s), 0.26, 0.26, Z.trim, COL.straw ?? COL.markYellow, 8);
  }
  for (let s = 240; s < END; s += 12) for (const sd of [-1, 1]) {   // 杨树：树干下半截刷白
    const S = s + (sd > 0 ? 6 : 0), k = S * 2 + sd; if (cross(S, 5) || clear(sd, S) || hs(k, 1, 106) < 0.12) continue;
    const x = sd * 16.2, H = 7.5 + hs(k, 2, 106) * 2.5; box(x, 0.6, S, 0.38, 1.2, 0.38, Z.trim, COL.trim, 'bottom'); box(x, H * 0.4, S, 0.28, H * 0.7, 0.28, Z.wall, COL.trunk, 'bottom'); for (let i = 0; i < 3; i++) cone(x, H * (0.35 + i * 0.19), wz(S), 1.3 - i * 0.28, H * 0.34, Z.wall, i % 2 ? COL.tree1 : COL.tree0, 6);
  }
  for (let s = 20, i = 0; s < END; s += 40, i++) { const x = s < 230 ? -12.4 : -25.5; if (cross(s, 4) || (s > 80 && s < 110) || s === 220) continue; pole(x, s, 8.4, i % 6 === 3); if (!cross(s + 20, 22) && s !== 60 && s !== 100 && s !== 220) for (const dx of [-1.15, 1.15]) sag([x + dx, 7.9, wz(s)], [x + dx, 7.9, wz(s + 40)], 0.7, 3); }
  for (let i = 0; i < 46; i++) { const sd = i % 2 ? 1 : -1, s = 250 + i * 30 + hs(i, 1, 130) * 14, x = 48 + hs(i, 2, 130) * 60; if (!cross(s, 6)) broadleaf(sd * x, 0, s, 5 + hs(i, 3, 130) * 3, i); }
  for (let i = 0; i < 9; i++) { const sd = i % 2 ? -1 : 1, s = 300 + i * 120; if (!cross(s, 16) && free(sd, s - 6, s + 12, 46, 62)) { N.house(sd, 50, s, 9, 9, 1, 0.2, 600 + i, { nodoor: true }); for (const e of [-7, 7]) broadleaf(sd * 49, 0, s + e, 5.5, i); } }

  // ---------------- 各人身边的东西 ----------------
  flat(8.9, 12.2, 338, 354, 0.168, Z.ground, COL.dirt ?? COL.walk);                                                    // 大爷：路边一小块土场、三轮（上面摆的）、两筐橘子
  for (const s of [348.4, 349.4]) { box(9.6, 0.42, s, 0.8, 0.5, 0.8, Z.wall, COL.straw ?? COL.truck1, 'bottom'); for (let i = 0; i < 5; i++) box(9.35 + (i % 3) * 0.24, 0.74 + (i % 2) * 0.05, s - 0.2 + Math.floor(i / 3) * 0.3, 0.2, 0.18, 0.2, Z.paint, COL.orange ?? COL.signOrange); }
  for (let s = 494; s < 516; s += 2.2) { box(10.8, 0.55, s, 0.14, 1.1, 0.14, Z.wall, COL.trunk, 'bottom'); for (const y of [0.45, 0.85]) box(10.8, y, s + 1.1, 0.07, 0.1, 2.2, Z.wall, COL.trunk); }   // 羊圈的栏
  sign(board('erke9', 240, 120, K.white, K.red, ['儿科'], 240, 120), 10.6, 630, 3.6, 1.8, 2.2, true, 0.1);   // 家长身后：儿科的牌子
  {   // 医生：一间村卫生室，白墙、十字灯牌
    const s = 672, x = 14.5; take(1, s - 6, s + 10, 8, 20); box(x, 1.7, s + 4, 8, 3.4, 8, Z.wall, COL.wall4, 'bottom'); box(x, 0.3, s + 4, 8.2, 0.6, 8.2, Z.concrete, COL.concrete, 'bottom'); box(x, 3.5, s + 4, 8.6, 0.24, 8.6, Z.concrete, COL.curb); box(x - 1, 1.15, s - 0.05, 1.4, 2.3, 0.08, Z.paint, COL.signGreen); N.win('z', x + 2, 1.8, wz(s) + 0.08, 1.6, 1.3, 1, true, 5);
    box(x + 1.6, 4.5, s - 0.1, 1.7, 1.7, 0.16, Z.trim, COL.trim); box(x + 1.6, 4.5, s - 0.22, 1.3, 0.42, 0.06, Z.signal, COL.signRed); box(x + 1.6, 4.5, s - 0.22, 0.42, 1.3, 0.06, Z.signal, COL.signRed); flat(9, 19, s - 6, s + 8, 0.168, Z.concrete, COL.curb);
  }
  {   // 收费的人：路边的小收费亭（停用的），一根会抬的红白杆在旁边
    const s = 785, x = 10.4; take(1, s - 6, s + 6, 8, 14); box(x, 0.55, s, 2.0, 1.1, 2.0, Z.paint, COL.signBlue, 'bottom'); box(x, 1.75, s, 1.9, 1.3, 1.9, Z.glass, COL.glass); for (const a of [-0.92, 0.92]) for (const b of [-0.92, 0.92]) box(x + a, 1.75, s + b, 0.12, 1.3, 0.12, Z.trim, COL.trim); box(x, 2.5, s, 2.5, 0.24, 2.5, Z.trim, COL.trim); box(x, 2.8, s - 1.1, 2.2, 0.5, 0.1, Z.paint, COL.signRed);
    box(x - 2.6, 0.55, s - 1, 0.5, 1.1, 0.5, Z.paint, COL.markYellow, 'bottom'); box(x - 2.6, 1.14, s - 1, 0.56, 0.1, 0.56, Z.black, COL.black);
  }
  if (!world.boom9) {
    world.boom9 = new THREE.Group(); const B = sb.constructor, b = new B(); for (let i = 0; i < 5; i++) b.box(0.3 + i * 0.44, 0, 0, 0.44, 0.16, 0.1, i % 2 ? Z.trim : Z.paint, i % 2 ? COL.trim : COL.signRed);
    const m = new THREE.Mesh(b.build(), world.ink.material({ obj: 1 })); m.frustumCulled = false; world.boom9.add(m); world.boom9.position.set(7.8, 1.0, -784); world.scene.add(world.boom9);
  }

  // ---------------- 出村后的第一个路口：横路、斑马线、停止线、路名杆、凸面镜 ----------------
  {
    const [a, b] = FEI.cross; for (const sd of [-1, 1]) { flat(sd * (RH - 0.2), sd * 118, a, b, 0.172, Z.road, COL.roadInt); for (let x = 16; x < 116; x += 8) flat(sd * x, sd * (x + 3), (a + b) / 2 - 0.1, (a + b) / 2 + 0.1, 0.18, Z.mark, COL.markWhite); for (const e of [a - 0.5, b + 0.5]) for (let x = 18; x < 110; x += 14) box(sd * x, 0.45, e, 0.2, 0.9, 0.2, Z.trim, COL.trim, 'bottom'); }
    flat(-RH, RH, a, b, 0.008, Z.road, COL.roadInt); for (let x = -RH + 0.6; x < RH - 0.8; x += 1.1) flat(x, x + 0.6, a - 4.4, a - 1.6, 0.014, Z.mark, COL.markWhite); flat(-0.5 * LW, RH - 0.2, a - 6.4, a - 5.9, 0.014, Z.mark, COL.markWhite);
    box(10.6, 1.5, b + 2, 0.12, 3.0, 0.12, Z.metal, COL.signOrange, 'bottom'); sb.discZ(10.6, 3.2, wz(b + 1.9), 0.75, Z.paint, COL.signOrange, 16); sb.discZ(10.6, 3.2, wz(b + 1.84), 0.6, Z.glass, COL.glass, 16);
    for (const e of [-1, 1]) for (let i = 0; i < 3; i++) { box(e * 9.4, 0.6, a - 1 - i * 1.6, 0.16, 0.9, 0.16, Z.paint, COL.signRed, 'bottom'); box(e * 9.4, 0.72, a - 1 - i * 1.6, 0.18, 0.2, 0.18, Z.trim, COL.trim); }
    N.house(-1, 20, b + 14, 9, 9, 2, 0.2, 811); N.yard(-1, b + 5, b + 22, 16.5, 16, 812); take(-1, b + 4, b + 23, 14, 34);
  }
  for (const q of SPOTS.slice(0, 2)) { sb.cylY(8.6, 0.1, wz(q + 1.8), 0.28, 0.5, Z.concrete, COL.concrete, 8); flat(6.0, 8.4, q - 1.5, q + 2, 0.01, Z.ground, COL.dirt ?? COL.walk); }   // 招手的人脚边：里程桩、踩出来的一块土

  // ---------------- 路两边连续的一排（第 3 段的房子、院墙、门楼、玉米地、大棚、防护林）----------------
  const low = (sd, s) => CREDITS9.some((c) => c.side === sd && s > c.at - 62 && s < c.at);   // 字牌前面只种矮的
  const KINDS = ['pingfang', 'zhuan', 'liangceng', 'pingfang', 'canghu', 'zhuan'];
  for (const sd of [-1, 1]) {
    let s = 236, k = sd > 0 ? 40 : 10;
    while (s < END - 40) {
      k++; const r = hs(k, sd, 301), L = 26 + hs(k, sd, 302) * 16, x = sd * 11.2;
      if (cross(s, 4) || cross(s + L, 4) || (s < FEI.cross[0] && s + L > FEI.cross[1])) { if (s < FEI.cross[0] - 14) C.corn(sd * 12, s, FEI.cross[0] - 5, sd, k, 14, 2.3); s = FEI.cross[1] + 6; continue; }
      if (!free(sd, s, s + 6, 8, 20)) { s += 3; continue; }
      let e = s + 6; while (e < s + L && free(sd, s, e + 2, 8, 20)) e += 2;
      if (low(sd, s) || low(sd, e)) {
        flat(sd * 9.4, sd * 30, s, e, 0.1, Z.ground, COL.soil); for (let j = 0; j < 6; j++) C.cabbages(sd * (10.6 + j * 3.1), s + 1, e - 1, k + j);
        for (let z = s; z < e; z += 3) { box(sd * 9.3, 0.35, z, 0.1, 0.7, 0.1, Z.wall, COL.trunk, 'bottom'); box(sd * 9.3, 0.5, z + 1.5, 0.05, 0.06, 3, Z.wall, COL.trunk); }
      } else if (e - s < 13 || r < 0.28) C.corn(x, s, e, sd, k, 16, 2.4);
      else if (r < 0.42) C.shed(x, s, e, sd);
      else if (r < 0.8) {
        flat(sd * 8.8, x, s, e, 0.168, Z.ground, COL.yard); let z = s, j = 0;
        while (z + 11.6 <= e) { C.house(KINDS[(k + j) % 6], x + sd * (0.4 + hs(k, j, 303)), z + 5.7, sd, 11, k * 7 + j); z += 11.9; j++; }
        if (e - z > 2) C.wall(x, (z + e) / 2, sd, e - z);
      } else {
        const g = (s + e) / 2; flat(sd * 8.8, x, s, e, 0.168, Z.ground, COL.yard); C.wall(x, (s + g - 1.8) / 2, sd, g - 1.8 - s); C.gate(x, g, sd); C.wall(x, (g + 1.8 + e) / 2, sd, e - g - 1.8);
        C.house(k % 2 ? 'liangceng' : 'pingfang', x + sd * 6.5, g, sd, Math.min(13, e - s - 4), k * 5);
      }
      s = e + 1;
    }
    for (const [x, st, n] of [[31, 8, 61], [45, 10, 71], [79, 9, 81]]) C.poplars(sd * x, 236, END - 20, st, n + sd, (z) => cross(z, 6));
    for (let z = 80; z < 110; z += 10) { C.wall(sd * 17, z + 5, sd, 9.6, z === 90 ? 'biaoyu' : 'yuanqiang'); C.house('pingfang', sd * 21, z + 5, sd, 9.4, z + sd); }   // 牌坊两边空着的一截
    C.poplars(sd * 34, -40, 232, 9, 91 + sd);
  }

  // ---------------- 地、河堤、远山、太阳、炊烟 ----------------
  for (const sd of [-1, 1]) flat(sd * 119, sd * 520, -200, END + 400, 0, Z.ground, COL.grass);
  flat(-120, 120, END - 20, END + 400, 0, Z.ground, COL.grass);
  const ridge = (sd, x, wd, base, k, zone, col) => { for (let s = -160, i = 0; s < END + 300; s += 26, i++) { const h = (j) => base * (0.5 + 0.5 * hs(j, k, 1)) + 8 * Math.sin(j * 0.49 + k); Q([sd * (x - wd), 0, wz(s)], [sd * (x - wd), 0, wz(s + 26)], [sd * x, h(i + 1), wz(s + 26)], [sd * x, h(i), wz(s)], zone, col, [-sd, 1, 0]); } };
  ridge(-1, 190, 60, 34, 3, Z.concrete, COL.tree1); ridge(1, 205, 66, 38, 5, Z.concrete, COL.tree0); ridge(-1, 260, 40, 62, 7, Z.concrete, COL.glass); ridge(1, 270, 40, 58, 8, Z.concrete, COL.glass);
  if (world.sun9) { world.scene.remove(world.sun9); world.sun9.geometry.dispose(); }
  const b = new sb.constructor(); b.discZ(0, 0, 0, 13, Z.signal, COL.lampYelOn, 28);
  const sun = new THREE.Mesh(b.build(), world.ink.material({ obj: 1 })); sun.frustumCulled = false;
  sun.onBeforeRender = (r, sc, cam) => { sun.position.set(cam.position.x + 34, 30, cam.position.z - 340); sun.updateMatrixWorld(); };
  world.sun9 = sun; world.scene.add(sun);
  for (const [x, s] of [[-26, 60], [27, 130], [-28, 200], [58, 420], [-58, 660]]) for (let i = 0; i < 5; i++) sb.cylY(x + i * i * 0.35, 6.5 + i * 1.7, wz(s), 0.35 + i * 0.22, 1.2, Z.trim, COL.trim, 8);   // 炊烟
  return C;
}
