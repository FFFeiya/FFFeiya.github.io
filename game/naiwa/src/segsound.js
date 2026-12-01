// 第 2、4、5 段的声音：在 audioseg.js 的 SegSound（公共挂钩，audio.js 里标 SND 的几处调它）上加一层：冷却、一局次数、随说话压低、卡片上的连续音。
// 这一段的音效表、连续音、电台处理写在 audio<N>.js，由 story<N>.js 的 PACK.sound(sound) 建。
// 只观察：听 Events、每个模拟步只读 game.G；不改模拟、不用模拟的随机数。没有 AudioContext（Node、快进）时照样判断该不该响并记日志。
//
// 配置 cfg（每段 audio<N>.js 开头）：
//   sfx[名]  { on, vol, cd（冷却秒）, max（一局最多几次）, poly（同时几个）, len（大概多长，数同时几个用）,
//              bg: true = 环境里的声音（有人说话时小声，说真话时不响）, far: true = 走「远处」总线 }
//   cont[名] { on, vol }            连续音
//   duck     { talk, honest }       有人说话 / 停下来说真话时，连续音和 bg 音效乘几倍
//   radio    { lp, vol }            电台在这一段平时的低通（Hz）和音量倍数
// 每段导出 SYNTH<N>（和 audio.js 的 SYNTH 同一种函数）、CONT<N>（(ctx, out, noise) → { set(音量, 参数, 时刻) }），离线检查页也用它们
import { SegSound as Base, clamp } from './audioseg.js';
import { CARDS } from './lines.js';

export { clamp };
export function env(ctx, out, t, peak, a, d) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.setTargetAtTime(0, t + a, d / 4);
  g.connect(out); return g;
}
// 梯形包络：a 秒升到 peak，保持，最后 r 秒降到 0
export function hold(ctx, out, t, peak, a, dur, r) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.setValueAtTime(peak, t + Math.max(a, dur - r)); g.gain.linearRampToValueAtTime(0, t + dur);
  g.connect(out); return g;
}
export function noiseSrc(ctx, noise, t, dur, offset = 0) {
  const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; s.start(t, offset % noise.duration);
  if (dur) s.stop(t + dur);
  return s;
}
export function filt(ctx, type, f, q = 0.7) { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; }
export function osc(ctx, type, f, t, dur) { const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.start(t); if (dur) o.stop(t + dur); return o; }
export function gain(ctx, v, out) { const g = ctx.createGain(); g.gain.value = v; if (out) g.connect(out); return g; }
// 一段经过滤波的噪声
export function puff(ctx, out, noise, t, peak, a, d, type, f, q, off = 0) {
  const g = env(ctx, out, t, peak, a, d), b = filt(ctx, type, f, q);
  noiseSrc(ctx, noise, t, a + d * 1.6, off).connect(b); b.connect(g);
}
// 一声正弦往下滑的闷响
export function thud(ctx, out, t, peak, f0, f1, d) {
  const g = env(ctx, out, t, peak, 0.003, d), s = osc(ctx, 'sine', f0, t, d * 1.6);
  s.frequency.setValueAtTime(f0, t); s.frequency.exponentialRampToValueAtTime(f1, t + d); s.connect(g);
}
// 一下木头 / 塑料的「嗒」
export function knock(ctx, out, noise, t, peak, f) {
  thud(ctx, out, t, peak, f, f * 0.6, 0.07); puff(ctx, out, noise, t, peak * 0.5, 0.002, 0.04, 'bandpass', f * 5, 1, 0.3);
}

export class SegSound extends Base {
  // synth：一次性音效；cont：连续音的构造函数
  constructor(sound, cfg, synth, cont) {
    super(sound, cfg, synth);
    this.s = sound; this.makeCont = cont; this.nodes = {};
  }
  active() { return !!this.game.G && ['play', 'mid', 'stop'].includes(this.story.phase); }
  reset() {
    this.log = [];             // [{ t, n }] 每次响的时刻
    this.last = {}; this.count = {}; this.ends = {}; this.contStat = {};
    this.timers = []; this.extra = 0; this.lv = {}; this.card = ''; this.cardT = 0;
    this.rn = 0; this.noSiren = false;
    this.radioK = 1; this.radioLp = this.cfg.radio.lp;
    this.onReset();
  }
  // 自己的随机数（按种子，0~1）
  rnd() {
    let a = Math.imul((this.game.G.seed ^ 0x5d1e) + ++this.rn * 7919, 2654435761) >>> 0;
    a ^= a >>> 15; a = Math.imul(a, 2246822519) >>> 0; a ^= a >>> 13;
    return (a >>> 0) / 4294967296;
  }
  // 模拟秒 + 卡片停住的真实秒（冷却用）
  now() { return (this.game.G ? this.game.G.t : 0) + this.extra; }
  after(sec, fn) { this.timers.push({ at: this.game.G.t + sec, fn }); }
  talk() { return this.story.dlg.cur; }
  honest() { const L = this.talk(); return (!!L && L.tag === 'honest') || !!this.story.hon.act; }
  talkK() { const D = this.cfg.duck; return this.honest() ? D.honest : this.talk() ? D.talk : 1; }

  event(e) { if (this.active()) this.onEvent(e, this.game.G); }
  step(G) {
    if (!this.active()) return;
    for (const o of this.timers.slice()) if (G.t >= o.at) { this.timers.splice(this.timers.indexOf(o), 1); o.fn(); }
    const p = G.cars[0];
    if (this.game.state === 'driving' && !p.out && !p.finished) this.onStep(G, p);
    for (const n in this.lv) {
      const v = this.lv[n]; if (v <= 0.05) continue;
      const c = this.contStat[n] || (this.contStat[n] = { on: 0, max: 0, from: +G.t.toFixed(1), to: 0 });
      c.on += CONFIG.dt; c.max = Math.max(c.max, v); c.to = +G.t.toFixed(1);
    }
  }
  // 响一下。o：k 音量倍数、pan −1~1、delay 秒、opt 传给合成函数。返回响没响
  play(name, o = {}) {
    const c = this.cfg.sfx[name], t = this.now();
    if (!c || !c.on) return false;
    if (c.cd && this.last[name] !== undefined && t - this.last[name] < c.cd) return false;
    if (c.max && (this.count[name] || 0) >= c.max) return false;
    if (c.bg && this.honest()) return false;
    const E = this.ends[name] = (this.ends[name] || []).filter((x) => x > t);
    if (c.poly && E.length >= c.poly) return false;
    this.last[name] = t; this.count[name] = (this.count[name] || 0) + 1; E.push(t + (c.len || 0.5));
    this.log.push({ t: +t.toFixed(2), n: name });
    this.s.sfxLog[name] = (this.s.sfxLog[name] || 0) + 1;
    if (!this.ctx || this.ctx.state !== 'running') return true;
    try {
      let out = c.far ? this.far : this.bus;
      if (o.pan) { const p = this.ctx.createStereoPanner(); p.pan.value = clamp(o.pan, -1, 1); p.connect(out); out = p; }
      const vol = c.vol * (o.k === undefined ? 1 : o.k) * (c.bg && this.talk() ? this.cfg.duck.talk : 1);
      this.synth[name](this.ctx, out, this.ctx.currentTime + 0.01 + (o.delay || 0), vol, this.s.noise, o.opt || {});
    } catch (e) { console.warn('音效出错 ' + name + '：' + e.message); }
    return true;
  }
  unlock() {
    const s = this.sound, ctx = this.ctx = s.ctx, R = this.cfg.radio;
    this.bus = gain(ctx, 1, s.sfxBus);   // 这一段的所有声音（大笑时静掉）
    this.farLp = filt(ctx, 'lowpass', this.cfg.farLp || 16000); this.far = gain(ctx, 1, this.farLp); this.farLp.connect(this.bus);
    for (const n in this.makeCont) this.nodes[n] = this.makeCont[n](ctx, this.bus, s.noise);
    // 电台：曲目 → 停车变安静 →（这一段的低通、音量）→ 收音机音色
    this.rLp = filt(ctx, 'lowpass', R.lp); this.rG = gain(ctx, R.vol);
    s.duckG.disconnect(); s.duckG.connect(this.rLp); this.rLp.connect(this.rG); this.rG.connect(s.toneIn);
    if (this.built) this.built(ctx, s);
  }
  // 卡片的名字：结尾卡用 id，路上的卡 mid0、mid1……（第 2 段亭前 booth0、booth1），其余用 phase
  cardId() {
    const st = this.story, ph = st.phase;
    if (ph === 'ending') return (CARDS.ending[st.cardIdx] || {}).id;
    if (ph === 'mid') return st.booth ? 'booth' + st.booth.i : 'mid' + (st.road ? st.road.i : 0);
    return ph;
  }
  // 每帧（真实时间）
  frame(dt) {
    if (!this.game.G) return;
    const ph = this.story.phase, id = this.cardId();
    if (ph !== 'play') this.extra += dt;
    if (id !== this.card) {
      const was = this.card; this.card = id; this.cardT = 0;
      if (was && ph === 'mid') this.s.sfx('ui');            // 路上的卡也有翻卡声（audio.js 只管标题、开场、结尾、结算）
      if (was) this.onCard(id, was);
    } else this.cardT += dt;
    this.onFrame(dt, ph);
    if (!this.ctx) return;
    this.bus.gain.setTargetAtTime(this.s.cutHold ? 0 : 1, this.ctx.currentTime, this.s.cutHold ? 0.05 : 0.25);
    const t = this.ctx.currentTime, on = this.game.running() && ph === 'play', k = this.talkK();
    for (const n in this.nodes) {
      const c = this.cfg.cont[n], cards = (this.cardLv || {})[n];
      const v = on ? (this.lv[n] || 0) * k : cards ? cards(id, this.cardT) : 0;
      this.nodes[n].set(c.on ? c.vol * v : 0, (this.par || {})[n], t);
    }
    this.rG.gain.setTargetAtTime(this.cfg.radio.vol * this.radioK, t, 0.06);
    this.rLp.frequency.setTargetAtTime(this.radioLp, t, 0.15);
  }
  onFrame() {}
}
