// 尾声的声音：早上的鸟和鸡、没外壳的车、按喇叭以后每个人各自的一声。事件表见 notes/epilogue.md。
import { SegSound, clamp, clang, env, filt, gain, noise, noiseLoop, osc, puff, shape, thud } from './audioseg.js';
import { SYNTH8, LOOPS8 } from './audio8.js';
import { AUDIO9 as A9 } from './audioconfig9.js';
import { PEOPLE } from './people9.js';

export const SYNTH9 = {
  rooster: SYNTH8.rooster, creak: SYNTH8.creak, start: SYNTH8.start,
  bird(ctx, out, t, vol, n, o = {}) {
    const f = o.f || 3200, k = o.n || 3;
    for (let i = 0; i < k; i++) { const tt = t + i * 0.13, s = osc(ctx, 'sine', f, tt, 0.12); s.frequency.linearRampToValueAtTime(f * 1.25, tt + 0.05); s.frequency.linearRampToValueAtTime(f * 0.9, tt + 0.1); s.connect(env(ctx, out, tt, vol, 0.01, 0.08)); }
    return 0.13 * k + 0.1;
  },
  whistle(ctx, out, t, vol, n) {
    for (const [dt, d] of [[0, 0.16], [0.24, 0.55]]) {
      const g = shape(ctx, out, t + dt, vol, [[0.02, 1], [d - 0.05, 0.9], [d, 0]]), s = osc(ctx, 'sine', 2350, t + dt, d + 0.02);
      osc(ctx, 'sine', 38, t + dt, d + 0.02).connect(gain(ctx, 140, s.frequency)); s.connect(g); puff(ctx, out, t + dt, vol * 0.4, n, 2500, 4, 0.01, d);
    }
    return 0.85;
  },
  down(ctx, out, t, vol, n) { puff(ctx, out, t, vol * 1.5, n, 1100, 0.8, 0.04, 0.25); thud(ctx, out, t + 0.3, vol, 170, 90, 0.1); return 0.5; },
  ya(ctx, out, t, vol, n, o = {}) {   // 蛙的一声「呱」：锯齿过两个共振峰
    const f = o.f || 190, g = shape(ctx, out, t, vol * 2, [[0.03, 1], [0.16, 0.8], [0.3, 0]]), s = osc(ctx, 'sawtooth', f, t, 0.32);
    s.frequency.linearRampToValueAtTime(f * 1.35, t + 0.1); s.frequency.linearRampToValueAtTime(f * 0.9, t + 0.3);
    for (const c of [700, 1250]) { const b = filt(ctx, 'bandpass', c, 4); s.connect(b); b.connect(g); }
    return 0.32;
  },
  sweep(ctx, out, t, vol, n) { for (const dt of [0, 0.42, 0.84]) puff(ctx, out, t + dt, vol * 2, n, 3600, 0.8, 0.1, 0.22, dt); return 1.2; },
  slurp(ctx, out, t, vol, n) {
    const g = shape(ctx, out, t, vol * 3, [[0.08, 0.5], [0.55, 1], [0.66, 0]]), b = filt(ctx, 'bandpass', 700, 5);
    b.frequency.setValueAtTime(700, t); b.frequency.linearRampToValueAtTime(2600, t + 0.62); noise(ctx, n, t, 0.7, 0.3).connect(b); b.connect(g); return 0.7;
  },
  baa(ctx, out, t, vol) {
    for (const [dt, f, d] of [[0, 330, 0.7], [0.85, 285, 0.5]]) {
      const g = shape(ctx, out, t + dt, vol * 2.2, [[0.05, 1], [d * 0.7, 0.8], [d, 0]]), s = osc(ctx, 'sawtooth', f, t + dt, d + 0.02), l = osc(ctx, 'sine', 8.5, t + dt, d + 0.02), am = gain(ctx, 0.65, g);
      l.connect(gain(ctx, f * 0.06, s.frequency)); l.connect(gain(ctx, 0.35, am.gain));
      for (const c of [800, 1600]) { const b = filt(ctx, 'bandpass', c, 3); s.connect(b); b.connect(am); }
    }
    return 1.4;
  },
  drum(ctx, out, t, vol, n) { for (let i = 0; i < 10; i++) { const tt = t + i * 0.13; osc(ctx, 'triangle', i % 2 ? 520 : 440, tt, 0.1).connect(env(ctx, out, tt, vol, 0.002, 0.07)); puff(ctx, out, tt, vol * 0.8, n, 1800, 1.5, 0.001, 0.03, i * 0.1); } return 1.4; },
  boom(ctx, out, t, vol, n) {
    const g = shape(ctx, out, t, vol, [[0.05, 1], [0.7, 0.8], [0.8, 0]]), s = osc(ctx, 'square', 88, t, 0.82), lp = filt(ctx, 'lowpass', 420);
    s.frequency.linearRampToValueAtTime(112, t + 0.7); s.connect(lp); lp.connect(g); clang(ctx, out, t + 0.82, vol * 0.8, n, 300, 0.2); return 1.1;
  },
  steps(ctx, out, t, vol, n, o = {}) { const k = o.n || 5, d = o.d || 0.24; for (let i = 0; i < k; i++) { thud(ctx, out, t + i * d, vol, 130, 60, 0.08); puff(ctx, out, t + i * d, vol, n, 900, 0.8, 0.002, 0.05, i * 0.3); } return k * d; },
  sit(ctx, out, t, vol, n) { thud(ctx, out, t, vol * 1.2, 120, 55, 0.14); clang(ctx, out, t + 0.04, vol * 0.5, n, 190, 0.25); for (let i = 0; i < 3; i++) puff(ctx, out, t + 0.12 + i * 0.1, vol * 0.5, n, 700, 4, 0.005, 0.07, i); return 0.5; },
};
export const LOOPS9 = {
  wind: LOOPS8.wind, engine: LOOPS8.engine, rattle: LOOPS8.rattle, tractor: LOOPS8.tractor,
  morning: (ctx, out, n) => noiseLoop(ctx, out, n, { f: 2400, q: 0.6, depth: 0.6, lfo: [[0.17, 0.6], [0.5, 0.4]], off: 0.9, tau: 0.5 }),
};

export class Sound9 extends SegSound {
  constructor(s) { super(s, A9, SYNTH9); }
  onReset() { this.creakZ = 0; this.nextBird = 0.5; this.nextCock = 1.5; this.feiSt = 'idle'; this.sat = this.lit = false; this.boardT = null; this.acted = {}; this.near = 0; }
  makeLoops(ctx, out, n) { return Object.fromEntries(Object.entries(LOOPS9).map(([k, f]) => [k, f(ctx, out, n)])); }
  onEvent(e) {
    if (e.kind !== 'pickup') return;
    if (e.what === 'miss') this.fire('steps', { n: 7, d: 0.2 });
    else if (e.what === 'board') { this.boardT = e.t; this.fire('steps', { n: 7, d: 0.27 }); }
  }
  onStep(G, p) {
    const E = this.story.e9, R = () => this.rand(); if (!E) return;
    if (G.t >= this.nextBird) { this.fire('bird', { f: 2600 + 1600 * R(), n: 2 + Math.floor(R() * 3), k: 0.4 + 0.6 * R(), amb: true }); this.nextBird = G.t + A9.birdGap[0] + R() * (A9.birdGap[1] - A9.birdGap[0]); }
    if (p.z < 330 && G.t >= this.nextCock) { this.fire('rooster', { k: 0.5 + 0.5 * R(), amb: true }); this.nextCock = G.t + A9.roosterGap[0] + R() * (A9.roosterGap[1] - A9.roosterGap[0]); }
    if (p.z - this.creakZ >= A9.creakEvery && p.v > 1.5) { this.creakZ = p.z; this.fire('creak', { f: 440 + 160 * R(), k: 0.6 + 0.4 * R(), amb: true }); }
    if (E.fei.st !== this.feiSt) { this.feiSt = E.fei.st; if (this.feiSt === 'up') this.fire('whistle'); else if (this.feiSt === 'down') this.fire('down'); }
    for (const id in E.act) if (this.acted[id] !== E.act[id]) {   // 喇叭之后的一声，晚一点
      this.acted[id] = E.act[id]; const q = PEOPLE.find((x) => x.id === id);
      this.at(G.t + 0.35, q ? q.snd : 'ya', { f: id === 'laofei' ? 150 : id === 'hiker' ? 260 : 170 + 70 * R(), tag: id });
    }
    if (this.boardT !== null && !this.sat && G.t - this.boardT >= 2) { this.sat = true; this.fire('sit'); }
    if (this.boardT !== null && !this.lit && G.t - this.boardT >= 4.4) { this.lit = true; this.fire('start'); }
    this.near = 0; for (const o of G.traf) if (o.veh === 'tractor' && !o.rural.gone) this.near = Math.max(this.near, clamp(1 - Math.abs(o.z - p.z) / 60, 0, 1));
  }
  loops(G, p, st, on) {
    const v = clamp(p.v / 16, 0, 1.2);
    this.loop('wind', on ? v * v * 0.8 : 0, 500 + p.v * 28);
    this.loop('engine', on ? 0.25 + 0.75 * v : 0, 38 + p.v * 2.1, 900 + p.v * 40);
    this.loop('rattle', on ? v : 0); this.loop('morning', on ? 1 : 0); this.loop('tractor', on ? this.near : 0);
    const R = A9.radio; this.radio(R.vol, R.cut, R.hiss);
  }
}
