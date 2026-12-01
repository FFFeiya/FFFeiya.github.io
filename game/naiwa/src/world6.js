// 第 6 段「回头」的世界：只有两条道的单行山路。静态景物分两组（A 去程样式 / B 回程样式 = 左右镜像、牌子背面朝玩家），
// 每组再切成 240 米一块，只显示镜头附近的。景物本身在 scenery6.js，羊和放羊的在 sheep6.js。
import * as THREE from 'three';
import { Builder } from './geom.js';
import { Z, COL, VIEW } from './viewconfig.js';
import { Atlas, SIGN_KEYS } from './textures.js';
import { World3, COLORS3 } from './world3.js';
import { Pool } from './vehicles.js';
import { Bend } from './bend.js';
import { chunk6, hills6, MirBuilder, A0, SPOT } from './scenery6.js';
import { Sheep6 } from './sheep6.js';

const CH = 120;

export class World6 extends World3 {
  constructor(ink, C, level) {
    ink.bend = new Bend(C.track, C.trackLen);   // 要在任何材质之前
    super(ink, C, level);
    const mk = (kind) => () => this.factory.make(kind);
    this.pools3.mcar = new Pool(mk('car'), this.dyn);
    this.pools3.mtruck = new Pool(mk('truck'), this.dyn);
    // World3 在规则的「闸」（gates）处画 34 只鹅挡在路上；第 6 段那里是羊，由 Sheep6 画，所以把鹅的池换成空壳（不画）
    const NOP = new THREE.Object3D(); NOP.userData = { body: { material: { uniforms: { uPaint: { value: 0 } } } } };
    this.pools3.goose = { begin() {}, end() {}, take() { return NOP; } };
    this.sheep = new Sheep6(this, C.trackLen);
    // 迎面车的大灯 / 转向灯 / 喇叭线：一次做好几块小网格，每帧只摆位置
    const lb = new Builder(), bb = new Builder(), hb = new Builder();
    lb.discZ(0, 0, 0, 0.42, Z.signal, COL.headLight, 10);
    for (let i = 0; i < 8; i++) { const t = i / 8 * 6.2832, c = Math.cos(t), s = Math.sin(t); lb.tri([c * 0.55 - s * 0.05, s * 0.55 + c * 0.05, 0.01], [c * 0.55 + s * 0.05, s * 0.55 - c * 0.05, 0.01], [c * (i % 2 ? 1.1 : 1.5), s * (i % 2 ? 1.1 : 1.5), 0.01], Z.ink, COL.black); }
    bb.discZ(0, 0, 0, 0.2, Z.signal, COL.hazardOn, 8);
    for (let i = -1; i <= 1; i++) { const t = i * 0.5; hb.quad([Math.sin(t) * 0.5 - 0.04, Math.cos(t) * 0.5, 0], [Math.sin(t) * 0.5 + 0.04, Math.cos(t) * 0.5, 0], [Math.sin(t) * 1.1 + 0.04, Math.cos(t) * 1.1, 0], [Math.sin(t) * 1.1 - 0.04, Math.cos(t) * 1.1, 0], Z.ink, COL.black); }
    const fx = (geo, n) => { const g = new THREE.Group(); this.scene.add(g); const items = Array.from({ length: n }, () => { const m = new THREE.Mesh(geo, ink.material({ obj: 1 })); m.frustumCulled = false; m.visible = false; g.add(m); return m; }); return { items, n: 0 }; };
    this.fx = { flare: fx(lb.build(), 16), blink: fx(bb.build(), 8), horn: fx(hb.build(), 8) };
  }

  build(G) {
    if (this.static) { this.scene.remove(this.static); this.static.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }
    const C = this.C, L = this.level, atlas = new Atlas(), cx = this.X(1.5), grp = new THREE.Group(), jobs = [], xsb = new Builder(), xtb = new Builder();
    this.atlas = atlas; this.camFlash = []; this.signals = []; this.parked = [];
    const F = C.trackLen + L.dropOffLen + 330, TURN = L.roadEnd, opt = { track: C.track, END: C.trackLen, TURN };
    const run = (back, z0, z1, bridge, bays) => {
      for (let a = A0 + Math.floor((z0 - A0) / CH) * CH; a < z1; a += CH) {
        const sb = back ? new MirBuilder(cx) : new Builder(), tb = back ? new MirBuilder(cx) : new Builder();
        chunk6(this, { ...opt, sb, tb, xsb, xtb, atlas, sign: (...q) => this._sign(...q), a, b: a + CH, back, bridge, bays, worse: back });
        jobs.push({ sb, tb, back, a, b: a + CH });
      }
    };
    run(false, A0, 2000, L.bridges[0], []);
    run(true, TURN - 220, F, L.bridges[1], L.bays);
    const mS = this.ink.material({ obj: 1 }), mT = this.ink.material({ obj: 1, map: atlas.texture(), keys: SIGN_KEYS });
    this.chunks = [];
    for (const j of jobs) for (const [bd, mat] of [[j.sb, mS], [j.tb, mT]]) {
      const m = new THREE.Mesh(bd.build(), mat); m.frustumCulled = false; m.userData = { sgrp: j.back ? 'B' : 'A', z0: j.a, z1: j.b }; grp.add(m); this.chunks.push(m);
    }
    this.bigNT = [new THREE.Mesh(xsb.build(), mS), new THREE.Mesh(xtb.build(), mT)];   // 掉头处前方的大「禁止掉头」牌：玩家停下来（roadEnd.t0）以后才显示
    for (const m of this.bigNT) { m.frustumCulled = false; m.visible = false; grp.add(m); }
    this.hills = new THREE.Mesh(hills6(), this.ink.material({ obj: 2, noBend: true })); this.hills.frustumCulled = false; grp.add(this.hills);
    this.static = grp; this.scene.add(grp);
  }

  gooseView() {}   // 第 3 段的「看不见鹅时右上角的小画面」画的是鹅；第 6 段是羊，不用

  vehCol(o) { return o.veh === 'mtruck' ? COL['truck' + (o.color % 5)] : COL[(o.kind === 'onc' ? 'onc' : 'car') + (o.color % 5)]; }

  update(G, camZ, pv) {
    this.ink.bend.at(pv.z);
    const go = !!(G.roadEnd && G.roadEnd.go), z0 = camZ - 90, z1 = camZ + VIEW.drawAhead + 60;
    for (const m of this.chunks) { const u = m.userData; m.visible = (u.sgrp === 'B') === go && u.z1 > z0 && u.z0 < z1; }
    const e0 = G.roadEnd, showBig = !!(e0 && e0.t0 !== null && !e0.go);
    for (const m of this.bigNT) m.visible = showBig;
    super.update(G, camZ, pv);
    const P = this.player, e = G.roadEnd;
    if (e && e.t0 !== null && !e.go && e.turn > 0) { const f = Math.min(1, e.turn / 0.9); P.rotation.y += f * Math.PI / 2; P.position.x -= f * 0.9; }   // 按住转向键：车身慢慢转过去，往左挪一点
    this.sheep.update(G, pv, camZ);
    this.carFx(G, camZ, pv); this.rear(G);
  }

  // 后视镜：玩家停着、后面排着车的时候，顶部中间一块小画面，画后面的车（从车头看过去）和它们按喇叭的墨线。
  // 追尾镜头看不到身后的车（身后只画 25 米，排队的车停在 23 米以外），所以喇叭线只能在这里看见。位置同规则里的 G.ow.tail，不另编。
  rear(G) {
    const p = G.cars[0], tails = ((G.ow && G.ow.tail) || []).filter((o) => o.rural && !o.rural.gone && o.z < p.z && p.z - o.z < 140);
    const gt = G.gates && G.gates[0], B1 = this.level.bridges[0], back = !!(G.roadEnd && G.roadEnd.go), cards = document.body.classList.contains('cards');
    // 桥塌：过了桥头 8 米起，后视镜放大，看得见身后那块桥面断开、掉下去，后面的车停在断口那头
    if (this.colT === undefined || G.t < this.colT || p.z < B1[1]) this.colT = p.z > B1[1] + 8 && !back ? G.t : undefined;
    const col = this.colT !== undefined && !back && !p.out && !cards && G.t - this.colT < 12 && !(window.__game && window.__game.turnReady());
    if (col && !this.colShook) { this.colShook = true; if (window.__view) window.__view.shake(0.5, 0.9); }
    if (this.colT === undefined) this.colShook = false;
    const pushed = !back && gt && G.ow.offT !== null && p.z >= gt.z && p.z < B1[0] && tails.some((o) => p.z - o.z < 45);   // 被后面的车推着走
    const on = col || (tails.length > 0 && (p.v < 0.5 || pushed) && !back && !p.out && !cards);
    if (!this.rv) {
      if (!on) return;
      const el = document.createElement('canvas'); el.width = 520; el.height = 190; el.id = 'rearview';
      el.style.cssText = 'position:absolute;left:50%;transform:translateX(-50%);top:58px;width:260px;height:95px;border:3px solid #111;box-shadow:4px 4px 0 #111;background:#fff;z-index:3;';
      document.getElementById('hud').appendChild(el); this.rv = el;
    }
    this.rv.style.display = on ? 'block' : 'none';
    if (!on) return;
    this.rv.style.width = col ? '520px' : '260px'; this.rv.style.height = col ? '190px' : '95px'; this.rv.style.top = col ? '66px' : '58px'; this.rv.style.left = col ? '58.5%' : '50%';   // 左上是时速、驾照、狂飙条，让开
    if (col) { this.rearCollapse(G, G.t - this.colT, ((G.ow && G.ow.tail) || []).filter((o) => o.rural && !o.rural.gone && o.z < B1[1])); return; }
    const c = this.rv.getContext('2d'), W = 520, H = 190, HZ = 64, honk = Math.floor(G.t * 3) % 2 === 0;
    c.fillStyle = '#e4ecef'; c.fillRect(0, 0, W, HZ); c.fillStyle = '#9fae8a'; c.fillRect(0, HZ, W, H - HZ);
    c.fillStyle = '#6d737c'; c.beginPath(); c.moveTo(W / 2 - 16, HZ); c.lineTo(W / 2 + 16, HZ); c.lineTo(W / 2 + 190, H); c.lineTo(W / 2 - 190, H); c.closePath(); c.fill();
    c.strokeStyle = '#f2f2ee'; c.lineWidth = 3; c.setLineDash([14, 12]); c.beginPath(); c.moveTo(W / 2, HZ); c.lineTo(W / 2, H); c.stroke(); c.setLineDash([]);
    const cols = ['#c9cdd2', '#a5574b', '#8c96a3', '#5f7a96', '#6f8f8c'];
    for (const o of tails.slice().sort((a, b) => a.z - b.z)) {
      const d = p.z - o.z, s = Math.min(1.7, 60 / (d + 14)), w = 120 * s, h = 66 * s, y = HZ + 126 * s / 1.6, x = W / 2 + (o.lane - p.x) * 1.7 * 46 * s;
      c.fillStyle = cols[o.color % 5]; c.strokeStyle = '#222326'; c.lineWidth = 3; c.fillRect(x - w / 2, y - h, w, h); c.strokeRect(x - w / 2, y - h, w, h);
      c.fillStyle = '#2c3a48'; c.fillRect(x - w * 0.4, y - h * 0.92, w * 0.8, h * 0.42);
      c.fillStyle = '#fff6c8'; for (const sx of [-1, 1]) { c.beginPath(); c.arc(x + sx * w * 0.33, y - h * 0.22, Math.max(2, w * 0.07), 0, 7); c.fill(); c.stroke(); }
      if (honk) { c.strokeStyle = '#111'; c.lineWidth = Math.max(2, 4 * s); for (const a of [-0.55, 0, 0.55]) { c.beginPath(); c.moveTo(x + Math.sin(a) * w * 0.42, y - h - 4 * s - Math.cos(a) * w * 0.1); c.lineTo(x + Math.sin(a) * w * 0.75, y - h - 4 * s - Math.cos(a) * w * 0.4); c.stroke(); } }
    }
    c.fillStyle = '#111'; c.font = 'bold 20px sans-serif'; c.fillText('后视镜', 8, 22);
  }

  // 后视镜里的桥：路往后收成一条，中间一段是桥。桥面分三块，从近到远一块接一块裂开、翻下去、溅起水；
  // 从第一帧起就有裂口和掉的碎块，掉完以后断口、水面、「桥塌了」一直留着，截哪一帧都看得出桥在塌或已经塌了
  rearCollapse(G, t, tails) {
    const c = this.rv.getContext('2d'), W = 520, H = 190, HZ = 34, cl = (x) => Math.max(0, Math.min(1, x)), P = (u, s) => [W / 2 + s * (10 + 235 * u), HZ + (H - HZ) * u];
    const poly = (pts, fill) => { c.beginPath(); pts.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]))); c.closePath(); c.fillStyle = fill; c.fill(); c.lineWidth = 3; c.strokeStyle = '#111'; c.stroke(); };
    const jolt = t < 5 ? Math.sin(t * 70) * 3 * (1 - t / 5) : 0, U0 = 0.14, U1 = 0.66;
    c.setTransform(1, 0, 0, 1, 0, jolt); c.fillStyle = '#e4ecef'; c.fillRect(0, -6, W, HZ + 6); c.fillStyle = '#9fae8a'; c.fillRect(0, HZ, W, H);
    const y0 = P(U0, 0)[1] - 4, y1 = P(U1, 0)[1] + 4; c.fillStyle = '#6f93a5'; c.fillRect(0, y0, W, y1 - y0); c.fillStyle = '#111'; c.fillRect(0, y0 - 2, W, 3); c.fillRect(0, y1, W, 3);
    for (let i = 0; i < 9; i++) c.fillRect((i * 67 + t * 14) % W, y0 + 8 + (i * 29) % (y1 - y0 - 14), 26, 2);
    const jag = (u, s0, s1, dir, n = 6) => Array.from({ length: n + 1 }, (_, i) => { const q = P(u, s0 + (s1 - s0) * i / n); return [q[0], q[1] + dir * (i % 2 ? 9 : 1)]; });
    poly([P(0.02, -1), P(0.02, 1), ...jag(U0, -1, 1, 1).reverse()], '#6d737c');                    // 断口那头的路，锯齿边
    poly([...jag(U1, -1, 1, -1), P(1.1, 1), P(1.1, -1)], '#6d737c');                                // 这头的路
    poly([P(U0, 0.62), P(U0, 1), P(U1, 1), P(U1, 0.62)], '#8a8f96');                                // 塌完以后剩的那条边（回来还能过）
    c.strokeStyle = '#111'; c.lineWidth = 3; for (const [u, d] of [[U0, 1], [U1, -1]]) for (const s of [-0.7, -0.3, 0.1, 0.5]) { const q = P(u, s); c.beginPath(); c.moveTo(q[0], q[1]); c.lineTo(q[0] + 5, q[1] + d * 13); c.stroke(); }   // 钢筋头
    const N = 3, uw = (U1 - U0) / N;
    for (let k = 0; k < N; k++) {                                                                  // k = 0 是靠这头的一块，先掉
      const u1 = U1 - k * uw, u0 = u1 - uw, f = cl((t + 0.45 - k * 1.5) / 1.9), q = [P(u0, -0.62), P(u0, 0.6), P(u1, 0.6), P(u1, -0.62)], mx = (q[0][0] + q[2][0]) / 2, my = (q[0][1] + q[2][1]) / 2;
      if (f < 1) {
        c.save(); c.translate(mx, my + f * f * 70); c.rotate((k % 2 ? 0.75 : -0.75) * f); c.scale(1 - f * 0.45, 1 - f * 0.45); c.translate(-mx, -my); poly(q, '#8a8f96');
        c.lineWidth = 4; c.beginPath(); c.moveTo(q[0][0] + 6, q[0][1] + 3); c.lineTo(mx - 10, my - 3); c.lineTo(mx + 10, my + 4); c.lineTo(q[2][0] - 6, q[2][1] - 4); c.moveTo(mx, my); c.lineTo(q[1][0] - 10, q[1][1] + 4); c.stroke(); c.restore();
      }
      for (let i = 0; i < 6; i++) { const g = cl((t + 0.6 - k * 1.5 - i * 0.12) / 1.3); if (g > 0 && g < 1) { c.fillStyle = '#b5b0a4'; c.strokeStyle = '#111'; c.lineWidth = 2; const x = mx - 80 + i * 32, y = my - 16 * Math.sin(g * 3.1) + g * g * 62, z = 12 - (i % 3) * 3; c.fillRect(x, y, z, z); c.strokeRect(x, y, z, z); } }
      const sp = cl((t - 0.9 - k * 1.5) / 1.3);
      if (sp > 0 && sp < 1) { c.fillStyle = '#fff'; c.strokeStyle = '#111'; c.lineWidth = 2; for (let i = -4; i <= 4; i++) { const x = mx + i * 17, h = (46 - Math.abs(i) * 7) * Math.sin(sp * 3.1); c.beginPath(); c.moveTo(x - 8, my + 26); c.lineTo(x + i * 5, my + 26 - h); c.lineTo(x + 8, my + 26); c.closePath(); c.fill(); c.stroke(); } }
    }
    tails.slice(0, 3).forEach((o, i) => { const q = P(0.12 - i * 0.03, 0.55), w = 30 - i * 7; c.fillStyle = ['#c9cdd2', '#a5574b', '#8c96a3', '#5f7a96', '#6f8f8c'][o.color % 5]; c.strokeStyle = '#111'; c.lineWidth = 2; c.fillRect(q[0] - w / 2, q[1] - w * 0.6, w, w * 0.6); c.strokeRect(q[0] - w / 2, q[1] - w * 0.6, w, w * 0.6); });
    c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#111'; c.font = 'bold 18px sans-serif'; c.fillText('后视镜', 8, 22);
    const word = t < 5.2 ? '轰隆！' : '桥塌了'; c.font = 'bold 44px KaiTi, "Microsoft YaHei", sans-serif'; c.lineWidth = 8; c.strokeStyle = '#fff'; c.strokeText(word, W - 160, 42); c.fillText(word, W - 160, 42);
  }

  // 迎面车：远远看见时大灯一亮一灭地闪（每秒 4 次）；让道时打转向灯；排在后面的车在玩家停着时按喇叭
  carFx(G, camZ, pv) {
    const F = this.fx, t = G.t, p = G.cars[0], zMax = camZ + VIEW.drawAhead;
    for (const k in F) F[k].n = 0;
    const use = (f, x, y, z, s, rot) => { if (f.n >= f.items.length) return; const m = f.items[f.n++]; m.visible = true; m.position.set(x, y, z); m.scale.setScalar(s); m.rotation.set(0, 0, rot || 0); };
    for (const o of G.traf) {
      const R = o.rural; if (!R || R.gone || o.z < camZ - 20 || o.z > zMax) continue;
      const truck = o.veh === 'mtruck' || o.truck, d = o.z - camZ, x = this.X(Drive.ox(o));
      if (R.ow && R.flash > 0 && Math.floor(t * 8) % 2 === 0) { const s = Math.min(2.6, 1.1 + d / 45); for (const sx of [-1, 1]) use(F.flare, x + sx * (truck ? 0.8 : 0.65), truck ? 1.0 : 0.72, -(o.z - o.len / 2) + 0.06, s); }
      if (R.ow && R.from && Math.floor(t * 2.5) % 2 === 0) { const side = Math.sign(this.X(o.lane) - this.X(R.from)) || 1; use(F.blink, x - side * (truck ? 0.95 : 0.82), truck ? 0.9 : 0.62, -(o.z - o.len / 2) + 0.06, 1.2); }   // 迎面车：朝它要去的那边（对着玩家看是反的）
      if (R.tail && !R.ow && p.v < 0.5 && o.z < p.z && p.z - o.z < 140 && Math.floor(t * 3) % 2 === 0) use(F.horn, x, o.len ? (truck ? 3.2 : 1.8) : 1.8, -(o.z + o.len / 2) - 0.1, 1.3);
    }
    for (const k in F) for (let i = F[k].n; i < F[k].items.length; i++) F[k].items[i].visible = false;
  }
}

export const WORLD = { World: World6, skipTraf: (w, o) => !!o.veh, colors: { ...COLORS3, c6_lutong: '#e2dc7c' } };   // 路通身体和驾驶座里同一个颜色（cockpitconfig.js 的 lutongBody）
