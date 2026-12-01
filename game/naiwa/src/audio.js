// 声音（D4）：合成音效 + 车载电台。只观察游戏（订阅事件、每个模拟步只读 game.G），不改模拟、不用模拟的随机数。
// 所有音量、开关、曲目表在 audioconfig.js。第一次按键时才建 AudioContext（浏览器自动播放规则）。
//
// 电台状态机（不管有没有声音都会跑，并记日志 sound.log，跑局结果里带上，方便无头检查）：
//   倒计时：台标 → 开车：lounge 循环 → 狂飙档位高：busy（在小节线上交叉淡化）→ 档位降下来：回 lounge
//   车停住（红灯、堵车、被拦）：约 1 秒内静下来；停着时路通说真心话：底下轻轻放一首钢琴；车一动：电台回来、钢琴淡出
//   撞车：电台「嘶啦」一声；到达 / 被带走：电台淡出；卡片阶段静音，结算卡出现时放一个台标
//
// 给测试页用：export SYNTH（每个音效一个函数，(ctx, out, t, vol, noise) → 时长秒），makeNoise(ctx)
import { AUDIO } from './audioconfig.js';
import { Events } from './events.js';
import { CARDS } from './lines.js';
import { fetchBytes } from './loader.js';   // INFRA：音乐下载失败自动重试

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// 白噪声缓冲（固定种子的线性同余，和模拟无关）
export function makeNoise(ctx, sec = 2) {
  const n = Math.floor(ctx.sampleRate * sec), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
  let s = 12345;
  for (let i = 0; i < n; i++) { s = (Math.imul(s, 1103515245) + 12345) >>> 0; d[i] = (s / 4294967296) * 2 - 1; }
  return buf;
}

// 小工具：包络 gain（attack 到 peak，再指数衰减到 0）
function env(ctx, out, t, peak, a, d) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + a);
  g.gain.setTargetAtTime(0, t + a, d / 4);
  g.connect(out);
  return g;
}
function noiseSrc(ctx, noise, t, dur, offset = 0) {
  const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true;
  s.start(t, offset % noise.duration); s.stop(t + dur);
  return s;
}
function filt(ctx, type, f, q = 1) { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; }
function osc(ctx, type, f, t, dur) { const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.start(t); o.stop(t + dur); return o; }

// ---- 一次性音效：每个返回时长（秒） ----
export const SYNTH = {
  squeal(ctx, out, t, vol, noise, o = {}) {
    const dur = o.dur || 0.45;
    const g = env(ctx, out, t, vol, 0.03, dur);
    const s = osc(ctx, 'sawtooth', 1750, t, dur + 0.1);
    s.frequency.linearRampToValueAtTime(1500, t + dur);
    const lfo = osc(ctx, 'sine', 23, t, dur + 0.1), lg = ctx.createGain(); lg.gain.value = 70; lfo.connect(lg); lg.connect(s.frequency);
    const bp = filt(ctx, 'bandpass', 2000, 6); s.connect(bp); bp.connect(g);
    const n = noiseSrc(ctx, noise, t, dur + 0.1, 0.3), nb = filt(ctx, 'bandpass', 3000, 3), ng = ctx.createGain(); ng.gain.value = 0.6;
    n.connect(nb); nb.connect(ng); ng.connect(g);
    return dur + 0.1;
  },
  horn(ctx, out, t, vol, noise, o = {}) {
    const dur = o.dur || 0.5, f = o.f || 400;
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.02); g.gain.setValueAtTime(vol, t + dur - 0.05); g.gain.linearRampToValueAtTime(0, t + dur); g.connect(out);
    const lp = filt(ctx, 'lowpass', 1800, 0.7); lp.connect(g);
    for (const k of [1, 1.26]) { const s = osc(ctx, 'square', f * k, t, dur); const sg = ctx.createGain(); sg.gain.value = 0.35; s.connect(sg); sg.connect(lp); }
    return dur;
  },
  honk(ctx, out, t, vol, noise, o = {}) { return SYNTH.horn(ctx, out, t, vol, noise, o); },   // FIX9 / FIXGOOSE：玩家自己的喇叭（和别人的分开配音量）
  touch(ctx, out, t, vol, noise) { return SYNTH.graze(ctx, out, t, vol, noise); },
  // AI2：轻剐蹭（往旁边车身上换道弹回来）：只有短短一下带通刮擦声，没有撞车的闷响
  graze(ctx, out, t, vol, noise) {
    const d = 0.28, g = env(ctx, out, t, vol, 0.01, d), n = noiseSrc(ctx, noise, t, d, 0.3), bp = filt(ctx, 'bandpass', 1900, 2);
    n.connect(bp); bp.connect(g);
    return d;
  },
  crash(ctx, out, t, vol, noise) {
    // 闷响：低频正弦往下滑 + 一团低通噪声
    const g1 = env(ctx, out, t, vol, 0.005, 0.35);
    const s = osc(ctx, 'sine', 110, t, 0.4); s.frequency.exponentialRampToValueAtTime(38, t + 0.3); s.connect(g1);
    const n1 = noiseSrc(ctx, noise, t, 0.25, 0.1), lp = filt(ctx, 'lowpass', 900, 0.7), ng = ctx.createGain(); ng.gain.value = 0.8;
    n1.connect(lp); lp.connect(ng); ng.connect(g1);
    // 刮擦：带通噪声，30 Hz 抖动
    const t2 = t + 0.07, d2 = 0.65;
    const g2 = ctx.createGain(); g2.gain.setValueAtTime(0, t2); g2.gain.linearRampToValueAtTime(vol * 0.55, t2 + 0.04); g2.gain.linearRampToValueAtTime(0, t2 + d2); g2.connect(out);
    const am = ctx.createGain(); am.gain.value = 0.5; am.connect(g2);
    const lfo = osc(ctx, 'square', 31, t2, d2), lg = ctx.createGain(); lg.gain.value = 0.45; lfo.connect(lg); lg.connect(am.gain);
    const n2 = noiseSrc(ctx, noise, t2, d2, 0.7), bp = filt(ctx, 'bandpass', 2600, 2.5); n2.connect(bp); bp.connect(am);
    return 0.75;
  },
  shutter(ctx, out, t, vol, noise) {
    for (const [dt, k] of [[0, 1], [0.075, 0.7]]) {
      const g = env(ctx, out, t + dt, vol * k, 0.001, 0.035);
      const n = noiseSrc(ctx, noise, t + dt, 0.05, 0.2 + dt), hp = filt(ctx, 'highpass', 2500, 0.7); n.connect(hp); hp.connect(g);
      const c = osc(ctx, 'square', 1100, t + dt, 0.012); const cg = ctx.createGain(); cg.gain.value = 0.3; c.connect(cg); cg.connect(g);
    }
    return 0.15;
  },
  chirp(ctx, out, t, vol) {
    for (const dt of [0, 0.22]) {
      const g = env(ctx, out, t + dt, vol, 0.01, 0.18);
      const s = osc(ctx, 'square', 620, t + dt, 0.2); s.frequency.exponentialRampToValueAtTime(1500, t + dt + 0.16);
      const lp = filt(ctx, 'lowpass', 2400, 0.7); s.connect(lp); lp.connect(g);
    }
    return 0.45;
  },
  ticket(ctx, out, t, vol, noise) {
    // 撕纸：一串很短的带通噪声，越撕越快
    let tt = t;
    for (let i = 0; i < 9; i++) {
      const d = 0.025 + 0.02 * ((i * 7) % 3);
      const g = env(ctx, out, tt, vol * (0.45 + 0.08 * (i % 3)), 0.003, d);
      const n = noiseSrc(ctx, noise, tt, d + 0.02, 0.05 * i), bp = filt(ctx, 'bandpass', 2200 + 300 * (i % 4), 1.2); n.connect(bp); bp.connect(g);
      tt += d * 0.8;
    }
    // 盖章：咚 + 一下纸响
    const ts = tt + 0.18;
    const g = env(ctx, out, ts, vol, 0.003, 0.14);
    const s = osc(ctx, 'sine', 170, ts, 0.18); s.frequency.exponentialRampToValueAtTime(60, ts + 0.12); s.connect(g);
    const n = noiseSrc(ctx, noise, ts, 0.06, 0.9), lp = filt(ctx, 'lowpass', 1600, 0.7), ng = ctx.createGain(); ng.gain.value = 0.7; n.connect(lp); lp.connect(ng); ng.connect(g);
    return ts - t + 0.2;
  },
  tick(ctx, out, t, vol) {
    const g = env(ctx, out, t, vol, 0.002, 0.04);
    const s = osc(ctx, 'sine', 1900, t, 0.06); s.connect(g);
    return 0.06;
  },
  phone(ctx, out, t, vol) {
    for (const dt of [0, 0.5]) {
      const g = ctx.createGain(), t0 = t + dt;
      g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + 0.02); g.gain.setValueAtTime(vol, t0 + 0.3); g.gain.linearRampToValueAtTime(0, t0 + 0.34); g.connect(out);
      const s = osc(ctx, 'square', 160, t0, 0.36), lp = filt(ctx, 'lowpass', 420, 1); s.connect(lp); lp.connect(g);
    }
    return 0.86;
  },
  ui(ctx, out, t, vol, noise) {
    const g = env(ctx, out, t, vol, 0.004, 0.09);
    const n = noiseSrc(ctx, noise, t, 0.1, 1.3), bp = filt(ctx, 'bandpass', 1500, 1.5); n.connect(bp); bp.connect(g);
    const s = osc(ctx, 'sine', 880, t + 0.03, 0.05); const sg = env(ctx, out, t + 0.03, vol * 0.6, 0.002, 0.04); s.connect(sg);
    return 0.12;
  },
  static(ctx, out, t, vol, noise, o = {}) {
    const dur = o.dur || 0.75;
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.02); g.gain.setValueAtTime(vol, t + dur * 0.6); g.gain.linearRampToValueAtTime(0, t + dur); g.connect(out);
    const am = ctx.createGain(); am.gain.value = 0.6; am.connect(g);
    const lfo = osc(ctx, 'square', 13, t, dur), lg = ctx.createGain(); lg.gain.value = 0.4; lfo.connect(lg); lg.connect(am.gain);
    const n = noiseSrc(ctx, noise, t, dur, 0.4), bp = filt(ctx, 'bandpass', 1800, 0.6); n.connect(bp); bp.connect(am);
    const w = osc(ctx, 'sawtooth', 2900, t, dur); w.frequency.linearRampToValueAtTime(1200, t + dur); const wg = ctx.createGain(); wg.gain.value = 0.08; w.connect(wg); wg.connect(g);
    return dur;
  },
};

// ---- 连续音：发动机、警笛（返回 { set(参数), stop() }） ----
export function makeEngine(ctx, out) {
  const g = ctx.createGain(); g.gain.value = 0; g.connect(out);
  const lp = filt(ctx, 'lowpass', 400, 2); lp.connect(g);
  const a = ctx.createOscillator(); a.type = 'sawtooth'; a.frequency.value = 40;
  const b = ctx.createOscillator(); b.type = 'square'; b.frequency.value = 20;
  const bg = ctx.createGain(); bg.gain.value = 0.5;
  a.connect(lp); b.connect(bg); bg.connect(lp);
  const vib = ctx.createOscillator(); vib.frequency.value = 7; const vg = ctx.createGain(); vg.gain.value = 1.5; vib.connect(vg); vg.connect(a.frequency);
  a.start(); b.start(); vib.start();
  return {
    // v：车速（米/秒）；load：0~1（油门）；on：是否发声；vol：音量
    set(v, load, on, vol) {
      const t = ctx.currentTime, f = 38 + v * 2.1;
      a.frequency.setTargetAtTime(f, t, 0.08); b.frequency.setTargetAtTime(f / 2, t, 0.08);
      lp.frequency.setTargetAtTime(260 + load * 700 + v * 8, t, 0.1);
      g.gain.setTargetAtTime(on ? vol * (0.55 + 0.45 * load) : 0, t, 0.12);
    },
    stop() { a.stop(); b.stop(); vib.stop(); },
  };
}
export function makeSiren(ctx, out) {
  const g = ctx.createGain(); g.gain.value = 0; g.connect(out);
  const lp = filt(ctx, 'lowpass', 2600, 0.7); lp.connect(g);
  const s = ctx.createOscillator(); s.type = 'triangle'; s.frequency.value = 950;
  const lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 0.45;
  const lg = ctx.createGain(); lg.gain.value = 330; lfo.connect(lg); lg.connect(s.frequency);
  s.connect(lp); s.start(); lfo.start();
  return {
    set(on, vol) { g.gain.setTargetAtTime(on ? vol : 0, ctx.currentTime, on ? 0.08 : 0.25); },
    stop() { s.stop(); lfo.stop(); },
  };
}

export class Sound {
  constructor(game, story, opts = {}) {
    // 多人（mp/client/sound.js）：story = null；opts.me(G) 自己的车、opts.input(G) 自己的按键、opts.contact = false（剐蹭 / 挨上由它触发）、
    // opts.events = false（事件由它交给 onEvent）。单人都不给
    this.game = game; this.story = story; this.me = opts.me || ((G) => G.cars[0]); this.input = opts.input || ((G) => G.input);
    this.A = AUDIO; this.R = AUDIO.radio;
    this.disabled = !AUDIO.enabled || opts.disabled;
    this.ctx = null; this.muted = false; this.musicMuted = !this.R.on;
    this.log = [];                 // 电台状态机的转换 [{ t, from, to, why }]
    this.sfxLog = {};              // 每种音效触发了几次（不管有没有声音）
    this.bufs = {}; this.meta = {};
    this.run = -1;
    this.onKeysChanged = null;     // HUD 更新按键提示
    this.ext = null;               // SND：这一段自己的声音（PACK.sound(sound) 返回 audioseg.js 的 SegSound）
    this.newRun();
    const mk = story && story.pack && story.pack.sound; if (mk) this.ext = mk(this);   // SND
    game.observers.push(() => this.step());
    // AI2：玩家身边（前后 30 米）的车按喇叭（被别得急刹、被撞）：各响一次
    let grazeAt = -9;   // 轻剐蹭：一下短的刮擦声（撞车那一下不重复响）
    if (opts.contact !== false) game.observers.push((G) => { const p = this.me(G); if (p.graze >= G.t - 0.05 && Math.abs(G.t - grazeAt) > 0.35 && !(p.slide > 0)) { grazeAt = G.t; this.sfx('graze'); } });
    let touchAt = -9;
    if (opts.contact !== false) game.observers.push((G) => { const p = this.me(G); if (p.touch >= G.t - 0.05 && Math.abs(G.t - touchAt) > 0.35 && Math.abs(G.t - grazeAt) > 0.35 && !(p.slide > 0)) { touchAt = G.t; this.sfx('touch'); } });
    let hornAt = -9; const horned = new WeakSet();
    game.observers.push((G) => {
      const p = this.me(G);
      for (const o of G.traf) {
        if (!o.a2 || !(o.a2.horn > 0)) { if (horned.has(o)) horned.delete(o); continue; }
        if (horned.has(o)) continue;
        horned.add(o);
        if (Math.abs(o.z - p.z) < 30 && Math.abs(G.t - hornAt) > 0.6) { hornAt = G.t; this.sfx('horn', { f: o.truck ? 250 : 360 + (o.color % 5) * 25, dur: 0.5 }); }
      }
    });
    if (opts.events !== false) Events.on('*', (e) => this.onEvent(e));
    if (story) story.dlg.onLine((L, what) => this.onLine(L, what));
  }

  newRun() {
    this.run++;
    this.radio = { mode: 'off', duck: false, piano: false, tierT: 0, stopT: 0, identEnd: 0 };
    this.prev = { lane: null, laneT: 1, brake: false, slide: false, tickN: -1, chase: false };
    this.cardKey = '';
    if (this.ctx) this.stopAllMusic(0.3);
    if (this.ext) this.ext.call('reset');   // SND
  }

  // ---------- 声音开关 ----------
  // 第一次按键时调用（main.js 在 keydown 里）
  unlock() {
    if (this.disabled || this.ctx) { if (this.ctx && this.ctx.state === 'suspended' && !this.pausedNow) this.ctx.resume(); return; }
    try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { this.disabled = true; return; }
    const ctx = this.ctx;
    this.noise = makeNoise(ctx);
    this.master = ctx.createGain(); this.master.gain.value = this.muted ? 0 : this.A.master;
    let tail = this.master;
    if (this.A.limiter) {
      const c = ctx.createDynamicsCompressor(); c.threshold.value = -10; c.knee.value = 4; c.ratio.value = 12; c.attack.value = 0.003; c.release.value = 0.2;
      this.master.connect(c); tail = c;
    }
    tail.connect(ctx.destination);
    this.sfxBus = ctx.createGain(); this.sfxBus.connect(this.master);
    // 电台：曲目 → duck（停车变安静）→ 音色 → music（N 键）→ 总线；钢琴、台标、嘶啦不经过 duck
    this.music = ctx.createGain(); this.music.gain.value = this.musicMuted ? 0 : 1; this.music.connect(this.master);
    let toneIn = this.music;
    if (this.R.tone) {
      const hp = filt(ctx, 'highpass', 140, 0.7), lp = filt(ctx, 'lowpass', 6500, 0.7);
      hp.connect(lp); lp.connect(this.music); toneIn = hp;
    }
    this.toneIn = toneIn;
    this.duckG = ctx.createGain(); this.duckG.gain.value = this.radio.duck ? 0 : 1; this.duckG.connect(toneIn);
    this.tracks = {};   // role → { src, g, name, t0, dur, bpm }
    this.engine = makeEngine(ctx, this.sfxBus);
    this.siren = makeSiren(ctx, this.sfxBus);
    if (this.ext) this.ext.call('unlock');   // SND
    this.loadMusic();
  }

  // INFRA：要下载的音乐文件（给开局的预下载和载入画面用；和下面 loadMusic 用的是同一份名单）
  musicFiles() { const R = this.R; return ['music.json', ...new Set([...R.lounge.tracks, ...R.busy.tracks, ...R.piano.tracks, ...R.ident.tracks])].map((n) => R.dir + n); }

  async loadMusic() {
    const R = this.R;
    try { this.meta = JSON.parse(new TextDecoder().decode(await fetchBytes(R.dir + 'music.json'))).files || {}; } catch (e) { this.meta = {}; }   // INFRA：同上，走 loader.js
    const names = new Set([...R.lounge.tracks, ...R.busy.tracks, ...R.piano.tracks, ...R.ident.tracks]);
    await Promise.all([...names].map(async (n) => {
      try { const ab = await fetchBytes(R.dir + n); this.bufs[n] = await this.ctx.decodeAudioData(ab); }   // INFRA：下载走 loader.js（失败自动重试；开局预下载过的直接用）
      catch (e) { console.warn('音乐载入失败：' + n); }
    }));
    this.musicLoaded = true;   // INFRA：验收工具看这个知道音乐都有结果了
    // 载入前就该放的循环（例如倒计时里就开车了）现在补上
    const m = this.radio.mode; if ((m === 'lounge' || m === 'busy') && !this.tracks.loop) this.startLoop(m, 0);
  }

  toggleMute() { this.muted = !this.muted; if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : this.A.master, this.ctx.currentTime, 0.05); if (this.onKeysChanged) this.onKeysChanged(); }
  toggleMusic() { this.musicMuted = !this.musicMuted; if (this.music) this.music.gain.setTargetAtTime(this.musicMuted || this.cutHold ? 0 : 1, this.ctx.currentTime, 0.1); if (this.onKeysChanged) this.onKeysChanged(); }
  // D7：放奶蛙大笑（story.phase === 'laugh'）的时候电台整个静掉（music 总线：电台、钢琴、台标、嘶啦），发动机、警笛停；放完恢复。
  // 笑声本身由 LaughCut 接到 sfxBus（→ master，M 静音管得到）。
  setCutHold(on) {
    if (!!on === !!this.cutHold) return;
    this.cutHold = !!on;
    this.log.push({ t: this.game.G ? +this.game.G.t.toFixed(2) : 0, what: 'cut', from: !on, to: !!on, why: on ? '大笑' : '大笑放完' });
    if (this.music) this.music.gain.setTargetAtTime(this.musicMuted || on ? 0 : 1, this.ctx.currentTime, on ? this.R.cutDuckTau : this.R.cutBackTau);
  }
  setPaused(p) {
    if (p === this.pausedNow) return; this.pausedNow = p;
    if (!this.ctx) return;
    if (p) this.ctx.suspend(); else this.ctx.resume();
  }

  // ---------- 音效 ----------
  sfx(name, opts) {
    if (this.ext && this.ext.skip(name, opts)) return;   // SND
    this.sfxLog[name] = (this.sfxLog[name] || 0) + 1;
    const c = this.A.sfx[name]; if (!c || !c.on || !this.ctx || this.ctx.state !== 'running') return;
    try { SYNTH[name](this.ctx, this.sfxBus, this.ctx.currentTime + 0.01, c.vol, this.noise, opts); } catch (e) { console.warn('音效出错 ' + name + '：' + e.message); }
  }

  // ---------- 电台：真的放声音的部分 ----------
  pick(role) { const L = this.R[role].tracks; return L.length ? L[this.run % L.length] : null; }
  playOnce(role, name, vol) {
    if (!this.ctx || !name || !this.bufs[name]) return null;
    const ctx = this.ctx, g = ctx.createGain(), s = ctx.createBufferSource();
    s.buffer = this.bufs[name]; g.gain.value = vol; s.connect(g);
    g.connect(role === 'piano' || role === 'ident' ? this.toneIn : this.duckG);
    s.start(ctx.currentTime + 0.02);
    return { src: s, g, name, t0: ctx.currentTime + 0.02 };
  }
  // 开始一个循环（lounge / busy）。xfadeAt：0 = 马上；否则在当前循环的下一个小节线上交叉淡化
  startLoop(role, xfade) {
    const name = this.pick(role); if (!this.ctx || !name || !this.bufs[name]) return;
    const ctx = this.ctx, old = this.tracks.loop, R = this.R, vol = R[role].vol;
    let at = ctx.currentTime + 0.03;
    if (old && xfade) {
      const bar = 240 / (old.bpm || 120), pos = (ctx.currentTime - old.t0) % old.dur;
      let wait = bar - (pos % bar); if (wait < 0.15) wait += bar;
      at = ctx.currentTime + wait;
    }
    const g = ctx.createGain(), s = ctx.createBufferSource(), meta = this.meta[name] || {};
    s.buffer = this.bufs[name]; s.loop = true;
    if (meta.loop_end_s) { s.loopStart = meta.loop_start_s || 0; s.loopEnd = meta.loop_end_s; }
    s.connect(g); g.connect(this.duckG);
    const fade = xfade ? R.xfade : 0.4;
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + fade);
    s.start(at);
    if (old) { old.g.gain.setValueAtTime(old.g.gain.value, at); old.g.gain.linearRampToValueAtTime(0, at + fade); old.src.stop(at + fade + 0.05); }
    this.tracks.loop = { src: s, g, name, role, t0: at, dur: s.buffer.duration, bpm: meta.bpm || 120 };
  }
  fadeOut(key, sec) {
    const tr = this.tracks && this.tracks[key]; if (!tr || !this.ctx) return;
    const t = this.ctx.currentTime;
    tr.g.gain.cancelScheduledValues(t); tr.g.gain.setValueAtTime(tr.g.gain.value, t); tr.g.gain.linearRampToValueAtTime(0, t + sec);
    try { tr.src.stop(t + sec + 0.05); } catch (e) { /* 已经停了 */ }
    this.tracks[key] = null;
  }
  stopAllMusic(sec) { if (!this.tracks) return; for (const k of Object.keys(this.tracks)) this.fadeOut(k, sec); }
  setDuck(d) { if (!this.ctx) return; const t = this.ctx.currentTime, g = this.duckG.gain; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); if (d) g.setTargetAtTime(0, t, this.R.duckTau); else g.linearRampToValueAtTime(1, t + this.R.unduckTime); }

  // ---------- 电台：状态机（只看游戏；没有声音时也跑，记日志） ----------
  trans(field, to, why) {
    const r = this.radio, from = r[field];
    if (from === to) return false;
    r[field] = to;
    const t = this.game.G ? +this.game.G.t.toFixed(2) : 0;
    this.log.push({ t, what: field, from, to, why });
    if (this.log.length > 400) this.log.shift();
    return true;
  }
  setMode(to, why) {
    const from = this.radio.mode;
    if (!this.trans('mode', to, why)) return;
    if (!this.ctx) return;
    if (to === 'ident') this.tracks.ident = this.playOnce('ident', this.pick('ident'), this.R.ident.vol);
    else if (to === 'lounge' || to === 'busy') this.startLoop(to, from === 'lounge' || from === 'busy');
    else if (to === 'off') { this.fadeOut('loop', 1.2); this.fadeOut('piano', 1.0); }
  }
  setPiano(on, why) {
    if (!this.trans('piano', on, why)) return;
    if (!this.ctx) return;
    if (on) {
      const tr = this.playOnce('piano', this.pick('piano'), 0);
      if (tr) { const t = this.ctx.currentTime; tr.g.gain.setValueAtTime(0, t); tr.g.gain.linearRampToValueAtTime(this.R.piano.vol, t + this.R.pianoFade); tr.src.onended = () => { if (this.tracks.piano === tr) { this.tracks.piano = null; this.trans('piano', false, '放完了'); } }; }
      this.tracks.piano = tr;
    } else this.fadeOut('piano', this.R.pianoFade);
  }
  setDuckState(d, why) { if (this.trans('duck', d, why)) this.setDuck(d); }

  // 每个模拟步（observers，只读）
  step() {
    const g = this.game, G = g.G; if (!G) return;
    const p = this.me(G), R = this.R, dt = CONFIG.dt, r = this.radio, A = this.A;
    // 电台
    if (g.state === 'driving' && !p.finished && !p.out) {
      if (r.mode === 'off') { r.identEnd = G.t + 3; this.setMode('ident', '开车（没有倒计时）'); }
      if (r.mode === 'ident' && G.t >= r.identEnd) this.setMode('lounge', '台标放完');
      const tier = Drive.heatTier(p);
      if (r.mode === 'lounge') { r.tierT = tier >= R.busyTierUp ? r.tierT + dt : 0; if (r.tierT >= R.tierHold) { r.tierT = 0; this.setMode('busy', '狂飙 ' + tier + ' 档'); } }
      else if (r.mode === 'busy') { r.tierT = tier <= R.busyTierDown ? r.tierT + dt : 0; if (r.tierT >= R.tierHold) { r.tierT = 0; this.setMode('lounge', '狂飙降到 ' + tier + ' 档'); } }
      r.stopT = p.v < R.stopSpeed ? r.stopT + dt : 0;
      if (!r.duck && r.stopT >= R.stopHold) this.setDuckState(true, p.pull > 0 ? '被拦停' : Drive.inJam(G.W, p.z) ? '堵车停住' : '停住（红灯等）');
      else if (r.duck && p.v > R.moveSpeed) { this.setDuckState(false, '车又动了'); if (r.piano) this.setPiano(false, '车动了'); }
    } else if (g.state === 'countdown') {
      if (r.mode === 'off') { this.setMode('ident', '倒计时'); r.identEnd = G.t; }   // 倒计时里模拟时钟不走：台标在倒计时里放，开车那一刻进 lounge
      if (!r.duck) this.setDuckState(true, '倒计时里车没动');
    }
    // 音效：换道 / 急刹 / 打滑 → 轮胎；红灯最后 3 秒滴答；警车跟上
    const P = this.prev;
    // 轮胎声有冷却（squealGap 秒），点刹 / 脚本司机每步开关刹车时不会连响
    const sq = (dur) => { if (G.t - (P.sqT ?? -99) >= A.squealGap) { P.sqT = G.t; this.sfx('squeal', { dur }); } };
    if (P.lane !== null && p.lane !== P.lane && p.v > A.squealMinSpeed) sq(0.45);
    const brake = !!this.input(G).brake;
    if (brake && !P.brake && p.v > A.brakeSquealSpeed) sq(0.7);
    const slide = p.slide > 0; if (slide && !P.slide) sq(0.9);
    P.lane = p.lane; P.brake = brake; P.slide = slide;
    const it = G.W.inters[p.intIdx];
    if (g.state === 'driving' && it && it.z - p.z < A.tickDist && it.z - p.z > -2) {
      const ls = Drive.lightState(it, G.t);
      const n = ls.phase === 'r' && ls.left <= 3 ? Math.ceil(ls.left) : -1;
      if (n > 0 && n !== P.tickN) this.sfx('tick');
      P.tickN = n;
    } else P.tickN = -1;
    if (this.ext) this.ext.call('step', G);   // SND
  }

  onEvent(e) {
    if (this.ext) this.ext.call('event', e);   // SND
    const r = this.radio;
    switch (e.kind) {
      case 'state':
        if (e.to === 'arrived' || e.to === 'arrested') { this.setMode('off', e.to === 'arrived' ? '到达' : '被带走'); this.setPiano(false, '结束'); this.setDuckState(false, '结束'); }
        if (e.to === 'title') this.setMode('off', '标题');
        break;
      case 'crash': this.sfx('crash'); if (r.mode !== 'off') this.radioStatic(); break;
      case 'cam': this.sfx('shutter'); break;
      case 'red': this.sfx('horn', { f: 380, dur: 0.45 }); setTimeout(() => this.sfx('horn', { f: 455, dur: 0.6 }), 230); break;
      case 'honk': this.sfx('honk', { f: 360, dur: 0.32 }); break;   // FIX9 / FIXGOOSE：玩家按 H
      case 'tail': this.sfx('chirp'); break;
      case 'ticket': this.sfx('ticket'); break;
    }
  }
  radioStatic() {
    const t = this.game.G ? +this.game.G.t.toFixed(2) : 0;
    this.log.push({ t, what: 'static', from: null, to: true, why: '撞车' });
    const c = this.R.static; if (!c.on || !this.ctx || this.ctx.state !== 'running') return;
    SYNTH.static(this.ctx, this.music, this.ctx.currentTime + 0.01, c.vol, this.noise, { dur: c.dur });
  }

  onLine(L, what) {
    if (what !== 'start') return;
    if (this.ext) this.ext.call('line', L);   // SND
    if (L.tag === 'nearMiss') this.sfx('horn', { f: 340, dur: 0.8 });
    if (L.tag === 'honest' && this.radio.duck && !this.radio.piano) this.setPiano(true, '真心话：' + L.text.slice(0, 6));
  }

  // 结算卡（多人：名次表）的台标
  resultIdent() { if (!this.R.identOnResult || !this.ctx) return; this.log.push({ t: +this.game.G.t.toFixed(2), what: 'ident', from: null, to: true, why: '结算卡' }); this.playOnce('ident', this.pick('ident'), this.R.ident.vol); }

  // 每帧（真实时间）：连续音、卡片
  frame(dt, paused) {
    this.setPaused(!!paused);
    const g = this.game, G = g.G, st = this.story;
    // 卡片：翻页声、手机震动、结算卡台标
    const key = st ? st.phase + ':' + st.cardIdx : '';
    if (st && key !== this.cardKey) {
      const prevKey = this.cardKey; this.cardKey = key;
      if (['title', 'opening', 'ending', 'result', 'arrested'].includes(st.phase) && prevKey) this.sfx('ui');
      if (st.phase === 'ending' && CARDS.ending[st.cardIdx] && CARDS.ending[st.cardIdx].phone) setTimeout(() => this.sfx('phone'), 350);
      if (st.phase === 'result') this.resultIdent();
    }
    this.setCutHold(!!st && st.phase === 'laugh');
    if (this.ext) this.ext.call('frame', dt);   // SND
    if (this.ctx && !G) { this.engine.set(0, 0, false, 0); this.siren.set(false, 0); }   // 多人：在大厅里
    if (!this.ctx || !G) return;
    const p = this.me(G), A = this.A, driving = g.running() && !this.cutHold;
    if (A.sfx.engine.on) this.engine.set(driving ? p.v : 0, this.input(G).gas ? 1 : 0.15, driving || g.state === 'countdown', A.sfx.engine.vol);
    else this.engine.set(0, 0, false, 0);
    const lights = driving && (p.chase || p.pull > 0) && !(this.ext && this.ext.noSiren);   // SND：noSiren
    this.siren.set(A.sfx.siren.on && lights, A.sfx.siren.vol);
  }

  // 按键（M / N）：返回 true 表示用掉了
  key(k) {
    if (k === this.A.keys.mute) { this.unlock(); this.toggleMute(); return true; }
    if (k === this.A.keys.music) { this.unlock(); this.toggleMusic(); return true; }
    return false;
  }
}
