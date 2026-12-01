// 尾声的画面：景物和沿路的字（scenery9.js）、路边的人（cast9.js + people9.js）、只剩架子的车（parts7.js，副驾没人、贴着春联）、早上的几辆车。
import * as THREE from 'three';
import { Builder } from './geom.js';
import { Z, COL } from './viewconfig.js';
import { Parts7 } from './parts7.js';
import { Pool } from './vehicles.js';
import { tractorGeom, trikeGeom, frogDriver, COLORS3 } from './world3.js';
import { FX } from './fxconfig.js';
import { wallKeys3 } from './country3.js';
import { scenery9 } from './scenery9.js';
import { Cast9, COLORS9, plate } from './cast9.js';
import { E9, GLB9, PEOPLE, FEI, SPOTS, HIKER } from './people9.js';

const S = 2.8;                    // 路边的人多高（米 / 身高 1）
const SIGHT = 150;                 // 多远开始画人（米）
const SHEEP = [[507, 8.2, 0.4], [502, 9.4, -0.5], [511, 7.2, 1.2], [499, 8.0, 2.2]];
const FILES = GLB9.map((f) => f.slice(3, -4));
const P = -1;
const COLORS_C = { brick: '#b06a4c', mortar: '#c8bda6', door: '#5f7f8a', roofB: '#5f6670', roofG: '#7a7364', corn: '#7f9a48', cornB: '#9aa84e', film: '#dfe6e2', yard: '#b9ab90' };   // country3.js 用的颜色（同第 3 段）
const yawTo = (x) => -Math.sign(x) * 0.5;   // 站在路边，脸朝来车、稍微朝路
const hop = (a, w, h, dur = 2.6) => (a >= 0 ? Math.abs(Math.sin(a * w)) * h * Math.max(0, 1 - a / dur) : 0);
let ready = null;

function ebikeGeom() {   // 电动车：两个轮、踏板、车把、座、前筐、骑车的蛙
  const b = new Builder();
  for (const z of [-0.65, 0.65]) { b.wheel(0, 0.28, z, 0.28, 0.12, Z.black, COL.tyre, 12); b.wheel(0, 0.28, z, 0.1, 0.15, Z.trim, COL.trim, 8); }
  b.box(0, 0.36, 0, 0.3, 0.12, 0.9, Z.paint, P); b.box(0, 0.58, 0.45, 0.32, 0.36, 0.6, Z.paint, P); b.box(0, 0.8, 0.4, 0.34, 0.1, 0.75, Z.black, COL.black);
  b.box(0, 0.75, -0.5, 0.36, 0.7, 0.12, Z.paint, P); b.box(0, 1.1, -0.45, 0.7, 0.06, 0.06, Z.black, COL.black); b.box(0, 0.95, -0.62, 0.2, 0.16, 0.08, Z.trim, COL.headLight);
  b.box(0, 0.8, -0.82, 0.42, 0.3, 0.3, Z.metal, COL.metal); b.box(0, 0.62, 0.8, 0.2, 0.1, 0.04, Z.trim, COL.tailLight); b.box(0, 0.5, 0.85, 0.3, 0.14, 0.03, Z.trim, COL.plate);
  frogDriver(b, 0, 0.85, 0.2, COL.frog, false); b.flat(-0.4, 0.4, -0.9, 0.9, 0.025, Z.ink, COL.black);
  return b.build();
}

// 一个人 = 几个造型，同一时刻只画一个
class Figure {
  constructor(world, files, scale = S) {
    this.g = new THREE.Group(); this.m = {};
    for (const f of new Set(files)) { const o = world.cast9.make(f); o.scale.setScalar(scale); o.visible = false; this.g.add(o); this.m[f] = o; }
    world.scene.add(this.g);
  }
  show(f) { for (const k in this.m) this.m[k].visible = k === f; }
  at(x, y, s, yaw) { this.g.position.set(x, y, -s); this.g.rotation.set(0, yaw, 0); }
}
function dressUp(world) {
  const ink = world.ink, F = {};
  for (const p of PEOPLE) F[p.id] = new Figure(world, [p.idle, p.act], p.size || S);
  F.laofei = new Figure(world, ['laofei_stopup', 'laofei_stopdown', 'laofei_wave'], S * 1.12);
  for (const f of ['laofei_stopup', 'laofei_stopdown']) {   // 牌面上的「停」
    const root = F.laofei.m[f], d = root.children.find((c) => c.name.startsWith('prop_stop_disc'));
    for (const c of root.children) if (c.name.startsWith('prop_stop_bar')) c.visible = false;
    if (d) { const D = d.geometry.boundingBox || (d.geometry.computeBoundingBox(), d.geometry.boundingBox), m = D.getCenter(new THREE.Vector3()), k = f === 'laofei_stopup' ? 2.2 : 1.35; d.scale.set(k, k, 1); d.position.set(m.x * (1 - k), m.y * (1 - k), 0); d.geometry.computeBoundingBox(); const c = d.geometry.boundingBox.getCenter(new THREE.Vector3()), t = plate(ink, '停', 0.19 * k, 0.19 * k, { fg: '#f7f7f2' }); t.position.set(c.x, c.y, c.z + 0.02); if (f === 'laofei_stopdown') t.rotation.z = Math.PI; root.add(t); }
  }
  F.hiker = new Figure(world, ['hiker_stand', 'hiker_wave', 'hiker_run']);
  F.sheep = SHEEP.map(() => new Figure(world, ['sheep'], 1.9));
  F.sack = new Figure(world, ['orange_sack'], 2.8);
  world.word9 = {};
  for (const [id, str] of [...PEOPLE.map((p) => [p.id, p.word]), ['laofei', '嗯。'], ['hiker', '哎！']]) { const n = [...str].length, m = plate(ink, str, 0.62 * n, 0.72, { bg: '#f7f7f2', bgCol: COL.signWhite }); m.visible = false; world.scene.add(m); world.word9[id] = m; }   // 按喇叭以后头上冒的字
  F.baby = new Figure(world, ['baby_a'], 2.3);                  // 家长两手横抱着孩子；按喇叭抛一下接住，旁边的拨浪鼓转
  F.rattle = new Figure(world, ['rattle'], 3.2);
  // 车上：后座的人、贴着的春联（车尾两根柱、顶上一条横批）
  const pl = world.player, b = new Builder();
  world.seat9 = world.cast9.make('hiker_sit'); world.seat9.scale.setScalar(1.15); world.seat9.position.set(0.12, 0.98, 1.7); world.seat9.rotation.y = Math.PI; world.seat9.visible = false; pl.add(world.seat9);
  for (const [str, x] of [['开车千里到家门', 0.86], ['留灯一夜等人归', -0.86]]) { const m = plate(ink, str, 0.26, 1.2, { vertical: true }); m.position.set(x, 1.12, 2.2); pl.add(m); }
  const top = plate(ink, '出入平安', 1.3, 0.3); top.position.set(0, 0.5, 2.26); pl.add(top);
  for (const x of [-0.86, 0.86]) b.box(x, 1.2, 2.14, 0.08, 1.6, 0.08, Z.metal, COL.metal); b.box(0, 1.86, 2.14, 1.8, 0.07, 0.07, Z.metal, COL.metal);
  const fr = new THREE.Mesh(b.build(), ink.material({ obj: 1 })); fr.frustumCulled = false; pl.add(fr);
  world.fig9 = F;
}

// 路边的人这一刻的样子（只由规则的时间和 E9 算，快进截图也对）
function people(world, G, t) {
  const F = world.fig9, p = G.cars[0], vis = (s) => s - p.z < SIGHT && s - p.z > -24;
  for (const q of PEOPLE) {
    const f = F[q.id], a = E9.acting(q.id, t); f.g.visible = vis(q.at); if (!f.g.visible) continue;
    f.show(a >= 0 ? q.act : q.idle); f.at(q.x, 0.02 + hop(a, 7, 0.42), q.at, yawTo(q.x) + (q.id === 'mama' && a < 0 ? Math.sin(t * 2.6) * 0.35 : 0));
  }
  { const a = E9.acting('parent', t), q = PEOPLE.find((x) => x.id === 'parent'), up = a >= 0 ? hop(a, 4.2, 1.1) : 0, on = vis(q.at), b = F.baby, r = F.rattle;
    b.g.visible = r.g.visible = on; b.show('baby_a'); r.show('rattle'); const tz = 0.95 - up * 0.5, k = 1.5; b.at(q.x - 0.05 + Math.sin(tz) * k, 1.55 + up - Math.cos(tz) * k, q.at - 1.0, 0); b.g.rotation.set(0, 0, tz);   // 头在来车的左上方
    r.at(q.x + 0.42, 1.28, q.at - 1.15, a >= 0 ? Math.sin(a * 24) * 1.1 : 0.2); }
  const sa = E9.acting('shepherd', t);
  SHEEP.forEach(([s, x, y], i) => { const f = F.sheep[i]; f.g.visible = vis(s); f.show('sheep'); f.at(x, 0.1 + hop(sa >= 0 ? sa + i * 0.3 : -1, 7, 0.35), s, sa >= 0 ? 0.3 : y); });
  F.sack.g.visible = vis(345) && E9.acting('daye', t) < 0; F.sack.show('orange_sack'); F.sack.at(5.0, 0.02, 344.4, 0);   // 按喇叭时这一袋被他举起来了
  if (world.boom9) { const a = E9.acting('toller', t); world.boom9.rotation.z = a >= 0 ? 1.25 * Math.min(1, a / 0.8) * Math.min(1, Math.max(0, (2.8 - a) / 0.5)) : 0; }   // 收费杆
  for (const id in world.word9) {
    const a = E9.acting(id, t), m = world.word9[id], g = F[id].g; m.visible = a >= 0 && a < 1.9 && g.visible;
    if (m.visible) { const k = Math.min(1, a / 0.12); const far = 1.25 * Math.max(1.1, Math.min(2.8, (-g.position.z - p.z + 13) / 16)); m.scale.setScalar(far * k * (1 + 0.12 * Math.sin(Math.min(a, 0.5) * 12))); m.position.set(g.position.x, (id === 'laofei' ? 3.4 : id === 'parent' ? 3.4 : 3.1) + 0.36 * far + 0.16 * a, g.position.z + 0.4); m.rotation.z = 0.06 * Math.sin(a * 9); }
  }
  const L = F.laofei, E = E9.fei, turn = E.st === 'down' ? Math.min(1, (t - E.lowerT) / 0.5) : 0; L.g.visible = vis(FEI.at);
  L.show(E.st === 'up' ? 'laofei_stopup' : E9.acting('laofei', t) >= 0 ? 'laofei_wave' : 'laofei_stopdown');
  L.at(FEI.x + turn * 2.6, 0.02, FEI.at, -0.12 - turn * 0.75);   // 放下牌子，往路边让一步
  // 招手的人
  const K = G.pickup, H = F.hiker, ev = G.events.filter((e) => e.kind === 'pickup'), R9 = E9.run, bd = ev.find((e) => e.what === 'board');
  const last = K.i === SPOTS.length - 1, px = world.X(p.x), mt = R9 ? t - R9.t : 99;
  world.seat9.visible = !!bd && t - bd.t >= HIKER.walkSec;
  if (bd) {   // 走过来上后座
    const a = t - bd.t, k = Math.min(1, a / HIKER.walkSec), sx = last ? px : HIKER.x, ss = SPOTS[K.i], tx = px + 1.6, ts = p.z - 1.2;
    H.g.visible = a < HIKER.walkSec; H.show('hiker_run');
    H.at(sx + (tx - sx) * k + Math.sin(Math.PI * k) * (last ? 1.8 : 0), Math.abs(Math.sin(a * 11)) * 0.12, ss + (ts - ss) * k, Math.atan2(tx - sx, ss - ts));
  } else if (mt < 2.2) {   // 开过了：他追两步，停下来喘
    const on = mt < HIKER.runSec; H.g.visible = true; H.show(on ? 'hiker_run' : 'hiker_stand');
    H.at(HIKER.x2, on ? Math.abs(Math.sin(mt * 16)) * 0.22 : 0, R9.z, Math.PI * (on ? 1 : 0.9));
  } else {
    H.g.visible = vis(SPOTS[K.i]); H.show(Math.floor(t * 2.4) % 2 ? 'hiker_wave' : 'hiker_stand');
    H.at(last ? px : HIKER.x, E9.acting('hiker', t) >= 0 ? Math.abs(Math.sin(t * 8)) * 0.25 : 0, SPOTS[K.i], last ? 0 : -0.35);
  }
}

export const WORLD = {
  airport: false, lamps: false, noPsg: true, colors: Object.assign({}, COLORS3, COLORS9, COLORS_C),
  loaded: () => ready,                              // main.js 截图、快进之前等它
  rail: () => [],                                   // 乡道没有护栏
  skipTraf: (w, o) => !!o.veh,
  build(world, G, kit) {
    const C = scenery9(world, G, kit);
    if (world.country9) { world.scene.remove(world.country9); world.country9.geometry.dispose(); }   // 房墙、玉米、大棚的贴图（第 3 段的 country3.js）
    world.country9 = new THREE.Mesh(C.tb.build(), world.ink.material({ obj: 1, map: C.atlas.texture(), keys: wallKeys3(), clip: true })); world.country9.frustumCulled = false; world.scene.add(world.country9);
    if (world.parts7) return;
    FX.smoke.on = false;   // 架子不冒烟：后座上来的人、奶蛙都看得见
    world.parts7 = new Parts7(world);
    const mk = (geo) => () => { const g = new THREE.Group(), m = new THREE.Mesh(geo, world.factory.mat(COL.car0)); m.frustumCulled = false; g.add(m); g.userData.body = m; return g; };
    world.veh9 = { tractor: new Pool(mk(tractorGeom()), world.dyn), trike: new Pool(mk(trikeGeom(false)), world.dyn), ebike: new Pool(mk(ebikeGeom()), world.dyn) };
    world.cast9 = new Cast9(world.ink);
    ready = world.cast9.load(FILES).then(() => dressUp(world)).catch((e) => console.warn('路边的人载入失败：' + (e && (e.stack || e.message))));
  },
  update(world, G) {
    const V = world.veh9, p = G.cars[0];
    for (const k in V) V[k].begin();
    for (const o of G.traf) if (o.veh && !o.rural.gone && Math.abs(o.z - p.z) < 300) {
      const g = V[o.veh].take(); g.position.set(world.X(Drive.ox(o)), 0, -o.z); g.rotation.set(0, o.kind === 'onc' ? Math.PI : 0, 0);
      g.userData.body.material = world.factory.mat([COL.tractor || COL.signRed, COL.car2, COL.truck3, COL.onc1, COL.car4][o.color % 5]);
    }
    for (const k in V) V[k].end();
    if (world.fig9) people(world, G, G.t);
  },
  player(world, G) { world.parts7.update(world, G); },
};
