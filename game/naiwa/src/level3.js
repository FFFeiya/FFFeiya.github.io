// 关卡定义：剧情第 3 段「断头路」。规则可选项的说明在 logic.js 的 L3 那一块。
//   新高速 0~420：崭新、没有别的车。420 米处路没了，前面是菜地（C.roadEnd：玩家被停住，这时放大笑和大爷的卡片）
//   便道 / 乡道 420~3000：窄路，来回各一条道（C.narrow 只剩 1、2 道），没有应急车道
//     同向：拖拉机（慢），对向：拖拉机、三轮（C.rural）；十三辆同样被骗的车在路口挤着，一起走（C.rivals）
//     大爷的三轮走路肩带路（C.guide）：落后太远太久 = 跟丢
//     1700 米：赶鹅过路（C.gates 的 herd）：右边鹅圈、左边塘口，赶鹅的人拦车，鹅分两拨走、最后一只掉队。等 = 路通说真话；
//       钻两拨之间的空当 = 提前过去；扎进鹅群 / 顶着鹅 / 按喇叭 = 更慢。大白话见 demo/notes/geese.md
//   国道 3000~3400：恢复正常宽度，终点 3400
// 全程没有警察、没有电子眼、没有红绿灯。
const END = 420, OUT = 3000, GEESE = 1700, FINISH = 3400;
// FIXGOOSE：赶鹅过路的数（规则说明在 logic.js「赶鹅过路」那一块）。横向是车道单位：2 = 自己这条道，1 = 对面那条道
const HERD = {
  from: 2.8, to: 0.2, w: 0.33,           // 从右边路沿走到左边路沿，每秒 0.33 个车道宽（约 1.1 米 / 秒）
  pre: 0.8, tail: 0.5,                   // 赶鹅的人把竿横过来以后 0.8 秒领头的就上路；最后一只下了路 0.5 秒他才让开
  groups: [{ at: 0, dur: 4.6, n: 12 }, { at: 12.0, dur: 2.2, n: 6 }],   // 两拨：大的 12 只，小的 6 只（带着小鹅）；中间每条道各有 4.4 秒的空当
  strag: { at: 16.0, stopX: 2.0, wait: 1.2, back: 1.1, run: 0.8 },      // 掉队的一只：走到自己这条道中间站住、掉头往回、被赶了才跑
  lanes: [2, 1], side: 0.42, hold: 240, farStop: 10, stopGap: 2.5, noBorrow: 110,
  honkD: 80, honkFreeze: 2.5, honkMax: 10, npcHonkAt: 5, npcFreeze: 1.5,   // 喇叭：鹅停下来回头叫 2.5 秒（最多一共多等 10 秒）；排队的车里有人先按一次
  crowdD: 1.2, crowdRate: 0.5, peckEvery: 2.2,                            // 车头离鹅 1.2 米内：被啄，鹅只走一半快
  burstV: 2, burstStuck: 2.2, burstFreeze: 4,                             // 车速 2 米 / 秒以上扎进去：停 2.2 秒，鹅乱 4 秒
  rushV: 11, rushSec: 14,                                                 // 鹅过完以后 14 秒内，排在队里的拖拉机 / 三轮按 11 米 / 秒走（不压着后面的车）
  botGapD: 9, botNeed: 3.2,                                               // 莽的 / 狂飙排在最前面、空当还够 3.2 秒才钻
};
const DEADLINE = 232;   // FIXGOOSE：总控定的（开发者那一局按新的鹅估 195 秒，÷ 84%~88% = 222~232，取 232）；车流合并后终定                  // 从路的尽头放行那一刻算
const RIVALS = [                       // 排在最前面的先写；颜色只影响画面
  ['rash', '面包车', '#e8e4da'], ['steady', '白轿车', '#c9d4dc'], ['sly', '皮卡', '#b5532f'], ['steady', '出租车', '#3d7a4a'], ['rash', '越野车', '#4a4f57'],
  ['steady', '灰轿车', '#8d949c'], ['sly', '网约车', '#2f4f7a'], ['steady', '小货车', '#d8b04a'], ['rash', '红轿车', '#a83232'], ['sly', '两厢车', '#7a9cb8'],
  ['steady', '商务车', '#50463c'], ['rash', '老轿车', '#b8a68a'], ['sly', '房车', '#f0f0ec'],
];

export const LEVEL3 = {
  id: 'level3', n: 3,
  title: '断头路', subtitle: '跟住前面那辆三轮',
  wreckFrame: { gap: 3.5 },   // WRECK：架子再撞一次就散；3.5 秒内的连撞并成一次（notes/wreck.md）
  deadline: DEADLINE, lateGrace: 0, dropOffLen: 70,
  hudDest: '国道', deadlineText: '', noCops: true,
  turnOnRoadEnd: true,   // 倒计时从路的尽头放行那一刻数（game.js）
  view: { colorMode: 'own', skyOwn: '#f4dcc0', lightAz: 50, lightEl: 24, depthSlack: 8 },   // 清晨：暖色天空、低太阳（覆盖 viewconfig 同名键）
  seed: 20261129,
  seeds: [55, 33, 53, 4, 1],
  turnStart: null, genLen: null,
  roadEnd: END, narrowEnd: OUT, geese: GEESE,
  scenery: ['xway', 'field', 'village', 'pond', 'field', 'guodao'],
  config: {
    trackLen: FINISH, tCap: 900,
    segs: [
      { name: '新高速', a: 0, b: END, tip: '刚通车', limit: 22, slow: 20 },
      { name: '菜地便道', a: END, b: 900, tip: '来回各一条道', limit: 8, slow: 5 },
      { name: '村道', a: 900, b: GEESE, tip: '来回各一条道', limit: 10, slow: 5 },
      { name: '塘边路', a: GEESE, b: 2400, tip: '来回各一条道', limit: 10, slow: 5 },
      { name: '田埂路', a: 2400, b: OUT, tip: '来回各一条道', limit: 10, slow: 5 },
      { name: '国道', a: OUT, b: FINISH, tip: '出来了', limit: 18, slow: 14 },
    ],
    slowDensity: [1, 1, 1, 1, 1, 1], onGapMul: [1, 1, 1, 1, 1, 1],
    slowStart: 1, slowEndMul: 0,                       // 没有随机慢车
    oncClear: { a: -1e6, b: 1e6, t: 1e6 },             // 没有随机对向车（全部由 rural 管）
    interZ: [], copPlan: [], jamPlan: [], brokenMin: 0, brokenMax: 0,
    copNoZone: [-2, -1], tunnel: [-20, -10],
    playerStart: { lane: 2, z: 0 },
    narrow: [{ a: END, b: OUT, lo: 1, hi: 2 }],
    roadEnd: { z: END, hold: 0.5 },
    gates: [{ z: GEESE, len: 5, fire: GEESE - 190, herd: HERD }],   // fire 190 米：这一段最快也来不及在鹅走到对面那条道之前冲过去   // FIXGOOSE：原来是 { len: 14, fire: GEESE - 70, half: 13, all: 26 }
    guide: { z0: END + 14, x: 2.85, v: 12.5, near: 45, far: 110, farV: 9.5, maxV: 27, lostGap: 170, lostSec: 12, endZ: FINISH + 8, deadline: DEADLINE },   // FIX3：在终点线后面等（原来停在线前 30 米，车身压着国道最右边那条道，跟在后面的车会顶着它停住）
    rivals: RIVALS.map(([key, name, color], i) => ({ key, name, color, lane: 2, z: END + 30 + (RIVALS.length - 1 - i) * 10, delay: 0.4 + i * 0.5 })),
    rural: [
      { a: 720, b: GEESE - 60, lane: 2, dir: 1, gap: [110, 200], v: [4.5, 6], veh: ['tractor'], end: OUT - 60, wake: 260 },
      { a: GEESE + 60, b: OUT - 160, lane: 2, dir: 1, gap: [110, 200], v: [4.5, 6], veh: ['tractor', 'tractor', 'trike'], end: OUT - 60, wake: 260 },
      { a: 640, b: OUT + 900, lane: 1, dir: -1, gap: [90, 210], v: [5, 8], veh: ['tractor', 'trike', 'trike'], end: END + 10, wake: 340 },
      { a: OUT + 120, b: OUT + 1300, lane: 0, dir: -1, gap: [60, 130], v: [13, 17], veh: ['mtruck'], end: OUT + 15, wake: 320 },   // 国道对面外侧道的大货车（路通那句「看见大车了！」）
    ],
    ai: Object.assign({}, CONFIG.ai, { rash: Object.assign({}, CONFIG.ai.rash, { gapTake: true }) /* FIXGOOSE：莽的、狂飙会钻鹅群的空当 */, allin: Object.assign({}, CONFIG.ai.allin, { gapTake: true, borrowTtc: 2.0, returnTtc: 1.2, safeTtc: 0.9, maxBorrow: 40 }) }),   // 这一段没有灯和警察，狂飙比莽的多赌的只有借道：空当更小也借、借得更久
    scriptIntel: [
      { z: 120, claim: 560, text: '导航：前方畅通，保持直行' },
      { z: 800, claim: 1250, text: '导航：前方 450 米有警察' },
      { z: 1300, claim: 1600, text: '导航：您已驶入服务区' },
      { z: 2000, claim: 2400, text: '导航：前方 400 米有警察' },
      { z: 2600, claim: 2900, text: '导航：请在前方路口掉头' },
    ],
    track: { ramp: 35, curves: [], hills: [] },
  },
};
