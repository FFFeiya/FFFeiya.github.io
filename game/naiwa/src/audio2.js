// 第 2 段「盯上」的声音（SND）。音量都还要乘总音量。怎么挂的见 notes/seg2.md「声音」。
import { SegSound, env, hold, noiseSrc, filt, osc, gain, puff, thud, clamp } from './segsound.js';

const C = CONFIG;
export const CFG2 = {
  duck: { talk: 0.6, honest: 0.3 },
  radio: { lp: 4200, vol: 0.85 },       // 夜里：电台闷一点、小一点
  gateHear: 70,                         // 离杆多少米以内听得见抬杆、落杆、滴
  hornGap: [9, 16],                     // 排队时隔多少秒有人按一下喇叭
  windFrom: 12,                         // 车速（米/秒）高过这个才有风噪，30 到满
  sfx: {
    qhorn:   { on: true, vol: 0.10, cd: 8, max: 5, poly: 1, bg: true, len: 0.5 },   // 排队时后面的喇叭
    beep:    { on: true, vol: 0.11, cd: 0.6, poly: 2, len: 0.2 },                   // 交费「滴」
    gateUp:  { on: true, vol: 0.20, cd: 0.4, poly: 2, len: 0.7 },                   // 抬杆
    gateDown:{ on: true, vol: 0.16, cd: 0.4, poly: 2, len: 0.6 },                   // 落杆
    torch:   { on: true, vol: 0.06, cd: 4, max: 2, poly: 1, len: 0.5 },             // 手电照过来
    whoosh:  { on: true, vol: 0.30, max: 1, len: 0.8 },                             // 跟着前车冲过去
    clang:   { on: true, vol: 0.20, max: 1, len: 0.7 },                             // 杆砸车顶「哐」
    snap:    { on: true, vol: 0.28, max: 1, len: 0.6 },                             // 撞断杆「咔嚓」
    feiCue:  { on: true, vol: 0.13, cd: 6, poly: 1, len: 1.2 },                     // 老费又停在前面
    stopCue: { on: true, vol: 0.12, max: 1, len: 1.1 },                             // 终点前追上来
    door:    { on: true, vol: 0.22, cd: 2, poly: 1, len: 0.5 },                     // 车门
    readOne: { on: true, vol: 0.20, cd: 0.15, poly: 3, len: 0.25 },                 // 念一条：撕一下 + 盖一下
    unroll:  { on: true, vol: 0.20, max: 1, len: 0.9 },                             // 罚单垂到地上
    truckBy: { on: true, vol: 0.22, cd: 3, poly: 1, bg: true, len: 1.2 },           // 超过并排的大货车
    slurp:   { on: true, vol: 0.20, cd: 1, max: 3, poly: 1, len: 0.6 },             // 泡面
  },
  cont: {
    idle: { on: true, vol: 0.055 },     // 排队的车的怠速
    wind: { on: true, vol: 0.075 },     // 夜间高速的风噪
    work: { on: true, vol: 0.05 },      // 施工段的机器（右边，离挖掘机越近越响）
    calm: { on: true, vol: 0.03 },      // 服务区的安静：冰柜低低的嗡声
  },
};

export const SYNTH2 = {
  qhorn(ctx, out, t, vol, noise, o = {}) {
    for (const [d, L] of o.two ? [[0, 0.11], [0.2, 0.22]] : [[0, 0.32]]) {
      const g = hold(ctx, out, t + d, vol, 0.015, L, 0.05), lp = filt(ctx, 'lowpass', 1100); lp.connect(g);
      for (const f of [330, 415]) osc(ctx, 'square', f, t + d, L).connect(gain(ctx, 0.4, lp));
    }
    return 0.45;
  },
  beep(ctx, out, t, vol) {
    const g = hold(ctx, out, t, vol, 0.004, 0.14, 0.02);
    osc(ctx, 'sine', 2050, t, 0.15).connect(g); osc(ctx, 'sine', 4100, t, 0.15).connect(gain(ctx, 0.15, g));
    return 0.15;
  },
  gateUp(ctx, out, t, vol, noise) {
    const g = hold(ctx, out, t, vol * 0.55, 0.04, 0.5, 0.12), s = osc(ctx, 'sawtooth', 92, t, 0.5); s.frequency.linearRampToValueAtTime(150, t + 0.45);
    const bp = filt(ctx, 'bandpass', 480, 1.2); s.connect(bp); bp.connect(g);
    puff(ctx, g, noise, t, 0.5, 0.04, 0.4, 'bandpass', 1500, 2, 0.2); thud(ctx, out, t + 0.48, vol * 0.5, 210, 110, 0.07);
    return 0.6;
  },
  gateDown(ctx, out, t, vol, noise) {
    const g = hold(ctx, out, t, vol * 0.4, 0.03, 0.42, 0.04), s = osc(ctx, 'sawtooth', 150, t, 0.42); s.frequency.linearRampToValueAtTime(85, t + 0.4);
    const bp = filt(ctx, 'bandpass', 420, 1.2); s.connect(bp); bp.connect(g);
    thud(ctx, out, t + 0.42, vol, 180, 70, 0.12); puff(ctx, out, noise, t + 0.42, vol * 0.5, 0.002, 0.08, 'bandpass', 1300, 1.2, 0.5);
    return 0.6;
  },
  torch(ctx, out, t, vol, noise) {
    puff(ctx, out, noise, t, vol, 0.001, 0.02, 'highpass', 3000, 0.7, 0.4);
    osc(ctx, 'sine', 1480, t + 0.02, 0.5).connect(env(ctx, out, t + 0.02, vol * 0.5, 0.06, 0.4));
    return 0.45;
  },
  whoosh(ctx, out, t, vol, noise) {
    const g = hold(ctx, out, t, vol, 0.28, 0.75, 0.4), b = filt(ctx, 'bandpass', 350, 1.1); noiseSrc(ctx, noise, t, 0.76, 0.6).connect(b);
    b.frequency.setValueAtTime(350, t); b.frequency.linearRampToValueAtTime(1700, t + 0.3); b.frequency.linearRampToValueAtTime(420, t + 0.75); b.connect(g);
    return 0.75;
  },
  clang(ctx, out, t, vol, noise) {
    thud(ctx, out, t, vol, 160, 60, 0.2); puff(ctx, out, noise, t, vol * 0.7, 0.002, 0.07, 'bandpass', 1500, 0.8, 0.1);
    for (const [f, k, d] of [[412, 0.4, 0.5], [667, 0.3, 0.4], [1093, 0.2, 0.28], [1811, 0.12, 0.2]]) osc(ctx, 'triangle', f, t, d * 1.6).connect(env(ctx, out, t, vol * k, 0.002, d));
    thud(ctx, out, t + 0.22, vol * 0.4, 190, 90, 0.09);   // 弹一下
    return 0.7;
  },
  snap(ctx, out, t, vol, noise) {
    for (const [d, k, f] of [[0, 1, 2600], [0.035, 0.7, 1800], [0.08, 0.85, 3200]]) puff(ctx, out, noise, t + d, vol * k * 1.4, 0.001, 0.035, 'bandpass', f, 1.4, 0.2 + d * 3);
    thud(ctx, out, t + 0.01, vol * 0.8, 240, 90, 0.1);
    for (const [d, f] of [[0.32, 620], [0.41, 560], [0.47, 590]]) thud(ctx, out, t + d, vol * 0.22, f, f * 0.7, 0.05);   // 断杆落地
    return 0.6;
  },
  feiCue(ctx, out, t, vol) {
    for (const [d, f] of [[0, 196], [0.42, 185]]) {
      const lp = filt(ctx, 'lowpass', 900); lp.connect(env(ctx, out, t + d, vol, 0.02, 0.6));
      osc(ctx, 'triangle', f, t + d, 0.8).connect(lp); osc(ctx, 'triangle', f * 2, t + d, 0.8).connect(gain(ctx, 0.35, lp));
    }
    return 1.1;
  },
  stopCue(ctx, out, t, vol) {
    for (const d of [0, 0.5]) {
      const g = hold(ctx, out, t + d, vol, 0.04, 0.44, 0.12), s = osc(ctx, 'triangle', 620, t + d, 0.45), lp = filt(ctx, 'lowpass', 2200);
      s.frequency.linearRampToValueAtTime(1180, t + d + 0.24); s.frequency.linearRampToValueAtTime(700, t + d + 0.44); s.connect(lp); lp.connect(g);
    }
    return 0.95;
  },
  door(ctx, out, t, vol, noise) {
    puff(ctx, out, noise, t, vol * 0.4, 0.002, 0.03, 'bandpass', 2400, 1.5, 0.3);
    thud(ctx, out, t + 0.16, vol, 130, 52, 0.16); puff(ctx, out, noise, t + 0.16, vol * 0.6, 0.002, 0.08, 'lowpass', 800, 0.7, 0.6);
    return 0.4;
  },
  readOne(ctx, out, t, vol, noise) {
    for (let i = 0; i < 3; i++) puff(ctx, out, noise, t + i * 0.022, vol * (0.4 + 0.1 * i), 0.002, 0.025, 'bandpass', 2300 + i * 250, 1.2, 0.1 * i);
    thud(ctx, out, t + 0.085, vol, 170, 65, 0.09); puff(ctx, out, noise, t + 0.085, vol * 0.5, 0.002, 0.04, 'lowpass', 1600, 0.7, 0.8);
    return 0.22;
  },
  unroll(ctx, out, t, vol, noise) {
    const am = gain(ctx, 0.5, hold(ctx, out, t, vol, 0.1, 0.8, 0.25)), l = osc(ctx, 'square', 24, t, 0.8); l.connect(gain(ctx, 0.4, am.gain)); l.frequency.linearRampToValueAtTime(11, t + 0.75);
    const b = filt(ctx, 'bandpass', 2600, 1); noiseSrc(ctx, noise, t, 0.8, 0.5).connect(b); b.connect(am);
    return 0.85;
  },
  truckBy(ctx, out, t, vol, noise) {
    const g = hold(ctx, out, t, vol, 0.4, 1.15, 0.6), b = filt(ctx, 'lowpass', 240, 0.8); noiseSrc(ctx, noise, t, 1.2, 0.9).connect(b);
    b.frequency.setValueAtTime(240, t); b.frequency.linearRampToValueAtTime(700, t + 0.45); b.frequency.linearRampToValueAtTime(180, t + 1.15); b.connect(g);
    const s = osc(ctx, 'sawtooth', 58, t, 1.2), lp = filt(ctx, 'lowpass', 200); s.frequency.linearRampToValueAtTime(49, t + 1.15); s.connect(lp); lp.connect(gain(ctx, 0.5, g));
    return 1.15;
  },
  slurp(ctx, out, t, vol, noise) {
    const am = gain(ctx, 0.6, hold(ctx, out, t, vol, 0.12, 0.55, 0.06)); osc(ctx, 'sine', 19, t, 0.55).connect(gain(ctx, 0.4, am.gain));
    const b = filt(ctx, 'bandpass', 900, 2.5); noiseSrc(ctx, noise, t, 0.56, 1.1).connect(b);
    b.frequency.setValueAtTime(900, t); b.frequency.linearRampToValueAtTime(2300, t + 0.5); b.connect(am);
    return 0.55;
  },
};

export const CONT2 = {
  idle(ctx, out) {   // 三台车的怠速：低频锯齿各差一点，带抖动。x：左右
    const pn = ctx.createStereoPanner(); pn.connect(gain(ctx, Math.SQRT2, out)); const g = gain(ctx, 0, pn), lp = filt(ctx, 'lowpass', 230, 1); lp.connect(g);
    [[33, 0.5], [37.5, 0.4], [26, 0.5]].forEach(([f, k], i) => { const a = gain(ctx, k * 0.7, lp); osc(ctx, 'sawtooth', f, 0).connect(a); osc(ctx, 'sine', 5 + i * 1.3, 0).connect(gain(ctx, k * 0.2, a.gain)); });
    return { set(v, x, t) { g.gain.setTargetAtTime(v, t, 0.3); pn.pan.setTargetAtTime(x || 0, t, 0.3); } };
  },
  wind(ctx, out, noise) {   // x：带通中心（Hz），跟车速
    const g = gain(ctx, 0, out), b = filt(ctx, 'bandpass', 420, 0.5), a = gain(ctx, 0.85, g); noiseSrc(ctx, noise, 0, 0, 0.2).connect(b); b.connect(a);
    osc(ctx, 'sine', 0.31, 0).connect(gain(ctx, 0.15, a.gain));
    return { set(v, x, t) { g.gain.setTargetAtTime(v, t, 0.4); if (x) b.frequency.setTargetAtTime(x, t, 0.4); } };
  },
  work(ctx, out, noise) {   // 挖掘机：一顿一顿的柴油机 + 金属声；x：左右
    const pn = ctx.createStereoPanner(); pn.connect(out); const g = gain(ctx, 0, pn), lp = filt(ctx, 'lowpass', 340, 1), am = gain(ctx, 0.7, lp); lp.connect(g);
    osc(ctx, 'sawtooth', 47, 0).connect(am); osc(ctx, 'square', 8.5, 0).connect(gain(ctx, 0.3, am.gain));
    const b = filt(ctx, 'bandpass', 1450, 5), bm = gain(ctx, 0.12, g); noiseSrc(ctx, noise, 0, 0, 0.6).connect(b); b.connect(bm); osc(ctx, 'sawtooth', 1.3, 0).connect(gain(ctx, 0.12, bm.gain));
    return { set(v, x, t) { g.gain.setTargetAtTime(v, t, 0.4); pn.pan.setTargetAtTime(x === undefined ? 0.5 : x, t, 0.3); } };
  },
  calm(ctx, out, noise) {
    const g = gain(ctx, 0, out); for (const [f, k] of [[100, 0.5], [200, 0.22], [50, 0.2]]) osc(ctx, 'sine', f, 0).connect(gain(ctx, k, g));
    const b = filt(ctx, 'lowpass', 500); noiseSrc(ctx, noise, 0, 0, 0.7).connect(b); b.connect(gain(ctx, 0.15, g));
    return { set(v, x, t) { g.gain.setTargetAtTime(v, t, 0.5); } };
  },
};

class Sound2 extends SegSound {
  onReset() {
    this.gate = {}; this.hornAt = null; this.torched = false; this.readK = 0; this.side = new WeakMap(); this.par = { wind: 420 };
    this.cardLv = { calm: (id) => (id === 'l2_park' ? 1 : id === 'l2_noodle' ? 0.8 : 0) };   // 服务区的两张卡才有
  }
  onEvent(e, G) {
    const p = G.cars[0];
    if (e.kind === 'toll' && e.src === 'rule') {
      if (e.what === 'tailgate') this.play('whoosh');
      if (e.what === 'brush') this.after(Math.max(0, p.tollRes.t + 0.22 - G.t), () => this.play('clang'));   // 杆压到车顶那一刻（story2.js contactT）
      if (e.what === 'smash') this.play('snap');
      if (e.seen) this.play('torch', { k: 1.3, delay: 0.35, pan: 0.4 });
    } else if (e.kind === 'fei') {
      if (e.what === 'see' && e.n > 1) this.play('feiCue', { pan: 0.3 });
      if (e.what === 'final') this.play('stopCue');
    } else if (e.kind === 'finalstop') this.play('door', { delay: 0.4, pan: -0.2 });
  }
  onStep(G, p) {
    const T = G.toll, d = C.toll.z - p.z, cfg = this.cfg;
    // 怠速：身边 35 米以内还没交费的车，越近越响
    let n = 0, px = 0;
    if (d > -20 && d < 170) for (const o of G.traf) if (o.toll && !o.toll.paid && Math.abs(o.z - p.z) < 35) { const w = 1 - Math.abs(o.z - p.z) / 35; n += w; px += w * clamp((Drive.ox(o) - p.x) * 0.8, -0.8, 0.8); }
    this.lv.idle = clamp(n / 2.5, 0, 1); this.par.idle = n ? px / n : 0;
    const wk = Math.min(...[2790, 3060, 3330].map((z) => Math.abs(z - p.z)));   // 挖掘机的位置同 scenery2.js
    this.lv.work = clamp(1 - wk / 110, 0, 1); this.par.work = 0.75;
    this.lv.wind = p.z > 420 ? Math.pow(clamp((p.v - cfg.windFrom) / (30 - cfg.windFrom), 0, 1.2), 1.4) : 0;
    this.par.wind = 300 + p.v * 12;
    for (const L of C.toll.lanes) {   // 杆
      const r = T.lanes[L], g = r.gate, was = this.gate[L]; this.gate[L] = g;
      if (was === undefined || g === was || d < -25 || d > cfg.gateHear || r.broken) continue;
      const k = (L === Math.round(p.x) ? 1 : 0.45) / (1 + Math.max(0, d) / 25), pan = (L - p.x) * 0.5;
      if (g === 'up' && r.allow) { this.play('beep', { k, pan }); this.play('gateUp', { k, pan, delay: 0.18 }); }
      if (g === 'fall') this.play('gateDown', { k, pan });
    }
    const lr = T.lanes[p.lane];
    if (!this.torched && lr && lr.svc === p && lr.svcLeft <= C.toll.feiLook) { this.torched = true; this.play('torch', { pan: 0.4 }); }
    // 排队时的喇叭（自己正在交费时不响）
    if (d > 5 && d < 150 && p.v < 1.5 && !p.tollDone && !(lr && lr.svc === p)) {
      const [a, b] = cfg.hornGap; if (this.hornAt === null) this.hornAt = G.t + a * 0.5 + this.rnd() * 4;
      if (G.t >= this.hornAt) { this.hornAt = G.t + a + this.rnd() * (b - a); this.play('qhorn', { k: 0.5 + this.rnd() * 0.5, pan: this.rnd() * 1.2 - 0.6, opt: { two: this.rnd() < 0.5 } }); }
    }
    // 超过并排的大货车
    for (const o of G.traf) {
      if (!o.script || !o.truck) continue;
      const q = o.z - p.z, was = this.side.get(o); this.side.set(o, q);
      if (was > 2 && q <= 2 && p.v > o.v + 2 && Math.abs(Drive.ox(o) - p.x) < 1.6) this.play('truckBy', { pan: clamp((Drive.ox(o) - p.x) * 0.5, -0.7, 0.7) });
    }
  }
  onFrame(dt, ph) {
    const st = this.story;
    if (ph === 'stop' && st.fin) {
      if (st.fin.k > this.readK) { this.readK = st.fin.k; if (st.fin.list.length) this.play('readOne'); }
      if (st.fin.done > 0 && st.fin.list.length >= 6) this.play('unroll');
    }
    this.noSiren = ph === 'stop' || ph === 'mid';   // 念罚单、亭前问话时警笛停住
    const n = this.count.slurp || 0;
    if (this.card === 'l2_noodle' && n < 3 && this.cardT > [0.8, 2.6, 5][n]) this.play('slurp', { pan: [-0.4, 0.4, 0][n] });
  }
  // 撞断杆：规则同时发了撞车，公共的撞车声不再叠上去
  onSkip(name) { const G = this.game.G, r = G && G.cars[0].tollRes; return name === 'crash' && !!r && r.what === 'smash' && G.t - r.t < 0.2; }
  onCard(id) { if (id === 'l2_park') this.play('door', { k: 0.4, pan: 0.6, delay: 0.5 }); }
}
export const makeSound2 = (sound) => new Sound2(sound, CFG2, SYNTH2, CONT2);
