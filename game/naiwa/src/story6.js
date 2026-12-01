// 第 6 段「回头」的剧情。没有大笑，没有倒计时判定。
//   去程：路通在车上；羊群前他下车帮人赶羊（规则事件 owoff → 卡片 seg6_off），之后车上只有导航说话，副驾空着
//   桥后面：卡片 seg6_bridge、seg6_seat → 规则接着走，大钟在走，玩家按住转向键才掉头（C.roadEnd.turn）→ 卡片 seg6_turn → 回程
// 用法和 story3.js 一样：applyLines6() 要在建 Hud / Story 之前调用。
import { FX } from './fxconfig.js';
import { STORY } from './storyconfig.js';
import { BARKS, CARDS, HONEST, SECTION_NAV, DEADLINE_TEXT, SPEAKERS } from './lines.js';
import { TIPS } from './tipsconfig.js';
import { Story } from './story.js';
import { Story3 } from './story3.js';
import { Seg6Sound } from './audio6.js';   // SND
import { makeDriver6 } from './testdrive6.js';
export { makeDriver6 };   // 旧名字，框架和说明里写着

const C = CONFIG;
// 掉头那一刻的大钟：和别的段同一个「追飞机还剩」，这一段只显示、不判定（占位，和各段的数字一起定）
const CHASE = 300;

// 导航的话
const NAV6 = {
  enter:    ['前方进入单行路。'],
  enter2:   ['全程不能掉头。'],
  sheepNav: ['前方有羊，请等待。'],
  noStop: ['本路段禁止停车。'],
  noStop2: ['后方来车，请勿停车。'],
  noStop3: ['前方两公里无停车点。'],
  gateOpen: ['道路已畅通。'],
  nag:      ['本路段禁止停车。', '后方车辆正在等待。', '请尽快通行。'],
  bridge:   ['危桥，限一车通过。'],
  turnAsk:  ['前方畅通，请直行。', '请继续直行。', '您已停车。'],
  wrong:    ['您正在单行路上逆行。'],
  far:      ['您正在远离目的地。'],
  crashNav: ['已偏离路线。', '正在重新规划。'],
  turned: ['您已偏离路线。'],
  bridge2:  ['桥面塌陷，单边通行。'],
  turnBack: ['请在前方掉头。', '请掉头。'],
  near:     ['目的地在您身后。'],
};
// 路通的话：只有下车以前
const LT6 = {
  ow1:   ['单行路好，对面没车。'],
  ow2:   ['开过了就回不了头。'],
  ow3:   ['连个拐出去的口都没有'],
  sheep: ['停停停，羊！'],
  honk:  ['你按羊也不走快。'],
  move:  ['走完了，你往前挪挪。'],
  move2: ['别挡着后面，我马上来'],
  crash: ['单行路你也能撞上！', '看路，看路。'],
};

const MID6 = {
  off: [{ id: 'seg6_off', text: '羊走得很慢。路通把书往副驾上一放，开门下车。', say: [['路通', '我下去帮一把，马上回来。']] }],
  far: [{ id: 'seg6_far', pic: false, text: '路通还在羊那边，车没法停下来等他：后面的车一直催着，这条路没有一处能停。又开了四公里，旁边一直没有人说话。', say: [] }],
  bridge: [
    { id: 'seg6_bridge', text: '桥在身后塌了一块，只剩一条边。后面的车都不敢走了，路通搭谁的车也过不来。', say: [] },
    { id: 'seg6_seat', text: '奶蛙等着旁边有人叫。没有人叫。副驾是空的，只有一本书。', say: [['导航', '前方畅通，请继续直行。']] },
  ],
  turn: [{ id: 'seg6_turn', text: '单行路，不能掉头。奶蛙掉了头。对面开过来的，是整条路的车。', say: [['导航', '您已偏离路线。您正在逆行。']] }],
};

const RESULT_PARTS = ['单行路逆行 {wrong} 次', '超速 {spd} 段'];
const CARDS6 = {
  title: { title: '第 6 段　回头', hint: '空格 / 回车 开始　　L 看以前的对局', skip: '', skipOn: '开', skipOff: '关' },
  opening: {
    lines: ['上一段，警车开道，奶蛙把一个发烧的孩子送到了医院，孩子没事。路通没赶上飞机，改签的是明天那班。奶蛙开车送他回家，要比那班飞机先到家。', '白天，山里。导航：追飞机还剩五分钟，照现在的速度，晚到三分钟。', '它挑了一条单行路，两条道都往一个方向开。路通说，这种路最省心。', '奶蛙挂挡。'],
    hint: '空格 / 回车 出发',
  },
  arrested: { id: 'arrested', lines: ['奶蛙被带走了。'], hint: '空格 / R　再来一次　　V 看这一局的回放　　L 所有对局' },
  ending: [
    { id: 'seg6_stone', get img() { return window.__story && window.__story.lost() ? 'seg6_walk' : 'seg6_stone'; },   // ART 没走到（车撞停）用另一张图
      ok: '路通坐在路边的石头上，旁边站着一只羊。他在查明天的大巴。', lost: '车撞停了。过了很久，路上走来一个人，牵着一只羊。',
      say: { who: '路通', onTime: '……你怎么回来了。', late: '{walk}' } },
    { id: 'seg6_in', pic: false, text: '上车。没有人说话。' },
    { id: 'seg6_scold', pic: false, text: '过了一会儿，路通开始骂。一直骂到下一段。', say: { who: '路通', text: '你有病啊？单行路你掉头？整条路都是对面来的车！' } },
  ],
  result: Object.assign({}, CARDS.result, {
    title: '第 6 段　完', time: '回程用时 {time} 秒', early: '接到路通了', lateBy: '车停在半路', fact: '导航一共说了 {far} 次：您正在远离目的地。',
    scoreParts: RESULT_PARTS,
    noTickets: '一张罚单都没有。这条路上没有警察，也没有电子眼。',
  }),
};

const TIPS6 = [
  { id: 's6_oneway', on: 'cue.s6oneway', prio: 4, dur: 6.5, keep: 8, once: true,
    title: '单行路', body: '两条道都往前开，对面不会有车。慢车挡着就换到另一条道（A / D）。全程不能掉头，也没有路口。' },
  { id: 's6_sheep', on: 'cue.s6sheep', prio: 5, dur: 6, keep: 6, once: true, until: ['gatepass'],
    title: '羊', body: '放羊的在前面拦车，冲不过去，停下等羊走完。按喇叭（H）羊会停住回头看。走完以后踩油门（W）才走。' },
  { id: 's6_bridge', on: 'cue.s6bridge', prio: 4, dur: 6, keep: 6, once: true,
    title: '危桥', body: '桥只剩右边一条道，到桥头车会自动并过去；桥上有车就先等着。' },
  { id: 's6_wrong', on: 'cue.s6wrong', slow: true, prio: 5, dur: 7.5, keep: 12, once: true,
    title: '逆行', body: '两条道都是迎面来的车。小车远远看见你会往另一条道让，大车不让。看准空的那条道换过去（A / D）。这条路上没有警察和电子眼，逆行只记账，不罚分。' },
  { id: 's6_bay', on: 'cue.s6bay', prio: 4, dur: 6.5, keep: 5, once: true,
    title: '错车道', body: '右边加宽的那一段能停车：按 D 钻进去，等大车过去再按 A 出来。也可以不躲，从两辆大车中间挤。撞上不扣分，撞到第六次车就停了。' },
];

export function applyLines6() {
  for (const k in BARKS) BARKS[k] = { lines: [] };
  for (const k in NAV6) BARKS[k] = { who: 'nav', lines: NAV6[k] };
  for (const k in LT6) BARKS['lt_' + k] = { lines: LT6[k] };
  FX.nearMiss.word = '好险！'; FX.nearMiss.whipAmp = 0; FX.nearMiss.dur = 0.7;   // 险险错开：不甩镜头，字写「好险！」
  HONEST.length = 0; SECTION_NAV.length = 0;
  Object.assign(CARDS, CARDS6);
  TIPS.length = 0; TIPS.push(...TIPS6);
  Object.assign(DEADLINE_TEXT, { c1: '', no: '', dest: '', label: '', missed: '', arriveEarly: '看见他了', arriveLate: '看见他了' });
}

const CSS = `#s6info{position:absolute;left:64%;top:14px;transform:translateX(-50%);z-index:30;background:#fff;border:3px solid #111;padding:5px 16px;font:700 20px/1.3 "Microsoft YaHei",sans-serif;color:#111;white-space:nowrap}
#s6info.back{background:#c62f2a;color:#fff}
#s6info.hit{background:#ffd21f;color:#111;transform:translateX(-50%) scale(1.2)}
#s6turn{position:absolute;left:50%;top:24%;transform:translateX(-50%);z-index:31;text-align:center;font-family:"Microsoft YaHei",sans-serif;color:#111}
#s6turn .h-board{display:block!important;position:static;transform:none;transform-origin:50% 50%;width:300px;height:82px;margin:38px auto 66px;scale:2}
#s6turn .k{background:#fff;border:4px solid #111;padding:8px 28px;font-size:30px;font-weight:800}#s6turn .b{height:14px;border:4px solid #111;border-top:0;background:#fff}#s6turn .b i{display:block;height:100%;width:0;background:#f2b705}
body.cards #s6info,body.cards #s6turn{display:none!important}`;

export class Story6 extends Story3 {
  get mids() { return MID6[this.midSet] || []; }
  newRun() {
    this.midSet = 'bridge';
    this.s6 = { farN: 0, farT: 12, near: false, wrong: 0, nagT: 0, askT: 0, said: {}, pendAt: 0 };
    super.newRun();
  }
  lost() { const e = this.game.endInfo; return !!(e && e.wreck); }
  onBoard() { const G = this.game.G; return !!(G && G.ow && (G.ow.offT === null || this.offPend())); }
  offPend() { return !!(this.s3 && this.s3.pend && this.midSet === 'off'); }   // 下车那张卡还没弹出来：人先留在车上，卡翻完再站到外面   // 路通还在车上
  // 导航的气泡是黑底白字，尖叫样式把底色换成白的，字就看不见了：导航说的不用尖叫样式。撞车：路通在就路通说，不在就导航说
  scream(trigger, vars) {
    if (trigger === 'crash') trigger = this.onBoard() ? 'lt_crash' : 'crashNav';
    if (trigger.startsWith('lt_')) return super.scream(trigger, vars);
    return this.dlg.bark(trigger, vars, { prio: STORY.prio.scream });
  }
  startMid() { this.showMid(0); }   // 这一段没有大笑
  pendMid(set) { this.midSet = set; this.s3.pend = true; this.s3.pendT = 0; this.s6.pendAt = this.game.G.t; }
  say(key, opt) { this.dlg.bark(key, {}, Object.assign({ prio: STORY.prio.important, keep: 6 }, opt)); }
  once(key) { if (this.s6.said[key]) return false; this.s6.said[key] = true; return true; }

  frame(dt) {
    const ck = window.__cockpit, bd = document.querySelector('#hud .hud-top .h-board');
    if (ck && ck.psg) ck.psg.seat.visible = this.onBoard() || this.boarded();   // 路通下车以后副驾空着
    if (bd) bd.style.display = 'none';
    if (this.s3.pend && this.game.G.t - this.s6.pendAt > 1.5) this.s3.pend = false;   // 快进过去的卡片不补放
    super.frame(dt);
    if (this.s6.walkT !== undefined && !this.s6.walkDone && this.clock - this.s6.walkT > 3.9) this.showEnding(1);
    this.overlay();
  }

  // 到了终点车滑停：速度表跟着画面降到 0，「正在：超速」收起（规则里的速度停在冲线那一刻，只改给界面看的那一份）
  stopHud() {
    const g = this.game, snap = g.snapshot.bind(g), v = window.__view;
    g.snapshot = () => { const s = snap(), p = g.G && g.G.cars[0]; if (p && p.finished) { const k = Math.max(0, 1 - ((v && v.arriveClock) || 0) / 2.6); s.kmh *= k; s.speeding = false; s.violations = []; } return s; };
  }

  // 屏幕上的两块：顶上一条「单行路 / 逆行」；桥后面的出发屏（放大）和掉头提示
  overlay() {
    const G = this.game.G;
    if (!this.ui6) {
      this.stopHud();
      if (window.__fx) { const f = window.__fx, near = f.nearMiss.bind(f); f.nearMiss = (G, ox, oz) => { near(G, ox, oz); const w = f.words[f.words.length - 1], q = G.cars[0]; if (w) { w.x = q.x; w.z = q.z + 8; w.h = 3.4; } }; }   // 「好险！」放在自己车上方：原来跟着对面那辆车，车一擦过去字就落到左下的小窗后面，只剩半个字
      const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
      const a = document.createElement('div'), b = document.createElement('div'); a.id = 's6info'; b.id = 's6turn';
      b.innerHTML = '<div class="h-board"><div class="h-brow h-bhead"><span>航班</span><span>目的地</span><span>追飞机还剩</span></div><div class="h-brow"><span class="h-fl">改签</span><span class="h-dest">山外</span><span class="h-dl"></span></div></div><div class="k">单行路，不许掉头。按住 A 或 D　硬掉头，回去接路通</div><div class="b"><i></i></div>';
      document.querySelector('#hud').parentNode.append(a, b); this.ui6 = { a, b, n: b.querySelector('.h-dl'), i: b.querySelector('.b i') };
    }
    const U = this.ui6, play = !!G && this.phase === 'play' && this.game.state === 'driving', ask = play && this.game.turnReady() && !this.s3.pend;
    U.a.style.display = play && !ask ? '' : 'none'; U.b.style.display = ask ? '' : 'none';
    if (!play) return;
    const back = !!(G.roadEnd && G.roadEnd.go), p = G.cars[0];
    const hits = back ? p.crashLog.filter((q) => q.z >= C.roadEnd.z).length : 0;   // 撞车：这一条放大变黄一下；险险错开没有
    if (hits > (this.s6.hits || 0)) this.s6.hitT = G.t;
    this.s6.hits = hits;
    U.a.className = back ? (G.t - (this.s6.hitT ?? -9) < 1.2 ? 'back hit' : 'back') : '';
    U.a.textContent = back ? '↓ 单行路逆行中　离路通 ' + (Math.max(0, C.trackLen - p.z) / 1000).toFixed(1) + ' 公里　撞了 ' + hits + ' / ' + C.wreckAt : '↑ 单行路　全程不能掉头';
    if (ask) {
      const s = Math.max(0, Math.ceil(CHASE - G.t));
      U.n.textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
      U.i.style.width = Math.min(100, (G.roadEnd.turn || 0) / C.roadEnd.turn * 100) + '%';
    }
  }

  onEvent(e) {
    if (e.kind === 'nav') return;
    if (!/^gate(?!pre)/.test(e.kind)) super.onEvent(e);   // FIX6：第 3 段鹅的台词（空当、钻过去、啄车……）这一段不用
    const G = this.game.G; if (!G || this.phase !== 'play') return;
    if (e.kind === 'crash' && window.__fx) window.__fx.words = [];   // 撞上了：「好险！」不留在画面上
    if (e.kind === 'owoff') this.pendMid('off');
    if (e.kind === 'gatehonk' && e.by === 'player' && this.onBoard() && this.once('honk')) this.say('lt_honk');
    if (e.kind === 'gatelock' && window.__view) window.__view.shake(0.3, 0.5);   // 抱死刹停
    if (e.kind === 'roadend') this.pendMid('bridge');
    if (e.kind === 'roadgo') { this.pendMid('turn'); this.say('turned', { prio: STORY.prio.cut }); }   // 掉头那一刻盖掉「请直行」
    if (e.kind === 'vioStart' && e.key === 'wrong' && this.s3.goT !== null && this.s6.wrong++ === 0) { this.dlg.bark('wrong', {}, { keep: 6 }); if (this.tips) this.tips.fire('cue.s6wrong', {}); }
  }
  observe() {
    super.observe();
    const G = this.game.G, S = this.s6; if (!G || this.phase !== 'play') return;
    const p = G.cars[0], dt = C.dt; if (p.finished || p.out) return;
    const L = this.level, gt = G.gates[0];
    if (this.s3.goT === null) {   // 去程
      if (G.t > 0.6 && this.once('enter')) this.say('enter');
      if (G.t > 3 && this.once('enter2')) this.say('enter2');
      if (G.t > 6 && this.onBoard() && this.once('ow1')) this.say('lt_ow1');
      if (G.t > 5 && this.once('tip1') && this.tips) this.tips.fire('cue.s6oneway', {});
      if (p.z > 260 && this.onBoard() && this.once('ow2')) this.say('lt_ow2');
      if (p.z > 470 && this.onBoard() && this.once('ow3')) this.say('lt_ow3');
      if (gt.st !== 'wait' && p.z > gt.z - 150 && this.onBoard() && this.once('sheep')) { this.say('lt_sheep', { prio: STORY.prio.cut }); if (this.tips) this.tips.fire('cue.s6sheep', {}); }
      if (G.ow.offT !== null && gt.st !== 'open' && G.t - G.ow.offT > 3 && this.once('sheepNav')) this.say('sheepNav');
      // 羊走完了还停着：导航催（后面的车按喇叭在 audio6.js）
      if (gt.st === 'open' && p.v < 0.5 && p.z < L.bridges[0][0]) { S.nagT += dt; if (S.nagT > 5) { S.nagT = 0; this.say('nag'); } }
      // 是他让往前挪的：赶着羊回头喊；这条路不许停，后面的车推着走
      const off = G.ow.offT;
      if (off !== null && gt.st === 'open' && this.once('move')) this.dlg.bark('lt_move', {}, { prio: STORY.prio.cut, dur: 1.9 });
      if (off !== null && gt.st === 'open') { S.openT ??= G.t; if (G.t - S.openT > 1.9 && this.once('move2')) this.dlg.bark('lt_move2', {}, { prio: STORY.prio.cut, dur: 2 }); if (G.t - S.openT > 4.1 && this.once('noStop')) this.say('noStop', { prio: STORY.prio.cut }); }
      if (off !== null && p.z > gt.z + 70 && this.once('noStop2')) this.say('noStop2');
      if (off !== null && p.z > gt.z + 190 && this.once('noStop3')) this.say('noStop3');
      if (p.z > 1110 && this.once('far')) this.pendMid('far');
      if (p.z > L.bridges[0][0] - 190 && this.once('bridge')) { this.say('bridge'); if (this.tips) this.tips.fire('cue.s6bridge', {}); }
      // 桥后面停着：不掉头就一直催，不替玩家掉
      if (this.game.turnReady()) { S.askT += dt; if (S.askT > 4.5) { S.askT = 0; this.say('turnAsk'); } }
      return;
    }
    const t = G.t - this.s3.goT;
    if (t > S.farT) {   // 固定 24 秒一句，每三句换一句「请掉头」
      S.farT += 24;
      this.dlg.bark(S.farN % 3 === 2 ? 'turnBack' : 'far', {}, { prio: STORY.prio.important });
      S.farN++;
    }
    if (p.z > L.bridges[1][0] - 75 && this.once('bridge2')) { this.say('bridge2', { prio: STORY.prio.cut }); }
    // 回程的桥：只剩一条边，走在上面一直在抖
    if (p.z > L.bridges[1][0] && p.z < L.bridges[1][1] && G.t - (S.shkT ?? -9) > 0.45) { S.shkT = G.t; if (window.__view) window.__view.shake(0.16, 0.3); }
    if (p.z > L.bays[0][0] - 170 && this.once('bay') && this.tips) this.tips.fire('cue.s6bay', {});
    if (!S.near && C.trackLen - p.z < 350) { S.near = true; this.dlg.bark('near', {}, { prio: STORY.prio.important }); }
  }
  // 路通走了多远 = 车停的地方到终点（他下车的地方）还剩的路，按规则里的真实米数
  walkLine() {
    const left = C.trackLen - this.game.G.cars[0].z, km = Math.round(left / 1000);
    return km < 1 ? '我走了几百米。' : '我走了' + '一两三四五六'[km - 1] + '公里。';
  }
  cardVars() { return Object.assign(super.cardVars(), { late: this.lost(), walk: this.walkLine() }); }
  // 终点：第一张卡（坐在石头上）翻过去以后，先看他站起来走到副驾上车，再接「上车」那张卡；按空格跳过
  boarded() { const S = this.s6; return !!(S.walkDone || (S.walkT !== undefined && this.clock - S.walkT > 3.1)); }
  showEnding(i, opt = {}) {
    const S = this.s6;
    if (S.walkT !== undefined && !S.walkDone) { S.walkDone = true; return super.showEnding(1, opt); }
    if (i === 1 && !S.walkDone && !opt.noLaugh && !this.lost()) { S.walkT = this.clock; this.phase = 'arrival'; this.endT = Infinity; this.dlg.clear(); this.render(); return; }
    super.showEnding(i, opt);
  }
  resultHtml(sk) {
    const n = this.dlg.log.filter((l) => l.who === SPEAKERS.nav && l.text === NAV6.far[0]).length;
    CARDS.result.fact = n ? '导航一共说了 ' + n + ' 次：您正在远离目的地。' : '';
    const p = this.game.G.cars[0], hits = p.crashes - (p.crash0 || 0);   // 和回程顶上那条「撞了 N / 6」同一个数
    CARDS.result.scoreParts = RESULT_PARTS.concat(hits > 0 ? ['撞了 ' + hits + ' 次'] : []);
    return Story.prototype.resultHtml.call(this, sk);
  }
}

export const PACK = { Story: Story6, apply: applyLines6, makeDriver: makeDriver6, sound: (s) => new Seg6Sound(s) };   // SND：sound
