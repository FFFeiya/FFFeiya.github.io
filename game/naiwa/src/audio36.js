// 第 3、6 段共用的声音底座。接法：story<N>.js 的 PACK.sound = (sound) => new Seg<N>Sound(sound)，audio.js 里标 SND 的几处调它；走同一个 sfxBus，M 静音、暂停都管得到。
// 只读游戏，不碰规则，不用规则的随机数。每段自己的声音在 audio3.js / audio6.js，数值在它们开头的 CFG。
// 触发和出不出声分开：play() 先看冷却、记日志（this.log，没有声音时也记），再看开关、同时响几个，最后才合成。
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// ---- 合成用的小工具（env / filt / osc / noise 和 audio.js 里的写法一样） ----
export function env(ctx, out, t, peak, a, d) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.setTargetAtTime(0, t + a, d / 4);
  g.connect(out); return g;
}
// 有平台的包络：a 秒升、保持、最后 r 秒落
export function plat(ctx, out, t, peak, a, dur, r) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.setValueAtTime(peak, t + dur - r); g.gain.linearRampToValueAtTime(0, t + dur);
  g.connect(out); return g;
}
export function gain(ctx, v, out) { const g = ctx.createGain(); g.gain.value = v; if (out) g.connect(out); return g; }
export function filt(ctx, type, f, q = 1, out = null) { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; if (out) b.connect(out); return b; }
export function osc(ctx, type, f, t, dur, out) { const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (out) o.connect(out); o.start(t); if (dur) o.stop(t + dur); return o; }
export function noise(ctx, buf, t, dur, out, off = 0) { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; if (out) s.connect(out); s.start(t, off % buf.duration); if (dur) s.stop(t + dur); return s; }

// ---- 两段都用的一次性音效：(ctx, out, t, vol, noise, o) → 时长秒 ----
export const SYNTH36 = {
  // 迎面的车擦过去：一团带通噪声加发动机音，由小到大再到小，音高在最近的那一刻往下掉
  pass(ctx, out, t, vol, nb, o = {}) {
    const dur = o.dur || 1.0, mid = t + 0.45, f = o.f || 110;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol * 0.08, t + 0.02); g.gain.exponentialRampToValueAtTime(vol, mid); g.gain.exponentialRampToValueAtTime(vol * 0.02, t + dur); g.gain.linearRampToValueAtTime(0, t + dur + 0.03); g.connect(out);
    const bp = filt(ctx, 'bandpass', 1300, 0.8, g);
    bp.frequency.setValueAtTime(o.big ? 900 : 1500, mid - 0.1); bp.frequency.exponentialRampToValueAtTime(o.big ? 260 : 480, mid + 0.3);
    noise(ctx, nb, t, dur + 0.03, bp, (o.seed || 0) * 0.37);
    const s = osc(ctx, 'sawtooth', f * 1.15, t, dur + 0.03, filt(ctx, 'lowpass', 700, 0.8, gain(ctx, 0.5, g)));
    s.frequency.setValueAtTime(f * 1.15, mid - 0.12); s.frequency.exponentialRampToValueAtTime(f * 0.8, mid + 0.15);
    return dur + 0.03;
  },
  // 喇叭：n 声，每声 dur 秒，间隔 gap；两个方波叠在一起过低通
  beep(ctx, out, t, vol, nb, o = {}) {
    const n = o.n || 1, dur = o.dur || 0.2, gp = o.sep ?? 0.1, f = o.f || 420, lp = filt(ctx, 'lowpass', o.cut || 1800, 0.7, out);
    for (let i = 0; i < n; i++) {
      const t0 = t + i * (dur + gp), g = plat(ctx, lp, t0, vol, 0.015, dur, 0.03);
      for (const k of [1, 1.26]) osc(ctx, 'square', f * k, t0, dur, gain(ctx, 0.35, g));
    }
    return n * dur + (n - 1) * gp;
  },
  // 导航报错：两声正弦，988 赫兹、0.16 秒后 740 赫兹
  nav(ctx, out, t, vol) {
    for (const [dt, f] of [[0, 988], [0.16, 740]]) { const g = env(ctx, out, t + dt, vol, 0.008, 0.22); osc(ctx, 'sine', f, t + dt, 0.3, g); osc(ctx, 'sine', f * 2, t + dt, 0.3, gain(ctx, 0.18, g)); }
    return 0.46;
  },
};

// ---- 连续音：(ctx, out, noise, opt) → { set(p, t), stop() }；p.vol 是目标音量 ----
export const LOOP36 = {
  // 车外的底噪（风、田野）：低通噪声，慢慢起伏
  bed(ctx, out, nb, o = {}) {
    const t = ctx.currentTime, g = gain(ctx, 0, out), am = gain(ctx, 0.75, filt(ctx, 'lowpass', o.lp || 500, 0.5, g));
    const n = noise(ctx, nb, t, 0, am, 0.2), l = osc(ctx, 'sine', o.rate || 0.17, t, 0, gain(ctx, 0.25, am.gain));
    return { set(p, t2) { g.gain.setTargetAtTime(p.vol, t2, p.tau || 0.3); }, stop() { n.stop(); l.stop(); } };
  },
  // 收音机没信号的沙沙声
  hiss(ctx, out, nb) {
    const g = gain(ctx, 0, out), n = noise(ctx, nb, ctx.currentTime, 0, filt(ctx, 'bandpass', 2400, 0.5, g), 0.9);
    return { set(p, t2) { g.gain.setTargetAtTime(p.vol, t2, 0.06); }, stop() { n.stop(); } };
  },
  // 突突的小发动机（三轮 11 次/秒，拖拉机 6 次/秒）：锯齿调幅的低频方波 + 一点噪声
  putt(ctx, out, nb, o = {}) {
    const t = ctx.currentTime, g = gain(ctx, 0, out), am = gain(ctx, 0.5, filt(ctx, 'lowpass', o.lp || 420, 1.2, g));
    const s = osc(ctx, 'square', o.f || 62, t, 0, gain(ctx, 0.6, am)), n = noise(ctx, nb, t, 0, gain(ctx, 0.5, am), 0.6);
    const l = osc(ctx, 'sawtooth', o.rate || 9, t, 0, gain(ctx, -0.5, am.gain));
    return {
      set(p, t2) { const k = p.k || 1; g.gain.setTargetAtTime(p.vol, t2, p.tau || 0.12); l.frequency.setTargetAtTime((o.rate || 9) * k, t2, 0.15); s.frequency.setTargetAtTime((o.f || 62) * (0.7 + 0.3 * k), t2, 0.15); },
      stop() { s.stop(); n.stop(); l.stop(); },
    };
  },
};

export class SegSound {
  constructor(sound, cfg, synth, loops) {
    this.story = sound.story; this.snd = sound; this.game = sound.game; this.cfg = cfg;
    this.synth = Object.assign({}, SYNTH36, synth); this.loops = Object.assign({}, LOOP36, loops);
    this.log = []; this.dead = false; this.ctx = null; this.L = {};
    // 一页只开一段，改公共表不会串到别的段
    if (cfg.engineVol !== undefined) sound.A.sfx.engine.vol = cfg.engineVol;
    for (const k of Object.keys(cfg.radio || {})) { const v = cfg.radio[k]; if (v && typeof v === 'object') Object.assign(sound.R[k], v); else sound.R[k] = v; }
    this.noSiren = false;
    this.reset();
  }
  // ---- audio.js 的 SND 挂钩调的入口（和 audioseg.js 同一套名字）----
  call(fn, ...a) { this.safe(() => this[fn](...a)); }
  unlock() { this.wire(); }
  event(e) { this.onEvent(e); }
  line(L) { this.onLine(L); }
  skip(name, o) { return !this.dead && !!this.onSkip(name, o); }   // 返回 true：公共的这个音效这次不播
  onSkip() { return false; }
  // 声音代码出错只关掉这一段自己的声音，不影响游戏
  safe(fn) { if (this.dead) return; try { fn(); } catch (e) { this.dead = true; console.warn('这一段的声音出错，关掉：' + (e.stack || e)); if (this.out) this.out.gain.value = 0; } }
  reset() { this.last = {}; this.voices = []; this.cardKey = ''; this.rs = 20261129; this.passed = new Set(); this.log.length = 0; this.one = {}; this.ambT = {}; this.prevV = 0; }
  rnd() { this.rs = (Math.imul(this.rs, 1664525) + 1013904223) >>> 0; return this.rs / 4294967296; }   // 自己的随机数，和规则无关
  range(a) { return a[0] + (a[1] - a[0]) * this.rnd(); }
  get G() { return this.game.G; }
  once(k) { if (this.one[k]) return false; this.one[k] = true; return true; }   // 一局只响一次的

  // 出一个音效。o.k 音量倍数，o.pan 左右，o.card 卡片上响的（不看冷却、不压低）
  play(name, o = {}) {
    const c = this.cfg.sfx[name], t = this.G ? this.G.t : 0;
    if (!o.card && c.gap && this.last[name] !== undefined && t - this.last[name] < c.gap) return false;
    this.last[name] = t;
    const rec = { t: +t.toFixed(2), z: this.G ? Math.round(this.G.cars[0].z) : 0, phase: this.story.phase, card: this.story.cardIdx, name, why: o.why || '', out: false };
    this.log.push(rec); if (this.log.length > 2000) this.log.shift();
    if (!c.on || !this.ctx || this.ctx.state !== 'running') return true;
    const now = this.ctx.currentTime;
    this.voices = this.voices.filter((v) => v.end > now);
    if (this.voices.length >= this.cfg.poly || this.voices.filter((v) => v.name === name).length >= (c.max || 2)) return true;
    let out = o.card ? this.cardBus : this.bus;
    if (o.pan) { const p = this.ctx.createStereoPanner(); p.pan.value = clamp(o.pan, -0.8, 0.8); p.connect(out); out = p; }
    const dur = this.synth[c.synth || name](this.ctx, out, now + 0.02, c.vol * (o.k ?? 1), this.snd.noise, Object.assign({}, c.opt, o));
    this.voices.push({ name, end: now + 0.02 + dur }); rec.out = true;
    return true;
  }

  // 声音上下文建好以后接一次
  wire() {
    const s = this.snd, ctx = s.ctx; if (!ctx || this.ctx) return;
    this.ctx = ctx;
    this.out = gain(ctx, 1, s.sfxBus); this.bus = gain(ctx, 1, this.out); this.amb = gain(ctx, 1, this.out); this.cardBus = gain(ctx, 1, this.out);
    // 电台信号：插在 duck 和收音机音色之间；沙沙声走同一条（N 关音乐时一起关）
    this.sig = gain(ctx, 1, s.toneIn);
    s.duckG.disconnect(); s.duckG.connect(this.sig);
    const L = this.cfg.loops;
    for (const k of Object.keys(L)) if (L[k].on) this.L[k] = this.loops[L[k].synth || k](ctx, L[k].music ? s.toneIn : this.amb, s.noise, L[k].opt);
  }
  // 连续音的目标音量（k 0~1 乘配置里的音量）
  loop(name, k, p) { const l = this.L[name]; if (l) l.set(Object.assign({ vol: this.cfg.loops[name].vol * clamp(k, 0, 1) }, p), this.ctx.currentTime); }
  hushLoops() { for (const k of Object.keys(this.L)) this.loop(k, 0); }

  frame(dt) {
    const st = this.story, G = this.G; if (!G) return;
    const key = st.phase + ':' + (st.phase === 'mid' ? st.s3.mid : st.cardIdx);
    if (key !== this.cardKey) { this.cardKey = key; this.onCard(st.phase, st); }
    if (!this.ctx) return;
    const t = this.ctx.currentTime, d = this.cfg.duck, cur = st.dlg.cur, laugh = st.phase === 'laugh';
    // 路通说真话 / 说话时，这一段的声音压低；大笑时全静
    const k = this.honest() ? d.honest : cur && cur.who !== '导航' && st.phase === 'play' ? d.line : 1;
    this.out.gain.setTargetAtTime(laugh ? 0 : 1, t, laugh ? 0.04 : 0.2);
    this.bus.gain.setTargetAtTime(k, t, d.tau); this.amb.gain.setTargetAtTime(k, t, d.tau);
    if (laugh) this.hushLoops();
    else this.onFrame(dt, G, st.phase === 'play' && this.game.running());
  }
  honest() { const c = this.story.dlg.cur; return !!(c && c.tag === 'honest') || this.snd.radio.piano; }
  step() {
    const G = this.G, p = G && G.cars[0]; if (!p) return;
    if (this.game.state === 'driving' && !p.finished && !p.out) this.onStep(G, p);
    this.prevV = p.v;
  }
  // 电台信号强弱：level 0~1，depth = 断断续续的那几下掉多深，full = 这一段的满格（沙沙声从它往下算）
  radioSignal(level, depth) {
    const t = this.G.t, w = Math.sin(t * 0.9) + Math.sin(t * 2.3 + 1) + 0.6 * Math.sin(t * 5.1 + 2);
    const s = clamp(level * (w > 1.2 ? 1 - depth : 1), 0, 1), r = this.snd.radio, on = (r.mode === 'lounge' || r.mode === 'busy') && !r.duck;
    this.sig.gain.setTargetAtTime(s, this.ctx.currentTime, 0.06);
    this.loop('hiss', on ? 1 - s / (this.cfg.signal.full || 1) : 0);
  }
  // 迎面的车：还有 0.45 秒擦身时开始，最响的那一下正好在并排
  passes(G, p, cb) {
    for (const o of G.traf) {
      if (o.kind !== 'onc' || o.z < -1000 || this.passed.has(o)) continue;
      const d = o.z - p.z, rel = p.v - o.v;
      if (d < 0 || rel < 6 || d / rel > 0.45) continue;
      this.passed.add(o);
      cb(o, Drive.ox(o) - p.x, rel);
    }
  }
  // 路中间的卡片规则停着，公共的停车静音走不到：这里替它静下来（车一动，公共代码自己放回来）
  stopped() { this.snd.setDuckState(true, '路尽头停住'); }
  onLine() {} onEvent() {} onCard() {} onStep() {} onFrame() {}
}
