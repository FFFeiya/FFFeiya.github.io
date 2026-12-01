// 游戏状态机 + 固定步长模拟循环 + 输入。规则全部在 logic.js（全局 Drive），这里只负责驱动它。
// 状态：title 标题 → countdown 倒计时 → driving 开车 → arrived 到达 / arrested 被带走
// 输入代码和原型 ui.js 完全一样（G1/G0 油门按下/松开，B1/B0 刹车，L/R 换道，M 标记），并照样记进 Track，录下来的局可以对照。
//
// 给后面的模块用：
//   game.state、game.G（规则的整局状态，只读）、game.snapshot()（HUD 用的一份平面数据）
//   game.start() 开局；game.restart()；game.input(code)；game.advance(秒)；game.fastForward(秒)
//   game.record() 本局的 Track 记录（种子 + 输入日志 + 事件 + 结果）
//   D8 新手教学段：game.turnT（开到转折点的模拟秒，之前是 null）、game.deadlineClock()（转折点之后过了几秒，之前 null）、
//   game.beats（四个节拍的结果）、game.lawfulLeft()；事件 beat / prologueEnd（见 NOTES.md「新手教学前段（D8）」）
//   opts.atTurn = true：从转折点开局（跳过教学段，倒计时一开车就数）
import { Events } from './events.js';
import { rushSnap } from './rush.js';   // FIXUI：狂飙表用的数
import { applyLevel, removeRivals, createLevelGame, placeAtTurn, lawfulRemaining } from './level1.js';

const C = CONFIG;

// D8：四个节拍的状态（game.beats，snapshot().beats 同一个对象，只读）。result：
//   slow: 'overtook' 压线超过去 / 'waited' 跟着等它们拐走 / 'maxZ'；red99、redcam: 'ran' 闯了 / 'waited' 停下等绿灯 / 'green' 到的时候已经绿了；
//   cop: 'tail' 被跟上 / 'passed' 没事开过去。log 是发过的 beat 事件（带 t）
function newBeats() {
  const L = () => ({ arriveT: null, stopT: null, greenT: null, ranT: null, passT: null, cam: null, camResult: null, result: null, waited: null, done: false });
  return {
    slow: { seeT: null, crossT: null, overT: null, leaveT: null, goneT: null, why: null, waited: null, result: null, done: false },
    red99: L(), redcam: L(),
    cop: { seeT: null, tailT: null, passT: null, result: null, done: false },
    log: [],
  };
}

export class Game {
  // opts: { level, seed, bot（让规则自带的机器人开玩家的车：steady/rash/allin/sly/fixed）, noCountdown, atTurn }
  constructor(opts) {
    this.opts = opts;
    this.level = opts.level;
    applyLevel(C, this.level);
    if (this.level.wreckFrame && !C.wfOff) C.wreckFrame = this.level.wreckFrame; else delete C.wreckFrame;   // WRECK：第 1~5 段才有；不放进 level.config，多人拿 LEVEL1.config 用
    this.state = 'title';
    this.G = null;
    this.acc = 0;
    this.evPtr = 0;
    this.prev = {};
    this.deadlineHit = false;
    this.endInfo = null;
    this.turnT = null;
    this.beats = null;
    // 每个模拟步的钩子（剧情层、测试用的脚本司机）：preStep 在规则走一步之前调用（只能通过 input() 给输入），
    // observers 在走完、事件发完之后调用（只读，不许改 G）
    this.preStep = [];
    this.observers = [];
  }

  setState(to) {
    if (to === this.state) return;
    const from = this.state; this.state = to;
    Events.emit({ kind: 'state', src: 'game', t: this.G ? this.G.t : 0, from, to, text: '' });
  }

  // 建一局。hold = true 时停在标题画面（场景已经搭好、不走），等 go()
  start(hold = false) {
    const o = this.opts;
    this.G = createLevelGame(C, this.level, o.seed, { noCountdown: !!o.noCountdown, playerBot: o.bot || undefined });
    removeRivals(this.G);
    const atTurn = !!(o.atTurn && this.level.turnStart);
    if (atTurn) placeAtTurn(this.G, this.level);
    this.acc = 0; this.evPtr = 0; this.deadlineHit = false; this.endInfo = null;
    this.atTurn = atTurn;
    this.turnT = this.level.prologue || this.level.clockFrom !== undefined || this.level.turnOnRoadEnd /* L3 */ ? null : 0;   // 没有教学段的关卡：倒计时从开局算（和以前一样）；D10a：clockFrom = 开过这里才开始数
    this.beats = this.level.prologue ? newBeats() : null;
    this.prev = { st: null, vio: {}, seg: -1, tun: false, jam: false, dmg: 0 };
    Events.clear();
    Track.begin(this.G, { cam: 2, view: 'rear3d', noCountdown: !!o.noCountdown, playerBot: o.bot || null });
    this.state = 'title';
    if (!hold) this.go();
  }

  // 标题 → 倒计时（或直接开车）
  go() { if (this.state === 'title' && this.G) this.setState(this.G.cd > 0 ? 'countdown' : 'driving'); }

  restart() { this.start(); }

  // FIX6：停在路头、等玩家按住转向键掉头
  turnReady() { const e = this.G && this.G.roadEnd; return !!(e && C.roadEnd.turn && e.t0 !== null && !e.go); }

  // 和 ui.js 的 setInput 一样的输入代码
  input(code) {
    const G = this.G; if (!G || (this.state !== 'driving' && this.state !== 'countdown')) return;
    const inp = G.input;
    if (code === 'H') { Track.input(G, code); if (G.gates) inp.honk = true; Events.emit({ kind: 'honk', src: 'game', t: G.t, text: '' }); return; }   // FIX9 / FIXGOOSE：喇叭：发事件、记按键；有鹅群的关卡规则读 inp.honk，别的关卡不读
    if ((code === 'L' || code === 'R' || code === 'M') && G.cd > 0) return;
    if (code === 'G1') { if (inp.gas) return; inp.gas = true; }
    else if (code === 'G0') { if (!inp.gas) return; inp.gas = false; }
    else if (code === 'B1') { if (inp.brake) return; inp.brake = true; }
    else if (code === 'B0') { if (!inp.brake) return; inp.brake = false; }
    else if (code === 'T1' || code === 'T0') { if (!this.level.turnOnRoadEnd || !!inp.turn === (code === 'T1')) return; inp.turn = code === 'T1'; }   // FIX6：按住转向键掉头（第 6 段）
    else if (code === 'L') inp.change = -1;
    else if (code === 'R') inp.change = 1;
    else if (code === 'M') inp.mark = true;
    else return;
    Track.input(G, code);
  }

  running() { return this.G && (this.state === 'countdown' || this.state === 'driving') && !this.G.over; }

  // 一个固定步（1/60 秒）
  stepOnce() {
    const G = this.G;
    for (const f of this.preStep) f(G);
    Drive.step(G);
    Track.observe(G);
    this.pump();
    for (const f of this.observers) { try { f(G); } catch (e) { console.error(e); } }
  }

  // 实时推进：和 ui.js 一样的累加器，每帧最多 8 步
  advance(dt) {
    if (!this.running()) return;
    this.acc += Math.min(0.1, dt);
    let n = 0;
    while (this.acc >= C.dt && n++ < 8 && this.running() && !(this.hold && this.hold())) {   // FIX4：hold（第 2 段）：念罚单的卡一出来，这一批剩下的步就不走了
      this.stepOnce(); this.acc -= C.dt; }
  }

  // 快进到模拟时间 sec（不画画面）。sec = Infinity：一直到这一局结束
  fastForward(sec) {
    let guard = 0;
    while (this.running() && this.G.t < sec && guard++ < 60 * (C.tCap + 10)) this.stepOnce();
  }

  // 把规则事件和推导事件发到事件流
  pump() {
    const G = this.G, p = G.cars[0], P = this.prev, fresh = [];
    while (this.evPtr < G.events.length) {
      const e = G.events[this.evPtr++];
      if (e.car !== 0) continue;
      fresh.push(e);
      Events.emit(Object.assign({ src: 'rule' }, e));
    }
    const ev = (kind, extra) => Events.emit(Object.assign({ kind, src: 'game', t: G.t, text: '' }, extra));
    if (this.state === 'countdown' && G.cd <= 0) this.setState('driving');
    const st = Drive.copStatus(G, p).k;
    if (st !== P.st) { ev('status', { from: P.st, to: st }); P.st = st; }
    for (const k in p.viol) {
      if (p.viol[k] && !P.vio[k]) { P.vio[k] = G.t; ev('vioStart', { key: k, name: Drive.VNAME[k] }); }
      else if (!p.viol[k] && P.vio[k] !== undefined && P.vio[k] !== null) { ev('vioEnd', { key: k, name: Drive.VNAME[k], dur: G.t - P.vio[k] }); P.vio[k] = null; }
    }
    // D8：转折点（教学段结束）：倒计时从这一刻开始。从转折点开局时开车那一刻就算（skipped: true）
    if (this.level.turnOnRoadEnd && this.turnT === null && G.roadEnd && G.roadEnd.go) this.turnT = G.t;   // L3
    const pro = this.level.prologue;
    if (pro && this.turnT === null && G.cd <= 0 && (this.atTurn || p.z >= pro.end)) {
      this.turnT = this.atTurn ? 0 : G.t;
      const lw = this.lawfulLeft();
      ev('prologueEnd', { z: Math.round(p.z), skipped: this.atTurn, deadline: this.level.deadline, lawfulLeft: lw, lawfulLate: lw === null ? null : +(lw - this.level.deadline).toFixed(1), beats: this.beats });
    }
    if (pro && this.beats && !this.atTurn) this.trackBeats(G, p, ev, fresh);
    // D10a：第 2 段这种没有教学段的关卡：车开过 level.clockFrom（收费站出口）倒计时才开始，发 clockStart
    const cf = this.level.clockFrom;
    if (!pro && cf !== undefined && this.turnT === null && G.cd <= 0 && p.z >= cf) { this.turnT = G.t; ev('clockStart', { z: Math.round(p.z), deadline: this.level.deadline }); }
    const sg = Drive.segOf(p.z); if (sg !== P.seg) { P.seg = sg; ev('seg', { idx: sg, name: C.segs[sg].name, text: '进入' + C.segs[sg].name, prologue: !!pro && sg < (pro.segs || 0) }); }
    const tun = Drive.inTunnel(p.z); if (tun !== P.tun) { P.tun = tun; ev('tunnel', { inside: tun }); }
    const jam = Drive.inJam(G.W, p.z); if (jam !== P.jam) { P.jam = jam; ev('jam', { inside: jam }); }
    const dl = Drive.dmgLevel(p); if (dl !== P.dmg) { P.dmg = dl; ev('dmg', { lvl: dl }); }
    const dc = this.deadlineClock();
    if (!this.deadlineHit && dc !== null && dc > this.level.deadline && !p.finished && !p.out) { this.deadlineHit = true; ev('deadline', { text: this.level.deadlineText ?? this.level.missedText ?? '已停止值机' /* F1：'' = 不出这一条（第 3 段）；missedText 是第 7 段分支的名字 */ }); }
    if (p.finished && this.state !== 'arrived') {
      // D8：time = 从转折点算的秒数（和倒计时比），total = 整局模拟秒
      const tt = (G.clockStop !== undefined ? G.clockStop : p.finishT) /* FIX8：倒计时停在最后一拦 */ - (this.turnT || 0), late = tt > this.level.deadline + this.level.lateGrace || !!(G.guide && G.guide.why);   // L3：跟丢了也算没赶上
      this.endInfo = { kind: 'arrived', time: tt, total: p.finishT, turnT: this.turnT, late };
      Track.close(G); Track.finish(G);
      this.setState('arrived');
      ev('arrive', { time: tt, total: p.finishT, late, text: late ? '到了，但是迟到了' : '准时到达机场' });
    } else if ((p.out === 'wreck' || p.out === 'fuel' /* FIX7：没油 = 没赶上 */) && this.state !== 'arrived') {   // L6：车撞停了 = 这一段的没赶上，照样走结尾
      this.endInfo = { kind: 'arrived', time: p.outT - (this.turnT || 0), total: p.outT, turnT: this.turnT, late: true, wreck: p.out === 'wreck', fuel: p.out === 'fuel' };   // FIX7
      Track.close(G); Track.finish(G);
      this.setState('arrived');
      ev('arrive', { late: true, text: p.out === 'fuel' ? '没油了' : '车撞停了' });   // FIX7
    } else if (p.out === 'scrap' && this.state !== 'arrested') {   // WRECK：架子又撞了一次：出局，状态同被带走，kind 区分
      this.endInfo = { kind: 'scrap', time: p.outT };
      Track.close(G); Track.finish(G);
      this.setState('arrested');
      ev('scrapped', { n: p.crashes, text: '车撞散了' });
    } else if (p.out === 'arrest' && this.state !== 'arrested') {
      this.endInfo = { kind: 'arrested', time: p.outT };
      Track.close(G); Track.finish(G);
      this.setState('arrested');
      ev('arrested', { text: '无证驾驶，被带走了' });
    }
  }

  // D8：倒计时的钟：转折点之后过了几秒；还没到转折点是 null（倒计时没开始，HUD 不显示）
  deadlineClock() { const G = this.G, su = G && G.cars[0].summit; return G && this.turnT !== null ? (su && su.stopT !== null ? su.stopT : G.clockStop !== undefined ? G.clockStop : G.t) - this.turnT : null; /* FIX7：山顶停稳后不再数；FIX8：拦停停稳（G.clockStop）后不再数 */ }
  // D8：守规矩的车从玩家现在的位置开到终点还要几秒（表是 seedscan --lawful 预先算的）
  lawfulLeft() { const G = this.G; if (!G || this.level.noLawful) return null; const v = lawfulRemaining(G.seed, G.cars[0].z, this.atTurn); return v === null ? null : +v.toFixed(1); }
  // D8：路口 i 的情况：有没有摄像头、现在什么灯、还剩几秒、是不是还停在「到了才开始数」
  lightInfo(i) {
    const G = this.G, it = G && G.W.inters[i]; if (!it) return null;
    const ls = Drive.lightState(it, G.t);
    return { idx: i, z: it.z, cam: G.W.cams.some((c) => c.inter === it.id), cross: !it.noCross, phase: ls.phase, left: ls.left, held: !!(it.hold && it.hold.fired === null), red: it.cycle - (it.green ?? C.lightGreen) - (it.yellow ?? C.lightYellow) };
  }

  // D8：新手教学段四个节拍。只读 G（每步 pump 里调用），发 beat 事件：{ kind: 'beat', beat: 1..4, id, what, ... }
  trackBeats(G, p, ev, fresh) {
    const B = this.beats, pro = this.level.prologue, t = G.t;
    const emit = (n, id, what, extra) => { const o = Object.assign({ beat: n, id, what }, extra); B.log.push(Object.assign({ t: +t.toFixed(2) }, o)); ev('beat', o); };
    // ① 慢车（并排两辆）
    const S = B.slow;
    if (!S.done) {
      const cars = G.traf.filter((o) => o.script && pro.slow.ids.includes(o.script.id));
      const here = cars.filter((o) => !o.script.gone);
      if (S.seeT === null && here.some((o) => o.z - p.z > 0 && o.z - p.z < 60)) { S.seeT = t; emit(1, 'slow', 'see', { dist: Math.round(Math.min(...here.map((o) => o.z - p.z))) }); }
      if (S.seeT !== null && S.crossT === null && p.x < 1.5 && p.z < pro.slow.b) { S.crossT = t; emit(1, 'slow', 'cross', { z: Math.round(p.z) }); }
      if (S.seeT !== null && S.overT === null && here.length && here.every((o) => p.z > o.z + 3 && !o.script.why)) { S.overT = t; S.result = 'overtook'; emit(1, 'slow', 'overtook', { crossed: S.crossT !== null }); }
      for (const e of fresh) {
        if (e.kind === 'scriptleave' && pro.slow.ids.includes(e.id) && S.leaveT === null) {
          S.leaveT = t; S.why = e.why; S.waited = e.waited;
          if (!S.result) S.result = e.why === 'waited' ? 'waited' : e.why;
          emit(1, 'slow', 'leave', { why: e.why, waited: e.waited, turnZ: e.turnZ });
        }
        if (e.kind === 'scriptgone' && pro.slow.ids.includes(e.id) && cars.every((o) => o.script.gone)) { S.goneT = t; S.done = true; emit(1, 'slow', 'gone', {}); }
      }
    }
    // ②③ 两个路口
    for (const [n, key] of [[2, 'red99'], [3, 'redcam']]) {
      const L = B[key], i = pro[key].inter, it = G.W.inters[i];
      if (L.done || !it) continue;
      if (L.cam === null) L.cam = G.W.cams.some((c) => c.inter === it.id);
      for (const e of fresh) {
        if (e.kind === 'holdgo' && e.inter === it.id) { L.arriveT = t; L.cam = G.W.cams.some((c) => c.inter === it.id); emit(n, key, 'arrive', { inter: i, left: e.left, cam: L.cam, dist: Math.round(it.z - p.z) }); }
        if (e.kind === 'red' && p.redRun === it.id) { L.ranT = t; L.result = 'ran'; emit(n, key, 'ran', { inter: i, cam: L.cam, waited: L.stopT !== null ? +(t - L.stopT).toFixed(1) : 0 }); }
        if (e.kind === 'cam' && L.ranT !== null) { L.camResult = e.result; emit(n, key, 'cam', { result: e.result, sure: !!e.sure, pts: e.pts || 0 }); }
      }
      const ls = Drive.lightState(it, t), d = it.z - p.z;
      if (L.arriveT !== null && L.stopT === null && p.v < 0.3 && d > 0 && d < 40 && ls.phase !== 'g') { L.stopT = t; emit(n, key, 'stopped', { inter: i, left: +ls.left.toFixed(1), phase: ls.phase }); }
      if (L.arriveT !== null && L.greenT === null && d > 0 && ls.phase === 'g') { L.greenT = t; emit(n, key, 'green', { inter: i, waited: L.stopT !== null ? +(t - L.stopT).toFixed(1) : 0 }); }
      if (p.intIdx > i && L.passT === null) {
        L.passT = t; if (!L.result) L.result = L.stopT !== null ? 'waited' : 'green';
        L.waited = L.stopT !== null ? +(t - L.stopT).toFixed(1) : 0;
        emit(n, key, 'passed', { inter: i, onRed: L.ranT !== null, waited: L.waited });
      }
      if (L.passT !== null && (!L.cam || L.ranT === null || L.camResult !== null)) L.done = true;
    }
    // ④ 明停的警车（C.scriptCops 第一辆）
    const K = B.cop;
    if (!K.done) {
      const u = G.cops.find((c) => c.script);
      if (u) {
        if (K.seeT === null && u.homeZ - p.z <= u.visD && u.homeZ - p.z > 0) { K.seeT = t; emit(4, 'cop', 'see', { dist: Math.round(u.homeZ - p.z), bar: Math.round(p.bar), speeding: !!(p.viol.spd || p.viol.sev) }); }
        for (const e of fresh) {
          if (e.cop !== u.id) continue;
          if (e.kind === 'tail') { K.tailT = t; K.result = 'tail'; emit(4, 'cop', 'tail', { bar: Math.round(p.bar), dur: e.dur }); }
          else if (e.kind === 'chase') emit(4, 'cop', 'chase', { vio: e.what });
          else if (e.kind === 'ticket') { emit(4, 'cop', 'ticket', { vio: e.what, pts: e.pts }); K.done = true; }
          else if (e.kind === 'tailok') { emit(4, 'cop', 'tailok', {}); K.done = true; }
        }
        if (K.passT === null && p.z > u.homeZ + 2) { K.passT = t; if (!K.result) K.result = 'passed'; emit(4, 'cop', 'passed', { tailed: K.tailT !== null, bar: Math.round(p.bar) }); if (K.tailT === null) K.done = true; }
      }
    }
  }

  // D10a：收费站的样子：每条道的杆（down / up / fall、broken）、正在交费的剩几秒、还没交费的车数和大货车数、玩家过杆的结果
  tollInfo() {
    const G = this.G, T = G.toll, q = {};
    for (const o of G.traf) if (o.toll && !o.toll.paid) { const k = o.toll.lane; q[k] = q[k] || { cars: 0, trucks: 0 }; q[k].cars++; if (o.truck) q[k].trucks++; }
    const lanes = {};
    for (const L of Object.keys(T.lanes)) { const r = T.lanes[L]; lanes[L] = { gate: r.gate, broken: r.broken, svcLeft: r.svc ? +r.svcLeft.toFixed(1) : null, svcPlayer: r.svc === G.cars[0], served: r.n, queue: q[L] || { cars: 0, trucks: 0 } }; }
    return { z: T.z, lanes, res: G.cars[0].tollRes || null };
  }

  record() { return Track.rec(); }

  // HUD 和其他界面读的一份数据（只读拷贝）
  snapshot() {
    const G = this.G;
    if (!G) return { state: this.state };
    const p = G.cars[0], lim = Drive.limitAt(p.z), cs = Drive.copStatus(G, p);
    const it = G.W.inters[p.intIdx];
    let nextLight = null;
    if (it && it.z - p.z < (this.level.lightSight || 400) /* L4：雾里看得见灯才显示 */) { const li = this.lightInfo(p.intIdx); nextLight = { dist: it.z - p.z, phase: li.phase, left: li.left, idx: p.intIdx, cam: li.cam, held: li.held }; }
    const dc = this.deadlineClock(), lw = this.level.prologue ? this.lawfulLeft() : null;
    const lostG = !!(G.guide && G.guide.why), dLeft = dc === null ? this.level.deadline : lostG ? -1 : this.level.deadline - dc;   // L3：跟丢了就不再倒数
    return {
      state: this.state, t: G.t, countdown: G.cd,
      kmh: p.v * C.kmhPerMs, limitKmh: lim * C.kmhPerMs, speeding: p.viol.spd || p.viol.sev,
      license: p.license, licenseMax: C.license, unlicensed: p.unlicensed,
      bar: p.bar, tailBar: p.unlicensed ? C.tailBarUnlic : (this.level.hudTailBar ?? C.tailBar),   // L2：hudTailBar 这一段红线画在哪
     
      cop: { k: cs.k, d: cs.d, tailLeft: p.tailLeft, tailTotal: p.tailTotal, pulled: p.pull > 0 },
      // D8：deadlineOn = 倒计时开始了没有（转折点之前 false，deadlineLeft 停在 deadline，HUD 应该藏起来）
      deadline: this.level.deadline, deadlineLeft: dLeft, deadlineOn: dc !== null, sinceTurn: dc, turnT: this.turnT,
      prologue: !!this.level.prologue && dc === null, atTurn: !!this.atTurn,
      // D8：「按规矩开」：lawfulLeft = 守规矩的车从这里到终点还要几秒；lawfulLate = 比倒计时晚几秒（转折点之前 = 在转折点时的那个数）
      lawfulLeft: lw, lawfulLate: lw === null ? null : dc === null ? +(lawfulRemaining(G.seed, this.level.prologue.end, false) - this.level.deadline).toFixed(1) : +(lw - dLeft).toFixed(1),
      // FIX7：油（还能开几米 / 还差几米到山顶）、轻了多少、掉了哪些
      fuel: C.fuel ? { left: p.fuel, max: C.fuel.start, range: p.fuel / Drive.fuelRate(p), need: Math.max(0, C.trackLen - p.z), per: C.fuel.per, min: C.fuel.min, total: C.partsDrop.list.length, svc: G.station.svc, own: C.station.own, inSt: Drive.inStation(p.z) && p.x > 3.5, done: !!p.stDone } : null,
      weight: C.light ? Drive.weightK(p) : null, lost: p.lost ? Object.keys(p.lost) : null,
      beats: this.beats,
      distLeft: Math.max(0, C.trackLen - p.z), trackLen: C.trackLen, z: p.z,
      nextLight, violations: p.vList.slice(), dmg: Drive.dmgLevel(p), dmgMax: C.dmgMax, heatTier: Drive.heatTier(p), rush: rushSnap(p) /* FIXUI：狂飙表 */,
      seg: C.segs[Drive.segOf(p.z)].name, inTunnel: Drive.inTunnel(p.z), crashes: p.crashes, caught: p.caught,
      end: this.endInfo,
      // D10a：收费站和老费（只有关卡写了 C.toll / 带 recur 的 scriptCops 才有）
      toll: G.toll ? this.tollInfo() : null,
      fei: G.fei ? { id: G.fei.u.id, n: G.fei.n, st: G.fei.u.st, away: G.fei.away, backIn: G.fei.away && isFinite(G.fei.backAt) ? +(G.fei.backAt - G.t).toFixed(1) : null, dz: +(G.fei.u.z - p.z).toFixed(1), fin: G.fei.fin, tailing: p.tailBy === G.fei.u } : null,
    };
  }
}
