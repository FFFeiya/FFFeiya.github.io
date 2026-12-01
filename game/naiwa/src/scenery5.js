// 第 5 段「开道」的静态景物：服务区、高速（大牌、跨线桥、紧急停车带）、进城的底商、老城、儿童医院。world5.js 在 build() 里调。
// 横向路口两边的锥桶表示警察把横向的车拦住了（规则里开道以后路口没有横向车）。
import { Builder } from './geom.js';
import { Z, COL } from './viewconfig.js';
import { K, text } from './textures.js';
import { Props, hsh } from './props45.js';

const SVC = [-60, 200];   // 右边护栏开口：服务区（出口匝道在 100~200 米）
export function rail5() {
  return (s, a, b) => {
    if (s < 0) return [[a, b]];
    let out = [[a, b]];
    for (const [ca, cb] of [SVC]) out = out.flatMap(([p, q]) => [[p, Math.min(q, ca)], [Math.max(p, cb), q]].filter(([u, v]) => v - u > 0.5));
    return out;
  };
}

// 老费的警车上多出来的部件（警灯、车身、腰线是 vehicles.js 的）：车顶黄标、天线、后视镜、前杠、后杠、车门线、警徽、后排灯条、轮毂。y 以 2.05 为 0（贴在标记那个网格上）
export function feiCarGeom(L, W) {
  const b = new Builder(), y = (v) => v - 2.05;
  b.box(0, 0, 0.9, 1.1, 0.3, 0.8, Z.signal, COL.markYellow);
  b.box(0.45, y(1.86), 1.55, 0.04, 0.75, 0.04, Z.black, COL.black);
  for (const s of [-1, 1]) {
    b.box(s * (W / 2 + 0.06), y(1.06), -0.62, 0.2, 0.16, 0.12, Z.paint, COL.police);
    b.box(s * 0.5, y(0.55), -L / 2 - 0.14, 0.1, 0.5, 0.1, Z.black, COL.black);
    b.box(s * (W / 2 + 0.02), y(0.62), 0.15, 0.02, 0.5, 0.03, Z.black, COL.black); b.box(s * (W / 2 + 0.02), y(0.86), 0.4, 0.03, 0.05, 0.2, Z.black, COL.black);
    b.box(s * (W / 2 + 0.02), y(0.66), -0.55, 0.02, 0.3, 0.3, Z.trim, COL.markYellow);
    for (const z of [-1, 1]) b.wheel(s * (W / 2 - 0.12), y(0.33), z * (L / 2 - 0.85), 0.16, 0.26, Z.trim, COL.trim, 8);
    b.box(s * 0.42, y(1.5), L / 2 - 1.0, 0.36, 0.08, 0.06, Z.signal, s < 0 ? COL.barRed : COL.barBlue);
    b.box(s * (W / 2 - 0.2), y(0.5), L / 2 + 0.08, 0.2, 0.08, 0.04, Z.trim, COL.signRed);
  }
  for (const v of [0.45, 0.7]) b.box(0, y(v), -L / 2 - 0.2, 1.3, 0.08, 0.08, Z.black, COL.black);
  b.quad([-0.75, y(0.71), L / 2 + 0.012], [0.75, y(0.71), L / 2 + 0.012], [0.75, y(0.76), L / 2 + 0.012], [-0.75, y(0.76), L / 2 + 0.012], Z.glass, COL.policeStripe);
  return b.build();
}

export function buildEscort(world, level, G, kit, deco) {
  const { sb, bb, RH, inInter, yM, LW } = kit, P = new Props(world, kit), { tb } = P, wz = (z) => -z;
  const C = CONFIG, end = C.trackLen, CITY = 2400, OLD = 3200, HOS = 4000, EZ = level.escortZ;
  const atCop = (z, s) => s > 0 && G.cops.some((u) => z > u.homeZ - 45 && z < u.homeZ + 10);
  const tc = (k, s) => (hsh(k, s + 4, 34) < 0.5 ? COL.tree0 : COL.tree1);
  const WALLS = [COL.wall0, COL.wall1, COL.wall2, COL.wall3, COL.wall4];

  // 停车位线：0.12 米宽的线贴着地看只剩描边、糊成黑线：画宽到 0.3 米，用和水泥地同一个分区（不描边）
  const parkLines = (x0, x1, z0, z1, step, y = 0.2) => { for (let z = z0; z <= z1; z += step) P.flat(x0, x1, z - 0.15, z + 0.15, y, Z.concrete, COL.markWhite); };
  // ---- 服务区 ----
  sb.flat(RH + 0.3, 62, wz(112), wz(-100), 0.175, Z.concrete, COL.concrete);
  P.Q([RH, 0.178, wz(96)], [RH, 0.178, wz(198)], [12.6, 0.178, wz(150)], [13.4, 0.178, wz(96)], Z.road, COL.roadEmerg, [0, 1, 0]);   // 出口匝道
  P.chevron(RH + 0.5, 12.6, 128, 152, 0.19); for (let z = 100; z < 190; z += 5) sb.flat(RH + 0.12, RH + 0.3, wz(z + 2.5), wz(z), 0.19, Z.mark, COL.markWhite);
  for (const z of [100, 112]) { sb.flat(10.8, 11.0, wz(z + 3), wz(z), 0.19, Z.mark, COL.markWhite); sb.tri([10.4, 0.19, wz(z + 2.8)], [11.4, 0.19, wz(z + 2.8)], [10.9, 0.19, wz(z + 5)], Z.mark, COL.markWhite); }
  sb.box(14.1, 0.28, wz(6), 0.5, 0.24, 150, Z.concrete, COL.curb, 'bottom'); for (let z = -50; z < 84; z += 9) P.bush(14.1, z, 0.7, 0.5, tc(z, 1));
  // 加油棚：顶、灯带、柱、加油岛、加油机（屏幕、油枪、软管）
  sb.box(27, 5.7, wz(50), 22, 0.8, 26, Z.concrete, COL.terminal); sb.box(27, 5.7, wz(36.9), 22.1, 0.5, 0.1, Z.trim, COL.signRed); sb.box(15.95, 5.7, wz(50), 0.1, 0.5, 26.1, Z.trim, COL.signRed);
  for (let z = 41; z < 62; z += 6) for (const x of [21, 27, 33]) sb.box(x, 5.27, wz(z), 2.2, 0.06, 0.8, Z.mark, COL.tunnelLamp);
  for (const x of [20, 34]) for (const z of [42, 58]) {
    sb.box(x, 2.7, wz(z), 0.6, 5.2, 0.6, Z.metal, COL.metal); sb.box(x, 0.3, wz(z + 1), 1.6, 0.24, 6.5, Z.concrete, COL.curb, 'bottom');
    for (const d of [-1.6, 2.6]) { sb.box(x, 1.2, wz(z + d), 0.95, 1.7, 0.7, Z.trim, COL.signRed, 'bottom'); sb.box(x, 1.55, wz(z + d) + 0.36, 0.6, 0.4, 0.04, Z.glass, COL.glass); sb.box(x, 1.0, wz(z + d) + 0.36, 0.6, 0.2, 0.04, Z.trim, COL.signWhite); sb.box(x + 0.55, 1.2, wz(z + d), 0.1, 0.6, 0.12, Z.black, COL.black); sb.box(x, 2.2, wz(z + d), 1.0, 0.3, 0.75, Z.trim, COL.signWhite); }
  }
  // 便利店：两面有窗、门、门头、雨棚；门口的冰柜、垃圾桶
  const sx = 42, sz = 92;
  sb.box(sx, 2.6, wz(sz), 24, 5.2, 12, Z.wall, COL.wall0, 'bottom'); sb.box(sx, 5.4, wz(sz), 24.6, 0.5, 12.6, Z.concrete, COL.concrete, 'bottom');
  for (let x = 31; x < 52; x += 3.4) P.backQuad(sz - 6.04, x, x + 2.8, 0.7, 2.8, Z.glass, x > 40 && x < 44 ? COL.terminalGlass : COL.glass);
  for (let z = 87; z < 97; z += 3) P.faceQuad(1, 29.96, 0.9, 2.8, z, z + 2.3, Z.glass, COL.glass);
  sb.box(sx, 3.2, wz(sz - 6.7), 24, 0.16, 1.6, Z.trim, COL.signRed); { const c = P.cell('svcshop', 320, 60, K.red, ['便利店  快餐  开水']); world._sign(tb, c, sx, 4.2, wz(sz - 6.05), 12, 2.0); }
  for (const x of [32, 34]) { sb.box(x, 1.0, wz(sz - 7), 1.2, 1.7, 0.8, Z.trim, COL.signBlue, 'bottom'); sb.box(x, 1.2, wz(sz - 7) + 0.42, 0.9, 1.0, 0.04, Z.glass, COL.glass); } P.bin(37, sz - 7); P.bin(48, sz - 7);
  // 厕所、停着的车、停车位、树
  sb.box(28, 1.8, wz(8), 8, 3.6, 8, Z.wall, COL.wall1, 'bottom'); sb.box(28, 3.7, wz(8), 8.6, 0.3, 8.6, Z.concrete, COL.concrete, 'bottom'); { const c = P.cell('wc', 128, 64, K.blue, ['洗手间']); P.faceSign(c, 1, 23.97, 2.9, 8, 3.4, 1.0); P.faceQuad(1, 23.98, 0.2, 2.2, 5.4, 6.4, Z.glass, COL.glass); P.faceQuad(1, 23.98, 0.2, 2.2, 9.6, 10.6, Z.glass, COL.glass); P.faceQuad(1, 23.98, 1.4, 2.2, 6.9, 9.1, Z.window, COL.windowC); }
  parkLines(17, 22, 68, 92, 3.2); for (const [x, z, c] of [[19.5, 72, 3], [19.5, 85, 1]]) world.parked.push({ x: 2 + x / LW, z, color: c, y: 0.17 });
  P.lorry(19.2, 24, COL.truck1); P.lorry(19.2, 8, COL.truck2); parkLines(17.4, 21, 2, 30, 14);
  for (let z = -40; z < 112; z += 13) P.tree(56 + hsh(z, 3, 1) * 8, z, 4 + hsh(z, 3, 2) * 2, 2.6, tc(z, 2));
  // 油价立牌、高杆牌
  { const c = P.cell('price', 128, 224, K.blue, [], (g, w, h) => { text(g, '加油', w / 2, 36, 44, K.white, w); g.fillStyle = K.black; g.fillRect(10, 68, w - 20, 146); ['92  7.8', '95  8.3', '0   7.5'].forEach((s, i) => text(g, s, w / 2, 96 + i * 46, 34, K.yellow, w - 24)); }); sb.box(15.6, 3.0, wz(26) - 0.14, 2.2, 5.6, 0.24, Z.metal, COL.metal, 'bottom'); world._sign(tb, c, 15.6, 3.5, wz(26), 2.0, 3.5); }
  P.sign('svc', 106, RH + 4.6, 4.6, 4.2, 2.2, K.green, ['服务区', '出口']); P.sign('svcslow', 118, RH + 3.4, 2.6, 2.2, 1.6, K.yellow, ['慢行', '礼让']);
  for (let k = 0; k < 4; k++) P.cone(12.4 - k * 0.3, 154 + k * 2);

  // ---- 高速：大牌、跨线桥、护栏立柱、公里牌、求助电话、路面箭头、减速标线 ----
  const blk = (z) => inInter(z, 25);
  for (const [k, z, l] of [['a', 300, ['市区 2.1 公里', '儿童医院 直行']], ['b', 640, ['G31 高速', '保持车距']], ['c', 1010, ['市区 1.4 公里', '直行']], ['d', 1420, ['服务区 已过', '市区 1 公里']], ['e', 1760, ['前方', '紧急停车带']], ['f', 2160, ['市区 入口', '儿童医院 2.4 公里']], ['g', 2440, ['儿童医院', '2.2 公里  直行']], ['h', 2800, ['老城', '儿童医院 直行']], ['i', 3230, ['老城', '限速 50']], ['j', 3800, ['儿童医院', '800 米']], ['k', 4120, ['儿童医院', '480 米  直行']]])
    if (!blk(z)) P.gantry('hg' + k, z, z < 2400 ? K.green : K.blue, l);
  P.railPosts(0, CITY, 20, (z, s) => s > 0 && z > SVC[0] - 1 && z < SVC[1] + 1);
  for (let z = 200; z < CITY; z += 200) if (!atCop(z, 1)) P.kmPost(z, RH + 1.0, 420 + z / 100);
  for (const z of [460, 960, 1460, 1960, 2300]) if (!atCop(z, 1)) P.sos(RH + 1.0, z);
  for (let z = 240; z < CITY; z += 220) P.arrow(z);
  P.rumble(2300, 4); P.roadText('slow', 2370, '慢'); P.roadText('slow', 3180, '慢'); P.roadText('slow', 3985, '慢');
  for (const [z, ch] of [[1330, '慢'], [2330, '灯'], [3170, '人'], [3420, '慢']]) if (!atCop(z, 1) && !inInter(z, 8)) P.warn('w5' + z, z, RH + 1.9, ch);
  const bridge = (z, name) => {   // 跨线桥：桥面、护栏、桥墩、盖梁、桥名
    sb.box(0, 9.2, wz(z), 150, 1.2, 9, Z.concrete, COL.concrete); for (const d of [-4.3, 4.3]) sb.box(0, 10.3, wz(z + d), 150, 1.0, 0.24, Z.concrete, COL.curb); for (const d of [-4.5, 4.5]) sb.box(0, 8.45, wz(z + d * 0.7), 150, 0.3, 0.5, Z.concrete, COL.tunnelWall);
    for (const x of [-15.6, 15.6]) { for (const d of [-2.6, 2.6]) sb.cylY(x, 0, wz(z + d), 0.75, 7.8, Z.concrete, COL.concrete, 10); sb.box(x, 8.1, wz(z), 1.8, 0.7, 8, Z.concrete, COL.concrete); sb.box(x, 0.7, wz(z - 4.2), 1.8, 1.2, 0.3, Z.trim, COL.signWhite); for (const d of [-0.6, 0, 0.6]) sb.box(x + d, 0.7, wz(z - 4.2) + 0.17, 0.3, 1.2, 0.04, Z.trim, COL.signRed); }
    const c = P.cell('br' + name, 320, 48, K.blue, [name + '  限高 5 米']); world._sign(tb, c, 0, 9.2, wz(z - 4.5) + 0.02, 7, 1.05);
    for (let x = -60; x <= 60; x += 30) sb.box(x, 13, wz(z + 4.2), 0.16, 5, 0.16, Z.metal, COL.metal);
    for (const s of [-1, 1]) { P.Q([s * 34, 0, wz(z - 4.5)], [s * 75, 0, wz(z - 4.5)], [s * 75, 8.6, wz(z - 4.5)], [s * 52, 8.6, wz(z - 4.5)], Z.ground, COL.grass, [0, 0, 1]); }
  };
  bridge(820, '青石桥'); bridge(1560, '大坝桥');
  // 紧急停车带：指定拦停的地方。地面、边线、停车线、牌、电话、反光锥
  P.bay(1, EZ - 30, EZ + 160, 13.3, 20, COL.concrete); P.sign('stopbay', EZ - 20, RH + 3.4, 3.4, 2.8, 2.0, K.blue, ['紧急', '停车带']); P.sos(13.0, EZ + 40); parkLines(RH + 0.5, 13.0, EZ + 20, EZ + 125, 15, 0.2); P.bin(12.9, EZ + 60); P.roadText('stop', EZ + 2, 'P', [5]);
  // 山脚：远处的山脊和高压铁塔
  for (let z = 400; z < 2300; z += 180) P.pylon((z / 180) % 2 < 1 ? 62 : -62, z, 24);
  for (let z = 330, k = 0; z < 2300; z += 210, k++) { const s = k % 2 ? 1 : -1, x = s * (40 + hsh(k, 4, 9) * 18), w = 9; sb.box(x, 2, wz(z), w, 4, 8, Z.wall, WALLS[k % 5], 'bottom'); P.Q([x - w / 2 - 0.4, 4, wz(z - 4.4)], [x + w / 2 + 0.4, 4, wz(z - 4.4)], [x + w / 2 + 0.4, 5.8, wz(z)], [x - w / 2 - 0.4, 5.8, wz(z)], Z.concrete, COL.car3, [0, 1, 1]); P.backQuad(z - 4.03, x - 3.4, x - 2, 1.3, 2.6, Z.window, COL.windowC); P.backQuad(z - 4.03, x + 2, x + 3.4, 1.3, 2.6, Z.window, COL.windowC); P.backQuad(z - 4.03, x - 0.6, x + 0.6, 0.1, 2.4, Z.glass, COL.glass); }

  // ---- 进城 / 老城 / 医院路：底商门面（贴在楼下，和 world.js 摆楼的算法一致：见 blocks()）、行道树、候车亭、街边小件 ----
  const shops = ['烟酒', '面馆', '水果', '理发', '药店', '母婴', '五金', '奶茶', '房产', '银行', '修车', '早餐'];
  for (const b of blocks(world, G)) {
    if (b.z1 < CITY || b.z1 > end + 5) continue;
    P.shopfront(b.s, b.s * b.x, b.z0 + 0.4, b.z1 - 0.4, shops, b.k * 2 + (b.s > 0), 0); relief(P, b, shops);
  }
  for (let z = CITY + 10, k = 0; z < end + 40; z += 16, k++) for (const s of [-1, 1]) {
    const zz = z + (s > 0 ? 8 : 0);
    if (inInter(zz, 9) || (s > 0 && zz > end + 8)) continue;
    const r = hsh(k, s + 6, 91), old = zz > OLD && zz < HOS, X = s * (RH + 3.2);
    if (old) { if (r < 0.3) { P.ebike(X, zz, [COL.car2, COL.car3, COL.car5][k % 3]); P.ebike(X, zz + 1.9, COL.car1); } else if (r < 0.5) P.table(X + s, zz); else if (r < 0.65) P.crates(X, zz, 4, k % 2 ? COL.signRed : COL.signGreen); else if (r < 0.78) P.bin(X, zz); }
    else { if (r < 0.55) P.streetTree(s * Math.max(14.2, RH + 4.6), zz + 3, 4.4 + hsh(k, s, 92) * 1.4, 2.0, tc(k, s)); else if (r < 0.72) P.planter(X, zz, 0.9, 3); else if (r < 0.82) P.bin(X, zz); }
  }
  for (const [s, z, n] of [[1, 2730, '南门'], [-1, 3080, '南门'], [1, 3500, '老城'], [-1, 3770, '老城'], [1, 4180, '医院']]) if (!inInter(z, 14)) P.busStop(s, z, s * (RH + 2.4), n);
  const late = new Builder();   // 开道开始以后才摆出来的锥桶和水马（World5 管显示）
  for (const it of G.W.inters) {   // 路口：预告菱形、箭头、人行道栏杆、信号机箱、拦横向车的锥桶和水马
    P.diamond(it.z - 60); P.diamond(it.z - 42); P.arrow(it.z - 24);
    for (const s of [-1, 1]) {
      for (const d of [-14, C.intLen + 6]) { for (let q = 0; q < 8.1; q += 2) sb.box(s * (RH + 0.5), 0.6, wz(it.z + d + q), 0.08, 0.9, 0.08, Z.metal, COL.metal); for (const y of [0.6, 1.02]) sb.box(s * (RH + 0.5), y, wz(it.z + d + 4), 0.06, 0.06, 8.1, Z.metal, COL.metal); }
      sb.box(s * (RH + 2.6), 0.85, wz(it.z - 4), 0.7, 1.4, 0.5, Z.metal, COL.metal, 'bottom');
      P.sb = late;
      for (let k = 0; k < 4; k++) P.cone(s * (RH + 2.5), it.z + 2.5 + k * 3.6);
      for (const z of [it.z + 4.3, it.z + 9.6]) { late.box(s * (RH + 3.4), 0.45, wz(z), 0.3, 0.8, 3.0, Z.trim, COL.signRed, 'bottom'); late.box(s * (RH + 3.4), 0.55, wz(z), 0.32, 0.2, 3.02, Z.trim, COL.signWhite, 'bottom,top'); }
      P.sb = sb;
    }
  }
  for (const [z, t] of [[3420, '老城改造  出入平安'], [3880, '礼让救护  人人有责']]) { const c = P.cell('ban' + z, 512, 64, K.red, [t]); for (const s of [-1, 1]) sb.box(s * (RH + 1.3), 3.6, wz(z), 0.16, 7.2, 0.16, Z.metal, COL.metal); for (const y of [6.0, 7.1]) sb.box(0, y, wz(z), RH * 2 + 2.6, 0.06, 0.06, Z.black, COL.black); sb.box(0, 6.55, wz(z) - 0.04, 12.2, 1.0, 0.04, Z.trim, COL.signRed); world._sign(tb, c, 0, 6.55, wz(z), 12, 1.0); }
  P.sign('city', 2380, RH + 3.6, 5.0, 5.4, 2.8, K.blue, ['进城', '医院 2.2 公里']); P.sign('near', 4050, RH + 3.2, 4.6, 4.4, 2.4, K.blue, ['儿童医院', '550 米']);

  // ---- 儿童医院 ----
  for (let x = -RH; x < RH; x += 1.2) sb.flat(x, x + 0.6, wz(end + 0.6), wz(end), yM, Z.mark, COL.markYellow);
  sb.flat(0.5 * LW + 0.3, RH - 0.3, wz(end + 62), wz(end + 6), yM * 0.5, Z.mark, COL.markYellow); sb.flat(0.5 * LW + 0.55, RH - 0.55, wz(end + 61.75), wz(end + 6.25), yM, Z.road, COL.roadEmerg);
  { const c = P.cell('er', 256, 128, K.gray, [], (g, w, h) => text(g, '急诊', w / 2, h / 2, 108, K.yellow, w - 10)); for (const z of [end + 18, end + 42]) world._flatSign(tb, c, 0.5 * LW + (RH - 0.5 * LW) / 2, wz(z), 5.4, 2.7); }
  const hx = RH + 12, hz = end + 44, x0 = hx - 6, x1 = hx + 12;
  sb.flat(RH + 0.3, 44, wz(end + 80), wz(end + 8), 0.178, Z.concrete, COL.concrete);
  sb.box(hx + 3, 5.2, wz(hz + 7), 18, 10.4, 14, Z.wall, COL.wall4, 'bottom'); sb.box(hx + 3, 10.6, wz(hz + 7), 18.8, 0.5, 14.8, Z.concrete, COL.concrete, 'bottom');
  sb.box(hx + 3, 4.0, wz(hz) + 0.05, 18.1, 0.3, 0.12, Z.trim, COL.signBlue); sb.box(x0 - 0.05, 4.0, wz(hz + 7), 0.12, 0.3, 14, Z.trim, COL.signBlue);
  for (let i = 0; i < 6; i++) { const x = x0 + 1 + i * 2.85; if (i !== 2 && i !== 3) { P.backQuad(hz - 0.03, x, x + 2.2, 1.0, 3.2, Z.glass, COL.glass); sb.box(x + 1.1, 0.9, wz(hz) + 0.08, 2.4, 0.12, 0.16, Z.trim, COL.trim); sb.box(x + 1.1, 2.1, wz(hz) + 0.05, 0.08, 2.2, 0.06, Z.trim, COL.trim); } P.backQuad(hz - 0.03, x, x + 2.2, 8.2, 9.7, Z.glass, COL.windowC); sb.box(x + 1.1, 8.1, wz(hz) + 0.08, 2.4, 0.12, 0.16, Z.trim, COL.trim); }
  for (const y of [1.2, 4.9, 8.2]) for (let z = hz + 1.4; z < hz + 13; z += 3) P.faceQuad(1, x0 - 0.03, y, y + 1.6, z, z + 2, Z.window, COL.windowC);
  P.backQuad(hz - 0.04, hx + 0.9, hx + 2.95, 0.2, 3.0, Z.glass, COL.terminalGlass); P.backQuad(hz - 0.04, hx + 3.05, hx + 5.1, 0.2, 3.0, Z.glass, COL.terminalGlass); for (const d of [2.7, 3.3]) sb.box(hx + d, 1.5, wz(hz) + 0.1, 0.08, 0.8, 0.06, Z.metal, COL.metal);
  sb.box(hx + 3, 3.7, wz(hz - 2.2), 9, 0.3, 4.4, Z.concrete, COL.terminal); for (const x of [-1, 7]) { sb.box(hx + x, 1.8, wz(hz - 4), 0.35, 3.4, 0.35, Z.metal, COL.metal); P.planter(hx + x, hz - 5.2, 1.6, 1.0); }
  sb.flat(hx + 0.4, hx + 5.6, wz(hz), wz(hz - 4.4), 0.25, Z.concrete, COL.curb); { const c = P.cell('erd', 160, 56, K.red, ['急  诊']); world._sign(tb, c, hx + 3, 3.72, wz(hz - 4.42), 2.6, 0.9); }
  { const c = P.cell('vet', 512, 92, K.white, [], (g, w, h) => { text(g, '儿童医院', w / 2 - 70, h / 2, 74, K.black, 330); g.fillStyle = K.red; g.fillRect(w - 150, 8, 138, h - 16); text(g, '急诊', w - 81, h / 2, 60, K.white, 130); }); sb.box(hx + 3, 6.1, wz(hz) + 0.05, 14.6, 2.8, 0.14, Z.metal, COL.metal); world._sign(tb, c, hx + 3, 6.1, wz(hz) + 0.14, 14, 2.5); }
  sb.box(hx + 3, 12.2, wz(hz + 4), 2.6, 2.6, 0.4, Z.trim, COL.signWhite); sb.box(hx + 3, 12.2, wz(hz + 4) + 0.24, 0.6, 1.9, 0.12, Z.signal, COL.barRed); sb.box(hx + 3, 12.2, wz(hz + 4) + 0.24, 1.9, 0.6, 0.12, Z.signal, COL.barRed);   // 楼顶十字
  for (const [x, z] of [[hx + 8, hz + 5], [hx - 2, hz + 9]]) { sb.box(x, 11.4, wz(z), 1.8, 1.2, 1.4, Z.metal, COL.metal, 'bottom'); sb.cylY(x, 12.0, wz(z), 0.5, 0.1, Z.black, COL.black, 8); }   // 空调外机
  const cx = RH + 2.6, cz = wz(end + 30);   // 路边的十字灯牌
  sb.box(cx, 2.4, cz, 0.2, 4.8, 0.2, Z.metal, COL.metal); sb.box(cx, 0.3, cz, 0.7, 0.5, 0.7, Z.concrete, COL.curb, 'bottom'); sb.box(cx, 5.6, cz, 2.2, 2.2, 0.3, Z.trim, COL.signWhite);
  sb.box(cx, 5.6, cz + 0.2, 0.5, 1.6, 0.12, Z.signal, COL.barRed); sb.box(cx, 5.6, cz + 0.2, 1.6, 0.5, 0.12, Z.signal, COL.barRed);
  { const c = P.cell('vetpost', 128, 48, K.green, ['24 小时']); sb.box(cx, 3.9, cz, 1.7, 0.7, 0.2, Z.metal, COL.metal); world._sign(tb, c, cx, 3.9, cz + 0.12, 1.6, 0.6); }
  parkLines(26, 31, end + 14, end + 38, 3); world.parked.push({ x: 2 + 28.5 / LW, z: end + 21.5, color: 4, y: 0.17 }); P.planter(RH + 1.3, end + 52, 0.9, 5); P.planter(RH + 1.3, end + 62, 0.9, 5); P.bin(hx + 8.6, hz - 1);
  for (let z = end + 12; z < end + 84; z += 9) P.tree(46 + hsh(z, 5, 1) * 4, z, 4.5, 2.8, tc(z, 1));
  // 远处的地标：医院后面的水塔和电视塔
  sb.cylY(-70, 0, wz(end + 60), 2.4, 30, Z.concrete, COL.concrete, 10); sb.cylY(-70, 30, wz(end + 60), 6, 4, Z.concrete, COL.concrete, 12); sb.cylY(-70, 34, wz(end + 60), 3, 1.2, Z.concrete, COL.curb, 10); sb.cylY(-70, 35, wz(end + 60), 0.3, 16, Z.metal, COL.metal, 6); for (const y of [40, 45]) sb.cylY(-70, y, wz(end + 60), 0.7, 0.6, Z.trim, COL.signRed, 8);
  for (const s of [-1, 1]) for (let k = 0; k < 5; k++) { const x = s * (16 + k * 24) + (s > 0 ? 34 : 0), h = 14 + hsh(k, s + 5, 95) * 18; bb.box(x, h / 2, wz(end + 150 + hsh(k, s, 96) * 14), 18, h, 12, Z.wall, WALLS[k % 5], 'top,bottom', true); }   // 路尽头的楼
  // 路的尽头：城门楼。门洞里是黑的，对向车从门洞里出来（门后面的车 world5.js 不画）
  const gz = end + 104, ow = RH + 0.6, HT = 11;
  for (const s of [-1, 1]) { sb.box(s * (ow + 17), HT / 2, wz(gz + 3), 34, HT, 6, Z.wall, COL.wall2, 'bottom'); sb.box(s * (ow + 1.2), 3.25, wz(gz - 0.15), 2.4, 6.5, 0.3, Z.concrete, COL.concrete, 'bottom'); for (let k = 0; k < 14; k++) sb.box(s * (ow + 1 + k * 2.4), HT + 0.45, wz(gz + 0.4), 1.3, 0.9, 0.8, Z.wall, COL.wall2, 'bottom'); for (let y = 1.6; y < HT; y += 1.6) sb.box(s * (ow + 17), y, wz(gz) + 0.02, 34, 0.08, 0.06, Z.trim, COL.trim); }
  sb.box(0, 8.75, wz(gz + 3), ow * 2, 4.5, 6, Z.wall, COL.wall2); sb.box(0, 6.4, wz(gz - 0.15), ow * 2, 0.5, 0.3, Z.concrete, COL.concrete); for (let k = -4; k <= 4; k++) sb.box(k * 2.4, HT + 0.45, wz(gz + 0.4), 1.3, 0.9, 0.8, Z.wall, COL.wall2, 'bottom');
  P.backQuad(gz + 2, -ow, ow, 0, 6.5, Z.black, COL.black);
  sb.box(0, HT + 2.6, wz(gz + 3.4), 22, 4.0, 5, Z.wall, COL.wall0, 'bottom'); for (let x = -9; x <= 9; x += 3) { sb.box(x, HT + 2.6, wz(gz + 0.75), 0.4, 4.0, 0.3, Z.trim, COL.signRed); if (x < 9) P.backQuad(gz + 0.86, x + 0.6, x + 2.4, HT + 1.2, HT + 4.0, Z.window, COL.windowC); }
  for (const [w, y, d] of [[27, HT + 4.8, 9], [19, HT + 8.6, 7]]) { P.Q([-w / 2, y, wz(gz + 3.4 - d / 2)], [w / 2, y, wz(gz + 3.4 - d / 2)], [w / 2 - 3, y + 2.2, wz(gz + 3.4)], [-w / 2 + 3, y + 2.2, wz(gz + 3.4)], Z.concrete, COL.car3, [0, 1, 1]); sb.box(0, y, wz(gz + 3.4), w, 0.3, d, Z.trim, COL.trim); } sb.box(0, HT + 7.2, wz(gz + 3.4), 15, 2.6, 4, Z.wall, COL.wall0, 'bottom');
  { const c = P.cell('gate', 256, 72, K.blue, ['南城门']); world._sign(tb, c, 0, 8.6, wz(gz) + 0.06, 7.2, 2.0); }
  deco.setLate(late);
  P.finish();
}

// 楼的进深（贴面以外凸出来的东西）：店与店之间的柱、门头上的挑檐、楼角的壁柱、檐口、阳台、空调外机；迎着来车的竖牌（门头牌是侧着的，远了只剩一块色块）
function relief(P, b, names) {
  const { sb, RH } = P, s = b.s, x = s * b.x, len = b.z1 - b.z0, m = (b.z0 + b.z1) / 2, out = (d) => x - s * d / 2, seed = b.k * 2 + (s > 0);
  sb.box(out(0.75), 3.75, -m, 0.75, 0.22, len, Z.concrete, COL.concrete); sb.box(out(0.5), b.h + 0.1, -m, 0.5, 0.5, len + 0.3, Z.concrete, COL.concrete);
  for (const z of [b.z0 + 0.25, b.z1 - 0.25]) sb.box(out(0.3), b.h / 2, -z, 0.3, b.h, 0.5, Z.wall, COL.concrete, 'bottom');
  const n = Math.max(1, Math.floor((len - 0.8) / 5)), w = (len - 0.8) / n;
  for (let i = 1; i < n; i++) sb.box(out(0.42), 1.95, -(b.z0 + 0.4 + i * w), 0.42, 3.5, 0.34, Z.wall, COL.concrete, 'bottom');
  for (let f = 1; f * 3.3 + 2.6 < b.h && f < 6; f++) { const y = f * 3.3 + 0.75;
    for (let i = 0; i < n; i++) { const r = hsh(seed, f * 7 + i, 57), z = b.z0 + 0.4 + (i + 0.5) * w;
      if (r < 0.24) { sb.box(out(1.0), y, -z, 1.0, 0.16, w * 0.8, Z.concrete, COL.concrete); sb.box(x - s * 0.96, y + 0.5, -z, 0.08, 0.85, w * 0.8, Z.metal, COL.metal); sb.box(out(1.0), y + 0.5, -(z - w * 0.4), 1.0, 0.85, 0.08, Z.metal, COL.metal); }
      else if (r < 0.40) sb.box(out(0.5), y + 0.35, -(z + 0.9), 0.5, 0.6, 0.8, Z.trim, COL.trim); } }
  for (let i = 0; i < n; i++) if (hsh(seed, i, 58) < 0.6) {
    const q = Math.floor(hsh(seed, i, 52) * names.length), nm = names[q], c = P.cell('bl' + nm, 64, 128, [K.red, K.blue, K.yellow, K.green][q % 4], [], (g, W, H, fg) => [...nm].forEach((ch, k) => text(g, ch, W / 2, 34 + k * 60, 52, fg, 58))), z = b.z0 + 0.4 + i * w + 0.5;
    sb.box(x - s * 1.5, 5.3, -z - 0.1, 1.5, 2.9, 0.16, Z.metal, COL.metal); sb.box(x - s * 0.45, 5.3, -z - 0.1, 0.9, 0.12, 0.12, Z.metal, COL.metal); P.w._sign(P.tb, c, x - s * 1.5, 5.3, -z, 1.4, 2.8);
  }
}

// 和 world.js 摆楼一样的循环（市区 city / 老城 resid），算出每栋楼朝路那面的位置。world.js 改了摆法这里要跟着改
function blocks(world, G) {
  const C = CONFIG, L = world.level, RH = world.RH, out = [], inters = G.W.inters, zEnd = C.trackLen + L.dropOffLen, kindAt = (z) => L.scenery[Drive.segOf(Math.max(0, Math.min(C.trackLen - 0.01, z)))];
  for (const side of [-1, 1]) {
    let z = -100, k = 0;
    while (z < zEnd - 60) {
      const kind = kindAt(z), resid = kind === 'resid';
      if (kind !== 'city' && !resid) { z += 12; k++; continue; }
      const len = resid ? 12 + hsh(k, side + 3, 1) * 12 : 14 + hsh(k, side + 3, 1) * 18, gap = resid ? 3 + hsh(k, side + 3, 2) * 5 : 2 + hsh(k, side + 3, 2) * 5;
      if (!inters.some((it) => z + len > it.z - 14 && z < it.z + C.intLen + 14) && kindAt(z + len) === kind) out.push({ s: side, x: RH + 9 + (resid ? -2 : 0), z0: z, z1: z + len, k, h: resid ? 6.6 + Math.floor(hsh(k, side + 3, 3) * 3) * 3.3 : 12 + Math.floor(hsh(k, side + 3, 3) * 9) * 3.3 });
      z += len + gap; k++;
    }
  }
  return out;
}
