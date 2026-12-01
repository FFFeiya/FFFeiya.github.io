// 第 3、7、8 段的卡图里「直接截游戏画面」的那几张（做法同第一段的 arrive / back / pull，一键重跑见 tools/make_art_u.ps1）。
// main.js 的 shootPic 碰到这里的图位名时调 shootArt。只摆画面，不改规则；图里独有的东西（断口、春联、坐着的角色）全在这个文件里加。
// 每张图：pose 车放哪（沿路米数、弯度），camZ 从哪开始画，from / at 机位和看的点（[横向, 高, 沿路米数]），fov。
// 试机位：地址加 &from=x,y,s&at=x,y,s&fov=n
import { rivalGeom, RIVAL_KIND, RIVAL_COL } from './rivals3.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { fetchBytes } from './loader.js';   // FIX6：下载走 loader.js（失败自动重试、最终失败提示）
import { Builder } from './geom.js';
import { VIEW, Z, COL } from './viewconfig.js';
import { COCKPIT as CP } from './cockpitconfig.js';
import { MARK, makeVcol, constZC } from './cockpit.js';

const FROG_COLS = [COL.frog, COL.truck1, COL.tree1, COL.markYellow, COL.cross];
const hh = (i, k) => Drive.hash01(i, 61, k);

let looksT = null;   // FIX6：记的是 Promise，几个模型同时要也只下一次；失败的不记
function lookNodes() {
  if (!looksT) { looksT = fetchBytes('models/looks/looks_t.json').then((b) => Object.fromEntries(Object.entries(JSON.parse(new TextDecoder().decode(b)).looks).map(([k, v]) => [k, v.nodes]))); looksT.catch(() => { looksT = null; }); }
  return looksT;
}
function nearest(hex) {
  const v = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), a = v(hex); let best = 0, bd = 1e9;
  for (const [n, h] of Object.entries(VIEW.colors)) { const b = v(h), d = (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2; if (d < bd) { bd = d; best = COL[n]; } }
  return best;
}
// 角色模型（models/looks/）：身体按顶点色分区，配件按节点名
// POST7：第 7 段三张卡里的路通，颜色和驾驶座小窗一样（淡黄绿身体、绿眼睛），黄昏里保持本色。占用这一段没用到的两个颜色位，只改这张图的渲染器；眼镜放大一点
export const LT7 = { body: COL.terminal, iris: COL.police, hex: { terminal: CP.colors.lutongBody, police: CP.colors.iris }, rim: 1.18 };
function lutong7(view) {
  const k = view.ink; Object.assign(k.colorHex = Object.assign({}, k.colorHex), LT7.hex);
  k.duskKeep = [...(k.duskKeep || VIEW.duskKeep || []), ...Object.keys(LT7.hex)]; k.syncUniforms();
}
export async function loadFrog(ctx, file, bodyCol) {
  lookNodes().catch(() => {});   // FIX6：配件表和模型一起下；出错在下面 await 时报
  const ink = ctx.view.ink, gl = await new GLTFLoader().parseAsync(await fetchBytes('models/looks/' + file + '.glb'), 'models/looks/'), g = new THREE.Group(), list = [];
  const vk = [
    { rgb: MARK.body, zone: Z.paint, col: bodyCol }, { rgb: MARK.belly, zone: Z.trim, col: COL.wall2 },
    { rgb: MARK.hand, zone: Z.metal, col: COL.trunk }, { rgb: MARK.foot, zone: Z.metal, col: COL.trunk },
    { rgb: MARK.iris, zone: bodyCol === LT7.body ? Z.signal : Z.trim, col: bodyCol === LT7.body ? LT7.iris : COL.tree0 }, { rgb: MARK.pupil, zone: Z.ink, col: COL.pupil }, { rgb: MARK.mouth, zone: Z.ink, col: COL.pupil }, { rgb: MARK.tongue, zone: Z.ink, col: COL.pupil },
  ];
  gl.scene.traverse((o) => o.isMesh && list.push(o));
  const styles = (await lookNodes())[file.replace(/^e6_/, '')] || {}; gl.scene.updateMatrixWorld(true);
  for (const o of list) {
    const n = o.name || ''; let geo = o.geometry;
    if (n.startsWith('prop_glasses_lens') || n.startsWith('prop_book')) continue;
    if (file.startsWith('e6_')) {   // FIX6：压成 int16 的小模型（compact6.py），还原坐标；平面硬边的件标了 flat
      const P = geo.getAttribute('position'), v = new Float32Array(P.count * 3);
      for (let i = 0; i < P.count; i++) { v[i * 3] = P.getX(i); v[i * 3 + 1] = P.getY(i); v[i * 3 + 2] = P.getZ(i); }
      geo.setAttribute('position', new THREE.BufferAttribute(v, 3)); geo.applyMatrix4(o.matrixWorld); if (o.userData.flat) geo = geo.toNonIndexed();
    }
    if (!geo.getAttribute('normal')) geo.computeVertexNormals();
    const body = !!geo.getAttribute('color');
    if (body) makeVcol(geo, 4);
    const st = styles[n];   // 别的角色的配件：分区按 looks_t.json，颜色取游戏颜色表里最近的
    if (body) constZC(geo, Z.paint, bodyCol); else if (st) constZC(geo, { ink: Z.ink, dark: Z.black, glow: Z.signal }[st[0]] || Z.paint, nearest(st[1])); else constZC(geo, Z.ink, COL.pupil);
    const m = new THREE.Mesh(geo, ink.material(body ? { vkeys: vk, obj: 3 } : { obj: 3 }));
    m.frustumCulled = false; g.add(m);
  }
  return g;
}
function place(ctx, g, x, y, s, scale, yaw) { g.scale.setScalar(scale); g.position.set(x, y, -s); g.rotation.set(0, yaw || 0, 0); ctx.scene.add(g); return g; }
function solid(ctx, b) { const m = new THREE.Mesh(b.build(), ctx.view.ink.material({ obj: 1 })); m.frustumCulled = false; ctx.scene.add(m); return m; }
// 字牌：画布贴图（底色 → 红，字色 → 黑）
function strip(ctx, str, w, h, vertical, bg = '#d8322a', bgCol = COL.signRed, font = 'KaiTi, "Microsoft YaHei"') {
  const n = str.length, c = document.createElement('canvas'); c.width = vertical ? 128 : 128 * n; c.height = vertical ? 128 * n : 128;
  const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#111111'; g.font = `900 108px ${font}, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  [...str].forEach((s, i) => g.fillText(s, vertical ? 64 : 64 + i * 128, vertical ? 68 + i * 128 : 68));
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4;
  const geo = new THREE.PlaneGeometry(w, h); constZC(geo, Z.signal, bgCol);
  const m = new THREE.Mesh(geo, ctx.view.ink.material({ map: t, keys: [{ rgb: bg, zone: Z.signal, col: bgCol }, { rgb: '#111111', zone: Z.ink, col: COL.pupil }] }));
  m.frustumCulled = false; return m;
}

// 架子上坐着的两只换成真模型（架子模型自带的是圆柱替身）；seats = false：没人
async function riders(ctx, pose, seats = true, seatY = 0.44) {
  const w = ctx.world, g = new THREE.Group(), b = new Builder();
  b.box(0.2, 0.72, 1.6, 0.8, 0.48, 0.55, Z.concrete, COL.signBlue); const m = new THREE.Mesh(b.build(), ctx.view.ink.material({ obj: 1 })); m.frustumCulled = false;
  if (seats) {
    g.add(m);
    for (const [file, col, x] of [['naiwa_drive', COL.frog, -0.42], ['lutong_calm', LT7.body, 0.42]]) { const f = await loadFrog(ctx, file, col); f.scale.setScalar(1.1); f.position.set(x, seatY, 0.25); f.rotation.y = Math.PI; g.add(f); }
  }
  g.position.set(pose.x, 0, -pose.z); g.rotation.y = pose.yaw; ctx.scene.add(g);
}
const bareTweak = (ctx) => { ctx.world.player.userData.frogLow.visible = false; ctx.world.parts7.rider2.visible = false; };
const noFrog = (ctx) => { ctx.world.player.userData.frog.visible = false; };

export const ART_PICS = {
  // 第 3 段：崭新的路面开到头是菜地。从右后方高处看：断口、绕行牌、菜地，黄车停在断口前，十几辆车排在后面和旁边
  seg3_end: {
    fov: 46, pose: (w) => ({ x: w.X(2), z: 415.2, yaw: 0 }), camZ: 380, cut: [376, 412, 7.2, 14, 0.9], from: [8.5, 14.5, 382], at: [-1.4, 0, 411],
    prep: (G) => { for (const c of G.cars) if (c.rival) c.out = true; G.traf.length = 0; },
    build(ctx) {
      const w = ctx.world, LX = [-5.1, -1.7, 1.7, 5.1].map((x) => x - 1.7), b = new Builder();
      // 十三辆：黄车那条道前面空着，其余按车道排，前后错开
      [[0, 415.4], [1, 414.6], [3, 414.9], [0, 408.6], [1, 407.9], [2, 407.4], [3, 408.4], [0, 401.8], [1, 401], [2, 400.4], [3, 401.6], [1, 394.2], [2, 393.6]].forEach(([k, s], i) => {
        const nm = ['面包车', '出租车', '网约车', '越野车', '两厢车', '灰轿车', '白轿车', '皮卡', '红轿车', '老轿车', '商务车', '小货车', '房车'][i], car = new THREE.Group(), m = new THREE.Mesh(rivalGeom(RIVAL_KIND[nm]), w.factory.mat(COL[RIVAL_COL[nm]])); m.frustumCulled = false; car.add(m);   // FIX3：各有车型
        place(ctx, car, LX[k], 0, s, 1, 0);
      });
      b.box(0, -0.03, -420.2, 2 * w.RH, 0.1, 0.6, Z.ink, COL.black);   // 断口：沥青的厚度
      for (let r = 0; r < 16; r++) {
        const s = 422 + r * 2.1; b.box(0, -0.02, -s, 64, 0.16, 0.95, Z.ground, COL.soil);
        for (let k = 0; k < 30; k++) for (let a = 0; a < 5; a++) {   // 菜
          const x = -24 + k * 1.6, u = a * 1.2566 + k + r, dx = Math.cos(u) * 0.36, dz = Math.sin(u) * 0.36;
          b.tri([x - dz * 0.4, 0.05, -s + dx * 0.4], [x + dz * 0.4, 0.05, -s - dx * 0.4], [x + dx, 0.45, -s + dz], Z.wall, (r + k) % 3 ? COL.veg0 : COL.veg1);
        }
      }
      solid(ctx, b);
    },
  },
  // 跟丢：鱼塘边，黄车停在水前面，大爷骑三轮回来（world3.js 的鱼塘那一处，换低机位）
  seg3_lost: { fov: 44, pond: true, pose: (w) => ({ x: -5.0, z: 2060, yaw: Math.PI / 2 }), camZ: 2046,   // FIX3：车头顶着水边，前面就是鱼塘
    async build(ctx) { place(ctx, await loadFrog(ctx, 'daye_trike', COL.cross), -2.4, 0, 2064.2, 1.5, -0.25); },
    tweak: (ctx) => { for (const g of ctx.world.pools3.guide.items) g.visible = false; }, from: [4.6, 3.0, 2058.6], at: [-22, -0.4, 2064] },
  // 第 7 段：山顶，只剩一个架子和两个座位
  top7: { fov: 40, bare: true, pose: (w) => ({ x: w.X(3.2), z: 4003, yaw: 0.25 }), camZ: 3990, from: [2.2, 1.35, 4010.2], at: [5.6, 1.2, 4003], cut: [3930, 3999, 9, 30, 1.6], tweak: bareTweak,
    async build(c, p) {   // 石碑的正面朝来车方向；从前面拍是背面，在背面贴一块同样的「山顶」（只在这张图里）
      await riders(c, p);
      for (const x of [12.2, -12.2]) { const m = strip(c, '山顶', 1.9, 2.85, true, '#f7f7f2', COL.signWhite, '"Microsoft YaHei"'); m.position.set(x, 1.9, -4000.8); m.rotation.y = Math.PI; c.scene.add(m); }
    } },
  // 山下村子的灯，有一盏特别亮（天黑下来）
  lights7: { fov: 40, bare: true, night: true, pose: (w) => ({ x: w.X(2) + 0.4, z: 4050, yaw: 0 }), camZ: 4035, from: [2.3, 2.3, 4042.6], at: [2.2, 0.5, 4075], build: (c, p) => riders(c, p, true, 0.62), tweak: bareTweak, prep: (G) => { G.traf.length = 0; }, lamps: true },
  // 只剩架子的黄车停在院子里，贴着春联
  couplet8: {
    fov: 42, pose: () => ({ x: 12.6, z: 514, yaw: 0.32 }), camZ: 505, from: [15.4, 1.75, 521.4], at: [12.5, 1.5, 514.5], tweak: (ctx) => { bareTweak(ctx); for (const [, m] of ctx.world.near8 || []) m.visible = true; },   // FIX8：院门改成正对来车以后，从房门口往回拍：车头、院门、门外的路
    build(ctx, pose) {
      const g = new THREE.Group(), add = (m, x, y, z, rz) => { m.position.set(x, y, z); m.rotation.set(0, Math.PI, rz || 0, 'YXZ'); g.add(m); };
      const bb = new THREE.Box3().setFromBufferAttribute(ctx.world.player.userData.frame.geometry.getAttribute('position')), z = bb.min.z - 0.03;   // 贴在架子最前面，两联、横批、福字都不被挡
      add(strip(ctx, '开车千里到家门', 0.3, 1.4, true), 0.86, 0.95, z); add(strip(ctx, '留灯一夜等人归', 0.3, 1.4, true), -0.86, 0.95, z);
      add(strip(ctx, '出入平安', 1.4, 0.36), 0, 1.6, z); add(strip(ctx, '福', 0.62, 0.62), 0, 0.82, z, Math.PI / 4);
      const fb = new Builder(); for (const e of [-1, 1]) fb.box(e * 0.86, 0.9, z + 0.06, 0.07, 1.5, 0.07, Z.paint, COL.player); fb.box(0, 1.6, z + 0.06, 1.79, 0.07, 0.07, Z.paint, COL.player); const fm = new THREE.Mesh(fb.build(), ctx.view.ink.material({ obj: 1 })); fm.frustumCulled = false; g.add(fm);   // 贴春联的架子
      g.position.set(pose.x, 0.17, -pose.z); g.rotation.y = pose.yaw; ctx.scene.add(g);
    },
  },
  // 第 7 段：半山腰的上坡路，黄昏，车没油了。两只在车后面弯腰推；车掉了车顶、两扇车门、引擎盖、轮毂盖，掉下来的零件散在路边
  top7_push7: {
    fov: 42, rel: true, bendAt: 2640, lost: { hubcap: true, door: true, hood: true, roof: true }, pose: (w) => ({ x: w.X(2), z: 2672, yaw: 0 }), camZ: -14, from: [-2.7, 1.25, -6.6], at: [0.35, 0.85, -3.0], cuts: [[2655, 2745, -13, 13, 1.7], [2669.2, 2670.8, 9.62, 10.58, 0.5, Z.paint], [2669.3, 2670.8, 9.5, 10.7, 0.05, Z.concrete]],   // POST7：加大的门架牌不进这张图
    prep: (G) => { for (const c of G.cars) if (c.rival) c.out = true; G.traf.length = 0; },
    tweak: (ctx) => { const u = ctx.world.player.userData; ctx.world.parts7.riders.visible = false; u.frog.visible = false; u.frogLow.visible = false; ctx.world.parts7.rider2.visible = false; ctx.world.ink.bend.at(2640); },   // 车里没人；坡的基准点挪到坡脚，车和路一起往上翘
    async build(ctx, pose) {
      const w = ctx.world, P7 = w.parts7, mat = w.factory.mat(COL.player), s0 = pose.z - w.C.carLen / 2, S = 1.3;
      // 两只：手搭在车尾，身子前倾（naiwa_push / lutong_push 的姿势，手尖在身前 0.3 处）；各自朝镜头偏一点，脸和眼镜才看得到
      const stand = async (file, col, dx, sc, t, ds) => {   // t：朝镜头偏的角度；按手尖（模型里 ±0.179, 0.608, 0.299）算站位，让手尖刚好顶在车尾面上
        const reach = (0.299 * Math.cos(t) + 0.179 * Math.abs(Math.sin(t))) * sc;
        place(ctx, await loadFrog(ctx, file, col), pose.x + dx, 0, s0 - reach + 0.02 - ds, sc, Math.PI + t);
      };
      await stand('lutong_push', LT7.body, -0.65, S * 0.97, 1.05, 0);
      await stand('naiwa_push', COL.frog, 0.65, S, 0.4, 0);
      // 掉下来的零件：按各自的姿势躺平，落地点按包围盒压到地面
      const drop = (k, dx, s, rx, ry, rz) => {
        const m = new THREE.Mesh(P7.T[k].geo, mat); m.frustumCulled = false; m.rotation.set(rx, ry, rz, 'YXZ'); m.position.set(pose.x + dx, 0, -s); m.updateMatrixWorld(true);
        m.position.y = 0.02 - new THREE.Box3().setFromObject(m).min.y; ctx.scene.add(m);
      };
      drop('doorL', -2.1, pose.z - 3.3, 0, 0.5, Math.PI / 2); drop('doorR', 5.3, pose.z - 1.6, 0, -0.35, -Math.PI / 2);
      drop('hood', 2.8, pose.z - 4.0, Math.PI, 0.3, 0); drop('hubRR', 1.2, pose.z - 5.0, 0, 0, Math.PI / 2 + 0.2); drop('hubRL', 4.6, pose.z - 3.4, 0, 0, -Math.PI / 2 - 0.4);
    },
  },
};

export async function shootArt(id, { view, game, q }) {
  const A = Object.assign({}, ART_PICS[id]), G = game.G, w = view.world, p = G.cars[0], ctx = { view, world: w, scene: w.scene, G };
  for (const k of ['from', 'at']) if (q.has(k)) A[k] = q.get(k).split(',').map(Number);
  if (q.has('fov')) A.fov = +q.get('fov');
  if (/^(top7|lights7)/.test(id)) lutong7(view);   // POST7
  if (A.prep) A.prep(G);
  if (A.bare) { p.parts = 5; p.lost = { bumper: true, mirror: true, door: true, trunk: true, hood: true, brake: true, roof: true, shell: true }; }   // FIX7：车的样子看 p.lost
  if (A.lost) { p.parts = 5; p.lost = A.lost; }   // push7：只掉指定几样
  if (A.night) { Object.assign(VIEW, { skyDusk: '#232a4d', duskTint: '#27305a', duskMix: 0.68, duskDesat: 0.45, duskKeep: ['player', 'frog', 'frogEye', 'tunnelLamp', 'lampYelOn'] }); view.ink.duskKeep = VIEW.duskKeep; view.setMode('dusk'); }
  view.frame(G, 0);
  if (A.pond) document.body.dataset.s3 = 'pond';
  const pose = Object.assign({ roll: 0, blink: false, hazard: false }, A.pose(w, view.pose)), o = A.rel ? pose : { x: 0, z: 0 }, cam = view.camera;
  if (A.build) await A.build(ctx, pose);
  if (A.lamps) cutGap(w, [4085, 4330], -400, 400, -60, Z.signal);   // 方块灯去掉，换成下面的光点
  for (const c of A.cuts || []) cutGap(w, c, c[2], c[3], c[4], c[5]);
  if (A.cut) cutGap(w, A.cut, A.cut[2], A.cut[3], A.cut[4]);
  const redraw = () => {
    view.resize();
    w.update(G, A.rel ? pose.z + A.camZ : A.camZ, pose);
    if (view.ink.clipU) view.ink.clipU.value.set(1, 0, 0, 0);
    if (A.tweak) A.tweak(ctx);
    if (A.plane) { const a = A.plane; w.plane8.visible = true; w.plane8.position.set(a[0], a[1], -(pose.z + a[2])); w.plane8.rotation.set(0, a[3], 0); }
    cam.fov = A.fov; cam.near = 0.3; cam.far = 600; cam.updateProjectionMatrix();
    const dy = A.bendAt ? w.ink.bend.offset(pose.z).y : 0;   // 有坡的图：镜头跟着车一起抬
    cam.position.set(o.x + A.from[0], A.from[1] + dy, -(o.z + A.from[2])); cam.lookAt(o.x + A.at[0], A.at[1] + dy, -(o.z + A.at[2]));
    if (w.hills && A.from[2] > A.at[2]) w.hills.position.z = cam.position.z + 290;   // 往回看：远山挪到镜头对面
    view.ink.render(w.scene, cam); view.finish();
    if (A.lamps) villageLights(view);
  };
  redraw();
  return redraw;
}

// 把静态景物里某一段路（沿路米数 a~b、横向 x0~x1、高于 y0）的面去掉（只动这张图里已经建好的几何）
function cutGap(w, [a, b], x0, x1, y0, zone) {
  for (const m of w.static.children) {
    const g = m.geometry, P = g && g.getAttribute('position'), ZC = g && g.getAttribute('zc'); if (!P || g.index) continue;
    for (let i = 0; i < P.count; i += 3) {
      if (zone !== undefined && ZC && Math.round(ZC.getX(i)) !== zone) continue;
      const av = (f) => (P[f](i) + P[f](i + 1) + P[f](i + 2)) / 3, z = -av('getZ'), x = av('getX');
      if (z > a && z < b && x > x0 && x < x1 && av('getY') > y0) for (let k = 1; k < 3; k++) P.setXYZ(i + k, P.getX(i), P.getY(i), P.getZ(i));
    }
    P.needsUpdate = true;
  }
}

// 山下村子的灯（lights7）：上面一层 2D 画布，小亮点加光晕（同小卖部卡图的飞机小灯）；路通家那一盏大得多
function villageLights(view) {
  let o = document.getElementById('artlights');
  if (!o) { o = document.createElement('canvas'); o.id = 'artlights'; o.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%;z-index:99;pointer-events:none'; document.body.appendChild(o); }
  o.width = innerWidth; o.height = innerHeight; const g = o.getContext('2d');
  const dot = (x, y, s, r, halo, col) => {
    const p = view.projectW(x, y, s); if (!p.visible) return;
    const k = innerWidth / view.canvas.clientWidth, px = p.x * k, py = p.y * k, gr = g.createRadialGradient(px, py, 0, px, py, halo);
    gr.addColorStop(0, col + 'e0'); gr.addColorStop(0.25, col + '70'); gr.addColorStop(1, col + '00');
    g.fillStyle = gr; g.beginPath(); g.arc(px, py, halo, 0, 7); g.fill();
    g.fillStyle = '#fff6d8'; g.beginPath(); g.arc(px, py, r, 0, 7); g.fill();
  };
  for (let k = 0; k < 46; k++) dot((hh(k, 21) - 0.5) * 120, 0.5 + hh(k, 22) * 6, 4150 + hh(k, 23) * 130, 1.4, 7, '#ffc24a');
  dot(16, 3.4, 4190, 7, 95, '#ffd24a');
  o.dataset.ok = '1';
}
