// 多人：超车嘲讽的画面和声音（判断在 taunt.js，只看定下来的状态）。
//   超车的人：自己的驾驶室小窗（右下角）里奶蛙朝被超的那一侧转头看一眼，然后大笑；小窗上面出一个小标「超过 乙」。
//   被超的人：从超车的人那一侧滑进来一个对方的驾驶室小窗（小一号，对方座位颜色的边 + 名字），里面对方的奶蛙朝画面中间转头、大笑，放完滑走。
//             自己的奶蛙照旧面无表情。同一时刻最多一个别人的小窗：排队，等了超过 STALE 秒的丢掉。
//   第三个人：不弹窗，提示那一行出「甲 超过了 乙」。
//   声音：被超的人听到笑声录音的开头一小段（比单人轻），超车的人自己也听到（更轻）；全局 3 秒内最多响一次。没有录音文件就不出声。
//   大厅里的「嘲讽：开 / 关」只管自己看不看别人的小窗（和它的声音）；自己的奶蛙照样会笑别人。
import { MiniCab } from './minicab.js';
import { WHY_OF } from './taunt.js';
import { LAUGH } from '../../laughconfig.js';
import { fetchBytes } from '../../loader.js';   // MP8

export const TAUNT_UI = {
  laughPass: 1.2,        // 超车：笑多久（秒）
  laughGloat: 2.0,       // 路过倒霉的人：笑多久
  stale: 1.5,            // 排队等了这么久还没轮到的丢掉（秒，墙钟）
  slide: 0.22,           // 别人的小窗滑进 / 滑出用多久（和 mp.css 的 transition 一样）
  tagSec: 2.2,           // 自己小窗上的小标留多久
  sound: { victim: 0.32, own: 0.16, gapSec: 3, fade: 0.15 },   // 音量（单人大笑是 0.9）、全局最少隔几秒、结尾淡出
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const PREF = 'naiwa.mp.taunt';

export function tauntEnabled() { try { return localStorage.getItem(PREF) !== 'off'; } catch (e) { return true; } }
export function setTauntEnabled(on) { try { localStorage.setItem(PREF, on ? 'on' : 'off'); } catch (e) { /* 存不了就只管这一次 */ } }

// MP8：笑声录音的字节先下好（页面一打开就下，算进载入画面）；解码要等第一次按键（浏览器规定），解码时用这份字节。
// 按 LAUGH.audio.names 的顺序找第一个有的格式（拷了 laugh.ogg 的包只发一个请求）。没有录音 → null（不出声）
let laughP = null;
export function prefetchLaugh() {
  return (laughP ??= (async () => {
    for (const n of LAUGH.audio.names) {
      try { const b = await fetchBytes(LAUGH.audio.dir + n, { optional: true }); if (b) return { name: n, bytes: b }; } catch (e) { /* 取不到：loader.js 已经重试过、提示过，换下一个格式 */ }
    }
    return null;
  })());
}

// ---- 声音：笑声录音的开头一小段 ----
class LaughSound {
  // out()：声音那边的 { ctx, dest }（sound.js：同一个 AudioContext、同一条总线，M 管得到；还没建就 null，这里不建）
  constructor(out) { this.out = out; this.ctx = null; this.buf = undefined; this.last = -1e9; this.played = 0; this.skipped = 0; }
  wake() {
    try {
      const o = this.out ? this.out() : null; if (!o) return;
      this.ctx = o.ctx; this.dest = o.dest;
      if (this.buf === undefined) this.load();
    } catch (e) { this.ctx = null; }
  }
  async load() {
    this.buf = null;
    const got = await prefetchLaugh();   // MP8：字节在载入画面期间就下好了（loader.js：失败重试；404 = 没有这个格式，换下一个）
    if (!got) return;
    try { this.buf = await this.ctx.decodeAudioData(got.bytes.slice(0)); this.name = got.name; } catch (e) { /* 解不了就不出声 */ }
  }
  play(vol, dur) {
    const now = performance.now() / 1000;
    if (now - this.last < TAUNT_UI.sound.gapSec) { this.skipped++; return false; }
    this.wake();
    if (!this.ctx || !this.buf) return false;
    this.last = now; this.played++;
    try {
      const c = this.ctx, s = c.createBufferSource(), g = c.createGain(), t0 = c.currentTime, f = TAUNT_UI.sound.fade;
      const st = LAUGH.audio.start || 0, len = Math.min(dur, this.buf.duration - st);
      s.buffer = this.buf; s.connect(g); g.connect(this.dest);
      g.gain.setValueAtTime(vol, t0); g.gain.setValueAtTime(vol, t0 + Math.max(0, len - f)); g.gain.linearRampToValueAtTime(0.0001, t0 + len);
      s.start(t0, st, len + 0.02);
    } catch (e) { /* 出不了声就算了 */ }
    return true;
  }
}

export class TauntUI {
  // root：一个空 div（和 #mphud 一样按 --ui 缩放，见 mp.css 的 #taunt）
  constructor(root, out) {
    this.root = root;
    root.innerHTML = `<div class="tn-own"><div class="tn-cab"></div><div class="tn-tag"></div></div>
      <div class="tn-pop"><div class="tn-cab"></div><div class="tn-name"></div></div>`;
    this.ownEl = root.querySelector('.tn-own'); this.tagEl = root.querySelector('.tn-tag');
    this.popEl = root.querySelector('.tn-pop'); this.nameEl = root.querySelector('.tn-name');
    this.own = new MiniCab(this.ownEl.querySelector('.tn-cab'));
    this.pop = new MiniCab(this.popEl.querySelector('.tn-cab'), { idleFps: 0 });
    this.sound = new LaughSound(out);
    this.enabled = tauntEnabled();
    this.loaded = Promise.all([this.own.loaded, this.pop.loaded]);
  }

  // 每局开始：我的座位、名字、座位颜色
  begin({ seat, names, seatHex, looks = [] }) {
    this.looks = looks; this.own.setLook(looks[seat], true);   // 饰品
    this.seat = seat; this.names = names; this.seatHex = seatHex;
    this.ownEl.style.setProperty('--c', seatHex(seat));
    this.own.setSeat(seatHex(seat));
    this.q = []; this.cur = null; this.ownQ = null; this.tagT = 0; this.popT = 0;
    this.popEl.className = 'tn-pop'; this.tagEl.style.display = 'none';
    this.log = { list: [], popups: [], own: [], news: 0, dropped: 0, sound: null };
    this.wall = 0;
  }

  // 定下来的嘲讽（taunt.js 的清单项）。quiet = 正在追上大家（刷新回来 / 落后很多）：照样记，不演
  // 返回给提示那一行的字（第三个人看到的；关了嘲讽时被超的人也看到一行），没有就 null
  add(e, quiet) {
    const nm = this.names, gloat = e.kind === 'gloat';
    this.log.list.push({ k: e.k, t: e.t, a: e.a, b: e.b, kind: e.kind, why: e.why, side: e.side });
    if (quiet) return null;
    const laugh = gloat ? TAUNT_UI.laughGloat : TAUNT_UI.laughPass;
    if (e.a === this.seat) {
      // 我超的：自己的小窗里笑。正在笑的时候又超了一个：排一个，轮到时太旧就丢
      const job = { e, laugh, at: this.wall, turn: e.side < 0 ? -1 : 1 };   // 我在他左边（side −1）→ 他在我右边 → 头往右转（−1）
      if (this.own.playing) this.ownQ = job; else this.ownPlay(job);
      return null;
    }
    if (e.b === this.seat) {
      if (!this.enabled) return { s: e.a, text: nm[e.a] + (gloat ? ' 笑着开过了' + WHY_OF[e.why] + '的你' : ' 超过了你') };
      this.q.push({ e, laugh, at: this.wall });
      return null;
    }
    this.log.news++;
    return { s: e.a, text: gloat ? nm[e.a] + ' 笑着开过了' + WHY_OF[e.why] + '的 ' + nm[e.b] : nm[e.a] + ' 超过了 ' + nm[e.b] };
  }

  ownPlay(job) {
    const e = job.e;
    this.own.play({ laugh: job.laugh, turn: job.turn });
    this.tagEl.textContent = e.kind === 'gloat' ? '路过' + WHY_OF[e.why] + '的 ' + this.names[e.b] : '超过 ' + this.names[e.b];
    this.tagEl.style.display = 'block'; this.tagT = TAUNT_UI.tagSec;
    const snd = this.sound.play(TAUNT_UI.sound.own, job.laugh + 0.1);
    this.log.own.push({ k: e.k, b: e.b, wall: +this.wall.toFixed(2), sound: snd });
  }

  popPlay(job) {
    const e = job.e, s = e.a, hex = this.seatHex(s);
    const right = e.side >= 0;   // 超我的人在我右边（或同一道）→ 从右边滑进来
    this.pop.setSeat(hex); const worn = this.pop.setLook(this.looks[s], true);   // 饰品
    this.popEl.style.setProperty('--c', hex);
    this.popEl.className = 'tn-pop ' + (right ? 'r' : 'l');
    this.nameEl.innerHTML = `<b>${esc(this.names[s])}</b>${e.kind === 'gloat' ? '笑你' + WHY_OF[e.why] : '超过了你'}`;
    void this.popEl.offsetWidth;   // 先按「在屏幕外」排一次版，再加 on，才有滑进来的过渡
    this.popEl.classList.add('on');
    this.pop.resize();
    this.pop.play({ laugh: job.laugh, turn: right ? -1 : 1 });   // 朝画面中间（朝我）转头：从右边进来就往画面左边转
    this.cur = job; this.popT = 0;
    const snd = this.sound.play(TAUNT_UI.sound.victim, job.laugh + 0.1);
    this.log.popups.push({ k: e.k, a: s, wall: +this.wall.toFixed(2), waited: +(this.wall - job.at).toFixed(2), sound: snd });
    const rec = this.log.popups[this.log.popups.length - 1]; worn.then(() => { rec.look = this.pop.worn; });   // 饰品：测试核对用
  }

  // 每帧：dt 秒（暂停时 0）；G = 现在的世界（小窗读车的状态做小动作）
  frame(dt, G) {
    this.wall += dt;
    if (this.sound.buf === undefined) this.sound.wake();   // 声音一建好就解码
    const S = TAUNT_UI;
    if (this.tagT > 0) { this.tagT -= dt; if (this.tagT <= 0) this.tagEl.style.display = 'none'; }
    if (!this.own.playing && this.ownQ) { const j = this.ownQ; this.ownQ = null; if (this.wall - j.at <= S.stale) this.ownPlay(j); else this.log.dropped++; }
    // 别人的小窗：放完 → 滑出 → 下一个
    if (this.cur) {
      this.popT += dt;
      if (!this.pop.playing && this.popEl.classList.contains('on')) this.popEl.classList.remove('on');
      if (!this.pop.playing && this.popT >= this.pop.duration + S.slide) { this.cur = null; this.popEl.className = 'tn-pop'; }
    }
    if (!this.cur && this.q.length) {
      while (this.q.length && this.wall - this.q[0].at > S.stale) { this.q.shift(); this.log.dropped++; }
      if (this.q.length) this.popPlay(this.q.shift());
    }
    this.own.frame(dt, G.cars[this.seat]);
    if (this.cur) this.pop.frame(dt, G.cars[this.cur.e.a]);
  }

  setEnabled(on) { this.enabled = on; setTauntEnabled(on); if (!on) { this.q = []; } }
  show(on) { this.root.style.display = on ? '' : 'none'; if (!on) { this.own.w = 0; this.pop.w = 0; } }
}
