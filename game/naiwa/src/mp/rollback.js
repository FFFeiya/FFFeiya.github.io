// 多人：「先走再改」（rollback）。自己的按键（带一个很小的固定延迟）先生效，别人的按键先按「还按着刚才的键」猜着走；
// 真的按键到了发现猜错，就还原到那一步、用真的按键重算到现在。不传车的位置，只传按键，每个端自己算同一个世界。
// 做法和取舍见 demo/notes/mp_rollback.md。界面层一般不直接用这个类，用 session.js。
//
// 谁说了算（主机 = 最小的真人座位，星形）：
//   - 每个真人座位每一步的按键只有一份「定下来的」值，由主机定：
//       主机收到某座位第 k 步的按键（而且还没定这一步）→ 就是它，马上定下来、转发给所有人；
//       主机自己的时钟走到 k + lateWindow 步（默认 30 步 = 0.5 秒）还没收到 → 主机替他填「还按着刚才的键」（只留油门 / 刹车，
//       不换道、不标记），定下来。之后再来的这一步的按键不要了，他自己那边也跟着改（还原重算）。
//     所以主机那边每个座位最多「没定」0.5 秒；客户端最多再加一段主机到他的单程。重算深度有上限，一个人卡了不拖别人。
//   - 主机自己的按键在采样时就定下来。
//   - 一个座位 timeoutMs（默认 3000 毫秒）没有任何包 → 主机在它下一个没定的那一步写「接管」（TAKE），之后由机器人开；
//     同一个人又发来包、并且已经追上了（带 rj 标记）→ 主机在它下一个没定的那一步写「接回」（GIVE），座位还给真人。
//     接管 / 接回也是按键流里的一个值，所以所有端在同一步切换。
// 自己的按键：在自己算到第 s 步时采样，排到第 s + delay 步（默认 2 步）。
// 时钟：主机按自己的墙钟算「现在该到第几步」。客户端用主机包里的「主机现在第几步」+ 往返时间的一半估出同一个数（取最近 3 秒里
//   往返最短的那次，慢慢拉过去），自己只算到这一步为止——不会越算越超前；落后了就多算几步追上（定下来的步一帧最多 ffMax 步，猜的最多 maxCatch 步）。
//   另外「猜着走」最多比定下来的超前 maxPred 步（默认 120 步 = 2 秒），再多就停下来等（主机没消息时）。
// 核对：每 hashEvery 步（默认 60）算一次「已经定下来的」状态摘要，客户端和主机互相发；不一致就记下哪一步，
//   客户端自动「从头重放定下来的按键」重建世界（resync），之后应该恢复一致。
// 重连：新开的端（同样的种子和座位）从第 0 步开始收主机的按键流（落后很多时一包多带），直接快进重放，追上以后自动请求接回。
//
// 包（JSON 文本，不可靠传输，丢了下一包会补）：
//   客户端 → 主机 { t:'i', s: 起始步, k: 自己的按键字符串, a: [每个真人座位我连续收到第几步], e: 我的时间, h: 摘要, rj: 1 = 我追上了要接回 }
//   主机 → 客户端 { t:'f', n: 主机现在第几步（小数）, e: 回显他的 e, d: 主机压着它多少毫秒, c: 他的按键我定到第几步,
//                   f: [[起始步, '按键字符串'], …每个真人座位一项], h: 摘要 }
//   按键字符：'0' + 数（0~31，见 match.js encodeKeys）；'P' = 接管（TAKE），'Q' = 接回（GIVE，这一步按键算 0）。
import { createMatch, stepMatch } from './match.js';
import { saveState, restoreState, stateHash } from './state.js';

const STEP_MS = 1000 / 60;
export const TAKE = 32, GIVE = 33;
const ch = (b) => String.fromCharCode(48 + b);
const un = (s, i) => s.charCodeAt(i) - 48;
export const holdOf = (v) => (v >= 32 ? 0 : v & 3);   // 「还按着刚才的键」：只留油门 / 刹车
const clock = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

export class RollbackPeer {
  constructor({ match, seat, transport, sample = null, hostSeat, delay = 2, lateWindow = 30, maxPred = 120, hashEvery = 60,
    timeoutMs = 3000, takeoverBot = 'sly', maxCatch = 8, ffMax = 1500, win = 64, catchWin = 1200,
    onMismatch = null, onStep = null, autoResync = true, maxResync = 3, trace = false }) {
    this.match = match; this.seat = seat; this.t = transport; this.sample = sample;
    this.humans = match.seats.map((k, i) => (k === 'human' ? i : -1)).filter((i) => i >= 0);
    this.host = hostSeat !== undefined ? hostSeat : Math.min(...this.humans); this.isHost = seat === this.host;
    Object.assign(this, { D: delay, W: lateWindow, maxPred, hashEvery, timeoutMs, takeoverBot, maxCatch, ffMax, win, catchWin, onMismatch, onStep, autoResync, maxResync, trace });
    this.lingerMs = 10000; this.lingerGoneMs = 20000; this.lastHostAt = null;   // 一局结束后接着收发多久（见 settled）；客户端最后一次收到主机包的时刻
    // 定下来的按键（所有端都留着整局的，重放用）：fin[座位][步]；ftop[座位] = 连续定到第几步。前 D 步大家都是 0
    this.fin = {}; this.ftop = {};
    for (const s of this.humans) { this.fin[s] = []; for (let k = 0; k < delay; k++) this.fin[s][k] = 0; this.ftop[s] = delay - 1; }
    this.mine = []; for (let k = 0; k < delay; k++) this.mine[k] = 0;
    this.sched = delay - 1;            // 自己的按键排到第几步了
    this.sampleAt = [];                // 第 k 步的按键是哪个时刻采的（量按键延迟）
    this.hashes = {}; this.peerHash = {}; this.mismatch = [];
    this.myTaken = false;              // 我的座位现在是不是机器人在开（从定下来的按键流里看）
    this.t0 = null; this.off = null; this.clk = [];   // 主机：开局时刻；客户端：估的「主机步数 − 我的墙钟步数」
    this.rtt = null; this.epoch = Math.floor(Math.random() * 1e9);   // 这一次进房间的编号（刷新页面重进会变，主机据此从头重发）
    this.stat = { frames: 0, steps: 0, rb: 0, rbDepthSum: 0, rbDepthMax: 0, rbMs: 0, rbMsMax: 0, rbFrames: 0, resim: 0, saves: 0,
      fills: 0, recv: 0, finals: 0, ownOverride: 0, waitFrames: 0, resyncs: 0, takes: [], gives: [], sentPk: 0, sentBytes: 0, maxPk: 0, lagSum: 0, lagN: 0, lagMax: 0 };
    if (trace) this.tr = { depth: [], rbMs: [], corrOther: [], corrOwn: [], lag: [] };
    if (this.isHost) {
      this.pend = {}; this.heard = {}; this.ack = {}; this.lastE = {}; this.lastERecv = {}; this.ep = {}; this.lastPkt = {}; this.taken = new Set();
      for (const s of this.humans) { this.pend[s] = []; this.heard[s] = 0; this.ack[s] = {}; for (const q of this.humans) this.ack[s][q] = delay - 1; }
    } else this.inAck = delay - 1;
    this.evReported = 0; this.prevGuess = new Map();
    this.reset();
  }

  // 世界回到开局（建局 / 重放时用）
  reset() {
    this.G = createMatch(this.match);
    this.sim = 0; this.cs = 0; this.snaps = []; this.used = []; this.evAt = []; this.hashAt = {}; this.dirty = Infinity;
  }

  // ---------- 时钟：现在应该算到第几步（返回「应该已经算完的步数」） ----------
  target(now) {
    if (this.isHost) return Math.floor((now - this.t0) / STEP_MS) + 1;
    if (this.off === null) return null;
    return Math.floor(now / STEP_MS + this.off) + 1;
  }
  clockSample(now, p) {
    if (p.e === undefined) return;
    const rtt = Math.max(0, now - p.e - (p.d || 0)), o = p.n + rtt / 2 / STEP_MS - now / STEP_MS;
    this.clk.push([now, rtt, o]);
    while (this.clk.length && this.clk[0][0] < now - 3000) this.clk.shift();
    let b = this.clk[0]; for (const x of this.clk) if (x[1] < b[1]) b = x;
    this.rtt = b[1];
    if (this.off === null || Math.abs(b[2] - this.off) > 3) this.off = b[2];
    else this.off += Math.max(-0.1, Math.min(0.1, b[2] - this.off));
  }

  // ---------- 每一帧 ----------
  frame(now) {
    this.now = now; this.stat.frames++;
    this.corr = null; this.waiting = null;
    if (this.t0 === null) { this.t0 = now; if (this.isHost) for (const s of this.humans) this.heard[s] = this.lastPkt[s] = now; }
    for (const m of this.t.poll()) this.onPacket(m.from, m.text, now);
    if (this.isHost) this.hostFill(now);
    if (this.dirty < this.sim) this.rollback();
    this.advance();
    const T = this.target(now);
    if (T === null) this.waiting = 'clock';
    else {
      let pred = 0, ff = 0;
      while (!this.G.over && this.sim < T) {
        if (this.sim - this.cs >= this.maxPred) { this.waiting = 'pred'; break; }
        this.schedule();
        const allFin = this.allFinal(this.sim);
        if (allFin ? ff >= this.ffMax : pred >= this.maxCatch) break;
        if (allFin) ff++; else pred++;
        this.stepOne(); this.advance();
      }
      this.behind = T - this.sim;
    }
    if (this.waiting) this.stat.waitFrames++;
    if (this.end === undefined && this.confirmedOver) { this.end = this.sim; this.endAt = now; }
    this.flush(now);
  }

  // ---------- 一局结束：像别的必达消息一样收齐 ----------
  // 一局「定下来的结束」出来以后界面要接着每拍调 frame（照样收发，不再往前算），直到 settled(now) 为真：
  //   主机：每个客户端都报过「最后一步之前的按键我全有了」（它的包里 a 每一项 ≥ end − 1）；好久没消息（掉线）的客户端等到结束后 lingerGoneMs 再不管。
  //         在那之前主机每拍照样按客户端报的 a 补发它缺的那段定下来的按键（结束前最后几包丢了，这里补上）。
  //   客户端：收到主机的「你收齐了」（f 包的 x），或者结束后 lingerMs 还没收到（主机已经走了，没关系：结果是定下来的）。
  //   客户端缺最后几步时不用另外要：它每拍的 i 包里的 a 就是「我有到哪」，主机照这个补发。
  hasEnd(c) { for (const s of this.humans) if (this.ack[c][s] < this.end - 1) return false; return true; }
  settled(now) {
    if (this.end === undefined) return false;
    if (this.isHost) return this.humans.every((c) => c === this.seat || this.hasEnd(c) || (now - this.lastPkt[c] > this.timeoutMs && now - this.endAt > this.lingerGoneMs));
    return !!this.endAck || now - this.endAt > this.lingerMs;
  }

  // 自己的按键排到 sim + D（中间有空档就用「还按着刚才的键」补上，不采样）
  schedule() {
    const want = this.sim + this.D;
    if (this.sched >= want) return;
    while (this.sched < want - 1) { const k = ++this.sched; this.mine[k] = holdOf(this.mine[k - 1] | 0); if (this.isHost) this.hostOwn(k); }
    const k = ++this.sched, code = this.sample ? this.sample(this.G, this.seat) | 0 : 0;
    this.mine[k] = code; this.sampleAt[k] = this.now;
    if (this.isHost) this.hostOwn(k);
  }
  hostOwn(k) { const s = this.seat; if (k === this.ftop[s] + 1) this.setFin(s, k, this.mine[k]); }

  allFinal(k) { for (const s of this.humans) if (this.fin[s][k] === undefined) return false; return true; }

  // 第 k 步每个真人座位用什么：定下来的 > 自己的 > 猜「还按着刚才的键」
  valsFor(k) {
    const v = []; let allFin = true;
    for (const s of this.humans) {
      let x = this.fin[s][k];
      if (x === undefined) {
        allFin = false;
        if (s === this.seat) x = this.mine[k] | 0;
        else { const t = this.ftop[s]; x = holdOf(this.fin[s][t] | 0); }
      }
      v[s] = x;
    }
    return { v, allFin };
  }
  toStep(v) {
    const codes = this.G.cars.map(() => 0); let ctrl = null;
    for (const s of this.humans) {
      const x = v[s];
      if (x === TAKE) (ctrl || (ctrl = [])).push({ take: s, bot: this.takeoverBot });
      else if (x === GIVE) (ctrl || (ctrl = [])).push({ give: s });
      else codes[s] = x;
    }
    return { codes, ctrl };
  }

  stepOne() {
    const k = this.sim, G = this.G, { v, allFin } = this.valsFor(k);
    if (!allFin) { this.snaps[k] = saveState(G); this.stat.saves++; } else delete this.snaps[k];
    this.evAt[k] = G.events.length; this.used[k] = v;
    const { codes, ctrl } = this.toStep(v);
    stepMatch(G, codes, ctrl);
    if (this.onStep) this.onStep(G, k, this);
    this.sim = k + 1; this.stat.steps++;
    if ((k + 1) % this.hashEvery === 0) this.hashAt[k] = stateHash(G);
    const sa = this.sampleAt[k];
    if (sa !== undefined) {
      const lag = this.now - sa; delete this.sampleAt[k];
      this.stat.lagSum += lag; this.stat.lagN++; if (lag > this.stat.lagMax) this.stat.lagMax = lag;
      if (this.tr) this.tr.lag.push(lag);
    }
  }

  // 猜错了：还原到最早猜错的那一步，用现在知道的按键重算到原来的步数；记下每辆车被挪了多少
  rollback() {
    const r = this.dirty, to = this.sim, G = this.G; this.dirty = Infinity;
    if (r >= to) return;
    const S = this.snaps[r];
    if (!S) { this.resync('缺存档'); return; }
    const t0 = clock(), pre = G.cars.map((c) => [c.z, c.x]);
    restoreState(G, S); this.sim = r;
    while (this.sim < to && !G.over) { this.stepOne(); this.stat.resim++; }
    const ms = clock() - t0, depth = to - r, st = this.stat;
    st.rb++; st.rbDepthSum += depth; if (depth > st.rbDepthMax) st.rbDepthMax = depth;
    st.rbMs += ms; st.rbFrames++; if (ms > st.rbMsMax) st.rbMsMax = ms;
    this.lastDepth = depth;
    this.corr = G.cars.map((c, i) => ({ dz: c.z - pre[i][0], dx: c.x - pre[i][1] }));
    if (this.tr) {
      this.tr.depth.push(depth); this.tr.rbMs.push(ms);
      this.corr.forEach((d, i) => { const m = Math.hypot(d.dz, d.dx * 3.5); if (m > 1e-6) (i === this.seat ? this.tr.corrOwn : this.tr.corrOther).push(m); });
    }
  }

  // 定下来的往前推：这一步所有座位都定了（用的就是定下来的值），它之后的状态就是定下来的
  advance() {
    while (this.cs < this.sim && this.allFinal(this.cs)) {
      const k = this.cs;
      delete this.snaps[k]; delete this.used[k]; if (k > 0) delete this.evAt[k - 1];
      if (this.hashAt[k] !== undefined) { this.hashes[k] = this.hashAt[k]; delete this.hashAt[k]; this.checkHash(k); }
      this.cs = k + 1;
    }
  }
  evFinal() { return this.cs >= this.sim ? this.G.events.length : this.evAt[this.cs]; }
  get confirmedOver() { return this.G.over && this.cs >= this.sim; }

  // ---------- 定下来的按键 ----------
  gotFin(s, k, v) {
    const F = this.fin[s];
    if (F[k] !== undefined) return;
    F[k] = v;
    if (this.isHost) this.stat.finals++;
    if (k < this.sim) { const u = this.used[k]; if (u && u[s] !== v) { if (k < this.dirty) this.dirty = k; if (s === this.seat && v < 32) this.stat.ownOverride++; } }
    if (k === this.ftop[s] + 1) {
      let t = k; while (F[t] !== undefined) { if (s === this.seat) { if (F[t] === TAKE) this.myTaken = true; else if (F[t] === GIVE) this.myTaken = false; } t++; }
      this.ftop[s] = t - 1;
    }
  }
  setFin(s, k, v) { this.gotFin(s, k, v); }

  // 主机：迟到的替填、掉线接管、接管中的座位一路定成 0
  hostFill(now) {
    if (this.end !== undefined) return;   // 一局定下来结束了：不再替填 / 接管（客户端收齐后不再发包，不能当成掉线）
    const T = Math.min(this.target(now), this.sim + 1);   // 整局结束后不再往后填
    for (const s of this.humans) {
      if (s === this.seat) continue;
      if (this.taken.has(s)) { while (this.ftop[s] < T + this.D) this.setFin(s, this.ftop[s] + 1, 0); continue; }
      if (now - this.heard[s] > this.timeoutMs) {
        const k = this.ftop[s] + 1; this.taken.add(s); this.pend[s] = []; this.setFin(s, k, TAKE); this.stat.takes.push({ seat: s, step: k }); continue;
      }
      while (this.ftop[s] < T - this.W) {
        const k = this.ftop[s] + 1, p = this.pend[s][k];
        if (p !== undefined) { delete this.pend[s][k]; this.stat.recv++; this.setFin(s, k, p); }
        else { this.stat.fills++; this.setFin(s, k, holdOf(this.fin[s][k - 1] | 0)); }
      }
      this.drainPend(s);
    }
  }
  drainPend(s) { const P = this.pend[s]; let k; while (P[k = this.ftop[s] + 1] !== undefined) { const v = P[k]; delete P[k]; this.stat.recv++; this.setFin(s, k, v); } }
  give(s, now) {
    this.taken.delete(s); this.pend[s] = []; this.heard[s] = now;
    const k = this.ftop[s] + 1; this.setFin(s, k, GIVE); this.stat.gives.push({ seat: s, step: k });
  }

  // ---------- 核对 ----------
  checkHash(k) {
    const a = this.hashes[k];
    for (const s in this.peerHash) { const b = this.peerHash[s][k]; if (b !== undefined && a !== b) this.badHash(k, +s, a, b); }
  }
  gotHash(from, list) {
    const H = this.peerHash[from] || (this.peerHash[from] = {});
    for (const [k, h] of list) if (H[k] === undefined) { H[k] = h; const a = this.hashes[k]; if (a !== undefined && a !== h) this.badHash(k, from, a, h); }
  }
  badHash(k, seat, mine, theirs) {
    const rec = { step: k, seat, mine, theirs, at: this.sim };
    this.mismatch.push(rec); if (this.onMismatch) this.onMismatch(rec, this);
    // 客户端和主机对不上：以主机为准，从头重放定下来的按键
    if (!this.isHost && seat === this.host && this.autoResync && this.stat.resyncs < this.maxResync) this.resyncPending = true;
  }
  lastHashes() { const ks = Object.keys(this.hashes).map(Number).sort((a, b) => a - b).slice(-2); return ks.map((k) => [k, this.hashes[k]]); }

  // 从头重放定下来的按键（世界换成新建的一份；界面每帧从 view.G 读，不要自己存着旧的 G）
  resync(why) {
    this.stat.resyncs++; this.resyncWhy = why;
    this.hashes = {}; this.end = undefined; this.endAck = false;
    this.reset();
  }

  // ---------- 收包 / 发包 ----------
  onPacket(from, text, now) {
    const p = JSON.parse(text);
    if (this.isHost) {
      if (p.t !== 'i' || !this.humans.includes(from) || from === this.seat) return;
      this.lastPkt[from] = now;
      if (p.ep !== this.ep[from]) { this.ep[from] = p.ep; if (p.a) p.a.forEach((t, i) => { this.ack[from][this.humans[i]] = t; }); delete this.lastE[from]; }   // 新进来的端（刷新重进）：从它手里有的地方重发
      // 下面三样被接管的座位也要处理：回显时间（重连的端靠它对时钟）、它收到第几步（重连追赶靠它往前发）、摘要
      this.lastE[from] = p.e; this.lastERecv[from] = now;
      if (p.a) p.a.forEach((t, i) => { const q = this.humans[i]; if (t > this.ack[from][q]) this.ack[from][q] = t; });
      if (p.h) this.gotHash(from, p.h);
      if (this.taken.has(from)) { if (p.rj) this.give(from, now); else return; }
      this.heard[from] = now;
      const P = this.pend[from], top = this.ftop[from];
      for (let i = 0; i < p.k.length; i++) { const k = p.s + i; if (k > top && P[k] === undefined) P[k] = un(p.k, i); }
      this.drainPend(from);
    } else {
      if (p.t !== 'f' || from !== this.host) return;
      this.lastHostAt = now; if (p.x) this.endAck = true;
      p.f.forEach(([s0, str], i) => { const s = this.humans[i]; for (let j = 0; j < str.length; j++) this.gotFin(s, s0 + j, un(str, j)); });
      if (p.c > this.inAck) this.inAck = p.c;
      this.clockSample(now, p);
      if (p.h) this.gotHash(from, p.h);
      if (this.resyncPending) { this.resyncPending = false; this.resync('摘要不一致'); }
    }
  }
  send(to, obj) { const s = JSON.stringify(obj); this.stat.sentPk++; this.stat.sentBytes += s.length; if (s.length > this.stat.maxPk) this.stat.maxPk = s.length; this.t.send(to, s); }
  flush(now) {
    const h = this.lastHashes(), hh = h.length ? h : undefined;
    if (this.isHost) {
      const n = (now - this.t0) / STEP_MS;
      for (const c of this.humans) {
        if (c === this.seat || now - this.lastPkt[c] > this.timeoutMs) continue;   // 好久没消息的座位（掉线了）不发；它重连发来包以后接着发
        const f = this.humans.map((s) => {
          const from = this.ack[c][s] + 1, gap = this.ftop[s] - from + 1, to = Math.min(this.ftop[s], from + (gap > this.win ? this.catchWin : this.win) - 1);
          let str = ''; for (let k = from; k <= to; k++) str += ch(this.fin[s][k]);
          return [from, str];
        });
        const e = this.lastE[c];
        const x = this.end !== undefined && this.hasEnd(c) ? 1 : undefined;   // 一局结束了、他也收齐了：告诉他可以不用再发了
        this.send(c, { t: 'f', n, e, d: e !== undefined ? now - this.lastERecv[c] : undefined, c: this.ftop[c], f, h: hh, x });
      }
    } else {
      const from = this.inAck + 1, to = Math.min(this.sched, from + this.win - 1);
      let k = ''; for (let i = from; i <= to; i++) k += ch(this.mine[i] | 0);
      const T = this.target(now), rj = this.myTaken && T !== null && this.cs >= T - 2 * this.W ? 1 : undefined;
      this.send(this.host, { t: 'i', s: from, k, a: this.humans.map((s) => this.ftop[s]), e: now, ep: this.epoch, h: hh, rj });
    }
  }

  status() {
    const st = this.stat;
    return {
      mode: 'rollback', host: this.isHost, seat: this.seat, step: this.sim, confirmed: this.cs, predicted: this.sim - this.cs,
      behind: this.behind || 0, rttMs: this.rtt, waiting: this.waiting, rollbacks: st.rb, lastDepth: this.lastDepth || 0,
      maxDepth: st.rbDepthMax, avgDepth: st.rb ? st.rbDepthSum / st.rb : 0, rbMsMax: st.rbMsMax,
      fills: st.fills, ownOverride: st.ownOverride, myTaken: this.myTaken, resyncs: st.resyncs, catchingUp: (this.behind || 0) > 60,
    };
  }
}
