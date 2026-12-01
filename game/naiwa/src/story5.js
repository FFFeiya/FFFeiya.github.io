// 剧情第 5 段「开道」的文字和触发：台词、真心话、说明框、卡片（包括中途拦停那张）；attach() 把它们挂到事件上。只读模拟。末尾的 PACK 交给关卡框架（levels.js）。
import { Events } from './events.js';
import { STORY } from './storyconfig.js';
import { Story } from './story.js';
import { makeDriver5 } from './testdrive5.js';
import { LEVEL5 } from './level5.js';
import { makeSound5 } from './audio5.js';   // SND

const BARKS5 = {
  start:          { lines: ['孩子没动。', '孩子还在发烧。'] },
  wrongLane:      { lines: ['后面有孩子！', '对面有车！'] },
  redRun:         { lines: ['红的红的！', '孩子也看见了'] },
  nearMiss:       { lines: ['孩子睁眼了', '后视镜还在吗'] },
  crash:          { lines: ['孩子！', '孩子没事吧', '没事没事没事'] },
  tail:           { lines: ['后视镜里有警灯', '后面跟上来了'] },
  jamLong:        { lines: ['孩子等不了啊', '我们动过吗？'] },
  fifteen:        { lines: ['要比飞机晚了'] },
  deadlineMissed: { lines: ['飞机先到了。'] },
  airport:        { lines: ['看见急诊了！'] },
  laofeiFirst:    { who: 'laofei', lines: ['驾照。'] },
  laofeiAgain:    { who: 'laofei', lines: ['又是你。'] },
  // 这一段独有的
  escortGo:       { lines: ['他是在给我们开道？'] },
  escortNear:     { lines: ['别撞他！那是警车！', '太近了太近了'] },
  escortFast:     { lines: ['他开得比我们快', '快快快跟上'] },
  escortYield:    { lines: ['他们都让了……', '都往右边靠了'] },
  escortRed:      { lines: ['红灯……他过了', '红灯可以过？'] },
  escortLost:     { lines: ['他走远了！', '前面又堵回去了！'] },
  escortHit:      { lines: ['你撞警车了！', '那是警车！'] },
  escortWait:     { lines: ['他停下等我们了'] },
};

const HONEST5 = [
  ['我小时候半夜发过一次烧。', '我妈背着我走到镇上。'],
  ['那个人从上车到现在没说过话。', '……抱得比我的书还紧。'],
  ['我烧退了，第一句话是问作业。', '我妈笑了，然后哭了。'],
  ['其实我也不知道孩子什么病。', '我就是不敢问。'],
  ['考试有标准答案。', '孩子发烧没有。'],
];

const NAV5 = ['导航：离开服务区，目的地儿童医院。', '导航：高速限速八十八，注意交警。', '导航：前方路口较多。', '导航：前方老城，道路拥堵。', '导航：前方到达儿童医院急诊。'];

// 说明框：数字和 level5.js 的 escort、logic.js escortStep / escortYield 一致
const TIPS5 = [
  { id: 'escort', on: 'escortgo', slow: true, prio: 6, preempt: true, dur: 7, once: true,
    title: '开道', body: '前面的车会往右让出左边这条道，红灯直接过，现在开始不算违章、不扣分。按住 W 跟紧：离警车越近它开得越快。' },
  { id: 'escort2', on: 'escortlost', prio: 4, once: true, dur: 6,
    title: '跟丢了', body: '离远了，让开的车会合回来。你落后很多它会慢下来等你。从前面的车中间钻过去，跟上它。' },
  { id: 'escort3', on: 'cue.escortRed', prio: 5, once: true, dur: 6,
    title: '警车过路口', body: '警车到路口前会收一下速度。贴得太近，它一收你就撞上了；撞上你自己会慢下来，它不会停。' },
];
const KEEP_TIPS = ['jam', 'unlic', 'tail2', 'rush', 'intel', 'emerg', 'hidden'];

const CARDS5 = {
  title: { title: '第 5 段　开道', hint: '空格 / 回车 开始　　L 看以前的对局' },
  opening: {
    lines: ['下午，服务区。后座上来一个抱着孩子的家长。孩子额头上贴着退热贴，手里攥着拨浪鼓。家长指了指导航上的儿童医院。', '导航：照现在的速度，比飞机晚到四分钟。', '孩子没有表情。奶蛙也没有。奶蛙挂挡。'],
    hint: '空格 / 回车 出发',
  },
  arrested: { id: 'escort_arrested', lines: ['奶蛙被带走了。', '家长抱着孩子在路边拦下一辆车，走了。'] },
  ending: [
    { id: 'vet_wait', pic: false, text: '医生把孩子抱进去。门关上了。四个人坐在塑料椅子上，谁也不说话。' },
    { id: 'vet_ok', text: '门开了。医生抱着孩子出来，口罩拉到下巴：', say: { who: '医生', text: '没事，吃撑了。' } },
    { id: 'vet_laugh', laugh: true, pic: false, text: '奶蛙又是那张脸。', say: { who: '路通', text: '……孩子也没笑。' } },
    { id: 'vet_fei', text: '老费靠在警车上。孩子的拨浪鼓，留在了仪表台上。', say: { who: '老费', onTime: '下一个路口我照样拦你。', late: '我都开道了你还能迟到。' } },
  ],
  result: {
    title: '第 5 段　完', fact: '后半程没有违章，也没有罚单。',
    early: '比倒计时早 {n} 秒', lateBy: '比倒计时晚 {n} 秒',
  },
};

function attach(story, game, tips) {
  let st = {};
  const reset = () => { st = { g: game.G, red: false, yield: false, hit: 0, wait: false, inter: -1 }; };
  reset();
  const P = STORY.prio, live = () => story.phase === 'play' && game.G;
  Events.on('*', (e) => {
    if (e.kind === 'state' && e.to === 'countdown') reset();
    if (!game.G) return;
    const d = story.dlg;
    if (e.kind === 'forcestop' && story.phase === 'play') { story.wantMid = true; return; }
    if (!live()) return;
    if (e.kind === 'escortgo') {
      const H = story.hon; if (H.act) { H.pend = { i: H.act.i, beat: Math.min(1, H.act.beat + (H.act.phase === 'gap' ? 1 : 0)) }; H.act = null; }   // 说到一半就走了：下次停车接着说
      d.clear(); d.bark('escortGo', {}, { prio: P.important, dur: 2.6 }); }
    else if (e.kind === 'escortlost') d.bark('escortLost', {}, { prio: P.important });
    else if (e.kind === 'crash' && e.what === '警车') { story.mood.scream(story.clock); d.bark('escortHit', {}, { prio: P.scream, scream: true }); }
  });
  game.observers.push((G) => {
    if (!live()) return;
    if (st.g !== G) { reset(); st.g = G; }
    const p = G.cars[0], d = story.dlg, S = G.escort;
    if (S && S.st !== 'wait') story.crawlT = 0;   // 刚停过车、刚起步慢，不是堵车：不说「我们动过吗」
    if (p.out || p.finished || !S || S.st !== 'lead') return;
    const gap = S.gap;
    // 路口：警车带着过红灯
    const it = G.W.inters[p.intIdx];
    if (it && st.inter !== it.id && it.z - p.z < 60 && it.z - p.z > 0) {
      st.inter = it.id;
      st.red = it;
      if (!st.tip3 && gap < 60) { st.tip3 = true; if (tips) tips.fire('cue.escortRed', {}); }
    }
    // 警车真的过了停止线、那一刻是红灯，才说
    if (st.red && S.u.z > st.red.z) { if (Drive.lightState(st.red, G.t).phase === 'r' && p.z < st.red.z && (st.rn || 0) < 2 && G.t - (st.nt ?? -99) > 2.6 && d.bark('escortRed', {}, { prio: P.important, keep: 1 })) st.rn = (st.rn || 0) + 1; st.red = null; }   // 一局最多说两次
    if (gap > 0 && gap < 14 && p.v > 14) { if (d.bark('escortNear')) st.nt = G.t; }
    else if (gap >= 14 && gap < 26 && G.t - (st.nt ?? -99) > 8 && p.v > 24 && S.u.v > p.v + 0.5) d.bark('escortFast');
    else if (gap > LEVEL5.config.escort.wait && S.u.v < 5 && !story.hon.act) d.bark('escortWait', {}, { prio: P.important });
    if (S.on && G.t - S.start > 6 && (st.yn || 0) < 2 && d.bark('escortYield')) st.yn = (st.yn || 0) + 1;
  });
}

// 中途拦停的卡：停稳以后的下一帧弹出，规则停着等（框架的 midHold），空格翻过去接着开。一张图分三句。
// 用框架「路上的卡片」那一套（phase = 'mid'、roadCard），只是不放大笑，所以不走 roadLaugh 的触发（on 永远不成立）。
// 快进 / 走查没有实时帧（dt = 0），不弹；回放里由 main.js 自动翻（F1-fix）。
const MID5 = [
  { id: 'escort_stop', text: '老费走到车窗前，往后座的孩子看了一眼。奶蛙、老费、孩子，三张脸对视。谁都没有表情。' },
  { id: 'escort_stop2', img: 'escort_stop', text: '老费合上了罚单本，走回警车，拉响了警笛。' },
];

class Story5 extends Story {
  newRun() { this.wantMid = false; super.newRun(); const v = this.game.G && LEVEL5.navEst[this.game.G.seed]; if (v) this.score.navEst = v; }
  frame(dt) {
    if (this.wantMid && dt > 0 && this.phase === 'play' && !this.road) {
      this.wantMid = false;
      this.road = { st: 'card', t: 0, i: -1, hold: true, then: null }; this.roadCard(0);
    }
    super.frame(dt);
  }
}

export const PACK = {
  sound: makeSound5,   // SND
  barks: BARKS5, honest: HONEST5, nav: NAV5, cards: CARDS5, tips: TIPS5, keepTips: KEEP_TIPS,
  deadlineText: { label: '追飞机还剩', missed: '赶不上了', no: '改签', dest: '儿童医院', arriveEarly: '到了儿童医院，倒计时还剩 {n} 秒', arriveLate: '到了儿童医院，倒计时过了 {n} 秒' },
  story: { crawlSegs: [1], cooldown: { escortNear: 18, escortFast: 25, escortYield: 60, escortRed: 30, escortLost: 8, escortHit: 4, escortWait: 60 } },
  roadLaugh: { id: 'seg5_stop', on: () => false, delay: 0, hold: true, cards: MID5 },
  Story: Story5, attach, makeDriver: makeDriver5,
};
