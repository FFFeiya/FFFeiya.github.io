// 第 3 段「断头路」的声音（清晨、乡下）。底座和触发日志见 audio36.js；这里改音量、冷却（gap 秒）、同时响几个（max / poly）。
import { CARDS } from './lines.js';
import { SegSound, env, plat, gain, filt, osc, noise, clamp } from './audio36.js';

export const CFG3 = {
  poly: 9,                                        // 一次性音效同时最多几个
  duck: { line: 0.7, honest: 0.22, tau: 0.15 },   // 路通说话 / 停下说真话时，这一段的声音乘多少
  radio: { lounge: { vol: 0.20 } },               // FIX3：和第一段一样（0.18 时快开那会儿电台比这一段的声音小 4 dB）
  // 电台信号：新高速满格，便道上变弱，村里断断续续（depth = 断的时候掉多深），国道恢复
  signal: { full: 1, dirt: 0.75, village: 0.55, depth: 0.85 },
  sfx: {
    brake:     { on: true, vol: 0.12, gap: 20, max: 1 },   // 新高速开到头的急刹
    bird:      { on: true, vol: 0.06, max: 2 },            // 鸟叫一句
    chicken:   { on: true, vol: 0.05, max: 1 },            // 远处的鸡
    toot:      { on: true, vol: 0.10, gap: 0.6, max: 1, synth: 'beep', opt: { f: 560, dur: 0.11, sep: 0.08, n: 2, cut: 2600 } },   // 大爷的小喇叭
    agri:      { on: true, vol: 0.065, gap: 0.5, max: 2 }, // 对面的农用车擦过去
    truckPass: { on: true, vol: 0.12, gap: 0.8, max: 2 },  // 国道上对面的大货车擦过去
    goose:     { on: true, vol: 0.20, gap: 2.4, max: 1 },  // 鹅群叫一阵
    gooseMad:  { on: true, vol: 0.15, gap: 1.2, max: 1 },  // 鹅回嘴：被喇叭吵到、有车从中间钻过去
    // FIXGOOSE：赶鹅过路
    gooseBurst: { on: true, vol: 0.17, gap: 1.5, max: 1 }, // 车扎进鹅群：一声闷响、一片翅膀、乱叫
    peck:      { on: true, vol: 0.10, gap: 0.8, max: 1 },  // 啄保险杠：三下
    whack:     { on: true, vol: 0.13, gap: 0.5, max: 2 },  // 竿子抽在车上
    yell:      { on: true, vol: 0.11, gap: 1.5, max: 1 },  // 赶鹅的吆喝
    rivalHorn: { on: true, vol: 0.10, gap: 0.5, max: 2, synth: 'beep' },   // 被骗的车按喇叭
    oncHorn:   { on: true, vol: 0.10, gap: 1.5, max: 1, synth: 'beep', opt: { dur: 0.6 } },   // 借道时对面的车按喇叭（第一段擦身而过那一类）
    nav:       { on: true, vol: 0.09, gap: 3, max: 1 },    // 导航报错
    lost:      { on: true, vol: 0.16, max: 1 },            // 跟丢
    ditch:     { on: true, vol: 0.18, gap: 1.5, max: 1 },  // 蹭到路边的沟
    farTruck:  { on: true, vol: 0.07, max: 1, synth: 'beep', opt: { f: 190, dur: 0.9, cut: 700 } },   // 国道上远处的大车
    trikeBack: { on: true, vol: 0.12, max: 1 },            // 鱼塘边：三轮开回来
    orange:    { on: true, vol: 0.07, max: 1 },            // 橘子递过来
  },
  loops: {   // 三轮、拖拉机一直在响，压在电台下面
    bed:     { on: true, vol: 0.065, opt: { lp: 420, rate: 0.13 } },                      // 菜地边的底噪
    guide:   { on: true, vol: 0.032, synth: 'putt', opt: { f: 74, rate: 11, lp: 620 } },   // 大爷的三轮
    tractor: { on: true, vol: 0.042, synth: 'putt', opt: { f: 46, rate: 6, lp: 340 } },    // 最近的拖拉机
    dirt:    { on: true, vol: 0.05 },                                                     // 土路
    hiss:    { on: true, vol: 0.02, music: true },                                        // 电台没信号的沙沙声
  },
  birdGap: [1.6, 4.5], chickenGap: [11, 24],      // 隔多少秒叫一次（真实秒）
  gooseGap: [2.8, 4.8], gooseGapHonest: [6, 9],   // 鹅一阵一阵地叫；路通说真话时隔得久
  queueHornGap: [5, 9],                           // 排队等鹅时后面的车按喇叭
  far: { guide: 170, tractor: 75, goose: 260 },   // 多远以外听不见（米）
  oncTtc: 2.2,                                    // 借道时还有几秒撞上对面的车就响
  tootGap: 16,                                    // 落远了大爷按一下，至少隔这么久
};

export const SYNTH3 = {
  // 急刹：两层轮胎叫声一起往下滑，末尾一声闷的点头
  brake(ctx, out, t, vol, nb, o = {}) {
    const dur = clamp(o.dur || 1.6, 0.8, 2.6), g = plat(ctx, out, t, vol, 0.04, dur, 0.25);
    for (const [f, k] of [[1700, 1], [1240, 0.6]]) {
      const s = osc(ctx, 'sawtooth', f, t, dur, filt(ctx, 'bandpass', f, 5, gain(ctx, k, g)));
      s.frequency.linearRampToValueAtTime(f * 0.72, t + dur);
      osc(ctx, 'sine', 21, t, dur, gain(ctx, 55, s.frequency));
    }
    noise(ctx, nb, t, dur, filt(ctx, 'bandpass', 2600, 1.5, gain(ctx, 0.7, g)), 0.5);
    const b = env(ctx, out, t + dur - 0.05, vol * 1.2, 0.01, 0.28), s2 = osc(ctx, 'sine', 95, t + dur - 0.05, 0.35, b);
    s2.frequency.exponentialRampToValueAtTime(45, t + dur + 0.25);
    return dur + 0.3;
  },
  // 鸟：三到五个很短的正弦滑音
  bird(ctx, out, t, vol, nb, o = {}) {
    const s = o.seed || 0, n = 3 + (s % 3), f0 = 2600 + ((s * 37) % 5) * 260; let tt = t;
    for (let i = 0; i < n; i++) {
      const d = 0.07 + 0.03 * ((i + s) % 3), f = f0 * (1 + 0.06 * (i % 2));
      osc(ctx, 'sine', f, tt, d + 0.05, env(ctx, out, tt, vol * (1 - i * 0.1), 0.012, d)).frequency.exponentialRampToValueAtTime(f * ((i + s) % 2 ? 1.28 : 0.8), tt + d);
      tt += d + 0.06;
    }
    return tt - t + 0.05;
  },
  // 远处的公鸡：四节，音高先升后降，过低通
  chicken(ctx, out, t, vol) {
    const lp = filt(ctx, 'lowpass', 1500, 0.8, out);
    for (const [dt, d, a, b] of [[0, 0.14, 520, 640], [0.2, 0.13, 640, 700], [0.38, 0.18, 700, 860], [0.6, 0.75, 900, 560]]) osc(ctx, 'sawtooth', a, t + dt, d, plat(ctx, lp, t + dt, vol, 0.03, d, d * 0.4)).frequency.linearRampToValueAtTime(b, t + dt + d);
    return 1.35;
  },
  // 对面的农用车：突突的脉冲（三轮 12 次/秒、拖拉机 8 次/秒）+ 风声，由小到大再到小，音高在并排时往下掉
  agri(ctx, out, t, vol, nb, o = {}) {
    const dur = 1.5, mid = t + 0.45, f = o.trike ? 84 : 58, g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, mid); g.gain.exponentialRampToValueAtTime(vol * 0.02, t + dur); g.gain.linearRampToValueAtTime(0, t + dur + 0.03); g.connect(out);
    const am = gain(ctx, 0.5, filt(ctx, 'lowpass', 520, 1, g));
    osc(ctx, 'sawtooth', o.trike ? 12 : 8, t, dur + 0.03, gain(ctx, -0.5, am.gain));
    const s = osc(ctx, 'square', f, t, dur + 0.03, am);
    s.frequency.setValueAtTime(f, mid - 0.1); s.frequency.exponentialRampToValueAtTime(f * 0.78, mid + 0.2);
    const bp = filt(ctx, 'bandpass', 1100, 0.9, gain(ctx, 0.7, g));
    bp.frequency.setValueAtTime(1100, mid - 0.1); bp.frequency.exponentialRampToValueAtTime(380, mid + 0.4);
    noise(ctx, nb, t, dur + 0.03, bp, 0.4);
    return dur + 0.03;
  },
  // 大货车擦过去：低的柴油声加一大口风，比农用车长、沉，并排时音高往下掉
  truckPass(ctx, out, t, vol, nb) {
    const dur = 2.0, mid = t + 0.6, g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, mid); g.gain.exponentialRampToValueAtTime(vol * 0.02, t + dur); g.gain.linearRampToValueAtTime(0, t + dur + 0.03); g.connect(out);
    for (const [f, k] of [[62, 0.6], [93, 0.3]]) { const s = osc(ctx, 'sawtooth', f, t, dur + 0.03, filt(ctx, 'lowpass', 380, 0.8, gain(ctx, k, g))); s.frequency.setValueAtTime(f, mid - 0.15); s.frequency.exponentialRampToValueAtTime(f * 0.74, mid + 0.3); }
    const bp = filt(ctx, 'bandpass', 800, 0.6, gain(ctx, 1.1, g)); bp.frequency.setValueAtTime(800, mid - 0.15); bp.frequency.exponentialRampToValueAtTime(260, mid + 0.5);
    noise(ctx, nb, t, dur + 0.03, bp, 0.2);
    return dur + 0.03;
  },
  // 鹅群叫一阵：四声，每声是锯齿波过两个带通，音高先升后落；后面两声小的
  goose(ctx, out, t, vol, nb, o = {}) {
    const s = o.seed || 0; let tt = t;
    for (let i = 0; i < 6; i++) {
      const far = i > 3, k = far ? 0.4 : 1 - 0.12 * (i % 2), f = 330 + ((i * 53 + s * 29) % 5) * 24, d = 0.16 + 0.04 * ((i + s) % 3), t0 = far ? t + 0.3 + (i - 4) * 0.6 : tt;
      const g = plat(ctx, out, t0, vol * k, 0.02, d, 0.08), q = osc(ctx, 'sawtooth', f, t0, d);
      q.frequency.linearRampToValueAtTime(f * 1.35, t0 + d * 0.35); q.frequency.linearRampToValueAtTime(f * 0.95, t0 + d);
      for (const [bf, bk] of [[1050, 1], [2300, 0.45]]) q.connect(filt(ctx, 'bandpass', bf, 3.5, gain(ctx, bk, g)));
      if (!far) tt += d + 0.14 + 0.06 * ((i * 3 + s) % 3);
    }
    return 1.8;
  },
  // FIXGOOSE：车扎进鹅群：先一声闷的，再是惊了的鹅那一套，翅膀多扑半秒
  gooseBurst(ctx, out, t, vol, nb) {
    const b = env(ctx, out, t, vol * 1.3, 0.005, 0.22), s = osc(ctx, 'sine', 120, t, 0.25, b); s.frequency.exponentialRampToValueAtTime(48, t + 0.2);
    SYNTH3.gooseMad(ctx, out, t + 0.05, vol, nb);
    for (let i = 0; i < 8; i++) { const t0 = t + 1.0 + i * 0.11; noise(ctx, nb, t0, 0.09, filt(ctx, 'bandpass', 620, 0.8, env(ctx, out, t0, vol * 0.55 * (1 - i / 10), 0.01, 0.07)), i * 0.13); }
    return 2.0;
  },
  // 啄保险杠：三下短的硬响（一点金属味）
  peck(ctx, out, t, vol, nb, o = {}) {
    for (let i = 0; i < 3; i++) {
      const t0 = t + i * 0.12 + (i === 2 ? 0.05 : 0), g = env(ctx, out, t0, vol * (1 - i * 0.15), 0.002, 0.05);
      osc(ctx, 'triangle', 760 + i * 60, t0, 0.06, g); noise(ctx, nb, t0, 0.03, filt(ctx, 'bandpass', 2400, 2, gain(ctx, 0.8, g)), i * 0.3);
    }
    return 0.45;
  },
  // 竿子抽在车上：一下脆的，带一点铁皮的嗡
  whack(ctx, out, t, vol, nb) {
    const g = env(ctx, out, t, vol, 0.002, 0.07); noise(ctx, nb, t, 0.06, filt(ctx, 'bandpass', 1500, 1.2, g), 0.4);
    const b = env(ctx, out, t, vol * 0.8, 0.004, 0.2), s = osc(ctx, 'sine', 190, t, 0.22, b); s.frequency.exponentialRampToValueAtTime(120, t + 0.2);
    return 0.25;
  },
  // 赶鹅的吆喝：两个音节，嗓音是锯齿波过两个共振峰，第一声长、往上挑，第二声短、往下落
  yell(ctx, out, t, vol, nb, o = {}) {
    const k = o.short ? 0.6 : 1;
    for (const [t0, d, f0, f1, v] of [[t, 0.42 * k, 200, 270, 1], [t + 0.5 * k, 0.24 * k, 250, 170, 0.8]]) {
      const g = plat(ctx, out, t0, vol * v, 0.04, d, 0.1), q = osc(ctx, 'sawtooth', f0, t0, d + 0.1);
      q.frequency.linearRampToValueAtTime(f1, t0 + d);
      for (const [bf, bk] of [[720, 1], [1150, 0.6], [2600, 0.15]]) q.connect(filt(ctx, 'bandpass', bf, 4, gain(ctx, bk, g)));
    }
    return 0.9 * k;
  },
  // 惊了的鹅：六声连叫 + 扑翅膀（九下短噪声）+ 一口长的嘶声
  gooseMad(ctx, out, t, vol, nb) {
    for (let i = 0; i < 6; i++) {
      const t0 = t + i * 0.17, f = 400 + ((i * 41) % 4) * 35, g = plat(ctx, out, t0, vol * 0.9, 0.01, 0.15, 0.06), q = osc(ctx, 'sawtooth', f, t0, 0.15);
      q.frequency.linearRampToValueAtTime(f * 1.5, t0 + 0.07);
      for (const [bf, bk] of [[1200, 1], [2500, 0.5]]) q.connect(filt(ctx, 'bandpass', bf, 3, gain(ctx, bk, g)));
    }
    for (let i = 0; i < 9; i++) { const t0 = t + 0.1 + i * 0.1; noise(ctx, nb, t0, 0.09, filt(ctx, 'bandpass', 700, 0.8, env(ctx, out, t0, vol * 0.7, 0.01, 0.07)), i * 0.11); }
    noise(ctx, nb, t + 0.8, 0.6, filt(ctx, 'highpass', 3200, 0.7, plat(ctx, out, t + 0.8, vol * 0.35, 0.1, 0.6, 0.3)), 1.1);
    return 1.45;
  },
  // 跟丢：十三下突突，越来越慢、越来越闷，最后没了
  lost(ctx, out, t, vol, nb) {
    const lp = filt(ctx, 'lowpass', 700, 1, out); let tt = t;
    lp.frequency.setValueAtTime(700, t); lp.frequency.exponentialRampToValueAtTime(120, t + 2);
    for (let i = 0; i < 13; i++) { const g = env(ctx, lp, tt, vol * Math.pow(0.86, i), 0.006, 0.09); osc(ctx, 'square', 74 - i * 2, tt, 0.12, g); noise(ctx, nb, tt, 0.08, gain(ctx, 0.5, g), i * 0.1); tt += 0.1 + i * 0.012; }
    return tt - t + 0.1;
  },
  // 蹭到沟沿：一声闷响 + 一把碎土
  ditch(ctx, out, t, vol, nb) {
    const s = osc(ctx, 'sine', 120, t, 0.28, env(ctx, out, t, vol, 0.005, 0.22)); s.frequency.exponentialRampToValueAtTime(52, t + 0.2);
    noise(ctx, nb, t + 0.04, 0.4, filt(ctx, 'bandpass', 900, 0.7, env(ctx, out, t + 0.04, vol * 0.6, 0.02, 0.35)), 0.3);
    return 0.46;
  },
  // 三轮开回来：突突声由远到近，停下，最后一下短喇叭
  trikeBack(ctx, out, t, vol, nb) {
    for (let i = 0, tt = t; i < 16; i++, tt += 0.095) { const g = env(ctx, out, tt, vol * (0.15 + 0.85 * i / 15), 0.006, 0.08); osc(ctx, 'square', 72, tt, 0.12, filt(ctx, 'lowpass', 620, 1, g)); noise(ctx, nb, tt, 0.08, filt(ctx, 'lowpass', 700, 1, gain(ctx, 0.5, g)), i * 0.1); }
    osc(ctx, 'square', 560, t + 1.75, 0.14, filt(ctx, 'lowpass', 2400, 0.7, gain(ctx, 0.5, plat(ctx, out, t + 1.75, vol * 0.5, 0.015, 0.14, 0.03))));
    return 1.9;
  },
  // 橘子：塑料袋窸窣三下，再两声很小的闷碰
  orange(ctx, out, t, vol, nb) {
    for (const [dt, d, k] of [[0, 0.09, 0.8], [0.12, 0.07, 1], [0.24, 0.12, 0.6]]) noise(ctx, nb, t + dt, d + 0.03, filt(ctx, 'bandpass', 4200, 0.8, env(ctx, out, t + dt, vol * k, 0.01, d)), dt * 3);
    for (const dt of [0.46, 0.56]) osc(ctx, 'sine', 150, t + dt, 0.12, env(ctx, out, t + dt, vol, 0.004, 0.09)).frequency.exponentialRampToValueAtTime(80, t + dt + 0.08);
    return 0.7;
  },
};
export const LOOPS3 = {
  // 土路：低通噪声 + 一点碎石的带通噪声
  dirt(ctx, out, nb) {
    const t = ctx.currentTime, g = gain(ctx, 0, out), n = noise(ctx, nb, t, 0, filt(ctx, 'lowpass', 320, 0.7, g), 0.1), m = noise(ctx, nb, t, 0, filt(ctx, 'bandpass', 1900, 0.8, gain(ctx, 0.25, g)), 1.1);
    return { set(p, t2) { g.gain.setTargetAtTime(p.vol, t2, 0.15); }, stop() { n.stop(); m.stop(); } };
  },
};

const near = (d, far) => clamp(1 - d / far, 0, 1) ** 2;   // 距离 → 音量

export class Seg3Sound extends SegSound {
  constructor(sound) { super(sound, CFG3, SYNTH3, LOOPS3); }
  reset() { super.reset(); this.honk = []; this.gooseAt = 0; this.queueAt = 0; this.honked = new Set(); this.tootAt = -99; this.lostUntil = -1; }

  // 对面的车已经按过了，公共的擦身喇叭就不再叠一声；新高速头上的急刹也不叠公共的轮胎声
  onSkip(name) { const t = this.G ? this.G.t : 0, ago = (k) => t - (this.last[k] ?? -99); return (name === 'horn' && ago('oncHorn') < 1.5) || (name === 'squeal' && ago('brake') < 2); }
  onEvent(e) {
    const G = this.G; if (!G || this.game.state !== 'driving') return;
    const t = G.t;
    switch (e.kind) {
      case 'roadgo': G.cars.forEach((c, i) => { if (c.wait && i % 2) this.honk.push(t + c.wait.delay + 0.25); }); this.honk.sort((a, b) => a - b); break;   // 抢出口：隔一辆按一次
      case 'guidego': this.play('toot', { why: '大爷出发' }); this.tootAt = t; break;
      case 'guidedone': this.play('toot', { why: '大爷到了', k: 0.6 }); break;
      case 'guidelost': this.play('lost', { why: e.why }); this.lostUntil = t + 3; break;
      case 'intel': this.play('nav', { why: e.text }); break;
      case 'nav': if (/^导航/.test(e.text || '')) this.play('nav', { why: e.text }); break;
      // FIXGOOSE：赶鹅过路（玩家自己那一声喇叭是公共的 honk）
      case 'gateshut': this.play('yell', { why: '拦车，鹅上路' }); break;
      case 'gatehonk': if (e.by !== 'player') this.horn(0.9, e.by + ' 按喇叭'); if (!e.dull) this.play('gooseMad', { why: '被喇叭吵到，回嘴' }); break;
      case 'gateburst': this.play('gooseBurst', { why: '扎进鹅群' }); break;
      case 'gatepeck': this.play('peck', { why: '啄车' }); break;
      case 'gatestrag': if (e.what === 'run') this.play('yell', { short: true, why: '赶掉队的' }); break;
      case 'gatesneak': if (Math.abs(G.gates[0].z - G.cars[0].z) < 90) this.play('whack', { k: 0.6, why: '别的车钻过去，挨了一竿' }); break;
      case 'gatepass': if (e.early) { this.play('whack', { why: '钻过去，挨了一竿' }); this.play('gooseMad', { why: '从鹅中间钻过去' }); } break;
      case 'narrowwall': this.play('ditch'); break;
    }
  }
  onCard(phase, st) {
    if (phase === 'mid') this.stopped();
    if (phase === 'mid') { const c = st.mids[st.s3.mid]; if (c && c.say.some(([w]) => w === '导航') && this.once('navCard')) this.play('nav', { card: true, why: '路尽头的卡片' }); return; }
    const c = phase === 'ending' ? CARDS.ending[st.cardIdx] : null;
    if (c && c.id === 'seg3_lost') this.play('trikeBack', { card: true });
    if (c && c.id === 'seg3_orange') this.play('orange', { card: true });
  }
  onStep(G, p) {
    const t = G.t, c = this.cfg, L = this.story.level, g = G.gates[0], u = G.guideCar;
    // 急刹：新高速的头上，规则把车刹住的那一下
    if (!G.roadEnd.go && p.z > L.roadEnd - 115 && this.prevV - p.v > 4 * CONFIG.dt && p.v > 9 && this.once('brake')) this.play('brake', { dur: p.v / CONFIG.brakeDecel });
    while (this.honk.length && t >= this.honk[0]) { this.honk.shift(); this.horn(0.5 + 0.5 * this.rnd(), '抢出口'); }
    this.passes(G, p, (o, dx) => { if (o.veh === 'mtruck') { this.play('truckPass', { pan: dx * 0.3 }); return; } if (Math.abs(dx) < 2.2 && o.rural) this.play('agri', { pan: dx * 0.4, trike: o.veh !== 'tractor', why: o.veh }); });
    for (const o of G.traf) {   // 借道：同一条道对面来的车，每辆最多按一次
      const d = o.z - p.z; if (o.kind !== 'onc' || d < 4 || d > 120 || o.v > -1 || Math.abs(Drive.ox(o) - p.x) > 0.6 || this.honked.has(o)) continue;
      if ((d - 5) / Math.max(1, p.v - o.v) < c.oncTtc) { this.honked.add(o); this.play('oncHorn', { f: o.veh === 'tractor' ? 250 : 480, why: o.veh }); }
    }
    if (g.herd ? g.st === 'pre' || g.st === 'cross' : g.st === 'shut' || g.st === 'half') {   // FIXGOOSE
      const d = Math.abs(g.z + (g.herd ? 2 : 7) - p.z);
      if (t >= this.gooseAt && d < c.far.goose) { this.play('goose', { seed: Math.floor(this.rnd() * 10), k: 0.25 + 0.75 * near(d, c.far.goose) }); this.gooseAt = t + this.range(this.honest() ? c.gooseGapHonest : c.gooseGap); }
      if (p.v < 1 && p.z < g.z && !this.honest() && t >= this.queueAt) { if (this.queueAt) this.horn(0.5, '排队等鹅'); this.queueAt = t + this.range(c.queueHornGap); }
    }
    if (G.guide.st === 'lead' && u.z - p.z > 120 && u.z - p.z < c.far.guide && t - this.tootAt > c.tootGap) { this.tootAt = t; this.play('toot', { k: 0.45, why: '落远了' }); }
    if (p.z > L.narrowEnd + 120 && this.once('truck')) this.play('farTruck');
  }
  horn(k, why) { const r = this.rnd(); this.play('rivalHorn', { k, why, f: 330 + Math.floor(r * 7) * 35, n: r < 0.5 ? 1 : 2, dur: r < 0.5 ? 0.45 : 0.16, pan: r * 1.2 - 0.6 }); }

  onFrame(dt, G, driving) {
    const c = this.cfg, p = G.cars[0], L = this.story.level, mid = this.story.phase === 'mid', out = L.narrowEnd;
    const on = driving && this.game.state === 'driving', quiet = G.t < this.lostUntil ? 0.15 : 1;   // 跟丢以后安静三秒
    // 菜地边的清晨：只在乡道上和路尽头的卡片上
    if ((on || mid) && p.z > L.roadEnd - 60 && p.z < out + 60) {
      this.loop('bed', quiet);
      for (const [name, gp, first] of [['bird', c.birdGap, 0.5], ['chicken', c.chickenGap, 5]]) {
        this.ambT[name] = (this.ambT[name] ?? first) - dt;
        if (this.ambT[name] <= 0) { this.ambT[name] = this.range(gp); if (quiet === 1 && !this.honest()) this.play(name, { k: 0.4 + 0.6 * this.rnd(), pan: this.rnd() * 1.4 - 0.7, seed: Math.floor(this.rnd() * 30) }); }
      }
    } else this.loop('bed', 0);
    const u = G.guideCar, gs = G.guide.st;
    this.loop('guide', on && gs !== 'wait' && gs !== 'gone' ? near(Math.abs(u.z - p.z), c.far.guide) : 0, { k: 0.75 + u.v / 25 });
    let td = 1e9; for (const o of G.traf) if (o.veh === 'tractor' && o.rural.dir > 0) td = Math.min(td, Math.abs(o.z - p.z));
    this.loop('tractor', on ? near(td, c.far.tractor) : 0);
    this.loop('dirt', on && p.z > L.roadEnd && p.z < out ? p.v / 18 : 0);
    const S = c.signal, f = (a, b) => clamp((p.z - a) / (b - a), 0, 1);
    const lv = p.z < out ? S.full + (S.dirt - S.full) * f(L.roadEnd, 700) + (S.village - S.dirt) * f(800, 1200) : S.village + (S.full - S.village) * f(out, out + 60);
    this.radioSignal(lv, p.z > 700 && p.z < out ? S.depth : 0);
  }
}
