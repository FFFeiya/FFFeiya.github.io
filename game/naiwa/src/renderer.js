// 漫画墨线 + 网点渲染器（WebGL2 实时），驾驶画面版。
// 来源：从 lookdev/src/renderer.js 拷贝后扩展（那边是角色看样用的原版，保持不动）。
// 和原版的区别：
//   - 分区号和颜色编号来自顶点属性 zc（vec2：分区, 颜色编号），整片场景可以合并成少数几个网格；颜色编号 < 0 时用材质的 uPaint（每辆车自己的漆色）
//   - 带贴图的网格（牌子上的字、楼的窗格）按贴图颜色就近查表得到分区和颜色编号
//   - G-buffer 第二张图的 z 通道存颜色编号；合成时按色彩模式查颜色表：本色 / 黄昏 / 纯黑白，full 分区（红绿灯、警灯）永远真实颜色
//   - 去掉角色脚下的椭圆地面阴影；天空画成渐变网点；远处网点变淡、线变细
// 流程：G-buffer（法线+分区、线性深度+物体号+颜色编号）→ 描边检测 → 合成（扩线 + 网点 + 阴影 + 色层）→ 超采样缩小到画面。
import * as THREE from 'three';
import { VIEW as VIEW_BASE, ZONES as ZONES_BASE, COLOR_NAMES as NAMES_BASE } from './viewconfig.js';

const MAXCOL = 128;   // F1：各段加颜色（第 3 段分支已经这么改了，统一）
export const hex3 = (h) => {
  const s = String(h).replace('#', '');
  return new THREE.Vector3(parseInt(s.slice(0, 2), 16) / 255, parseInt(s.slice(2, 4), 16) / 255, parseInt(s.slice(4, 6), 16) / 255);
};

// ---------------- G-buffer 材质 ----------------
const G_VS = /* glsl */`
in vec2 zc;
out vec3 vN; out float vDepth; out vec2 vZC; out vec2 vUv;
#ifdef USE_VZMAP
in vec3 vcol; out vec3 vVC;
#endif
#ifdef USE_CLIP
out vec3 vWP;
#endif
#ifdef USE_BEND
// L6：弯和坡（bend.js）：按世界坐标 z 查曲线，把顶点横向 / 竖向挪开
uniform sampler2D uBendTex; uniform vec4 uBend, uBend2; uniform float uBendZ;
vec2 bendAt(float z) {
  float f = clamp((z - uBend2.x) / uBend2.y, 0.0, uBend2.z - 1.001); int i = int(f);
  vec2 c = mix(texelFetch(uBendTex, ivec2(i, 0), 0).xy, texelFetch(uBendTex, ivec2(i + 1, 0), 0).xy, f - float(i));
  return c - uBend.xy - (z - uBendZ) * uBend.zw;
}
#endif
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
#ifdef USE_BEND
  { vec4 wp = modelMatrix * vec4(position, 1.0); wp.xy += bendAt(-wp.z); mv = viewMatrix * wp; }
#endif
#ifdef USE_CLIP
  vWP = (modelMatrix * vec4(position, 1.0)).xyz;
#endif
  vN = normalize(normalMatrix * normal);
  vDepth = -mv.z;
  vZC = zc;
  vUv = uv;
#ifdef USE_VZMAP
  vVC = vcol;
#endif
  gl_Position = projectionMatrix * mv;
}`;

const G_FS = /* glsl */`
precision highp float;
layout(location = 0) out vec4 gN;
layout(location = 1) out vec4 gD;
in vec3 vN; in float vDepth; in vec2 vZC; in vec2 vUv;
uniform float uObj; uniform float uPaint;
#ifdef USE_ZMAP
uniform sampler2D uMap;
uniform vec3 uTexKey[8]; uniform float uTexZone[8]; uniform float uTexCol[8]; uniform int uTexN;
#endif
#ifdef USE_VZMAP
in vec3 vVC;
uniform vec3 uVKey[10]; uniform float uVZone[10]; uniform float uVCol[10]; uniform int uVKeyN;
#endif
#ifdef USE_CLIP
// 头顶物体裁掉（D4）：沿路米数在 (x, y) 之间、离地高于 z、离路中心横向小于 w 的部分不画（镜头和玩家车之间的龙门架、头顶牌、洞口）
in vec3 vWP; uniform vec4 uClip;
#endif
void main() {
#ifdef USE_CLIP
  if (-vWP.z > uClip.x && -vWP.z < uClip.y && vWP.y > uClip.z && abs(vWP.x) < uClip.w) discard;
#endif
  vec3 n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  float zone = floor(vZC.x + 0.5);
  float col = vZC.y < -0.5 ? uPaint : floor(vZC.y + 0.5);
#ifdef USE_ZMAP
  vec3 t = texture(uMap, vUv).rgb;
  float best = 1e9; int bi = 0;
  for (int i = 0; i < 8; i++) {
    if (i >= uTexN) break;
    vec3 d = t - uTexKey[i]; float e = dot(d, d);
    if (e < best) { best = e; bi = i; }
  }
  if (uTexZone[bi] > 0.5) zone = uTexZone[bi];
  if (uTexCol[bi] > -0.5) col = uTexCol[bi];
#endif
#ifdef USE_VZMAP
  // 顶点色（插值后逐像素）就近查表 → 分区和颜色编号，分区边界是平滑曲线（角色模型用）
  float vbest = 1e9; int vi = 0;
  for (int i = 0; i < 10; i++) {
    if (i >= uVKeyN) break;
    vec3 d = vVC - uVKey[i]; float e = dot(d, d);
    if (e < vbest) { vbest = e; vi = i; }
  }
  zone = uVZone[vi]; col = uVCol[vi];
#endif
  gN = vec4(n, zone);
  gD = vec4(vDepth, uObj, col, 1.0);
}`;

// ---------------- 全屏 pass ----------------
const QUAD_VS = /* glsl */`void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const COMMON = /* glsl */`
precision highp float;
precision highp int;
uniform sampler2D tN; uniform sampler2D tD;
struct S { vec3 n; float z; float d; float obj; float col; bool bg; };
S fetchS(ivec2 p) {
  ivec2 sz = textureSize(tN, 0);
  p = clamp(p, ivec2(0), sz - 1);
  vec4 a = texelFetch(tN, p, 0); vec4 b = texelFetch(tD, p, 0);
  S s; s.n = a.xyz; s.z = floor(a.w + 0.5);
  s.bg = s.z < 0.5;
  s.d = s.bg ? 1e4 : b.x; s.obj = b.y; s.col = floor(b.z + 0.5);
  return s;
}
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}`;

const EDGE_FS = /* glsl */`
${COMMON}
out vec4 outE;
uniform vec3 uL; uniform float uPixAngle; uniform float uSlack; uniform float uSS;
uniform float uWOuter, uWContour, uWCrease, uWZone;
uniform float uLightBias, uNoiseAmt, uNoiseScale, uCreaseCos;
uniform float uFadeStart, uFadeEnd, uFadeMin;
uniform float uLine[16];
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  S c = fetchS(p);
  if (c.bg) { outE = vec4(0.0); return; }
  float nz = max(abs(c.n.z), 0.06);
  float slope = sqrt(max(0.0, 1.0 - nz * nz)) / nz;
  float allowed = c.d * uPixAngle * (1.0 + slope) * uSlack + 0.002;
  ivec2 dirs[4] = ivec2[](ivec2(1, 0), ivec2(-1, 0), ivec2(0, 1), ivec2(0, -1));
  float w = 0.0; vec2 off = vec2(0.0); float type = 0.0;
  for (int i = 0; i < 4; i++) {
    S q = fetchS(p + dirs[i]);
    float wi = 0.0; float ti = 0.0;
    if (q.bg) { wi = uWOuter; ti = 4.0; }
    else {
      float gap = q.d - c.d;
      if (gap > allowed) {
        bool far = gap > 0.3 * c.d;
        wi = far ? uWOuter : uWContour; ti = far ? 4.0 : 3.0;
      } else if (gap > -allowed && (i == 0 || i == 2)) {
        float cs = dot(c.n, q.n);
        if (cs < uCreaseCos) {
          float k = smoothstep(uCreaseCos, uCreaseCos - 0.35, cs);
          wi = uWCrease * mix(0.35, 1.0, k); ti = 2.0;
        }
        int zc = int(c.z), zq = int(q.z);
        if (zc != zq && (uLine[zc] > 0.5 || uLine[zq] > 0.5) && uWZone > wi) { wi = uWZone; ti = 1.0; }
      }
    }
    if (wi > 0.0) { off += vec2(dirs[i]) * 0.5; if (wi > w) { w = wi; type = ti; } }
  }
  if (w <= 0.0) { outE = vec4(0.0); return; }
  off = clamp(off, vec2(-0.5), vec2(0.5));
  float nl = dot(normalize(c.n), uL);
  float dark = clamp(0.5 - 0.5 * nl, 0.0, 1.0);
  float bias = type >= 3.0 ? uLightBias : uLightBias * 0.5;
  w *= 1.0 + bias * (dark * 2.0 - 1.0);
  float nn = vnoise(gl_FragCoord.xy / (uNoiseScale * uSS)) * 0.65 + vnoise(gl_FragCoord.xy / (uNoiseScale * uSS * 0.37)) * 0.35;
  w *= 1.0 + uNoiseAmt * (nn * 2.0 - 1.0);
  w *= mix(1.0, uFadeMin, smoothstep(uFadeStart, uFadeEnd, c.d));   // 远处线变细
  outE = vec4(max(w, 0.0) * 0.5 * uSS, off, type);
}`;

const COMP_FS = /* glsl */`
${COMMON}
out vec4 outC;
uniform sampler2D tE;
uniform int uR; uniform float uSS; uniform float uScreenH;
uniform vec3 uL; uniform float uShadowThresh; uniform float uDeepThresh; uniform float uShadowAdd;
uniform float uCell; uniform float uDotAngle;
uniform float uHatchPitch, uHatchWidth, uHatchAngle;
uniform float uTone[16]; uniform float uShadowOn[16]; uniform float uFull[16];
uniform vec3 uColA[${MAXCOL}]; uniform vec3 uColB[${MAXCOL}];
uniform int uMode; uniform vec3 uSky; uniform vec3 uInk;
uniform float uToneScale; uniform float uSkyTop, uSkyBottom;
uniform float uFogStart, uFogEnd, uFogMin;
uniform int uDebug;
uniform float uMist; uniform vec3 uMistC; uniform vec3 uMistD; uniform vec4 uMistX; uniform float uMistZ, uMistBend; uniform sampler2D uBendTex; uniform vec4 uBend, uBend2; uniform float uBendZ;   // L4：大雾（0 = 没有雾，和以前一样）；uMistD = 开始褪色、褪完、灯最远

// L4：某个像素、某个远近处的雾有多浓：远近一项，再加路外侧一项（uMistX = 镜头横向位置、半视场的横向斜率、路外多少米开始 / 全褪）
float mistAt(float px, float d) {
  float k = smoothstep(uMistD.x, uMistD.y, d);
  float x = abs(uMistX.x + (px / float(textureSize(tN, 0).x) * 2.0 - 1.0) * uMistX.y * d);
  if (uMistBend > 0.5) {   // 有弯的路：减掉那里路中心被弯过去的横向距离
    float z = uMistZ + d, f = clamp((z - uBend2.x) / uBend2.y, 0.0, uBend2.z - 1.001); int i = int(f);
    float bx = mix(texelFetch(uBendTex, ivec2(i, 0), 0).x, texelFetch(uBendTex, ivec2(i + 1, 0), 0).x, f - float(i)) - uBend.x - (z - uBendZ) * uBend.z;
    x = abs(uMistX.x + (px / float(textureSize(tN, 0).x) * 2.0 - 1.0) * uMistX.y * d - bx);
  }
  return max(k, smoothstep(uMistX.z, uMistX.w, x));
}
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float halftone(vec2 fc, float cov) {
  if (cov <= 0.002) return 0.0;
  if (cov >= 0.998) return 1.0;
  vec2 u = rot(uDotAngle) * fc / uCell;
  float aa = 0.6 * length(fwidth(u));
  if (cov <= 0.5) {
    float r = sqrt(cov / 3.14159265);
    return 1.0 - smoothstep(r - aa, r + aa, length(fract(u) - 0.5));
  }
  float r = sqrt((1.0 - cov) / 3.14159265);
  return smoothstep(r - aa, r + aa, length(fract(u + 0.5) - 0.5));
}
float hatch(vec2 fc) {
  vec2 u = rot(uHatchAngle) * fc;
  float d = abs(fract(u.y / uHatchPitch) - 0.5) * uHatchPitch;
  float hw = uHatchWidth * uHatchPitch * 0.5;
  float aa = 0.6 * fwidth(u.y);
  return 1.0 - smoothstep(hw - aa, hw + aa, d);
}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  ivec2 sz = textureSize(tE, 0);
  float ink = 0.0;
  for (int y = -uR; y <= uR; y++) {
    for (int x = -uR; x <= uR; x++) {
      ivec2 q = p + ivec2(x, y);
      if (q.x < 0 || q.y < 0 || q.x >= sz.x || q.y >= sz.y) continue;
      vec4 e = texelFetch(tE, q, 0);
      if (e.r <= 0.0) continue;
      float d = length(vec2(float(x), float(y)) + e.gb);
      float iv = clamp(e.r - d + 0.5, 0.0, 1.0);
      if (uMist > 0.0 && iv > 0.0) iv *= 1.0 - uMist * mistAt(float(q.x), texelFetch(tD, q, 0).x);   // L4：墨线按画线的那个物体的远近褪掉
      ink = max(ink, iv);
    }
  }
  vec4 a = texelFetch(tN, p, 0);
  vec4 b = texelFetch(tD, p, 0);
  int zi = int(floor(a.w + 0.5));
  int ci = clamp(int(floor(b.z + 0.5)), 0, ${MAXCOL - 1});
  vec2 fc = gl_FragCoord.xy / uSS;
  vec3 base; float tone = 0.0;
  if (zi == 0) {
    // 天空：本色 / 黄昏是平涂色，三种模式都叠一层上浓下淡的网点
    base = uMode == 2 ? vec3(1.0) : uSky;
    float yy = clamp(gl_FragCoord.y / (uScreenH * uSS), 0.0, 1.0);
    tone = halftone(fc, mix(uSkyBottom, uSkyTop, smoothstep(0.55, 1.0, yy)) * (uMode == 2 ? 1.0 : uToneScale));
  } else if (uFull[zi] > 0.5) {
    base = uColA[ci];   // 信号色：永远真实颜色、不上网点
  } else {
    float fogK = smoothstep(uFogStart, uFogEnd, b.x);
    base = uMode == 0 ? uColA[ci] : uMode == 1 ? uColB[ci] : vec3(1.0);
    if (uMode != 2) base = mix(base, uSky, fogK * 0.45);
    vec3 n = normalize(a.xyz);
    float nl = dot(n, uL);
    bool sh = uShadowOn[zi] > 0.5 && nl < uShadowThresh;
    float t = uTone[zi] * mix(1.0, uFogMin, fogK) * (uMode == 2 ? 1.0 : uToneScale);
    if (uTone[zi] >= 0.999) t = 1.0;
    tone = halftone(fc, t);
    if (sh) {
      if (t < 0.02) tone = max(tone, hatch(fc));
      else {
        tone = halftone(fc, min(1.0, t + uShadowAdd));
        if (nl < uDeepThresh) tone = max(halftone(fc, t), hatch(fc));
      }
    }
  }
  vec3 col = mix(base, uInk, tone);
  if (uMist > 0.0) {   // L4：远处褪成纸的颜色；信号色（灯）看得远一些
    float mk = zi == 0 ? 1.0 : uFull[zi] > 0.5 ? smoothstep(uMistD.z * 0.6, uMistD.z, b.x) : mistAt(gl_FragCoord.x, b.x);
    col = mix(col, uMistC, mk * uMist);
  }
  col = mix(col, uInk, ink);
  if (uDebug == 1) col = zi == 0 ? vec3(1.0) : fract(vec3(0.37, 0.61, 0.83) * float(zi) * 3.1);
  else if (uDebug == 2) col = uColA[ci];
  outC = vec4(col, 1.0);
}`;

const DOWN_FS = /* glsl */`
precision highp float;
precision highp int;
out vec4 outC;
uniform sampler2D tC; uniform int uSS; uniform vec2 uFrac;
void main() {
  if (uFrac.x > 0.0) {   // FIXUI：不是整数的超采样（1.5）：4 个双线性采样平均（每个采样本身是相邻像素的加权平均，合起来约等于 1.5 像素宽的方框）
    vec2 px = 1.0 / vec2(textureSize(tC, 0)), c = gl_FragCoord.xy * uFrac * px, d = 0.25 * uFrac * px;
    outC = vec4((texture(tC, c + vec2(-d.x, -d.y)).rgb + texture(tC, c + vec2(d.x, -d.y)).rgb + texture(tC, c + vec2(-d.x, d.y)).rgb + texture(tC, c + vec2(d.x, d.y)).rgb) * 0.25, 1.0);
    return;
  }
  ivec2 o = ivec2(gl_FragCoord.xy) * uSS;
  vec3 s = vec3(0.0);
  for (int y = 0; y < uSS; y++) for (int x = 0; x < uSS; x++) s += texelFetch(tC, o + ivec2(x, y), 0).rgb;
  outC = vec4(s / float(uSS * uSS), 1.0);
}`;

const MODES = { own: 0, dusk: 1, bw: 2 };

function duskOf(v, tint, VIEW) {
  const l = 0.3 * v.x + 0.59 * v.y + 0.11 * v.z;
  const d = new THREE.Vector3(l, l, l).lerp(v, 1 - VIEW.duskDesat);
  return d.lerp(tint, VIEW.duskMix).multiplyScalar(0.92);
}

export class InkRenderer {
  // opts（都可省，省了就用驾驶画面的设置）：
  //   zones   自己的分区表（格式同 viewconfig.js 的 ZONES）
  //   colors  自己的颜色表 { 名字: '#hex' }（颜色编号按键的顺序）
  //   params  覆盖 VIEW 里的画面参数（线宽、网点、光源、黄昏调色……）
  //   duskKeep 黄昏模式里保持本色的颜色名（默认 VIEW.duskKeep）
  constructor(canvas, opts = {}) {
    this.zones = opts.zones || ZONES_BASE;
    this.colorNames = opts.colors ? Object.keys(opts.colors) : NAMES_BASE;
    this.colorHex = opts.colors || VIEW_BASE.colors;
    this.over = opts.params || null;
    this.duskKeep = opts.duskKeep || null;
    this.P = VIEW_BASE;   // 当前生效的画面参数（没有 params 时就是 VIEW 本身）
    this.r = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, alpha: false, powerPreference: 'high-performance' });
    this.r.setPixelRatio(1);
    this.r.autoClear = false;
    const nearest = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false };
    this.gbuf = new THREE.WebGLRenderTarget(1, 1, { ...nearest, count: 2, type: THREE.HalfFloatType, depthBuffer: true });
    this.edgeRT = new THREE.WebGLRenderTarget(1, 1, { ...nearest, type: THREE.HalfFloatType, depthBuffer: false });
    this.colorRT = new THREE.WebGLRenderTarget(1, 1, { ...nearest, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter /* FIXUI：1.5 档缩小时要双线性；整数档用 texelFetch，不受影响 */, type: THREE.UnsignedByteType, depthBuffer: false });

    const quadMat = (fs, uniforms) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: QUAD_VS, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false });
    const arr16 = (v) => ({ value: new Array(16).fill(v) });
    const vecs = (n) => ({ value: Array.from({ length: n }, () => new THREE.Vector3()) });
    this.edgeMat = quadMat(EDGE_FS, {
      tN: { value: this.gbuf.textures[0] }, tD: { value: this.gbuf.textures[1] },
      uL: { value: new THREE.Vector3() }, uPixAngle: { value: 0 }, uSlack: { value: 1 }, uSS: { value: 1 },
      uWOuter: { value: 0 }, uWContour: { value: 0 }, uWCrease: { value: 0 }, uWZone: { value: 0 },
      uLightBias: { value: 0 }, uNoiseAmt: { value: 0 }, uNoiseScale: { value: 40 }, uCreaseCos: { value: 0.8 },
      uFadeStart: { value: 100 }, uFadeEnd: { value: 300 }, uFadeMin: { value: 0.5 },
      uLine: arr16(1),
    });
    this.compMat = quadMat(COMP_FS, {
      tN: { value: this.gbuf.textures[0] }, tD: { value: this.gbuf.textures[1] }, tE: { value: this.edgeRT.texture },
      uR: { value: 4 }, uSS: { value: 1 }, uScreenH: { value: 720 },
      uL: { value: new THREE.Vector3() }, uShadowThresh: { value: 0 }, uDeepThresh: { value: -1 }, uShadowAdd: { value: 0 },
      uCell: { value: 4 }, uDotAngle: { value: 0 },
      uHatchPitch: { value: 5 }, uHatchWidth: { value: 0.4 }, uHatchAngle: { value: 0 },
      uTone: arr16(0), uShadowOn: arr16(1), uFull: arr16(0),
      uColA: vecs(MAXCOL), uColB: vecs(MAXCOL),
      uMode: { value: 0 }, uSky: { value: new THREE.Vector3(1, 1, 1) }, uInk: { value: new THREE.Vector3() },
      uToneScale: { value: 1 }, uSkyTop: { value: 0.3 }, uSkyBottom: { value: 0 },
      uFogStart: { value: 100 }, uFogEnd: { value: 300 }, uFogMin: { value: 0.3 },
      uDebug: { value: 0 },
      uMist: { value: 0 }, uMistC: { value: new THREE.Vector3(1, 1, 1) }, uMistD: { value: new THREE.Vector3(18, 78, 165) }, uMistX: { value: new THREE.Vector4(0, 1, 900, 1000) }, uMistZ: { value: 0 }, uMistBend: { value: 0 },
      uBendTex: { value: null }, uBend: { value: new THREE.Vector4() }, uBend2: { value: new THREE.Vector4(0, 1, 2, 0) }, uBendZ: { value: 0 },   // L4：有弯的路上的雾（bend.js 的同一张贴图）   // L4
    });
    this.downMat = quadMat(DOWN_FS, { tC: { value: this.colorRT.texture }, uSS: { value: 1 }, uFrac: { value: new THREE.Vector2(0, 0) } });
    this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.edgeMat);
    this.quad.frustumCulled = false;
    this.quadScene = new THREE.Scene();
    this.quadScene.add(this.quad);
    this.size = { w: 1, h: 1, ss: 1 };
    this.debug = 0;
    this.syncUniforms();
  }

  // G-buffer 材质。opts.paint：颜色编号（顶点 zc.y < 0 的部分用它）；opts.map + opts.keys：贴图查表 [{ rgb:'#hex', zone, col }]
  material(opts = {}) {
    const uniforms = { uObj: { value: opts.obj ?? 1 }, uPaint: { value: opts.paint ?? 0 } };
    const defines = {};
    if (opts.clip) {
      // 头顶物体裁剪（D4）：所有带 clip 的材质共用一个 uniform，view.js 每帧设（不设时 x > y，什么都不裁）
      defines.USE_CLIP = '';
      if (!this.clipU) this.clipU = { value: new THREE.Vector4(1, 0, 0, 0) };
      uniforms.uClip = this.clipU;
    }
    if (this.bend && !opts.noBend) { defines.USE_BEND = ''; Object.assign(uniforms, this.bend.u); }   // L6
    if (opts.map) {
      defines.USE_ZMAP = '';
      const keys = opts.keys || [];
      uniforms.uMap = { value: opts.map };
      uniforms.uTexKey = { value: Array.from({ length: 8 }, (_, i) => (keys[i] ? hex3(keys[i].rgb) : new THREE.Vector3(9, 9, 9))) };
      uniforms.uTexZone = { value: Array.from({ length: 8 }, (_, i) => (keys[i] ? keys[i].zone : 0)) };
      uniforms.uTexCol = { value: Array.from({ length: 8 }, (_, i) => (keys[i] ? keys[i].col : -1)) };
      uniforms.uTexN = { value: keys.length };
    }
    if (opts.vkeys) {
      // 顶点色查表（几何要带 vcol 属性，sRGB 数值 0~1）：[{ rgb: [r,g,b] 0~255, zone, col }]，最多 10 个
      defines.USE_VZMAP = '';
      const k = opts.vkeys;
      uniforms.uVKey = { value: Array.from({ length: 10 }, (_, i) => (k[i] ? new THREE.Vector3(k[i].rgb[0] / 255, k[i].rgb[1] / 255, k[i].rgb[2] / 255) : new THREE.Vector3(9, 9, 9))) };
      uniforms.uVZone = { value: Array.from({ length: 10 }, (_, i) => (k[i] ? k[i].zone : 0)) };
      uniforms.uVCol = { value: Array.from({ length: 10 }, (_, i) => (k[i] ? k[i].col : 0)) };
      uniforms.uVKeyN = { value: k.length };
    }
    return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: G_VS, fragmentShader: G_FS, uniforms, defines, side: THREE.DoubleSide });
  }

  setSize(w, h, ss = this.P.ss) {
    ss = Math.max(1, Math.min(3, Math.round(ss * 2) / 2));   // FIXUI：认 0.5 的档（1.5）
    this.size = { w, h, ss };
    this.r.setSize(w, h, false);
    const W = Math.round(w * ss), H = Math.round(h * ss);
    this.gbuf.setSize(W, H);
    this.edgeRT.setSize(W, H);
    this.colorRT.setSize(W, H);
  }

  setMode(mode) { if (this.P.nightOwn && mode === 'own') mode = 'dusk';   // FIX4：第 2 段的本色也是夜色
    this.compMat.uniforms.uMode.value = MODES[mode] ?? 0; this.syncSky(mode); }

  syncSky(mode) {
    this.compMat.uniforms.uSky.value.copy(hex3(mode === 'dusk' ? this.P.skyDusk : this.P.skyOwn));
  }

  // 把 VIEW / ZONES / 颜色表同步进 shader
  syncUniforms() {
    const VIEW = this.P = this.over ? Object.assign({}, VIEW_BASE, this.over) : VIEW_BASE;
    const ZONES = this.zones, COLOR_NAMES = this.colorNames;
    const keep = new Set(this.duskKeep || VIEW.duskKeep || []);
    const e = this.edgeMat.uniforms, c = this.compMat.uniforms;
    e.uWOuter.value = VIEW.lineOuter; e.uWContour.value = VIEW.lineContour;
    e.uWCrease.value = VIEW.lineCrease; e.uWZone.value = VIEW.lineZone;
    e.uLightBias.value = VIEW.lineLightBias; e.uNoiseAmt.value = VIEW.lineNoise; e.uNoiseScale.value = VIEW.lineNoiseScale;
    e.uCreaseCos.value = Math.cos(THREE.MathUtils.degToRad(VIEW.creaseAngle)); e.uSlack.value = VIEW.depthSlack;
    e.uFadeStart.value = VIEW.lineFadeStart; e.uFadeEnd.value = VIEW.lineFadeEnd; e.uFadeMin.value = VIEW.lineFadeMin;
    for (let i = 0; i < 16; i++) { e.uLine.value[i] = 1; c.uTone.value[i] = 0; c.uShadowOn.value[i] = 0; c.uFull.value[i] = 0; }
    for (const z of ZONES) {
      e.uLine.value[z.id] = z.line ? 1 : 0;
      c.uTone.value[z.id] = z.tone; c.uShadowOn.value[z.id] = z.shadow ? 1 : 0; c.uFull.value[z.id] = z.full ? 1 : 0;
    }
    const tint = hex3(VIEW.duskTint);
    COLOR_NAMES.forEach((n, i) => {
      const v = hex3(this.colorHex[n]);
      c.uColA.value[i].copy(v);
      c.uColB.value[i].copy(keep.has(n) ? v : duskOf(v, tint, VIEW));   // duskKeep 里的颜色（玩家车）黄昏时保持本色
    });
    c.uShadowThresh.value = VIEW.shadowThreshold; c.uDeepThresh.value = VIEW.deepThreshold; c.uShadowAdd.value = VIEW.shadowAdd;
    c.uCell.value = VIEW.screenDpi / Math.max(1, VIEW.screenLpi); c.uDotAngle.value = THREE.MathUtils.degToRad(VIEW.dotAngle);
    c.uHatchPitch.value = VIEW.hatchPitch; c.uHatchWidth.value = VIEW.hatchWidth; c.uHatchAngle.value = THREE.MathUtils.degToRad(VIEW.hatchAngle);
    c.uInk.value.copy(hex3(VIEW.inkColor));
    c.uToneScale.value = VIEW.toneScaleColor; c.uSkyTop.value = VIEW.skyToneTop; c.uSkyBottom.value = VIEW.skyToneBottom;
    c.uFogStart.value = VIEW.fogStart; c.uFogEnd.value = VIEW.fogEnd; c.uFogMin.value = VIEW.fogMin;
    c.uDebug.value = this.debug | 0;
    this.setMode(VIEW.colorMode);
  }

  lightView() {
    const VIEW = this.P;
    const az = THREE.MathUtils.degToRad(VIEW.lightAz), el = THREE.MathUtils.degToRad(VIEW.lightEl);
    return new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).normalize();
  }

  render(scene, camera) {
    const VIEW = this.P;
    const { h, ss } = this.size;
    const r = this.r;
    camera.updateMatrixWorld();
    r.setRenderTarget(this.gbuf);
    r.setClearColor(0x000000, 0);
    r.clear(true, true, true);
    r.render(scene, camera);
    const L = this.lightView();
    const e = this.edgeMat.uniforms;
    e.uL.value.copy(L); e.uSS.value = ss;
    e.uPixAngle.value = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov || 30) / 2) / (h * ss);
    this.quad.material = this.edgeMat;
    r.setRenderTarget(this.edgeRT);
    r.render(this.quadScene, this.quadCam);
    const c = this.compMat.uniforms;
    c.uL.value.copy(L); c.uSS.value = ss; c.uScreenH.value = h;
    if (this.bend && c.uMist.value > 0) {   // L4：雾按弯曲后的路算横向
      const b = this.bend.u; c.uMistBend.value = 1; c.uBendTex.value = b.uBendTex.value; c.uBend.value.copy(b.uBend.value); c.uBend2.value.copy(b.uBend2.value); c.uBendZ.value = b.uBendZ.value;
    } else c.uMistBend.value = 0;
    c.uMistZ.value = -camera.position.z;
    const maxW = Math.max(VIEW.lineOuter, VIEW.lineContour, VIEW.lineCrease, VIEW.lineZone) * (1 + VIEW.lineLightBias) * (1 + VIEW.lineNoise);
    c.uR.value = Math.ceil(maxW * 0.5 * ss + 1.0);
    this.quad.material = this.compMat;
    r.setRenderTarget(this.colorRT);
    r.render(this.quadScene, this.quadCam);
    if (this.overlay) this.overlay(r, camera);   // FIX4：合成以后叠一层网点画的光（glow.js，第 2、4 段），没有就和以前一样
    const frac = ss % 1 !== 0;   // FIXUI
    this.downMat.uniforms.uSS.value = frac ? 1 : ss;
    if (frac) this.downMat.uniforms.uFrac.value.set(Math.round(this.size.w * ss) / this.size.w, Math.round(h * ss) / h); else this.downMat.uniforms.uFrac.value.set(0, 0);
    this.quad.material = this.downMat;
    r.setRenderTarget(null);
    r.render(this.quadScene, this.quadCam);
  }
}
