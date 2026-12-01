// 多人：同步核心的薄适配层。界面只通过这里调同步核心（session.js：默认「先走再改」rollback，URL sync=lockstep 切回「等齐了再走」）。
//
//   const S = createSync({ mode, seed, seats, names, level, seat, transport, sample, delay, timeoutMs, onMismatch });
//   const v = S.frame(ms, keys)   每个时钟拍调用一次；v 见 session.js（v.G、v.final、v.corr、v.status …）
//   S.G           现在的世界（只读；重放恢复后会换成新对象，每次都从这里读）
//   S.sm          画面平滑（Smoother）：画第 i 辆车时 z + S.sm.z[i]、x + S.sm.x[i]
//   S.step / S.over / S.hashes() / S.mismatch() / S.status() / S.stats() / S.results()
//   S.M           浏览器里量的数：每拍花多少毫秒（整拍 / 其中重算）、别人的车被挪动的幅度
import { createSession, Smoother } from '../session.js';
import { stepMatch } from '../match.js';
import { decodeFrame } from '../lockstep.js';
import { saveState, restoreState, stateHash } from '../state.js';

const LANE_M = 3.5;   // 横向一道按 3.5 米算（和 mp_rollback.md 的指标一样）

export function createSync({ mode = 'rollback', seed, seats, names, level, seat, transport, sample, delay, timeoutMs, onMismatch = null, onStep }) {
  const o = { mode, seed, seats, names, level, seat, transport, onMismatch, takeoverBot: 'sly' };
  if (sample) o.sample = sample;
  if (delay) o.delay = delay;
  if (timeoutMs) o.timeoutMs = timeoutMs;
  if (onStep && mode !== 'lockstep') o.onStep = onStep;   // MP6：每算一步（包括重算）之后调一次 (G, 步号)，超车嘲讽从这里取定下来的状态（taunt.js TauntFeed）
  const S = createSession(o), P = S.peer, sm = new Smoother(seats.length);
  // 量：每拍整段 S.frame 的时间、其中重算的时间（rollback.js 自己记的 rbMs 的增量）、别人的车每次被挪多少米
  const M = { ticks: 0, ms: 0, msMax: 0, ms99: [], rbMs: 0, rbTicks: 0, rbMaxTick: 0, corr: [], corrN: 0, corrBig: 0, corrMax: 0 };
  let lastNow = null;
  const api = {
    kind: mode, S, peer: P, seat, isHost: P.isHost, sm, M, last: null,
    get G() { return S.G; },
    frame(now, keys = 0) {
      const t0 = performance.now(), rb0 = (P.stat && P.stat.rbMs) || 0;
      const v = S.frame(now, keys);
      const ms = performance.now() - t0, rb = ((P.stat && P.stat.rbMs) || 0) - rb0;
      M.ticks++; M.ms += ms; if (ms > M.msMax) M.msMax = ms; if (M.ms99.length < 60000) M.ms99.push(ms);
      if (rb > 0) { M.rbMs += rb; M.rbTicks++; if (rb > M.rbMaxTick) M.rbMaxTick = rb; }
      if (v.corr) v.corr.forEach((d, i) => {
        if (!d || i === seat) return;
        const m = Math.hypot(d.dz, d.dx * LANE_M); if (m < 1e-6) return;
        M.corrN++; if (m > 1) M.corrBig++; if (m > M.corrMax) M.corrMax = m; if (M.corr.length < 20000) M.corr.push(m);
      });
      sm.add(v.corr, lastNow === null ? 0 : Math.max(0, now - lastNow)); lastNow = now;
      api.last = v;
      return v;
    },
    get step() { return P.sim; },
    get over() { return mode === 'lockstep' ? !!S.G.over : P.confirmedOver; },
    hashes() { return P.hashes; },
    mismatch() { return P.mismatch; },
    status() { return S.status(); },
    stalled() { return mode === 'lockstep' ? P.stallSince !== null : !!(api.last && api.last.status.waiting); },
    stats() {
      if (mode === 'lockstep') return Object.assign({ mode, D: P.D, isHost: P.isHost, sim: P.sim, top: P.top }, P.stat);
      const st = S.status(), x = P.stat;
      return { mode, isHost: P.isHost, sim: P.sim, rollbacks: st.rollbacks, avgDepth: +(+st.avgDepth).toFixed(2), maxDepth: st.maxDepth, rbMsMax: +x.rbMsMax.toFixed(2),
        fills: x.fills, ownOverride: x.ownOverride, resyncs: x.resyncs, takes: x.takes, gives: x.gives, waitFrames: x.waitFrames, sentPk: x.sentPk, maxPk: x.maxPk,
        avgPk: x.sentPk ? Math.round(x.sentBytes / x.sentPk) : 0, rttMs: st.rttMs };
    },
    // 量到的数（交报告用）
    metrics() {
      const pct = (a, p) => { if (!a.length) return null; const b = a.slice().sort((x, y) => x - y); return +b[Math.min(b.length - 1, Math.floor(p * b.length))].toFixed(3); };
      return { ticks: M.ticks, tickAvgMs: +(M.ms / Math.max(1, M.ticks)).toFixed(3), tick99Ms: pct(M.ms99, 0.99), tickMaxMs: +M.msMax.toFixed(2),
        rbPerTickAvgMs: +(M.rbMs / Math.max(1, M.ticks)).toFixed(4), rbTicks: M.rbTicks, rbTickAvgMs: +(M.rbMs / Math.max(1, M.rbTicks)).toFixed(3), rbTickMaxMs: +M.rbMaxTick.toFixed(2),
        corrN: M.corrN, corrMed: pct(M.corr, 0.5), corr90: pct(M.corr, 0.9), corr99: pct(M.corr, 0.99), corrMax: +M.corrMax.toFixed(2), corrOver1m: M.corrN ? +(M.corrBig / M.corrN).toFixed(3) : 0 };
    },
    results() { return S.result(); },
    get frames() { return P.frames; },   // 只有 lockstep 有（measureRollback 用）
  };
  return api;
}

// 浏览器里量（MP3 留下的，只对 lockstep 有用）：存 / 还原整个世界一次、还原后重算 N 步各多少毫秒。
export function measureRollback(S, A, s0, reps = 20) {
  const G = S.G, s1 = S.step, n = s1 - s0, frames = S.frames;
  const B = saveState(G), hB = stateHash(G), now = () => performance.now();
  const out = { steps: n, s0, s1, reps };
  let t = now(); for (let i = 0; i < 200; i++) saveState(G); out.saveMs = (now() - t) / 200;
  t = now(); for (let i = 0; i < 200; i++) restoreState(G, B); out.restoreMs = (now() - t) / 200;
  let ok = true, tR = 0, t30 = 0;
  for (let r = 0; r < reps; r++) {
    const a = now();
    restoreState(G, A);
    for (let k = s0; k < s1; k++) { const { codes, ctrl } = decodeFrame(frames[k], G.cars.length); stepMatch(G, codes, ctrl); if (k === s0 + 29) t30 += now() - a; }
    tR += now() - a;
    if (stateHash(G) !== hB) ok = false;
    restoreState(G, B);
  }
  out.resimMs = tR / reps; out.restoreAnd30Ms = n >= 30 ? t30 / reps : null; out.perStepMs = tR / reps / Math.max(1, n);
  out.sameAfter = ok && stateHash(G) === hB;
  for (const k of ['saveMs', 'restoreMs', 'resimMs', 'restoreAnd30Ms', 'perStepMs']) if (out[k] !== null) out[k] = +out[k].toFixed(4);
  return out;
}
export { saveState };
