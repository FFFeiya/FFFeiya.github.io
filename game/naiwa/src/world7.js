// 第 7 段「拆车」的画面：山路景物（scenery7.js）+ 会掉零件的车（parts7.js）。world.js 按 level.world 调。
// build(world, G, kit)   建静态场景时调一次（kit = { sb, bb, tb, atlas, RH, LW, inInter }）
// player(world, G, pv)   每帧摆玩家车
import * as THREE from 'three';
import { buildMountain, CLIFF } from './scenery7.js';
import { dress7, inGap } from './detail7.js';
import { World } from './world.js';
import { Bend } from './bend.js';
import { Parts7 } from './parts7.js';
import { buildPinch7, updatePinch7, pinchCols } from './pinch7.js';      // FIX7：窄处
import { buildStation7, updateStation7, stationCols } from './station7.js';   // FIX7：加油站
import { Z, COL } from './viewconfig.js';

// 没有应急车道的区间（CONFIG.noEmerg）：在最右那条道上画黄色斜纹（和路口前后一样）。world8.js 也用
export function hatchNoEmerg(world, kit) {
  const x0 = 1.5 * kit.LW + 0.25, x1 = kit.RH - 0.3, y = 0.013;
  for (const [a, b] of world.C.noEmerg || []) for (let z = Math.max(a, -100); z < Math.min(b, world.C.trackLen + world.level.dropOffLen); z += 2.4) {
    if (kit.inInter(z, 2)) continue;
    kit.sb.quad([x0, y, -z], [x1, y, -(z + 1.4)], [x1, y, -(z + 2.0)], [x0, y, -(z + 0.6)], Z.mark, COL.markYellow);
  }
}


const CUT = 8;   // 沿路每 8 米切一刀（长条的路面不切开弯不起来）
// 把一个几何沿路切细；drop(x, y, z, 小块) 返回 true 的扔掉（挖悬崖用）。z 用沿路米数 = -世界 z
function sliceGeom(geo, drop) {
  const A = ['position', 'normal', 'uv', 'zc'].map((n) => [n, geo.getAttribute(n)]), out = A.map(() => []);
  const N = A[0][1].count, get = (i) => A.map(([, a]) => { const r = []; for (let k = 0; k < a.itemSize; k++) r.push(a.array[i * a.itemSize + k]); return r; });
  const mix = (p, q, t) => p.map((c, j) => (j === 3 ? c : c.map((v, k) => v + (q[j][k] - v) * t)));
  const emit = (p) => { for (let j = 0; j < A.length; j++) out[j].push(...p[j]); };
  const clip = (poly, zc, keepLess) => {   // 按平面切一半
    const r = [];
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length], a = p[0][2] - zc, b = q[0][2] - zc, ia = keepLess ? a <= 0 : a >= 0, ib = keepLess ? b <= 0 : b >= 0;
      if (ia) r.push(p);
      if (ia !== ib && Math.abs(a - b) > 1e-9) r.push(mix(p, q, a / (a - b)));
    }
    return r;
  };
  for (let i = 0; i < N; i += 3) {
    let poly = [get(i), get(i + 1), get(i + 2)];
    const lo = Math.min(...poly.map((p) => p[0][2])), hi = Math.max(...poly.map((p) => p[0][2]));
    for (let c = (Math.floor(lo / CUT + 1e-6) + 1) * CUT; poly.length >= 3; c += CUT) {
      const last = c >= hi - 1e-4, part = last ? poly : clip(poly, c, true);
      if (part.length >= 3) {
        const m = [0, 1, 2].map((k) => part.reduce((s, p) => s + p[0][k], 0) / part.length);
        if (!drop || !drop(m[0], m[1], -m[2], part)) for (let k = 1; k + 1 < part.length; k++) { emit(part[0]); emit(part[k]); emit(part[k + 1]); }
      }
      if (last) break;
      poly = clip(poly, c, false);
    }
  }
  const g = new THREE.BufferGeometry();
  A.forEach(([n, a], j) => g.setAttribute(n, new THREE.Float32BufferAttribute(out[j], a.itemSize)));
  return g;
}

class World7 extends World {
  constructor(ink, C, level) {
    ink.bend = new Bend(C.track, C.trackLen);   // 要在任何材质之前
    super(ink, C, level);
  }
  update(G, camZ, pv) {
    this.ink.bend.at(pv.z); super.update(G, camZ, pv);
    for (const u of G.cops) if (u.blockT !== undefined && G.t - u.blockT < 1.6) {   // FIX7：被零件绊住的警车打着转停下
      for (const m of this.dyn.children) if (m.visible && Math.abs(m.position.z + u.z) < 0.01 && Math.abs(m.position.x - this.X(Drive.ox(u))) < 0.01) m.rotation.y = 4.2 * (1 - Math.exp(-2.2 * (G.t - u.blockT)));
    }
    for (const m of this.chunks7) m.visible = m.userData.z1 > camZ - 40 && m.userData.z0 < camZ + 420;   // 镜头最远 380 米
  }
  build(G) {
    super.build(G);
    for (const m of this.static.children) {
      if (!m.geometry || !m.geometry.getAttribute('zc')) continue;
      const old = m.geometry; m.geometry = sliceGeom(old); old.dispose();
    }
    this.chunks7 = [];   // 按路段切成 160 米一块，update 里只画镜头附近的
    for (const m of [...this.static.children]) {
      if (!m.geometry || !m.geometry.getAttribute('zc') || m.geometry.getAttribute('position').count < 3000) continue;
      const g = m.geometry, A = ['position', 'normal', 'uv', 'zc'].map((n) => [n, g.getAttribute(n)]), pos = A[0][1].array, bins = new Map();
      for (let i = 0; i < pos.length / 9; i++) { const k = Math.floor(-(pos[i * 9 + 2] + pos[i * 9 + 5] + pos[i * 9 + 8]) / 480); if (!bins.has(k)) bins.set(k, []); bins.get(k).push(i); }
      for (const [k, tris] of bins) {
        const ng = new THREE.BufferGeometry();
        for (const [n, a] of A) { const w = a.itemSize * 3, out = new Float32Array(tris.length * w); tris.forEach((t, j) => out.set(a.array.subarray(t * w, t * w + w), j * w)); ng.setAttribute(n, new THREE.BufferAttribute(out, a.itemSize)); }
        const c = new THREE.Mesh(ng, m.material); c.frustumCulled = false; c.userData = { z0: k * 160 - 10, z1: k * 160 + 170 }; this.static.add(c); this.chunks7.push(c);
      }
      this.static.remove(m); g.dispose();
    }
  }
}

// 悬崖：公共代码画的路外草地和护栏（路缘石以外、贴地）在这一段挖掉。在 scenery7 往 sb 里加东西之前调
function digCliff(sb) {
  const src = sb.build(), inC = (z) => z > CLIFF[0] && z < CLIFF[1], minX = (part) => Math.min(...part.map((p) => p[0][0]));
  const rail = (x, y, z) => Math.abs(Math.abs(x) - 13.6) < 0.2 && y > 0.5 && y < 1 && inGap(x > 0 ? 1 : -1, z);
  const g = sliceGeom(src, (x, y, z, part) => rail(x, y, z) || inC(z) && minX(part) >= 8.75 && ((y < 1.2 && x > 11) || Math.abs(y - 0.16) < 0.02));
  for (const [k, n] of [['p', 'position'], ['n', 'normal'], ['uv', 'uv'], ['zc', 'zc']]) sb[k] = Array.from(g.getAttribute(n).array);
  src.dispose(); g.dispose();
}

export const WORLD = {
  World: World7,
  airport: false, lamps: false, atlasH: 2560,   // POST7：图集原来只剩 41 像素
  build(world, G, kit) { digCliff(kit.sb); dress7(world, G, kit, buildMountain(world, G, kit)); buildPinch7(world, G, kit); buildStation7(world, G, kit); hatchNoEmerg(world, kit); if (!world.parts7) world.parts7 = new Parts7(world); },
  colors: Object.assign({}, pinchCols, stationCols),
  player(world, G) { world.parts7.update(world, G); updatePinch7(world, G); updateStation7(world, G); },
};
