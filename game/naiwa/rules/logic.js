/* ============================================================
   游戏逻辑（不依赖页面，固定步长，可在浏览器或 Node 中运行）
   ============================================================ */
var Drive = (function () {
'use strict';
var C = CONFIG;

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function smooth(t) { return t * t * (3 - 2 * t); }
function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    var t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function hash01(a, b, c) {
  var h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35) ^ Math.imul(c + 0x165667b1, 0x27d4eb2f);
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

var VNAME = { spd: '超速', sev: '严重超速', wrong: '压双实线逆行', emerg: '占用应急车道', red: '闯红灯' };
var VORDER = ['red', 'emerg', 'sev', 'wrong', 'spd'];
var OUTTEXT = { arrest: '无证驾驶被带走', wreck: '车撞停了', fuel: '没油了' /* FIX7 */, scrap: '车撞散了' /* WRECK：架子再撞一次 */ };   // L6：wreck
function ox(o) { return o.x !== undefined ? o.x : o.lane; }

/* ---------- 路段、限速、隧道 ---------- */
function segOf(z) { for (var i = 0; i < C.segs.length; i++) if (z < C.segs[i].b) return i; return C.segs.length - 1; }
function limitAt(z) {   // 限速：进入更低限速的路段后，在 limitFade 米内逐渐降下来
  var i = segOf(z), s = C.segs[i], lim = s.limit;
  if (i > 0) { var prev = C.segs[i - 1].limit, d = z - s.a; if (prev > lim && d < C.limitFade) lim = lim + (prev - lim) * (1 - d / C.limitFade); }
  return lim;
}
function slowAt(z) { return C.segs[segOf(z)].slow; }
function inTunnel(z) { return z >= C.tunnel[0] && z <= C.tunnel[1]; }
function dmgLevel(c) { if (C.partsDrop && c.parts !== undefined) return Math.min(c.parts, C.dmgMax);   // L7：有「掉零件」的关卡，车况 = 掉了几样
  return Math.min(c.crashes, C.dmgMax); }
function dmgFactor(c) { if (C.noDmgSlow) return 1;   // L7：关卡可选：车破了不减速
  return Math.max(C.dmgFloor, 1 - C.rush.dmgSlow * c.crashes); }
function heatExtra(c) { return C.rush.extra * Math.min(1, c.heat / C.rush.fullSec); }
// FIX7：关卡可选 C.light = { base, per, brake }：掉的零件越多越轻越快；刹车片掉了以后刹车 × brake
function weightK(c) { return C.light && c.parts !== undefined ? C.light.base + C.light.per * c.parts : 1; }
function brakeK(c) { return C.light && c.lost && c.lost.brake ? C.light.brake : 1; }
function topSpeed(c) { return (limitAt(c.z) * C.rush.topMul + heatExtra(c)) * dmgFactor(c) * weightK(c); }
function heatTier(c) { return Math.min(Math.floor(C.rush.fullSec / C.rush.tierSec), Math.floor(c.heat / C.rush.tierSec)); }

/* ---------- 红绿灯 ---------- */
// 关卡可选（C.interOpt，见 genWorld）：单个路口自己的绿 / 黄灯秒数（it.green / it.yellow），没有就用全局 lightGreen / lightYellow
function lgG(it) { return it.green !== undefined ? it.green : C.lightGreen; }
function lgY(it) { return it.yellow !== undefined ? it.yellow : C.lightYellow; }
function lightState(it, t) {
  var ph = ((t + it.offset) % it.cycle + it.cycle) % it.cycle, g = lgG(it), y = lgY(it);
  if (ph < g) return { phase: 'g', left: g - ph };
  if (ph < g + y) return { phase: 'y', left: g + y - ph };
  return { phase: 'r', left: it.cycle - ph };
}
function empAt(W, z) {
  for (var i = 0; i < W.inters.length; i++) {
    var it = W.inters[i];
    if (z > it.z - C.closeBefore && z < it.z + C.intLen + C.closeAfter) return false;
  }
  // 关卡可选：C.noEmerg = [[起点, 终点], ...]，这些区间里没有应急车道（路边停着车）
  if (C.noEmerg) for (var j = 0; j < C.noEmerg.length; j++) if (z >= C.noEmerg[j][0] && z < C.noEmerg[j][1]) return false;
  if (C.narrow && narrowAt(z)) return false;   // L3：窄路没有应急车道
  return true;
}
// L3：关卡可选 C.narrow = [{ a, b, lo, hi }]：这一段只有 lo~hi 这几条道能走（窄路：lo 1 对向、hi 2 同向；危桥：lo = hi = 2）
function narrowAt(z) {
  if (C.narrow) for (var i = 0; i < C.narrow.length; i++) if (z >= C.narrow[i].a && z < C.narrow[i].b) return C.narrow[i];
  return null;
}
function narrowAhead(z, d) { for (var i = 0; i < C.narrow.length; i++) if (C.narrow[i].a > z && C.narrow[i].a - z < d) return true; return false; }   // L6
function laneOk(z, L) { var n = narrowAt(z); return !n || (L >= n.lo && L <= n.hi); }
function inJam(W, z) {
  for (var i = 0; i < W.jams.length; i++) if (z >= W.jams[i].a && z <= W.jams[i].b) return true;
  return false;
}
/* 路口里横向穿过的车（只由时间决定，无状态） */
var crossMemo = {};
function crossSeq(seed, it, kk, dir) {
  var key = seed + '_' + it.id + '_' + kk + '_' + dir;
  if (crossMemo[key]) return crossMemo[key];
  var redLen = it.cycle - lgG(it) - lgY(it), cross = (C.crossEnd - C.crossStart) / C.crossSpeed, out = [], t = C.crossLead + (dir > 0 ? 0 : 1.1), j = 0;
  while (t < redLen - cross - C.crossTail && j < 12) {
    out.push(t);
    t += C.crossGapMin + hash01(seed + it.id * 31, kk + 1000, j * 2 + (dir > 0 ? 0 : 1)) * (C.crossGapMax - C.crossGapMin);
    j++;
  }
  crossMemo[key] = out;
  return out;
}
function crossCars(it, t, seed) {
  if (it.noCross) return [];   // 关卡可选：这个路口没有横向车（C.interOpt[i].cross === false）
  var out = [], cyc = it.cycle, redStart = lgG(it) + lgY(it);
  var cross = (C.crossEnd - C.crossStart) / C.crossSpeed;
  var k = Math.floor((t + it.offset) / cyc), sd = seed === undefined ? lastSeed : seed;
  for (var kk = k - 1; kk <= k; kk++) {
    var base = kk * cyc - it.offset + redStart;
    for (var di = 0; di < 2; di++) {
      var dir = di ? -1 : 1, seq = crossSeq(sd, it, kk, dir);
      for (var j = 0; j < seq.length; j++) {
        var ts = base + seq[j];
        if (ts > t) break;
        if (t - ts > cross) continue;
        var d = C.crossSpeed * (t - ts);
        out.push({ x: dir > 0 ? C.crossStart + d : C.crossEnd - d, zc: it.z + (dir > 0 ? C.crossRowNear : C.crossRowFar), dir: dir, id: kk * 100 + j * 2 + di });
      }
    }
  }
  return out;
}
var lastSeed = 0;

/* ---------- 世界生成（只由种子决定） ---------- */
function nearInter(W, z, before, after) {
  for (var i = 0; i < W.inters.length; i++) {
    var it = W.inters[i];
    if (z > it.z - before && z < it.z + C.intLen + after) return true;
  }
  return false;
}
function genWorld(seed) {
  lastSeed = seed; crossMemo = {};
  var r = mulberry32(seed * 7919 + 13), i, z, k;
  var W = { seed: seed, len: C.trackLen, inters: [], cams: [], slow: [], onc: [], broken: [], cops: [], jams: [], intel: [] };
  var cycle = C.lightGreen + C.lightYellow + C.lightRed;
  C.interZ.forEach(function (z0) { W.inters.push({ id: W.inters.length, z: z0 + (r() * 2 - 1) * C.interJitter, offset: r() * cycle, cycle: cycle }); });
  // 关卡可选：C.interOpt[i]（和 interZ 一一对应，可以是 null）改单个路口：
  //   fixed: true 位置不抖动；green / yellow / red 这个路口自己的灯长；cam: false 没有摄像头；cross: false 没有横向车；
  //   hold: { z, left } 「到了才开始数」：玩家车开到 z 之前灯一直停在「红灯还剩 left 秒」，开到 z 那一刻开始倒数（step 里改 offset）。
  // 随机数照样先抽（和没有这个选项时抽的次数、顺序一样），再覆盖。
  if (C.interOpt) W.inters.forEach(function (it, n) {
    var o = C.interOpt[n]; if (!o) return;
    if (o.fixed) it.z = C.interZ[n];
    if (o.green !== undefined) it.green = o.green;
    if (o.yellow !== undefined) it.yellow = o.yellow;
    if (o.green !== undefined || o.yellow !== undefined || o.red !== undefined) it.cycle = lgG(it) + lgY(it) + (o.red !== undefined ? o.red : C.lightRed);
    if (o.cross === false) it.noCross = true;
    if (o.cam === false) it.noCam = true;
    if (o.hold) it.hold = { z: o.hold.z, left: o.hold.left, fired: null };
    if (o.hold && o.hold.mul) it.hold.mul = o.hold.mul;   // FIX8
  });
  W.inters.forEach(function (it, n) { if (!it.noCam) W.cams.push({ z: it.z + C.intLen, kind: 'int', inter: it.id, id: n }); });
  C.jamPlan.forEach(function (jp) {
    var on = r() < jp.p, m = jp.a + r() * (jp.b - jp.a), L = C.jamLen[0] + r() * (C.jamLen[1] - C.jamLen[0]);
    if (on) W.jams.push({ id: W.jams.length, a: m - C.jamHalfBack, b: m + L, meet: m, len: L, made: false });
  });
  // 同向慢车：位置是“出发点”，被追上才遇到
  var slowEnd = C.trackLen * C.slowEndMul;
  z = C.slowStart;
  while (z < slowEnd) {
    var lane = r() < 0.5 ? 2 : 3;
    var truck = hash01(seed, W.slow.length, 77) < C.truckRatio, ex = truck ? C.truckExtra : 0;
    for (k = W.slow.length - 1; k >= 0 && z - W.slow[k].z0 < C.slowPairGap + ex + (W.slow[k].truck ? C.truckExtra : 0); k--) lane = W.slow[k].lane;
    for (k = W.slow.length - 1; k >= 0; k--) {
      if (W.slow[k].lane === lane) {
        var mg = C.slowSameGap + ex + (W.slow[k].truck ? C.truckExtra : 0);
        if (z - W.slow[k].z0 < mg) z = W.slow[k].z0 + mg;
        break;
      }
    }
    var dense = C.slowDensity[segOf(z / C.patrolK)];
    W.slow.push({ lane: lane, z0: z, v: 14, kind: 'slow', color: Math.floor(r() * 5), truck: truck, jf: true });
    z += (C.slowGapMin + r() * (C.slowGapMax - C.slowGapMin)) * dense;
  }
  W.jams.forEach(function (jm) {
    for (i = 0; i < C.jamBroken; i++) {
      var zb = jm.meet + 25 + r() * (jm.len - 40);
      if (empAt(W, zb)) W.broken.push({ lane: 4, z0: zb, v: 0, kind: 'broken', color: 5 });
    }
  });
  // 警察：停在路边。市区多，高速少，山路很少；隧道里没有
  C.copPlan.forEach(function (sp, si) {
    var n = sp.n[0] + Math.floor(r() * (sp.n[1] - sp.n[0] + 1));
    for (i = 0; i < n; i++) {
      var cover = sp.covers[Math.floor(r() * sp.covers.length)], zz = sp.a + (i + 0.25 + 0.5 * r()) / n * (sp.b - sp.a), t2 = 0;
      if (cover === 'bend') { var cs = C.track.curves.filter(function (c2) { return c2[0] >= sp.a && c2[1] <= sp.b; }); if (cs.length) { var cc = cs[Math.floor(r() * cs.length)]; zz = cc[0] + 0.85 * (cc[1] - cc[0]); } else cover = 'open'; }
      else if (cover === 'hill') { var hs = C.track.hills.filter(function (h2) { return h2[0] >= sp.a && h2[1] <= sp.b; }); if (hs.length) { var hh = hs[Math.floor(r() * hs.length)]; zz = hh[0] + 0.62 * (hh[1] - hh[0]); } else cover = 'open'; }
      if (zz < C.copMinZ) zz = C.copMinZ + r() * 30;
      while ((nearInter(W, zz, 45, 20) || (zz > C.copNoZone[0] && zz < C.copNoZone[1])) && t2++ < 16) zz += 30;
      if (zz > C.trackLen - 90) zz = C.trackLen - 90;
      W.cops.push({ id: W.cops.length, ck: 'hid', z: zz, x: 5.2, cover: cover, visD: C.copVis[cover], flash: false, seg: si });
    }
  });
  // 对向车：每条道一个固定车速，向 z 减小的方向开
  for (var L2 = 0; L2 < 2; L2++) {
    z = C.onStart + r() * 60;
    while (z < C.trackLen + C.onSpeeds[L2] * (C.oncSec || 170) * 0.8) {   // 关卡可选：C.oncSec（默认 170 秒）
      W.onc.push({ lane: L2, z0: z, v: -C.onSpeeds[L2], kind: 'onc', color: Math.floor(r() * 5) });
      z += (C.onGapMin + r() * (C.onGapMax - C.onGapMin)) * C.onGapMul[segOf(z)];
    }
  }
  // 关卡可选：C.oncClear = { a, b, t }：开局后 t 秒内会开进 [a, b] 的对向车一辆都不要（生成完再筛，不改随机数）
  if (C.oncClear) {
    var oc = C.oncClear;
    W.onc = W.onc.filter(function (o) { return !(o.z0 >= oc.a && o.z0 - C.onSpeeds[o.lane] * oc.t <= oc.b); });
  }
  // 路上（堵车之外）应急车道里的故障车
  var segs = [], a0 = C.onStart, ii;
  for (ii = 0; ii <= W.inters.length; ii++) {
    var b0 = ii < W.inters.length ? W.inters[ii].z - C.closeBefore - C.brokenCloseMargin : C.trackLen - 100;
    if (b0 - a0 > 20) segs.push([a0, b0]);
    if (ii < W.inters.length) a0 = W.inters[ii].z + C.intLen + C.closeAfter + C.brokenOpenMargin;
  }
  var nb = Math.min(segs.length, C.brokenMin + Math.floor(r() * (C.brokenMax - C.brokenMin + 1)));
  for (i = segs.length - 1; i > 0; i--) { var jj = Math.floor(r() * (i + 1)), tm = segs[i]; segs[i] = segs[jj]; segs[jj] = tm; }
  segs = segs.slice(0, nb).sort(function (p, q) { return p[0] - q[0]; });
  segs.forEach(function (sg) { W.broken.push({ lane: 4, z0: sg[0] + r() * (sg[1] - sg[0]), v: 0, kind: 'broken', color: 5 }); });
  // 关卡可选：C.quietTo = 米：这之前是「安静段」——不放故障车、导航不报这之前的警察（见下面）
  if (C.quietTo) W.broken = W.broken.filter(function (o) { return o.z0 >= C.quietTo; });
  // 导航情报：大多数警察会被提前报出来（离警察 lead 米时播报），少数没被报；另有一些空报
  W.cops.forEach(function (u) {
    if (hash01(seed, u.id, 91) < C.intel.missRate) { u.missed = true; return; }
    var lead = C.intel.lead[0] + hash01(seed, u.id, 92) * (C.intel.lead[1] - C.intel.lead[0]);
    W.intel.push({ z: Math.max(10, u.z - lead), claim: u.z, real: true, cop: u.id });
    if (hash01(seed, u.id, 93) < C.intel.fakeRate / (1 - C.intel.fakeRate)) {
      var fz = 260 + hash01(seed, u.id, 94) * (C.trackLen - 420), bad = false;
      W.cops.forEach(function (o) { if (Math.abs(o.z - fz) < 140) bad = true; });
      if (!bad) W.intel.push({ z: Math.max(10, fz - lead), claim: fz, real: false, cop: -1 });
    }
  });
  W.intel.sort(function (a, b) { return a.z - b.z; });
  if (C.quietTo) {   // 安静段里不播报：空报的位置在安静段里的去掉；真警察的播报点挪到安静段的终点
    W.intel = W.intel.filter(function (iv) { return iv.real || iv.claim >= C.quietTo + 60; });
    W.intel.forEach(function (iv) { if (iv.z < C.quietTo) iv.z = C.quietTo; });
  }
  // 关卡可选：C.scriptCops = [{ z, cover, x }]：关卡指定位置的警车（不随机、导航不报），排在随机警车后面（随机警车的编号不变）
  if (C.scriptCops) C.scriptCops.forEach(function (sc) {
    var cv = sc.cover || 'open';
    W.cops.push({ id: W.cops.length, ck: 'hid', z: sc.z, x: sc.x !== undefined ? sc.x : 5.2, cover: cv, visD: C.copVis[cv], flash: false, seg: -1, missed: true, script: true });
    if (sc.recur) W.cops[W.cops.length - 1].recur = sc.recur;   // D10a 关卡可选：会反复出现的那一辆（老费，见 feiStep）
  });
  // D10a 关卡可选：C.toll 收费站：每条队开局时排着的车（用单独的随机数，上面的抽取次数、顺序不变）
  if (C.toll) {
    var T = C.toll, rt = mulberry32(seed * 977 + 41);
    W.toll = { z: T.z, lanes: {} };
    T.lanes.forEach(function (L) {
      var q = { lane: L, cars: [] }, n = T.queue.n[0] + Math.floor(rt() * (T.queue.n[1] - T.queue.n[0] + 1)), zf = T.z - T.stopGap;
      for (k = 0; k < n; k++) {
        var tk = rt() < T.queue.truck, len = tk ? C.truckLen : C.carLen;
        var svc = tk ? T.svcTruck[0] + rt() * (T.svcTruck[1] - T.svcTruck[0]) : T.svcCar[0] + rt() * (T.svcCar[1] - T.svcCar[0]);
        q.cars.push({ z0: zf - len / 2, truck: tk, svc: +svc.toFixed(2), color: Math.floor(rt() * 5) });
        zf -= len + T.queue.gap[0] + rt() * (T.queue.gap[1] - T.queue.gap[0]);
      }
      W.toll.lanes[L] = q;
    });
  }
  // L3：关卡可选 C.scriptIntel = [{ z, claim, text }]：关卡指定的导航播报（全是错的）
  if (C.scriptIntel) {
    C.scriptIntel.forEach(function (s) { W.intel.push({ z: s.z, claim: s.claim, real: false, cop: -1, text: s.text }); });
    W.intel.sort(function (a, b) { return a.z - b.z; });
  }
  // L4：带路的大车停车的地方不放故障车（不然它出不来；放完再去掉，不改随机数）
  if (C.scriptTraf) C.scriptTraf.forEach(function (s) { if (s.guide) W.broken = W.broken.filter(function (b) { return !(b.z0 > s.z0 - 15 && b.z0 < s.z0 + 45); }); });
  if (C.pinch) W.broken = W.broken.filter(function (b) { return !pinchNear(b.z0, 170) && !stationNear(b.z0, 60); });   // FIX7：窄处和加油站旁边不放故障车（放完再去掉，不改随机数）
  // L4：关卡可选 C.copVisMax：警车最远多少米才看得见（雾）。放在最后，不改随机数
  if (C.copVisMax) W.cops.forEach(function (u) { u.visD = Math.min(u.visD, C.copVisMax); });
  return W;
}

/* ---------- 建一局 ---------- */
function mkTraf(o) {
  var tk = !!o.truck;
  return { kind: o.kind, lane: o.lane, x: o.lane, z: o.z0, v: o.v, jf: !!o.jf, color: o.color, truck: tk, ext: tk ? C.truckExtra : 0, len: tk ? C.truckLen : C.carLen, wid: tk ? C.truckW : C.carW, police: false };
}
function mkCop(o) {
  var u = mkTraf({ kind: 'police', lane: 5, z0: o.z, v: 0, color: 6, truck: false });
  u.cop = true; u.ck = 'hid'; u.id = o.id; u.st = 'idle'; u.tgt = null; u.tm = 0; u.tt = 0; u.cool = 0; u.lights = false; u.cover = o.cover || null; u.visD = o.visD || 80;
  u.flash = false; u.revealed = false; u.x = o.x; u.lane = 5; u.homeZ = o.z; u.missed = !!o.missed;
  if (o.script) u.script = true;
  if (o.recur) { u.fei = true; u.tailBar = o.recur.tailBar; }   // D10a：老费（条过了他自己的 tailBar 就跟）
  return u;
}
function createGame(seed, opts) {
  opts = opts || {};
  var W = genWorld(seed);
  var G = {
    seed: seed, W: W, t: 0, tick: 0, cd: opts.noCountdown ? 0 : C.countdown,
    cars: [], traf: [], cops: [], events: [], marks: [], finishOrder: [], over: false, playerDone: false,
    input: { gas: false, brake: false, change: 0, mark: false }, flash: {},
    stat: { free: 0, ahead: 0, tail: 0, stop: 0 }, lureN: 0
  };
  ['slow', 'onc', 'broken'].forEach(function (key) { W[key].forEach(function (o) { G.traf.push(mkTraf(o)); }); });
  W.cops.forEach(function (o) { var u = mkCop(o); u.id = G.cops.length; G.cops.push(u); G.traf.push(u); });
  var r = mulberry32(seed * 31 + 7);
  var grid = [[3, C.startZ[0]], [2, C.startZ[1]], [3, C.startZ[2]], [2, C.startZ[3]]];
  for (var i = grid.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)); var tmp = grid[i]; grid[i] = grid[j]; grid[j] = tmp; }
  var keys = [null, 'steady', 'rash', 'sly'];
  for (i = 0; i < 4; i++) {
    var P = i === 0 ? null : C.ai[keys[i]];
    var c = {
      id: i, isPlayer: i === 0, name: i === 0 ? '你' : P.name, color: i === 0 ? '#4cd964' : P.color, key: keys[i],
      lane: grid[i][0], laneFrom: grid[i][0], laneT: 1, x: grid[i][0], z: grid[i][1], v: 0,
      license: C.license, unlicensed: false, unlicT: null, crashes: 0, bar: 0, heat: 0, heatMax: 0, out: null, outT: null, finished: false, finishT: null, rank: null,
      pull: 0, pullBy: null, pullShift: 0, pullGrace: 0, pullT: 0, chase: null, tailBy: null, tailLeft: 0, tailTotal: 0, copCool: 0, held: false,
      tailN: 0, tailOk: 0, tailBroke: 0, lured: 0, noticed: 0, intelIdx: 0, intelOn: null, vioT: 0,
      slide: 0, slideV: 0, invuln: 0, redRun: null,
      intIdx: 0, camIdx: 0, viol: { spd: false, sev: false, wrong: false, emerg: false, red: false }, vPts: 0, vName: '', vKey: '', vList: [],
      times: { spd: 0, sev: 0, wrong: 0, emerg: 0, red: 0 }, redCount: 0, caught: 0, camLog: [], crashLog: [],
      tk: { spd: 0, sev: 0, wrong: 0, emerg: 0, red: 0 }, crashBy: { red: 0, wrong: 0, emerg: 0, spd: 0, none: 0 }, jamT: 0, jamAlt: 0,
      comboT: 0, lawfulT: 0, cmd: { gas: false, brake: false, change: 0, cap: undefined },
      bot: null, smoke: 0
    };
    if (i === 0 && opts.playerBot) P = C.ai[opts.playerBot];
    if (P) c.bot = { P: P, rng: mulberry32(seed * 13 + i * 101), jit: 0.9, next: 0, lastCh: -999, borrowT: 0, emergT: 0, obeyN: -1, obey: false };
    if (c.bot) c.bot.jit = 0.9 + 0.2 * c.bot.rng();
    G.cars.push(c);
  }
  // 关卡可选：C.playerStart = { lane, z }：玩家（0 号车）的起点固定（起跑格照样洗牌，再覆盖玩家这一格）
  if (C.playerStart) { var p0 = G.cars[0]; p0.lane = p0.laneFrom = p0.x = C.playerStart.lane; p0.z = C.playerStart.z; }
  // 关卡可选：C.scriptTraf = [{ id, lane, z0, v, color, truck, leave }]：关卡指定的同向车，车速固定（不跟路段、不进堵车队伍）。
  // leave = { near, behind, ahead, maxZ, turns, delay, x, rate, v }：玩家跟在它后面 near 米内（没在对向车道）累计 behind 秒、
  // 或玩家超过它 ahead 米、或它开到 maxZ，它就打算离开：开到下一个 turns 里的位置（再晚 delay 秒）往右拐出路面（x 到 leave.x 就消失）
  if (C.scriptTraf) C.scriptTraf.forEach(function (s) {
    var u = mkTraf({ kind: 'slow', lane: s.lane, z0: s.z0, v: s.v, color: s.color || 0, truck: !!s.truck, jf: false });
    u.script = { id: s.id, leave: s.leave || null, waitT: 0, why: null, turnZ: null, t0: null, gone: false };
    if (s.guide) { u.script.guide = mkGuide(G, s.guide); G.hgv = true; }   // L4：带路的大车
    if (s.pace) { u.script.pace = s.pace; u.x = s.pace.x; u.lane = 6; }   // L4：一直和玩家并排的车
    if (s.spawn) { u.script.spawn = s.spawn; u.z = -1e5; }   // D10a 关卡可选：spawn = { at, ahead }：玩家开到 at 时才出现在他前面 ahead 米
    G.traf.push(u);
  });
  // D10a 关卡可选：收费站的队（排队车 kind 'slow'，带 u.toll；不跟路段车速，由 tollStep 一辆一辆放行）
  if (W.toll) {
    G.toll = { z: W.toll.z, lanes: {} };
    C.toll.lanes.forEach(function (L) {
      G.toll.lanes[L] = { lane: L, svc: null, svcLeft: 0, allow: null, upT: null, rearT: null, lag: 0, n: 0, broken: false, gate: 'down' };
      W.toll.lanes[L].cars.forEach(function (q, k) {
        var u = mkTraf({ kind: 'slow', lane: L, z0: q.z0, v: 0, color: q.color, truck: q.truck, jf: false });
        u.toll = { lane: L, svc: q.svc, paid: false, done: false, k: k };
        if (C.toll.queue.script && C.toll.queue.script[L]) {
          var qs = C.toll.queue.script[L]; u.script = { id: qs.id, leave: qs.leave, waitT: 0, why: null, turnZ: null, t0: null, gone: false };
          if (qs.svc) u.toll.svc = qs.svc;
          if (qs.len) { u.len = qs.len; u.wid = qs.wid; u.z = tollStopZ(u.len); }   // 三轮比车小
        }   // FIX8：排在杆前的就是后面那两辆慢车（会拐走）
        G.traf.push(u);
      });
    });
  }
  // D10a 关卡可选：scriptCops 里带 recur 的那辆 = 老费（整段反复出现）
  if (C.scriptCops) G.cops.forEach(function (u) {
    if (u.fei && !G.fei) G.fei = { u: u, R: W.cops[u.id].recur, n: 1, away: false, backAt: null, seen: false, tailed: false, pend: null, fin: null, done: false, log: [] };
  });
  // L7：关卡可选：C.partsDrop（见 config.js 末尾）：玩家车每撞一次掉一样；start = 开局已经掉了几样（第 8 段开局就是架子）
  if (C.partsDrop) { var pd = G.cars[0]; pd.parts = C.partsDrop.start || 0; pd.lost = {}; C.partsDrop.list.slice(0, pd.parts).forEach(function (k) { pd.lost[k] = true; }); }   // FIX7：记住掉的是哪几样
  if (C.pinch) pinchInit(G);       // FIX7：窄处
  if (C.station) stationInit(G);   // FIX7：加油站
  if (C.fuel) G.cars[0].fuel = C.fuel.start;   // FIX7：油
  if (C.rural) ruralTraf(G);      // L3：乡道车流
  if (C.guide) addGuide(G);       // L3：带路的三轮
  if (C.rivals) addRivals(G);     // L3：抢出口的车
  if (C.pickup) G.pickup = { i: 0, st: 'wait', t0: null, stop: 0 };   // FIX9：路边招手的人（见 pickupStep）
  if (C.gates) G.gates = C.gates.map(function (g, n) { return { id: n, z: g.z, len: g.len, fire: g.fire, half: g.half, all: g.all, t0: null, st: 'wait' }; });   // L3：鹅群
  if (G.gates) G.gates.forEach(function (g, n) { if (C.gates[n].herd) herdInit(g, C.gates[n].herd); });   // FIXGOOSE：有 herd 键的走「赶鹅过路」那一套
  if (C.oneWay) owInit(G);        // FIX6：两条道的单行路
  if (C.roadEnd) G.roadEnd = { t0: null, go: false };   // L3：断头路
  if (C.escort) escortInit(G);   // L5
  // MP：多人（opts.seats = 4 个座位各是 'human' 真人 / C.ai 的性格名 机器人；没有这个参数时什么都不做）
  if (opts.seats) { G.mp = true; for (i = 0; i < G.cars.length; i++) setSeat(G, i, opts.seats[i] || 'human', opts.names && opts.names[i]); }
  return G;
}
// MP：把座位 i 设成真人（按键由外面按步写进 c.inp）或机器人（性格名）。开局由 createGame 调用；中途掉线改由机器人接管时多人层调用（所有端同一步）
function setSeat(G, i, kind, name) {
  var c = G.cars[i];
  if (kind === 'human') {
    c.bot = null; c.human = true; c.isPlayer = true;
    if (!c.inp) c.inp = i === 0 ? G.input : { gas: false, brake: false, change: 0, mark: false };
    c.name = name || '玩家' + (i + 1);
    return;
  }
  var P = C.ai[kind], r = mulberry32(G.seed * 13 + i * 101);   // 和单人的机器人同一个式子（jit 一样）；不留随机数发生器（闭包存不了，规则也不再用它）
  c.bot = { P: P, rng: null, jit: 0.9 + 0.2 * r(), next: 0, lastCh: -999, borrowT: 0, emergT: 0, obeyN: -1, obey: false };
  c.cmd = { gas: false, brake: false, change: 0, cap: undefined };
  c.key = kind; c.isPlayer = !!c.human;
  if (!c.human) { c.name = name || P.name; c.color = P.color; }
}

/* ============ L3：关卡可选项（C.rural / C.guide / C.rivals / C.gates / C.roadEnd），没有这些键时都不会被调用 ============ */
// C.rural = [{ a, b, lane, dir, gap: [最小, 最大], v: [最小, 最大], veh: ['tractor', ...], wake, end }]
// dir 1 同向 / -1 对向。任何一辆赛车走到离它 wake 米内它才开动（车流不会在人到之前就走散）；自己的随机数，不碰原来的。
// 开到 end 就拐进地里（从路上消失）
function ruralTraf(G) {
  C.rural.forEach(function (s, n) {
    var r = mulberry32(G.seed * 613 + n * 59 + 5), z = s.a + r() * s.gap[0], veh, u;
    while (z < s.b) {
      veh = s.veh[Math.floor(r() * s.veh.length)];
      u = mkTraf({ kind: s.dir > 0 ? 'slow' : 'onc', lane: s.lane, z0: z, v: 0, color: Math.floor(r() * 5), truck: false, jf: false });
      u.veh = veh;
      if (veh === 'mtruck') { u.truck = true; u.ext = C.truckExtra; u.len = C.truckLen; u.wid = C.truckW; }   // L6：山路上的大车
      if (veh === 'trike') { u.len = 3.2; u.wid = 1.5; }
      u.rural = { v: s.v[0] + r() * (s.v[1] - s.v[0]), on: false, wake: s.wake || 300, dir: s.dir, end: s.end || null, merge: s.merge || null, yield: s.yield || null, untilGo: !!s.untilGo };
      G.traf.push(u);
      z += s.gap[0] + r() * (s.gap[1] - s.gap[0]);
    }
  });
}
// 每步：叫醒、跟车（不追尾同道前车）、鹅群没走完时在鹅前面停下
function ruralStep(G) {
  var i, j, o, q, R, v, d;
  for (i = 0; i < G.traf.length; i++) {
    o = G.traf[i]; R = o.rural; if (!R || R.gone || R.ow) continue;   // FIX6：单行路上迎面来的车由 owStep 管
    if (!R.on) for (j = 0; j < G.cars.length; j++) { q = G.cars[j]; if (!q.out && !q.finished && !q.wait && Math.abs(o.z - q.z) < R.wake) { R.on = true; break; } }
    if (!R.on && C.oneWay && R.dir > 0) for (j = 0; j < G.traf.length; j++) { q = G.traf[j]; d = o.z - q.z; if (q.rural && q.rural.on && !q.rural.gone && q.rural.dir > 0 && d > 0 && d < 60) { R.on = true; break; } }   // FIX6：羊前放过去的车从后面开来了，还没被玩家叫醒的也走，不然把它们堵住
    if (!R.on) continue;
    if ((R.end && (o.z - R.end) * R.dir > 0) || o.z < -400) { R.gone = true; o.z = -1e5; o.v = 0; continue; }
    v = R.v;
    if (G.gates && R.dir > 0) for (j = 0; j < G.gates.length; j++) {   // FIXGOOSE：鹅过完，排在队里的拖拉机 / 三轮也快点走（rushV，持续 rushSec 秒），不然后面一串车都被它压着起步
      q = G.gates[j]; if (q.herd && q.st === 'open' && q.herd.rushV && G.t - q.openT < q.herd.rushSec && o.z > q.z - 90 && o.z < q.z + 160) v = Math.max(v, q.herd.rushV);
    }
    if (herdAhead(G, o, R)) v = Math.max(v, G.gates[C.oneWay.gate].herd.clearV);   // FIX6：玩家快到羊群时，他前面的车加速开过去，不然玩家停在大车后面，看不到羊
    for (j = 0; j < G.traf.length; j++) {
      q = G.traf[j]; if (q === o || q.lane !== o.lane || !q.rural) continue;
      d = (q.z - o.z) * R.dir - (o.len + q.len) / 2;
      if (d > -2 && d < 14) v = Math.min(v, d < 3 ? 0 : Math.abs(q.v) + (d - 3) * 0.5);
    }
    if (G.gates) for (j = 0; j < G.gates.length; j++) {
      q = G.gates[j]; if (q.st === 'open' || (q.st === 'half' && o.lane === 1)) continue;
      if (q.herd && (q.st === 'wait' || (R.dir > 0 ? o.z + o.len / 2 > q.z : o.z - o.len / 2 < q.z + q.len))) continue;   // FIXGOOSE：赶鹅的还没拦车 / 车头已经进去了：照常走
      d = R.dir > 0 ? q.z - o.z - o.len / 2 : o.z - o.len / 2 - (q.z + q.len + (q.herd ? q.herd.farStop : 0));   // FIXGOOSE：对面的车停得离鹅远一点，给钻过去的车留出并回来的地方
      if (q.herd && q.herd.must && R.dir > 0) {   // FIX6：玩家前面的放过去；旁边、后面的停下来不超过玩家的车头
        if (herdAhead(G, o, R)) continue;
        if (o.z < G.cars[0].z + 3) d = Math.min(d, G.cars[0].z + 2 - o.z);
      }
      if (d > -3 && d < 22) v = Math.min(v, d < 2 ? 0 : (d - 2) * 0.6);
    }
    v = ruralMind(G, o, R, v);   // L3：也看赛车
    if (C.oneWay && R.dir > 0 && o.z < C.oneWay.bridge1[0] && G.cars[0].z > C.oneWay.bridge1[1]) { d = C.oneWay.bridge1[0] - 6 - o.z - o.len / 2; if (d < 40) v = Math.min(v, d < 1 ? 0 : d * 0.6); }   // FIX6：桥在玩家身后塌了，后面的车停在桥头
    if (R.untilGo && G.roadEnd && G.roadEnd.go) { R.gone = true; o.z = -1e5; o.v = 0; continue; }   // L6：只在去程出现的车，掉头时收掉
    if (R.yield && o.kind === 'onc') {   // L6：窄桥：玩家已经在桥上（或者到了桥头 before 米内），对面还没上桥的车在桥那头 gap 米外停下让
      q = G.cars[0]; d = o.z - o.len / 2 - (R.yield.b + R.yield.gap);
      if (!q.out && q.z > R.yield.a - R.yield.before && q.z < R.yield.b + 5 && d > -3 && d < 40) v = Math.min(v, d < 1 ? 0 : d * 0.7);
    }
    if (R.tail && !(C.narrow && narrowAt(o.z + 60).lo === 2)) {
      q = G.cars[0]; d = q.z - o.z - (o.len + C.carLen) / 2;
      R.waitT = q.lane === o.lane && q.v < 0.5 && d > 0 && d < 12 && G.gates[C.oneWay.gate].st === 'open' ? (R.waitT || 0) + C.dt : 0;
      if (R.waitT > 7 && d > 2.5 && (o.lane === 1 || o.lane === 2) && owBack(G, o, 3 - o.lane)) { o.lane = 3 - o.lane; R.waitT = 0; }
    }
    if (R.tail) { R.cv = v > (R.cv || 0) ? Math.min(v, (R.cv || 0) + 3 * C.dt) : v; v = R.cv; }   // FIX6：排在后面的车起步不是一下子就有速度
    o.v = R.dir * v;
    if (R.merge && o.lane !== R.merge.lane && (o.z - R.merge.z) * R.dir > 0) {   // L6：过了 merge.z 一条道一条道并进 merge.lane（窄桥前）；那条道上没空就停着等
      var tl = o.lane + (R.merge.lane > o.lane ? 1 : -1), busy = false;
      for (j = 0; j < G.traf.length; j++) { q = G.traf[j]; if (q !== o && q.lane === tl && Math.abs(q.z - o.z) < (o.len + q.len) / 2 + 3) { busy = true; break; } }
      if (C.oneWay) for (j = 0; j < G.traf.length && !busy; j++) { q = G.traf[j]; d = (q.z - o.z) * R.dir; if (q !== o && q.rural && Math.abs(ox(q) - o.x) < 0.7 && d > 0 && d < (o.len + q.len) / 2 + 12 && Math.abs(q.v) < Math.abs(o.v) - 1) busy = true; }   // FIX6：自己道上前面有停着的也先不横过去
      // L6：目标道上有赛车（含正在换过来的）离得近也不并（原来只看车流，会在几米外横切到玩家身上）
      for (j = 0; j < G.cars.length && !busy; j++) { q = G.cars[j]; d = (q.z - o.z) * R.dir; if (!q.out && !q.finished && (Math.abs(q.x - tl) < 0.95 || q.lane === tl) && d > -8 && d < 60) busy = true; }
      if (!busy) o.lane = tl;
      else if ((o.z - R.merge.z) * R.dir > 35) o.v = 0;
    }
    if (ai2() && o.kind === 'onc' && o.a2 && o.a2.hit > 0) { o.a2.hit -= C.dt; o.a2.go = 0; if (R.dir < 0 && (v = a2Recoil(G, o, o.a2)) > 0) o.v = v; else if (a2HitT(o.a2) < 1.5) o.v = 0; }
    else if (ai2() && o.a2 && o.a2.go >= 0) { o.a2.go += 4 * C.dt; if (o.v < -o.a2.go) o.v = -o.a2.go; else o.a2.go = -1; }   // AI2：停完起步慢慢加，不是一下子恢复原速
    if (ai2() && o.kind === 'onc' && o.a2 && o.a2.hit > 0 && o.v < 0) { o.v = Math.max(o.v, -4 * Math.max(0, a2HitT(o.a2) - 1.5)); o.a2.go = -o.v; }   // AI2：刚被撞过：停一下、往后倒
    if (ai2() && o.kind === 'onc' && o.a2 && o.a2.hitX > -5) a2Aside(G, o, o.a2);   // AI2：刚被撞过：往空的一侧让开，不堵在玩家面前
    else if (!R.dodge && o.x !== o.lane) o.x += clamp(o.lane - o.x, -2 * C.dt, 2 * C.dt);
  }
}
function sideFree(G, o, x) {   // L3：绕的那一侧前后有没有车
  var j, q;
  for (j = 0; j < G.traf.length; j++) { q = G.traf[j]; if (q !== o && Math.abs(ox(q) - x) < 0.8 && Math.abs(q.z - o.z) < (o.len + q.len) / 2 + 8) return false; }
  for (j = 0; j < G.cars.length; j++) { q = G.cars[j]; if (!q.out && !q.finished && Math.abs(q.x - x) < 0.8 && Math.abs(q.z - o.z) < (o.len + C.carLen) / 2 + 8) return false; }
  return true;
}
// L3：车流也要让赛车（玩家和机器人）。同向：照跟普通前车，慢的跟着、停着的停在后面。
// 迎面：只让停着的（车速 < 2），开着的照常对开（借道的赌不变）。窄路上和停着的车面对面停了 2.5 秒：从路边草地绕过去再回来；开阔路和窄桥头：从没有车的那一侧绕
function ruralMind(G, o, R, v) {
  var j, q, d, block = null;
  if (R.dodge) {   // 正在绕：身边没有赛车了就回自己的道
    for (j = 0; j < G.cars.length; j++) { q = G.cars[j]; if (!q.out && !q.finished && Math.abs(q.x - o.lane) < 0.9 && Math.abs(q.z - o.z) < (o.len + C.carLen) / 2 + 6) { block = q; break; } }
    if (!block) R.dodge = 0;
    else o.x += clamp(o.lane + R.dodge - o.x, -2 * C.dt, 2 * C.dt);
    for (j = 0; j < G.cars.length; j++) { q = G.cars[j]; d = (q.z - o.z) * R.dir - (o.len + C.carLen) / 2; if (R.dodge && !q.out && !q.finished && q !== block && Math.abs(q.x - o.lane - R.dodge) < 0.8 && d > -4 && d < 12) return 0; }   // 绕的那一侧来了赛车：停下
    return Math.min(v, Math.abs(o.x - o.lane) < 0.8 && block ? 0 : 3);
  }
  for (j = 0; j < G.cars.length; j++) {
    q = G.cars[j];
    if (q.out || q.finished || Math.abs(q.x - o.x) > 0.62) continue;
    d = (q.z - o.z) * R.dir - (o.len + C.carLen) / 2;
    var kg = C.oneWay && R.dir > 0 && q.isPlayer && G.gates && q.z < G.gates[0].z ? 9 : 3;   // FIX6：羊前排在玩家后面的车离远一点，不挡镜头
    if (d < -2 || d > 11 + kg || (o.kind === 'onc' && q.v >= 2)) continue;
    var cv = d < kg ? 0 : (o.kind === 'onc' ? 0 : q.v) + (d - kg) * 0.5;
    if (cv < v) { v = cv; if (d < kg + 1) block = q; }
  }
  R.stuck = block && o.kind === 'onc' ? (R.stuck || 0) + C.dt : 0;
  if (R.stuck > 2.5) {
    var nw = C.narrow ? narrowAt(o.z) : null;
    if (nw && nw.lo < nw.hi && nw.lo === o.lane) R.dodge = -0.95;        // 乡道：路边草地
    else if (!nw || o.z - nw.a < 14) {                                   // 开阔路 / 刚下窄桥（离桥头 14 米内）：哪边没有车就从哪边绕
      for (j = 0; j < 2 && !R.dodge; j++) { var sd = j ? 0.95 : -0.95, tx = o.lane + sd; if (tx > -0.5 && tx < 3.5 && sideFree(G, o, tx)) R.dodge = sd; }
    }
    if (R.dodge) R.stuck = 0;
  }
  return v;
}
// C.guide = { z0, x, go, v, near, far, farV, maxV, lostGap, lostSec, deadline, endZ }：带路的三轮，走路肩（x），不占车道。
// 跟丢：离他 lostGap 米以上累计 lostSec 秒，或者出发 deadline 秒后还没跟他到头
function addGuide(G) {
  var g = C.guide, u = mkTraf({ kind: 'slow', lane: 5, z0: g.z0, v: 0, color: 4, truck: false, jf: false });
  u.x = g.x; u.veh = 'guide'; u.len = 3.2; u.wid = 1.2;
  u.guide = { st: 'wait', t0: null, lostT: 0, why: null };
  G.guideCar = u; G.guide = u.guide; G.traf.push(u);
}
function guideStep(G) {
  var g = C.guide, u = G.guideCar, s = G.guide, p = G.cars[0], gap = u.z - p.z, tv, i, q;
  if (s.st === 'wait') {
    if (G.roadEnd ? G.roadEnd.go : p.z >= g.go) { s.st = 'lead'; s.t0 = G.t; note(G, p, 'guidego', ''); }
    return;
  }
  if (s.st === 'gone') return;
  if (p.finished && s.st !== 'lost') return;   // 玩家先到了：不再判跟丢
  if (s.st === 'done') {   // 在终点等你
    if (!p.finished && G.t - s.t0 > g.deadline) { s.st = 'lost'; s.why = 'time'; s.lostAt = G.t; note(G, p, 'guidelost', '', { why: 'time' }); }
    return;
  }
  if (s.st === 'lost') {   // 丢了：他自己走了
    u.v = Math.min(g.maxV, u.v + 6 * C.dt);
    if (u.z >= g.endZ) { s.st = 'gone'; u.v = 0; u.z = -1e5; }
    return;
  }
  if (gap < g.near) tv = Math.min(g.maxV, Math.max(g.v, p.v + (g.near - gap) * 0.35));   // 你跟得紧，他就快
  else tv = gap < g.far ? g.v : g.farV;                                                  // 落远了，他慢一点，但不停
  if (G.gates) for (i = 0; i < G.gates.length; i++) {   // 鹅认得他：他先过去，在鹅那一头等你
    q = G.gates[i]; if (p.z < q.z + q.len && u.z >= q.z + q.len + 25) tv = 0;
    if (q.herd && q.st === 'cross' && u.z < q.z - 6) tv = Math.min(tv, Math.sqrt(2 * 6 * Math.max(0, q.z - 9 - u.z)));   // FIXGOOSE：鹅已经上路了他才到：也得等（拦车的时候不拦他，他认识）
  }
  u.v = Math.max(0, u.v + clamp(tv - u.v, -8 * C.dt, 6 * C.dt));
  if (gap > g.lostGap) s.lostT += C.dt; else s.lostT = Math.max(0, s.lostT - 2 * C.dt);
  s.gap = gap;
  if (s.lostT >= g.lostSec || G.t - s.t0 > g.deadline) { s.st = 'lost'; s.why = s.lostT >= g.lostSec ? 'far' : 'time'; s.lostAt = G.t; note(G, p, 'guidelost', '', { why: s.why, gap: Math.round(gap) }); }
  else if (u.z >= g.endZ) { u.z = g.endZ; s.st = 'done'; u.v = 0; note(G, p, 'guidedone', ''); }
}
// C.rivals = [{ key, name, lane, z, delay, color }]：在断头路口挤着的车（机器人开），路的尽头放行后再过 delay 秒才走
function addRivals(G) {
  C.rivals.forEach(function (s) {
    var src = G.cars[1], c = {}, k, id = G.cars.length;
    for (k in src) c[k] = src[k];
    c.id = id; c.name = s.name; c.color = s.color; c.key = s.key; c.lane = c.laneFrom = c.x = s.lane; c.z = s.z; c.v = 0; c.rival = true;
    c.wait = { delay: s.delay };
    c.viol = { spd: false, sev: false, wrong: false, emerg: false, red: false }; c.times = { spd: 0, sev: 0, wrong: 0, emerg: 0, red: 0 };
    c.tk = { spd: 0, sev: 0, wrong: 0, emerg: 0, red: 0 }; c.crashBy = { red: 0, wrong: 0, emerg: 0, spd: 0, none: 0 };
    c.camLog = []; c.crashLog = []; c.vList = []; c.cmd = { gas: false, brake: false, change: 0, cap: undefined };
    c.bot = { P: C.ai[s.key], rng: mulberry32(G.seed * 13 + id * 101), jit: 0.9, next: 0, lastCh: -999, borrowT: 0, emergT: 0, obeyN: -1, obey: false };
    c.bot.jit = 0.9 + 0.2 * c.bot.rng();
    G.cars.push(c);
  });
}
// C.gates = [{ z, len, fire, half, all }]：鹅群。玩家开到 fire（或者排在鹅前面的队尾停下）开始数；half 秒前两条道都过不去，half~all 秒左边（对向）那条道能挤过去，all 秒后全开
function gatesStep(G) {
  for (var i = 0; i < G.gates.length; i++) {
    var g = G.gates[i], p = G.cars[0], t;
    if (g.herd) { herdStep(G, g, i); continue; }   // FIXGOOSE
    if (g.t0 === null) { if (p.z >= g.fire || (p.v < 1 && p.z > g.z - (C.gates[i].near || 240) /* FIX8 */)) { g.t0 = G.t; g.st = 'shut'; note(G, p, 'gateshut', '', { gate: i }); } continue; }
    t = G.t - g.t0;
    if (g.st === 'shut' && t >= g.half) { g.st = 'half'; note(G, p, 'gatehalf', '', { gate: i }); }
    if (g.st === 'half' && t >= g.all) { g.st = 'open'; note(G, p, 'gateopen', '', { gate: i }); }
    if (!g.passed && p.z > g.z + g.len) { g.passed = true; g.early = g.st !== 'open'; note(G, p, 'gatepass', '', { gate: i, early: g.early, waited: +t.toFixed(1) }); }
  }
}
/* ============ FIXGOOSE：赶鹅过路（C.gates[i].herd）。关卡没写 herd 键时下面这些函数都不会被调用 ============ */
// 用大白话：
//   路边有鹅圈，赶鹅的人拿着长竿站在路边（st = 'wait'，这时路是通的）。
//   有赛车开到 fire：他走到路中间把竿一横，拦住两头的车（'pre'）。玩家也到了（开到 fire，或者排在队尾停下）：鹅开始过路（'cross'）。
//   鹅分几拨走（groups），拨和拨之间有空当；最后一只掉队（strag）：走到路中间站住看车，掉头往回走，被竿子赶一下才跑过去。全下了路 = 'open'。
//   鹅群有自己的钟 tau：从 -pre 开始走。被喇叭惊了停 frz 秒；被车头顶着（crowd）只走一半快。
//   玩家的车没有自动刹车：鹅正在面前这条道上时，慢慢贴上去 = 被啄、过不去（鹅还走得更慢）；带着速度扎进去 = 鹅扑一车，车当场停住 burstStuck 秒，鹅乱 burstFreeze 秒。
//   面前这条道正好是空当：可以开过去（算提前过，gatepass early）。别的车（机器人、拖拉机、三轮）自己会在鹅前停住，停在离鹅 stopGap 米外；
//   性格里写了 gapTake 的机器人排在最前面时也会钻空当。玩家停稳以后不踩油门车不会自己往前溜（和红灯前一样）。
// 横向都用车道单位（和 c.x 一样）：鹅从 from 走到 to，每秒 w 个车道宽。
// herd = { from, to, w, pre, tail, groups: [{ at, dur, n }], strag: { at, stopX, wait, back, run }, side, hold, farStop, stopGap, noBorrow,
//          honkD, honkFreeze, honkMax, npcHonkAt, npcFreeze, crowdD, crowdRate, peckEvery, burstV, burstStuck, burstFreeze, botGapD, botNeed, lanes }
// 事件：gatepre（拦车）、gateshut（鹅上路）、gategap { lane, on }、gatestrag { what }、gatehonk { by, n, dull }、gatepeck、gateburst { v }、gatesneak（别的车钻过去）、gatepass { early, waited }、gateopen
function herdStrag(h, tau) {   // 掉队的那一只此刻在哪（车道单位）、在干什么；还没上路 / 已经下路 = null
  var s = h.strag, t1, t2, t3, x;
  if (!s || tau === null || tau < s.at) return null;
  t1 = s.at + (h.from - s.stopX) / h.w; t2 = t1 + s.wait; t3 = t2 + s.back;
  if (tau < t1) return { x: h.from - h.w * (tau - s.at), mode: 'walk' };
  if (tau < t2) return { x: s.stopX, mode: 'look' };
  if (tau < t3) return { x: s.stopX + h.w * 0.8 * (tau - t2), mode: 'back' };
  x = s.stopX + h.w * 0.8 * s.back - s.run * (tau - t3);
  return x < h.to ? null : { x: x, mode: 'run' };
}
function herdOcc(h, tau, x0, x1) {   // 横向 x0~x1 这一条上此刻有没有鹅
  var i, q, lo, hi, s;
  if (tau === null) return false;
  for (i = 0; i < h.groups.length; i++) {
    q = h.groups[i]; if (tau < q.at) continue;
    lo = Math.max(h.to, h.from - h.w * (tau - q.at)); hi = h.from - h.w * (tau - q.at - q.dur);
    if (hi < h.to) continue;   // 这一拨全下路了
    if (lo < x1 && Math.min(h.from, hi) > x0) return true;
  }
  s = herdStrag(h, tau);
  return !!s && s.x - 0.22 < x1 && s.x + 0.22 > x0;
}
function herdFree(h, tau, x0, x1, sec) { for (var t = 0; t <= sec; t += 0.2) if (herdOcc(h, tau + t, x0, x1)) return false; return true; }   // 从现在起 sec 秒内这一条都没有鹅
function herdInit(g, h) {
  var i, end = 0, s = h.strag, span = (h.from - h.to) / h.w;
  if (h.must) { g.herd = h = Object.assign({}, h, { groups: h.groups.slice() }); }   // FIX6：下车以后要补一拨羊，不能改到关卡表
  g.herd = h; g.tau = null; g.frz = 0; g.frzSum = 0; g.honks = 0; g.crowd = false; g.stuck = 0; g.peckT = -99; g.pecks = 0; g.bursts = 0; g.npcHonk = false; g.gap = {}; g.sm = '';
  for (i = 0; i < h.groups.length; i++) end = Math.max(end, h.groups[i].at + h.groups[i].dur + span);
  if (s) end = Math.max(end, s.at + (h.from - s.stopX) / h.w + s.wait + s.back + (s.stopX + h.w * 0.8 * s.back - h.to) / s.run);
  g.endTau = end + (h.tail || 0);
}
// FIX6 must：羊还没上路、玩家又快到了：同向、在玩家前面、还没过羊群的车
function herdAhead(G, o, R) {
  var g = C.oneWay && G.gates && G.gates[C.oneWay.gate], z = G.cars[0].z;
  return !!g && !!g.herd && !!g.herd.must && R.dir > 0 && !R.tail && (g.st === 'wait' || g.st === 'pre') && z > g.fire - g.herd.clearD && o.z > z + 3 && o.z - o.len / 2 < g.z + g.len;
}
function herdClear(G, g) {   // FIX6 must：前面的车都过去了，羊才上路（最多等 12 秒）
  if (!g.herd.must || G.t - g.preT > 12) return true;
  for (var i = 0, o; i < G.traf.length; i++) { o = G.traf[i]; if (o.rural && !o.rural.gone && herdAhead(G, o, o.rural)) return false; }
  return true;
}
function herdReach(g, c, more) { var s = g.herd.fireSec; return s === undefined ? c.z >= g.fire : g.z - c.z < Math.max(g.herd.fireMin, c.v * (s + more)); }   // FIX8：写了 fireSec 的按「再开几秒就到」放鹅（不管开得快慢都碰得上），不看 fire
function herdStep(G, g, n) {
  var h = g.herd, p = G.cars[0], i, c, d, s, L, on, real;
  if (g.st === 'wait') for (i = 0; i < G.cars.length; i++) {
    c = G.cars[i]; if (c.out || c.finished || c.wait) continue;
    if (herdReach(g, c, 1.2) && c.z < g.z) { g.st = 'pre'; g.preT = G.t; note(G, c, 'gatepre', '', { gate: n }); break; }
  }
  if (g.st === 'pre') {
    d = g.z - p.z;
    if (herdClear(G, g) && (p.out || p.finished || herdReach(g, p, 0) || (p.v < 1 && d > 0 && d < h.hold))) { /* 带路的三轮不例外：鹅上路时他还没过去，就和大家一起等 */ g.st = 'cross'; g.t0 = G.t; g.tau = -h.pre; note(G, p, 'gateshut', '', { gate: n }); }
  }
  // FIX6 must：停是强制的（冲不过去）。玩家停稳 → 路通下车（owoff），羊至少再走 must 秒：补一拨
  if (h.must && g.st === 'cross' && G.ow && G.ow.offT === null && p.v < 0.3 && p.z < g.z && g.z - p.z < h.hold) {
    G.ow.offT = G.t; g.offTau = g.tau === null ? -h.pre : g.tau;
    h.groups.push({ at: Math.max(g.offTau + 0.6, g.offTau + h.must - 3.4 - (h.from - h.to) / h.w), dur: 3, n: h.extraN || 6 });
    g.endTau = Math.max(g.endTau, g.offTau + h.must);
    note(G, p, 'owoff', '');
  }
  if (g.st === 'cross') {
    if (g.frz > 0) g.frz -= C.dt; else g.tau += C.dt * (g.crowd ? h.crowdRate : 1);
    g.crowd = false;   // herdCap 这一步里再定
    if (g.stuck > 0) g.stuck -= C.dt;
    for (i = 0; i < h.lanes.length; i++) {
      L = h.lanes[i]; on = g.tau > 0 && !herdOcc(h, g.tau, L - 0.5, L + 0.5);
      if (g.gap[L] !== undefined && on !== g.gap[L] && g.tau < g.endTau - (h.tail || 0) - 0.05) note(G, p, 'gategap', '', { gate: n, lane: L, on: on, left: on ? +herdGapLeft(h, g.tau, L).toFixed(1) : 0 });
      g.gap[L] = on;
    }
    s = herdStrag(h, g.tau); s = s ? s.mode : (h.strag && g.tau >= h.strag.at ? 'gone' : '');
    if (s !== g.sm) { g.sm = s; if (s) note(G, p, 'gatestrag', '', { gate: n, what: s }); }
    if (!g.npcHonk && h.npcHonkAt !== undefined && g.tau >= h.npcHonkAt) {   // 排队的车里有人按喇叭：鹅停下来回头叫（给玩家看按喇叭是什么下场）
      g.npcHonk = true;
      for (i = 1; i < G.cars.length; i++) { c = G.cars[i]; if (c.rival && !c.out && !c.finished && c.v < 0.5 && g.z - c.z > 0 && g.z - c.z < 40) { g.frz = Math.max(g.frz, h.npcFreeze); note(G, c, 'gatehonk', '', { gate: n, by: c.name, n: 0, dull: false }); break; } }
    }
    if (G.input.honk && g.z - p.z > -2 && g.z - p.z < h.honkD) {
      g.honks++; real = Math.min(h.honkFreeze, h.honkMax - g.frzSum) - Math.max(0, g.frz);
      if (real > 0.05) { g.frz += real; g.frzSum += real; }
      note(G, p, 'gatehonk', '', { gate: n, by: 'player', n: g.honks, dull: h.honkMax - g.frzSum < 0.05 && real <= 0.05 });
    }
    for (i = 1; i < G.cars.length; i++) { c = G.cars[i]; if (!c.gSneak && !c.out && c.z - C.carLen / 2 > g.z + g.len) { c.gSneak = true; note(G, c, 'gatesneak', '', { gate: n }); } }
    if (g.tau >= g.endTau && !(h.must && G.ow && G.ow.offT === null)) { g.st = 'open'; g.openT = G.t; note(G, p, 'gateopen', '', { gate: n }); }
  }
  G.input.honk = false;
  if (!g.passed && p.z - C.carLen / 2 > g.z + g.len) { g.passed = true; g.early = g.st !== 'open'; note(G, p, 'gatepass', '', { gate: n, early: g.early, waited: g.t0 === null ? 0 : +(G.t - g.t0).toFixed(1) }); }
}
function herdGapLeft(h, tau, L) { for (var t = 0; t < 30; t += 0.1) if (herdOcc(h, tau + t, L - 0.5, L + 0.5)) return t; return 30; }   // 这条道的空当还剩几秒
function herdBurst(G, g, c) { var h = g.herd; c.gStall = true; g.frz = Math.max(g.frz, h.burstFreeze); g.stuck = h.burstStuck; g.bursts++; note(G, c, 'gateburst', '冲进鹅群：鹅扑了一车', { gate: g.id, v: +c.v.toFixed(1) }); c.v = 0; c.gHeld = false; }
function herdPeck(G, g, c) { g.crowd = true; if (G.t - g.peckT >= g.herd.peckEvery) { g.peckT = G.t; g.pecks++; note(G, c, 'gatepeck', g.pecks === 1 ? '顶着鹅：被啄了' : '', { gate: g.id, n: g.pecks }); } }
// 鹅群前允许的最高车速。别的车：自己刹住；玩家：没有自动刹车，见上面的大白话
function herdCap(G, c, g) {
  var h = g.herd, d = g.z - c.z, e = d - C.carLen / 2 - 0.3, human = c.isPlayer && !c.bot, inp, occ;
  inp = c.inp || G.input;
  if (h.must && human && g.st === 'open' && c.gHeld && !inp.gas && d > 0) return 0;   // FIX6：羊走完了也不替玩家开走，踩油门才走
  if (g.st === 'open' || g.st === 'wait' || c.z - C.carLen / 2 > g.z + g.len) { c.gHeld = false; return 999; }
  if (!human) {
    if (e < -0.3 || d > 60) return 999;   // 车头已经进去了：开出去
    occ = g.st !== 'cross' || herdOcc(h, g.tau, c.x - h.side, c.x + h.side);
    if (!h.must && g.st === 'cross' && c.bot && c.bot.P.gapTake && !c.gGo && g.tau > 0 && g.frz <= 0 && e < h.botGapD && herdFree(h, g.tau, c.x - h.side, c.x + h.side, h.botNeed + Math.max(0, e) / 4)) c.gGo = true;
    if (c.gGo && !occ) return 999;
    c.gGo = false;
    return Math.sqrt(2 * C.brakeDecel * Math.max(0, e - h.stopGap));
  }
  inp = c.inp || G.input;
  if (c.gStall && inp.gas && g.stuck <= 0 && !c.gStallSaid) { c.gStallSaid = true; note(G, c, 'info', '车熄火了：松开油门，再踩一次'); }   // 画面上要有一句话，不然踩着油门不动看不懂
  if (inp.gas) c.gHeld = false; else { c.gStall = false; c.gStallSaid = false; if (c.v < 0.15 && !(c.slide > 0) && d > 0 && d < h.hold) c.gHeld = true; }
  if (g.stuck > 0 || c.gHeld || c.gStall) return 0;   // gStall：被啄 / 被扑以后车熄火，松开油门再踩才走（一直踩着油门顶在那儿等不到空当）
  if (e >= -0.05 && g.st !== 'cross') g.inB = false;
  // FIX6 must：放羊的拦在前面，冲不过去。不替玩家提前刹：到了抱死也刚好停得住的距离才抱死（gatelock），停在离羊 stopGap 米外
  if (h.must) {
    if (e < -0.3) return 999;
    var lock = Math.sqrt(2 * C.brakeDecel * 1.7 * Math.max(0, e - h.stopGap));
    if (c.v > lock && c.v > 6 && !g.locked) { g.locked = true; note(G, c, 'gatelock', '', { v: +c.v.toFixed(1) }); }
    return lock;
  }
  occ = g.st === 'cross' && herdOcc(h, g.tau, c.x - h.side, c.x + h.side);
  if (!occ) return 999;
  if (e < -0.05) {   // 钻到一半鹅走过来了：被堵在鹅中间，等这一拨从车两边走完才动得了；带着速度 = 再加一次扑一车
    if (c.v > h.burstV && !g.inB) { g.inB = true; herdBurst(G, g, c); return 0; }
    if (G.t - g.peckT >= h.peckEvery) { g.peckT = G.t; g.pecks++; note(G, c, 'gatepeck', '', { gate: g.id, n: g.pecks }); }
    return 0;
  }
  g.inB = false;
  if (e <= c.v * C.dt + 0.02) { if (c.v > h.burstV) { herdBurst(G, g, c); return 0; } herdPeck(G, g, c); c.gStall = true; return 0; }
  if (e < h.crowdD && c.v <= h.burstV) herdPeck(G, g, c);   // 慢慢贴上来才算顶；带着速度的下一步就是扎进去
  return Math.sqrt(4 * h.burstV * h.burstV + 5 * C.brakeDecel * e);   // 来不及了：最后几米车自己抱死，还是会带着速度扎进去
}
function herdNear(G, c) {   // 前面不远有鹅在过：机器人这时不往对向道借，已经在对向道的想办法并回来
  if (!G.gates) return false;
  for (var i = 0, g; i < G.gates.length; i++) { g = G.gates[i]; if (g.herd && (g.st === 'pre' || g.st === 'cross') && g.z - c.z > 0 && g.z - c.z < g.herd.noBorrow) return true; }
  return false;
}
// 前面过不去的地方（鹅群、路的尽头）允许的最高车速：刚好能在前面停住。路的尽头只拦玩家
function blockCap(G, c) {
  var cap = 999, i, g, d;
  if (G.gates) for (i = 0; i < G.gates.length; i++) {
    g = G.gates[i]; d = g.z - c.z;
    if (g.herd) { cap = Math.min(cap, herdCap(G, c, g)); continue; }   // FIXGOOSE
    if (d < 0 || d > 60) continue;
    if (g.st === 'open' || (g.st === 'half' && c.lane === 1 && c.laneT >= 1)) continue;
    cap = Math.min(cap, Math.sqrt(2 * C.brakeDecel * Math.max(0, d - 3)));
  }
  if (G.roadEnd && !G.roadEnd.go && c.isPlayer) { d = C.roadEnd.z - c.z; if (d < 110) cap = Math.min(cap, Math.sqrt(2 * C.brakeDecel * Math.max(0, d - 0.5))); }
  return cap;
}
// FIX9：C.pickup = { spots: [米, ...], near, v, hold, board, stand }：路边有人招手。玩家在 spots[i] 前后 near 米内（同向车道）停住
// （车速 < v）满 hold 秒，他就上车（事件 pickup board），停 board 秒后这一局到终点；开过去 = 错过（事件 pickup miss），换下一处；
// 最后一处他站在路中间：车自己在他前面 stand 米刹住，一定停得下来
function pickupStep(G) {
  var P = G.pickup, S = C.pickup, p = G.cars[0], d = S.spots[P.i] - p.z;
  if (p.out || p.finished) return;
  if (P.st === 'board') { if (G.t - P.t0 >= S.board) p.stopEnd = true; return; }
  var last = P.i === S.spots.length - 1;
  P.stop = p.v < S.v && Math.abs(d) <= Math.max(S.near, last ? S.stand + 2 : 0) && (last || p.x >= 1.5) ? P.stop + C.dt : 0;
  if (P.stop >= S.hold) { P.st = 'board'; P.t0 = G.t; note(G, p, 'pickup', '', { what: 'board', n: P.i }); }
  else if (d < -S.near && !last) { P.i++; P.stop = 0; note(G, p, 'pickup', '', { what: 'miss', n: P.i }); }
}
function pickupCap(G, c) {
  var P = G.pickup, S = C.pickup;
  if (!c.isPlayer) return 999;
  if (P.st === 'board') return 0;
  return P.i === S.spots.length - 1 ? Math.sqrt(2 * C.brakeDecel * Math.max(0, S.spots[P.i] - S.stand - c.z)) : 999;
}
// C.roadEnd = { z, hold }：路到这里没了。玩家停在这里 hold 秒（剧情层在这期间放大笑和卡片），然后带路的和抢路的一起出发
function roadEndStep(G) {
  var e = G.roadEnd, p = G.cars[0], i, c;
  if (e.t0 === null) { if (C.roadEnd.z - p.z < 1.5 && p.v < 1) { e.t0 = G.t; note(G, p, 'roadend', ''); } }
  else if (!e.go && C.roadEnd.turn && (e.turn = G.cars[0].bot || G.input.turn ? (e.turn || 0) + C.dt : Math.max(0, (e.turn || 0) - 2 * C.dt)) < C.roadEnd.turn) { /* FIX6：要玩家按住转向键 turn 秒自己掉头 */ }
  else if (!e.go && G.t - e.t0 >= C.roadEnd.hold) { e.go = true; e.goT = G.t; p.crash0 = p.crashes; note(G, p, 'roadgo', ''); }
  if (e.go) for (i = 1; i < G.cars.length; i++) { c = G.cars[i]; if (c.wait && G.t - e.goT >= c.wait.delay) c.wait = null; }
}

/* ============ FIX6：关卡可选 C.oneWay：两条道（1、2）的单行山路，没有这个键时都不会被调用 ============ */
// C.oneWay = { bays: [[a, b], ...] 港湾（3 道，只在这里有）, bridge1 / bridge2: [a, b] 去程、回程的危桥, gate: 羊群在 C.gates 的第几个,
//   tail: { n, back, gap, v } 羊群拦住玩家时从后面来的车,
//   onc: { a, b, gap, v, truck, wake, end }  掉头以后迎面来的车（两条道各一串，大车比例 truck）,
//   once: true  小车为玩家换道让路只让一次；kind: { truck: {…} }  换掉 OW_KIND 里的脾气（都可以不写）
//   walls: [{ at, z, gap, v, n }]  玩家开到 at，停在 z 的 n 辆大车（两条道错开 gap 米）开过来；它们不让 }
// 迎面车的脾气：early 早早让（小车）/ calm 看见了就让 / late 慢半拍，只刹车不躲 / truck 大车不让，到跟前才刹
var OW_KIND = { early: { see: 235, brk: 4.2, dec: 7 }, calm: { see: 190, brk: 3.6, dec: 7.5 }, late: { see: 0, brk: 3.2, dec: 8 }, truck: { see: 0, brk: 2.4, dec: 5.5 } };
function owInit(G) {
  var O = C.oneWay, n = 0;
  VNAME.wrong = '单行路逆行';   // 这一段没有双实线
  G.ow = { offT: null, tail: null, log: { into: 0, change: 0, stop: 0, must: 0, miss: 0 } };
  function add(lane, z, v, truck, kind, at) {
    var u = mkTraf({ kind: 'onc', lane: lane, z0: z, v: 0, color: Math.floor(hash01(G.seed, n, 41) * 5), truck: truck, jf: false });
    u.veh = truck ? 'mtruck' : 'mcar';
    u.rural = { ow: true, v: v, cv: v, on: false, at: at, dir: -1, mind: truck ? 'truck' : kind, home: z, flash: 0, horn: 0, stuck: 0, seen: false };
    u.z = -1e5; n++; G.traf.push(u);
  }
  O.walls.forEach(function (w) { for (var k = 0; k < w.n; k++) add(1 + k % 2, w.z + k * w.gap, w.v, true, 'truck', w.at); });
  [1, 2].forEach(function (L) {
    var r = mulberry32(G.seed * 419 + L * 71 + 9), z = O.onc.a + r() * O.onc.gap[0], tk, kd, vv;
    while (z < O.onc.b) {
      tk = r() < O.onc.truck; kd = r(); vv = O.onc.v[0] + r() * (O.onc.v[1] - O.onc.v[0]);
      if (!O.walls.some(function (w) { return z > w.z - 45 && z < w.z + w.n * w.gap + 45; })) add(L, z, tk ? O.onc.v[0] : vv, tk, kd < 0.45 ? 'early' : kd < 0.8 ? 'calm' : 'late', null);
      z += O.onc.gap[0] + r() * (O.onc.gap[1] - O.onc.gap[0]);
    }
  });
}
function owBayCap(c) {   // 港湾里：到头之前停得住
  var B = C.oneWay.bays, i;
  for (i = 0; i < B.length; i++) if (c.z >= B[i][0] - 14 && c.z <= B[i][1]) return Math.sqrt(2 * C.brakeDecel * Math.max(0, B[i][1] - 16 - c.z));
  return 999;
}
// L 道上、o 身边（前 f 米、后 k 米，按迎面车的行进方向）有没有别的车流
function owClear(G, o, L, f, k) {
  var j, q, d;
  for (j = 0; j < G.traf.length; j++) {
    q = G.traf[j]; if (q === o || !q.rural || q.rural.gone || q.z < -1000) continue;
    if (Math.abs(q.lane - L) > 0.4 && Math.abs(ox(q) - L) > 0.75) continue;
    d = o.z - q.z;   // 正 = 在 o 前面
    if (d > -(o.len + q.len) / 2 - k && d < (o.len + q.len) / 2 + f) return false;
  }
  return true;
}
function owBack(G, o, L) {   // 同向车换道：L 道上前后都空
  for (var j = 0; j < G.traf.length; j++) { var q = G.traf[j]; if (q !== o && q.z > -1000 && Math.abs(q.lane - L) < 0.5 && q.z - o.z > -30 && q.z - o.z < 14) return false; }
  return true;
}
function owBusy(G, c, L) {
  for (var j = 0; j < G.traf.length; j++) { var q = G.traf[j]; if (q.z > -1000 && Math.abs(ox(q) - L) < 0.8 && q.z - c.z > -(q.len + C.carLen) / 2 - 3 && q.z - c.z < (q.len + C.carLen) / 2 + (q.kind === 'onc' ? 30 : 1 + Math.max(0, c.v - q.v) * 0.9)) return true; }
  return false;
}
// 羊群拦住玩家：后面来几辆车，排在后面按喇叭
function owTail(G, gt) {
  var O = C.oneWay, p = G.cars[0], i, j, u, q;
  G.ow.tail = [];
  for (i = 0; i < O.tail.n; i++) {
    u = mkTraf({ kind: 'slow', lane: i === 2 ? 3 - p.lane : p.lane, z0: Math.min(p.z, gt.z - 40) - O.tail.back - i * O.tail.gap, v: 0, color: (i * 2 + 1) % 5, truck: false, jf: false });
    u.veh = 'mcar';
    u.rural = { v: O.tail.v, on: true, wake: 1e6, dir: 1, end: null, untilGo: true, haltZ: O.bridge1[0] - 6, merge: { z: O.bridge1[0] - 120, lane: 2 }, tail: true };
    for (j = 0; j < G.traf.length; j++) {   // 出现的地方有车就再往后挪
      q = G.traf[j];
      if (q.lane === u.lane && q.z > -1000 && Math.abs(q.z - u.z) < 14) { u.z = q.z - 16; j = -1; }
    }
    G.ow.tail.push(u); G.traf.push(u);
  }
}
// 玩家车头陷在前车车身里（判撞的盒子前后各收 0.3 米）：撞完还叠着的、慢速贴上没判成撞的，把玩家退到刚贴上。高速还没判撞的那几帧不管
// （ai2 的 a2Keep 只管玩家身后的车和打滑期间，这两种它走不到）
function owNose(G) {
  var p = G.cars[0], i, o, ov, hit;
  if (!ai2() || p.out || p.finished || p.slide > 0) return;
  for (i = 0; i < G.traf.length; i++) {
    o = G.traf[i];
    if (!o.rural || o.rural.gone || o.z < p.z || o.z - p.z > 14) continue;
    ov = (o.len + C.carLen) / 2 - (o.z - p.z);
    if (ov < 0.02 || ov > 1.5 || Math.abs(ox(o) - p.x) * LWm >= a2Hw(o, p)) continue;
    hit = o.kind === 'onc' && o.a2 && o.a2.hit > 0;
    if (!hit && p.v - o.v > 1.6) continue;
    if (!hit && o.kind === 'onc' && Math.abs(o.v) < 0.3) { a2St(o).hit = 1; if (o.a2.hitX <= -5) a2Dodge(p, o, o.a2); }   // 慢速贴上的也叫它倒一点、往旁边让（退到贴上以后 a2Push 碰不到，没人替它叫，会僵住）
    p.z -= Math.min(ov, hit ? 0.2 : 0.12); p.v = Math.min(p.v, Math.max(0, o.v));
  }
}
function owStep(G) {
  owNose(G);
  var gt = G.gates && G.gates[C.oneWay.gate], i, o;
  if (gt && gt.st !== 'wait' && !G.ow.tail) owTail(G, gt);
  if (!G.roadEnd || !G.roadEnd.go) return;
  for (i = 0; i < G.traf.length; i++) { o = G.traf[i]; if (o.rural && o.rural.ow && !o.rural.gone) owOnc(G, o, o.rural); }
}
// 一辆迎面来的车走一步
function owOnc(G, o, R) {
  var O = C.oneWay, p = G.cars[0], log = G.ow.log, K = (O.kind && O.kind[R.mind]) || OW_KIND[R.mind], b2 = O.bridge2, v = R.v, dec = 4, j, q, d, fv, db, ttc, t, dx, near = false;
  function lower(x, a) { if (x < v) { v = Math.max(0, x); dec = Math.max(dec, a); } }
  if (o.z < -1000) o.z = R.home;
  if (!R.on) { if (R.at !== null ? p.z >= R.at : o.z - p.z < O.onc.wake) R.on = true; else { o.v = 0; return; } }
  if (o.z < O.onc.end || o.z < p.z - 160) { R.gone = true; o.z = -1e5; o.v = 0; return; }
  R.flash = Math.max(0, R.flash - C.dt); R.horn = Math.max(0, R.horn - C.dt);
  // FIX6：全局车流（ai2）的「撞完往旁边让」在公共循环里，单行路的车不走那里，在这儿接上：让到另一条道，让出来了就算换完道
  if (ai2() && o.a2) {
    var s2 = o.a2, hd = o.z - p.z - (o.len + C.carLen) / 2, face = !p.out && !p.finished && hd > -2 && Math.abs(o.x - p.x) * LWm < a2Hw(o, p) + 0.15;
    if (s2.hit > 0) s2.hit -= C.dt;
    // 撞完还面对面：不算第二次撞（hit 留着）；停 0.35 秒以后往后倒一点（最多 10 米，后面的跟着倒），再往旁边让
    if (s2.hit > 0 && face && hd < 5) { s2.hit = Math.max(s2.hit, 1); R.faceT = (R.faceT || 0) + C.dt; } else if (!face || hd > 8) { R.faceT = 0; R.rev = 0; }
    if (s2.hit > 0 && face && R.faceT > (o.truck ? 1.5 : 0.6) && hd < 3 && (R.rev || 0) < 10) { R.rv = Math.min(o.truck ? 1 : 2, (R.rv || 0) + 2 * C.dt); R.rev = (R.rev || 0) + R.rv * C.dt; } else R.rv = 0;
    if (s2.hit > 0 && face && hd < 5 && s2.hitX <= -5 && R.faceT > 0.6) a2Dodge(p, o, s2);   // 还堵着就接着让（玩家退到贴上以后 a2Push 不会再替它叫）
    if (s2.hitX > -5) {
      s2.hitX = o.z - p.z < 20 && Math.abs(o.x - p.x) < 1 ? 3 - Math.round(clamp(p.x, 1, 2)) : o.lane;
      if (Math.abs(o.x - o.lane) > 0.05 || (R.faceT > 4 ? owClear(G, o, s2.hitX, 3, 4) : owClear(G, o, s2.hitX, 22, 34))) a2Aside(G, o, s2);   // 起步让之前先看那条道前后有没有车开过来
      if (Math.abs(o.x - p.x) > 0.9) { o.lane = Math.round(o.x); s2.hitX = -9; s2.hit = 0; R.faceT = 0; R.rv = 0; }
      if (s2.hitX > -5) { R.cv = 0; o.v = R.rv || 0; return; }
    }
    if (R.rv > 0) { R.cv = 0; o.v = R.rv; return; }
  }
  // 跟着前面的车（同一条道，或者横在两条道之间的）
  for (j = 0; j < G.traf.length; j++) {
    q = G.traf[j];
    if (q === o || !q.rural || q.rural.gone || q.z >= o.z || q.z < -1000) continue;
    if (Math.abs(ox(q) - o.x) > 0.62 && q.lane !== o.lane) continue;
    d = o.z - q.z - (o.len + q.len) / 2; if (d > 90) continue;
    fv = d < 4 ? 0 : Math.sqrt(q.v * q.v + 2 * 5 * (d - 4));
    lower(fv, d < 4 ? 14 : 9);
    if (q.rural.ow && q.v > 0.1 && d < 4) near = true;
  }
  // 窄桥：早早并到 1 道；玩家在桥上（或到了桥头）就在桥那头等
  db = o.z - o.len / 2 - b2[1];
  if (db > 0 && db < 260 && o.lane !== 1) {
    if (owClear(G, o, 1, o.z < p.z ? 4 : 8, o.z < p.z ? 4 : 8) && !((Math.abs(p.x - 1) < 1 || p.lane === 1) && o.z > p.z - (o.len + C.carLen) / 2 - 4 && o.z - p.z < 170)) { o.lane = 1; log.change++; }
    else if (db < 200) lower((db - (o.z < p.z + 25 && p.z > b2[1] + 30 ? 8 : 120)) * 0.25, 6);   // 已经在玩家身后的往前挪，别堵着
  }
  if (!p.out && p.z > b2[0] - 16 && p.z < b2[1] + 5 && db > -2 && db < 130) lower(Math.sqrt(Math.max(0, 2 * 5 * (db - 30))), db < 12 ? 12 : 7);
  // 玩家
  d = o.z - p.z - (o.len + C.carLen) / 2;
  if (!p.out && !p.finished && d > -4 && d < 240) {
    ttc = d / Math.max(0.5, p.v + R.cv); t = 3 - o.lane;
    if (!R.seen && d < 230 && d > 30) { R.seen = true; R.flash = 1.6; note(G, p, 'owflash', '', { veh: o.veh }); }   // 远远看见：闪灯
    if (R.from && Math.abs(o.x - o.lane) < 0.1) R.from = 0;
    if (R.from && Math.abs(o.x - o.lane) > 0.5 && d > 0 && db > 60 && p.lane !== R.from && p.lane === o.lane) { t = R.from; R.from = o.lane; o.lane = t; t = 3 - o.lane; log.back = (log.back || 0) + 1; }   // 玩家也往那边去了：收回来
    // 面对面停住了、横在两条道中间：身子大半在玩家道上就挪正，大半出来了就挪完，不占两条道
    R.fix = 0;
    if (R.cv < 0.3 && d > 0 && d < 8 && p.laneT >= 1 && Math.abs(o.x - o.lane) > 0.04 && Math.abs(o.x - p.x) <= 1.05) { t = Math.abs(o.x - p.x) < 0.45 ? p.lane : 3 - p.lane; if (t === 1 || t === 2) { o.lane = t; R.from = 0; R.fix = t === p.lane ? 1 : 2; } t = 3 - o.lane; }
    if (d <= 0 && Math.abs(o.x - p.x) < 0.5) lower(0, 12);   // 撞上了：停在原地，不从玩家身上开过去
    if (p.lane === o.lane || Math.abs(o.x - p.x) < 0.7) {
      if (d > 0) {
        // 面对面停住、离得太近拐不出去：往后倒一点（后面的车跟着倒）
        R.backUp = R.cv < 0.3 && d < 7.5 && p.v < 0.3 && (R.backZ || 0) < 5 && (R.stuck > 1 || R.backUp);
        if (R.flash <= 0 && ttc < 5) R.flash = 1.2;
        if (R.horn <= 0 && ttc < 4.5) { R.horn = 1.8; note(G, p, 'owhorn', '', { veh: o.veh, mind: R.mind, d: Math.round(d) }); }
        // 让：只往玩家不在、也没有要去的那条道；那条道上前后没车；窄桥附近不换
        if (p.lane === o.lane && p.laneT >= 1 && Math.abs(o.x - o.lane) < 0.1 && (o.z < b2[0] - 5 || db > 270) && ((K.see && d < K.see && ttc > 2.5 && !(O.once && R.gave)) || (R.stuck > 1.5 && d > 6.5)) && owClear(G, o, t, 14, 10)) {
          R.from = o.lane; o.lane = t; R.stuck = 0; R.gave = true; log.change++;
          note(G, p, 'owyield', '', { d: Math.round(d), mind: R.mind });
        } else if ((R.fix === 2 && Math.abs(o.x - p.x) > 0.52) || (p.lane !== o.lane && Math.abs(o.x - o.lane) < 0.5 && d > 2 && d < 14 && R.cv < 4)) lower(2.5, 6);   // 已经出来一大半了：慢慢挪完
        else if (ttc < K.brk || d < 12 + R.cv * R.cv / (2 * K.dec)) {   // 让不开：刹停
          if (!R.must) { R.must = true; log.must++; }
          lower(Math.min(d < 8 ? 0 : Math.sqrt(2 * K.dec * (d - 8)) * 0.8, ttc < K.brk ? R.cv - 1 : 99), K.dec);
          if (R.cv < 0.5 && !R.stopped) { R.stopped = true; log.stop++; }
        }
        R.stuck = (R.cv < 0.5 && d < 16) || R.backUp ? R.stuck + C.dt : 0;
      }
    } else { R.must = false; R.stuck = 0; R.backUp = false; R.backZ = 0; }
  }
  R.cv = v > R.cv ? Math.min(v, R.cv + 3 * C.dt) : Math.max(v, R.cv - dec * C.dt);
  if (R.cv < 0.05) R.cv = 0;
  d = o.lane - o.x;
  if (d) {   // 横移跟着车速走：停着不会横着平移
    if (R.cv < 2 && v > 0) R.cv = Math.max(R.cv, Math.min(v, 2));
    dx = Math.max(Math.min(1.3, 0.17 * R.cv), R.fix ? 0.25 : 0) * C.dt; o.x += clamp(d, -dx, dx);
  }
  o.v = -R.cv;
  if ((R.backUp || near) && R.cv < 0.3) { R.cv = 0; o.v = 1.4; R.backZ = (R.backZ || 0) + 1.4 * C.dt; }
}

function note(G, c, kind, text, extra) {
  var e = { t: G.t, car: c.id, name: c.name, kind: kind, text: text };
  if (extra) for (var k in extra) e[k] = extra[k];
  G.events.push(e);
}

/* ---------- 状态：没人管 / 前方有警察 / 被跟着 / 被拦下 ---------- */
function copStatus(G, c) {
  if (c.pull > 0 || c.chase) return { k: 'stop' };
  if (c.tailBy) return { k: 'tail' };
  var best = 1e9, i, u, dz;
  for (i = 0; i < G.cops.length; i++) {
    u = G.cops[i]; dz = u.z - c.z;
    if (u.st === 'idle') { if (dz > 0 && dz < u.visD && dz < best) best = dz; }
    else if (u.tgt !== c && (u.st === 'warn' || u.st === 'stop' || u.st === 'ticket') && dz > -10 && dz < 70 && Math.abs(dz) < best) best = Math.abs(dz);
  }
  return best < 1e9 ? { k: 'ahead', d: best } : { k: 'free' };
}
/* 机器人眼里最近的、看得见的停着的警车（距离，没有就是 999） */
function copAhead(G, c, seeMax) {
  var best = 999, i, u, dz;
  for (i = 0; i < G.cops.length; i++) {
    u = G.cops[i]; if (u.st !== 'idle') continue;
    dz = u.z - c.z;
    if (dz > -4 && dz < Math.min(u.visD + 10, seeMax) && dz < best) best = Math.max(dz, 0);
  }
  return best;
}
/* 到路口时，横向车流在我经过的那一小段时间里有没有空当 */
function crossClear(G, it, c, tA) {
  for (var s = -0.8; s <= 1.9; s += 0.25) {
    var cc = crossCars(it, G.t + tA + s, G.seed);
    for (var m = 0; m < cc.length; m++) if (Math.abs(cc[m].x - c.x) < 2.1) return false;
  }
  return true;
}

/* ---------- 传感：某条车道前方的情况 ---------- */
function consider(R, c, oz, ov, kind, isRacer, ext) {
  var dz = oz - c.z;
  ext = ext || 0;
  if (dz > -C.sideBack - ext && dz < C.sideFront + ext) R.side = true;
  if (dz < (isRacer ? C.carLen * 0.5 : -1)) {
    if (isRacer && dz < -1 && dz > -40 && ov > c.v + 1 && (-dz - C.carLen) / (ov - c.v) < 1.6) R.rear = true;
    return;
  }
  var gn = dz - C.carLen - ext / 2; if (gn < 0) gn = 0;
  var cl = c.v - ov;
  var ttc = cl > 0.3 ? gn / cl : 99;
  if (ttc < R.ttc) R.ttc = ttc;
  if (gn < R.gap) R.gap = gn;
  if (kind !== 'onc') {
    var cp = ov + Math.sqrt(2 * C.botFollowDecel * Math.max(gn - C.botFollowMargin, 0));
    if (cp < R.cap) R.cap = cp;
  }
}
function scan(G, c, L) {
  var R = { ttc: 99, gap: 999, cap: 99, side: false, rear: false }, i, o;
  for (i = 0; i < G.traf.length; i++) {
    o = G.traf[i];
    if (o.lane !== L) continue;
    if (o.z - c.z > 200 || o.z - c.z < -50) continue;
    consider(R, c, o.z, o.v, o.kind, false, o.ext);
  }
  for (i = 0; i < G.cars.length; i++) {
    o = G.cars[i];
    if (o === c || o.out || o.finished) continue;
    if (o.lane === L || (o.laneT < 1 && Math.round(o.laneFrom) === L)) consider(R, c, o.z, o.v, 'racer', true);
  }
  return R;
}
function fits(G, c, L) {
  var i, o, need = C.carLen + 1.2;
  for (i = 0; i < G.traf.length; i++) { o = G.traf[i]; if (o.lane === L && Math.abs(o.z - c.z) < need / 2 + o.len / 2 - 0.4 && o.kind !== 'onc') return false; if (o.lane === L && o.kind === 'onc' && Math.abs(o.z - c.z) < 14) return false; }
  for (i = 0; i < G.cars.length; i++) { o = G.cars[i]; if (o !== c && !o.out && !o.finished && Math.round(o.x) === L && Math.abs(o.z - c.z) < need) return false; }
  return true;
}

/* ---------- AI 决策（和玩家用同一套控制输入） ---------- */
function decide(G, c) {
  var P = c.bot.P, B = c.bot, cmd = c.cmd, W = G.W, cache = {}, dtB = C.botEvery * C.dt;
  function S(L) { return cache[L] || (cache[L] = scan(G, c, L)); }
  var cur = c.lane, violOK, vis = copAhead(G, c, P.copSee || 250);
  if (P.brain === 'always') violOK = true;
  else if (P.brain === 'never') violOK = false;
  else if (P.brain === 'fixed') violOK = vis >= 900;
  else {   // 会看情况：看得见警车、导航报了警察（报错了也信）就装乖，让条在经过警车前降下来
    var intelNear = c.intelOn && c.intelOn.claim - c.z < P.intelLead && c.intelOn.claim - c.z > -12;
    var dK = Math.min(vis, intelNear ? Math.max(0, c.intelOn.claim - c.z) : 999), tc = dK / Math.max(c.v, 12);
    // 提前规划：算出还能再乱来多久，才能在经过警车时让条降到 passBar 以下
    violOK = (dK >= 900 || (P.passBar - c.bar + C.barDecay * tc) / (C.barSevere + C.barDecay) - 1.5 > 0) && !c.unlicensed && c.license > P.lawfulBelow;
  }
  if (c.tailBy) {   // 被跟着：肯装乖的装乖，忍不住的继续
    if (B.obeyN !== c.tailN) { B.obeyN = c.tailN; B.obey = hash01(G.seed + c.id * 17, c.tailN, 3) < P.tailObey; }
    if (B.obey) violOK = false;
  }
  var cap = 99, lim = limitAt(c.z);
  cmd.brake = false;
  // 红绿灯
  var it = W.inters[c.intIdx];
  if (it) {
    var dist = it.z - c.z;
    if (dist < C.botIntLook) {
      var ls0 = lightState(it, G.t), tA = dist / Math.max(c.v, 4), sd = dist - C.stopMargin;
      var comfy = sd >= c.v * c.v / (2 * C.botStopDecel), canStop = dist - 1 >= c.v * c.v / (2 * C.brakeDecel * 0.85);
      var arrRed = lightState(it, G.t + tA).phase === 'r' || lightState(it, G.t + tA + 0.8).phase === 'r';
      var need = false;
      if (ls0.phase === 'r') need = true;
      else if (arrRed) need = comfy || canStop;
      else if (ls0.phase === 'y' && comfy) need = true;
      if (need) {
        var run = P.runRed > 0 && !c.tailBy && hash01(G.seed + 31 * c.id, it.id, 5) < P.runRed;
        if (!run && P.runRedClear > 0 && violOK && c.v > 8 && c.license > P.redMinLicense && hash01(G.seed + 31 * c.id, it.id, 6) < P.runRedClear && crossClear(G, it, c, tA)) run = true;
        if (!run) {
          cap = Math.min(cap, Math.sqrt(2 * C.botStopDecel * Math.max(sd, 0)));
          if (dist < C.stopMargin + 0.5) cap = 0;
        }
      }
    }
  }
  if (P.gas && !violOK) cap = Math.min(cap, lim * (1 + C.speedTolerance * 0.5));
  cmd.gas = !!(P.gas && violOK);
  cap = Math.min(cap, S(cur).cap);
  if (c.laneT < 1) cap = Math.min(cap, S(Math.round(c.laneFrom)).cap);
  cmd.cap = cap < 99 ? cap : undefined;
  if (C.pinch && pinchBot(G, c, cmd)) return;   // FIX7：窄处 / 加油站前后
  if (G.toll && tollBot(G, c, cmd)) return;   // D10a：收费站前后由 tollBot 挑队（不走下面的换道）
  // 换道
  if (c.laneT < 1 || c.slide > 0 || c.pull > 0 || G.tick - B.lastCh < C.botLaneDwell / C.dt) return;
  function safe(L) {
    if (L < 0 || L > 4) return false;
    if (L === 4 && !empAt(W, c.z + 70)) return false;
    if (C.narrow && !laneOk(c.z + 20, L)) return false;   // L3：窄路
    var s = S(L);
    return !s.side && s.ttc > P.safeTtc && !s.rear;
  }
  var want = 0, a, s2, s3, s4;
  if (C.oneWay) {   // FIX6：两条道都能走；港湾里有空就出来
    a = S(cur); s2 = cur === 1 ? 2 : 1; s3 = S(s2);
    if (cur === 3) { if (safe(2)) want = -1; }
    else if ((a.ttc < P.tChange * B.jit || (a.gap < 30 && c.v < 13)) && safe(s2) && s3.ttc > a.ttc + 0.8) want = s2 - cur;
    else if (cur === 2 && P.brain !== 'always' && laneOk(c.z, 3) && laneOk(c.z + 34, 3) && a.ttc < 4 && s3.ttc < 4.5 && !S(3).side) want = 1;   // 会看大车的：两条道都来车，钻港湾
    else if (cur !== 3 && (P.brain !== 'always' || c.z < C.oneWay.bridge2[1] + 20) && a.ttc < 2.4) {   // 莽的回程不刹车（窄桥除外）
   cmd.cap = 0; cmd.gas = false; cmd.brake = true; }
  } else if (cur <= 1) {
    B.borrowT += dtB;
    a = S(cur); s2 = S(2);
    var hn = C.gates ? herdNear(G, c) : false;   // FIXGOOSE：前面有鹅在过
    var back = !violOK || B.borrowT > P.maxBorrow || a.ttc < P.returnTtc || hn;
    var clear = !s2.side && s2.ttc > P.tChange + 1.5;
    if (cur === 0) { if (safe(1)) want = 1; }
    else if ((back || clear) && safe(2)) want = 1;
    else if (cur === 1 && (!violOK || hn)) {   // 要装乖了但另一边在排队：降到队里的速度，见缝插针并回去
      cmd.cap = Math.min(cmd.cap === undefined ? 99 : cmd.cap, 9); cmd.brake = c.v > 12;
      if (c.v <= 12.5 && fits(G, c, 2)) want = 1;
    }
    else if (cur === 1 && a.ttc < 3.4) {
      cmd.cap = Math.min(cmd.cap === undefined ? 99 : cmd.cap, 9); cmd.brake = c.v > 12;
      if (c.v <= 12.5 && fits(G, c, 2)) want = 1;
    }
  } else if (cur === 4) {
    B.emergT += dtB;
    s3 = S(3); s4 = S(4);
    var leave = !violOK || !empAt(W, c.z + 130) || s4.ttc < 3.5 || (B.emergT > 2 && s3.ttc > P.tChange + 2);
    if (leave && safe(3)) want = -1;
    else if (s4.ttc < 2.6) {
      cmd.cap = Math.min(cmd.cap === undefined ? 99 : cmd.cap, 9); cmd.brake = c.v > 12;
      if (c.v <= 12.5 && fits(G, c, 3)) want = -1;
    }
  } else {
    a = S(cur);
    if (a.ttc < P.tChange * B.jit || (a.gap < 30 && c.v < 13)) {
      var other = cur === 2 ? 3 : 2, so = S(other);
      if (safe(other) && so.ttc > a.ttc + 2.5) want = other - cur;
      else if (violOK) {
        if (cur === 2 && P.borrow && safe(1) && S(1).ttc > P.borrowTtc && !(C.gates && herdNear(G, c))) want = -1;   // FIXGOOSE
        else if (cur === 3 && P.emerg && safe(4) && S(4).ttc > 5 && empAt(W, c.z + 160)) want = 1;
      }
    }
  }
  if (want !== 0) {
    cmd.change = want; B.lastCh = G.tick;
    if (cur + want <= 1) B.borrowT = 0;
    if (cur + want === 4) B.emergT = 0;
  }
}

/* ---------- AI2：车和车之间（总开关 C.ai2，默认开；C.ai2 = false 时下面的函数都不会被调用） ---------- */
// 行为：a2Drive 跟车 / 换道，a2Onc 对向车，a2Cop* 警车；兜底：a2Revert（横移碰上就退回）、a2Separate（叠着的分开）。
// 每辆车的状态都放在 o.a2 里（只有数字，多人存档 / 还原照拷）：sig 打灯（-1 左 1 右）、brk 刹车灯、horn 按喇叭还剩几秒、hold 正被前车压着……
// 脾气：hash01 按种子和车的出发点定（a2Temper）：急的跟得近、等得短；稳的跟得远、等得久
var A2 = { brake: 8, acc: 2, s0: 2, patience: [0.8, 2.6], headway: [0.9, 1.5], sigT: 0.8, moveRate: 1 / 1.2, cool: 4, slower: 3 };
function ai2() { return C.ai2 !== false; }
function a2Abl(k) { return C.a2abl !== undefined && C.a2abl.indexOf(k) >= 0; }   // 只给检查工具用：单独关掉某一项，看数字变化是谁造成的
function a2St(o) { return o.a2 || (o.a2 = { key: Math.floor((o.z + 5000) * 8) + o.lane * 7919, hold: 0, v: 0, wait: 0, sig: 0, sigT: 0, to: -1, cool: 0, brk: 0, horn: 0, hit: 0, hitX: -9, v0: 0, stopT: 0, want: -1, rv: 0, go: -1, fol: 0, prs: 0, prsT: 0, emg: 0 }); }
function a2Temper(G, o) { return hash01(G.seed, a2St(o).key, 417); }
function a2W(o) { return o.wid !== undefined ? o.wid : C.carW; }
function a2Len(o) { return o.len !== undefined ? o.len : C.carLen; }
function a2Live(o) { return o.kind !== undefined ? o.z > -1000 : !o.out && !o.finished; }   // 路肩外（x ≥ 5）停着的警车、剧情车也算
function a2Hz(a, b) { return (a2Len(a) + a2Len(b)) / 2 - (a.kind === undefined || b.kind === undefined ? 0.1 : -0.02); }   // 按画出来的车身算（规则原来的盒子前后合计收 0.6 米，看着会贴进去）；和赛车之间留 0.1 米宽容
function a2Hw(a, b) { return (a2W(a) + a2W(b)) / 2 - (a.kind === undefined || b.kind === undefined ? 0.14 : -0.02); }
// 判撞和「分开」用的盒子：有玩家（赛车座位，剧情对手不算）的一对用规则原来收过的（前后合计 0.6、左右合计 0.2，那点宽容是手感的一部分）；车和车之间用车身
function a2Pl(o) { return o.kind === undefined && !o.rival; }
function a2Sz(a, b) { return a2Pl(a) || a2Pl(b) ? hz(a2Len(a)) + hz(a2Len(b)) : a2Hz(a, b); }
function a2Sw(a, b) { return a2Pl(a) || a2Pl(b) ? hw(a2W(a)) + hw(a2W(b)) : a2Hw(a, b); }
function a2All(G) { return G.traf.concat(G.cars).filter(a2Live).sort(function (p, q) { return p.z - q.z; }); }
var A2C = null;   // 这一步的表（每步开头重建，不存档）
function a2Begin(G) {   // 这一步开头：所有在路上的车和它的位置，按 z 从小到大
  var P = { list: a2All(G), x: [], z: [] }, i;
  for (i = 0; i < P.list.length; i++) { P.x.push(ox(P.list[i])); P.z.push(P.list[i].z); }
  return (A2C = P);
}
function a2At(z) {   // 表里第一辆 z 不小于它的
  var lo = 0, hi = A2C.z.length, m;
  while (lo < hi) { m = (lo + hi) >> 1; if (A2C.z[m] < z) lo = m + 1; else hi = m; }
  return lo;
}
// 前面那辆：同一条道（按真实横向重叠，含正在换进来的）里最近的、不是对向的车
// 事情办完了还留着的 want（请旁边让空当）一律清掉：停好 / 归位的警车、路肩外的、故障车、不再归 a2Drive 管的车（加油站、收费站、剧情车）
function a2Want(G) {
  for (var i = 0; i < G.traf.length; i++) { var o = G.traf[i]; if (o.a2 && o.a2.want >= 0 && (o.st === 'idle' || o.kind === 'broken' || ox(o) >= 4.9 || (o.kind === 'slow' && !a2Drives(o)))) o.a2.want = -1; }
}
function a2Lead(o, x, skip, reach) {
  var best = null, bd = 1e9, list = A2C.list, n = list.length, i, q, dz, w, r;   // bd、r：车尾到自己车中心（长货车的中心远、车尾近，不能按中心挑）
  for (i = a2At(o.z - 8); i < n && A2C.z[i] - o.z < Math.min(reach, bd + 12) + 8; i++) {
    q = list[i]; dz = q.z - o.z; r = dz - a2Len(q) / 2;
    if (q.sqz && o.pair) continue;   // INTEG：玩家正从两辆大车中间挤（FIX7），不算它们的前车
    if (q === o || q === skip || dz <= 0 || dz > reach || r >= bd || q.kind === 'onc') continue;
    w = a2Hw(o, q) / LWm;
    if (Math.abs(ox(q) - x) >= w) {   // 还没进来，但已经往这边换了
      if (q.kind === undefined) { if ((q.laneT >= 1 || Math.abs(q.lane - x) >= w) && !(q.a2 && q.a2.emg && Math.abs(q.a2.want - x) < w && !(o.a2 && o.a2.stopT > 8) && dz >= (a2Len(o) + a2Len(q)) / 2 + 1)) continue; }   // STOP：应急道到头等着并进来的赛车，后面的车也让一个空当
      else if (!q.a2 || ((q.a2.to < 0 || Math.abs(q.a2.to - x) >= w) && (q.a2.want < 0 || q.st === 'idle' || (o.a2 && o.a2.stopT > 8) /* 让了 8 秒它还进不来：不等了，先走 */ || Math.abs(q.a2.want - x) >= w || dz < (a2Len(o) + a2Len(q)) / 2 + 1))) continue;   // want：停住了等着并进来的，后面的车让一个空当（已经并排的不让，先走）
    }
    bd = r; best = q;
  }
  return best ? { o: best, gap: bd - a2Len(o) / 2, v: best.v } : null;
}
// STOP：玩家同道前面有比自己慢、慢到最低速以下的车，按现在的车速再不往下刹就要追上：放开最低速，一直能刹到停
function a2Stop(G, c) {
  if (!ai2() || c.kind !== undefined) return false;
  var L = a2Lead(c, c.x, null, 60), L2, r;
  if (c.laneT < 1) { L2 = a2Lead(c, c.lane, null, 60); if (L2 && (!L || L2.gap < L.gap)) L = L2; }   // 换道中：两条道都看
  if (!L || L.o.v >= C.brakeMinSpeed) return false;
  r = Math.max(0, c.v * c.v - L.o.v * L.o.v) / (2 * C.brakeDecel * brakeK(c));
  return L.gap < 5 + r * 1.3;
}
// STOP：应急车道快到头：旁边有车就按离到头的距离慢下来（可以停住），请旁边道的后车让空当，有空才并。
// 返回 0 = 不管；1 = 现在并；2 = 先不并
function a2EmEnd(G, c, grz, off) {
  if (off || !a2Pl(c) || c.lane !== 4 || c.sqz || (G.escort && G.escort.st === 'pass')) { if (c.a2 && c.a2.emg) { c.a2.emg = 0; c.a2.want = -1; delete c.a2.emT; } return 0; }
  var s = a2St(c), a = C.brakeDecel * brakeK(c) * 0.6, d = 0, near = c.v * c.v / (2 * a) + 4, i, o, dz, rel, g, list = A2C.list;
  while (d < near + 12 && empAt(G.W, c.z + C.emergMergeLead + d)) d += 1;
  if (d >= near + 12 && !s.emg) return 0;
  if (d >= 60 && s.emg && d >= near + 12) { s.emg = 0; s.want = -1; return 0; }
  s.emg = 1; s.want = 3;
  if (c.v < 0.3 && (c.bot ? c.cmd && c.cmd.gas : (c.inp || G.input).gas)) s.emT = (s.emT || 0) + C.dt; else if (s.emT < 3) delete s.emT;
  if (s.emT >= 3) { s.want = -1; return 0; }   // STUCK：踩着油门等了 3 秒还等不到：不拦了，照旧自己并 / 往前开（不管怎样玩家都能走）
  if (c.laneT >= 1 && !grz) {
    for (i = a2At(c.z - 90); i < list.length && list[i].z < c.z + 60; i++) {
      o = list[i]; if (o === c || !a2Live(o) || o.kind === 'onc') continue;
      if (Math.abs(ox(o) - 3) >= 0.95 && !(o.kind === undefined && o.lane === 3) && !(o.a2 && o.a2.to === 3)) continue;
      dz = o.z - c.z; g = Math.abs(dz) - a2Hz(o, c); rel = dz >= 0 ? c.v - o.v : o.v - c.v;
      if (g < 1.5 + Math.max(0, rel) * (dz >= 0 ? 0.5 : 0.3) + (rel > 0 ? rel * rel / (dz >= 0 ? 2 * C.brakeDecel * brakeK(c) : 12) : 0)) break;
    }
    if (i >= list.length || list[i].z >= c.z + 60) return d < near ? 1 : 0;
  }
  c.v = Math.min(c.v, Math.max(d > 0 ? Math.sqrt(2 * a * d) : 0, c.v - C.brakeDecel * brakeK(c) * 1.3 * C.dt));
  return empAt(G.W, c.z + 1) || c.v < 0.5 ? 2 : 0;   // 实在没停住、已经过了头：照旧并回；已经停住的接着等空当
}
function a2Stuck(c) { for (var i = a2At(c.z); i < A2C.list.length && A2C.z[i] < c.z + 9; i++) if (A2C.list[i].kind === 'broken') return true; return false; }
// 哪些车归 a2Drive 管：普通慢车、关卡指定车速的车、已经离开收费站的排队车
function a2Drives(o) { return o.kind === 'slow' && !o.rural && !o.guide && !o.gq /* INTEG：加油站的队归 stationStep 管 */ && !(o.toll && !o.toll.done) && !(o.script && (o.script.pace || o.script.guide || o.script.gone)); }
function a2Drive(G, o, list) {
  if (o.z < -1000) return;
  var s = a2St(o), dt = C.dt, free, L, L2, cap = 99, v, T, tp = a2Temper(G, o);
  if (o.jf) free = inJam(G.W, o.z) ? C.jamSpeed : slowAt(o.z);
  else if (o.pair || (o.script && o.script.t0 === null)) {   // INTEG：并排大车（FIX7）和关卡指定车速的车一样，记住自己的车速
    if (!s.v0) s.v0 = o.v; free = s.v0; }
  else free = o.v;
  if (s.cool > 0) s.cool -= dt;
  if (s.horn > 0) s.horn -= dt;
  s.brk = 0;
  L = a2Lead(o, o.x, null, 75);
  if (s.to >= 0) { L2 = a2Lead(o, s.to, null, 75); if (L2 && (!L || L2.gap < L.gap)) L = L2; }   // 换道中：两条道都看
  if (L) {
    T = A2.headway[0] + (A2.headway[1] - A2.headway[0]) * (1 - tp);
    cap = Math.sqrt(L.v * L.v + 2 * A2.brake * 0.8 * Math.max(0, L.gap - A2.s0));
    if (L.v < free - 0.5) cap = Math.min(cap, L.v + (L.gap - A2.s0 - T * L.v) * 0.6);   // 前车真的慢才保持时距：同速排着开的不动
    if (L.gap < 0.5) cap = Math.min(cap, L.v);
    if (L.gap < -0.1 && a2Pl(L.o)) cap = Math.min(cap, Math.max(0, L.v - 1));   // 贴进玩家车身里了：慢一点让开
    if (cap < 0) cap = 0;
  }
  if (cap < free - 0.01 || s.hold) {
    if (!s.hold) { s.hold = 1; s.v = o.v || free; }
    v = s.v + clamp(Math.min(free, cap) - s.v, -A2.brake * dt, A2.acc * dt);
    if (s.v - v > 1.5 * dt) s.brk = 1;
    if (s.v - v > 6.5 * dt && L && L.o.kind === undefined && s.horn <= 0) s.horn = 1.2;   // 被赛车别得急刹：按喇叭
    if (v >= free - 0.01 && cap >= free) { s.hold = 0; v = free; }
  } else v = free;
  s.v = v; o.v = v;
  if (v < 0.5) s.brk = 1;
  s.stopT = v < 0.3 ? s.stopT + dt : 0;
  a2Change(G, o, s, L, free, list, tp);
}
// 换道：前车比自己想开的慢、等够了耐心，旁边确实空，打灯，再看一遍，才换；只在 2、3 道（应急道里的往里并）
function a2Change(G, o, s, L, free, list, tp) {
  var dt = C.dt, cur = Math.round(o.x), to, nx;
  if (s.yw && !(G.escort && (G.escort.st === 'lead' || G.escort.st === 'pass'))) delete s.yw;
  if (s.yw) return;   // STUCK：escortYield 管着、正等并道：灯和 want 归它，这里不清
  if (s.to === 3 && o.x > 3.4 && o.v < 0.5 && !(C.pinch && (o.pin || pinchNear(o.z, 130))) /* 窄处附近归 pinchTraf 管 */ && !a2GapStuck(o, 3)) {   // STUCK：从应急道往 3 道并、停住了、没空当：退回自己道里等，不压线；灯亮着，请让
    nx = o.x + clamp(4 - o.x, 0, 1.5 * dt); s.sig = -1; s.want = 3;
    if (nx !== o.x && a2Free(G, o, nx, o.z)) o.x = nx;
    return;
  }
  if (s.to >= 0) {   // 正在换
    nx = o.x + clamp(s.to - o.x, -A2.moveRate * dt, A2.moveRate * dt);
    if (!a2Free(G, o, nx, o.z)) return;   // 中途旁边挤进来了：先停住横移，等前后错开
    o.x = nx;
    if (o.x === s.to) { s.to = -1; s.want = -1; s.sig = 0; s.cool = A2.cool; }
    return;
  }
  if (o.jf && G.escort && G.escort.st !== 'wait' && Math.abs(o.z - G.cars[0].z) > 320 && o.x > 1.5 && Math.abs(o.x - cur) > 0.01) { s.to = o.x > 3.5 ? 3 : cur; s.want = s.to; o.lane = s.to; return; }   // 让道让到一半、离开了 escortYield 管的范围：自己回到道中间，不斜停在两条道之间
  if (C.pinch && (o.pin || pinchNear(o.z, 130))) { s.want = -1; s.sig = 0; s.sigT = 0; s.wait = 0; return; }   // INTEG：窄处附近归 pinchTraf 管（它把车带进口子），不自己换道
  var stuck = s.stopT > 1 && o.jf && L && L.v < 0.5 && !(G.escort && G.escort.st !== 'wait' && Math.abs(o.z - G.cars[0].z) <= 320) /* 开道时 320 米内归 escortYield 管 */ && Math.abs(o.x - cur) <= 0.01 && cur >= 2 && cur <= 4;   // 前车停着不走：不看脾气，打灯等空当绕出去
  s.want = stuck ? (cur === 3 ? 2 : 3) : -1;
  if (stuck) {
    s.sig = s.want - cur;
    if (a2GapStuck(o, s.want)) { s.to = s.want; s.want = -1; o.lane = s.to; s.stopT = 0; }
    return;
  }
  if (!o.jf || G.hgv || (G.escort && G.escort.st !== 'wait') || (inJam(G.W, o.z) && cur !== 4) ||
    (C.narrow && (narrowAt(o.z) || narrowAhead(o.z, 60))) || (G.toll && Math.abs(o.z - C.toll.z) < 140) ||
    Math.abs(o.x - cur) > 0.01 || cur < 2 || cur > 4 ||
    !L || L.v > free - A2.slower || L.gap > 30) { s.sig = 0; s.sigT = 0; s.wait = 0; return; }
  if (s.cool > 0) return;
  to = cur === 3 ? 2 : 3;
  s.wait += dt;
  if (s.wait < A2.patience[0] + (A2.patience[1] - A2.patience[0]) * (1 - tp)) return;
  if (!a2GapOk(o, to, list, L)) { s.sig = 0; s.sigT = 0; return; }
  s.sig = to - cur; s.sigT += dt;
  if (s.sigT < A2.sigT) return;
  s.to = to; s.sigT = 0; s.wait = 0; o.lane = to;
}
// 目标道前后都有空：前面不比现在这条道更堵，后面来车（含玩家）追不上来
function a2GapOk(o, x, list, L) {
  for (var i = a2At(o.z - 125); i < list.length && A2C.z[i] < o.z + 125; i++) {
    var q = list[i], dz = q.z - o.z, g = Math.abs(dz) - (a2Len(o) + a2Len(q)) / 2;
    if (q === o || q.kind === 'onc' || Math.abs(dz) > 120) continue;
    if (Math.abs(ox(q) - x) >= 0.75 && !(q.kind === undefined && q.lane === x) && !(q.a2 && q.a2.to === x)) continue;
    if (g < 5) return false;
    if (dz > 0) { if (g < 14 || (g < 45 && q.v < L.v + 2)) return false; }
    else if (g < 6 + Math.max(0, q.v - o.v) * 2.2) return false;
  }
  return true;
}
function a2GapStuck(o, x) {   // 停住了要绕：前后各留 1 米、后面来车刹得住就行
  for (var i = a2At(o.z - 60); i < A2C.list.length && A2C.z[i] < o.z + 20; i++) {
    var q = A2C.list[i], dz = q.z - o.z, g = Math.abs(dz) - (a2Len(o) + a2Len(q)) / 2;
    if (q === o || q.kind === 'onc' || (Math.abs(ox(q) - x) >= 0.75 && !(q.kind === undefined && q.lane === x) && !(q.a2 && q.a2.to === x))) continue;
    if (g < (Math.abs(q.v) < 0.5 ? 0.3 : 1) || (dz < 0 && q.v >= 0.5 && g < 2 + q.v * q.v / 12)) return false;
  }
  return true;
}
function a2Free(G, o, x, z) {   // o 挪到 (x, z) 会不会碰到别的车（已经贴着、只是离得更远的不算）
  var n = A2C.list.length, i, q, dx, d0;
  for (i = a2At(z - 16); i < n && A2C.z[i] < z + 16; i++) {
    q = A2C.list[i];
    if (q === o || !a2Live(q) || Math.abs(q.z - z) >= a2Hz(o, q) + (Math.abs(o.v) < 0.5 ? 0 : 0.4)) continue;
    dx = Math.abs(ox(q) - x) * LWm; d0 = Math.abs(ox(q) - ox(o)) * LWm;
    if (dx < a2Hw(o, q) && (dx < d0 || Math.abs(q.z - z) < Math.abs(q.z - o.z))) return false;
  }
  return true;
}
// 对向车：前面的对向车慢就跟着；停着的 / 打滑的赛车、警车挡在前面：刹住；撞过的停一下，往空的一侧让开
function a2Onc(G, o, list) {
  var s = a2St(o), dt = C.dt, i, q, d, cap = 99, v = -o.v, nx;
  if (!s.v0) s.v0 = o.v;
  if (s.horn > 0) s.horn -= dt;
  if (s.hit > 0) { s.hit -= dt; cap = 0; }
  if (o.v0 === undefined) {   // 正在躲大车的（L4）车速由 hgvTraffic 管
    for (i = a2At(o.z - 60); i < list.length && A2C.z[i] < o.z + 16; i++) {
      q = list[i]; if (q === o) continue;
      d = o.z - q.z - (a2Len(o) + a2Len(q)) / 2;
      if (d < -3 || d > 45 || Math.abs(ox(q) - o.x) * LWm >= (a2W(o) + a2W(q)) / 2 - 0.1) continue;
      if (q.kind === 'onc') cap = Math.min(cap, Math.sqrt(q.v * q.v + 2 * 6 * Math.max(0, d - A2.s0)));
      else if (q.kind !== undefined || q.v < 2 || q.slide > 0) cap = Math.min(cap, Math.sqrt(2 * 6 * Math.max(0, d - A2.s0)));
    }
    if (cap < v) { v = Math.max(cap, v - 10 * dt); s.brk = 1; }
    else if (v < -s.v0) { v = Math.min(-s.v0, v + 3 * dt, cap); s.brk = 0; }
    else s.brk = 0;
    o.v = v > 0 ? -v : 0;
    if (s.hit > 0 && (nx = a2Recoil(G, o, s)) > 0) o.v = nx;
  } else if (s.hit > 0) o.v = a2Recoil(G, o, s);   // 正在躲大车的（L4）撞了也停、倒
  if (s.hitX > -5) {   // 撞完让开：往 hitX 挪，那辆过去了再回
    a2Aside(G, o, s);
  } else if (o.v0 === undefined && o.x !== o.lane && !a2Near(G, o)) {
    nx = o.x + clamp(o.lane - o.x, -dt, dt);
    if (a2Free(G, o, nx, o.z)) o.x = nx;
  }
}
// 撞完的对向车：先停 0.35 秒，再一边往后倒一边往空的一侧让（不是停在原地横着平移）；身后有车就不倒
function a2HitT(s) { return s.hit > 0 ? C.slideTimeHead + C.invulnExtra - s.hit : 9; }
function a2OneLane(o) { if (!C.narrow) return false; var n = narrowAt(o.z - o.len / 2 - 1) || narrowAt(o.z + o.len / 2 + 1); return !!n && n.lo === n.hi; }
function a2Recoil(G, o, s) {
  var t = a2HitT(s), i, q, d, near = false, one = a2OneLane(o);
  if (t < 0.35 || t > 8) return (s.rv = 0);
  for (i = 0; i < G.cars.length; i++) {
    q = G.cars[i]; d = o.z - q.z - (a2Len(o) + a2Len(q)) / 2;
    if (a2Live(q) && d > -2 && d < 4 && Math.abs(q.x - o.x) * LWm < (a2W(o) + a2W(q)) / 2 + 0.1) near = true;
  }
  if (s.fol) { s.fol = 0; near = true; }
  if (o.truck) {
    for (i = 0; i < G.cars.length; i++) {
      q = G.cars[i]; d = o.z - q.z - (a2Len(o) + a2Len(q)) / 2;
      if (a2Pl(q) && a2Live(q) && d > -2 && d < 0.4 && (q.bot ? q.cmd && q.cmd.gas : (q.inp || G.input).gas) && Math.abs(q.x - o.x) * LWm < a2Hw(o, q)) { s.prs = 1; break; }
    }
    if (s.prs > 0 && s.prsT < 5) {
      s.prs -= C.dt; s.prsT += C.dt; s.hit = Math.max(s.hit, 1.2); s.horn = s.prsT % 2.5 < 0.6 ? 0.6 : 0; s.sig = s.prsT % 0.8 < 0.4 ? -1 : 1;
      return (s.rv = 0);
    }
    if (s.prs > 0) { s.prs -= C.dt; s.horn = 0; s.sig = 0; }   // 顶了 5 秒还不放：倒着让，不然单车道桥上永远僵住
    else if (s.prsT > 0) { s.prsT = 0; s.sig = 0; s.horn = 0; }
  }
  for (i = a2At(o.z); i < A2C.list.length && A2C.z[i] < o.z + 16; i++) {
    q = A2C.list[i]; d = q.z - o.z - (a2Len(o) + a2Len(q)) / 2;
    if (q !== o && d > -2 && d < 3 && Math.abs(ox(q) - o.x) * LWm < (a2W(o) + a2W(q)) / 2) {
      if (!one || q.kind !== 'onc') return (s.rv = 0);
      a2St(q).hit = Math.max(q.a2.hit, C.slideTimeHead + C.invulnExtra - 0.4); q.a2.fol = 1;   // 桥上：后面的也往后倒
      if (!(q.a2.rv > 0)) return (s.rv = 0);
    }
  }
  if (one && near) s.hit = Math.max(s.hit, 1);   // 还没出桥、还顶着：接着倒
  s.rv = clamp(s.rv + (near ? (o.truck ? 1.5 : 5) : -5) * C.dt, 0, o.truck ? 1.2 : 3);   // 大车倒得慢
  return s.rv;
}
function a2Aside(G, o, s) {
  if (a2HitT(s) < 0.35 || a2OneLane(o)) return;   // 单车道的桥上不横让
  var nx = o.x + clamp(s.hitX - o.x, -1.1 * C.dt, 1.1 * C.dt);
  if (nx !== o.x && a2Free(G, o, nx, o.z)) o.x = nx;
  if (!a2Near(G, o)) s.hitX = -9;
}
function a2Near(G, o) {
  for (var i = 0; i < G.cars.length; i++) { var q = G.cars[i]; if (a2Live(q) && o.z - q.z > -8 && o.z - q.z < 12 && Math.abs(q.x - o.lane) < 0.9) return true; }
  return false;
}
// 被撞的那辆的反应：按喇叭；对向车停一下、往空的一侧让
// 只是贴着（相对车速 < 1.5）或者刚撞过、还没让开的那辆：不再算一次，由 a2Separate 挡住
function a2Soft(a, o) { return Math.abs(a.v - o.v) < 1.5 || (o.kind === 'onc' && o.a2 && (o.a2.hit > 0 || o.a2.hitX > -5) && o.v > -1.5); }
function a2Knock(a, o) {
  var s = a2St(o);
  s.horn = 1.2;
  if (o.kind !== 'onc') return;
  o.v = 0;   // 撞上的一下就停住
  s.hit = C.slideTimeHead + C.invulnExtra;
  a2Dodge(a, o, s);
}
function a2Dodge(a, o, s) {
  var sd = a.x > o.x + 0.05 ? -0.95 : 0.95, top = o.lane >= 2 || C.allWrong ? 3.95 : 1;   // 让开的一侧不能让进同向车道（整段逆行的路除外）
  if (o.lane + sd < -0.96 || o.lane + sd > top) sd = -sd;
  s.hitX = o.lane + sd;
}
/* 警车 */
function a2CopLane(G, u, c) {   // 想走哪条道：默认目标车那条；被别的车挡住就绕
  var L = a2Lead(u, u.x, c, 45), Lc, i, k, opts = [2, 3, 1, 4];
  if (!L || L.o.z > c.z) L = null;
  Lc = Math.abs(u.x - c.x) > 0.5 ? a2Lead(u, c.x, c, 45) : L;
  if (!Lc || Lc.o.z > c.z) return c.x;
  for (i = 0; i < 4; i++) {
    k = opts[i];
    if (Math.abs(k - u.x) > 1.4 || Math.abs(k - u.x) < 0.5) continue;
    if ((k === 4 && !empAt(G.W, u.z)) || (C.narrow && !laneOk(u.z, k))) continue;
    if (a2CopGap(G, u, k, 16)) return k;
  }
  return L ? c.x : Math.round(u.x);   // 目标那条道堵着、自己这条道没堵：留在这条道
}
function a2CopGap(G, u, k, ahead) {   // k 道：身前 ahead 米空、身后的来车追不上
  for (var i = 0; i < G.traf.length; i++) {
    var q = G.traf[i], dz = q.z - u.z;
    if (q === u || !a2Live(q) || Math.abs(ox(q) - k) >= 0.7) continue;
    if (q.kind === 'onc') { if (dz > -8 && dz < 90) return false; continue; }
    if (dz > -(a2Len(u) + a2Len(q)) / 2 - 1.5 && dz < ahead + a2Len(q) / 2) return false;
    if (dz < 0 && q.v > u.v + 1 && -dz < (q.v - u.v) * 1.5 + 4) return false;
  }
  return true;
}
function a2CopSide(G, u, c, m) {
  if (a2St(u).want >= 0) u.a2.want = -1;
  if (u.x < 1.6 && c.x > 1.6) u.a2.want = 2;   // AI2：停在逆行道里、要回来：请 2 道的后车让一个空当（不然迎面的车一直等着）
  var t = a2CopLane(G, u, c), nx = u.x + clamp(t - u.x, -m, m), i, q, d;
  if (t < 1.6 && u.x > 1.5) for (i = 0; i < G.traf.length; i++) { q = G.traf[i]; d = q.z - u.z; if (q.kind === 'onc' && Math.abs(ox(q) - t) < 0.7 && d > -8 && d < 45) return; }   // 迎面有车：先不跟进对向车道
  if (nx !== u.x && a2Free(G, u, nx, u.z)) u.x = nx;
}
function a2CopCap(G, u, c) {   // 前面（不是目标）的车：跟着，刹车最多按 20 算；目标也不贴到车身里
  var L = a2Lead(u, u.x, c, 80), cap = 999, i, q, d;
  if (L && (!c || L.o.z < c.z + 2)) cap = Math.sqrt(L.v * L.v + 2 * 20 * Math.max(0, L.gap - 1.5)) - (L.gap < 1 ? 1 : 0);
  for (i = 0; i < G.traf.length; i++) {   // 迎面的
    q = G.traf[i]; if (q.kind !== 'onc' || Math.abs(ox(q) - u.x) * LWm >= (a2W(u) + a2W(q)) / 2 - 0.1) continue;
    d = q.z - u.z - (a2Len(u) + a2Len(q)) / 2;
    if (d > -2 && d < 60) cap = Math.min(cap, Math.sqrt(2 * 12 * Math.max(0, d * 0.5 - 1)));
  }
  return Math.max(0, cap);
}
// STUCK：离开的警车夹在别的车旁边 / 后面停住了（互相等）：3 秒以后先往左错开、往前走；左边或前面没空就往后倒一点，换个地方再靠边
function a2CopFree(G, u, dt) {
  var s = a2St(u), i, q, side = 0, nx, L;
  if (s.lvM === undefined) {
    if (s.lvZ !== undefined && Math.abs(u.z - s.lvZ) > 0.5) { delete s.lvT; delete s.lvZ; }
    if (u.x > 5) { delete s.lvT; delete s.lvZ; return false; }
    if (s.lvZ === undefined) { if (u.v > 0.5 && u.v < 7.5) return false; s.lvZ = u.z; s.lvT = 0; }
    s.lvT += dt;
    if (s.lvT < 3) return false;
    for (i = a2At(u.z - 8); i < A2C.list.length && A2C.z[i] < u.z + 8; i++) { q = A2C.list[i]; if (q !== u && q.kind !== 'onc' && ox(q) > u.x + 0.1 && Math.abs(q.z - u.z) < a2Hz(u, q) + 1 && (ox(q) - u.x) * LWm < a2Hw(u, q) + 0.6) side = 1; }
    nx = Math.max(2, Math.ceil(u.x) - 1);
    s.lvM = side && a2Free(G, u, u.x - 0.1, u.z) && u.x > nx + 0.05 && !((L = a2Lead(u, nx, null, 12)) && L.gap < 1) ? 1 : 2;
    if (u.x < 1.9) for (i = a2At(u.z); i < A2C.list.length && A2C.z[i] < u.z + 8; i++) { q = A2C.list[i]; if (q.kind === 'onc' && q.v > -1 && Math.abs(q.x - u.x) * LWm < a2Hw(u, q)) s.lvM = 3; }
    s.lvX = nx; s.lvZ = u.z; s.lvT = 0;
  }
  s.lvT += dt; s.want = -1;
  if (s.lvM === 1) {
    nx = u.x + clamp(s.lvX - u.x, -2 * dt, 2 * dt);
    if (a2Free(G, u, nx, u.z)) u.x = nx;
    L = a2Lead(u, u.x, null, 40);
    u.v += clamp(Math.min(8, L ? Math.sqrt(2 * 8 * Math.max(0, L.gap - 1)) : 8) - u.v, -12 * dt, 6 * dt); if (u.v < 0) u.v = 0;
    u.z += u.v * dt;
  } else if (s.lvM === 3) {   // 迎面停着的车顶着：请它往后倒（和撞后倒车同一条路），这边照常走
    u.x += clamp(2 - u.x, -dt, dt) * (a2Free(G, u, u.x + clamp(2 - u.x, -dt, dt), u.z) ? 1 : 0);
    for (i = a2At(u.z); i < A2C.list.length && A2C.z[i] < u.z + 12; i++) { q = A2C.list[i]; if (q.kind === 'onc' && Math.abs(q.x - u.x) * LWm < a2Hw(u, q)) { a2St(q).hit = Math.max(q.a2.hit, 0.8); q.a2.fol = 1; } }
    u.v += clamp(a2CopCap(G, u, null) - u.v, -12 * dt, 6 * dt); if (u.v < 0) u.v = 0; u.v = Math.min(u.v, 8); u.z += u.v * dt;
  } else if (a2Room(u, 1)) { u.v = 0; u.z -= 1.5 * dt; if (u.x > 3.8 && a2Shoulder(G, u, 4) && a2Free(G, u, u.x + 0.1, u.z)) s.lvT = 99; }
  else s.lvT = 99;
  if (s.lvT > (s.lvM === 2 ? 10 : 4) || Math.abs(u.z - s.lvZ) > 14) { delete s.lvM; delete s.lvT; delete s.lvZ; delete s.lvX; }
  return true;
}
function a2FreeTight(u, x) {   // STUCK：和 a2Free 一样，不留 0.4 米余量（后面紧跟着一辆同速的车时，余量会让它永远并不过去）
  for (var i = a2At(u.z - 16), q; i < A2C.list.length && A2C.z[i] < u.z + 16; i++) { q = A2C.list[i]; if (q !== u && a2Live(q) && Math.abs(q.z - u.z) < a2Hz(u, q) && Math.abs(ox(q) - x) * LWm < a2Hw(u, q) && Math.abs(ox(q) - x) < Math.abs(ox(q) - u.x)) return false; }
  return true;
}
function a2CopLeave(G, u, dt) {   // 往路肩靠：旁边有车就先顺着车流慢慢走，等空了再靠
  var nx = u.x + clamp(5.2 - u.x, -2 * dt, 2 * dt), tv, w = 0, so = a2Shoulder(G, u, 4);
  if (nx > 4.1 && !so && u.x < 4.2) nx = u.x;   // 要靠的地方停着车：先往前开过去
  if (a2Free(G, u, nx, u.z) || (u.busy > 20 && u.x < 2 && a2FreeTight(u, nx))) u.x = nx; else if (u.x < 3.6) { a2St(u).want = Math.floor(u.x + 1.01); w = 1; }
  if (!w && u.a2) u.a2.want = -1;   // AI2：挡在里面的道上出不来：请旁边道的后车让一个空当
  if (a2CopFree(G, u, dt)) return;   // STUCK
  tv = Math.min(u.x < 4.3 ? 8 : 0, a2CopCap(G, u, null));
  if ((nx = a2Lead(u, u.x, null, 40))) tv = Math.min(tv, Math.sqrt(nx.v * nx.v + 2 * 8 * Math.max(0, nx.gap - 1)));
  u.v += clamp(tv - u.v, -12 * dt, 6 * dt); if (u.v < 0 || (nx && nx.gap < 0.4)) u.v = 0;
  u.z += u.v * dt;
}
function a2Place(G, u) {   // 放到玩家后面：往后找第一个没有车的地方
  for (var k = 0; k < 60 && !a2Spot(G, u); k++) u.z -= 4;
}
function a2Shoulder(G, o, ahead) {   // 路边（x 4.3 以外）从 o 到前面 ahead 米有没有车
  for (var i = 0; i < G.traf.length; i++) { var q = G.traf[i]; if (q !== o && q.z > -1000 && ox(q) > 4.3 && ox(q) < 5.8 && q.z - o.z > -(a2Len(o) + a2Len(q)) / 2 - 3 && q.z - o.z < ahead + (a2Len(o) + a2Len(q)) / 2) return false; }
  return true;
}
function a2RoadSide(G, u, z) {   // 路边 z 处前后 16 米没有车，身后 70 米也没有正要拐到路边的剧情车
  for (var i = 0; i < G.traf.length; i++) { var q = G.traf[i], d = q.z - z; if (q !== u && q.z > -1000 && ((ox(q) > 4.3 && Math.abs(d) < 16) || (q.script && q.script.why && d > -70 && d < 16))) return false; }
  return true;
}
function a2Spot(G, u) {   // AI2：这块地空不空（a2Free 比的是「挪之前」，已经放上去再问永远算空）：留 1 米，再加两车速度差走 1 秒的距离
  var list = a2All(G), i, q, dz, v;
  for (i = 0; i < list.length; i++) {
    q = list[i]; dz = q.z - u.z;
    if (q === u || Math.abs(ox(q) - u.x) * LWm >= a2Hw(u, q) + 0.1) continue;
    v = dz > 0 ? u.v - q.v : q.v - u.v;
    if (Math.abs(dz) < a2Hz(u, q) + 1 + Math.max(0, v)) return false;
  }
  return true;
}
/* 兜底一：车流和警车这一步的横移碰到了别的车，退回去（不算撞） */
function a2Revert(P) {
  for (var i = 0; i < P.list.length; i++) {
    var o = P.list[i];
    if (o.kind === undefined || ox(o) === P.x[i] || !a2Live(o)) continue;
    for (var j = a2At(o.z - 16); j < P.list.length && P.z[j] < o.z + 16; j++) {
      var q = P.list[j];
      if (q === o || !a2Live(q) || (q.sqz && o.pair) /* INTEG */ || Math.abs(q.z - o.z) >= a2Hz(o, q) || Math.abs(ox(q) - o.x) * LWm >= a2Hw(o, q)) continue;
      if (Math.abs(ox(q) - P.x[i]) * LWm >= a2Hw(o, q) - 0.001) { o.x = P.x[i]; break; }
    }
  }
}
/* 兜底二：登记完撞车以后，还叠着的分开 */
function a2Separate(G, P) {
  var pass, i, j, a, b, ov, any, list = a2All(G);
  for (pass = 0; pass < 12; pass++) {
    any = false;
    if (pass) list.sort(function (p, q) { return p.z - q.z; });
    for (i = list.length - 1; i >= 0; i--) {   // 从前往后：后面的让开
      b = list[i];
      for (j = i - 1; j >= 0 && b.z - list[j].z < 12; j--) {
        a = list[j];
        ov = a2Sz(a, b) - (b.z - a.z);
        if (ov <= 0 || Math.abs(ox(a) - ox(b)) * LWm >= a2Sw(a, b)) continue;
        if (ox(a) >= 4.9 && ox(b) >= 4.9) continue;   // 路肩外：那一段自己管的队 / 停着的警车，不在这里推
        if ((a.sqz && b.pair) || (b.sqz && a.pair)) continue;   // INTEG：从两辆大车中间挤（FIX7）本来就贴着，不分开
        any = true;
        if (!a2Bounce(G, P, a, b)) a2Push(a, b, ov + 0.02, pass, P);
      }
    }
    if (!any) break;
  }
}
// 换道蹭到的：换道那辆赛车弹回原来的位置（车流和警车已经在 a2Revert 里退过）
function a2Room(q, m) { for (var i = a2At(q.z - 14); i < A2C.list.length && A2C.z[i] < q.z; i++) { var o = A2C.list[i]; if (o !== q && a2Live(o) && Math.abs(ox(o) - ox(q)) * LWm < a2Hw(o, q) && q.z - o.z - a2Hz(o, q) < m) return false; } return true; }
function a2Keep(G, P) {
  for (var k = 0; k < G.cars.length; k++) {
    var c = G.cars[k], i, q, ov, n;
    if (c.out || c.finished || !a2Pl(c)) continue;
    n = 0;
    for (i = 0; i < P.list.length && !n; i++) { q = P.list[i]; if (q !== c && q.z > -1000 && !(c.sqz && q.pair) /* INTEG：挤大车（FIX7）本来就贴着，不算挨上 */ && Math.abs(q.z - c.z) < a2Hz(q, c) && Math.abs(ox(q) - c.x) * LWm < a2Hw(q, c)) n = 1; }
    if (n && !c.touching && !(c.slide > 0) && !(c.invuln > 0)) c.touch = G.t;
    c.touching = n;
    if (c.slide > 0 || c.invuln > 0) {   // 判撞之后：0.25 秒内回弹到车身刚好不叠（判撞的盒子收过，撞上那一刻车头在对方车身里 0.6 米）
      var ic = P.list.indexOf(c), mc = ic < 0 ? 0 : c.z - P.z[ic], mq;
      for (i = 0; i < P.list.length; i++) {
        q = P.list[i]; if (q === c || q.z < -1000 || (c.sqz && q.pair) /* INTEG：同上，不回弹 */) continue;
        ov = a2Hz(q, c) - Math.abs(c.z - q.z);
        if (ov <= 0 || a2Hw(q, c) - Math.abs(ox(q) - c.x) * LWm < 0.07) continue;
        mq = q.z - P.z[i];
        if (q.kind === 'onc' && mq < 0 && q.z > c.z) { q.z = P.z[i]; q.v = 0; mq = 0; ov = a2Hz(q, c) - Math.abs(c.z - q.z); if (ov <= 0) continue; }   // 迎面的就地停住，不推着玩家走
        if (c.z <= q.z) { c.z -= Math.min(ov, 0.042 + Math.max(0, mc - mq)); if (c.v > Math.max(0, q.v)) c.v = Math.max(0, q.v); }
        else if (q.kind !== 'broken') { q.z -= Math.min(ov, 0.042 + Math.max(0, mq - mc)); if (q.v > c.v) q.v = c.v; }
      }
    }
    for (i = 0; i < P.list.length; i++) {
      q = P.list[i];
      if ((q.kind !== 'slow' && q.kind !== 'police' && !q.rival) || (c.sqz && q.pair) /* INTEG：同上 */ || q.z < -1000 || q.z > c.z || c.z - q.z > 16 || q.v - c.v >= (q.kind === 'police' ? 5 : a2Hz(q, c) - (c.z - q.z) < 0.9 ? 4 : 1.5)) continue;   // 警车停到玩家身后刹过头的也算
      ov = a2Hz(q, c) - (c.z - q.z);
      if (ov <= 0 || Math.abs(ox(q) - c.x) * LWm >= a2Hw(q, c)) continue;
      n = Math.min(ov, Math.max(0, q.z - P.z[i]));
      q.z -= n; if (n > 0 && q.v > c.v) q.v = c.v;
      if (ov - n > 0.001 && ov < 0.9 && q.v <= c.v + 0.2 && a2Room(q, 0.1)) q.z -= Math.min(ov - n, 0.042);   // STOP：已经停进玩家车身里了：慢慢退开（判撞盒收过的 0.6 米只给玩家自己用，别的车停在车身外）
    }
  }
}
function a2Bounce(G, P, a, b) {
  var ia = P.list.indexOf(a), ib = P.list.indexOf(b), xa = ia < 0 ? ox(a) : P.x[ia], xb = ib < 0 ? ox(b) : P.x[ib], w = a2Sw(a, b) - 0.001;
  if (a.kind === undefined && a.laneT < 1 && xa !== a.x && Math.abs(ox(b) - xa) * LWm >= w) { a2Back(G, a, b, xa); return true; }
  if (b.kind === undefined && b.laneT < 1 && xb !== b.x && Math.abs(ox(a) - xb) * LWm >= w) { a2Back(G, b, a, xb); return true; }
  if (Math.abs(xa - xb) * LWm < w || (xa === ox(a) && xb === ox(b))) return false;   // AI2：两辆同一步都在横挪，单退一辆还碰着：都退回这一步的起点
  a2Back(G, a, b, xa); a2Back(G, b, a, xb);
  return true;
}
function a2Back(G, o, q, px) {   // 横向退回这一步的起点；赛车的换道也收回来
  if (o.x === undefined || o.x === px) return;
  if (o.kind !== undefined) { o.x = px; return; }
  o.graze = G.t;   // AI2：往旁边的车身上换道、弹回来的时刻（只给画面和声音用：轻剐蹭，不算撞车）
  o.x = o.laneFrom = px; o.laneT = 0;
  o.lane = Math.abs(px - Math.round(px)) < 0.02 ? Math.round(px) : (ox(q) > px ? Math.floor(px) : Math.ceil(px));
}
// 纵向分开：后车退到贴住、车速不超过前车；对向车那一方退并停住；故障车不动，另一辆让
function a2Push(a, b, d, pass, P) {
  var oa = a.kind === 'onc', ob = b.kind === 'onc';
  if (ob && !oa) {   // AI2：迎面碰上：先按这一步各自走的距离退回去（不把车往反方向挪一截），不够的才推对向车
    var ia = P.list.indexOf(a), ib = P.list.indexOf(b), ma = ia < 0 ? 0 : Math.max(0, a.z - P.z[ia]), mb = ib < 0 ? 0 : Math.max(0, P.z[ib] - b.z), r = ma + mb > 0 ? Math.min(1, d / (ma + mb)) : 0;
    a.z -= ma * r;
    if (ma + mb >= d - 0.021) { d = mb * r; if (a.kind === undefined && ma * r > 0 && b.v > -1) a.v = Math.min(a.v, 0.2); }   // AI2：退到刚碰上为止，不推着对向车走（踩着油门也只是原地顶着）
    else d -= ma * r;
  }
  if (ob) { b.z += d; if (oa) b.v = Math.max(b.v, Math.min(0, a.v)); else { b.v = 0; a2St(b).hit = Math.max(a2St(b).hit, 0.3); } if (!oa && a.kind === undefined && a2St(b).hitX <= -5) a2Dodge(a, b, b.a2); /* 慢慢顶上来的（不算撞）：也往空的一侧让 */ if (!oa && a.kind === undefined && pass < 8) a.v = Math.min(a.v, 1); return; }
  if (oa) { a.z -= d; a.v = 0; return; }
  if (a.kind === 'broken') { b.z += d; return; }
  a.z -= d;
  if (a.v > b.v) { a.v = Math.max(0, b.v); if (a.a2) { a.a2.hold = 1; a.a2.v = a.v; } }
}

/* ---------- 警察 ---------- */
/* 警车跟车：只往前开，不倒车。gapT = 想保持的车距 */
function copFollow(u, c, dt, gapT, G) {
  var gap = c.z - u.z, tv;
  if (gap > gapT) tv = Math.min(C.copMaxV, c.v + Math.sqrt(2 * 10 * (gap - gapT)) + 1.5);
  else tv = Math.max(0, c.v - (gapT - gap) * 1.5);
  if (G && ai2() && !a2Abl('cop')) tv = Math.min(tv, a2CopCap(G, u, c));   // AI2：前面有第三辆车就跟着它，不开进它车身里
  u.v += clamp(tv - u.v, -C.copBrake * dt, C.copAccel * dt);
  if (u.v < 0) u.v = 0;
  u.z += u.v * dt;
  var k36 = G && ai2() && Math.abs(u.x - c.x) * LWm < a2Hw(u, c) ? Math.max(3.6, Math.min(a2Hz(u, c) + 0.2, c.z - u.z + u.v * dt)) : 3.6;   // AI2：跟着时不贴进目标车身里（原来最近 3.6 米，车长 4.8）
  if (u.z > c.z - k36) { u.z = c.z - k36; if (u.v > c.v) u.v = c.v; }
}
function goLeave(u) { u.st = 'leave'; u.lights = false; u.tm = 0; u.tgt = null; }
function startTail(G, u, c) {
  u.st = 'tail'; u.tgt = c; u.tt = 0; u.tm = C.tailBase + C.tailExtra * clamp((c.bar - C.tailBar) / (100 - C.tailBar), 0, 1);
  c.tailBy = u; c.tailTotal = u.tm; c.tailLeft = u.tm; c.tailN++;
  note(G, c, 'tail', '警车开出来，跟在后面了', { cop: u.id, dur: u.tm });
  if (C.station && c.cut && !c.cutDone && c.z > C.station.b) {   // FIX7：站后第一辆警车：按 station.seen 的概率认出加塞，直接亮灯
    c.cutDone = true;
    if (hash01(G.seed, 7, 88) < C.station.seen) { c.vPts = C.station.pts; c.vName = '加塞'; c.vKey = 'cut'; spot(G, u, c); }
  }
}
function spot(G, u, c) {
  var wasTail = c.tailBy === u;
  if (wasTail) { c.tailBroke++; c.tailBy = null; }
  u.st = 'warn'; u.tgt = c; u.tm = C.warnTime; u.tt = 0; u.lights = true;
  c.chase = { u: u, worst: { pts: c.vPts, name: c.vName, key: c.vKey } }; c.noticed++;
  note(G, c, 'chase', wasTail ? '被跟着还乱来，警灯亮了' : '被警察盯上了', { cop: u.id, what: c.vName, broke: wasTail });
}
function releaseCop(G, u) {
  var c = u.tgt;
  if (c) {
    if (c.pullBy === u) { c.pull = 0; c.pullBy = null; c.pullGrace = C.pulloverGrace; if (c.isPlayer && !c.out && !(u.finalStop && C.finalStop && (C.finalStop.end || C.homeGate /* FIX8 */)) /* L8：放人就是到终点，不出这句 */) note(G, c, 'info', '可以出发了，记得并回正常车道'); }
    c.chase = null; c.copCool = C.copCoolTime;
  }
  goLeave(u);
}
function giveTicket(G, c, u) {
  if (u.finalStop) {   // D10a 关卡可选 C.finalStop：终点前老费那一次拦停：不扣分、不带走（下一轮在这里念罚单）
    if (C.homeGate) G.clockStop = G.t;   // FIX8：倒计时数到这里为止
    note(G, c, 'finalstop', '', { what: 'stopped', cop: u.id, z: Math.round(c.z), hold: C.finalStop.hold });
    return;
  }
  var w = c.chase ? c.chase.worst : { pts: C.ptsSpeed, name: VNAME.spd, key: 'spd' }, pts = w.pts > 0 ? w.pts : C.ptsSpeed, key = w.key || 'spd', nm = w.name || VNAME.spd;
  c.caught++; c.tk[key] = (c.tk[key] || 0) + 1; c.comboT = 0; c.heat = 0; c.bar *= C.barAfterBust;
  if (c.unlicensed) {
    c.out = 'arrest'; c.outT = G.t;
    note(G, c, 'ticket', nm + '，无证驾驶', { pts: 0, what: nm, key: key, cop: u.id, z: Math.round(c.z), arrest: true });
    note(G, c, 'out', OUTTEXT.arrest);
    return;
  }
  c.license -= pts;
  note(G, c, 'ticket', nm + '，扣 ' + pts + ' 分', { pts: pts, what: nm, key: key, cop: u.id, z: Math.round(c.z) });
  if (c.license <= 0) { c.license = 0; c.unlicensed = true; c.unlicT = G.t; note(G, c, 'unlic', '驾照被吊销，从现在起是无证驾驶'); }
}
function pullFree(G, c, L) {
  var i, o;
  if (ai2()) for (i = 0; i < G.traf.length; i++) { o = G.traf[i]; if (o.kind !== 'onc' && a2Live(o) && Math.abs(ox(o) - L) < 0.7 && o.z < c.z + 3 && c.z - o.z < 8 + Math.max(0, o.v - c.v) * 1.2) return false; }   // AI2：自动靠边时看后面来车的速度（不然是规则自己把玩家挪到别人车头前面）
  for (i = 0; i < G.traf.length; i++) { o = G.traf[i]; if (o.kind === 'police' || o.lane !== L) continue; if (o.z > c.z - 8 && o.z < c.z + 14) return false; }
  for (i = 0; i < G.cars.length; i++) { o = G.cars[i]; if (o !== c && !o.out && !o.finished && Math.round(o.x) === L && Math.abs(o.z - c.z) < 9) return false; }
  return true;
}
/* 保险：强制结束一辆警车的任务（放人、清状态、让它离开） */
function forceFree(G, u, why) {
  var c = u.tgt;
  if (c) {
    if (c.pullBy === u) { c.pull = 0; c.pullBy = null; c.pullGrace = C.pulloverGrace; }
    if (c.chase && c.chase.u === u) c.chase = null;
    if (c.tailBy === u) c.tailBy = null;
    c.copCool = C.copCoolTime;
    if (c.isPlayer) note(G, c, 'watchdog', '保险触发：' + why, { cop: u.id, st: u.st });
  }
  G.watchdog = (G.watchdog || 0) + 1;
  goLeave(u); u.busy = 0;
}
function copsStep(G) {
  var dt = C.dt, i, u, c, j, o;
  for (i = 0; i < G.cops.length; i++) {
    u = G.cops[i];
    if (u.cool > 0) u.cool -= dt;
    if (u.st !== 'idle') { u.busy = (u.busy || 0) + dt; if (u.busy > C.copBusyMax && u.st !== 'leave') forceFree(G, u, '警车任务超时'); else if (u.busy > C.copBusyMax + 6) { u.st = 'idle'; u.v = 0; u.x = 5.2; u.cool = 3; u.revealed = true; u.cover = null; u.tgt = null; u.busy = 0; } }
    else u.busy = 0;
    if (u.st === 'idle') {
      var pick = null;   // MP：同一步有几辆车同时开过它，跟条最高的（一样高跟离它近的，再一样跟座位号小的）
      if (u.cool <= 0) for (j = 0; j < G.cars.length; j++) {   // 带着较高的条经过停着的警车：它开出来跟着
        c = G.cars[j];
        if (c.out || c.finished || c.tailBy || c.chase || c.pull > 0 || c.copCool > 0) continue;
        if (c.z - c.v * dt < u.z && c.z >= u.z && c.bar >= (c.unlicensed ? C.tailBarUnlic : (u.tailBar !== undefined ? u.tailBar : C.tailBar))) {
          if (!G.mp) { startTail(G, u, c); break; }
          if (!pick || c.bar > pick.bar || (c.bar === pick.bar && Math.abs(c.z - u.z) < Math.abs(pick.z - u.z))) pick = c;
        }
      }
      if (pick) startTail(G, u, pick);
    } else if (u.st === 'tail') {
      c = u.tgt; u.tt += dt; u.tm -= dt;
      if (!c || c.out || c.finished || c.tailBy !== u) { if (c && c.tailBy === u) c.tailBy = null; goLeave(u); }
      else {
        if (ai2() && !a2Abl('cop')) a2CopSide(G, u, c, 3 * dt); else u.x += clamp(c.x - u.x, -3 * dt, 3 * dt);   // AI2：横移前先看旁边有没有车
        copFollow(u, c, dt, C.tailGap, G);
        c.tailLeft = Math.max(0, u.tm);
        if (u.tt > C.tailGrace && c.vPts > 0) spot(G, u, c);   // 被跟着还违章：立刻亮灯
        else {
          var lure = null;   // 别的车在它视野里违章：丢下现在这辆去追那辆
          for (j = 0; j < G.cars.length; j++) {
            o = G.cars[j];
            if (o === c || o.out || o.finished || o.chase || o.pull > 0 || o.tailBy || o.copCool > 0 || o.vioT < C.lureVioT) continue;
            if (o.z - u.z > -C.copSeeBack && o.z - u.z < C.copSeeFront) {
              if (!G.mp) { lure = o; break; }
              // MP：视野里几辆车都在违章，追条最高的（一样高追离它近的，再一样追座位号小的）
              if (!lure || o.bar > lure.bar || (o.bar === lure.bar && Math.abs(o.z - u.z) < Math.abs(lure.z - u.z))) lure = o;
            }
          }
          if (lure) {
            c.tailBy = null; c.lured++; G.lureN++; c.bar *= C.barAfterLure; c.copCool = C.copCoolTime;
            note(G, c, 'lured', '警车被' + lure.name + '引走了', { by: lure.id, cop: u.id });
            u.tgt = lure; lure.vPts = Math.max(lure.vPts, 1); spot(G, u, lure);
            note(G, lure, 'lurer', '警车转头盯上了' + lure.name, { cop: u.id, from: c.id });
          } else if (u.tm <= 0) {   // 装乖撑过去了：警车离开，条清零一大截
            c.tailBy = null; c.tailOk++; c.bar *= C.barAfterTail; c.copCool = C.copCoolTime;
            note(G, c, 'tailok', '警车走了，装乖成功', { cop: u.id });
            goLeave(u);
          }
        }
      }
    } else if (u.st === 'warn') {
      c = u.tgt; u.tt += dt;
      if (!c || c.out || c.finished) releaseCop(G, u);
      else {
        if (ai2() && !a2Abl('cop')) a2CopSide(G, u, c, 3 * dt); else u.x += clamp(c.x - u.x, -3 * dt, 3 * dt);   // AI2：横移前先看旁边有没有车
        copFollow(u, c, dt, C.tailGap, G);
        u.tm -= dt;
        if (u.tm <= 0) { u.st = 'stop'; u.tt = 0; c.pull = 99; c.pullBy = u; c.pullShift = 0.1; c.pullT = 0; note(G, c, 'stopcmd', '靠边停车', { cop: u.id }); }
      }
    } else if (u.st === 'stop') {
      c = u.tgt; u.tt += dt;
      if (!c || c.out || c.finished || c.pullBy !== u) releaseCop(G, u);
      else {
        if (ai2() && !a2Abl('cop')) a2CopSide(G, u, c, 3 * dt); else u.x += clamp(c.x - u.x, -3 * dt, 3 * dt);   // AI2：横移前先看旁边有没有车
        copFollow(u, c, dt, C.tailGap, G);
        var gp = c.z - u.z;
        if ((c.v < 0.5 && gp > 1 && gp < C.tailGap + 6 && u.v < 6 && Math.abs(c.x - u.x) < 0.9) || u.tt > C.copStopTimeout + 2) {
          if (u.tt > C.copStopTimeout && (!ai2() || a2Free(G, u, c.x, Math.min(c.z - C.tailGap, u.z)))) /* AI2：要落脚的地方有车就不直接放过去 */ { u.z = Math.min(c.z - C.tailGap, u.z); u.x = c.x; u.v = 0; }
          u.st = 'ticket'; u.tm = u.finalStop ? C.finalStop.hold : C.stopHold; u.tt = 0;
          giveTicket(G, c, u);
        }
      }
    } else if (u.st === 'ticket') {
      c = u.tgt; u.tm -= dt; u.v = 0;
      if (u.finalStop && C.finalStop.plane && !u.planed && G.t - G.clockStop >= C.finalStop.plane) { u.planed = true; note(G, G.cars[0], 'plane8', '', { late: G.clockStop > C.finalStop.by }); }   // FIX8：飞机从头顶过（late = 没赶上，没有飞机）
      if (!c || c.pullBy !== u) u.tm = 0; else if (ai2()) { var tz2 = u.z + clamp(c.z - C.tailGap - u.z, 0, 4 * dt); if (a2Free(G, u, u.x, tz2)) u.z = tz2; a2CopSide(G, u, c, 2 * dt); }   // AI2：开罚单时也不往别的车身上挪
      else { u.z += clamp(c.z - C.tailGap - u.z, 0, 4 * dt); u.x += clamp(c.x - u.x, -2 * dt, 2 * dt); }
      if (u.tm <= 0) releaseCop(G, u);
    } else if (u.st === 'leave') {   // 离开：靠到路肩停着，继续盯路（不再并回车流）
      if (ai2()) a2CopLeave(G, u, dt); else {   // AI2：靠边时看旁边和前后的车
      u.x += clamp(5.2 - u.x, -2 * dt, 2 * dt); u.v = Math.max(0, u.v - 12 * dt); u.z += u.v * dt;
      }
      if (u.x >= 5.19 && u.v < 0.2) { u.st = 'idle'; u.v = 0; u.cool = 3; u.revealed = true; u.cover = null; u.visD = C.copVis.open; if (C.copVisMax) u.visD = Math.min(u.visD, C.copVisMax); /* L4 */ u.jf = false; }
    }
    u.lane = u.x > 4.5 ? 5 : Math.round(u.x);
  }
}

/* ---------- 单车一步 ---------- */
function handleCam(G, c, cam) {
  var rec = { cam: cam.id, t: +G.t.toFixed(2), z: Math.round(cam.z), viol: c.vList.slice(), prob: 0, result: 'safe' };
  G.flash[cam.id] = G.t;
  if (c.redRun === cam.inter) {
    var p = C.redCamChance, roll = hash01(G.seed, cam.id, c.id) * 100;
    rec.prob = Math.round(p);
    if (C.camBlind) { p = 0; rec.prob = 0; }   // L4：雾里电子眼拍不到（照样发 cam 事件，result 是 escaped、blind: true）
    // 关卡可选：C.firstCamSure：玩家这一局第一次在有摄像头的路口闯红灯，一定拍到（之后照常按概率）
    if (C.firstCamSure && c.isPlayer && !c.camSure) { c.camSure = true; roll = -1; rec.sure = true; }
    if (C.camBlind) roll = 100;   // L4：firstCamSure 也不算
    if (roll < p) {
      rec.result = 'caught'; rec.pts = C.ptsRed;
      c.caught++; c.tk.red++; c.comboT = 0; c.heat = 0; c.bar *= C.barAfterBust;
      if (c.unlicensed) {
        c.out = 'arrest'; c.outT = G.t;
        note(G, c, 'cam', '摄像头拍到闯红灯，无证驾驶', { result: 'caught', pts: 0, prob: rec.prob, arrest: true });
        if (rec.sure) G.events[G.events.length - 1].sure = true;
        note(G, c, 'out', OUTTEXT.arrest);
      } else {
        c.license -= C.ptsRed;
        note(G, c, 'cam', '摄像头拍到闯红灯，扣 ' + C.ptsRed + ' 分', { result: 'caught', pts: C.ptsRed, prob: rec.prob });
        if (rec.sure) G.events[G.events.length - 1].sure = true;
        if (c.license <= 0) { c.license = 0; c.unlicensed = true; c.unlicT = G.t; note(G, c, 'unlic', '驾照被吊销，从现在起是无证驾驶'); }
      }
    } else {
      rec.result = 'escaped';
      note(G, c, 'cam', '闯红灯：摄像头没拍到', { result: 'escaped', prob: rec.prob });
      if (C.camBlind) { G.events[G.events.length - 1].blind = true; G.events[G.events.length - 1].text = '闯红灯：雾里电子眼拍不到'; }   // L4
    }
    c.camLog.push(rec);
  }
}
/* ---------- L7：关卡可选：掉零件（C.partsDrop）：只改「掉了几样」和发 part 事件，不影响车速、碰撞和随机数 ---------- */
// FIX7：want = 指定掉哪一样（窄处）。没指定就按 list 顺序掉还在的；partsDrop.keep 里的留给窄处，partsDrop.last 那一样最后掉
function dropPart(G, c, why, want) {
  var P = C.partsDrop, L = P.list, k = null, i;
  if (c.parts >= L.length) return;
  if (want && !c.lost[want]) k = want;
  for (i = 0; i < L.length && !k; i++) {
    if (c.lost[L[i]] || (P.last === L[i] && c.parts < L.length - 1)) continue;
    if (P.keep && P.keep.indexOf(L[i]) >= 0 && why !== 'top') continue;
    k = L[i];
  }
  if (!k) return;
  c.lost[k] = true; c.parts++;
  note(G, c, 'part', '', { part: k, n: c.parts, why: why, z: c.z, x: c.x, v: c.v, left: L.length - c.parts });
  if (C.debris && C.debris.parts.indexOf(k) >= 0) (G.debris = G.debris || []).push({ t: G.t, z: c.z - C.carLen / 2, x: c.x, part: k, car: c });
}
function partsStep(G) {   // 开到 top 米以后，没掉完的每隔 every 秒自己掉一样（到山顶一定只剩架子）
  var P = C.partsDrop, p = G.cars[0];
  if (!P.top || p.out || p.finished || p.z < P.top) return;
  if (p.partT === undefined) p.partT = 0;
  p.partT -= C.dt;
  if (p.partT <= 0) { dropPart(G, p, 'top'); p.partT = P.every || 1; }
}
function crash(G, c, head, what, want) {   // FIX7：want
  if (c.invuln > 0 || c.out || c.finished) return;
  var frame = C.wreckFrame && c.isPlayer && dmgLevel(c) >= C.dmgMax;   // WRECK：这一下之前就已经是架子（刚变架子的同一下不算）
  c.crashes++;
  var tol = limitAt(c.z) * (1 + C.speedTolerance);
  c.crashBy[c.redRun !== null ? 'red' : c.x < 1.5 ? 'wrong' : c.x > 3.5 ? 'emerg' : c.v > tol ? 'spd' : 'none']++;
  c.slide = head ? C.slideTimeHead : C.slideTime;
  c.slideV = Math.min(head ? C.slideSpeedHead : C.slideSpeed, c.v);
  c.invuln = c.slide + C.invulnExtra;
  c.v *= 0.6; c.comboT = 0; c.heat *= C.rush.crashKeep; c.held = false;
  if (c.pull > 0) { c.pull = 0; if (c.pullBy) c.pullBy = null; }
  c.crashLog.push({ t: +G.t.toFixed(2), z: Math.round(c.z), what: what });
  if (C.partsDrop && c.isPlayer) dropPart(G, c, 'crash', want);   // L7：撞一次掉一样
  note(G, c, 'crash', C.pinch ? '撞上了' : (C.wreckFrame && dmgLevel(c) >= C.dmgMax) /* WRECK */ ? '撞车！只剩架子了' : '撞车！车况 ' + dmgLevel(c) + ' 级' /* FIX7：掉了哪样另有一条 */, { n: c.crashes, what: what });
  if (C.wreckAt && c.isPlayer && (!G.roadEnd || G.roadEnd.go) && c.crashes - (c.crash0 || 0) >= C.wreckAt) { c.out = 'wreck'; c.outT = G.t; c.v = 0; note(G, c, 'wreck', ''); }   // L6：撞到这么多次，车停了
  if (C.wreckFrame && c.isPlayer) {   // WRECK：架子再撞一次 = 散了。离上一次撞车不到 gap 秒的并进上一次；c.crashes 不动
    if (frame && G.t - c.wfT >= C.wreckFrame.gap) { c.out = 'scrap'; c.outT = G.t; c.v = 0; note(G, c, 'scrap', ''); }
    c.wfT = G.t;
  }
}

/* ---------- FIX8：关卡可选 C.homeGate：最后一拦放人以后，玩家自己把车开进院门（院门正对来车，在路右边外面） ---------- */
// { a 开始能往路外靠（米）, open 护栏从这里断开, z 门面, x 门中心（车道坐标）, half 车中心离门中心超过它就剐门柱, wall 超过它就是墙, hold0 没对准的停在这里, end 最里面停车的位置,
//   minEnd 至少开到这里停下才算, vIn 踩住油门最快, vRoll 不踩时滚多快, step 按一下 A / D 偏多少道, rate 横着挪多快（每米车程几道）, auto 停住几秒自己对准, hold 停稳以后多久算到终点 }
// 事件：homescrape（剐了门柱）、home8 { what: stop | wheel | door }（停稳、方向盘掉、门开）
function homeDrive(G, c, cmd) {
  var H = C.homeGate, dt = C.dt, h = c.home || (c.home = { to: c.lane, t: null, n: 0, wait: 0, hit: false, vx: 0 }), off, tv, mv, left;
  c.vPts = 0; c.vList = []; c.viol.spd = c.viol.sev = c.viol.wrong = c.viol.emerg = c.viol.red = false;
  if (h.t !== null) {
    c.v = 0; cmd.change = 0;
    if (h.n === 1 && G.t - h.t >= H.wheel) { h.n = 2; note(G, c, 'home8', '', { what: 'wheel' }); }
    if (h.n === 2 && G.t - h.t >= H.door) { h.n = 3; note(G, c, 'home8', '', { what: 'door' }); }
    if (G.t - h.t >= H.hold) { c.finished = true; c.finishT = G.t; G.finishOrder.push(c.id); c.rank = G.finishOrder.length; note(G, c, 'finish', '到达终点，第 ' + c.rank + ' 名'); }
    return;
  }
  if (c.bot) cmd.change = 0;
  if (cmd.change) { h.to = c.z > H.hold0 - 0.5 && Math.abs(h.to - H.x) <= H.wall ? clamp(h.to + cmd.change * H.step, H.x - H.wall + 0.02, H.x + H.wall - 0.02) : clamp(h.to + cmd.change * H.step, 2, c.z < H.open ? 4 : H.x + 0.9); cmd.change = 0; }
  if (c.z > H.z) h.to = clamp(h.to, H.x - H.half, H.x + H.half);
  off = h.to - H.x;
  tv = cmd.brake ? 0 : cmd.gas ? (c.z < H.open ? Math.max(limitAt(c.z), H.vIn) : H.vIn) : H.vRoll;
  if (c.v < tv) c.v = Math.min(tv, c.v + C.accelNormal * dt); else c.v = Math.max(tv, c.v - (cmd.brake ? C.brakeDecel : C.coastDecel) * dt);
  if (c.z < H.z && Math.abs(off) > H.wall) {   // 前面是墙：停在门前
    left = H.hold0 - c.z; c.v = Math.min(c.v, Math.sqrt(2 * C.brakeDecel * Math.max(0, left)));
    if (left < 0.5 && c.v < 1) { h.wait += dt; if (h.wait >= H.auto) { h.to = H.x; h.auto = true; } }
  } else if (c.z < H.z - 2 && Math.abs(c.x - H.x) > H.wall) {   // 对准了，还没挪到位：慢慢滚着挪
    left = H.z - 3.4 - c.z; c.v = Math.min(Math.max(c.v, left > 0.4 ? 0.9 : 0), Math.sqrt(2 * 4 * Math.max(0, left)));
  }
  c.v = Math.min(c.v, Math.sqrt(2 * 6 * Math.max(0, H.end - c.z)));
  mv = H.rate * (c.z < H.z ? Math.max(c.v, c.z > H.hold0 - 1 && Math.abs(off) <= H.wall ? 3 : 0) : c.v) * dt; mv = clamp(h.to - c.x, -mv, mv); c.x += mv; h.vx = c.v > 0.2 ? mv / dt / c.v : 0;
  c.z += c.v * dt; c.lane = Math.round(Math.min(4, c.x)); c.laneFrom = c.x; c.laneT = 1;
  if (Math.abs(c.z - H.z) < 0.9 + c.v * dt && Math.abs(c.x - H.x) > H.half) {   // 车身在门里，离门柱太近
    c.x = H.x + (c.x > H.x ? 1 : -1) * (H.half - 0.02); h.to = c.x;
    if (!h.hit) { h.hit = true; c.v *= 0.6; note(G, c, 'homescrape', '', { side: c.x > H.x ? 1 : -1 }); }
  }
  if (c.v < 0.12 && c.z >= H.minEnd) { h.t = G.t; h.n = 1; c.v = 0; note(G, c, 'home8', '', { what: 'stop', x: +c.x.toFixed(2), z: +c.z.toFixed(1), hit: h.hit }); }
}
function stepCar(G, c) {
  if (c.out || c.finished) return;
  if (c.wait) return;   // L3：还没出发的对手车
  var dt = C.dt, W = G.W, i, cmd;
  if (c.bot) {
    if (G.tick >= c.bot.next) { decide(G, c); c.bot.next = G.tick + C.botEvery; }
    cmd = c.cmd;
  } else cmd = c.inp || G.input;   // MP：多人里每个真人座位有自己的按键（单人没有 c.inp，照旧 G.input）
  if (c.invuln > 0) c.invuln -= dt;
  if (c.slide > 0) c.slide -= dt;
  if (c.pullGrace > 0) c.pullGrace -= dt;
  if (c.copCool > 0) c.copCool -= dt;
  // 保险：互相等待（玩家等警车、警车不再管他）或被拦太久，一律放人
  if (c.pull > 0 && (!c.pullBy || (c.pullBy.st !== 'stop' && c.pullBy.st !== 'ticket') || c.pullBy.tgt !== c || c.pullT > C.pullMax)) {
    if (c.pullBy && c.pullBy.tgt === c && c.pullBy.st === 'stop') forceFree(G, c.pullBy, '被拦太久');
    else { c.pull = 0; c.pullBy = null; c.pullGrace = C.pulloverGrace; G.watchdog = (G.watchdog || 0) + 1; }
  }
  if (c.chase && (c.chase.u.tgt !== c || (c.chase.u.st !== 'warn' && c.chase.u.st !== 'stop' && c.chase.u.st !== 'ticket'))) { c.chase = null; G.watchdog = (G.watchdog || 0) + 1; }
  if (c.tailBy && (c.tailBy.tgt !== c || c.tailBy.st !== 'tail')) { c.tailBy = null; G.watchdog = (G.watchdog || 0) + 1; }
  var pulling = c.pull > 0 || (ai2() && escortHeld(G, c)) /* FIX5：警车往前超的时候玩家也是停着的：上面那句会把 pull 清掉，这一步不许换道、不自动并回 */, sliding = c.slide > 0;
  var it = W.inters[c.intIdx], ls = null, dist = 0, redCtx = false;
  if (it) { dist = it.z - c.z; ls = lightState(it, G.t); redCtx = ls.phase !== 'g' && dist < C.redContextDist; }
  if (c.held && (!ls || ls.phase === 'g' || (cmd.gas && c.isPlayer && !c.bot))) c.held = false;
  if (!c.held && !pulling && !sliding && redCtx && dist < C.holdWindow && dist > 0.3 && c.v < 0.15 && !(cmd.gas && c.isPlayer && !c.bot)) c.held = true;   // 玩家踩着油门就不再按住：停在红灯前也能直接闯
  var lim = limitAt(c.z), topV = topSpeed(c), cruise = Math.min(lim, topV);
  if (C.pinch && c.isPlayer) topV *= slopeK(c);   // FIX7：长下坡
  if (G.toll) c.tollZone = (!c.tollDone || C.toll.noFei /* FIX8：过了杆到岛头都自动跟车，不追尾 */) && c.z > C.toll.zone[0] && c.z < C.toll.z + (C.toll.noFei ? C.toll.island + 8 : 3);   // D10a：在收费站的排队区里（自动跟车、停在杆前）

  // 速度
  if (c.summit) c.v = Math.max(0, Math.min(c.v, Math.sqrt(18 * Math.max(0, C.summit.at - c.z))));   // FIX7：山顶自己停稳
  else if (C.fuel && c.isPlayer && c.fuel <= 0 && !sliding) c.v = Math.max(0, c.v - C.fuel.coast * dt);   // FIX7：没油了，滑到停
  else if (pulling) {   // 被拦下：先进应急车道（路口附近没有就顺延到过了路口），进去了才停
    c.pullT += dt;
    var capP = Math.min(scan(G, c, Math.round(c.laneFrom)).cap, c.laneT < 1 ? scan(G, c, c.lane).cap : 99);
    var tvP = (c.lane === 4 && c.laneT >= 1) || c.pullT > C.copStopTimeout ? 0 : Math.min(c.v, C.pulloverCrawl);
    if (capP < tvP) tvP = capP;
    if (C.finalStop && C.finalStop.at && c.pullBy && c.pullBy.finalStop) {   // L8：finalStop.at：不管多快，都停在 at 米
      var dA = C.finalStop.at - c.z, vA = dA > 0.2 ? Math.max(0.8, Math.sqrt(2 * 25 * dA)) : 0;
      c.v = c.v > vA ? vA : c.v < 8 ? Math.min(8, vA, c.v + C.accelNormal * dt) : c.v;
    }
    else if (c.v > tvP) c.v = Math.max(tvP, c.v - (c.v > capP + 0.5 ? C.brakeDecel * 1.6 : C.pulloverDecel) * brakeK(c) * dt);
  }
  else if (sliding) c.v += clamp(c.slideV - c.v, -C.brakeDecel * 1.6 * dt, C.accelNormal * dt);
  else if (c.held) c.v = 0;
  else {
    var floorV = (C.freeStop /* FIX9 */ || redCtx || c.bot || c.tollZone || (C.station && c.isPlayer && inStation(c.z)) /* FIX7：站前能刹停，等空当 */ || (C.pinch && c.isPlayer && pinchNear(c.z, 200)) /* POST7：窄口前排队的车比最低速还慢，得能刹停，不然一定顶上 */ || (C.narrow && (narrowAt(c.z) || (C.bridgeStop && narrowAhead(c.z, C.bridgeStop)))) || (cmd.brake && a2Stop(G, c)) /* STOP：前车慢到最低速以下，能一直刹到停 */) ? 0 : C.brakeMinSpeed;   // L3：窄路上可以刹停（前面是拖拉机）
    if (escortOn(G, c)) topV = Math.max(topV, Math.min(G.escort.u.v + 5, C.escort.vMax + 3) * Math.max(dmgFactor(c), C.escort.dmgKeep));   // L5：跟着警车能开多快看警车
    var tv = cmd.gas ? topV : cruise, hard = false;
    if (cmd.cap !== undefined && cmd.cap < tv) { tv = Math.max(cmd.cap, floorV); hard = true; }
    if (c.tollZone) { var tcap = tollCap(G, c, c.bot ? !!c.tollRun : cmd.gas); if (tcap < tv) { tv = Math.max(tcap, 0); hard = true; } }
    if (C.station && c.isPlayer) { var scap = stationCap(G, c); if (scap < tv) { tv = scap; hard = true; } }   // FIX7：加油站排队
    if (cmd.brake) { tv = Math.min(tv, floorV); hard = true; if (c.v <= floorV) tv = c.v; }
    if (c.v < tv) c.v = Math.min(tv, c.v + ((cmd.gas && c.v >= cruise) ? C.accelGas : C.accelNormal) * dt);
    else if (c.v > tv) c.v = Math.max(tv, c.v - ((hard && c.v - tv > 0.6) ? C.brakeDecel * brakeK(c) : C.coastDecel) * dt);
  }
  if (C.homeGate && c.isPlayer && G.fei && G.fei.done && c.z >= C.homeGate.a) { homeDrive(G, c, cmd); return; }   // FIX8：最后一拦以后，开进院门
  if (C.gates || C.roadEnd) { var bc = blockCap(G, c); if (c.v > bc) c.v = Math.max(0, bc); }   // L3：鹅群 / 路的尽头
  if (C.oneWay && c.lane === 3) c.v = Math.min(c.v, owBayCap(c));   // FIX6：港湾到头会停住，不会被推回车流里
  if (G.pickup) { var pc = pickupCap(G, c); if (c.v > pc) c.v = Math.max(0, pc); }   // FIX9：有人上车时停着；最后一处他站在路中间
  if (c.v < 0) c.v = 0;

  // 换道
  if (sliding || pulling) cmd.change = 0;
  if (c.laneT < 1) c.laneT = Math.min(1, c.laneT + dt / C.laneChangeTime);
  if (pulling && !sliding && c.pull > 0) {   // 被拦：自己往右靠到应急车道（能靠就靠）
    c.pullShift -= dt;
    if (!(ai2() && c.graze > G.t - 1.1) && c.laneT >= 1 && c.lane < 4 && c.pullShift <= 0 && (c.lane + 1 <= 3 || empAt(W, c.z + 30)) && pullFree(G, c, c.lane + 1)) { c.laneFrom = c.x; c.lane++; c.laneT = 0; c.pullShift = 0.3; }
  }
  var grz = ai2() && c.graze > G.t - 1.1;   // AI2：刚往旁边的车身上蹭过：1.1 秒内不再并，自动并道也一样（不然会半秒一个来回地抖）
  if (grz) cmd.change = 0;
  if (cmd.change !== 0 && c.laneT >= 1) {
    var nl = c.lane + cmd.change;
    if (nl >= 0 && nl <= (C.station && inStation(c.z) ? 5 : 4) && !(C.station && stationNoChange(G, c, nl)) /* FIX7 */ && !(G.toll && tollNoChange(G, c, nl))) {
      if (C.narrow && !laneOk(c.z, nl)) { if (c.isPlayer) note(G, c, 'narrowwall', ''); }   // L3：窄路外面没有路
      else if (nl === 4 && !empAt(W, c.z + 12)) { if (c.isPlayer) note(G, c, 'info', '这里没有应急车道'); }
      else { c.laneFrom = c.x; c.lane = nl; c.laneT = 0; }
    }
    cmd.change = 0;
  }
  c.x = c.laneFrom + (c.lane - c.laneFrom) * smooth(c.laneT);
  if (c.sqz) { c.x += clamp(2.5 - c.sqzX, -4 * dt, 4 * dt) + c.sqzX - c.x; c.sqzX = c.x; c.laneFrom = c.x; } else c.sqzX = c.x;   // FIX7：从两辆大车中间挤
  if (C.station && c.lane === 5 && c.laneT >= 1 && !inStation(c.z + 12)) { c.laneFrom = c.x; c.lane = 4; c.laneT = 0; }   // FIX7
  var emE = ai2() ? a2EmEnd(G, c, grz, pulling || sliding) : 0;   // STOP
  if (c.lane === 4 && !pulling && !grz && emE !== 2 && (emE === 1 || !empAt(W, c.z + C.emergMergeLead))) {
    c.laneFrom = c.x; c.lane = 3; c.laneT = 0;
    if (c.isPlayer) note(G, c, 'info', '应急车道到头了，已自动并回');
  }
  if (ai2() && c.lane === 4 && c.laneT >= 1 && !pulling && !sliding && c.v < 0.1 && a2Stuck(c) && pullFree(G, c, 3)) {   // AI2：停在应急道的故障车后面：左边空了就自动并回（以前是从故障车身上开过去）
    c.laneFrom = c.x; c.lane = 3; c.laneT = 0;
    if (c.isPlayer) note(G, c, 'info', '前面有故障车，已自动并回');
  }
  if (C.narrow && c.laneT >= 1) {   // L3：前面变窄，这条道没了：自动并进来
    var nw = narrowAt(c.z + 14);
    if (nw && !grz && C.oneWay && (c.lane < nw.lo || c.lane > nw.hi) && owBusy(G, c, c.lane < nw.lo ? c.lane + 1 : c.lane - 1)) c.v = Math.min(c.v, Math.sqrt(2 * C.brakeDecel * Math.max(0, nw.a - 3 - c.z)));   // FIX6：桥上那条道有车，停在桥头等空
    else if (nw && !grz && (c.lane < nw.lo || c.lane > nw.hi)) { c.laneFrom = c.x; c.lane += c.lane < nw.lo ? 1 : -1; c.laneT = 0; }
  }

  // 前进与越线事件
  c.z += c.v * dt;
  if (C.fuel && c.isPlayer && !c.summit) {   // FIX7：油按开的路算，越轻越省
    c.fuel = Math.max(0, c.fuel - c.v * dt * fuelRate(c));
    if (c.fuel <= 0 && !c.fuelOut) { c.fuelOut = true; note(G, c, 'fuelout', '没油了', { z: c.z }); }
    if (c.fuel <= 0 && c.v < 0.1 && c.pull <= 0) { c.out = 'fuel'; c.outT = G.t; c.v = 0; note(G, c, 'nofuel', ''); return; }
  }
  while (c.intIdx < W.inters.length && W.inters[c.intIdx].z <= c.z) {
    var cit = W.inters[c.intIdx];
    if (lightState(cit, G.t).phase === 'r' && !escortOn(G, c)) {   // L5：开道时红灯直接过
      c.redRun = cit.id; c.redCount++; c.bar = Math.min(100, c.bar + C.barRedBump);
      if (c.isPlayer) note(G, c, 'red', '闯红灯！');
    }
    c.intIdx++;
  }
  while (c.camIdx < W.cams.length && W.cams[c.camIdx].z <= c.z) { handleCam(G, c, W.cams[c.camIdx]); c.camIdx++; }
  if (c.redRun !== null && c.z >= W.inters[c.redRun].z + C.intLen + 3) c.redRun = null;
  while (c.intelIdx < W.intel.length && W.intel[c.intelIdx].z <= c.z) {   // 导航播报
    var iv = W.intel[c.intelIdx++];
    c.intelOn = iv;
    if (c.isPlayer) note(G, c, 'intel', iv.text || '导航：前方 ' + Math.round((iv.claim - c.z) / 10) * 10 + ' 米有警察' /* L3：iv.text */, { real: iv.real, claim: iv.claim });
  }
  if (c.intelOn && c.z > c.intelOn.claim + 12) c.intelOn = null;
  if (c.out) return;
  if (inJam(W, c.z)) { c.jamT += dt; if (c.x < 1.5 || c.x > 3.5) c.jamAlt += dt; }

  // 违章判定
  pulling = c.pull > 0;
  var vi = c.viol;
  vi.spd = !pulling && c.v > lim * (1 + C.speedTolerance);
  vi.sev = !pulling && c.v > lim * C.severeRatio;
  vi.wrong = !pulling && c.x < 1.5 && !C.oneWay;   // FIX6：单行路，左边那条道不是逆行
  if (C.allWrong && !pulling) for (i = 0; i < C.allWrong.length; i++) if (c.z >= C.allWrong[i][0] && c.z < C.allWrong[i][1]) vi.wrong = true;   // L6：这一段整段都是逆行
  vi.emerg = !pulling && c.pullGrace <= 0 && c.x > 3.5;
  vi.red = !pulling && c.redRun !== null;
  if (C.pinch && c.isPlayer && (pinchSlot(c) || c.sqz)) vi.emerg = vi.wrong = false;   // FIX7：只剩路肩能过的地方不算占道
  if (C.station && inStation(c.z) && c.x > 3.5) vi.emerg = false;   // FIX7：加油站里
  if (c.summit) vi.spd = vi.sev = vi.wrong = vi.emerg = vi.red = false;   // FIX7
  if (C.homeGate && G.fei && G.fei.done) vi.spd = vi.sev = vi.wrong = vi.emerg = vi.red = false;   // FIX8：拦完以后这一百米不算违章
  if (escortOn(G, c)) vi.spd = vi.sev = vi.wrong = vi.emerg = vi.red = false;   // L5：开道时不算违章
  var pts = 0, rate = 0, list = [], name = '', vkey = '';
  var table = { spd: [C.ptsSpeed, C.barSpeed], sev: [c.v > lim * C.megaRatio ? C.ptsMega : C.ptsSevere, C.barSevere], wrong: [C.ptsWrong, C.barWrong], emerg: [C.ptsEmerg, C.barEmerg], red: [C.ptsRed, C.barRed] };
  for (i = 0; i < VORDER.length; i++) {
    var k = VORDER[i];
    if (!vi[k]) continue;
    if (k === 'spd' && vi.sev) continue;
    list.push(VNAME[k]);
    c.times[k] += dt;
    if (table[k][0] > pts) { pts = table[k][0]; name = VNAME[k]; vkey = k; }
    if (table[k][1] > rate) rate = table[k][1];
  }
  if (c.cutT > 0) { c.cutT -= dt; list.push('加塞'); if (C.station.pts > pts) { pts = C.station.pts; name = '加塞'; vkey = 'cut'; } }   // FIX7
  if (vi.spd && vi.sev) c.times.spd += dt;
  c.vPts = pts; c.vName = name; c.vKey = vkey; c.vList = list;
  if (pts > 0) {
    c.bar = Math.min(100, c.bar + rate * dt); c.lawfulT = 0; c.comboT += dt; c.vioT += dt;
    if (c.v > C.rush.minV) c.heat = Math.min(C.rush.fullSec, c.heat + dt);   // 停着不动（比如停在对向车道里）不攒狂飙
    if (c.heat > c.heatMax) c.heatMax = c.heat;
    if (c.chase && c.chase.worst.pts < pts) c.chase.worst = { pts: pts, name: name, key: vkey };
  } else {
    c.bar = Math.max(0, c.bar - C.barDecay * dt); c.lawfulT += dt; c.vioT = 0;
    if (c.lawfulT > C.rush.grace) c.heat = Math.max(0, c.heat - C.rush.dropRate * dt);
    if (c.lawfulT > 3) c.comboT = 0;
  }
  if (!isFinite(c.z) || !isFinite(c.v) || !isFinite(c.x)) { c.z = c.zOk || 0; c.v = 0; c.x = c.lane; c.laneT = 1; G.watchdog = (G.watchdog || 0) + 1; }
  else c.zOk = c.z;
  // 终点
  if (C.summit && c.isPlayer && !c.summit && c.z >= C.summit.z) summitStart(G, c);   // FIX7
  if (C.summit && c.isPlayer ? c.summit && c.summit.end : (c.z >= C.trackLen && !C.homeGate /* FIX8 */) || c.stopEnd) {   // L8：finalStop.end
    c.finished = true; c.finishT = c.summit ? c.summit.stopT : G.t; /* FIX7：停稳那一刻算到 */ G.finishOrder.push(c.id); c.rank = G.finishOrder.length;
    note(G, c, 'finish', '到达终点，第 ' + c.rank + ' 名');
  }
}

/* ---------- 碰撞 ---------- */
var LWm = C.view.laneW;
function hz(len) { return len / 2 - C.hitShrinkZ; }
function hw(w) { return w / 2 - C.hitShrinkX; }
function sideWarn(G, ci) {   // MP：ci = 看哪个座位（不给就是 0 号，和以前一样）
  var p = G.cars[ci || 0], res = { left: false, right: false }, i, o;
  if (p.out || p.finished) return res;
  function chk(zo, xo, len) {
    var dx = xo - p.x;
    if (Math.abs(zo - p.z) >= (C.carLen + len) / 2 + C.warnMargin) return;
    if (dx < -0.55 && dx > -1.5 && p.x > 0.5) res.left = true;
    else if (dx > 0.55 && dx < 1.5 && p.x < 3.5) res.right = true;
  }
  for (i = 0; i < G.traf.length; i++) { o = G.traf[i]; if (Math.abs(o.z - p.z) < 20) chk(o.z, ox(o), o.len); }
  for (i = 0; i < G.cars.length; i++) { o = G.cars[i]; if (o !== p && !o.out && !o.finished) chk(o.z, o.x, C.carLen); }   // MP：跳过自己（原来从 1 开始跳过 0 号）
  return res;
}
function checkCollisions(G) {
  var cars = G.cars, i, j, a, b, o, dz, dx;
  for (i = 0; i < cars.length; i++) {
    a = cars[i];
    if (a.out || a.finished || a.invuln > 0) continue;
    for (j = 0; j < G.traf.length; j++) {
      o = G.traf[j];
      dz = o.z - a.z;
      if (o.tgt === a) continue;
      if ((a.sqz && o.pair) || a.summit) continue;   // FIX7：正从这两辆中间挤 / 山顶演出
      if (Math.abs(dz) >= (ai2() ? a2Sz(a, o) : hz(C.carLen) + hz(o.len))) continue;   // AI2：剧情对手按车身；玩家照旧（收过的盒子）
      if (Math.abs(a.x - ox(o)) * LWm >= (ai2() ? a2Sw(a, o) : hw(C.carW) + hw(o.wid))) continue;
      if (ai2() && !a2Abl('hit')) { if (a2Soft(a, o)) continue; a2Knock(a, o); }   // AI2：碰撞盒相交就算撞，不再看谁快、在前在后（下面那条只在关掉时用）
      else if (o.kind !== 'onc' && !(o.script && o.script.guide && a.isPlayer && Math.abs(a.x - ox(o)) >= 0.3) && (o.v >= a.v - 0.05 || (dz < 0 && Math.abs(a.x - ox(o)) < 0.3))) continue;
      crash(G, a, o.kind === 'onc', o.kind === 'onc' ? '对向车' : o.kind === 'broken' ? '故障车' : o.kind === 'police' ? '警车' : '慢车', o.pair);   // FIX7：o.pair 撞上并排大车掉指定的那样
      break;
    }
    if (a.invuln > 0) continue;
    for (j = 0; j < G.W.inters.length; j++) {
      var it = G.W.inters[j];
      if (a.z < it.z - 8 || a.z > it.z + C.intLen + 8) continue;
      var cc = crossCars(it, G.t, G.seed);
      for (var m = 0; m < cc.length; m++) {
        if (Math.abs(cc[m].x - a.x) * LWm < hz(C.crossLen) + hw(C.carW) && Math.abs(cc[m].zc - a.z) < hw(C.crossW) + hz(C.carLen)) { crash(G, a, false, '横向来车'); break; }
      }
      if (a.invuln > 0) break;
    }
  }
  for (i = 0; i < cars.length; i++) {
    for (j = i + 1; j < cars.length; j++) {
      a = cars[i]; b = cars[j];
      if (a.out || a.finished || b.out || b.finished || a.invuln > 0 || b.invuln > 0) continue;
      dz = b.z - a.z; dx = Math.abs(a.x - b.x);
      if (Math.abs(dz) >= (ai2() ? a2Sz(a, b) : 2 * hz(C.carLen)) || dx * LWm >= (ai2() ? a2Sw(a, b) : 2 * hw(C.carW))) continue;   // AI2
      if (dx < 0.3) {
        var rear = dz > 0 ? a : b, front = dz > 0 ? b : a;
        if (ai2() ? rear.v - front.v >= 1.5 : rear.v > front.v) crash(G, rear, false, '前车');   // AI2：叠上了就算，不看谁快
      } else if (a.laneT < 1 && b.laneT >= 1) crash(G, a, false, '擦碰');
      else if (b.laneT < 1 && a.laneT >= 1) crash(G, b, false, '擦碰');
      else { crash(G, a, false, '擦碰'); crash(G, b, false, '擦碰'); }
    }
  }
}

/* ---------- 堵车队伍：第一辆赛车靠近（还在画面之外）时才排满 ---------- */
function spawnJam(G, jm) {
  jm.made = true;
  var r = mulberry32(G.seed * 101 + jm.id * 7 + 3), L, z, i;
  G.traf = G.traf.filter(function (o) { return !(o.jf && !o.cop && o.z > jm.a - 15 && o.z < jm.b + 15); });
  for (L = 2; L <= 3; L++) {
    z = jm.a + r() * 5;
    while (z < jm.b) {
      var tk = r() < 0.1;
      G.traf.push(mkTraf({ kind: 'slow', lane: L, z0: z, v: 14, color: Math.floor(r() * 5), truck: tk, jf: true }));
      z += C.carLen + (tk ? C.truckExtra : 0) + C.jamGapMin + r() * (C.jamGapMax - C.jamGapMin);
    }
  }
  if (G.hgv) G.traf = G.traf.filter(function (o) {   // L4：大车已经开到这儿了：不在它身上排车（不改随机数）
    return !(o.jf && !o.cop && o.z > jm.a - 15 && o.z < jm.b + 15 && G.traf.some(function (t) { return t.script && t.script.guide && (t.script.guide.st === 'run' || t.script.guide.st === 'exit') && Math.abs(t.z - o.z) < (t.len + o.len) / 2 + 12 && Math.abs(t.x - o.x) < 0.95; }));
  });
  for (i = 0; i < C.jamCrawlers; i++) {
    var zc = jm.a + (0.15 + 0.7 * r()) * (jm.b - jm.a);
    if (empAt(G.W, zc) && empAt(G.W, zc + 60)) G.traf.push(mkTraf({ kind: 'slow', lane: 4, z0: zc, v: 14, color: Math.floor(r() * 5), truck: false, jf: true }));
  }
}

/* ---------- 关卡可选：「到了才开始数」的红灯（C.interOpt[i].hold） ---------- */
// 玩家车开到 hold.z 之前，每一步都把 offset 改成「此刻是红灯、还剩 hold.left 秒」（灯停在这个数上）；开到 hold.z 那一步以后不再改，正常倒数。
function holdLights(G) {
  var p = G.cars[0];
  for (var i = 0; i < G.W.inters.length; i++) {
    var it = G.W.inters[i], h = it.hold;
    if (h && h.fired !== null && h.mul && p.v < 0.3 && p.z < it.z && it.z - p.z < 40 && lightState(it, G.t).phase === 'r') { it.offset += (h.mul - 1) * C.dt; G.redWait = (G.redWait || 0) + C.dt; }   // FIX8：hold.mul：停在灯前时红灯走得快几倍
    if (!h || h.fired !== null) continue;
    it.offset = ((it.cycle - h.left - G.t) % it.cycle + it.cycle) % it.cycle;
    if (p.z >= h.z) { h.fired = G.t; note(G, p, 'holdgo', '', { inter: it.id, left: h.left }); }
  }
}
/* ---------- 关卡可选：关卡指定的同向车（C.scriptTraf）：玩家跟够了 / 超过去了就拐出路面 ---------- */
// L4：带路的大车 scriptTraf[i].guide = { go, v, vFar, near, far, brakeV, brakeDur, brakes: [米...], jitter, exit }
//   停在路边（x = 5.2），玩家开到 go 就冲上路；车速 v，玩家落后超过 far 米时只开 vFar；前面有慢车就换道（1、2、3 道里挑最空的）；
//   开到每个 brakes 位置（按种子前后挪 jitter 米）急刹到 brakeV、停留 brakeDur 秒；开到 exit 往右拐走。事件 guidego / guideon / guidelost / guidebrake / guideexit
function mkGuide(G, g) {
  return { cfg: g, st: 'park', ln: 3, brk: g.brakes.map(function (z, k) { return z + (hash01(G.seed, k, 777) * 2 - 1) * g.jitter; }), bi: 0, brT: 0, braking: false, onT: 0, on: false, followT: 0, passT: 0, sig: 0 };
}
function guideFree(G, o, L, fwd) {   // 大车在 L 道前方还有多少秒的空
  var best = 99, j, q, dz, gap;
  for (j = 0; j < G.traf.length; j++) {
    q = G.traf[j]; if (q === o || q.cop || q.lane !== L) continue;
    dz = q.z - o.z; gap = (o.len + q.len) / 2 + 2;
    if (Math.abs(dz) < gap) return 0;
    if (dz < 0 || dz > fwd) continue;
    if (o.v - q.v > 0.2) best = Math.min(best, (dz - gap) / (o.v - q.v));
  }
  for (j = 0; j < G.cars.length; j++) { q = G.cars[j]; if (q.out || q.finished) continue; if (Math.abs(q.x - L) < 0.8 && q.z - o.z < (o.len + C.carLen) / 2 + 2 && q.z - o.z > -(o.len + C.carLen) / 2 - 1) return 0; }
  return best;
}
// 往 xT 那边挪会不会碰到别的车（看现在和之后 hor 秒内，按各自现在的速度推；自己道里前面的车只看 0.5 秒）
function hgvClear(G, o, xT, hor) {
  var lo = Math.min(o.x, xT), hi = Math.max(o.x, xT), j, q, n, all = G.traf.length + 1;
  for (j = 0; j < all; j++) {
    q = j < G.traf.length ? G.traf[j] : G.cars[0];
    if (q === o || q.z < -1000 || (j === all - 1 && (q.out || q.finished))) continue;
    var dz = q.z - o.z; if (Math.abs(dz) > 130) continue;
    var ql = q.len || C.carLen, w = (o.wid + (q.wid || C.carW)) / 2 / C.view.laneW + 0.05, qx = q.x;
    if (qx < lo - w || qx > hi + w) continue;
    var same = Math.abs(qx - o.x) < w, m = (o.len + ql) / 2 + 1.5, T = same ? Math.min(hor, 0.5) : hor;
    if (same && dz < 0 && q.v <= o.v + 0.5) continue;   // 正后方、没追上来的不管
    for (n = 0; n <= 5; n++) { var t = T * n / 5; if (Math.abs(dz + (q.v - o.v) * t) < m) return false; }
  }
  return true;
}
function hgvStep(G, o, s, p) {
  var D = s.guide, g = D.cfg, dt = C.dt, i, q, dz, tv, gapP = o.z - p.z;
  if (D.st === 'park') {   // 停在路边：玩家开到 go、右道有空了才冲出来
    o.v = 0; o.x = 5.2; o.lane = 5;
    if (p.z >= g.go && hgvClear(G, o, 3, 2)) { D.st = 'run'; D.ln = 3; note(G, p, 'guidego', '', { id: s.id }); }
    return;
  }
  if (D.st === 'gone') return;
  if (D.st === 'exit') {
    o.v = Math.max(7, o.v - 5 * dt);
    for (i = 0, tv = 99; i < G.traf.length; i++) {   // 边拐边看着前面（应急车道里可能有车）
      q = G.traf[i]; dz = q.z - o.z; if (q === o || dz <= 0 || dz > 40 || q.x > 5.6 || Math.abs(q.x - o.x) > 0.95) continue;
      tv = Math.min(tv, Math.sqrt(q.v * q.v * (q.v > 0 ? 1 : 0) + 2 * 6 * Math.max(0, dz - (o.len + q.len) / 2 - 2)));
    }
    if (tv < o.v) o.v = Math.max(tv, o.v - 14 * dt);
    if (hgvClear(G, o, o.x + 0.6, 0.3)) o.x += 2.2 * dt; else if (tv > 4) o.v = Math.max(4, o.v - 8 * dt);
    o.lane = o.x > 4.5 ? 5 : Math.round(o.x);
    if (o.x >= 5.9) { D.st = 'gone'; s.gone = true; o.v = 0; o.z = -1e5; }   // 5.9：还没碰到辅路上并排的车
    return;
  }
  tv = gapP > g.far ? g.vFar : g.v;
  D.braking = false;
  // 到了指定的位置：急刹
  if (D.bi < D.brk.length && o.z >= D.brk[D.bi]) { D.bi++; D.brT = g.brakeDur; note(G, p, 'guidebrake', '', { id: s.id, n: D.bi, gap: Math.round(gapP) }); }
  if (D.brT > 0) { D.brT -= dt; tv = g.brakeV; }
  // 换道：目标道前面更空，而且挪过去的一路上不碰别的车
  var leaving = o.z >= g.exit - 130, cur = guideFree(G, o, D.ln, 160), alt, k, best = cur, bl = D.ln, opts = [3, 2, 1];
  if (Math.abs(o.x - D.ln) < 0.05 && D.brT <= 0) {
    if (leaving) { if (D.ln < 3 && hgvClear(G, o, D.ln + 1, 1)) { D.ln0 = D.ln; D.ln++; bl = D.ln; } }
    else if (cur < 2.6 || D.ln === 1) for (k = 0; k < 3; k++) {
      if (Math.abs(opts[k] - D.ln) !== 1) continue;
      alt = guideFree(G, o, opts[k], opts[k] === 1 ? 260 : 160);
      if (opts[k] === 1 && alt < 4.5) continue;
      if (!hgvClear(G, o, opts[k], 1.2)) continue;
      if (opts[k] === 2 && D.ln === 1 && alt > 1.2 && cur < 99) alt += 20;   // 在对向车道里：能回就回
      if (D.ln === 1 && opts[k] === 2 && alt > 2.6) alt += 50;
      if (alt > best + 0.6) { best = alt; bl = opts[k]; }
    }
    if (bl !== D.ln) { D.ln0 = D.ln; D.ln = bl; D.sig = 1; }
  }
  // 挪：下一小段会碰到别的车就先不挪（还没挪到一半就退回原来的道）
  if (Math.abs(D.ln - o.x) > 0.001) {
    if (hgvClear(G, o, o.x + clamp(D.ln - o.x, -0.5, 0.5), 0.35)) o.x += clamp(D.ln - o.x, -2.4 * dt, 2.4 * dt);
    else { tv = Math.min(tv, 9); if (D.ln0 !== undefined && Math.abs(D.ln - o.x) > 0.5 && Math.abs(D.ln - D.ln0) === 1 && hgvClear(G, o, D.ln0, 0.35)) { k = D.ln; D.ln = D.ln0; D.ln0 = k; } }
  }
  o.lane = Math.round(o.x);
  // 前面躲不开：跟着前车（同向车、开上路的警车）；在对向车道里迎面有车：刹车
  for (i = 0; i < G.traf.length; i++) {
    q = G.traf[i]; if (q === o || q.z < -1000) continue;
    if (q.cop && q.x > 4.6) continue;
    if (Math.abs(q.x - o.x) > 0.8 && Math.abs(q.x - D.ln) > 0.6) continue;
    dz = q.z - o.z;
    if (q.kind === 'onc') { if (o.x < 1.6 && dz > 0 && dz < 55) tv = Math.min(tv, 5); continue; }
    if (dz < -(o.len + q.len) / 2 || dz > 60) continue;
    if (q.cop && dz < 0) { if (Math.abs(q.x - o.x) < 0.6) tv = Math.min(tv, Math.max(0, q.v - 3)); continue; }
    var fr = Math.max(0, dz - (o.len + q.len) / 2 - 3);
    tv = Math.min(tv, Math.sqrt(q.v * q.v + 2 * 8 * fr) - (fr <= 0 ? 2 : 0));
  }
  if (!p.out && !p.finished && Math.abs(p.x - o.x) < 0.62 && gapP < 0 && gapP > -60) {   // 玩家插到它前面
    var fp = Math.max(0, -gapP - (o.len + C.carLen) / 2 - 2);
    tv = Math.min(tv, Math.sqrt(p.v * p.v + 2 * 9 * fp) - (fp <= 0 ? 2 : 0));
  }
  if (tv < 0) tv = 0;
  if (leaving) {   // 要拐了：先收速；右边一直没空就再慢一点等空当
    tv = Math.min(tv, D.ln < 3 || o.z >= g.exit ? Math.max(3, 12 - (D.lvT || 0) * 2.5) : 14);
    D.lvT = D.ln < 3 || o.z >= g.exit ? (D.lvT || 0) + dt : 0;
  }
  if (tv < o.v - 1.5) D.braking = true;
  o.v += clamp(tv - o.v, -13 * dt, 5 * dt); if (o.v < 0) o.v = 0;
  if (o.z >= g.exit && D.ln === 3 && Math.abs(o.x - 3) < 0.05 && D.brT <= 0 && hgvClear(G, o, 5.2, 0.8)) { D.st = 'exit'; D.exitT = G.t; note(G, p, 'guideexit', '', { id: s.id, gap: Math.round(gapP), follow: +D.followT.toFixed(1) }); return; }
  // 跟着它（在它后面 near 米内）的秒数
  var on = gapP > 0 && gapP < g.near && !p.out;
  if (on) { D.onT += dt; D.followT += dt; if (!D.on && D.onT > 1.5) { D.on = true; note(G, p, 'guideon', '', { id: s.id }); } }
  else { D.onT = 0; if (D.on && (gapP > g.near + 25 || gapP < -20)) { D.on = false; note(G, p, 'guidelost', '', { id: s.id, gap: Math.round(gapP) }); } }
}
// L4：开上路的警车也不从大车身上穿过去：会叠上就先不横着挪，还叠就跟在后面
function hgvCops(G, before) {
  for (var i = 0; i < G.cops.length; i++) {
    var u = G.cops[i], b = before[i]; if (u.st === 'idle') continue;
    for (var j = 0; j < G.traf.length; j++) {
      var t = G.traf[j]; if (!t.script || !t.script.guide || t.z < -1000) continue;
      var over = function (x, z) { return Math.abs(z - t.z) < (t.len + u.len) / 2 - 0.2 && Math.abs(x - t.x) * C.view.laneW < (t.wid + u.wid) / 2; };
      if (!over(u.x, u.z)) continue;
      if (!over(b.x, u.z)) u.x = b.x;
      else if (b.z <= t.z) { u.z = Math.max(b.z, Math.min(u.z, t.z - (t.len + u.len) / 2)); u.v = Math.min(u.v, t.v); }
    }
  }
}
// L4：别的车对大车的反应。同向慢车：跟在它（和它后面被压住的车）后面不撞上去；对向车：它占着道迎面来就减速、往里道躲，过去以后回来
function hgvTraffic(G) {
  var i, j, o, q, dz, list = [], T = [];
  for (i = 0; i < G.traf.length; i++) { o = G.traf[i]; if (o.capV !== undefined) o.capV = undefined; if (o.script && o.script.guide && (o.script.guide.st === 'run' || o.script.guide.st === 'exit')) T.push(o); }
  for (i = 0; i < G.traf.length; i++) {
    o = G.traf[i]; if (o.kind !== 'onc' || o.v0 === undefined) continue;   // 躲过的对向车：回到自己的道和车速
    var busy = false; for (j = 0; j < T.length; j++) if (T[j].x < 1.7 && o.z > T[j].z - 14 && o.z - T[j].z < 90) busy = true;
    if (!busy) { o.x += clamp(o.lane - o.x, -0.8 * C.dt, 0.8 * C.dt); o.v = Math.max(o.v0, o.v - 4 * C.dt); if (o.x === o.lane && o.v === o.v0) o.v0 = undefined; }
  }
  if (!T.length) return;
  for (j = 0; j < T.length; j++) {
    var g = T[j];
    for (i = 0; i < G.traf.length; i++) {
      o = G.traf[i]; if (o === g || o.z < -1000) continue;
      dz = o.z - g.z;
      if (o.kind === 'onc') {
        if (g.x < 1.7 && dz > -10 && dz < 90 && o.lane === 1) {
          if (o.v0 === undefined) o.v0 = o.v;
          var room = true;
          for (var m = 0; m < G.traf.length; m++) { q = G.traf[m]; if (q !== o && q.kind === 'onc' && q.lane === 0 && Math.abs(q.z - o.z) < 14) room = false; }
          if (room) o.x = Math.max(0, o.x - 1.3 * C.dt);
          o.v = Math.min(room ? -5 : 0, o.v + 10 * C.dt);
        }
      } else if (o.jf && !o.cop && dz < 2 && dz > -120 && list.indexOf(o) < 0) list.push(o);
    }
  }
  list.sort(function (a, b) { return b.z - a.z; });
  for (i = 0; i < list.length; i++) {
    o = list[i];
    var base = inJam(G.W, o.z) ? C.jamSpeed : slowAt(o.z), cap = base;
    for (j = 0; j < T.length; j++) { q = T[j]; dz = q.z - o.z; if (dz <= 0 || Math.abs(q.x - o.x) * C.view.laneW > (q.wid + o.wid) / 2 + 0.1) continue; cap = Math.min(cap, Math.sqrt(q.v * q.v + 2 * 7 * Math.max(0, dz - (q.len + o.len) / 2 - 1.5))); if (dz < (q.len + o.len) / 2 + 1) cap = Math.min(cap, Math.max(0, q.v - 2)); }
    for (j = 0; j < i; j++) { q = list[j]; if (q.capV === undefined) continue; dz = q.z - o.z; if (dz <= 0 || Math.abs(q.x - o.x) > 0.5) continue; cap = Math.min(cap, Math.sqrt(q.capV * q.capV + 2 * 7 * Math.max(0, dz - (q.len + o.len) / 2 - 1.5))); }
    if (cap < base - 0.01) o.capV = cap;
  }
}
// L4：并排的车 scriptTraf[i].pace = { x, off, sway }：隔着护栏走在辅路上（x 在路外，撞不到），车速跟着玩家变
function paceStep(G, o, s, p) {
  var tz = p.z + s.pace.off + Math.sin(G.t * 0.35) * s.pace.sway;
  o.v = Math.max(0, p.v + clamp((tz - o.z) * 0.8, -6, 6));
}
function scriptStep(G) {
  var p = G.cars[0], dt = C.dt;
  for (var i = 0; i < G.traf.length; i++) {
    var o = G.traf[i], s = o.script;
    if (s && s.guide && !s.gone) { hgvStep(G, o, s, p); continue; }   // L4
    if (s && s.pace) { paceStep(G, o, s, p); continue; }                // L4
    if (s && s.spawn && !s.spawned && !o.cop) { if (p.z >= s.spawn.at) { o.z = p.z + s.spawn.ahead; s.spawned = true; if (ai2()) for (var sk = 0; sk < 40 && !a2Spot(G, o); sk++) o.z += 4; /* AI2：要放的地方有车就再往前找空位 */ } else { o.z = -1e5; continue; } }
    if (!s || !s.leave || s.gone || o.cop) continue;
    var L = s.leave, dz = o.z - p.z;
    if (!s.why) {
      if (!p.out && !p.finished && dz > 0 && dz < (L.near || 35) && p.x >= 1.5) s.waitT += dt;
      if (s.waitT >= L.behind) s.why = 'waited';
      else if (p.z > o.z + (L.ahead || 15)) s.why = 'passed';
      else if (L.maxZ && o.z >= L.maxZ) s.why = 'maxZ';
      if (s.why) {   // 选拐弯的地方：下一个 turns（离现在至少 4 米），没有就原地拐
        s.turnZ = o.z + 4;
        if (L.turns) for (var k = 0; k < L.turns.length; k++) if (L.turns[k] >= o.z + 4) { s.turnZ = L.turns[k]; break; }
        s.turnZ += L.delay || 0;
        note(G, p, 'scriptleave', '', { id: s.id, why: s.why, waited: +s.waitT.toFixed(2), turnZ: Math.round(s.turnZ) });
      }
    }
    if (s.why && o.z >= s.turnZ && !(ai2() && s.t0 === null && !a2Shoulder(G, o, 45))) {   // AI2：路边停着车就再往前开一段再拐
      if (s.t0 === null) s.t0 = G.t;
      o.v = Math.max(L.v || 3, o.v - 4 * dt);
      var lx = Math.min(L.x || 5.6, o.x + (L.rate || 2) * dt);
      if (ai2() && o.x < 4.3 && lx > 3.6 && !a2Shoulder(G, o, 20)) lx = o.x;   // AI2：前面路边停着车，先不往路边拐
      if (!ai2() || a2Free(G, o, lx, o.z)) o.x = lx;   // AI2：拐走前看旁边有没有车
      if (ai2() && (lx = a2Lead(o, o.x, null, 40))) o.v = Math.min(o.v, Math.sqrt(lx.v * lx.v + 2 * 7 * Math.max(0, lx.gap - 1)));   // AI2：拐的时候也看前面的车
      o.lane = o.x > 4.5 ? 5 : Math.round(o.x);
      if (o.x >= (L.x || 5.6)) { s.gone = true; o.v = 0; o.z = -1e5; note(G, p, 'scriptgone', '', { id: s.id }); }
    }
  }
}

/* ---------- FIX7 关卡可选：窄处（C.pinch）、油（C.fuel）、加油站（C.station）、零件挡警车（C.debris）、山顶散架（C.summit），说明见 config.js 末尾 ---------- */
function pinchEnd(P) { return P.z + P.len; }
function pinchNear(z, d) { for (var i = 0; i < C.pinch.length; i++) if (z > C.pinch[i].z - d && z < pinchEnd(C.pinch[i]) + d) return true; return false; }
function stationNear(z, d) { return !!C.station && z > C.station.a - d && z < C.station.b + d; }
function inStation(z) { return !!C.station && z >= C.station.a && z < C.station.b; }
function fuelRate(c) { return Math.max(C.fuel.min, 1 - C.fuel.per * (c.parts || 0)); }   // 开一米耗多少「完整的车开一米」的油
function slopeK(c) { for (var i = 0; i < C.pinch.length; i++) { var P = C.pinch[i]; if (P.kind === 'slope' && c.z >= P.z && c.z < pinchEnd(P)) return P.topK; } return 1; }
function pinchSlot(c) {   // 正在口子里（前后留一段进出）
  for (var i = 0; i < C.pinch.length; i++) { var P = C.pinch[i]; if (P.slot && c.z > P.z - 140 && c.z < pinchEnd(P) + 60 && P.slot.indexOf(c.lane) >= 0) return true; }
  return false;
}
function pinchInit(G) { G.pinch = C.pinch.map(function (P) { return { id: P.id, P: P, res: null, made: false, hold: 0, pair: null, big: [] }; }); }
function scrape(G, c, q) {   // 剐一下：掉指定的那样（已经没了就掉下一样），慢一点，不打滑
  if (q.hit) return;
  q.hit = true; q.res = 'scrape';
  c.v *= q.P.keepV || 0.88; c.scrapes = (c.scrapes || 0) + 1;
  dropPart(G, c, 'scrape', q.P.part);
  note(G, c, 'scrape', '', { id: q.id, part: q.P.part, v: c.v });
}
// 车流：堵住的道上的车从口子里过；并排大车后面的车跟着；玩家快到了才放对面那几辆
var PINCH_Z = 90;   // POST7
function pinchTraf(G) {
  var p = G.cars[0], i, j, k, o, u, q, P, d;
  for (i = 0; i < G.pinch.length; i++) {
    q = G.pinch[i]; P = q.P;
    if (!q.made && p.z > P.z - P.ahead && !p.out && !p.finished) {
      q.made = true;
      if (P.onc) {   // 第一辆和玩家差不多同时到，之后隔 gap 米一辆
        var z = P.z + P.ahead / 22 * P.onc.v + 20;
        for (k = 0; k < P.onc.n; k++) {
          for (j = 0; j < G.traf.length; j++) { u = G.traf[j]; if (u.kind === 'onc' && u.lane === 1 && Math.abs(u.z - z) < 14) { z = u.z + 16; j = -1; } }   // POST7：别放进已经在那儿的对向车里
          u = mkTraf({ kind: 'onc', lane: 1, z0: z, v: -P.onc.v, color: Math.floor(hash01(G.seed, i * 20 + k, 71) * 5), truck: !!P.onc.truck, jf: false });
          G.traf.push(u); q.big.push(u);
          z += u.len + P.onc.gap[0] + hash01(G.seed, i * 20 + k, 72) * (P.onc.gap[1] - P.onc.gap[0]);
        }
      }
      if (P.kind === 'pair') {
        G.traf = G.traf.filter(function (t) { return !(t.jf && !t.cop && t.kind === 'slow' && Math.abs(t.z - P.z) < 40); });
        q.pair = [2, 3].map(function (L) { var t = mkTraf({ kind: 'slow', lane: L, z0: P.z, v: P.v, color: L, truck: true, jf: false }); t.pair = P.part; G.traf.push(t); return t; });
      }
    }
    if (q.pair) for (k = 0; k < q.pair.length; k++) {   // 开到头靠边让开
      u = q.pair[k]; if (u.z < -1000) continue;
      if (u.z > pinchEnd(P) && !G.traf.some(function (t) { return t !== u && t.z > -1000 && t.kind !== 'onc' && ox(t) > u.x && (ox(t) - u.x) * LWm < (t.wid + u.wid) / 2 + 0.35 && Math.abs(t.z - u.z) < (t.len + u.len) / 2 + 2; })) /* POST7：右边有车身（路肩上的警车）就先不靠 */ { u.x += 1.5 * C.dt; u.lane = Math.round(u.x); if (u.x > 6) { u.z = -1e5; u.v = 0; } }
    }
  }
  // POST7：拉链式并道。口子前 PINCH_Z 米起，所有车不分车道按前后排成一串，各跟住前一辆（隔开了才并，不并排挤着斜停）
  var seq = G.traf.filter(function (t) { return t.kind === 'slow' && !t.cop && !t.script && !t.pair && !t.gq && t.z > -1000; }).sort(function (x, y) { return (x.pq || 1e9) - (y.pq || 1e9) || y.z - x.z || x.lane - y.lane; });   // 先到先走：pq = 到口子前的号
  var prev = [];   // 每个窄处：这一串里刚排过的那辆
  for (i = 0; i < seq.length; i++) {
    o = seq[i];
    var cap = 99, to = null, gap;
    for (j = 0; j < G.pinch.length; j++) {
      q = G.pinch[j]; P = q.P;
      if (o.pq && o.pqj === j && o.z >= pinchEnd(P) + 8) o.pq = 0;
      if (P.slot && (o.z > P.z - PINCH_Z || (o.pq && o.pqj === j)) && o.z < pinchEnd(P) + 8) {
        if (!o.pq) { o.pq = G.pinchN = (G.pinchN || 0) + 1; o.pqj = j; }
        if (P.slot.indexOf(o.lane) < 0 || o.pin) { to = P.slot[0]; o.pin = o.pin || o.lane; }
        u = prev[j];
        if (u && u.z + u.len / 2 + 1 < o.z - o.len / 2) { k = o.pq; o.pq = u.pq; u.pq = k; }   // 号在后面、人已经整辆开到前面了：换号，不回头等
        else {
          if (u && !(u.z < o.z - 1 && (u.v < 0.3 || Math.abs(ox(u) - o.x) < 0.9))) { gap = u.z - o.z - (o.len + u.len) / 2; cap = Math.min(cap, Math.max(0, u.v + (gap - 3 - 0.25 * u.v) * 0.8)); }
          prev[j] = o;
        }
      }
      u = prev[j]; d = P.z - PINCH_Z - o.z;
      if (P.slot && u && !o.pq && d >= 0 && d < 40 && u.v < 4 && u.z < P.z - PINCH_Z + 25) cap = Math.min(cap, Math.sqrt(16 + 10 * d));   // POST7：前面排着队，空着的车道上来的也先慢下来，不冲到队前面去
      if (q.pair) for (k = 0; k < 2; k++) { u = q.pair[k]; d = u.z - o.z; if (u.lane === o.lane && d > 0 && d < 45) cap = Math.min(cap, d < 14 ? P.v - 1 : P.v + (d - 14) * 0.3); }
    }
    if (o.pin && to === null) { to = o.pin; if (Math.abs(o.x - to) < 0.05) { o.x = o.lane = to; o.pin = 0; to = null; } }
    if (to !== null) {
      var clear = true;   // 旁边有赛车就先不并；前面有赛车就跟着
      for (k = 0; k < G.cars.length; k++) {
        u = G.cars[k]; if (u.out || u.finished) continue;
        d = u.z - o.z;
        if (d > 0 && d < 20 && Math.abs(u.x - o.x) < 0.9) cap = Math.min(cap, Math.max(0, u.v + (d - (o.len + C.carLen) / 2 - 2) * 0.5));
        if (Math.abs(d) < (o.len + C.carLen) / 2 + 3 && Math.abs(u.x - to) < 0.9) clear = false;
      }
      if (!clear) cap = Math.min(cap, 3);
      if (Math.abs(o.x - to) > 0.01) {
        for (k = 0; k < G.traf.length && clear; k++) {   // 横着要经过的地方有车身就不动，等错开
          u = G.traf[k]; if (u === o || u.kind === 'onc' || u.z < -1000 || ox(u) > 5) continue;
          if (Math.abs(u.z - o.z) < (o.len + u.len) / 2 + 1.5 + (u.z < o.z ? Math.max(0, u.v - o.v) * 0.7 : 0) && (ox(u) - o.x) * (to - o.x) > 0 && Math.abs(ox(u) - o.x) < Math.abs(to - o.x) + 0.85) clear = false;
        }
        if (clear) { o.x += clamp(to - o.x, -2.5 * C.dt, 2.5 * C.dt); o.lane = Math.round(o.x); }
      }
    }
    if (cap < 99 && o.pqv !== undefined) cap = Math.max(cap, o.pqv - 9 * C.dt);   // POST7：减速有限度，后车跟得上
    if (cap < o.v) { o.z -= (o.v - cap) * C.dt; o.v = cap; if (o.a2) { o.a2.hold = 1; o.a2.v = cap; } }   // 这一步已经按 o.v 走过了，退回多走的
    o.pqv = o.v;
  }
}
// 车走完以后：判这一下是剐（scrape）、撞（crash）、绕开（other，走了对向车道）、还是毫发无伤（clean）
function pinchStep(G) {
  var c = G.cars[0], i, q, P, u, L = Math.round(c.x), front = c.z + C.carLen / 2, rear = c.z - C.carLen / 2;
  if (c.out || c.finished || c.summit) return;
  for (i = 0; i < G.pinch.length; i++) {
    q = G.pinch[i]; P = q.P;
    if (q.done) continue;
    var inside = front > P.z && rear < pinchEnd(P);
    if (P.kind === 'bar') {
      if (front > P.z) { if (c.lost[P.part]) q.res = 'clean'; else scrape(G, c, q); q.done = true; }
    } else if (P.kind === 'slope') {
      if (inside && !q.hit && !c.lost[P.part]) {
        if (c.bot ? c.cmd.cap !== undefined && c.cmd.cap < c.v - 1 : (c.inp || G.input).brake) q.hold += C.dt;
        if (q.hold > P.hold) scrape(G, c, q);
      }
    } else if (P.kind === 'pair') {
      if (c.sqz === q.id) {   // 正在挤：过了车头回到 3 道
        c.v = Math.min(c.v, P.v + P.over);
        if (q.pair.every(function (t) { return t.z < -1000 || rear > t.z + t.len / 2 + 0.5; })) { c.sqz = null; c.laneFrom = c.x; c.lane = 3; c.laneT = 0; q.done = true; }
      } else if (q.pair && (c.lane === 2 || c.lane === 3) && c.laneT >= 1 && c.slide <= 0 && c.pull <= 0 && (c.bot ? c.cmd.gas : (c.inp || G.input).gas)) {
        u = q.pair[c.lane - 2];
        var gap = u.z - u.len / 2 - front;
        if (u.z > -1000 && gap > -1 && gap < 2.5 && c.v > u.v) { c.sqz = q.id; scrape(G, c, q); }
      }
      if (q.pair && !c.sqz && !q.done && q.pair.every(function (t) { return t.z < -1000 || rear > t.z + 8; })) { if (!q.hit) q.res = c.x < 1.5 ? 'other' : 'clean'; q.done = true; }
    } else {
      if (inside && P.block.indexOf(L) >= 0 && c.invuln <= 0) {
        q.res = 'crash'; q.hit = true;
        crash(G, c, false, P.name, P.part);
        c.laneFrom = c.x; c.lane = P.slot[0]; c.laneT = 0;
      }
      var tight = P.kind !== 'bridge' || q.big.some(function (t) { return Math.abs(t.z - c.z) < (t.len + C.carLen) / 2; });
      if (inside && tight && P.slot.indexOf(L) >= 0 && c.v > (P.safe || 5.5) && c.invuln <= 0) scrape(G, c, q);
    }
    if (!q.done && P.kind !== 'pair' && rear > pinchEnd(P)) q.done = true;
    if (q.done) { if (!q.res) q.res = P.block && c.x < 1.5 ? 'other' : 'clean'; note(G, c, 'pinch', '', { id: q.id, res: q.res }); }
  }
}
/* 机器人：快到窄处先换到口子那条道；「稳的」慢到 safe 挪过去，其余照踩。油不够的（不含莽的、狂飙）进站排队 */
function pinchBot(G, c, cmd) {
  if (!c.isPlayer) return false;
  var B = c.bot, P = B.P, S = C.station, i, q, K;
  if (S && c.z > S.a - 40 && c.z < S.b) {
    if (B.fuelGo === undefined) B.fuelGo = c.fuel / fuelRate(c) < C.trackLen - c.z;   /* POST7 */
    if (c.lane >= 4 && c.stIn && c.z < S.b) { cmd.cap = undefined; cmd.gas = false; return true; }
    if (B.fuelGo && inStation(c.z) && c.z < S.pump - 25 && !c.stDone) {
      cmd.gas = false; cmd.cap = Math.min(cmd.cap === undefined ? 99 : cmd.cap, 8);
      if (c.laneT >= 1 && c.lane < 4 && c.slide <= 0 && fits(G, c, c.lane + 1)) cmd.change = 1;
      return true;
    }
  }
  for (i = 0; i < G.pinch.length; i++) {
    q = G.pinch[i]; K = q.P;
    if (q.done || c.z < K.z - 120 || c.z > pinchEnd(K) + 5 || K.kind === 'bar' || K.kind === 'slope') continue;
    var ram = P.brain !== 'never';
    if (K.kind === 'pair') {
      if (c.sqz) { cmd.cap = undefined; return true; }
      if (q.pair && ram && c.lane >= 2 && q.pair.some(function (t) { return t.lane === c.lane && t.z > c.z && t.z - c.z < 40; })) { cmd.cap = undefined; cmd.gas = true; return true; }
      continue;
    }
    if (!ram && c.z > K.z - 45) cmd.cap = Math.min(cmd.cap === undefined ? 99 : cmd.cap, (K.safe || 5.5) - 0.3);
    if (c.lane <= 1) return false;
    if (K.slot.indexOf(c.lane) < 0 && c.laneT >= 1 && c.slide <= 0) {
      var tl = c.lane + (K.slot[0] > c.lane ? 1 : -1);
      if ((tl !== 4 || empAt(G.W, c.z + 30)) && fits(G, c, tl)) { cmd.change = tl - c.lane; B.lastCh = G.tick; }
    }
    return true;
  }
  return false;
}
/* 加油站：两条队（道 4、5），一辆一辆加；玩家停到泵前加；从队中间插进去 = 加塞 */
function stationInit(G) {
  var S = C.station, r = mulberry32(G.seed * 733 + 29);
  G.station = { res: null, svc: 0 };
  S.lanes.forEach(function (L) {
    var n = S.n[0] + Math.floor(r() * (S.n[1] - S.n[0] + 1)), z = S.pump;
    for (var k = 0; k < n; k++) {
      var u = mkTraf({ kind: 'slow', lane: L, z0: z, v: 0, color: Math.floor(r() * 5), truck: false, jf: false });
      u.gq = { svc: S.svc[0] + r() * (S.svc[1] - S.svc[0]), done: false, t: 0 };
      G.traf.push(u);
      z -= u.len + (k === 0 ? S.slot : S.gap);   // 头一辆后面空着一格：加塞的地方
    }
  });
}
function stationLead(G, me, L, z) {
  var best = 999, v = 0, o, i, g;
  for (i = 0; i < G.traf.length; i++) {
    o = G.traf[i]; if (o === me || o.kind !== 'slow' || Math.round(ox(o)) !== L || o.z <= z) continue;
    g = o.z - z - (C.carLen + o.len) / 2; if (g < best) { best = g; v = o.v; }
  }
  return [best, v];
}
function stationStep(G) {
  var S = C.station, p = G.cars[0], i, o, ld, d, tv;
  for (i = 0; i < G.traf.length; i++) {
    o = G.traf[i]; if (!o.gq || o.z < -1000) continue;
    if (o.gq.done) {   // POST7：加完油开出去：跟住前面的；往右拐之前看右边有没有车身，按真实车身留余量
      var cap = 9, side = o.z > S.pump + S.isle[1];
      for (var m = 0; m < G.traf.length; m++) {
        var w = G.traf[m]; if (w === o || w.z < -1000 || w.kind === 'onc') continue;
        var gz = Math.abs(w.z - o.z) - (o.len + w.len) / 2, dxx = ox(w) - o.x;
        if (w.z > o.z && Math.abs(dxx) * LWm < (o.wid + w.wid) / 2 + 0.25) cap = Math.min(cap, Math.max(0, w.v + (gz - 1.2) * 1.5));
        if (dxx > 0 && gz < 1 && dxx * LWm < (o.wid + w.wid) / 2 + 0.35) side = false;
      }
      o.v = Math.max(0, Math.min(cap, o.v + 3 * C.dt)); if (side && o.v > 0.5) o.x += 1.6 * C.dt; /* 先开出泵岛再往右拐出去 */ if (o.x > 7.5 || o.z > S.b + 10) { o.z = -1e5; o.v = 0; }
      continue;
    }
    ld = stationLead(G, o, o.lane, o.z); d = S.pump - o.z;
    var rk = 0; for (var j = 0; j < G.traf.length; j++) { var q = G.traf[j]; if (q.gq && !q.gq.done && q !== o && q.lane === o.lane && q.z > o.z) rk++; }   // 前面还有几辆：排第二的始终给头一辆留一个车位（加塞的空当）
    if (!p.out && Math.round(p.x) === o.lane && p.z > o.z && p.z - o.z - C.carLen < ld[0]) ld = [p.z - o.z - C.carLen, p.v];
    tv = p.z < S.a - 140 ? 0 : Math.min(5, Math.sqrt(6 * Math.max(0, d)), ld[0] < (rk === 1 ? S.slot : S.gap) ? 0 : ld[1] + Math.sqrt(6 * (ld[0] - (rk === 1 ? S.slot : S.gap))));   // 玩家还远：整条队不动
    o.v += clamp(tv - o.v, -9 * C.dt, 2.5 * C.dt); if (o.v < 0) o.v = 0;
    if (d < 0.6 && p.z > S.a - 140) { o.v = 0; o.gq.t += C.dt; if (o.gq.t > o.gq.svc) o.gq.done = true; }
  }
  if (p.out || p.finished || p.stDone) return;
  if (inStation(p.z) && p.x > 3.5 && p.z < S.pump && !p.stIn) { p.stIn = true; G.station.res = 'queue'; note(G, p, 'station', '', { what: 'in', lane: p.lane, fuel: p.fuel }); }
  if (p.stIn && p.lane >= 4 && p.laneT >= 1 && Math.abs(S.pump - p.z) < 1.6 && p.v < 0.3) {
    if (!G.station.svc) note(G, p, 'station', '', { what: 'svc', dur: S.own });
    G.station.svc += C.dt;
    if (G.station.svc >= S.own) { p.fuel += S.add; p.stDone = true; G.station.res = p.cut ? 'cut' : 'paid'; note(G, p, 'station', '', { what: 'done', fuel: p.fuel, cut: !!p.cut }); }
  }
}
function stationCap(G, c) {
  if (c.stDone || !inStation(c.z) || c.z > C.station.pump + 1 || c.x <= 3.5) return 99;
  var ld = stationLead(G, c, Math.round(c.x), c.z), d = C.station.pump - c.z;
  return Math.min(d < 0.3 ? 0 : Math.sqrt(10 * d), ld[0] < 0.8 ? 0 : ld[1] + Math.sqrt(10 * (ld[0] - 0.8)));
}
function stationNoChange(G, c, nl) {
  if (!inStation(c.z) || nl < 4) return false;
  if (c.lane >= 4 && nl >= 4 && c.z > C.station.pump + C.station.isle[0] && c.z < C.station.pump + C.station.isle[1]) { if (c.isPlayer) note(G, c, 'info', '中间是泵岛，过不去'); return true; }   // 4、5 道中间的泵岛
  for (var i = 0, o, behind = false; i < G.traf.length; i++) {
    o = G.traf[i]; if (!o.gq || o.gq.done || Math.round(ox(o)) !== nl) continue;
    if (Math.abs(o.z - c.z) < (o.len + C.carLen) / 2 + 0.3) { if (c.isPlayer) note(G, c, 'info', '这里插不进去'); return true; }
    if (o.z < c.z) behind = true;
  }
  if (behind && !c.stDone && !c.cut && c.z < C.station.pump) { c.cut = true; c.cutT = 3; c.bar = Math.min(100, c.bar + C.station.bar); note(G, c, 'station', '', { what: 'cut', lane: nl }); }
  return false;
}
/* 掉的零件挡警车：跟着（或刚亮灯）的警车压上掉在路上的大件 → 打滑停下，不跟了 */
function debrisStep(G) {
  if (!G.debris) return;
  for (var i = 0; i < G.debris.length; i++) {
    var d = G.debris[i]; if (d.used || G.t - d.t > C.debris.life) continue;
    for (var j = 0; j < G.cops.length; j++) {
      var u = G.cops[j], c = u.tgt;
      if (c !== d.car || (u.st !== 'tail' && u.st !== 'warn') || u.z < d.z - 1.5 || u.z > d.z + 14 || Math.abs(u.x - d.x) > 0.95) continue;
      d.used = true; G.blocks = (G.blocks || 0) + 1;
      if (c.tailBy === u) c.tailBy = null;
      if (c.chase && c.chase.u === u) c.chase = null;
      c.bar *= C.debris.bar; c.copCool = C.debris.cool;
      goLeave(u); u.v = Math.min(u.v, 6); u.blockT = G.t;
      note(G, c, 'copblock', '警车压上掉的零件，停下了', { cop: u.id, part: d.part, z: u.z });
      break;
    }
  }
}
/* 山顶：开过 summit.z 自动停稳（at 米），静一拍，剩下的零件一起掉，再过 hold 秒算到终点（用时按停稳那一刻） */
function summitStart(G, c) {
  c.summit = { t: G.t, stopT: null, drop: false, end: false };
  if (c.tailBy) { goLeave(c.tailBy); c.tailBy = null; }
  if (c.chase) { goLeave(c.chase.u); c.chase = null; }
  c.pull = 0; c.pullBy = null; c.copCool = 999; c.slide = 0; c.sqz = null;
  note(G, c, 'summit', '', { what: 'in', parts: c.parts });
}
function summitStep(G) {
  var c = G.cars[0], s = c.summit, S = C.summit;
  if (!s || c.finished) return;
  if (s.stopT === null && (c.v < 0.25 || G.t - s.t > S.max)) { s.stopT = G.t; c.v = 0; note(G, c, 'summit', '', { what: 'stop', parts: c.parts }); }
  if (s.stopT === null) return;
  if (!s.drop && G.t - s.stopT > S.beat) {
    s.drop = true;
    var n = C.partsDrop.list.length - c.parts;
    while (c.parts < C.partsDrop.list.length) dropPart(G, c, 'top');
    note(G, c, 'summit', '', { what: 'drop', n: n });
  }
  if (G.t - s.stopT > S.hold) s.end = true;
}

/* ---------- D10a 关卡可选：收费站（C.toll，说明见 config.js 末尾） ---------- */
function tollStopZ(len) { return C.toll.z - C.toll.stopGap - len / 2; }   // 车停在杆前时车中心的位置
function tollQueues(G) {   // 每条队现在还没交费的车：{ 2: { cars, trucks }, 3: ... }
  var out = {};
  C.toll.lanes.forEach(function (L) { out[L] = { cars: 0, trucks: 0 }; });
  for (var i = 0; i < G.traf.length; i++) { var o = G.traf[i]; if (o.toll && !o.toll.paid) { out[o.toll.lane].cars++; if (o.truck) out[o.toll.lane].trucks++; } }
  return out;
}
// 排队区里的车速上限：跟前车（贴着前车冲杆时 0.6 米，平时 2.2 米），没交费、杆没为它抬起来就停在杆前。run = 想跟着前车冲过去
function tollCap(G, c, run) {
  var T = C.toll, gap = 999, ov = 0, i, o, dz, g;
  for (i = 0; i < G.traf.length; i++) {
    o = G.traf[i];
    if (o.lane !== c.lane || o.kind === 'onc' || o.kind === 'police') continue;
    dz = o.z - c.z; if (dz <= 0) continue;
    g = dz - (C.carLen + o.len) / 2; if (g < gap) { gap = g; ov = o.v; }
  }
  for (i = 0; i < G.cars.length; i++) {
    o = G.cars[i]; if (o === c || o.out || o.finished || Math.round(o.x) !== c.lane) continue;
    dz = o.z - c.z; if (dz <= 0) continue;
    g = dz - C.carLen; if (g < gap) { gap = g; ov = o.v; }
  }
  var cap = ov + Math.sqrt(2 * T.decel * Math.max(gap - (run ? T.runGap : T.queueGap), 0));
  var Lr = G.toll.lanes[c.lane];
  if (!c.tollPaid && !c.tollDone /* FIX8 */ && !run && !(Lr && Lr.allow === c)) {
    var d = tollStopZ(C.carLen) - c.z;
    cap = Math.min(cap, d < 0.05 ? 0 : Math.sqrt(2 * T.decel * d));
  }
  return cap;
}
// 换道：排队区里只能在两条收费车道之间换，而且旁边要有空位（收费岛把对向车道和应急车道隔开）
function tollNoChange(G, c, nl) {
  var T = C.toll;
  if (c.tollDone || c.z < T.zone[0] - 5 || c.z > T.z + T.island) return false;
  if (T.lanes.indexOf(nl) < 0) { if (c.isPlayer) note(G, c, 'info', T.noFei ? '杆在右边这两条道上' /* FIX8 */ : '收费站：只能走收费车道'); return true; }
  if (!fits(G, c, nl)) { if (c.isPlayer) note(G, c, 'info', '旁边那条队没有空位'); return true; }
  if (c.isPlayer && c.z >= T.zone[0]) { c.tollSw = (c.tollSw || 0) + 1; note(G, c, 'tollswitch', '', { from: c.lane, to: nl, q: tollQueues(G) }); }
  return false;
}
// 机器人：开到排队区前 120 米挑一条队（只数车；鸡贼的把大货车算 3 辆），之后不换；
// 冲不冲杆按性格掷一次（brain always 的按 runRed 的概率，其他的不冲）
function tollBot(G, c, cmd) {
  var T = C.toll, B = c.bot, P = B.P;
  if (c.tollDone || c.z < T.zone[0] - 120 || c.z > T.z + 3) return false;
  if (B.tollLane === undefined) {
    var q = tollQueues(G), best = null, bw = 1e9;
    T.lanes.forEach(function (L) { var w = q[L].cars + (P.brain === 'smart' ? 2 * q[L].trucks : 0); if (w < bw || (w === bw && L === c.lane)) { bw = w; best = L; } });
    B.tollLane = best;
    c.tollRun = P.brain === 'always' && hash01(G.seed + c.id * 7, 5, 61) < P.runRed;
  }
  if (c.z >= T.zone[0]) cmd.cap = undefined;   // 排队区里的跟车 / 停车交给 tollCap
  if (c.lane !== B.tollLane && c.laneT >= 1 && c.slide <= 0 && c.pull <= 0 && G.tick - B.lastCh >= C.botLaneDwell / C.dt) {
    var want = B.tollLane > c.lane ? 1 : -1;
    if (fits(G, c, c.lane + want) && (c.lane + want !== 4 || empAt(G.W, c.z + 70))) { cmd.change = want; B.lastCh = G.tick; }
  }
  return true;
}
// 每步（车走之前）：排队车往前挪、杆前停稳的那辆开始交费、交完抬杆放行、车尾过杆再过 lag 秒杆落下
function tollStep(G) {
  var T = C.toll, TL = G.toll, dt = C.dt, t = G.t, i, k, o, q, dz, g;
  for (i = 0; i < G.traf.length; i++) {
    o = G.traf[i]; if (!o.toll || o.toll.done) continue;
    var lead = 999, lv = 0;
    for (k = 0; k < G.traf.length; k++) {
      q = G.traf[k]; if (q === o || q.lane !== o.lane || q.kind === 'onc' || q.kind === 'police') continue;
      dz = q.z - o.z; if (dz > 0) { g = dz - (o.len + q.len) / 2; if (g < lead) { lead = g; lv = q.v; } }
    }
    for (k = 0; k < G.cars.length; k++) {
      q = G.cars[k]; if (q.out || q.finished || Math.round(q.x) !== o.lane) continue;
      dz = q.z - o.z; if (dz > 0) { g = dz - (o.len + C.carLen) / 2; if (g < lead) { lead = g; lv = q.v; } }
    }
    var tv = Math.min(o.toll.paid ? T.exitV : T.creepV, lv + Math.sqrt(2 * T.decel * Math.max(lead - T.queueGap, 0)));
    if (!o.toll.paid) { var d = tollStopZ(o.len) - o.z; tv = Math.min(tv, d < 0.05 ? 0 : Math.sqrt(2 * T.decel * d)); }
    var acc = o.truck ? T.accTruck : T.accCar;
    if (T.exitAcc && o.toll.paid && o.z - o.len / 2 > T.z) acc = T.exitAcc[o.truck ? 1 : 0];   // D10c：车尾过了杆就正常加速离开（没有这个键时和以前一样）
    o.v = o.v < tv ? Math.min(tv, o.v + acc * dt) : Math.max(tv, o.v - 9 * dt);
    if (o.toll.paid && o.z > T.z + 40) { o.toll.done = true; o.jf = !o.script; if (o.script) o.v = T.exitV; }   // FIX8：有 script 的按自己的速度开
  }
  T.lanes.forEach(function (L) {
    var Lr = TL.lanes[L], a;
    if (Lr.allow) {   // 放行中：等它车尾过杆
      a = Lr.allow;
      if (a.z - (a.len || C.carLen) / 2 > T.z || a.out || a.finished) {
        Lr.rearT = t; Lr.lag = T.gateLag[0] + hash01(G.seed, L * 100 + Lr.n, 63) * (T.gateLag[1] - T.gateLag[0]); Lr.allow = null; Lr.n++;
      }
    }
    if (!Lr.allow && !Lr.svc && Lr.gate === 'down') {   // 杆前停稳的第一辆开始交费
      var front = null, fz = -1e9;
      for (i = 0; i < G.traf.length; i++) { o = G.traf[i]; if (o.toll && !o.toll.paid && o.toll.lane === L && o.z > fz) { fz = o.z; front = o; } }
      for (i = 0; i < G.cars.length; i++) { o = G.cars[i]; if (!o.out && !o.finished && !o.tollPaid && !o.tollDone && o.lane === L && o.laneT >= 1 && o.z < T.z && o.z > fz) { fz = o.z; front = o; } }
      if (front && front.v < 0.3 && Math.abs(tollStopZ(front.len || C.carLen) - front.z) < 1.5) {
        Lr.svc = front; Lr.svcLeft = front.toll ? front.toll.svc : T.svcPlayer + (front.isPlayer ? T.feiLook : 0);
        if (front.isPlayer) note(G, front, 'tollsvc', '', { lane: L, dur: Lr.svcLeft });
      }
    }
    if (Lr.svc) {
      a = Lr.svc;
      if (!a.toll && (a.lane !== L || a.v > 1 || a.out || a.finished)) Lr.svc = null;   // 没交完就走开了（换队 / 冲过去）
      else if ((Lr.svcLeft -= dt) <= 0) {
        Lr.allow = a; Lr.svc = null; Lr.upT = t;
        if (a.toll) a.toll.paid = true; else { a.tollPaid = true; if (a.isPlayer) note(G, a, 'tollopen', '', { lane: L }); }
      }
    }
    Lr.gate = Lr.broken || Lr.allow ? 'up' : Lr.rearT !== null && t < Lr.rearT + Lr.lag ? 'up' : Lr.rearT !== null && t < Lr.rearT + Lr.lag + T.gateFall ? 'fall' : 'down';
  });
}
// 每步（车走之后）：进排队区、被挤出对向车道、车头过杆那一刻判定（交了费 / 跟着前车冲过去 / 杆落在车顶上 / 撞断杆）
function tollAfter(G) {
  var T = C.toll, TL = G.toll, t = G.t;
  for (var i = 0; i < G.cars.length; i++) {
    var c = G.cars[i];
    if (c.out || c.finished || c.tollDone) continue;
    if (c.z > T.zone[0] && c.tollIn === undefined) { c.tollIn = t; c.tollLane0 = c.lane; if (c.isPlayer) note(G, c, 'tollin', '', { lane: c.lane, q: tollQueues(G) }); }
    if (c.z > T.zone[0] - 5 && c.lane <= 1 && c.laneT >= 1) { c.laneFrom = c.x; c.lane = 2; c.laneT = 0; if (c.isPlayer) note(G, c, 'info', T.noFei ? '杆在右边这两条道上，已并回' /* FIX8 */ : '收费站前有隔离带，已并回'); }
    tollCross(G, c, i);
  }
  // D10b：跟车冲的：杆还抬着的时候车头过去了，等到「杆开始落而车身还在下面」= 砸车顶，或「车尾先过去了」= 跟车冲过
  for (i = 0; i < G.cars.length; i++) {
    c = G.cars[i];
    if (!c.tollPend || c.out) continue;
    if (c.z - C.carLen / 2 > T.z) tollJudge(G, c, i, c.tollPend, 'tailgate');
    else if (TL.lanes[c.tollPend].gate !== 'up') tollJudge(G, c, i, c.tollPend, 'brush');
  }
}
function tollCross(G, c, i) {
    var T = C.toll, TL = G.toll;
    var fr = c.z + C.carLen / 2;
    if (fr < T.z || fr - c.v * C.dt >= T.z) return;
    var L = Math.round(c.x), Lr = TL.lanes[L], what;
    c.tollDone = true; c.tollZone = false;
    if (!Lr) what = 'other';
    else if (c.tollPaid) what = 'paid';
    else if (Lr.broken) what = 'tailgate';
    else if (Lr.gate === 'down') { what = 'smash'; Lr.broken = true; crash(G, c, false, '收费杆'); }
    else if (Lr.gate === 'fall') what = 'brush';
    else { c.tollPend = L; return; }   // D10b：以前在这里拿 Lr.rearT 估，前车还没完全过杆时那是上一辆车的旧时间，紧贴前车必判砸车顶
    tollJudge(G, c, i, L, what);
}
function tollJudge(G, c, i, L, what) {
    var T = C.toll, t = G.t, seen = false;
    c.tollPend = 0;
    if (what === 'brush') c.v *= T.brushSlow;
    if (what === 'smash' || what === 'brush') seen = true;
    else if (what === 'tailgate') seen = hash01(G.seed, c.id + 7, 61) < (T.seen[L] !== undefined ? T.seen[L] : 1);
    if (T.noFei) seen = false;   // FIX8
    if (seen) c.bar = Math.min(100, c.bar + T.bar);
    c.tollRes = { what: what, lane: L, seen: seen, t: +t.toFixed(2), wait: c.tollIn !== undefined ? +(t - c.tollIn).toFixed(2) : null, lane0: c.tollLane0, switches: c.tollSw || 0 };
    note(G, c, 'toll', '', { what: what, lane: L, seen: seen, wait: c.tollRes.wait });
    if (i === 0 && G.fei && !G.fei.pend && !T.noFei /* FIX8：这根杆没人管 */) G.fei.pend = seen ? 'chase' : what === 'paid' ? 'tail' : null;
}
/* ---------- D10a 关卡可选：老费（scriptCops 里带 recur 的那辆）和终点前拦停（C.finalStop） ---------- */
// 他停在收费站后面查车。交了费的：开过他身边时他跟上来（剧情：手电照脸三秒）；冲杆被看见的：直接亮灯拦下罚「冲卡」。
// 之后每次他停在路边、玩家开出 R.lost 米之外 = 「甩开了」；隔 R.delay 秒，他在玩家前面 R.ahead 米的路肩上再停一次（R.visD 米内才看得见），
// 条过了 R.tailBar 就跟。离 finalStop.z 不到 R.endGap 米就不再摆。开到 finalStop.z：他从后面追上来拦停一次（不扣分），放人后不再出现。
// FIX8：finalStop.spot = { z, x, after }：玩家闯了红灯，他就停在这个位置（草垛后面），玩家开过 after 米他拉灯。
// finalStop.side = { wait, from, v }：玩家停在红灯前 wait 秒，他从身后 from 米开过来并排停下（玩家在 3 道他就在 2 道，反过来一样）；绿灯后玩家开过 finalStop.z 他照样拦
function redStop(G, F, u, p, log) {
  var FS = C.finalStop, S = FS.side, it = G.W.inters[0], d;
  if (!F.side && !F.spot && p.redRun !== null) {
    F.spot = true; u.z = u.homeZ = FS.spot.z; u.x = FS.spot.x; u.v = 0; u.st = 'idle'; u.revealed = true;
    log('spot');
  }
  if (!F.side && !F.spot && (G.redWait || 0) >= S.wait && p.z < it.z) {
    F.side = 'come'; u.z = p.z - S.from; u.x = p.lane >= 3 ? 2 : 3; u.v = S.v; u.st = 'idle'; u.revealed = true;
    log('come');
  }
  if (F.side === 'come') {   // 一边开一边刹，停在和玩家并排的地方
    d = Math.min(p.z, it.z - C.stopMargin) - u.z;
    u.v = Math.min(S.v, Math.sqrt(2 * 5 * Math.max(0, d)));
    u.z += u.v * C.dt;
    if (d < 0.15) { u.v = 0; F.side = 'there'; log('side'); }
    else if (p.z > it.z) F.side = 'there';
  }
}
function feiStep(G) {
  var F = G.fei, u = F.u, p = G.cars[0], R = F.R, t = G.t, FS = C.finalStop;
  if (p.out || p.finished || F.done) return;
  var log = function (what, extra) { var o = { t: +t.toFixed(2), what: what, n: F.n }; if (extra) for (var k in extra) o[k] = extra[k]; F.log.push(o); note(G, p, 'fei', '', o); };
  var tailing = p.tailBy === u, chasing = !!(p.chase && p.chase.u === u) && !u.finalStop;
  if (tailing && !F.tailNow) { F.tailed = true; log('tail', { bar: Math.round(p.bar) }); }
  if (!tailing && F.tailNow) log('tailEnd', { st: u.st });
  if (chasing && !F.chaseNow) log('chase', { vio: p.chase.worst.name });
  F.tailNow = tailing; F.chaseNow = chasing;
  if (FS && FS.side && !F.fin) redStop(G, F, u, p, log);   // FIX8
  if (FS && !F.fin && p.z >= (F.spot && FS.spot ? FS.spot.z + FS.spot.after : FS.z) && p.pull <= 0 && !p.chase && (u.st === 'idle' || u.st === 'leave' || u.st === 'tail')) {
    if (tailing) p.tailBy = null;
    if (!F.spot && F.side !== 'there' /* FIX8：他本来就在跟前 */ && (!tailing || p.z - u.z > 40)) { u.z = p.z - FS.back; u.v = p.v; u.x = Math.max(2, Math.min(4, p.x)); if (ai2()) a2Place(G, u); /* AI2：不直接放到别的车身上 */ }
    u.finalStop = true; u.st = 'warn'; u.tgt = p; u.tm = FS.warn; u.tt = 0; u.lights = true; u.busy = 0; u.revealed = true; u.cool = 0;
    p.chase = { u: u, worst: { pts: 0, name: '', key: 'final' } }; F.fin = 'start'; F.away = false;
    log('final', { z: Math.round(p.z) });
  }
  if (F.fin === 'start' && u.st === 'leave') { F.fin = 'done'; F.done = true; log('finalEnd'); u.cool = C.homeGate ? 1e6 : u.cool; /* FIX8 */ if (FS.end) p.stopEnd = true; return; }   // L8：finalStop.end：放人就算到终点
  if (F.fin) return;
  if (F.pend && u.st === 'idle' && p.z >= u.z - 0.5) {   // 收费站：开过他身边
    var pd = F.pend; F.pend = null;
    if (p.pull <= 0 && !p.chase && !p.tailBy) {
      if (pd === 'chase') { spot(G, u, p); p.chase.worst = { pts: C.toll.pts, name: '冲卡', key: 'toll' }; }
      else startTail(G, u, p);
      u.revealed = true;
    }
  } else if (F.pend && p.z > u.z + 60) F.pend = null;
  if (u.st === 'idle' && !F.away && !F.seen && u.z - p.z > 0 && u.z - p.z <= u.visD) { F.seen = true; log('see', { dist: Math.round(u.z - p.z), bar: Math.round(p.bar) }); }
  if (!F.away && u.st === 'idle' && p.z - u.z > R.lost) {
    var d = R.delay[0] + hash01(G.seed, F.n, 71) * (R.delay[1] - R.delay[0]);
    F.away = true; F.backAt = t + d;
    log('lost', { after: F.tailed ? 'tail' : 'pass', back: +d.toFixed(1) });
  }
  if (F.away && t >= F.backAt) {
    var A = R.ahead[0] + hash01(G.seed, F.n, 72) * (R.ahead[1] - R.ahead[0]), zz = p.z + A;
    if ((FS && zz > FS.z - R.endGap) || zz > C.trackLen - R.endGap) { F.backAt = Infinity; log('noBack', { z: Math.round(zz) }); }
    else {
      if (ai2()) for (var zk = 0; zk < 30 && !a2RoadSide(G, u, zz); zk++) zz += 6;   // AI2：路边已经停着车 / 正有车往路边拐，就再往前找空地
      u.z = u.homeZ = zz; u.x = 5.2; u.v = 0; u.st = 'idle'; u.cover = null; u.visD = R.visD[0] + hash01(G.seed, F.n, 73) * (R.visD[1] - R.visD[0]);
      u.revealed = false; u.cool = 0; u.lights = false; u.tgt = null; u.busy = 0;
      F.n++; F.away = false; F.seen = false; F.tailed = false;
      log('back', { z: Math.round(zz), ahead: Math.round(A), visD: Math.round(u.visD) });
    }
  }
}

/* ---------- L5：指定拦停 + 开道（C.escort，没有这个键时全部不跑） ---------- */
// C.escort = { z, hold, lane, dmgKeep（开道时车破最多慢到这个倍数）, vMin, vMax, vWait, gNear, gFar, wait, interK, interLook, lookAhead, keep, stopAt }
//   玩家开到 z：一辆警车（老费）从后面亮灯把他拦到路边（不开罚单，原来跟着 / 追着他的警车都散掉），停稳后停 hold 秒（事件 forcestop）；
//   然后警车开到前面带路（事件 escortgo）。之后：不算违章、红灯直接过、路口没有横向车；
//   警车车速看玩家离它多远：gNear 米以内 vMax，gFar 米 vMin，超过 wait 米只开 vWait 等人；到路口前 interLook 米降到 interK 倍；
//   警车前后（前 lookAhead 米、后 keep 米）的同向车往右让出警车那条道，落在后面的合回来。撞警车照撞。开到 stopAt 靠边停下。
// 「指定拦停」第 2 段也在做一个（终点前拦停），合并时统一。
function escortInit(G) {
  var E = C.escort, u = mkTraf({ kind: 'police', lane: 5, z0: -1e5, v: 0, color: 6, truck: false });
  u.cop = true; u.ck = 'esc'; u.id = 'escort'; u.st = 'esc'; u.esc = true; u.tgt = null; u.lights = true; u.revealed = true; u.homeZ = -1e5; u.visD = 0; u.x = E.lane;
  G.traf.push(u);
  G.escort = { u: u, st: 'wait', t: 0, gap: 0, near: 0, on: false, waited: 0 };
}
function escortOn(G, c) { return !!(G.escort && c.isPlayer && G.escort.st === 'lead'); }
function escortHeld(G, c) { return !!(G.escort && c.isPlayer && G.escort.st === 'pass'); }   // FIX5
function escortSlow(G, c) {   // POST5：同一条道前面 35 米里有没有比最低速还慢的车
  for (var i = 0, o; i < G.traf.length; i++) { o = G.traf[i]; if (o.kind !== 'onc' && a2Live(o) && o.v < C.brakeMinSpeed + 1 && o.z > c.z && o.z - c.z < 35 && Math.abs(ox(o) - c.x) < 0.6) return true; }
  return false;
}
function escortStep(G) {
  var E = C.escort, S = G.escort, u = S.u, c = G.cars[0], dt = C.dt, i, o, tv, k;
  if (c.out || c.finished) return;
  S.t += dt;
  if (S.st === 'wait') {
    if (c.z < E.z || c.slide > 0) return;
    // 原来跟着 / 追着玩家的警车散掉，老费从后面上来
    for (i = 0; i < G.cops.length; i++) if (G.cops[i].tgt === c) goLeave(G.cops[i]);
    c.tailBy = null; c.chase = null; c.copCool = 999;
    u.z = c.z - 30; u.x = c.x; u.v = c.v; u.st = 'stop'; u.tgt = c; if (ai2()) a2Place(G, u);   // AI2：不直接放到别的车身上
    c.pull = 99; c.pullBy = u; c.pullShift = 0.1; c.pullT = 0;
    S.st = 'pull'; S.t = 0;
    note(G, c, 'forcecmd', '靠边停车', { cop: 'escort' });
  } else if (S.st === 'pull') {
    if (ai2() && !a2Abl('cop')) a2CopSide(G, u, c, 3 * dt); else u.x += clamp(c.x - u.x, -3 * dt, 3 * dt);   // AI2：横移前先看旁边有没有车
    copFollow(u, c, dt, C.tailGap, G);
    if (c.pullBy !== u) { c.pull = 99; c.pullBy = u; c.pullT = 0; }   // 路上被撞开了也接着拦
    // 还没进应急车道就先慢慢往右带，不就地停（最多带 22 秒，再不行才就地停）
    if (!(c.lane === 4 && c.laneT >= 1) && S.t < 22) c.pullT = Math.min(c.pullT, C.copStopTimeout - 0.1);
    var in4 = c.lane === 4 && c.laneT >= 1;
    if (ai2() && !in4 && c.slide <= 0 && S.t < 22 && c.v < C.pulloverCrawl && !escortSlow(G, c)) c.v = Math.min(C.pulloverCrawl, c.v + C.accelNormal * dt);   // POST5：靠边的路上被撞停了（多半是正在逆行）：慢慢接着往右带
    if (c.v < 0.3 && (!ai2() || S.t >= 22 || (in4 && c.slide <= 0))) { S.st = 'hold'; S.t = 0; c.pullT = 0; u.v = 0; note(G, c, 'forcestop', '', { cop: 'escort' }); }
  } else if (S.st === 'hold') {
    c.pullT = 0; if (c.pullBy !== u) { c.pull = 99; c.pullBy = u; }
    c.v = 0;
    var d5 = c.z - C.tailGap - u.z;
    if (!ai2()) u.z += clamp(d5, 0, 4 * dt);
    else {   // FIX5：被别的车隔在后面的（最远 165 米）开快点跟上来，到了再往下走，最多多等 6 秒
      if (d5 > 10) a2CopSide(G, u, c, 1.6 * dt);
      u.v += clamp(Math.min(30, d5 < 8 ? 4 : Math.sqrt(16 * d5), a2CopCap(G, u, null)) - u.v, -20 * dt, 9 * dt); u.z += clamp(d5, 0, Math.max(0, u.v) * dt); u.lane = Math.round(u.x);
      if (d5 < 0.1) u.v = 0;
    }
    if (S.t >= E.hold && (!ai2() || d5 < 12 || S.t > E.hold + 6)) {   // 警车从旁边开到前面
      S.st = 'pass'; S.t = 0; u.tgt = null; u.st = 'esc';   // FIX5：玩家先停着，警车并到左边、超到前面再放行（原来一起动，常常叠在一起）
    }
  } else if (S.st === 'pass') {
    c.pullT = 0; if (c.pullBy !== u) { c.pull = 99; c.pullBy = u; } c.v = 0;
    var px5 = u.x + clamp(E.lane - u.x, -1.6 * dt, 1.6 * dt); if (!ai2() || a2Free(G, u, px5, u.z)) u.x = px5; /* AI2 */ u.lane = Math.round(u.x);
    tv = c.z - u.z > 7 || c.x - u.x > 0.7 ? 14 : 4; if (ai2() && c.z - u.z > 20) tv = 24;   // FIX5：还在后面很远
    if (ai2()) tv = Math.min(tv, a2CopCap(G, u, null)); /* AI2：也看前面的车 */ u.v += clamp(tv - u.v, -11 * dt, 9 * dt); u.z += u.v * dt;
    if (u.z > c.z + 10 || S.t > 12) {
      c.pull = 0; c.pullBy = null; c.bar = 0; c.heat = 0;
      for (i = 0; i < G.W.inters.length; i++) if (G.W.inters[i].z > c.z + 150) G.W.inters[i].noCross = true;
      for (i = 0; i < G.traf.length; i++) { o = G.traf[i]; if (o.jf && !o.cop) o.ln0 = o.lane; }
      S.st = 'lead'; S.start = G.t; S.t0 = S.t;
      note(G, c, 'escortgo', '', {});
    }
  } else if (S.st === 'lead') {
    var gap = u.z - c.z; S.gap = gap;
    if (gap < 0 && u.x - c.x > -0.75 && c.x > 3.3) tv = Math.min(5, c.v + 3);   // 玩家停在路边：先把车头拨到左边再超
    else if (gap < 9) { tv = Math.max(14, c.v + 9); }                          // 刚开始在玩家后面 / 旁边：先超到前面
    else if (gap > E.wait) tv = E.vWait;
    else { k = clamp((gap - E.gNear) / (E.gFar - E.gNear), 0, 1); tv = E.vMax + (E.vMin - E.vMax) * k; }
    if (gap > 9) for (i = 0; i < G.W.inters.length; i++) { o = G.W.inters[i]; if (o.z - u.z > -2 && o.z - u.z < E.interLook) tv *= E.interK; }   // 过路口收一下
    if (u.z > E.stopAt) { tv = Math.min(tv, Math.sqrt(2 * 7 * Math.max(0, C.trackLen - 8 - u.z))); }
    if (ai2()) tv = Math.min(tv, a2CopCap(G, u, null));   // AI2：开道车也不穿过前面的车
    u.v += clamp(tv - u.v, -11 * dt, 9 * dt); if (u.v < 0) u.v = 0;
    u.z += u.v * dt;
    var exN = u.x + clamp((u.z > E.stopAt ? (ai2() ? 5.2 /* AI2：停到路外，不然后面的车全堵在它后面 */ : 3.6) : E.lane) - u.x, -1.6 * dt, 1.6 * dt);
    if (!ai2() || a2Free(G, u, exN, u.z)) u.x = exN;   // AI2：旁边有车先不挪
    u.lane = Math.round(u.x);
    if (gap < E.gFar && gap > 0) { S.near += dt; if (!S.on) { S.on = true; note(G, c, 'escorton', '', {}); } }
    else if (S.on && gap > E.gFar + 25) { S.on = false; S.waited++; note(G, c, 'escortlost', '', { gap: Math.round(gap) }); }
  }
}
// 同向车给被拦的车让出空当：拦停时（还没靠到边）右边几条道里、玩家旁边和后面的车压住；刚放行的 10 秒里后面的车不从玩家身上穿过去
function escortCap(G) {
  var S = G.escort, c = G.cars[0], i, j, o, q, dz, cap, list = [];
  if (S.st === 'wait') return;
  var pull = S.st === 'pull' && c.x < 3.6, soft = pull || S.st === 'pull' || S.st === 'hold' || S.st === 'pass' || S.st === 'lead';   // FIX5：整个开道期间后面的车都不从玩家身上穿过去（原来只管 10 秒）
  for (i = 0; i < G.traf.length; i++) {
    o = G.traf[i]; if (o.capV !== undefined) o.capV = undefined;
    if (!soft || !o.jf || o.cop) continue;
    dz = o.z - c.z; if (dz < 7 && dz > -130) list.push(o);
  }
  list.sort(function (a, b) { return b.z - a.z; });
  for (i = 0; i < list.length; i++) {
    o = list[i]; cap = 99; dz = c.z - o.z;
    if (pull && o.x > 1.5 && dz < 45 && dz > 1) cap = Math.max(0, c.v - 5);
    if ((Math.abs(o.x - c.x) < (ai2() ? a2Hw(o, c) / LWm : 0.6) /* AI2：已经错开车身的不压（半挪的车会和旁边的警车互等） */ || (S.st === 'lead' && Math.abs(o.x - c.lane) < 0.6)) && dz > (S.st === 'lead' ? (o.len + C.carLen) / 2 + 0.5 : 0)) cap = Math.min(cap, Math.sqrt(c.v * c.v + 2 * 7 * Math.max(0, dz - (o.len + C.carLen) / 2 - 1.5)));
    for (j = 0; j < i; j++) { q = list[j]; if (q.capV === undefined || Math.abs(q.x - o.x) > 0.5) continue; cap = Math.min(cap, Math.sqrt(q.capV * q.capV + 2 * 7 * Math.max(0, q.z - o.z - (q.len + o.len) / 2 - 1.5))); }
    if (cap < 60) o.capV = cap;
  }
}
// 让道：同向车在警车前 lookAhead、后 keep 米里往右让；别的时候回到自己的道（玩家正在旁边就先不动）
function a2PlFast(o, c, nx) {   // 玩家正从后面快速过来、来不及刹，横移到 nx 是往他那条道里挤（同 POST5 的条件）
  var cv = c.v - o.v, cg = o.z - c.z - a2Hz(o, c);
  return cv > 0 && cg > -2 && cg < cv * cv / 10 + cv * 0.5 + 4 && Math.abs(o.x - c.x) > 0.5 && Math.abs(nx - c.x) < Math.abs(o.x - c.x);
}
// STUCK：o 在应急道里（x > 3.4）、前面 40 米有故障车、要并进 3 道，可是 3 道现在没有整辆车的空当
function a2YieldWait(G, o, tx) {
  if (!ai2() || o.x < 3.4 || tx > 3.5 || o.v > 4) return false;
  var i, q, blk = false, hit = false;
  for (i = a2At(o.z - 30); i < A2C.list.length && A2C.z[i] < o.z + 40; i++) {
    q = A2C.list[i]; if (q === o || q.kind === 'onc' || !a2Live(q)) continue;
    if (q.kind === 'broken' && q.z > o.z && ox(q) > 3.5) blk = true;
    else if (Math.abs(ox(q) - tx) * LWm < a2Hw(o, q) && ox(q) < 3.5 && Math.abs(q.z - o.z) < a2Hz(o, q) + 0.6 + Math.max(0, (q.z < o.z ? q.v - o.v : 0) * 0.5)) hit = true;
  }
  return blk && hit;
}
function escortYield(G) {
  var E = C.escort, S = G.escort, u = S.u, c = G.cars[0], dt = C.dt, i, k, o, q, zone, tx;
  if (S.st !== 'lead' && S.st !== 'pass') return;
  for (i = 0; i < G.traf.length; i++) {
    o = G.traf[i];
    if (o.cop || o.kind === 'onc') continue;
    if (o.kind === 'broken') continue;
    if (o.ln0 === undefined) o.ln0 = o.lane;
    if (Math.abs(o.z - c.z) > 320) { if (o.a2 && o.a2.yw) delete o.a2.yw; continue; }
    zone = o.z < u.z + E.lookAhead && o.z > u.z - E.keep;
    tx = zone ? (o.ln0 <= 2 ? 3.05 : 3.95) : o.ln0;
    if (tx > 3.5 && c.x > 3.2 && o.z < c.z + 30) tx = Math.min(o.ln0, 3.05);   // 玩家还在路边：后面和旁边的车不往路边挤
    if (ai2() && tx > 3.5) for (k = a2At(o.z); k < A2C.list.length && A2C.z[k] < o.z + 60; k++) if (A2C.list[k].kind === 'broken') { tx = 3.05; break; }   // AI2：应急道前面有故障车就不往那边让（会卡在半道上）
    if (!(ai2() && c.v < 1) /* AI2：玩家停着等它，它也等玩家，会卡死；旁边空不空由 a2Free 看 */ && (tx < o.x || Math.abs(tx - c.x) < Math.abs(o.x - c.x)) && Math.abs(o.z - c.z) < (o.len + C.carLen) / 2 + 2 + (tx < o.x ? 0 : 3)) { if (a2YieldWait(G, o, tx)) { o.x += clamp(3.95 - o.x, 0, 1.5 * dt) * (a2Free(G, o, o.x + clamp(3.95 - o.x, 0, 1.5 * dt), o.z) && !a2PlFast(o, c, o.x + clamp(3.95 - o.x, 0, 1.5 * dt)) ? 1 : 0); o.lane = Math.round(o.x); a2St(o).sig = -1; a2St(o).want = 3; o.a2.yw = 1; } else if (o.a2 && o.a2.yw) delete o.a2.yw; continue; }   // FIX5：往右让也不许横着挤进玩家身上
    if (ai2()) {   // AI2：旁边有车就先不挪；停住了还挪不过去（多半是应急道前面有故障车）：请旁边道的后车让一个空当
      var st5 = a2St(o); st5.to = -1; if (st5.stopT > 2 && c.v < 1 && Math.abs(c.x - o.x) < 0.6 && c.z > o.z && c.z - o.z < 14) tx = c.x > 2.5 ? 2 : 3;   // 玩家停着挡在前面：换到另一条道绕过去
      if (a2YieldWait(G, o, tx)) {   // STUCK：应急道里被挡住、3 道没空当：停在自己道里等，不压线；灯一直亮，请 3 道的后车让
        var bx = o.x + clamp(3.95 - o.x, 0, 1.5 * dt);
        st5.want = 3; st5.sig = -1; st5.yw = 1;
        if (bx !== o.x && a2Free(G, o, bx, o.z) && !a2PlFast(o, c, bx)) o.x = bx;
        o.lane = Math.round(o.x); continue;
      }
      if (st5.yw) delete st5.yw;
      var yx = o.x + clamp(tx - o.x, -0.9 * dt, 1.5 * dt);
      st5.want = tx < o.x - 0.3 && st5.stopT > 0.5 ? 3 : -1;
      st5.sig = tx < o.x - 0.02 ? -1 : tx > o.x + 0.02 ? 1 : 0;
      if (yx === o.x || !a2Free(G, o, yx, o.z)) continue;
      var cv5 = c.v - o.v, cg5 = o.z - c.z - a2Hz(o, c);
      if (cv5 > 0 && cg5 > -2 && cg5 < cv5 * cv5 / 10 + cv5 * 0.5 + 4 && Math.abs(o.x - c.x) > 0.5 && Math.abs(yx - c.x) < Math.abs(o.x - c.x)) continue;   // POST5：玩家正从后面快速过来、来不及刹：先不往他那条道里拨
      o.x = yx; o.lane = Math.round(o.x); continue;
    }
    if (c.x > 3.2 && tx > o.x && tx < 3.5) {   // FIX5：玩家还停在路边时两条道的车都往中间挪，并排的先不动，不然叠成一辆
      for (k = 0; k < G.traf.length; k++) { q = G.traf[k]; if (q !== o && !q.cop && q.kind !== 'onc' && q.x > o.x + 0.3 && q.x - tx < 0.6 && Math.abs(q.z - o.z) < (q.len + o.len) / 2 + 0.5) break; }
      if (k < G.traf.length) continue;
    }
    o.x += clamp(tx - o.x, -0.9 * dt, 1.5 * dt);
    o.lane = Math.round(o.x);
  }
}

/* ---------- 一步 ---------- */
function step(G) {
  if (G.over) return;
  if (G.cd > 0) {
    G.cd -= C.dt;
    if (G.cd < 0) G.cd = 0;
    G.input.change = 0;
    if (G.mp) for (var q = 0; q < G.cars.length; q++) if (G.cars[q].inp) G.cars[q].inp.change = 0;   // MP：倒计时里每个真人座位的换道都不算
    return;
  }
  G.t += C.dt; G.tick++;
  var i, o;
  if (G.tick % 6 === 0) {
    var lead = 0;
    for (i = 0; i < G.cars.length; i++) if (G.cars[i].z > lead) lead = G.cars[i].z;
    for (i = 0; i < G.W.jams.length; i++) if (!G.W.jams[i].made && lead > G.W.jams[i].a - C.jamSpawnDist) spawnJam(G, G.W.jams[i]);
  }
  var A2P = ai2() ? a2Begin(G) : null;   // AI2：这一步开头每辆车的位置（开局、刚放出来的车叠着的先分开，不算撞）
  if (A2P) { a2Separate(G, A2P); A2P = a2Begin(G); a2Want(G); }
  if (C.interOpt) holdLights(G);
  if (C.scriptTraf) scriptStep(G);
  if (G.hgv) hgvTraffic(G);      // L4
  if (G.escort) { escortStep(G); escortCap(G); }   // L5
  if (G.toll) tollStep(G);
  if (C.roadEnd) roadEndStep(G);   // L3
  if (C.gates) gatesStep(G);       // L3
  if (C.rural) ruralStep(G);       // L3
  if (C.oneWay) owStep(G);         // FIX6
  if (C.guide) guideStep(G);       // L3
  for (i = 0; i < G.traf.length; i++) {
    o = G.traf[i];
    if (o.kind === 'police') continue;
    if (A2P && !a2Abl('follow') && a2Drives(o)) { a2Drive(G, o, A2P.list); if (o.capV !== undefined) o.v = Math.min(o.v, o.capV); o.z += o.v * C.dt; continue; }   // AI2：看前车，会跟会换道；没被挡时车速和原来一样
    if (A2P && !a2Abl('onc') && o.kind === 'onc' && !o.rural) a2Onc(G, o, A2P.list);   // AI2：对向车会为停着的车、前面的对向车刹车
    if (o.jf) o.v = inJam(G.W, o.z) ? C.jamSpeed : slowAt(o.z);
    if (o.capV !== undefined) o.v = Math.min(o.v, o.capV);   // L4：被带路的大车压着
    o.z += o.v * C.dt;
  }
  if (G.escort) escortYield(G);   // L5
  if (C.station) stationStep(G);   // FIX7
  if (C.pinch) pinchTraf(G);       // FIX7
  for (i = 0; i < G.cars.length; i++) stepCar(G, G.cars[i]);
  if (C.pinch) pinchStep(G);       // FIX7
  if (G.toll) tollAfter(G);
  if (G.pickup) pickupStep(G);   // FIX9
  if (G.fei) feiStep(G);
  var cb = G.hgv ? G.cops.map(function (u) { return { x: u.x, z: u.z }; }) : null;   // L4
  copsStep(G);
  if (cb) hgvCops(G, cb);
  if (A2P) a2Revert(A2P);   // AI2：车流和警车横移碰到别的车，退回去（不算撞）
  if (C.debris) debrisStep(G);     // FIX7：掉的零件挡警车
  checkCollisions(G);
  if (A2P && !a2Abl('sep')) { a2Keep(G, A2P); a2Separate(G, A2P); }   // AI2：登记完撞车，再把叠着的车分开
  if (C.summit) summitStep(G);     // FIX7
  if (C.partsDrop) partsStep(G);   // L7：到山顶补掉剩下的零件
  var p = G.cars[0];
  if (!p.out && !p.finished) G.stat[copStatus(G, p).k] += C.dt;
  if (G.input.mark) {
    G.input.mark = false;
    if (!p.out && !p.finished) {
      G.marks.push({ t: +G.t.toFixed(2), z: Math.round(p.z), kmh: Math.round(p.v * C.kmhPerMs), lane: p.lane, viol: p.vList.slice(), bar: Math.round(p.bar), license: p.license, crashes: p.crashes, heat: +p.heat.toFixed(1) });
      note(G, p, 'mark', '已标记：刚才这下爽');
    }
  }
  if ((p.out || p.finished) && !G.playerDone) G.playerDone = true;
  var pending = false;
  for (i = 1; i < G.cars.length; i++) if (!G.cars[i].out && !G.cars[i].finished) pending = true;
  if (G.t > C.tCap) { G.over = true; for (i = 0; i < G.cars.length; i++) if (!G.cars[i].out && !G.cars[i].finished) G.cars[i].dnf = true; }
  if (G.playerDone && !pending) G.over = true;
}
function finishRest(G) {
  var guard = 0;
  while (!G.over && guard++ < 40000) step(G);
}

/* ---------- 名次与记录 ---------- */
function order(G) {
  return G.cars.slice().sort(function (a, b) {
    var ra = a.finished ? 0 : a.out ? 2 : 1, rb = b.finished ? 0 : b.out ? 2 : 1;
    if (ra !== rb) return ra - rb;
    if (ra === 0) return a.finishT - b.finishT;
    if (ra === 2) return b.outT - a.outT;
    return b.z - a.z;
  });
}
function liveRank(G, c) { return order(G).indexOf(c) + 1; }
function summary(c) {
  var st = c.finished ? 'finish' : c.out ? c.out : c.dnf ? 'dnf' : 'racing';
  return {
    name: c.name, state: st, rank: c.rank, time: c.finished ? +c.finishT.toFixed(2) : (c.outT !== null ? +c.outT.toFixed(2) : null),
    license: c.license, unlicensed: c.unlicensed, unlicT: c.unlicT, caught: c.caught, crashes: c.crashes, redCount: c.redCount, noticed: c.noticed,
    tailN: c.tailN, tailOk: c.tailOk, tailBroke: c.tailBroke, lured: c.lured, heatMax: +c.heatMax.toFixed(1), z: Math.round(c.z),
    tk: Object.assign({}, c.tk), crashBy: Object.assign({}, c.crashBy), jamT: +c.jamT.toFixed(1), jamAlt: +c.jamAlt.toFixed(1),
    times: { spd: +c.times.spd.toFixed(1), sev: +c.times.sev.toFixed(1), wrong: +c.times.wrong.toFixed(1), emerg: +c.times.emerg.toFixed(1), red: +c.times.red.toFixed(1) }
  };
}
function buildRecord(G) {
  var p = G.cars[0], s = summary(p);
  var rec = {
    time: new Date().toISOString(), seed: G.seed, rank: p.rank, duration: s.time, license: p.license, unlicensed: p.unlicensed,
    caught: p.caught, crashes: p.crashes, outReason: p.out ? OUTTEXT[p.out] : null,
    violationSeconds: s.times, redRuns: p.redCount, tails: p.tailN, tailOk: p.tailOk, tailBroke: p.tailBroke, lured: p.lured, heatMax: s.heatMax, status: G.stat,
    tickets: s.tk, crashContext: s.crashBy, cameraLog: p.camLog, crashLog: p.crashLog, marks: G.marks,
    friends: G.cars.slice(1).map(summary)
  };
  if (G.toll) rec.toll = p.tollRes || null;                                  // D10a：只有关卡写了 C.toll 才有
  if (C.pinch) { rec.pinch = G.pinch.map(function (q) { return q.res; }); rec.lost = Object.keys(p.lost); rec.fuel = +p.fuel.toFixed(2); rec.station = G.station ? G.station.res : null; rec.blocks = G.blocks || 0; }   // FIX7
  if (G.fei) rec.fei = { n: G.fei.n, fin: G.fei.fin, log: G.fei.log };       // D10a：老费出现 / 跟 / 拦的记录
  return rec;
}

/* ---------- 自动代驾与批量模拟（#sim） ---------- */
function runOne(seed, personaKey) {
  var G = createGame(seed, { noCountdown: true, playerBot: personaKey });
  var guard = 0;
  while (!G.playerDone && guard++ < 40000) step(G);
  var p = G.cars[0], res = summary(p);
  res.stat = Object.assign({}, G.stat); res.lureN = G.lureN;
  finishRest(G);
  res.friends = G.cars.slice(1).map(summary);
  res.rank = p.rank;
  res.seed = seed;
  return res;
}
function runBatch(personaKey, n, seed0) {
  var rows = [];
  for (var i = 0; i < n; i++) rows.push(runOne((seed0 || 1000) + i, personaKey));
  return rows;
}
function aggregate(rows) {
  var n = rows.length, o = { finish: 0, rankSum: 0, rankN: 0, timeSum: 0, caught: 0, crashes: 0, arrest: 0, dnf: 0, wins: 0, rank5: 0, unlic: 0, tail: 0, tailOk: 0 };
  rows.forEach(function (r) {
    if (r.state === 'finish') { o.finish++; o.rankSum += r.rank; o.rankN++; o.timeSum += r.time; if (r.rank === 1) o.wins++; o.rank5 += r.rank; }
    else o.rank5 += 4.5;
    if (r.state === 'arrest') o.arrest++;
    if (r.state === 'dnf') o.dnf++;
    if (r.unlicensed) o.unlic++;
    o.caught += r.caught; o.crashes += r.crashes; o.tail += r.tailN; o.tailOk += r.tailOk;
  });
  return {
    n: n, finishRate: o.finish / n, avgRank: o.rankN ? o.rankSum / o.rankN : NaN, avgRankAll: o.rank5 / n,
    avgTime: o.finish ? o.timeSum / o.finish : NaN, avgCaught: o.caught / n, avgCrashes: o.crashes / n, avgTail: o.tail / n, tailOkRate: o.tail ? o.tailOk / o.tail : NaN,
    arrest: o.arrest, dnf: o.dnf, wins: o.wins, unlic: o.unlic
  };
}

return {
  narrowAt: narrowAt, laneOk: laneOk,   // L3
  herdOcc: herdOcc, herdStrag: herdStrag, herdGapLeft: herdGapLeft, herdFree: herdFree,   // FIXGOOSE：画面和脚本司机读鹅在哪
  CONFIG: C, VNAME: VNAME, OUTTEXT: OUTTEXT, mulberry32: mulberry32, hash01: hash01, genWorld: genWorld, createGame: createGame, setSeat: setSeat,   // MP：setSeat
  sideWarn: sideWarn, hz: hz, hw: hw, step: step, finishRest: finishRest, lightState: lightState, crossCars: crossCars, empAt: empAt, inJam: inJam, segOf: segOf,
  inStation: inStation, fuelRate: fuelRate, weightK: weightK,   // FIX7
  limitAt: limitAt, inTunnel: inTunnel, topSpeed: topSpeed, heatTier: heatTier, dmgLevel: dmgLevel, copStatus: copStatus,
  order: order, liveRank: liveRank, ox: ox,
  summary: summary, buildRecord: buildRecord, runOne: runOne, runBatch: runBatch, aggregate: aggregate
};
})();








