// 各段自己的声音（第 7、8 段用）：合成音效的小工具 + SegSound 基类。只观察游戏，不改规则，不用规则的随机数。
// 接法：story<N>.js 的 PACK.sound = (sound) => new Sound<N>(sound)；audio.js 里标 SND 的几处调它。
// 配置：音量、冷却、同时最多几个都在 audioconfig<N>.js。
//   cfg.sfx[名字] = { on, vol, gap（两次至少隔几秒，默认 0）, max（同时最多几个，默认 4）, len（算「还在响」的秒数，默认 1）}
//   cfg.loops[名字] = { on, vol }；cfg.dip = { line, honest, tau }：路通说话 / 停下来说真话时，本段的环境声压到几成
import { SYNTH } from './audio.js';

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export function env(ctx, out, t, peak, a, d) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.setTargetAtTime(0, t + a, d / 4);
  g.connect(out); return g;
}
// 按 [[秒, 值], ...] 折线走的音量
export function shape(ctx, out, t, vol, pts) {
  const g = ctx.createGain(); g.gain.setValueAtTime(0, t);
  for (const [dt, k] of pts) g.gain.linearRampToValueAtTime(vol * k, t + dt);
  g.connect(out); return g;
}
export const filt = (ctx, type, f, q = 0.7) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
export const gain = (ctx, v, out) => { const g = ctx.createGain(); g.gain.value = v; if (out) g.connect(out); return g; };
export function noise(ctx, buf, t, dur, off = 0) { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.start(t, off % buf.duration); s.stop(t + dur); return s; }
export function osc(ctx, type, f, t, dur) { const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.start(t); o.stop(t + dur); return o; }
// 一团带通噪声，cf = 中心频率
export function puff(ctx, out, t, vol, n, cf, q, a, d, off = 0) { const g = env(ctx, out, t, vol, a, d), b = filt(ctx, 'bandpass', cf, q); noise(ctx, n, t, a + d * 1.6, off).connect(b); b.connect(g); }
// 敲一下铁皮：几个不成倍数的正弦 + 一点噪声
const METAL = [1, 1.83, 2.71, 4.13];
export function clang(ctx, out, t, vol, n, f, d, hiss = 0.5) {
  METAL.forEach((m, i) => osc(ctx, i ? 'sine' : 'triangle', f * m, t, d * 1.6).connect(env(ctx, out, t, vol * 0.42 / (1 + i * 0.45), 0.002, d / (1 + i * 0.35))));
  puff(ctx, out, t, vol * hiss, n, Math.min(5000, f * 5), 1, 0.001, 0.06, f / 997);
}
export function thud(ctx, out, t, vol, f0, f1, d) { const s = osc(ctx, 'sine', f0, t, d * 1.4); s.frequency.exponentialRampToValueAtTime(f1, t + d); s.connect(env(ctx, out, t, vol, 0.004, d)); }
// 鞭炮：n 个间隔不齐的小爆点，cut 越低越远
export function crackers(ctx, out, t, vol, nb, n, dur, cut) {
  const lp = filt(ctx, 'lowpass', cut), r = rng(n * 31 + 7); lp.connect(out);
  for (let i = 0; i < n; i++) { const tt = t + dur * (i + r() * 0.9) / n; puff(ctx, lp, tt, vol * (0.45 + 0.55 * r()), nb, 900 + 900 * r(), 0.6, 0.001, 0.05 + 0.04 * r(), r() * 1.9); }
  return dur + 0.15;
}
// 有规律的小随机数（和规则无关）
export function rng(seed) { let s = Math.imul(seed, 2654435761) >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }

// 连续的一层噪声，慢慢起伏。set(音量, 频率)
export function noiseLoop(ctx, out, nb, o) {
  const g = gain(ctx, 0, out), am = gain(ctx, 1 - (o.depth || 0) / 2, g), f = filt(ctx, o.type || 'bandpass', o.f, o.q || 0.7);
  const s = ctx.createBufferSource(); s.buffer = nb; s.loop = true; s.start(0, o.off || 0); s.connect(f); f.connect(am);
  for (const [hz, k] of o.lfo || []) { const l = ctx.createOscillator(); l.frequency.value = hz; l.connect(gain(ctx, (o.depth || 0) * k / 2, am.gain)); l.start(); }
  return { set(v, freq) { const t = ctx.currentTime; g.gain.setTargetAtTime(v, t, o.tau || 0.15); if (freq) f.frequency.setTargetAtTime(freq, t, 0.15); } };
}
// 连续的「突突」：锯齿 + 方波，音量一顿一顿。拖拉机 / 大货车 / 没了外壳的发动机。set(音量, 音高, 低通)
export function chugLoop(ctx, out, o) {
  const g = gain(ctx, 0, out), lp = filt(ctx, 'lowpass', o.cut, 1.2), am = gain(ctx, 1 - o.depth / 2, g); lp.connect(am);
  const a = ctx.createOscillator(); a.type = 'sawtooth'; a.frequency.value = o.f; a.connect(lp); a.start();
  const b = ctx.createOscillator(); b.type = 'square'; b.frequency.value = o.f * 1.51; b.connect(gain(ctx, 0.35, lp)); b.start();
  const l = ctx.createOscillator(); l.type = 'sawtooth'; l.frequency.value = o.rate; l.connect(gain(ctx, o.depth / 2, am.gain)); l.start();
  return { set(v, f, cut) {
    const t = ctx.currentTime; g.gain.setTargetAtTime(v, t, 0.15);
    if (f) { a.frequency.setTargetAtTime(f, t, 0.1); b.frequency.setTargetAtTime(f * 1.51, t, 0.1); l.frequency.setTargetAtTime(f * o.rate / o.f, t, 0.1); }
    if (cut) lp.frequency.setTargetAtTime(cut, t, 0.1);
  } };
}

export class SegSound {
  constructor(sound, cfg, synth) {
    this.sound = sound; this.story = sound.story; this.game = sound.game; this.cfg = cfg; this.synth = synth;
    this.bad = false; this.L = null; this.noSiren = false;
    this.reset();
  }
  // audio.js 调的入口：出错只警告一次，这一段自己的声音停掉，不影响游戏
  call(fn, ...a) {
    if (this.bad) return;
    try { this[fn](...a); } catch (e) { this.bad = true; this.noSiren = false; console.warn('这一段的声音出错，停掉：' + (e.stack || e)); if (this.bus) this.bus.gain.value = 0; }
  }
  reset() { this.q = []; this.last = {}; this.live = {}; this.card = ''; this.wall = 0; this.rand = rng((this.game.G ? this.game.G.seed : 0) + 77); this.log = []; this.onReset(); }
  onReset() {}
  // 声音上下文建好以后
  unlock() {
    const S = this.sound, ctx = (this.ctx = S.ctx);
    this.bus = gain(ctx, 1, S.sfxBus);                  // 这一段的所有声音（大笑时静掉）
    this.fxBus = gain(ctx, 1, this.bus); this.amb = gain(ctx, 1, this.bus);   // amb：环境声，路通说话时压低
    this.radioG = gain(ctx, 1); this.radioLP = filt(ctx, 'lowpass', 6500, 0.7);   // 电台按段调：duck → 低通 → 音量 → 原来的收音机音色
    S.duckG.disconnect(); S.duckG.connect(this.radioLP); this.radioLP.connect(this.radioG); this.radioG.connect(S.toneIn);
    this.radioHiss = noiseLoop(ctx, S.music, S.noise, { f: 2100, q: 0.6, depth: 0.7, lfo: [[9, 0.6], [2.3, 0.4]], tau: 0.08 });
    this.L = this.makeLoops(ctx, this.amb, S.noise);
  }
  makeLoops() { return {}; }
  // 播一个，记日志（没有声音上下文也记）。卡片阶段按真实秒算冷却。o：k 音量倍数、amb 走环境声总线、after 晚几秒、tag 日志里的说明
  fire(name, o = {}) {
    const c = this.cfg.sfx[name], now = this.game.running() ? this.game.G.t : 1e5 + this.wall;
    if (!c || !c.on) return false;
    if (c.gap && now - (this.last[name] ?? -1e9) < c.gap - 1e-6) return false;
    this.live[name] = (this.live[name] || []).filter((x) => x > now);
    if (this.live[name].length >= (c.max || 4)) return false;
    this.last[name] = now; this.live[name].push(now + (c.len || 1));
    this.sound.sfxLog[name] = (this.sound.sfxLog[name] || 0) + 1;
    this.log.push({ t: +(this.game.G ? this.game.G.t : 0).toFixed(2), wall: +this.wall.toFixed(2), phase: this.story.phase, card: this.story.cardIdx, name, tag: o.tag || '' });
    const ctx = this.ctx;
    if (ctx && ctx.state === 'running') this.synth[name](ctx, o.amb ? this.amb : this.fxBus, ctx.currentTime + 0.01 + (o.after || 0), c.vol * (o.k ?? 1), this.sound.noise, o);
    return true;
  }
  at(t, name, o) { this.q.push({ t, name, o }); }   // 到模拟时间 t 再播（暂停、放慢都跟着）
  step(G) {
    if (this.q.length) { const due = this.q.filter((x) => G.t >= x.t); if (due.length) { this.q = this.q.filter((x) => G.t < x.t); for (const x of due) this.fire(x.name, x.o); } }
    this.onStep(G, G.cars[0]);
  }
  onStep() {}
  event(e) { this.onEvent(e); }
  onEvent() {}
  line(L) { this.onSay(L); }
  onSay() {}
  skip(name, o) { if (this.bad) return false; try { return this.onSkip(name, o); } catch (e) { return false; } }   // 返回 true：公共的这个音效这次不播
  onSkip() { return false; }
  // 每帧（真实时间）
  frame(dt) {
    this.wall += dt;
    const st = this.story, G = this.game.G, key = st.phase + ':' + st.cardIdx;
    if (key !== this.card) { this.card = key; const c = st.phase === 'ending' ? CARD(st.cardIdx) : null; this.onCard(st.phase, c ? c.id : null); }
    this.onWall(dt, st);
    if (!this.ctx || !G) return;
    const D = this.cfg.dip, cur = st.dlg.cur, t = this.ctx.currentTime, cut = this.sound.cutHold;
    const say = st.phase !== 'play' ? 1 : this.sound.radio.piano || (cur && cur.tag === 'honest') ? D.honest : cur && cur.who === SPEAKERS.lutong ? D.line : 1;
    this.bus.gain.setTargetAtTime(cut ? 0 : 1, t, cut ? 0.05 : 0.25);
    this.amb.gain.setTargetAtTime(say, t, D.tau);
    this.loops(G, G.cars[0], st, this.game.running() && this.game.state === 'driving' && !cut);
  }
  loop(name, k, ...a) { const c = this.cfg.loops[name]; this.L[name].set(c.on ? c.vol * clamp(k, 0, 1.5) : 0, ...a); }
  radio(k, cut, hiss) {
    const t = this.ctx.currentTime, r = this.sound.radio;
    this.radioG.gain.setTargetAtTime(k, t, 0.12); this.radioLP.frequency.setTargetAtTime(cut, t, 0.12);
    this.radioHiss.set(r.mode === 'off' || r.duck ? 0 : hiss);
  }
  loops() {}
  onCard() {}
  onWall() {}
}
import { CARDS, SPEAKERS } from './lines.js';
const CARD = (i) => CARDS.ending[i] || null;
export { SYNTH };
