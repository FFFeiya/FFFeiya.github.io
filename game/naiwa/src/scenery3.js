// 第 3 段的景物（按第一章的密度和细节）：新高速、菜地、村子、鱼塘、田埂、国道。只影响画面，规则不读。
// 世界坐标同 world.js：X 横向（米）、z 沿路米数（画的时候取负）。每样东西一个函数，放哪里在最下面的 scenery3()。
import { Z, COL } from './viewconfig.js';
import { K, text } from './textures.js';
import { country3 } from './country3.js';

const h01 = (a, b, c) => Drive.hash01(a, b, c);
const wz = (z) => -z;

export function kit3(sb, tb, atlas, sign, big = false) {   // FIX3：big = 牌上的字撑满（第 6 段不传，和原来一样）
  const box = (x, y, z, sx, sy, sz, zn, col, skip) => sb.box(x, y, wz(z), sx, sy, sz, zn, col, skip);
  const quadZ = (x, y, z, w, h, zn, col) => sb.quad([x - w / 2, y - h / 2, wz(z)], [x + w / 2, y - h / 2, wz(z)], [x + w / 2, y + h / 2, wz(z)], [x - w / 2, y + h / 2, wz(z)], zn, col);
  // 朝路一面的墙上（x 处，朝 -s 方向）贴一块：窗、门
  const quadX = (x, y, z, w, h, zn, col) => sb.quad([x, y - h / 2, wz(z - w / 2)], [x, y - h / 2, wz(z + w / 2)], [x, y + h / 2, wz(z + w / 2)], [x, y + h / 2, wz(z - w / 2)], zn, col);
  const board = (name, lines, x, y, z, w, h, bg, fg) => {
    const cell = atlas.add(name, 320, Math.round(320 * h / w), (c, cw, ch) => {
      c.fillStyle = bg; c.fillRect(0, 0, cw, ch); c.strokeStyle = fg; c.lineWidth = 6; c.strokeRect(6, 6, cw - 12, ch - 12);
      lines.forEach((s, i) => (big ? text(c, s, cw / 2, ch * (0.06 + 0.88 * (i + 0.5) / lines.length), Math.round(ch / lines.length * 0.66), fg, cw - 28) : text(c, s, cw / 2, ch * (i + 1) / (lines.length + 1), Math.round(ch / (lines.length + 1) * 0.72), fg, cw - 32)));
    });
    for (const s of [-1, 1]) box(x + s * w * 0.35, y / 2, z + 0.1, 0.14, y, 0.14, Z.metal, COL.metal);
    box(x, y, z + 0.06, w + 0.12, h + 0.12, 0.1, Z.black, COL.black);
    sign(tb, cell, x, y, wz(z), w, h);
  };
  const limitSign = (name, n, x, z) => {
    const cell = atlas.add('lim' + n, 128, 128, (c, w) => { c.fillStyle = K.white; c.fillRect(0, 0, w, w); c.fillStyle = K.red; c.beginPath(); c.arc(w / 2, w / 2, 58, 0, 7); c.fill(); c.fillStyle = K.white; c.beginPath(); c.arc(w / 2, w / 2, 43, 0, 7); c.fill(); text(c, n, w / 2, w / 2 + 2, 54, K.black, 80); });
    box(x, 1.6, z + 0.08, 0.14, 3.2, 0.14, Z.metal, COL.metal); box(x, 3.2, z + 0.05, 1.5, 1.5, 0.08, Z.metal, COL.metal); sign(tb, cell, x, 3.2, wz(z), 1.4, 1.4);
  };
  const tree = (x, z, k, kind = 0) => {
    const h = 3.4 + h01(k, 31, 1) * 2.8, w = 2.2 + h01(k, 31, 2) * 1.4, c = h01(k, 31, 3) < 0.5 ? COL.tree0 : COL.tree1;
    box(x, h * 0.35, z, 0.32, h * 0.7, 0.32, Z.metal, COL.trunk, 'bottom');
    if (kind === 1) { for (let i = 0; i < 3; i++) box(x, h * (0.6 + i * 0.28), z, w * (1 - i * 0.27), h * 0.26, w * (1 - i * 0.27), Z.wall, c, 'bottom'); }   // 尖的（杨树 / 杉树）
    else { box(x, h * 0.78, z, w, h * 0.48, w, Z.wall, c, 'bottom'); box(x, h * 1.1, z, w * 0.6, h * 0.26, w * 0.6, Z.wall, c, 'bottom'); }
  };
  const bush = (x, z, k) => { const w = 0.8 + h01(k, 32, 1) * 0.8; box(x, w * 0.32, z, w, w * 0.64, w, Z.wall, h01(k, 32, 2) < 0.5 ? COL.tree0 : COL.tree1, 'bottom'); };
  const lamp = (x, z, s, H = 10, arm = 1.6) => { box(x, H / 2, z, 0.18, H, 0.18, Z.metal, COL.metal); box(x - s * arm, H, z, arm * 2, 0.15, 0.2, Z.metal, COL.metal); box(x - s * (arm * 2 - 0.2), H - 0.1, z, 0.9, 0.18, 0.4, Z.trim, COL.trim); };
  const pole = (x, z) => { box(x, 3.4, z, 0.2, 6.8, 0.2, Z.metal, COL.trunk, 'bottom'); box(x, 6.3, z, 2.0, 0.14, 0.14, Z.metal, COL.trunk); box(x, 5.6, z, 1.4, 0.12, 0.12, Z.metal, COL.trunk); for (const d of [-0.85, 0, 0.85]) box(x + d, 6.48, z, 0.12, 0.22, 0.12, Z.trim, COL.trim); };
  const kmPost = (x, z) => { box(x, 0.45, z, 0.3, 0.9, 0.2, Z.trim, COL.trim); box(x, 0.8, z, 0.32, 0.22, 0.22, Z.metal, COL.signRed); };
  const cone = (x, z) => { box(x, 0.04, z, 0.5, 0.08, 0.5, Z.black, COL.black); box(x, 0.3, z, 0.28, 0.5, 0.28, Z.trim, COL.signOrange); box(x, 0.38, z, 0.3, 0.14, 0.3, Z.trim, COL.trim); };
  const fence = (x, a, b) => { for (let z = a; z <= b; z += 2.5) box(x, 0.5, z, 0.12, 1.0, 0.12, Z.metal, COL.trunk, 'bottom'); for (const y of [0.45, 0.85]) box(x, y, (a + b) / 2, 0.08, 0.1, b - a, Z.metal, COL.trunk); };
  const wall = (x, a, b, h = 1.5) => { box(x, h / 2, (a + b) / 2, 0.3, h, b - a, Z.concrete, COL.concrete, 'bottom'); box(x, h + 0.06, (a + b) / 2, 0.44, 0.12, b - a + 0.1, Z.concrete, COL.curb, 'bottom'); };
  const house = (x, z, s, k) => {   // s：在路的哪一边（朝路那面有门窗）
    const w = 8 + h01(k, 33, 1) * 4, d = 9 + h01(k, 33, 2) * 4, two = h01(k, 33, 3) < 0.35, hh = two ? 5.8 : 3.2, c = COL['wall' + Math.floor(h01(k, 33, 4) * 5)], xf = x - s * (w / 2 + 0.03);
    box(x, hh / 2, z, w, hh, d, Z.wall, c, 'bottom'); box(x, 0.2, z, w + 0.3, 0.4, d + 0.3, Z.concrete, COL.concrete, 'bottom');
    const yr = hh + 1.7, x0 = x - w / 2 - 0.5, x1 = x + w / 2 + 0.5, z0 = wz(z) + d / 2 + 0.4, z1 = wz(z) - d / 2 - 0.4;   // 斜屋顶：屋脊顺着路
    sb.quad([x0, hh, z0], [x, yr, z0], [x, yr, z1], [x0, hh, z1], Z.wall, COL.roof); sb.quad([x1, hh, z1], [x, yr, z1], [x, yr, z0], [x1, hh, z0], Z.wall, COL.roof);
    sb.tri([x0 + 0.5, hh, z0 - 0.4], [x1 - 0.5, hh, z0 - 0.4], [x, yr, z0 - 0.4], Z.wall, c);
    box(x, yr + 0.06, z, 0.35, 0.18, d + 0.8, Z.concrete, COL.concrete); box(x + w * 0.22, yr - 0.1, z + d * 0.2, 0.7, 1.4, 0.7, Z.concrete, COL.concrete, 'bottom');
    for (let f = 0; f < (two ? 2 : 1); f++) for (const dz of [-d * 0.3, d * 0.3]) { quadX(xf, 1.75 + f * 2.7, z + dz, 1.5, 1.2, Z.window, COL.windowC); box(xf - s * 0.03, 1.1 + f * 2.7, z + dz, 0.2, 0.12, 1.8, Z.concrete, COL.curb); }
    quadX(xf, 1.15, z, 1.2, 2.2, Z.window, COL.trunk); box(xf - s * 0.5, 2.5, z, 1.2, 0.12, 1.9, Z.concrete, COL.concrete); box(xf - s * 0.35, 0.12, z, 0.9, 0.24, 1.6, Z.concrete, COL.curb, 'bottom');
    quadZ(x, 1.75, z - d / 2 - 0.03, 1.4, 1.2, Z.window, COL.windowC);
  };
  const haystack = (x, z) => { sb.cylY(x, 0, wz(z), 1.3, 1.1, Z.wall, COL.straw, 10); sb.cylY(x, 1.1, wz(z), 0.95, 0.7, Z.wall, COL.straw, 10); box(x, 2.1, z, 0.1, 0.9, 0.1, Z.metal, COL.trunk); };
  const greenhouse = (x, z) => { for (let i = 0; i < 5; i++) box(x, 0.55 + 0.35 * Math.sin((i + 0.5) / 5 * Math.PI), z, 5.2 * (1 - Math.abs(i - 2) * 0.02), 0.06, 0.1, Z.metal, COL.metal); box(x, 0.6, z, 5, 1.2, 13, Z.wall, COL.wall1, 'bottom'); box(x, 1.45, z, 3.8, 0.5, 13, Z.wall, COL.wall1, 'bottom'); box(x, 1.85, z, 2, 0.3, 13, Z.wall, COL.wall1, 'bottom'); for (let i = -2; i <= 2; i++) box(x, 0.98, z + i * 3, 5.1, 1.96, 0.12, Z.metal, COL.metal, 'bottom'); quadZ(x, 0.95, z - 6.55, 1.2, 1.7, Z.window, COL.windowC); };
  const scarecrow = (x, z) => { box(x, 0.9, z, 0.1, 1.8, 0.1, Z.metal, COL.trunk); box(x, 1.3, z, 1.5, 0.1, 0.1, Z.metal, COL.trunk); box(x, 1.2, z, 0.7, 0.8, 0.3, Z.paint, COL.car3); sb.cylY(x, 1.65, wz(z), 0.22, 0.3, Z.paint, COL.frog, 8); sb.cylY(x, 1.95, wz(z), 0.45, 0.06, Z.trim, COL.straw, 10); };
  const shed = (x, z, s) => { box(x, 1.1, z, 2.6, 2.2, 3, Z.wall, COL.wall2, 'bottom'); box(x, 2.3, z, 3.2, 0.14, 3.6, Z.metal, COL.roof); quadX(x - s * 1.33, 1.0, z, 1.0, 1.8, Z.window, COL.trunk); };
  const well = (x, z) => { sb.cylY(x, 0, wz(z), 0.7, 0.7, Z.concrete, COL.concrete, 10); for (const s of [-1, 1]) box(x + s * 0.65, 1.1, z, 0.12, 2.2, 0.12, Z.metal, COL.trunk); box(x, 2.25, z, 1.8, 0.16, 1.0, Z.metal, COL.roof); };
  const pylon = (x, z) => { for (const s of [-1, 1]) for (const q of [-1, 1]) box(x + s * 1.3, 9, z + q * 1.3, 0.22, 18, 0.22, Z.metal, COL.metal, 'bottom'); for (const y of [5, 10, 15]) box(x, y, z, 2.9, 0.2, 2.9, Z.metal, COL.metal); for (const y of [15.5, 18]) box(x, y, z, 10, 0.25, 0.4, Z.metal, COL.metal); };
  const boat = (x, z) => { box(x, 0.22, z, 1.4, 0.4, 3.6, Z.wall, COL.trunk); box(x, 0.46, z, 1.0, 0.1, 2.8, Z.black, COL.black); box(x, 0.5, z + 0.4, 1.3, 0.1, 0.4, Z.wall, COL.straw); };
  const pier = (x, z, s) => { box(x, 0.35, z, 5, 0.14, 1.4, Z.wall, COL.trunk); for (const d of [-2, 0, 2]) for (const q of [-0.5, 0.5]) box(x + d, 0.05, z + q, 0.18, 0.9, 0.18, Z.metal, COL.trunk); sb.cylY(x + s * 2, 0.42, wz(z), 0.18, 0.5, Z.paint, COL.signRed, 8); };
  const aerator = (x, z) => { box(x, 0.1, z, 1.6, 0.2, 0.5, Z.trim, COL.trim); box(x, 0.1, z, 0.5, 0.2, 1.6, Z.trim, COL.trim); box(x, 0.4, z, 0.5, 0.5, 0.5, Z.paint, COL.signBlue); };   // 增氧机
  const reed = (x, z, k) => { for (let i = 0; i < 3; i++) box(x + (i - 1) * 0.28, 0.6 + h01(k, 34, i) * 0.2, z + (h01(k, 35, i) - 0.5) * 0.6, 0.08, 1.2 + h01(k, 34, i) * 0.5, 0.08, Z.wall, COL.tree1, 'bottom'); };
  const bike = (x, z) => { for (const d of [-0.5, 0.5]) sb.wheel(x, 0.34, wz(z + d), 0.34, 0.08, Z.black, COL.tyre, 8); box(x, 0.6, z, 0.08, 0.1, 1.0, Z.paint, COL.signBlue); box(x, 0.85, z - 0.3, 0.14, 0.08, 0.3, Z.black, COL.black); box(x, 0.95, z + 0.4, 0.5, 0.06, 0.06, Z.metal, COL.metal); };
  const bin = (x, z) => { box(x, 0.5, z, 0.7, 1.0, 0.7, Z.paint, COL.signGreen); box(x, 1.05, z, 0.8, 0.12, 0.8, Z.black, COL.black); };
  const bench = (x, z) => { box(x, 0.45, z, 0.5, 0.1, 1.6, Z.wall, COL.trunk); for (const d of [-0.6, 0.6]) box(x, 0.2, z + d, 0.4, 0.4, 0.12, Z.concrete, COL.concrete); };
  const dry = (x, z) => { for (const d of [-1.6, 1.6]) box(x, 1.0, z + d, 0.1, 2.0, 0.1, Z.metal, COL.trunk); box(x, 1.95, z, 0.06, 0.06, 3.2, Z.metal, COL.trunk); const cs = [COL.car3, COL.wall0, COL.signBlue, COL.straw]; for (let i = 0; i < 4; i++) box(x, 1.5, z - 1.2 + i * 0.8, 0.06, 0.8, 0.6, Z.paint, cs[i]); };   // 晾的衣服
  const billboard = (name, a1, a2, x, z, bg, fg) => {
    const cell = atlas.add(name, 320, 160, (c, w, h) => { c.fillStyle = bg; c.fillRect(0, 0, w, h); text(c, a1, w / 2, big ? 48 : 58, big ? 78 : 56, fg, w - 20); text(c, a2, w / 2, big ? 118 : 120, big ? 58 : 36, fg, w - 20); });
    for (const d of [-2.2, 2.2]) box(x + d, 3.5, z + 0.2, 0.3, 7, 0.3, Z.metal, COL.metal); box(x, 8.8, z + 0.12, 7.4, 3.8, 0.2, Z.black, COL.black); sign(tb, cell, x, 8.8, wz(z) + 0.02, 7.2, 3.6);
  };
  const gantry = (name, a1, a2, z, px, bg) => {   // 头顶大牌（同第一章机场大牌的做法）
    const cell = atlas.add(name, 400, 160, (c, w, h) => { c.fillStyle = bg; c.fillRect(0, 0, w, h); c.strokeStyle = K.white; c.lineWidth = 6; c.strokeRect(6, 6, w - 12, h - 12); text(c, a1, w / 2, big ? 50 : 58, big ? 74 : 60, K.white, w - 40); text(c, a2, w / 2, big ? 116 : 120, big ? 58 : 40, K.white, w - 40); });
    for (const s of [-1, 1]) box(s * px, 3.8, z, 0.45, 7.6, 0.45, Z.metal, COL.metal); box(0, 7.8, z, px * 2 + 0.4, 0.4, 0.4, Z.metal, COL.metal); box(1.7, 9.2, z + 0.15, 7.7, 3.2, 0.2, Z.metal, COL.metal); sign(tb, cell, 1.7, 9.2, wz(z) + 0.06, 7.5, 3.0);
  };
  const rail = (x, a, b) => { for (let z = a; z < b; z += 24) box(x, 0.38, z, 0.14, 0.76, 0.14, Z.metal, COL.metal, 'bottom'); };   // 护栏立柱
  const arrow = (x, z) => { sb.flat(x - 0.09, x + 0.09, wz(z + 2.2), wz(z), 0.016, Z.mark, COL.markWhite); sb.tri([x - 0.45, 0.016, wz(z + 2.2)], [x + 0.45, 0.016, wz(z + 2.2)], [x, 0.016, wz(z + 3.4)], Z.mark, COL.markWhite); };
  return { box, quadZ, quadX, board, limitSign, tree, bush, lamp, pole, kmPost, cone, fence, wall, house, haystack, greenhouse, scarecrow, shed, well, pylon, boat, pier, aerator, reed, bike, bin, bench, dry, billboard, gantry, rail, arrow };
}

// 放置。E：路的尽头 420；V0 900 村口；G 1700 鹅；P 2400；OUT 3000 国道；F 画到哪
export function scenery3(world, o) {
  const { sb, tb, atlas, sign, RH, xL, xR, END, OUT, GEESE, F } = o, k3 = kit3(sb, tb, atlas, sign, true);
  const { box, board, limitSign, tree, bush, lamp, pole, kmPost, cone, fence, wall, house, haystack, greenhouse, scarecrow, shed, well, pylon, boat, pier, aerator, reed, bike, bin, bench, dry, billboard, gantry, rail, arrow } = k3;
  const rs = (k, s, n) => h01(k, s + 41, n), mark = (x0, x1, z0, z1, col = COL.markWhite, y = 0.014) => sb.flat(x0, x1, wz(z1), wz(z0), y, Z.mark, col);
  const clearGeese = (z, m = 22) => Math.abs(z - GEESE) < m;
  // ---- 宽路（新高速 0~420、国道 3000~终点）----
  const wide = (a, b, isNew) => {
    for (let z = a + 10; z < b - 4; z += 16) for (const s of [-1, 1]) if (Math.round(z / 16) % 3 === (s > 0 ? 1 : 0)) lamp(s * (RH + 1.2), z, s);
    for (const s of [-1, 1]) rail(s * (RH + 0.6), a, b);
    for (let z = a + 4, k = 0; z < b; z += 9, k++) for (const s of [-1, 1]) {
      if (rs(k + a, s, 1) < 0.34) tree(s * (16 + rs(k + a, s, 2) * 30), z + rs(k + a, s, 3) * 6, k + a * 7 + s, rs(k + a, s, 4) < 0.3 ? 1 : 0);
      else if (rs(k + a, s, 5) < 0.22) bush(s * (RH + 3 + rs(k + a, s, 6) * 6), z, k + s);
    }
    for (let z = a + 50; z < b; z += 50) kmPost(RH + 1.6, z);
    for (let z = a + 2; z < b - 2; z += 24) box(RH + 0.62, 0.95, z, 0.06, 0.12, 0.16, Z.trim, z % 16 < 8 ? COL.markYellow : COL.signRed);   // 护栏上的反光片
    for (let z = a + 60; z < b - 30; z += 150) { arrow(world.X(2), z); arrow(world.X(3), z); }
    for (let z = a; z < b - 2.2; z += 2.4) if ((isNew ? z > b - 90 : z < a + 60)) sb.quad([1.5 * 3.4 + 0.25, 0.014, wz(z)], [RH - 0.3, 0.014, wz(z + 1.4)], [RH - 0.3, 0.014, wz(z + 2.0)], [1.5 * 3.4 + 0.25, 0.014, wz(z + 0.6)], Z.mark, COL.markYellow);   // 应急车道的斜纹
    for (const s of [-1, 1]) sb.box(s * (RH + 0.15), 0.08, wz((a + b) / 2), 0.3, 0.16, b - a, Z.concrete, COL.curb, 'bottom,front,back');
  };
  wide(0, END, true); wide(OUT, F - 4, false);
  gantry('g0', '新高速', '已通车', 110, RH + 1.6, K.green); gantry('g1', '前方', '畅通', 280, RH + 1.6, K.green);
  limitSign('lm0', '88', RH + 1.8, 34); limitSign('lm1', '88', RH + 1.8, 210);
  billboard('bb0', '新高速', '省 2 小时', RH + 9, 160, K.yellow, K.black); billboard('bb1', '蛙蛙汽修', '撞了也能修', -RH - 9, 240, K.blue, K.white); billboard('bb2', '导航升级', '永不迷路', RH + 9, 330, K.white, K.black);
  board('kt', ['热烈庆祝', '通车'], -RH - 5, 3.6, 60, 5, 2.4, K.red, K.white); board('cnt', ['距离出口', '还有 8 公里'], RH + 4.4, 3.6, 380, 4.4, 2.2, K.green, K.white);
  for (let i = 0; i < 7; i++) cone(-RH + 1.2 + i * 1.5, END - 4 - (i % 2) * 1.2); for (let i = 0; i < 4; i++) cone(world.X(3) - 0.6 + i * 1.3, END - 5);
  for (const x of [world.X(0) - 1.2, world.X(3) + 0.6]) { box(x, 0.8, END - 2, 2.6, 0.5, 0.12, Z.trim, COL.trim); for (let i = -2; i <= 2; i++) box(x + i * 0.5, 0.8, END - 2.08, 0.24, 0.5, 0.06, Z.trim, COL.signRed); for (const d of [-1.1, 1.1]) box(x + d, 0.4, END - 2, 0.12, 0.8, 0.5, Z.metal, COL.metal); }   // 红白挡板
  // ---- 窄路通用：路边线、路面补丁、电线杆、路标、沟 ----
  for (let z = END + 4; z < OUT; z += 6) for (const x of [xL + 0.2, xR - 0.2]) mark(x - 0.06, x + 0.06, z, z + 3.6);
  for (let z = END + 20, k = 0; z < OUT; z += 13, k++) { const s = rs(k, 1, 30), x = -3.4 * (s < 0.5 ? 1 : 0) + (s - 0.5) * 1.6; sb.flat(x - 0.7 - s * 0.5, x + 0.7 + rs(k, 1, 31) * 0.5, wz(z + 1.6 + s * 2), wz(z), 0.008, Z.road, z < 900 ? COL.rut : COL.roadInt); }   // 坑和补丁
  for (let z = END + 26, k = 0; z < OUT; z += 40, k++) { if (!clearGeese(z, 10)) pole(xR + 3.6, z); }
  for (let z = END + 15; z < OUT; z += 34) if (!clearGeese(z, 9)) { box(xL - 1.2, 0.4, z, 0.16, 0.8, 0.16, Z.trim, COL.trim); box(xL - 1.2, 0.66, z, 0.17, 0.16, 0.17, Z.metal, COL.signRed); }   // 路边桩
  for (let z = 500; z < OUT; z += 100) kmPost(xR + 2.3, z);
  for (let a = END + 6; a < OUT; a += 60) { const b = Math.min(OUT, a + 60) - 1; sb.flat(xL - 3.4, xL - 2.0, wz(b), wz(a), -0.018, Z.ground, COL.soil); }   // 排水沟
  for (let z = END + 90, k = 0; z < OUT; z += 210, k++) { const n = z < 900 ? '32' : '40'; if (!clearGeese(z, 30)) limitSign('ln' + k, n, xR + 2.9, z); }
  // ---- 远景：高压线塔、远处的村子 ----
  for (let z = 300; z < F; z += 170) pylon(72, z);
  for (let z = 500, k = 0; z < F; z += 78, k++) for (const s of [-1, 1]) { if (s < 0 && z > 1740 && z < 2400) continue; const x = s * (58 + rs(k, s, 50) * 30), w = 8 + rs(k, s, 51) * 5; box(x, 1.8, z, w, 3.6, 9, Z.wall, COL['wall' + Math.floor(rs(k, s, 52) * 5)], 'bottom'); box(x, 4.2, z, w + 0.8, 1.2, 9.8, Z.wall, COL.roof, 'bottom'); tree(x + s * 9, z + 12, k * 3 + s); }
  // ---- 菜地 420~900、田埂 2400~3000：垄之间的东西 ----
  for (const [a, b, kk] of [[END + 24, 900, 0], [2404, OUT - 6, 1]]) for (let z = a, k = 0; z < b; z += 20, k++) for (const s of [-1, 1]) {
    const r = rs(k + kk * 100, s, 60), x0 = s > 0 ? xR + 5.4 : xL - 4.2, far = s > 0 ? xR + 27 : xL - 24;
    if (r < 0.22) tree(far + s * rs(k, s, 61) * 8, z, k * 5 + s + kk, kk); else if (r < 0.3) scarecrow(x0 + s * 6.3, z); else if (r < 0.4) greenhouse(far + s * 4, z); else if (r < 0.48) haystack(far, z);
    else if (r < 0.54) shed(far + s * 2, z, s); else if (r < 0.72) bush(x0, z, k + s); else if (r < 0.8) fence(x0, z, z + 10);
    if (k % 9 === 4 && s < 0) well(x0 - 2.2, z);
    if (k % 2) box(x0 + s * 1.4, 0.2, z + 3, 0.5, 0.4, 0.5, Z.paint, k % 2 ? COL.orange : COL.signGreen, 'bottom');   // 菜筐
  }
  board('f0', ['自家菜', '两块一把'], xR + 4.8, 1.5, 520, 2.2, 1.3, K.white, K.black); board('f1', ['带路请找', '大爷'], xL - 4.0, 1.7, 590, 2.4, 1.4, K.yellow, K.black); board('f2', ['新高速', '请调头'], xR + 4.8, 1.8, 800, 2.6, 1.5, K.green, K.white); board('f3', ['灌溉渠', '水深'], xL - 4.0, 1.5, 2520, 2.0, 1.2, K.blue, K.white); board('f4', ['国道', '前方 400 米'], xR + 4.8, 1.9, 2600, 2.8, 1.5, K.blue, K.white);
  // ---- 村子 900~1640（房子院墙在 country3.js）----
  board('v0', ['鹅头村', '欢迎您'], xL - 4.2, 2.4, 905, 3.4, 1.9, K.red, K.white); board('v1', ['小卖部', '有橘子'], xR + 5.4, 2.2, 1120, 2.4, 1.4, K.yellow, K.black); board('v2', ['慢', '有小孩'], xR + 3.2, 1.9, 1010, 1.6, 1.4, K.yellow, K.black); board('v3', ['出村', '慢走'], xL - 4.2, 2.0, 1580, 2.6, 1.4, K.green, K.white); board('v4', ['高速入口', '（未开通）'], xL - 4.2, 2.2, 1330, 3.0, 1.6, K.green, K.white);
  for (const z of [1004, 1300]) for (let x = xL + 0.4; x < xR - 0.4; x += 1.2) mark(x, x + 0.6, z, z + 3.2);   // 村里的人行横道
  for (const z of [1000, 1308, 960, 1500]) for (let x = xL; x < xR; x += 0.8) box(x + 0.4, 0.04, z, 0.74, 0.07, 0.5, Z.trim, Math.round((x - xL) / 0.8) % 2 ? COL.markYellow : COL.black, 'bottom');   // 减速带
  // ---- 鱼塘 1740~2400：左边水、右边田 ----
  for (let z = 1765, k = 0; z < 2378; z += 20, k++) { reed(xL - 2.5 - rs(k, 1, 80) * 0.8, z, k); if (k % 4 === 0) reed(xL - 5 - rs(k, 1, 81) * 2, z + 4, k + 50); }
  for (let z = 1790, k = 0; z < 2370; z += 60, k++) { if (k % 3 === 0) pier(xL - 5.2, z, -1); else if (k % 3 === 1) boat(xL - 7 - rs(k, 1, 82) * 8, z); else shed(xL - 4.4, z, -1); aerator(xL - 14 - rs(k, 1, 83) * 20, z + 12); }
  for (const a of [1775, 1905, 2035, 2165, 2295]) fence(xL - 1.9, a, a + 20);
  board('p1', ['鱼塘', '禁止钓鱼'], xL - 4.0, 1.6, 1900, 2.2, 1.3, K.white, K.red); board('p2', ['卖鱼', '现捞'], xR + 4.6, 1.6, 2080, 2.0, 1.3, K.yellow, K.black); board('p3', ['水深', '2 米'], xL - 4.0, 1.6, 2250, 1.8, 1.2, K.blue, K.white);
  // ---- 鹅群前后 1640~1745：路边的草和桩（不挡鹅走的路）----
  for (let z = 1650, k = 0; z < 1745; z += 7, k++) { if (clearGeese(z, 12)) continue; bush(xL - 3 - rs(k, 1, 90) * 3, z, k); bush(xR + 5 + rs(k, 1, 91) * 4, z + 3, k + 9); if (k % 3 === 0) tree(xR + 12 + rs(k, 1, 92) * 8, z, k + 60); if (k % 4 === 0) fence(xL - 5.4, z, z + 10); }
  // ---- 国道：路口、房子、牌 ----
  for (let z = OUT + 8; z < F - 4; z += 40) for (const s of [-1, 1]) bush(s * (RH + 2.4), z, z + s);
  gantry('gd0', '国道', '县城 12 公里', OUT + 120, RH + 1.6, K.blue); gantry('gd1', '国道', '直行', OUT + 320, RH + 1.6, K.blue); limitSign('lg', '72', RH + 1.8, OUT + 30); billboard('bb3', '橘子', '产地直销', RH + 9, OUT + 190, K.yellow, K.black); billboard('bb4', '速通驾校', '一次过', -RH - 9, OUT + 260, K.white, K.black);
  board('gd2', ['加油站', '前方 1 公里'], RH + 4.2, 3.4, OUT + 70, 4.0, 2.0, K.green, K.white);
  for (let x = -RH + 0.4; x < RH - 0.4; x += 1.2) { mark(x, x + 0.6, OUT + 8, OUT + 11.2); } mark(-0.5 * 3.4 + 0.3, 1.5 * 3.4, OUT + 5.6, OUT + 6.3);   // 上国道的停止线和人行横道
  return country3(world, { sb, k3, RH, xL, xR, END, OUT, GEESE, F });   // FIX3：两边连续的墙、水面、标线
}
