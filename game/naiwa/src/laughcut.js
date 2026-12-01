// 奶蛙大笑兼用卡：整屏插入的漫画冲击格。奶蛙永远面无表情，只有这一下突然狂笑；这一镜会在整个游戏里反复用。
// 画面：开头闪白 1~2 帧 + 漫画格子砸下来；背景是集中线 + 黄色爆炸框（每隔几帧换一批随机）；
// 中间是墨线 + 网点渲染器画的 3D 奶蛙（低机位、冲镜头，每个「哈」绕脚底弹一下、头往后仰、wide / mid 两个造型轮流换嘴）；
// 「哈」字一个一个蹦出来、绕开脸。结尾硬切走。所有可调值在 laughconfig.js。
// 节奏：有笑声录音（audio/laugh/）就从录音里找「哈」的起点（短窗 RMS 包络 → 峰），没有就用配置里的固定节奏 + 合成占位笑声。
// 画面只看这一镜自己的钟（秒）：同一个时间永远画出同一张图（无头截图用 seek(t)）。
//
// 用法：
//   import { LaughCut } from './laughcut.js';
//   const cut = new LaughCut(document.getElementById('laugh'), { colorMode: 'dusk', audio: { ctx, dest } });
//   await cut.load();               // 载入造型、找录音、算节奏、预热 shader（可以提前做，之后反复 play）
//   cut.play({ onDone });           // 整屏插入，放完（cut.duration 秒）自己藏起来，再调 onDone()
//   cut.frame(dt);                  // 宿主的帧循环里每帧调（不调的话它自己用 requestAnimationFrame 走）
//   cut.pause(true / false)         // 宿主暂停时调（停钟；自己建的 AudioContext 一起暂停）
//   cut.stop()                      // 中途掐掉（不调 onDone）
//   cut.seek(t)                     // 只画 t 秒那一刻并停住（截图用，不出声）
//   cut.setMode('own'|'dusk'|'bw')  // 换色彩模式（也会自动跟 Events 的 colorMode 事件）
//   cut.playing / cut.duration / cut.info（用了哪些文件、哪些是替代、节奏来源、每个「哈」的时间）
// opts：
//   colorMode  'own' | 'dusk' | 'bw'（默认 viewconfig 的 colorMode）
//   eyes       'open' | 'squint'（默认 laughconfig 的 eyes）
//   audio      { ctx, dest } 用宿主的 AudioContext 和输出节点（这样 M 静音管得到）；也可以给一个返回它的函数（play 时才取）；
//              不给 = play 时自己懒建一个 AudioContext；false = 不出声（测试页 audio=0）
//   zIndex     容器的 z-index（默认 60）
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { fetchBytes } from './loader.js';   // INFRA：模型和笑声录音下载失败自动重试
import { InkRenderer } from './renderer.js';
import { Events } from './events.js';
import { VIEW } from './viewconfig.js';
import { COCKPIT as CP, CP_ZONES } from './cockpitconfig.js';
import { MARK, makeVcol, constZC } from './cockpit.js';
import { LAUGH as L } from './laughconfig.js';

// 分区表：小窗那一套，座椅（这一镜用不到）的编号让给牙：白、不加网点、不受光影、有墨边；牙的颜色加在颜色表最后，黄昏模式保持本色
const LZONES = CP_ZONES.map((z) => (z.key === 'seat' ? { key: 'teeth', id: z.id, name: '牙', tone: 0, shadow: false, line: true, full: false } : z));
const LCOLORS = Object.assign({}, CP.colors, { teeth: L.teethColor });
const Z = Object.fromEntries(LZONES.map((z) => [z.key, z.id]));
const C = Object.fromEntries(Object.keys(LCOLORS).map((n, i) => [n, i]));
const VKEYS = [
  { rgb: MARK.body, zone: Z.body, col: C.naiwaBody }, { rgb: MARK.belly, zone: Z.belly, col: C.belly },
  { rgb: MARK.hand, zone: Z.hand, col: C.hand }, { rgb: MARK.foot, zone: Z.hand, col: C.hand },
  { rgb: MARK.iris, zone: Z.iris, col: C.iris }, { rgb: MARK.pupil, zone: Z.pupil, col: C.pupil },
  { rgb: MARK.mouth, zone: Z.mouth, col: C.mouth }, { rgb: MARK.tongue, zone: Z.tongue, col: C.tongue },
];
const FONT = '"Microsoft YaHei UI", "Microsoft YaHei", DengXian, SimHei, sans-serif';
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, k) => a + (b - a) * k;
// 确定的伪随机（同 fx.js）：同一个时间画出来一样
function hash(a, b = 0) { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }

// ---------------- 渲染器的两处小改（只改这一镜自己的 InkRenderer 实例，不动 renderer.js）----------------
// 1) 天空透明：合成 pass 里天空像素输出 (墨色, 线的覆盖率)，缩小 pass 输出预乘 alpha；画布本来就是 alpha 上下文（three r187 总是 alpha: true）
const DOWN_ALPHA_FS = /* glsl */`
precision highp float;
precision highp int;
out vec4 outC;
uniform sampler2D tC; uniform int uSS;
void main() {
  ivec2 o = ivec2(gl_FragCoord.xy) * uSS;
  vec4 s = vec4(0.0);
  for (int y = 0; y < uSS; y++) for (int x = 0; x < uSS; x++) { vec4 c = texelFetch(tC, o + ivec2(x, y), 0); s += vec4(c.rgb * c.a, c.a); }
  outC = s / float(uSS * uSS);
}`;
function patchTransparentSky(ink) {
  const key = 'outC = vec4(col, 1.0);';
  const fs = ink.compMat.fragmentShader;
  if (!fs.includes(key)) { console.warn('大笑兼用卡：renderer.js 的合成 shader 变了，天空透明没接上（背景会被天空色盖住）'); return false; }
  ink.compMat.fragmentShader = fs.replace(key, 'outC = zi == 0 ? vec4(uInk, ink) : vec4(col, 1.0);');
  ink.compMat.needsUpdate = true;
  ink.downMat.fragmentShader = DOWN_ALPHA_FS;
  ink.downMat.needsUpdate = true;
  return true;
}
// 2) 头往后仰：顶点 shader 里把脖子以上绕 x 轴转（uBend = 支点 y, 支点 z, 后仰角, 过渡半宽），过渡区平滑
const BEND_GLSL = /* glsl */`
uniform vec4 uBend;
vec2 bendCS(float y) { float a = -uBend.z * smoothstep(uBend.x - uBend.w, uBend.x + uBend.w, y); return vec2(cos(a), sin(a)); }
vec3 bendP(vec3 p) { vec2 cs = bendCS(p.y); vec2 d = vec2(p.y - uBend.x, p.z - uBend.y); return vec3(p.x, uBend.x + d.x * cs.x - d.y * cs.y, uBend.y + d.x * cs.y + d.y * cs.x); }
vec3 bendN(vec3 n, vec3 p) { vec2 cs = bendCS(p.y); return vec3(n.x, n.y * cs.x - n.z * cs.y, n.y * cs.y + n.z * cs.x); }
`;
// 同一个弯折在 JS 里算一遍（「哈」字绕开的脸、手的位置跟着弯过去）；b = uBend 的 (x, y, z, w)
const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
function bendPoint(p, b) {
  const a = -b.z * smooth(b.x - b.w, b.x + b.w, p.y), c = Math.cos(a), s = Math.sin(a), dy = p.y - b.x, dz = p.z - b.y;
  return new THREE.Vector3(p.x, b.x + dy * c - dz * s, b.y + dy * s + dz * c);
}
function patchBend(mat, uBend) {
  const vs = mat.vertexShader;
  if (!vs.includes('void main() {') || !vs.includes('normalMatrix * normal')) { console.warn('大笑兼用卡：renderer.js 的 G-buffer shader 变了，头后仰没接上'); return; }
  mat.vertexShader = vs.replace('void main() {', BEND_GLSL + 'void main() {\n  vec3 bp = bendP(position); vec3 bn = bendN(normal, position);')
    .split('vec4(position, 1.0)').join('vec4(bp, 1.0)').replace('normalMatrix * normal', 'normalMatrix * bn');
  mat.uniforms.uBend = uBend;
  mat.needsUpdate = true;
}

// ---------------- 声音 ----------------
function decodeOffline(ab) {
  const Off = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!Off) return Promise.reject(new Error('没有 OfflineAudioContext'));
  return new Off(1, 1, 44100).decodeAudioData(ab);
}

// 从录音里找「哈」：短窗 RMS 包络 → 局部峰（够高、和上一个峰之间回落够深、隔得够开）→ 往前找到上升过半的地方当起点
// 包络：短窗 RMS，再 1-2-1 抹一下；第 i 个值对应时间 (i * hop + win / 2) / sr（从 t0 算起再加 t0）
export function envelope(buf, t0, t1, A = L.audio) {
  const sr = buf.sampleRate, nch = buf.numberOfChannels;
  const chans = Array.from({ length: nch }, (_, c) => buf.getChannelData(c));
  const i0 = Math.max(0, Math.floor(t0 * sr)), i1 = Math.min(buf.length, Math.floor(t1 * sr));
  const win = Math.max(1, Math.round(A.win * sr)), hop = Math.max(1, Math.round(A.hop * sr));
  const raw = [];
  for (let s = i0; s + win <= i1; s += hop) {
    let e = 0;
    for (const d of chans) for (let k = 0; k < win; k += 2) { const v = d[s + k]; e += v * v; }
    raw.push(Math.sqrt(e / (Math.ceil(win / 2) * nch)));
  }
  const env = raw.map((v, i) => ((raw[i - 1] ?? v) + 2 * v + (raw[i + 1] ?? v)) / 4);
  let max = 0; for (const v of env) max = Math.max(max, v);
  return { env, max, at: (i) => (i * hop + win / 2) / sr };
}

// 返回 [{ t, a, hold? }]：t = 起点（秒，相对 t0），a = 相对强度；hold = 这一声是拖长的大笑（秒），画面上按「一口气笑」处理
export function detectHa(buf, t0, t1, A = L.audio) {
  const sr = buf.sampleRate, hop = Math.max(1, Math.round(A.hop * sr)), win = Math.max(1, Math.round(A.win * sr));
  const { env, max, at } = envelope(buf, t0, t1, A);
  if (max <= 1e-5) return [];
  const out = findPeaks(env, max, A, hop, win, sr);
  // 拖长的一段：包络一直不低于最大值的 sustainRel、持续至少 sustainMin 秒 → 一个「哈」带 hold；里面的峰不算（只是一口气里的起伏）
  if (!(A.sustainMin > 0)) return out;
  const segs = [];
  for (let i = 0; i < env.length;) {
    if (env[i] < A.sustainRel * max) { i++; continue; }
    let j = i; while (j + 1 < env.length && env[j + 1] >= A.sustainRel * max) j++;
    if (at(j) - at(i) >= A.sustainMin) segs.push([at(i), at(j)]);
    i = j + 1;
  }
  if (!segs.length) return out;
  const res = [];
  for (const h of out) {
    const sg = segs.find(([a, b]) => h.t > a + 0.06 && h.t < b);
    if (!sg) res.push(h);
  }
  for (const [a, b] of segs) {
    // 一段的开头：用段起点前后 0.06 秒内的那个起点，没有就补一个
    let h = res.find((x) => Math.abs(x.t - a) <= 0.06 || (x.t <= a + 0.06 && x.t >= a - 0.15));
    if (!h) { h = { t: +Math.max(0, a - 0.02).toFixed(3), a: 1 }; res.push(h); }
    h.hold = +(b - h.t).toFixed(3);
  }
  return res.sort((x, y) => x.t - y.t);
}

function findPeaks(env, max, A, hop, win, sr) {
  const peaks = [];
  for (let i = 1; i < env.length - 1; i++) {
    if (!(env[i] >= env[i - 1] && env[i] > env[i + 1] && env[i] > A.peakRel * max)) continue;
    const last = peaks[peaks.length - 1];
    if (last) {
      let valley = Infinity; for (let j = last.i; j <= i; j++) valley = Math.min(valley, env[j]);
      const gap = (i - last.i) * hop / sr;
      if (gap < A.minGap || valley > A.valleyRel * Math.min(env[last.i], env[i])) { if (env[i] > env[last.i]) last.i = i; continue; }
    }
    peaks.push({ i });
  }
  return peaks.slice(0, A.maxHa).map(({ i }, n, arr) => {
    // 往前找起点：不越过和上一个「哈」之间的最低点；中间允许小起伏（开头的气声和元音之间常有个小坑）
    let lo = 0;
    if (n > 0) { lo = arr[n - 1].i; for (let k = arr[n - 1].i; k <= i; k++) if (env[k] < env[lo]) lo = k; }
    let j = i; while (j > lo && env[j - 1] >= A.onsetRel * env[i]) j--;
    return { t: +((j * hop + win / 2) / sr).toFixed(3), a: +(env[i] / max).toFixed(3) };
  });
}

let noiseBuf = null;
// 合成占位笑声：一串短的浊音「哈」（锯齿波过三个共振峰 + 开头一点气声），音高一路往下掉
function synthLaugh(ctx, out, t0) {
  const P = L.placeholder, n = P.rhythm.length;
  if (!noiseBuf || noiseBuf.sampleRate !== ctx.sampleRate) {
    noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.5), ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = hash(i, 77) * 2 - 1;
  }
  const nodes = [];
  P.rhythm.forEach((h, i) => {
    const t = t0 + h, k = n > 1 ? i / (n - 1) : 0, f = lerp(P.f0[0], P.f0[1], k);
    const len = P.burst + (i === n - 1 ? P.lastLong : 0), a = P.vol * (P.strength[i] ?? 1);
    const o = ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(f * 1.05, t); o.frequency.exponentialRampToValueAtTime(f * (1 - P.drop), t + len);
    const vg = ctx.createGain(); vg.gain.value = 0;   // FIX3：默认 1，起声没对齐采样点时会漏一下满音量的爆音
    vg.gain.setValueAtTime(0.0001, t); vg.gain.linearRampToValueAtTime(a, t + P.breath * 0.6);
    vg.gain.setValueAtTime(a, t + len * 0.35); vg.gain.exponentialRampToValueAtTime(0.0008, t + len);
    P.formants.forEach(([fr, q], j) => {
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = fr; bp.Q.value = q;
      const fg = ctx.createGain(); fg.gain.value = [2.2, 1.3, 0.5][j] ?? 0.4;
      o.connect(bp); bp.connect(fg); fg.connect(vg);
    });
    vg.connect(out);
    o.start(t); o.stop(t + len + 0.02);
    const ns = ctx.createBufferSource(); ns.buffer = noiseBuf;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1400;
    const ng = ctx.createGain(); ng.gain.value = 0; ng.gain.setValueAtTime(0.0001, t - 0.005); ng.gain.linearRampToValueAtTime(a * 0.5, t + 0.008); ng.gain.exponentialRampToValueAtTime(0.0008, t + P.breath);
    ns.connect(hp); hp.connect(ng); ng.connect(out);
    ns.start(Math.max(ctx.currentTime, t - 0.005), (i * 0.037) % 0.4, P.breath + 0.02);
    nodes.push(o, ns);
  });
  return nodes;
}

// 自检用：把合成占位笑声离线渲染成 AudioBuffer（不出声），拿来喂 detectHa，看找「哈」的那一套对不对
export function renderPlaceholderOffline(sr = 44100) {
  const P = L.placeholder, dur = P.rhythm[P.rhythm.length - 1] + P.lastLong + 0.5;
  const oc = new OfflineAudioContext(1, Math.ceil(dur * sr), sr);
  synthLaugh(oc, oc.destination, 0);
  return oc.startRendering();
}

// ---------------- 兼用卡 ----------------
export const LC = { Z, C, FONT, hash, patchBend, synthLaugh, bendPoint };   // FIX8：第 8 段的双人大笑（laughduo8.js）继承这个类，要用这里的工具
export class LaughCut {
  constructor(box, opts = {}) {
    this.box = box; this.opts = opts;
    this.mode = opts.colorMode || VIEW.colorMode;
    this.eyes = opts.eyes || L.eyes;
    this.poseName = L.poses[opts.pose] ? opts.pose : L.pose;
    this.P = L.poses[this.poseName];
    box.innerHTML = '';
    box.style.cssText = `position:fixed;left:0;top:0;width:100%;height:100%;z-index:${opts.zIndex ?? 60};display:none;overflow:hidden;`;
    this.cv = document.createElement('canvas');
    this.cv.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;display:block;';
    box.appendChild(this.cv);
    this.g = this.cv.getContext('2d');
    this.glc = document.createElement('canvas');   // 3D 奶蛙画在这里（不进 DOM），每帧贴进 2D 画布的格子里
    this.ink = new InkRenderer(this.glc, { zones: LZONES, colors: LCOLORS, params: Object.assign({}, CP.params, L.ink), duskKeep: [...CP.duskKeep, 'teeth'] });
    this.skyClear = patchTransparentSky(this.ink);
    this.ink.setMode(this.mode);
    const B = this.P.bend;
    this.uBend = { value: new THREE.Vector4(B.pivotY, B.pivotZ, 0, B.blend) };
    this.bodyMat = this.ink.material({ vkeys: VKEYS }); patchBend(this.bodyMat, this.uBend);
    this.lineMat = this.ink.material(); patchBend(this.lineMat, this.uBend);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(this.P.shots[0].fov, 16 / 9, 0.05, 20);
    this.fig = new THREE.Group(); this.fig.rotation.y = this.P.figureRy || 0;   // 朝向
    this.bob = new THREE.Group(); this.fig.add(this.bob);              // 弹、仰、歪都绕脚底（原点）
    this.scene.add(this.fig);
    this.W = 0; this.H = 0;
    this.t = 0; this.playing = false; this.paused = false; this.hostAt = -1e9;
    this.duration = 0; this.rhythm = []; this.info = null;
    this.unsub = Events.on('colorMode', (e) => this.setMode(e.mode));
    // 窗口改尺寸：停在某一刻（seek）时按新尺寸重画（无头截图时窗口尺寸会在载入后才定下来）
    this.onWinResize = () => { if (this.wide && this.box.style.display !== 'none' && this.box.style.visibility !== 'hidden') this.draw(this.t); };
    addEventListener('resize', this.onWinResize);
  }

  // ---- 载入 ----
  async load() {
    if (this.loaded) return this.loaded;
    this.loaded = (async () => {
      const files = this.P.files[this.eyes] || this.P.files.squint;
      const cache = {};
      const get = (f) => (cache[f] ??= this.loadModel(f));
      const used = {}, fellBack = {};
      const pick = async (k) => {
        let r = await get(files[k]);
        if (r) { used[k] = files[k]; return r; }
        fellBack[k] = true; used[k] = L.fallback;
        r = await get(L.fallback);
        if (!r) throw new Error('大笑兼用卡：连替代造型 ' + L.fallback + ' 都载入不了');
        return r;
      };
      const [wide, mid] = await Promise.all([pick('wide'), pick('mid')]);
      this.wide = wide; this.mid = mid;
      this.bob.add(wide); if (mid !== wide) this.bob.add(mid);
      // 手的圈：从 wide 造型里量出来的手（手的顶点色）中心 + 半径；量不到（替代造型也有手，一般量得到）就不绕开手
      const hm = wide.userData.hands;
      this.hands = hm ? { c: hm.c, r: hm.r + (this.P.handsPad || 0) } : null;
      await this.loadAudio();
      // 字：每个「哈」一个；拖长的一口气后面每隔 charEvery 秒跟一个「啊」（快到结尾的不跟）
      this.lets = [];
      for (const h of this.rhythm) {
        this.lets.push({ t: h.t, a: h.a, ch: L.char });
        if (h.hold) for (let u = h.t + L.howl.charEvery; u < h.t + h.hold - 0.1; u += L.howl.charEvery) this.lets.push({ t: u, a: h.a, ch: L.howl.char });
      }
      this.info = { pose: this.poseName, eyes: this.eyes, files: used, fellBack, audio: this.audioName || null, placeholder: !this.buf,
        hands: hm ? { c: hm.c.toArray().map((v) => +v.toFixed(3)), r: +hm.r.toFixed(3) } : null, mouthC: wide.userData.mouth ? wide.userData.mouth.toArray().map((v) => +v.toFixed(3)) : null,
        normalsKept: wide.userData.normalsKept, teeth: wide.userData.teeth,
        rhythmSource: this.rhythmSource, rhythm: this.rhythm, duration: +this.duration.toFixed(3), skyClear: this.skyClear };
      // 预热：按当前窗口尺寸画一张，shader 先编好，第一次 play 不卡
      this.resize(true); this.setVisible(true, true); this.pose(0.5); this.renderGL(); this.setVisible(false);
      return this.info;
    })();
    return this.loaded;
  }

  async loadModel(file) {
    let gltf;
    // INFRA：下载走 loader.js：文件确实没有（404）才换替代；取不到的先重试，重试完还不行会提示玩家，然后才换替代
    try { const bytes = await fetchBytes(L.modelDir + file, { optional: true }); if (!bytes) return null; gltf = await new GLTFLoader().parseAsync(bytes, L.modelDir); } catch (e) { return null; }   // 还没有这个文件：调用方换替代
    const root = gltf.scene;
    root.updateMatrixWorld(true);
    const named = (o, list) => list.includes(o.name) || (o.parent && list.includes(o.parent.name));
    const hand = new THREE.Vector3(...MARK.hand.map((v) => v / 255)), handPts = [], mouthBox = new THREE.Box3();
    let normalsKept = true, teeth = 0;
    root.traverse((o) => {
      if (!o.isMesh) return;
      const g = o.geometry;
      if (!g.getAttribute('normal')) { g.computeVertexNormals(); normalsKept = false; }   // 模型自带法线就照用（口腔故意统一朝下）
      const pos = g.getAttribute('position');
      if (named(o, L.teethNodes)) {
        teeth++;
        if (g.getAttribute('color')) g.deleteAttribute('color');
        constZC(g, Z.teeth, C.teeth); o.material = this.lineMat;
        for (let i = 0; i < pos.count; i++) mouthBox.expandByPoint(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld));
      } else if (named(o, L.lineNodes)) { if (g.getAttribute('color')) g.deleteAttribute('color'); constZC(g, Z.mouth, C.pupil); o.material = this.lineMat; }
      else if (g.getAttribute('color')) {
        // 量手：顶点色最接近手色的顶点（makeVcol 会删掉 color，先量）
        const col = g.getAttribute('color'), c = new THREE.Vector3();
        for (let i = 0; i < col.count; i++) {
          c.set(col.getX(i), col.getY(i), col.getZ(i));
          if (c.distanceToSquared(hand) < 0.004) handPts.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld));
        }
        makeVcol(g, CP.zoneSmooth); constZC(g, Z.body, C.naiwaBody); o.material = this.bodyMat;
      }
      else { constZC(g, Z.body, C.naiwaBody); o.material = this.lineMat; }
      o.frustumCulled = false;
    });
    if (handPts.length > 20) {
      const box = new THREE.Box3().setFromPoints(handPts), c = box.getCenter(new THREE.Vector3());
      let r = 0; for (const p of handPts) r = Math.max(r, p.distanceTo(c));
      root.userData.hands = { c, r };
    }
    if (teeth) root.userData.mouth = mouthBox.getCenter(new THREE.Vector3());
    root.userData.normalsKept = normalsKept; root.userData.teeth = teeth;
    return root;
  }

  async loadAudio() {
    const A = L.audio, P = L.placeholder;
    this.buf = null; this.audioName = null;
    for (const n of (this.opts.noFile ? [] : A.names)) {   // opts.noFile：不找录音（测占位节奏用）
      let ab;
      try { ab = await fetchBytes(A.dir + n, { optional: true, init: { cache: 'no-store' } }); } catch (e) { continue; }   // INFRA：404 = 没有这个录音（不重试不提示）；取不到 = 重试
      if (!ab) continue;
      try { this.buf = await decodeOffline(ab); this.audioName = n; break; }
      catch (e) { console.warn('大笑兼用卡：笑声文件解不开 ' + n + '：' + e.message); }
    }
    if (this.buf) {
      const t0 = clamp(A.start || 0, 0, this.buf.duration), t1 = A.end > 0 ? Math.min(A.end, this.buf.duration) : this.buf.duration;
      this.trim = [t0, Math.max(t0, t1)];
      this.duration = clamp(this.trim[1] - this.trim[0], L.minDur, L.maxDur);
      const ha = detectHa(this.buf, this.trim[0], this.trim[1]).filter((h) => h.t < this.duration);
      if (ha.length) { this.rhythm = ha; this.rhythmSource = 'audio'; return; }
    }
    this.rhythm = P.rhythm.map((t, i) => ({ t, a: P.strength[i] ?? 1 }));
    this.rhythmSource = 'config';
    if (!this.buf) this.duration = clamp(P.rhythm[P.rhythm.length - 1] + P.lastLong + L.tailAfterLast, L.minDur, L.maxDur);
  }

  // ---- 放 ----
  play({ onDone } = {}) {
    if (!this.wide) { console.warn('大笑兼用卡：还没 load() 完就 play()'); return; }
    this.stopSound();
    this.onDone = onDone || null;
    this.t = 0; this.playing = true; this.paused = false;
    this.setVisible(true);
    this.startSound();
    this.draw(0);
    cancelAnimationFrame(this.raf);
    let last = performance.now();
    const loop = (now) => {
      if (!this.playing) return;
      const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
      if (now - this.hostAt > 250) this.tick(dt);   // 宿主没在调 frame()：自己走
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  frame(dt) { this.hostAt = performance.now(); if (this.playing) this.tick(dt); }

  tick(dt) {
    if (!this.playing || this.paused) return;
    const s = this.snd;
    if (s && s.ctx.state === 'running') this.t = Math.max(this.t, s.ctx.currentTime - s.t0);   // 有声音时跟声音的钟走，口型不漂
    else this.t += dt;
    if (this.t >= this.duration) { this.finish(); return; }
    this.draw(this.t);
  }

  finish() {
    const cb = this.onDone;
    this.stop();
    if (cb) cb();
  }

  stop() {
    this.playing = false; this.onDone = null;
    cancelAnimationFrame(this.raf);
    this.stopSound();
    this.setVisible(false);
  }

  pause(p) {
    this.paused = !!p;
    if (this.ownCtx) { if (p) this.ownCtx.suspend(); else this.ownCtx.resume(); }
  }

  seek(t) {
    this.playing = false; cancelAnimationFrame(this.raf);
    this.t = clamp(t, 0, Math.max(0, this.duration - 1e-3));
    this.setVisible(true);
    this.draw(this.t);
  }

  setMode(mode) { this.mode = mode; this.ink.setMode(mode); this.tonePat = null; if (this.box.style.display !== 'none' && this.wide) this.draw(this.t); }

  setVisible(v, offscreen) {
    this.box.style.display = v ? 'block' : 'none';
    this.box.style.visibility = offscreen ? 'hidden' : 'visible';
    if (!v) this.box.style.visibility = 'visible';
  }

  dispose() { this.stop(); if (this.unsub) this.unsub(); removeEventListener('resize', this.onWinResize); this.ink.r.dispose(); if (this.ownCtx) this.ownCtx.close(); }

  // ---- 声音 ----
  startSound() {
    const o = this.opts.audio;
    if (o === false) return;
    const a = typeof o === 'function' ? o() : o;
    let ctx = a && a.ctx, dest = a && a.dest;
    if (!ctx) {
      if (!this.ownCtx) { try { this.ownCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; } }
      ctx = this.ownCtx; dest = ctx.destination;
      if (ctx.state === 'suspended') ctx.resume();
    }
    dest = dest || ctx.destination;
    try {
      const t0 = ctx.currentTime + 0.02;
      const g = ctx.createGain(); g.gain.value = this.buf ? L.audio.vol : 1; g.connect(dest);
      let nodes;
      if (this.buf) { const s = ctx.createBufferSource(); s.buffer = this.buf; s.connect(g); s.start(t0, this.trim[0], this.duration); nodes = [s]; }
      else nodes = synthLaugh(ctx, g, t0);
      this.snd = { ctx, g, nodes, t0 };
    } catch (e) { console.warn('大笑兼用卡：出声失败 ' + e.message); this.snd = null; }
  }

  stopSound() {
    const s = this.snd; if (!s) return;
    this.snd = null;
    try { s.g.gain.setValueAtTime(0, s.ctx.currentTime); for (const n of s.nodes) { try { n.stop(); } catch (e) { /* 已经停了 */ } } setTimeout(() => s.g.disconnect(), 100); } catch (e) { /* 上下文已关 */ }
  }

  // ---- 尺寸 ----
  resize(force) {
    let w = this.box.clientWidth, h = this.box.clientHeight;
    if (!w || !h) { w = innerWidth; h = innerHeight; }
    if (force || w !== this.W || h !== this.H) {
      this.W = w; this.H = h;
      this.cv.width = w; this.cv.height = h;
      this.ink.setSize(w, h, L.ss);
      this.camera.aspect = w / h;
    }
  }

  // ---- t 秒时的身体：每个「哈」压扁回弹、往后甩、左右歪、往上蹿；头往后仰；换嘴 ----
  pose(t) {
    const R = this.rhythm, pr = L.pulseRise, w = 2 * Math.PI * L.springHz;
    const HW = L.howl;
    let sq = 0, back = 0, roll = 0, last = -1, trem = 0, push = 0;
    for (let i = 0; i < R.length; i++) {
      const tau = t - R[i].t; if (tau < 0) break;
      last = i;
      const a = R[i].a;
      sq += a * Math.exp(-tau * L.springDecay) * Math.sin(w * tau);
      const g = (tau / pr) * Math.exp(1 - tau / pr);
      back += a * g; roll += a * g * (i % 2 ? 1 : -1);
      if (R[i].hold) {
        // 一口气大笑：抽到底、抖着撑住，结束后松回来；镜头推近
        const h = R[i].hold, up = 1 - Math.pow(1 - clamp(tau / HW.rise, 0, 1), 2);
        const k = up * (tau < h ? 1 : Math.exp(-(tau - h) * HW.release));
        back += a * HW.back * k; trem += k;
        push = Math.max(push, clamp(tau / h, 0, 1));
      }
    }
    const P = this.P;
    const base = (P.leanBase || 0) * clamp((t - L.flashTime) / 0.25, 0, 1);
    const b = this.bob, ph = 2 * Math.PI * HW.shakeHz * t;
    const shk = trem * HW.shakeSquash * Math.sin(ph * 1.13);
    b.scale.set(1 + 0.5 * P.squash * sq - 0.5 * shk, 1 - P.squash * sq + shk, 1 + 0.5 * P.squash * sq - 0.5 * shk);
    b.rotation.set(-(base + P.leanPulse * back), 0, P.rollPulse * roll + trem * HW.shakeRoll * Math.sin(ph));
    b.position.set(trem * HW.shakeX * Math.sin(ph * 0.71 + 1.3), P.hop * back, 0);
    this.uBend.value.z = P.headBack * back;
    const wide = last < 0 || t - R[last].t < Math.max(L.flapOpen, R[last].hold || 0);
    if (this.wide !== this.mid) { this.wide.visible = wide; this.mid.visible = !wide; }
    this.mouth = wide ? 'wide' : 'mid';
    // 镜头：按整镜的几分之几硬切；第一个镜头开头冲镜头（视场角从 zoomFrom 倍收到 1 倍，冲过头一点再回来）
    const si = this.shotAt(t), S = P.shots[si];
    let k = 1;
    if (si === 0) {
      const u = clamp((t - L.flashTime) / L.zoomTime, 0, 1);
      const e = 1 - Math.pow(1 - u, 3);
      const over = L.zoomOvershoot * Math.sin(Math.PI * clamp((t - L.flashTime - L.zoomTime) / 0.12, 0, 1));
      k = lerp(L.zoomFrom, 1, e) - over;
    }
    if (si === 0) k *= lerp(1, HW.push, push * push * (3 - 2 * push));   // 一口气大笑时慢慢推近，之后保持（只在第一个镜头）
    this.shot = si;
    this.camera.fov = S.fov * k;
    this.camera.position.fromArray(S.pos);
    this.camera.up.set(0, 1, 0);
    const cs = trem * HW.camShake;
    this.camera.lookAt(new THREE.Vector3(S.look[0] + cs * Math.sin(ph * 0.83), S.look[1] + cs * Math.sin(ph * 1.27 + 2), S.look[2]));
    if (S.roll) this.camera.rotateZ(S.roll);
    this.camera.updateProjectionMatrix();
  }

  // t 秒时用第几个镜头；shotStart(i) = 那个镜头从第几秒开始
  // 切点对到「哈」的起点上（from 那一刻之后 0.3 秒内最近的一个「哈」，没有就照 from），切在拍子上
  shotStart(i) {
    if (i === 0) return 0;
    const want = this.P.shots[i].from * this.duration, h = this.rhythm.find((r) => r.t >= want - 0.04);
    return h && h.t - want < 0.3 ? h.t : want;
  }
  shotAt(t) { let i = 0; for (let j = 1; j < this.P.shots.length; j++) if (t >= this.shotStart(j)) i = j; return i; }

  renderGL() { this.ink.render(this.scene, this.camera); }

  // 模型坐标里的一个圈（中心 + 半径）投到画面上：像素位置和半径（跟着弯折、弹、转）
  circle(c, rad) {
    const p = this.bob.localToWorld(bendPoint(c, this.uBend.value));
    const q = p.clone().project(this.camera);
    const side = p.clone().add(new THREE.Vector3(rad, 0, 0).applyQuaternion(this.camera.quaternion)).project(this.camera);
    return { x: (q.x * 0.5 + 0.5) * this.W, y: (0.5 - q.y * 0.5) * this.H, r: Math.hypot((side.x - q.x) * 0.5 * this.W, (side.y - q.y) * 0.5 * this.H) };
  }

  // 脸（集中线、爆炸框对准它，「哈」字绕开）；手的圈放在 f.hands（「哈」字也绕开）
  face() {
    this.scene.updateMatrixWorld();
    const f = this.circle(new THREE.Vector3().fromArray(this.P.faceCentre), this.P.faceR);
    f.hands = this.hands ? this.circle(this.hands.c, this.hands.r) : null;
    return f;
  }

  // ---- 画 t 秒那一刻 ----
  draw(t) {
    this.resize();
    const g = this.g, W = this.W, H = this.H, sc = H / 720, col = L.colors[this.mode] || L.colors.own;
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (t < L.flashTime) { g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H); return; }   // 闪白
    this.pose(t); this.renderGL();
    const f = this.face();
    // 格子砸下来 + 落定后抖
    const ts = t - L.flashTime, u = clamp(ts / L.slamTime, 0, 1), k = u * u;
    let s = lerp(L.slamFrom, 1, k), tilt = lerp(L.slamTilt, L.panelTilt, k);
    let sx = 0, sy = 0, tl = ts - L.slamTime, shake = L.shakeTime;
    if (this.shot > 0) {   // 切到后面的镜头：整格再砸一下、再抖
      const tr = t - this.shotStart(this.shot), ur = clamp(tr / L.recutTime, 0, 1);
      s = lerp(L.recutSlam, 1, ur * ur); tilt = lerp(-L.panelTilt * 2, L.panelTilt, ur);
      tl = tr - L.recutTime; shake = L.recutShake;
    }
    if (tl >= 0 && tl < shake) {
      const amp = L.shakeAmp * sc * Math.pow(1 - tl / shake, 2), fi = Math.floor(tl / 0.017) + this.shot * 97;
      sx = (hash(fi, 11) * 2 - 1) * amp; sy = (hash(fi, 12) * 2 - 1) * amp;
    }
    g.fillStyle = col.gutter; g.fillRect(0, 0, W, H);
    g.save();
    g.translate(W / 2 + sx, H / 2 + sy); g.rotate(tilt); g.scale(s, s); g.translate(-W / 2, -H / 2);
    const m = L.margin * H;
    g.save();
    g.beginPath(); g.rect(m, m, W - 2 * m, H - 2 * m); g.clip();
    g.fillStyle = col.paper; g.fillRect(0, 0, W, H);
    const batch = Math.floor(t / L.refresh);
    this.burst(f, batch, col, sc);
    this.focusLines(f, batch, col, sc);
    g.drawImage(this.glc, 0, 0, W, H);
    g.restore();
    this.letters(t, f, batch, col, sc);
    g.lineWidth = L.border * sc; g.strokeStyle = col.ink; g.lineJoin = 'miter';
    g.strokeRect(m, m, W - 2 * m, H - 2 * m);
    g.restore();
  }

  burst(f, batch, col, sc) {
    const g = this.g, H = this.H, n = L.burstSpikes, rot = hash(batch, 3) * Math.PI;
    g.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const a = rot + i / (n * 2) * Math.PI * 2 + (hash(batch, i + 200) - 0.5) * 0.08;
      const r = i % 2 === 0 ? lerp(L.burstR[0], L.burstR[1], hash(batch, i)) * H : lerp(L.burstIn[0], L.burstIn[1], hash(batch, i + 100)) * H;
      g.lineTo(f.x + Math.cos(a) * r * 1.35, f.y + Math.sin(a) * r);
    }
    g.closePath();
    g.fillStyle = col.burstTone > 0 ? this.tone(col.burstTone, col.ink) : col.acc;
    g.fill();
    g.lineWidth = L.burstOutline * sc; g.strokeStyle = col.ink; g.lineJoin = 'miter'; g.stroke();
  }

  // 黑白模式的网点（45° 圆点），填色用
  tone(cov, ink) {
    if (this.tonePat) return this.tonePat;
    const cell = 6, c = document.createElement('canvas'); c.width = c.height = cell;
    const x = c.getContext('2d'); x.fillStyle = '#ffffff'; x.fillRect(0, 0, cell, cell);
    x.fillStyle = ink; x.beginPath(); x.arc(cell / 2, cell / 2, Math.sqrt(cov / Math.PI) * cell, 0, Math.PI * 2); x.fill();
    const p = this.g.createPattern(c, 'repeat');
    if (p.setTransform) p.setTransform(new DOMMatrix().rotate(45));
    return (this.tonePat = p);
  }

  focusLines(f, batch, col, sc) {
    const g = this.g, W = this.W, H = this.H, n = L.lines, rx = L.holeRx * W, ry = L.holeRy * H, far = Math.hypot(W, H) * 1.2;
    g.fillStyle = col.ink;
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const a = (i + hash(batch, i + 900)) / n * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      const e = 1 / Math.sqrt((ca * ca) / (rx * rx) + (sa * sa) / (ry * ry));
      const rIn = e * (1 + lerp(L.holeJitter[0], L.holeJitter[1], hash(batch, i + 1999)));
      const w = lerp(L.lineWidth[0], L.lineWidth[1], Math.pow(hash(batch, i + 2555), 1.6)) * sc * far / (H * 0.6);
      const nx = -sa, ny = ca;
      g.moveTo(f.x + ca * rIn, f.y + sa * rIn);
      g.lineTo(f.x + ca * far + nx * w / 2, f.y + sa * far + ny * w / 2);
      g.lineTo(f.x + ca * far - nx * w / 2, f.y + sa * far - ny * w / 2);
      g.closePath();
    }
    g.fill();
  }

  // 「哈」：每个起点蹦一个，位置按 slots 轮流，落进脸的圈就推出去；墨边 + 白 / 黄填色，歪着、抖着
  letters(t, f, batch, col, sc) {
    const g = this.g, W = this.W, H = this.H, R = this.lets, N = R.length;
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    let shown = 0; while (shown < N && R[shown].t <= t) shown++;
    const maxL = this.P.shots[this.shot || 0].maxLetters ?? L.maxLetters;
    for (let i = Math.max(0, shown - maxL); i < shown; i++) {   // 只留最近 maxLetters 个（镜头可以自己定），旧的硬切掉
      const tau = t - R[i].t;
      const px = lerp(L.fontPx[0], L.fontPx[1], N > 1 ? i / (N - 1) : 1) * sc * (0.85 + 0.15 * R[i].a);
      const { x: x0, y: y0, sl } = this.placeLetter(i, px, f);
      const x = x0 + (hash(batch, i * 3 + 1) * 2 - 1) * L.jitter * sc, y = y0 + (hash(batch, i * 3 + 2) * 2 - 1) * L.jitter * sc;
      const pu = clamp(tau / L.popTime, 0, 1), ps = lerp(L.popFrom, 1, 1 - Math.pow(1 - pu, 2));
      const rot = sl[2] + (hash(batch, i * 3 + 3) - 0.5) * 0.06;
      const size = Math.round(px * ps);
      g.save(); g.translate(x, y); g.rotate(rot);
      g.font = '900 ' + size + 'px ' + FONT;
      g.lineWidth = Math.max(4, size * L.outline); g.strokeStyle = col.ink;
      const ch = R[i].ch;
      g.strokeText(ch, size * 0.05, size * 0.06);   // 往右下错一点的墨影
      g.strokeText(ch, 0, 0);
      g.fillStyle = col[L.fills[i % L.fills.length]] || col.paper; g.fillText(ch, 0, 0);
      g.restore();
    }
  }

  // 第 i 个「哈」放哪：从 slots[i] 开始依次试，推出脸和手的圈、夹进格子里，第一个不碰脸也不碰手的就用它（都不行就用推过的第一个）
  placeLetter(i, px, f) {
    const W = this.W, H = this.H, m = L.margin * H, half = px * 0.55, n = L.slots.length;
    const avoid = [f, f.hands].filter(Boolean), pad = px * 0.6;
    const hits = (x, y) => avoid.some((c) => Math.hypot(x - c.x, y - c.y) < c.r + pad);
    let first = null;
    for (let k = 0; k < n; k++) {
      const sl = L.slots[(i + k) % n];
      let x = sl[0] * W, y = sl[1] * H;
      for (let it = 0; it < 3; it++) for (const c of avoid) {
        const dx = x - c.x, dy = y - c.y, d = Math.hypot(dx, dy), need = c.r + pad;
        if (d < need) { const ux = d > 1 ? dx / d : (sl[0] < 0.5 ? -1 : 1), uy = d > 1 ? dy / d : 0; x = c.x + ux * need; y = c.y + uy * need; }
      }
      x = clamp(x, m + half, W - m - half); y = clamp(y, m + half, H - m - half);
      const r = { x, y, sl };
      if (!hits(x, y)) return r;
      if (!first) first = r;
    }
    return first;
  }

  // 测帧用：GL 画完强制等 GPU（读 1 像素）
  finishGL() { const gl = this.ink.r.getContext(); const px = new Uint8Array(4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }
}
