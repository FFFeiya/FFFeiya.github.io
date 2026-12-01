// 多人：超车嘲讽的「什么时候算」。纯逻辑，不碰 DOM，Node 里也能跑（demo\tools\mp_taunt_test.mjs）。
// 只喂「定下来的」状态（每一步一份，按步号从小到大、每步一次），所以所有端算出来的清单一模一样；猜的状态不喂，不会撤回。
//
//   const D = new TauntDetector(4);
//   每一步定下来以后：for (const e of D.step(k, tauntSample(G))) …
//     e = { k, t, a: 超车的座位, b: 被超的座位, kind: 'pass' | 'gloat', why: null | 'pull' | 'arrest' | 'crash', side }
//     side：超车的人在被超的人哪一边（+1 右、−1 左、0 同一道），按开始超的那一刻的横向位置
//
// 规则（数都在 TAUNT 里）：
//   超车 = a 原来在 b 后面（或并排），变成在 b 前面；之后 a 一直领先 holdSec 秒以上、而且领先到 leadM 米以上才算（防抖：并排来回拱不算）。
//   同一对车（不分谁超谁）pairSec 秒内只算一次；开始超的时刻在起跑后 startSec 秒以内的不算（起跑时两排车互相穿插）。
//   路过倒霉的人（gloat）= 同样的超车，只是从开始超到算数的这段时间里 b 正被警察拦着（pull）/ 已被带走（arrest，车停在路边）/ 刚撞车在打滑（crash）。
//   a 必须还在开（没到、没被带走）；b 到了的不算（车已经不在路上）。
export const TAUNT = {
  startSec: 5,          // 起跑后这么多秒内开始的超车不算
  holdSec: 0.4,         // 超过去以后要一直领先这么久
  leadM: 4,             // 而且领先到这么多米
  pairSec: 8,           // 同一对车之间多少秒内只算一次
};

// 一步的定下来的状态 → 判断要用的那几个数（复制出来，不留 G 的引用）
export function tauntSample(G) {
  return { t: G.t, cars: G.cars.map((c) => ({
    z: c.z, x: c.x,
    act: !c.out && !c.finished && !c.dnf,                         // 还在开
    road: c.out !== 'absent' && !c.finished,                      // 车还在路上（被带走的车停在路边，也算在路上）
    why: c.out === 'arrest' ? 'arrest' : c.pull > 0 ? 'pull' : c.slide > 0 ? 'crash' : null,
  })) };
}

export class TauntDetector {
  constructor(n, cfg = TAUNT) {
    this.n = n; this.cfg = cfg;
    this.prev = null;                       // 上一步每对车的领先（a.z − b.z）
    this.cand = [];                         // cand[a * n + b] = { t0, side, why } 正在超、还没算数
    this.last = new Map();                  // 同一对车上次算数的时刻（键 = 小座位 * n + 大座位）
    this.list = [];                         // 一整局算出来的清单
  }

  step(k, s) {
    const n = this.n, C = this.cfg, cars = s.cars, t = s.t, out = [];
    const lead = new Float64Array(n * n);
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) if (a !== b) lead[a * n + b] = cars[a].z - cars[b].z;
    if (this.prev) {
      for (let a = 0; a < n; a++) {
        for (let b = 0; b < n; b++) {
          if (a === b) continue;
          const i = a * n + b, A = cars[a], B = cars[b], d = lead[i];
          if (!A.act || !B.road || d <= 0) { this.cand[i] = null; continue; }
          let c = this.cand[i];
          if (!c && this.prev[i] <= 0) {        // 刚超过去：开始数
            if (t < C.startSec) continue;
            c = this.cand[i] = { t0: t, side: Math.sign(Math.round((A.x - B.x) * 4) / 4), why: null, done: false };
          }
          if (!c || c.done) continue;
          if (B.why && !c.why) c.why = B.why;
          if (t - c.t0 + 1e-9 >= C.holdSec && d >= C.leadM) {
            c.done = true;                      // 这一次超车算过了（a 再掉到后面才会重新开始）
            const pk = Math.min(a, b) * n + Math.max(a, b), lt = this.last.get(pk);
            if (lt !== undefined && t - lt < C.pairSec) continue;
            this.last.set(pk, t);
            const e = { k, t: +t.toFixed(3), a, b, kind: c.why ? 'gloat' : 'pass', why: c.why, side: c.side };
            out.push(e); this.list.push(e);
          }
        }
      }
    }
    this.prev = lead;
    return out;
  }
}

// 接同步核心：每算一步（包括重算）记一份这一步之后的状态（同一步重算会覆盖），定下来的那些按步号顺序交给 TauntDetector。
//   createSession({ …, onStep: feed.onStep })；每拍 S.frame 之后：const news = feed.pump(定下来到第几步 = status.confirmed)
//   rollback.js 的「定下来」：第 k 步所有真人座位的按键都定了 → 第 k 步之后的状态定了（和每 60 步的状态摘要同一个时机）
export class TauntFeed {
  constructor(n, cfg) {
    this.D = new TauntDetector(n, cfg); this.done = 0; this.buf = new Map();
    this.onStep = (G, k) => { if (k >= this.done) this.buf.set(k, tauntSample(G)); };
  }
  pump(confirmed) {
    const out = [];
    while (this.done < confirmed) {
      const s = this.buf.get(this.done);
      if (!s) break;                                   // 还没算到（不会发生：定下来的步一定算过）
      this.buf.delete(this.done);
      for (const e of this.D.step(this.done, s)) out.push(e);
      this.done++;
    }
    return out;
  }
  get list() { return this.D.list; }
}

// 不防抖的对照：只看「前后顺序换了」（a 从不在 b 前面变成在 b 前面），起跑后头几秒也算。Node 测试里比次数用
export class RawCrossings {
  constructor(n) { this.n = n; this.prev = null; this.list = []; }
  step(k, s) {
    const n = this.n, cars = s.cars;
    const lead = new Float64Array(n * n);
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) if (a !== b) lead[a * n + b] = cars[a].z - cars[b].z;
    if (this.prev) for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
      if (a === b || !cars[a].act || !cars[b].road) continue;
      if (this.prev[a * n + b] <= 0 && lead[a * n + b] > 0) this.list.push({ k, t: +s.t.toFixed(3), a, b });
    }
    this.prev = lead;
  }
}

// 清单 → 一行字（测试、提示用）
export function tauntLine(e, names) {
  const A = names[e.a], B = names[e.b];
  if (e.kind === 'pass') return A + ' 超过了 ' + B;
  return A + ' 笑着开过了' + WHY_OF[e.why] + '的 ' + B;
}
export const WHY_OF = { pull: '被拦下', arrest: '被带走', crash: '撞了车' };
