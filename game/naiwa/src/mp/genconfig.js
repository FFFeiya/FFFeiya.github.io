// 多人模式关卡生成器的可调数值（gen.js 读）。单位：米、米/秒、秒。限速 × 4 = 屏幕上的时速。
// 只用规则（prototypes/_test/src_d4）里现成的东西拼：路段限速、路口和红灯（interOpt 的灯长 / 摄像头）、堵车（jamPlan）、
// 隧道（只能有一个）、警车（copPlan 随机放、导航会报；scriptCops 固定放、导航不报）、慢车、对向车、故障车。
// 说明和调参记录见 demo/notes/gen.md。

export const GENCONFIG = {
  // ---------- 一把多长 ----------
  targetSec: 255,          // 第一名到达的目标时间（秒）；一整局（含 30 秒收车）约五分钟
  fitTol: 0.03,            // 按估计时间拼长度时允许的误差（比例）
  stretchMin: 0.75,        // 为了凑时间，中间路段的长度最多缩到 / 放到原范围的这个倍数
  stretchMax: 1.3,
  paceScale: 1.0,          // 估计时间用的速度整体再乘这个数（批量模拟后校准）

  // ---------- 拼的约束 ----------
  minMiddle: 3,            // 中间至少几段
  maxMiddle: 9,
  needTypes: ['city', 'xway'],          // 中间至少各出现一次
  maxOf: { tunnel: 1, jam: 2, city: 3 }, // 每种最多几段（隧道规则里只能有一个）
  jamLike: ['jam', 'finalJam'],          // 「带堵车的段」：不能挨着放（隧道里有堵车时也算）

  // ---------- 生成后自检（静态，不跑模拟） ----------
  check: {
    estTol: 0.06,          // 估计时间离目标不超过这个比例
    minInters: 4,          // 全程至少几个路口
    minCops: 4,            // 全程至少几辆警车（导航报的 + 不报的）
    minJams: 1,
    gamblePerMin: [2.5, 9],  // 每分钟（按目标时间）值得赌的地方：路口 + 堵车 + 警车
  },
  maxTries: 24,            // 筛子：一个种子最多试几个子种子

  // ---------- 全局（写进 CONFIG） ----------
  tCap: 900,               // 一局最长（守规矩的车也要开得完）
  oncSec: 760,             // 对向车生成到 trackLen + 车速 × 这么多秒 × 0.8
  jamLen: [100, 140],      // 堵车队伍长度（堵点往前）
  slowStart: 120,

  // ---------- 路段模块 ----------
  // len 长度范围；limit 限速；slow 同向慢车速度；dens 慢车间距倍数（越小越多）；onc 对向车间距倍数；
  // pace 估计的第一名平均速度（只用来凑总长）；scenery 画面景物（和 level1 一样的几种）；
  // inters 路口：first 第一个离段头多远、gap 间距、tail 最后一个离段尾至少多远、n 固定个数（有 n 时按段长平分）、cam 有摄像头的概率、
  //        red / green 这个路口的红 / 绿灯秒数范围；cops 导航会报的随机警车数（copPlan）；hidden 导航不报的固定警车数（scriptCops）；
  // jams 堵车个数；jamAt 堵点在段里的位置（比例）
  modules: {
    open: {
      name: '环城路', tip: '先散开', scenery: 'xway', len: [380, 460], limit: 20, slow: 15, dens: 1.5, onc: 1.1, pace: 25.2,
      inters: null, cops: [0, 0], hidden: [0, 0], jams: [0, 0], role: 'start'
    },
    city: {
      name: '市区', tip: '路口多，红灯拍照，有警察', scenery: 'city', len: [520, 820], limit: 15, slow: 11, dens: 1.0, onc: 1.0, pace: 12.9,
      inters: { first: [70, 110], gap: [150, 210], tail: 90, cam: 0.7, red: [14, 20], green: [7, 10] },
      cops: [1, 2], hidden: [0, 0], covers: ['open', 'board', 'pier'], hiddenCovers: ['board', 'pier'], jams: [0, 0], role: 'middle', w: 1.5
    },
    xway: {
      name: '快速路', tip: '限速高，警察会跟车', scenery: 'xway', len: [700, 1150], limit: 25, slow: 17, dens: 0.85, onc: 0.9, pace: 24.7,
      inters: null, cops: [1, 1], hidden: [0, 1], covers: ['open', 'board', 'pier'], hiddenCovers: ['board', 'pier'], jams: [0, 0], role: 'middle', w: 1.2
    },
    jam: {
      name: '高架', tip: '前面堵车', scenery: 'xway', len: [520, 720], limit: 20, slow: 19, dens: 0.9, onc: 0.8, pace: 20.2,
      inters: null, cops: [0, 1], hidden: [0, 0], covers: ['board', 'pier'], hiddenCovers: ['board'], jams: [1, 2], jamAt: [[0.3, 0.45], [0.62, 0.72]], role: 'middle', w: 1
    },
    tunnel: {
      name: '隧道', tip: '隧道里没有警察', scenery: 'hill', len: [380, 460], limit: 18, slow: 17, dens: 1.2, onc: 1.3, pace: 20.8,
      inters: null, cops: [0, 0], hidden: [0, 0], jams: [0, 1], jamAt: [[0.4, 0.5]], tunnel: true, role: 'middle', w: 0.7
    },
    finalCity: {
      name: '机场路', tip: '最后几个路口', scenery: 'airport', len: [420, 520], limit: 15, slow: 14, dens: 1.1, onc: 1.0, pace: 14.0,
      inters: { n: 2, first: [110, 150], tail: 110, cam: 1, red: [12, 18], green: [7, 9] },
      cops: [1, 1], hidden: [0, 0], covers: ['open', 'board'], jams: [0, 0], role: 'final', w: 1
    },
    finalJam: {
      name: '机场高速', tip: '终点前堵车', scenery: 'airport', len: [480, 580], limit: 20, slow: 19, dens: 1.0, onc: 0.8, pace: 15.5,
      inters: { n: 1, first: [400, 440], tail: 50, cam: 1, red: [12, 16], green: [7, 9] },
      cops: [1, 1], hidden: [0, 0], covers: ['board'], jams: [1, 1], jamAt: [[0.22, 0.32]], role: 'final', w: 1
    }
  },

  // ---------- 批量评估的线（gen_eval.mjs 用；理由见 notes/gen.md） ----------
  lines: {
    // 单条路（筛子也用这一组）
    track: {
      t1Med: [230, 280],      // 这条路上第一名用时的中位数（目标 255 秒 ± 25）
      styleChance: 4,         // 下面这几种开法每种至少赢一场，或者至少有一场离第一名不到这么多秒
      // 「稳的」不在里面：它一次违章都不犯，现有规则下在任何路上都比第一名慢 40~55 秒（见 notes/gen.md「为什么稳的赢不了」），
      // 放进来的话筛子一条路都过不了。规则改了以后再加回来。
      styleChanceFor: ['rash', 'sly'],
      monopoly: 0.75,         // 一种开法赢的场数不能超过这个比例
      arrestMax: 0.35,        // 被带走的车（按车 × 场）不超过这个比例
      leadMin: 1,             // 平均每场领先换人至少几次
      flipMax: 0.75,          // 成对的两场（只差出发抖动）第一名不一样的比例不超过这个
    },
    // 建池筛子（gen_eval --pool）：先按 track 判第一批 16 场，再换一批掷骰 16 场、两批各按 track 判，两批合起来还要过这组更严的数，
    // 给「换一批掷骰再量还过」留出余地。复核和验收仍按 track 判。
    sieve: {
      quickT1: [218, 292],    // 头 8 场的第一名用时中位出了这个范围就不再往下跑（只省时间）
      t1Med: [238, 272], arrestMax: 0.30, flipMax: 0.65, monopoly: 0.70,
      minWins: 2,             // 合起来 32 场里，莽的、鸡贼、狂飙每种至少赢几场
    },
    // 全部路合起来
    all: {
      t1P50: [240, 270], t1P10: 215, t1P90: 295,
      styleMin: 0.2,          // 稳 / 莽 / 鸡贼各自拿第一的比例至少这么多
      style3Dev: 0.1,         // 三种之间（只看这三种赢的场）离三分之一最多差这么多
      allinMax: 0.3,          // 狂飙拿第一的比例不超过这个
      slotDev: 0.08,          // 四个起跑格各自拿第一的比例离 25% 最多差这么多
      flipMax: 0.35,
      leadMean: 2,
      closeShare: 0.3, closeSec: 5,   // 第一名和第二名差不到 closeSec 秒的场至少占这么多
      comebackMin: 0.25,      // 半程时领先的车最后没赢的场至少占这么多
      arrest: [0.05, 0.25],   // 被带走的比例（按车 × 场）
    }
  }
};
