// 3D 世界：开局时按规则生成的世界（G.W）搭静态场景（路、标线、路口、楼、隧道、牌子、机场），
// 每帧按模拟状态摆动态物体（车、警车、横向车、红绿灯、倒计时数字、摄像头闪光）。
// 坐标换算：横向 X = (车道坐标 - 2) × 车道宽；Z = -（沿路米数）。
import * as THREE from 'three';
import { Builder } from './geom.js';
import { VIEW, Z, COL } from './viewconfig.js';
import { Atlas, SIGN_KEYS, WINDOW_KEYS, K, text, plane, windowTexture } from './textures.js';
import { VehicleFactory, Pool } from './vehicles.js';

const SEG7 = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' };

function hsh(a, b, c) { return Drive.hash01(a, b, c); }

export class World {
  // ink：InkRenderer；C：规则 CONFIG；level：关卡定义
  constructor(ink, C, level) {
    this.ink = ink; this.C = C; this.level = level;
    this.LW = VIEW.laneW;
    this.RH = 2.5 * this.LW;          // 路面半宽（对向两道 + 同向两道 + 应急车道 = 5 道，中心在车道 2 和 3 之间偏左）
    this.scene = new THREE.Scene();
    this.factory = new VehicleFactory(ink, C);
    this.dyn = new THREE.Group(); this.scene.add(this.dyn);
    this.pools = {};
    for (const k of ['car', 'police', 'truck', 'bus', 'cross']) this.pools[k] = new Pool(() => this.factory.make(k), this.dyn);
    this.player = this.factory.makePlayer(); this.scene.add(this.player);
    this.static = null;
    this.vis = { x: 0, z: 0, yaw: 0, lastX: null };
  }

  X(lane) { return (lane - 2) * this.LW; }

  // ---------------- 静态场景 ----------------
  build(G) {
    if (this.static) { this.scene.remove(this.static); this.static.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }
    const C = this.C, W = G.W, LW = this.LW, RH = this.RH;
    // F1：这一段自己的景物（world<N>.js 的 WORLD，关卡框架放进 level.world）。airport: false / level.airportSigns === false 不画机场的东西；lamps: false 不画路灯
    const WH = this.level.world || {};
    this.noAir = this.level.airportSigns === false || WH.airport === false;
    const sb = new Builder(), bb = new Builder(), tb = new Builder(), ib = new Builder();   // ib：隧道内部（墙、顶、灯带），不参与头顶裁剪
    const atlas = new Atlas(2048, WH.atlasH || 2048);   // POST7：牌多的段自己要高一点的图集
    this.atlas = atlas;
    const z0 = -120, zEnd = C.trackLen + this.level.dropOffLen;
    const inters = W.inters.slice().sort((a, b) => a.z - b.z);
    const inInter = (z, m = 0) => inters.some((it) => z > it.z - m && z < it.z + C.intLen + m);
    const tun = C.tunnel;
    // D6：每段路的景物类型（level.scenery，和 C.segs 一一对应）：city 市区（楼密、人行道、路灯）/ xway 快速路（不放楼，
    // 护栏、草地、树、高杆灯、广告牌）/ hill 隧道前后的山脚（同 xway）/ airport 机场路（矮而宽的楼、人行道、路灯、塔台）
    const look = this.level.scenery || [];
    const kindAt = (z) => look[Drive.segOf(Math.max(0, Math.min(C.trackLen - 0.01, z)))] || (z < C.segs[0].b ? 'city' : 'xway');
    const urban = (k) => k === 'city' || k === 'airport' || k === 'resid';
    // D8：新手教学段的小区路：右手边的小区门口（慢车从这里拐出去）、路边停车的区间（规则里没有应急车道：C.noEmerg）
    const pro = this.level.prologue || null;
    const sideSt = pro && pro.slow ? pro.slow.sideStreets || [] : [];
    const atSide = (z, m = 0) => sideSt.some((sz) => z > sz - 2 - m && z < sz + 14 + m);
    const noEm = C.noEmerg || [];
    const inNoEm = (z) => noEm.some(([qa, qb]) => z >= qa && z < qb);
    const wz = (z) => -z;
    const yM = 0.012;   // 标线浮出路面的高度

    // ---- 路面与标线（按路口切成几段） ----
    const spans = []; let a = z0;
    for (const it of inters) { spans.push([a, it.z]); a = it.z + C.intLen; }
    spans.push([a, zEnd + 30]);
    const xOnc = -0.5 * LW, xEm = 1.5 * LW;   // 双黄线、应急车道线的横向位置
    for (const [za, zb] of spans) {
      sb.flat(-RH, xOnc, wz(zb), wz(za), 0, Z.roadOnc, COL.roadOnc);
      sb.flat(xOnc, xEm, wz(zb), wz(za), 0, Z.road, COL.road);
      sb.flat(xEm, RH, wz(zb), wz(za), 0, Z.road, COL.roadEmerg);
      // 双黄线（实线，不许压）
      sb.flat(xOnc - 0.3, xOnc - 0.13, wz(zb), wz(za), yM, Z.mark, COL.markYellow);
      sb.flat(xOnc + 0.13, xOnc + 0.3, wz(zb), wz(za), yM, Z.mark, COL.markYellow);
      // 应急车道线（实线）与路边线
      sb.flat(xEm - 0.1, xEm + 0.1, wz(zb), wz(za), yM, Z.mark, COL.markWhite);
      sb.flat(-RH + 0.05, -RH + 0.2, wz(zb), wz(za), yM, Z.mark, COL.markWhite);
      sb.flat(RH - 0.2, RH - 0.05, wz(zb), wz(za), yM, Z.mark, COL.markWhite);
      // 车道虚线：3 米画、6 米空
      for (let z = Math.ceil(za / 9) * 9; z + 3 < zb; z += 9) {
        for (const x of [0.5 * LW, -1.5 * LW]) sb.flat(x - 0.12, x + 0.12, wz(z + 3), wz(z), yM, Z.mark, COL.markWhite);
      }
      // 应急车道封闭段（路口前后）：黄色斜纹
      for (let z = Math.ceil(za / 2.4) * 2.4; z + 1.2 < zb; z += 2.4) {
        if (Drive.empAt(W, z) || inNoEm(z)) continue;   // D8：路边停车的区间不画斜纹（画停车位，见下面）
        sb.quad([xEm + 0.25, yM, wz(z)], [RH - 0.3, yM, wz(z + 1.4)], [RH - 0.3, yM, wz(z + 2.0)], [xEm + 0.25, yM, wz(z + 0.6)], Z.mark, COL.markYellow);
      }
      const tunnelSpan = (z1, z2) => [Math.max(z1, za), Math.min(z2, zb)];
      // 路边：市区 / 高速是路缘石 + 人行道；隧道里是墙
      const pieces = [];
      const [t1, t2] = tunnelSpan(tun[0], tun[1]);
      if (t2 > t1) { if (t1 > za) pieces.push([za, t1, false]); pieces.push([t1, t2, true]); if (zb > t2) pieces.push([t2, zb, false]); }
      else pieces.push([za, zb, false]);
      for (const [qa, qb, inT] of pieces) {
        if (inT) continue;
        const cuts = [qa, ...C.segs.map((sg) => sg.a).filter((zz) => zz > qa && zz < qb), qb];   // 跨段的再按段切开（人行道 / 草地各画各的）
        for (let q = 0; q + 1 < cuts.length; q++) {
          const pa = cuts[q], pb = cuts[q + 1], city = urban(kindAt((pa + pb) / 2));
          for (const s of [-1, 1]) {
            const xi = s * RH, xo = s * (RH + 0.3), xw = s * 14.5;
            sb.box((xi + xo) / 2, 0.08, wz((pa + pb) / 2), 0.3, 0.16, pb - pa, Z.concrete, COL.curb, 'bottom,front,back');
            sb.flat(Math.min(xo, xw), Math.max(xo, xw), wz(pb), wz(pa), 0.16, Z.ground, city ? COL.walk : COL.grass);
            sb.flat(Math.min(xw, s * 120), Math.max(xw, s * 120), wz(pb), wz(pa), 0.0, Z.ground, city ? COL.walk : COL.grass);
            if (!city) for (const [ga, gb] of WH.rail ? WH.rail(s, pa, pb) : [[pa, pb]]) sb.box(s * 13.6, 0.75, wz((ga + gb) / 2), 0.12, 0.35, gb - ga, Z.metal, COL.metal, 'front,back');   // 高速护栏（L4：WORLD.rail 可以留出开口）
          }
        }
      }
    }
    // ---- D8 小区路：双实线加粗（慢车那一段）、路边停车位和停着的车、右手边的小区门口 ----
    this.parked = [];
    if (pro) {
      if (pro.slow) {
        const qa = Math.max(z0, pro.slow.a), qb = pro.slow.b;
        sb.flat(xOnc - 0.42, xOnc - 0.1, wz(qb), wz(qa), yM * 1.4, Z.mark, COL.markYellow);
        sb.flat(xOnc + 0.1, xOnc + 0.42, wz(qb), wz(qa), yM * 1.4, Z.mark, COL.markYellow);
      }
      for (const [qa, qb] of noEm) {
        let k = 0;
        for (let z = qa + 3; z + 6 < qb; z += 6.5, k++) {
          if (atSide(z, 3)) continue;
          sb.flat(xEm + 0.2, RH - 0.2, wz(z + 0.12), wz(z - 0.12), yM, Z.mark, COL.markWhite);   // 停车位分隔线
          if (hsh(k, 41, 1) < 0.78) this.parked.push({ x: 4.05, z: z + 3.25, color: Math.floor(hsh(k, 41, 2) * 6) });
        }
      }
      for (const sz of sideSt) {   // 小区门口：一小段横向路面（盖在人行道上）+ 两边门柱
        sb.flat(RH + 0.3, 40, wz(sz + 12), wz(sz), 0.175, Z.road, COL.roadInt);
        for (const zz of [sz - 0.6, sz + 12.6]) sb.box(RH + 2.2, 0.9, wz(zz), 0.6, 1.8, 0.6, Z.concrete, COL.concrete);
      }
    }
    // ---- 路口：横向道路、停止线、人行横道、横向道路中线 ----
    for (const it of inters) {
      const za = it.z, zb = it.z + C.intLen;
      sb.flat(-120, 120, wz(zb), wz(za), 0, Z.road, COL.roadInt);
      sb.flat(xOnc + 0.3, xEm, wz(za), wz(za - 0.7), yM, Z.mark, COL.markWhite);           // 本方向停止线
      sb.flat(-RH, xOnc - 0.3, wz(zb + 0.7), wz(zb), yM, Z.mark, COL.markWhite);           // 对向停止线
      for (let x = -RH + 0.4; x < RH - 0.4; x += 1.2) {                                     // 人行横道
        sb.flat(x, x + 0.6, wz(za - 1.4), wz(za - 4.6), yM, Z.mark, COL.markWhite);
        sb.flat(x, x + 0.6, wz(zb + 4.6), wz(zb + 1.4), yM, Z.mark, COL.markWhite);
      }
      for (let x = -118; x < 118; x += 6) if (Math.abs(x + 1.5) > RH + 1) sb.flat(x, x + 3, wz(za + C.intLen / 2 + 0.12), wz(za + C.intLen / 2 - 0.12), yM, Z.mark, COL.markWhite);
      // 龙门架：两根柱子 + 横梁（信号灯头和倒计时是动态网格，见 _buildSignals）
      const gz = wz(za + 0.5), px = RH + 1.6, H = VIEW.gantryH;
      for (const s of [-1, 1]) sb.box(s * px, H / 2, gz, 0.4, H, 0.4, Z.metal, COL.metal);
      sb.box(0, H + 0.28, gz, px * 2 + 0.4, 0.55, 0.45, Z.metal, COL.metal);
    }
    // ---- 闯红灯摄像头：路口出口处，地上一条橙线，两边各一根杆子挂橙色牌 ----
    const camCell = atlas.add('cam', 256, 192, (c, w, h) => {
      c.fillStyle = K.orange; c.fillRect(0, 0, w, h);
      c.fillStyle = K.white; c.fillRect(48, 30, 120, 76); c.fillRect(160, 46, 40, 44);
      c.fillStyle = K.black; c.beginPath(); c.arc(108, 68, 26, 0, 7); c.fill();
      text(c, '红灯拍', w / 2, 150, 52, K.black, w - 20);
    });
    this.camFlash = [];
    for (const cm of W.cams) {
      sb.flat(-RH, RH, wz(cm.z + 1.1), wz(cm.z), yM, Z.mark, COL.markOrange);
      for (const s of [-1, 1]) {
        const x = s * (RH + 1.4), z = wz(cm.z);
        sb.box(x, 3.2, z, 0.2, 6.4, 0.2, Z.metal, COL.metal);
        this._sign(tb, camCell, x - s * 0.2, 6.4 + 0.85, z + 0.12, 2.2, 1.65);
        sb.box(x - s * 0.2, 6.4 + 0.85, z - 0.02, 2.3, 1.75, 0.2, Z.black, COL.black);
        const fb = new Builder(); fb.discZ(x - s * 0.2, 6.4 + 1.95, z + 0.05, 0.32, Z.signal, -1);
        sb.box(x - s * 0.2, 6.4 + 1.95, z - 0.1, 0.8, 0.5, 0.3, Z.black, COL.black);
        const m = new THREE.Mesh(fb.build(), this.ink.material({ paint: COL.black, clip: true })); m.frustumCulled = false;
        m.userData.cam = cm; this.camFlash.push(m);
      }
    }
    // ---- 限速牌（每段开头和中间各一块）----
    C.segs.forEach((sg, si) => {
      const kmh = Math.round(sg.limit * C.kmhPerMs);
      const cell = atlas.add('lim' + si, 256, 320, (c, w, h) => {
        c.fillStyle = K.white; c.fillRect(0, 0, w, h);
        c.fillStyle = K.red; c.beginPath(); c.arc(w / 2, 120, 110, 0, 7); c.fill();
        c.fillStyle = K.white; c.beginPath(); c.arc(w / 2, 120, 82, 0, 7); c.fill();
        text(c, String(kmh), w / 2, 124, 104, K.black, 150);
        text(c, sg.name + ' 限速', w / 2, 272, 56, K.black, w - 20);
      });
      for (const zz of [Math.max(sg.a, 0) + (si ? 8 : 26), (sg.a + sg.b) / 2]) {
        if (inInter(zz, 20) || (zz > tun[0] - 10 && zz < tun[1] + 10)) continue;
        const x = RH + 1.8, z = wz(zz);
        sb.box(x, 1.6, z, 0.14, 3.2, 0.14, Z.metal, COL.metal);
        sb.box(x, 3.9, z - 0.06, 1.68, 2.1, 0.08, Z.metal, COL.metal);
        this._sign(tb, cell, x, 3.9, z, 1.6, 2.0);
      }
    });
    // ---- 机场方向的头顶大牌（飞机图标 + 剩余距离），和落客区的牌 ----
    // D6：起点后、每一段开头（隧道那段放在出洞口后）、快速路中间、终点前各一块
    const airportAt = pro ? [] : [Math.min(300, C.trackLen * 0.25)];   // D8：有教学段时第一块从转折点（市区开头）开始
    C.segs.forEach((sg, si) => { if (si > 0) airportAt.push(sg.a < tun[1] && sg.b > tun[0] ? tun[1] + 25 : sg.a + 30); });
    if (C.segs[1]) airportAt.push((C.segs[1].a + C.segs[1].b) / 2);
    airportAt.push(C.trackLen - 110);
    airportAt.sort((p, q) => p - q);
    (this.noAir ? [] : airportAt).forEach((zz, i) => {   // D10a：第二关不放机场大牌
      if (inInter(zz, 25)) zz += 40;
      if (zz > C.trackLen - 20 || (zz > tun[0] - 10 && zz < tun[1] + 10) || (i > 0 && zz - airportAt[i - 1] < 80)) return;
      const left = Math.round((C.trackLen - zz) / 50) * 50;
      const cell = atlas.add('air' + i, 640, 256, (c, w, h) => {
        c.fillStyle = K.green; c.fillRect(0, 0, w, h);
        c.strokeStyle = K.white; c.lineWidth = 8; c.strokeRect(10, 10, w - 20, h - 20);
        c.fillStyle = K.white; c.fillRect(34, 40, 170, 170);
        plane(c, 119, 125, 150, K.black);
        text(c, '机场', 420, 92, 96, K.white, 380);
        text(c, left > 0 ? left + ' 米  直行' : '落客区', 420, 192, 64, K.white, 380);
      });
      const z = wz(zz), H = 7.6, px = RH + 1.6;
      for (const s of [-1, 1]) sb.box(s * px, H / 2, z, 0.45, H, 0.45, Z.metal, COL.metal);
      sb.box(0, H + 0.2, z, px * 2 + 0.4, 0.4, 0.4, Z.metal, COL.metal);
      sb.box(1.7, H + 1.6, z - 0.15, 7.7, 3.2, 0.2, Z.metal, COL.metal);
      this._sign(tb, cell, 1.7, H + 1.6, z + 0.06, 7.5, 3.0);
    });
    // ---- 藏警车的遮挡物：桥墩（顶上一座人行天桥）、广告牌 ----
    for (const u of G.cops) {
      const zh = u.homeZ - 2.6, x = this.X(5.2) - 0.9;
      if (u.cover === 'pier') {
        sb.box(x, 3.7, wz(zh), 1.7, 7.4, 1.7, Z.concrete, COL.concrete);
        sb.box(-x, 3.7, wz(zh), 1.7, 7.4, 1.7, Z.concrete, COL.concrete);
        sb.box(0, 8.0, wz(zh), 2 * x + 3, 1.2, 3.2, Z.concrete, COL.concrete);
        sb.box(0, 9.0, wz(zh), 2 * x + 3, 0.8, 0.15, Z.metal, COL.metal, 'bottom');
      } else if (u.cover === 'board') {
        const cell = atlas.add('ad' + u.id, 256, 288, (c, w, h) => {
          c.fillStyle = [K.white, K.yellow, K.blue][u.id % 3]; c.fillRect(0, 0, w, h);
          const fg = u.id % 3 === 2 ? K.white : K.black;
          text(c, ['蛙蛙汽修', '速通驾校', this.noAir ? '长途大巴' : '机场大巴'][u.id % 3], w / 2, 90, 56, fg, w - 20);
          text(c, ['撞了也能修', '一次过', '每 30 分钟一班'][u.id % 3], w / 2, 190, 36, fg, w - 20);
        });
        const bx = this.X(5.2) - 0.5, z = wz(zh);
        for (const s of [-1, 1]) sb.box(bx + s * 1.4, 1.0, z - 0.1, 0.2, 2.0, 0.2, Z.metal, COL.metal);
        sb.box(bx, 3.6, z - 0.1, 3.5, 3.9, 0.2, Z.black, COL.black);
        this._sign(tb, cell, bx, 3.6, z + 0.02, 3.3, 3.7);
      }
    }
    // ---- D10a：收费站（G.toll）：三个收费岛（中间隔离带、两条收费道之间、收费道和应急车道之间）、亭子、顶棚、「收费站」牌；杆是动态的（_buildToll） ----
    if (G.toll && !(this.level.world && this.level.world.ownToll)) {   // L2：这一段自己画收费站
      const tz = G.toll.z;
      for (const ix of [1.5, 2.5, 3.5]) {
        const x = this.X(ix);
        sb.box(x, 0.12, wz(tz - 6), 0.9, 0.24, 22, Z.concrete, COL.concrete);
        if (ix > 1.5) sb.box(x, 1.4, wz(tz - 1), 0.8, 2.6, 3.2, Z.metal, COL.metal);
        sb.box(x, 3.4, wz(tz + 3), 0.3, 6.8, 0.3, Z.metal, COL.metal);
      }
      sb.box((this.X(0.9) + this.X(4.3)) / 2, 6.9, wz(tz + 1), this.X(4.3) - this.X(0.9), 0.7, 14, Z.concrete, COL.concrete);
      const cell = atlas.add('toll', 512, 128, (c, w, h) => { c.fillStyle = K.white; c.fillRect(0, 0, w, h); text(c, '收费站', w / 2, h / 2 + 6, 80, K.black, w - 20); });
      this._sign(tb, cell, (this.X(0.9) + this.X(4.3)) / 2, 6.9, wz(tz + 1) + 7.06, 8, 2);
    }
    // ---- 故障车后面 30 米的三角警示牌 ----
    for (const o of W.broken) {
      const x = this.X(4), z = wz(o.z0 - 30);
      sb.quad([x - 0.45, 0, z], [x + 0.45, 0, z], [x + 0.02, 0.8, z], [x - 0.02, 0.8, z], Z.window, COL.signRed);
    }
    // ---- 隧道：两边墙、顶、灯带、洞口和山体 ----
    {
      const za = tun[0], zb = tun[1], xw = RH + 1.9, H = VIEW.tunnelH, zc = wz((za + zb) / 2), L = zb - za;
      for (const s of [-1, 1]) {
        ib.box(s * (xw + 30), 7, zc, 60, 14, L, Z.concrete, COL.tunnelWall, 'bottom,top,front,back');   // 内墙（山体朝里的一面）
        ib.flat(s > 0 ? xw : -xw - 60, s > 0 ? xw + 60 : -xw, wz(zb), wz(za), 14, Z.ground, COL.grass);
        sb.flat(Math.min(s * RH, s * xw), Math.max(s * RH, s * xw), wz(zb), wz(za), 0.1, Z.concrete, COL.concrete);
        for (let z = za + 2; z < zb; z += 8) ib.box(s * (xw - 0.02), 4.4, wz(z + 3), 0.06, 0.4, 6, Z.mark, COL.tunnelLamp, 'front,back');
      }
      ib.box(0, H + 2.5, zc, xw * 2, 5, L, Z.concrete, COL.tunnelWall, 'top');
      ib.flat(-xw, xw, wz(zb), wz(za), H + 5, Z.ground, COL.grass);
      for (let z = za + 3; z < zb; z += 6) ib.box(0, H - 0.05, wz(z + 1.5), 1.2, 0.1, 3, Z.mark, COL.tunnelLamp);
      for (const [zz, dir] of [[za, 1], [zb, -1]]) {   // 洞口：山体正面 + 洞口框
        const z = wz(zz);
        sb.quad([-90, 0, z], [-xw, 0, z], [-xw, 14, z], [-90, 14, z], Z.ground, COL.grass);
        sb.quad([xw, 0, z], [90, 0, z], [90, 14, z], [xw, 14, z], Z.ground, COL.grass);
        sb.quad([-xw, H + 2.4, z], [xw, H + 2.4, z], [xw, 14, z], [-xw, 14, z], Z.ground, COL.grass);
        sb.box(0, H + 1.2, z + dir * 0.4, xw * 2 + 2, 2.4, 0.8, Z.concrete, COL.concrete);
        for (const s of [-1, 1]) sb.box(s * (xw + 0.5), (H + 1) / 2, z + dir * 0.4, 1.0, H + 1, 0.8, Z.concrete, COL.concrete);
      }
    }
    // ---- 楼：市区密而高，高速疏而矮；路口、隧道、机场附近不放 ----
    const bldg = (side, za, len, depth, h, ci, extra) => {
      const x = side * (RH + VIEW.bldgSetback + depth / 2 + extra);
      bb.box(x, h / 2, wz(za + len / 2), depth, h, len, Z.wall, COL['wall' + ci], 'top,bottom', true);
      sb.box(x, h + 0.25, wz(za + len / 2), depth + 0.4, 0.5, len + 0.4, Z.concrete, COL.concrete, 'bottom');   // 屋顶压檐
    };
    // 楼：市区密而高；机场路矮而宽、离路远一点（停车楼、酒店、仓库）；快速路和隧道前后不放楼（D6）
    for (const side of [-1, 1]) {
      let z = -100, k = 0;
      while (z < zEnd - 60) {
        const kind = kindAt(z);
        if (!urban(kind)) { z += 12; k++; continue; }
        const city = kind === 'city', resid = kind === 'resid';
        const len = resid ? 12 + hsh(k, side + 3, 1) * 12 : city ? 14 + hsh(k, side + 3, 1) * 18 : 26 + hsh(k, side + 3, 1) * 30;
        const gap = resid ? 3 + hsh(k, side + 3, 2) * 5 : city ? 2 + hsh(k, side + 3, 2) * 5 : 8 + hsh(k, side + 3, 2) * 22;
        const blocked = inters.some((it) => z + len > it.z - 14 && z < it.z + C.intLen + 14) || (z + len > tun[0] - 40 && z < tun[1] + 30) ||
          kindAt(z + len) !== kind || (kind === 'airport' && z + len > C.trackLen - 10) ||   // 跨进别的段的不放；机场路的楼不挡航站楼前的落客区
          (side > 0 && sideSt.some((sz) => z + len > sz - 3 && z < sz + 15)) || !!(WH.noBldg && WH.noBldg(side, z, z + len));                // D8：小区门口不放楼
        if (!blocked) {
          // D8 小区路：两到四层的矮楼，离路近一点
          const h = resid ? 6.6 + Math.floor(hsh(k, side + 3, 3) * 3) * 3.3 : city ? 12 + Math.floor(hsh(k, side + 3, 3) * 9) * 3.3 : 7 + Math.floor(hsh(k, side + 3, 3) * 3) * 3.3;
          bldg(side, z, len, resid ? 10 + hsh(k, side, 4) * 6 : 12 + hsh(k, side, 4) * 10, h, Math.floor(hsh(k, side, 5) * 5), resid ? -2 : city ? 0 : 6);
        }
        z += len + gap; k++;
      }
    }
    // ---- 路灯：市区 / 机场路每 32 米一根，两侧错开；快速路每 48 米一根更高的（D6）----
    for (let z = 10; z < zEnd - 10; z += 16) for (const s of [-1, 1]) {
      const zz = z + (s > 0 ? 8 : 0), kind = kindAt(zz), xw = kind === 'xway' || kind === 'hill';
      if (Math.round(z / 16) % (xw ? 3 : 2) !== 0) continue;
      if (WH.lamps === false || inInter(zz, 8) || (zz > tun[0] - 6 && zz < tun[1] + 6) || (s > 0 && atSide(zz, 1))) continue;
      const x = s * (RH + 1.2), H = xw ? 10 : 8, arm = xw ? 1.6 : 1.2;
      sb.box(x, H / 2, wz(zz), 0.18, H, 0.18, Z.metal, COL.metal);
      sb.box(x - s * arm, H, wz(zz), arm * 2, 0.15, 0.2, Z.metal, COL.metal);
      sb.box(x - s * (arm * 2 - 0.2), H - 0.1, wz(zz), 0.9, 0.18, 0.4, Z.trim, COL.trim);
    }
    // ---- 快速路两边：草地上的树（一簇一簇）和高杆广告牌（D6）----
    const noAir = this.noAir;   // D10a：第二关的广告牌不提机场
    const adCells = [noAir ? ['加油站', '前方 2 公里'] : ['机场停车', '每小时 10 元'], ['速通驾校', '一次过'], ['蛙蛙汽修', '撞了也能修'], noAir ? ['长途大巴', '比你快'] : ['机场快线', '比你快']].map(([a1, a2], i) =>
      atlas.add('xad' + i, 512, 256, (c, w, h) => {
        c.fillStyle = [K.yellow, K.white, K.blue, K.green][i]; c.fillRect(0, 0, w, h);
        const fg = i >= 2 ? K.white : K.black;
        text(c, a1, w / 2, 92, 88, fg, w - 30);
        text(c, a2, w / 2, 192, 56, fg, w - 30);
      }));
    // FIX4：WORLD.adText(第几块, 沿路米数) 返回 [大字, 小字] 就用它（底色照旧，自己一格图集）；没写、或返回空的和以前一样
    const adOwn = (n, z) => { const t = WH.adText && WH.adText(n, z); return t && atlas.add('xad' + t.join(), 384, 192, (c, w, h) => { c.fillStyle = [K.yellow, K.white, K.blue, K.green][n % 4]; c.fillRect(0, 0, w, h); const fg = n % 4 >= 2 ? K.white : K.black; text(c, t[0], w / 2, 69, 66, fg, w - 22); text(c, t[1], w / 2, 144, 42, fg, w - 22); }); };
    let adN = 0;
    for (let z = 0; z < zEnd; z += 9) for (const s of [-1, 1]) {
      const kind = kindAt(z);
      if (kind !== 'xway' && kind !== 'hill') continue;
      if (z > tun[0] - 25 && z < tun[1] + 25) continue;
      const k = Math.floor(z / 9);
      if (hsh(k, s + 7, 11) < 0.42) {   // 树：树干 + 两层树冠（方块，平涂）
        const x = s * (17 + hsh(k, s + 7, 12) * 34), h = 3.5 + hsh(k, s + 7, 13) * 3, w = 2.4 + hsh(k, s + 7, 14) * 1.6, zz = z + hsh(k, s + 7, 15) * 6;
        const tc = hsh(k, s + 7, 16) < 0.5 ? COL.tree0 : COL.tree1;
        if (!(WH.noTree && WH.noTree(x, zz))) {   // L2
        sb.box(x, h * 0.35, wz(zz), 0.4, h * 0.7, 0.4, Z.metal, COL.trunk, 'bottom');
        sb.box(x, h * 0.75, wz(zz), w, h * 0.5, w, Z.wall, tc, 'bottom');
        sb.box(x, h * 1.08, wz(zz), w * 0.62, h * 0.28, w * 0.62, Z.wall, tc, 'bottom');
        }
      }
      if (s > 0 === (adN % 2 === 0) && k % 26 === 13) {   // 广告牌：约每 230 米一块，左右交替
        const cell = adOwn(adN, z) || adCells[adN % adCells.length], x = s * (RH + 9), zz = z, H = 7; adN++;
        for (const d of [-2.2, 2.2]) sb.box(x + d, H / 2, wz(zz) - 0.2, 0.3, H, 0.3, Z.metal, COL.metal);
        sb.box(x, H + 1.8, wz(zz) - 0.12, 7.4, 3.8, 0.2, Z.black, COL.black);
        this._sign(tb, cell, x, H + 1.8, wz(zz) + 0.02, 7.2, 3.6);
      }
    }
    // ---- D8 小区路：人行道上的行道树（小一点，每 12 米一棵，两边错开）----
    for (let z = 6; z < zEnd; z += 12) for (const s of [-1, 1]) {
      const zz = z + (s > 0 ? 6 : 0);
      if (kindAt(zz) !== 'resid' || inInter(zz, 6) || (s > 0 && atSide(zz, 2))) continue;
      if (s > 0 && G.cops.some((u) => u.script && zz > u.homeZ - 40 && zz < u.homeZ + 8)) continue;   // 明停的警车前面不种树（别挡住）
      const k = Math.floor(zz / 6), x = s * (RH + 3.4), h = 3.6 + hsh(k, s + 21, 13) * 1.6, w = 2.0 + hsh(k, s + 21, 14) * 0.8;
      const tc = hsh(k, s + 21, 16) < 0.5 ? COL.tree0 : COL.tree1;
      sb.box(x, h * 0.35, wz(zz), 0.3, h * 0.7, 0.3, Z.metal, COL.trunk, 'bottom');
      sb.box(x, h * 0.78, wz(zz), w, h * 0.45, w, Z.wall, tc, 'bottom');
    }
    // ---- 机场塔台：机场路左手边远处，进了机场路就看得见（D6）----
    if (look.includes('airport')) {
      const zt = C.trackLen - 60, x = -78;
      sb.cylY(x, 0, wz(zt), 3.2, 34, Z.concrete, COL.concrete, 10);
      sb.box(x, 36.2, wz(zt), 10, 4.4, 10, Z.window, COL.terminalGlass);
      sb.box(x, 39.0, wz(zt), 11, 1.2, 11, Z.concrete, COL.concrete);
      sb.box(x, 41.5, wz(zt), 0.3, 4, 0.3, Z.metal, COL.metal);
    }
    // ---- 终点：机场落客区与航站楼 ----
    {
      const zf = C.trackLen;
      for (let x = -RH; x < RH; x += 1.2) sb.flat(x, x + 0.6, wz(zf + 0.6), wz(zf), yM, Z.mark, COL.markYellow);   // 落客区起点：黄色虚线横线
    }
    if (!this.noAir) {   // D10a：第二关的终点（服务区）这一轮只有一条黄线，不画落客区和航站楼
      const zf = C.trackLen, dz = this.level.dropOffLen;
      sb.flat(0.5 * LW + 0.3, RH - 0.3, wz(zf + dz - 8), wz(zf + 6), yM * 0.5, Z.mark, COL.markYellow);
      sb.flat(0.5 * LW + 0.55, RH - 0.55, wz(zf + dz - 8.25), wz(zf + 6.25), yM, Z.road, COL.roadEmerg);
      const gcell = atlas.add('drop', 512, 256, (c, w, h) => { c.fillStyle = K.gray; c.fillRect(0, 0, w, h); text(c, '落客区', w / 2, h / 2, 200, K.yellow, w - 20); });
      for (const zz of [zf + 18, zf + 42]) this._flatSign(tb, gcell, 0.5 * LW + (RH - 0.5 * LW) / 2, wz(zz), 6.2, 3.1);
      // 航站楼：大玻璃面 + 顶上大字
      const zt = zf + dz + 6, depth = 40, hT = 16;
      bb.box(0, hT / 2, wz(zt + depth / 2), 150, hT, depth, Z.wall, COL.terminal, 'top,bottom', true);
      sb.box(0, hT + 0.6, wz(zt + depth / 2), 152, 1.2, depth + 2, Z.concrete, COL.concrete, 'bottom');
      sb.box(0, 6, wz(zt - 6), 60, 0.6, 12, Z.concrete, COL.terminal);   // 雨棚
      for (const s of [-1, 0, 1]) sb.box(s * 25, 3, wz(zt - 10), 0.5, 6, 0.5, Z.metal, COL.metal);
      const tcell = atlas.add('term', 1024, 192, (c, w, h) => { c.fillStyle = K.blue; c.fillRect(0, 0, w, h); c.fillStyle = K.white; c.fillRect(20, 16, 160, 160); plane(c, 100, 96, 140, K.black); text(c, '机场  出发', 600, h / 2, 130, K.white, 760); });
      this._sign(tb, tcell, 0, hT - 3.2, wz(zt) + 0.06, 36, 6.75);
    }

    if (WH.build) WH.build(this, G, { G, sb, bb, tb, atlas, wz, RH, LW, inInter, yM });   // F1：这一段自己的静态景物
    // ---- 合成网格 ----
    const grp = new THREE.Group();
    const add = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; grp.add(m); return m; };
    add(sb.build(), this.ink.material({ obj: 1, clip: true }));
    add(ib.build(), this.ink.material({ obj: 1 }));
    const bg = bb.build(), uv = bg.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 3.0, uv.getY(i) / 3.3);
    add(bg, this.ink.material({ obj: 1, map: windowTexture(), keys: WINDOW_KEYS }));
    add(tb.build(), this.ink.material({ obj: 1, map: atlas.texture(), keys: SIGN_KEYS, clip: true }));
    for (const m of this.camFlash) grp.add(m);
    this._buildSignals(G, grp);
    if (this.level.world && this.level.world.ownToll) { this.gates = []; this.feiMark = null; }   // L2：杆和老费的标记由 world2.js 画
    else this._buildToll(G, grp);
    this.static = grp;
    this.scene.add(grp);
  }

  // 朝 +Z（迎着玩家）的竖直牌面
  _sign(tb, cell, cx, cy, cz, w, h) {
    tb.quad([cx - w / 2, cy - h / 2, cz], [cx + w / 2, cy - h / 2, cz], [cx + w / 2, cy + h / 2, cz], [cx - w / 2, cy + h / 2, cz], Z.signFace, COL.signWhite,
      [cell.u0, cell.v0, cell.u1, cell.v0, cell.u1, cell.v1, cell.u0, cell.v1]);
  }
  // 平铺在地上的字（字头朝前进方向）
  _flatSign(tb, cell, cx, cz, w, h) {
    const y = 0.014;
    tb.quad([cx - w / 2, y, cz + h / 2], [cx + w / 2, y, cz + h / 2], [cx + w / 2, y, cz - h / 2], [cx - w / 2, y, cz - h / 2], Z.mark, COL.markYellow,
      [cell.u0, cell.v0, cell.u1, cell.v0, cell.u1, cell.v1, cell.u0, cell.v1]);
  }

  // D10a：收费站的杆（每条收费道一根，转轴在右边的收费岛上，往左伸到车道上方；update 里按 G.toll 转）和老费车顶上的黄色标记
  _buildToll(G, grp) {
    this.gates = []; this.feiMark = null;
    if (G.toll) for (const L of Object.keys(G.toll.lanes)) {
      const b = new Builder(); b.box(-1.5, 0, 0, 3.0, 0.16, 0.16, Z.signal, -1);
      const m = new THREE.Mesh(b.build(), this.ink.material({ paint: COL.signRed, clip: true })); m.frustumCulled = false;
      m.position.set(this.X(+L + 0.5) - 0.4, 1.1, -G.toll.z); grp.add(m); this.gates.push({ m, L });
    }
    if (G.fei) {
      const b = new Builder(); b.box(0, 0, 0.9, 1.1, 0.3, 0.8, Z.signal, -1);   // 车顶后半截（不挡警灯）
      const m = new THREE.Mesh(b.build(), this.ink.material({ paint: COL.markYellow, clip: true })); m.frustumCulled = false; grp.add(m); this.feiMark = m;
    }
  }

  // 红绿灯灯头（每个灯一个小网格，颜色每帧改）+ 两位七段倒计时
  _buildSignals(G, grp) {
    const C = this.C, H = VIEW.gantryH;
    this.signals = [];
    for (const it of G.W.inters) {
      const gz = -(it.z + 0.5), heads = [], digits = [];
      const sb = new Builder();
      for (const hx of [this.X(2), this.X(3)]) {
        sb.box(hx, H - 1.45, gz, 1.0, 2.8, 0.5, Z.black, COL.black);
        const lamps = [];
        for (let m = 0; m < 3; m++) {
          const b = new Builder(); b.discZ(hx, H - 0.45 - m * 0.95, gz + 0.26, 0.36, Z.signal, -1, 16);
          const mesh = new THREE.Mesh(b.build(), this.ink.material({ paint: COL.lampRedOff, clip: true })); mesh.frustumCulled = false; grp.add(mesh); lamps.push(mesh);
        }
        heads.push(lamps);
      }
      // 倒计时面板：挂在应急车道上方
      const dx0 = this.X(4) - 0.9, dy = H - 1.2;
      sb.box(dx0 + 0.9, dy, gz, 2.6, 2.1, 0.4, Z.black, COL.black);
      for (let d = 0; d < 2; d++) {
        const segs = {}, cx = dx0 + d * 1.15 + 0.35, w = 0.75, h = 1.5, t = 0.16, z = gz + 0.21;
        const S = {
          a: [cx, dy + h / 2, w, t], d: [cx, dy - h / 2, w, t], g: [cx, dy, w, t],
          b: [cx + w / 2, dy + h / 4, t, h / 2], c: [cx + w / 2, dy - h / 4, t, h / 2],
          f: [cx - w / 2, dy + h / 4, t, h / 2], e: [cx - w / 2, dy - h / 4, t, h / 2],
        };
        for (const [k, [x, y, sw, sh]] of Object.entries(S)) {
          const b = new Builder();
          b.quad([x - sw / 2, y - sh / 2, z], [x + sw / 2, y - sh / 2, z], [x + sw / 2, y + sh / 2, z], [x - sw / 2, y + sh / 2, z], Z.signal, -1);
          const mesh = new THREE.Mesh(b.build(), this.ink.material({ paint: COL.digitOff, clip: true })); mesh.frustumCulled = false; grp.add(mesh); segs[k] = mesh;
        }
        digits.push(segs);
      }
      const m = new THREE.Mesh(sb.build(), this.ink.material({ obj: 1, clip: true })); m.frustumCulled = false; grp.add(m);
      this.signals.push({ it, heads, digits });
    }
  }

  // ---------------- 每帧 ----------------
  // G：游戏状态；camZ：镜头所在的沿路米数；pv：玩家画面位置 { x(米), z(沿路米数), yaw, blink }
  update(G, camZ, pv) {
    const C = this.C, t = G.t;
    // 红绿灯与倒计时
    for (const s of this.signals) {
      const st = Drive.lightState(s.it, t);
      const on = { r: COL.lampRedOn, y: COL.lampYelOn, g: COL.lampGrnOn }, off = [COL.lampRedOff, COL.lampYelOff, COL.lampGrnOff];
      for (const lamps of s.heads) ['r', 'y', 'g'].forEach((ph, m) => { lamps[m].material.uniforms.uPaint.value = st.phase === ph ? on[ph] : off[m]; });
      const n = Math.max(0, Math.min(99, Math.ceil(st.left - 1e-6))), col = st.phase === 'r' ? COL.digitRed : st.phase === 'y' ? COL.digitYel : COL.digitGrn;
      const ds = [n >= 10 ? Math.floor(n / 10) : -1, n % 10];
      s.digits.forEach((segs, i) => { const lit = ds[i] < 0 ? '' : SEG7[ds[i]]; for (const k in segs) segs[k].material.uniforms.uPaint.value = lit.includes(k) ? col : COL.digitOff; });
    }
    // 摄像头闪光（拍照的 0.4 秒内亮白）
    for (const m of this.camFlash) {
      const f = G.flash[m.userData.cam.id];
      m.material.uniforms.uPaint.value = f !== undefined && t - f < 0.4 ? COL.flashWhite : COL.black;
    }
    // 车辆
    for (const k in this.pools) this.pools[k].begin();
    const zMin = camZ - VIEW.drawBehind, zMax = camZ + VIEW.drawAhead;
    const H = this.level.world || {};
    for (const o of G.traf) {
      if (o.z < zMin - 10 || o.z > zMax) continue;
      if (H.skipTraf && H.skipTraf(this, o)) continue;   // F1：这一段自己画的车（或这时不画）
      if (o.kind === 'police' && o.ck === 'hid' && o.st === 'idle' && !o.revealed && o.z - camZ > o.visD) continue;   // 藏着的警车：走近了才看得见
      let kind = o.kind === 'police' ? 'police' : o.truck ? (o.color % 5 === 4 ? 'bus' : 'truck') : 'car';
      if (H.trafKind) kind = H.trafKind(this, o, kind) || kind;   // F1：这一段把某些车画成别的样子
      const isCop = kind === 'police';
      const g = this.pools[kind].take();
      // 出现时长出来（D5）：远处的车在画面最远端 popInLen 米内从小长到原大；藏着的警车在刚看得见的 popInHidLen 米内长出来
      let s = VIEW.popInLen > 0 ? Math.min(1, (zMax - o.z) / VIEW.popInLen) : 1;
      if (isCop && o.ck === 'hid' && o.st === 'idle' && !o.revealed && VIEW.popInHidLen > 0) s = Math.min(s, (o.visD - (o.z - camZ)) / VIEW.popInHidLen);
      s = Math.max(0.02, Math.min(1, s)); s = s * s * (3 - 2 * s);
      g.scale.set(s, s, s);
      g.position.set(this.X(Drive.ox(o)), 0, -o.z);
      // D8：关卡指定的慢车往右拐进小区门口时车头朝右偏
      const turning = o.script && o.script.t0 !== null && !o.script.gone && !(o.fei && (o.st !== 'idle' || (G.fei && (G.fei.side || G.fei.spot)) /* FIX8：并排等红灯、草垛后面也不斜 */));   // L2：老费开起来以后车头不斜着
      g.rotation.set(0, o.kind === 'onc' ? Math.PI : turning ? -0.55 : 0, 0);
      const body = g.userData.body.material.uniforms.uPaint;
      if (isCop) body.value = COL.police;
      else if (o.truck) body.value = COL['truck' + (o.color % 5)];
      else if (o.kind === 'onc') body.value = COL['onc' + (o.color % 5)];
      else if (o.kind === 'broken') body.value = COL.broken;
      else body.value = COL['car' + (o.color % 6)];
      const lamps = g.userData.lamps;
      if (lamps) {
        if (isCop) {   // 警灯：亮起时红蓝交替（按模拟时间，截图可复现）
          const ph = Math.floor(t / 0.14) % 2;
          lamps[0].material.uniforms.uPaint.value = o.lights ? (ph ? COL.barRed : COL.barBlue) : COL.barOff;
          lamps[1].material.uniforms.uPaint.value = o.lights ? (ph ? COL.barBlue : COL.barRed) : COL.barOff;
        } else {      // 故障车打双闪
          const hz = o.kind === 'broken' && Math.floor(t / 0.35) % 2 === 0;
          const a = o.a2, bl = a && a.sig && Math.floor(t / 0.22) % 2 === 0 ? (o.kind === 'onc' ? -a.sig : a.sig) : 0;   // AI2：打灯（换道那一侧闪黄）、刹车灯（两侧亮红）
          lamps.forEach((l, i) => { l.material.uniforms.uPaint.value = hz || (bl && (i ? 1 : -1) === bl) ? COL.hazardOn : a && a.brk ? COL.barRed : COL.tailLight; const on = (a && a.brk) || (bl && (i ? 1 : -1) === bl), sy = on ? 1.9 : 1; l.scale.set(1, sy, 1); l.position.y = (o.truck ? 0.95 : 0.8) * (1 - sy); });   // AI2：亮着的灯放大一倍，远处也看得出
        }
      }
    }
    // D10a：收费站的杆（抬起 0.6 秒、落下 gateFall 秒；撞断的耷拉着）、老费的标记
    if (this.gates) for (const g of this.gates) {
      const r = G.toll.lanes[g.L]; let a;
      if (r.broken) a = -0.3;
      else if (r.gate === 'up') a = r.allow && r.upT !== null ? Math.min(1, (t - r.upT) / 0.6) : 1;
      else if (r.gate === 'fall') a = Math.max(0, 1 - (t - r.rearT - r.lag) / C.toll.gateFall);
      else a = 0;
      g.m.rotation.z = -a * 1.4;
    }
    if (this.feiMark) {
      const u = G.fei.u, hid = u.st === 'idle' && !u.revealed && u.z - camZ > u.visD, vis = !hid && u.z > zMin - 10 && u.z < zMax;
      this.feiMark.visible = vis;
      if (vis) this.feiMark.position.set(this.X(Drive.ox(u)), 2.05, -u.z);
    }
    for (const pk of this.parked || []) {   // D8：小区路边停着的车（只是画面，规则里这一段没有应急车道）
      if (pk.z < zMin - 10 || pk.z > zMax) continue;
      const g = this.pools.car.take();
      g.scale.set(1, 1, 1); g.position.set(this.X(pk.x), pk.y || 0, -pk.z); g.rotation.set(0, 0, 0);   // FIX5：pk.y = 停在高出路面的水泥地上
      g.userData.body.material.uniforms.uPaint.value = COL['car' + pk.color];
      if (g.userData.lamps) for (const l of g.userData.lamps) { l.material.uniforms.uPaint.value = COL.tailLight; l.scale.y = 1; l.position.y = 0; }
    }
    for (const it of G.W.inters) {   // 路口横向车
      if (camZ > it.z + 40 || zMax < it.z) continue;
      for (const cr of Drive.crossCars(it, t)) {
        const g = this.pools.cross.take();
        g.position.set(this.X(cr.x), 0, -cr.zc);
        g.rotation.set(0, cr.dir > 0 ? -Math.PI / 2 : Math.PI / 2, 0);
        g.userData.body.material.uniforms.uPaint.value = COL.cross;
      }
    }
    for (const k in this.pools) this.pools[k].end();
    if (H.update) H.update(this, G, camZ, pv);   // F1：这一段自己的每帧画面
    // 玩家
    const p = G.cars[this.seat || 0], P = this.player;   // MP：多人里是「我的座位」那辆（View 每帧设 seat；单人一直是 0）
    if (H.player) H.player(this, G, pv); else   // F1：这一段自己摆玩家的车（例如第 7 段掉零件）
    this.factory.setDamage(P, Drive.dmgLevel(p));
    P.position.set(pv.x, 0, -pv.z);
    P.rotation.set(0, pv.yaw, pv.roll || 0);
    P.visible = !pv.blink;
    const hz = (p.pull > 0 || pv.hazard) && Math.floor(t / 0.3) % 2 === 0;
    for (const l of P.userData.lamps) l.material.uniforms.uPaint.value = hz ? COL.hazardOn : COL.tailLight;
  }
}
