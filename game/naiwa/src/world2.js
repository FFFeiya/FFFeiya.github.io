// 剧情第 2 段「盯上」的画面：车灯、收费站、老费、路牌、服务区。只读模拟状态，不改规则。夜色在 level2.js 的 view.driveInk。
// 接在关卡框架上的是文件末尾的 WORLD（world.js / view.js 调）。
import * as THREE from 'three';
import { Builder } from './geom.js';
import { VIEW, Z, COL } from './viewconfig.js';
import { K, text } from './textures.js';
import { Scenery2, rail, noTree } from './scenery2.js';
import { Glow } from './glow.js';
import { figure } from './figures.js';

const MAXQ = 900;      // 灯光网格最多多少个四边形
const WARM = '#e8cf94'; // 地上的光
const ARM = 3.1;       // 杆长（米）
const ROOF_A = 0.14;   // 杆压在车顶上时抬着多少（弧度）

// 杆压到车顶的时刻：规则在杆开始落、车身还在下面时判「砸车顶」，0.22 秒后画面上压到车顶
const contactT = (r) => r.t + 0.22;

export class World2 {
  constructor(view) {
    this.view = view; this.grp = null; this.signs = [];
  }

  // ---------------- 静态 ----------------
  build(w, G, { sb, tb, atlas }) {
    if (this.view.camera && this.view.camera.far < 470) { this.view.camera.far = 470; this.view.camera.updateProjectionMatrix(); }   // 远处的城市在 440 米（world.js 的 300 米只管车）
    const C = w.C, RH = w.RH, X = (l) => w.X(l);
    const box = (x, y, z, sx, sy, sz, zone, col, skip) => sb.box(x, y, -z, sx, sy, sz, zone, col, skip);
    if (!this.glow) this.glow = new Glow(w.ink, 2200, { base: '#28304a' });
    this.glow.clear();
    const pool = (x, z, rx, rz) => {   // 地上一片光：网点，中间密、往外稀
      this.glow.pool(x, z, rx * 1.15, rz * 1.15, WARM, 0.4, 0.02);
    };
    // 路灯下面的光（位置和 world.js 的路灯同一套算法：快速路每 48 米一根，两侧错开）
    const zEnd = C.trackLen + w.level.dropOffLen;
    for (let z = 10; z < zEnd - 10; z += 16) for (const s of [-1, 1]) {
      const zz = z + (s > 0 ? 8 : 0);
      if (Math.round(z / 16) % 3 !== 0) continue;   // 整段都亮
      pool(s * (RH - 3.6), zz, 5, 8);
      box(s * (RH + 1.2 - 3.0), 9.78, zz, 0.9, 0.1, 0.4, Z.signal, COL.lampWarm);
    }
    this.signs = [];
    this.sc = new Scenery2(); this.sc.build(w, G, this);
    this._toll(w, G, { sb, tb, atlas, box, pool, X });
    this._signs(w, { tb, atlas, box });
    this._service(w, { sb, tb, atlas, box, pool });
    for (let z = 2712; z < 3490; z += 24) {   // 施工路段：路边一排锥桶
      const x = RH + 0.15;
      box(x, 0.3, z, 0.5, 0.06, 0.5, Z.black, COL.black);
      box(x, 0.62, z, 0.3, 0.6, 0.3, Z.mark, COL.signOrange);
      box(x, 0.68, z, 0.32, 0.14, 0.32, Z.mark, COL.signWhite);
    }
  }

  // 看得清的牌：自己一张贴图（两种颜色，带缩小贴图，远处由显卡平均以后再归到底色 / 字色），不上网点、字边不描线
  // 公共图集是最近点采样 + 网点，远了就糊
  _clear(x, y, z, W, H, bg, fg, rows, px = 64) {
    const c = document.createElement('canvas'), cw = c.width = Math.round(W * px), ch = c.height = Math.round(H * px), g = c.getContext('2d');
    g.fillStyle = '#000000'; g.fillRect(0, 0, cw, ch);
    g.strokeStyle = '#ffffff'; g.lineWidth = ch * 0.03; g.strokeRect(ch * 0.04, ch * 0.04, cw - ch * 0.08, ch - ch * 0.08);
    rows.forEach(([s, cy, size]) => text(g, s, cw / 2, ch * cy, ch * size, '#ffffff', cw * 0.92, '900'));
    const t = new THREE.CanvasTexture(c);
    t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.colorSpace = THREE.NoColorSpace;
    const b = new Builder();
    b.quad([x - W / 2, y - H / 2, z], [x + W / 2, y - H / 2, z], [x + W / 2, y + H / 2, z], [x - W / 2, y + H / 2, z], Z.signFace, bg, [0, 0, 1, 0, 1, 1, 0, 1]);
    this.signs.push({ z: -z, geo: b.build(), map: t, keys: [{ rgb: '#000000', zone: Z.signFace, col: bg }, { rgb: '#ffffff', zone: Z.signFace, col: fg }] });
  }

  _toll(w, G, { sb, tb, atlas, box, pool, X }) {
    if (!G.toll) return;
    this.seats = [];
    const tz = G.toll.z, xa = X(0.9), xb = X(4.3), xc = (xa + xb) / 2;
    for (const ix of [1.5, 2.5, 3.5]) {
      const x = X(ix);
      box(x, 0.12, tz - 6, 0.9, 0.24, 22, Z.concrete, COL.concrete);
      for (let k = 0; k < 4; k++) box(x, 0.5, tz - 16.4 + k * 0.5, 0.9, 0.75, 0.25, Z.mark, k % 2 ? COL.signBlack : COL.markYellow);   // 岛头的黄黑防撞墩
      box(x, 3.4, tz + 3, 0.3, 6.8, 0.3, Z.metal, COL.metal);
      if (ix > 1.5) {   // 收费亭：下半截墙、一圈亮着的窗、顶；里面坐着一个收费员（奶蛙）
        const bz = tz - 8.5;
        box(x, 0.75, bz, 0.8, 1.1, 2.6, Z.metal, COL.metal);
        box(x, 1.75, bz + 0.75, 0.74, 0.9, 1.0, Z.signal, COL.lampWarm);   // 亭子后半截：亮着的里墙；前半截空着，收费员坐在里面
        box(x + 0.36, 1.75, bz - 0.5, 0.04, 0.9, 1.5, Z.signal, COL.lampWarm); box(x, 1.31, bz - 0.5, 0.74, 0.03, 1.5, Z.trim, COL.trim);
        this.seats.push([x, 1.32, bz - 0.55]);
        for (const d of [-1.27, 0, 1.27]) for (const s of [-0.39, 0.39]) box(x + s, 1.75, bz + d, 0.08, 0.9, 0.08, Z.black, COL.black);
        box(x, 2.28, bz, 1.0, 0.18, 2.9, Z.concrete, COL.signBlue);
      }
    }
    // 顶棚、绿底站名、两条灯管、每条道上面「人工」两个字
    box(xc, 6.9, tz + 1, xb - xa, 0.7, 14, Z.concrete, COL.concrete);
    box(xc, 8.2, tz - 6.05, xb - xa + 0.6, 3.1, 0.3, Z.signFace, COL.signGreen);
    for (const lx of [X(2), X(3)]) box(lx, 6.5, tz - 1, 0.5, 0.08, 9, Z.signal, COL.lampWarm);
    pool(X(2.5), tz - 2, 7, 14);
    this._clear(xc, 8.2, -(tz - 6.05) + 0.2, 11.6, 2.9, COL.signGreen, COL.signWhite, [['奶州北收费站', 0.52, 0.66]]);
    for (const L of Object.keys(G.toll.lanes)) this._clear(X(+L) - 0.75, 5.9, -(tz - 6.1) + 0.1, 1.7, 0.65, COL.signBlue, COL.signWhite, [['人工', 0.54, 0.8]], 96);
    box(X(3.5), 1.2, tz + 6, 0.1, 2.0, 0.1, Z.metal, COL.metal);
    this._clear(X(3.5), 2.0, -(tz + 6) + 0.07, 1.5, 0.95, COL.markYellow, COL.signBlack, [['停车检查', 0.54, 0.4]], 128);
  }

  // 绿底大牌（门架）：离服务区多远、前面施工
  _signs(w, { tb, atlas, box }) {
    const px = w.RH + 4.2, H = 7.6;   // 柱子放在路肩外侧：警车停在 x = 10.9
    const list = [[520, '夜间高速', '服务区 5 公里'], [1700, '服务区', '3.8 公里'], [2560, '前方施工', '减速慢行'], [3800, '服务区', '1.7 公里'], [5020, '服务区', '500 米'], [5200, '服务区', '入口 ↗']];
    list.forEach(([z, a, b], i) => {   // i === 2 是黄底的施工牌
      const warn = i === 2;
      for (const s of [-1, 1]) box(s * px, H / 2, z, 0.45, H, 0.45, Z.metal, COL.metal);
      box(0, H + 0.2, z, px * 2 + 0.4, 0.4, 0.4, Z.metal, COL.metal);
      box(1.7, H + 2.1, z + 0.15, 9.4, 4.1, 0.2, Z.metal, COL.metal);
      this._clear(1.7, H + 2.1, -z + 0.06, 9.2, 3.9, warn ? COL.markYellow : COL.signGreen, warn ? COL.signBlack : COL.signWhite, [[a, 0.34, 0.42], [b, 0.74, 0.32]]);
    });
  }

  // 服务区：正前方超市（亮着的橱窗）、停车位，右边加油站，入口立牌
  _service(w, { sb, tb, atlas, box, pool }) {
    const zf = w.C.trackLen, RH = w.RH, z0 = zf + w.level.dropOffLen + 8;
    box(0, 3.6, z0 + 8, 64, 7.2, 16, Z.wall, COL.wall0);
    box(0, 7.4, z0 + 8, 66, 0.5, 18, Z.concrete, COL.concrete);
    for (let x = -28; x <= 28; x += 7) { box(x, 1.9, z0 - 0.03, 5.6, 3.0, 0.1, Z.signal, COL.lampWarm); box(x, 1.9, z0 - 0.1, 0.16, 3.0, 0.1, Z.black, COL.black); }
    box(0, 4.0, z0 - 1.6, 64, 0.35, 3.2, Z.concrete, COL.signRed);
    this._clear(2, 9.8, -(z0 - 0.1), 20, 4.6, COL.signRed, COL.signWhite, [['服务区', 0.36, 0.5], ['超市　热水　泡面', 0.78, 0.26]], 40);
    sb.flat(-60, 60, -(z0 - 2), -(zf + 2), 0.008, Z.road, COL.roadEmerg);
    for (let x = -18; x <= 18; x += 3.2) sb.flat(x - 0.07, x + 0.07, -(z0 - 3), -(z0 - 9), 0.02, Z.mark, COL.markWhite);
    pool(0, z0 - 14, 22, 12);
    const gx = RH + 13, gz = zf - 28;   // 加油站
    box(gx, 5.4, gz, 13, 0.8, 24, Z.concrete, COL.signRed);
    box(gx, 4.95, gz, 10, 0.1, 18, Z.signal, COL.lampWarm);
    for (const s of [-1, 1]) for (const d of [-8, 8]) box(gx + s * 3, 2.5, gz + d, 0.4, 5, 0.4, Z.metal, COL.metal);
    for (const d of [-6, 0, 6]) { box(gx, 0.9, gz + d, 0.8, 1.6, 0.6, Z.trim, COL.signWhite); box(gx, 1.3, gz + d, 0.84, 0.4, 0.64, Z.mark, COL.signBlue); }
    this._clear(gx, 7.0, -(gz - 12.1), 9, 2.4, COL.signRed, COL.signWhite, [['加油站', 0.52, 0.66]]);
    const sx = RH + 4.4, pz = zf - 34;   // 入口立牌
    box(sx, 2.15, pz, 0.3, 4.3, 0.3, Z.metal, COL.metal);
    box(sx, 6.4, pz + 0.12, 3.3, 4.1, 0.15, Z.metal, COL.metal);
    this._clear(sx, 6.4, -pz + 0.06, 3.1, 3.9, COL.signBlue, COL.signWhite, [['P', 0.27, 0.36], ['服务区', 0.62, 0.22], ['入口', 0.84, 0.18]], 96);
  }

  // ---------------- 会动的 ----------------
  dynamic(w, G, grp) {
    const ink = w.ink, mesh = (b, opt) => { const m = new THREE.Mesh(b.build(), ink.material(Object.assign({ paint: COL.signRed }, opt))); m.frustumCulled = false; grp.add(m); return m; };
    for (const s of this.signs) { const m = new THREE.Mesh(s.geo, ink.material({ obj: 1, map: s.map, keys: s.keys, clip: true })); m.frustumCulled = false; m.userData.map = s.map; s.m = m; grp.add(m); }
    this.sc.dynamic(w, G, grp);
    this.gates = []; this.fig = null; this.cap = null; this.torch = null;
    const arm = (len) => {   // 红白相间的杆（朝 -X 伸出去）
      const b = new Builder();
      for (let i = 0, n = Math.round(len / 0.5); i < n; i++) b.box(-(i + 0.5) * len / n, 0, 0, len / n, 0.2, 0.14, Z.signal, i % 2 ? COL.signWhite : COL.signRed);
      return b;
    };
    if (G.toll) for (const L of Object.keys(G.toll.lanes)) {
      const x = w.X(+L + 0.5) - 0.4, z = -G.toll.z;
      const h = new Builder(); h.box(x + 0.25, 0.6, z, 0.45, 1.2, 0.45, Z.mark, COL.markYellow); mesh(h);
      const full = mesh(arm(ARM)), stump = mesh(arm(0.5)), piece = mesh(arm(ARM - 0.5));
      for (const m of [full, stump]) m.position.set(x, 1.1, z);
      const lb = new Builder(); lb.discZ(w.X(+L) + 0.75, 5.9, z + 6.25, 0.36, Z.signal, -1);   // 道上面的红 / 绿灯：杆抬着是绿
      this.gates.push({ L: +L, x, full, stump, piece, lamp: mesh(lb, { paint: COL.lampRedOn, clip: true }) });
    }
    if (G.fei) {
      const c = new Builder();   // 车顶的警帽：帽墙、金色帽箍、宽大的帽顶、前檐、后面对着镜头的帽徽
      c.cylY(0, 0.0, 0, 0.5, 0.26, Z.paint, COL.policeStripe, 12);
      c.cylY(0, 0.2, 0, 0.53, 0.08, Z.signal, COL.markYellow, 12);
      c.cylY(0, 0.28, 0, 0.78, 0.2, Z.signal, COL.signBlue, 12);
      c.box(0, 0.06, -0.55, 0.8, 0.06, 0.5, Z.black, COL.black);
      c.discZ(0, 0.3, 0.8, 0.22, Z.signal, COL.markYellow, 10);
      this.cap = mesh(c);
      this.kit = this.sc.feiKit(w, grp);
      this.fig = new THREE.Group(); grp.add(this.fig);   // 站在收费岛上的老费（过场图里同一个模型，右手平举手电）
      figure(ink, 'laofei_torch.glb', COL.frogDeep2, 1.75).then((m) => { if (m) { m.position.y = 0.24; m.rotation.y = -0.6; this.fig.add(m); } });
      const t = new Builder(); t.quad([0, -0.05, 0], [0, 0.05, 0], [-1, 0.42, 0], [-1, -0.42, 0], Z.signal, COL.lampWarm);
      this.torch = mesh(t);
    }
    // 收费亭里的收费员、服务区门口的人：真模型，身体颜色不同
    const put = (file, col, h, x, y, z, yaw) => figure(ink, file, col, h).then((m) => { if (m) { m.position.set(x, y, -z); m.rotation.y = yaw; m.userData.z = z; this.people.push(m); grp.add(m); } });
    this.people = [];
    for (const [i, [x, y, z]] of (this.seats || []).entries()) put('naiwa_sit.glb', [COL.frog, COL.frogDeep2][i % 2], 1.0, x - 0.02, y - 0.42, z + 0.1, -0.35);
    const zs = w.C.trackLen + w.level.dropOffLen;
    for (const [f, c, x, z, yaw] of [['naiwa_walk.glb', COL.cross, -5.5, 3.2, 0.5], ['naiwa_walk.glb', COL.tree1, 5.6, 2.4, -0.7], ['naiwa_led.glb', COL.truck1, 9.6, 3.6, 0.2], ['naiwa_sit.glb', COL.markYellow, -16, 2.6, 0.2]]) put(f, c, f === 'naiwa_sit.glb' ? 1.1 : 1.65, x, f === 'naiwa_sit.glb' ? 0.9 : 0.02, zs + z, yaw);
    this.glow.keep();
    const g = this.lg = new THREE.BufferGeometry();   // 灯光：一个动态网格，每帧重写
    this.lp = new Float32Array(MAXQ * 18); this.ln = new Float32Array(MAXQ * 18); this.lz = new Float32Array(MAXQ * 12);
    for (const [k, a, n] of [['position', this.lp, 3], ['normal', this.ln, 3], ['uv', new Float32Array(MAXQ * 12), 2], ['zc', this.lz, 2]]) g.setAttribute(k, new THREE.BufferAttribute(a, n).setUsage(THREE.DynamicDrawUsage));
    const m = new THREE.Mesh(g, ink.material({ obj: 1 })); m.frustumCulled = false; grp.add(m);
  }

  _q(v, n, zone, col) {   // v：四个点 12 个数
    if (this.n >= MAXQ) return;
    const o = this.n * 18, I = [0, 1, 2, 0, 2, 3], oz = this.n * 12;
    for (let k = 0; k < 6; k++) {
      for (let j = 0; j < 3; j++) { this.lp[o + k * 3 + j] = v[I[k] * 3 + j]; this.ln[o + k * 3 + j] = n[j]; }
      this.lz[oz + k * 2] = zone; this.lz[oz + k * 2 + 1] = col;
    }
    this.n++;
  }
  // 车头前面地上的光：dir = 1 往前进方向照，-1 朝镜头照（对向车）
  _beam(x, z, dir, w0, w1, len) {
    this.glow.beam(x, z, w0, w1, dir * len, WARM, 0.5);
  }
  _lamp(x, off, y, z, hw, hh, col) {
    for (const s of [-1, 1]) this._lamp1(x + s * off, y, z, hw, hh, col);
  }
  _lamp1(c, y, z, hw, hh, col) { this._q([c - hw, y - hh, z, c + hw, y - hh, z, c + hw, y + hh, z, c - hw, y + hh, z], [0, 0, 1], Z.signal, col); }

  // ---------------- 每帧 ----------------
  update(w, G, camZ, pv) {
    const C = w.C, t = G.t, p = G.cars[0], X = (l) => w.X(l);
    this.sc.update(w, G, camZ);
    for (const s of this.signs) s.m.visible = s.z > camZ - 5 && s.z < camZ + VIEW.drawAhead + 80;
    this._gates(w, G, pv);
    const F = G.fei;
    if (F && this.cap) {
      const u = F.u, hid = u.st === 'idle' && !u.revealed && u.z - camZ > u.visD, vis = !hid && u.z > camZ - 40 && u.z < camZ + VIEW.drawAhead;
      this.cap.visible = vis; this.kit.visible = vis;
      if (vis) this.kit.position.set(X(Drive.ox(u)), 0, -u.z);
      if (vis) {   // 远处的帽子画大一点（停在路肩上时认得出）
        const s = 1 + 1.6 * Math.max(0, Math.min(1, (u.z - p.z - 15) / 55));
        this.cap.scale.set(s, s, s); this.cap.position.set(X(Drive.ox(u)), 1.55, -(u.z - 0.75));
      }
      const r0 = p.tollRes, sweep = !!r0 && r0.seen && t - r0.t < 0.6;   // 冲杆被看见：手电扫一下，他就上车了
      const here = !!G.toll && (p.tollDone ? !r0 && !!p.tollPend || sweep : !(p.tollPaid)), lr = here && !p.tollDone ? G.toll.lanes[p.lane] : null;
      const fx = X((p.lane === 2 ? 2 : 3) + 0.5), fz = G.toll ? G.toll.z - 1.7 : 0;
      this.fig.visible = here; this.fig.position.set(fx - 0.05, 0, -fz);
      const shine = here && lr && lr.svc === p && lr.svcLeft <= C.toll.feiLook;   // 交费的最后 feiLook 秒：照脸
      this.torch.visible = !!shine || sweep;
      if (sweep) { this.torch.position.set(fx - 0.35, 1.3, -fz + 0.05); this.torch.rotation.y = Math.atan2(fz - pv.z, fx - 0.35 - pv.x); this.torch.scale.set(Math.hypot(fx - 0.35 - pv.x, pv.z - fz), 1, 1); } else this.torch.rotation.y = 0;
      if (shine) { const tx = pv.x - (fx - 0.35), tz = fz - (pv.z + 0.6); this.torch.position.set(fx - 0.35, 1.3, -fz + 0.05); this.torch.rotation.y = Math.atan2(tz, -tx); this.torch.scale.set(Math.max(0.3, Math.hypot(tx, tz)), 1, 1); }   // 照着玩家的前挡风
    }
    // ---- 灯光网格 ----
    this.n = 0; this.glow.begin();
    for (const m of this.people) m.visible = m.userData.z > camZ - 2 && m.userData.z < camZ + 80;
    const zMin = camZ - 10, zMax = camZ + VIEW.drawAhead - (VIEW.popInLen || 0);
    const frame = Drive.dmgLevel(p) >= 5;
    this._beam(pv.x, pv.z + 2.3, 1, 1.0, 3.4, frame ? 14 : 30);
    if (!frame) this._lamp(pv.x, C.carW / 2 - 0.24, 0.8, -pv.z + C.carLen / 2 + 0.075, 0.2, 0.09, COL.tailLight);
    for (const o of G.traf) {
      if (o.z < zMin || o.z > zMax) continue;
      const x = X(Drive.ox(o)), hl = (o.truck ? C.truckLen : C.carLen) / 2, W = (o.truck ? C.truckW : C.carW) / 2 - 0.26, y = o.truck ? 0.85 : 0.8;
      if (o.kind === 'police' && o.st === 'idle') {   // 停着的警车：只有尾灯一点红，走近了才看见
        if (!(o.ck === 'hid' && !o.revealed && o.z - camZ > o.visD)) this._lamp(x, W, 0.8, -o.z + hl + 0.08, 0.14, 0.06, COL.tailLight);
      } else if (o.kind === 'onc') {
        this._beam(x, o.z - hl, -1, 0.8, 2.0, 15);
        this._lamp(x, W, y, -o.z + hl + 0.1, 0.3, 0.2, COL.headLight);
      } else if (o.kind !== 'broken') {
        const a = o.a2, sig = a && a.sig && Math.floor(t / 0.22) % 2 === 0 ? a.sig : 0, br = !!(a && a.brk);   // ai2 的转向灯、刹车灯：这里的尾灯正好盖住 world.js 那两块，由这里画
        for (const e of [-1, 1]) this._lamp1(x + e * W, y, -o.z + hl + 0.09, 0.25, sig === e || br ? 0.2 : 0.12, sig === e ? COL.hazardOn : br ? COL.barRed : COL.tailLight);
        this._beam(x, o.z + hl, 1, 0.8, 1.6, 10);
      }
    }
    const g = this.lg;
    this.glow.end();
    g.setDrawRange(0, this.n * 6);
    for (const k of ['position', 'normal', 'zc']) { const a = g.getAttribute(k); a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 6 * a.itemSize); a.needsUpdate = true; }
    if (C.trackLen - camZ < VIEW.drawAhead) {   // 服务区停着的车
      const zs = C.trackLen + w.level.dropOffLen + 2;
      for (const [x, c] of [[-16.4, 2], [-13.2, 0], [-6.8, 4], [12.4, 1], [15.6, 3]]) this._park(w, 'car', x, zs - 0.4, COL['car' + c]);   // 正面车位（和地上的线对齐）
      for (const [z, c, k] of [[5409.7, 1, 'car'], [5413.1, 5, 'car'], [5419.9, 3, 'car'], [5426.7, 0, 'car'], [5433.5, 2, 'car']]) this._park(w, k, 38.5, z, COL['car' + c], Math.PI / 2);
      for (const [z, c] of [[5411, 1], [5424, 3], [5437, 2]]) this._park(w, 'truck', 54, z, COL['truck' + c], Math.PI / 2);
      if (G.fei && p.finished) this._park(w, 'police', 5.8, zs - 0.4, COL.police);   // 老费的警车：和卡上写的一样，隔两个车位停着
      this._park(w, 'truck', -24, zs - 4, COL.truck1); this._park(w, 'bus', -32, zs - 5, COL.truck4);
      for (const k of ['car', 'truck', 'bus', 'police']) w.pools[k].end();
    }
  }
  _park(w, kind, x, z, col, yaw = 0) {
    const g = w.pools[kind].take(); g.scale.set(1, 1, 1); g.position.set(x, 0, -z); g.rotation.set(0, yaw, 0);
    g.userData.body.material.uniforms.uPaint.value = col;
    if (g.userData.lamps) for (const l of g.userData.lamps) { l.material.uniforms.uPaint.value = COL.tailLight; l.scale.y = 1; l.position.y = 0; }
  }

  // 杆：抬 0.6 秒、落 gateFall 秒。砸车顶：落到车顶就压住、弹两下、车尾过了再落到底；撞断：根上剩一截，其余的飞出去
  _gates(w, G, pv) {
    if (!G.toll) return;
    const C = w.C, t = G.t, r = G.cars[0].tollRes, zg = G.toll.z;
    for (const g of this.gates) {
      const L = G.toll.lanes[g.L]; let a;
      if (L.gate === 'up') a = L.allow && L.upT !== null ? Math.min(1, (t - L.upT) / 0.6) : 1;
      else if (L.gate === 'fall') a = Math.max(0, 1 - (t - L.rearT - L.lag) / C.toll.gateFall);
      else a = 0;
      let ang = a * 1.4;
      if (r && r.what === 'brush' && r.lane === g.L && !(L.allow && L.upT > r.t)) {   // 到下一次抬杆之前都按这个画
        const k = t - contactT(r), under = pv.z - C.carLen / 2 < zg;
        if (k < 0) ang = 1.4 + (ROOF_A - 1.4) * Math.min(1, (t - r.t) / 0.22);
        else if (under) ang = ROOF_A + (k < 0.6 ? 0.28 * Math.abs(Math.sin(k * 15)) * (1 - k / 0.6) : 0);
        else ang = Math.max(0, ROOF_A - (t - r.t - 1.2) * 0.5);
      }
      g.full.visible = !L.broken; g.stump.visible = !!L.broken; g.piece.visible = !!L.broken;
      g.full.rotation.z = -ang;
      g.lamp.material.uniforms.uPaint.value = !L.broken && L.gate === 'up' ? COL.lampGrnOn : COL.lampRedOn;
      if (L.broken) {   // 飞出去的那一截：往前上方翻几圈，掉在前面的路上
        const s = r && r.what === 'smash' ? Math.max(0, t - r.t) : 9, T = 1.3, u = Math.min(1, s / T), k = u * T;
        g.stump.rotation.z = -0.25;
        g.piece.position.set(g.x - 0.5 + u * 0.9, Math.max(0.12, 1.1 + 7 * k - 6.1 * k * k), -(zg + u * 17));
        g.piece.rotation.set(u * 9.4, u * 0.8, u < 1 ? u * 7 : 0);
      }
    }
  }
}

// 关卡框架（notes/framework.md 第 3 节）
let deco = null;
export const WORLD = {
  colors: { lampWarm: '#ffe6a3', beam: '#71705f', winCool: '#cfe0f2', lampDim: '#b59a5e', roofTile: '#7c6a62', field: '#8a7f66', dirt: '#9a8468', patch: '#5c626b', farCity: '#39425e', farWin: '#e6c77e', frogDeep2: '#d9a12c', vill2: '#8d877f', hoop2: '#b7b49a', hoopLit2: '#d9c48a' },   // 亮着的灯 / 橱窗；车灯、路灯照亮的那一片路面
  ownToll: true,                                      // world.js 不画它那套简单收费站、杆、黄方块
  airport: false,
  rail,                                               // 右边护栏断开的地方（匝道、服务区）
  // 高杆广告牌：加油站那块写离服务区加油站还有多远（越开越近；原来 12 块都是「前方 2 公里」）
  adText(n, z) { if (n % 4) return null; const d = CONFIG.trackLen - 28 - z; return ['加油站', d >= 1000 ? '前方 ' + (d / 1000).toFixed(1) + ' 公里' : '前方 ' + Math.round(d / 100) * 100 + ' 米']; },
  noTree,                                             // world.js 不种树的地方
  init(world, view) { deco = new World2(view); },
  build(world, G, kit) {
    if (deco.grp) { world.scene.remove(deco.grp); deco.grp.traverse((o) => { if (o.geometry && !o.userData.shared) o.geometry.dispose(); if (o.userData.map) o.userData.map.dispose(); }); }
    deco.build(world, G, kit);
    deco.grp = new THREE.Group(); deco.dynamic(world, G, deco.grp); world.scene.add(deco.grp);
  },
  update(world, G, camZ, pv) { if (deco.lg) deco.update(world, G, camZ, pv); },
};
