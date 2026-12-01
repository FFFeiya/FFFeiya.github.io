// 多人：给界面层的统一接口。下面是「等齐了再走」（lockstep.js）还是「先走再改」（rollback.js），界面不用关心。
// 详细说明（含用法示例）见 demo/notes/mp_rollback.md 开头「session.js 接口」。
//
//   import { createSession, keyState, Smoother } from './mp/session.js';
//   const S = createSession({ mode: 'rollback', seed, seats: ['human', 'human', 'rash', 'sly'], names, seat: 我的座位, transport });
//   每一帧：const v = S.frame(performance.now(), encodeKeys({ gas, brake, change, mark }));
//     v.G                 现在要画的世界（只读；重放后会换成新对象，每帧都从 v.G 读）
//     v.seat              我的座位（按 v.G.cars[v.seat] 当「自己」）
//     v.final             这一帧刚定下来的事件（不会再变）：声音、名次、罚单、弹字幕这类只对它起反应
//     v.guess             现在所有「猜的」事件（可能被撤回）；v.fresh = 其中这一帧新冒出来的；v.retracted = 上一帧还在、这一帧没了的
//     v.corr              这一帧每辆车被改动了多少 [{ dz, dx }]（米 / 道；没改动是 null）：交给 Smoother 让画面平滑挪过去
//     v.status            { mode, rttMs, waiting, lastDepth, maxDepth, predicted, catchingUp, myTaken, ... }
//     v.over              整局结束而且已经定下来；之后 S.result() 是名次表
//   keys 的换道 / 标记是「这一帧按了一下」：同一帧里排了好几步时只算给第一步；这一帧一步都没排就留到下一帧。
import { createMatch, results } from './match.js';
import { LockstepPeer } from './lockstep.js';
import { RollbackPeer } from './rollback.js';

const EDGE = 12 | 16;   // 换道 + 标记：按一下的键

// 事件的稳定编号（重算后同一件事编号不变，用来判断「还在不在」）
function evKey(e, seen) {
  const base = e.t.toFixed(4) + '|' + e.car + '|' + e.kind;
  const n = seen.get(base) || 0; seen.set(base, n + 1);
  return n ? base + '#' + n : base;
}

export function createSession(o) {
  return new Session(o);
}

export class Session {
  // o: { mode: 'rollback' | 'lockstep', seed, seats, names, level, seat, transport, hostSeat,
  //      delay（自己的按键延迟步数，rollback 默认 2，lockstep 默认 3）, lateWindow（迟到上限步数，默认 30）, timeoutMs, takeoverBot,
  //      sample（可选：(G, seat) => 按键数，给了就不用 frame 的 keys，测试用）, onMismatch, trace }
  constructor(o) {
    this.mode = o.mode || 'rollback'; this.seat = o.seat;
    const match = { seed: o.seed, seats: o.seats, names: o.names, level: o.level };
    this.keys = 0; this.edge = 0;
    const sample = o.sample || (() => { const k = (this.keys & ~EDGE) | this.edge; this.edge = 0; return k; });
    if (this.mode === 'lockstep') {
      const humans = o.seats.map((k, i) => (k === 'human' ? i : -1)).filter((i) => i >= 0);
      this.peer = new LockstepPeer({ G: createMatch(match), seat: o.seat, humans, transport: o.transport, sample, hostSeat: o.hostSeat,
        delay: o.delay !== undefined ? o.delay : 3, timeoutMs: o.timeoutMs !== undefined ? o.timeoutMs : 2000, takeoverBot: o.takeoverBot, onMismatch: o.onMismatch });
      this.evDone = 0;
    } else {
      const p = {}; for (const k of ['hostSeat', 'delay', 'lateWindow', 'maxPred', 'hashEvery', 'timeoutMs', 'takeoverBot', 'maxCatch', 'ffMax', 'onMismatch', 'onStep', 'autoResync', 'trace']) if (o[k] !== undefined) p[k] = o[k];
      this.peer = new RollbackPeer(Object.assign(p, { match, seat: o.seat, transport: o.transport, sample }));
      this.evDone = 0; this.prevGuess = new Map();
    }
  }

  get G() { return this.peer.G; }

  frame(now, keys = 0) {
    this.keys = keys; this.edge |= keys & EDGE;
    const P = this.peer;
    P.frame(now);
    const G = P.G;
    if (this.mode === 'lockstep') {
      const final = G.events.slice(this.evDone); this.evDone = G.events.length;
      return { G, seat: this.seat, final, guess: [], fresh: [], retracted: [], corr: null, status: this.status(), over: !!G.over };
    }
    // 定下来的事件：只报没报过的（重放 / 重连追赶时不把整局的旧事件再报一遍）
    const fe = P.evFinal(), st = P.status();
    let final = [];
    if (fe < this.evDone) { /* 刚从头重放：重放超过上次报到的地方之前什么都不报 */ }
    else if ((P.behind || 0) > 300) this.evDone = fe;   // 重连后在追（落后 5 秒以上）：旧事件不报
    else if (fe > this.evDone) { final = G.events.slice(this.evDone, fe); this.evDone = fe; }
    // 猜的事件：和上一帧比，新冒出来的 / 撤回的
    const seen = new Map(), guessMap = new Map(), guess = G.events.slice(fe), fresh = [], retracted = [];
    for (const e of guess) { const k = evKey(e, seen); guessMap.set(k, e); if (!this.prevGuess.has(k)) fresh.push(e); }
    if (this.prevGuess.size) {
      const fk = new Set(); const s2 = new Map(); for (const e of final) fk.add(evKey(e, s2));
      for (const [k, e] of this.prevGuess) if (!guessMap.has(k) && !fk.has(k)) retracted.push(e);
    }
    this.prevGuess = guessMap;
    return { G, seat: this.seat, final, guess, fresh, retracted, corr: P.corr, status: st, over: P.confirmedOver };
  }

  status() {
    const P = this.peer;
    if (this.mode === 'lockstep') {
      return { mode: 'lockstep', host: P.isHost, seat: P.seat, step: P.sim, confirmed: P.sim, predicted: 0, rttMs: null,
        waiting: P.stallSince !== null ? 'inputs' : null, rollbacks: 0, lastDepth: 0, maxDepth: 0, avgDepth: 0, myTaken: false, catchingUp: false };
    }
    return P.status();
  }

  // 结束结果（定下来以后才有；没结束是 null）
  result() {
    const P = this.peer;
    if (this.mode === 'lockstep') return P.G.over ? results(P.G) : null;
    return P.confirmedOver ? results(P.G) : null;
  }
}

// 画面平滑：重算把一辆车挪了 dz 米，画的位置先留在原地，再按半衰期慢慢跟上（挪得太多就直接跳）
//   const sm = new Smoother(4);   每帧：sm.add(v.corr, dtMs)；画第 i 辆车时 z + sm.z[i]、x + sm.x[i]
export class Smoother {
  constructor(n = 4, halfLifeMs = 100, snapM = 12) { this.z = new Array(n).fill(0); this.x = new Array(n).fill(0); this.h = halfLifeMs; this.snap = snapM; }
  add(corr, dtMs) {
    const f = Math.pow(0.5, dtMs / this.h);
    for (let i = 0; i < this.z.length; i++) { this.z[i] *= f; this.x[i] *= f; }
    if (corr) corr.forEach((d, i) => {
      if (!d) return;
      if (Math.abs(this.z[i] - d.dz) > this.snap) { this.z[i] = 0; this.x[i] = 0; return; }
      this.z[i] -= d.dz; this.x[i] -= d.dx;
    });
  }
}

// 键盘状态 → 按键数（界面层用）：held = { gas, brake }，按下的瞬间换道 / 标记由界面记成 change / mark
export { encodeKeys as keyState } from './match.js';
