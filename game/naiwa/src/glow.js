// 光：灯周围的光晕是两层平涂的硬边圆；地上的一片光、车灯打出去的一道光用网点画（越靠近灯点越大）。都不描墨线、没有渐变色，和全篇的网点同一种画法。
// 合成以后再叠一层（renderer.js 的 ink.overlay），自己按 G-buffer 的深度判断有没有被挡住。第 2、4 段用。
// 用法：const g = new Glow(world.ink, 最多几片)；静态的 g.keep() 之前加，动态的每帧 g.begin() → 加 → g.end()。
import * as THREE from 'three';
import { hex3 } from './renderer.js';

const VS = /* glsl */`
in vec3 rgb; in vec4 par;
out vec2 vU; out vec3 vC; out vec4 vP; out float vD; out float vZ;
void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vU = uv; vC = rgb; vP = par; vD = -mv.z; gl_Position = projectionMatrix * mv; }`;
// par：x 种类（0 圆晕、1 地上的椭圆、2 一道光：u 横、v 从灯往外 0~1）、y 最浓处的网点浓度、z 中间实心的半径（0~1）
const FS = /* glsl */`
precision highp float; precision highp int;
out vec4 outC;
in vec2 vU; in vec3 vC; in vec4 vP; in float vD;
uniform sampler2D tD, tN; uniform float uSS, uCell, uAng, uFar; uniform int uHalo, uShade; uniform vec3 uBase;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  float sd = texelFetch(tD, p, 0).x, sz = texelFetch(tN, p, 0).w;
  bool bg = sz < 0.5;
  if (vP.x < 0.5) { if (!bg && sd < vD - 0.35) discard; }
  else if (bg || abs(sd - vD) > 0.4 + vD * 0.012) discard;        // 地上的光只落在地面上
  float k;
  if (vP.x < 0.5) {   // 圆晕。uHalo：0 半透明两层（第一版）、1 网点、2 硬边色块（不透明，一到两级台阶，w = 0 外圈、1 内圈）
    float r = length(vU * 2.0 - 1.0), aa = fwidth(r), fd = uFar > 0.0 ? 1.0 - smoothstep(uFar * 0.6, uFar, vD) : 1.0;
    if (uHalo == 0) {
      float a0 = (1.0 - smoothstep(1.0 - aa, 1.0, r)) * 0.42 + (1.0 - smoothstep(vP.z - aa, vP.z, r)) * 0.45;
      outC = vec4(vC, a0 * vP.y * fd); return;
    }
    if (int(sz + 0.5) == 11 && abs(sd - vD) < 1.0 && int(texelFetch(tD, p, 0).z + 0.5) != uShade) discard;   // 灯本体不盖
    if (!bg && sd < vD + 4.0 && vD < 64.0) discard;   // 近处不盖在车身、树、牌子上，只画在后面的雾里
    if (uHalo == 2) {
      float k2 = vP.y * fd; if (k2 < 0.1) discard;
      float e = vP.w < 0.5 ? 1.0 : vP.z; if (r > e) discard;
      float s = k2 < 0.28 ? 0.5 : 1.0;                                    // 浓淡也只有两档
      outC = vec4(mix(uBase, vC, (vP.w < 0.5 ? 0.3 : 0.62) * s), 1.0); return;
    }
  }
  if (vP.x < 1.5) { float r = length(vU * 2.0 - 1.0); if (r > 1.0) discard; k = r < vP.z ? 1.0 : 1.0 - (r - vP.z) / (1.0 - vP.z); }
  else { float e = abs(vU.x * 2.0 - 1.0); k = (1.0 - vU.y) * min(1.0, (1.0 - e) * 3.0); }
  if (uFar > 0.0) k *= 1.0 - smoothstep(uFar * 0.6, uFar, vD);
  float cov = clamp(k, 0.0, 1.0) * vP.y;
  if (cov < 0.015) discard;
  vec2 fc = gl_FragCoord.xy / uSS; float c = cos(uAng), s = sin(uAng);
  float cell = vP.x < 0.5 ? uCell * 0.62 : uCell;   // 灯晕在画面上只有一二十个像素，网点用小一号的间距，不然只剩几个碎点
  vec2 g = mat2(c, -s, s, c) * fc / cell; float aa = 0.6 * (1.0 / (cell * uSS));
  float a;
  if (cov >= 0.985) a = 1.0;
  else if (cov <= 0.5) { float r = sqrt(cov / 3.14159265); a = 1.0 - smoothstep(r - aa, r + aa, length(fract(g) - 0.5)); }
  else { float r = sqrt((1.0 - cov) / 3.14159265); a = smoothstep(r - aa, r + aa, length(fract(g + 0.5) - 0.5)); }
  if (a < 0.01) discard;
  outC = vec4(vC, a);
}`;

// 灯晕画法：硬边色块是默认；URL glow=soft / dots / steps 换着看（给开发者挑）
const HALO = { soft: 0, dots: 1, steps: 2 }[typeof location !== 'undefined' ? new URLSearchParams(location.search).get('glow') : ''] ?? 2;

export class Glow {
  constructor(ink, max = 1200, opts = {}) {
    this.hq = [];
    this.ink = ink; this.max = max; this.n = 0; this.n0 = 0; this.hexes = new Map();
    const g = this.geo = new THREE.BufferGeometry(); this.a = {};
    for (const [k, s] of [['position', 3], ['uv', 2], ['rgb', 3], ['par', 4]]) { this.a[k] = new THREE.BufferAttribute(new Float32Array(max * 6 * s), s).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, this.a[k]); }
    this.mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: FS, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { tD: { value: null }, tN: { value: null }, uSS: { value: 2 }, uCell: { value: 5 }, uAng: { value: Math.PI / 4 }, uFar: { value: 0 }, uHalo: { value: HALO }, uShade: { value: -1 }, uBase: { value: hex3(opts.base || '#e9e7df') } } });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false;
    this.scene = new THREE.Scene(); this.scene.add(this.mesh);
    ink.overlay = (r, cam) => {   // renderer.js：合成以后、缩小之前
      if (!this.n) return;
      const u = this.mat.uniforms, c = ink.compMat.uniforms;
      u.tN.value = ink.gbuf.textures[0]; u.tD.value = ink.gbuf.textures[1]; u.uSS.value = c.uSS.value; u.uCell.value = c.uCell.value; u.uAng.value = c.uDotAngle.value;
      r.render(this.scene, cam);
    };
  }
  clear() { this.n = this.n0 = 0; this.hq.length = 0; }
  flush() { for (const w of HALO === 2 ? [0, 1] : [0]) for (const h of this.hq) this.quad(h[0], h[1], 0, h[2], h[3], w); this.hq.length = 0; }   // 先画完所有外圈再画内圈：两盏挨着的灯不会互相盖
  keep() { this.flush(); this.n0 = this.n; for (const k in this.a) this.a[k].needsUpdate = true; }
  begin() { this.n = this.n0; }
  end() { this.flush(); this.geo.setDrawRange(0, this.n * 6); for (const k in this.a) { const t = this.a[k]; t.clearUpdateRanges(); if (this.n > this.n0) t.addUpdateRange(this.n0 * 6 * t.itemSize, (this.n - this.n0) * 6 * t.itemSize); t.needsUpdate = true; } }
  quad(v, hex, kind, cov, core = 0, w = 0) {
    if (this.n >= this.max) return;
    let h = this.hexes.get(hex); if (!h) this.hexes.set(hex, h = hex3(hex));
    const I = [0, 1, 2, 0, 2, 3], U = [0, 0, 1, 0, 1, 1, 0, 1], o = this.n * 6, { position, uv, rgb, par } = this.a;
    for (let k = 0; k < 6; k++) {
      const i = I[k], q = o + k;
      position.array.set([v[i * 3], v[i * 3 + 1], v[i * 3 + 2]], q * 3); uv.array.set([U[i * 2], U[i * 2 + 1]], q * 2);
      rgb.array.set([h.x, h.y, h.z], q * 3); par.array.set([kind, cov, core, w], q * 4);
    }
    this.n++;
  }
  // 朝镜头的圆晕（x, y, 沿路米数 z；rx, ry 半径）
  halo(x, y, z, rx, ry, hex, cov, core) { this.hq.push([[x - rx, y - ry, -z, x + rx, y - ry, -z, x + rx, y + ry, -z, x - rx, y + ry, -z], hex, cov, core]); }
  // 地上一片椭圆的光
  pool(x, z, rx, rz, hex, cov, y = 0.02, core = 0) { this.quad([x - rx, y, -z + rz, x + rx, y, -z + rz, x + rx, y, -z - rz, x - rx, y, -z - rz], hex, 1, cov, core); }
  // 地上一道光：从 (x, z) 沿路照出去 len 米（负数 = 朝镜头），w0 → w1 半宽
  beam(x, z, w0, w1, len, hex, cov, y = 0.02) { this.quad([x - w0, y, -z, x + w0, y, -z, x + w1, y, -z - len, x - w1, y, -z - len], hex, 2, cov); }
  // 横着的一道光（横向车）：沿 X 照出去 len 米（带正负）
  beamX(x, z, w0, w1, len, hex, cov, y = 0.02) { this.quad([x, y, -z + w0, x, y, -z - w0, x + len, y, -z - w1, x + len, y, -z + w1], hex, 2, cov); }
}

// 一层会动的小面片（灯罩、灯）：写进 G-buffer，信号色，描墨线
export class Lamps {
  constructor(ink, scene, max = 900) {
    this.max = max; this.n = 0; const g = this.geo = new THREE.BufferGeometry(); this.a = {};
    for (const [k, s] of [['position', 3], ['normal', 3], ['uv', 2], ['zc', 2]]) { this.a[k] = new THREE.BufferAttribute(new Float32Array(max * 6 * s), s).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, this.a[k]); }
    this.mesh = new THREE.Mesh(g, ink.material({ obj: 902 })); this.mesh.frustumCulled = false; scene.add(this.mesh);
  }
  begin() { this.n = 0; }
  end() { this.geo.setDrawRange(0, this.n * 6); for (const k in this.a) { const t = this.a[k]; t.clearUpdateRanges(); t.addUpdateRange(0, this.n * 6 * t.itemSize); t.needsUpdate = true; } }
  quad(v, nx, ny, nz, zone, col) {
    if (this.n >= this.max) return;
    const I = [0, 1, 2, 0, 2, 3], o = this.n * 6, { position: P, normal: N, zc: C } = this.a;
    for (let k = 0; k < 6; k++) { const i = I[k] * 3; P.array.set([v[i], v[i + 1], v[i + 2]], (o + k) * 3); N.array.set([nx, ny, nz], (o + k) * 3); C.array.set([zone, col], (o + k) * 2); }
    this.n++;
  }
  // 朝镜头的一块（x, y, 沿路 z，半宽、半高）
  face(x, y, z, hw, hh, zone, col) { this.quad([x - hw, y - hh, -z, x + hw, y - hh, -z, x + hw, y + hh, -z, x - hw, y + hh, -z], 0, 0, 1, zone, col); }
}
