// 尾声路边的人：把 models/looks/ 的造型载成驾驶画面里能画的模型（身体按顶点色分区，配件按 looks_t.json 的节点名）。
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VIEW, Z, COL } from './viewconfig.js';
import { MARK, makeVcol, constZC } from './cockpit.js';
import { fetchBytes } from './loader.js';

// 这一段自己的颜色：身体和主要配件用原色，其余取颜色表里最近的
export const COLORS9 = Object.fromEntries(['d99a3a', 'c08a4c', 'dcd889', 'd2a25e', 'e2b070', 'cfd89a', 'e6cf86', 'c59c86', 'e9b98c', 'c3e83c',
  'e0c684', '3f6ea8', 'a9d6e0', '2f4a7c', 'b9d3ea', '4f9a5a', 'e58a8f', '3f8f8c'].map((h) => ['c9_' + h, '#' + h]));
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
function nearest(hex) {
  const a = rgb(hex); let best = 0, bd = 1e9;
  for (const [n, h] of Object.entries(VIEW.colors)) { const b = rgb(h), d = (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2; if (d < bd) { bd = d; best = COL[n]; } }
  return best;
}
const ZONE = { ink: Z.ink, dark: Z.black, glow: Z.signal, belly: Z.trim, iris: Z.trim };
const bodyKeys = (col) => [{ rgb: MARK.body, zone: Z.paint, col }, { rgb: MARK.belly, zone: Z.trim, col: COL.wall2 }, { rgb: MARK.hand, zone: Z.metal, col: COL.trunk }, { rgb: MARK.foot, zone: Z.metal, col: COL.trunk },
  { rgb: MARK.iris, zone: Z.trim, col: COL.tree0 }, { rgb: MARK.pupil, zone: Z.ink, col: COL.pupil }, { rgb: MARK.mouth, zone: Z.ink, col: COL.pupil }, { rgb: MARK.tongue, zone: Z.ink, col: COL.pupil }];

export class Cast9 {
  constructor(ink) { this.ink = ink; this.tpl = {}; }
  async load(files) {
    const J = JSON.parse(new TextDecoder().decode(await fetchBytes('models/looks/looks_t.json'))).looks;
    await Promise.all(files.map(async (f) => {
      const L = J[f] || { nodes: {}, bodies: {} }, gl = await new GLTFLoader().parseAsync(await fetchBytes('models/looks/e9_' + f + '.glb'), 'models/looks/');
      const root = new THREE.Group(), list = []; gl.scene.updateMatrixWorld(true); gl.scene.traverse((o) => o.isMesh && list.push(o));
      for (const o of list) {
        const n = o.name, P = o.geometry.getAttribute('position'), xyz = new Float32Array(P.count * 3); let geo = o.geometry;
        for (let i = 0; i < P.count; i++) { xyz[i * 3] = P.getX(i); xyz[i * 3 + 1] = P.getY(i); xyz[i * 3 + 2] = P.getZ(i); }   // 压成 int16 的坐标还原
        geo.setAttribute('position', new THREE.BufferAttribute(xyz, 3)); geo.applyMatrix4(o.matrixWorld); if (o.userData.flat) geo = geo.toNonIndexed();
        if (!geo.getAttribute('normal')) geo.computeVertexNormals();
        let mat;
        if (geo.getAttribute('color')) { const col = nearest(L.bodies[n] || Object.values(L.bodies)[0] || '#f2c62e'); makeVcol(geo, 4); constZC(geo, Z.paint, col); mat = this.ink.material({ obj: 3, vkeys: bodyKeys(col) }); }
        else { const s = L.nodes[n] || ['ink', '#111111']; constZC(geo, ZONE[s[0]] || Z.paint, nearest(s[1])); mat = this.ink.material({ obj: 3 }); }
        const m = new THREE.Mesh(geo, mat); m.name = n; m.frustumCulled = false; root.add(m);
      }
      this.tpl[f] = root;
    }));
  }
  make(f) { const t = this.tpl[f]; return t ? t.clone(true) : new THREE.Group(); }
}

// 一块红底字牌（画布贴图）。fg 黑或白
export function plate(ink, str, w, h, { vertical = false, fg = '#111111', bg = '#d8322a', bgCol = COL.signRed } = {}) {
  const n = [...str].length, c = document.createElement('canvas'); c.width = vertical ? 96 : 96 * n; c.height = vertical ? 96 * n : 96;
  const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height); if (bg !== '#d8322a') { g.strokeStyle = fg; g.lineWidth = 8; g.strokeRect(4, 4, c.width - 8, c.height - 8); }
  g.fillStyle = fg; g.font = '900 78px KaiTi, "Microsoft YaHei", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  [...str].forEach((s, i) => g.fillText(s, vertical ? 48 : 48 + i * 96, vertical ? 50 + i * 96 : 50));
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4;
  const geo = new THREE.PlaneGeometry(w, h), dark = fg === '#111111'; constZC(geo, Z.signal, bgCol);
  const m = new THREE.Mesh(geo, ink.material({ map: t, keys: [{ rgb: bg, zone: Z.signal, col: bgCol }, { rgb: fg, zone: dark ? Z.ink : Z.signal, col: dark ? COL.pupil : COL.signWhite }] }));
  m.frustumCulled = false; return m;
}
