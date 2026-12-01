// 第 8 段「村口」的声音。事件 → 声音的表见 notes/seg8.md「声音」。
import { SegSound, clamp, clang, crackers, env, filt, gain, noise, noiseLoop, chugLoop, osc, puff, shape, thud } from './audioseg.js';
import { AUDIO8 as A8 } from './audioconfig8.js';

// 一段噪声，低通 / 带通从 f0 走到 f1
function sweep(ctx, out, t, vol, n, type, q, f, pts, dur, off) {
  const g = shape(ctx, out, t, vol, pts), b = filt(ctx, type, f[0][1], q);
  b.frequency.setValueAtTime(f[0][1], t); for (const [dt, hz] of f.slice(1)) b.frequency.linearRampToValueAtTime(hz, t + dt);
  noise(ctx, n, t, dur, off).connect(b); b.connect(g);
}
// 发动机一段：锯齿过低通，音高走折线
function motor(ctx, out, t, vol, f, pts, dur, cut) {
  const g = shape(ctx, out, t, vol, pts), lp = filt(ctx, 'lowpass', cut, 1), s = osc(ctx, 'sawtooth', f[0][1], t, dur);
  for (const [dt, hz] of f.slice(1)) s.frequency.linearRampToValueAtTime(hz, t + dt);
  s.connect(lp); lp.connect(g);
}
export const SYNTH8 = {
  blinker(ctx, out, t, vol, n) { for (let i = 0; i < 4; i++) puff(ctx, out, t + i * 0.4, vol * (i % 2 ? 1.2 : 1.7), n, i % 2 ? 1800 : 2600, 1.5, 0.001, 0.03, i * 0.2); return 1.3; },
  creak(ctx, out, t, vol, n, o = {}) {
    const f = o.f || 520, g = shape(ctx, out, t, vol, [[0.05, 0.8], [0.16, 1], [0.28, 0]]), b = filt(ctx, 'bandpass', f * 2, 2), s = osc(ctx, 'sawtooth', f, t, 0.3);
    s.frequency.linearRampToValueAtTime(f * 1.35, t + 0.14); s.frequency.linearRampToValueAtTime(f * 0.9, t + 0.28);
    const am = gain(ctx, 0.6, g); osc(ctx, 'triangle', 61, t, 0.3).connect(gain(ctx, 0.4, am.gain)); s.connect(b); b.connect(am);
    return 0.3;
  },
  dog(ctx, out, t, vol, n, o = {}) {
    const k = o.n || 2, f = o.f || 420, lp = filt(ctx, 'lowpass', o.far ? 800 : 1600); lp.connect(out);
    for (let i = 0; i < k; i++) {
      const tt = t + i * 0.32 + (i === 1 ? 0.05 : 0), s = osc(ctx, 'sawtooth', f * 0.8, tt, 0.2);
      s.frequency.linearRampToValueAtTime(f * 1.25, tt + 0.04); s.frequency.exponentialRampToValueAtTime(f * 0.6, tt + 0.16);
      const b = filt(ctx, 'bandpass', f * 2, 1.2); s.connect(b); b.connect(env(ctx, lp, tt, vol, 0.015, 0.14)); puff(ctx, lp, tt, vol * 0.5, n, f * 2.2, 1, 0.01, 0.09, i * 0.4);
    }
    return 0.32 * k;
  },
  pops(ctx, out, t, vol, n, o = {}) { return crackers(ctx, out, t, vol * 2, n, o.n || 10, o.dur || 1.2, 800); },
  lantern(ctx, out, t, vol, n) { puff(ctx, out, t, vol * 2, n, 2400, 1.2, 0.001, 0.03); osc(ctx, 'triangle', 150, t, 0.16).connect(env(ctx, out, t, vol * 0.8, 0.005, 0.12)); return 0.18; },
  pass(ctx, out, t, vol, n) { sweep(ctx, out, t, vol * 2, n, 'bandpass', 0.8, [[0, 900], [0.25, 1300], [0.7, 400]], [[0.2, 1], [0.35, 0.8], [0.7, 0]], 0.75, 0.4); return 0.7; },
  chase(ctx, out, t, vol) {
    motor(ctx, out, t, vol, [[0, 70], [0.8, 125], [1.5, 95], [2.4, 50]], [[0.7, 0.9], [1.0, 1], [2.4, 0]], 2.5, 600);
    return 2.4;
  },
  stop(ctx, out, t, vol, n) {
    const g = shape(ctx, out, t, vol * 0.8, [[0.05, 1], [0.5, 0.6], [0.6, 0]]), b = filt(ctx, 'bandpass', 1500, 3), s = osc(ctx, 'sawtooth', 760, t, 0.62); s.frequency.linearRampToValueAtTime(520, t + 0.6); s.connect(b); b.connect(g);
    clang(ctx, out, t + 0.6, vol * 0.8, n, 210, 0.3); thud(ctx, out, t + 0.6, vol * 0.5, 110, 55, 0.12);
    return 1;
  },
  // 飞机：从身后来，peak 秒时在头顶，过去以后变低变远
  plane(ctx, out, t, vol, n, o = {}) {
    const p = o.peak || 2, end = p + 6;
    sweep(ctx, out, t, vol, n, 'lowpass', 0.7, [[0, 250], [p - 0.15, 1500], [p + 0.5, 800], [end, 160]], [[p * 0.5, 0.15], [p - 0.1, 0.95], [p + 0.15, 1], [p + 1.2, 0.45], [p + 3, 0.15], [end, 0]], end + 0.1, 0.2);
    sweep(ctx, out, t, vol * 0.8, n, 'bandpass', 3, [[0, 1900], [p - 0.1, 2100], [p + 0.4, 1150], [end, 700]], [[p * 0.6, 0.08], [p - 0.05, 0.5], [p + 0.6, 0.15], [p + 2, 0]], p + 2.1, 1);
    motor(ctx, out, t, vol * 0.4, [[0, 98], [p - 0.1, 104], [p + 0.4, 78], [end, 66]], [[p * 0.6, 0.15], [p, 1], [p + 2, 0.3], [end, 0]], end + 0.1, 240);
    return end;
  },
  planeFar(ctx, out, t, vol, n) { sweep(ctx, out, t, vol * 1.6, n, 'lowpass', 0.8, [[0, 160], [2, 260], [4.8, 130]], [[1.8, 1], [3, 0.7], [4.8, 0]], 4.9, 0.6); return 4.8; },
  sms(ctx, out, t, vol) {
    for (const [dt, f] of [[0, 1318], [0.16, 1760]]) { osc(ctx, 'sine', f, t + dt, 0.5).connect(env(ctx, out, t + dt, vol, 0.004, 0.3)); osc(ctx, 'sine', f * 2, t + dt, 0.3).connect(env(ctx, out, t + dt, vol * 0.25, 0.004, 0.15)); }
    return 0.6;
  },
  feigo(ctx, out, t, vol, n) {
    thud(ctx, out, t, vol, 140, 60, 0.12); puff(ctx, out, t, vol * 0.6, n, 900, 0.8, 0.001, 0.07);
    motor(ctx, out, t + 0.6, vol * 0.8, [[0, 42], [0.5, 66], [1.6, 88], [2.6, 70]], [[0.2, 0.6], [1, 0.9], [2.6, 0]], 2.7, 420);
    return 3.2;
  },
  gate(ctx, out, t, vol, n) {
    puff(ctx, out, t, vol * 0.9, n, 1900, 1.4, 0.001, 0.04); puff(ctx, out, t + 0.12, vol * 0.8, n, 1300, 1.4, 0.001, 0.06, 0.4);
    const g = shape(ctx, out, t + 0.3, vol * 0.8, [[0.1, 0.5], [0.7, 1], [1.05, 0.5], [1.25, 0]]), b = filt(ctx, 'bandpass', 900, 2.5), s = osc(ctx, 'sawtooth', 230, t + 0.3, 1.3);
    s.frequency.linearRampToValueAtTime(330, t + 0.9); s.frequency.linearRampToValueAtTime(260, t + 1.5); const am = gain(ctx, 0.5, g); osc(ctx, 'triangle', 27, t + 0.3, 1.3).connect(gain(ctx, 0.5, am.gain)); s.connect(b); b.connect(am);
    thud(ctx, out, t + 1.55, vol * 0.6, 120, 60, 0.12);
    return 1.75;
  },
  paste(ctx, out, t, vol, n) {
    sweep(ctx, out, t, vol, n, 'bandpass', 1, [[0, 2500], [0.5, 3600]], [[0.05, 0.6], [0.4, 0.8], [0.5, 0]], 0.55, 0.3);
    for (const dt of [0.62, 0.84]) { thud(ctx, out, t + dt, vol * 0.7, 190, 110, 0.07); puff(ctx, out, t + dt, vol * 0.6, n, 1100, 0.8, 0.001, 0.05, dt); }
    return 1;
  },
  firecrk(ctx, out, t, vol, n) { return crackers(ctx, out, t, vol * 1.4, n, 46, 2.6, 3200); },
  // 罚单从机子里往外拉：一串咔哒加纸的沙沙
  rip(ctx, out, t, vol, n) { for (let i = 0; i < 22; i++) puff(ctx, out, t + i * 0.045, vol * 0.8, n, 2600 + (i % 3) * 300, 2, 0.001, 0.02, (i * 0.13) % 1); sweep(ctx, out, t + 1.02, vol * 1.2, n, 'bandpass', 0.8, [[0, 2200], [0.25, 4200]], [[0.02, 1], [0.22, 0.7], [0.28, 0]], 0.3, 0.4); return 1.3; },
  // 杆落在架子上：空心铁管一响，弹两下
  polehit(ctx, out, t, vol, n) { for (const [dt, k] of [[0, 1], [0.21, 0.5], [0.36, 0.25]]) clang(ctx, out, t + dt, vol * k, n, 330, 0.22); return 0.6; },
  scrape(ctx, out, t, vol, n) { sweep(ctx, out, t, vol * 1.2, n, 'bandpass', 4, [[0, 2400], [0.25, 3300], [0.5, 1900]], [[0.03, 1], [0.4, 0.7], [0.52, 0]], 0.55, 0.2); clang(ctx, out, t + 0.05, vol * 0.5, n, 180, 0.25); return 0.6; },
  // 方向盘：螺丝断、掉在腿上、轻轻一声喇叭
  wheel8(ctx, out, t, vol, n) { puff(ctx, out, t, vol, n, 3200, 2, 0.001, 0.03); thud(ctx, out, t + 0.4, vol * 0.8, 150, 80, 0.1); for (const f of [340, 428]) osc(ctx, 'sawtooth', f, t + 0.46, 0.2).connect(env(ctx, out, t + 0.46, vol * 0.14, 0.01, 0.16)); return 0.7; },
  goose8(ctx, out, t, vol, n, o = {}) {
    for (let i = 0; i < 2; i++) { const tt = t + i * 0.22, f = o.f || 480, s = osc(ctx, 'sawtooth', f, tt, 0.2), b = filt(ctx, 'bandpass', f * 2.4, 3); s.frequency.linearRampToValueAtTime(f * 1.25, tt + 0.06); s.frequency.linearRampToValueAtTime(f * 0.85, tt + 0.18); s.connect(b); b.connect(env(ctx, out, tt, vol, 0.015, 0.16)); }
    return 0.45;
  },
  rooster(ctx, out, t, vol) {
    for (const [dt, f0, f1, d, k] of [[0, 520, 620, 0.16, 0.7], [0.2, 600, 760, 0.18, 0.85], [0.42, 700, 980, 0.24, 1], [0.7, 900, 560, 0.75, 0.9]]) {
      const s = osc(ctx, 'sawtooth', f0, t + dt, d + 0.02), b = filt(ctx, 'bandpass', 1500, 1.2), g = shape(ctx, out, t + dt, vol * k, [[0.03, 1], [d * 0.7, 0.8], [d, 0]]);
      s.frequency.linearRampToValueAtTime(f1, t + dt + d); s.connect(b); b.connect(g);
    }
    return 1.5;
  },
  start(ctx, out, t, vol, n) {
    for (let i = 0; i < 5; i++) { motor(ctx, out, t + i * 0.17, vol * 0.7, [[0, 34], [0.15, 46]], [[0.02, 1], [0.1, 0.7], [0.16, 0]], 0.17, 500); puff(ctx, out, t + i * 0.17, vol * 0.3, n, 1500, 1, 0.004, 0.06, i * 0.3); }
    motor(ctx, out, t + 0.95, vol, [[0, 40], [0.25, 95], [0.9, 48], [1.6, 80], [3.2, 105]], [[0.05, 1], [0.9, 0.7], [1.8, 0.8], [3.3, 0]], 3.4, 800);
    return 4.2;
  },
};
export const LOOPS8 = {
  wind: (ctx, out, n) => noiseLoop(ctx, out, n, { f: 800, q: 0.5, depth: 0.4, lfo: [[0.6, 0.6], [1.9, 0.4]], off: 0.2 }),
  engine: (ctx, out) => chugLoop(ctx, out, { f: 40, cut: 1600, depth: 0.5, rate: 20 }),
  rattle: (ctx, out, n) => noiseLoop(ctx, out, n, { f: 2600, q: 2.5, depth: 1, lfo: [[11, 0.6], [17.3, 0.4]], off: 0.7 }),
  night: (ctx, out, n) => noiseLoop(ctx, out, n, { type: 'lowpass', f: 380, depth: 0.5, lfo: [[0.11, 1]], off: 1.2, tau: 0.6 }),
  tv: (ctx, out, n) => noiseLoop(ctx, out, n, { f: 620, q: 3, depth: 1, lfo: [[3.7, 0.5], [1.3, 0.3], [0.4, 0.2]], off: 0.4, tau: 0.5 }),
  tractor: (ctx, out) => chugLoop(ctx, out, { f: 27, cut: 380, depth: 0.95, rate: 8.5 }),
  trike: (ctx, out) => chugLoop(ctx, out, { f: 46, cut: 900, depth: 0.8, rate: 15 }),
  idle: (ctx, out) => chugLoop(ctx, out, { f: 36, cut: 300, depth: 0.4, rate: 12 }),
};

export class Sound8 extends SegSound {
  constructor(s) { super(s, A8, SYNTH8); }
  onReset() { this.noSiren = false; this.creakZ = 0; this.nextDog = 2.5; this.nextPops = 4; this.phaseLight = null; this.passed = new Set(); this.fei = 0; this.onTime = false; this.yard = false; this.geeseAt = null; this.slowD = {}; this.cardT = null; }
  makeLoops(ctx, out, n) { return Object.fromEntries(Object.entries(LOOPS8).map(([k, f]) => [k, f(ctx, out, n)])); }
  // 路口四面没车：闯红灯没人按喇叭（对向车的喇叭照旧）
  onSkip(name, o) { return name === 'horn' && !!o && o.f !== 340 && this.game.G && this.game.G.W.inters.some((x) => x.noCross && Math.abs(x.z - this.game.G.cars[0].z) < 60); }
  onEvent(e) {
    const G = this.game.G; if (!G) return;
    if (e.kind === 'fei' && e.what === 'final') { this.fei = 1; this.fire('chase'); this.sound.sfx('chirp'); }
    else if (e.kind === 'finalstop' && e.what === 'stopped') {
      this.fei = 2; this.noSiren = true;                 // 停稳：警笛停，只剩怠速，让路通说话
      this.fire('stop');
      this.onTime = e.t <= this.sound.story.level.deadline;   // 和画面（plane8 事件）、结算卡一样的判断
      if (this.onTime) this.at(e.t + CONFIG.finalStop.plane - A8.planeAhead, 'plane', { amb: true, peak: A8.planePeak + A8.planeAhead });
    }
    else if (e.kind === 'fei' && e.what === 'finalEnd') { this.fire('feigo'); this.fei = 3; }
    else if (e.kind === 'fei' && e.what === 'come') this.fei = 2.5;
    else if (e.kind === 'toll' && (e.what === 'brush' || e.what === 'smash')) this.fire('polehit');
    else if (e.kind === 'tollin') this.geeseAt = null;
    else if (e.kind === 'gateshut') this.geeseAt = G.t + 0.2;
    else if (e.kind === 'gateopen') this.geeseAt = null;
    else if (e.kind === 'gatepeck' || (e.kind === 'gatehonk' && !e.dull)) this.fire('goose8', { f: 520 });
    else if (e.kind === 'gateburst') { this.fire('goose8', { f: 620 }); this.fire('polehit'); }
    else if (e.kind === 'homescrape') this.fire('scrape');
    else if (e.kind === 'home8') { if (e.what === 'stop') this.fire('stop'); else if (e.what === 'wheel') this.fire('wheel8'); else this.fire('gate'); }
    else if (e.kind === 'card8') {
      if (e.what === 'phone') { this.sound.sfx('phone'); this.fire('sms', { after: 1.2 }); if (!this.onTime) this.fire('planeFar'); }
      else if (e.what === 'read') this.fire('rip');
      else if (e.what === 'go') this.fire('rip', { k: 0.8 });
    }
  }
  onStep(G, p) {
    const stopped = p.v < A8.stopV;
    if (p.z - this.creakZ >= A8.creakEvery && p.v > 1.5) { this.creakZ = p.z; this.fire('creak', { f: 440 + 160 * this.rand(), k: 0.6 + 0.4 * this.rand(), amb: true }); }
    const q = stopped ? A8.stopQuiet : 1;
    if (this.geeseAt !== null && G.t >= this.geeseAt) { this.fire('goose8', { f: 420 + 160 * this.rand(), amb: true }); this.geeseAt = G.t + 0.7 + 0.8 * this.rand(); }
    if (this.fei < 2 && G.t >= this.nextDog) {
      const fast = p.v > A8.dogFastV && !stopped;
      this.fire('dog', { n: 1 + Math.floor(this.rand() * 3), f: 330 + 200 * this.rand(), far: stopped || this.rand() < 0.5, k: (0.45 + 0.55 * this.rand()) * q, amb: true });
      this.nextDog = G.t + (fast ? A8.dogFast : A8.dogGap[0] + this.rand() * (A8.dogGap[1] - A8.dogGap[0])) * (stopped ? 1.6 : 1);
    }
    if (this.fei < 1 && G.t >= this.nextPops) {
      this.fire('pops', { n: 4 + Math.floor(this.rand() * 10), dur: 0.6 + this.rand(), k: (0.5 + 0.5 * this.rand()) * q, amb: true });
      this.nextPops = G.t + (A8.popsGap[0] + this.rand() * (A8.popsGap[1] - A8.popsGap[0])) * (stopped ? 2 : 1);
    }
    const it = G.W.inters[0];
    if (it) { const ph = Drive.lightState(it, G.t).phase; if (this.phaseLight && ph !== this.phaseLight && Math.abs(it.z - p.z) < 60) this.fire('lantern'); this.phaseLight = ph; }
    this.slowD = {};
    for (const o of G.traf) if (o.script && (o.script.id === 'tracL' || o.script.id === 'tracR') && !o.script.gone) {
      const d = Math.abs(o.z - p.z); this.slowD[o.script.id] = d;
      if (o.z < p.z - 1 && !this.passed.has(o.script.id)) { this.passed.add(o.script.id); if (p.v - o.v > 3) this.fire('pass'); }
    }
  }
  loops(G, p, st, on) {
    const v = clamp(p.v / 20, 0, 1.3), stopped = p.v < A8.stopV, near = (id) => clamp(1 - (this.slowD[id] ?? 1e9) / A8.slowDist, 0, 1), card = ['arrival', 'ending'].includes(st.phase);
    const id = card && st.cardIdx >= 0 ? this.cardId : null, yard = id === 'yard8' || id === 'couplet8';
    this.loop('wind', on ? v * v : 0, 500 + p.v * 28);
    this.loop('engine', on ? (0.25 + 0.75 * v) * (G.input.gas ? 1 : 0.6) * (stopped ? 0.4 : 1) : 0, 38 + p.v * 2.1, 900 + p.v * 40);
    this.loop('rattle', on ? v : 0);
    this.loop('night', on || card ? 1 : 0);
    this.loop('tv', yard ? 1 : on || card ? clamp((p.z - 60) / 200, 0.15, 1) * (stopped && on ? A8.stopQuiet : 0.6) : 0);
    this.loop('tractor', on ? near('tracL') : 0); this.loop('trike', on ? near('tracR') : 0);
    this.loop('idle', (on || st.phase === 'mid') && (this.fei === 2 || this.fei === 2.5) ? 1 : 0);
    const R = A8.radio; this.radio(R.vol, R.cut, R.hiss);
  }
  onCard(phase, id) {
    this.cardId = id;
    if (phase === 'opening') this.fire('blinker');
    else if (id === 'couplet8') { this.fire('paste'); this.fire('firecrk', { after: 1.2, amb: true }); }
  }
}
