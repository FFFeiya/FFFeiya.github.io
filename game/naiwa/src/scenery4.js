// 第 4 段「大雾」的静态景物：国道的路面细节、路边的树 / 杆 / 牌、镇子、大车加水的港湾、雾散以后的远景。
// 雾里只看得见离路中心十几米、前方几十米，所以东西主要放在路肩外到护栏之间。world4.js 在 build() 里调。
import * as THREE from 'three';
import { Builder } from './geom.js';
import { Z, COL } from './viewconfig.js';
import { K, text } from './textures.js';
import { Props, hsh } from './props45.js';

const TOWN = [1400, 2000];
const EXIT = 1370, EXIT2 = 3180;   // 两辆大车拐进辅路的地方（level4.js 的 exit）
const GAPS = [[EXIT - 6, EXIT + 92], [EXIT2 - 6, EXIT2 + 92]];   // 右边护栏开口

// world.js 画护栏时问：这一侧 a~b 之间哪些地方有
export function rail4(s, a, b) {
  const cut = s > 0 ? GAPS : [TOWN];
  let out = [[a, b]];
  for (const [ca, cb] of cut) out = out.flatMap(([p, q]) => [[p, Math.min(q, ca)], [Math.max(p, cb), q]].filter(([u, v]) => v - u > 0.5));
  return out;
}

// 带路的大货车：和 vehicles.js 的货车一样的大小，多了看得见的部件（后视镜、挡泥板、防撞梁、反光条、备胎、油箱、篷布绳）
export function hgvGeom(L, W) {
  const b = new Builder(), P = -1, cabL = 2.4, cz = -L / 2 + cabL / 2, bz = -L / 2 + cabL + 0.15, bl = L / 2 - bz, yT = 3.72;
  b.box(0, 0.62, 0.3, W - 0.6, 0.46, L - 0.6, Z.black, COL.black);
  b.box(0, 1.72, cz, W - 0.1, 2.2, cabL, Z.paint, COL.truckCab); b.box(0, 3.05, cz + 0.25, W - 0.35, 0.5, cabL - 0.6, Z.paint, COL.truckCab, 'bottom');
  b.quad([W / 2 - 0.25, 1.95, -L / 2 - 0.012], [-W / 2 + 0.25, 1.95, -L / 2 - 0.012], [-W / 2 + 0.25, 2.7, -L / 2 - 0.012], [W / 2 - 0.25, 2.7, -L / 2 - 0.012], Z.glass, COL.glass);
  b.box(0, 0.75, -L / 2 - 0.06, W - 0.1, 0.5, 0.14, Z.black, COL.black); b.box(0, 1.35, -L / 2 - 0.03, W - 0.7, 0.5, 0.05, Z.black, COL.black);
  for (const s of [-1, 1]) {
    const x = s * (W / 2 - 0.05 + 0.012), q = [[x, 1.95, cz + 0.5], [x, 1.95, cz - 0.9], [x, 2.65, cz - 0.9], [x, 2.65, cz + 0.5]];
    if (s > 0) b.quad(...q, Z.glass, COL.glass); else b.quad(q[1], q[0], q[3], q[2], Z.glass, COL.glass);
    b.box(s * (W / 2 + 0.16), 2.35, -L / 2 + 0.25, 0.2, 0.62, 0.12, Z.black, COL.black); b.box(s * (W / 2 + 0.05), 2.6, -L / 2 + 0.25, 0.2, 0.06, 0.06, Z.metal, COL.metal);   // 后视镜
    b.box(s * (W / 2 - 0.35), 0.8, -L / 2 - 0.14, 0.4, 0.2, 0.04, Z.trim, COL.headLight);
    b.box(s * (W / 2 - 0.12), 0.75, -0.2, 0.2, 0.5, 1.6, Z.metal, COL.metal);                                                  // 油箱 / 侧防护
    b.box(s * (W / 2 - 0.06), 0.66, 1.7, 0.06, 0.12, 1.3, Z.trim, COL.trim);
    b.box(s * (W / 2 - 0.25), 0.36, L / 2 - 0.5, 0.48, 0.56, 0.06, Z.black, COL.black);                                        // 挡泥板
    b.box(s * (W / 2 - 0.3), 0.92, L / 2 + 0.03, 0.44, 0.2, 0.05, Z.trim, COL.tailLight); b.box(s * (W / 2 - 0.66), 0.92, L / 2 + 0.03, 0.22, 0.2, 0.05, Z.trim, COL.hazardOff);
    for (let y = 1.3; y < 3.4; y += 0.5) { b.box(s * (W / 2 - 0.06), y, L / 2 + 0.035, 0.1, 0.26, 0.03, Z.trim, COL.signRed); b.box(s * (W / 2 - 0.06), y + 0.25, L / 2 + 0.035, 0.1, 0.24, 0.03, Z.trim, COL.signWhite); }   // 后缘反光条
    for (let z = bz + 0.5; z < L / 2 - 0.4; z += 0.95) b.box(s * (W / 2 + 0.015), 2.85, z, 0.03, 1.5, 0.05, Z.black, COL.black);   // 篷布绳
    b.box(s * (W / 2 + 0.01), 1.12, bz + bl / 2, 0.04, 0.12, bl - 0.2, Z.trim, COL.signRed);
    b.box(s * (W / 2 - 0.08), yT, bz + bl / 2, 0.16, 0.12, bl, Z.black, COL.black, 'bottom');
    b.box(s * 0.28, 2.2, L / 2 + 0.05, 0.05, 2.5, 0.05, Z.metal, COL.metal);                                                   // 门闩杆
  }
  b.box(0, 2.25, bz + bl / 2, W, 2.9, bl, Z.paint, P); b.box(0, 2.2, L / 2 + 0.02, 0.06, 2.6, 0.04, Z.black, COL.black);
  for (let x = -0.9; x <= 0.91; x += 0.3) b.box(x, 1.05, L / 2 + 0.04, 0.24, 0.12, 0.03, Z.trim, Math.round((x + 0.9) / 0.3) % 2 ? COL.signWhite : COL.signRed);   // 后防撞梁
  b.box(0, 0.6, L / 2 + 0.02, W - 0.3, 0.14, 0.1, Z.metal, COL.metal); b.box(0, 0.8, L / 2 + 0.05, 0.66, 0.2, 0.03, Z.trim, COL.plate);
  for (let z = bz + 0.1; z < L / 2; z += 2) b.box(0, yT, z, W, 0.14, 0.14, Z.black, COL.black, 'bottom');
  b.cylY(W / 2 - 0.3, 1.0, -L / 2 + cabL + 0.02, 0.08, 2.9, Z.metal, COL.metal, 6);   // 排气管
  const wx = W / 2 - 0.2;
  for (const s of [-1, 1]) for (const z of [-L / 2 + 1.3, L / 2 - 2.6, L / 2 - 1.4]) { b.wheel(s * wx, 0.5, z, 0.5, 0.32, Z.black, COL.tyre); b.wheel(s * (wx + 0.01), 0.5, z, 0.2, 0.34, Z.trim, COL.trim, 8); }
  b.flat(-W / 2 - 0.15, W / 2 + 0.15, -L / 2 + 0.1, L / 2 + 0.2, 0.025, Z.ink, COL.black);
  return b.build();
}

// 第 4 段自己的零件：在公共的 Props 上换掉几样
class Props4 extends Props {
  constructor(world, kit, spots) { super(world, kit); this.spots = spots; this.trees = new Map(); this.clear = []; }
  // 树不参加头顶裁剪（原来开过去的时候树冠没了只剩树干）
  finish() {
    super.finish();
    const w = this.w; if (w.seg4Extra) { w.scene.remove(w.seg4Extra); w.seg4Extra.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.userData.map) o.userData.map.dispose(); }); }
    const g = (w.seg4Extra = new THREE.Group()), add = (geo, opt) => { const m = new THREE.Mesh(geo, w.ink.material(Object.assign({ obj: 1 }, opt))); m.frustumCulled = false; m.userData.map = opt && opt.map; g.add(m); return m; };
    w.seg4Trees = [...this.trees].map(([k, b]) => ({ z: +k.split('|')[0], near: k.endsWith('n'), m: add(b.build()) }));   // 一处一个网格：镜头前 10 米以内的整棵不画（连树干），别的时候整棵都画
    w.seg4Signs = this.clear.map((c) => ({ z: c.z, m: add(c.geo, { map: c.map, keys: c.keys, clip: true }) }));   // 每帧只画附近的（world4.js）
    w.scene.add(g);
  }
  poplar(x, z, ...a) { const k = this.sb, key = Math.round(z) + '|' + (Math.abs(x) < 14 ? 'n' : 'f'); if (!this.trees.has(key)) this.trees.set(key, new Builder()); this.sb = this.trees.get(key); super.poplar(x, z, ...a); this.sb = k; }
  spot(x, y, z, hw, hh, col, hex, r, o) { this.spots.push(Object.assign({ x, y, z, hw, hh, col, hex, r }, o)); }
  warnLamp(x, y, z, ph, r = 0.35) {   // 路边的黄闪灯：黑灯座 + 一块方灯片
    this.sb.box(x, y, -z, 0.4, 0.34, 0.2, Z.black, COL.black);
    this.spot(x, y, z - 0.12, 0.15, 0.12, 'hazardOn', '#f7b500', r, { blink: 0.5, ph });
  }
  // 看得清的牌：自己一张带缩小贴图的两色贴图，不上网点，远处先归到底色 / 字色，不会糊成一团
  board(x, y, z, W, H, bg, fg, rows, px = 64) {
    const c = document.createElement('canvas'), cw = c.width = Math.round(W * px), ch = c.height = Math.round(H * px), g = c.getContext('2d');
    g.fillStyle = '#000000'; g.fillRect(0, 0, cw, ch); g.strokeStyle = '#ffffff'; g.lineWidth = ch * 0.03; g.strokeRect(ch * 0.04, ch * 0.04, cw - ch * 0.08, ch * 0.92);
    rows.forEach(([t, cy, size]) => text(g, t, cw / 2, ch * cy, ch * size, '#ffffff', cw * 0.92, '900'));
    const t = new THREE.CanvasTexture(c); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.colorSpace = THREE.NoColorSpace;
    const b = new Builder(); b.quad([x - W / 2, y - H / 2, -z], [x + W / 2, y - H / 2, -z], [x + W / 2, y + H / 2, -z], [x - W / 2, y + H / 2, -z], Z.signFace, bg, [0, 0, 1, 0, 1, 1, 0, 1]);
    this.clear.push({ z, geo: b.build(), map: t, keys: [{ rgb: '#000000', zone: Z.signFace, col: bg }, { rgb: '#ffffff', zone: Z.signFace, col: fg }] });
  }
  gantry(key, z, bg, lines) {
    const H = 7.6, px = this.RH + 1.6, led = bg === K.black, b = this.sb;
    for (const s of [-1, 1]) { b.box(s * px, H / 2, -z, 0.45, H, 0.45, Z.metal, COL.metal); b.box(s * px, 0.25, -z, 0.9, 0.5, 0.9, Z.concrete, COL.concrete); }
    b.box(0, H + 0.2, -z, px * 2 + 0.4, 0.4, 0.4, Z.metal, COL.metal); b.box(0, H - 0.6, -z, px * 2, 0.2, 0.2, Z.metal, COL.metal);
    for (let x = -px + 2; x < px; x += 2.4) b.box(x, H - 0.2, -z, 0.14, 0.7, 0.14, Z.metal, COL.metal);
    b.box(1.7, H + 1.8, -z - 0.15, 9.4, 3.6, 0.2, Z.metal, COL.metal);
    this.board(1.7, H + 1.8, z - 0.06, 9.2, 3.4, led ? COL.signBlack : COL.signBlue, led ? COL.markYellow : COL.signWhite, [[lines[0], 0.32, 0.4], [lines[1], 0.75, 0.32]]);
    if (led) for (const s of [-1, 1]) this.warnLamp(1.7 + s * 5.1, H + 1.8, z, s > 0 ? 0.5 : 0, 0.5);   // 情报板两边轮流闪的黄灯
  }
  // 路灯杆在路肩边上（world.js，右边 18、50、82……米）：牌子正好在杆后面十几米以内会被它竖着挡掉字，挪到杆前面
  clearOf(z, x) { if (x < this.RH + 1.5) return z; for (let q = 10; q < z; q += 16) if (Math.round(q / 16) % 2 === 0) { const p = q + 8; if (z > p - 0.5 && z - p < 14) return p - 1.2; } return z; }
  warn(key, z, x, ch) { super.warn(key, this.clearOf(z, x), x, ch); }
  sign(key, z0, x, y, w, h, bg, lines, draw) {
    const z = this.clearOf(z0, x);
    if (draw || bg === K.yellow && lines.length > 2) return super.sign(key, z, x, y, w, h, bg, lines, draw);
    for (const d of [-w * 0.35, w * 0.35]) this.sb.box(x + d, (y - h / 2) / 2, -z - 0.1, 0.18, y - h / 2, 0.18, Z.metal, COL.metal);
    this.sb.box(x, y, -z - 0.08, w + 0.16, h + 0.16, 0.1, Z.metal, COL.metal);
    const C = { [K.blue]: [COL.signBlue, COL.signWhite], [K.green]: [COL.signGreen, COL.signWhite], [K.red]: [COL.signRed, COL.signWhite], [K.yellow]: [COL.markYellow, COL.signBlack], [K.white]: [COL.signWhite, COL.signBlack], [K.black]: [COL.signBlack, COL.markYellow] }[bg];
    this.board(x, y, z + 0.02 - 0.04, w, h, C[0], C[1], lines.map((t, i) => [t, (i + 0.55) / lines.length, Math.min(0.42, 0.62 / lines.length)]), 80);
  }
  // 轮胎堆、电动车：远处会糊成一团黑，所以圈和面分开颜色、件画大
  tyres(x, z, n = 3) { for (let k = 0; k < n; k++) { this.sb.cylY(x, 0.17 + k * 0.28, -z, 0.46, 0.22, Z.trim, k % 2 ? COL.signWhite : COL.markYellow, 10); this.sb.cylY(x, 0.39 + k * 0.28, -z, 0.4, 0.06, Z.trim, COL.trim, 10); } this.sb.cylY(x, 0.17 + n * 0.28, -z, 0.22, 0.02, Z.trim, COL.tyre, 8); }
  ebike(x, z, col) {
    const b = this.sb;
    for (const d of [-0.62, 0.62]) { b.wheel(x, 0.48, -z + d, 0.31, 0.12, Z.trim, COL.car3, 10); b.wheel(x, 0.48, -z + d, 0.17, 0.15, Z.trim, COL.trim, 8); }
    b.box(x, 0.62, -z + 0.05, 0.3, 0.14, 1.0, Z.paint, col); b.box(x, 0.86, -z + 0.42, 0.34, 0.36, 0.56, Z.paint, col); b.box(x, 1.08, -z + 0.42, 0.36, 0.1, 0.66, Z.trim, COL.signBlack);
    b.box(x, 0.95, -z - 0.52, 0.36, 0.7, 0.1, Z.paint, col); b.box(x, 1.36, -z - 0.5, 0.74, 0.07, 0.07, Z.metal, COL.metal); b.box(x, 0.84, -z + 0.71, 0.16, 0.1, 0.04, Z.trim, COL.tailLight);
  }
  // 电线：竖着一条、平着一条，0.1 / 0.05 米宽，弧分四段（原来 0.06 米，远处不到一个像素，断成虚线）
  poles(x, a, b, step, skip) {
    let last = null; const B = this.sb;
    for (let z = a; z < b; z += step) {
      if (skip(z)) { last = null; continue; }
      B.box(x, 4.2, -z, 0.26, 8.4, 0.26, Z.concrete, COL.concrete, 'bottom');
      for (const y of [7.6, 8.1]) B.box(x, y, -z, 2.0, 0.14, 0.14, Z.metal, COL.metal);
      for (const d of [-0.9, 0.9]) B.box(x + d, 8.28, -z, 0.14, 0.24, 0.14, Z.trim, COL.signWhite);
      if (last !== null) for (const d of [-0.9, 0.9]) {
        const N = 4, at = (i) => [last + (z - last) * i / N, 8.38 - 0.5 * (1 - (2 * i / N - 1) ** 2)];
        for (let i = 0; i < N; i++) {
          const [p, y0] = at(i), [q, y1] = at(i + 1), X = x + d, h = 0.025, hv = 0.032;
          this.Q([X - h, y0, -p], [X + h, y0, -p], [X + h, y1, -q], [X - h, y1, -q], Z.ink, COL.black, [0, -1, 0]);
          this.Q([X, y0 - hv, -p], [X, y1 - hv, -q], [X, y1 + hv, -q], [X, y0 + hv, -p], Z.ink, COL.black, [1, 0, 0]);
        }
      }
      last = z;
    }
  }
  // 亮着灯的门面：橱窗、二楼的窗有一半亮
  shopfront(s, x, z0, z1, names, seed, mode = 0) {
    super.shopfront(s, x, z0, z1, names, seed, mode);
    const n = Math.max(1, Math.floor((z1 - z0) / 5)), w = (z1 - z0) / n, e = s * -0.05;
    for (let i = 0; i < n; i++) {
      const a = z0 + i * w + 0.25, b = z0 + (i + 1) * w - 0.25;
      if (hsh(seed, i, 51) >= 0.28 && hsh(seed, i, 57) < 0.75) { const m = a + (b - a) * 0.62; this.faceQuad(s, x + e, 0.85, 2.45, a + 0.15, m - 0.35, Z.mark, COL.winLit4); this.faceQuad(s, x + e * 1.4, 0.85, 1.25, a + 0.15, m - 0.35, Z.trim, COL.car3); }
      if (mode && hsh(seed, i, 56) < 0.6 && hsh(seed, i, 58) < 0.6) this.faceQuad(s, x + e, 4.5, 5.7, a + 0.6, a + 1.9, Z.mark, COL.winLit4);
      if (hsh(seed, i, 59) < 0.8) { this.sb.box(x - s * 0.45, 3.72, -(a + b) / 2, 0.8, 0.12, 0.12, Z.metal, COL.metal); this.spot(x - s * 0.85, 3.62, (a + b) / 2 - 0.1, 0.2, 0.07, 'lampPale4', '#fffbe8', 0.3, { far: 60 }); }   // 门头灯
    }
  }
}

export function buildFogRoad(world, level, G, kit, spots = []) {
  const { sb, RH, inInter, yM } = kit, P = new Props4(world, kit, spots), { tb, atlas } = P, wz = (z) => -z;
  const C = CONFIG, end = C.trackLen + level.dropOffLen, inT = (z, m = 0) => z > TOWN[0] - m && z < TOWN[1] + m;
  const stops = G.traf.filter((o) => o.script && o.script.guide).map((o) => o.z);
  const atCop = (z, s) => s > 0 && G.cops.some((u) => z > u.homeZ - 45 && z < u.homeZ + 10);
  const inGap = (z, s, m = 0) => s > 0 && GAPS.some(([a, b]) => z > a - m && z < b + m);
  const inBay = (z, s, m = 0) => s > 0 && stops.some((q) => z > q - 34 - m && z < q + 56 + m);
  const free = (z, s, m = 4) => !inInter(z, m + 4) && !atCop(z, s) && !inGap(z, s, m) && !inBay(z, s, m);
  const tc = (k, s) => (hsh(k, s + 4, 34) < 0.5 ? COL.tree0 : COL.tree1);

  // ---- 辅路（护栏外面）：路面、两边的边线、中线、路缘石 ----
  sb.flat(14.2, 18.0, wz(end + 30), wz(-120), 0.17, Z.road, COL.road);
  sb.flat(14.28, 14.42, wz(end + 30), wz(-120), 0.18, Z.mark, COL.markWhite); sb.flat(17.8, 17.94, wz(end + 30), wz(-120), 0.18, Z.mark, COL.markWhite);
  for (let z = -110; z < end; z += 9) if (!inInter(z, 4)) sb.flat(16.03, 16.17, wz(z + 3), wz(z), 0.18, Z.mark, COL.markWhite);
  sb.box(18.15, 0.2, wz((end - 90) / 2), 0.3, 0.2, end + 150, Z.concrete, COL.curb, 'bottom,front,back');

  // ---- 行道树：杨树三层树冠、树干刷白；树下的灌木 ----
  for (let z = -40; z < end; z += 11) for (const s of [-1, 1]) {
    const k = Math.floor(z / 11), town = inT(z);
    if (s > 0 && [45, 330, 430, 1190, 1404, 2012, 2440, 3080, level.fog.clear + 70].some((q) => z > q - 34 && z < q + 2)) continue;   // 牌子前面不种树
    if (!free(z, s) || hsh(k, s + 4, 31) < (town ? 0.7 : s > 0 ? 0.5 : 0.12)) continue;
    P.poplar(s * (RH + (town ? 1.6 : 3.2)), z, 7 + hsh(k, s + 4, 32) * 4, 1.5 + hsh(k, s + 4, 33) * 0.6, tc(k, s));
    if (!town && hsh(k, s + 4, 35) < 0.22) P.bush(s * (RH + 1.9 + hsh(k, s + 4, 36) * 0.8), z + 4.5, 0.8 + hsh(k, s + 4, 37) * 0.5, 0.5 + hsh(k, s + 4, 38) * 0.3, tc(k + 1, s));
  }
  // ---- 护栏立柱、轮廓标、公里牌、电线杆 ----
  P.railPosts(0, end, 20, (z, s) => (s < 0 && inT(z, 2)) || inGap(z, s, 1) || inInter(z, 4));
  for (let z = 12; z < end; z += 48) for (const s of [-1, 1]) if (!inT(z) && free(z, s, 2)) P.delineator(s * (RH + 0.65), z);
  for (let z = 100; z < C.trackLen; z += 200) if (free(z, 1, 0)) P.kmPost(z, RH + 1.0, 412 + z / 100);
  P.poles(-(RH + 4.4), 20, end, 40, (z) => inT(z, 6) || inInter(z, 6));
  // ---- 田里：左边庄稼垄、水渠；田头的草垛、水泵房 ----
  sb.flat(-16.2, -14.9, wz(end), wz(-100), 0.2, Z.glass, COL.terminalGlass); for (const x of [-16.35, -14.75]) sb.box(x, 0.2, wz((end - 100) / 2), 0.3, 0.3, end + 100, Z.concrete, COL.curb, 'bottom,front,back');
  for (let z = 0; z < end; z += 7) if (!inT(z, 14) && !inInter(z, 6)) {
    const x0 = -20 - hsh(Math.floor(z / 7), 5, 1) * 3;
    sb.box(x0 - 6, 0.25, wz(z), 12, 0.5, 2.2, Z.wall, hsh(Math.floor(z / 7), 5, 2) < 0.6 ? COL.tree1 : COL.tree0, 'bottom');
  }
  for (let z = 130, k = 0; z < end; z += 90, k++) if (!inT(z, 20) && !inInter(z, 12)) {
    if (k % 3 === 1) { sb.box(-18.4, 1.3, wz(z), 2.6, 2.6, 3, Z.wall, COL.wall0, 'bottom'); sb.box(-18.4, 2.7, wz(z), 3.0, 0.2, 3.4, Z.concrete, COL.concrete); P.faceQuad(-1, -17.08, 0.2, 2.0, z - 0.5, z + 0.5, Z.glass, COL.glass); P.backQuad(z - 1.52, -19, -18, 1.3, 2.0, Z.glass, COL.windowC); }
    else { sb.cylY(-18.6, 0, wz(z), 1.3, 1.6, Z.wall, COL.straw4, 10); sb.cylY(-18.6, 1.6, wz(z), 0.85, 0.7, Z.wall, COL.straw4, 10); sb.cylY(-18.6, 2.3, wz(z), 0.4, 0.5, Z.wall, COL.straw4, 8); }
  }

  // ---- 亮着的路灯（杆是 world.js 画的，位置同一套算法）----
  for (let z = 10; z < end - 10; z += 16) for (const s of [-1, 1]) {
    const zz = z + (s > 0 ? 8 : 0);
    if (Math.round(z / 16) % 2 !== 0 || inInter(zz, 8)) continue;
    P.spot(s * (RH - 1.0), 7.86, zz - 0.22, 0.42, 0.1, 'lampPale4', '#fffbe8', 0.5, { cone: true, far: 72 });
  }
  // ---- 路边的黄闪灯：水马栏、路口前、大车拐走的开口、加水的港湾 ----
  for (const x of [-2.2, 0, 2.2]) P.warnLamp(RH + 2.9 + x, 1.48, 40.7, x * 0.2);
  for (const it of G.W.inters) for (const d of [46, 20]) { P.sb.box(RH + 1.3, 1.2, wz(it.z - d), 0.14, 2.4, 0.14, Z.metal, COL.metal, 'bottom'); P.warnLamp(RH + 1.3, 2.2, it.z - d, d * 0.01, 0.45); }
  for (const [, b] of GAPS) P.warnLamp(12.9, 1.95, b + 2.9, 0, 0.45);
  for (const q of stops) { P.sb.box(13.0, 0.6, wz(q - 36), 0.12, 1.2, 0.12, Z.metal, COL.metal, 'bottom'); P.warnLamp(13.0, 1.3, q - 36, 0.25); }
  // ---- 右边路肩和辅路外面：里程桩间的示警柱、灌木、田、草垛、小院；停着的警车旁边只放护栏根下的矮东西（高不过车窗，挡不到它）----
  for (let z = 22; z < end; z += 12) if (!inT(z, 4) && !inInter(z, 6) && !inGap(z, 1, 4) && !inBay(z, 1, 2)) {
    const k = Math.floor(z / 12), r = hsh(k, 9, 131);
    if (r < 0.3) P.bush(12.75, z, 0.7, 0.35 + r * 0.3, tc(k, 1)); else if (r < 0.55) { sb.box(12.9, 0.45, wz(z), 0.2, 0.7, 0.2, Z.trim, COL.markYellow, 'bottom'); sb.box(12.9, 0.6, wz(z), 0.22, 0.16, 0.22, Z.black, COL.black, 'bottom'); }
    else if (r < 0.72) sb.box(12.6, 0.3, wz(z), 0.5 + r * 0.4, 0.3, 0.7, Z.concrete, COL.concrete, 'bottom');   // 石块
  }
  for (let z = 4, k = 0; z < end; z += 8, k++) if (!inT(z, 14) && !inInter(z, 8)) {
    const x0 = 20.4 + hsh(k, 6, 132) * 1.5;
    sb.box(x0 + 5.5, 0.25, wz(z), 11, 0.5, 2.4, Z.wall, hsh(k, 6, 133) < 0.6 ? COL.tree1 : COL.straw4, 'bottom');
    if (k % 4 === 1) P.bush(19.2, z + 3, 1.0, 0.8, tc(k, 1));
    if (k % 9 === 4) { sb.cylY(21.5, 0, wz(z + 4), 1.2, 1.5, Z.wall, COL.straw4, 10); sb.cylY(21.5, 1.5, wz(z + 4), 0.75, 0.7, Z.wall, COL.straw4, 10); }
    if (k % 5 === 2) P.poplar(19.4, z + 2, 6 + hsh(k, 6, 134) * 3, 1.5, tc(k, 1));
  }
  for (const z of [240, 880, 1240, 2420, 2960, 3260]) if (!inInter(z, 20) && !inT(z, 16)) {
    const x = 27, k = Math.floor(z / 7);
    sb.box(x, 1.8, wz(z), 8, 3.6, 10, Z.wall, [COL.wall0, COL.wall2, COL.wall4][k % 3], 'bottom'); for (const d of [-1, 1]) P.Q([x - 4.5, 3.5, wz(z + d * 5.4)], [x + 4.5, 3.5, wz(z + d * 5.4)], [x + 4.5, 5.1, wz(z)], [x - 4.5, 5.1, wz(z)], Z.concrete, COL.car3, [0, 1, -d]);
    P.faceQuad(1, 22.97, 0.2, 2.2, z - 0.6, z + 0.6, Z.glass, COL.glass); for (const d of [-3.6, 2.2]) P.faceQuad(1, 22.97, 1.0, 2.3, z + d, z + d + 1.5, Z.mark, COL.winLit4);
    P.backQuad(z - 5.02, x - 1.8, x - 0.4, 1.0, 2.3, Z.mark, COL.winLit4); sb.box(20.2, 0.6, wz(z), 0.24, 1.2, 13, Z.wall, COL.wall3, 'bottom');
  }

  // ---- 路面：雾区的减速标线、车距确认、地上的字 ----
  P.rumble(320, 4); P.rumble(1330, 4); P.rumble(2010, 4); P.rumble(2640, 3);
  P.roadText('slow', 365, '慢'); P.roadText('slow', 1385, '慢'); P.roadText('slow', 2060, '慢'); P.roadText('slow', 2690, '慢'); P.roadText('slow', 2230, '慢');
  for (const it of G.W.inters) { P.diamond(it.z - 62); P.diamond(it.z - 42); P.arrow(it.z - 24); }
  for (const z0 of [560, 2300]) {   // 车距确认：0、50、100 米，路面上一道白线，路边一块牌
    for (const [i, d] of [0, 50, 100].entries()) {
      P.flat(-1.5, 5, z0 + d, z0 + d + 0.5, yM * 1.2, Z.mark, COL.markWhite);
      if (free(z0 + d, 1, 0)) P.sign('gap' + i, z0 + d, RH + 1.7, 2.7, 1.8, 1.3, K.green, i ? [d + ' 米'] : ['车距', '确认']);
    }
  }
  for (let z = 120; z < end; z += 260) if (!inT(z, 10) && !inInter(z, 14) && !inInter(z + 10, 14)) P.arrow(z);

  // ---- 大牌：头顶的指路牌和情报板（和第一章机场大牌同一种架子）----
  P.gantry('led1', 262, K.black, ['大雾', '减速慢行']);
  P.gantry('g2', 620, K.blue, ['大坝镇 1 公里', 'G31 国道  直行']);
  P.gantry('led3', 1010, K.black, ['能见度 50 米', '保持车距']);
  P.gantry('g4', 1310, K.blue, ['大坝镇', '前方 2 个路口']);
  P.gantry('g5', 2036, K.blue, ['县城 12 公里', '高速入口  封闭']);
  P.gantry('led6', 2520, K.black, ['雾最浓', '开雾灯']);
  P.gantry('g7', 3000, K.blue, ['县城 8 公里', 'G31 国道  直行']);
  P.gantry('led8', level.fog.clear - 130, K.black, ['雾区结束', '恢复限速']);
  // 路边的牌
  P.sign('closed', 20, RH + 3.4, 4.6, 5.4, 3.2, K.yellow, ['大雾', '高速封闭']);
  for (let k = 0; k < 5; k++) P.cone(RH + 0.9 + k * 0.9, 30 + k * 1.2);
  for (const x of [-2.2, 0, 2.2]) { sb.box(RH + 2.9 + x, 0.6, wz(41), 0.1, 1.0, 0.6, Z.metal, COL.metal); sb.box(RH + 2.9 + x, 1.05, wz(41) + 0.3, 2.0, 0.5, 0.06, Z.trim, COL.signRed); sb.box(RH + 2.9 + x, 1.05, wz(41) + 0.34, 0.5, 0.5, 0.04, Z.trim, COL.signWhite); }   // 水马栏
  P.sign('slow', 330, RH + 2.8, 4.2, 4.0, 2.6, K.blue, ['雾区', '请开雾灯']);
  P.sign('end4', level.fog.clear + 70, RH + 3.4, 4.8, 5.4, 3, K.green, ['前方', '雾区结束']);
  for (const [z, ch] of [[190, '雾'], [880, '慢'], [1260, '人'], [1290, '村'], [2180, '雾'], [2660, '十'], [2900, '雾'], [3130, '慢']]) if (free(z, 1, 0)) P.warn('w' + z, z, RH + 1.9, ch);
  for (const [z, l, i] of [[430, ['谨慎驾驶', '平安回家'], 0], [1190, ['雾天路滑', '别开快车'], 1], [2440, ['雾里行车', '听人指挥'], 2], [3080, ['疲劳驾驶', '等于自杀'], 3]]) if (free(z, 1, 0) && !inInter(z, 10)) P.sign('slg' + i, z, RH + 3.0, 2.7, 4.2, 1.9, K.white, l);
  for (const z of [520, 1120, 2360, 2980]) if (free(z, 1, 0)) P.sos(RH + 1.1, z);

  // ---- 大车加水的港湾：路面、加水架、水罐、轮胎、小棚、牌子 ----
  for (const o of G.traf) if (o.script && o.script.guide) {
    const z0 = o.z, id = o.script.id, x = 12.5;
    P.bay(1, z0 - 34, z0 + 56, 13.3, 14, COL.concrete);
    P.sign('gas' + id, z0 - 30, RH + 3.2, 3.6, 3.0, 2.2, K.red, ['停车', '加水']);
    P.sign('gas2' + id, z0 - 130, RH + 3.0, 3.4, 3.2, 2.0, K.blue, ['停车区', '100 米']);
    sb.box(x + 0.6, 2.4, wz(z0 + 14), 0.24, 4.8, 0.24, Z.metal, COL.metal); sb.box(x - 0.9, 4.75, wz(z0 + 14), 3.2, 0.2, 0.2, Z.metal, COL.metal); sb.box(x - 2.4, 4.2, wz(z0 + 14), 0.14, 1.1, 0.14, Z.black, COL.black);   // 加水架和软管
    sb.cylY(x, 2.6, wz(z0 + 20), 0.95, 1.9, Z.paint, COL.signBlue, 12); sb.cylY(x, 4.5, wz(z0 + 20), 0.4, 0.2, Z.metal, COL.metal, 8);
    for (const a of [-0.6, 0.6]) for (const c of [-0.6, 0.6]) sb.box(x + a, 1.35, wz(z0 + 20) + c, 0.14, 2.5, 0.14, Z.metal, COL.metal);
    sb.box(x, 2.55, wz(z0 + 20), 1.6, 0.14, 1.6, Z.metal, COL.metal);
    sb.box(x, 1.35, wz(z0 + 27), 1.7, 2.4, 3.6, Z.wall, COL.wall3, 'bottom'); sb.box(x - 0.3, 2.65, wz(z0 + 27), 2.6, 0.16, 4.2, Z.paint, COL.signBlue);   // 小棚
    P.faceQuad(1, x - 0.87, 0.2, 2.2, z0 + 27.6, z0 + 28.5, Z.glass, COL.glass); P.faceQuad(1, x - 0.87, 1.0, 2.0, z0 + 25.6, z0 + 27.2, Z.window, COL.windowC); P.backQuad(z0 + 25.18, x - 0.6, x + 0.6, 1.0, 2.0, Z.window, COL.windowC);
    P.tyres(x - 0.2, z0 + 23.2, 4); P.tyres(x + 0.3, z0 + 32, 2); P.bin(x - 0.6, z0 + 31); P.crates(x - 0.6, z0 + 34, 4, COL.signBlue);
    P.roadText('park', z0 - 8, '停', [5]);
  }
  // ---- 大车拐进辅路的开口：一块路面、导流线、牌子 ----
  for (const [a, b] of GAPS) {
    P.Q([RH, 0.176, wz(a)], [RH, 0.176, wz(b)], [14.3, 0.176, wz(b)], [14.3, 0.176, wz(a + 24)], Z.road, COL.roadEmerg, [0, 1, 0]);
    P.chevron(RH + 0.6, 13.6, b - 34, b - 2, 0.19);
    for (let z = a + 2; z < b - 34; z += 5) sb.flat(RH + 0.12, RH + 0.3, wz(z + 2.5), wz(z), 0.19, Z.mark, COL.markWhite);
    for (const z of [a + 30, a + 44]) { sb.flat(11.2, 11.4, wz(z + 3), wz(z), 0.19, Z.mark, COL.markWhite); sb.tri([10.8, 0.19, wz(z + 2.8)], [11.8, 0.19, wz(z + 2.8)], [11.6, 0.19, wz(z + 5)], Z.mark, COL.markWhite); }
    for (let k = 0; k < 4; k++) P.cone(12.6 - k * 0.5, b + 1 - k * 1.2);
    P.sign('aux' + a, a - 24, RH + 3.0, 3.6, 3.2, 2.0, K.blue, ['辅路', '出口']);
    sb.box(12.9, 1.0, wz(b + 3), 0.9, 1.5, 0.12, Z.trim, COL.signWhite); for (const d of [-0.25, 0.15]) sb.box(12.9 + d, 1.0, wz(b + 3) + 0.08, 0.2, 1.5, 0.04, Z.trim, COL.signRed);
  }

  // ---- 镇子 ----
  let pa = TOWN[0];
  for (const q of [...G.W.inters.filter((it) => inT(it.z)), null]) {   // 路边硬化的水泥地（路口断开）
    const pb = q ? q.z : TOWN[1];
    sb.flat(-13, -(RH + 0.3), wz(pb), wz(pa), 0.178, Z.ground, COL.walk); sb.flat(RH + 0.3, 13.4, wz(pb), wz(Math.max(pa, GAPS[0][1])), 0.178, Z.ground, COL.walk);
    pa = q ? q.z + C.intLen : 0;
  }
  const shops = ['五金', '小卖部', '蛙蛙补胎', '面馆', '旅社', '农资', '理发', '药店'];
  const WALLS = [COL.wall0, COL.wall1, COL.wall2, COL.wall3, COL.wall4];
  for (const s of [-1, 1]) {
    let z = 1405, k = 0;
    while (z < 1990) {
      const len = 9 + hsh(k, s + 6, 41) * 8, d = 7, two = hsh(k, s + 6, 42) >= 0.5, h = two ? 6.9 : 3.9, xf = s * (s > 0 ? 18.6 : RH + 4.4), x = xf + s * d / 2;
      const clear = !G.W.inters.some((it) => z + len > it.z - 10 && z < it.z + C.intLen + 10);
      if (clear) {
        sb.box(x, h / 2, wz(z + len / 2), d, h, len, Z.wall, WALLS[Math.floor(hsh(k, s, 43) * 5)], 'bottom');
        sb.box(x, h + 0.2, wz(z + len / 2), d + 0.5, 0.4, len + 0.4, Z.concrete, COL.concrete, 'bottom');
        P.shopfront(s, xf, z, z + len, shops, k * 2 + (s > 0), two ? 1 : 0);
        // 迎着玩家的山墙：一扇窗、一根落水管、墙上刷的字
        P.backQuad(z - 0.03, x - 1.2, x + 0.4, 1.2, 2.5, Z.window, COL.windowC); if (two) P.backQuad(z - 0.03, x - 1.2, x + 0.4, 4.4, 5.7, Z.window, COL.windowC);
        sb.box(x + s * -3.2, h / 2, wz(z) + 0.06, 0.14, h, 0.1, Z.metal, COL.metal);
        if (k % 3 === 0) { const c = P.cell('wall' + (k % 2), 320, 80, K.white, [['补胎 加水 打气', '要想富 先修路'][k % 2]]); if (two) world._sign(tb, c, x, 3.4, wz(z) + 0.05, 5.6, 1.4); }
        if (two) sb.cylY(x, h + 0.4, wz(z + len * 0.6), 0.7, 1.1, Z.metal, COL.metal, 8);   // 屋顶水箱
        if (k % 2 === 0) {   // 竖在路边的灯箱招牌
          const t = shops[Math.floor(hsh(k, s, 44) * shops.length)], bg = [K.red, K.blue, K.yellow][k % 3], fg = bg === K.yellow ? K.black : K.white;
          const cell = atlas.add('shop' + t + bg, 96, 240, (c, W, H) => { c.fillStyle = bg; c.fillRect(0, 0, W, H); [...t].forEach((ch, i) => text(c, ch, W / 2, H * (i + 0.5) / t.length, 52, fg, W - 10)); });
          const sx = s * (RH + 2.2);
          if (!atCop(z + 1, s) && !inGap(z + 1, s, 2)) { sb.box(sx, 1.0, wz(z + 1) - 0.05, 0.14, 2, 0.14, Z.metal, COL.metal); sb.box(sx, 3.2, wz(z + 1) - 0.06, 1.1, 2.6, 0.14, Z.trim, COL.trim); world._sign(tb, cell, sx, 3.2, wz(z + 1) + 0.03, 1.0, 2.5); P.sb.box(sx, 4.62, wz(z + 1) - 0.06, 1.2, 0.2, 0.3, Z.black, COL.black); P.spot(sx, 4.6, z + 0.8, 0.5, 0.06, 'lampPale4', '#fffbe8', 0.25, { far: 60 }); sb.box(sx, 0.3, wz(z + 1), 0.5, 0.3, 0.5, Z.concrete, COL.concrete, 'bottom'); }
        }
        // 店门口的东西
        if (!atCop(z + len / 2, s) && !inGap(z + len / 2, s, len / 2 + 4)) {
          const X = s * (RH + 2.9), r = Math.floor(hsh(k, s, 46) * 6), zz = z + len * 0.5;
          if (r === 0) { P.tyres(X, zz, 4); P.tyres(X + s, zz + 1.2, 3); } else if (r === 1) { P.table(X, zz); P.table(X, zz + 3); } else if (r === 2) { P.ebike(X, zz, COL.car3); P.ebike(X, zz + 2.2, COL.car2); }
          else if (r === 3) P.crates(X, zz, 5, COL.signRed); else if (r === 4) { P.bin(X, zz); P.planter(X, zz + 2.6, 0.8, 1.8); } else if (s < 0) world.parked.push({ x: 2 - 11.0 / 3.4, z: zz, color: k % 6, y: 0.178 }); else P.ebike(X, zz, COL.car5);
        }
      }
      z += len + 1.5 + hsh(k, s + 6, 45) * 4; k++;
    }
  }
  for (const [s, z] of [[-1, 1455], [1, 1690], [-1, 1915]]) if (!inInter(z, 14) && free(z, s, 0)) P.busStop(s, z, s * (RH + 2.2), '大坝');
  for (const [z, t] of [[1462, '热烈庆祝大坝镇修好了路'], [1790, '雾大路滑  注意行人']]) {   // 横跨马路的红布横幅
    const c = P.cell('ban' + z, 512, 64, K.red, [t]);
    for (const s of [-1, 1]) sb.box(s * (RH + 1.3), 3.6, wz(z), 0.16, 7.2, 0.16, Z.metal, COL.metal);
    for (const y of [6.0, 7.1]) sb.box(0, y, wz(z), RH * 2 + 2.6, 0.06, 0.06, Z.black, COL.black); sb.box(0, 6.55, wz(z) - 0.04, 12.2, 1.0, 0.04, Z.trim, COL.signRed); world._sign(tb, c, 0, 6.55, wz(z), 12, 1.0);
  }
  P.sign('town0', 1404, RH + 3.0, 3.4, 3.4, 2.4, K.blue, ['大坝镇', '限速 50']);
  P.sign('town1', 2012, RH + 3.0, 3.4, 3.4, 2.4, K.blue, ['大坝镇', '欢迎再来']);
  // 镇外零星的农家小院
  for (const z of [700, 1040, 2250, 2850, 3330]) if (!inInter(z, 24)) {
    const x = -23, k = Math.floor(z / 7);
    sb.box(x, 1.9, wz(z), 7, 3.8, 10, Z.wall, WALLS[k % 5], 'bottom'); P.Q([x - 4, 3.8, wz(z - 5.4)], [x + 4, 3.8, wz(z - 5.4)], [x + 4, 5.4, wz(z)], [x - 4, 5.4, wz(z)], Z.concrete, COL.car3, [0, 1, 1]); P.Q([x - 4, 3.8, wz(z + 5.4)], [x + 4, 3.8, wz(z + 5.4)], [x + 4, 5.4, wz(z)], [x - 4, 5.4, wz(z)], Z.concrete, COL.car3, [0, 1, -1]);
    P.faceQuad(-1, -19.47, 0.2, 2.3, z - 0.6, z + 0.6, Z.glass, COL.glass); for (const d of [-3.4, 2.2]) P.faceQuad(-1, -19.47, 1.1, 2.4, z + d, z + d + 1.5, Z.window, COL.windowC);
    sb.box(-17.6, 0.6, wz(z - 6), 0.24, 1.2, 4, Z.wall, COL.wall3, 'bottom'); sb.box(-17.6, 0.6, wz(z + 6), 0.24, 1.2, 4, Z.wall, COL.wall3, 'bottom');
  }

  // ---- 雾散以后看得见的：田野里的树、村子、铁塔、远山 ----
  for (let z = level.fog.clear - 60, k = 0; z < end + 180; z += 10, k++) for (const s of [-1, 1]) if (hsh(k, s + 8, 61) < 0.42) P.tree(s * (27 + hsh(k, s + 8, 62) * 40), z, 3.5 + hsh(k, s + 8, 63) * 3, 2.4 + hsh(k, s + 8, 64) * 1.6, tc(k, s));
  for (const [x, z] of [[46, 3480], [58, 3590], [70, 3700], [-54, 3540], [-66, 3660], [-78, 3780]]) P.pylon(x, z);
  for (let k = 0; k < 9; k++) {
    const s = k % 2 ? 1 : -1, x = s * (32 + hsh(k, 8, 71) * 26), z = 3490 + k * 24, w = 8 + hsh(k, 8, 72) * 4;
    sb.box(x, 1.9, wz(z), w, 3.8, 7, Z.wall, WALLS[k % 5], 'bottom'); P.Q([x - w / 2 - 0.4, 3.8, wz(z - 4)], [x + w / 2 + 0.4, 3.8, wz(z - 4)], [x + w / 2 + 0.4, 5.6, wz(z)], [x - w / 2 - 0.4, 5.6, wz(z)], Z.concrete, COL.car3, [0, 1, 1]);
    P.backQuad(z - 3.53, x - w / 2 + 1, x - w / 2 + 2.4, 1.2, 2.5, Z.window, COL.windowC); P.backQuad(z - 3.53, x + w / 2 - 2.4, x + w / 2 - 1, 1.2, 2.5, Z.window, COL.windowC); P.backQuad(z - 3.53, x - 0.6, x + 0.6, 0.1, 2.3, Z.glass, COL.glass);
  }
  const ridge = (z, x0, x1, H, col, seed) => { const n = 12, st = (x1 - x0) / n, y = (i) => (i <= 0 || i >= n ? 0 : H * (0.45 + 0.55 * hsh(i, seed, 81))); for (let i = 0; i < n; i++) sb.quad([x0 + i * st, -1, wz(z)], [x0 + (i + 1) * st, -1, wz(z)], [x0 + (i + 1) * st, y(i + 1), wz(z)], [x0 + i * st, y(i), wz(z)], Z.ground, col); };
  ridge(end + 180, -260, 260, 26, COL.tree1, 1); ridge(end + 160, -240, -20, 15, COL.tree0, 2); ridge(end + 165, 30, 250, 13, COL.tree0, 3);
  P.finish();
}
