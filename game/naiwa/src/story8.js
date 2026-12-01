// 剧情第 8 段「村口」（全篇结尾）：台词、卡片、触发。做法和 story7.js 一样：公共台词表原地换成这一段的。
import { Story } from './story.js';
import { STORY } from './storyconfig.js';
import { BARKS, HONEST, SECTION_NAV, CARDS, DEADLINE_TEXT, SPEAKERS } from './lines.js';
import { TIPS } from './tipsconfig.js';
import { Sound8 } from './audio8.js';
import { LaughDuo } from './laughduo8.js';
import { Events } from './events.js';
import { entryOf } from './levels.js';
import { Stage8, MIRROR } from './stage8.js';
import { makeDriver8 } from './testdrive8.js';

export const L8 = {
  nav: '照现在的速度，比飞机晚到一分钟。',   // 守规矩 98 秒停稳 − 限时 56 秒，再加念罚单、进门
  pole: '前面抬杆，贴着它过。',
  poleHit: '这回没有车顶了。',               // 杆落在架子上（第 2 段是「砸车顶」）
  over: '超它们。',
  still: '……还在。',                        // 后视镜里的老费（第 2 段）
  gone: '……拐了。',
  geese: '又是鹅。',                         // 第 3 段
  gooseStop: '鹅！停停停！',
  gooseOpen: '走完了。',
  gooseBurst: '……扎进去了。',
  goosePeck: '它啄我脚！',
  gooseHonk: '别按，它们不走了。',
  red: '没车。',                             // 全村唯一的红灯（第一段 99 秒红灯他说的是「红灯。」）
  redWait: '……你等什么？',
  hay: '那草垛后面……',
  hayHe: '是他！',
  poleTail: '擦着过去的。',
  polePaid: '这个你也等？',
  ranSide: '他就在旁边！',
  // 等红灯：第一段他劝奶蛙守规矩的话反过来说（时间是停稳以后的秒数）
  wait: [
    [4.2, '全村就这一个灯，还九十九秒。'],      // 第一段「九十九秒……这个路口怎么这么长。」
    [7.4, '没电子眼，走啊。'],                  // 「这个路口有电子眼。」
    [10.2, '守规矩是会来不及的！'],             // 「你看，守规矩也没多久。」
  ],
  come: '……后面来车了。',
  side: '……',
  after: [[3.8, '……对，这个得等。'], [6.8, '守规矩也没多久。']],   // 第一段原话，从并排停稳算
  green: '走吧。慢慢开。',
  feiRan: '又是你。',
  feiWait: '看见了。拦的是前面那一路。',       // 等了红灯的人没在这个路口违章：他要的是前面攒的账
  lutongRan: '叔，就剩一百米了。',
  lutongWait: '我们等红灯了！',
  plane: '……那不是我们那班吗？',
  noPlane: '……天上怎么是空的。',
  gate: '右边那个门，开进去。',
  scrape: '剐就剐了。',
  wheel: '方向盘，二〇一九到今天。',           // 第 7 段悼词的格式
};
const T8 = {
  say: '老费：“这回念全的。”', sayWait: '老费：“上回说了，照样拦你。念全的。”', head: '道路交通违法处罚单', none: '……没有。', end: '罚单拖到了地上。', endFew: '罚单撕下来，还挺短。', hint: '空格　快点念', hintDone: '空格　继续',
  sum: '合计', readMax: 5.2, readEvery: 0.42, readAt: 3.6, phoneAt: 2.6,
};
// 一段的违章 → 罚单上的几行
const ROWS = [['spd', '超速', '次'], ['red', '闯红灯', '次'], ['wrongM', '逆行', '米'], ['emerg', '走应急车道', '次'], ['toll', '逃费冲杆', '次'], ['crash', '撞车', '次'], ['seen', '被看见', '次'], ['tickets', '罚单', '张']];
export function ticketRows(all) {   // all：{ 段号: vioRecord }；返回 [{ c, a, b }]
  const out = [], sum = {};
  for (const n of Object.keys(all).map(Number).filter((n) => n <= 8).sort((a, b) => a - b)) {   // 尾声不念
    const r = all[n], e = entryOf(n); if (!r || !e) continue;
    const rows = ROWS.filter(([k]) => r[k] > 0);
    out.push({ c: 'seg', a: `第 ${n} 段　${e.title}`, b: rows.length ? '' : '没有' });
    for (const [k, a, u] of rows) { out.push({ c: '', a, b: `${r[k]} ${u}` }); sum[k] = (sum[k] || 0) + r[k]; }
  }
  const n = (sum.spd || 0) + (sum.red || 0) + (sum.emerg || 0) + (sum.toll || 0) + Object.entries(all).reduce((x, [k, r]) => x + (k <= 8 ? r.wrong || 0 : 0), 0);
  out.push({ c: 'sum', a: T8.sum, b: `违章 ${n} 次，撞车 ${sum.crash || 0} 次，罚单 ${sum.tickets || 0} 张` });
  return out;
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const RT = typeof location !== 'undefined' && new URLSearchParams(location.search).has('rt');
const PRESS = { quiet: 1.0, hold: 0.45, wait: 4.0 };   // 静一拍多久、要按住多久、多久不按路通先笑（真实秒）
const WAIT_LINE = 1.0;      // 停在红灯前多久说「你等什么？」（秒）
const HOLD_HONEST = 5;      // 这之后多久才开始说别的真话

Object.assign(BARKS, {
  start:          { lines: [] },
  speedFirst:     { lines: ['四十的路，没人管'] },
  speedAgain:     { lines: ['全村都听见我们了', '狗都跟着跑了'] },
  speedFar:       { lines: ['风太大了！', '我眼镜要飞了'] },
  redRun:         { lines: ['走。', '这才对。'] },
  gooseMad8:      { lines: ['挤过去！'] },
  wrongLane:      { lines: ['超。', '对面没车，走'] },
  emergLane:      { lines: ['那是菜地边'] },
  nearMiss:       { lines: ['没门，他能摸到我'] },
  crash:          { lines: ['没东西可掉了。', '撞到座位了！'] },
  fifteen:        { lines: [] },
  deadlineMissed: { lines: [] },   // 这一句常落在红灯前的真话中间或被拦停的时候，不说
  airport:        { lines: [] },
  laofeiFirst:    { who: 'laofei', lines: ['又是你。'] },
  laofeiAgain:    { who: 'laofei', lines: ['又是你。'] },
});
HONEST.splice(0, HONEST.length,
  ['我第一次见你，以为你不会说话。', '……现在也是。'],
  ['到了你住一晚吧。', '我妈肯定不让你走。'],
  ['我行李还绑在后面吗？', '……算了，人到就行。'],
);
SECTION_NAV.splice(0, SECTION_NAV.length, '导航：前方四百米，到达目的地附近。', '导航：您已进入没有地图的区域。');
Object.assign(DEADLINE_TEXT, { label: '追飞机还剩', missed: '赶不上了', no: '改签', dest: '家', arriveEarly: '到家了。被拦下时倒计时还剩 {n} 秒', arriveLate: '到家了。被拦下时倒计时过了 {n} 秒' });
TIPS.splice(0, TIPS.length);   // 这一段没有新路况，没有说明框

CARDS.title = Object.assign({}, CARDS.title, { title: '第 8 段　村口' });
CARDS.opening = {
  lines: ['夜里。山下的村道，最后五百多米。', '车只剩一个架子，风从四面进来。', '奶蛙打了转向灯。没有灯了。'],
  hint: '空格 / 回车 出发',
};
CARDS.ending = [   // 拦停、飞机、手机、大笑都在路上演（Story8 的 q8）；这里只剩进了院子以后
  { id: 'yard8', text: '门开了。', say: { who: '路通他妈', text: '怎么是开车回来的？' } },
  { id: 'couplet8', text: '只剩架子的黄车停在院子里，贴上了春联。' },
];
const PHONE8 = { id: 'phone8', pic: false, textEarly: '一架飞机刚从头顶飞过去。路通的手机响了。', textLate: '天上什么都没有。路通的手机响了。', phone: { from: '航空公司', msg: '您改签的航班 {no} 已到达。' }, say: [{ who: '路通', text: '{no}……就是我们那班。' }, { who: '路通', onTime: '……它也刚到。', late: '飞机比我们早到三分钟。' }] };
const PRESS8 = { early: '赶了一路的那班飞机，和他们同时到。', late: '赶了一路的那班飞机，比他们早到三分钟。' };   // 大笑之前：让人明白笑的是什么
const WAITED8 = [{ who: '路通', text: '{no}……就是我们那班。' }, { who: '路通', late: '飞机比我们早到三分钟。' }, { who: '路通', late: '……它那边没有红灯。' }];   // 等了红灯、没赶上
const GO8 = { id: 'go8', img: 'ticket8', text: '老费没笑。他把罚单撕下来，递过去。', say: { who: '老费', text: '年后来交。' } };
Object.assign(CARDS.result, { title: '第 8 段　完', fact: '路通到家了。' });


// 第三拍（路上，规则停住的几步）：this.q8 = { st, t }
//   read 念罚单 → （接着走：飞机从头顶过）→ phone 手机 → press 静一拍、按住大笑 → laugh → go「年后来交。」→ 接着开
// 只有实时帧循环里才停下来（this.live8）；walk / ff / t / atz 这些快进不停，哈希和回放不受影响。
export class Story8 extends Story {
  get midHold() { return !!this.q8 || super.midHold; }
  newRun() {
    this.q8 = null; this.p8 = null; this.held8 = false;
    this.s8 = { holdT: null, stopT: 0, waitSaid: false, wi: 0, sideT: null, ai: 0, stare: null, ran: false, waited: false, mir: 0, over: false, gate: false, stopAt: null, planeAt: null, read: false, phone: false };
    super.newRun();
  }
  // 拟声字（和红灯拍照的「咔嚓！」同一种）、镜头抖一下
  word8(text) {
    const fx = typeof window !== 'undefined' && window.__fx, v = typeof window !== 'undefined' && window.__view, G = this.game.G, p = G.cars[0]; if (!fx || !v) return;
    fx.words.push({ t0: G.t, z: p.z + 1, x: p.x, h: 2.4, text, px: 60, dur: 1.1, rot: -0.1, fill: fx.acc }); v.shake(0.2, 0.25);
  }
  // 结算卡：最后那一张（念到拖地的）也算：被看见一次、罚单一张
  scoreVars() {
    const v = super.scoreVars();
    if (this.s8 && this.s8.stopAt !== null && this.game.state === 'arrived') { v.m += 1; v.line = `违章 ${v.n} 次，被看见 ${v.m} 次`; }
    return v;
  }
  vioRecord() { const r = super.vioRecord(); if (this.game.state === 'arrived') r.tickets += 1; return r; }
  resultHtml(sk) {
    CARDS.result.noTickets = '一张。拖到地上的那张，年后去交。';
    CARDS.result.fact = this.s8.waited && this.cardVars().late ? '路通到家了。全村唯一的红灯，等了。' : '路通到家了。';
    return super.resultHtml(sk);
  }
  laofei() { this.pullSaid = true; }   // 停稳那一刻自己说（finalstop），不用公共的「快停稳时」
  say8(text, o = {}) { return this.dlg.say(Object.assign({ text, prio: STORY.prio.police, dur: 2.0, keep: 4, tag: 's8_' + text }, o)); }

  onEvent(e) {
    const S = this.s8, G = this.game.G;
    super.onEvent(e);
    if (e.kind === 'state' && e.from === 'countdown' && e.to === 'driving') {
      this.dlg.say({ who: SPEAKERS.nav, text: L8.nav, prio: STORY.prio.important, dur: 3.0, keep: 6, tag: 's8_nav' });
      this.dlg.say({ text: L8.pole, prio: STORY.prio.important, keep: 8, tag: 's8_pole' });
      return;
    }
    if (this.phase !== 'play' || !G) return;
    switch (e.kind) {
      case 'toll': this.dlg.clearQueue((q) => q.tag === 's8_pole'); if (e.what === 'brush' || e.what === 'smash') { this.mood.scream(this.clock); this.say8(L8.poleHit, { prio: STORY.prio.scream }); } else this.say8(e.what === 'paid' ? L8.polePaid : L8.poleTail, { prio: STORY.prio.important, keep: 2, dur: 1.5 }); break;
      case 'gateshut': if (!S.geese) { S.geese = true; this.say8(L8.geese, { prio: STORY.prio.important, keep: 2, dur: 1.2 }); } break;
      case 'gateburst': this.mood.scream(this.clock); this.say8(L8.gooseBurst, { prio: STORY.prio.scream }); break;
      case 'gatepeck': if (e.n === 1) this.say8(L8.goosePeck, { prio: STORY.prio.important, keep: 2 }); break;
      case 'gatehonk': if (e.n === 1) this.say8(L8.gooseHonk, { prio: STORY.prio.important, keep: 2 }); break;
      case 'gateopen': if (G.gates[0].z > G.cars[0].z && G.cars[0].v < 1) this.say8(L8.gooseOpen, { prio: STORY.prio.important, keep: 1, dur: 1.0 }); break;
      case 'gatepass': if (e.early) this.dlg.bark('gooseMad8'); break;
      case 'holdgo': S.holdT = e.t; this.say8(L8.red, { dur: 1.1, keep: 2 }); break;
      case 'red': S.holdT = null; S.ran = true; S.waited = false; if (G.fei && G.fei.side) this.say8(L8.ranSide, { prio: STORY.prio.cut, keep: 2 }); break;
      case 'fei':
        if (e.what === 'come') this.say8(L8.come, { prio: STORY.prio.cut, dur: 2.2 });
        else if (e.what === 'side') { S.sideT = S.stare = e.t; this.dlg.clear(); this.hon.act = null; this.say8(L8.side, { dur: 2.6 }); this.mood.force('calm'); }
        else if (e.what === 'final') { this.tut.holdHonest = Infinity; this.hon.act = null; if (S.ran && G.fei.spot) { this.mood.scream(this.clock); this.dlg.clear(); this.say8(L8.hayHe, { prio: STORY.prio.scream, dur: 1.4 }); } }
        else if (e.what === 'finalEnd') this.say8(L8.gate, { dur: 2.4, keep: 6 });
        break;
      case 'finalstop': S.stopAt = e.t; this.tut.holdHonest = Infinity; this.dlg.clear(); if (S.waited) { this.say8(L8.lutongWait, { dur: 1.2 }); this.say8(L8.feiWait, { who: SPEAKERS.laofei, dur: 1.8, keep: 5 }); } else { this.say8(L8.feiRan, { who: SPEAKERS.laofei, dur: 1.2 }); this.say8(L8.lutongRan, { dur: 1.6, keep: 5 }); } break;
      case 'plane8': S.planeAt = e.t; this.say8(e.late ? L8.noPlane : L8.plane, { dur: 2.2 }); break;
      case 'homescrape': this.word8('嘎——'); this.mood.scream(this.clock); this.say8(L8.scrape); break;
      case 'home8': if (e.what === 'wheel') { this.mood.force('talk'); this.dlg.clear(); this.say8(L8.wheel, { dur: 3.0 }); this.word8('哐当'); } break;
    }
  }

  observe() {
    super.observe();
    const S = this.s8, G = this.game.G; if (!G || this.phase !== 'play') return;
    const p = G.cars[0], t = G.t;
    if (!S.over && p.tollDone && p.z > 30 && p.z < 130) { S.over = true; if (G.traf.some((o) => o.script && !o.script.gone && o.z > p.z)) this.say8(L8.over, { prio: STORY.prio.important, dur: 1.2 }); }
    if (S.mir === 0 && p.z > MIRROR.close - 8) { S.mir = 1; this.say8(L8.still, { prio: STORY.prio.important }); }
    if (S.mir === 1 && p.z > MIRROR.turn + 13) { S.mir = 2; if (p.v > 1) this.say8(L8.gone, { prio: STORY.prio.important, dur: 1.0, keep: 1.0 }); }
    if (S.ran && !S.hay && G.fei.spot && p.z > 284 && p.z < 303) { S.hay = true; this.dlg.clear(); this.say8(L8.hay, { prio: STORY.prio.scream, dur: 1.4 }); }
    { const q = G.gates[0], d = q.z - p.z; if (!S.gstop && (q.st === 'pre' || q.st === 'cross') && d > 8 && d < 45 && p.v > 8) { S.gstop = true; this.say8(L8.gooseStop, { prio: STORY.prio.scream, dur: 1.2 }); } }
    const it = G.W.inters[0], d = it.z - p.z;
    if (S.holdT !== null && d > 0 && p.v < STORY.stopSpeed) {
      if (S.stopT === 0) this.tut.holdHonest = Infinity;   // 这个灯前不说真话：话都是反着说的那几句
      S.stopT += CONFIG.dt; S.waited = true;
      const ph = Drive.lightState(it, t).phase;
      if (!S.waitSaid && S.stopT >= WAIT_LINE) { S.waitSaid = true; this.say8(L8.redWait, { dur: 2.2 }); }
      if (!G.fei.side && S.wi < L8.wait.length && S.stopT >= L8.wait[S.wi][0]) { this.say8(L8.wait[S.wi++][1], { dur: 2.2, keep: 1 }); }
      if (S.sideT !== null && S.ai < L8.after.length && t - S.sideT >= L8.after[S.ai][0]) { if (S.ai === 0) this.mood.force(null); this.say8(L8.after[S.ai++][1], { dur: 2.2, keep: 1 }); }
      if (!S.green && ph === 'g') { S.green = true; this.mood.force(null); this.say8(L8.green, { dur: 1.6 }); }
    }
    // 第三拍的两个停下来的时刻
    if (!this.live8) return;
    if (S.stopAt !== null && !S.read && t - S.stopAt >= T8.readAt) { S.read = true; this.openRead(); }
    else if (S.planeAt !== null && !S.phone && t - S.planeAt >= T8.phoneAt) { S.phone = true; this.open8('phone'); }
  }

  open8(st) { this.q8 = { st, t: 0 }; this.phase = 'mid'; this.dlg.clear(); this.mood.force(st === 'phone' ? 'talk' : 'calm'); Events.emit({ kind: 'card8', src: 'story', t: this.clock, what: st, text: '' }); this.render(true); }
  openRead() { this.rows8 = ticketRows(Object.assign({}, this.vioPast ? this.vioPast() : {}, { [this.level.n]: this.vioRecord() })); this.open8('read'); this.q8.k = 0; this.q8.clock = 0; this.q8.done = 0; }
  close8() { document.body.classList.remove('tk8'); this.q8 = null; this.p8 = null; this.phase = 'play'; this.mood.force(null); this.render(true); }
  stepRead(dt) {
    const Q = this.q8, rows = [...this.root.querySelectorAll('.roll div')], n = rows.length;
    Q.clock += dt; Q.done = Q.k >= n && n ? Q.done + Math.min(dt, 0.1) : 0;
    Q.k = Math.min(n, 1 + Math.floor(Q.clock / Math.min(T8.readEvery, T8.readMax / Math.max(1, n))));
    rows.forEach((r, i) => r.classList.toggle('on', i < Q.k));
    const roll = this.root.querySelector('.roll'), win = this.root.querySelector('.win');
    if (roll && Q.k) { const l = rows[Q.k - 1], y = l.offsetTop - roll.offsetTop + l.offsetHeight + 24, h = win.clientHeight - 330; roll.style.marginTop = -Math.max(0, y - h) + 'px'; }
    const card = this.root.querySelector('.c-tk8'); if (card && Q.k >= n && !card.classList.contains('done')) { card.classList.add('done'); card.querySelector('.hint').textContent = T8.hintDone; }
  }
  readHtml() {
    const L = this.rows8.length > 2 || this.rows8.some((r) => r.c === '') ? this.rows8 : [{ c: '', a: T8.none, b: '' }];
    return `<div class="card c-tk8"><div class="say">${esc(this.s8.waited ? T8.sayWait : T8.say)}</div><div class="win"><div class="roll"><h4>${T8.head}</h4>${L.map((r) => `<div class="${r.c}"><span>${esc(r.a)}</span><span>${esc(r.b)}</span></div>`).join('')}</div></div><div class="end">${esc(L.length >= 10 ? T8.end : T8.endFew)}</div><div class="hint">${T8.hint}</div></div>`;
  }
  // 按空格往下走一步
  next8() {
    const Q = this.q8;
    if (Q.st === 'read') { if (Q.k < this.root.querySelectorAll('.roll div').length) this.stepRead(99); else if (Q.done > 0.4) this.close8(); }
    else if (Q.t < 0.4) return;
    else if (Q.st === 'phone') this.openPress();
    else if (Q.st === 'go') this.close8();
  }
  flipReady() { const Q = this.q8; return !Q || (Q.st === 'read' ? Q.done > 0.4 : Q.st === 'press' ? Q.t > PRESS.quiet + 0.3 : Q.t > 0.4); }

  // ---- 按住键大笑：手机卡之后先静一拍，再出提示。按住 PRESS.hold 秒 → 奶蛙先笑；PRESS.wait 秒没按 → 路通先笑 ----
  openPress() {
    if (!this.laugh) { this.laughLog.push({ card: 'press8', how: 'missing', sec: 0 }); this.open8('go'); return; }
    if (!this.keyup8) { this.keyup8 = (e) => { if (this.p8) { this.p8.down = false; } if (e.key === ' ' || e.key === 'Enter') this.held8 = false; }; addEventListener('keyup', this.keyup8); }
    this.p8 = { t: 0, down: false, hold: 0, taps: 0 };
    this.open8('press');
  }
  laughNow(order) {
    const L = this.laugh; this.p8 = null; this.order8 = order; if (L.setOrder) L.setOrder(order);
    this.q8 = { st: 'laugh', t: 0 }; this.phase = 'laugh'; this.laughT = 0; this.laughSeen++; this.mood.force('calm'); this.render(true);
    try { L.play({ onDone: () => this.laughDone('done') }); } catch (err) { console.error(err); this.laughDone('error'); return; }
    if (!L.playing) this.laughDone('error');
  }
  laughDone(how) {
    if (!this.q8 || this.q8.st !== 'laugh') { super.laughDone(how); return; }
    this.laughLog.push({ card: 'press8', how, sec: +this.laughT.toFixed(2) });
    this.open8('go');
  }
  // 截图用（main.js 的 laughat=）：结尾卡里没有标 laugh 的那张了，直接停在大笑上
  showEnding(i, opt) { if (i < 0) { this.laughNow(this.order8 || 'naiwa'); return; } super.showEnding(i, opt); }

  key(k) {
    const go = k === ' ' || k === 'enter', P = this.p8, rep = typeof window !== 'undefined' && !!window.__replay;
    if (P) {
      if (go && P.t >= PRESS.quiet && rep) { this.laughNow('naiwa'); return true; }   // 回放没有「按住」
      if (go && P.t >= PRESS.quiet && !this.held8) { this.held8 = true; P.down = true; if (++P.taps >= 3) this.laughNow('naiwa'); }   // 连点三下也算（不想按住的人）
      return true;
    }
    if (go && this.held8) return true;   // 一直按着：松开之前不翻后面的卡
    if (this.q8 && this.q8.st !== 'laugh') { if (go) this.next8(); return true; }
    return super.key(k);
  }
  frame(dt) {
    if (dt > 0) this.live8 = true;
    super.frame(dt);
    const G = this.game.G;
    if (typeof document !== 'undefined' && G) { if (!this.stage8) this.stage8 = new Stage8(document.getElementById('hud')); this.stage8.frame(G, this.s8, this.phase === 'play'); }
    const Q = this.q8; if (!Q || !dt) return;
    Q.t += dt;
    if (Q.st === 'read') this.stepRead(dt);
    if (RT && !window.__replay && Q.st !== 'press' && Q.st !== 'laugh' && (Q.st === 'read' ? Q.done > 1 : Q.t > 1)) { this.next8(); return; }   // rt= 测试没人按键
    const P = this.p8; if (!P) return;
    const was = P.t >= PRESS.quiet; P.t += dt;
    if (P.down) P.hold += dt; else P.hold = Math.max(0, P.hold - dt * 2);
    if (!was && P.t >= PRESS.quiet) this.render(true);
    const b = this.root.querySelector('.p8bar i'); if (b) b.style.width = Math.min(100, 100 * P.hold / PRESS.hold) + '%';
    if (P.hold >= PRESS.hold) this.laughNow('naiwa');
    else if (P.t >= PRESS.quiet + PRESS.wait && !P.down) this.laughNow('lutong');
  }
  cardVars() { const v = super.cardVars(), G = this.game.G; if (G && G.clockStop !== undefined) { const d = G.clockStop - this.level.deadline; v.late = d > 0; v.n = Math.abs(d).toFixed(1); } return v; }   // 按拦停停稳那一刻算

  render(force = false) {
    const Q = this.q8;
    if (!Q || Q.st === 'laugh') { super.render(force); return; }
    let html;
    if (Q.st === 'read') html = this.readHtml();
    else if (Q.st === 'phone') html = this.endingHtml(this.s8.waited && this.cardVars().late ? Object.assign({}, PHONE8, { say: WAITED8 }) : PHONE8);
    else if (Q.st === 'go') html = this.endingHtml(GO8);
    else { const on = this.p8 && this.p8.t >= PRESS.quiet; html = `<div class="card c-press8"><p style="text-align:center;font-size:24px;margin:14px 0 0">${PRESS8[this.cardVars().late ? 'late' : 'early']}</p><p style="text-align:center;margin:14px 0 10px">${on ? '按住 <b style="background:var(--acc);border:3px solid var(--ink);padding:2px 18px">空格</b> 大笑' : '……'}</p><div class="p8bar" style="height:18px;margin:0 120px 48px;border:3px solid var(--ink);visibility:${on ? 'visible' : 'hidden'}"><i style="display:block;height:100%;width:0;background:var(--acc)"></i></div></div>`; }
    this.cardKey = 'q8' + Q.st; this.root.innerHTML = html; this.root.classList.add('on'); document.body.classList.add('cards'); document.body.classList.toggle('tk8', Q.st === 'read');   // 罚单拖到地上：下面那排按键先收起来
    this.root.querySelectorAll('img[data-pic]').forEach((im) => { im.onerror = () => { im.parentNode.remove(); }; });
  }
}

export const PACK = { Story: Story8, LaughCut: LaughDuo, sound: (s) => new Sound8(s), makeDriver: makeDriver8 };
