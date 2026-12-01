/* ============================================================
   比赛追踪器：只观察、不改变任何游戏结果。浏览器与 Node（回放）共用。
   记录 = 种子 + 配置摘要 + 输入日志（按模拟步序号）+ 时间线事件 + 每秒采样 + 结果
   ============================================================ */
var Track = (function () {
'use strict';
var C = CONFIG, VERSION = 'd4.3', SAMPLE_TICKS = 60, cur = null;

function cfgHash() {
  var s = JSON.stringify(C, function (k, v) { return k === 'view' || k === 'sound' || k === 'ai2' || k === 'a2abl' || k === 'wreckFrame' || k === 'wfOff' /* WRECK：同 ai2，开着才拼在后面 */ /* AI2：开关单独拼在后面，关掉时摘要和以前一样 */ ? undefined : v; }) + (C.ai2 !== false ? '|ai2' : '') + (C.wreckFrame ? '|wf' + C.wreckFrame.gap : '') /* WRECK */, h = 2166136261, i;   // 画面与音量不影响模拟，不计入
  for (i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(16);
}
function pad(n) { return (n < 10 ? '0' : '') + n; }
function stamp(d) { return d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes()) + pad(d.getSeconds()); }
function r2(x) { return Math.round(x * 100) / 100; }

function begin(G, meta) {
  meta = meta || {};
  var d = new Date();
  var rec = {
    format: 1, ver: VERSION, runId: stamp(d) + '_' + G.seed + '_' + Math.floor(Math.random() * 1e6).toString(36),
    startedAt: d.toISOString(), seed: G.seed, cfgHash: cfgHash(), rules: Object.assign({ ai2: C.ai2 !== false }, C.wreckFrame ? { wf: C.wreckFrame.gap } : null) /* WRECK */ /* AI2：存局记下规则版本 */,
    cfgBrief: { trackLen: C.trackLen, license: C.license, tailBar: C.tailBar, warnTime: C.warnTime, dt: C.dt, rushTop: C.rush.topMul, rushExtra: C.rush.extra },
    cam: meta.cam || 0, view: meta.view || 'rear', noCountdown: !!meta.noCountdown, playerBot: meta.playerBot || null, replayOf: meta.replayOf || null,
    inputs: [], events: [], samples: [],
    perf: { frames: 0, sumMs: 0, worstMs: 0, over50: 0 }, errors: [],
    finished: false, endTick: null, result: null, summary: null
  };
  var p = G.cars[0];
  cur = {
    rec: rec, evPtr: 0, st: null, vio: {}, tier: 0, dmg: 0, seg: -1, jam: null, tail0: null, lastSampleTick: -1, lastTick: -1
  };
  return rec;
}
function rec() { return cur ? cur.rec : null; }
function input(G, code) { if (cur && !cur.rec.finished) cur.rec.inputs.push([G.tick, code]); }
function cam(n) { if (cur) cur.rec.cam = n; }

function pushEv(o) { cur.rec.events.push(o); }
function observe(G) {
  if (!cur || cur.rec.finished || G.tick === cur.lastTick) return;
  cur.lastTick = G.tick;
  var p = G.cars[0], t = r2(G.t), z = Math.round(p.z), k, e, i;
  // 1) 游戏自己记的玩家事件
  while (cur.evPtr < G.events.length) {
    e = G.events[cur.evPtr++];
    if (e.car !== 0) continue;
    if (e.kind === 'mark') { var m = G.marks[G.marks.length - 1] || {}; pushEv({ t: t, k: 'mark', z: m.z, kmh: m.kmh, lane: m.lane, viol: m.viol, bar: m.bar, license: m.license, crashes: m.crashes, heat: m.heat }); continue; }
    var o = { t: r2(e.t), k: e.kind, z: z };
    if (e.what !== undefined) o.what = e.what;
    if (e.pts !== undefined) o.pts = e.pts;
    if (e.key !== undefined) o.key = e.key;
    if (e.what !== undefined && e.kind === 'crash') o.what = e.what;
    if (e.n !== undefined) o.n = e.n;
    if (e.by !== undefined) o.by = e.by;
    if (e.cop !== undefined) o.cop = e.cop;
    if (e.result !== undefined) o.result = e.result;
    if (e.real !== undefined) o.real = e.real;
    if (e.claim !== undefined) o.claim = e.claim;
    if (e.arrest) o.arrest = true;
    if (e.kind === 'info' || e.kind === 'watchdog' || e.kind === 'out' || e.kind === 'finish' || e.kind === 'unlic') o.text = e.text;
    pushEv(o);
    if (e.kind === 'tail') cur.tail0 = e.t;
    else if (cur.tail0 !== null && (e.kind === 'tailok' || e.kind === 'lured' || (e.kind === 'chase' && e.broke))) {
      pushEv({ t: r2(e.t), k: 'tailEnd', outcome: e.kind === 'tailok' ? 'survived' : e.kind === 'lured' ? 'lured' : 'caught', t0: r2(cur.tail0), dur: r2(e.t - cur.tail0), z: z }); cur.tail0 = null;
    } else if (cur.tail0 !== null && (e.kind === 'chase' || e.kind === 'out')) { pushEv({ t: r2(e.t), k: 'tailEnd', outcome: 'caught', t0: r2(cur.tail0), dur: r2(e.t - cur.tail0), z: z }); cur.tail0 = null; }
  }
  // 2) 状态变化
  var cs = Drive.copStatus(G, p).k;
  if (cs !== cur.st) { pushEv({ t: t, k: 'status', from: cur.st, to: cs, z: z }); cur.st = cs; }
  // 3) 违章开始/结束
  for (k in p.viol) {
    if (p.viol[k] && !cur.vio[k]) cur.vio[k] = { t0: G.t, z0: z };
    else if (!p.viol[k] && cur.vio[k]) { pushEv({ t: t, k: 'vio', key: k, t0: r2(cur.vio[k].t0), dur: r2(G.t - cur.vio[k].t0), z0: cur.vio[k].z0, z: z }); cur.vio[k] = null; }
  }
  // 4) 狂飙档、车况、路段
  var tier = Drive.heatTier(p); if (tier !== cur.tier) { pushEv({ t: t, k: 'rush', from: cur.tier, to: tier, z: z }); cur.tier = tier; }
  var dl = Drive.dmgLevel(p); if (dl !== cur.dmg) { pushEv({ t: t, k: 'dmg', from: cur.dmg, to: dl, z: z }); cur.dmg = dl; }
  var sg = Drive.segOf(p.z); if (sg !== cur.seg) { pushEv({ t: t, k: 'seg', idx: sg, name: C.segs[sg].name, z: z }); cur.seg = sg; }
  // 5) 堵车区：进出与通过方式
  var inj = Drive.inJam(G.W, p.z);
  if (inj && !cur.jam) cur.jam = { t0: G.t, alt0: p.jamAlt, tot0: p.jamT, z0: z };
  else if (!inj && cur.jam) closeJam(G, p);
  // 6) 每秒采样
  if (G.tick % SAMPLE_TICKS === 0 && G.tick !== cur.lastSampleTick) {
    cur.lastSampleTick = G.tick;
    cur.rec.samples.push({ t: t, z: z, lane: p.lane, kmh: Math.round(p.v * C.kmhPerMs), rank: Drive.liveRank(G, p), bar: Math.round(p.bar), lic: p.unlicensed ? 0 : p.license, unlic: p.unlicensed, tier: tier, st: cs, pull: p.pull > 0 });
  }
}
function closeJam(G, p) {
  var j = cur.jam, dur = G.t - j.t0, alt = p.jamAlt - j.alt0;
  pushEv({ t: r2(G.t), k: 'jam', t0: r2(j.t0), dur: r2(dur), altSec: r2(alt), way: dur > 0.5 && alt / dur > 0.5 ? 'borrow' : 'queue', z0: j.z0, z: Math.round(p.z) });
  cur.jam = null;
}
/* 局结束、还没收尾模拟之前调用：把没结束的违章、堵车区收掉 */
function close(G) {
  if (!cur || cur.rec.finished) return;
  observe(G);
  var p = G.cars[0], k;
  for (k in cur.vio) if (cur.vio[k]) { pushEv({ t: r2(G.t), k: 'vio', key: k, t0: r2(cur.vio[k].t0), dur: r2(G.t - cur.vio[k].t0), z0: cur.vio[k].z0, z: Math.round(p.z), open: true }); cur.vio[k] = null; }
  if (cur.jam) closeJam(G, p);
}
function frame(ms) {
  if (!cur) return;
  var f = cur.rec.perf; f.frames++; f.sumMs += ms; if (ms > f.worstMs) f.worstMs = ms; if (ms > 50) f.over50++;
}
function error(info) { if (cur) { cur.rec.errors.push(info); } }

function finish(G, endTick) {
  if (!cur || cur.rec.finished) return null;
  var p = G.cars[0];
  var R = cur.rec;
  R.endTick = endTick !== undefined ? endTick : G.tick;
  var sum = Drive.buildRecord(G); delete sum.time;
  R.summary = sum;
  R.result = {
    rank: p.rank, time: p.finished ? r2(p.finishT) : (p.outT !== null ? r2(p.outT) : null), finished: !!p.finished, out: p.out || null, outReason: p.out ? Drive.OUTTEXT[p.out] : null,
    license: p.license, unlicensed: p.unlicensed, caught: p.caught, crashes: p.crashes, status: Object.assign({}, G.stat),
    friends: G.cars.slice(1).map(function (c) { var s = Drive.summary(c); return { name: s.name, state: s.state, rank: s.rank, time: s.time }; })
  };
  R.finished = true;
  return R;
}
/* 重放用：只比对这些字段 */
function digest(G) { var s = Drive.buildRecord(G); delete s.time; return s; }

/* AI2：存局是不是旧版规则的：规则版本或配置摘要和现在不一样。旧版存局能按旧行为重放的先重放（useRules），对不上时标「旧版」，不算错误 */
function isOld(r) { return r.ver !== VERSION || r.cfgHash !== cfgHash(); }
function useRules(r) { C.ai2 = !!(r && r.rules && r.rules.ai2); C.wfOff = !(r && r.rules && r.rules.wf); /* WRECK：旧存局没有「撞散」 */ }   // 没记规则版本的旧存局按旧的车流行为
function verdict(r, same) { return same ? 'ok' : isOld(r) ? 'old' : 'bad'; }

return { isOld: isOld, useRules: useRules, verdict: verdict, VERSION: VERSION, cfgHash: cfgHash, begin: begin, rec: rec, input: input, cam: cam, observe: observe, close: close, frame: frame, error: error, finish: finish, digest: digest, stamp: stamp };
})();
