// 第 3 段抢路的车（FIX3）：每辆有自己的车型，朝 -Z 开。细节和第一段的轿车一样：
// 轮子轮毂、前后窗侧窗、前后灯、牌照、保险杠、门缝、后视镜、车底黑影；另有各自的东西（斗、货箱、备胎、行李架、顶灯）。
import { Builder } from './geom.js';
import { Z, COL } from './viewconfig.js';

const P = -1;
export const RIVAL_KIND = { 面包车: 'van', 皮卡: 'pickup', 越野车: 'suv', 小货车: 'lorry', 两厢车: 'hatch', 商务车: 'mpv', 房车: 'rv', 白轿车: 'sedan', 灰轿车: 'sedan', 红轿车: 'sedan', 网约车: 'sedan', 老轿车: 'old', 出租车: 'taxi' };
// 车漆：用已经有的颜色名（颜色编号快满 128 了），挑最接近 level3.js 里写的那个
export const RIVAL_COL = { 面包车: 'truck0', 皮卡: 'rival2', 越野车: 'rival4', 小货车: 'rival5', 两厢车: 'rival1', 商务车: 'car5', 房车: 'trim', 白轿车: 'car1', 灰轿车: 'car0', 红轿车: 'car3', 网约车: 'car2', 老轿车: 'truck1', 出租车: 'rival3' };
const BODY = {   // [宽, 车身高, 离地, 座舱 z0, z1, 顶高, 前斜, 后斜, 长]
  sedan: [1.86, 0.62, 0.42, -0.9, 1.35, 1.62, 0.55, 0.5, 4.6], old: [1.8, 0.66, 0.42, -0.75, 1.2, 1.6, 0.22, 0.2, 4.5], taxi: [1.86, 0.62, 0.42, -0.9, 1.35, 1.62, 0.55, 0.5, 4.6],
  hatch: [1.8, 0.64, 0.42, -0.9, 1.95, 1.72, 0.5, 0.25, 4.1], suv: [1.96, 0.8, 0.55, -0.95, 2.15, 2.02, 0.35, 0.15, 4.6], mpv: [1.94, 0.75, 0.42, -1.45, 2.2, 1.95, 0.6, 0.12, 4.8],
  van: [1.84, 0.85, 0.42, -2.0, 2.2, 2.1, 0.35, 0.06, 4.5], pickup: [1.94, 0.72, 0.55, -0.95, 0.75, 1.95, 0.4, 0.08, 4.9], lorry: [1.95, 0.6, 0.55, -2.2, -0.75, 2.25, 0.2, 0.05, 4.9], rv: [2.1, 0.8, 0.5, -2.1, 2.3, 2.9, 0.4, 0.04, 4.9],
};
const lerp = (a, c, t) => a + (c - a) * t;

export function rivalGeom(kind) {
  const b = new Builder(), [w, bh, cl, z0, z1, top, fs, rs, len] = BODY[kind], hz = len / 2, y1 = cl + bh, hw = w / 2, cab = hw - 0.06, tw = cab - 0.14;
  const A = [z0, z0 + fs, z1 - rs, z1];
  b.box(0, cl + bh / 2, 0, w, bh, len, Z.paint, P); b.box(0, cl + 0.02, 0, w + 0.04, 0.16, len + 0.08, Z.black, COL.black);
  // 座舱：前后斜面、顶、侧面，窗贴在上面
  b.quad([cab, y1, A[0]], [-cab, y1, A[0]], [-tw, top, A[1]], [tw, top, A[1]], Z.paint, P); b.quad([-cab, y1, A[3]], [cab, y1, A[3]], [tw, top, A[2]], [-tw, top, A[2]], Z.paint, P); b.quad([-tw, top, A[2]], [tw, top, A[2]], [tw, top, A[1]], [-tw, top, A[1]], Z.paint, P);
  const pane = (zb, zt, n) => { const X = (t) => n * (lerp(cab, tw, t) - 0.1), pt = (sx, t) => [sx * X(t), lerp(y1, top, t) + 0.01, lerp(zb, zt, t) + n * 0.02]; b.quad(pt(-1, 0.14), pt(1, 0.14), pt(1, 0.86), pt(-1, 0.86), Z.glass, COL.glass); };
  pane(A[0], A[1], -1); pane(A[3], A[2], 1);
  const nW = { van: 3, mpv: 3, rv: 3, lorry: 1, pickup: 1 }[kind] || 2;
  for (const s of [-1, 1]) {
    const side = [[s * cab, y1, A[3]], [s * cab, y1, A[0]], [s * tw, top, A[1]], [s * tw, top, A[2]]]; b.quad(...(s > 0 ? side : [side[1], side[0], side[3], side[2]]), Z.paint, P);
    for (let i = 0; i < nW; i++) { const u0 = i / nW + 0.05, u1 = (i + 1) / nW - 0.04, pt = (u, t) => [s * (lerp(cab, tw, t) + 0.015), lerp(y1, top, t), lerp(lerp(A[0], A[1], t), lerp(A[3], A[2], t), u)], v = [pt(u1, 0.14), pt(u0, 0.14), pt(u0, 0.84), pt(u1, 0.84)]; b.quad(...(s > 0 ? v : [v[1], v[0], v[3], v[2]]), Z.glass, COL.glass); }
    for (let i = 0; i <= nW; i++) b.box(s * (hw + 0.005), cl + bh * 0.55, lerp(z0 + 0.2, Math.min(z1, hz - 0.4), i / nW), 0.01, bh * 0.7, 0.03, Z.black, COL.black);
    for (const z of [-hz + 0.95, hz - 0.95]) { b.wheel(s * (hw - 0.1), 0.38, z, 0.38, 0.26, Z.black, COL.tyre, 12); b.wheel(s * (hw + 0.02), 0.38, z, 0.17, 0.08, Z.trim, COL.trim, 8); b.box(s * (hw + 0.01), 0.82, z, 0.05, 0.06, 0.9, Z.black, COL.black); }
    b.box(s * (hw - 0.28), cl + bh * 0.62, -hz - 0.02, 0.4, 0.2, 0.05, Z.trim, COL.headLight); b.box(s * (hw - 0.22), cl + bh * 0.62, hz + 0.02, 0.34, 0.24, 0.05, Z.signal, COL.tailLight); b.box(s * (hw + 0.12), y1 + 0.18, z0 + 0.5, 0.22, 0.16, 0.12, Z.paint, P);
  }
  for (const s of [-1, 1]) b.box(0, cl + 0.12, s * (hz + 0.06), w * 0.96, 0.2, 0.12, Z.black, COL.black);
  b.box(0, cl + bh * 0.42, hz + 0.04, 0.52, 0.17, 0.04, Z.trim, COL.plate); b.box(0, cl + bh * 0.55, -hz - 0.02, w * 0.42, 0.16, 0.04, Z.black, COL.black); b.box(0, cl + 0.16, -hz - 0.13, 0.46, 0.14, 0.03, Z.trim, COL.plate);
  if (kind === 'pickup') { b.box(0, y1 + 0.02, 1.55, w - 0.3, 0.05, 1.5, Z.black, COL.black); for (const s of [-1, 1]) b.box(s * (hw - 0.08), y1 + 0.16, 1.55, 0.14, 0.32, 1.7, Z.paint, P); b.box(0, y1 + 0.16, hz - 0.08, w, 0.32, 0.14, Z.paint, P); for (const x of [-0.45, 0.25]) b.box(x, y1 + 0.3, 1.4, 0.55, 0.5, 0.7, Z.wall, COL.straw); }
  if (kind === 'lorry') { b.box(0, 1.95, 0.85, 2.0, 1.7, 3.1, Z.trim, COL.truck0); for (const s of [-1, 1]) { b.box(s * 1.01, 2.0, 0.85, 0.02, 0.4, 3.0, Z.paint, P); b.box(s * 0.5, 1.9, hz, 0.06, 0.5, 0.08, Z.metal, COL.metal); } b.box(0, 1.95, hz - 0.02, 0.04, 1.6, 0.06, Z.black, COL.black); }
  if (kind === 'suv') { b.box(0, 1.2, hz + 0.12, 0.74, 0.74, 0.2, Z.black, COL.tyre); b.box(0, 1.2, hz + 0.23, 0.3, 0.3, 0.04, Z.trim, COL.trim); for (const s of [-1, 1]) b.box(s * 0.7, top + 0.08, 0.6, 0.06, 0.08, 1.9, Z.metal, COL.metal); }
  if (kind === 'van') { for (const z of [-0.9, 0.1, 1.1]) b.box(0, top + 0.1, z, 1.5, 0.08, 0.08, Z.metal, COL.metal); b.box(0.1, top + 0.36, 0.2, 1.0, 0.42, 1.4, Z.wall, COL.brick); }
  if (kind === 'rv') { b.box(0, top + 0.15, 0.6, 0.8, 0.28, 1.0, Z.trim, COL.trim); for (const s of [-1, 1]) b.box(s * (hw + 0.01), 1.05, 0.3, 0.03, 0.16, 4.0, Z.paint, COL.signOrange); b.box(0, top + 0.02, -1.9, 1.8, 0.4, 1.0, Z.paint, P); }
  if (kind === 'taxi') { b.box(0, top + 0.12, 0.1, 0.7, 0.22, 0.26, Z.signal, COL.markYellow); for (const s of [-1, 1]) b.box(s * (hw + 0.01), cl + bh * 0.5, 0.1, 0.02, 0.18, 4.2, Z.trim, COL.markYellow); }
  if (kind === 'mpv') for (const s of [-1, 1]) b.box(s * (hw + 0.012), cl + bh * 0.9, 0.9, 0.02, 0.05, 2.2, Z.metal, COL.metal);
  b.flat(-hw - 0.12, hw + 0.12, -hz - 0.2, hz + 0.25, 0.025, Z.ink, COL.black);
  return b.build();
}
// 远处的：同一个轮廓，没有黑件和黑影，分区用标线那一类（不描分区线），远处不会糊成黑块
export function rivalFar(kind) {
  const b = new Builder(), [w, bh, cl, z0, z1, top, , , len] = BODY[kind], y1 = cl + bh;
  b.box(0, cl + bh / 2, 0, w, bh + 0.2, len, Z.mark, P); b.box(0, (y1 + top) / 2, (z0 + z1) / 2, w * 0.82, top - y1, z1 - z0, Z.mark, P, 'bottom');
  b.box(0, (y1 + top) / 2, z1 + 0.02, w * 0.62, (top - y1) * 0.6, 0.04, Z.mark, COL.windowC); if (kind === 'lorry') b.box(0, 1.95, 0.85, 2.0, 1.7, 3.1, Z.mark, COL.truck0);
  for (const s of [-1, 1]) b.box(s * w * 0.36, cl + bh * 0.62, len / 2 + 0.03, 0.4, 0.28, 0.06, Z.mark, COL.tailLight);
  return b.build();
}
