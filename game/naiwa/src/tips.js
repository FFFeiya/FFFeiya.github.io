// 说明框（D9a）：画面右下角一次一条【标题】+ 一两句话，其余排队；标了 slow 的出现时游戏放慢一下。
// 只看不改：听事件流、读 game.G，从不改规则状态。条目和可调值在 tipsconfig.js（加一条说明框只改那个文件）。
//
// 用法（main.js）：
//   const tips = new Tips(hudRoot, game, view);  tips.slowOK = false（测试模式不放慢）
//   每帧：const k = tips.scale(真实dt)  →  game.advance(dt * k)   （放慢 = 每帧少推进几步模拟；每一步本身、输入按第几步记录都不变）
//   hud.tips = tips（hud.update 里调 tips.render()）；story.tips = tips（剧情层调 tips.fire('cue.xxx')）
//   重开：tips.reset()
// 时间：显示多久按模拟秒算（快进截图时也对得上）；放慢的长短按真实秒算。
import { Events } from './events.js';
import { TIPS, TIPS_CFG, SLOW } from './tipsconfig.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// D9b：正文排版：「按住 W」「按 A（或 ←）」这种按键说明不在中间断行；箭头单独放大（17 像素的正文里「←」太小）
const fmt = (s) => esc(s)
  .replace(/按住? ?[A-Z](（或 [←→]）)?|往[左右]（[A-Z]）/g, (m) => `<span class="nw">${m}</span>`)
  .replace(/[←→]/g, (m) => `<span class="ar">${m}</span>`);
const keyOf = (e) => (e.kind === 'beat' ? 'beat.' + e.id + '.' + e.what : e.kind);
const ons = (tip) => [].concat(tip.on || []);

export class Tips {
  constructor(root, game, view) {
    this.game = game; this.view = view;
    this.el = document.createElement('div'); this.el.id = 'tips';
    this.el.innerHTML = '<div class="tip" data-k="box"><div class="tip-h"></div><div class="tip-b"></div><i class="tip-bar"></i></div><div class="tip-mark">警车<i></i></div>';
    root.appendChild(this.el);
    this.box = this.el.querySelector('.tip'); this.hEl = this.box.children[0]; this.bEl = this.box.children[1]; this.barEl = this.box.children[2];
    this.markEl = this.el.querySelector('.tip-mark');
    this.slowOK = true;
    this.off = false;     // D9b：true = 全部不出（URL tips=0）
    this.prefs = null;    // D9b：prefs.js（main.js 放进来）：标了 once 的条目每个浏览器只出一次，看过的 id 记在这里
    this.ui = 1;          // D9b：界面放大倍数（main.js 设；#hud 是按 1/ui 排版再放大的，跟投影走的标记要除回去）
    this.log = [];        // 本局出过的说明框（测试日志）：{ t, id, why: shown / until / preempt / done }
    Events.on('*', (e) => {
      if (e.kind === 'state' && e.to === 'countdown') this.reset();
      if (e.src === 'story' && e.kind !== 'cue') return;
      this.fire(keyOf(e), e);
    });
    this.reset();
  }

  reset() {
    this.cur = null; this.queue = []; this.used = new Set(); this.lastEnd = -99; this.now = 0;
    this.slowReq = false; this.slowT = -1; this.log = []; this.shownKey = '';
    this.seen = this.prefs ? this.prefs.tipsSeen() : new Set();   // D9b：这个浏览器看过的（只管标了 once 的）
  }

  // 一个触发键发生了：先收掉 until 里有它的，再把 on 里有它的放进队列
  fire(key, e = {}) {
    if (this.off) return;
    if (this.cur && (this.cur.tip.until || []).includes(key)) this.end('until');
    this.queue = this.queue.filter((q) => !(q.tip.until || []).includes(key));
    for (const tip of TIPS) {
      if (this.used.has(tip.id) || !ons(tip).includes(key)) continue;
      if (TIPS_CFG.oncePerBrowser && tip.once && this.prefs && this.seen.has(tip.id)) continue;   // D9b：后半程的，这个浏览器看过了（TIPS_CFG.oncePerBrowser 关着时不管，重玩照样出）
      if (tip.unless && tip.unless.some((id) => this.used.has(id))) continue;          // D9b：这一局已经出过意思一样的那条
      let ok = true;
      try { ok = !tip.test || tip.test(e, this); } catch (err) { console.error(err); ok = false; }
      if (!ok) continue;
      this.used.add(tip.id);
      const item = { tip, asked: this.now, prio: tip.prio || 1, e };
      if (this.cur && tip.preempt && item.prio > this.cur.prio) {   // 顶掉正在显示的；它才出来没多久的话放回队列，等会儿再出
        const old = this.cur, shown = this.now - old.at;
        this.end('preempt');
        if (shown < TIPS_CFG.requeueBelow) { old.asked = this.now; this.queue.push(old); }
        this.start(item);
      }
      else this.queue.push(item);
    }
    this.pump();
  }

  start(item) {
    item.at = this.now; item.until = this.now + (item.tip.dur || TIPS_CFG.dur);
    this.cur = item;
    if (item.tip.slow) this.slowReq = true;
    this.log.push({ t: +this.now.toFixed(2), id: item.tip.id, why: 'shown' });
  }
  end(why) {
    if (!this.cur) return;
    this.log.push({ t: +this.now.toFixed(2), id: this.cur.tip.id, why });
    // D9b：标了 once 的，收掉时才记「这个浏览器看过了」；刚出来就被顶掉、放回队列的不算（之后排队作废的话下次还会出）
    const c = this.cur, requeued = why === 'preempt' && this.now - c.at < TIPS_CFG.requeueBelow;
    if (c.tip.once && this.prefs && !requeued) { this.seen.add(c.tip.id); this.prefs.addTipSeen(c.tip.id); }
    this.cur = null; this.lastEnd = this.now;
  }
  pump() {
    const t = this.now;
    if (this.cur && t >= this.cur.until) this.end('done');
    // 排队太久作废。D9b：标了 once 的（后半程）作废后可以在下一次触发时再排（比如第一次导航播报正好撞上转折点那条），没出过就不算看过
    this.queue = this.queue.filter((q) => {
      if (t - q.asked <= (q.tip.keep || TIPS_CFG.keep)) return true;
      if (q.tip.once) { this.used.delete(q.tip.id); this.log.push({ t: +t.toFixed(2), id: q.tip.id, why: 'expired' }); }
      return false;
    });
    if (!this.cur && this.queue.length && t - this.lastEnd >= TIPS_CFG.gap) {
      let bi = 0;
      for (let i = 1; i < this.queue.length; i++) if (this.queue[i].prio > this.queue[bi].prio) bi = i;
      this.start(this.queue.splice(bi, 1)[0]);
    }
  }

  // 每个模拟步（story.js 的 observe 里调）
  tick(t) { this.now = t; this.pump(); }

  // 每帧（真实秒）：返回这一帧模拟推进的倍数
  scale(dt) {
    if (this.slowReq) { this.slowReq = false; if (this.slowOK) this.slowT = 0; }
    if (this.slowT < 0) return 1;
    const s = this.slowT, S = SLOW;
    this.slowT += dt;
    let k;
    if (s < S.down) k = 1 + (S.scale - 1) * (s / S.down);
    else if (s < S.hold) k = S.scale;
    else if (s < S.hold + S.up) { const u = (s - S.hold) / S.up; k = S.scale + (1 - S.scale) * u * u * (3 - 2 * u); }
    else { k = 1; this.slowT = -1; }
    if (k < 1) this.slowN = (this.slowN || 0) + 1;   // 测试日志：放慢了几帧
    return k;
  }
  get slowing() { return this.slowT >= 0; }

  // 画（hud.update 里调；s = game.snapshot()）
  render(s) {
    const g = this.game, live = s && (s.state === 'driving' || s.state === 'countdown');
    const c = live ? this.cur : null;
    const key = c ? c.tip.id : '';
    if (key !== this.shownKey) {
      this.shownKey = key;
      if (c) {
        this.hEl.textContent = '【' + c.tip.title + '】';
        this.bEl.innerHTML = fmt(c.tip.body);
        this.box.className = 'tip'; void this.box.offsetWidth; this.box.className = 'tip on' + (c.tip.slow ? ' slow' : '');
      } else this.box.className = 'tip';
    }
    if (c) this.barEl.style.width = Math.max(0, Math.min(100, 100 * (c.until - this.now) / (c.until - c.at))).toFixed(1) + '%';
    // 跟着警车走的标记（它在画面里很小）。默认标教学段那辆明停的；触发事件里带了 cop（警车编号）就标那一辆（D9b）
    let mk = false;
    if (c && c.tip.mark === 'cop' && g.G && this.view && this.view.project) {
      const id = c.e && typeof c.e.cop === 'number' ? c.e.cop : null;
      const u = id === null ? g.G.cops.find((o) => o.script) : g.G.cops.find((o) => o.id === id);
      if (u) {
        const P = this.view.project(u.z, u.x, 2.4), k = this.ui || 1;   // 投影是屏幕像素，#hud 放大了 k 倍
        if (P && P.visible) { mk = true; this.markEl.style.transform = `translate(${Math.round(P.x / k)}px, ${Math.round(P.y / k)}px) translate(-50%, calc(-100% - 14px))`; }
      }
    }
    this.markEl.style.display = mk ? 'block' : 'none';
  }
}
