// 剧情第 7 段「拆车」：台词、卡片、说明框、触发。
// 做法：载入这个文件时把公共台词表（lines.js / tipsconfig.js）里的内容原地换成这一段的（公共文件一个字不改），
// 触发写在 Story7（继承 story.js 的 Story）。只观察模拟，不改规则状态。
import { Story } from './story.js';
import { STORY } from './storyconfig.js';
import { BARKS, HONEST, SECTION_NAV, CARDS, DEADLINE_TEXT, SPEAKERS } from './lines.js';
import { TIPS } from './tipsconfig.js';
import { Sound7 } from './audio7.js';
import { FuelHud7 } from './fuelhud7.js';
import { Events } from './events.js';
import { makeDriver7 } from './testdrive7.js';

export const PARTS_NAME = { hubcap: '轮毂盖', fender: '翼子板', bumper: '保险杠', mirror: '后视镜', door: '车门', trunk: '后备箱盖', hood: '引擎盖', brake: '刹车片', roof: '车顶', shell: '外壳' };

export const L7 = {
  nav: '照限速开，到山顶比飞机晚三分钟。',    // 守规矩平均 425 秒 − 限时 257 秒 ≈ 165 秒
  open: '三分钟，这车太沉了。',
  // 快到窄处：导航报一句，路通接一句
  near: {
    truck: ['前方故障车占道，请靠右慢行。', '路肩就那么点宽'],
    rock: ['前方落石。', '从石头边上蹭过去'],
    pair: ['前方大货车并排行驶。', '踩住，从中间挤过去'],
    bar: ['前方限高一米四。', '咱们一米五。'],
    slope: ['前方连续下坡，请控制车速。', '刹车别踩太久'],
    bridge: ['前方窄桥，请会车让行。', '对面来了辆大的'],
    tree: ['前方道路有树倒伏。', '又是路肩'],
  },
  clean: '……居然没碰着。',
  block: ['{p}替我们挡了一下！', '它压上{p}了', '警车收了我们的{p}'],
  station: { near: '加油站，排队的不少', in: '排着吧', svc: '加油员看了我们一眼', cut: '插一个插一个', done: '够到山顶了', short: '还是悬', skip: '不加了？……行' },
  fuelOut: '没声了。', fuelWarn: '灯亮了。油灯。',
  summit: '剩下的，一起走吧。',
  // 撞一下掉一样：路通的悼词（第一句是段落表的原话，比 10 个字长）
  elegy: {
    bumper: '保险杠，二〇一九到今天。',
    hubcap: '轮毂盖，滚远点也好。',
    fender: '翼子板，替我擦过墙。',
    mirror: '后视镜，看过不少后路。',
    door: '车门，从来没关严过。',
    hood: '引擎盖，先走一步。',
    brake: '刹车片，二〇一九到今天。',
    trunk: '后备箱盖，一路走好。',
    roof: '车顶，它自由了。',
    shell: '剩下的，下辈子见。',
  },
  // 到山顶一起掉的：一口气把名字念完（summit）
  more: ['没东西可掉了。', '撞到椅子了！', '它还能掉什么？'],   // 掉完以后又撞
  seeLaofei: { door: '驾照。车门呢？', trunk: '后面的盖呢？', roof: '你车顶呢？', shell: '你车呢？' },   // 被拦时按掉到哪一样问
};
const LAUGH_DELAY = 0.9;       // 车顶飞起来以后多久放大笑（模拟秒，让它先飞起来）
const LAUGH_AFTER = 0.2;       // 大笑放完以后多久念车顶的悼词
const BEND_COVERS = ['bend', 'hill'];

Object.assign(BARKS, {
  start:          { lines: [] },
  speedFirst:     { lines: ['限速{limit}，随你。'] },
  speedAgain:     { lines: ['表盘还在，挺好', '再快就散了', '我听见螺丝响'] },
  speedFar:       { lines: ['前面是弯前面是弯', '这车还能这么快？', '零件跟不上了'] },
  redRun:         { lines: ['红灯……算了。', '山里谁管它红的'] },
  wrongLane:      { lines: ['对面是大车！', '有车有车有车', '靠山那边！'] },
  emergLane:      { lines: ['走吧走吧', '路肩外面是沟'] },
  nearMiss:       { lines: ['头发都吹歪了', '我看见他牙了', '贴着过去的！'] },
  crash:          { lines: [] },               // 撞车说悼词（Story7），不说原来那几句
  tail:           { lines: ['弯后面那辆跟上了', '后面有警车', '蹭一下，掉给他'] },
  tailOk:         { lines: ['走了走了走了', '他大概看不下去了'] },
  jamStuck:       { lines: ['大车在喘。', '前面全是大车。'] },
  jamLong:        { lines: ['它一小时爬几米？', '我下去推它吧'] },
  jamBypass:      { lines: ['还能这样。', '过来了过来了'] },
  fifteen:        { lines: ['快快快快快'] },
  deadlineMissed: { lines: ['飞机比我们快了', '没事，它又不等人'] },
  airport:        { lines: ['到顶了到顶了'] },
  laofeiFirst:    { who: 'laofei', lines: ['驾照。'] },
  laofeiAgain:    { who: 'laofei', lines: ['又是你。'] },
});

// 停下来的真话（岔路口的红灯、被拦、堵死）
HONEST.splice(0, HONEST.length,
  ['我其实有点怕到家。', '……更怕到不了。'],
  ['小时候坐大巴翻这座山，我一路吐。', '……今天一次都没顾上。'],
  ['我跟我妈说坐飞机回来。', '她说那得给你留一桌热的。'],
  ['这车你还要吗？', '……我是说，剩下的这些。'],
);

SECTION_NAV.splice(0, SECTION_NAV.length,
  '导航：前方山路，弯急坡陡。',
  '导航：连续弯道，请减速慢行。',
  '导航：前方岔路口，请直行。',
  '导航：前方临崖路段，没有应急车道。',
  '导航：大货车爬坡，行驶缓慢。',
);

Object.assign(DEADLINE_TEXT, { label: '追飞机还剩', missed: '赶不上了', no: '改签', dest: '山顶', arriveEarly: '到山顶了，倒计时还剩 {n} 秒', arriveLate: '到山顶了，倒计时过了 {n} 秒' });

// 说明框：只讲这一段独有的两样（规则：level7.js 的 partsDrop / noDmgSlow、copVis bend 52 / hill 48）
TIPS.splice(0, TIPS.length,
  { id: 'parts7', on: 'part', test: (e) => e.why === 'crash', slow: true, dur: 6.5, prio: 5, preempt: true,
    title: '掉零件', body: '掉一样，最高速度涨、油耗降，不扣分。剐蹭只慢一点，撞上去要打滑。' },
  { id: 'light7', on: 'cue.light', slow: true, dur: 8, prio: 6, preempt: true,
    title: '越破越轻', body: '这车太沉，开不快，油也撑不到山顶。每掉一样零件就更快更省油，全掉完快四成多。路上的窄处就是给你掉的。' },
  { id: 'pinch7', on: 'cue.pinch', dur: 7, prio: 5, preempt: true,
    title: '窄处', body: '只剩路肩那条口子。照直开过去剐掉一样；慢到时速 20 挪过去不掉，费时间；开进堵住的道会撞上。' },
  { id: 'fuel7', on: 'cue.fuel', dur: 7, prio: 5,
    title: '加油站', body: '油表绿：到得了。黄：再掉一两样才够。红：不加油到不了。靠右进站要排队；从队中间插进去算加塞，站后的警车可能罚你。' },
  { id: 'block7', on: 'tail', dur: 7, prio: 6, preempt: true,
    title: '用零件挡', body: '被警车跟着时撞一下：掉下来的大件会落在它轮前，把它绊停，不用装乖。后视镜、轮毂盖、刹车片太小，挡不住。' },
  { id: 'bend7', on: 'cue.bendCop', dur: 6, prio: 3, mark: 'cop',
    title: '弯后面', body: '这条路的警车躲在弯后面、坡后面，开到五十米左右才看得见。开过它的时候条过了「跟车」红线，它就跟上来。' },
);

CARDS.title = Object.assign({}, CARDS.title, { title: '第 7 段　拆车' });
CARDS.opening = {
  lines: ['黄昏。最后一段山路，翻过去就是家。', '路通从上一段一直骂到这里，骂到没词了。', '奶蛙把车门重新关了一遍，没关上。'],
  hint: '空格 / 回车 出发',
};
CARDS.arrested = { id: 'arrested7', lines: ['奶蛙被带走了。', '路通坐在山路边，怀里抱着一扇车门。'], hint: CARDS.arrested.hint };
CARDS.ending = [
  { id: 'top7', text: '山顶。停稳的那一下，剩下的也掉光了，只剩一个架子和几个座位。' },
  { id: 'lights7', text: '天黑下来。山下是个村子，灯一盏一盏亮着。', say: { who: '路通', text: '那个亮着的就是我家。' } },
  { id: 'still7', img: 'lights7', text: '停了一下。', say: { who: '路通', text: '他们没关灯。' } },
  { id: 'down7', pic: false, text: '', textEarly: '下坡。奶蛙挂上空挡，架子自己往村子里溜。', textLate: '下坡。奶蛙挂上空挡，架子自己往村子里溜。只是慢点。' },
];
Object.assign(CARDS.result, { title: '第 7 段　完', ticketAt: '第 {t} 秒' });

const ENDING7 = CARDS.ending.slice();
// 没油：段落表的「没赶上」——下来推车，推到下坡跳上去溜下山
const ENDING7_FUEL = [
  { id: 'push7', text: '半山腰，没油了。两个人下来推，推一段掉一样，推到山顶也只剩一个架子。' },
  ENDING7[1], ENDING7[2],
  Object.assign({}, ENDING7[3], { textEarly: '推到下坡，跳上去，溜下山。也到了，只是慢点。', textLate: '推到下坡，跳上去，溜下山。也到了，只是慢点。' }),
];

export class Story7 extends Story {
  newRun() {
    this.s7 = { roofT: null, laughing: false, after: null, more: 0, moreT: -99, bend: false, log: [], cues: {}, near: {}, warned: false, skipped: false, blockN: 0, pend: null };
    BARKS.laofeiFirst.lines = ['驾照。']; BARKS.laofeiAgain.lines = ['又是你。'];   // 上一局按零件换过，改回来
    super.newRun();
  }

  onEvent(e) {
    super.onEvent(e);
    const S = this.s7, G = this.game.G;
    if (e.kind === 'state' && e.from === 'countdown' && e.to === 'driving') {
      this.dlg.say({ who: SPEAKERS.nav, text: L7.nav, prio: STORY.prio.important, dur: 3.4, keep: 6, tag: 's7_nav' });
      this.dlg.say({ who: SPEAKERS.lutong, text: L7.open, prio: STORY.prio.important, keep: 8, tag: 's7_open' });
      return;
    }
    if (!G || this.phase !== 'play') return;
    if (e.kind === 'part') {
      S.log.push({ part: e.part, why: e.why, t: e.t });
      if (e.why !== 'top') {
        Events.emit({ kind: 'partmsg', src: 'game', t: e.t, text: '掉了：' + PARTS_NAME[e.part] });   // 消息栏：马上看得出掉的是哪样
        if (e.part !== 'roof') {
          const p = G.cars[0], big = CONFIG.debris.parts.includes(e.part);
          if (big && p.tailBy) S.pend = { part: e.part, t: e.t };   // 被跟着：先等它挡没挡住警车，只说一句
          else this.elegy7(e.part);
        }
      }
      if (e.part === 'roof' && e.why !== 'top') S.roofT = e.t;
      if (L7.seeLaofei[e.part]) { BARKS.laofeiFirst.lines = [L7.seeLaofei[e.part]]; BARKS.laofeiAgain.lines = ['又是你。', L7.seeLaofei[e.part]]; }
    } else if (e.kind === 'copblock') {
      if (S.pend && S.pend.part === e.part) S.pend = null;
      this.say7(L7.block[S.blockN++ % L7.block.length].replace('{p}', PARTS_NAME[e.part]), 2.2, 4, STORY.prio.cut);
    } else if (e.kind === 'station') {
      const f = this.game.snapshot().fuel, w = e.what === 'done' && f.range < f.need ? 'short' : e.what;
      this.say7(L7.station[w], 1.8, 3);
    } else if (e.kind === 'pinch') {
      if (e.res === 'clean' && ['truck', 'rock', 'bridge', 'tree'].includes(e.id)) this.say7(L7.clean, 1.8, 3);
    } else if (e.kind === 'fuelout') {
      this.say7(L7.fuelOut, 2.2, 4, STORY.prio.cut);
    } else if (e.kind === 'summit' && e.what === 'drop') {
      const left = S.log.filter((x) => x.why === 'top').map((x) => PARTS_NAME[x.part]);
      this.say7(left.length > 1 ? left.join('、') + '。' + L7.summit : left.length ? left[0] + '，你也走吧。' : '……没什么可掉的了。', 2.6, 4, STORY.prio.cut);
    } else if (e.kind === 'crash' && G.cars[0].parts >= 10 && !S.log.some((x) => x.t === e.t) && e.t - S.moreT > 12) {
      S.moreT = e.t;
      this.dlg.say({ text: L7.more[S.more++ % L7.more.length], prio: STORY.prio.scream, tag: 's7_more' });
    }
  }

  observe() {
    super.observe();
    const G = this.game.G, S = this.s7; if (!G || this.phase !== 'play') return;
    const p = G.cars[0];
    if (S.pend && G.t - S.pend.t > 0.8) { this.elegy7(S.pend.part); S.pend = null; }
    const cue = (k) => { if (!S.cues[k] && this.tips) { S.cues[k] = true; this.tips.fire('cue.' + k, {}); } };
    if (this.hud7) this.hud7.update(this.game);
    if (this.game.state === 'driving') {
      if (p.z > 60) cue('light');                       // 第一处窄处（520 米）之前讲清楚
      for (const q of G.pinch) {
        const d = q.P.z - p.z;
        if (S.near[q.id] || d > 190 || d < 0) continue;
        S.near[q.id] = true;
        this.dlg.say({ who: SPEAKERS.nav, text: L7.near[q.id][0], prio: STORY.prio.important, dur: 2, keep: 3, tag: 's7_nav_' + q.id });
        this.dlg.say({ who: SPEAKERS.lutong, text: L7.near[q.id][1], prio: STORY.prio.important, dur: 1.7, keep: 4, tag: 's7_near_' + q.id });
        if (q.P.slot) cue('pinch');
      }
      const st = CONFIG.station, dz = st.a - p.z;
      if (dz < 260 && dz > 0 && !S.near.station) { S.near.station = true; cue('fuel'); this.say7(L7.station.near, 1.8, 3); }
      if (!S.skipped && p.z > st.b && !p.stIn) { S.skipped = true; this.say7(L7.station.skip, 1.8, 3); }
      if (!S.warned && p.fuel < CONFIG.fuel.start * 0.18 && !p.fuelOut) { S.warned = true; this.say7(L7.fuelWarn, 2, 3); }
    }
    if (!S.bend && this.tips && this.game.state === 'driving') {   // 第一次有弯后 / 坡后的警车进了看得见的距离
      const u = G.cops.find((o) => BEND_COVERS.includes(o.cover) && o.st === 'idle' && o.z - p.z > 0 && o.z - p.z <= o.visD);
      if (u) { S.bend = true; this.tips.fire('cue.bendCop', { cop: u.id }); }
    }
    // 测试快进（没有实时帧循环，不放大笑）时，车顶的悼词照样说
    if (S.roofT !== null && !this.s7Live() && G.t - S.roofT >= LAUGH_DELAY) { S.roofT = null; this.roofElegy(); }
    if (S.after !== null && G.t >= S.after) { S.after = null; this.roofElegy(); }
  }
  elegy7(part) { this.dlg.say({ text: L7.elegy[part], prio: STORY.prio.scream + 1, dur: 2.2, keep: 7, tag: 's7_' + part }); }
  say7(text, dur, keep, prio) { this.dlg.say({ who: SPEAKERS.lutong, text, prio: prio || STORY.prio.important, dur, keep, tag: 's7_' + text.slice(0, 4) }); }
  s7Live() { return this.live7 && this.laugh; }
  roofElegy() { this.dlg.say({ text: L7.elegy.roof, prio: STORY.prio.cut, dur: 2.2, keep: 3, tag: 's7_roof' }); }

  // 每帧（真实时间）：车顶飞起来以后，开着车放那一次大笑（放的时候模拟停住，放完接着开）
  frame(dt) {
    super.frame(dt);
    if (this.hud7) this.hud7.update(this.game);
    if (dt <= 0) return;
    this.live7 = true;
    const S = this.s7, G = this.game.G;
    if (S.roofT !== null && G && this.phase === 'play' && this.game.running() && G.t - S.roofT >= LAUGH_DELAY) this.roofLaugh(null);
  }
  // after：放完接着翻第几张结尾卡；null = 接着开车
  roofLaugh(after) {
    const S = this.s7; S.roofT = null;
    if (!this.laugh) { this.laughLog.push({ card: 'roof7', how: 'missing', sec: 0 }); if (after === null) S.after = this.clock + LAUGH_AFTER; return false; }
    S.laughing = true; S.then = after;
    this.phase = 'laugh'; this.cardIdx = -1; this.laughT = 0; this.laughSeen++;
    this.mood.force('calm');
    this.render();
    try { this.laugh.play({ onDone: () => this.laughDone('done') }); } catch (err) { console.error(err); this.laughDone('error'); return true; }
    if (!this.laugh.playing) this.laughDone('error');
    return true;
  }
  laughDone(how) {
    const S = this.s7;
    if (!S.laughing) { super.laughDone(how); return; }
    if (this.phase !== 'laugh') return;
    S.laughing = false;
    this.laughLog.push({ card: 'roof7', how, sec: +this.laughT.toFixed(2) });
    if (S.then !== null) { this.showEnding(S.then); return; }
    this.phase = 'play';
    this.mood.force(null);
    S.after = this.clock + LAUGH_AFTER;
    this.render(true);
  }
  // 大笑还没来得及放就到终点了：先放再翻第一张卡
  showEnding(i, opt = {}) {
    if (i === 0 && this.game.endInfo) CARDS.ending = this.game.endInfo.fuel ? ENDING7_FUEL : ENDING7;
    if (i === 0 && this.s7.roofT !== null && !opt.noLaugh && this.roofLaugh(0)) return;
    super.showEnding(i, opt);
  }

  resultHtml(sk) {
    const on = this.s7.log.filter((x) => x.why !== 'top').map((x) => PARTS_NAME[x.part]), top = this.s7.log.filter((x) => x.why === 'top').map((x) => PARTS_NAME[x.part]);
    CARDS.result.fact = (on.length ? '路上掉的：' + on.join('、') + '。' : '一样都没掉。') + (top.length ? '山顶一起掉的：' + top.join('、') + '。' : '') + (this.game.endInfo && this.game.endInfo.fuel ? '没油了，最后一截是推上来的，没赶上。' : '') + (this.game.G.blocks ? '零件挡住警车 ' + this.game.G.blocks + ' 次。' : '');
    return super.resultHtml(sk);
  }
}

export const PACK = { attach: (story) => { story.hud7 = new FuelHud7(); }, makeDriver: makeDriver7, Story: Story7, sound: (s) => new Sound7(s) };
