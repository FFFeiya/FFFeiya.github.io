// 第 4 段「大雾」的声音（SND）。雾里：远处的声音走低通总线，其余音效也闷一层；雾散那一下全打开。怎么挂的见 notes/seg4.md「声音」。
import { SegSound, env, hold, noiseSrc, filt, osc, gain, puff, thud, knock, clamp } from './segsound.js';

const C = CONFIG;
export const CFG4 = {
  duck: { talk: 0.6, honest: 0.3 },
  radio: { lp: 2600, vol: 0.8 },
  farLp: 900,                            // 雾里「远处」总线的低通（Hz），雾散以后 16000
  fogLp: 3200,                           // 雾里所有音效的低通
  openLp: 18000, openTau: 0.35,          // 雾散：打开到多少 Hz、时间常数（秒）
  onc: { sight: 100, gapIn: 3, gapOut: 14, kOut: 0.4 },   // 对面车灯：多少米听见；在对向道里 / 不在时至少隔多少秒一声；不在时的音量倍数
  drop: { gap: [14, 24], dur: [0.6, 1.6], k: 0.12 },       // 电台断断续续：隔多久断一次、断多久、断的时候音量几倍
  dieselHear: 110,                       // 大车的柴油机多少米以内听得见
  sfx: {
    oncLow:  { on: true, vol: 0.12, poly: 1, bg: true, far: true, len: 1.0 },   // 对面车灯出现
    truckGo: { on: true, vol: 0.18, max: 2, poly: 1, len: 1.4 },                // 大车冲出来
    airBrake:{ on: true, vol: 0.24, cd: 2, poly: 1, len: 0.9 },                 // 气刹
    blink:   { on: true, vol: 0.16, cd: 0.2, max: 16, poly: 2, len: 0.05 },     // 转向灯嗒嗒
    copNear: { on: true, vol: 0.20, cd: 4, poly: 1, len: 1.0 },                 // 雾里的警车到了跟前
    fogOpen: { on: true, vol: 0.20, max: 1, len: 1.8 },                         // 雾散
    crackle: { on: true, vol: 0.07, cd: 5, poly: 1, bg: true, len: 1.2 },       // 电台断的时候的沙沙
    plane:   { on: true, vol: 0.30, max: 1, bg: true, far: true, len: 4.4 },      // 限时到：飞机从头上过去
    knock:   { on: true, vol: 0.20, max: 1, len: 0.6 },                         // 大妈敲车窗
  },
  cont: {
    hush:   { on: true, vol: 0.12 },                  // 雾里闷闷的底
    diesel: { on: true, vol: 0.12 },                  // 带路大车的柴油机
    pacer:  { on: true, vol: 0.045 },                 // 并排那辆车的发动机（右边）
  },
};

export const SYNTH4 = {
  oncLow(ctx, out, t, vol) {
    const g = hold(ctx, out, t, vol, 0.35, 0.95, 0.4), s = osc(ctx, 'sawtooth', 62, t, 0.95), lp = filt(ctx, 'lowpass', 320, 1); s.frequency.linearRampToValueAtTime(84, t + 0.9);
    s.connect(lp); lp.connect(g); osc(ctx, 'sine', 124, t, 0.95).connect(gain(ctx, 0.4, g));
    return 0.95;
  },
  truckGo(ctx, out, t, vol, noise) {
    const am = gain(ctx, 0.7, hold(ctx, out, t, vol, 0.15, 1.3, 0.5)), l = osc(ctx, 'sine', 13, t, 1.3); l.frequency.linearRampToValueAtTime(24, t + 1.2); l.connect(gain(ctx, 0.3, am.gain));
    const s = osc(ctx, 'sawtooth', 44, t, 1.3), lp = filt(ctx, 'lowpass', 420, 1.2); s.frequency.linearRampToValueAtTime(88, t + 1.2); s.connect(lp); lp.connect(am);
    puff(ctx, out, noise, t, vol * 0.35, 0.02, 0.22, 'highpass', 1800, 0.7, 0.4);
    return 1.3;
  },
  airBrake(ctx, out, t, vol, noise) {
    const g = env(ctx, out, t, vol, 0.015, 0.7), b = filt(ctx, 'bandpass', 3200, 0.7); noiseSrc(ctx, noise, t, 0.9, 0.2).connect(b);
    b.frequency.setValueAtTime(3200, t); b.frequency.exponentialRampToValueAtTime(900, t + 0.6); b.connect(g);
    thud(ctx, out, t, vol * 0.5, 120, 60, 0.12); puff(ctx, out, noise, t + 0.55, vol * 0.5, 0.005, 0.12, 'highpass', 2200, 0.7, 0.9);
    return 0.85;
  },
  blink(ctx, out, t, vol, noise, o = {}) {
    const f = o.tock ? 820 : 1180;
    puff(ctx, out, noise, t, vol, 0.001, 0.02, 'bandpass', f * 2, 3, 0.4);
    osc(ctx, 'triangle', f, t, 0.06).connect(env(ctx, out, t, vol * 0.5, 0.001, 0.035));
    return 0.05;
  },
  copNear(ctx, out, t, vol, noise) {
    const g = hold(ctx, out, t, vol * 0.6, 0.12, 0.8, 0.5); for (const f of [147, 156]) osc(ctx, 'triangle', f, t, 0.8).connect(gain(ctx, 0.5, g));
    thud(ctx, out, t, vol, 90, 45, 0.3); puff(ctx, out, noise, t, vol * 0.25, 0.1, 0.3, 'bandpass', 900, 1, 0.5);
    return 0.85;
  },
  fogOpen(ctx, out, t, vol, noise) {
    const lp = filt(ctx, 'lowpass', 200, 0.8); lp.connect(hold(ctx, out, t, vol, 1.0, 1.8, 0.7)); noiseSrc(ctx, noise, t, 1.8, 0.1).connect(lp);
    lp.frequency.setValueAtTime(200, t); lp.frequency.exponentialRampToValueAtTime(9000, t + 1.1);
    return 1.8;
  },
  crackle(ctx, out, t, vol, noise, o = {}) {
    const d = o.dur || 0.9, am = gain(ctx, 0.6, hold(ctx, out, t, vol, 0.04, d, 0.08)), l = osc(ctx, 'square', 17, t, d); l.frequency.linearRampToValueAtTime(9, t + d); l.connect(gain(ctx, 0.4, am.gain));
    const b = filt(ctx, 'bandpass', 1900, 0.6); noiseSrc(ctx, noise, t, d, 0.4).connect(b); b.connect(am);
    return d;
  },
  plane(ctx, out, t, vol, noise) {
    const g = hold(ctx, out, t, vol, 1.8, 4.3, 2.0), b = filt(ctx, 'lowpass', 160, 0.8); noiseSrc(ctx, noise, t, 4.3, 0.3).connect(b);
    b.frequency.setValueAtTime(160, t); b.frequency.linearRampToValueAtTime(620, t + 2.2); b.frequency.linearRampToValueAtTime(140, t + 4.3); b.connect(g);
    const s = osc(ctx, 'sine', 118, t, 4.3); s.frequency.linearRampToValueAtTime(92, t + 4.3); s.connect(gain(ctx, 0.25, g));
    return 4.3;
  },
  knock(ctx, out, t, vol, noise) { for (const d of [0, 0.17, 0.34]) knock(ctx, out, noise, t + d, vol, 340); return 0.45; },
};

export const CONT4 = {
  hush(ctx, out, noise) {
    const g = gain(ctx, 0, out), b = filt(ctx, 'bandpass', 230, 0.6); noiseSrc(ctx, noise, 0, 0, 0.9).connect(b); b.connect(g);
    return { set(v, x, t) { g.gain.setTargetAtTime(v, t, 0.5); } };
  },
  diesel(ctx, out, noise) {   // x：大车车速
    const g = gain(ctx, 0, out), lp = filt(ctx, 'lowpass', 380, 1), am = gain(ctx, 0.65, lp); lp.connect(g);
    const a = osc(ctx, 'sawtooth', 50, 0), l = osc(ctx, 'square', 11, 0), b = filt(ctx, 'bandpass', 260, 1.5); l.connect(gain(ctx, 0.3, am.gain)); a.connect(am);
    noiseSrc(ctx, noise, 0, 0, 0.5).connect(b); b.connect(gain(ctx, 0.5, am));
    return { set(v, x, t) { g.gain.setTargetAtTime(v, t, 0.2); if (x !== undefined) { a.frequency.setTargetAtTime(42 + x * 1.5, t, 0.2); l.frequency.setTargetAtTime(8 + x * 0.45, t, 0.2); } } };
  },
  pacer(ctx, out) {   // x：那辆车的车速
    const pan = ctx.createStereoPanner(); pan.pan.value = 0.7; pan.connect(out);
    const g = gain(ctx, 0, pan), lp = filt(ctx, 'lowpass', 260, 1), a = osc(ctx, 'sawtooth', 46, 0); lp.connect(g); a.connect(lp);
    return { set(v, x, t) { g.gain.setTargetAtTime(v, t, 0.4); if (x !== undefined) a.frequency.setTargetAtTime(44 + x * 1.9, t, 0.25); } };
  },
};

class Sound4 extends SegSound {
  onReset() {
    this.onc = new WeakSet(); this.cops = new WeakSet(); this.oncAt = -99; this.dropAt = null; this.dropEnd = 0; this.opened = false; this.par = {};
    if (this.ctx) this.setFog(true, 0.01);
  }
  // 雾还在不在：没赶上的局一直到「停在雾里」那张卡翻过去（level.fogHold，story4.js）
  fog() { const L = this.story.level; return !!(L.fogHold && L.fogHold()) || !this.game.G || this.game.G.cars[0].z < L.fog.clear; }
  built(ctx, s) {
    this.fogF = filt(ctx, 'lowpass', this.cfg.fogLp); s.sfxBus.disconnect(); s.sfxBus.connect(this.fogF); this.fogF.connect(s.master); this.viaFog = true;
    this.setFog(this.fog(), 0.01);
  }
  setFog(on, tau) {
    const t = this.ctx.currentTime, c = this.cfg;
    this.fogF.frequency.setTargetAtTime(on ? c.fogLp : c.openLp, t, tau); this.farLp.frequency.setTargetAtTime(on ? c.farLp : 16000, t, tau);
  }
  // 不在开车（卡片、大笑）时音效不过雾的低通：大笑走的也是这条总线，不能动它
  route(fogged) {
    if (!this.ctx || this.viaFog === fogged) return;
    this.viaFog = fogged; this.s.sfxBus.disconnect(); this.s.sfxBus.connect(fogged ? this.fogF : this.s.master);
  }
  open() {
    if (this.opened) return;
    this.opened = true; this.play('fogOpen'); this.radioLp = 16000;
    if (this.ctx) this.setFog(false, this.cfg.openTau);
  }
  onEvent(e, G) {
    const p = G.cars[0], u = e.id && G.traf.find((o) => o.script && o.script.id === e.id), gap = u ? Math.abs(u.z - p.z) : 999, k = 1 / (1 + gap / 45);
    if (e.kind === 'guidego' && gap < 260) this.play('truckGo', { k: Math.max(0.35, k), pan: 0.3 });
    else if (e.kind === 'guidebrake' && gap < 90) this.play('airBrake', { k: Math.max(0.4, k) });
    else if (e.kind === 'guideexit' && gap < 110) for (let i = 0; i < 8; i++) this.after(i * 0.36, () => this.play('blink', { k: Math.max(0.35, k), pan: 0.3, opt: { tock: i % 2 === 1 } }));
    else if (e.kind === 'deadline') this.play('plane');
  }
  onStep(G, p) {
    const c = this.cfg, fog = this.fog();
    this.lv.hush = fog ? 0.5 + 0.5 * clamp(p.v / 20, 0, 1) : 0;
    let best = null, d = 999;
    for (const o of G.traf) if (o.script && o.script.guide && ['run', 'exit'].includes(o.script.guide.st) && Math.abs(o.z - p.z) < d) { best = o; d = Math.abs(o.z - p.z); }
    this.lv.diesel = d < c.dieselHear ? Math.pow(1 - d / c.dieselHear, 1.5) : 0; if (best) this.par.diesel = best.v;
    const pc = G.traf.find((o) => o.script && o.script.pace), pd = pc ? Math.abs(pc.z - p.z) : 99;
    this.lv.pacer = fog && pd < 40 ? 1 - pd / 60 : 0; if (pc) this.par.pacer = pc.v;
    // 对面车灯：第一次进到看得见灯的距离
    for (const o of G.traf) {
      if (o.kind !== 'onc' || this.onc.has(o)) continue;
      const dz = o.z - p.z; if (dz <= 0 || dz > c.onc.sight) continue;
      this.onc.add(o);
      const inL = p.x < 1.6; if (!fog || G.t < 3 || G.t - this.oncAt < (inL ? c.onc.gapIn : c.onc.gapOut)) continue;
      if (this.play('oncLow', { k: inL ? 1 : c.onc.kOut, pan: -0.4 })) this.oncAt = G.t;
    }
    for (const u of G.cops) {
      const dz = u.z - p.z; if (this.cops.has(u) || u.st !== 'idle' || dz <= 0 || dz > C.copVisMax) continue;
      this.cops.add(u); if (fog) this.play('copNear', { pan: 0.35 });
    }
    // 电台：雾里断断续续（停着的时候电台本来就没声，不断）
    if (fog && !this.s.radio.duck && !this.honest() && this.s.radio.mode !== 'off') {
      const between = (a) => a[0] + this.rnd() * (a[1] - a[0]);
      if (this.dropAt === null) this.dropAt = G.t + c.drop.gap[0];
      if (G.t >= this.dropAt) { const L = between(c.drop.dur); this.dropEnd = G.t + L; this.dropAt = this.dropEnd + between(c.drop.gap); this.play('crackle', { opt: { dur: L } }); }
    }
    this.radioK = fog && G.t < this.dropEnd ? c.drop.k : 1;
    if (!fog) this.open();
  }
  onFrame(dt, ph) { this.route(ph === 'play'); }
  onCard(id, was) {
    if (id === 'fog_late') this.play('knock', { delay: 0.6, pan: -0.5 });
    if (was === 'fog_late') this.open();
  }
}
export const makeSound4 = (sound) => new Sound4(sound, CFG4, SYNTH4, CONT4);
