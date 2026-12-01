// 第 5 段：驾驶座小窗的后座上多一个抱着孩子的家长（只是画面）。
// 颜色在这里加进小窗的颜色表（加在最后，前面的编号不变），要在 main.js 建 Cockpit 之前载入（world5.js 的 import 做到这一点）。
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { fetchBytes } from './loader.js';
import { COCKPIT as CP, CP_ZONES } from './cockpitconfig.js';
import { MARK, makeVcol, constZC } from './cockpit.js';

Object.assign(CP.colors, { p5Body: '#e9b98c', p5Baby: '#f3d27a', p5Hat: '#c9b48c', p5Band: '#7a4b3a', p5Sling: '#3f8f8c', p5Milk: '#f6efdc', p5Wrap: '#e58a8f', p5Cap: '#f2b43c', p5Patch: '#8fd3ea', p5Line: '#3a7f98' });
const Z = Object.fromEntries(CP_ZONES.map((z) => [z.key, z.id])), C = (n) => Object.keys(CP.colors).indexOf(n);
const SPEC = [[/^line_mouth|^line_wrap/, 'mouth', 'pupil'], [/^line_patch/, 'mouth', 'p5Line'], [/band/, 'book', 'p5Band'], [/bucket/, 'book', 'p5Hat'], [/sling_edge|hem|fold|tie|bow|rim|pom/, 'pages', 'p5Milk'], [/sling/, 'book', 'p5Sling'], [/wrap/, 'book', 'p5Wrap'], [/bcap/, 'book', 'p5Cap'], [/patch/, 'pages', 'p5Patch']];
const POS = [0, 0.10, -0.80], SCALE = 1;

export async function addRear(cp) {
  // 文件名单独写：打包工具按带引号的 glb 文件名挑模型（前面带目录就挑不到）
  const root = (await new GLTFLoader().parseAsync(await fetchBytes('models/looks/' + 'rear_parent.glb'), 'models/looks/')).scene;
  root.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry, n = o.name; if (!g.getAttribute('normal')) g.computeVertexNormals(); o.frustumCulled = false;
    if (n.startsWith('body_')) {
      const b = C(n === 'body_parent' ? 'p5Body' : 'p5Baby'); makeVcol(g, CP.zoneSmooth); constZC(g, Z.body, b);
      o.material = cp.ink.material({ vkeys: [{ rgb: MARK.body, zone: Z.body, col: b }, { rgb: MARK.belly, zone: Z.belly, col: C('belly') }, { rgb: MARK.hand, zone: Z.hand, col: C('hand') }, { rgb: MARK.foot, zone: Z.hand, col: C('hand') }, { rgb: MARK.iris, zone: Z.iris, col: C('iris') }, { rgb: MARK.pupil, zone: Z.pupil, col: C('pupil') }, { rgb: MARK.mouth, zone: Z.mouth, col: C('mouth') }, { rgb: MARK.tongue, zone: Z.tongue, col: C('tongue') }] });
      return;
    }
    if (g.getAttribute('color')) g.deleteAttribute('color');
    const s = SPEC.find(([re]) => re.test(n)); constZC(g, Z[s[1]], C(s[2])); o.material = cp.carMat;
  });
  const q = cp.makeSeat(0); root.position.set(...POS); root.scale.setScalar(SCALE); q.body.add(root);
  const animate = cp.animate.bind(cp);   // 跟着前座一起晃（坐在后面，晃得小一点）
  cp.animate = (G, dt) => { animate(G, dt); const s = cp.st; q.pivot.rotation.z = s.lean * 0.7; q.pivot.rotation.x = s.pitch * 0.6; q.pivot.position.z = s.dz * 0.6; q.pivot.position.y = CP.pivotY + Math.sin(s.clock * CP.bobFreq + 0.9) * CP.bobAmp * Math.min(1, (G.cars[0].v || 0) / CP.bobSpeed); };
}
// 小窗建好以后挂上去（WORLD.cockpit）；截图、快进等 cp.loaded，所以接在它后面
export function hookRear(cp) { cp.loaded = Promise.all([cp.loaded, addRear(cp)]); cp.loaded.catch(() => {}); }
