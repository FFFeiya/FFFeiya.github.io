// 第 6 段「回头」的声音（白天、山里、路通不在车上）。底座和触发日志见 audio36.js；这里改音量、冷却（gap 秒）、同时响几个（max / poly）。
import { CARDS } from './lines.js';
import { SegSound, env, plat, gain, filt, osc, noise, clamp } from './audio36.js';

export const CFG6 = {
  poly: 9,
  duck: { line: 1, honest: 1, tau: 0.15 },        // 这一段没有路通说话
  engineVol: 0.024,                               // 车里安静：发动机 0.03 → 0.024
  radio: { busyTierUp: 9 },                       // 整段逆行狂飙档一直很高，但不切到 busy：电台一直是休闲音乐
  // 电台：去程 full，发现人不在以后 back（更小）；弯里每 dead 米有一段没信号（长 deadLen 米），depth = 掉多深
  signal: { full: 0.65, back: 0.6, dead: 620, deadLen: 130, depth: 0.85, flicker: 0.4 },
  sfx: {
    plank:      { on: true, vol: 0.16, gap: 4, max: 1 },     // 上桥的那一下：桥头钢板
    collapse:   { on: true, vol: 0.30, max: 1 },             // 桥在身后塌
    uturn:      { on: true, vol: 0.12, max: 1 },             // 掉头的轮胎
    pass:       { on: true, vol: 0.07, gap: 0.4, max: 3 },  // 迎面的车呼啸过去
    honk1:      { on: true, vol: 0.042, gap: 1.2, max: 2, synth: 'beep', opt: { dur: 0.28 } },               // 远：一声
    honk2:      { on: true, vol: 0.056, gap: 0.8, max: 2, synth: 'beep', opt: { dur: 0.14, sep: 0.07, n: 3 } },  // 近：三声短的
    honk3:      { on: true, vol: 0.07, gap: 0.8, max: 2, synth: 'beep', opt: { dur: 0.9, cut: 2600 } },     // 快撞上：一声长的
    queue1:     { on: true, vol: 0.05, gap: 3.2, max: 1, synth: 'beep', opt: { dur: 0.22 } },                         // 后面的车催：一声
    queue2:     { on: true, vol: 0.09, gap: 1.6, max: 2, synth: 'beep', opt: { dur: 0.3, sep: 0.1, n: 2 } },           // 羊走完了还不走：两声，按得勤
    skim:       { on: true, vol: 0.12, gap: 0.8, max: 2 },   // 险险错开：一声拖长、往下掉的喇叭（撞车是 crash 那一下，没有这个）
    stop:       { on: true, vol: 0.28, max: 1 },             // 撞够次数，车停了
    sheep:      { on: true, vol: 0.18, gap: 3, max: 2 },     // 羊叫
    bell:       { on: true, vol: 0.04, max: 1 },             // 羊铃
    bird:       { on: true, vol: 0.03, max: 1 },             // 山里的鸟
    nav:        { on: true, vol: 0.06, gap: 3, max: 1 },     // 导航说话前的提示音
    door:       { on: true, vol: 0.18, max: 1 },             // 上车：关门
  },
  loops: {
    bed:    { on: true, vol: 0.04, opt: { lp: 300, rate: 0.08 } },   // 山里的风
    bridge: { on: true, vol: 0.07 },                                  // 桥面震动
    truck:  { on: true, vol: 0.05, synth: 'putt', opt: { f: 52, rate: 14, lp: 300 } },   // 最近的大车
    hiss:   { on: true, vol: 0.008, music: true },
  },
  honkSep: 0.15,                     // 任何两声迎面喇叭之间（上一声放完以后）至少隔这么久，不同车的喇叭不叠在一起
  birdGap: [9, 20],
  truckFar: 90,
  sheepNear: [420, 220, 90],         // 离终点这么多米各叫一声
  collapseAfter: 8,                  // 过桥多少米以后塌
};

export const SYNTH6 = {
  // 桥头钢板：一声低的撞击 + 三个不成比例的金属泛音
  plank(ctx, out, t, vol, nb) {
    osc(ctx, 'sine', 88, t, 0.3, env(ctx, out, t, vol, 0.004, 0.22)).frequency.exponentialRampToValueAtTime(48, t + 0.2);
    for (const [f, k, d] of [[310, 0.3, 0.45], [743, 0.2, 0.35], [1187, 0.12, 0.22]]) osc(ctx, 'sine', f, t, d + 0.1, env(ctx, out, t, vol * k, 0.002, d));
    noise(ctx, nb, t, 0.12, filt(ctx, 'bandpass', 1800, 1, env(ctx, out, t, vol * 0.5, 0.002, 0.08)), 0.2);
    return 0.5;
  },
  // 桥塌：两声断裂 → 一长串低沉的滚石 → 零散的碎块落水
  collapse(ctx, out, t, vol, nb) {
    for (const [dt, k] of [[0, 0.8], [0.22, 1]]) { noise(ctx, nb, t + dt, 0.2, filt(ctx, 'bandpass', 1500, 0.7, env(ctx, out, t + dt, vol * k, 0.002, 0.12)), dt * 2); osc(ctx, 'square', 140, t + dt, 0.1, filt(ctx, 'lowpass', 600, 1, env(ctx, out, t + dt, vol * 0.5 * k, 0.002, 0.08))); }
    const g = plat(ctx, out, t + 0.3, vol * 0.9, 0.15, 1.7, 1.3), am = gain(ctx, 0.6, filt(ctx, 'lowpass', 240, 0.8, g));
    noise(ctx, nb, t + 0.3, 1.7, gain(ctx, 1.6, am), 0.9); osc(ctx, 'triangle', 13, t + 0.3, 1.7, gain(ctx, 0.4, am.gain));
    osc(ctx, 'sine', 70, t + 0.3, 1.2, env(ctx, out, t + 0.3, vol * 0.7, 0.03, 0.9)).frequency.exponentialRampToValueAtTime(30, t + 1.4);
    for (let i = 0; i < 6; i++) { const t0 = t + 1.2 + i * 0.19; noise(ctx, nb, t0, 0.2, filt(ctx, 'bandpass', 700 + ((i * 3) % 4) * 220, 0.8, env(ctx, out, t0, vol * (0.3 - i * 0.03), 0.012, 0.16)), i * 0.23); }
    return 2.4;
  },
  // 掉头：一声长的轮胎叫，音高一高一低两段，后面一把碎石
  uturn(ctx, out, t, vol, nb) {
    for (const [dt, d, f] of [[0, 0.7, 1500], [0.62, 0.9, 1250]]) {
      const g = plat(ctx, out, t + dt, vol, 0.05, d, 0.2), s = osc(ctx, 'sawtooth', f, t + dt, d, filt(ctx, 'bandpass', f, 5, g));
      s.frequency.linearRampToValueAtTime(f * 0.85, t + dt + d); osc(ctx, 'sine', 19, t + dt, d, gain(ctx, 50, s.frequency));
      noise(ctx, nb, t + dt, d, filt(ctx, 'bandpass', 2800, 2, gain(ctx, 0.5, g)), 0.3);
    }
    noise(ctx, nb, t + 1.2, 0.6, filt(ctx, 'bandpass', 1200, 0.6, plat(ctx, out, t + 1.2, vol * 0.5, 0.05, 0.6, 0.4)), 0.8);
    return 1.8;
  },
  // 擦着过去的喇叭：0.8 秒，音高往下掉，后半越来越小
  skim(ctx, out, t, vol, nb, o = {}) {
    const g = env(ctx, filt(ctx, 'lowpass', 2200, 0.7, out), t, vol, 0.03, 0.75);
    for (const q of [1, 1.26]) { const f = (o.f || 390) * q, s = osc(ctx, 'square', f, t, 0.8, gain(ctx, 0.35, g)); s.frequency.setValueAtTime(f, t + 0.15); s.frequency.linearRampToValueAtTime(f * 0.72, t + 0.45); }
    return 0.8;
  },
  // 车停了：一声闷响 → 金属磨地越来越慢 → 发动机咳两下 → 漏气
  stop(ctx, out, t, vol, nb) {
    osc(ctx, 'sine', 100, t, 0.5, env(ctx, out, t, vol, 0.005, 0.4)).frequency.exponentialRampToValueAtTime(34, t + 0.35);
    noise(ctx, nb, t, 0.3, filt(ctx, 'lowpass', 900, 0.7, env(ctx, out, t, vol * 0.8, 0.004, 0.2)), 0.1);
    const g = plat(ctx, out, t + 0.1, vol * 0.5, 0.05, 1.2, 0.9), am = gain(ctx, 0.5, g), l = osc(ctx, 'square', 30, t + 0.1, 1.2, gain(ctx, 0.45, am.gain));
    l.frequency.linearRampToValueAtTime(8, t + 1.3); noise(ctx, nb, t + 0.1, 1.2, filt(ctx, 'bandpass', 2300, 2, am), 0.7);
    for (const [dt, f] of [[1.35, 58], [1.65, 44]]) osc(ctx, 'sawtooth', f, t + dt, 0.2, filt(ctx, 'lowpass', 400, 1, env(ctx, out, t + dt, vol * 0.5, 0.01, 0.15)));
    noise(ctx, nb, t + 1.9, 1.1, filt(ctx, 'highpass', 3000, 0.7, plat(ctx, out, t + 1.9, vol * 0.07, 0.2, 1.1, 0.8)), 0.4);
    return 3;
  },
  // 羊：一声带颤的鼻音，音高略降
  sheep(ctx, out, t, vol, nb, o = {}) {
    const f = 300 + ((o.seed || 0) % 4) * 40, d = 0.65, g = plat(ctx, out, t, vol, 0.06, d, 0.25), q = osc(ctx, 'sawtooth', f * 1.08, t, d), am = gain(ctx, 0.65, g);
    q.frequency.linearRampToValueAtTime(f * 0.92, t + d);
    osc(ctx, 'sine', 9, t, d, gain(ctx, 0.35, am.gain)); osc(ctx, 'sine', 9, t, d, gain(ctx, 12, q.frequency));
    for (const [bf, k] of [[780, 1], [1650, 0.6], [2900, 0.2]]) q.connect(filt(ctx, 'bandpass', bf, 4, gain(ctx, k, am)));
    return d;
  },
  // 羊铃：三下很小的金属音
  bell(ctx, out, t, vol) {
    for (const [dt, k] of [[0, 1], [0.21, 0.6], [0.5, 0.8]]) for (const [f, q] of [[1480, 1], [2217, 0.5], [3730, 0.25]]) osc(ctx, 'sine', f, t + dt, 0.4, env(ctx, out, t + dt, vol * k * q, 0.002, 0.3));
    return 0.9;
  },
  // 山里的鸟：两声长的正弦，第二声低三度
  bird(ctx, out, t, vol) { for (const [dt, f, d] of [[0, 2100, 0.28], [0.36, 1740, 0.42]]) osc(ctx, 'sine', f, t + dt, d, plat(ctx, out, t + dt, vol, 0.04, d, 0.18)); return 0.78; },
  // 关车门：一声闷的 + 锁扣一下
  door(ctx, out, t, vol, nb) {
    osc(ctx, 'sine', 105, t, 0.25, env(ctx, out, t, vol, 0.004, 0.18)).frequency.exponentialRampToValueAtTime(55, t + 0.15);
    noise(ctx, nb, t, 0.12, filt(ctx, 'lowpass', 1100, 0.7, env(ctx, out, t, vol * 0.7, 0.003, 0.08)), 0.5);
    noise(ctx, nb, t + 0.07, 0.04, filt(ctx, 'bandpass', 2600, 2, env(ctx, out, t + 0.07, vol * 0.5, 0.001, 0.03)), 0.2);
    return 0.25;
  },
};
export const LOOPS6 = {
  // 桥面：低的轰隆 + 一块一块板子的咔嗒，快慢跟车速（每 2.4 米一块）
  bridge(ctx, out, nb) {
    const t = ctx.currentTime, g = gain(ctx, 0, out), n = noise(ctx, nb, t, 0, filt(ctx, 'lowpass', 150, 1, gain(ctx, 1.4, g)), 0.3);
    const am = gain(ctx, 0.5, g), m = noise(ctx, nb, t, 0, filt(ctx, 'bandpass', 620, 2.5, am), 0.8), q = osc(ctx, 'sine', 205, t, 0, gain(ctx, 0.3, am)), l = osc(ctx, 'sawtooth', 5, t, 0, gain(ctx, -0.5, am.gain));
    return { set(p, t2) { g.gain.setTargetAtTime(p.vol, t2, 0.06); if (p.v) l.frequency.setTargetAtTime(Math.max(0.5, p.v / 2.4), t2, 0.05); }, stop() { n.stop(); m.stop(); q.stop(); l.stop(); } };
  },
};

export class Seg6Sound extends SegSound {
  constructor(sound) { super(sound, CFG6, SYNTH6, LOOPS6); }
  reset() { super.reset(); this.tier = new Map(); this.honkUntil = -9; }
  recent(name, sec) { return this.last[name] !== undefined && this.G.t - this.last[name] < sec; }
  get back() { return this.story.s3.goT !== null; }   // 掉头以后

  onEvent(e) {
    if (!this.G) return;
    if (e.kind === 'owoff') this.play('door', { why: '路通下车' });
    if (e.kind === 'gatelock') this.play('uturn', { k: 0.6, why: '羊前抱死刹停' });
    if (e.kind === 'gatehonk') this.play('sheep', { seed: 1, k: 1, why: '按喇叭：羊停下来叫' });
    if (e.kind === 'owhorn') this.horn(e);   // 迎面的车按喇叭：规则里的时机，每辆隔 1.8 秒
    if (e.kind === 'wreck') this.play('stop');
  }
  // 喇叭：所有车共用一个间隔，上一声没放完（加 honkSep）就不再响，免得 honk2 和 honk3 叠在一起
  horn(e) {
    const name = e.d > 90 ? 'honk1' : e.d > 45 ? 'honk2' : 'honk3', f = e.veh === 'mtruck' ? 210 : 360 + (e.d % 5) * 28, t = this.G.t, o = this.cfg.sfx[name].opt;
    if (t < this.honkUntil) { this.log.push({ t: +t.toFixed(2), z: Math.round(this.G.cars[0].z), phase: this.story.phase, card: this.story.cardIdx, name: 'hornSkip', why: name + ' ' + e.veh + ' 上一声没放完', out: false }); return; }
    if (this.play(name, { f, why: e.veh + ' f=' + f + ' d=' + e.d })) this.honkUntil = t + (o.n || 1) * o.dur + ((o.n || 1) - 1) * (o.sep ?? 0.1) + this.cfg.honkSep;
  }
  onLine(l) { if (l.who === '导航') this.play('nav', { why: l.text }); }
  onCard(phase, st) {
    if (phase === 'mid') this.stopped();
    if (phase === 'mid') { const c = st.mids[st.s3.mid]; if (c && c.id === 'seg6_off') { if (!this.recent('door', 1.5)) this.play('door', { card: true }); if (!this.recent('sheep', 1.5)) this.play('sheep', { card: true, seed: 3 }); }  /* 路通下车那一下 owoff 已经响过的不再叠 */ else if (c && c.id === 'seg6_turn') this.play('uturn', { card: true }); else if (c && c.say.length) this.play('nav', { card: true, why: '桥后面的卡片' }); return; }
    const c = phase === 'ending' ? CARDS.ending[st.cardIdx] : null;
    if (c && c.id === 'seg6_stone') { this.play('sheep', { card: true, seed: 2, why: '石头边的羊' }); this.play('bell', { card: true }); }
    if (c && c.id === 'seg6_in') this.play('door', { card: true });
  }
  onStep(G, p) {
    const c = this.cfg, t = G.t, B = this.story.level.bridges, left = CONFIG.trackLen - p.z;
    for (let i = 0; i < B.length; i++) {
      const [a, b] = B[i];
      if (p.z >= a && this.once('plank' + i)) this.play('plank', { why: '桥 ' + (i + 1) });
    }
    if (p.z > B[0][1] + c.collapseAfter && this.once('collapse')) this.play('collapse');
    // 羊过路：停着的时候一阵一阵地叫；后面排队的车按喇叭（羊走完了还不走，按得更勤）
    const gt = G.gates && G.gates[0];
    if (gt && gt.st !== 'wait' && p.z < B[0][0] && !this.back) {
      if (p.z < gt.z && p.v < 1 && gt.st !== 'open') this.play('sheep', { seed: G.tick >> 6 & 3, k: 0.8, why: '羊过路' });
      const q = (G.ow.tail || []).find((o) => o.z < p.z && p.z - o.z < 40);
      if (q && p.v < 0.5) this.play(gt.st === 'open' && G.t - gt.openT > 4 ? 'queue2' : 'queue1', { f: 380 + (G.tick >> 5 & 3) * 30, why: '后面的车催' });
    }
    this.passes(G, p, (o, dx, rel) => { const a = Math.abs(dx); if (a < 1.4 && rel > 14) this.play('skim', { pan: dx * 0.35, f: o.veh === 'mtruck' ? 210 : 390, why: '险险错开' }); if (a < 3.4) this.play('pass', { pan: dx * 0.35, big: o.veh === 'mtruck', f: o.veh === 'mtruck' ? 72 : 105 + (o.color % 5) * 8, seed: o.color, k: (a < 1.4 ? 1 : a < 2.4 ? 0.55 : 0.3) * clamp(rel / 40, 0.4, 1) }); });
    for (const m of c.sheepNear) if (left < m && this.once('sheep' + m)) this.play('sheep', { seed: m / 10 | 0, k: 1 - m / 600, why: '离终点 ' + m + ' 米' });
  }
  frame(dt) {
    super.frame(dt);
    if (this.ctx) this.cardBus.gain.setTargetAtTime(this.bus.gain.value, this.ctx.currentTime, this.cfg.duck.tau);   // 卡片上的音效（掉头声）和别的音效一起被压低
  }
  onFrame(dt, G, driving) {
    const c = this.cfg, p = G.cars[0], B = this.story.level.bridges, S = c.signal, on = driving && this.game.state === 'driving';
    this.loop('bed', on || this.story.phase === 'mid' ? 1 : 0);
    const br = on && B.some(([a, b]) => p.z > a && p.z < b);
    this.loop('bridge', br ? clamp(p.v / 14, 0, 1) : 0, { v: p.v });
    let td = 1e9; for (const o of G.traf) if (o.veh === 'mtruck') td = Math.min(td, Math.abs(o.z - p.z));
    this.loop('truck', on ? clamp(1 - td / c.truckFar, 0, 1) ** 2 : 0);
    if (on) { this.ambT.bird = (this.ambT.bird ?? 4) - dt; if (this.ambT.bird <= 0) { this.ambT.bird = this.range(c.birdGap); this.play('bird', { pan: this.rnd() * 1.4 - 0.7 }); } }
    const deadZone = ((p.z + 250) % S.dead) < S.deadLen;
    this.radioSignal((this.back || this.story.phase === 'mid' ? S.back : S.full), deadZone ? S.depth : S.flicker);
  }
}
