// 第 7 段「拆车」的路侧景物和路面细节（按第一段的标准补的）：护栏的立柱和反光片、线形诱导标、凸面镜、挡墙、主动网、里程碑、
// 电线杆、路面标线、山脚的加水站和饭店、避险车道、观景台、岔路口的站亭和小庙、对岸的梯田和村子、山顶的亭子和停车场、远山。
// 山体、树、崖、基本的牌子在 scenery7.js。
import * as THREE from 'three';
import { Builder } from './geom.js';
import { Z, COL } from './viewconfig.js';
import { K, text } from './textures.js';
import { makeKit } from './kit78.js';
import { CLIFF } from './scenery7.js';

const hs = (a, b, c) => Drive.hash01(a, b, c);

// 护栏断开的地方（8 米的整数倍，world7.js 照着挖公共的护栏）：铺面门口、避险车道、山顶停车场
export const GAPS = [[1, 80, 104], [1, 176, 208], [-1, 240, 264], [1, 392, 416], [1, 552, 656], [1, 3936, 4072], [-1, 3936, 4072]];
export const inGap = (s, z) => GAPS.some((g) => g[0] === s && z > g[1] - 0.1 && z < g[2] + 0.1);

export function dress7(world, G, kit, M) {
  const { sb, tb, atlas, RH, LW, inInter } = kit, C = world.C, TL = C.trackLen, N = makeKit(world, kit);
  const { Q, T, box, flat, cone, wire, sag, signZ, signX, sign, board, pole, bush, tuft, broadleaf, house, wz } = N;
  const inC = (z, m = 0) => z > CLIFF[0] - m && z < CLIFF[1] + m;
  const copNear = (z, a = 60, b = 14) => G.cops.some((u) => z > u.homeZ - a && z < u.homeZ + b);   // 警车前面不放高的东西，别多挡一层
  const curves = C.track.curves, hills = C.track.hills, gz = 2060, xEm = 1.5 * LW, yM = 0.012;
  const RAMP = [560, 650], LOOK = [3040, 3076];   // 避险车道、观景台
  const inR = (z, [a, b], m = 0) => z > a - m && z < b + m;
  const ground = (sd, x, z) => (Math.abs(x) < 14.5 ? 0.16 : M.hAt(sd, Math.abs(x), z));

  // ---- 1. 波形护栏：立柱、板上的深槽、反光片（公共的是一条平板）；崖边那一条加密 ----
  for (let z = -100; z < 4080; z += 4) for (const s of [-1, 1]) {
    if (inInter(z, 1) || (s > 0 && inC(z))) continue;
    if (inGap(s, z) || inGap(s, z + 4)) continue;
    box(s * 13.72, 0.5, z, 0.16, 1.0, 0.16, Z.metal, COL.metal, 'bottom,front');
    const x = s * 13.53;
    if (!inInter(z + 2, 3)) Q([x, 0.7, wz(z)], [x, 0.7, wz(z + 4)], [x, 0.8, wz(z + 4)], [x, 0.8, wz(z)], Z.black, COL.black, [-s, 0, 0]);
    if (z % 8 === 0) { const c = z % 16 ? COL.lampYelOn : COL.flashWhite; sb.quad([x - s * 0.2, 0.92, wz(z) + 0.1], [x - s * 0.2 + 0.16, 0.92, wz(z) + 0.1], [x - s * 0.2 + 0.16, 1.1, wz(z) + 0.1], [x - s * 0.2, 1.1, wz(z) + 0.1], Z.signal, c); }
  }
  for (let z = CLIFF[0]; z < CLIFF[1]; z += 4) {
    if (inR(z, LOOK, 2)) continue;
    box(10.42, 0.65, z, 0.18, 1.3, 0.18, Z.metal, COL.metal, 'bottom,front'); box(10.42, 0.2, z, 0.36, 0.14, 0.36, Z.concrete, COL.concrete, 'bottom,front');
    for (const y of [0.88, 1.02]) Q([10.24, y, wz(z)], [10.24, y, wz(z + 4)], [10.24, y + 0.05, wz(z + 4)], [10.24, y + 0.05, wz(z)], Z.black, COL.black, [-1, 0, 0]);
    box(10.42, 1.42, z + 2, 0.08, 0.08, 4, Z.metal, COL.metal, 'front,back');   // 上面再加一根横管
    if (z % 8 === 0) box(10.2, 1.2, z, 0.14, 0.18, 0.06, Z.signal, COL.lampYelOn);
  }

  // ---- 2. 弯：外侧的线形诱导标、凸面镜、入弯前路面上的减速标线和「慢」字 ----
  const chev = (d) => atlas.add('chv' + d, 128, 128, (c, w, h) => {
    c.fillStyle = K.yellow; c.fillRect(0, 0, w, h); c.fillStyle = K.black; c.fillRect(0, 0, w, 6); c.fillRect(0, h - 6, w, 6); c.save(); c.translate(w / 2, h / 2); c.scale(d, 1);
    c.beginPath(); c.moveTo(-44, -46); c.lineTo(-4, -46); c.lineTo(42, 0); c.lineTo(-4, 46); c.lineTo(-44, 46); c.lineTo(0, 0); c.closePath(); c.fill(); c.restore();
  });
  const slow = atlas.add('slow7', 128, 160, (c, w, h) => { c.fillStyle = K.gray; c.fillRect(0, 0, w, h); text(c, '慢', w / 2, h / 2, 120, K.white, w); });
  curves.forEach((cv, i) => {
    const d = cv[2] > 0 ? 1 : -1, s = -d, cell = chev(d);
    for (let z = cv[0] + 4; z < cv[1]; z += 12) {
      if (inInter(z, 6) || (s > 0 && copNear(z, 40, 10)) || (s > 0 && inR(z, LOOK, 3))) continue;
      const x = s > 0 && inC(z) ? 11.0 : s * 12.5;
      sign(cell, x, z, 1.0, 1.0, 1.25, false, 0.16);
    }
    const mz = (cv[0] + cv[1]) / 2, mx = s > 0 && inC(mz) ? 11.2 : s * 12.8;   // 凸面镜
    if (!(s > 0 && (copNear(mz) || inR(mz, LOOK, 3)))) {
      sb.cylY(mx, 0.1, wz(mz) - 0.4, 0.1, 3.2, Z.metal, COL.signOrange, 6);
      sb.discZ(mx, 3.5, wz(mz) - 0.2, 0.85, Z.paint, COL.signOrange, 14); sb.discZ(mx, 3.5, wz(mz) - 0.14, 0.68, Z.trim, COL.terminalGlass, 14);
      sb.quad([mx - 0.4, 3.2, wz(mz) - 0.12], [mx + 0.4, 3.2, wz(mz) - 0.12], [mx + 0.1, 3.75, wz(mz) - 0.12], [mx - 0.1, 3.75, wz(mz) - 0.12], Z.road, COL.road);
      box(mx, 4.35, mz + 0.3, 0.9, 0.08, 0.5, Z.paint, COL.signOrange);
    }
    for (let q = 0; q < 4; q++) for (let k = 0; k < 3; k++) {   // 四组横向减速标线
      const z = cv[0] - 70 + q * 16 + k * 1.0;
      if (inInter(z, 14)) continue;
      flat(-0.5 * LW + 0.4, xEm - 0.2, z, z + 0.4, yM, Z.mark, COL.markWhite);
    }
    for (const L of [2, 3]) if (!inInter(cv[0] - 16, 20)) world._flatSign(tb, slow, world.X(L), wz(cv[0] - 14), 1.9, 5.2);
  });

  // ---- 3. 路面：反光道钉、旧沥青补丁和灌缝、靠边的碎石、岔路口前的导向箭头、车道边的振荡线 ----
  for (let z = -90; z < 4060; z += 18) { if (inInter(z, 4)) continue; for (const x of [0.5 * LW, -0.5 * LW]) box(x, 0.03, z + 6, 0.16, 0.06, 0.16, Z.signal, COL.lampYelOn, 'bottom,front'); }
  for (let i = 0; i < 150; i++) {
    const z = -60 + i * 27.4 + hs(i, 1, 71) * 10, L = Math.floor(hs(i, 2, 71) * 4), x = world.X(L) + (hs(i, 3, 71) - 0.5) * 1.2, w = 0.7 + hs(i, 4, 71) * 0.8, l = 1.6 + hs(i, 5, 71) * 3;
    if (inInter(z, 12)) continue;
    if (i % 2) flat(x - w, x + w, z, z + l, 0.006, Z.roadOnc, COL.roadInt);
    else { let a = [x - 1.2, 0.008, wz(z)]; for (let k = 0; k < 4; k++) { const b = [a[0] + 0.5 + hs(i, k, 72) * 0.4, 0.008, a[2] - 0.5 - hs(i, k, 73) * 1.0]; sb.quad(a, [a[0] + 0.1, 0.008, a[2]], [b[0] + 0.1, 0.008, b[2]], b, Z.ink, COL.black); a = b; } }
  }
  for (let z = -90; z < 4060; z += 3) {
    if (inInter(z, 3)) continue;
    if (z % 2 === 0 && !Drive.empAt) continue;
    for (const s of [-1, 1]) if (hs(z, s, 74) < 0.22) { const r = 0.08 + hs(z, s, 75) * 0.16, x = s * (RH + 0.5 + hs(z, s, 76) * 1.4); box(x, 0.16 + r / 2, z, r * 1.6, r, r * 1.4, Z.concrete, COL.concrete, 'bottom,front'); }
  }
  const arrow = (x, z, turn) => {   // 直行 / 直行加右转箭头（地上）
    flat(x - 0.13, x + 0.13, z, z + 3.4, yM, Z.mark, COL.markWhite);
    sb.tri([x - 0.5, yM, wz(z + 3.2)], [x + 0.5, yM, wz(z + 3.2)], [x, yM, wz(z + 5)], Z.mark, COL.markWhite);
    if (turn) { flat(x, x + 0.7, z + 1.4, z + 1.8, yM, Z.mark, COL.markWhite); sb.tri([x + 0.7, yM, wz(z + 1.0)], [x + 1.3, yM, wz(z + 1.6)], [x + 0.7, yM, wz(z + 2.2)], Z.mark, COL.markWhite); }
  };
  for (const z of [gz - 22, gz - 48]) { arrow(world.X(2), z, false); arrow(world.X(3), z, true); }
  for (let q = 0; q < 9; q++) { const z = gz + 4.5 + q * 1.2; for (const s of [-1, 1]) if (q < 6) flat(s * 1.2 - 0.12, s * 1.2 + 0.12, z, z + 0.7, yM, Z.mark, COL.markWhite); }

  // ---- 4. 山壁脚下的浆砌石挡墙（石缝、泄水孔、压顶、排水沟）和主动防护网 ----
  for (let z = 712; z < 3850; z += 4) {
    if (M.wallW(z) < 0.5 || inC(z, 30) || inInter(z, 10)) continue;
    const H = 1.5 + 0.8 * hs(Math.floor(z / 60), 1, 77), x = 14.98;
    // 背板（深色，从缝里露出来）+ 三层石块：每块自己微微前后、高低错开，缝是真的凹进去的；底层一个泄水孔是真的缺一块；顶上一排压顶石
    box(x + 0.4, H / 2, z + 2, 0.6, H, 4, Z.concrete, COL.black, 'bottom,right,front,back');
    const NR = 3, hr = H / NR;
    for (let r = 0; r < NR; r++) {
      const n = 1 + ((hs(z, r, 780) * 2) | 0), ws = [];
      let tot = 0; for (let i = 0; i < n; i++) { ws.push(0.75 + hs(z, r * 7 + i, 781)); tot += ws[i]; }
      let q = z;
      for (let i = 0; i < n; i++) {
        const len = ws[i] / tot * 4, d = 0.02 + 0.1 * hs(z, r * 7 + i, 782), dy = (hs(z, r * 7 + i, 783) - 0.5) * 0.03, bh = hr - 0.05 + dy, y0 = r * hr + 0.02;
        const col = hs(z, r * 7 + i, 784) < 0.28 ? COL.concrete : COL.tunnelWall, xr = x - d, gap = 0.05;
        const blk = (a, b) => box(xr + (0.42 + d) / 2, y0 + bh / 2, (a + b) / 2, 0.42 + d, bh, b - a, Z.concrete, col, r < NR - 1 ? 'top,bottom,right,front' : 'bottom,right,front');
        if (r === 0 && i === (n >> 1) && len > 1.1) { const m = q + len / 2; blk(q + gap / 2, m - 0.16); blk(m + 0.16, q + len - gap / 2); }   // 泄水孔：中间留一条缝，里面是背板
        else blk(q + gap / 2, q + len - gap / 2);
        q += len;
      }
    }
    box(x - 0.2 + 0.48, H + 0.08, z + 2, 0.96, 0.16, 3.94, Z.concrete, COL.curb, 'bottom,right,front');   // 压顶石：两块，比墙面多探出一点
    flat(14.55, 14.95, z, z + 4, 0.02, Z.black, COL.black);   // 排水沟
    if (hs(Math.floor(z / 48), 2, 77) < 0.5) {   // 防护网：钢绳顺着坡面铺
      const P = (u, zz) => { const X = 16.2 + u * 3.5; return [X, M.hAt(1, X, zz) + 0.14, wz(zz)]; };
      for (let u = 0; u < 3; u++) {
        const a = P(u, z), b = P(u + 1, z), w = [0, 0.05, -0.0];
        Q(a, [a[0], a[1], a[2] - 0.09], [b[0], b[1], b[2] - 0.09], b, Z.ink, COL.black, [-1, 1, 0]);
        const c = P(u, z + 4); Q([a[0], a[1] - 0.05, a[2]], [c[0], c[1] - 0.05, c[2]], [c[0], c[1] + 0.05, c[2]], [a[0], a[1] + 0.05, a[2]], Z.ink, COL.black, [-1, 0.3, 0]);
        const d = P(u, z + 2), e = P(u + 1, z + 2); Q(d, [d[0], d[1], d[2] - 0.06], [e[0], e[1], e[2] - 0.06], e, Z.ink, COL.black, [-1, 1, 0]);
        if (u % 2 === 0) sb.box(a[0] - 0.05, a[1], a[2], 0.28, 0.28, 0.28, Z.metal, COL.metal, 'bottom,front');
      }
    }
  }

  // ---- 5. 里程碑、百米桩、警示牌、距离牌 ----
  for (let z = 100; z < TL; z += 100) {
    if (inInter(z, 8) || inR(z, RAMP, 3) || inR(z, LOOK, 3)) continue;
    const km = z % 1000 === 0, x = inC(z) ? 9.7 : 11.4;
    if (km) {
      const cell = atlas.add('km' + z, 96, 128, (c, w, h) => { c.fillStyle = K.white; c.fillRect(0, 0, w, h); c.fillStyle = K.red; c.fillRect(0, 0, w, 44); text(c, 'G7', w / 2, 24, 34, K.white, w); text(c, String(z / 1000), w / 2, 88, 64, K.black, w); });
      box(x, 0.6, z, 0.7, 0.9, 0.22, Z.concrete, COL.curb, 'bottom,front'); box(x, 1.1, z, 0.5, 0.16, 0.22, Z.concrete, COL.curb, 'bottom,front'); signZ(cell, x, 0.62, z - 0.12, 0.62, 0.82);
    } else { box(x, 0.5, z, 0.2, 0.7, 0.2, Z.trim, COL.trim, 'bottom,front'); box(x, 0.66, z, 0.22, 0.14, 0.22, Z.paint, COL.signRed, 'top,bottom,front'); }
  }
  const tri = (name, draw, label) => atlas.add(name, 192, 240, (c, w, h) => {
    c.fillStyle = K.white; c.fillRect(0, 0, w, h); c.fillStyle = K.black; c.beginPath(); c.moveTo(w / 2, 6); c.lineTo(w - 4, 166); c.lineTo(4, 166); c.closePath(); c.fill();
    c.fillStyle = K.yellow; c.beginPath(); c.moveTo(w / 2, 26); c.lineTo(w - 22, 156); c.lineTo(22, 156); c.closePath(); c.fill();
    c.fillStyle = K.black; draw(c, w, h); text(c, label, w / 2, 206, 46, K.black, w - 10);
  });
  const rockS = tri('rock7', (c) => { c.beginPath(); c.moveTo(52, 150); c.lineTo(52, 92); c.lineTo(92, 120); c.lineTo(108, 150); c.fill(); for (const [x, y, r] of [[88, 84, 9], [112, 104, 11], [126, 132, 13]]) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); } }, '注意落石');
  const zig = tri('zig7', (c) => { c.lineWidth = 13; c.strokeStyle = K.black; c.beginPath(); c.moveTo(80, 148); c.lineTo(80, 122); c.lineTo(114, 104); c.lineTo(88, 86); c.lineTo(94, 62); c.stroke(); }, '连续弯道');
  const bang = tri('bang7', (c, w) => { c.fillRect(w / 2 - 9, 66, 18, 50); c.beginPath(); c.arc(w / 2, 136, 11, 0, 7); c.fill(); }, '事故多发');
  const side = tri('cliff7', (c) => { c.fillRect(38, 104, 60, 12); c.fillRect(92, 104, 10, 48); c.save(); c.translate(92, 86); c.rotate(0.35); c.fillRect(-28, -12, 56, 20); c.restore(); }, '临崖');
  const horn = atlas.add('horn7', 192, 240, (c, w) => { c.fillStyle = K.white; c.fillRect(0, 0, w, 240); c.fillStyle = K.yellow; c.beginPath(); c.arc(w / 2, 90, 84, 0, 7); c.fill(); c.strokeStyle = K.black; c.lineWidth = 9; c.beginPath(); c.arc(w / 2, 90, 80, 0, 7); c.stroke(); c.fillStyle = K.black; c.beginPath(); c.moveTo(44, 74); c.lineTo(88, 74); c.lineTo(136, 44); c.lineTo(136, 136); c.lineTo(88, 106); c.lineTo(44, 106); c.closePath(); c.fill(); text(c, '鸣号', w / 2, 208, 48, K.black, w); });
  const nopass = atlas.add('nopass7', 192, 240, (c, w) => { c.fillStyle = K.white; c.fillRect(0, 0, w, 240); c.fillStyle = K.red; c.beginPath(); c.arc(w / 2, 90, 84, 0, 7); c.fill(); c.fillStyle = K.white; c.beginPath(); c.arc(w / 2, 90, 62, 0, 7); c.fill(); c.fillStyle = K.black; c.fillRect(98, 76, 40, 28); c.fillStyle = K.red; c.fillRect(50, 76, 40, 28); text(c, '禁止超车', w / 2, 208, 44, K.black, w - 8); });
  for (const [z, c] of [[60, zig], [460, bang], [730, horn], [1230, nopass], [1250 + 10, rockS], [1680, rockS], [1840, horn], [2296, side], [2640, bang], [2900, nopass], [3225, rockS], [3270, horn], [3610, zig], [3830, bang]]) {
    if (inInter(z, 8) || copNear(z, 45, 8)) continue;
    const x = inC(z) ? 9.9 : 11.6; sign(c, x, z, 1.5, 1.88, 2.0, false, 0.16);
  }
  [[330, '山顶', '3.5 公里'], [1120, '山顶', '2.9 公里'], [1745, '岔路口', '300 米'], [2270, '临崖路段', '900 米'], [3205, '山顶', '800 米']].forEach(([z, a, b], i) => {   // 绿底距离牌：左边双柱
    sign(board('dist7' + i, 320, 160, K.white, K.black, [a, b]), -12.2, z, 4.4, 2.2, 3.0, true, 0.1);
  });

  // ---- 6. 左边的电线杆和一根线（三根线在这个画法里会糊成一道黑带） ----
  let prev = null;
  for (let z = 20, i = 0; z < 3900; z += 60, i++) {
    if (inInter(z, 8)) { continue; }
    const x = -16.0, H = 9; pole(x, z, H, i % 6 === 3);
    if (prev !== null) for (const e of [-1.15]) sag([x + e, H - 0.2, wz(prev)], [x + e, H - 0.2, wz(z)], 0.4 + (z - prev) / 160, 5, 0.02);
    prev = z;
  }

  // ---- 7. 路边的草、灌木、阔叶树、枯木、滚下来的石头 ----
  for (let zi = 0, z = -90; z < 4040; z += 4, zi++) for (const s of [-1, 1]) {
    if (inInter(z, 8) || (s > 0 && (inC(z, 4) || inR(z, RAMP, 4)))) continue;
    const u = hs(zi, s + 3, 81), x = 9.6 + hs(zi, s + 3, 82) * 3.4;
    if (u < 0.75 && (zi & 1) === 0) tuft(s * x, 0.16, z + hs(zi, s + 3, 83) * 4, zi);
    if (u > 0.65 && !(s > 0 && M.wallW(z) > 0.4) ) { const X = 15.3 + hs(zi, s + 3, 84) * 5; if (!(s > 0 && copNear(z, 45, 10)) && !(z > 0 && z < 700 && (s > 0 || X < 17))) bush(s * X, ground(s, X, z), z, 0.6 + hs(zi, s + 3, 85) * 0.7, zi); }
    if (u > 0.9 && s < 0) { const X = 17 + hs(zi, s + 3, 86) * 4; broadleaf(s * X, M.hAt(-1, X, z) - 0.1, z, 4.5 + hs(zi, s + 3, 87) * 2.5, zi); }
    if (u < 0.05) { const X = 12.4 + hs(zi, 1, 88) * 0.8, r = 0.35 + hs(zi, 2, 88) * 0.4; if (!(s > 0 && copNear(z, 30, 8))) M.rock(s * X, 0.1, wz(z), r * 1.2, r, r, COL.concrete, Z.concrete, zi + 40, 5); }
  }

  // ---- 8. 山脚：加水站、饭店、修车铺、农家、停着的大车、路灯 ----
  const lampP = (s, z) => { const x = s * (RH + 1.2); box(x, 4, z, 0.18, 8, 0.18, Z.metal, COL.metal); box(x, 0.3, z, 0.42, 0.6, 0.42, Z.concrete, COL.concrete, 'bottom,front'); box(x - s * 1.2, 8, z, 2.4, 0.14, 0.18, Z.metal, COL.metal); box(x - s * 2.2, 7.9, z, 0.9, 0.18, 0.4, Z.signal, COL.lampYelOn); box(x, 6.6, z, 0.9, 0.06, 0.6, Z.glass, COL.glass); };
  for (let z = -40; z < 690; z += 24) if (!inR(z, RAMP, 4)) lampP(Math.round(z / 24) % 2 ? 1 : -1, z);
  for (const z of [2020, 2050, 2086, 2116]) lampP(z === 2050 || z === 2116 ? 1 : -1, z);
  // 铺面：一层平房 + 招牌 + 卷帘门 + 门口的东西
  const shut = atlas.add('shut7', 128, 96, (c, w, h) => { c.fillStyle = K.gray; c.fillRect(0, 0, w, h); c.fillStyle = K.black; for (let y = 4; y < h; y += 10) c.fillRect(0, y, w, 3); });
  const shop = (sd, s, w, name, bg, fg, kind) => {
    const n = -sd, x0 = 17.5, d = 7, H = 3.6, xc = sd * (x0 + d / 2), xf = sd * x0, cell = board('sp7' + name, 384, 96, bg, fg, [name]);
    flat(sd * 8.9, sd * (x0 + d + 1), s - w / 2 - 4, s + w / 2 + 4, 0.19, Z.concrete, COL.curb);
    box(xc, H / 2, s, d, H, w, Z.wall, COL.wall2, 'bottom,front'); box(xc, H + 0.15, s, d + 1.0, 0.3, w + 0.8, Z.concrete, COL.concrete); box(xf + n * 0.8, H - 0.1, s, 1.8, 0.14, w, Z.paint, COL.signBlue);
    for (const e of [-1, 0, 1]) box(xf + n * 1.6, H / 2, s + e * (w / 2 - 0.2), 0.14, H, 0.14, Z.metal, COL.metal);
    signX(cell, xf + n * 0.08, H + 0.95, s, w * 0.9, 1.3, n); box(xf - n * 0.06, H + 0.95, s, 0.2, 1.4, w * 0.92, Z.black, COL.black);
    signZ(cell, xc, H + 0.95, s - w / 2 - 0.05, 5, 1.3); box(xc, H + 0.95, s - w / 2 + 0.1, 5.2, 1.4, 0.2, Z.black, COL.black);
    for (let i = 0; i < 2; i++) signX(shut, xf + n * 0.04, 1.4, s - w / 4 + i * w / 2, w * 0.4, 2.6, n);
    for (const e of [-1, 1]) N.win('z', xc + e * 1.8, 1.8, wz(s - w / 2) + 0.07, 1.1, 1.1, 1, e > 0, s + e);
    if (kind === 'water') { for (let i = 0; i < 3; i++) { sb.cylY(sd * 16.2, 0.1, wz(s - 2 + i * 2), 0.8, 1.9, Z.trim, COL.signBlue, 10); sb.cylY(sd * 16.2, 1.95, wz(s - 2 + i * 2), 0.4, 0.2, Z.black, COL.black, 8); } wire([sd * 15.4, 1.0, wz(s)], [sd * 11, 0.3, wz(s - 4)], 0.06); }
    if (kind === 'fix') for (let i = 0; i < 7; i++) sb.cylY(sd * (15.2 + (i % 3) * 0.8), 0.1 + Math.floor(i / 3) * 0.3, wz(s + w / 2 - 1), 0.42, 0.28, Z.black, COL.tyre, 9);
    if (kind === 'eat') for (let i = 0; i < 2; i++) { const z = s - 2 + i * 3.4, x = sd * 14.8; box(x, 0.75, z, 1.1, 0.08, 1.1, Z.wall, COL.trunk); box(x, 0.4, z, 0.14, 0.7, 0.14, Z.wall, COL.trunk); for (const [a, b] of [[0.9, 0], [-0.9, 0], [0, 0.9], [0, -0.9]]) box(x + a, 0.3, z + b, 0.36, 0.5, 0.36, Z.paint, COL.signRed, 'bottom,front'); sb.cylY(x, 0.8, wz(z), 0.05, 1.9, Z.metal, COL.metal, 5); cone(x, 2.4, wz(z), 1.6, 0.6, Z.paint, i ? COL.signRed : COL.markYellow, 8); }
  };
  shop(1, 90, 12, '加水 淋刹车', K.white, K.black, 'water');
  shop(1, 190, 13, '盘山饭店', K.yellow, K.black, 'eat');
  shop(-1, 250, 11, '补胎  修车', K.yellow, K.black, 'fix');
  shop(1, 400, 11, '山货 核桃', K.white, K.black, 'eat');
  for (const [sd, s, x] of [[-1, 120, 19], [-1, 165, 20], [1, 300, 18], [-1, 420, 19], [1, 480, 18], [-1, 540, 19], [-1, 640, 20]]) { house(sd, x, s, 8, 8, s % 4 ? 1 : 2, 0.35, s, { red: false }); N.yard && flat(sd * 14.5, sd * x, s - 4, s + 4, 0.04, Z.concrete, COL.curb); }
  for (const [x, z, c, b] of [[12.2, 72, 1, 0], [-12.0, 232, 3, 0], [12.2, 214, 2, 1]]) world.parked.push({ x: x / LW + 2, z, y: 0.16, color: c });   // FIX7：铺面水泥地高 0.16
  const ad = (z, s, name, bg, fg, L) => { const cell = board('ad7' + name, 384, 192, bg, fg, L), x = s * 18.5; for (const d of [-2.2, 2.2]) { box(x + d, 3.5, z + 0.2, 0.3, 7, 0.3, Z.metal, COL.metal); wire([x + d, 5.5, wz(z) - 0.3], [x + d, 0.1, wz(z) - 2.6], 0.08); } box(x, 8.8, z + 0.12, 7.4, 3.8, 0.2, Z.black, COL.black); box(x, 6.75, z - 0.3, 7.2, 0.1, 0.8, Z.metal, COL.metal); for (const d of [-2.4, 0, 2.4]) box(x + d, 11.0, z - 0.5, 0.3, 0.14, 0.9, Z.black, COL.black); signZ(cell, x, 8.8, z, 7.2, 3.6); };
  ad(20, -1, 'a', K.yellow, K.black, ['蛙蛙汽修', '零件掉了能配']); ad(350, 1, 'b', K.white, K.black, ['盘山饭店', '前方刚过']); ad(470, -1, 'c', K.yellow, K.black, ['速通驾校', '山路包会']); ad(1715, -1, 'd', K.white, K.black, ['路家村年货', '右转 2 公里']); ad(2190, 1, 'e', K.yellow, K.black, ['加水站', '没有了']);

  // ---- 9. 避险车道（山脚右边）：碎石坡道、红白边墙、轮胎堆、大牌 ----
  {
    const [a, b] = RAMP, H = (z) => 0.2 + 5.5 * Math.pow((z - a) / (b - a), 1.4), X = (z) => 9.2 + (z - a) * 0.1;
    for (let z = a, k = 0; z < b; z += 6, k++) {
      const z2 = z + 6, y = H(z), y2 = H(z2), x = X(z), x2 = X(z2);
      Q([x, y, wz(z)], [x + 6, y, wz(z)], [x2 + 6, y2, wz(z2)], [x2, y2, wz(z2)], Z.concrete, COL.truck1, [0, 1, 0]);
      for (let q = 0; q < 5; q++) { const u = hs(k, q, 95); box(x + 0.6 + u * 5, y + 0.12, z + hs(k, q, 96) * 5, 0.5, 0.22, 0.4, Z.concrete, COL.concrete, 'bottom,front'); }
      for (const e of [0, 6.3]) { const c = k % 2 ? COL.signRed : COL.trim; Q([x + e - 0.15, y + 1.0, wz(z)], [x2 + e - 0.15, y2 + 1.0, wz(z2)], [x2 + e - 0.15, 0, wz(z2)], [x + e - 0.15, 0, wz(z)], Z.paint, c, [-1, 0, 0]); Q([x + e - 0.15, y + 1.0, wz(z)], [x + e + 0.15, y + 1.0, wz(z)], [x2 + e + 0.15, y2 + 1.0, wz(z2)], [x2 + e - 0.15, y2 + 1.0, wz(z2)], Z.paint, c, [0, 1, 0]); if (e === 0) Q([x + 0.15, y + 1.0, wz(z)], [x2 + 0.15, y2 + 1.0, wz(z2)], [x2 + 0.15, y2, wz(z2)], [x + 0.15, y, wz(z)], Z.paint, c, [1, 0, 0]); }
    }
    for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) sb.cylY(X(b) + 0.6 + c, H(b) + r * 0.42, wz(b), 0.48, 0.4, Z.black, r % 2 ? COL.tyre : COL.tunnelWall, 8);
    const cell = board('ramp7', 320, 160, K.yellow, K.black, ['避险车道', '失控车辆专用']);
    sign(cell, 12.0, a - 14, 4.0, 2.0, 2.8, true, 0.16); sign(cell, 12.0, a - 110, 4.0, 2.0, 2.8, true, 0.16);
    flat(xEm + 0.3, RH - 0.3, a - 10, a - 6, yM, Z.mark, COL.markWhite);
  }

  // ---- 10. 岔路口：候车亭、小庙、路名牌、转角花坛、等着拐的岔路 ----
  {
    const z = 2094, x = 12.4;   // 候车亭
    flat(9.0, 14.4, z - 5, z + 5, 0.19, Z.concrete, COL.curb);
    for (const e of [-3, 3]) box(x + 1.2, 1.5, z + e, 0.16, 3, 0.16, Z.metal, COL.metal);
    box(x, 3.05, z, 3.2, 0.2, 7.2, Z.paint, COL.signBlue); box(x + 1.3, 1.5, z, 0.08, 1.8, 5.6, Z.glass, COL.terminalGlass); box(x + 0.8, 0.6, z, 0.5, 0.12, 4.6, Z.wall, COL.trunk); for (const e of [-2, 2]) box(x + 0.8, 0.35, z + e, 0.4, 0.4, 0.12, Z.metal, COL.metal);
    sign(board('bus7', 160, 160, K.yellow, K.black, ['岔路口', '站']), 9.8, z - 4, 1.2, 1.2, 2.2, false, 0.16); signZ(board('busn7', 320, 64, K.white, K.black, ['乡村公交 一天两班'], 320, 64), x, 3.5, z - 3.6, 3.0, 0.6);
    const tz = 2106, tx = -18.2;   // 小庙：台基、墙、坡顶、门洞、香炉、红布
    box(tx, 0.3, tz, 4.4, 0.6, 4.4, Z.concrete, COL.curb, 'bottom,front'); box(tx, 1.5, tz, 3.0, 2.0, 3.0, Z.wall, COL.car3, 'bottom,front'); N.roof(tx - 1.5, tx + 1.5, wz(tz) - 1.5, wz(tz) + 1.5, 2.5, 1.3, COL.tunnelWall, true, 0.6);
    Q([tx + 1.52, 0.6, wz(tz) - 0.5], [tx + 1.52, 0.6, wz(tz) + 0.5], [tx + 1.52, 2.0, wz(tz) + 0.5], [tx + 1.52, 2.0, wz(tz) - 0.5], Z.black, COL.black, [1, 0, 0]); sb.cylY(tx + 3.0, 0, wz(tz), 0.35, 0.8, Z.black, COL.black, 8);
    sb.quad([tx - 0.5, 0.6, wz(tz) + 1.52], [tx + 0.5, 0.6, wz(tz) + 1.52], [tx + 0.5, 2.0, wz(tz) + 1.52], [tx - 0.5, 2.0, wz(tz) + 1.52], Z.black, COL.black); for (const e of [-0.8, 0.8]) sb.quad([tx + e - 0.16, 0.8, wz(tz) + 1.53], [tx + e + 0.16, 0.8, wz(tz) + 1.53], [tx + e + 0.16, 2.2, wz(tz) + 1.53], [tx + e - 0.16, 2.2, wz(tz) + 1.53], Z.paint, COL.signRed);
    for (const sd of [-1, 1]) for (const zz of [gz - 10, gz + 26]) {   // 转角：路名牌、花坛、警示桩
      box(sd * 12.2, 0.3, zz, 3.4, 0.4, 3.0, Z.concrete, COL.curb, 'bottom,front'); for (let i = 0; i < 3; i++) bush(sd * (11.4 + i * 0.8), 0.5, zz, 0.5, zz + i);
      for (let i = 0; i < 3; i++) { const q = zz + (zz < gz ? 3 + i * 1.8 : -3 - i * 1.8); box(sd * 9.6, 0.6, q, 0.16, 0.9, 0.16, Z.paint, COL.signRed, 'bottom,front'); box(sd * 9.6, 0.75, q, 0.18, 0.14, 0.18, Z.trim, COL.trim, 'top,bottom,front'); }
    }
    const nm = board('road7', 256, 80, K.white, K.black, ['村 → 2 公里']); sign(nm, 10.0, gz + 20, 2.2, 0.7, 2.2, true, 0.16);
    for (const sd of [-1, 1]) for (let x2 = 22; x2 < 110; x2 += 14) for (const e of [-2.5, 18.5]) { box(sd * x2, 0.5, gz + e, 0.2, 1.0, 0.2, Z.concrete, COL.trim, 'bottom,front'); box(sd * x2, 0.75, gz + e, 0.22, 0.2, 0.22, Z.paint, COL.signRed, 'top,bottom,front'); }
  }

  // ---- 11. 崖边：观景台、对岸的梯田和村子、河上的桥、高压铁塔 ----
  {
    const [a, b] = LOOK, m = (a + b) / 2, F = -46;
    box(15.5, -0.6, m, 13.4, 1.6, b - a, Z.concrete, COL.concrete); flat(8.9, 22.2, a, b, 0.22, Z.concrete, COL.curb);
    for (const z of [a + 6, b - 6]) box(16, -8, z, 1.6, 14, 1.6, Z.concrete, COL.tunnelWall);
    const post = (x, z) => { box(x, 0.8, z, 0.3, 1.2, 0.3, Z.concrete, COL.curb, 'bottom,front'); box(x, 1.46, z, 0.4, 0.14, 0.4, Z.concrete, COL.concrete); };
    for (let z = a; z <= b; z += 3) post(22, z); for (const z of [a, b]) for (let x = 11; x < 22; x += 2.75) post(x, z);
    for (const y of [0.75, 1.25]) { box(22, y, m, 0.14, 0.14, b - a, Z.concrete, COL.curb); for (const z of [a, b]) box(16.5, y, z, 11, 0.14, 0.14, Z.concrete, COL.curb); }
    for (const z of [a + 8, b - 8]) { sb.cylY(20.6, 0.2, wz(z), 0.16, 1.2, Z.metal, COL.metal, 6); box(20.7, 1.6, z, 0.9, 0.36, 0.36, Z.paint, COL.signBlue); box(20.3, 1.6, z, 0.2, 0.28, 0.28, Z.black, COL.black); }   // 望远镜
    for (const z of [m - 4, m + 4]) { box(14.5, 0.65, z, 0.6, 0.12, 2.4, Z.wall, COL.trunk); for (const e of [-0.9, 0.9]) box(14.5, 0.4, z + e, 0.5, 0.4, 0.14, Z.concrete, COL.concrete); box(14.8, 1.0, z, 0.1, 0.4, 2.4, Z.wall, COL.trunk); }
    sb.cylY(12.4, 0.2, wz(b - 5), 0.35, 0.9, Z.metal, COL.signGreen, 8);
    sign(board('look7', 256, 128, K.yellow, K.black, ['观景台', 'P']), 12.5, a + 1.5, 2.4, 1.2, 2.2, true, 0.2);
    for (let z = a + 4; z < b - 3; z += 4) flat(9.2, 13.4, z, z + 0.14, 0.235, Z.mark, COL.markWhite);
    for (let z = CLIFF[0] + 4, k = 0; z < CLIFF[1]; z += 8, k++) {   // 梯田：对岸坡脚一级一级
      if (hs(Math.floor(z / 90), 3, 97) < 0.75) for (let r = 0; r < 4; r++) { const x = 112 + r * 4.4, y = M.vy(x + 3.4, z) + 0.05; flat(x, x + 3.4, z - 4, z + 4, y, Z.ground, (r + Math.floor(k / 3)) % 2 ? COL.tree1 : COL.truck1); Q([x, y, wz(z - 4)], [x, y, wz(z + 4)], [x, y - 3.4, wz(z + 4)], [x, y - 3.4, wz(z - 4)], Z.concrete, COL.trunk, [-1, 0, 0]); }
    }
    for (let i = 0; i < 26; i++) {   // 谷里的小村
      const z = 2420 + (i % 13) * 9 + hs(i, 1, 98) * 5 + (i > 12 ? 420 : 0), x = 92 + hs(i, 2, 98) * 14, w = 3.5 + hs(i, 3, 98) * 2, y0 = M.vy(x, z) - F;
      box(x, F + y0 + 1.5, z, w, 3, w, Z.wall, COL.wall0, 'bottom,front'); N.roof(x - w / 2, x + w / 2, wz(z) - w / 2, wz(z) + w / 2, F + y0 + 3, 1.6, COL.car3, true, 0.3);
      if (i % 3 === 0) sb.box(x - w / 2 - 0.05, F + y0 + 1.6, wz(z), 0.06, 0.8, 0.9, Z.signal, COL.lampYelOn);
    }
    for (const z of [2560, 2980]) { box(78, F + 4, z, 26, 0.8, 4, Z.concrete, COL.curb); for (const x of [70, 78, 86]) box(x, F + 2, z, 1.4, 4, 3, Z.concrete, COL.concrete); for (const e of [-1.8, 1.8]) box(78, F + 4.9, z + e, 26, 0.16, 0.12, Z.metal, COL.metal); }
    const tower = (x, y, z, H) => { for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) wire([x + dx * H * 0.11, y, wz(z) + dz * H * 0.11], [x + dx * 0.4, y + H, wz(z) + dz * 0.4], 0.16); for (let r = 1; r < 5; r++) { const w = H * 0.11 * (1 - r / 5) + 0.4; for (const e of [-1, 1]) { wire([x - w, y + H * r / 5, wz(z) + e * w], [x + w, y + H * (r - 0.6) / 5, wz(z) + e * w], 0.1); wire([x + w, y + H * r / 5, wz(z) + e * w], [x - w, y + H * (r - 0.6) / 5, wz(z) + e * w], 0.1); } } for (const q of [0.78, 0.92]) box(x, y + H * q, z, H * 0.34, 0.3, 0.3, Z.metal, COL.metal); };
    let pt = null; for (const z of [2360, 2520, 2680, 2840, 3000, 3160]) { const y0 = M.vy(140, z), H = 26 + (-14 - y0); tower(140, y0, z, H); const wy = y0 + H * 0.78; if (pt) for (const e of [-4, 4]) sag([140 + e, pt.wy, wz(pt.z)], [140 + e, wy, wz(z)], 6, 10, 0.08); pt = { z, wy }; }
  }

  // ---- 12. 山顶：亭子、海拔碑、停车位、旗杆、护栏、垃圾桶、石灯、停着的车 ----
  {
    const zf = TL, hex = (x, z, r, y, H) => {
      for (let i = 0; i < 6; i++) { const a = i / 6 * 6.2832, px = x + Math.cos(a) * r, pz = wz(z) + Math.sin(a) * r, a2 = (i + 1) / 6 * 6.2832, qx = x + Math.cos(a2) * r, qz = wz(z) + Math.sin(a2) * r; sb.cylY(px, y, pz, 0.16, H, Z.paint, COL.car3, 6); wire([px, y + 0.6, pz], [qx, y + 0.6, qz], 0.09, COL.trunk, Z.wall); wire([px, y + H - 0.2, pz], [qx, y + H - 0.2, qz], 0.16, COL.signBlue, Z.paint); }
      cone(x, y + H, wz(z), r * 1.45, 1.3, Z.concrete, COL.tunnelWall, 6); cone(x, y + H + 0.9, wz(z), r * 0.75, 1.3, Z.concrete, COL.trunk, 6); sb.cylY(x, y + H + 2.0, wz(z), 0.2, 0.7, Z.trim, COL.markYellow, 6);
    };
    for (const [s, z] of [[1, zf + 22], [-1, zf - 34]]) { box(s * 22, 0.2, z, 9, 0.4, 9, Z.concrete, COL.curb, 'bottom,front'); hex(s * 22, z, 3.2, 0.4, 3.4); sb.cylY(s * 22, 0.4, wz(z), 0.6, 0.8, Z.concrete, COL.concrete, 8); }
    for (const s of [-1, 1]) {
      flat(s * 8.9, s * 15.5, zf - 60, zf + 66, 0.19, Z.concrete, COL.curb);
      for (let z = zf - 56; z < zf + 60; z += 5) { if (Math.abs(z - zf) < 6) continue; flat(s * 9.3, s * 14.2, z, z + 0.14, 0.205, Z.mark, COL.markWhite); }
      for (let z = zf - 58; z < zf + 66; z += 4) { box(s * 15.6, 0.7, z, 0.24, 1.2, 0.24, Z.concrete, COL.curb, 'bottom,front'); box(s * 15.6, 1.1, z + 2, 0.12, 0.12, 4, Z.metal, COL.metal); box(s * 15.6, 0.7, z + 2, 0.1, 0.1, 4, Z.metal, COL.metal); }
      for (const z of [zf - 46, zf - 18, zf + 12]) { box(s * 14.9, 1.0, z, 0.5, 1.7, 0.5, Z.concrete, COL.concrete, 'bottom,front'); box(s * 14.9, 2.05, z, 0.7, 0.4, 0.7, Z.signal, COL.lampYelOn); box(s * 14.9, 2.4, z, 1.0, 0.2, 1.0, Z.concrete, COL.tunnelWall); }
      for (let i = 0; i < 3; i++) { const z = zf + 30 + i * 4; sb.cylY(s * 17.5, 0, wz(z), 0.08, 8, Z.metal, COL.metal, 6); sb.quad([s * 17.5 + 0.1, 6.2, wz(z)], [s * 17.5 + 2.0, 6.2, wz(z)], [s * 17.5 + 2.0, 7.6, wz(z)], [s * 17.5 + 0.1, 7.6, wz(z)], Z.paint, [COL.signRed, COL.markYellow, COL.signBlue][i]); }
      sb.cylY(s * 14.8, 0.2, wz(zf - 30), 0.32, 0.9, Z.metal, COL.signGreen, 8);
      for (const [z, c] of [[zf - 53, 1], [zf - 38, 4], [zf + 24, 0]]) world.parked.push({ x: s * 11.8 / LW + 2, z: z + (s > 0 ? 0 : 5), y: 0.19, color: (c + (s > 0 ? 0 : 2)) % 6 });   // FIX7：停车场水泥地高 0.19
    }
    sign(board('alt7', 320, 192, K.white, K.black, ['海拔 1860 米', '请挂低挡下坡']), 12.4, zf - 8, 3.6, 2.1, 2.2, true, 0.2);
    sign(board('p7', 128, 128, K.yellow, K.black, ['P']), 10.2, zf - 62, 1.3, 1.3, 2.2, false, 0.2);
    sign(board('top7a', 384, 160, K.white, K.black, ['山顶停车场', '前方 100 米']), -12.2, zf - 130, 4.6, 1.9, 3.0, true, 0.1);
  }

  // ---- 14. 山坡的起伏和路外中景：田埂、土棱、条块地、灌丛带、草丛、碎石、崖石、冲沟；右边没有挡墙的地方 20 米以外补电线杆、果树、小屋、散石 ----
  {
    const SPOT = [[1, 90, 17], [1, 190, 18], [-1, 250, 16], [1, 400, 16], [-1, 120, 11], [-1, 165, 11], [1, 300, 11], [-1, 420, 11], [1, 480, 11], [-1, 540, 11], [-1, 640, 11], [-1, 20, 12], [1, 350, 12], [-1, 470, 12], [-1, 1715, 12], [1, 2190, 12]];   // 铺面、农家、广告牌脚下
    const spot = (sd, z, m = 0) => SPOT.some(([s, c, h]) => s === sd && Math.abs(z - c) < h + m) || (sd > 0 && inR(z, RAMP, 10));
    const hy = (sd, x, z) => M.hAt(sd, x, z);
    const P = (sd, x, z, up = 0) => [sd * x, hy(sd, x, z) + up, wz(z)];
    const ridge = (sd, x, z0, z1, w, hh, col) => {   // 田埂：沿等高线的一道矮土棱，每 6 米一段贴着坡面
      for (let a = z0; a < z1 - 0.01; a += 12) {
        const b = Math.min(z1, a + 12), l0 = P(sd, x - w, a), l1 = P(sd, x - w, b), m0 = P(sd, x, a, hh), m1 = P(sd, x, b, hh), r0 = P(sd, x + w, a), r1 = P(sd, x + w, b);
        Q(l0, l1, m1, m0, Z.ground, col, [-sd, 1, 0]); Q(m0, m1, r1, r0, Z.ground, col, [sd, 1, 0]);
        if (a === z0) T(l0, m0, r0, Z.ground, col, [0, 0, 1]);
        if (b >= z1 - 0.01) T(l1, m1, r1, Z.ground, col, [0, 0, -1]);
      }
    };
    const pebble = (x, y, zw, rx, rz, h, col, k) => {   // 小石堆：五面，从远处看就是一块带棱的大面
      const n = 5, ring = [], ap = [x + rx * 0.2 * (hs(k, 9, 141) - 0.5), y + h, zw];
      for (let i = 0; i < n; i++) { const a = i / n * 6.2832 + 0.4, j = 0.75 + 0.5 * hs(k, i, 140); ring.push([x + Math.cos(a) * rx * j, y, zw + Math.sin(a) * rz * j]); }
      for (let i = 0; i < n; i++) { const am = (i + 0.5) / n * 6.2832 + 0.4; T(ring[i], ring[(i + 1) % n], ap, Z.concrete, col, [Math.cos(am), 0.5, Math.sin(am)]); }
    };
    const field = (sd, x0, x1, z0, z1, col) => { for (let a = z0; a < z1 - 0.01; a += 12) { const b = Math.min(z1, a + 12); Q(P(sd, x0, a, 0.1), P(sd, x1, a, 0.1), P(sd, x1, b, 0.1), P(sd, x0, b, 0.1), Z.ground, col, [0, 1, 0]); } };
    const streak = (sd, x0, z, len, k) => {   // 雨水冲出来的深色沟，从坡脚往上变细
      let p = P(sd, x0, z, 0.12);
      for (let i = 1; i <= 3; i++) {
        const x = x0 + len * i / 3, zz = z + (hs(k, i, 130) - 0.5) * 3, n = P(sd, x, zz, 0.12), w0 = 0.5 * (1 - (i - 1) / 4), w1 = 0.5 * (1 - i / 4);
        Q([p[0], p[1], p[2] - w0], [p[0], p[1], p[2] + w0], [n[0], n[1], n[2] + w1], [n[0], n[1], n[2] - w1], Z.ground, COL.trunk, [0, 1, 0]); p = n;
      }
    };
    for (let zi = 0, z = -84; z < 4060; z += 12, zi++) for (const sd of [-1, 1]) {
      const zm = z + 6;
      if (inInter(zm, 26) || spot(sd, zm, 6) || zm > 3925) continue;
      if (sd > 0 && (inC(zm, 6) || (zm > 2095 && zm < 2315))) continue;
      const { xin, wd, h } = M.param(sd, zm);
      if (h < 3) continue;
      const k = (n) => hs(zi, sd + 3, 120 + n), wall = sd > 0 && M.wallW(zm) > 0.5, cop = sd > 0 && copNear(zm, 85, 14);
      if (hs(Math.floor(zm / 96), sd + 3, 119) < (sd > 0 && !wall ? 0.7 : 0.55)) {   // 梯田一样的条块：土棱 + 两种颜色的地
        for (let j = 0; j < (sd > 0 && !wall ? 4 : 3); j++) {
          const x = xin + 3 + j * (wall ? 4.4 : 6.4) + k(j) * 1.2;
          if (x > xin + wd * 1.3) break;
          ridge(sd, x, z + 0.5, z + 11.5, 0.45, 0.32 + 0.2 * k(10 + j), j % 2 ? COL.curb : COL.concrete);
          field(sd, x + 0.5, x + (wall ? 3.9 : 5.7), z + 0.5, z + 11.5, [COL.tree1, COL.truck1, COL.grass, COL.grass][(zi + j) & 3]);
        }
      }
      if (k(90) < 0.4) {   // 山脊：顺着坡往上长的一道石脊，中间鼓起来，让大坡面有明暗
        const x0 = xin + 1, x1 = xin + wd * (0.6 + 0.5 * k(91)), zc = z + 3 + 6 * k(92), w = 1.6 + 1.4 * k(93), hh = 0.8 + 1.2 * k(94), n = 3, cl = k(95) < 0.5 ? COL.tree1 : COL.grass;
        const S = (u, o, up) => { const x = x0 + (x1 - x0) * u; return P(sd, x, zc + o, up); };
        for (let q = 0; q < n; q++) {
          const u0 = q / n, u1 = (q + 1) / n, y0 = Math.sin(Math.PI * Math.max(0.15, u0)) * hh, y1 = Math.sin(Math.PI * Math.min(0.85, u1)) * hh;
          Q(S(u0, -w, 0), S(u1, -w, 0), S(u1, 0, y1), S(u0, 0, y0), Z.ground, cl, [0, 1, 0.6]); Q(S(u0, 0, y0), S(u1, 0, y1), S(u1, w, 0), S(u0, w, 0), Z.ground, cl, [0, 1, -0.6]);
        }
        T(S(1, -w, 0), S(1, 0, 0.3), S(1, w, 0), Z.ground, cl, [sd, 0.3, 0]);
      }
      for (let i = 0; i < 2; i++) { const x = xin + 1.5 + k(100 + i) * wd * 0.9, zz = z + k(110 + i) * 12; tuft(sd * x, hy(sd, x, zz), zz, zi * 8 + i); }   // 草丛
      if (!cop) {
        if (k(30) < 0.26) { const x0 = xin + 5 + k(31) * 12; for (let i = 0; i < 2; i++) { const x = x0 + i * 2.2, zz = z + 3 + i * 4.6 + k(32 + i) * 1.5; bush(sd * x, hy(sd, x, zz) - 0.1, zz, 0.85 + 0.55 * k(36 + i), zi * 3 + i); } }   // 灌丛带
        for (let i = 0; i < 2; i++) if (k(40 + i) < 0.42) { const x = xin + 1 + k(42 + i) * wd * 0.9, zz = z + 12 * k(44 + i), r = 0.25 + 0.55 * k(46 + i); pebble(sd * x, hy(sd, x, zz) - 0.05, wz(zz), r * 1.4, r, r * 1.1, k(48 + i) < 0.6 ? COL.concrete : COL.tunnelWall, zi * 7 + i + 200); }   // 碎石
        if (k(50) < 0.12) { const x = xin + 3 + k(51) * wd * 0.5, zz = z + 2 + 8 * k(52), r = 1.1 + 0.8 * k(53), y = hy(sd, x, zz) - 0.2; M.rock(sd * x, y, wz(zz), r * 1.3, r, r * 1.1, COL.tunnelWall, Z.concrete, zi + 300, 6); pebble(sd * (x + r * 1.2), y, wz(zz + r), r * 0.8, r * 0.7, r * 0.6, COL.concrete, zi + 310); }   // 崖石：一大两小
      }
      if ((sd < 0 || wall) && k(55) < 0.14) streak(sd, xin + 2 + 5 * k(56), z + 3 + 6 * k(57), 7 + 8 * k(58), zi);
      if (sd > 0 && !wall && !cop) {   // 右边没有挡墙的地方，20 米以外：果树、灌丛带、小屋
        if (k(60) < 0.14) for (let r = 0; r < 2; r++) for (let i = 0; i < 2; i++) { const x = 24 + r * 4.4 + k(61) * 3, zz = z + 2 + i * 5.2, y = hy(1, x, zz); broadleaf(x, y - 0.1, zz, 2.8 + 0.8 * k(62 + r * 3 + i), zi * 9 + r * 3 + i); }
        if (k(70) < 0.24) { const x0 = 21 + k(71) * 14; for (let i = 0; i < 3; i++) { const x = x0 + (i % 2) * 1.4, zz = z + 1.5 + i * 3.6; bush(x, hy(1, x, zz) - 0.1, zz, 0.7 + 0.4 * k(72 + i), zi * 11 + i); } }
        if (k(80) < 0.06) {   // 小屋：垫一块台子，再放一栋小农家
          const xn = xin + 12 + k(81) * 10, zz = z + 6, y = hy(1, xn + 2.6, zz) + 0.05;
          box(xn + 2.6, y - 0.65, zz, 6.4, 1.3, 6.4, Z.concrete, COL.curb, 'bottom,front');
          sb.setMatrix(new THREE.Matrix4().makeTranslation(0, y, 0)); N.house(1, xn, zz, 5.2, 5.2, 1, 0.3, zi + 400, { red: false }); sb.setMatrix(null);
        }
      }
    }
    // 右边的电线杆：80 米一根，不拉线（远处的线会糊成黑带）；警车前面不放
    let prev = null;
    for (let z = 0, i = 0; z < 4000; z += 96, i++) {
      const ok = !(inInter(z, 26) || inC(z, 6) || M.wallW(z) > 0.3 || (z > 2095 && z < 2315) || z > 3925 || spot(1, z, 8) || copNear(z, 85, 14));
      if (!ok) { prev = null; continue; }
      const x = 23, y = hy(1, x, z), H = 8;
      pole(x, z, H, i % 7 === 4, y);
      prev = { z, y };
    }
  }

  // ---- 13. 远山：三层剪影 + 几道云，跟着镜头走（不弯、不参与碰撞），永远在最远处 ----
  if (world.far7) { world.scene.remove(world.far7); world.far7.geometry.dispose(); }
  const b = new Builder(), layer = (z, lo, hi, zn, col, k) => {
    const n = 34, y = (i) => lo + (hi - lo) * (0.3 + 0.7 * hs(i, k, 99)) * (0.6 + 0.4 * Math.sin(i * 0.7 + k));
    for (let i = 0; i < n; i++) { const x0 = -340 + i * 20, x1 = x0 + 20; b.quad([x0, -60, z], [x1, -60, z], [x1, y(i + 1), z], [x0, y(i), z], zn, col); if (i % 2) b.tri([x0, y(i), z + 0.5], [x0 + 5, y(i) - 14, z + 0.5], [x0 + 9, y(i) * 0.6, z + 0.5], Z.concrete, col); }
  };
  layer(-352, 30, 74, Z.ground, COL.car5, 1); layer(-346, 18, 50, Z.ground, COL.tunnelWall, 2); layer(-340, 8, 30, Z.ground, COL.trunk, 3);
  for (let i = 0; i < 7; i++) { const x = -300 + i * 95 + hs(i, 1, 100) * 40, y = 82 + hs(i, 2, 100) * 46, w = 26 + hs(i, 3, 100) * 30; b.quad([x, y, -356], [x + w, y, -356], [x + w * 0.8, y + 3, -356], [x + w * 0.15, y + 3.4, -356], Z.trim, COL.wall2); b.quad([x + w * 0.25, y + 3, -356], [x + w * 0.7, y + 3, -356], [x + w * 0.6, y + 5.6, -356], [x + w * 0.34, y + 5.6, -356], Z.trim, COL.wall2); }
  const far = new THREE.Mesh(b.build(), world.ink.material({ obj: 1, noBend: true })); far.frustumCulled = false;
  far.onBeforeRender = (rd, sc, cam) => { far.position.set(cam.position.x * 0.9, 0, cam.position.z); far.updateMatrixWorld(); };
  world.far7 = far; world.scene.add(far);
}
