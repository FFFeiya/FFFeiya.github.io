// 剧情第 4 段「大雾」的文字和触发：台词、真心话、说明框、卡片；attach() 把它们挂到事件上。只读模拟。末尾的 PACK 交给关卡框架（levels.js）。
import { Events } from './events.js';
import { STORY } from './storyconfig.js';
import { LEVEL4 } from './level4.js';
import { makeSound4 } from './audio4.js';   // SND

// 车在动时的话（10 个字以内）。没列的沿用第一段的
const BARKS4 = {
  start:          { lines: ['看不见啊。', '你看得见吗？'] },
  wrongLane:      { lines: ['前面全是白的', '你看得见？', '我探头看着呢'] },
  redRun:         { lines: ['刚才那是灯？', '有灯！红的！', '红的红的！'] },
  camEscaped:     { lines: ['它拍不到我们', '雾真好。'] },
  tail:           { lines: ['雾里冒出个警车', '后面那个是警车'] },
  nearMiss:       { lines: ['我摸到他了', '后视镜还在吗', '他也没看见我们'] },
  jamLong:        { lines: ['前面那车也看不见', '我们动过吗？', '跟着吧，看不见'] },
  jamStuck:       { lines: ['全是双闪。', '又堵上了。'] },
  fifteen:        { lines: ['要比飞机晚了'] },
  deadlineMissed: { lines: ['飞机过去了。', '我听见飞机了'] },
  airport:        { lines: [] },
  laofeiFirst:    { who: 'laofei', lines: ['驾照。'] },
  laofeiAgain:    { who: 'laofei', lines: ['雾这么大。', '第几张了？'] },
  // 这一段独有的
  guideGo:        { lines: ['大车！跟着他！'] },
  guideGoSlow:    { lines: ['大车！他超速了'] },
  guideOn:        { lines: ['他坐得高，看得远', '跟着他就行'] },
  guideBrake:     { lines: ['刹车刹车刹车', '他刹了他刹了'] },
  guideLost:      { lines: ['跟丢了。', '灯没了。'] },
  guideExit:      { lines: ['他到家了。', '他拐了……'] },
  radar:          { lines: ['有灯！左边！'] },
  radar2:         { lines: ['不对，右边！'] },
  pacer1:         { lines: ['右边辅路有辆车'] },
  pacer2:         { lines: ['辅路那车还在'] },
  pacer3:         { lines: ['一直并排，有缘'] },
  pacerFast:      { lines: ['辅路那车也这么快'] },
  pacerStop:      { lines: ['辅路那车也停了'] },
  pacerCop:       { lines: ['……那是警车。'] },
};

const HONEST4 = [
  ['雾里没人看得见我们。', '……平时也没人看。'],
  ['我近视八百度。', '摘了眼镜，天天都是这个雾。'],
  ['我爸以前开大车。', '他说雾天就跟着前面的灯，别想别的。'],
  ['我妈昨晚发了条语音，五十八秒。', '我还没敢点开。'],
  ['毕业那年我投了两百份简历。', '一封回信都没有，也像这样。'],
  ['高考那天也是大雾。', '我早到了两个小时。'],
  ['你从来不问我回去干嘛。', '……不问也好。'],
];

const NAV4 = ['导航：高速因大雾封闭，请沿国道行驶。', '导航：前方能见度五十米。', '导航：前方镇区，两个路口。', '导航：雾区最浓路段，请勿超车。', '导航：前方拥堵，雾区即将结束。'];

// 说明框：数字和 level4.js（copVisMax 40）、logic.js（handleCam 的 camBlind、hgvStep）一致
const TIPS4 = [
  { id: 'fog', on: 'cue.fog', slow: true, prio: 4, dur: 6.5, once: true,
    title: '大雾', body: '车只看得见几十米，灯看得远一些：黄的是对面来的，红的是同方向的；一闪一闪的是双闪，那车几乎不动。雾里电子眼拍不到；可横着开过来的车，先看见的只是一道光。' },
  { id: 'guide', on: 'guidego', slow: true, prio: 5, preempt: true, dur: 6.5, once: true,
    title: '跟大车', body: '它开得快，会自己躲前面的车。跟在它后面，就等于借它的眼睛。可它会突然急刹，也会说拐就拐；追尾了算撞车。' },
  { id: 'fogcop', on: 'cue.fogCop', prio: 3, once: true, dur: 6,
    title: '雾里的警车', body: '停着的警车不开灯，到 40 米才看得见。开过它时「被盯上」过了红线，它一样开出来跟着你。导航漏报得比平时多。' },
];
const KEEP_TIPS = ['jam', 'unlic', 'tail2', 'rush'];

const CARDS4 = {
  title: { title: '第 4 段　大雾', hint: '空格 / 回车 开始　　L 看以前的对局' },
  opening: {
    lines: ['上午。大雾，高速封了，所有车都被赶上国道。', '导航：照现在的速度，比飞机晚到三分钟。', '路通把眼镜擦了一遍，没有用。奶蛙挂挡。'],
    hint: '空格 / 回车 出发',
  },
  arrested: { id: 'fog_arrested', lines: ['奶蛙被带走了。', '雾里只剩一副双闪。路通数着它，闪了四十七下。'] },
  ending: [
    { id: 'fog_late', when: 'late', pic: false, text: '停在雾里，四周全是双闪。卖泡面的大妈从雾里走出来，敲了敲车窗。', say: { who: '大妈', text: '泡面，十块。飞机早过去了。' } },
    { id: 'fog_clear', pic: false, text: '雾一下子散了。辅路上那辆并排开了一路的车，车顶有一排警灯。', say: { who: '路通', text: '……他刚才开得也不慢。' } },
    { id: 'fog_stare', laugh: true, text: '两边同时转头，对视。', say: { who: '老费', text: '又是你。' } },
  ],
  result: {
    title: '第 4 段　完', fact: '并排开了一路，谁也没看见谁。',
    early: '比倒计时早 {n} 秒', lateBy: '比倒计时晚 {n} 秒',
  },
};

function attach(story, game, tips) {
  let st = {}, lateFog = false;
  const reset = () => { lateFog = false; st = { r2: null, fog: false, cop: false, far: 0, cop2: false, lastPacer: -99, pn: 0, g: game.G }; };
  reset();
  const P = STORY.prio, live = () => story.phase === 'play' && game.G;
  // 没赶上：开到散雾的地方时已经过了限时，雾就不散，一直到「停在雾里」那张卡翻过去；散雾以后才过的限时，只在那张卡上回到雾里
  LEVEL4.fogHold = () => {
    if (story.phase === 'ending') { const c = CARDS4.ending[story.cardIdx]; return !!c && c.id === 'fog_late'; }
    return lateFog && ['play', 'arrival'].includes(story.phase);
  };
  Events.on('*', (e) => {
    if (e.kind === 'state' && e.to === 'countdown') reset();
    if (!live()) return;
    const d = story.dlg;
    switch (e.kind) {
      case 'guidego': d.bark(game.G.cars[0].v > 15 ? 'guideGo' : 'guideGoSlow', {}, { prio: P.important, keep: 1.5 }); break;   // 守着限速的人追不上它
      case 'guideon': d.bark('guideOn'); break;
      case 'guidebrake': if (e.gap > 0 && e.gap < 45) { story.mood.scream(story.clock); d.bark('guideBrake', {}, { prio: P.scream, scream: true, keep: 0.5 }); }; break;
      case 'guidelost': if (e.gap > 0) d.bark('guideLost'); break;
      case 'guideexit': if (e.gap > -10 && e.gap < 110) d.bark('guideExit', {}, { prio: P.important }); break;
    }
  });
  game.observers.push((G) => {
    if (!live()) return;
    if (st.g !== G) { reset(); st.g = G; }
    const p = G.cars[0], t = G.t, d = story.dlg;
    if (p.out || p.finished || G.cd > 0) return;
    if (!st.fog && p.z > 35) { st.fog = true; if (tips) tips.fire('cue.fog', {}); }
    if (!st.cop && p.z > 590) { st.cop = true; if (tips) tips.fire('cue.fogCop', {}); }
    // 雷达：在对向车道里，前面 60~120 米有灯
    if (p.x < 1.5 && p.v > 6 && p.z < LEVEL4.fog.clear) {
      const o = G.traf.find((q) => q.kind === 'onc' && q.z - p.z > 60 && q.z - p.z < 120);
      if (o && d.bark('radar', {}, { prio: P.important })) st.r2 = t + 1.5;
    }
    if (st.r2 !== null && t >= st.r2) { st.r2 = null; if (p.x < 1.5 && d.log.slice(-3).some((l) => BARKS4.radar.lines.includes(l.text) && t - l.t < 4)) d.bark('radar2', {}, { prio: P.important }); }
    // 并排的车
    const f = LEVEL4.fog;
    if (p.z < f.clear) {
      const pc = G.traf.find((q) => q.script && q.script.pace), seen = !!pc && pc.z - p.z > 4 && pc.z - p.z < 24;   // 说到它的时候它在画面里（辅路上，右前方）
      if (!st.pn && seen && t > 11 && p.v > 4 && !p.chase && p.pull <= 0 && t - (st.p1t || -9) > 4) { st.p1t = t; if (d.bark('pacer1', {}, { prio: P.important, keep: 1.5 })) { st.pn = 1; st.lastPacer = t; } }
      if (st.pn && seen && t > 22 && p.v > 8 && !p.chase && !p.tailBy && !d.cur && !d.queue.length && t - st.lastPacer > 45) {
        if (p.v > 20 && !st.fast) { st.fast = true; st.lastPacer = t; d.bark('pacerFast'); }
        else if (st.pn < 3) { st.lastPacer = t; d.bark('pacer' + (++st.pn)); }
      }
      const it = G.W.inters[p.intIdx];
      if (!st.stopped && st.pn && seen && t > 30 && p.v < 0.3 && p.pull <= 0 && it && it.z - p.z < 30) { st.stopped = true; d.bark('pacerStop', {}, { prio: P.important }); }
    } else if (st.late === undefined) { st.late = lateFog = game.deadlineClock() > LEVEL4.deadline; }
    else if (!lateFog && !st.cop2 && p.z > f.clear + 12) { st.cop2 = true; story.mood.scream(t); d.bark('pacerCop', {}, { prio: P.scream }); }
  });
}

export const PACK = {
  sound: makeSound4,   // SND
  barks: BARKS4, honest: HONEST4, nav: NAV4, cards: CARDS4, tips: TIPS4, keepTips: KEEP_TIPS,
  speakers: { laofei: '交警' },   // 路上拦人的是普通交警；老费只是并排走在辅路上的那辆，段尾才认出来
  deadlineText: { label: '追飞机还剩', missed: '赶不上了', no: '改签', dest: '出雾', arriveEarly: '开出雾区，倒计时还剩 {n} 秒', arriveLate: '开出雾区，倒计时过了 {n} 秒' },
  // crawlSegs：只有最后一段有堵车
  story: { crawlSegs: [4], cooldown: { jamLong: 34, pacerStop: 999, pacerCop: 999, radar: 14, guideLost: 12, guideOn: 25, guideBrake: 4, camEscaped: 10 } },
  attach,
  newRun(story) { story.score.navEst = LEVEL4.deadline + 180; },   // 开场卡上导航说「比飞机晚到三分钟」：结算卡上和它比
};
