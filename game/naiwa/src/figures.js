// 驾驶画面里站着、坐着的角色：用过场图那一套角色模型（models/looks/，做法见 notes/art_naiwa-art-t.md），不另搭替身。
// figure(ink, '文件名.glb', 身体颜色编号)（带 .glb：打包工具按这个找要带的模型） → Promise<Group>（载入失败时是 null，调用的地方留着原来的或不画）。同一个文件只下载一次，几何共用。
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { fetchBytes } from './loader.js';
import { VIEW, Z, COL } from './viewconfig.js';
import { MARK, makeVcol, constZC } from './cockpit.js';

const DIR = 'models/looks/';
const files = new Map();
// 配件节点的分区和颜色，抄自 models/looks/looks_t.json（那个文件不进静态包；用新的角色时把它那几行抄过来）
const NODES = {"laofei_torch": {"line_mouth_laofei": ["ink", "#111111"], "acc_cap_band_laofei": ["dark", "#1a2342"], "acc_cap_crown_laofei": ["kiosk", "#26335c"], "acc_cap_trim_laofei": ["belly", "#e9edf2"], "acc_cap_visor_laofei": ["ink", "#14161c"], "acc_cap_badge_laofei": ["belly", "#f2d25a"], "acc_vest_laofei": ["belly", "#c3e83c"], "acc_vest_stripe0_laofei": ["belly", "#e9edf2"], "acc_vest_stripe1_laofei": ["belly", "#e9edf2"], "acc_vest_strap0_laofei": ["belly", "#e9edf2"], "acc_vest_strap1_laofei": ["belly", "#e9edf2"], "prop_torch_laofei": ["dark", "#22252c"], "prop_torch_ring_laofei": ["belly", "#c9ced6"], "prop_torch_lens_laofei": ["glow", "#fff3c4"]}, "naiwa_sit": {"line_mouth_naiwa": ["ink", "#111111"]}, "naiwa_walk": {"line_mouth_naiwa": ["ink", "#111111"]}, "naiwa_led": {"line_mouth_naiwa": ["ink", "#111111"]}};

// 游戏颜色表里最近的颜色
function nearest(hex) {
  const v = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), a = v(hex); let best = 0, bd = 1e9;
  for (const [n, h] of Object.entries(VIEW.colors)) { const b = v(h), d = (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2; if (d < bd) { bd = d; best = COL[n]; } }
  return best;
}

async function load(file) {
  const styles = NODES[file] || {}, bytes = await fetchBytes(DIR + file + '.glb');
  const gl = await new Promise((res, rej) => new GLTFLoader().parse(bytes instanceof ArrayBuffer ? bytes : bytes.buffer, '', res, rej));
  const list = [], box = new THREE.Box3();
  gl.scene.updateMatrixWorld(true);
  gl.scene.traverse((o) => {
    if (!o.isMesh || /^prop_glasses_lens|^prop_book/.test(o.name || '')) return;
    const g = o.geometry; g.applyMatrix4(o.matrixWorld);
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    const body = !!g.getAttribute('color'), st = styles[o.name];
    if (body) { makeVcol(g, 4); constZC(g, Z.paint, 0); } else if (st) constZC(g, { ink: Z.ink, dark: Z.black, glow: Z.signal }[st[0]] || Z.paint, nearest(st[1])); else constZC(g, Z.ink, COL.pupil);
    g.computeBoundingBox(); box.union(g.boundingBox);
    list.push({ g, body });
  });
  return { list, h: box.max.y - box.min.y, y0: box.min.y };
}

// h：站高（米），脚底落在 y = 0
export async function figure(ink, name, bodyCol = COL.frog, h = 1.7) {
  const file = name.replace('.glb', '');
  try {
    if (!files.has(file)) files.set(file, load(file));
    const f = await files.get(file), g = new THREE.Group(), s = h / f.h;
    const vk = [
      { rgb: MARK.body, zone: Z.paint, col: bodyCol }, { rgb: MARK.belly, zone: Z.trim, col: COL.wall2 },
      { rgb: MARK.hand, zone: Z.metal, col: COL.trunk }, { rgb: MARK.foot, zone: Z.metal, col: COL.trunk },
      { rgb: MARK.iris, zone: Z.trim, col: COL.tree0 }, { rgb: MARK.pupil, zone: Z.ink, col: COL.pupil }, { rgb: MARK.mouth, zone: Z.ink, col: COL.pupil }, { rgb: MARK.tongue, zone: Z.ink, col: COL.pupil },
    ];
    for (const { g: geo, body } of f.list) { const m = new THREE.Mesh(geo, ink.material(body ? { vkeys: vk, obj: 3 } : { obj: 3 })); m.frustumCulled = false; m.userData.shared = true; m.position.y = -f.y0 * s; m.scale.setScalar(s); g.add(m); }
    return g;
  } catch (e) { console.warn('角色模型没载入：' + file + ' ' + (e && e.message)); return null; }
}
