// 第 8 段的大笑：全篇唯一一次两个人一起笑。继承公共的 LaughCut（奶蛙那一部分原样），多一个路通（戴眼镜）。
// 手机响和「一拍安静」在路上（story8.js），这一镜从有人笑出来那一下开始。两种顺序（play 之前调 setOrder）：
//   'naiwa'  玩家按了键：奶蛙笑 → 路通愣 → 噗、憋 → 放开 → 两个人同框
//   'lutong' 玩家没按：路通噗、憋 → 放开 → 奶蛙跟上 → 两个人同框
// 各拍的时刻在 plan() 里由奶蛙那段录音的长度算出来；info.duo 里有每一拍的秒数。同一个时刻画出来永远一样（seek 用）。
import * as THREE from 'three';
import { LaughCut, LC } from './laughcut.js';
import { LAUGH as L } from './laughconfig.js';
import { MARK } from './cockpit.js';

const { Z, C, FONT, hash } = LC;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, k) => a + (b - a) * k;
const QUIET = { stare: true };   // 没有爆炸框和集中线的拍子

// 「按住空格」那张卡的画（卡本身在 story8.js）：底图是两个人盯着手机，空格画成一个会按下去的键。只在加载这一段时加一次
if (typeof document !== 'undefined' && !document.getElementById('press8css')) {
  const st = document.createElement('style'); st.id = 'press8css';
  st.textContent = `#story .c-press8 { width: min(760px, 92vw); padding: 0 0 18px; overflow: hidden; }
#story .c-press8::before { content: ''; display: block; width: 100%; aspect-ratio: 16 / 9; background: #20284f var(--pic-press8, url(pics/press8.png)) /* POST5：载入时下好的那份 */ center / cover; border-bottom: 4px solid var(--ink, #15130f); }
#story .c-press8 p { margin: 16px 0 10px !important; font-size: 26px; font-weight: 800; }
#story .c-press8 p b { display: inline-block; min-width: 210px; text-align: center; border-radius: 10px; box-shadow: 0 8px 0 #15130f; transform: translateY(-4px); animation: p8key 0.9s steps(1) infinite; }
#story .c-press8 .p8bar { margin: 14px 120px 0 !important; }
@keyframes p8key { 50% { transform: translateY(4px); box-shadow: 0 0 0 #15130f; } }`;
  document.head.appendChild(st);
}

export const DUO = {
  stareAt: 0.55,           // 奶蛙笑到录音的几成切到路通
  stare: 0.7, held: 0.9,   // 路通愣多久、憋多久
  solo: 1.2,               // 路通一个人张大嘴笑多久
  join: 1.6,               // 'lutong' 顺序里奶蛙跟上以后单人镜头多久
  both: 1.9,               // 两个人同框至少多久
  loopFrom: 0.39,          // 奶蛙的录音接着放时从几成开始（跳过开头那一口气）
  lutong: { calm: 'lutong_calm.glb', closed: 'lutong_laugh_bend_closed.glb', mid: 'lutong_laugh_bend_mid.glb', wide: 'lutong_laugh_bend_wide.glb' },
  gap: 0.27,               // 两个人同框时各离中线多远
  shots: {                 // stare / held / solo 相对路通脚底；duo 相对两个人的中线
    stare: { pos: [-0.10, 0.86, 1.25], look: [0, 0.78, 0.04], fov: 27 },
    held:  { pos: [0.62, 0.56, 1.20], look: [0.04, 0.72, 0.2], fov: 25 },
    solo:  { pos: [0.70, 0.50, 1.24], look: [0.04, 0.68, 0.2], fov: 27 },
    duo:   { pos: [0, 0.60, 2.05], look: [-0.03, 0.70, 0.14], fov: 22.5 },
  },
  // 路通的笑（合成）：噗 → 憋着的闷哼 → 又高又短促的「嘿嘿嘿」，中间一口吸气 → 越放越开
  voice: { vol: 0.42, f0: 430, f1: 590, gap: 0.118, len: 0.072, run: 7, breath: 0.24, form: [[620, 7, 1.6], [2050, 9, 1.5], [3100, 10, 0.7]], open: [[900, 6, 1.8], [1500, 8, 1.3], [3000, 9, 0.5]] },
};

// 路通每一声的时刻（相对放开那一下）：一串 run 声，吸一口气，再一串
export function lutongHa(dur) {
  const V = DUO.voice, out = []; let t = 0, run = 0;
  while (t < dur - 0.05) {
    for (let i = 0; i < V.run + (run % 2) * 2 && t < dur - 0.05; i++) { out.push({ t: +t.toFixed(3), a: 0.75 + 0.25 * hash(i, run), run, i }); t += V.gap * (1 + 0.04 * i); }
    t += V.breath; run++;
  }
  return out;
}

// 合成路通的笑；t0 = 「噗」的上下文时间，rel = 放开相对 t0 的秒数，has = lutongHa 的表
export function synthLutong(ctx, out, t0, rel, has) {
  const V = DUO.voice, nodes = [], sr = ctx.sampleRate, nb = ctx.createBuffer(1, sr, sr), d = nb.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = hash(i, 91) * 2 - 1;
  const env = (t, a, at, len) => { const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(a, t + at); g.gain.exponentialRampToValueAtTime(0.0006, t + len); g.connect(out); return g; };
  const noise = (t, len, type, f, q, a, at) => { const s = ctx.createBufferSource(); s.buffer = nb; const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; s.connect(b); b.connect(env(t, a, at, len)); s.start(t, hash(Math.round(f), 5) * 0.4, len); nodes.push(s); };
  const voice = (t, len, f0, f1, forms, a, at = 0.008) => {
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len); const g = env(t, a, at, len);
    for (const [f, q, k] of forms) { const b = ctx.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; const kg = ctx.createGain(); kg.gain.value = k; o.connect(b); b.connect(kg); kg.connect(g); }
    o.start(t); o.stop(t + len + 0.02); nodes.push(o);
  };
  noise(t0, 0.16, 'lowpass', 900, 0.8, V.vol * 1.5, 0.004);                          // 噗
  noise(t0, 0.1, 'bandpass', 2600, 1, V.vol * 0.5, 0.004);
  for (let i = 0, t = 0.2; t < rel - 0.1; i++, t += 0.125) voice(t0 + t, 0.085, 300 + i * 14, 280 + i * 14, [[330, 5, 2.4], [980, 8, 0.25]], V.vol * (0.4 + 0.06 * i));   // 憋着：闭着嘴的闷哼，越来越高
  has.forEach((h) => {
    const t = t0 + rel + h.t, k = clamp(h.t / 3, 0, 1), f = lerp(V.f0, V.f1, k) * (1 - 0.035 * h.i) * (1 + 0.05 * (hash(h.i, h.run) - 0.5));
    noise(t - 0.012, 0.045, 'highpass', 2600, 0.7, V.vol * 0.35 * h.a, 0.006);
    voice(t, V.len + 0.03 * k, f * 1.08, f * 0.9, V.form.map(([a, q, g], j) => [lerp(a, V.open[j][0], k), lerp(q, V.open[j][1], k), lerp(g, V.open[j][2], k)]), V.vol * h.a);
  });
  has.forEach((h, i) => { const nx = has[i + 1]; if (nx && nx.run !== h.run) noise(t0 + rel + h.t + V.gap, nx.t - h.t - V.gap - 0.02, 'bandpass', 3400, 2, V.vol * 0.5, 0.1); });   // 两串之间的吸气
  return nodes;
}

export class LaughDuo extends LaughCut {
  async load() {
    const info = await super.load();
    if (this.lu) return info;
    const B = this.P.bend;
    this.luBend = { value: new THREE.Vector4(B.pivotY, B.pivotZ, 0, B.blend) };
    const vk = [['body', 'body', 'lutongBody'], ['belly', 'belly', 'belly'], ['hand', 'hand', 'hand'], ['foot', 'hand', 'hand'], ['iris', 'iris', 'iris'], ['pupil', 'pupil', 'pupil'], ['mouth', 'mouth', 'mouth'], ['tongue', 'tongue', 'tongue']].map(([k, z, c]) => ({ rgb: MARK[k], zone: Z[z], col: C[c] }));
    this.luBody = this.ink.material({ vkeys: vk }); LC.patchBend(this.luBody, this.luBend);
    this.luLine = this.ink.material(); LC.patchBend(this.luLine, this.luBend);
    const PROP = { prop_glasses_rim: ['glasses', 'glasses'], prop_glasses_arm: ['glasses', 'glasses'], prop_book_cover: ['book', 'bookCover'], prop_book_pages: ['pages', 'bookPages'], prop_book_label: ['pages', 'bookLabel'] };
    this.luFig = new THREE.Group(); this.luBob = new THREE.Group(); this.luFig.add(this.luBob); this.lu = {};
    for (const k in DUO.lutong) {
      const r = await this.loadModel(DUO.lutong[k]); if (!r) throw new Error('双人大笑：缺 ' + DUO.lutong[k]);
      r.traverse((o) => {
        if (!o.isMesh) return;
        if (o.name === 'prop_glasses_lens') { o.visible = false; return; }
        const p = PROP[o.name];
        if (p) { const g = o.geometry, n = g.getAttribute('position').count, a = new Float32Array(n * 2); for (let i = 0; i < n; i++) { a[i * 2] = Z[p[0]]; a[i * 2 + 1] = C[p[1]]; } g.setAttribute('zc', new THREE.BufferAttribute(a, 2)); if (g.getAttribute('color')) g.deleteAttribute('color'); if (g.getAttribute('vcol')) g.deleteAttribute('vcol'); }
        o.material = !p && o.material === this.bodyMat ? this.luBody : this.luLine;
      });
      this.lu[k] = r; this.luBob.add(r);
    }
    this.scene.add(this.luFig);
    this.soloRhythm = this.rhythm; this.baseDur = this.duration; this.plans = { naiwa: this.plan('naiwa'), lutong: this.plan('lutong') };
    this.info.duo = { naiwa: this.plans.naiwa.T, lutong: this.plans.lutong.T };
    this.resize(true); this.setVisible(true, true);
    for (const o of ['lutong', 'naiwa']) { this.setOrder(o); for (const p of this.T.seq) this.draw(p.t + 0.2); }   // 预热
    this.setVisible(false);
    return this.info;
  }

  plan(order) {
    const D = this.baseDur, d = DUO, T = { order }, f = (v) => +v.toFixed(3);
    if (order === 'naiwa') { T.tN = 0; T.tS = f(D * d.stareAt); T.tP = f(T.tS + d.stare); T.tR = f(T.tP + d.held); T.tD = f(T.tR + d.solo); T.seq = [['naiwa', T.tN], ['stare', T.tS], ['held', T.tP], ['solo', T.tR], ['duo', T.tD]]; }
    else { T.tP = 0; T.tR = f(d.held); T.tN = f(T.tR + d.solo); T.tD = f(T.tN + d.join); T.seq = [['held', 0], ['solo', T.tR], ['naiwa', T.tN], ['duo', T.tD]]; }
    T.seq = T.seq.map(([k, t]) => ({ k, t })); T.end = f(Math.max(T.tD + d.both, T.tN + D));
    const from = D * d.loopFrom, passes = [{ at: T.tN, off: 0, len: Math.min(D, T.end - T.tN) }];
    for (let at = T.tN + D; at < T.end - 0.05; at += D - from) passes.push({ at, off: from, len: Math.min(D - from, T.end - at) });
    const nHa = [], nLets = [];
    for (const p of passes) for (const h of this.soloRhythm) if (h.t >= p.off && h.t < p.off + p.len) nHa.push({ t: p.at + h.t - p.off, a: h.a, hold: h.hold });
    for (const h of nHa) { nLets.push({ t: h.t, a: h.a, ch: L.char }); if (h.hold) for (let u = h.t + L.howl.charEvery; u < h.t + h.hold - 0.1; u += L.howl.charEvery) nLets.push({ t: u, a: h.a, ch: L.howl.char }); }
    const lHa = lutongHa(T.end - T.tR), lLets = [{ t: T.tP, a: 1, ch: '噗' }, ...lHa.filter((h) => h.i % 2 === 0).map((h) => ({ t: T.tR + h.t, a: h.a, ch: h.t < 1.6 ? '嘿' : '哈' }))];
    return { T, passes, nHa, nLets, lHa, lLets };
  }
  setOrder(order) { const p = this.plans[order] || this.plans.naiwa; Object.assign(this, p); this.rhythm = this.nHa; this.duration = this.T.end; }

  phase(t) { let r = this.T.seq[0]; for (const p of this.T.seq) if (t >= p.t) r = p; return r; }
  shotStart(i) { if (!this.T) return super.shotStart(i); return this.T.tN + (i === 0 ? 0 : this.P.shots[i].from * this.baseDur); }
  shotAt(t) { if (!this.T) return super.shotAt(t); return this.phase(t).k === 'naiwa' && t >= this.shotStart(1) ? 1 : 0; }

  pose(t) {
    super.pose(t);
    if (!this.T) return;
    const T = this.T, { k: ph, t: st } = this.phase(t), S = DUO.shots[ph], duo = ph === 'duo';
    this.fig.visible = duo || ph === 'naiwa'; this.luFig.visible = ph !== 'naiwa';
    this.fig.position.x = duo ? DUO.gap : 0; this.fig.rotation.y = duo ? -0.5 : this.P.figureRy || 0;
    this.luFig.position.x = duo ? -DUO.gap : 0; this.luFig.rotation.y = duo ? -0.42 : ph === 'stare' ? 0.45 : 0;
    // 路通：愣 = 不动；憋 = 小而快的抖，越抖越厉害；放开 = 每一声弹一下
    const u = t - T.tR; let sq = 0, back = 0, roll = 0, last = -1;
    for (let i = 0; i < this.lHa.length; i++) {
      const tau = u - this.lHa[i].t; if (tau < 0) break;
      last = i; if (tau > 1) continue;
      const a = this.lHa[i].a, g = (tau / 0.04) * Math.exp(1 - tau / 0.04);
      sq += a * Math.exp(-tau * 16) * Math.sin(2 * Math.PI * 7 * tau); back += a * g; roll += a * g * (i % 2 ? 1 : -1);
    }
    const held = ph === 'held' ? clamp((t - T.tP) / DUO.held, 0, 1) : 0, sh = held * Math.sin(t * 2 * Math.PI * 15), k = ph === 'stare' ? 0 : 1;
    this.luBob.scale.set(1 + 0.02 * sq * k, 1 - 0.05 * sq * k + 0.012 * sh, 1 + 0.02 * sq * k);
    this.luBob.rotation.set(-0.02 * back * k, 0, (0.02 * roll + 0.02 * sh) * k);
    this.luBob.position.set(0.008 * sh, 0.012 * back * k, 0);
    this.luBend.value.z = k * (0.05 * back + 0.02 * held);
    this.luLook = ph === 'stare' ? 'calm' : ph === 'held' ? 'closed' : last >= 0 && u - this.lHa[last].t < 0.07 ? 'wide' : 'mid';
    for (const n in this.lu) this.lu[n].visible = n === this.luLook;
    if (!S) return;
    const w = clamp((t - st) / 0.16, 0, 1), k2 = ph === 'held' ? lerp(1, 0.9, held) : ph === 'stare' ? 1 : lerp(1.35, 1, 1 - Math.pow(1 - w, 3));
    this.camera.fov = S.fov * k2; this.camera.position.fromArray(S.pos); this.camera.up.set(0, 1, 0);
    this.camera.lookAt(new THREE.Vector3().fromArray(S.look)); this.camera.updateProjectionMatrix();
  }

  // 脸的圈：爆炸框、集中线对准它，字绕开；两个人同框时圈住两张脸
  face() {
    const ph = this.T ? this.phase(this.tDraw).k : 'naiwa';
    if (ph === 'naiwa') return super.face();
    this.scene.updateMatrixWorld();
    const proj = (bob, bend, v) => { const p = bob.localToWorld(LC.bendPoint(v, bend.value)), q = p.clone().project(this.camera), s = p.clone().add(new THREE.Vector3(this.P.faceR, 0, 0).applyQuaternion(this.camera.quaternion)).project(this.camera); return { x: (q.x * 0.5 + 0.5) * this.W, y: (0.5 - q.y * 0.5) * this.H, r: Math.hypot((s.x - q.x) * 0.5 * this.W, (s.y - q.y) * 0.5 * this.H), hands: null }; };
    const c = new THREE.Vector3().fromArray(this.P.faceCentre), lu = proj(this.luBob, this.luBend, ph === 'stare' ? new THREE.Vector3(0, 0.84, 0.1) : c);
    if (ph !== 'duo') return lu;
    const n = proj(this.bob, this.uBend, c);
    return { x: (n.x + lu.x) / 2, y: (n.y + lu.y) / 2, r: Math.abs(n.x - lu.x) / 2 + Math.max(n.r, lu.r), hands: null };
  }

  draw(t) { this.tDraw = t; super.draw(t); }
  quiet() { return this.T && QUIET[this.phase(this.tDraw).k]; }
  burst(f, b, c, s) { if (!this.quiet()) super.burst(f, b, c, s); }
  focusLines(f, b, c, s) { if (!this.quiet()) super.focusLines(f, b, c, s); }

  letters(t, f, batch, col, sc) {
    if (!this.T) { super.letters(t, f, batch, col, sc); return; }
    const ph = this.phase(t).k;
    if (ph === 'duo') { this.side(this.nLets, t, true, batch, col, sc); this.side(this.lLets, t, false, batch, col, sc); return; }
    if (ph === 'stare') { this.off(t, batch, col, sc); return; }
    const keep = this.lets; this.lets = ph === 'naiwa' ? this.nLets : this.lLets;
    super.letters(t, f, batch, col, sc); this.lets = keep;
  }
  word(ch, x, y, px, rot, fill, col) {
    const g = this.g; g.save(); g.translate(x, y); g.rotate(rot);
    g.font = '900 ' + Math.round(px) + 'px ' + FONT; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.lineWidth = Math.max(4, px * L.outline); g.strokeStyle = col.ink;
    g.strokeText(ch, px * 0.05, px * 0.06); g.strokeText(ch, 0, 0); g.fillStyle = fill; g.fillText(ch, 0, 0); g.restore();
  }
  // 愣着：奶蛙在画外笑，字只从右边露出来
  off(t, batch, col, sc) {
    this.nLets.filter((h) => h.t <= t).slice(-2).forEach((h, i) => this.word(h.ch, this.W * 0.94, this.H * (0.33 + 0.34 * i), 86 * sc, 0.2 - 0.3 * i, i % 2 ? col.acc : col.paper, col));
  }
  // 同框：奶蛙的字在右边三个位置，路通的在左边三个位置，轮流蹦
  side(list, t, right, batch, col, sc) {
    const slots = [[0.11, 0.3, -0.2], [0.09, 0.62, 0.15], [0.08, 0.89, -0.1]], got = list.filter((h) => h.t <= t), base = got.length - Math.min(3, got.length);
    got.slice(base).forEach((h, j) => {
      const i = base + j, s = slots[i % 3], ps = lerp(L.popFrom, 1, clamp((t - h.t) / L.popTime, 0, 1)), jx = (hash(batch, i) * 2 - 1) * L.jitter * sc;
      this.word(h.ch, (right ? 1 - s[0] : s[0]) * this.W + jx, s[1] * this.H, 140 * sc * (0.85 + 0.15 * h.a) * ps, (right ? -1 : 1) * s[2], i % 2 ? col.acc : col.paper, col);
    });
  }

  // ---- 声音：奶蛙的录音（或占位合成）按 passes 接着放；路通的合成笑从 tP 起 ----
  startSound() {
    const o = this.opts.audio, T = this.T; if (o === false) return;
    const a = typeof o === 'function' ? o() : o; let ctx = a && a.ctx, dest = a && a.dest;
    if (!ctx) { if (!this.ownCtx) { try { this.ownCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; } } ctx = this.ownCtx; dest = ctx.destination; if (ctx.state === 'suspended') ctx.resume(); }
    try { const t0 = ctx.currentTime + 0.02, g = ctx.createGain(); g.connect(dest || ctx.destination); this.snd = { ctx, g, t0, nodes: this.schedule(ctx, g, t0) }; }
    catch (e) { console.warn('双人大笑：出声失败 ' + e.message); this.snd = null; }
  }
  // 把整段排进 ctx（离线渲染存 WAV 也用它）
  schedule(ctx, g, t0, only) {
    const T = this.T, nodes = [], v = this.buf ? L.audio.vol : 1, ng = ctx.createGain(); ng.connect(g);
    ng.gain.setValueAtTime(v, t0);
    if (T.order === 'naiwa') { ng.gain.setValueAtTime(v, t0 + T.tP); ng.gain.linearRampToValueAtTime(v * 0.6, t0 + T.tP + 0.2); ng.gain.setValueAtTime(v * 0.6, t0 + T.tD); ng.gain.linearRampToValueAtTime(v * 0.95, t0 + T.tD + 0.2); }   // 路通跟上的时候奶蛙让一点
    if (only !== 'lutong') for (const p of this.passes) {
      if (this.buf) { const s = ctx.createBufferSource(); s.buffer = this.buf; s.connect(ng); s.start(t0 + p.at, this.trim[0] + p.off, p.len); nodes.push(s); }
      else { const pg = ctx.createGain(); pg.connect(ng); pg.gain.setValueAtTime(p.off ? 0 : 1, t0); pg.gain.setValueAtTime(1, t0 + p.at); pg.gain.setValueAtTime(0, t0 + p.at + p.len); nodes.push(...LC.synthLaugh(ctx, pg, t0 + Math.max(0, p.at - p.off))); }
    }
    if (only !== 'naiwa') nodes.push(...synthLutong(ctx, g, t0 + T.tP, T.tR - T.tP, this.lHa));
    return nodes;
  }
}
