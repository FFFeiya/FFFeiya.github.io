// 驾驶座小窗：左下角 #cockpit 里的第二个 3D 视图。从仪表台往回看两个前座：
// 奶蛙（司机，画面右边，永远面无表情）和路通（乘客，画面左边，四个表情造型按 mood 切换）。
// 同一套墨线 + 网点渲染器（renderer.js），自己一个 InkRenderer 实例、自己的分区表和颜色表（cockpitconfig.js）。
// 只读游戏状态（时速、换道、撞车事件），不碰规则，也不用规则的随机数。
//
// 用法（main.js 已接好）：
//   const cp = new Cockpit(document.getElementById('cockpit'))
//   cp.loaded                 Promise：五个模型都载入、加工完
//   cp.bindMood(story.mood)   跟着剧情层的表情切换
//   cp.frame(G, dt)           每帧画一次（main.js 把它挂在 view.frame 后面）
//   cp.setLook('scream')      直接切表情（测试用 URL 参数 look= 也走这里）
//   cp.forceLook = 'talk'     固定表情，忽略 mood（截图用）
//   cp.resize()               窗口改尺寸时重新量小窗；cp.onResize 量到新尺寸时回调
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { fetchBytes } from './loader.js';   // INFRA：模型下载失败自动重试
import { InkRenderer } from './renderer.js';
import { Builder } from './geom.js';
import { Events } from './events.js';
import { VIEW } from './viewconfig.js';
import { COCKPIT as CP, CP_ZONES } from './cockpitconfig.js';

const Z = Object.fromEntries(CP_ZONES.map((z) => [z.key, z.id]));
const C = Object.fromEntries(Object.keys(CP.colors).map((n, i) => [n, i]));
const LOOKS = ['calm', 'talk', 'scream', 'relief'];
const MODEL_DIR = 'models/looks/';

// 模型顶点色（COLOR_0，sRGB 数值）里标分区用的颜色
export const MARK = {
  body: [245, 196, 60], belly: [236, 220, 190], hand: [92, 82, 58], foot: [140, 112, 62],
  iris: [96, 170, 92], pupil: [16, 16, 16], mouth: [59, 42, 34], tongue: [138, 138, 138],
};
export const FROZEN = new Set(['iris', 'pupil', 'mouth', 'tongue']);   // 太小或要保持硬边的分区，不参与抹匀

// 顶点色 → 分区 / 颜色编号的查表；bodyCol 是这个角色自己的身体色（路通和奶蛙可以不同）
const vkeysFor = (bodyCol) => [
  { rgb: MARK.body, zone: Z.body, col: bodyCol }, { rgb: MARK.belly, zone: Z.belly, col: C.belly },
  { rgb: MARK.hand, zone: Z.hand, col: C.hand }, { rgb: MARK.foot, zone: Z.hand, col: C.hand },
  { rgb: MARK.iris, zone: Z.iris, col: C.iris }, { rgb: MARK.pupil, zone: Z.pupil, col: C.pupil },
  { rgb: MARK.mouth, zone: Z.mouth, col: C.mouth }, { rgb: MARK.tongue, zone: Z.tongue, col: C.tongue },
];

// 节点名 → [分区, 颜色]；prop_glasses_lens 不画
const NODE = {
  line_mouth: ['mouth', 'pupil'],
  prop_glasses_rim: ['glasses', 'glasses'], prop_glasses_arm: ['glasses', 'glasses'], prop_glasses_strap: ['glasses', 'glasses'],
  prop_book_cover: ['book', 'bookCover'], prop_book_pages: ['pages', 'bookPages'], prop_book_label: ['pages', 'bookLabel'],
};

export function constZC(g, zone, col) {
  const n = g.getAttribute('position').count, a = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { a[i * 2] = zone; a[i * 2 + 1] = col; }
  g.setAttribute('zc', new THREE.BufferAttribute(a, 2));
}

// 顶点色分界附近抹匀几遍（同 lookdev/src/model.js 的 smoothZoneEdges），逐像素就近归区后边界是平滑曲线。
// 结果放在 vcol 属性（sRGB 0~1），原来的 color 属性删掉。
export function makeVcol(g, iters) {
  const col = g.getAttribute('color'), idx = g.index, n = col.count;
  const cur = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { cur[i * 3] = col.getX(i); cur[i * 3 + 1] = col.getY(i); cur[i * 3 + 2] = col.getZ(i); }
  g.deleteAttribute('color');
  if (idx && iters > 0) {
    const pal = Object.entries(MARK).map(([k, c]) => [k, c[0] / 255, c[1] / 255, c[2] / 255]);
    const zoneOf = (i) => {
      let best = 1e9, key = 'body';
      for (const p of pal) { const e = (p[1] - cur[i * 3]) ** 2 + (p[2] - cur[i * 3 + 1]) ** 2 + (p[3] - cur[i * 3 + 2]) ** 2; if (e < best) { best = e; key = p[0]; } }
      return key;
    };
    // 邻接表（CSR）
    const deg = new Uint32Array(n + 1);
    for (let t = 0; t < idx.count; t++) deg[idx.getX(t) + 1] += 2;
    for (let i = 0; i < n; i++) deg[i + 1] += deg[i];
    const nb = new Uint32Array(deg[n]), fill = deg.slice(0, n);
    for (let t = 0; t < idx.count; t += 3) {
      const a = idx.getX(t), b = idx.getX(t + 1), c = idx.getX(t + 2);
      nb[fill[a]++] = b; nb[fill[a]++] = c; nb[fill[b]++] = a; nb[fill[b]++] = c; nb[fill[c]++] = a; nb[fill[c]++] = b;
    }
    const frozen = new Uint8Array(n);
    for (let i = 0; i < n; i++) if (FROZEN.has(zoneOf(i))) { frozen[i] = 1; for (let k = deg[i]; k < deg[i + 1]; k++) frozen[nb[k]] = 1; }
    const next = new Float32Array(n * 3);
    for (let it = 0; it < iters; it++) {
      for (let i = 0; i < n; i++) {
        const m = deg[i + 1] - deg[i];
        if (frozen[i] || !m) { next[i * 3] = cur[i * 3]; next[i * 3 + 1] = cur[i * 3 + 1]; next[i * 3 + 2] = cur[i * 3 + 2]; continue; }
        let r = 0, gg = 0, b = 0;
        for (let k = deg[i]; k < deg[i + 1]; k++) { const j = nb[k]; r += cur[j * 3]; gg += cur[j * 3 + 1]; b += cur[j * 3 + 2]; }
        next[i * 3] = 0.5 * cur[i * 3] + 0.5 * r / m; next[i * 3 + 1] = 0.5 * cur[i * 3 + 1] + 0.5 * gg / m; next[i * 3 + 2] = 0.5 * cur[i * 3 + 2] + 0.5 * b / m;
      }
      cur.set(next);
    }
  }
  g.setAttribute('vcol', new THREE.BufferAttribute(cur, 3));
}

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export class Cockpit {
  constructor(box) {
    this.box = box;
    box.innerHTML = '';
    this.canvas = document.createElement('canvas');
    box.appendChild(this.canvas);
    this.ink = new InkRenderer(this.canvas, { zones: CP_ZONES, colors: CP.colors, params: CP.params, duskKeep: CP.duskKeep });
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(CP.fov, 16 / 9, 0.1, 10);
    this.camera.position.fromArray(CP.camPos);
    this.camera.lookAt(new THREE.Vector3().fromArray(CP.camLook));
    this.w = 0; this.h = 0;
    this.look = 'calm'; this.forceLook = null;
    this.stats = { frames: 0, lean: 0, pitch: 0, wheel: 0, bob: 0, pops: 0, looks: {} };
    this.st = { lean: 0, leanV: 0, pitch: 0, pitchV: 0, dz: 0, dzV: 0, wheel: 0, clock: 0, pop: 0, lastDraw: -1 };
    this.buildCar();
    this.unsub = Events.on('crash', () => { this.st.pitchV += CP.joltPitch; this.st.dzV += CP.joltSlide; });
    Events.on('colorMode', (e) => this.ink.setMode(e.mode));
    this.ink.setMode(VIEW.colorMode);
    this.loaded = this.loadAll();
  }

  // ---------------- 车内（干净的几何：椅背、头枕、方向盘、仪表台、后窗、车顶）----------------
  buildCar() {
    const mat = this.ink.material();
    const b = new Builder();
    for (const s of [-1, 1]) {
      const x = s * CP.seatX;
      const h = CP.seatBackTop - 0.2;
      b.box(x, 0.2 + h / 2, CP.seatBackZ, CP.seatBackW, h, 0.12, Z.seat, C.seat);
      b.box(x, CP.seatBackTop + 0.015, CP.seatBackZ - 0.01, CP.seatBackW - 0.06, 0.03, 0.1, Z.seat, C.seat);   // 椅背顶的收口
      const [hw, hh, hd] = CP.headrest;
      b.box(x, CP.headrestY, CP.headrestZ, hw, hh, hd, Z.seat, C.seat);
      for (const t of [-1, 1]) b.box(x + t * hw * 0.28, (CP.headrestY - hh / 2 + CP.seatBackTop) / 2, CP.headrestZ - 0.02, 0.018, CP.headrestY - hh / 2 - CP.seatBackTop + 0.03, 0.018, Z.wheel, C.wheel);   // 头枕的两根支杆
    }
    // FIX8：后围、后窗、车顶内衬拆成单独的件，跟着车况一样一样没（原来一直画完整的一间）
    const rz = CP.rearZ, ry = CP.roofY;
    this.part = {};
    const piece = (k, fn) => { const q = new Builder(); fn(q); const m = new THREE.Mesh(q.build(), mat); m.frustumCulled = false; this.scene.add(m); this.part[k] = m; };
    piece('rear', (q) => {   // 完整的后围和后窗
      q.quad([-1.6, 0, rz], [1.6, 0, rz], [1.6, ry, rz], [-1.6, ry, rz], Z.trim, C.trim);
      q.quad([-0.82, 0.86, rz + 0.01], [0.82, 0.86, rz + 0.01], [0.68, 1.2, rz + 0.01], [-0.68, 1.2, rz + 0.01], Z.glass, C.glass);
    });
    piece('rearNoDoor', (q) => {   // 车门掉了：两边敞着，中间的后围、后窗还在
      q.quad([-0.95, 0, rz], [0.95, 0, rz], [0.95, ry, rz], [-0.95, ry, rz], Z.trim, C.trim);
      q.quad([-0.82, 0.86, rz + 0.01], [0.82, 0.86, rz + 0.01], [0.68, 1.2, rz + 0.01], [-0.68, 1.2, rz + 0.01], Z.glass, C.glass);
    });
    piece('rearOpen', (q) => {   // 后备箱盖掉了：后窗没了，只剩一圈框和下半截
      q.quad([-0.95, 0, rz], [0.95, 0, rz], [0.95, 0.74, rz], [-0.95, 0.74, rz], Z.trim, C.trim);
      for (const e of [-1, 1]) q.box(e * 0.9, 1.02, rz, 0.1, 0.56, 0.08, Z.trim, C.trim);
    });
    piece('rearSides', (q) => { for (const e of [-1, 1]) q.quad([Math.min(e * 0.95, e * 1.6), 0, rz], [Math.max(e * 0.95, e * 1.6), 0, rz], [Math.max(e * 0.95, e * 1.6), ry, rz], [Math.min(e * 0.95, e * 1.6), ry, rz], Z.trim, C.trim); });   // INTEG：后备箱盖先掉、门还在：两边还挡着
    piece('roof', (q) => { q.quad([-1.6, ry, rz], [1.6, ry, rz], [1.6, ry, 1.2], [-1.6, ry, 1.2], Z.trim, C.trim); });
    piece('roofRail', (q) => { q.box(0, ry, rz, 1.9, 0.07, 0.07, Z.trim, C.trim); for (const e of [-1, 1]) q.box(e * 0.95, ry, 0, 0.07, 0.07, 2.3, Z.trim, C.trim); });   // 车顶没了，剩一圈车顶框
    piece('frame', (q) => {   // 只剩架子：后面两根立杆、一根横梁、两根纵梁，行李绑在后面
      for (const e of [-1, 1]) { q.box(e * 0.8, 0.6, rz, 0.07, 1.16, 0.07, Z.trim, C.frameY); q.box(e * 0.8, 1.15, -0.2, 0.07, 0.07, 1.9, Z.trim, C.frameY); q.box(e * 0.8, 0.42, -0.2, 0.06, 0.06, 1.9, Z.trim, C.frameY); }
      q.box(0, 1.15, rz, 1.67, 0.07, 0.07, Z.trim, C.frameY); q.box(0, 0.42, rz, 1.67, 0.06, 0.06, Z.trim, C.frameY);
      q.box(0.02, 0.38, rz + 0.2, 0.62, 0.36, 0.3, Z.book, C.box8); for (const e of [-1, 1]) q.box(0.02 + e * 0.2, 0.38, rz + 0.2, 0.05, 0.38, 0.32, Z.pages, C.bookPages);
    });
    // 车外面：后面的路、两边的地、远山、往后退的标线和灯杆（长度单位：身高 = 1，约 1.4 米）
    this.out = new THREE.Group(); this.outMove = new THREE.Group(); this.out.add(this.outMove); this.out.visible = false; this.scene.add(this.out);
    const og = (grp, fn) => { const q = new Builder(); fn(q); const m = new THREE.Mesh(q.build(), mat); m.frustumCulled = false; grp.add(m); };
    og(this.out, (q) => {
      q.quad([-70, -0.35, -90], [-70, -0.35, 1], [70, -0.35, 1], [70, -0.35, -90], Z.glass, C.outGrass);
      q.quad([-4.2, -0.34, -90], [-4.2, -0.34, 1], [4.2, -0.34, 1], [4.2, -0.34, -90], Z.seat, C.outRoad);
      for (const e of [-1, 1]) q.quad([e * 4 - 0.08, -0.33, -90], [e * 4 - 0.08, -0.33, 1], [e * 4 + 0.08, -0.33, 1], [e * 4 + 0.08, -0.33, -90], Z.pages, C.outMark);
      for (let i = -8; i < 8; i++) q.tri([i * 11, -0.35, -92], [i * 11 + 26, -0.35, -92], [i * 11 + 13, 3 + 4 * Math.abs(Math.sin(i * 2.3)), -92], Z.seat, C.outHill);
    });
    og(this.outMove, (q) => {
      for (let i = 0; i < 12; i++) {
        const z = -i * CP.outStep; q.quad([-0.08, -0.33, z - 2.2], [-0.08, -0.33, z], [0.08, -0.33, z], [0.08, -0.33, z - 2.2], Z.pages, C.outMark);
        for (const e of [-1, 1]) { q.box(e * 6.2, 1.6, z, 0.16, 4, 0.16, Z.wheel, C.wheel); q.box(e * 5.4, 3.5, z, 1.7, 0.12, 0.12, Z.wheel, C.wheel); q.box(e * 7.4, 0.15, z - 3, 0.9, 1.0, 0.9, Z.glass, C.outTree); q.box(e * 5, 0.1, z - 2, 0.1, 0.12, CP.outStep, Z.trim, C.outMark); }
      }
    });
    // 仪表台：一条横在画面底部的台子，挡住腰以下
    const dz = CP.dashZ;
    b.box(0, (CP.dashTop - 0.4) / 2, dz + 0.25, 3.2, CP.dashTop + 0.4, 0.5, Z.dash, C.dash);
    b.box(0, CP.dashTop + 0.012, dz + 0.04, 3.2, 0.024, 0.08, Z.wheel, C.wheel);   // 台面靠人一侧的压条
    const car = new THREE.Mesh(b.build(), mat);
    car.frustumCulled = false;
    this.scene.add(car);

    // 方向盘：圈 + 三根辐条 + 中间的盘毂，在司机面前，往后仰；转向时整个绕自己的轴转
    this.wheelRoot = new THREE.Group();
    this.wheelRoot.position.fromArray(CP.wheelCenter);
    this.wheelRoot.rotation.x = CP.wheelTilt;
    this.wheel = new THREE.Group();
    const ring = new THREE.TorusGeometry(CP.wheelR, CP.wheelTube, 8, 32);
    constZC(ring, Z.wheel, C.wheel);
    this.wheel.add(new THREE.Mesh(ring, mat));
    const sb = new Builder();
    const R = CP.wheelR;
    sb.box(0, 0, 0, 0.06, 0.045, 0.03, Z.wheel, C.wheel);   // 盘毂
    for (const a of [0, Math.PI * 0.82, -Math.PI * 0.82]) {   // 辐条：左、右、下
      const m = new THREE.Matrix4().makeRotationZ(a + Math.PI / 2);
      sb.setMatrix(m); sb.box(R * 0.5, 0, 0, R * 0.95, 0.022, 0.016, Z.wheel, C.wheel);
    }
    sb.setMatrix(null);
    this.wheel.add(new THREE.Mesh(sb.build(), mat));
    this.wheelRoot.add(this.wheel);
    this.scene.add(this.wheelRoot);
    this.carMat = mat;
    this.showCar('');
  }

  // FIX8：车况。INTEG：第 7 段有 10 样零件、掉的顺序不固定，改成看 p.lost（规则里掉了的名字集合）：
  // door 没门、trunk 后围敞开、roof 没车顶、shell 只剩架子；后视镜 / 引擎盖 / 翼子板 / 轮毂盖 / 保险杠 / 刹车片小窗里看不见。别的关只看是不是只剩架子。
  carState(G) {
    const p = G.cars[0], l = CONFIG.partsDrop ? p.lost || {} : { shell: Drive.dmgLevel(p) >= 5 };
    return l.shell ? 'shell' : (l.door ? 'd' : '') + (l.trunk ? 't' : '') + (l.roof ? 'r' : '');
  }
  showCar(n) {
    if (n === this.carN) return; this.carN = n;
    const P = this.part, bare = n === 'shell', door = !bare && n.includes('d'), trunk = !bare && n.includes('t'), roof = !bare && n.includes('r'), open = n !== '';
    P.rear.visible = !bare && !door && !trunk; P.rearNoDoor.visible = door && !trunk; P.rearOpen.visible = trunk; P.rearSides.visible = trunk && !door;
    P.roof.visible = !bare && !roof; P.roofRail.visible = roof; P.frame.visible = bare;
    this.out.visible = open;
    this.camera.far = open ? 140 : 10; this.camera.updateProjectionMatrix();
    const look = VIEW.cockpitOut && open;   // 有夜色的关：车敞开以后小窗里也是夜里
    this.ink.over = look ? Object.assign({}, CP.params, VIEW.cockpitOut) : CP.params; this.ink.syncUniforms();
  }

  // ---------------- 角色 ----------------
  async loadOne(file, bodyCol) {
    const gltf = await new GLTFLoader().parseAsync(await fetchBytes(MODEL_DIR + file), MODEL_DIR);   // INFRA：下载走 loader.js（失败自动重试、记进度、最终失败提示玩家）
    const root = gltf.scene;
    const bodyMat = this.ink.material({ vkeys: vkeysFor(bodyCol) });
    root.traverse((o) => {
      if (!o.isMesh) return;
      const g = o.geometry;
      if (!g.getAttribute('normal')) g.computeVertexNormals();
      if (o.name === 'prop_glasses_lens') { o.visible = false; return; }
      const spec = NODE[o.name];
      if (spec) { if (g.getAttribute('color')) g.deleteAttribute('color'); constZC(g, Z[spec[0]], C[spec[1]]); o.material = this.carMat; }
      else if (g.getAttribute('color')) { makeVcol(g, CP.zoneSmooth); constZC(g, Z.body, bodyCol); o.material = bodyMat; }
      else { constZC(g, Z.body, bodyCol); o.material = this.carMat; }
      o.frustumCulled = false;
    });
    return root;
  }

  // 一个座位：seat（座位位置）→ pivot（腰，摇晃支点）→ 造型
  makeSeat(x) {
    const seat = new THREE.Group(); seat.position.set(x, 0, 0);
    const pivot = new THREE.Group(); pivot.position.y = CP.pivotY;
    const body = new THREE.Group(); body.position.y = -CP.pivotY;
    pivot.add(body); seat.add(pivot); this.scene.add(seat);
    return { seat, pivot, body };
  }

  async loadAll() {
    this.drv = this.makeSeat(CP.seatX);
    this.psg = this.makeSeat(-CP.seatX);
    const lutongCol = CP.lutongTint ? C.lutongBody : C.naiwaBody;
    const files = [['naiwa', 'naiwa_drive.glb', C.naiwaBody], ...LOOKS.map((k) => [k, `lutong_${k}.glb`, lutongCol])];
    const roots = await Promise.all(files.map(([, f, c]) => this.loadOne(f, c)));
    this.looks = {};
    files.forEach(([k], i) => {
      const r = roots[i], o = CP.lookOffset[k] || {};
      r.position.set(o.dx || 0, o.dy || 0, o.dz || 0);
      r.rotation.y = (o.ry || 0) + (k === 'naiwa' ? CP.naiwaRy : 0);
      if (k === 'naiwa') this.drv.body.add(r);
      else { r.visible = false; this.psg.body.add(r); this.looks[k] = r; }
    });
    this.showLook(this.forceLook || this.look, false);
  }

  bindMood(mood) {
    this.look = mood.current || 'calm';
    mood.onChange((look) => this.setLook(look));
    if (this.looks) this.showLook(this.forceLook || this.look, false);
  }

  setLook(look) { this.look = look; if (!this.forceLook) this.showLook(look, true); }

  showLook(look, pop) {
    if (!this.looks || !this.looks[look]) return;
    for (const k in this.looks) this.looks[k].visible = k === look;
    if (pop && this.shown !== look) { this.st.pop = CP.popTime; this.stats.pops++; this.stats.looks[look] = (this.stats.looks[look] || 0) + 1; }
    this.shown = look;
  }

  // ---------------- 每帧 ----------------
  resize() {
    const w = this.box.clientWidth, h = this.box.clientHeight;
    if (!w || !h) { this.w = 0; return false; }
    if (w !== this.w || h !== this.h) {
      this.w = w; this.h = h;
      this.ink.setSize(w, h, CP.ss);
      this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
      if (this.onResize) this.onResize();   // main.js 用它把气泡尾巴对准路通
    }
    return true;
  }

  animate(G, dt) {
    const s = this.st, p = G.cars[0];
    dt = Math.min(dt, 0.05);
    s.clock += dt;
    // 换道方向：+1 往右（车道号变大）；打滑时来回晃
    let steer = p.laneT < 1 ? (p.lane - p.laneFrom) * Math.sin(Math.PI * p.laneT) : 0;
    if (p.slide > 0) steer += Math.sin(G.t * 19) * CP.slideWobble / CP.leanMax;
    if (p.finished || p.out) steer = 0;
    // 往右转时人往车的左边（+x）甩：绕 z 轴转负角
    const target = -steer * CP.leanMax;
    if (dt > 0) {
      s.leanV += (CP.leanSpring * (target - s.lean) - CP.leanDamp * s.leanV) * dt; s.lean += s.leanV * dt;
      s.pitchV += (-CP.leanSpring * s.pitch - CP.leanDamp * s.pitchV) * dt; s.pitch += s.pitchV * dt;
      s.dzV += (-CP.leanSpring * s.dz - CP.leanDamp * s.dzV) * dt; s.dz += s.dzV * dt;
      s.wheel += (steer * CP.wheelTurn - s.wheel) * (1 - Math.exp(-10 * dt));
      s.pop = Math.max(0, s.pop - dt);
    }
    const amp = CP.bobAmp * clamp((p.v || 0) / CP.bobSpeed, 0, 1);
    const seats = [[this.drv, 0, 1], [this.psg, 1.7, 1.15]];   // [座位, 颠的相位, 甩的倍数（乘客没扶方向盘，甩得多一点）]
    for (const [q, ph, k] of seats) {
      q.pivot.rotation.z = s.lean * k;
      q.pivot.rotation.x = s.pitch * k;
      q.pivot.position.z = s.dz * k;
      q.pivot.position.y = CP.pivotY + Math.sin(s.clock * CP.bobFreq + ph) * amp + Math.abs(s.dz) * 0.1;
    }
    // 路通换表情：弹一下（放大再回来，同时往上蹿）
    const u = s.pop > 0 ? 1 - s.pop / CP.popTime : 1;
    const popK = s.pop > 0 ? Math.sin(Math.PI * u) * (1 - u * 0.5) : 0;
    this.psg.body.scale.setScalar(1 + CP.popScale * popK);
    this.psg.body.position.y = -CP.pivotY * (1 + CP.popScale * popK) + CP.popUp * popK;
    this.wheel.rotation.z = s.wheel;
    // 测试用统计：动起来了没有（跑局结果里的 cockpit 字段）
    const m = this.stats;
    m.frames++; m.lean = Math.max(m.lean, Math.abs(s.lean)); m.pitch = Math.max(m.pitch, Math.abs(s.pitch)); m.wheel = Math.max(m.wheel, Math.abs(s.wheel)); m.bob = Math.max(m.bob, amp);
  }

  frame(G, dt) {
    if (document.body.classList.contains('cards')) { this.w = 0; return; }   // 卡片阶段小窗藏起来了，不画
    if (!this.w && !this.resize()) return;
    this.showCar(this.carState(G));
    if (this.out.visible) this.outMove.position.z = -(((G.cars[0].z / 1.4) % CP.outStep) + CP.outStep) % CP.outStep;
    if (this.looks) this.animate(G, dt);
    if (CP.fps > 0) {
      const now = performance.now();
      if (now - this.st.lastDraw < 1000 / CP.fps - 1) return;
      this.st.lastDraw = now;
    }
    this.ink.render(this.scene, this.camera);
  }

  // 路通的头在小窗里的横坐标（像素，相对小窗左边）：给气泡尾巴对准用
  lutongHeadX() {
    if (!this.w) return null;
    const o = CP.lookOffset.calm, v = new THREE.Vector3(-CP.seatX + (o.dx || 0), 0.9, o.dz || 0).project(this.camera);
    return (v.x * 0.5 + 0.5) * this.w;
  }

  finish() { const gl = this.ink.r.getContext(); const px = new Uint8Array(4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }
}
