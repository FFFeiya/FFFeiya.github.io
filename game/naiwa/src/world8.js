// 第 8 段「村口」的画面：村道景物（scenery8.js）、只剩架子的车（parts7.js）、
// 被拦停以后从头顶飞过的飞机。夜色在 level8.js 的 view。world.js 按 level.world 调。
import * as THREE from 'three';
import { Builder } from './geom.js';
import { Z, COL } from './viewconfig.js';
import { buildVillage } from './scenery8.js';
import { hatchNoEmerg } from './world7.js';
import { Parts7 } from './parts7.js';
import { tractorGeom, trikeGeom, COLORS3 } from './world3.js';
import { HERD_COLORS } from './herd3.js';
import { COLORS8, init8, begin8, update8 } from './village8.js';

const PLANE = { delay: 1.2, speed: 62, from: -70, y: 17 };   // 停稳 delay 秒后从身后 from 米处飞来

function planeGeom() {
  const b = new Builder();
  b.cylY(0, -14, 0, 1.9, 28, Z.trim, COL.trim, 12);          // 机身（先竖着，下面放平）
  const g = b.build(); g.rotateX(-Math.PI / 2);
  const w = new Builder();
  w.quad([0, 0, -3], [-17, 0.4, 5], [-17, 0.4, 7.5], [0, 0, 3], Z.metal, COL.metal);
  w.quad([0, 0, 3], [17, 0.4, 7.5], [17, 0.4, 5], [0, 0, -3], Z.metal, COL.metal);
  w.quad([0, -0.1, 3], [-17, 0.3, 7.5], [-17, 0.3, 5], [0, -0.1, -3], Z.metal, COL.metal);
  w.quad([0, -0.1, -3], [17, 0.3, 5], [17, 0.3, 7.5], [0, -0.1, 3], Z.metal, COL.metal);
  w.box(0, 3.2, 12, 0.5, 5, 3, Z.paint, COL.signBlue);
  w.box(0, 1.2, 12.5, 11, 0.3, 2.4, Z.metal, COL.metal);
  for (const s of [-1, 1]) { w.box(s * 6, -1.1, 1, 1.6, 1.6, 3.6, Z.black, COL.black); w.box(s * 16.8, 0.5, 6, 1.5, 0.9, 1.5, Z.signal, s < 0 ? COL.lampRedOn : COL.lampGrnOn); w.box(s * 4.2, -0.5, -1.5, 1.3, 0.8, 0.5, Z.signal, COL.flashWhite); }
  w.box(0, -2.05, 3, 0.9, 0.5, 0.9, Z.signal, COL.lampRedOn); w.box(0, 0.6, 14.6, 0.7, 0.7, 0.4, Z.signal, COL.flashWhite);   // 航行灯：左红右绿、机腹红、机尾白、起落架上的着陆灯
  for (let k = -9; k < 9; k += 1.6) for (const s of [-1, 1]) w.box(s * 1.85, 0.4, k, 0.12, 0.5, 0.7, Z.signal, COL.lampYelOn);
  return [g, w.build()];
}

let ready8 = null;
const SLOW = { tracL: 'tractor', tracR: 'trike' };

export const WORLD = {
  airport: false, ownToll: true, lamps: false, colors: Object.assign({}, COLORS3, COLORS8, HERD_COLORS),
  loaded: () => ready8 || Promise.resolve(),   // 鹅和赶鹅的人载入完再开始
  rail: (s, a, b) => (s > 0 && b > 452 ? (a < 452 ? [[a, 452]] : []) : [[a, b]]),   // 进院的水泥坡：右边护栏从 452 米起断开
  init(world, view) { init8(world, view); ready8 = world.herd8.ready; },
  skipTraf(world, o) { return !!(o.script && SLOW[o.script.id]); },   // 那两辆慢车自己画：拖拉机、三轮
  build(world, G, kit) {
    begin8(world); buildVillage(world, G, kit); hatchNoEmerg(world, kit);
    if (world.parts7) return;
    world.parts7 = new Parts7(world);
    const g = (world.plane8 = new THREE.Group()), mat = world.ink.material({ obj: 1 });
    for (const geo of planeGeom()) { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; g.add(m); }
    g.visible = false; world.scene.add(g);
    world.slow8 = {};
    for (const [k, geo, col] of [['tractor', tractorGeom(), COL.tractor], ['trike', trikeGeom(false), COL.truck3]]) {
      const m = new THREE.Mesh(geo, world.factory.mat(col)); m.frustumCulled = false; m.visible = false; world.scene.add(m); world.slow8[k] = m;
    }
  },
  player(world, G, pv) {
    world.parts7.update(world, G); update8(world, G, pv);
    for (const k in world.slow8) world.slow8[k].visible = false;
    for (const o of G.traf) if (o.script && SLOW[o.script.id] && !o.script.gone) {
      const m = world.slow8[SLOW[o.script.id]]; m.visible = true;
      m.position.set(world.X(Drive.ox(o)), 0, -o.z); m.rotation.set(0, o.script.t0 !== null ? -0.55 : 0, 0);
    }
    const p = G.cars[0], g = world.plane8, st = G.events.find((e) => e.kind === 'plane8' && !e.late) || (G === world.planeOf ? world.planeE : null), t = st ? G.t - st.t : -1;
    if (st) { world.planeOf = G; world.planeE = st; }
    g.visible = t > 0 && t < 12;   // 没赶上（late）：没有飞机
    if (g.visible) g.position.set(6, PLANE.y, -(p.z + PLANE.from + PLANE.speed * t));
  },
};
