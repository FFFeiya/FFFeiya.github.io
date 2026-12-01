// 对白系统：一个气泡（说话人 + 一句话）、带优先级和冷却的队列、按触发随机选句。
// 只看不改：不碰模拟状态，也不用模拟的随机数（自己的 mulberry32，种子在 storyconfig.js）。
// 时间用调用方给的时钟（开车时是模拟秒），所以快进截图时对白也对得上。
//
// 用法（从代码里播一句）：
//   dlg.say({ who: '路通', text: '……', prio: STORY.prio.normal, dur: 2 })   // 直接说一句
//   dlg.bark('crash')                                                    // 按触发名从 lines.js 里随机挑一句（带冷却）
//   dlg.bark('ticket', { pts: 2 })                                       // 带变量
//   dlg.tick(时钟秒)  每个模拟步调用；dlg.render(时钟秒) 每帧调用
//   dlg.onLine((line, 'start' | 'end') => ...)                          // 开始 / 结束一句时回调（表情用）
//   dlg.note({ who, text, tag })                                         // D7：只记日志不出气泡（进段时导航那句）
// 布局：左下角 #cockpit 是给角色小窗留的框（宽 26%，16:9），气泡贴在它正上方。
import { STORY } from './storyconfig.js';
import { BARKS, SPEAKERS } from './lines.js';

const CN = '零一二三四五六七八九';
// 0~199 的整数 → 汉字（2 读「两」只用于量词前，由调用方决定）
export function cnNum(n, liang = false) {
  n = Math.round(n);
  if (n === 2 && liang) return '两';
  if (n < 10) return CN[n];
  if (n < 20) return '十' + (n % 10 ? CN[n % 10] : '');
  if (n < 100) return CN[Math.floor(n / 10)] + '十' + (n % 10 ? CN[n % 10] : '');
  if (n < 200) { const r = n % 100; return '一百' + (!r ? '' : r < 10 ? '零' + CN[r] : r < 20 ? '一' + cnNum(r) : cnNum(r)); }   // D7：快速路限速一百（以前显示成「100」）
  return String(n);
}

function mulberry32(a) {
  return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

// 汉字个数（标点也算，只是粗略估计阅读量）
const len = (s) => [...s].length;

export class Dialogue {
  constructor(overlay) {
    // 角色小窗占位框（另一个 agent 会在这里放 3D 小窗；id 不要改）
    this.cockpit = document.createElement('div');
    this.cockpit.id = 'cockpit';
    this.cockpit.innerHTML = '<div class="ph">角色小窗<br><small>#cockpit</small></div>';
    overlay.appendChild(this.cockpit);
    this.el = document.createElement('div');
    this.el.id = 'bubble';
    this.el.innerHTML = '<div class="who"></div><div class="say"></div>';
    this.whoEl = this.el.firstChild; this.sayEl = this.el.lastChild;
    overlay.appendChild(this.el);
    this.subs = [];
    // 数据检查：开车时的句子太长就在控制台提醒（不报错）
    for (const k in BARKS) for (const s of BARKS[k].lines) if (len(s.replace(/\{\w+\}/g, '六十')) > STORY.moveMaxChars) console.warn(`lines.js：「${s}」超过 ${STORY.moveMaxChars} 个字（开车时读不完）`);
    this.reset(0);
  }

  reset(seed) {
    this.rng = mulberry32((STORY.lineSeed ^ (seed || 0)) >>> 0);
    this.cur = null; this.queue = []; this.lastEnd = -99; this.lastAt = {}; this.lastPick = {}; this.used = {};
    this.log = [];   // 本局说过的话（测试时发到服务器日志）
    this.now = 0;
    this.hidden = false;
  }

  onLine(fn) { this.subs.push(fn); }
  fire(line, what) { for (const f of this.subs) { try { f(line, what); } catch (e) { console.error(e); } } }

  // 按触发名说一句。返回说的那句（进了气泡或队列），没说返回 null
  bark(trigger, vars = {}, opt = {}) {
    const def = BARKS[trigger]; if (!def || !def.lines.length) return null;
    const cd = STORY.cooldown[trigger] !== undefined ? STORY.cooldown[trigger] : STORY.defaultCooldown;
    const t = this.now;
    if (this.lastAt[trigger] !== undefined && t - this.lastAt[trigger] < cd) return null;
    let i = Math.floor(this.rng() * def.lines.length);
    if (def.lines.length > 1 && i === this.lastPick[trigger]) i = (i + 1) % def.lines.length;   // 不连着说同一句
    this.lastPick[trigger] = i; this.lastAt[trigger] = t;
    const text = def.lines[i].replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? vars[k] : m));
    return this.say(Object.assign({ who: SPEAKERS[def.who || 'lutong'], text, tag: trigger }, opt));
  }

  // 说一句。line: { who, text, prio, dur, tag, scream, type（逐字出现的速度，字/秒）, keep（排队能等多久）}
  // 返回实际放进气泡或队列的那句（新对象），没说返回 null
  say(line) {
    const t = this.now;
    const L = Object.assign({ who: SPEAKERS.lutong, prio: STORY.prio.normal, tag: '' }, line);
    if (L.dur === undefined) L.dur = STORY.barkDur + STORY.barkPerChar * Math.max(0, len(L.text) - 4);
    if (L.keep === undefined) L.keep = L.prio >= STORY.prio.important ? STORY.queueKeepImportant : STORY.queueKeep;
    L.asked = t;
    // D9a：气泡空着（两句之间的空隙）但队列里有同级或更重要的话在等时，新来的也排队，不插到它们前面
    if (!this.cur && !this.queue.some((q) => q.prio >= L.prio)) { this.start(L); return L; }
    if (this.cur && L.prio > this.cur.prio) { this.stop('interrupted'); this.start(L); return L; }
    if (L.tag && ((this.cur && this.cur.tag === L.tag) || this.queue.some((q) => q.tag === L.tag))) return null;
    this.queue.push(L);
    return L;
  }

  // D7：只记进对白日志、不出气泡（导航在 HUD 消息栏里说的话：存局、runs.html、测试日志里都看得到）
  note(line) { this.log.push({ t: +this.now.toFixed(2), who: line.who, text: line.text, tag: line.tag || 'note' }); }

  start(L) {
    L.at = this.now; L.end = L.at + L.dur + (L.type ? len(L.text) / L.type : 0);
    this.cur = L;
    this.log.push({ t: +this.now.toFixed(2), who: L.who, text: L.text, tag: L.tag });
    this.fire(L, 'start');
  }

  // 结束当前这一句（why: 'done' 正常说完 / 'interrupted' 被更重要的打断 / 'cut' 被调用方掐断）
  stop(why = 'done') {
    const L = this.cur; if (!L) return;
    this.cur = null; this.lastEnd = this.now; L.why = why;
    this.fire(L, 'end');
  }

  // 把当前这句换成别的字（闯红灯打断真心话时用），保持在屏幕上
  replace(text, extra = {}) {
    if (!this.cur) return;
    this.stop('cut');
    this.start(Object.assign({ who: SPEAKERS.lutong, prio: STORY.prio.cut, tag: 'cut', dur: STORY.barkDur, text }, extra));
  }

  // 已经打出来的字（逐字出现的句子）
  shown(L = this.cur, t = this.now) {
    if (!L) return '';
    if (!L.type) return L.text;
    const n = Math.max(0, Math.floor((t - L.at) * L.type));
    return [...L.text].slice(0, n).join('');
  }

  clearQueue(pred) { this.queue = pred ? this.queue.filter((q) => !pred(q)) : []; }
  clear() { this.stop('cut'); this.queue = []; }

  tick(t) {
    this.now = t;
    if (this.cur && t >= this.cur.end) this.stop('done');
    this.queue = this.queue.filter((q) => t - q.asked <= q.keep);
    if (!this.cur && this.queue.length && t - this.lastEnd >= STORY.gapBetween) {
      let bi = 0;
      for (let i = 1; i < this.queue.length; i++) if (this.queue[i].prio > this.queue[bi].prio) bi = i;
      this.start(this.queue.splice(bi, 1)[0]);
    }
  }

  // 每帧更新气泡 DOM
  render() {
    const L = this.cur;
    const show = !!L && !this.hidden;
    this.el.style.display = show ? 'block' : 'none';
    if (!show) return;
    const txt = this.shown(L);
    if (this.whoEl.textContent !== L.who) this.whoEl.textContent = L.who;
    if (this.sayEl.textContent !== txt) this.sayEl.textContent = txt || '…';
    const cls = 'sp-' + (L.who === SPEAKERS.nav ? 'nav' : L.who === SPEAKERS.laofei ? 'laofei' : 'lutong') + (L.scream ? ' scream' : '') + (L.type ? ' honest' : '');
    if (this.el.className !== cls) this.el.className = cls;
  }
}
