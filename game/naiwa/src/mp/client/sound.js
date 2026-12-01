// 多人：声音。直接用单人的 Sound（audio.js）和 audioconfig.js，不另写音效；这里只负责「什么时候响」。
// 只观察：每拍 S.frame 之后读 S.G，听 onStep / v.final；不改世界，不用模拟的随机数。没有 AudioContext 时照样判断、照样记日志。
//
//   连续的（发动机、警笛）、轮胎、红灯滴答、喇叭、电台：读现在画面上的世界里自己座位的车（先走的那个，和手感一样）。
//   撞车、轻剐蹭、刚挨上：跟画面走（先走的世界一出现就响），按「种类 + 时刻」记账，定下来时核对：
//     回滚把同一下挪了几步 → 还是那一声，不再响；猜的时候没有、重算出来才有 → 那时补一声；响了但最后没有这件事 → 记「被推翻」。
//   其余一次性的（拍照、罚单、闯红灯的喇叭、警车跟上、到达、被带走）：只对定下来的事件（v.final）响。
//   在追赶（刷新回来、卡了半秒以上）：只记不响，追上以后也不补。
import { Sound } from '../../audio.js';

const SAME = 30;       // 步：回滚把一下挪开这么多步以内，算同一下
const CATCH = 30;      // 落后这么多步以上 = 在追赶
const GAP = 0.35;      // 秒：剐蹭 / 挨上的最短间隔（和单人一样）
const STALE = 2;       // 秒：定下来时已经过了这么久的一次性声音不响

export class MpSound {
  constructor({ disabled }) {
    const me = this;
    this.seat = 0; this.state = 'title'; this.S = null; this.run = 0; this.lastFrame = 0;
    this.game = { observers: [], get G() { return me.S ? me.S.G : null; }, get state() { return me.state; },
      running() { const G = this.G, c = G && G.cars[me.seat]; return !!G && (me.state === 'countdown' || (me.state === 'driving' && !G.over && !c.finished && !c.out)); } };
    this.log = [];            // [{ n, k 步, t 模拟秒, why, wall, run }]：出过的声音（不管有没有 AudioContext）
    this.quiet = false; this.why = '';
    const s = this.s = new Sound(this.game, null, { disabled, events: false, contact: false,
      me: (G) => G.cars[this.seat], input: (G) => { const c = G.cars[this.seat]; return (c.bot ? c.cmd : c.inp) || {}; } });
    const sfx = s.sfx.bind(s);
    s.sfx = (n, o) => {
      if (this.quiet) return;
      this.log.push({ n, k: this.S ? this.S.step : 0, t: this.S ? +this.S.G.t.toFixed(4) : 0, why: this.why, wall: +performance.now().toFixed(1), run: this.run });
      if (this.log.length > 4000) this.log.shift();
      sfx(n, o);
    };
    this.reset();
  }

  unlock() { this.s.unlock(); }
  key(k) { return this.s.key(k); }
  // 笑声（tauntui.js）用：同一个 AudioContext、同一条总线；还没建就 null（不在这里建，要等玩家操作）
  out() { const s = this.s; return s.ctx ? { ctx: s.ctx, dest: s.sfxBus } : null; }

  reset() {
    this.done = 0; this.top = 0; this.rec = new Map(); this.led = []; this.byKey = new Map();
    this.at = { graze: -9, touch: -9 };
    this.stat = { delay: { crash: [], graze: [], touch: [] }, evDelay: [], played: { crash: 0, graze: 0, touch: 0 }, over: { crash: 0, graze: 0, touch: 0 }, late: 0, moved: 0, quiet: 0, ev: [] };
  }

  begin(seat) {   // 每局开始，createSync 之前
    this.seat = seat; this.S = null; this.state = 'title'; this.reset();
    if (this.run++) this.s.newRun();
  }
  attach(S) { this.S = S; this.setState('countdown'); }
  setState(to) {
    if (to === this.state) return;
    const from = this.state; this.state = to;
    this.s.onEvent({ kind: 'state', from, to });
  }

  // 每算一步（包括重算）之后：记这一步自己座位发生了什么；同一步重算会覆盖
  onStep(G, k, P) {
    if (k < this.done) return;
    const p = G.cars[this.seat], r = { occ: [] };
    for (let i = P.evAt[k]; i < G.events.length; i++) { const e = G.events[i]; if (e.kind === 'crash' && e.car === this.seat) r.occ.push({ kind: 'crash', key: 'crash|' + e.t.toFixed(4), t: e.t }); }
    if (!(p.slide > 0)) for (const n of ['graze', 'touch']) if (p[n] >= G.t - 0.05) r.occ.push({ kind: n, key: n + '|' + p[n].toFixed(4), t: p[n] });
    this.rec.set(k, r);
  }

  // 每拍 S.frame 之后
  tick(v) {
    const S = this.S, P = S.peer, sim = S.step, st = v.status, adv = sim - this.top;
    this.quiet = !!st.catchingUp || (P.behind || 0) > CATCH || adv < 0;
    if (S.kind === 'lockstep') this.direct(v); else this.contacts(sim, st.confirmed);
    this.why = '定下来的';
    for (const e of v.final || []) {
      if (e.car !== this.seat) continue;
      if (e.kind === 'finish') this.setState('arrived');
      else if (e.kind === 'out') this.setState('arrested');
      if (e.kind === 'crash' || S.G.t - e.t > STALE) continue;
      this.s.onEvent(e);
    }
    // 电台、轮胎、滴答、喇叭：走了几步就跑几次单人每步的判断（重算的步不再跑）
    this.why = '画面';
    for (let i = 0, n = Math.min(8, adv); i < n; i++) for (const f of this.game.observers) f(S.G);
    if (sim > this.top) this.top = sim;
    this.quiet = false;
  }
  countdown() { this.why = '倒计时'; for (const f of this.game.observers) f(this.S.G); }

  // 撞车、剐蹭、挨上的账本
  contacts(sim, confirmed) {
    const now = performance.now(), here = new Set();
    for (let k = this.done; k < sim; k++) { const r = this.rec.get(k); if (r) for (const o of r.occ) here.add(o.key); }
    for (let k = this.done; k < sim; k++) { const r = this.rec.get(k); if (r) for (const o of r.occ) if (!this.byKey.has(o.key)) this.found(o, k, sim, here, now); }
    while (this.done < confirmed && this.done < sim) {
      const r = this.rec.get(this.done);
      if (r) for (const o of r.occ) { const L = this.byKey.get(o.key); if (L && !L.fin) { L.fin = true; if (L.res === 'play') this.stat.delay[L.kind].push(+(now - L.wall).toFixed(1)); } }
      this.rec.delete(this.done); this.done++;
    }
    this.led = this.led.filter((L) => {
      if (L.fin) { if (L.k > this.done - 600) return true; this.byKey.delete(L.key); return false; }
      if (L.k >= this.done - SAME) return true;
      if (L.res === 'play') this.stat.over[L.kind]++;   // 响过，但定下来没有这件事
      this.byKey.delete(L.key); return false;
    });
  }
  found(o, k, sim, here, now) {
    // 回滚挪开的同一下：账上有一条同种类、离得近、自己那一刻已经不在了的
    const old = this.led.find((L) => !L.fin && L.kind === o.kind && !here.has(L.key) && Math.abs(L.k - k) <= SAME);
    if (old) { this.byKey.delete(old.key); old.key = o.key; old.k = k; this.byKey.set(o.key, old); this.stat.moved++; return; }
    let res = 'play';
    if (this.quiet || sim - k > CATCH) res = 'quiet';
    else if (o.kind === 'graze' && Math.abs(o.t - this.at.graze) <= GAP) res = 'gap';
    else if (o.kind === 'touch' && (Math.abs(o.t - this.at.touch) <= GAP || Math.abs(o.t - this.at.graze) <= GAP)) res = 'gap';
    const L = { kind: o.kind, key: o.key, k, t: o.t, wall: now, res, fin: false };
    this.led.push(L); this.byKey.set(o.key, L);
    if (res !== 'play') { if (res === 'quiet') this.stat.quiet++; this.stat.ev.push({ kind: L.kind, t: L.t, k, res }); return; }
    if (sim - k > 8) this.stat.late++;
    this.play(L, sim);
  }
  play(L, sim) {
    this.stat.played[L.kind]++; this.stat.ev.push({ kind: L.kind, t: L.t, k: L.k, res: 'play', sim });
    this.why = L.kind + '|' + L.t.toFixed(4);
    if (L.kind === 'crash') this.s.onEvent({ kind: 'crash' });
    else { this.at[L.kind] = L.t; this.s.sfx(L.kind); }
  }
  // 「等齐了再走」：看到的就是定下来的
  direct(v) {
    const G = v.G, p = G.cars[this.seat], k = this.S.step;
    for (const e of v.final || []) if (e.kind === 'crash' && e.car === this.seat) this.play({ kind: 'crash', t: e.t, k }, k);
    if (p.slide > 0) return;
    if (p.graze >= G.t - 0.1 && Math.abs(p.graze - this.at.graze) > GAP) this.play({ kind: 'graze', t: p.graze, k }, k);
    else if (p.touch >= G.t - 0.1 && Math.abs(p.touch - this.at.touch) > GAP && Math.abs(p.touch - this.at.graze) > GAP) this.play({ kind: 'touch', t: p.touch, k }, k);
  }

  // 每拍（大厅里也调）：连续音。大约 60 次 / 秒
  frame(now) {
    const d = now - this.lastFrame; if (d < 15) return;
    this.lastFrame = now; this.s.frame(Math.min(0.1, d / 1000), false);
  }
  // 名次表：和单人的结算卡一样，翻卡声 + 台标
  results() {
    this.why = '名次表';
    if (this.state === 'driving' || this.state === 'countdown') this.setState('arrived');   // 收车时还没开到
    this.s.sfx('ui'); this.s.resultIdent();
  }
  lobby() { this.setState('title'); this.S = null; }

  report() {
    const s = this.s, q = (a, p) => { if (!a.length) return null; const b = a.slice().sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(p * b.length))]; }, d = {};
    for (const n in this.stat.delay) { const a = this.stat.delay[n]; d[n] = { n: a.length, med: q(a, 0.5), p90: q(a, 0.9), max: q(a, 1), all: a }; }
    return { disabled: !!s.disabled, ctx: s.ctx ? s.ctx.state : null, master: s.master ? s.master.gain.value : null, muted: s.muted, sfxLog: Object.assign({}, s.sfxLog),
      log: this.log.filter((x) => x.run === this.run), radio: s.log.slice(-60), delay: d, played: this.stat.played, overturned: this.stat.over, moved: this.stat.moved, late: this.stat.late, quiet: this.stat.quiet, ev: this.stat.ev };
  }
}
