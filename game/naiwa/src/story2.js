// 剧情第 2 段「盯上」的演出：台词、卡片、说明框、念罚单。继承第一段的剧情层（story.js），只观察，不改规则。
// 段尾：规则的 finalstop 事件（老费拦停、车停稳）→ phase 'stop'（念罚单的卡，模拟停住）→ 大笑 → 回到 play，把剩下的 260 米开完 → 服务区的卡。
//   只有实时帧循环里才停下来念（main.js 的 tick 设 story.live）；walk / ff / t / atz 这些快进不停，所以哈希和回放不受影响。
import { Story } from './story.js';
import { STORY } from './storyconfig.js';
import { SPEAKERS } from './lines.js';
import { Events } from './events.js';
import { cnNum } from './dialogue.js';
import { makeSound2 } from './audio2.js';   // SND

const C = CONFIG;
const RT = typeof location !== 'undefined' && new URLSearchParams(location.search).has('rt');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// 参数
export const S2 = {
  lateMin: 40,          // 导航报的「比飞机晚到几分钟」
  clock0: 21 * 60 + 2,  // 开局是几点几分（念罚单用）：九点零二分
  stillEvery: 3.6,      // 被跟着时每隔多久说一句「还在。」
  stillMax: 2,
  readEvery: 0.55,      // 念罚单：一条多少秒（条数多时自动加快，总共不超过 readMax）
  readMax: 9,
};

// 和第一段同名的触发用这里的（dialogue.js 的 barks）
export const BARKS2 = {
  start:          { lines: [] },   // 开车那一刻说的在 PACK.startSay
  clockStart:     { lines: ['开始算时间了。'] },
  nextFast:       { lines: ['隔壁那条快。'] },
  stay:           { lines: ['别换，别换。'] },
  stay2:          { lines: ['现在这条快。'] },
  tollTail:       { lines: ['我们还没交钱。', '那是前面那辆的！'] },
  feiAsk:         { lines: ['后面那个……'] },
  feiAsk2:        { lines: ['是不是刚才那个？'] },
  feiSee:         { lines: ['又是那顶帽子。', '他停在前面。', '他怎么在前面？'] },
  still:          { lines: ['还在。'] },
  gone:           { lines: ['走了！'] },
  laofeiFirst:    { who: 'laofei', lines: ['又是你。'] },
  laofeiAgain:    { who: 'laofei', lines: ['又是你。', '还是你。'] },
  otherCop:       { who: 'cop', lines: ['驾照。'] },
  final:          { who: 'laofei', lines: ['下来，我念给你听。'] },
  deadlineMissed: { lines: ['飞机肯定比我们快', '算了，先吃饭吧'] },
  fifteen:        { lines: ['还有十五秒！'] },
  airport:        { lines: ['看见服务区了！'] },
  redRun:         { lines: [] },
  torchSeen:      { lines: ['手电照到你脸了！'] },     // 冲杆被看见
  torchSeen2:     { lines: ['他上车了！'] },
  torchMiss:      { lines: ['手电晃过去了……', '他没照到我们？'] },   // 冲杆没被看见
};
// 停下来的真话：第一句是排队时给他妈发语音，后面的留给堵车和被拦
export const HONEST2 = [
  ['（发语音）妈，改到明天了，明天晚上到。', '……她肯定以为我又不回了。'],
  ['刚才他问话，我答得太快了。', '我又没做错什么，我心虚什么。'],
  ['我妈每年都问我坐几点的车。', '我每年都说没买到票。'],
  ['那张机票我订了两个月。', '盯着它降了四十块钱才买的。'],
];
// 进入每一段时导航在消息栏里说一句（下标 = level2.js 的 segs）
const NAV2 = ['导航：前方收费站，请排队缴费。', '', '导航：进入高速，限速一百二。', '导航：前方施工，车流缓慢。', '导航：施工路段结束。', '导航：服务区到了，请靠右驶入。'];

export const TIPS2 = [
  // 规则：排队车 svcCar 2.4~3.6 秒、svcTruck 7~10 秒；换队要有空位；按住 W 贴车；brush / smash 一定被看见、tailgate 看 seen；seen → 老费拦下罚「冲卡」3 分（toll.pts）
  { id: 'l2toll', on: 'cue.toll', slow: true, dur: 8, prio: 5, until: ['toll'],
    title: '收费站', body: '大货车交费慢，数数再排。按 A 或 D 换队，旁边得有空位。按住 W 能贴着前车冲过去不交费，慢半拍杆就砸车顶，前面没车硬冲就撞断杆。被看见了，开过老费身边他就拦你，扣 3 分。' },
  // 规则：recur.tailBar 12（普通 tailBar 25）；tailBase 10 + tailExtra 5；甩开 120 米后 14~24 秒在前面 240~330 米再停一次
  { id: 'l2fei', on: 'fei', test: (e) => e.what === 'tail' || (e.what === 'see' && e.n > 1), mark: 'cop', slow: true, dur: 8, prio: 5, preempt: true, until: ['chase'],
    title: '老费', body: '车顶有警帽的是老费。收费站交了钱，他也会跟上来；以后再开过他，条过了 12 他就跟，普通警车要到 25。守规矩 10 到 15 秒，他就走。甩开了也没用，过一二十秒，他又停在前面。' },
];

const CARDS2 = {
  opening: {
    lines: ['夜里，出城收费站，排着长队。', '前面有交警拿着手电，一辆一辆照。'],
    hint: '空格 / 回车 出发',
  },
  arrested: { id: 'l2_arrested', lines: ['奶蛙被老费带走了。', '路通坐在路边给他妈发语音：“可能要后天了。”'] },
  ending: [
    { id: 'l2_park', pic: false, text: '服务区。老费的警车隔两个车位停着。' },
    { id: 'l2_noodle', get img() { return window.__story && window.__story.cardVars().late ? 'l2_noodle_late' : 'l2_noodle'; },   // ART 没赶上用另一张图
      textEarly: '三个人各吃各的泡面，谁也不看谁。', textLate: '泡面卖完了，只剩老费手里那一碗。' },
  ],
  result: {
    fact: '明天那班飞机还没起飞。', ticketPro: '收费站',
    scoreParts: ['逃费冲杆 {toll} 次', '压线逆行 {wrong} 次', '超速 {spd} 段', '走应急车道 {emerg} 次', '扣了 {pts} 分'],
  },
};
// 停在亭前交费：手电照满三秒的那一刻翻这两张（phase 'mid'，规则停住；回放由 main.js 自动翻）
const BOOTH = [
  { id: 'l2_booth1', pic: false, text: '手电照到奶蛙脸上，停了三秒。', say: [{ who: SPEAKERS.laofei, text: '去哪？' }, { who: SPEAKERS.lutong, text: '回家回家，前面下高速就到。' }] },
  { id: 'l2_booth2', pic: false, text: '奶蛙看着他。老费看了一会儿，放行，上了警车。', say: { who: SPEAKERS.laofei, text: '你怎么不说话？' } },
];
const VNAME2 = { spd: '超速', wrong: '逆行', emerg: '占用应急车道', tailgate: '逃费', brush: '冲杆', smash: '撞断收费杆' };
const STOP = {
  say: '老费：“下来，我念给你听。”', none: '……没有。', noneAfter: '老费把本子从头翻到尾，一条也没有。', after: '罚单垂到了地上。', afterFew: '罚单撕下来，还挺短。', head: '道路交通违法处罚单', hint: '空格　继续',
};

// 念出来的钟点：九点零二分
export function clockText(t) {
  const m = S2.clock0 + Math.floor(t / 60), h = Math.floor(m / 60) % 12 || 12, mm = m % 60;
  return cnNum(h, true) + '点' + (mm === 0 ? '整' : (mm < 10 ? '零' : '') + cnNum(mm) + '分');
}

const CSS = `.h-light { display: none; }
#story .c-stop { width: min(560px, 90vw); height: 620px; padding: 20px 26px; overflow: visible; }
#story .c-stop .say { font-size: 22px; font-weight: 700; }
#story .c-stop .l2win { position: absolute; left: 50%; top: 66px; width: 400px; bottom: -260px; margin-left: -200px; overflow: hidden; }
#story .c-stop .l2roll { box-sizing: border-box; background: #fff; border: 3px solid #15130f; border-bottom-style: dashed; padding: 10px 20px 340px; min-height: 100%; box-shadow: 6px 6px 0 rgba(0,0,0,.35); }
#story .c-stop .l2roll h4 { margin: 0 0 6px; font-size: 19px; text-align: center; border-bottom: 2px solid #15130f; padding-bottom: 6px; }
#story .c-stop .l2roll div { font-size: 21px; line-height: 1.55; font-weight: 700; visibility: hidden; }
#story .c-stop .l2roll div.on { visibility: visible; }
#story .c-stop .l2end { position: absolute; left: 26px; bottom: 14px; background: #f2c62e; border: 3px solid #15130f; padding: 2px 10px; font-size: 22px; font-weight: 900; display: none; z-index: 2; }
#story .c-stop.done .l2end { display: block; }
#story .c-stop .hint { position: absolute; right: 20px; bottom: 8px; z-index: 2; background: var(--paper); }`;

export class Story2 extends Story {
  get midHold() { return this.phase === 'stop' || !!this.booth || super.midHold; }

  newRun() {
    if (!this.styled && document.head && document.head.appendChild) { this.styled = true; const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); }
    this.vlog = {}; this.vlist = []; this.toll2 = null; this.q2 = { base: null, said: 0 }; this.still = null; this.later = [];
    this.talked = false; this.booth = null;
    this.fin = null; this.stopLaugh = false; this.tollCue = false;
    this.game.hold = () => this.midHold;
    super.newRun();
  }
  isFei(id) { const F = this.game.G && this.game.G.fei; return !!F && F.u.id === id; }
  after(sec, trigger, opt) { this.later.push({ at: this.clock + sec, trigger, opt }); }
  bark2(trigger, prio = STORY.prio.important, opt = {}) { return this.dlg.bark(trigger, {}, Object.assign({ prio }, opt)); }

  onEvent(e) {
    const G = this.game.G;
    if (e.kind === 'state' || !G || this.phase !== 'play') { super.onEvent(e); return; }
    this.clock = G.t; this.dlg.now = G.t;
    this.logVio(e);
    switch (e.kind) {
      case 'tollswitch': this.q2.base = null; return;
      case 'toll':
        if (e.src !== 'rule') return;
        this.toll2 = e; this.countScore(e);
        if (e.what === 'paid' || e.what === 'other') return;
        // 被看见：过杆那一刻就说手电（不先说杆，不然晚两三秒）
        if (e.seen) { this.hon.act = null; this.mood.scream(this.clock); this.dlg.clear(); this.bark2('torchSeen', STORY.prio.scream, { dur: 1.1 }); this.bark2('torchSeen2', STORY.prio.scream, { keep: 6, dur: 1.1 }); return; }
        if (!(this.hon.act && this.cut())) {           // 说到一半冲过去：打断他
          this.mood.scream(this.clock);
          this.bark2('tollTail', STORY.prio.scream);
        }
        this.bark2('torchMiss', STORY.prio.scream, { keep: 6 });
        return;
      case 'clockStart': this.bark2('clockStart', STORY.prio.normal); return;
      case 'tail':
        if (!this.isFei(e.cop)) break;
        this.countScore(e);
        this.still = { next: this.clock + S2.stillEvery, n: 0 };
        this.mood.scream(this.clock, STORY.tailScreamDur);
        if (!this.flags.feiAsked) { this.flags.feiAsked = true; this.bark2('feiAsk', STORY.prio.scream); this.bark2('feiAsk2', STORY.prio.scream, { keep: 5 }); this.still.next += 3; }
        else this.bark2('tail', STORY.prio.scream);
        return;
      case 'tailok':
        if (!this.isFei(e.cop)) break;
        this.still = null; this.mood.relief(this.clock); this.bark2('gone');
        return;
      case 'chase': this.still = null; if (G.fei && G.fei.fin) return; break;
      case 'fei':
        if (e.what === 'see' && e.n > 1) this.bark2('feiSee', STORY.prio.important, { keep: 1.5 });
        if (e.what === 'tailEnd') this.still = null;
        if (e.what === 'final') { this.still = null; this.later = []; this.hon.act = null; this.dlg.clear(); this.fin = { t: G.t, read: false }; }
        return;
      case 'finalstop': this.bark2('final', STORY.prio.police); this.openStop(); return;
    }
    super.onEvent(e);
  }

  // 念罚单用的流水：和结算卡同一套数法（短于 vioMinDur 的不算，隔 vioMergeGap 以内的并成一条）
  logVio(e) {
    if (e.kind === 'toll' && e.src === 'rule' && VNAME2[e.what]) this.vlist.push({ t: e.t, k: e.what, ok: true });
    const k = e.key;
    if (!['spd', 'wrong', 'emerg'].includes(k)) return;
    if (e.kind === 'vioStart') {
      let o = this.vlog[k];
      if (!o || e.t - o.end >= STORY.vioMergeGap) { o = this.vlog[k] = { t: e.t, k, ok: false, end: 0 }; this.vlist.push(o); }
      o.on = true;
    } else if (e.kind === 'vioEnd' && this.vlog[k]) { const o = this.vlog[k]; o.end = e.t; o.on = false; if (e.t - o.t >= STORY.vioMinDur) o.ok = true; }
  }
  readList() {
    return this.vlist.filter((o) => o.ok || (o.on && this.clock - o.t >= STORY.vioMinDur)).sort((a, b) => a.t - b.t).map((o) => `${clockText(o.t)}，${VNAME2[o.k]}。`);
  }
  scoreVars() {
    const v = super.scoreVars(), run = this.toll2 && this.toll2.what !== 'paid' && this.toll2.what !== 'other' ? 1 : 0;
    v.toll = run; v.n += run;
    v.line = `违章 ${v.n} 次，被看见 ${v.m} 次`;
    return v;
  }

  laofei() {
    this.pullSaid = true;
    const p = this.game.G.cars[0];
    if (this.fin) return;
    if (p.pullBy && !this.isFei(p.pullBy.id)) { this.dlg.say({ who: '交警', text: BARKS2.otherCop.lines[0], prio: STORY.prio.police, dur: 1.6, tag: 'otherCop' }); return; }
    if (!this.talked && !this.pullN) { this.pullN++; this.dlg.say({ who: SPEAKERS.laofei, text: this.toll2 && this.toll2.seen && this.clock - this.toll2.t < 30 ? '跑什么？' : '驾照。', prio: STORY.prio.police, dur: 1.6, tag: 'laofeiRun' }); return; }   // 冲杆的人第一次面对面
    this.dlg.bark(this.pullN++ ? 'laofeiAgain' : 'laofeiFirst', {}, { prio: STORY.prio.police, dur: 1.6 });
  }

  // 排队时只说给他妈发语音那一句，后面的留给堵车和被拦
  stopPlace(p) { const r = this.game.G.toll && this.game.G.toll.lanes[p.lane]; return this.inQueue(p) && !(r && r.svc === p) && (this.hon.next === 0 || (this.hon.pend && this.hon.pend.i === 0)); }
  // 交费的最后一刻（手电照满三秒）：实时翻 BOOTH 两张卡；快进只记「问过话了」
  boothTick(G, p) {
    if (this.talked || !G.toll || p.tollDone) return;
    const r = G.toll.lanes[p.lane];
    if (!r || r.svc !== p || r.svcLeft > 0.1) return;
    this.talked = true;
    if (!this.live) return;
    this.hon.act = null; this.dlg.clear();
    this.boothCard(0);
  }
  boothCard(i) {
    if (i >= BOOTH.length) { this.booth = null; this.phase = 'play'; this.mood.force(null); this.render(true); return; }
    this.booth = { i, t: 0 }; this.phase = 'mid'; this.mood.force(i === 0 ? 'talk' : 'calm'); this.render(true);
  }
  inQueue(p) { return !!this.game.G.toll && p.tollIn !== undefined && !p.tollDone; }
  honest(G, p, t) {
    if (this.fin) return;
    if (this.hon.next === 1 && !this.talked) this.hon.next = 2;   // 冲过去的人没被问话，跳过「刚才他问话……」
    super.honest(G, p, t);
  }

  observe() {
    const G = this.game.G;
    if (G && this.phase === 'play') {
      const p = G.cars[0], t = G.t;
      this.clock = t; this.dlg.now = t;
      if (this.still && t >= this.still.next && this.still.n < S2.stillMax && p.tailBy) { this.still.n++; this.still.next = t + S2.stillEvery; this.dlg.lastAt.still = undefined; this.bark2('still'); }
      for (const o of this.later) if (t >= o.at) { o.done = true; this.bark2(o.trigger, STORY.prio.important, o.opt); }
      this.later = this.later.filter((o) => !o.done);
      if (!this.tollCue && p.z > 25) { this.tollCue = true; if (this.tips) this.tips.fire('cue.toll', {}); }
      this.queueTalk(G, p);
      this.boothTick(G, p);
    }
    super.observe();
  }
  // 排队：隔壁比这条多放了一辆 → 「隔壁那条快。」；之后这条又追上来 → 「别换，别换。」「现在这条快。」
  queueTalk(G, p) {
    if (!G.toll || !this.inQueue(p) || p.laneT < 1) return;
    const o = p.lane === 2 ? 3 : 2, me = G.toll.lanes[p.lane], ot = G.toll.lanes[o], Q = this.q2;
    if (!me || !ot) return;
    if (!Q.base) { Q.base = { me: me.n, ot: ot.n }; return; }
    const a = me.n - Q.base.me, b = ot.n - Q.base.ot;
    if (Q.said === 0 && b - a >= 1) { if (this.bark2('nextFast')) Q.said = 1; }
    else if (Q.said === 1 && a >= b && a > 0) { if (this.bark2('stay')) { Q.said = 2; this.bark2('stay2', STORY.prio.important, { keep: 6 }); } }
  }

  // ---------- 念罚单 ----------
  openStop(force = false) {
    if (!this.fin) this.fin = { t: this.clock };
    if (this.fin.read || !(this.live || force)) return;
    this.fin.read = true; this.fin.list = this.readList(); this.fin.k = 0; this.fin.clock = 0; this.fin.done = 0;
    this.phase = 'stop'; this.mood.force('calm'); this.dlg.clear(); this.render();
  }
  stopHtml() {
    const L = this.fin.list, rows = L.length ? L : [STOP.none];
    return `<div class="card c-stop"><div class="say">${esc(STOP.say)}</div><div class="l2win"><div class="l2roll"><h4>${STOP.head}</h4>${rows.map((s) => `<div>${esc(s)}</div>`).join('')}</div></div>`
      + `<div class="l2end">${esc(L.length >= 6 ? STOP.after : L.length ? STOP.afterFew : STOP.noneAfter)}</div><div class="hint">${STOP.hint}</div></div>`;
  }
  stepStop(dt) {
    const F = this.fin, rows = this.root.querySelectorAll('.l2roll div'), n = rows.length;
    F.clock += dt; F.done = F.k >= n && F.k ? F.done + Math.min(dt, 0.1) : 0;
    F.k = Math.min(n, 1 + Math.floor(F.clock / Math.min(S2.readEvery, S2.readMax / n)));
    rows.forEach((r, i) => r.classList.toggle('on', i < F.k));
    const roll = this.root.querySelector('.l2roll'), win = this.root.querySelector('.l2win');
    if (roll && F.k) { const last = rows[F.k - 1], y = last.offsetTop + last.offsetHeight + 30, h = win.clientHeight - 330; roll.style.marginTop = -Math.max(0, y - h) + 'px'; }
    const card = this.root.querySelector('.c-stop'); if (card) card.classList.toggle('done', F.k >= n);
  }
  // 有真实帧（dt > 0）才算实时：快进 / 走查不停下来念
  frame(dt) {
    if (dt > 0) this.live = true;
    super.frame(dt);
    if (this.booth) { this.booth.t += dt; if (RT && !window.__replay && this.booth.t > 1) this.boothCard(this.booth.i + 1); }
    if (this.phase !== 'stop') return;
    this.stepStop(dt);
    if (RT && !window.__replay && this.fin.done > 1) this.playStopLaugh();   // rt= 测试没人按键（回放由 main.js 自动翻，F1-fix）
  }
  // F1-fix：回放自动翻卡：念完罚单才开始数
  flipReady() { if (this.booth) return this.booth.t > 0.4; return this.phase !== 'stop' || this.fin.done > 0.4; }
  render(force = false) {
    if (this.booth) { this.cardKey = 'booth' + this.booth.i; this.root.innerHTML = this.endingHtml(BOOTH[this.booth.i]); this.root.classList.add('on'); document.body.classList.add('cards'); return; }
    if (this.phase !== 'stop') { super.render(force); return; }
    this.cardKey = 'stop';
    this.root.innerHTML = this.stopHtml(); this.root.classList.add('on'); document.body.classList.add('cards');
  }
  key(k) {
    if (this.booth) { if ((k === ' ' || k === 'enter') && this.booth.t > 0.4) this.boothCard(this.booth.i + 1); return true; }
    if (this.phase !== 'stop') return super.key(k);
    if (k === ' ' || k === 'enter') { if (this.fin.k < this.root.querySelectorAll('.l2roll div').length) this.stepStop(99); else if (this.fin.done > 0.4) this.playStopLaugh(); }   // 0.4 秒：按住空格不连跳
    return true;
  }
  playStopLaugh() {
    const L = this.laugh;
    this.stopLaugh = true;
    if (!L) { this.laughDone('missing'); return; }
    this.phase = 'laugh'; this.laughT = 0; this.laughSeen++; this.render();
    try { L.play({ onDone: () => this.laughDone('done') }); } catch (e) { console.error(e); this.laughDone('error'); return; }
    if (!L.playing) this.laughDone('error');
  }
  laughDone(how) {
    if (!this.stopLaugh) { super.laughDone(how); return; }
    this.stopLaugh = false;
    this.laughLog.push({ card: 'l2_stop', how, sec: +(this.laughT || 0).toFixed(2) });
    this.phase = 'play'; this.mood.force(null); this.render();
  }
}

// 冲杆的拟声字和镜头抖：挂在规则的 toll 事件上（PACK.attach 接）。字用 fx.js 的 words（和红灯拍照的「咔嚓！」同一种）
// 砸车顶的字等到杆真的落到车顶那一刻才出（tollTick 每个模拟步看一眼）
let brushAt = null;
function tollReset() { brushAt = null; }
function tollEvent(e, G, fx, view) {
  if (e.what === 'smash') return tollWord(true, G, fx, view);
  if (e.what === 'brush') brushAt = contactT(G.cars[0].tollRes);
}
function tollTick(G, fx, view) { if (brushAt !== null && G.t >= brushAt) { brushAt = null; tollWord(false, G, fx, view); } }
function tollWord(smash, G, fx, view) {
  const p = G.cars[0];
  fx.words.push({ t0: G.t, z: p.z + (smash ? 4 : 1.5), x: p.x, h: 2.6, text: smash ? '咔嚓！' : '哐！', px: smash ? 58 : 66, dur: 0.9, rot: smash ? 0.12 : -0.1, fill: smash ? fx.acc : fx.paper });
  view.shake(smash ? 0.6 : 0.4, 0.4);
}

const contactT = (r) => r.t + 0.22;   // 和 world2.js 的杆压到车顶同一刻

export const PACK = {
  sound: makeSound2,   // SND
  Story: Story2,
  barks: BARKS2, honest: HONEST2, nav: NAV2, cards: CARDS2, tips: TIPS2, keepTips: [],
  honestAt: (G, p, story) => story.stopPlace(p),
  startSay: [
    { who: 'nav', text: `照现在的速度，比飞机晚到 ${S2.lateMin} 分钟。`, dur: 3.4, tag: 's2_nav' },
    { who: 'lutong', text: '他说的是明天那班。', keep: 6, tag: 's2_nav2' },
  ],
  deadlineText: { label: '追飞机还剩', missed: '赶不上了', dest: '服务区' },
  story: { crawlSegs: [3] },
  attach(story, game) {   // 杆的拟声字和镜头抖（fx、view 比这里建得晚，用的时候再取）
    Events.on('toll', (e) => { if (e.src === 'rule' && typeof window !== 'undefined') tollEvent(e, game.G, window.__fx, window.__view); });
    Events.on('tollin', tollReset);
    if (typeof window !== 'undefined') game.observers.push((G) => tollTick(G, window.__fx, window.__view));   // Node 核对工具里没有画面
  },
};
