// 多人：驾驶室小窗（只有奶蛙，没有路通）。和单人的 cockpit.js 同一套墨线 + 网点渲染器、同一个镜头思路（从仪表台往回看），
// 只是镜头对准司机座、后围和车顶内衬（小窗的底色）换成这个座位的颜色（一眼看出是哪辆车的），并且会「嘲讽」：
//   转头朝一边看一眼（还是面无表情）→ 换成坐着大笑的造型（naiwa_laugh_drive_squint_wide.glb）笑一阵 → 换回来、头转回去。
// 头转是在顶点 shader 里把脖子以上绕竖轴转（和 laughcut.js 的「头往后仰」同一个办法，这里是左右转）。
// 造型文件载入一次、加工一次（makeVcol），几个小窗共用几何体，各自一套材质。
//
//   const cab = new MiniCab(box, { seatHex })   box 是一个空 div（大小由 CSS 定）
//   await cab.loaded
//   cab.setSeat(hex)                            换底色（别人的小窗每次弹出前换成对方的颜色）
//   cab.setLook({ head, face, neck })         换饰品（look.js 的编号，'' = 不戴），载入完画上
//   cab.play({ laugh: 1.2, turn: +1 | -1 })     turn：+1 = 头往奶蛙自己的左边转（小窗里是画面右边），−1 = 往右边
//   cab.frame(dt, car)                          每帧调；car = 这个座位的车（规则状态，只读）：换道时身体甩、随车速颠。
//                                               idleFps：不笑的时候每秒最多画几帧（0 = 每帧都画）
//   cab.playing / cab.t / cab.ms（最近一次画的毫秒数）
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { fetchBytes } from '../../loader.js';   // MP8：下载走 loader.js（失败自动重试、算进载入画面的进度）
import { InkRenderer } from '../../renderer.js';
import { Builder } from '../../geom.js';
import { Events } from '../../events.js';
import { VIEW } from '../../viewconfig.js';
import { COCKPIT as CP, CP_ZONES } from '../../cockpitconfig.js';
import { MARK, makeVcol, constZC } from '../../cockpit.js';
import { LAUGH } from '../../laughconfig.js';
import { SLOTS, ACC_COLORS, cleanLook, lookKey, laughOk, loadAcc } from './look.js';   // 饰品

// ---- 可调值 ----
export const CAB = {
  ss: 2,
  camPos: [0.33, 1.12, 1.55], camLook: [0.37, 0.76, 0], fov: 28,   // 镜头：对准司机座（司机在 +x），比单人的高、往下看：大笑造型头往后仰、脸朝上，低了只看得到下巴和嘴缝
  idleFps: 30,              // 不笑的时候小窗每秒最多画几帧
  neck: { y: 0.7, z: -0.04, blend: 0.05 },   // 转头的支点（脖子）
  turnMax: 0.72,            // 转头看一眼转多少（弧度，约 41°）
  bodyTurn: 0.3,            // 身子跟着转多少（按头转的比例；整个人绕座位竖轴转，好看出是朝哪边）
  turnIn: 0.16,             // 转过去用多久
  glance: 0.3,              // 转过去以后面无表情看多久，再笑
  laughTurn: 0.55,          // 笑的时候头还转着多少（按 turnMax 的比例）
  back: 0.25,               // 笑完换回来、头转回去用多久
  howl: 1.5,                // 笑的头这么多秒是「一口气」（和录音开头那一口气一样长）：整个人快速抖；之后是一个个「哈」的弹
  shakeHz: 13, shakeRoll: 0.035, shakeSquash: 0.03,
  haEvery: 0.22, haHop: 0.02, haSquash: 0.06, haLean: 0.06,
  popScale: 0.08, popTime: 0.18,   // 换成大笑造型那一下弹一下
  // MP7：小窗只有两百来像素宽，全身镜头里脸只有二三十像素、张开的嘴看成一块黑。笑的那一段改成同单人大笑镜头（laughcut.js）的做法：
  //   硬切成近景（头和上半身，机位按从牙量出来的嘴的位置摆），背后一个白色爆炸框（人和座位颜色的底分开），
  //   两段节奏：先「一口气」（快速抖、镜头慢慢推近），再一个个「哈」（身体压扁回弹往上蹿、镜头每个「哈」砸一下），后段再切到更贴脸、歪一点的镜头。
  howlFrac: 0.42,           // 「一口气」占笑的时间的几成（之后是一个个「哈」）；上限 howl 秒
  close: { back: 0.8, up: 0.26, side: 0.24, down: -0.03, fov: 34, push: 0.88 },   // 近景：机位 = 嘴 + (side × 转头方向, up, back)，看点 = 嘴往下 down（负 = 往上，头顶留在画里）；fov 慢慢推到 push 倍
  close2: { from: 0.64, back: 0.64, up: 0.22, side: 0.2, down: -0.02, fov: 31, roll: 0.07 },   // 后段贴脸（从笑的几成开始，切在下一个「哈」上），镜头歪 roll
  bodyTone: 0.09,           // 小窗里奶蛙身体的网点深浅（单人小窗 cockpitconfig 的身体是 0.17）
  laughTurnClose: 0.35,     // 近景里笑的时候头还转着多少（按 turnMax 的比例；比 laughTurn 小，脸更正对镜头，嘴和眯眼的弧线看得全）
  slam: 1.16, slamTime: 0.07,       // 切进近景时画面从几倍视场砸回来（「冲镜头」）
  haPunch: 0.05,            // 每个「哈」视场角收一下（比例）
  burst: { spikes: 15, rOut: [0.98, 1.22], rIn: [0.66, 0.74], behind: 0.3, refresh: 0.067 },   // 白色爆炸框：尖角数、尖 / 凹处半径（相对画面半高）、在嘴后面多远；每隔 refresh 秒换一批随机
  wallDim: 0.3,             // 后围和车顶内衬 = 座位颜色往墨色压暗这么多（0 号黄座位的底比奶蛙暗一截；边上那条粗边仍是纯座位色）
};
export const LAUGH_FILE = 'naiwa_laugh_drive_squint_wide.glb', CALM_FILE = 'naiwa_drive.glb';

// 分区表：小窗那一套，「书皮」（多人小窗里没有路通、没有书）的编号让给牙（同 laughcut.js 的做法）
// MP7：奶蛙身体的网点在小窗里改稀（CAB.bodyTone）：两百来像素宽时密网点把脸压成一片暗黄，张开的黑嘴就不显
const ZONES = CP_ZONES.map((z) => (z.key === 'book' ? { key: 'teeth', id: z.id, name: '牙', tone: 0, shadow: false, line: true, full: false } : z.key === 'body' ? Object.assign({}, z, { tone: CAB.bodyTone }) : z));
const COLORS = Object.assign({}, CP.colors, { teeth: LAUGH.teethColor, seatTint: '#ddd8cc' }, ACC_COLORS);   // seatTint：后围和车顶内衬（小窗的底色）= 这个座位的颜色
const Z = Object.fromEntries(ZONES.map((z) => [z.key, z.id]));
const C = Object.fromEntries(Object.keys(COLORS).map((n, i) => [n, i]));
const VKEYS = [
  { rgb: MARK.body, zone: Z.body, col: C.naiwaBody }, { rgb: MARK.belly, zone: Z.belly, col: C.belly },
  { rgb: MARK.hand, zone: Z.hand, col: C.hand }, { rgb: MARK.foot, zone: Z.hand, col: C.hand },
  { rgb: MARK.iris, zone: Z.iris, col: C.iris }, { rgb: MARK.pupil, zone: Z.pupil, col: C.pupil },
  { rgb: MARK.mouth, zone: Z.mouth, col: C.mouth }, { rgb: MARK.tongue, zone: Z.tongue, col: C.tongue },
];
const acc = (id) => loadAcc(id, (z) => Z[z], (c) => C[c]);
export const preloadLook = (v) => Promise.all(Object.values(cleanLook(v)).filter(Boolean).map(acc));   // 饰品：先下好，setLook 时马上就有
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const ease = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
const dimHex = (hex, k) => '#' + new THREE.Color(hex).lerp(new THREE.Color('#111111'), k).getHexString();   // MP7：底色压暗
const rnd = (s) => { const x = Math.sin(s * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };   // 同一个 s 永远同一个数（同一时刻画出同一张图）

// 脖子以上绕竖轴转：uYaw = (支点 y, 支点 z, 角度, 过渡半宽)。角度为正 = 往 +x（奶蛙自己的左边）转
const YAW_GLSL = /* glsl */`
uniform vec4 uYaw;
vec2 yawCS(float y) { float a = uYaw.z * smoothstep(uYaw.x - uYaw.w, uYaw.x + uYaw.w, y); return vec2(cos(a), sin(a)); }
vec3 yawP(vec3 p) { vec2 cs = yawCS(p.y); float dz = p.z - uYaw.y; return vec3(p.x * cs.x + dz * cs.y, p.y, uYaw.y - p.x * cs.y + dz * cs.x); }
vec3 yawN(vec3 n, vec3 p) { vec2 cs = yawCS(p.y); return vec3(n.x * cs.x + n.z * cs.y, n.y, -n.x * cs.y + n.z * cs.x); }
`;
function patchYaw(mat, u) {
  const vs = mat.vertexShader;
  if (!vs.includes('void main() {') || !vs.includes('normalMatrix * normal')) { console.warn('多人小窗：renderer.js 的 G-buffer shader 变了，转头没接上'); return false; }
  mat.vertexShader = vs.replace('void main() {', YAW_GLSL + 'void main() {\n  vec3 yp = yawP(position); vec3 yn = yawN(normal, position);')
    .split('vec4(position, 1.0)').join('vec4(yp, 1.0)').replace('normalMatrix * normal', 'normalMatrix * yn');
  mat.uniforms.uYaw = u; mat.needsUpdate = true;
  return true;
}

// 造型：载入 + 加工一次（几个小窗共用几何体）。每个网格记下该用哪种材质：body（顶点色分区）/ line（墨线、牙、无色的）
const cache = {};
export function loadLook(file) {   // MP8：导出，app.js 在载入画面期间先下好两个造型
  return (cache[file] ??= (async () => {
    let gltf;
    try { gltf = await new GLTFLoader().parseAsync(await fetchBytes(LAUGH.modelDir + file), LAUGH.modelDir); } catch (e) { return null; }
    const root = gltf.scene;
    const named = (o, list) => list.includes(o.name) || (o.parent && list.includes(o.parent.name));
    root.traverse((o) => {
      if (!o.isMesh) return;
      const g = o.geometry;
      if (!g.getAttribute('normal')) g.computeVertexNormals();
      o.frustumCulled = false;
      if (o.name === 'prop_glasses_lens') { o.visible = false; return; }
      if (named(o, LAUGH.teethNodes)) { if (g.getAttribute('color')) g.deleteAttribute('color'); constZC(g, Z.teeth, C.teeth); o.userData.mk = 'line'; }
      else if (named(o, LAUGH.lineNodes)) { if (g.getAttribute('color')) g.deleteAttribute('color'); constZC(g, Z.mouth, C.pupil); o.userData.mk = 'line'; }
      else if (g.getAttribute('color')) { makeVcol(g, CP.zoneSmooth); constZC(g, Z.body, C.naiwaBody); o.userData.mk = 'body'; }
      else { constZC(g, Z.body, C.naiwaBody); o.userData.mk = 'line'; }
    });
    return root;
  })());
}

export class MiniCab {
  constructor(box, { seatHex = '#5b6472', idleFps = CAB.idleFps } = {}) {
    this.box = box; this.idleFps = idleFps;
    this.canvas = document.createElement('canvas');
    box.appendChild(this.canvas);
    this.seatHex = seatHex;
    this.colors = Object.assign({}, COLORS, { seatTint: dimHex(seatHex, CAB.wallDim) });
    this.ink = new InkRenderer(this.canvas, { zones: ZONES, colors: this.colors, params: CP.params, duskKeep: [...CP.duskKeep, 'teeth', 'seatTint', ...Object.keys(ACC_COLORS)] });
    this.mode = VIEW.colorMode; this.ink.setMode(this.mode);
    this.onMode = (e) => { this.mode = e.mode; this.ink.setMode(e.mode); this.dirty = true; };
    this.unsub = Events.on('colorMode', this.onMode);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(CAB.fov, 16 / 9, 0.1, 10);
    this.camera.position.fromArray(CAB.camPos); this.camera.lookAt(new THREE.Vector3().fromArray(CAB.camLook));
    this.uYaw = { value: new THREE.Vector4(CAB.neck.y, CAB.neck.z, 0, CAB.neck.blend) };
    this.nBody = this.ink.material({ vkeys: VKEYS }); this.nLine = this.ink.material();
    this.yawOk = patchYaw(this.nBody, this.uYaw) && patchYaw(this.nLine, this.uYaw);
    this.buildCar();
    this.w = 0; this.h = 0; this.lastDraw = -1e9; this.dirty = true; this.ms = 0;
    this.st = { lean: 0, leanV: 0, wheel: 0, clock: 0 };
    this.anim = null; this.playing = false; this.t = 0;
    this.loaded = this.load();
  }

  buildCar() {
    const mat = this.ink.material(), b = new Builder();
    for (const s of [-1, 1]) {   // 两个座位都在（副驾空着）
      const x = s * CP.seatX, h = CP.seatBackTop - 0.2;
      b.box(x, 0.2 + h / 2, CP.seatBackZ, CP.seatBackW, h, 0.12, Z.seat, C.seat);
      b.box(x, CP.seatBackTop + 0.015, CP.seatBackZ - 0.01, CP.seatBackW - 0.06, 0.03, 0.1, Z.seat, C.seat);
      const [hw, hh, hd] = CP.headrest;
      b.box(x, CP.headrestY, CP.headrestZ, hw, hh, hd, Z.seat, C.seat);
      for (const t of [-1, 1]) b.box(x + t * hw * 0.28, (CP.headrestY - hh / 2 + CP.seatBackTop) / 2, CP.headrestZ - 0.02, 0.018, CP.headrestY - hh / 2 - CP.seatBackTop + 0.03, 0.018, Z.wheel, C.wheel);
    }
    const rz = CP.rearZ, ry = CP.roofY;
    b.quad([-1.6, 0, rz], [1.6, 0, rz], [1.6, ry, rz], [-1.6, ry, rz], Z.seat, C.seatTint);   // 后围、车顶内衬用这个座位的颜色（一眼看出是哪辆车的）；后围用座椅的分区（网点密），黄色座位的后围比奶蛙暗一截，分得开
    b.quad([-0.82, 0.86, rz + 0.01], [0.82, 0.86, rz + 0.01], [0.68, 1.2, rz + 0.01], [-0.68, 1.2, rz + 0.01], Z.glass, C.glass);
    b.quad([-1.6, ry, rz], [1.6, ry, rz], [1.6, ry, 1.2], [-1.6, ry, 1.2], Z.trim, C.seatTint);
    b.quad([-1.6, 0.02, 1.2], [1.6, 0.02, 1.2], [1.6, 0.02, rz], [-1.6, 0.02, rz], Z.dash, C.dash);   // 地板（镜头比单人的高，往下看得到座位底下）
    for (const s of [-1, 1]) b.quad([s * 1.0, 0, rz], [s * 1.0, 0, 1.2], [s * 1.0, ry, 1.2], [s * 1.0, ry, rz], Z.seat, C.seatTint);   // MP7：两边车门（近景镜头往一边挪时边上不露空）
    const dz = CP.dashZ;
    b.box(0, (CP.dashTop - 0.4) / 2, dz + 0.25, 3.2, CP.dashTop + 0.4, 0.5, Z.dash, C.dash);
    b.box(0, CP.dashTop + 0.012, dz + 0.04, 3.2, 0.024, 0.08, Z.wheel, C.wheel);
    const car = new THREE.Mesh(b.build(), mat); car.frustumCulled = false; this.scene.add(car);
    this.wheelRoot = new THREE.Group(); this.wheelRoot.position.fromArray(CP.wheelCenter); this.wheelRoot.rotation.x = CP.wheelTilt;
    this.wheel = new THREE.Group();
    const ring = new THREE.TorusGeometry(CP.wheelR, CP.wheelTube, 8, 32); constZC(ring, Z.wheel, C.wheel);
    this.wheel.add(new THREE.Mesh(ring, mat));
    const sb = new Builder(), R = CP.wheelR;
    sb.box(0, 0, 0, 0.06, 0.045, 0.03, Z.wheel, C.wheel);
    for (const a of [0, Math.PI * 0.82, -Math.PI * 0.82]) { sb.setMatrix(new THREE.Matrix4().makeRotationZ(a + Math.PI / 2)); sb.box(R * 0.5, 0, 0, R * 0.95, 0.022, 0.016, Z.wheel, C.wheel); }
    sb.setMatrix(null);
    this.wheel.add(new THREE.Mesh(sb.build(), mat));
    this.wheelRoot.add(this.wheel); this.scene.add(this.wheelRoot);
    this.wheel.traverse((o) => { if (o.isMesh) o.renderOrder = 2; });   // MP7：方向盘和奶蛙在爆炸框之后画（爆炸框不做深度测试，盖住它后面的车里）
    // MP7：近景背后的白色爆炸框。挂在镜头上（总是正对镜头、按视场角缩放，画面上大小不变），先于奶蛙画、不做深度测试：
    // 盖住头后面的头枕、椅背、后围，四角还露出座位颜色；牙的分区（白、不加网点、不受光影、有墨边）
    const B = CAB.burst, n = B.spikes * 2, bg = new THREE.BufferGeometry();
    bg.setAttribute('position', new THREE.BufferAttribute(new Float32Array((n + 1) * 3), 3));
    const nrm = new Float32Array((n + 1) * 3); for (let i = 0; i <= n; i++) nrm[i * 3 + 2] = 1;
    bg.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    const idx = []; for (let i = 0; i < n; i++) idx.push(0, 1 + i, 1 + ((i + 1) % n));
    bg.setIndex(idx); constZC(bg, Z.teeth, C.teeth);
    const bm = this.ink.material(); bm.depthTest = false;
    this.burst = new THREE.Mesh(bg, bm); this.burst.onAfterRender = (r) => r.clearDepth(); this.burst.renderOrder = 1;   // 饰品：爆炸框盖住的头枕、椅背不再挡后面的帽檐
    this.burst.frustumCulled = false; this.burst.visible = false; this.burstSeed = -1;
    this.camera.add(this.burst); this.scene.add(this.camera);
    // 司机：座位 → 腰（摇晃支点）→ 造型
    this.seatG = new THREE.Group(); this.seatG.position.set(CP.seatX, 0, 0);
    this.pivot = new THREE.Group(); this.pivot.position.y = CP.pivotY;
    this.body = new THREE.Group(); this.body.position.y = -CP.pivotY;
    this.pivot.add(this.body); this.seatG.add(this.pivot); this.scene.add(this.seatG);
  }

  async load() {
    const [calm, laugh] = await Promise.all([loadLook(CALM_FILE), loadLook(LAUGH_FILE)]);
    const use = (r) => {
      if (!r) return null;
      const o = r.clone(true);
      o.traverse((m) => { if (m.isMesh && m.userData.mk) { m.material = m.userData.mk === 'body' ? this.nBody : this.nLine; m.renderOrder = 2; } });
      o.rotation.y = CP.naiwaRy; this.body.add(o); return o;
    };
    this.calm = use(calm); this.laugh = use(laugh) || null;
    if (this.laugh) {
      // MP7：嘴的位置（静止姿势、头没转时，从牙量出来，同 laughcut.js），近景的机位按它摆
      this.scene.updateMatrixWorld(true);
      const box = new THREE.Box3(); let any = false;
      this.laugh.traverse((m) => { if (m.isMesh && (LAUGH.teethNodes.includes(m.name) || (m.parent && LAUGH.teethNodes.includes(m.parent.name)))) { box.expandByObject(m); any = true; } });
      this.mouth = any ? box.getCenter(new THREE.Vector3()) : new THREE.Vector3(CP.seatX, 0.86, 0);
      this.laugh.visible = false;
    }
    if (this.look) this.applyLook();
    this.info = { calm: !!this.calm, laugh: !!this.laugh, yaw: this.yawOk };
    this.dirty = true;
    return this.info;
  }

  setSeat(hex) {
    if (this.seatHex === hex) return;
    this.seatHex = hex; this.colors.seatTint = dimHex(hex, CAB.wallDim); this.ink.syncUniforms(); this.ink.setMode(this.mode); this.dirty = true;
  }

  // 饰品：两个姿势各挂一份网格，挂在造型下面，跟着转头 / 摇晃 / 换造型走
  // now = true：新的还没载入时先全摘掉（别人的小窗换人时用，不然会先画上一个人的）
  dropAcc() { for (const m of this.accs || []) m.removeFromParent(); this.accs = []; this.worn = ''; this.dirty = true; }
  setLook(look, now = false) {
    const v = cleanLook(look), k = lookKey(v);
    if (this.look && this.lookKey === k) return this.lookReady;
    this.look = v; this.lookKey = k;
    if (now) this.dropAcc();
    return (this.lookReady = this.applyLook());
  }
  async applyLook() {
    const key = this.lookKey, ids = SLOTS.map((s) => this.look[s.key]).filter(Boolean);
    const got = (await Promise.all(ids.map(async (id) => ({ id, a: await acc(id) })))).filter((x) => x.a);
    if (key !== this.lookKey) return;   // 载入的时候又换了
    this.dropAcc(); this.worn = got.map((x) => x.id).join('|');
    for (const { id, a } of got) for (const [root, g] of [[this.calm, a.calm], [this.laugh, laughOk(id) ? a.laugh : null]]) {
      if (!root || !g) continue;
      const m = new THREE.Mesh(g, this.nLine); m.frustumCulled = false; m.renderOrder = 2; root.add(m); this.accs.push(m);
    }
    this.dirty = true;
  }

  // 嘲讽：laugh = 笑多久（秒）；turn = 往哪边转头
  play({ laugh = 1.2, turn = 1 } = {}) {
    const a = CAB, t1 = a.turnIn, t2 = t1 + a.glance, t3 = t2 + laugh, t4 = t3 + a.back;
    // MP7：「一口气」多长（按笑的时间的比例）；后段贴脸镜头切在 close2.from 之后的第一个「哈」上，离笑完太近就不切
    const howl = Math.min(a.howl, laugh * a.howlFrac);
    let cut = howl + Math.max(0, Math.ceil((laugh * a.close2.from - howl) / a.haEvery)) * a.haEvery;
    if (cut > laugh - 0.3) cut = Infinity;
    this.anim = { turn: turn >= 0 ? 1 : -1, laugh, t1, t2, t3, t4, howl, cut };
    this.t = 0; this.playing = true; this.dirty = true;
  }
  get laughing() { return this.playing && this.anim && this.t >= this.anim.t2 && this.t < this.anim.t3; }
  get duration() { return this.anim ? this.anim.t4 : 0; }

  // 这一刻的姿势（只由时间决定）
  pose(t) {
    const a = this.anim, k = CAB;
    let yaw = 0, laughOn = false, sq = 0, hop = 0, roll = 0, lean = 0, pop = 0, u = 0, beat = 0, howlK = 0;
    if (a) {
      const T = a.turn * k.turnMax, lt = this.mouth ? k.laughTurnClose : k.laughTurn;
      if (t < a.t1) yaw = T * ease(t / a.t1);
      else if (t < a.t2) yaw = T;
      else if (t < a.t3) {
        laughOn = true;
        u = t - a.t2;
        yaw = T * (lt + (1 - lt) * (1 - ease(u / 0.2)));
        if (u < k.popTime) pop = Math.sin(Math.PI * u / k.popTime);
        if (u < a.howl) {   // 一口气：快速抖 + 往后靠
          const w = Math.sin(u * k.shakeHz * Math.PI * 2), w2 = Math.sin(u * k.shakeHz * Math.PI * 2 * 0.5 + 1.3);
          roll = w * k.shakeRoll; sq = w2 * k.shakeSquash; lean = -0.05 * ease(u / 0.15);
          yaw += w * 0.04 * a.turn; howlK = u / a.howl;
        } else {            // 一个个「哈」：压扁回弹、往上蹿、往后甩
          const p = ((u - a.howl) % k.haEvery) / k.haEvery, b = Math.sin(Math.PI * p) * (1 - p);
          sq = -b * k.haSquash; hop = b * k.haHop; lean = -b * k.haLean - 0.03; roll = (Math.floor((u - a.howl) / k.haEvery) % 2 ? 1 : -1) * b * 0.03;
          beat = b; howlK = 1;
        }
      } else if (t < a.t4) yaw = T * lt * (1 - ease((t - a.t3) / (a.t4 - a.t3)));
    }
    return { yaw, laughOn, sq, hop, roll, lean, pop, u, beat, howlK };
  }

  // MP7：镜头。不笑 / 转头看的时候是原来的全身镜头；笑的时候硬切近景（见 CAB.close / close2），背后爆炸框
  aim(p) {
    const cam = this.camera, a = this.anim, k = CAB, close = !!(p.laughOn && this.mouth && a);
    let pos = k.camPos, look = k.camLook, fov = k.fov, roll = 0, dy = 0;
    if (close) {
      const second = p.u >= a.cut, s = second ? k.close2 : k.close, m = this.mouth, side = a.turn;
      pos = [m.x + s.side * side, m.y + s.up, m.z + s.back]; look = [m.x, m.y - s.down, m.z]; dy = s.down;
      const since = second ? p.u - a.cut : p.u;
      fov = s.fov * (second ? 1 : 1 + (k.close.push - 1) * ease(p.howlK));
      if (since < k.slamTime) fov *= 1 + (k.slam - 1) * (1 - since / k.slamTime);   // 切进来那一下画面砸回来
      fov *= 1 - k.haPunch * p.beat;                                               // 每个「哈」收一下
      roll = (s.roll || 0) * side;
    }
    cam.position.fromArray(pos); cam.lookAt(look[0], look[1], look[2]);
    if (roll) cam.rotateZ(roll);
    if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); }
    this.burst.visible = close;
    if (!close) return;
    const B = k.burst, dist = Math.hypot(pos[0] - look[0], pos[1] - look[1], pos[2] - look[2]), D = dist + B.behind;
    const half = D * Math.tan(fov * Math.PI / 360);
    this.burst.position.set(0, dy * D / dist, -D); this.burst.scale.set(half, half, 1);   // 圆心对着嘴
    const seed = Math.floor(p.u / B.refresh);
    if (seed !== this.burstSeed) {   // 换一批随机的尖角
      this.burstSeed = seed;
      const P = this.burst.geometry.getAttribute('position'), n = B.spikes * 2;
      for (let i = 0; i < n; i++) {
        const r0 = rnd(seed * 97 + i), r1 = rnd(seed * 53 + i + 0.5), out = i % 2 === 0;
        const ang = (i + (r0 - 0.5) * 0.5) / n * Math.PI * 2, R = out ? B.rOut[0] + (B.rOut[1] - B.rOut[0]) * r1 : B.rIn[0] + (B.rIn[1] - B.rIn[0]) * r1;
        P.setXYZ(1 + i, Math.cos(ang) * R, Math.sin(ang) * R, 0);
      }
      P.needsUpdate = true;
    }
  }

  resize() {
    const r = this.box.getBoundingClientRect(), w = Math.round(r.width), h = Math.round(r.height);
    if (!w || !h) { this.w = 0; return false; }
    if (w !== this.w || h !== this.h) { this.w = w; this.h = h; this.ink.setSize(w, h, CAB.ss); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.dirty = true; }
    return true;
  }

  frame(dt, car) {
    if (!this.calm) return false;
    dt = Math.min(Math.max(dt, 0), 0.05);
    if (this.playing) { this.t += dt; if (this.t >= this.anim.t4) { this.playing = false; this.anim = null; this.t = 0; this.dirty = true; } }
    // 换道时身体甩、方向盘转、随车速颠（同 cockpit.js，只读车的状态）
    const s = this.st; s.clock += dt;
    let steer = car && car.laneT < 1 ? (car.lane - car.laneFrom) * Math.sin(Math.PI * car.laneT) : 0;
    if (car && car.slide > 0) steer += Math.sin(s.clock * 19) * CP.slideWobble / CP.leanMax;
    if (!car || car.finished || car.out) steer = 0;
    if (dt > 0) { s.leanV += (CP.leanSpring * (-steer * CP.leanMax - s.lean) - CP.leanDamp * s.leanV) * dt; s.lean += s.leanV * dt; s.wheel += (steer * CP.wheelTurn - s.wheel) * (1 - Math.exp(-10 * dt)); }
    const amp = CP.bobAmp * clamp(((car && car.v) || 0) / CP.bobSpeed, 0, 1);
    const p = this.pose(this.t);
    this.uYaw.value.z = p.yaw;
    if (this.laugh) { this.laugh.visible = p.laughOn; this.calm.visible = !p.laughOn; }
    this.pivot.rotation.z = s.lean + p.roll;
    this.pivot.rotation.x = p.lean;
    this.seatG.rotation.y = p.yaw * CAB.bodyTurn;
    this.pivot.position.y = CP.pivotY + Math.sin(s.clock * CP.bobFreq) * amp + p.hop;
    const sc = 1 + p.pop * CAB.popScale;
    this.body.scale.set(sc * (1 - p.sq * 0.5), sc * (1 + p.sq), sc * (1 - p.sq * 0.5));
    this.wheel.rotation.z = s.wheel;
    this.aim(p);
    // 画：笑的时候每帧画；不笑的时候最多 idleFps
    if (!this.w && !this.resize()) return false;
    const now = performance.now();
    if (!this.playing && !this.dirty && this.idleFps > 0 && now - this.lastDraw < 1000 / this.idleFps - 1) return false;
    this.lastDraw = now; this.dirty = false;
    const t0 = performance.now();
    this.ink.render(this.scene, this.camera);
    this.ms = performance.now() - t0;
    return true;
  }

  // 几何体是几个小窗共用的：先放掉这个渲染器手里的那份（别的小窗下次画时自己重新传），不然每回一次大厅就挂住一个旧渲染器
  dispose() { this.unsub(); this.calm = null; try { this.scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); this.ink.r.dispose(); this.ink.r.forceContextLoss(); } catch (e) { /* 没有就算了 */ } }
}
