// 第 8 段「村口」的后加景物：会发亮的字、村里的人和狗、炊烟、鞭炮、村口的牌楼和岗亭、鹅圈和塘、草垛、路边的店、路通家（院门正对来车）。
// 只影响画面，不碰规则，不用规则的随机数。人的模型 models/looks/village8.glb（art/story8/tools/cast8.py）。
// 坐标：X 右为正（车道坐标 = X / 3.4 + 2），沿路米数 s，世界 Z = -s。
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Herd3, HERD_COLORS } from './herd3.js';
import { fetchBytes } from './loader.js';
import { Builder } from './geom.js';
import { VIEW, Z, COL } from './viewconfig.js';
import { MARK, makeVcol, constZC } from './cockpit.js';

const hs = (a, b, c) => Drive.hash01(a, b, c);
const wz = (s) => -s;
// 人身上的颜色（夜里不压暗，不然看不清是谁）
export const COLORS8 = {
  v8black: '#1c1c20', v8brown: '#5a4030', v8tan: '#8a6a50', v8khaki: '#7a6a4a', v8cream: '#f3e3c4', v8grey: '#c9c6c0', v8red: '#d2463e', v8orange: '#e8822a', v8purple: '#8a5a94', v8plum: '#5a4a52',
  v8navy: '#34466b', v8blue: '#4f6fa0', v8teal: '#4f7a86', v8green: '#56683f', v8iris: '#60aa5c', v8skinA: '#c9974f', v8skinB: '#e6c46a', v8skinC: '#dcd889', v8dog: '#c98b4a', v8smoke: '#8f96b4', v8straw: '#c8a25a',
};
const NIGHT_OUT = { skyDusk: '#232a4d', duskTint: '#27305a', duskMix: 0.5, duskDesat: 0.4 };   // 小窗里车外面的夜色（cockpit.js）
export const HOME = { x: 12.6, gate: 500, half: 3.5, stop: 516, door: 527, apron: 455, lift: 0.17 };

const nearest = (hex) => {
  const v = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), a = v(hex); let best = 'v8black', bd = 1e9;
  for (const [n, h] of Object.entries(COLORS8)) { const b = v(h), d = (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2; if (d < bd) { bd = d; best = n; } }
  return COL[best];
};

// ---- 会发亮的字：底色、字色都不压暗、不上网点 ----
const texs = {};
export function glowText(world, str, x, y, s, w, h, opt = {}) {
  const v = !!opt.vertical, n = str.length, bg = opt.bg || '#d8322a', fg = opt.fg || '#ffcc00', key = [str, w, h, v, bg, fg].join('|');
  if (!texs[key]) {
    const c = document.createElement('canvas'); c.height = 256 * (v ? Math.max(1, h / w) : 1); c.width = v ? 256 : 256 * w / h;
    if (c.width > 2048) { c.height *= 2048 / c.width; c.width = 2048; }
    const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    const W = c.width, H = c.height, m = v ? Math.min(W * 0.9, H / n * 0.95) : H * 0.84; g.font = `900 ${Math.round(m)}px KaiTi, "Microsoft YaHei", sans-serif`;
    if (v) [...str].forEach((ch, i) => g.fillText(ch, W / 2, H * (i + 0.52) / n)); else { const tw = g.measureText(str).width; if (tw > W * 0.96) g.font = `900 ${Math.round(m * W * 0.96 / tw)}px KaiTi, "Microsoft YaHei", sans-serif`; g.fillText(str, W / 2, H * 0.53); }
    texs[key] = new THREE.CanvasTexture(c); texs[key].anisotropy = 8;
  }
  const cb = opt.bgCol ?? COL.signRed, cf = opt.fgCol ?? COL.lampYelOn, geo = new THREE.PlaneGeometry(w, h); constZC(geo, Z.signal, cb);
  const mesh = new THREE.Mesh(geo, world.ink.material({ map: texs[key], keys: [{ rgb: bg, zone: Z.signal, col: cb }, { rgb: fg, zone: Z.signal, col: cf }] }));
  mesh.position.set(x, y, wz(s)); mesh.rotation.y = opt.ry || 0; world.grp8.add(mesh); return mesh;
}
const K = { white: '#f7f7f2', ink: '#111111' };
const meshOf = (world, fn, parent = world.grp8) => { const b = new Builder(); fn(b); const m = new THREE.Mesh(b.build(), world.ink.material({ obj: 1 })); m.frustumCulled = false; parent.add(m); return m; };

// ---- 一进这一段调一次 ----
export function init8(world, view) {
  VIEW.cockpitOut = NIGHT_OUT;
  world.ink.duskKeep = [...(world.ink.duskKeep || VIEW.duskKeep || []), ...Object.keys(COLORS8), 'goose', 'orange', 'tractor', 'truck3', ...Object.keys(HERD_COLORS), 'markYellow', 'markWhite', 'police', 'policeStripe', 'onc0', 'onc1', 'onc2', 'onc3', 'onc4'];   // 标线、对面来车、两辆慢车夜里也认得清
  world.ink.over = Object.assign({}, world.ink.over, { duskTint: '#2f3c6c', duskMix: 0.52 }); world.ink.syncUniforms();   // 整体亮一点
  world.herd8 = new Herd3(world);
  world.view8 = view; world.view = view; loadPeople(world).catch((e) => console.warn('村里的人没载下来：' + e.message));   // 下载和重试、提示都在 loader.js；真下不来就没有人，游戏照常
}
export function begin8(world) {   // 每次重建景物之前
  if (world.grp8) world.scene.remove(world.grp8);
  world.grp8 = new THREE.Group(); world.scene.add(world.grp8); world.chim8 = []; world.people8 = null; world.door8 = null; world.near8 = [];
}

// ---- 人：每个造型合成两块几何（身体、穿戴），同一个造型共用 ----
async function loadPeople(world) {
  const ready = [fetchBytes('models/looks/village8.json'), fetchBytes('models/looks/village8.glb')]; ready.forEach((p) => p.catch(() => {}));
  const info = JSON.parse(new TextDecoder().decode(await ready[0])).figures;
  const gl = await new GLTFLoader().parseAsync(await ready[1], 'models/looks/'), list = [], F = {};
  gl.scene.traverse((o) => o.isMesh && list.push(o));
  const merge = (gs, withV) => {
    const A = { position: [], normal: [], zc: [], vcol: [] }, I = []; let n = 0;
    for (const g of gs) {
      for (const k of ['position', 'normal', 'zc', ...(withV ? ['vcol'] : [])]) { const a = g.getAttribute(k), q = a.itemSize; for (let i = 0; i < a.count; i++) for (let j = 0; j < q; j++) A[k].push(a.array[i * q + j]); }
      const c = g.getAttribute('position').count; if (g.index) for (let i = 0; i < g.index.count; i++) I.push(g.index.getX(i) + n); else for (let i = 0; i < c; i++) I.push(i + n); n += c;
    }
    const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(A.position, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(A.normal, 3)); out.setAttribute('zc', new THREE.Float32BufferAttribute(A.zc, 2));
    if (withV) out.setAttribute('vcol', new THREE.Float32BufferAttribute(A.vcol, 3));
    out.setIndex(I); return out;
  };
  for (const [k, f] of Object.entries(info)) {
    const body = [], acc = [], col = f.body ? nearest(f.body) : COL.v8dog;
    for (const o of list) {
      if (!o.name.startsWith(k + '__')) continue;
      const g = o.geometry; if (!g.getAttribute('normal')) g.computeVertexNormals();
      const st = f.nodes[o.name];
      if (st) { if (g.getAttribute('color')) g.deleteAttribute('color'); constZC(g, { ink: Z.ink, dark: Z.paint, glow: Z.signal, iris: Z.trim }[st[0]] || Z.paint, st[0] === 'glow' ? COL.lampYelOn : nearest(st[1])); acc.push(g); }
      else { if (g.getAttribute('color')) makeVcol(g, 3); constZC(g, Z.paint, col); body.push(g); }
    }
    const vk = [{ rgb: MARK.body, zone: Z.paint, col }, { rgb: MARK.belly, zone: Z.trim, col: COL.v8cream }, { rgb: MARK.hand, zone: Z.paint, col: COL.v8brown }, { rgb: MARK.foot, zone: Z.paint, col: COL.v8tan }, { rgb: MARK.iris, zone: Z.trim, col: COL.v8iris }, { rgb: MARK.pupil, zone: Z.ink, col: COL.v8black }, { rgb: MARK.mouth, zone: Z.ink, col: COL.v8black }, { rgb: MARK.tongue, zone: Z.ink, col: COL.v8black }];
    F[k] = { scale: f.scale, parts: [] };
    if (body.length) F[k].parts.push([merge(body, true), world.ink.material({ vkeys: vk, obj: 3 })]);
    if (acc.length) F[k].parts.push([merge(acc, false), world.ink.material({ obj: 3 })]);
  }
  world.fig8 = F;
}
export function figure8(world, k) {
  const f = world.fig8[k], g = new THREE.Group(); for (const [geo, mat] of f.parts) { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; g.add(m); }
  g.scale.setScalar(f.scale * (k === 'dog' || k === 'dogsit' || k === 'goose' ? 1 : 1.28)); return g;
}
// [造型, x, s, 朝向（'w' = 看着你的车转，数字 = 固定弧度，0 = 朝来车）, 动作（bob 站着晃 / hop 蹦 / sit 不动 / wag 狗）]
export const PEOPLE = [
  ['guard', 10.2, 8.4, 'w', 'bob'], ['dogsit', 10.7, 6.8, 'w', 'wag'], ['uncle', -9.9, 4, 'w', 'bob'], ['aunt', -10.9, 3, 'w', 'bob'],
  ['smoker', 10.5, -12, 'w', 'sit'], ['granny', 11.5, -10.5, 'w', 'bob'],
  ['aunt', -10.3, 38, 'w', 'bob'], ['uncle', -11.5, 40, 'w', 'bob'], ['dog', -10.2, 46, 0.6, 'wag'],
  ['kidA', 10.1, 64, -0.5, 'hop'], ['kidB', 11.7, 65.5, 'w', 'hop'],
  ['smoker', -10.7, 84, 'w', 'sit'], ['smoker', -11.9, 86, 0.9, 'sit'],
  ['granny', 10.9, 104, 'w', 'bob'], ['auntwave', 10.3, 128, 'w', 'bob'], ['uncle', -10.5, 132, 'w', 'bob'],
  ['unclecr', -10.3, 168, 'w', 'bob'], ['kidB', -10.2, 170, 'w', 'hop'],
  ['kidA', -11.3, 222, 'w', 'hop'],
  ['aunt', 10.5, 236, 'w', 'bob'], ['shop', -15.9, 303.6, 'w', 'bob'], ['smoker', -12.3, 298.6, 'w', 'sit'], ['dogsit', -11.5, 305, 'w', 'wag'],
  ['uncle', 10.7, 316, 'w', 'bob'], ['aunt', 11.7, 317.2, 'w', 'bob'],
  ['kidA', -9.9, 342, 0.4, 'hop'], ['kidB', -11.3, 343.6, 'w', 'hop'], ['auntwave', 11.1, 348, 'w', 'bob'],
  ['granny', -10.7, 376, 'w', 'bob'], ['smoker', 10.9, 384, 'w', 'sit'], ['unclecr', -10.3, 406, 'w', 'bob'], ['dog', 10.1, 410, -0.8, 'wag'],
  ['aunt', -10.1, 432, 'w', 'bob'], ['uncle', -11.3, 433.4, 'w', 'bob'], ['kidB', 11.7, 440, 'w', 'hop'],
  ['granny', 17.0, 517.2, 'w', 'bob'], ['kidA', 16.6, 522.4, 'w', 'hop'], ['dogsit', 10.2, 523.5, 'w', 'wag'], ['smoker', 20.8, 519.6, 'w', 'sit'],
];
const BANGS = [[11.0, 66.6], [-11.0, 344.4], [-10.6, 172], [-12.4, 407.5], [16.4, 525.0]];   // 地上正在响的鞭炮

// ---- 每帧 ----
export function update8(world, G, pv) {
  const t = G.t, H = HOME, cz = world.view8 ? -world.view8.camera.position.z : pv.z;
  // 院里的地比路面高：车开上去就抬起来（规则里没有高度）
  const lift = H.lift * Math.max(0, Math.min(1, (pv.x - 8.1) / 0.8)); if (lift !== world.lift8) { for (const c of world.player.children) c.position.y += lift - (world.lift8 || 0); world.lift8 = lift; }
  const ev = (w) => { const e = G.events.find((q) => q.kind === 'home8' && q.what === w); return e ? t - e.t : -1; };   // 停稳、方向盘、开门
  if (world.fig8 && !world.people8) {   // 模型载好以后摆一次
    world.people8 = PEOPLE.map(([k, x, s, face, act], i) => { const g = figure8(world, k); g.position.set(x, Math.abs(x) < 14.6 ? (s > H.gate ? 0.2 : 0.16) : s > H.gate ? 0.2 : 0.03, wz(s)); world.grp8.add(g); return { g, x, s, face, act, i, y: g.position.y }; });
    world.mama8 = figure8(world, 'mama8'); world.grp8.add(world.mama8);
  }
  for (const p of world.people8 || []) {
    p.g.visible = p.s > cz - 12 && p.s < cz + 190; if (!p.g.visible) continue;
    const a = p.face === 'w' ? Math.atan2(pv.x - p.x, p.s - pv.z) : p.face; p.g.rotation.y = a;
    const u = t * (p.act === 'hop' ? 5 : 1.6) + p.i * 1.7;
    if (p.act === 'hop') p.g.position.y = p.y + 0.16 * Math.abs(Math.sin(u)); else if (p.act === 'bob') p.g.rotation.z = Math.sin(u) * 0.035; else if (p.act === 'wag') p.g.rotation.z = Math.sin(t * 9 + p.i) * 0.02;
  }
  if (world.fei8) {   // 老费的车：车顶的警帽（草垛后面、并排等灯、拦停、走，都看得见）
    const u = G.fei && G.fei.u, hid = !u || (u.st === 'idle' && !u.revealed && u.z - cz > u.visD);
    world.fei8.visible = !hid && u.z > cz - 10 && u.z < cz + 220; if (world.fei8.visible) { world.fei8.position.set(world.X(Drive.ox(u)), 1.62 + Math.sin(t * 3) * 0.03, wz(u.z - 0.2)); }
  }
  for (const g of world.pools.police.items) if (g.visible && g.position.x > 9) g.position.y = 0.16;   // 草垛后面那辆停在路肩上（公共那边把车都放在路面高度）
  for (const [z, m] of world.near8 || []) m.visible = z - cz > 10.5;   // 头顶的大字：镜头到跟前就不画
  const td = ev('door'), open = td < 0 ? 0 : Math.min(1, td / 0.9);
  if (world.door8) world.door8.forEach((d, i) => { d.rotation.y = (i ? -1 : 1) * 1.75 * open; });
  if (world.mama8) { world.mama8.visible = td > 0.35; const k = Math.max(0, Math.min(1, (td - 0.35) / 1.4)); world.mama8.position.set(H.x, 0.45 - 0.25 * k, wz(H.door + 0.9 - 2.6 * k)); world.mama8.rotation.set(0, 0, k < 1 ? Math.sin(td * 10) * 0.05 : 0); }
  for (const p of world.smoke8 || []) {   // 炊烟：一团一团往上飘，散开
    const q = ((t * 0.16 + p.o) % 1 + 1) % 1; p.m.visible = p.s > cz - 5 && p.s < cz + 170; p.m.position.set(p.x + q * q * 2.6, p.y + q * 5.2, wz(p.s) + 0.2); p.m.scale.setScalar((0.28 + q * 1.1) * (q > 0.85 ? (1 - q) / 0.15 : 1) + 0.001);
  }
  for (const b of world.bang8 || []) { const f = Math.floor(t * 14 + b.i * 5); b.m.visible = b.s > cz - 5 && b.s < cz + 150 && hs(f, b.i, 301) < 0.6 && Math.floor(t / 4 + b.i * 0.37) % 2 === 0; b.m.position.set(b.x + (hs(f, 1, 302) - 0.5) * 1.1, 0.35 + hs(f, 2, 302) * 0.45, wz(b.s + (hs(f, 3, 302) - 0.5) * 1.1)); b.m.rotation.z = f; }
  for (const q of world.pole8 || []) {   // 杆：同第 2 段的算法
    const r = G.toll && G.toll.lanes[q.L]; let a = 1; if (r) { if (r.broken) a = -0.22; else if (r.gate === 'up') a = r.allow && r.upT !== null ? Math.min(1, (t - r.upT) / 0.6) : 1; else if (r.gate === 'fall') a = Math.max(0, 1 - (t - r.rearT - r.lag) / world.C.toll.gateFall); else a = 0; }
    q.g.rotation.z = q.d * a * 1.35;
  }
  if (world.herd8) { if (world.herd8.of !== G) { const K = world.herd8; K.of = G; K.hp = null; K.lastBursts = 0; K.feathers = []; } world.herd8.update(G, cz, cz + 190); }   // 赶鹅的人和鹅：和第 3 段同一套
}

// ---- 村道前半段和路边 ----
export function rows8(world, G, kit, N, R) {
  const { sb, RH } = kit, { box, flat, cone, wire, lantern, broadleaf, bush } = N, { free, take, tree, hay, SIDE } = R;
  const side = (sd, s, m = 2) => sd > 0 && SIDE.some((q) => s > q - 2 - m && s < q + 14 + m);
  const geese = (s) => s > 203 && s < 224;

  // 村口牌楼（-26 米）：四根柱、两层檐、匾
  for (const e of [-1, 1]) for (const x of [10.2, 14.0]) { box(e * x, 3.4, -26, 0.8, 6.8, 0.8, Z.paint, COL.signRed, 'bottom'); box(e * x, 0.5, -26, 1.2, 1.0, 1.2, Z.concrete, COL.curb, 'bottom'); box(e * x, 6.2, -26, 1.1, 0.3, 1.1, Z.mark, COL.markYellow); }
  box(0, 7.5, -26, 21.8, 1.9, 0.5, Z.paint, COL.signRed); N.roof(-11.6, 11.6, wz(-26) - 0.9, wz(-26) + 0.9, 8.5, 1.1, COL.tunnelWall, true, 0.5);
  for (const e of [-1, 1]) { box(e * 12.1, 5.6, -26, 4.6, 0.7, 0.4, Z.paint, COL.signBlue); N.roof(e * 12.1 - 2.5, e * 12.1 + 2.5, wz(-26) - 0.7, wz(-26) + 0.7, 6.0, 0.7, COL.tunnelWall, true, 0.4); lantern(e * 12.1, 4.6, wz(-26) + 0.3, 0.45); lantern(e * 8.6, 6.0, wz(-26) + 0.4, 0.5); }
  world.near8.push([-26, glowText(world, '路家村', 0, 7.5, -26.3, 6.6, 1.7)], [-26, glowText(world, '平安', -8.2, 7.5, -26.3, 2.6, 1.2)], [-26, glowText(world, '到家', 8.2, 7.5, -26.3, 2.6, 1.2)]);
  for (const e of [-1, 1]) { box(e * 12.2, 0.7, -30, 1.1, 1.2, 1.5, Z.concrete, COL.curb, 'bottom'); sb.cylY(e * 12.2, 1.3, wz(-30), 0.5, 0.8, Z.concrete, COL.concrete, 8); box(e * 12.2, 2.2, -30.2, 0.8, 0.7, 0.9, Z.concrete, COL.concrete); }   // 两个石墩兽

  // 岗亭和栏杆（6 米）
  box(11.2, 1.45, 11, 2.0, 2.5, 2.0, Z.wall, COL.wall0, 'bottom'); box(11.2, 2.8, 11, 2.6, 0.2, 2.6, Z.concrete, COL.tunnelWall); box(11.2, 0.3, 11, 2.2, 0.4, 2.2, Z.concrete, COL.concrete, 'bottom');
  sb.quad([10.45, 1.3, wz(9.96)], [11.95, 1.3, wz(9.96)], [11.95, 2.4, wz(9.96)], [10.45, 2.4, wz(9.96)], Z.signal, COL.tunnelLamp); box(11.2, 1.85, 9.95, 0.06, 1.1, 0.05, Z.trim, COL.trunk); box(11.2, 1.25, 9.9, 1.8, 0.1, 0.3, Z.concrete, COL.curb);
  glowText(world, '岗亭', 11.2, 2.58, 9.6, 1.1, 0.32); lantern(9.9, 2.3, wz(9.8), 0.26);
  box(9.2, 0.65, 6, 0.6, 1.3, 0.6, Z.mark, COL.markYellow, 'bottom'); box(9.2, 1.3, 6, 0.7, 0.14, 0.7, Z.black, COL.black); box(-9.2, 0.55, 6, 0.36, 1.1, 0.36, Z.mark, COL.markYellow, 'bottom');
  world.pole8 = [[2, -1.85, 1], [3, 5.45, -1]].map(([L, x, d]) => {   // 一道一根：底座、杆（杆头朝路中间），状态看 G.toll.lanes[L]
    box(x, 0.65, 6, 0.46, 1.3, 0.5, Z.signal, COL.signRed, 'bottom'); box(x, 1.36, 6, 0.56, 0.12, 0.6, Z.black, COL.black); box(x, 0.06, 6, 0.8, 0.12, 1.6, Z.mark, COL.markYellow, 'bottom');
    const g = new THREE.Group(); g.position.set(x, 1.12, wz(6)); world.grp8.add(g);
    meshOf(world, (b) => { for (let i = 0; i < 7; i++) b.box(d * (0.25 + i * 0.46), 0, 0, 0.46, 0.15, 0.1, Z.signal, i % 2 ? COL.signWhite : COL.signRed); b.box(-d * 0.35, 0, 0, 0.4, 0.34, 0.3, Z.black, COL.black); b.box(d * 1.7, -0.02, 0.07, 0.5, 0.4, 0.04, Z.signal, COL.signRed); }, g);
    return { g, L, d };
  });
  for (let i = 0; i < 4; i++) { const x = 6.2 + i * 0.62; box(x, 0.35, 6, 0.4, 0.7, 0.4, Z.signal, i % 2 ? COL.signWhite : COL.signRed, 'bottom'); }   // 应急道那边用墩子拦着


  // 路边的店（门脸朝路，招牌亮着）：占住一块空地就放
  const shop = (sd, s, name, col, k) => {
    const x0 = 15.0, d = 7, w = 4.6; if (side(sd, s) || !free(sd, s - 1, s + d + 1, 14, 17)) { /* 后面有院墙也行：店盖在院墙外面 */ }
    const xc = sd * (x0 + w / 2 - 0.3), n = -sd, xf = xc + n * w / 2; take(sd, s, s + d, x0, x0 + w);
    box(xc, 1.6, s + d / 2, w, 3.2, d, Z.wall, col, 'bottom'); box(xc, 3.3, s + d / 2, w + 0.6, 0.24, d + 0.6, Z.concrete, COL.tunnelWall); box(xc, 0.12, s + d / 2, w + 0.5, 0.24, d + 0.5, Z.concrete, COL.curb, 'bottom');
    N.Q([xf + n * 0.02, 0.35, wz(s + 1)], [xf + n * 0.02, 0.35, wz(s + d - 2.6)], [xf + n * 0.02, 2.2, wz(s + d - 2.6)], [xf + n * 0.02, 2.2, wz(s + 1)], Z.signal, COL.tunnelLamp, [n, 0, 0]);
    for (let q = s + 1; q <= s + d - 2.5; q += 1.1) box(xf + n * 0.05, 1.28, q, 0.08, 1.9, 0.08, Z.trim, COL.trunk); box(xf + n * 0.05, 1.28, (2 * s + d - 1.6) / 2, 0.08, 0.08, d - 3.6, Z.trim, COL.trunk);
    box(xf + n * 0.05, 1.15, s + d - 1.4, 0.1, 2.1, 1.1, Z.paint, COL.car3); box(xf + n * 0.5, 2.5, s + d / 2, 1.1, 0.1, d - 0.4, Z.paint, k % 2 ? COL.signRed : COL.signBlue);
    glowText(world, name, xf + n * 0.14, 2.9, s + d / 2, d - 1, 0.75, { ry: n < 0 ? -Math.PI / 2 : Math.PI / 2, bg: k % 2 ? '#d8322a' : '#1f5fa8', bgCol: k % 2 ? COL.signRed : COL.signBlue, fg: '#ffcc00' });
    glowText(world, name.slice(0, 2), xf + n * 0.45, 4.0, s - 0.3, 1.5, 0.85, { fg: '#111111', fgCol: COL.pupil, bg: '#ffcc00', bgCol: COL.lampYelOn }); box(xf + n * 0.45, 3.6, s - 0.1, 0.1, 1.6, 0.1, Z.metal, COL.metal);
    for (let i = 0; i < 3; i++) box(xf + n * 0.5, 0.35 + (i === 2 ? 0.42 : 0), s + 1.4 + (i % 2) * 0.62, 0.5, 0.42, 0.55, Z.paint, [COL.signRed, COL.markYellow, COL.signGreen][i], 'bottom');
    lantern(xf + n * 0.5, 2.05, wz(s + d - 0.5), 0.26); lantern(xf + n * 0.5, 2.05, wz(s + 0.4), 0.26);
  };
  shop(-1, -8, '土鸡蛋', COL.wall1, 0); shop(1, 24, '理发', COL.wall3, 1); shop(-1, 56, '修车补胎', COL.wall0, 0); shop(1, 92, '豆腐坊', COL.wall4, 1); shop(-1, 112, '农家乐', COL.wall2, 1); shop(1, 138 - 14, '卫生室', COL.wall0, 0); shop(-1, 180, '种子化肥', COL.wall3, 0); shop(-1, 234, '早点', COL.wall1, 1); shop(1, 240, '烟花爆竹', COL.wall4, 1);

  // 护栏外、路肩上：停着的电动车、板凳、晒着的玉米和辣椒、柴垛、水缸、鸡笼
  const ebike = (x, s, c) => { sb.wheel(x, 0.46, wz(s), 0.3, 0.1, Z.black, COL.tyre, 8); sb.wheel(x, 0.46, wz(s + 1.15), 0.3, 0.1, Z.black, COL.tyre, 8); box(x, 0.62, s + 0.55, 0.24, 0.14, 0.9, Z.paint, c); box(x, 0.86, s + 0.25, 0.28, 0.14, 0.7, Z.black, COL.black); box(x, 0.8, s + 1.0, 0.3, 0.7, 0.14, Z.paint, c); box(x, 1.2, s + 1.0, 0.7, 0.07, 0.07, Z.black, COL.black); box(x, 1.0, s + 1.1, 0.16, 0.16, 0.08, Z.trim, COL.headLight); };
  const rack = (x, s) => { for (const e of [-1.3, 1.3]) { box(x, 0.95, s + e, 0.1, 1.6, 0.1, Z.wall, COL.trunk, 'bottom'); } for (const y of [0.9, 1.65]) box(x, y, s, 0.08, 0.08, 2.9, Z.wall, COL.trunk); for (let i = 0; i < 9; i++) box(x, 1.28, s - 1.15 + i * 0.29, 0.14, 0.64, 0.16, Z.signal, i % 3 === 1 ? COL.signRed : COL.markYellow); };
  const pile = (x, s) => { for (let r = 0; r < 4; r++) for (let c = 0; c < 6 - r; c++) sb.cylY(x, 0.16 + r * 0.32, wz(s + c * 0.34 + r * 0.17), 0.17, 0.31, Z.wall, (r + c) % 2 ? COL.truck1 : COL.trunk, 6); };
  const bench = (x, s) => { box(x, 0.6, s, 0.36, 0.08, 1.5, Z.wall, COL.trunk); for (const e of [-0.6, 0.6]) box(x, 0.38, s + e, 0.3, 0.44, 0.08, Z.wall, COL.trunk, 'bottom'); };
  const jar = (x, s) => { sb.cylY(x, 0.16, wz(s), 0.42, 0.6, Z.paint, COL.car3, 10); sb.cylY(x, 0.76, wz(s), 0.34, 0.1, Z.wall, COL.trunk, 10); };
  for (const [x, z, c] of [[12.0, -44, 1], [-12.0, 22, 2], [12.0, 48, 4], [-12.0, 72, 0], [12.0, 118, 3], [-12.0, 150, 1], [-12.0, 196, 4], [12.0, 180, 2]]) world.parked.push({ x: x / 3.4 + 2, z, color: c, y: 0.16 });
  const taken = [...world.parked.map((q) => [(q.x - 2) * 3.4, q.z]), [12, 352], [-12, 412], ...PEOPLE.map((q) => [q[1], q[2]])];   // 停着的车、三轮、站着的人：不摆东西
  const things = [ebike, rack, pile, bench, jar];
  for (let s = -52, i = 0; s < 446; s += 13, i++) for (const sd of [-1, 1]) {
    const q = s + (sd > 0 ? 6 : 0) + hs(i, sd, 401) * 4; if (kit.inInter(q, 8) || side(sd, q, 1) || geese(q) || (sd > 0 && q > 290 && q < 312) || Math.abs(q - 8) < 7 || Math.abs(q + 26) < 4 || (s > 396 && sd > 0 && q > 438)) continue;
    const kind = Math.floor(hs(i, sd, 402) * 5), x = sd * (11.4 + hs(i, sd, 403) * 1.3); if (taken.some(([a, z], j) => a * sd > 0 && Math.abs(z - q) < (j < world.parked.length + 2 ? 5 : 2.2))) continue; if (kind === 0) ebike(x, q, [COL.car2, COL.signRed, COL.signBlue, COL.trim][i % 4]); else things[kind](x, q);
  }
  // 路灯：前 240 米每 34 米左右一盏（两边错开）
  for (let s = -50, i = 0; s < 250; s += 34, i++) { const sd = i % 2 ? 1 : -1; if (side(sd, s) || geese(s)) continue; const x = sd * 9.9; box(x, 3.1, s, 0.14, 6, 0.14, Z.metal, COL.metal, 'bottom'); box(x - sd * 0.7, 6.0, s, 1.5, 0.1, 0.12, Z.metal, COL.metal); box(x - sd * 1.3, 5.9, s, 0.8, 0.16, 0.36, Z.signal, COL.lampYelOn); flat(x - 1.2, x + 1.2, s - 1.4, s + 1.4, 0.168, Z.signal, COL.markYellow); lantern(x, 4.2, wz(s) + 0.3, 0.3); }

  // 鹅从哪来、到哪去（212 米）：左边塘和芦苇，右边鹅圈和草棚
  { const a = 203, b = 223; flat(-33, -15.6, a + 1, b - 1, 0.03, Z.signal, COL.terminalGlass); flat(-32, -17, a + 2, b - 2, 0.04, Z.glass, COL.pond ?? COL.terminalGlass);
    for (let i = 0; i < 60; i++) { const e = i % 2, x = -15.8 - hs(i, 1, 411) * 17, s = e ? a + hs(i, 2, 411) * 1.4 : b - hs(i, 2, 411) * 1.4; sb.tri([x - 0.07, 0, wz(s)], [x + 0.07, 0, wz(s)], [x + (hs(i, 3, 411) - 0.5) * 0.6, 0.9 + hs(i, 4, 411) * 0.8, wz(s)], Z.wall, COL.tree0); }
    for (let i = 0; i < 5; i++) { const x = -18.5 - hs(i, 5, 411) * 11, s = a + 4 + hs(i, 6, 411) * 12; box(x, 0.2, s, 0.5, 0.3, 0.8, Z.trim, COL.trim); box(x, 0.6, s - 0.35, 0.16, 0.6, 0.16, Z.trim, COL.trim); box(x, 0.88, s - 0.5, 0.18, 0.18, 0.4, Z.paint, COL.signOrange); }   // 水里的鹅
    box(-14.2, 0.3, 213, 1.4, 0.16, 2.6, Z.wall, COL.trunk);
    for (let x = 16.5; x < 30; x += 1.1) for (const s of [a + 1, b - 1]) box(x, 0.55, s, 0.1, 1.1, 0.1, Z.wall, COL.trunk, 'bottom'); for (const s of [a + 1, b - 1]) for (const y of [0.45, 0.9]) box(23, y, s, 13.4, 0.08, 0.06, Z.wall, COL.trunk);
    for (let s = a + 1; s < b; s += 1.1) if (Math.abs(s - 212.5) > 2.4) box(16.5, 0.55, s, 0.1, 1.1, 0.1, Z.wall, COL.trunk, 'bottom');
    for (const x of [22, 29]) for (const s of [a + 4, a + 12]) box(x, 1.1, s, 0.2, 2.2, 0.2, Z.wall, COL.trunk, 'bottom'); N.roof(21.5, 29.5, wz(a + 12.5), wz(a + 3.5), 2.2, 1.6, COL.truck1, false, 0.6); box(25, 1.9, a + 3.6, 0.5, 0.3, 0.2, Z.signal, COL.lampYelOn); flat(22, 29, a + 4, a + 12, 0.05, Z.wall, COL.truck1);
    for (let i = 0; i < 4; i++) { const x = 18.5 + hs(i, 7, 411) * 3, s = a + 6 + i * 3; box(x, 0.45, s, 0.36, 0.32, 0.6, Z.trim, COL.trim); box(x, 0.8, s - 0.26, 0.12, 0.5, 0.12, Z.trim, COL.trim); box(x, 1.04, s - 0.4, 0.15, 0.14, 0.3, Z.paint, COL.signOrange); for (const e of [-0.1, 0.1]) box(x + e, 0.15, s, 0.05, 0.3, 0.05, Z.paint, COL.signOrange); }
    glowText(world, '小心鹅', 10.2, 2.5, 196, 1.9, 0.8, { bg: '#ffcc00', bgCol: COL.lampYelOn, fg: '#111111', fgCol: COL.pupil }); box(10.2, 1.2, 195.9, 0.12, 2.2, 0.12, Z.metal, COL.metal, 'bottom'); flat(-14.5, 16.5, 211.2, 213.8, 0.015, Z.road, COL.roadInt); }

  // 草垛（296–299 米，后面藏得住一辆警车：303 米）
  for (let r = 0; r < 4; r++) for (let c = 0; c < 3 - (r > 2 ? 1 : 0); c++) { const x = 10.25 + c * 1.22 + (r > 2 ? 0.6 : 0); box(x, 0.5 + r * 0.66, 297.5, 1.16, 0.62, 2.6, Z.wall, COL.v8straw, 'bottom'); for (const e of [-0.6, 0.6]) box(x, 0.5 + r * 0.66, 297.5 + e, 1.19, 0.65, 0.07, Z.wall, COL.trunk, 'bottom'); }
  cone(11.5, 2.75, wz(297.5), 2.0, 1.1, Z.wall, COL.v8straw, 8); box(11.5, 1.4, 296.1, 0.1, 2.6, 0.1, Z.wall, COL.trunk); hay(18.6, 296); flat(9.4, 13.2, 300, 308, 0.168, Z.wall, COL.truck1);

  // 老费车顶的警帽：帽墙、金箍、宽帽顶、前檐、朝后（朝镜头）的帽徽；颜色不压暗
  world.fei8 = meshOf(world, (b) => {
    b.cylY(0, 0, 0, 0.52, 0.26, Z.signal, COL.v8navy, 14); b.cylY(0, 0.05, 0, 0.54, 0.1, Z.signal, COL.lampYelOn, 14); b.cylY(0, 0.26, 0, 0.74, 0.2, Z.signal, COL.v8blue, 14); b.cylY(0, 0.46, 0, 0.6, 0.08, Z.signal, COL.v8navy, 14);
    b.box(0, 0.05, -0.62, 0.86, 0.06, 0.4, Z.ink, COL.v8black); b.discZ(0, 0.34, 0.75, 0.17, Z.signal, COL.lampYelOn, 10); b.discZ(0, 0.34, 0.76, 0.09, Z.signal, COL.signRed, 8);
  });
  // 炊烟
  world.smoke8 = []; const pg = new Builder(); pg.discZ(0, 0, 0, 1, Z.trim, COL.v8smoke, 10); const geo = pg.build(), mat = world.ink.material({ obj: 1 });
  (world.chim8 || []).filter((c, i) => Math.abs(c[0]) < 34 && i % 2 === 0).forEach(([x, y, z], i) => { for (let k = 0; k < 4; k++) { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; world.grp8.add(m); world.smoke8.push({ m, x, y, s: -z, o: k / 4 + hs(i, 1, 421) }); } });
  // 鞭炮
  world.bang8 = []; for (let i = 0; i < BANGS.length; i++) for (let k = 0; k < 4; k++) { const m = meshOf(world, (b) => { const n = 8; for (let a = 0; a < n; a++) { const u = a / n * 6.2832, v = u + 0.26, r = 0.26 + 0.1 * (a % 2); b.tri([Math.cos(u - 0.26) * 0.07, Math.sin(u - 0.26) * 0.07, 0], [Math.cos(v) * 0.07, Math.sin(v) * 0.07, 0], [Math.cos(u) * r, Math.sin(u) * r, 0], Z.signal, k % 2 ? COL.flashWhite : COL.lampYelOn); } }); world.bang8.push({ m, x: BANGS[i][0], s: BANGS[i][1], i: i * 4 + k }); }
  for (const [x, s] of BANGS) for (let i = 0; i < 26; i++) { const r = 0.07 + hs(i, 5, 431) * 0.08, px = x + (hs(i, x, 432) - 0.5) * 2.6, ps = s + (hs(i, s, 433) - 0.5) * 2.6; flat(px - r, px + r, ps, ps + r * 1.8, s > HOME.gate ? 0.215 : 0.175, Z.signal, COL.signRed); }
}

// ---- 路通家：院门横在 500 米、正对来车；院里桌子、年货、彩灯；527 米是房子的正脸 ----
export function home8(world, G, kit, N, R) {
  const { sb } = kit, { box, flat, lantern, wire, bush } = N, H = HOME, x0 = 8.9, x1 = 31, sG = H.gate, sH = H.door, y = 0.2;
  // 进院的水泥坡（455–500）：从路边铺到院门，边上一排灯
  flat(8.45, 17.4, H.apron, sG + 0.3, 0.17, Z.concrete, COL.curb); N.Q([8.45, 0.17, wz(H.apron)], [17.4, 0.17, wz(H.apron)], [17.4, 0.02, wz(H.apron - 1.4)], [8.45, 0.02, wz(H.apron - 1.4)], Z.concrete, COL.curb, [0, 1, 1]);
  for (let s = H.apron + 4; s < sG; s += 6) { flat(12.5, 12.7, s, s + 2.4, 0.18, Z.mark, COL.markYellow); box(17.2, 0.5, s, 0.2, 0.8, 0.2, Z.trim, COL.trim, 'bottom'); box(17.2, 0.95, s, 0.3, 0.18, 0.3, Z.signal, COL.lampYelOn); }
  for (const s of [466, 474, 482, 490]) { lantern(17.2, 2.2, wz(s), 0.3); box(17.2, 1.6, s, 0.08, 2.4, 0.08, Z.wall, COL.trunk, 'bottom'); }
  flat(9.2, 16.0, 491, sG, 0.185, Z.signal, COL.tunnelLamp);   // 门里的灯光铺出来
  // 院墙：正面（留门）、左右、里面的水泥地
  const wall = (ax, as, bx, bs) => { const L = Math.hypot(bx - ax, bs - as), cx = (ax + bx) / 2, cs = (as + bs) / 2, alongX = Math.abs(bx - ax) > 0.5; box(cx, 0.95, cs, alongX ? L : 0.3, 1.9, alongX ? 0.3 : L, Z.wall, COL.wall2, 'bottom'); box(cx, 0.25, cs, alongX ? L : 0.42, 0.5, alongX ? 0.42 : L, Z.concrete, COL.concrete, 'bottom'); box(cx, 1.98, cs, alongX ? L : 0.56, 0.16, alongX ? 0.56 : L, Z.concrete, COL.tunnelWall); };
  wall(H.x + H.half + 0.8, sG, x1, sG); wall(x1, sG, x1, 540); wall(x0 - 0.1, sG + 0.6, x0 - 0.1, 526);
  flat(x0, x1, sG, 541, y, Z.concrete, COL.v8khaki); flat(H.x - 2.2, H.x + 2.2, sG, sH - 1.6, y + 0.012, Z.signal, COL.tunnelLamp); flat(H.x - 1.5, H.x + 1.5, H.stop - 2.8, H.stop + 2.8, y + 0.02, Z.concrete, COL.curb);
  for (const [a, b, c, d] of [[-1.6, -1.45, -3, 3], [1.45, 1.6, -3, 3], [-1.6, 1.6, 2.85, 3]]) flat(H.x + a, H.x + b, H.stop + c, H.stop + d, y + 0.03, Z.signal, COL.markYellow);   // 停车的地方：三面黄框
  // 门楼：两根柱（净宽 7 米）、横梁、匾、坡顶、对联、灯笼、向里开着的两扇铁门
  for (const e of [-1, 1]) {
    const px = H.x + e * (H.half + 0.35); box(px, 1.9, sG, 0.7, 3.8, 0.8, Z.paint, COL.signRed, 'bottom'); box(px, 0.4, sG, 0.95, 0.8, 1.05, Z.concrete, COL.concrete, 'bottom'); box(px, 3.75, sG, 0.95, 0.25, 1.05, Z.concrete, COL.curb);
    glowText(world, '福', px, 2.35, sG - 0.42, 0.62, 0.62); // 
    lantern(H.x + e * 2.95, 2.75, wz(sG - 0.5), 0.36); 
    box(H.x + e * (H.half - 0.05), 1.3, sG + 1.7, 0.1, 2.3, 3.2, Z.paint, COL.car3, 'bottom'); for (const yy of [0.6, 1.3, 2.0]) box(H.x + e * (H.half - 0.12), yy, sG + 1.7, 0.06, 0.09, 3.1, Z.black, COL.black);
  }
  for (const e of [-1, 1]) box(H.x + e * (H.half + 0.35), 5.9, sG, 0.6, 4.4, 0.6, Z.paint, COL.signRed);
  world.near8.push([sG, meshOf(world, (b) => { for (const y of [3.95, 5.55, 7.15]) b.box(H.x, y, wz(sG - 0.35), 10.4, 1.58, 0.5, Z.paint, COL.signRed); })]);   // 对联横着写成三块大匾：竖着贴在柱子上，开进来的速度下读不完。镜头开到跟前就不画，免得挡住车（near8）
  N.roof(H.x - 5.2, H.x + 5.2, wz(sG) - 0.7, wz(sG) + 0.7, 7.95, 1.0, COL.tunnelWall, true, 0.5);
  const ink = { fg: '#111111', fgCol: COL.pupil }; world.near8.push([sG, glowText(world, '一路平安', H.x, 5.55, sG - 0.09, 8.4, 1.55, { ry: Math.PI })]);   // 里面一侧（couplet8 那张图看得到）
  world.near8.push([sG, glowText(world, '千里路长车散架', H.x, 7.15, sG - 0.62, 10.2, 1.55)], [sG, glowText(world, '一家灯亮人到齐', H.x, 5.55, sG - 0.62, 10.2, 1.55)], [sG, glowText(world, '没坐飞机', H.x, 3.95, sG - 0.62, 6, 1.55, ink)]);
  glowText(world, '路宅', H.x + H.half + 0.35, 2.95, sG - 0.42, 0.66, 0.5);
  for (let i = 0; i < 12; i++) sb.box(H.x + 3.0, 3.1 - i * 0.17, wz(sG - 0.45), 0.16, 0.14, 0.16, Z.signal, i % 2 ? COL.lampRedOn : COL.signRed);   // 挂着的一串鞭炮
  // 院里：彩灯、桌子、条凳、年货、缸、灯杆
  for (const [ax, bx, as, bs] of [[16.4, 26, 517, 526], [28, 17.2, 518, 526]]) for (let i = 0; i < 20; i++) { const t = i / 19; sb.box(ax + (bx - ax) * t, 4.4 - 2.2 * t * (1 - t) + 0.8 * t, wz(as + (bs - as) * t), 0.13, 0.17, 0.13, Z.signal, [COL.lampRedOn, COL.lampYelOn, COL.lampGrnOn][i % 3]); }
  { const tx = 18.8, ts = 518.5; sb.cylY(tx, y + 0.72, wz(ts), 1.15, 0.1, Z.paint, COL.car3, 14); sb.cylY(tx, y, wz(ts), 0.2, 0.72, Z.wall, COL.trunk, 6); for (let i = 0; i < 8; i++) { const a = i * 0.785; sb.cylY(tx + Math.cos(a) * 0.74, y + 0.82, wz(ts) + Math.sin(a) * 0.74, 0.21, 0.07, Z.trim, COL.trim, 8); sb.cylY(tx + Math.cos(a) * 0.74, y + 0.89, wz(ts) + Math.sin(a) * 0.74, 0.14, 0.07, Z.signal, i % 2 ? COL.lampRedOn : COL.lampYelOn, 6); } sb.cylY(tx, y + 0.82, wz(ts), 0.34, 0.3, Z.metal, COL.metal, 8);
    for (let i = 0; i < 4; i++) { const a = i * 1.5708; box(tx + Math.cos(a) * 1.7, y + 0.24, ts + Math.sin(a) * 1.7, i % 2 ? 1.3 : 0.36, 0.48, i % 2 ? 0.36 : 1.3, Z.wall, COL.trunk, 'bottom'); } box(tx, 3.6, ts, 0.1, 0.5, 0.1, Z.black, COL.black); box(tx, 3.25, ts, 0.6, 0.22, 0.6, Z.signal, COL.tunnelLamp); wire([tx, 3.85, wz(ts)], [24, 5.4, wz(sH)], 0.02); }
  for (let i = 0; i < 11; i++) box(17.6 + (i % 4) * 0.72, y + 0.27 + Math.floor(i / 4) * 0.54, 524.6 + (i % 2) * 0.1, 0.66, 0.5, 0.6, Z.signal, [COL.signRed, COL.markYellow, COL.signRed, COL.signBlue][i % 4], 'bottom');   // 年货箱
  for (const [s, r] of [[506, 0.5], [507.3, 0.42]]) { sb.cylY(9.9, y, wz(s), r, 0.85, Z.paint, COL.car3, 10); sb.cylY(9.9, y + 0.85, wz(s), r * 0.85, 0.08, Z.wall, COL.trunk, 10); }
  for (const s of [509.5, 511]) box(9.6, y + 0.5, s, 0.5, 1.0, 1.2, Z.wall, COL.truck1, 'bottom');
  // 房子：两层，正脸朝来车
  const W0 = 9.2, W1 = 27.2, cx = (W0 + W1) / 2, hh = 6.4, zf = wz(sH);
  box(cx, hh / 2, sH + 5, W1 - W0, hh, 10, Z.wall, COL.wall0, 'bottom'); N.roof(W0, W1, wz(sH + 10), zf, hh, 2.6, COL.car3, true, 0.8); box(cx, 0.45, sH + 5, W1 - W0 + 0.14, 0.9, 10.14, Z.concrete, COL.concrete, 'bottom');
  sb.quad([W0 + 0.1, 0.9, zf + 0.06], [W1 - 0.1, 0.9, zf + 0.06], [W1 - 0.1, hh - 0.1, zf + 0.06], [W0 + 0.1, hh - 0.1, zf + 0.06], Z.signal, COL.tunnelLamp);   // 整面墙被灯照亮
  box(cx, 3.3, sH - 0.45, W1 - W0 + 0.2, 0.18, 1.2, Z.concrete, COL.curb); for (let i = 0; i <= 14; i++) box(W0 + 0.3 + i * (W1 - W0 - 0.6) / 14, 3.75, sH - 0.95, 0.08, 0.8, 0.08, Z.metal, COL.metal); box(cx, 4.15, sH - 0.95, W1 - W0, 0.1, 0.1, Z.metal, COL.metal);
  N.setHome(true); for (const x of [17.4, 20.8, 24.6]) N.win('z', x, 1.95, zf + 0.1, 1.7, 1.4, 1, true, x); for (const x of [11, 14.6, 18.2, 21.8, 25.2]) N.win('z', x, 5.0, zf + 0.1, 1.5, 1.3, 1, true, x + 3); N.setHome(false);
  for (let i = 0; i < 9; i++) lantern(W0 + 1 + i * 2, 6.0, wz(sH - 1.0), 0.36);
  // 房门：门洞一片亮，两扇门（会开），对联、横批、福
  box(H.x, 0.28, sH - 0.8, 4.0, 0.2, 1.8, Z.concrete, COL.curb, 'bottom'); box(H.x, 1.7, sH - 0.05, 3.0, 2.9, 0.2, Z.trim, COL.trunk, 'bottom');
  sb.quad([H.x - 1.2, 0.4, zf + 0.17], [H.x + 1.2, 0.4, zf + 0.17], [H.x + 1.2, 2.95, zf + 0.17], [H.x - 1.2, 2.95, zf + 0.17], Z.signal, COL.tunnelLamp);
  world.door8 = [-1, 1].map((e) => { const g = new THREE.Group(); g.position.set(H.x + e * 1.2, 0.4, zf + 0.22); world.grp8.add(g); meshOf(world, (b) => { b.box(-e * 0.59, 1.27, 0.04, 1.16, 2.5, 0.08, Z.paint, COL.signRed); b.box(-e * 1.05, 1.2, 0.1, 0.08, 0.34, 0.08, Z.signal, COL.markYellow); for (const yy of [0.5, 2.1]) b.box(-e * 0.59, yy, 0.09, 0.8, 0.06, 0.03, Z.trim, COL.trunk); }, g); const f = glowText(world, '福', -e * 0.55, 1.45, -0.13, 0.62, 0.62); f.position.set(-e * 0.55, 1.45, 0.13); g.add(f); return g; });
  glowText(world, '开车千里到家门', H.x - 1.95, 1.75, sH - 0.3, 0.62, 2.7, { vertical: true, fg: '#111111', fgCol: COL.pupil }); glowText(world, '留灯一夜等人归', H.x + 1.95, 1.75, sH - 0.3, 0.62, 2.7, { vertical: true, fg: '#111111', fgCol: COL.pupil }); glowText(world, '出入平安', H.x, 3.02, sH - 1.12, 3.2, 0.58, { fg: '#111111', fgCol: COL.pupil });
  for (const e of [-1, 1]) lantern(H.x + e * 2.75, 2.75, wz(sH - 0.9), 0.4);
  box(18.2, 5, sG + 3, 0.2, 10, 0.2, Z.wall, COL.trunk, 'bottom'); box(18.2, 10.2, sG + 3, 2.6, 1.8, 1.4, Z.signal, COL.tunnelLamp);   // 院里一盏高灯（不挡门上的字）
  for (const e of [-1, 1]) box(e * 11, 4.4, 444, 0.2, 8.8, 0.2, Z.wall, COL.trunk, 'bottom'); for (let i = 1; i < 12; i++) { const t = i / 12; lantern(-11 + 22 * t, 8.4 - 3.6 * t * (1 - t), wz(444), 0.45); } N.sag([-11, 8.7, wz(444)], [11, 8.7, wz(444)], 0.9, 8, 0.03);   // 一串灯笼横过路面
  N.house(1, 38, 462, 8, 9, 1, 0.6, 4301); N.house(1, 40, 478, 8, 9, 2, 0.6, 4302); N.house(1, 36, 496, 8, 8, 1, 0.6, 4303); for (let i = 0; i < 12; i++) R.tree(22 + hs(i, 1, 441) * 14, 452 + hs(i, 2, 441) * 44, 3.6 + hs(i, 3, 441) * 2.4, i);
  for (let i = 0; i < 5; i++) { const s = 460 + i * 8; for (let k = 0; k < 4; k++) flat(19, 34, s + k * 1.5, s + k * 1.5 + 0.8, 0.04, Z.wall, COL.tree0); }
  R.tree(29, 506, 5.5, 4242); R.tree(26.5, 522, 5, 4243);
}
