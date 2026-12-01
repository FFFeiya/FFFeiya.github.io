// 多人：按键同步的核心——「等齐了再走」（lockstep）。不传车的位置，只传每个真人座位每一步的按键，每个端自己算同一个世界。
//
// 结构：一个主机（hostSeat，默认最小的真人座位）+ 其余真人座位是客户端（星形）。
//   - 每个端在「自己算到第 s 步」时采样自己的按键，排到第 s + D 步（D = 输入延迟，默认 3 步 = 50 毫秒），发给主机。
//   - 主机收齐某一步所有真人座位的按键，就把这一步「定下来」（一帧 = 4 个座位的按键 + 可选的控制），发给所有客户端。
//   - 每个端（主机自己也一样）只按定下来的帧走：第 s 帧没到就停着等（stall）。机器人座位不传按键，各端本地算。
//   - 包都是「最近一段」：客户端每帧发 [主机确认过的下一步 .. 自己排到的最后一步]，主机每帧发 [这个客户端确认过的下一帧 .. 定下来的最后一帧]，
//     丢一个包下一个包会补上；也当心跳用。
//   - 核对：每 hashEvery 步（默认 60）各端算一次 stateHash，客户端发给主机、主机发给客户端，不一致就记下是哪一步（mismatch）。
//   - 掉线：主机等某个座位的按键、而那个座位已经 timeoutMs 毫秒没有任何包，主机就在「正在等的那一帧」上加控制 { take: 座位 }：
//     从这一帧起这个座位由机器人（takeoverBot）接管。控制和按键一起放在帧里，所以所有端在同一步切换。
//     接回（重连后把座位还给真人）这一轮没做，见 demo/notes/mp.md。主机掉线这一轮也没处理（整局停住）。
//
// 用法（每个端一个）：
//   const peer = new LockstepPeer({ G, seat, humans: [0, 1], transport, sample: (G, seat) => 按键数, delay: 3 });
//   每一帧（浏览器里 requestAnimationFrame，测试里假时钟）调用 peer.frame(nowMs)：收包、按墙钟该走几步就走几步（每帧最多 maxCatch 步）、发包。
//   peer.frames[k]：第 k 步定下来的帧（字符串，见 encodeFrame）；peer.hashes：{ 步: 摘要 }；peer.mismatch：不一致的记录；peer.stat：卡顿次数等。
import { stepMatch } from './match.js';
import { stateHash } from './state.js';

const STEP_MS = 1000 / 60;
const ch = (b) => String.fromCharCode(48 + b);   // 按键数 0~31 → 一个字符（'0' ~ 'O'）
const un = (s, i) => s.charCodeAt(i) - 48;

// 一帧：4 个座位各一个字符（机器人 / 被接管的座位是 '0'），有控制时后面接 '~' + JSON（很少见）
export function encodeFrame(codes, ctrl) { let s = ''; for (let i = 0; i < codes.length; i++) s += ch(codes[i] | 0); return ctrl && ctrl.length ? s + '~' + JSON.stringify(ctrl) : s; }
export function decodeFrame(f, n = 4) { const codes = []; for (let i = 0; i < n; i++) codes.push(un(f, i)); const k = f.indexOf('~'); return { codes, ctrl: k >= 0 ? JSON.parse(f.slice(k + 1)) : null }; }

export class LockstepPeer {
  constructor({ G, seat, humans, transport, sample, hostSeat, delay = 3, hashEvery = 60, timeoutMs = 2000, takeoverBot = 'sly', window = 32, maxCatch = 8, onMismatch = null }) {
    this.G = G; this.seat = seat; this.humans = humans.slice(); this.t = transport; this.sample = sample;
    this.host = hostSeat !== undefined ? hostSeat : Math.min(...humans); this.isHost = seat === this.host;
    this.D = delay; this.hashEvery = hashEvery; this.timeoutMs = timeoutMs; this.takeoverBot = takeoverBot; this.win = window; this.maxCatch = maxCatch;
    this.onMismatch = onMismatch;
    this.sim = 0;                 // 下一步要算第几步（= 已经算了几步）
    this.sched = delay - 1;       // 自己的按键排到第几步了（前 D 步大家都是「什么都没按」）
    this.mine = [];               // 自己每一步的按键
    this.frames = [];             // 定下来的帧
    this.top = -1;                // 连续收到 / 定下来的最后一帧
    this.hashes = {}; this.peerHash = {}; this.mismatch = [];
    this.stat = { stalls: 0, stallMs: 0, maxStallMs: 0, sentPk: 0, sentBytes: 0, maxPk: 0 };
    this.t0 = null; this.stallSince = null;
    for (let k = 0; k < delay; k++) this.mine[k] = 0;
    if (this.isHost) {
      this.inp = {}; this.ack = {}; this.cont = {}; this.heard = {}; this.taken = new Set();
      for (const s of humans) { this.inp[s] = []; for (let k = 0; k < delay; k++) this.inp[s][k] = 0; this.ack[s] = -1; this.cont[s] = delay - 1; this.heard[s] = 0; }
    } else this.inAck = delay - 1;   // 主机已经有了我的按键到第几步（前 D 步不用发）
  }

  frame(now) {
    if (this.t0 === null) { this.t0 = now; this.last = now; this.acc = 0; if (this.isHost) for (const s of this.humans) this.heard[s] = now; }
    const dt = now - this.last; this.last = now;
    this.acc = Math.min(this.acc + dt, STEP_MS * this.maxCatch);   // 和单人的 advance 一样的累加器；等人的时候不攒欠账（整局变慢，而不是之后快进）
    for (const m of this.t.poll()) this.onPacket(m.from, m.text, now);
    let n = 0;
    while (this.acc >= STEP_MS && n < this.maxCatch && !this.G.over) {
      if (this.sched < this.sim + this.D) {
        const k = ++this.sched, code = this.sample ? this.sample(this.G, this.seat) | 0 : 0;
        this.mine[k] = code;
        if (this.isHost) this.inp[this.seat][k] = code;
      }
      if (this.isHost) this.confirm(now);
      if (this.top < this.sim) break;
      this.apply(this.frames[this.sim]);
      this.acc -= STEP_MS; n++;
    }
    // 卡顿：该走了（攒够一步的时间）却一步都没走成
    const waiting = n === 0 && this.acc >= STEP_MS && !this.G.over;
    if (waiting) { if (this.stallSince === null) { this.stallSince = this.last - dt; this.stat.stalls++; } }
    else if (this.stallSince !== null) { const d = now - dt - this.stallSince; this.stat.stallMs += d; if (d > this.stat.maxStallMs) this.stat.maxStallMs = d; this.stallSince = null; }
    if (this.isHost) this.confirm(now);
    this.flush();
  }

  apply(f) {
    const { codes, ctrl } = decodeFrame(f, this.G.cars.length);
    stepMatch(this.G, codes, ctrl);
    this.sim++;
    if (this.sim % this.hashEvery === 0) { const k = this.sim - 1; this.hashes[k] = stateHash(this.G); this.check(k, this.host === this.seat ? null : this.host); }
  }

  // 主机：把能定下来的帧定下来；等某个座位太久（timeoutMs 没有任何包）就让机器人接管
  confirm(now) {
    for (;;) {
      const k = this.top + 1, codes = [], ctrl = [];
      let ok = true;
      for (let s = 0; s < this.G.cars.length; s++) {
        if (!this.humans.includes(s) || this.taken.has(s)) { codes.push(0); continue; }
        const v = this.inp[s][k];
        if (v !== undefined) { codes.push(v); continue; }
        if (s !== this.seat && now - this.heard[s] > this.timeoutMs) { this.taken.add(s); ctrl.push({ take: s, bot: this.takeoverBot }); codes.push(0); continue; }
        ok = false; break;
      }
      if (!ok) return;
      this.frames[k] = encodeFrame(codes, ctrl); this.top = k;
    }
  }

  check(k, from) {
    const a = this.hashes[k], keys = from === null ? Object.keys(this.peerHash) : [from];
    for (const s of keys) {
      const b = this.peerHash[s] && this.peerHash[s][k];
      if (a !== undefined && b !== undefined && a !== b) {
        const rec = { step: k, seat: +s, mine: a, theirs: b };
        this.mismatch.push(rec); if (this.onMismatch) this.onMismatch(rec);
      }
    }
  }
  gotHash(from, list) {
    const H = this.peerHash[from] || (this.peerHash[from] = {});
    for (const [k, h] of list) if (H[k] === undefined) { H[k] = h; const a = this.hashes[k]; if (a !== undefined && a !== h) { const rec = { step: k, seat: from, mine: a, theirs: h }; this.mismatch.push(rec); if (this.onMismatch) this.onMismatch(rec); } }
  }
  lastHashes() { const ks = Object.keys(this.hashes).map(Number).sort((a, b) => a - b).slice(-2); return ks.map((k) => [k, this.hashes[k]]); }

  onPacket(from, text, now) {
    const p = JSON.parse(text);
    if (this.isHost) {
      if (p.t !== 'i' || !this.humans.includes(from) || this.taken.has(from)) return;
      this.heard[from] = now;
      const A = this.inp[from];
      for (let i = 0; i < p.k.length; i++) { const k = p.s + i; if (A[k] === undefined) A[k] = un(p.k, i); }
      while (A[this.cont[from] + 1] !== undefined) this.cont[from]++;
      if (p.a > this.ack[from]) this.ack[from] = p.a;
      if (p.h) this.gotHash(from, p.h);
    } else {
      if (p.t !== 'f' || from !== this.host) return;
      for (let i = 0; i < p.k.length; i++) { const k = p.s + i; if (this.frames[k] === undefined) this.frames[k] = p.k[i]; }
      while (this.frames[this.top + 1] !== undefined) this.top++;
      if (p.a > this.inAck) this.inAck = p.a;
      if (p.h) this.gotHash(from, p.h);
    }
  }

  send(to, obj) { const s = JSON.stringify(obj); this.stat.sentPk++; this.stat.sentBytes += s.length; if (s.length > this.stat.maxPk) this.stat.maxPk = s.length; this.t.send(to, s); }
  flush() {
    const h = this.lastHashes();
    if (this.isHost) {
      for (const s of this.humans) {
        if (s === this.seat || this.taken.has(s)) continue;
        const from = this.ack[s] + 1, to = Math.min(this.top, from + this.win - 1), k = [];
        for (let i = from; i <= to; i++) k.push(this.frames[i]);
        // a = 这个客户端的按键我连续收到了第几步（它下一包就从 a + 1 发起）
        this.send(s, { t: 'f', s: from, k, a: this.cont[s], h: h.length ? h : undefined });
      }
    } else {
      const from = this.inAck + 1, to = Math.min(this.sched, from + this.win - 1);
      let k = ''; for (let i = from; i <= to; i++) k += ch(this.mine[i]);
      this.send(this.host, { t: 'i', s: from, k, a: this.top, h: h.length ? h : undefined });
    }
  }
}
