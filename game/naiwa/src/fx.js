// 主画面的手感效果层（D5）：#fx 画布（在 3D 画面之上、对白 / HUD 之下），2D 画布画墨线效果。
// 只读：每个模拟步看一眼 G（game.observers，判断擦身而过），订阅事件（撞车、拍照），每帧按模拟时间画。
// 调参数、开关都在 fxconfig.js。镜头的抖 / 甩用 view.shake / view.whip（只动镜头）。
import { FX } from './fxconfig.js';
import { Events } from './events.js';

const C = CONFIG;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
// 确定的伪随机（不碰规则的随机数）：同一个模拟时间画出来一样
function hash(a, b = 0) { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }

export class Fx {
  constructor(canvas, view, game) {
    this.cv = canvas; this.g = canvas.getContext('2d'); this.view = view; this.game = game;
    const cs = getComputedStyle(document.documentElement);
    const v = (k, d) => (cs.getPropertyValue(k) || '').trim() || d;
    this.ink = v('--ink', '#15130f'); this.paper = v('--paper', '#f3eee2'); this.acc = v('--acc', '#f2c62e'); this.red = v('--red', '#d8352a');
    this.font = '"Microsoft YaHei UI", "Microsoft YaHei", DengXian, SimHei, sans-serif';
    this.stats = { crash: 0, near: 0, flash: 0, frames: 0 };
    this.reset();
    Events.on('crash', (e) => this.onCrash(e));
    Events.on('cam', (e) => this.onCam(e));
    Events.on('scrape', () => this.onHit(0, 1.0, '嘎——'));            // FIX7：窄处剐一下
    Events.on('copblock', (e) => this.onHit(e.z, 0.8, '咣！'));        // FIX7：零件挡住警车
    game.observers.push((G) => this.step(G));
    this.resize();
  }

  reset() { this.bursts = []; this.words = []; this.flashT = -99; this.near = new Map(); this.crossSeen = new Set(); this.oncSeen = new WeakSet(); this.nearT = -99; this.lastCrashT = -99; this.crashN = 0; }

  resize() {
    const w = this.cv.clientWidth || innerWidth, h = this.cv.clientHeight || innerHeight;
    if (this.cv.width !== w || this.cv.height !== h) { this.cv.width = w; this.cv.height = h; }
    this.W = w; this.H = h;
  }

  // ---- 事件 ----
  onCrash(e) {
    const G = this.game.G; if (!G || !FX.on || !FX.crash.on) return;
    const p = G.cars[0], F = FX.crash;
    this.lastCrashT = G.t;
    this.view.shake(F.shakeAmp, F.shakeDur);
    this.bursts.push({ t0: G.t, z: p.z + 2.3, x: p.x, h: 1.0, word: F.words[this.crashN % F.words.length], seed: this.crashN * 7 + 3 });
    this.crashN++; this.stats.crash++;
  }
  // FIX7：剐蹭 / 警车被绊住：一个爆炸框，z = 0 用玩家车头
  onHit(z, h, word) {
    const G = this.game.G; if (!G || !FX.on || !FX.crash.on) return;
    const p = G.cars[0];
    this.view.shake(FX.crash.shakeAmp * 0.6, FX.crash.shakeDur * 0.7);
    this.bursts.push({ t0: G.t, z: z || p.z + 2.3, x: p.x, h, word, seed: this.crashN * 7 + 5 });
    this.crashN++;
  }
  onCam(e) {
    const G = this.game.G; if (!G || !FX.on || !FX.camFlash.on || e.result !== 'caught') return;
    const p = G.cars[0];
    let cam = null; for (const c of G.W.cams) if (c.z <= p.z + 1 && (!cam || c.z > cam.z)) cam = c;
    this.flashT = G.t; this.stats.flash++;
    // 摄像头这时已经在车身后（画面边上，会被罚单单据挡住），字放在车前上方偏摄像头那一侧
    this.words.push({ t0: G.t, z: p.z + 9, x: p.x + 1.1, h: 3.6, text: FX.camFlash.word, px: FX.camFlash.fontPx, dur: FX.camFlash.dur, rot: -0.12, fill: this.paper });
  }

  // ---- 每个模拟步：擦身而过（只读） ----
  step(G) {
    if (!FX.on || !FX.nearMiss.on) return;
    const p = G.cars[0], N = FX.nearMiss, t = G.t;
    if (p.finished || p.out || p.v < N.minV || t - this.lastCrashT < 1) { this.near.clear(); return; }
    for (const o of G.traf) {   // 对向车：从前面到了身后，横向很近
      if (o.kind !== 'onc') continue;
      const dz = o.z - p.z, prev = this.near.get(o);
      if (Math.abs(dz) < 30) this.near.set(o, dz); else if (prev !== undefined) this.near.delete(o);
      // 同一辆车不重复算；整体至少隔 0.8 秒（堵车里对向车和自己贴着时，前后差会来回跳）
      if (prev !== undefined && prev > 0 && dz <= 0 && Math.abs(Drive.ox(o) - p.x) < N.oncLane && !this.oncSeen.has(o) && t - this.nearT > 0.8) { this.oncSeen.add(o); this.nearMiss(G, Drive.ox(o), o.z); }
    }
    for (const it of G.W.inters) {   // 路口横向车：车从自己前后几米内横穿
      if (Math.abs(it.z - p.z) > 20) continue;
      for (const cr of Drive.crossCars(it, t)) {
        const key = it.id * 100000 + cr.id;
        if (this.crossSeen.has(key)) continue;
        if (Math.abs(cr.zc - p.z) < N.crossZ && Math.abs(cr.x - p.x) < N.crossLane && t - this.nearT > 0.8) { this.crossSeen.add(key); this.nearMiss(G, cr.x, cr.zc); }
      }
    }
  }
  nearMiss(G, ox, oz) {
    const p = G.cars[0], N = FX.nearMiss;
    this.nearT = G.t;
    this.view.whip(ox < p.x ? -1 : 1, N.whipAmp, N.whipDur);
    this.words.push({ t0: G.t, z: oz, x: ox, h: 2.2, text: N.word, px: N.fontPx, dur: N.dur, rot: ox < p.x ? -0.22 : 0.22, fill: this.paper });
    this.stats.near++;
  }

  // ---- 每帧画 ----
  frame(G) {
    const g = this.g; this.resize();
    g.clearRect(0, 0, this.W, this.H);
    const st = this.game.state;
    if (!FX.on || !G || document.body.classList.contains('cards') || (st !== 'driving' && st !== 'countdown' && st !== 'arrived')) { this.visible = false; return; }
    this.visible = true; this.stats.frames++;
    const t = G.t, p = G.cars[0];
    if (FX.speedLines.on && st === 'driving' && !p.finished) this.speedLines(t, p);
    if (FX.smoke.on) this.smoke(t, p);
    if (FX.siren.on && !p.finished && !p.out) this.siren(t, p);
    this.bursts = this.bursts.filter((b) => t - b.t0 < FX.crash.dur && t >= b.t0);
    for (const b of this.bursts) this.burst(b, t);
    this.words = this.words.filter((w) => t - w.t0 < w.dur && t >= w.t0);
    for (const w of this.words) this.word(w, t);
    const F = FX.camFlash, ft = t - this.flashT;
    if (F.on && ft >= 0 && ft < F.hold + F.fade) {
      g.globalAlpha = F.white * (ft < F.hold ? 1 : 1 - (ft - F.hold) / F.fade);
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, this.W, this.H); g.globalAlpha = 1;
    }
  }

  speedLines(t, p) {
    const S = FX.speedLines, k = clamp((p.v - S.vStart) / (S.vFull - S.vStart), 0, 1);
    if (k <= 0) return;
    const n = Math.round(k * (S.base + S.perTier * Drive.heatTier(p)));
    const g = this.g, W = this.W, H = this.H, cx = W / 2, cy = H * S.focusY, rx = W * S.holeX, ry = H * S.holeY;
    const far = Math.hypot(W, H);
    const batch = Math.floor(t / S.refresh);
    g.fillStyle = this.ink;
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const a = (i + hash(batch, i)) / n * Math.PI * 2;   // 均匀分布再抖一下，不扎堆
      const ca = Math.cos(a), sa = Math.sin(a);
      const e = 1 / Math.sqrt((ca * ca) / (rx * rx) + (sa * sa) / (ry * ry));   // 椭圆边的半径
      const rIn = e * (1 + S.reach[0] + (S.reach[1] - S.reach[0]) * hash(batch, i + 999));
      let w = (S.width[0] + (S.width[1] - S.width[0]) * hash(batch, i + 555)) * (0.6 + 0.4 * k);
      const nx = -sa, ny = ca; w *= far / (H * 0.55);   // 换算到画面边上大约是 w 像素宽
      g.moveTo(cx + ca * rIn, cy + sa * rIn);
      g.lineTo(cx + ca * far + nx * w / 2, cy + sa * far + ny * w / 2);
      g.lineTo(cx + ca * far - nx * w / 2, cy + sa * far - ny * w / 2);
      g.closePath();
    }
    g.fill();
  }

  smoke(t, p) {
    if (p.home) return;   // FIX8：最后一拍开进院门，烟正好挡住院门和门口的人：不冒了
    const S = FX.smoke, lvl = Math.min(5, Drive.dmgLevel(p)), iv = S.interval[lvl];
    if (!iv) return;
    const pose = this.view.pose; if (!pose) return;
    const sc = this.H / 720, g = this.g;
    const base = this.view.projectW(pose.x, 1.25, pose.z + 1.3);   // 车头（发动机盖）上方
    if (!base.visible) return;
    const k1 = Math.floor((t - S.life) / iv), k2 = Math.floor(t / iv), puffs = [];
    for (let k = Math.max(0, k1); k <= k2; k++) {
      const age = (t - k * iv) / S.life; if (age < 0 || age >= 1) continue;
      const r = (S.r[0] + (S.r[1] - S.r[0]) * Math.sqrt(age)) * sc * (age > 0.8 ? (1 - age) / 0.2 : 1);
      const x = base.x + (hash(k, 1) - 0.5) * 30 * sc + (hash(k, 2) - 0.5) * 60 * sc * age;
      const y = base.y - S.rise * sc * age;
      puffs.push({ x, y, r, k });
    }
    if (!puffs.length) return;
    const blob = (pf, grow) => { g.moveTo(pf.x + pf.r + grow, pf.y); g.arc(pf.x, pf.y, pf.r + grow, 0, Math.PI * 2);
      const r2 = pf.r * 0.7; const ox = (hash(pf.k, 3) - 0.5) * pf.r * 1.2;
      g.moveTo(pf.x + ox + r2 + grow, pf.y - pf.r * 0.5); g.arc(pf.x + ox, pf.y - pf.r * 0.5, r2 + grow, 0, Math.PI * 2); };
    g.beginPath(); for (const pf of puffs) blob(pf, 2.5 * sc); g.fillStyle = this.ink; g.fill();   // 先画大一圈的墨 = 合起来的外轮廓
    g.beginPath(); for (const pf of puffs) blob(pf, 0); g.fillStyle = lvl >= 4 ? S.colorDark : S.color; g.fill();
  }

  siren(t, p) {
    const S = FX.siren, lights = p.chase || p.pull > 0, tail = !!p.tailBy;
    if (!lights && !tail) return;
    const g = this.g, W = this.W, H = this.H, bw = W * S.width;
    let a, swap;
    if (lights) { a = S.lightsAlpha; swap = Math.floor(t / S.swap) % 2; }
    else { a = S.tailAlpha * (0.5 + 0.5 * Math.sin(t * Math.PI * 2 * S.tailHz)); swap = Math.floor(t * S.tailHz) % 2; }
    const red = 'rgba(226,40,36,', blue = 'rgba(40,86,230,';
    const band = (x0, x1, col) => { const gr = g.createLinearGradient(x0, 0, x1, 0); gr.addColorStop(0, col + a + ')'); gr.addColorStop(1, col + '0)'); g.fillStyle = gr; g.fillRect(Math.min(x0, x1), 0, Math.abs(x1 - x0), H); };
    band(0, bw, swap ? blue : red);
    band(W, W - bw, swap ? red : blue);
  }

  // 接触点上的爆炸框：带尖角的星形（黄底墨边）+ 拟声字（白字墨边），开头弹一下
  burst(b, t) {
    const F = FX.crash, g = this.g, sc = this.H / 720, u = (t - b.t0) / F.dur;
    const P = this.view.project(b.z, b.x, b.h); if (!P.visible) return;
    const pop = u < 0.15 ? 0.55 + u / 0.15 * 0.6 : u < 0.3 ? 1.15 - (u - 0.15) / 0.15 * 0.15 : 1;
    const R = F.size * sc * pop, rot = (hash(b.seed, 9) - 0.5) * 0.6;
    g.save(); g.translate(P.x, P.y); g.rotate(rot);
    g.beginPath();
    for (let i = 0; i < F.spikes * 2; i++) {
      const a = i / (F.spikes * 2) * Math.PI * 2;
      const r = i % 2 === 0 ? R * (0.75 + 0.35 * hash(b.seed, i)) : R * (0.42 + 0.08 * hash(b.seed, i + 50));
      g.lineTo(Math.cos(a) * r * 1.25, Math.sin(a) * r * 0.85);
    }
    g.closePath();
    g.fillStyle = this.acc; g.fill(); g.lineWidth = 5 * sc; g.strokeStyle = this.ink; g.lineJoin = 'miter'; g.stroke();
    this.letter(b.word, F.fontPx * sc * pop, this.paper, 0);
    g.restore();
  }

  word(w, t) {
    const P = this.view.project(w.z, w.x, w.h); if (!P.visible) return;
    const u = (t - w.t0) / w.dur, sc = this.H / 720, g = this.g;
    g.save(); g.translate(P.x, P.y - 20 * sc * u); g.rotate(w.rot);
    this.letter(w.text, w.px * sc * (u < 0.12 ? 0.6 + u / 0.12 * 0.4 : 1), w.fill, 0);
    g.restore();
  }

  // 手写感的粗字：墨边描粗 + 填色，每个字自己歪一点
  letter(text, px, fill, y) {
    const g = this.g, chars = [...text];
    g.font = '900 ' + Math.round(px) + 'px ' + this.font; g.textAlign = 'center'; g.textBaseline = 'middle';
    const ws = chars.map((c) => g.measureText(c).width * 0.92), tot = ws.reduce((s, x) => s + x, 0);
    let x = -tot / 2;
    chars.forEach((c, i) => {
      const cx = x + ws[i] / 2; x += ws[i];
      g.save(); g.translate(cx, y + (i % 2 ? px * 0.06 : -px * 0.04)); g.rotate((i % 2 ? 0.1 : -0.08));
      g.lineJoin = 'round'; g.lineWidth = Math.max(4, px * 0.2); g.strokeStyle = this.ink; g.strokeText(c, 0, 0);
      g.fillStyle = fill; g.fillText(c, 0, 0);
      g.restore();
    });
  }
}
