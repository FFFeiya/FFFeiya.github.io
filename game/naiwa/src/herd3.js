// 赶鹅过路的画面（第 3 段；规则是 logic.js「赶鹅过路」那一块，这里只读不改）：
//   每只鹅、赶鹅的人此刻在哪、朝哪、什么姿势（herdLayout，位置全部从规则的钟 tau 算出来）；
//   造型用第一段的角色流程做的（models/looks/ 的 goose_* / gosling / herder_*，脚本 art/story_goose/tools/herd.py）；
//   鹅圈、塘口、路上的脚印（herdStatic）；扎进鹅群时飞起来的毛；右上角小画面用的平面画法（herdDraw2D）。
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { VIEW, Z, COL } from './viewconfig.js';
import { MARK, makeVcol, constZC } from './cockpit.js';
import { fetchBytes } from './loader.js';

export const HERD_COLORS = { hdBody: '#b9b24a', hdHat: '#d9c07a', hdApron: '#3f5f8a', hdPole: '#c9a75a', gosling: '#f2d95c' };   // 颜色表上限 128，只加这五个；别的取表里最近的
// 要载入的造型：写全名（带 .glb），打静态包的工具按名字带文件
export const HERD_GLB = ['goose_walk1.glb', 'goose_walk2.glb', 'goose_look.glb', 'goose_hiss.glb', 'goose_flap.glb', 'goose_lead.glb', 'gosling.glb', 'herder_stand.glb', 'herder_stop.glb', 'herder_shoo.glb', 'herder_walk.glb'];
const GOOSE_S = 1.25, LEAD_S = 1.25, GOSLING_S = 1.3, HERDER_S = 1.9;   // 造型的单位是「身高 = 1」；放到路上的大小（米）
const h01 = (a, b, c) => Drive.hash01(a, b, c);

// ---- 位置：全部由 g.tau（鹅群自己的钟）和规则里的数算出来；x 是车道单位，z 是沿路米数 ----
// 返回 [{ k: 'goose' | 'lead' | 'gosling' | 'herder', x, z, yaw, pose, y, id }]；yaw 0 = 面朝来车（玩家这一头），-π/2 = 朝左（往塘那边走）
export function herdLayout(g, t, px) {
  const h = g.herd, out = [], tau = g.tau === null ? -h.pre - 3 : g.tau, moving = g.st === 'cross' && !(g.frz > 0), LEFT = -Math.PI / 2;
  const scared = g.st === 'cross' && g.frz > 0, burst = g.stuck > 0, crowd = g.st === 'cross' && t - g.peckT < 1.2;
  let id = 0;
  const member = (k, enter, row, gi, j) => {
    const n = id++, jit = h01(n, 7, 1) - 0.5, zr = g.z + 1.0 + row * 1.15 + jit * 0.5;
    let x = h.from - h.w * (tau - enter), z = zr, yaw = LEFT, pose = 'walk', y = 0, onRoad = x <= h.from && x >= h.to;
    if (x > h.from) {   // 还在圈里：朝圈口挤，离得远的在圈里散着
      const back = Math.min(x - h.from, 1.6 + h01(n, 7, 2) * 1.4); x = h.from + 0.25 + back; z = zr + (back > 0.5 ? (h01(n, 7, 3) - 0.5) * 5 * Math.min(1, back / 1.6) : 0);
      if (back > 1.5) { pose = 'look'; yaw = LEFT + (h01(n, 7, 4) - 0.5) * 1.6; }
    } else if (x < h.to) {   // 下了路：走下塘口，漂在水上
      const pd = h.pond || [1.15, 1.5], sx = h.to - pd[0] - h01(n, 8, 1) * pd[1], sz = g.z + 2.5 + (h01(n, 8, 2) - 0.5) * 11, u = Math.min(1, (h.to - x) / Math.max(0.01, h.to - sx));
      x = h.to + (sx - h.to) * u; z = zr + (sz - zr) * u;
      if (u >= 1) { pose = 'look'; y = -0.32; yaw = LEFT + Math.sin(t * 0.4 + n) * 0.9; x += Math.sin(t * 0.5 + n * 1.7) * 0.05; }
      else if (u > 0.55) y = -0.32 * (u - 0.55) / 0.45;
    }
    if (onRoad || x > h.from) {
      if (burst && onRoad && Math.abs(x - px) < 1.1) { pose = 'flap'; y = 0.35 + Math.abs(Math.sin(t * 9 + n)) * 0.7; yaw = Math.sin(t * 6 + n * 2) * 2; x += Math.sin(t * 5 + n) * 0.12; }
      else if (scared && onRoad) { pose = n % 3 === 0 ? 'flap' : 'hiss'; yaw = 0.15 * Math.sin(t * 3 + n); y = pose === 'flap' ? Math.abs(Math.sin(t * 8 + n)) * 0.12 : 0; }
      else if (crowd && onRoad && Math.abs(x - px) < 0.75) { pose = 'hiss'; yaw = (px - x) * 0.5; z = zr - 0.25 - Math.abs(Math.sin(t * 10 + n)) * 0.25; }
      else if (scared) pose = 'look';
    }
    out.push({ k, x, z, yaw, pose, y, id: n, step: moving || x < h.to ? t * 7 + n * 1.9 : n, onRoad });
  };
  h.groups.forEach((q, gi) => {
    for (let j = 0; j < q.n; j++) {
      const small = gi > 0 && j >= q.n - 3;   // 第二拨的最后三只是小鹅
      member(gi === 0 && j === 0 ? 'lead' : small ? 'gosling' : 'goose', q.at + q.dur * (q.n > 1 ? j / (q.n - 1) : 0), (j * 2 + gi) % 3, gi, j);
    }
  });
  // 掉队的那一只
  const s = h.strag ? Drive.herdStrag(h, tau) : null, n = id++;
  let sx = null;
  if (h.strag) {
    if (s) {
      sx = s.x;
      const m = s.mode, o = { k: 'goose', x: s.x, z: g.z + 2.2, yaw: LEFT, pose: 'walk', y: 0, id: n, step: moving ? t * 7 : 0, onRoad: true, strag: m };
      if (m === 'look') { o.pose = 'look'; o.yaw = 0; }
      if (m === 'back') { o.yaw = -LEFT; }
      if (m === 'run') { o.pose = 'flap'; o.step = t * 14; o.y = Math.abs(Math.sin(t * 12)) * 0.1; }
      if (scared && m !== 'run') { o.pose = 'hiss'; o.yaw = 0; }
      out.push(o);
    } else if (tau < h.strag.at) out.push({ k: 'goose', x: h.from + 2.6, z: g.z + 4.6, yaw: 2.2, pose: 'look', y: 0, id: n, step: 0, onRoad: false, strag: 'pen' });   // 还在圈里背对着路
    else out.push({ k: 'goose', x: h.to - 1.9, z: g.z + 6.5, yaw: LEFT, pose: 'look', y: -0.32, id: n, step: 0, onRoad: false });
  }
  // 赶鹅的人：路边等 → 路中间横竿拦车 → 去赶掉队的 → 跟着下塘口
  const H = { k: 'herder', x: h.from + 0.35, z: g.z - 1.6, yaw: LEFT, pose: 'stand', y: 0, id: -1 };
  if (g.st === 'pre' || g.st === 'cross') {
    const u = g.st === 'pre' ? Math.min(1, (t - g.preT) / 1.0) : 1, cx = h.from - 0.05;   // 站在自己这条道右边的路沿上，竿横过这条道（不挡排在最前面那辆车的车头）
    H.x = h.from + 0.35 + (cx - h.from - 0.35) * u; H.z = g.z - 1.6 + 0.3 * u; H.yaw = 0; H.pose = u < 1 ? 'walk' : 'stop';
    if (u < 1) H.yaw = LEFT;
    if (s && (s.mode === 'back' || s.mode === 'run')) { H.pose = 'shoo'; H.x = Math.min(h.from - 0.1, sx + 0.85); H.z = g.z + 1.6; H.yaw = LEFT; }
    else if (s && s.mode === 'look') { H.pose = 'stop'; H.yaw = 0.5; }
    if (scared && H.pose === 'stop') H.yaw = Math.sin(t * 7) * 0.25;   // 被喇叭吵到：朝车晃竿子
  } else if (g.st === 'open') {
    H.pose = 'stand'; H.x = h.from + 0.3; H.z = g.z + 1.2; H.yaw = LEFT;   // 走完了：竿子立起来，退回圈口看着塘（不从正要起步的车前面横穿）
  }
  out.push(H);
  return out;
}

// ---- 造型：和 fix/epilogue 的 cast9.js 同一种读法（身体按顶点色分区，配件按 looks_t.json 的节点名）；鹅合成一块几何，一只鹅一次绘制 ----
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
function nearest(hex) {
  const a = rgb(hex); let best = 0, bd = 1e9;
  for (const [n, c] of Object.entries(VIEW.colors)) { const b = rgb(c), d = (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2; if (d < bd) { bd = d; best = COL[n]; } }
  return best;
}
const ZONE = { ink: Z.ink, dark: Z.black, glow: Z.signal, belly: Z.trim, iris: Z.trim, kiosk: Z.paint };
export class HerdCast {
  constructor(ink) { this.ink = ink; this.tpl = {}; this.ok = false; }
  async load() {
    const J = JSON.parse(new TextDecoder().decode(await fetchBytes('models/looks/looks_t.json'))).looks;
    await Promise.all(HERD_GLB.map(async (file) => {
      const f = file.replace('.glb', ''), L = J[f] || { nodes: {}, bodies: {} }, gl = await new GLTFLoader().parseAsync(await fetchBytes('models/looks/' + file), 'models/looks/');
      const list = [], plain = [], root = new THREE.Group(); gl.scene.updateMatrixWorld(true); gl.scene.traverse((o) => o.isMesh && list.push(o));
      for (const o of list) {
        const geo = o.geometry.clone(); geo.applyMatrix4(o.matrixWorld);
        if (!geo.getAttribute('normal')) geo.computeVertexNormals();
        if (geo.getAttribute('color') && L.bodies[o.name]) {   // 蛙的身体
          const col = nearest(L.bodies[o.name]); makeVcol(geo, 4); constZC(geo, Z.paint, col);
          const keys = [{ rgb: MARK.body, zone: Z.paint, col }, { rgb: MARK.belly, zone: Z.trim, col: COL.wall2 }, { rgb: MARK.hand, zone: Z.metal, col: COL.trunk }, { rgb: MARK.foot, zone: Z.metal, col: COL.trunk },
            { rgb: MARK.iris, zone: Z.trim, col: COL.tree0 }, { rgb: MARK.pupil, zone: Z.ink, col: COL.pupil }, { rgb: MARK.mouth, zone: Z.ink, col: COL.pupil }, { rgb: MARK.tongue, zone: Z.ink, col: COL.pupil }];
          const m = new THREE.Mesh(geo, this.ink.material({ obj: 3, vkeys: keys })); m.frustumCulled = false; root.add(m);
        } else {
          const s = L.nodes[o.name] || ['ink', '#111111'], g2 = geo.index ? geo.toNonIndexed() : geo;
          for (const a of Object.keys(g2.attributes)) if (a !== 'position' && a !== 'normal') g2.deleteAttribute(a);
          constZC(g2, ZONE[s[0]] || Z.paint, nearest(s[1])); plain.push(g2);
        }
      }
      if (plain.length) { const m = new THREE.Mesh(mergeGeometries(plain, false), this.ink.material({ obj: 3 })); m.frustumCulled = false; root.add(m); }
      this.tpl[f] = root;
    }));
    this.ok = true;
  }
  make(f) { const t = this.tpl[f]; return t ? t.clone(true) : new THREE.Group(); }
}

// 一组可以反复取用的造型（每帧 begin → take → end，没取到的藏起来）
class Bank {
  constructor(cast, scene) { this.cast = cast; this.scene = scene; this.list = {}; this.n = {}; }
  begin() { for (const k in this.n) this.n[k] = 0; }
  take(f) { const L = this.list[f] || (this.list[f] = []), i = this.n[f] = (this.n[f] || 0) + 1; if (L.length < i) { const o = this.cast.make(f); this.scene.add(o); L.push(o); } const o = L[i - 1]; o.visible = true; return o; }
  end() { for (const k in this.list) for (let i = this.n[k] || 0; i < this.list[k].length; i++) this.list[k][i].visible = false; }
}

export class Herd3 {
  constructor(world) {
    this.world = world; this.cast = new HerdCast(world.ink); this.bank = new Bank(this.cast, world.dyn); this.feathers = []; this.burstT = -99; this.lastBursts = 0; this.lastSt = '';
    this.ready = this.cast.load().catch((e) => console.warn('鹅和赶鹅人的造型载入失败：' + (e && (e.stack || e.message))));
    const fg = new THREE.PlaneGeometry(0.22, 0.1); constZC(fg, Z.trim, COL.goose); this.fGeo = fg; this.fMat = world.ink.material({ obj: 3 });
  }
  update(G, zMin, zMax) {
    const W = this.world, B = this.bank, t = G.t;
    B.begin();
    for (const g of G.gates || []) {
      if (!g.herd || !this.cast.ok || g.z < zMin - 30 || g.z > zMax) continue;
      this.lastSt = g.st;
      const p = G.cars[0], L = herdLayout(g, t, p.x);
      for (const e of L) {
        const X = W.X(e.x);
        if (e.k === 'herder') {   // 人的位置不跳：朝该去的地方走过去（每秒 3 米），走着的时候用迈步的造型
          const S = this.hp || (this.hp = { x: X, z: e.z, t }), dt = Math.max(0, Math.min(0.2, t - S.t)), dx = X - S.x, dz = e.z - S.z, d = Math.hypot(dx, dz), st = 3 * dt; S.t = t;
          if (d > 6 || d <= st) { S.x = X; S.z = e.z; } else { S.x += dx / d * st; S.z += dz / d * st; }
          const moving = d > 0.3 && d <= 6, pose = moving ? 'walk' : e.pose, o = B.take('herder_' + pose);
          o.scale.setScalar(HERDER_S); o.position.set(S.x, (g.herd.kerb && X > 8.6 ? g.herd.kerb : 0) + (pose === 'walk' ? Math.abs(Math.sin(t * 8)) * 0.04 : 0), -S.z); o.rotation.set(0, moving ? Math.atan2(dx, -dz) : e.yaw, 0); continue;
        }
        const walk = e.pose === 'walk', f = e.k === 'gosling' ? 'gosling' : e.k === 'lead' && walk ? 'goose_lead' : walk ? (Math.sin(e.step) > 0 ? 'goose_walk1' : 'goose_walk2') : 'goose_' + e.pose;
        const o = B.take(f), s = e.k === 'gosling' ? GOSLING_S : e.k === 'lead' ? LEAD_S * 1.0 : GOOSE_S * (0.92 + h01(e.id, 9, 1) * 0.16);
        o.scale.setScalar(s); o.position.set(X, e.y + (g.herd.kerb && e.y === 0 && !e.onRoad ? g.herd.kerb : 0) /* FIX8：路边比路面高 */ + (walk ? Math.abs(Math.sin(e.step)) * 0.03 : 0), -e.z);
        o.rotation.set(0, e.yaw + (walk ? Math.sin(e.step) * 0.1 : 0), walk ? Math.sin(e.step) * 0.09 : e.pose === 'flap' ? Math.sin(t * 16 + e.id) * 0.2 : 0);   // 走起来左右摇
      }
      // 扎进鹅群：飞毛
      if (g.bursts > this.lastBursts) { this.burstT = t; if (W.view && W.view.shake) W.view.shake(0.18, 0.3); if (typeof window !== 'undefined' && window.__fx && window.__fx.bursts) window.__fx.bursts.push({ t0: t, z: p.z + 2.3, x: p.x, h: 1.0, word: '嘎！', seed: g.bursts * 5 + 1 });   /* 扎进去那一下：画面抖一下、一个「嘎！」（和撞车的「咚！」同一种画法） */
        for (let i = 0; i < 26; i++) this.feathers.push({ x: W.X(p.x) + (h01(i, g.bursts, 1) - 0.5) * 2.6, z: g.z + 0.5 + h01(i, g.bursts, 2) * 3, vy: 2.5 + h01(i, g.bursts, 3) * 3.5, vx: (h01(i, g.bursts, 4) - 0.5) * 3, t0: t, ph: i }); }
      this.lastBursts = g.bursts;
    }
    B.end();
    this.feathers = this.feathers.filter((f) => t - f.t0 < 2.6 && t >= f.t0);
    while ((this.fMesh || (this.fMesh = [])).length < this.feathers.length) { const m = new THREE.Mesh(this.fGeo, this.fMat); m.frustumCulled = false; W.dyn.add(m); this.fMesh.push(m); }
    this.fMesh.forEach((m, i) => {
      const f = this.feathers[i]; m.visible = !!f; if (!f) return;
      const a = t - f.t0, y = Math.max(0.05, 0.6 + f.vy * a - 2.4 * a * a + (a > 1 ? Math.sin(a * 5 + f.ph) * 0.1 : 0));
      m.position.set(f.x + f.vx * a * 0.5 + Math.sin(a * 4 + f.ph) * 0.3, y, -f.z - a * 0.4); m.rotation.set(a * 3 + f.ph, a * 2, a * 4 + f.ph);
    });
  }
}

// ---- 不动的景：右边鹅圈（篱笆、圈口、鹅棚、食槽、牌子），左边塘口（斜坡、水、芦苇），路上的脚印，路边的预告牌 ----
export function herdStatic(o) {
  const { sb, board, xL, xR, wz, gz, X, h, len } = o, wood = COL.penWood ?? COL.trunk, K0 = o.K;
  const post = (x, z, hh = 1.0) => sb.box(x, hh / 2, wz(z), 0.12, hh, 0.12, Z.trim, wood);
  const rail = (x0, z0, x1, z1) => { for (const y of [0.42, 0.82]) sb.box((x0 + x1) / 2, y, wz((z0 + z1) / 2), Math.abs(x1 - x0) + 0.08, 0.07, Math.abs(z1 - z0) + 0.08, Z.trim, wood); };
  const px0 = xR + 2.3, px1 = xR + 12.5, pz0 = gz - 8, pz1 = gz + 14, g0 = gz - 0.2, g1 = gz + len + 0.4;   // 鹅圈；圈口对着鹅走的那一条
  sb.flat(px0, px1, wz(pz1), wz(pz0), 0.012, Z.ground, COL.dirt);
  sb.flat(xR, px0, wz(g1 + 0.6), wz(g0 - 0.6), 0.013, Z.ground, COL.dirt);   // 圈口到路边踩出来的土路
  for (let z = pz0; z <= pz1 + 0.01; z += 2) { post(px1, z); if (z < g0 || z > g1) post(px0, z); }
  for (let x = px0; x <= px1 + 0.01; x += 2.04) { post(x, pz0); post(x, pz1); }
  rail(px1, pz0, px1, pz1); rail(px0, pz0, px1, pz0); rail(px0, pz1, px1, pz1); rail(px0, pz0, px0, g0); rail(px0, g1, px0, pz1);
  post(px0, g0, 1.5); post(px0, g1, 1.5);   // 圈口两根高桩
  sb.box(px0 + 0.9, 0.62, wz(g1 + 0.5), 1.9, 0.07, 0.07, Z.trim, wood); sb.box(px0 + 0.9, 0.3, wz(g1 + 0.5), 1.9, 0.07, 0.07, Z.trim, wood);   // 打开的栅栏门
  // 鹅棚：三面墙、斜顶、门洞
  const sx = px1 - 2.6, sz = gz + 9.5;
  sb.box(sx, 0.85, wz(sz), 4.2, 1.7, 4.6, Z.wall, COL.wall0); sb.box(sx - 2.12, 0.6, wz(sz), 0.06, 1.1, 1.5, Z.black, COL.black);
  sb.box(sx, 1.85, wz(sz), 4.8, 0.14, 5.2, Z.trim, COL.roof); sb.box(sx + 0.6, 2.0, wz(sz), 3.4, 0.14, 5.2, Z.trim, COL.roof); sb.box(sx + 1.2, 2.15, wz(sz), 2.0, 0.14, 5.2, Z.trim, COL.roof);
  // 食槽、水盆、草垛、一袋饲料
  sb.box(px0 + 3.2, 0.2, wz(gz - 4.6), 2.2, 0.26, 0.5, Z.trim, wood); sb.box(px0 + 3.2, 0.34, wz(gz - 4.6), 1.9, 0.06, 0.3, Z.ground, COL.straw);
  sb.box(px0 + 6.4, 0.12, wz(gz - 3.0), 1.1, 0.2, 1.1, Z.metal, COL.metal); sb.flat(px0 + 5.95, px0 + 6.85, wz(gz - 2.55), wz(gz - 3.45), 0.23, Z.ground, COL.pond);
  sb.box(px1 - 1.3, 0.55, wz(gz - 5.5), 1.6, 1.1, 1.6, Z.ground, COL.straw); sb.box(px1 - 1.3, 1.25, wz(gz - 5.5), 1.1, 0.4, 1.1, Z.ground, COL.straw);
  sb.box(px0 + 1.2, 0.3, wz(gz - 6.6), 0.7, 0.6, 0.45, Z.trim, COL.wall2);
  board('pen', ['鹅场', '鹅过路 车等等'], px0 + 1.6, 2.5, pz0 - 0.4, 3.4, 1.7, K0.yellow, K0.black);
  // 预告：离鹅 235 米一块大牌，60 米一块「停」
  board('herd0', ['前面赶鹅', '看见竿子就停'], xR + 4.9, 2.6, gz - 235, 3.8, 1.9, K0.yellow, K0.black);
  board('herd1', ['鹅过路', '慢'], xR + 3.6, 2.1, gz - 62, 2.4, 1.7, K0.red, K0.white);
  // 塘口：路左边一片斜下去的泥岸，再往左是水
  const wx1 = xL - 2.4, wx0 = xL - 26;
  sb.flat(wx1, xL, wz(gz + len + 5), wz(gz - 5), 0.012, Z.ground, COL.dirt);
  sb.flat(wx0, wx1, wz(gz + 20), wz(gz - 13), -0.012, Z.ground, COL.pond);
  for (let k = 0; k < 9; k++) sb.flat(wx0 + 2 + h01(k, 31, 1) * 20, wx0 + 4.5 + h01(k, 31, 1) * 20, wz(gz - 10 + h01(k, 31, 2) * 27 + 0.12), wz(gz - 10 + h01(k, 31, 2) * 27), -0.008, Z.ground, COL.pondW ?? COL.pond);   // 水纹
  for (let k = 0; k < 16; k++) { const z = gz - 12 + k * 2.1, far = z < gz - 4.5 || z > gz + len + 4.5; if (far) for (let i = 0; i < 3; i++) sb.box(wx1 + 0.3 + i * 0.22, 0.55 + (i % 2) * 0.2, wz(z + i * 0.3), 0.06, 1.1 + (i % 2) * 0.4, 0.06, Z.ground, COL.tree1); }   // 芦苇（塘口那一段不长）
  for (const z of [gz - 5.2, gz + len + 5.2]) { sb.box(xL - 1.2, 0.5, wz(z), 0.12, 1.0, 0.12, Z.trim, wood); sb.box(xL - 2.2, 0.5, wz(z), 0.12, 1.0, 0.12, Z.trim, wood); sb.box(xL - 1.7, 0.75, wz(z), 1.1, 0.07, 0.07, Z.trim, wood); }
  // 路上：鹅天天走出来的一道泥脚印
  for (let k = 0; k < 46; k++) { const u = k / 45, x = X(h.from) + (X(h.to) - X(h.from)) * u, z = gz + 0.9 + ((k * 7) % 5) * 0.75 + (h01(k, 33, 1) - 0.5) * 0.3; sb.flat(x - 0.09, x + 0.09, wz(z + 0.13), wz(z), 0.014, Z.road, COL.rut ?? COL.dirt); sb.flat(x - 0.16, x - 0.1, wz(z + 0.2), wz(z + 0.1), 0.014, Z.road, COL.rut ?? COL.dirt); }
}

// ---- 右上角小画面（排在队尾看不见鹅时）用的平面画法：c 是 2D 画布，pt(x 米, z 米) → [屏幕 x, 屏幕 y, 缩放] ----
export function herdDraw2D(c, e, x, y, k, t) {
  c.lineWidth = 3; c.strokeStyle = '#111';
  if (e.k === 'herder') {   // 斗笠、身子、横着或竖着的竿、红布条
    const s = k * 1.5; c.fillStyle = '#b9b24a'; c.beginPath(); c.ellipse(x, y - 34 * s, 15 * s, 30 * s, 0, 0, 7); c.fill(); c.stroke();
    c.fillStyle = '#3f5f8a'; c.fillRect(x - 11 * s, y - 40 * s, 22 * s, 26 * s); c.strokeRect(x - 11 * s, y - 40 * s, 22 * s, 26 * s);
    c.fillStyle = '#d9c07a'; c.beginPath(); c.moveTo(x - 24 * s, y - 62 * s); c.lineTo(x, y - 84 * s); c.lineTo(x + 24 * s, y - 62 * s); c.closePath(); c.fill(); c.stroke();
    c.strokeStyle = '#8a6a2a'; c.lineWidth = 5 * s; c.beginPath();
    if (e.pose === 'stop') { c.moveTo(x - 8 * s, y - 44 * s); c.lineTo(x + 92 * s, y - 44 * s); c.stroke(); c.fillStyle = '#d8322a'; c.fillRect(x + 84 * s, y - 44 * s, 10 * s, 20 * s); }
    else if (e.pose === 'shoo') { c.moveTo(x - 6 * s, y - 40 * s); c.lineTo(x - 70 * s, y - 4 * s); c.stroke(); c.fillStyle = '#d8322a'; c.fillRect(x - 78 * s, y - 14 * s, 10 * s, 14 * s); }
    else { c.moveTo(x + 16 * s, y); c.lineTo(x + 16 * s, y - 104 * s); c.stroke(); c.fillStyle = '#d8322a'; c.fillRect(x + 16 * s, y - 104 * s, 10 * s, 20 * s); }
    return;
  }
  const small = e.k === 'gosling', s = k * (small ? 0.6 : e.k === 'lead' ? 1.35 : 1.15), dir = e.yaw > 0.8 ? 1 : e.yaw > -0.8 ? 0 : -1, b = e.pose === 'walk' ? Math.abs(Math.sin(e.step)) * 4 * k : e.pose === 'flap' ? Math.abs(Math.sin(t * 12 + e.id)) * 14 * k : 0;
  const d = dir || 0.25, body = small ? '#f2d95c' : '#f6f5ee';
  if (e.y < -0.1) { c.fillStyle = body; c.beginPath(); c.ellipse(x, y - 8 * s, 20 * s, 9 * s, 0, 0, 7); c.fill(); c.stroke(); c.beginPath(); c.arc(x + d * 16 * s, y - 24 * s, 7 * s, 0, 7); c.fill(); c.stroke(); return; }   // 漂在水上
  if (e.pose === 'flap') { c.fillStyle = '#e6e2d4'; for (const w of [-1, 1]) { c.beginPath(); c.ellipse(x + w * 22 * s, y - 34 * s - b, 16 * s, 7 * s, w * 0.6, 0, 7); c.fill(); c.stroke(); } }
  c.fillStyle = body; c.beginPath(); c.ellipse(x, y - 24 * s - b, 22 * s, 14 * s, 0, 0, 7); c.fill(); c.stroke();
  const low = e.pose === 'hiss', hx = x + d * (low ? 40 : 20) * s, hy = y - (low ? 30 : 60) * s - b;
  c.beginPath(); c.moveTo(x + d * 14 * s, y - 28 * s - b); c.lineTo(hx, hy + 4 * s); c.lineWidth = 12 * s; c.stroke(); c.lineWidth = 7 * s; c.strokeStyle = body; c.stroke();
  c.lineWidth = 3; c.strokeStyle = '#111'; c.beginPath(); c.arc(hx, hy, 8 * s, 0, 7); c.fill(); c.stroke();
  c.fillStyle = '#f08a24'; c.beginPath(); c.moveTo(hx + d * 7 * s, hy - 3 * s); c.lineTo(hx + d * 21 * s, hy + 2 * s); c.lineTo(hx + d * 7 * s, hy + 5 * s); c.fill(); c.stroke();
  c.strokeStyle = '#f08a24'; c.lineWidth = 4 * s; for (const q of [-6, 6]) { c.beginPath(); c.moveTo(x + q * s, y - 11 * s); c.lineTo(x + q * s + Math.sin(e.step + q) * 4 * s, y); c.stroke(); }
}
