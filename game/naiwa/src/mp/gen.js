// 多人模式的关卡生成器：一个种子 -> 一份关卡配置（和 level1.js 写进 CONFIG 的东西同一种形状，applyTrack 写进去就能开局）。
// 只用规则里现成的东西拼「路段模块」（genconfig.js 里的 modules），不加新规则。同一个种子永远生成同一条路。
//
//   generateTrack(seed, opts)   opts.verify(track) -> { ok, why }：生成后的自检（比如 Node 里用机器人跑几场，见 tools/gen_lib.mjs）；
//                               不合格就换下一个子种子（sub = 0, 1, 2 ...）重来，最多 maxTries 次。没有 verify 时只做静态自检。
//   buildTrack(seed, sub)       不筛，直接生成某个子种子的那条路（自检结果在 track.check）
//   applyTrack(CONFIG, track)   把 track.config 写进全局 CONFIG（只改属性，不换对象；返回旧值）
//   toLevel(track)              包成和 LEVEL1 一样的关卡对象（id / title / config / scenery / seed）
//   describeTrack(track)        一行一段的中文说明
//
// 开局用的种子是 track.worldSeed（规则 createGame 的种子：慢车、对向车、警车掩体、灯的相位都由它定）。
// 路口位置、灯长、摄像头、堵点、警车数、隧道都由生成器定死（interOpt.fixed、jamPlan 的 a = b、p = 1、copPlan 的 n 固定），
// 规则里剩下的随机只有：每段里警车的具体位置和掩体、慢车 / 对向车、红绿灯的相位、故障车。
import { GENCONFIG } from './genconfig.js';

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
export function mixSeed(a, b) {
  let h = Math.imul((a | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul((b | 0) + 0x7f4a7c15, 0xc2b2ae35);
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15;
  return h >>> 0;
}

const isJamLike = (m) => m && (GENCONFIG.jamLike.includes(m.type) || (m.type === 'tunnel' && m.jamN > 0));
const r10 = (v) => Math.round(v / 10) * 10;

export function estSec(mods, gc = GENCONFIG) {
  let t = 0;
  for (const m of mods) t += m.len / (gc.modules[m.type].pace * gc.paceScale);
  return t;
}

// 选模块的顺序和长度（还没排里面的东西）
function pickSequence(r, gc) {
  const M = gc.modules, rr = (a) => a[0] + r() * (a[1] - a[0]), ri = (a) => a[0] + Math.floor(r() * (a[1] - a[0] + 1));
  const mk = (type) => { const d = M[type]; const m = { type, len: rr(d.len) }; if (d.tunnel) m.jamN = ri(d.jams); return m; };
  const open = mk('open');
  const finals = Object.keys(M).filter((k) => M[k].role === 'final');
  let fin = mk(finals[Math.floor(r() * finals.length)]);
  const mids = Object.keys(M).filter((k) => M[k].role === 'middle');
  const budget = gc.targetSec - estSec([open, fin], gc);
  const middle = []; let used = 0;
  const count = (t) => middle.filter((m) => m.type === t).length;
  while (middle.length < gc.maxMiddle) {
    const prev = middle[middle.length - 1];
    const ok = mids.filter((t) => (!prev || prev.type !== t) && count(t) < (gc.maxOf[t] || 99) && !(isJamLike(prev) && (t === 'jam' || t === 'tunnel')));
    if (!ok.length) break;
    // 还缺必须有的类型、预算又快用完时，优先放缺的
    const missing = gc.needTypes.filter((t) => !count(t) && ok.includes(t));
    let pool = ok;
    if (missing.length && used > budget * 0.55) pool = missing;
    const tot = pool.reduce((s, t) => s + (M[t].w || 1), 0);
    let x = r() * tot, t = pool[0];
    for (const k of pool) { x -= M[k].w || 1; if (x <= 0) { t = k; break; } }
    const m = mk(t);
    if (m.type === 'tunnel' && isJamLike(prev)) m.jamN = 0;
    const e = estSec([m], gc);
    if (middle.length >= gc.minMiddle && used + e * 0.5 > budget) break;
    middle.push(m); used += e;
  }
  // 最后一段带堵车、前一段也带堵车：换成路口的那种结尾
  if (isJamLike(middle[middle.length - 1]) && isJamLike(fin)) { const t = finals.find((k) => !gc.jamLike.includes(k)); if (t) fin = mk(t); }
  // 凑时间：只伸缩中间的段
  const fixedT = estSec([open, fin], gc), midT = estSec(middle, gc);
  const f = midT > 0 ? (gc.targetSec - fixedT) / midT : 1;
  for (const m of middle) {
    const d = M[m.type].len;
    m.len = Math.max(d[0] * gc.stretchMin, Math.min(d[1] * gc.stretchMax, m.len * f));
  }
  for (const m of [open, ...middle, fin]) m.len = r10(m.len);
  return [open, ...middle, fin];
}

// 排每一段里面的东西，拼出 CONFIG
function layout(seq, r, gc) {
  const M = gc.modules, rr = (a) => a[0] + r() * (a[1] - a[0]), ri = (a) => a[0] + Math.floor(r() * (a[1] - a[0] + 1));
  let z = 0;
  const segs = [], dens = [], onc = [], scenery = [], inters = [], copPlan = [], scriptCops = [], jamPlan = [], mods = [];
  let tunnel = null, noZone = null;
  for (const m of seq) {
    const d = M[m.type], a = z, b = z + m.len, info = { type: m.type, name: d.name, a, b, limit: d.limit, inters: [], cops: 0, hidden: [], jams: [] };
    segs.push({ name: d.name, a, b, tip: d.tip, limit: d.limit, slow: d.slow });
    dens.push(d.dens); onc.push(d.onc); scenery.push(d.scenery);
    // 路口
    if (d.inters) {
      const I = d.inters, zs = [];
      if (I.n) {
        const z1 = a + rr(I.first);
        if (I.n === 1) zs.push(z1);
        else { const z2 = b - I.tail; for (let k = 0; k < I.n; k++) zs.push(z1 + (z2 - z1) * k / (I.n - 1)); }
      } else {
        for (let zz = a + rr(I.first); zz <= b - I.tail; zz += rr(I.gap)) zs.push(zz);
      }
      for (const zz of zs) {
        const it = { z: Math.round(zz), cam: r() < I.cam, red: ri(I.red), green: ri(I.green) };
        inters.push(it); info.inters.push(it);
      }
    }
    // 堵车
    const jn = m.type === 'tunnel' ? m.jamN : ri(d.jams);
    for (let k = 0; k < jn && d.jamAt && k < d.jamAt.length; k++) {
      const c = Math.round(a + rr(d.jamAt[k]) * m.len);
      const last = info.jams[info.jams.length - 1];
      if (last !== undefined && c - last < gc.jamLen[1] + 80) continue;
      if (c + gc.jamLen[1] > b - 30 && d.role !== 'final') continue;
      jamPlan.push({ a: c, b: c, p: 1 }); info.jams.push(c);
    }
    // 隧道（规则里只能有一个；隧道和出入口不放警车）
    if (d.tunnel) { tunnel = [a + 30, b - 30]; noZone = [a - 15, b + 15]; }
    // 导航会报的警车（规则按 copPlan 在 [a, b] 里随机放，避开路口）
    const nc = ri(d.cops);
    if (nc > 0) { copPlan.push({ a: a + 40, b: b - 40, n: [nc, nc], covers: d.covers.slice() }); info.cops = nc; }
    // 导航不报的警车（固定位置，避开路口和堵点）
    const nh = ri(d.hidden);
    for (let k = 0; k < nh; k++) {
      let zz = 0, ok = false;
      for (let t = 0; t < 12 && !ok; t++) {
        zz = Math.round(a + 80 + r() * (m.len - 140));
        ok = !info.inters.some((it) => zz > it.z - 70 && zz < it.z + 40) && !info.jams.some((c) => zz > c - 40 && zz < c + gc.jamLen[1] + 20);
      }
      if (!ok) continue;
      const cover = d.hiddenCovers[Math.floor(r() * d.hiddenCovers.length)];
      scriptCops.push({ z: zz, cover }); info.hidden.push({ z: zz, cover });
    }
    mods.push(info);
    z = b;
  }
  const len = z;
  const config = {
    trackLen: len, tCap: gc.tCap, oncSec: gc.oncSec,
    segs, slowDensity: dens, onGapMul: onc, slowStart: gc.slowStart, slowEndMul: 0.95,
    interZ: inters.map((it) => it.z),
    interOpt: inters.map((it) => ({ fixed: true, red: it.red, green: it.green, cam: it.cam })),
    copPlan, scriptCops: scriptCops.length ? scriptCops : null,
    copNoZone: noZone || [-30, -20], tunnel: tunnel || [-60, -50],
    jamPlan, jamLen: gc.jamLen.slice(),
    brokenMin: Math.max(1, Math.floor(len / 2500)), brokenMax: Math.max(2, Math.floor(len / 1800)),
    track: { ramp: 35, curves: [], hills: [] },
    // 剧情关卡用过的可选项，多人里都不要（写成 null 把上一关留下的清掉）
    firstCamSure: null, scriptTraf: null, noEmerg: null, oncClear: null, quietTo: null, playerStart: null
  };
  return { config, mods, scenery };
}

// 静态自检（不跑模拟）
export function staticCheck(track, gc = GENCONFIG) {
  const why = [], c = gc.check, cfg = track.config;
  const nI = cfg.interZ.length, nJ = cfg.jamPlan.length;
  const nC = cfg.copPlan.reduce((s, p) => s + p.n[0], 0) + (cfg.scriptCops ? cfg.scriptCops.length : 0);
  if (Math.abs(track.estSec - gc.targetSec) / gc.targetSec > c.estTol) why.push(`估计时间 ${track.estSec.toFixed(0)} 秒离目标太远`);
  if (nI < c.minInters) why.push(`路口只有 ${nI} 个`);
  if (nC < c.minCops) why.push(`警车只有 ${nC} 辆`);
  if (nJ < c.minJams) why.push('没有堵车');
  for (const t of gc.needTypes) if (!track.modules.some((m) => m.type === t)) why.push(`没有${gc.modules[t].name}`);
  for (let i = 1; i < track.modules.length; i++) {
    const p = track.modules[i - 1], q = track.modules[i];
    if (p.jams.length && q.jams.length) why.push(`${p.name}和${q.name}连着堵车`);
  }
  const gpm = (nI + nJ + nC) / (gc.targetSec / 60);
  if (gpm < c.gamblePerMin[0] || gpm > c.gamblePerMin[1]) why.push(`每分钟赌点 ${gpm.toFixed(1)} 处，不在 ${c.gamblePerMin.join('~')} 之间`);
  return { ok: !why.length, why, counts: { inters: nI, cams: cfg.interOpt.filter((o) => o.cam).length, jams: nJ, cops: nC, gamblePerMin: +gpm.toFixed(2) } };
}

export function buildTrack(seed, sub = 0, gc = GENCONFIG) {
  const s = mixSeed(seed, sub);
  const r = mulberry32(s);
  const seq = pickSequence(r, gc);
  const { config, mods, scenery } = layout(seq, r, gc);
  const track = {
    id: `mp-${seed}-${sub}`, seed, sub, worldSeed: (s % 999983) + 1,
    title: '多人赛道 ' + seed, modules: mods, scenery, estSec: +estSec(seq, gc).toFixed(1), config
  };
  track.check = staticCheck(track, gc);
  return track;
}

export function generateTrack(seed, opts = {}) {
  const gc = opts.gc || GENCONFIG, max = opts.maxTries || gc.maxTries, rejects = [];
  let last = null;
  for (let sub = 0; sub < max; sub++) {
    const t = buildTrack(seed, sub, gc);
    last = t;
    if (!t.check.ok) { rejects.push({ sub, stage: 'static', why: t.check.why }); continue; }
    if (opts.verify) {
      const v = opts.verify(t);
      t.verify = v;
      if (!v.ok) { rejects.push({ sub, stage: 'sim', why: v.why }); continue; }
    }
    t.sieve = { passed: true, tries: sub + 1, rejects };
    return t;
  }
  last.sieve = { passed: false, tries: max, rejects };
  return last;
}

export function applyTrack(CONFIG, track) {
  const old = {};
  for (const k of Object.keys(track.config)) {
    old[k] = CONFIG[k];
    CONFIG[k] = JSON.parse(JSON.stringify(track.config[k]));
  }
  return old;
}

export function toLevel(track) {
  return { id: track.id, title: track.title, subtitle: '先到的赢', deadline: null, lateGrace: 0, dropOffLen: 70,
    seed: track.worldSeed, seeds: [track.worldSeed], config: track.config, scenery: track.scenery, genLen: null };
}

export function describeTrack(track) {
  const lines = [];
  for (const m of track.modules) {
    const bits = [];
    if (m.inters.length) bits.push(`路口 ${m.inters.length}（摄像头 ${m.inters.filter((i) => i.cam).length}，红灯 ${m.inters.map((i) => i.red).join('/')} 秒）`);
    if (m.jams.length) bits.push(`堵车 ${m.jams.length} 处（${m.jams.join('、')} 米）`);
    if (m.cops) bits.push(`警车 ${m.cops}（导航会报）`);
    if (m.hidden.length) bits.push(`暗处警车 ${m.hidden.map((h) => h.z + ' 米').join('、')}（导航不报）`);
    lines.push(`${m.name} ${m.a}–${m.b} 米，限速 ${m.limit * 4}：${bits.join('；') || '没有路口和警车'}`);
  }
  return lines;
}
