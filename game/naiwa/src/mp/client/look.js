// 多人：奶蛙的饰品（只是外观，不进规则状态、不进哈希）。
// 清单在 lookdata.js（art\mp_look\tools\build_acc.py 写的），模型在 models/looks/acc/<编号>.glb，一样饰品一个文件，用到才下载。
//   look = { head: 'straw' | '', face: …, neck: … }；cleanLook() 把任何来路的东西变成合法的 look，不认识的当成不戴。
//   loadAcc(id) → { calm: 几何体, laugh: 几何体 }：两个姿势各一份，颜色和分区已经写进 zc 属性，直接用小窗的墨线材质画。
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { fetchBytes } from '../../loader.js';
import { ITEMS, HEAD, COLORS } from './lookdata.js';

export { ITEMS };
// ---- 开关表：每样一行 ----
//   on     放不放进可选列表（false：大厅里选不到，别人发来的当成「不戴」）
//   laugh  大笑近景里戴不戴（false：切进近景时摘掉，切回来戴上）
export const SWITCH = {
  cap:      { on: true, laugh: true },    // 大盖帽
  straw:    { on: true, laugh: true },    // 草帽
  beanie:   { on: true, laugh: true },    // 毛线帽
  bucket:   { on: true, laugh: true },    // 渔夫帽
  bob:      { on: true, laugh: true },    // 护耳帽
  felt:     { on: true, laugh: true },    // 毡帽
  tcap:     { on: true, laugh: true },    // 短檐帽
  dou:      { on: true, laugh: true },    // 斗笠
  bcap:     { on: true, laugh: true },    // 小毛线帽
  perm:     { on: true, laugh: true },    // 小卷发
  kerchief: { on: true, laugh: true },    // 头巾
  glasses:  { on: true, laugh: true },    // 眼镜
  mask:     { on: true, laugh: false },   // 口罩：大笑时是胸口一块蓝布，看不出是口罩
  patch:    { on: true, laugh: true },    // 退热贴
  scarf:    { on: true, laugh: true },    // 围巾
  towel:    { on: true, laugh: true },    // 毛巾
};
// 冲突规则，默认没有。一条 = 戴着 keep 里的任何一样时，off 里的都不戴。例：{ keep: ['cap', 'straw'], off: ['patch'] }
export const CONFLICTS = [];
// 机器人的固定搭配（按性格）
export const BOT_LOOKS = {
  steady: { head: 'felt', face: 'glasses', neck: '' },
  rash: { head: 'beanie', face: '', neck: 'scarf' },
  sly: { head: 'bucket', face: 'mask', neck: '' },
  allin: { head: 'bcap', face: 'patch', neck: 'towel' },
};
export const SLOTS = [{ key: 'head', name: '头上' }, { key: 'face', name: '脸上' }, { key: 'neck', name: '脖子' }];
export const ACC_DIR = 'models/looks/acc/';
export const ACC_COLORS = Object.fromEntries(COLORS.map((c) => ['acc' + c, c]));   // 并进小窗的颜色表
const BY_ID = new Map(ITEMS.map((i) => [i.id, i]));

export function cleanLook(v) {
  const out = {};
  for (const s of SLOTS) {
    const id = v !== null && typeof v === 'object' ? v[s.key] : '', it = typeof id === 'string' ? BY_ID.get(id) : null;
    out[s.key] = it && it.slot === s.key && SWITCH[id] && SWITCH[id].on ? id : '';
  }
  for (const c of CONFLICTS) if (SLOTS.some((s) => c.keep.includes(out[s.key]))) for (const s of SLOTS) if (c.off.includes(out[s.key])) out[s.key] = '';
  return out;
}
export const lookKey = (v) => SLOTS.map((s) => v[s.key]).join('|');
export const laughOk = (id) => !SWITCH[id] || SWITCH[id].laugh;
export const itemName = (id) => (BY_ID.has(id) ? BY_ID.get(id).name : '不戴');
// 一个槽往前 / 往后换一样（转圈，含「不戴」）；被冲突规则挡掉的跳过去
export function stepLook(look, slot, d) {
  const ids = ['', ...ITEMS.filter((i) => i.slot === slot && SWITCH[i.id] && SWITCH[i.id].on).map((i) => i.id)], n = ids.length;
  const at = Math.max(0, ids.indexOf(look[slot]));
  for (let k = 1; k <= n; k++) {
    const id = ids[(((at + d * k) % n) + n) % n], v = cleanLook(Object.assign({}, look, { [slot]: id }));
    if (v[slot] === id) return v;
  }
  return look;
}
// 座位 → 搭配：真人用自己选的，机器人按性格，空的不戴
export const seatLook = (x) => cleanLook(x.kind === 'human' ? x.look : x.kind === 'bot' ? BOT_LOOKS[x.bot] : null);

// 我的选择记在浏览器里（存不了就只管这一次）
const PREF = 'naiwa.mp.look';
export function savedLook() { try { return cleanLook(JSON.parse(localStorage.getItem(PREF))); } catch (e) { return cleanLook(null); } }
export function saveLook(v) { try { localStorage.setItem(PREF, JSON.stringify(v)); } catch (e) { /* 存不了就算了 */ } }

// 剧情图里的节点样式 → 小窗的分区：kiosk 上色带浅网点、belly 不加网点、dark 密网点、ink 实黑
const ZONE = { belly: 'pages', kiosk: 'trim', dark: 'seat', ink: 'glasses' };
const bright = (c) => parseInt(c.slice(1, 3), 16) + parseInt(c.slice(3, 5), 16) + parseInt(c.slice(5, 7), 16) > 384;

function bake(nodes, zoneId, colId) {   // 一个姿势的几个节点合成一个几何体
  const P = [], N = [], ZC = [], M = new THREE.Matrix4(), H = new THREE.Matrix4(), v = new THREE.Vector3();
  for (const { o, mat } of nodes) {
    const u = o.userData, g = o.geometry, src = g.getAttribute('position'), p = new Float32Array(src.count * 3);
    o.updateMatrix(); M.copy(o.matrix); if (mat) M.premultiply(H.fromArray(mat).transpose());
    for (let i = 0; i < src.count; i++) { v.fromBufferAttribute(src, i).applyMatrix4(M); p[i * 3] = v.x; p[i * 3 + 1] = v.y; p[i * 3 + 2] = v.z; }
    let b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.BufferAttribute(p, 3)); b.setIndex(g.index);
    if (u.flat) { b = b.toNonIndexed(); b.computeVertexNormals(); } else { b.computeVertexNormals(); b = b.toNonIndexed(); }
    const z = zoneId(u.zone === 'ink' && bright(u.color) ? 'pages' : ZONE[u.zone] || 'pages'), c = colId('acc' + u.color), n = b.getAttribute('position').count;
    P.push(b.getAttribute('position').array); N.push(b.getAttribute('normal').array);
    const zc = new Float32Array(n * 2); for (let i = 0; i < n; i++) { zc[i * 2] = z; zc[i * 2 + 1] = c; } ZC.push(zc);
  }
  const cat = (L) => { const r = new Float32Array(L.reduce((n, a) => n + a.length, 0)); let k = 0; for (const a of L) { r.set(a, k); k += a.length; } return r; };
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(cat(P), 3)); g.setAttribute('normal', new THREE.BufferAttribute(cat(N), 3)); g.setAttribute('zc', new THREE.BufferAttribute(cat(ZC), 2));
  return g;
}

// 载入一次，几个小窗共用几何体（分区和颜色编号对所有小窗都一样，由 minicab.js 给）；载入失败 = 不戴，下次再试
const cache = new Map();
export function loadAcc(id, zoneId, colId) {
  if (!BY_ID.has(id)) return Promise.resolve(null);
  if (!cache.has(id)) {
    cache.set(id, (async () => {
      try {
        const gltf = await new GLTFLoader().parseAsync(await fetchBytes(ACC_DIR + id + '.glb'), ACC_DIR), all = [];
        gltf.scene.traverse((o) => { if (o.isMesh) all.push(o); });
        const of = (pose) => bake(all.filter((o) => o.userData.pose === pose || o.userData.pose === 'head').map((o) => ({ o, mat: o.userData.pose === 'head' ? HEAD[pose] : null })), zoneId, colId);
        return { calm: of('calm'), laugh: of('laugh') };
      } catch (e) { cache.delete(id); return null; }
    })());
  }
  return cache.get(id);
}
