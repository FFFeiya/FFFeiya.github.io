// 第 6 段的羊和放羊的、路通：用 models/looks/ 里的真模型（和驾驶舱、过场图里的奶蛙同一套做法：artpics.js 的 loadFrog）。
// 异步加载，没加载好之前什么都不画。位置全按规则里的状态算（G.gates[0] 的 st / t0、G.ow.offT、G.roadEnd.go），不另编。
import * as THREE from 'three';
import { COL } from './viewconfig.js';
import { loadFrog } from './artpics.js';
import { loadFailed } from './loader.js';
import { SPOT } from './scenery6.js';

const h01 = (a, b, c) => Drive.hash01(a, b, c);
// 路通、放羊的用压过的完整模型 e6_*（art/story_t/tools/compact6.py 从原模型做：同色内部减面，颜色分界、眼睛、嘴不动），每个不到 2.5 万三角形；文件名写全，打静态包的工具按名字带。
const FILES = [['sheep_lo.glb', COL.goose], ['e6_daye_wave.glb', COL.cross], ['e6_lutong_wave.glb', COL.tree1], ['e6_lutong_talk.glb', COL.tree1], ['e6_lutong_sit.glb', COL.tree1]];
const SM = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };

export class Sheep6 {
  constructor(world, endZ) {
    this.w = world; this.endZ = endZ; this.m = {}; this.ready = false;
    this.root = new THREE.Group(); this.root.visible = false; world.scene.add(this.root);
    const ctx = { view: { ink: world.ink }, scene: world.scene };
    // FIX6：一个没下来不连累别的；下载失败 loader.js 已经提示并记数，解不开、摆不出的在这里补报
    const bad = (f, e) => { console.warn('第 6 段的造型载入失败：' + f + '（' + (e && (e.stack || e.message)) + '）'); if (!window.__modelFails) loadFailed('models/looks/' + f, e && e.message); };
    Promise.all(FILES.map(([f, c0]) => { const c = /lutong/.test(f) ? COL.c6_lutong : c0, n = f.replace('.glb', ''); return loadFrog(ctx, n, c).then((g) => { this.m[n.replace('e6_', '')] = g; }).catch((e) => bad(f, e)); })).then(() => this.init()).catch((e) => bad('sheep_lo.glb', e));
  }
  put(proto, s) { const g = proto ? proto.clone(true) : new THREE.Group(); g.scale.setScalar(s); this.root.add(g); return g; }
  init() {
    const m = this.m, X = (l) => this.w.X(l), CL = X(0.5) - 0.5, CR = X(2.5) + 0.5, XW = CL - 1.6;
    this.CL = CL; this.CR = CR; this.XW = XW;
    // 羊：位置照规则的钟 g.tau 和几拨羊算（同 herd3.js 的 herdLayout）；28 只封顶
    this.flock = Array.from({ length: 32 }, (_, i) => ({ g: this.put(m.sheep_lo, 1.35), i, x0: 2.2 + h01(i, 81, 1) * 3, x1: XW - 2.5 - h01(i, 81, 2) * 2.8, z: SPOT + 1 + (i % 11) * 1.15 + h01(i, 81, 3) * 0.5 + (i >= 11 ? 0.45 : 0), ph: h01(i, 81, 4) * 6 }));
    this.daye = this.put(m.daye_wave, 1.5);
    this.luW = this.put(m.lutong_wave, 1.5); this.luT = this.put(m.lutong_talk, 1.5);
    // 终点：路通坐在石头旁看手机，一只羊在他旁边，三四只在羊圈里（回程样式 = 整个左右翻转，所以 x 取镜像）
    const mx = (xl) => 2 * this.w.X(1.5) - xl, z = this.endZ + 13.5;
    this.end = { lu: this.put(m.lutong_sit, 1.5), sheep: [[CL - 3.2, z - 1.4, 0.8], [XW - 3, this.endZ + 4, -0.5], [XW - 5.5, this.endZ + 11, 2.2], [XW - 4, this.endZ + 19, 1.2], [XW - 8, this.endZ + 14, -1.9]].map(([xl, zz, yaw], i) => ({ g: this.put(m.sheep_lo, 1.35), x: mx(xl), z: zz, yaw, ph: i * 1.7 })) };
    this.end.lu.position.set(mx(CL - 1.6), 0, -z); this.end.lu.rotation.y = -0.6;   // 屁股落在平顶石上（石面 0.24 米），脚踩地，脸朝来车方向、稍朝路
    this.ready = true;
  }
  update(G, pv, camZ) {
    if (!this.ready) return;
    this.pv = pv;
    const t = G.t, go = !!(G.roadEnd && G.roadEnd.go), g0 = G.gates && G.gates[0], offT = G.ow ? G.ow.offT : null, W = this.w;
    this.root.visible = true;
    const near = (z) => z > camZ - 40 && z < camZ + 330;
    // ---- 去程样式（掉头前）----
    const A = !go;
    for (const f of this.flock) f.g.visible = false;
    this.daye.visible = this.luW.visible = this.luT.visible = false;
    if (A && g0 && near(SPOT)) {
      const open = g0.st === 'open', h = g0.herd, tau = g0.tau === null ? -h.pre - 1 : g0.tau, frz = g0.frz > 0; let n = 0;
      for (const q of h.groups) for (let j = 0; j < q.n; j++) {
        const f = this.flock[n++]; if (!f) break;
        const u = h.from - h.w * (tau - (q.at + q.dur * (q.n > 1 ? j / (q.n - 1) : 0))), XF = W.X(h.from), XT = W.X(h.to);   // 车道单位：> from 还没踏上路，< to 已经下路
        let x, yaw, moving = false;
        if (u > h.from) { const back = Math.min((u - h.from) * 3, f.x0); x = XF + 0.5 + back; yaw = -Math.PI / 2 + Math.sin(f.ph) * 0.4 + (back > 1.5 ? Math.sin(t * 0.6 + f.ph) * 0.6 : 0); }
        else if (u >= h.to) { x = W.X(u); moving = !frz; yaw = frz ? Math.sin(t * 2 + f.ph) * 0.2 : -Math.PI / 2 + Math.sin(t * 2 + f.ph) * 0.2; }   // 被喇叭惊了：停住，回头看车
        else { const k = Math.min(1, (h.to - u) * 0.55); x = XT + (f.x1 - XT) * k; moving = k < 1; yaw = k < 1 ? -Math.PI / 2 : -1.4 + Math.sin(f.ph); }
        f.g.visible = true; f.g.position.set(x, moving ? Math.abs(Math.sin(t * 9 + f.ph)) * 0.09 : 0, -(f.z + Math.sin(t * 0.7 + f.ph) * 0.15)); f.g.rotation.set(0, yaw, moving ? Math.sin(t * 9 + f.ph) * 0.08 : 0);
      }
      // 放羊的：右边路肩，靠近玩家一侧，一直招手
      this.daye.visible = true; this.daye.position.set(this.CR + 0.9, 0, -(SPOT - 3)); this.daye.rotation.set(0, -0.35, Math.sin(t * 3) * 0.07);
      // 路通：停稳后从玩家车右边下来，4 秒走到羊群左侧，一直在那儿
      const st0 = window.__story;
      if (offT !== null && !(st0 && st0.offPend && st0.offPend())) {
        if (this.from === undefined || this.offSeen !== offT) { this.from = { x: pv.x + 1.6, z: pv.z + 0.5 }; this.offSeen = offT; }
        // 下车后先沿车身右侧往前走过车头，再横穿马路走到羊群左侧（不穿过车身）
        // 路通：先在左边那条道上、羊群跟前来回赶（离玩家最近、看得清）；羊走完退到左边路肩
        const tx = W.X(1) + 0.2, tz = SPOT - 0.5, f = this.from, wz1 = pv.z + 3.8, L1 = Math.abs(wz1 - f.z), L2 = Math.abs(tx - f.x), s = SM((t - offT) / 4) * (L1 + L2);
        let x, z, yaw;
        if (s < L1) { x = f.x; z = f.z + s; yaw = Math.PI; } else { const r = (s - L1) / L2; x = f.x + (tx - f.x) * r; z = wz1 + (tz - wz1) * r; yaw = -Math.PI / 2; }
        const arrived = (t - offT) >= 4, g = arrived ? this.luW : this.luT; g.visible = true;
        if (arrived) {   // 赶羊：在羊后面来回跑，跑到头转身挥手，一颠一颠
          const w = ((t - offT - 4) / 2.6) % 2, c = w < 1 ? w : 2 - w, k = open ? SM((t - g0.openT) / 1.6) : 0;
          x += (c - 0.5) * 2.2 * (1 - k) + (this.CL - 1.4 - tx) * k; z += Math.sin(w * Math.PI) * 0.5 * (1 - k) + (c * 3 + 4) * k;
          g.position.set(x, Math.abs(Math.sin(t * 9)) * 0.12, -z); g.rotation.set(0, (w < 1 ? Math.PI : 0) * 0.75 - 0.5, Math.sin(t * 7) * 0.14); return this.endStyle(go, camZ, t);
        }
        g.position.set(x, arrived ? 0 : Math.abs(Math.sin(t * 8)) * 0.06, -z); g.rotation.set(0, arrived ? -1.0 : yaw, arrived ? Math.sin(t * 3.4) * 0.06 : 0);
      }
    }
    this.endStyle(go, camZ, t);
  }
  // ---- 回程样式（掉头后）：终点 ----
  endStyle(go, camZ, t) {
    const B = go && this.endZ - camZ < 330 && camZ - this.endZ < 40;
    this.end.lu.visible = B;
    for (const s of this.end.sheep) { s.g.visible = B; if (B) { s.g.position.set(s.x, Math.max(0, Math.sin(t * 0.8 + s.ph)) * 0.02, -s.z); s.g.rotation.set(0, s.yaw + Math.sin(t * 0.5 + s.ph) * 0.15, 0); } }
    const st = window.__story, wT = st && st.s6 ? st.s6.walkT : undefined;   // 上车：站起来走到副驾那边
    if (B && wT !== undefined) {
      const u = (st.clock - wT) / 3, A = this.end.lu.position, s = SM((u - 0.12) / 0.88), x1 = this.pv.x + 1.5, z1 = -(this.pv.z - 0.2), w = this.luT;
      this.end.lu.visible = false; w.visible = u < 1 && !st.s6.walkDone;
      const x = A.x + (x1 - A.x) * s, z = A.z + (z1 - A.z) * s;
      w.position.set(x, s > 0 ? Math.abs(Math.sin(u * 26)) * 0.07 : 0, z); w.rotation.set(0, s > 0 ? Math.atan2(x1 - A.x, z1 - A.z) : -0.6, 0);
    }
    if (B) { this.end.lu.rotation.z = Math.sin(t * 1.2) * 0.02; }
  }
}
