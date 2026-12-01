// 第 5 段「开道」的声音（SND）。怎么挂的见 notes/seg5.md「声音」。
import { SegSound, env, hold, noiseSrc, filt, osc, gain, puff, thud, knock, clamp } from './segsound.js';
import { makeSiren } from './audio.js';

export const CFG5 = {
  duck: { talk: 0.6, honest: 0.3 },
  radio: { lp: 16000, vol: 1, escort: 0.55 },            // escort：开道时电台让给警笛
  siren: { near: 11, far: 110, floor: 0.12, lpNear: 2600, lpFar: 700 },   // 开道警笛：near 米以内最响，far 米以外只剩 floor 倍；低通跟着变
  baby: { first: [24, 38], gap: [75, 115], crashDelay: 1.3 },             // 孩子哼唧：第一声、之后隔多久（秒），撞车以后隔多久
  yield: { ahead: [6, 80], shift: 0.2 },                  // 让开的车：离玩家多少米之内、已经往右挪了多少，就按一声（每辆一次）
  cross: { ahead: 22 },                                   // 离路口多少米响横向车的急刹
  sfx: {
    cry:     { on: true, vol: 0.09, cd: 30, max: 5, poly: 1, bg: true, len: 1.5 },
    rattle:  { on: true, vol: 0.10, cd: 5, poly: 1, bg: true, len: 0.5 },         // 孩子的拨浪鼓
    door:    { on: true, vol: 0.20, cd: 2, poly: 1, len: 0.5 },                   // 老费下车
    book:    { on: true, vol: 0.24, max: 1, len: 0.3 },                           // 合上罚单本
    spool:   { on: true, vol: 0.10, max: 1, len: 1.4 },                           // 警笛拉起来
    yieldHn: { on: true, vol: 0.10, cd: 9, max: 10, poly: 1, bg: true, len: 0.4 },// 前面的车让开
    crossBk: { on: true, vol: 0.14, cd: 2, poly: 1, len: 0.9 },                   // 红灯过路口，横向车急刹
    vetDoor: { on: true, vol: 0.18, cd: 0.05, poly: 2, len: 0.6 },                   // 急诊的门
  },
  cont: {
    escort: { on: true, vol: 0.12 },    // 开道警笛
    quiet:  { on: true, vol: 0.03 },   // 医院门口：日光灯
  },
};

export const SYNTH5 = {
  cry(ctx, out, t, vol) {   // 婴儿哼唧：两声短的、往下掉的「呃——」，闷在被子里（低通），第二声更短更轻
    const lp = filt(ctx, 'lowpass', 1700, 0.5); lp.connect(out);
    for (const [d, len, k] of [[0, 0.55, 1], [0.8, 0.4, 0.6]]) {
      const g = hold(ctx, lp, t + d, vol * k, 0.1, len, 0.22), f1 = filt(ctx, 'bandpass', 850, 2.2), f2 = filt(ctx, 'bandpass', 1350, 3), s = osc(ctx, 'sawtooth', 350, t + d, len);
      s.frequency.linearRampToValueAtTime(420, t + d + len * 0.3); s.frequency.linearRampToValueAtTime(300, t + d + len);
      osc(ctx, 'sine', 11, t + d, len).connect(gain(ctx, 7, s.frequency)); f1.frequency.setValueAtTime(680, t + d); f1.frequency.linearRampToValueAtTime(930, t + d + len * 0.3); f1.frequency.linearRampToValueAtTime(620, t + d + len);
      s.connect(f1); s.connect(f2); f1.connect(g); f2.connect(gain(ctx, 0.35, g));
    }
    return 1.4;
  },
  rattle(ctx, out, t, vol, noise) {   // 拨浪鼓：咚、咚咚，两颗珠子打在小鼓面上
    for (const [d, k, f] of [[0, 1, 430], [0.13, 0.7, 470], [0.22, 0.55, 430]]) { thud(ctx, out, t + d, vol * k, f, f * 0.62, 0.07); puff(ctx, out, noise, t + d, vol * k * 0.4, 0.001, 0.02, 'bandpass', 1800, 1.5, 0.4); }
    return 0.4;
  },
  door(ctx, out, t, vol, noise) {
    puff(ctx, out, noise, t, vol * 0.4, 0.002, 0.03, 'bandpass', 2400, 1.5, 0.3);
    thud(ctx, out, t + 0.16, vol, 130, 52, 0.16); puff(ctx, out, noise, t + 0.16, vol * 0.6, 0.002, 0.08, 'lowpass', 800, 0.7, 0.6);
    return 0.4;
  },
  book(ctx, out, t, vol, noise) {
    puff(ctx, out, noise, t, vol * 0.5, 0.04, 0.06, 'bandpass', 2200, 1, 0.2);
    thud(ctx, out, t + 0.1, vol, 210, 80, 0.09); puff(ctx, out, noise, t + 0.1, vol * 0.9, 0.001, 0.05, 'lowpass', 1800, 0.7, 0.7);
    return 0.28;
  },
  spool(ctx, out, t, vol) {
    const s = osc(ctx, 'triangle', 180, t, 1.3), lp = filt(ctx, 'lowpass', 2400); lp.connect(hold(ctx, out, t, vol, 0.25, 1.3, 0.15));
    s.frequency.exponentialRampToValueAtTime(1150, t + 1.2); s.connect(lp);
    return 1.3;
  },
  yieldHn(ctx, out, t, vol, noise, o = {}) {
    const f = o.f || 370, lp = filt(ctx, 'lowpass', 1500); lp.connect(hold(ctx, out, t, vol, 0.015, 0.24, 0.06));
    for (const m of [1, 1.26]) osc(ctx, 'square', f * m, t, 0.25).connect(gain(ctx, 0.4, lp));
    return 0.24;
  },
  crossBk(ctx, out, t, vol, noise) {
    const g = hold(ctx, out, t, vol, 0.05, 0.75, 0.3), s = osc(ctx, 'sawtooth', 1500, t, 0.75), b = filt(ctx, 'bandpass', 1700, 5); s.frequency.linearRampToValueAtTime(1080, t + 0.72); s.connect(b); b.connect(g);
    const n = filt(ctx, 'bandpass', 2700, 2.5); noiseSrc(ctx, noise, t, 0.75, 0.3).connect(n); n.connect(gain(ctx, 0.6, g));
    thud(ctx, out, t + 0.72, vol * 0.5, 100, 55, 0.1);
    return 0.85;
  },
  vetDoor(ctx, out, t, vol, noise, o = {}) {
    const s = osc(ctx, 'sine', o.open ? 480 : 620, t, 0.4); s.frequency.linearRampToValueAtTime(o.open ? 640 : 470, t + 0.38); s.connect(hold(ctx, out, t, vol * 0.25, 0.1, 0.4, 0.1));
    if (o.open) knock(ctx, out, noise, t, vol * 0.8, 260);
    else { thud(ctx, out, t + 0.4, vol, 140, 60, 0.14); knock(ctx, out, noise, t + 0.4, vol * 0.6, 300); }
    return 0.6;
  },
};

export const CONT5 = {
  escort(ctx, out) {   // x：0（贴着）~ 1（离得远）
    const R = CFG5.siren, lp = filt(ctx, 'lowpass', R.lpNear), S = makeSiren(ctx, lp); lp.connect(out);
    return { set(v, x, t) { S.set(v > 0, v); if (x !== undefined) lp.frequency.setTargetAtTime(R.lpNear + (R.lpFar - R.lpNear) * x, t, 0.2); } };
  },
  quiet(ctx, out, noise) {
    const g = gain(ctx, 0, out); for (const [f, k] of [[100, 0.5], [300, 0.12]]) osc(ctx, 'sine', f, 0).connect(gain(ctx, k, g));
    const b = filt(ctx, 'lowpass', 400); noiseSrc(ctx, noise, 0, 0, 0.7).connect(b); b.connect(gain(ctx, 0.2, g));
    return { set(v, x, t) { g.gain.setTargetAtTime(v, t, 0.4); } };
  },
};

class Sound5 extends SegSound {
  onReset() {
    this.babyAt = null; this.moved = new WeakSet(); this.crossed = {}; this.lane = null; this.brake = false; this.up = false; this.par = { escort: 0 };
    this.cardLv = {
      quiet: (id) => (['vet_wait', 'vet_ok', 'vet_fei'].includes(id) ? 1 : 0),
      escort: (id, t) => (id === 'mid1' && t > 1.9 ? 0.5 : 0),   // 合上本子以后警笛拉起来，一直响到开道
    };
  }
  onEvent(e) {
    if (e.kind === 'forcestop') this.play('door', { delay: 0.6, pan: -0.3 });
    else if (e.kind === 'escortgo') { if (!this.up) this.play('spool', { k: 0.8 }); this.up = true; }   // 快进没有卡片：开道那一刻拉
    else if (e.kind === 'crash') { this.play('rattle', { k: 1.4, delay: 0.35 }); this.after(this.cfg.baby.crashDelay, () => this.play('cry', { pan: 0.3 })); }
  }
  onStep(G, p) {
    const c = this.cfg, S = G.escort, between = (a) => a[0] + this.rnd() * (a[1] - a[0]);
    // 孩子：很少；有人说话时往后推
    if (this.babyAt === null) this.babyAt = between(c.baby.first);
    if (G.t >= this.babyAt) {
      if (this.talk()) this.babyAt = G.t + 3;
      else { this.play('cry', { k: 0.8, pan: 0.3 }); this.babyAt = G.t + between(c.baby.gap); }
    }
    // 拨浪鼓：车晃一下（快的时候换道、急刹）
    const br = !!G.input.brake;
    if ((this.lane !== null && p.lane !== this.lane && p.v > 14) || (br && !this.brake && p.v > 16)) this.play('rattle', { pan: 0.3, delay: 0.25 });   // 比轮胎声晚一点，不叠在一起
    this.lane = p.lane; this.brake = br;
    this.lv.escort = (S.st === 'hold' || S.st === 'pass') && this.up ? 0.5 : 0; this.radioK = 1;
    if (S.st !== 'lead') return;
    const gap = Math.abs(S.u.z - p.z), x = clamp((gap - c.siren.near) / (c.siren.far - c.siren.near), 0, 1);
    this.lv.escort = c.siren.floor + (1 - c.siren.floor) * Math.pow(1 - x, 2); this.par.escort = x; this.radioK = c.radio.escort;
    for (const o of G.traf) {   // 让道：往右挪了一点的那一刻
      if (o.cop || o.kind === 'onc' || o.ln0 === undefined || this.moved.has(o) || o.x - o.ln0 < c.yield.shift) continue;
      const q = o.z - p.z; if (q > c.yield.ahead[1]) continue; this.moved.add(o);
      if (q > c.yield.ahead[0]) this.play('yieldHn', { k: 1 / (1 + q / 50), pan: 0.35, opt: { f: 320 + this.rnd() * 110 } });
    }
    const it = G.W.inters[p.intIdx], dz = it ? it.z - p.z : -1;
    if (it && !this.crossed[it.id] && dz < c.cross.ahead && dz > 0) {
      this.crossed[it.id] = true;
      if (Drive.lightState(it, G.t).phase === 'r' && p.v > 5) this.play('crossBk', { pan: this.rnd() < 0.5 ? -0.6 : 0.6 });
    }
  }
  onFrame() {
    const S = this.game.G && this.game.G.escort;
    this.noSiren = !!S && (S.st === 'hold' || S.st === 'pass' || S.st === 'lead');   // 停稳以后公共的警笛停住，等他合上本子拉开道的那个；开道时只有开道的
    if (this.card === 'mid1' && this.cardT > 0.8 && !this.up) { this.up = true; this.play('spool'); }
  }
  onCard(id, was) {
    if (id === 'mid1') this.play('book', { delay: 0.1 });
    if (was === 'mid1' && !this.up) { this.up = true; this.play('spool'); }   // 翻得快：翻过去那一刻拉
    if (id === 'vet_wait') this.play('vetDoor', { delay: 0.5 });
    if (id === 'vet_ok') this.play('vetDoor', { delay: 0.2, opt: { open: true } });
    if (id === 'vet_fei') this.play('rattle', { delay: 0.7, k: 1.4 });
  }
}
export const makeSound5 = (sound) => new Sound5(sound, CFG5, SYNTH5, CONT5);
