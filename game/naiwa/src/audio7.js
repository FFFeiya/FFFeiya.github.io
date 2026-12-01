// 第 7 段「拆车」的声音。事件 → 声音的表见 notes/seg7.md「声音」。
import { SegSound, SYNTH, clamp, clang, crackers, env, filt, gain, noise, noiseLoop, chugLoop, osc, puff, shape, thud } from './audioseg.js';
import { AUDIO7 as A7 } from './audioconfig7.js';

// 刮地：带通噪声，方波抖
function scrapeSound(ctx, out, t, vol, n, f, dur, hz) {
  const g = shape(ctx, out, t, vol, [[0.03, 1], [dur * 0.8, 0.8], [dur, 0]]), am = gain(ctx, 0.55, g), b = filt(ctx, 'bandpass', f, 2.2);
  noise(ctx, n, t, dur, 0.6).connect(b); b.connect(am);
  osc(ctx, 'square', hz, t, dur).connect(gain(ctx, 0.4, am.gain));
}
export const SYNTH7 = {
  bumper(ctx, out, t, vol, n) {
    scrapeSound(ctx, out, t + 0.04, vol * 0.9, n, 2300, 1.0, 37); thud(ctx, out, t, vol * 0.5, 160, 70, 0.12);
    puff(ctx, out, t + 1.04, vol * 0.8, n, 3200, 1, 0.001, 0.05); clang(ctx, out, t + 1.05, vol * 0.9, n, 340, 0.45);
    return 1.6;
  },
  door(ctx, out, t, vol, n) {
    for (const [dt, f, k] of [[0, 260, 1], [0.24, 300, 0.85]]) {
      puff(ctx, out, t + dt, vol * k * 0.7, n, 2600, 1, 0.001, 0.04, dt); thud(ctx, out, t + dt, vol * k * 0.6, 190, 80, 0.12);
      clang(ctx, out, t + dt + 0.03, vol * k * 0.6, n, f, 0.35);
    }
    return 0.8;
  },
  trunk(ctx, out, t, vol, n) {
    thud(ctx, out, t, vol * 0.8, 130, 55, 0.2); clang(ctx, out, t, vol * 0.5, n, 190, 0.5);
    for (let i = 0; i < 4; i++) puff(ctx, out, t + 0.14 + i * 0.1, vol * (0.6 - i * 0.12), n, 1300 + 150 * i, 2, 0.004, 0.07, i * 0.3);
    return 0.8;
  },
  roof(ctx, out, t, vol, n) {
    // 撕开
    const g = shape(ctx, out, t, vol, [[0.4, 0.55], [0.5, 1], [0.6, 0.35], [0.75, 0]]), b = filt(ctx, 'bandpass', 1400, 2);
    b.frequency.setValueAtTime(900, t); b.frequency.linearRampToValueAtTime(4200, t + 0.55);
    const am = gain(ctx, 0.6, g); osc(ctx, 'sawtooth', 43, t, 0.8).connect(gain(ctx, 0.4, am.gain)); noise(ctx, n, t, 0.8, 0.2).connect(b); b.connect(am);
    clang(ctx, out, t + 0.5, vol * 0.5, n, 220, 0.5);
    // 风掀走
    const w = shape(ctx, out, t + 0.5, vol * 0.8, [[0.3, 1], [0.7, 0.5], [1.6, 0]]), l = filt(ctx, 'bandpass', 500, 0.8);
    l.frequency.setValueAtTime(350, t + 0.5); l.frequency.linearRampToValueAtTime(950, t + 0.85); l.frequency.linearRampToValueAtTime(250, t + 2.1);
    noise(ctx, n, t + 0.5, 1.6, 1.1).connect(l); l.connect(w);
    return 2.1;
  },
  shell(ctx, out, t, vol, n) {
    thud(ctx, out, t, vol * 0.8, 120, 45, 0.28);
    [[0, 170], [0.18, 260], [0.33, 215], [0.55, 390], [0.72, 310], [0.98, 520], [1.2, 440]].forEach(([dt, f], i) => clang(ctx, out, t + dt, vol * (0.85 - i * 0.08), n, f, 0.4));
    scrapeSound(ctx, out, t + 0.1, vol * 0.4, n, 1700, 1.2, 29);
    return 1.8;
  },
  mirror(ctx, out, t, vol, n) {   // 后视镜：塑料断 + 玻璃碎
    puff(ctx, out, t, vol * 0.7, n, 2200, 1, 0.001, 0.05); [0.04, 0.09, 0.15, 0.2].forEach((dt, i) => puff(ctx, out, t + dt, vol * (0.7 - i * 0.13), n, 5200 + 500 * i, 4, 0.001, 0.05, i * 0.2)); clang(ctx, out, t + 0.12, vol * 0.5, n, 620, 0.2);
    return 0.6;
  },
  hubcap(ctx, out, t, vol, n) {   // 轮毂盖：弹出去，转着圈停下
    puff(ctx, out, t, vol * 0.6, n, 2800, 2, 0.001, 0.03); for (let i = 0; i < 9; i++) clang(ctx, out, t + 0.06 + i * (0.13 - i * 0.009), vol * (0.5 - i * 0.04), n, 900 + 30 * (i % 2), 0.12);
    return 1.2;
  },
  fender(ctx, out, t, vol, n) {   // 翼子板：薄铁皮撕一下、两声闷响
    scrapeSound(ctx, out, t, vol * 0.7, n, 1800, 0.35, 41); clang(ctx, out, t + 0.3, vol * 0.8, n, 310, 0.35); thud(ctx, out, t + 0.3, vol * 0.5, 160, 70, 0.12);
    return 0.8;
  },
  hood(ctx, out, t, vol, n) {   // 引擎盖：锁扣崩开，大铁皮掀起来翻
    puff(ctx, out, t, vol * 0.8, n, 3000, 1, 0.001, 0.04); thud(ctx, out, t + 0.04, vol * 0.8, 150, 60, 0.2); clang(ctx, out, t + 0.08, vol * 0.8, n, 200, 0.6); clang(ctx, out, t + 0.36, vol * 0.5, n, 260, 0.4);
    return 1.0;
  },
  brake(ctx, out, t, vol, n) {   // 刹车片：长长一声尖叫，掉地
    const g = shape(ctx, out, t, vol, [[0.1, 0.6], [0.5, 1], [0.7, 0]]), l = filt(ctx, 'bandpass', 2600, 6);
    l.frequency.setValueAtTime(2600, t); l.frequency.linearRampToValueAtTime(1500, t + 0.7); osc(ctx, 'sawtooth', 1300, t, 0.7).connect(l); noise(ctx, n, t, 0.7, 0.3).connect(l); l.connect(g); clang(ctx, out, t + 0.75, vol * 0.6, n, 300, 0.3);
    return 1.2;
  },
  scrape(ctx, out, t, vol, n) { scrapeSound(ctx, out, t, vol, n, 1900, 0.5, 31); return 0.6; },
  block(ctx, out, t, vol, n) {   // 警车压上零件：轮胎叫、咣当、警笛走音断掉
    scrapeSound(ctx, out, t, vol * 0.7, n, 1500, 0.7, 23); clang(ctx, out, t + 0.1, vol, n, 180, 0.5); thud(ctx, out, t + 0.1, vol * 0.8, 130, 50, 0.2);
    const g = shape(ctx, out, t + 0.2, vol * 0.5, [[0.05, 1], [0.5, 0.6], [1.0, 0]]), o = osc(ctx, 'square', 700, t + 0.2, 1.0), l = filt(ctx, 'lowpass', 1400);
    o.frequency.linearRampToValueAtTime(180, t + 1.2); o.connect(l); l.connect(g);
    return 1.4;
  },
  pump(ctx, out, t, vol, n) {   // 加油：泵的嗡嗡声 + 计数滴答
    const g = shape(ctx, out, t, vol, [[0.15, 1], [1.8, 1], [2, 0]]), l = filt(ctx, 'lowpass', 500); osc(ctx, 'sawtooth', 58, t, 2).connect(l); l.connect(g);
    for (let i = 0; i < 8; i++) puff(ctx, out, t + 0.2 + i * 0.22, vol * 0.4, n, 2600, 4, 0.001, 0.02, i * 0.1);
    return 2.1;
  },
  summit(ctx, out, t, vol, n) {   // 山顶：剩下的一起散
    [[0, 170], [0.12, 240], [0.2, 320], [0.34, 200], [0.5, 410], [0.7, 280], [0.95, 360], [1.2, 250]].forEach(([dt, f], i) => { clang(ctx, out, t + dt, vol * (0.9 - i * 0.07), n, f, 0.5); thud(ctx, out, t + dt, vol * 0.4, 130, 55, 0.15); });
    return 2.2;
  },
  bounce(ctx, out, t, vol, n, o = {}) { clang(ctx, out, t, vol, n, o.f || 300, 0.28, 0.7); thud(ctx, out, t, vol * 0.35, 140, 70, 0.08); return 0.45; },
  // 回声：同样的声音隔一会儿再来两遍，低通、一遍比一遍小
  echo(ctx, out, t, vol, n, o = {}) {
    (o.gaps || A7.echoGap.mount).forEach((dt, i) => {
      const lp = filt(ctx, 'lowpass', 1100 - 350 * i), v = vol * (i ? 0.7 : 1); lp.connect(out);
      if (o.src === 'horn') SYNTH.horn(ctx, lp, t + dt, v, n, { f: 340, dur: 0.5 }); else SYNTH.crash(ctx, lp, t + dt, v * 1.6, n);
    });
    return 2.2;
  },
  squawk(ctx, out, t, vol, n) {
    const b = filt(ctx, 'bandpass', 1700, 1.5), g = shape(ctx, out, t, vol, [[0.01, 1], [0.07, 0.8], [0.09, 0.3], [0.3, 0.35], [0.32, 1], [0.38, 0]]);
    noise(ctx, n, t, 0.4, 0.5).connect(b); b.connect(g);
    osc(ctx, 'sine', 1150, t, 0.1).connect(env(ctx, out, t, vol * 0.5, 0.005, 0.06)); osc(ctx, 'sine', 820, t + 0.31, 0.12).connect(env(ctx, out, t + 0.31, vol * 0.4, 0.005, 0.08));
    return 0.45;
  },
  fuel(ctx, out, t, vol) {
    for (const dt of [0, 0.32, 0.64]) { const g = shape(ctx, out, t + dt, vol, [[0.01, 1], [0.15, 1], [0.18, 0]]), l = filt(ctx, 'lowpass', 2200); osc(ctx, 'triangle', 880, t + dt, 0.2).connect(l); l.connect(g); }
    return 0.85;
  },
  hiss(ctx, out, t, vol, n) { const g = shape(ctx, out, t, vol, [[0.01, 1], [0.18, 0.6], [0.5, 0]]), b = filt(ctx, 'highpass', 2200); noise(ctx, n, t, 0.55, 0.8).connect(b); b.connect(g); return 0.55; },
  crackle(ctx, out, t, vol, n, o = {}) { return crackers(ctx, out, t, vol * 2, n, o.n || 14, o.dur || 1.6, 900); },
  coast(ctx, out, t, vol, n) {
    const g = shape(ctx, out, t, vol, [[0.8, 0.4], [2.5, 1], [4, 0]]), l = filt(ctx, 'bandpass', 300, 0.7);
    l.frequency.setValueAtTime(220, t); l.frequency.linearRampToValueAtTime(800, t + 3); noise(ctx, n, t, 4, 0.1).connect(l); l.connect(g);
    for (let i = 0; i < 6; i++) { const tt = t + 0.3 + i * (0.62 - i * 0.04), s = osc(ctx, 'triangle', 640 + 40 * (i % 2), tt, 0.16); s.frequency.linearRampToValueAtTime(820, tt + 0.14); s.connect(env(ctx, out, tt, vol * 0.4, 0.03, 0.12)); }
    return 4;
  },
  enginestop(ctx, out, t, vol) {
    const lp = filt(ctx, 'lowpass', 420, 1.5); lp.connect(out);
    [0, 0.16, 0.34, 0.56, 0.86].forEach((dt, i) => osc(ctx, 'sawtooth', 48 - i * 4, t + dt, 0.25).connect(env(ctx, lp, t + dt, vol * (1 - i * 0.14), 0.015, 0.16)));
    return 1.2;
  },
};

const PITCH = { hubcap: 950, fender: 310, mirror: 620, hood: 210, brake: 520, bumper: 420, door: 290, trunk: 240, roof: 180, shell: 330 };
const HEIGHT = { hubcap: 0.33, fender: 0.56, mirror: 1.06, hood: 0.98, brake: 0.36, bumper: 0.4, door: 0.92, trunk: 0.98, roof: 1.5, shell: 0.75 };
export const LOOPS7 = {
  wind: (ctx, out, n) => noiseLoop(ctx, out, n, { f: 700, q: 0.6, depth: 0.35, lfo: [[0.7, 0.6], [2.1, 0.4]], off: 0.2 }),
  exposed: (ctx, out) => chugLoop(ctx, out, { f: 40, cut: 700, depth: 0.5, rate: 20 }),
  cliff: (ctx, out, n) => noiseLoop(ctx, out, n, { f: 420, q: 1.1, depth: 0.9, lfo: [[0.13, 0.6], [0.31, 0.4]], off: 0.9, tau: 0.4 }),
  truck: (ctx, out) => chugLoop(ctx, out, { f: 31, cut: 260, depth: 0.6, rate: 11 }),
  top: (ctx, out, n) => noiseLoop(ctx, out, n, { f: 330, q: 1, depth: 0.8, lfo: [[0.17, 1]], off: 1.3, tau: 0.8 }),
};
export class Sound7 extends SegSound {
  constructor(s) { super(s, A7, SYNTH7); }
  onReset() { this.seen = new Set(); this.fuelDone = false; this.nextCrack = null; this.truckNear = null; this.truckD = 1e9; this.topDone = false; }
  makeLoops(ctx, out, n) { return Object.fromEntries(Object.entries(LOOPS7).map(([k, f]) => [k, f(ctx, out, n)])); }
  inCliff(z) { return clamp(Math.min(z - 2300, 3200 - z) / A7.cliffFade, 0, 1); }
  echo(z, src) { if (z >= A7.echoFrom) this.fire('echo', { src, gaps: A7.echoGap[this.inCliff(z) > 0.5 ? 'cliff' : 'mount'], tag: src }); }
  // 岔路口没有横向车：闯红灯没人按喇叭（对向车的喇叭照旧，那个是 340 Hz）
  onSkip(name, o) {
    if (name !== 'horn' || !o || o.f === 340) return false;
    const G = this.game.G, p = G && G.cars[0];
    return !!p && G.W.inters.some((x) => x.noCross && Math.abs(x.z - p.z) < 60);
  }
  onEvent(e) {
    const G = this.game.G; if (!G) return;
    if (e.kind === 'part') {
      if (e.why === 'top') { if (!this.topDone) { this.topDone = true; this.fire('summit'); } } else this.fire(e.part);
      this.bounces(e, e.part === 'bumper' ? e.t + 1.05 : e.t);   // 保险杠先拖 1 秒再甩掉
      if (e.why === 'top') this.echo(e.z, 'crash');
    } else if (e.kind === 'scrape') { this.fire('scrape'); this.echo(G.cars[0].z, 'crash'); }
    else if (e.kind === 'copblock') this.fire('block');
    else if (e.kind === 'station' && e.what === 'svc') this.fire('pump');
    else if (e.kind === 'fuelout') this.fire('enginestop');
    else if (e.kind === 'crash') this.echo(G.cars[0].z, 'crash');
  }
  // 弹几下：和 parts7.js 画面用的是同一套落地时间
  bounces(e, t0) {
    let vy = e.why === 'top' ? 0.6 : e.part === 'roof' ? 8.5 : e.part === 'hood' ? 6 : e.part === 'mirror' || e.part === 'brake' || e.part === 'hubcap' ? 4 : 2.2, y0 = HEIGHT[e.part], t = t0;
    for (let b = 0; b < A7.bounces; b++) {
      t += (vy + Math.sqrt(vy * vy + 19.6 * Math.max(0, y0 - 0.12))) / 9.8; vy *= 0.4; y0 = 0.12;
      const k = Math.pow(0.6, b);
      this.at(t, 'bounce', { f: PITCH[e.part] * (1 + b * 0.04), k, tag: e.part });
      if (e.part === 'door') this.at(t + 0.09, 'bounce', { f: PITCH.door * 1.12, k: k * 0.8, tag: 'door2' });
    }
  }
  onSay(L) { if (L.tag === 'nearMiss' && this.game.G) this.echo(this.game.G.cars[0].z, 'horn'); }
  onStep(G, p) {
    if (!this.fuelDone && p.fuel < CONFIG.fuel.start * A7.fuelLow) { this.fuelDone = true; this.fire('fuel'); }   // 油灯亮
    for (const u of G.cops) if ((u.cover === 'bend' || u.cover === 'hill') && u.st === 'idle' && !this.seen.has(u) && u.z - p.z > 0 && u.z - p.z <= u.visD) { this.seen.add(u); this.fire('squawk'); }
    let best = null, d = 1e9;
    for (const o of G.traf) if (o.truck) { const dd = Math.abs(o.z - p.z); if (dd < d) { d = dd; best = o; } }
    this.truckD = d;
    if (best && d < 14 && best !== this.truckNear && best.kind !== 'onc' && Drive.inJam(G.W, p.z)) { this.truckNear = best; this.fire('hiss'); }
  }
  loops(G, p, st, on) {
    const n = p.parts || 0, v = clamp(p.v / 25, 0, 1.2), open = A7.windBase + (1 - A7.windBase) * n / 10, c = this.inCliff(p.z);
    this.loop('wind', on ? v * v * open : 0, 450 + p.v * 22 + n * 38);
    this.loop('exposed', on ? (0.35 + 0.65 * v) * (n / 10) * (G.input.gas ? 1 : 0.6) : 0, 38 + p.v * 2.1, 300 + n * 160);
    this.loop('cliff', on ? c * (0.5 + 0.5 * clamp(1 - v, 0, 1)) : 0);
    this.loop('truck', on ? clamp(1 - this.truckD / A7.truckDist, 0, 1) : 0);
    this.loop('top', ['arrival', 'ending'].includes(st.phase) ? 1 : 0);
    // 山里信号断断续续，崖边断得多
    const R = A7.radio, mt = p.z >= A7.echoFrom, gate = mt && Math.sin(G.t * 0.83) + Math.sin(G.t * 2.17 + 1) > (c > 0.5 ? 0.7 : 1.35);
    this.radio((1 - R.part * n * 5 / 8) * (1 - (1 - R.cliff) * c) * (gate ? R.drop : 1), R.cut[0] + (R.cut[1] - R.cut[0]) * n / 10, gate ? R.hiss : mt ? R.hiss * 0.15 : 0);
  }
  onCard(phase, id) {
    if (phase === 'arrival') { this.nextCrack = this.wall + 2.2; this.fire('enginestop'); }
    if (id === 'down7') this.fire('coast');
    if (phase === 'result' || phase === 'title') this.nextCrack = null;
  }
  onWall(dt, st) {
    if (this.nextCrack === null || !['arrival', 'ending'].includes(st.phase) || this.wall < this.nextCrack) return;
    this.fire('crackle', { n: 5 + Math.floor(this.rand() * 14), dur: 0.7 + this.rand() * 1.4, k: 0.5 + 0.5 * this.rand(), amb: true });
    this.nextCrack = this.wall + A7.crackleGap[0] + this.rand() * (A7.crackleGap[1] - A7.crackleGap[0]);
  }
}
