// 第 3 段「断头路」的剧情：台词、卡片、说明框、路尽头的大笑、鹅群前的真话。
// 文字全部在上半截；applyLines3() 把它们写进 lines.js / tipsconfig.js 导出的那几个对象（story.js、hud.js、tips.js 照旧读），
// 所以必须在建 Hud / Story 之前调用。Story3 只加这一段独有的触发，不改规则状态。
import { Events } from './events.js';
import { STORY } from './storyconfig.js';
import { BARKS, CARDS, HONEST, SECTION_NAV, DEADLINE_TEXT, SPEAKERS } from './lines.js';
import { TIPS } from './tipsconfig.js';
import { Story } from './story.js';
import { Seg3Sound } from './audio3.js';   // SND
import { makeDriver3 } from './testdrive3.js';
export { makeDriver3 };   // 旧名字，框架和说明里写着

const C = CONFIG;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// 车在动时的话（每句不超过 10 个字）
const BARKS3 = {
  start:          { lines: ['这路真新。', '一辆车都没有。', '省两个小时呢。'] },
  speedFirst:     { lines: ['慢点，慢点。'] },
  speedAgain:     { lines: ['慢一点吧……', '颠！', '我牙磕到了'] },   // 这一段限速在变，不报数字
  wrongLane:      { lines: ['这是对面的道！', '快回来快回来', '我们在逆行！'] },   // 对面没有车的时候
  wrongOnc:       { lines: ['对面有车！', '来车了来车了', '快回来快回来'] },     // 对面 120 米内真有车才说
  jamLong:        { lines: ['前面是拖拉机……', '它最快就这么快', '我下去走吧？'] },
  fifteen:        { lines: ['大爷要走了！'] },
  deadlineMissed: { lines: ['大爷呢？'] },
  airport:        { lines: ['看见大车了！'] },
  roadEnd:        { lines: ['……路呢？'] },
  guideGo:        { lines: ['跟住那辆三轮！'] },
  guideFar:       { lines: ['大爷快没影了', '跟上跟上', '三轮都比我们快'] },
  guideLost:      { lines: ['大爷不见了。'] },
  guideLost2:     { lines: ['一条道也能丢？'] },
  guidePass:      { lines: ['我们超了带路的', '你认识路吗？'] },
  navShut:        { lines: ['你闭嘴。'] },
  navAgain:       { lines: ['别理它。', '它还说！', '关了吧。'] },
  // FIXGOOSE：赶鹅过路。每一句都只在那件事发生的那一刻说
  gateStop:       { lines: ['有人拦车！', '前面拦车了！停停停'] },             // 赶鹅的人把竿横过来，车还在跑
  gateEarly:      { lines: ['钻过去了钻过去了', '竿子打到车了！'] },     // 从两拨鹅中间钻过去
  gateBurst:      { lines: ['鹅！鹅！鹅！', '全是毛！', '它上车顶了！'] },   // 带着速度扎进鹅群
  gatePeck:       { lines: ['它啄车！', '别拱了别拱了', '它瞪我！'] },       // 车头顶着鹅
  gateHonk:       { lines: ['你按它干嘛', '它们不走了……', '别按了别按了'] }, // 自己按喇叭，鹅停下来回头叫
  gateHonkDull:   { lines: ['按也没用了。'] },
  gateNpcHonk:    { lines: ['他一按，鹅停了。'] },                        // 排队的车里有人按喇叭
  gateBack:       { lines: ['它怎么往回走'] },                            // 掉队的那只掉头
  gateOpen:       { lines: ['走完了。'] },
  wall:           { lines: ['那边是沟！', '没路了没路了'] },
};

// 停在鹅前面的真话：每句两拍，按顺序
const HONEST3 = [
  ['我家以前也养鹅。', '后来我要上学，就卖了。'],
  ['我从来没走错过路。', '……因为我从来不自己选路。'],
  ['他们每年都说，忙就别回了。', '我就真没回。'],
  ['刚才那三百，我想付。', '你油钱都没跟我要。'],
  ['我爸赶鹅也用这种竿子。', '竿子他还留着。鹅没留。'],   // FIXGOOSE：等鹅加上排队起步将近四十秒，原来四段不够填
  ['掉队的那只，有点像我。', '走到一半，老想回去看看。'],
];

// 进段时导航说的（全是错的）
const NAV3 = [
  '导航：新高速已通车，为您节省两小时。',
  '导航：您正行驶在高速公路上，请保持车速。',
  '导航：前方五百米进入服务区。',
  '导航：前方有水，请放心通行。',
  '导航：请在前方隧道内打开车灯。',
  '导航：您已驶入菜地。',
];

const MID = [   // 路尽头：大笑放完以后的两张卡（期间规则不走）
  { id: 'seg3_end', text: '崭新的高速，开到头是一片菜地。前面挤着十三辆车，都是导航领来的。', say: [['导航', '前方畅通，请继续直行。'], ['路通', '你闭嘴。']] },
  { id: 'seg3_guide', pic: false, text: '一位大爷骑着三轮过来，看了看车牌。', say: [['大爷', '出去就一条道。带路三百，跟紧我，跟丢了不退。'], ['导航', '照现在的速度，比飞机晚到四分钟。']] },
];

const CARDS3 = {
  title: { title: '第 3 段　断头路', hint: '空格 / 回车 开始　　L 看以前的对局', skip: '', skipOn: '开', skipOff: '关' },
  opening: {
    lines: ['清晨。导航说，新高速昨天通车，能省两个小时。', '路上一辆车都没有。路通说，说明大家还不知道。', '奶蛙打了一把方向。'],
    hint: '空格 / 回车 出发',
  },
  arrested: { id: 'arrested', lines: ['奶蛙被带走了。', '路通坐在田埂上，等他回来。'], hint: '空格 / R　再来一次　　V 看这一局的回放　　L 所有对局' },
  ending: [
    { id: 'seg3_lost', when: 'late', text: '跟丢了，开到鱼塘边，前面没有路。大爷骑着三轮回来了，再领一趟。', say: [{ who: '大爷', text: '五百。' }, { who: '路通', text: '……他还回来了。' }] },
    { id: 'seg3_out', pic: false, ok: '回到国道。有大车，有路灯，有信号。', lost: '大爷把他们领回国道。有大车，有路灯，有信号。', say: { who: '路通', text: '……出来了。' } },
    { id: 'seg3_pay', pic: false, when: 'onTime', text: '大爷停在路边等着，手已经伸出来了。', say: { who: '大爷', text: '三百。' } },
    { id: 'seg3_orange', text: '大爷收了钱，从车斗里拎出一袋自家的橘子，递过来。', say: [{ who: '路通', text: '……这个多少钱？' }, { who: '大爷', text: '不要钱。拿着。' }] },
    { id: 'seg3_dash', pic: false, text: '奶蛙拿出一个，放在仪表台上。别的给了路通。' },
  ],
  result: Object.assign({}, CARDS.result, {
    title: '第 3 段　完', early: '跟住了，早 {n} 秒', lateBy: '跟丢了', fact: '',
    noTickets: '一张罚单都没有。这一段没有警察。',
  }),
};

// 说明框：数字和 level3.js 写进 CONFIG 的值一致（lostGap 170、lostSec 12；鹅：先左道后右道）
const TIPS3 = [
  { id: 's3_narrow', on: 'roadgo', slow: true, prio: 4, dur: 7, keep: 12, once: true,
    title: '窄路', body: '来回各一条道，没有应急车道。前面慢，就看准对面的空隙，往左（A）借道超过去，超完往右（D）回来。这一段没有警察，借道、超速都不扣分；撞上了车会变破、变慢。' },
  { id: 's3_guide', on: 'cue.s3guide', prio: 3, dur: 6.5, keep: 14, once: true,
    title: '跟住三轮', body: '大爷走路边，不用跟在他正后面。按限速开跟不上。离他一百七十米以上超过十二秒左右，或者倒计时走完，就算跟丢。' },
  { id: 's3_geese', on: 'cue.s3geese', prio: 5, dur: 10, keep: 10, once: true, until: ['gatepass'],
    title: '赶鹅', body: '鹅过完才放行。停稳了，不踩油门车不会动。两拨鹅中间有空当：面前这条道空了，踩油门（W）能钻过去。顶鹅、冲鹅、按喇叭（H），都更慢。' },   // FIXGOOSE
];

export function applyLines3() {
  Object.assign(BARKS, BARKS3);
  HONEST.length = 0; HONEST.push(...HONEST3);
  SECTION_NAV.length = 0; SECTION_NAV.push(...NAV3);
  Object.assign(CARDS, CARDS3);
  TIPS.length = 0; TIPS.push(...TIPS3);
  Object.assign(DEADLINE_TEXT, { c1: '带路', no: '大爷', dest: '国道', label: '大爷还等你', missed: '跟丢了', arriveEarly: '上国道了，倒计时还剩 {n} 秒', arriveLate: '上国道了，倒计时过了 {n} 秒' });
}

STORY.cooldown.guideFar = 16;   // 落后时不要每 8 秒催一遍

export class Story3 extends Story {
  newRun() {
    this.s3 = { mid: -1, pend: false, pendT: 0, hold: false, navN: 0, half: false, tipG: false, tipE: false, goT: null, passed: false, honT: -99 };
    if (typeof document !== 'undefined') document.title = '第 ' + this.level.n + ' 段　' + this.level.title;   // 网页标题原来一直是「送机场」
    if (typeof document !== 'undefined') document.body.dataset.s3 = '';
    super.newRun();
  }
  get mids() { return MID; }
  lost() { const G = this.game.G; return !!(G && G.guide && G.guide.why); }
  get midHold() { return this.s3 && this.s3.hold; }   // main.js：这时规则不走

  key(k) {
    if (this.phase === 'mid') {
      if (this.s3.midT < 0.35) return true;   // 按住空格的自动重复不连翻
      if (k === ' ' || k === 'enter') this.showMid(this.s3.mid + 1);
      return true;
    }
    return super.key(k);
  }

  onEvent(e) {
    if (e.kind === 'state' || !this.game.G || this.phase !== 'play') { super.onEvent(e); return; }
    const S = this.s3, imp = { prio: STORY.prio.important };
    if (e.kind === 'deadline' && this.lost()) return;   // 已经跟丢了，不再说「来不及了」
    super.onEvent(e);
    switch (e.kind) {
      case 'roadend': S.pend = true; S.pendT = 0; this.dlg.bark('roadEnd', {}, { prio: STORY.prio.cut }); break;
      case 'roadgo': S.goT = e.t; break;
      case 'guidego': this.dlg.bark('guideGo', {}, Object.assign({ keep: 5 }, imp)); break;
      case 'guidelost':
        Events.emit({ kind: 'nav', src: 'story', t: e.t, text: '大爷看不见了' });
        this.flags.fifteen = true;
        this.s3.lostAt = e.t;
        this.dlg.bark('guideLost', {}, imp);
        break;
      case 'intel': S.navN++; if (S.navN >= 2) this.dlg.bark(S.navN === 2 ? 'navShut' : 'navAgain', {}, S.navN === 2 ? { prio: STORY.prio.important, keep: 6 } : {}); break;   // 新高速上那句还没露馅
      // FIXGOOSE：赶鹅过路。打断真话的只有玩家自己动手的三件事：钻过去、扎进去、顶上去
      case 'gateopen': if (this.game.G.cars[0].z < this.game.G.gates[0].z && !this.hon.act) this.dlg.bark('gateOpen', {}, { keep: 1 }); break;
      case 'gatepass': if (e.early) this.gooseShout('gateEarly'); break;
      case 'gateburst': S.gooseT = e.t; this.gooseShout('gateBurst'); break;
      case 'gatepeck': S.gooseT = e.t; if (e.n === 1 || !this.hon.act) this.gooseShout('gatePeck'); break;
      case 'gatehonk': if (!this.hon.act) this.dlg.bark(e.by !== 'player' ? 'gateNpcHonk' : e.dull ? 'gateHonkDull' : 'gateHonk', {}, { keep: 1.5 }); break;
      case 'gatestrag': if (e.what === 'back' && !this.hon.act && this.game.G.cars[0].z < this.game.G.gates[0].z) this.dlg.bark('gateBack', {}, { keep: 1 }); break;
      case 'crash': S.gooseT = e.t; break;
      case 'narrowwall': this.dlg.bark('wall'); break;
    }
  }

  observe() {
    const G0 = this.game.G;
    if (G0 && this.phase === 'play' && !this.behindTractor(G0, G0.cars[0])) this.crawlT = 0;
    super.observe();
    const G = this.game.G, S = this.s3; if (!G || this.phase !== 'play' || !G.guide) return;
    const p = G.cars[0], g = G.guide, u = G.guideCar;
    if (p.finished || p.out) return;
    if (S.lostAt !== undefined && S.lostAt !== null && G.t - S.lostAt > 4) {   // 跟丢以后导航接话，路通回一句
      S.lostAt = null;
      Events.emit({ kind: 'nav', src: 'story', t: G.t, text: '导航：已为您重新规划，前方鱼塘' });
      this.dlg.bark('guideLost2', {}, { prio: STORY.prio.important, keep: 5 });
    }
    if (g.st === 'lead' || g.st === 'done') {
      const gap = u.z - p.z;
      if (gap > 120 && g.st === 'lead' && p.v < u.v) this.dlg.bark('guideFar');
      if (gap < -8 && g.st === 'lead' && !S.passed) { S.passed = true; this.dlg.bark('guidePass'); }
      if (!S.tipG && S.goT !== null && G.t - S.goT > 9) { S.tipG = true; if (this.tips) this.tips.fire('cue.s3guide', {}); }
    }
    const gt = G.gates && G.gates[0];
    // FIXGOOSE：「竿子！停停停」等看得清赶鹅的人了（80 米内）、车还在跑才喊（第一次玩的人：190 米外喊的时候画面里没有竿子）
    if (gt && gt.herd && !S.stopSaid && (gt.st === 'pre' || gt.st === 'cross') && gt.z - p.z < 80 && gt.z - p.z > 12 && p.v > 8) { S.stopSaid = true; this.dlg.bark('gateStop', {}, { prio: STORY.prio.important, keep: 2 }); }
    if (gt && !S.tipE && gt.st !== 'wait' && gt.st !== 'open' && p.z < gt.z && gt.z - p.z < 110 && p.v < 6) { S.tipE = true; S.tipT = G.t; if (this.tips) this.tips.fire('cue.s3geese', {}); }
  }

  // 「对面有车！」只在对面 120 米内真有车时说
  scream(trigger, vars) {
    if (trigger === 'wrongLane') { const G = this.game.G, p = G.cars[0]; if (G.traf.some((o) => o.kind === 'onc' && Math.abs(Drive.ox(o) - 1) < 1 && o.z > p.z && o.z - p.z < 120)) trigger = 'wrongOnc'; }
    return super.scream(trigger, vars);
  }

  // 「前面是拖拉机……」只在前面真有拖拉机时说（story.js 按段和车速判断，这里再挡一道）
  behindTractor(G, p) { return G.traf.some((o) => o.veh === 'tractor' && o.kind === 'slow' && o.z > p.z && o.z - p.z < 60); }

  // FIXGOOSE：被鹅吓到的那一声：真话说到一半就打断成尖叫，没在说就直接喊
  gooseShout(trigger) {
    if (this.clock - this.cutAt < 2) return;
    if (this.hon.act && this.cut()) return;
    this.mood.scream(this.clock); this.dlg.bark(trigger, {}, { prio: STORY.prio.cut, scream: true, keep: 1 });
  }

  // 停在鹅前面（或者排在后面）：路通说真话。一段说完还停着，隔一会儿说下一段；钻过去、扎进去、顶上去会打断
  honest(G, p, t) {
    super.honest(G, p, t);
    const H = this.hon, S = this.s3, g = G.gates && G.gates[0];
    if (!g || g.st === 'wait') return;
    if (H.act) {
      S.honT = t;
      if (g.st !== 'open' && p.v > 3 && p.z < g.z && g.z - p.z < 40) this.cut();   // FIXGOOSE：鹅还在过、真的往鹅那边开起来了才打断（鹅走完以后正常起步不算）
      return;
    }
    const before = p.z < g.z && g.z - p.z < 240;
    if (!before || this.stopT < STORY.honestStopDelay || t - S.honT < 2.2) return;   // FIXGOOSE：鹅走完以后还排在队里没动，接着说（原来鹅一走完就不说了，后半段干等）
    // FIXGOOSE：乱的时候不开口：刚撞过 / 被扑 / 被啄 3 秒内、打滑、正踩着油门；说明框刚出来的头 3 秒也让给它
    if (G.input.gas || p.slide > 0 || t - (S.gooseT ?? -99) < 3 || t - (S.tipT ?? -99) < 3) return;
    if ((this.dlg.cur && this.dlg.cur.prio >= STORY.prio.honest) || this.dlg.queue.some((q) => q.prio >= STORY.prio.honest)) return;
    if (H.pend) { const q = H.pend; H.pend = null; this.beat(q.i, q.beat); }
    else if (H.next < HONEST.length) this.beat(H.next++, 0);
  }

  // 每帧（真实秒）。dt > 0 只有真的在玩（或 simframes）：快进 / 走查不放路尽头那一段
  frame(dt) {
    const S = this.s3;
    if (this.phase === 'mid') { S.midT += dt; }   // 回放时由 main.js 自动翻（F1-fix）
    if (S.pend && dt > 0 && this.phase === 'play') {
      S.hold = true; S.pendT += dt;
      if (S.pendT >= 1.0) { S.pend = false; this.startMid(); }
    }
    super.frame(dt);
  }
  startMid() {
    this.s3.mid = 0;
    this.midLaugh = true;
    if (!this.playMidLaugh()) this.showMid(0);
  }
  playMidLaugh() {
    const L = this.laugh;
    if (!L) { this.laughLog.push({ card: 'seg3_end', how: 'missing', sec: 0 }); this.midLaugh = false; return false; }
    this.phase = 'laugh'; this.laughT = 0; this.laughSeen++; this.mood.force('calm'); this.dlg.clear(); this.render();
    try { L.play({ onDone: () => this.laughDone('done') }); } catch (e) { console.error(e); this.laughDone('error'); return true; }
    if (!L.playing) this.laughDone('error');
    return true;
  }
  laughDone(how) {
    if (!this.midLaugh) { super.laughDone(how); return; }
    if (this.phase !== 'laugh') return;
    this.midLaugh = false;
    this.laughLog.push({ card: 'seg3_end', how, sec: +this.laughT.toFixed(2) });
    this.showMid(0);
  }
  showMid(i) {
    if (i >= this.mids.length) {   // 卡片看完：规则接着走（路尽头的 hold 在规则里继续数）
      this.s3.hold = false; this.s3.mid = -1; this.phase = 'play'; this.mood.force(null); this.render(); return;
    }
    this.s3.midT = 0;
    this.s3.mid = i; this.phase = 'mid'; this.mood.force('talk'); this.dlg.clear(); this.render();
  }

  // 结尾卡按跟丢没跟丢换字
  showEnding(i, opt) {
    for (const c of CARDS.ending) if (c.ok) c.text = this.lost() ? c.lost : c.ok;
    super.showEnding(i, opt);
    const cur = this.phase === 'ending' ? CARDS.ending[this.cardIdx] : null;
    document.body.dataset.s3 = cur && cur.id === 'seg3_lost' ? 'pond' : '';   // world3.js 看它：跟丢卡背后的画面搬到鱼塘边
  }
  cardVars() { return Object.assign(super.cardVars(), { late: this.lost() }); }
  resultHtml(sk) {
    const G = this.game.G, p = G.cars[0], all = G.cars.filter((c) => c.rival);
    const rank = 1 + all.filter((c) => c.finished && c.finishT < (p.finishT || Infinity)).length;
    CARDS.result.fact = '抢出口：第 ' + rank + ' 个出来，一共 ' + (all.length + 1) + ' 辆。';
    return super.resultHtml(sk);
  }

  render(force = false) {
    if (this.phase !== 'mid') { super.render(force); return; }
    const c = this.mids[this.s3.mid], key = 'mid:' + this.s3.mid;
    if (key === this.cardKey) return;
    this.cardKey = key;
    const say = c.say.map(([w, t]) => `<p class="line"><b>${esc(w)}：</b>“${esc(t)}”</p>`).join('');
    this.root.innerHTML = `<div class="card c-${c.id}">${c.pic === false ? '' : this.pic(c.id)}<p>${esc(c.text)}</p>${say}<div class="hint">${esc(CARDS.next)}</div></div>`;
    this.root.classList.add('on');
    document.body.classList.add('cards');
    this.wirePics();   // FIXUI：图片失败走重试（story.js）
  }
}

export const PACK = { Story: Story3, apply: applyLines3, makeDriver: makeDriver3, sound: (s) => new Seg3Sound(s) };   // SND：sound
