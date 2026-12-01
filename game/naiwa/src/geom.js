// 几何拼装小工具：把盒子、面片、柱体累加成一个 BufferGeometry，每个顶点带分区号和颜色编号（属性 zc）。
// 整条路的静态物体合并成少数几个网格，画的时候只有几次 draw call。
import * as THREE from 'three';

const _v = new THREE.Vector3(), _n = new THREE.Vector3();

export class Builder {
  constructor() { this.p = []; this.n = []; this.uv = []; this.zc = []; this.m = null; this.nm = null; }

  // 之后加的顶点都先乘这个矩阵（null = 不变换）
  setMatrix(m) { this.m = m; this.nm = m ? new THREE.Matrix3().getNormalMatrix(m) : null; return this; }

  vert(x, y, z, nx, ny, nz, u, v, zone, col) {
    _v.set(x, y, z); _n.set(nx, ny, nz);
    if (this.m) { _v.applyMatrix4(this.m); _n.applyMatrix3(this.nm).normalize(); }
    this.p.push(_v.x, _v.y, _v.z); this.n.push(_n.x, _n.y, _n.z); this.uv.push(u, v); this.zc.push(zone, col);
  }

  // 四边形（顶点按逆时针给出，a b c d），法线由叉积算出；uvs 可选 [u0,v0,u1,v1,...]
  quad(a, b, c, d, zone, col, uvs) {
    const e1 = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const e2 = new THREE.Vector3(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
    const n = e1.cross(e2).normalize();
    const U = uvs || [0, 0, 1, 0, 1, 1, 0, 1];
    const P = [a, b, c, a, c, d], I = [0, 1, 2, 0, 2, 3];
    for (let k = 0; k < 6; k++) this.vert(P[k][0], P[k][1], P[k][2], n.x, n.y, n.z, U[I[k] * 2], U[I[k] * 2 + 1], zone, col);
  }

  // 轴对齐盒子：中心 (cx,cy,cz)，尺寸 (sx,sy,sz)。skip：不画的面（'top','bottom','left','right','front','back'）
  // uvMeters = true 时侧面 uv 按米计（楼的窗格贴图用）
  box(cx, cy, cz, sx, sy, sz, zone, col, skip, uvMeters) {
    const x0 = cx - sx / 2, x1 = cx + sx / 2, y0 = cy - sy / 2, y1 = cy + sy / 2, z0 = cz - sz / 2, z1 = cz + sz / 2;
    const s = skip || '';
    const uvF = (w, h) => (uvMeters ? [0, 0, w, 0, w, h, 0, h] : undefined);
    if (!s.includes('top')) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], zone, col, uvF(sx, sz));
    if (!s.includes('bottom')) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], zone, col, uvF(sx, sz));
    if (!s.includes('back')) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], zone, col, uvF(sx, sy));   // +Z（朝镜头一侧）
    if (!s.includes('front')) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], zone, col, uvF(sx, sy));  // -Z（前进方向）
    if (!s.includes('right')) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], zone, col, uvF(sz, sy));
    if (!s.includes('left')) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], zone, col, uvF(sz, sy));
  }

  // 水平面片（y 高度，x0..x1，z0..z1），朝上
  flat(x0, x1, z0, z1, y, zone, col, uvs) {
    this.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], zone, col, uvs);
  }

  // 沿 X 轴的多棱柱（车轮）：中心、半径、宽
  wheel(cx, cy, cz, r, w, zone, col, seg = 10) {
    const xa = cx - w / 2, xb = cx + w / 2;
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
      const y0 = cy + Math.cos(a0) * r, z0 = cz + Math.sin(a0) * r, y1 = cy + Math.cos(a1) * r, z1 = cz + Math.sin(a1) * r;
      this.quad([xa, y0, z0], [xa, y1, z1], [xb, y1, z1], [xb, y0, z0], zone, col);
      this.tri([xb, cy, cz], [xb, y0, z0], [xb, y1, z1], zone, col);
      this.tri([xa, cy, cz], [xa, y1, z1], [xa, y0, z0], zone, col);
    }
  }

  // 竖直圆柱（灯杆、圆盘）：沿 Y
  cylY(cx, cy, cz, r, h, zone, col, seg = 8) {
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
      const x0 = cx + Math.cos(a0) * r, z0 = cz + Math.sin(a0) * r, x1 = cx + Math.cos(a1) * r, z1 = cz + Math.sin(a1) * r;
      this.quad([x0, cy, z0], [x0, cy + h, z0], [x1, cy + h, z1], [x1, cy, z1], zone, col);
      this.tri([cx, cy + h, cz], [x1, cy + h, z1], [x0, cy + h, z0], zone, col);
    }
  }

  // 朝 +Z 的圆片（红绿灯灯头、圆形限速牌）
  discZ(cx, cy, cz, r, zone, col, seg = 14) {
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
      this.tri([cx, cy, cz], [cx + Math.cos(a0) * r, cy + Math.sin(a0) * r, cz], [cx + Math.cos(a1) * r, cy + Math.sin(a1) * r, cz], zone, col);
    }
  }

  tri(a, b, c, zone, col) {
    const e1 = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const e2 = new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
    const n = e1.cross(e2).normalize();
    for (const q of [a, b, c]) this.vert(q[0], q[1], q[2], n.x, n.y, n.z, 0, 0, zone, col);
  }

  get count() { return this.p.length / 3; }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('zc', new THREE.Float32BufferAttribute(this.zc, 2));
    g.computeBoundingSphere();
    return g;
  }
}
