// 弯和坡的画面（L6）：规则里的路永远是直的（沿路米数 z、车道坐标 x），这里只在画的时候把整个世界弯过去。
// 做法：把 CONFIG.track 的 curves / hills 积分成两条曲线 X(z)、Y(z)，存进一张小贴图；顶点着色器按
//   偏移(z) = 曲线(z) − 曲线(z0) − (z − z0) × 曲线'(z0)     z0 = 玩家车的位置
// 平移每个顶点，所以玩家脚下永远是直的、平的，前面的路向左右 / 上下弯出去。
// 用法：const bend = new Bend(CONFIG.track, 终点米)；ink.bend = bend（要在建任何材质之前）；每帧 bend.at(玩家z)。
// 需要的：几何沿路方向要切得够细（8 米左右一段），不然弯不起来。view.project 会用 bend.offset() 对上。第 7 段可以直接用。
import * as THREE from 'three';

const STEP = 4, Z0 = -200;

export class Bend {
  constructor(track, end) {
    const n = Math.ceil((end + 800 - Z0) / STEP), ramp = track.ramp || 35;
    const sm = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
    this.n = n; this.data = new Float32Array(n * 4);
    let kx = 0, ky = 0, x = 0, y = 0;
    for (let i = 0; i < n; i++) {
      const z = Z0 + i * STEP;
      let k = 0, s = 0;
      for (const c of track.curves) k += c[2] * sm((z - c[0]) / ramp) * sm((c[1] - z) / ramp);
      for (const h of track.hills) if (z >= h[0] && z <= h[1]) s += h[2] * Math.sin(2 * Math.PI * (z - h[0]) / (h[1] - h[0]));
      this.data.set([x, y, kx, s], i * 4);
      kx += k * STEP; ky = s; x += kx * STEP; y += ky * STEP;
    }
    this.tex = new THREE.DataTexture(this.data, n, 1, THREE.RGBAFormat, THREE.FloatType);
    this.tex.minFilter = this.tex.magFilter = THREE.NearestFilter; this.tex.needsUpdate = true;
    this.u = { uBendTex: { value: this.tex }, uBend: { value: new THREE.Vector4(0, 0, 0, 0) }, uBend2: { value: new THREE.Vector4(Z0, STEP, n, 0) }, uBendZ: { value: 0 } };
    this.z = 0;
  }
  sample(z, c) {
    const f = Math.max(0, Math.min(this.n - 1.001, (z - Z0) / STEP)), i = Math.floor(f), t = f - i;
    return this.data[i * 4 + c] * (1 - t) + this.data[(i + 1) * 4 + c] * t;
  }
  at(z) {   // 玩家的位置
    this.z = z; this.u.uBendZ.value = z;
    this.u.uBend.value.set(this.sample(z, 0), this.sample(z, 1), this.sample(z, 2), this.sample(z, 3));
  }
  // 沿路 z 处画面上的横向 / 竖向偏移（米）
  offset(z) {
    const b = this.u.uBend.value, d = z - this.z;
    return { x: this.sample(z, 0) - b.x - d * b.z, y: this.sample(z, 1) - b.y - d * b.w };
  }
}
