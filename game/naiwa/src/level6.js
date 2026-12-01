// 关卡定义：剧情第 6 段「回头」。规则可选项的说明在 logic.js 标 FIX6 的地方（C.oneWay），复用第 3 段的 narrow / gates / roadEnd / rural。
// 整段是一条两条道的山区单行路：1、2 道，全程没有对向、没有黄线、没有能拐出去的口。
//   去程 0~1520：和车流同向。800 羊群过路（路通下车）；1360~1420 危桥（只剩 2 道，右边那条）；1520 停住，掉头
//   回程 1520~5420：同一条路反着走，两条道都是迎面来的车。1620~1680 再过危桥（还是那条边，现在在左边，1 道）；路边有港湾（3 道）
//   终点 5420：羊群那里，路通坐在路边石头上
// 没有警察、没有电子眼、没有倒计时、没有大笑。掉头以后撞到 C.wreckAt（6）次就停了。
const SHEEP = 800, BR1 = [1360, 1420], TURN = 1520, FINISH = 5420;
const BR2 = [2 * TURN - BR1[1], 2 * TURN - BR1[0]];
// 港湾：[起点, 终点]，山壁那一侧（回程的右边）加宽 60 米
const BAYS = [2060, 2480, 2900, 3330, 3750, 4180, 4600, 5010].map((z) => [z, z + 64]);
// 车墙（间隔 64 的刚好够从中间换过去，36~38 的不够，得进港湾或者停下等）：玩家开到港湾前 190 米，远处几辆大车错开并排开过来
const WALLS = [[1, 2, 64], [2, 3, 38], [4, 3, 64], [5, 4, 36], [7, 3, 64]].map(([i, n, gap]) => ({ at: BAYS[i][0] - 190, z: BAYS[i][0] + 260, n, gap, v: 10 }));
// 每隔 step 米一段、长 len 米，强度循环取
function seq(a, b, step, len, ks) { const out = []; for (let z = a, i = 0; z + len < b; z += step, i++) out.push([z, z + len, ks[i % ks.length]]); return out; }
// 只有 1、2 道；港湾里多 3 道；危桥上只有一条道
function lanes() {
  const out = []; let z = -400;
  const cut = [...BAYS.map((b) => [b[0], b[1], 1, 3]), [...BR1, 2, 2], [...BR2, 1, 1]].sort((p, q) => p[0] - q[0]);
  for (const [a, b, lo, hi] of cut) { out.push({ a: z, b: a, lo: 1, hi: 2 }, { a, b, lo, hi }); z = b; }
  out.push({ a: z, b: 1e6, lo: 1, hi: 2 });
  return out;
}

export const LEVEL6 = {
  id: 'level6', n: 6,
  title: '回头', subtitle: '路通没在车上',
  deadline: 99999, lateGrace: 0, dropOffLen: 41, dropLane: 2,   // 终点停在路通跟前（他坐在终点后 13.5 米）
  noDeadline: true, noCops: true, deadlineText: '',
  view: { colorMode: 'own', skyOwn: '#dfe9ee', depthSlack: 8 },   // 白天
  hudDest: '路通',
  turnOnRoadEnd: true, ownHerd: true,
  seed: 20261130,
  seeds: [5, 1, 2, 3, 4],
  turnStart: null, genLen: null,
  roadEnd: TURN, bridges: [BR1, BR2], sheep: SHEEP, bays: BAYS,
  scenery: ['mount', 'mount', 'mount', 'mount', 'mount'],
  config: {
    trackLen: FINISH, tCap: 1200,
    segs: [
      { name: '单行山路', a: 0, b: SHEEP, tip: '单行路', limit: 15, slow: 9 },
      { name: '单行山路', a: SHEEP, b: TURN, tip: '前面有桥', limit: 15, slow: 9 },
      { name: '回头路', a: TURN, b: 2850, tip: '逆行', limit: 15, slow: 9 },
      { name: '盘山路', a: 2850, b: 4150, tip: '逆行', limit: 15, slow: 9 },
      { name: '来时的路', a: 4150, b: FINISH, tip: '逆行', limit: 15, slow: 9 },
    ],
    slowDensity: [1, 1, 1, 1, 1], onGapMul: [1, 1, 1, 1, 1],
    slowStart: 1, slowEndMul: 0,
    oncClear: { a: -1e6, b: 1e6, t: 1e6 },
    interZ: [], copPlan: [], jamPlan: [], brokenMin: 0, brokenMax: 0,
    copNoZone: [-2, -1], tunnel: [-20, -10],
    playerStart: { lane: 2, z: 0 },
    noEmerg: [[-200, 1e6]],
    narrow: lanes(),
    // 羊过路（规则是「赶鹅过路」那一套）：must = 停是强制的，路通下车以后羊至少再走 13 秒；放羊的在 190 米外就开始拦
    gates: [{ z: SHEEP, len: 14, fire: SHEEP - 190, herd: {
      from: 2.9, to: 0.1, w: 0.35, pre: 1.5, tail: 0.5, must: 13, extraN: 8, clearD: 220, clearV: 22,
      groups: [{ at: 0, dur: 5, n: 12 }, { at: 7.5, dur: 4, n: 8 }], lanes: [2, 1],
      side: 0.42, hold: 240, farStop: 10, stopGap: 2.5, noBorrow: 110,
      honkD: 80, honkFreeze: 2.5, honkMax: 10, crowdD: 1.2, crowdRate: 0.5, peckEvery: 2.2,
      burstV: 2, burstStuck: 2.2, burstFreeze: 4, rushV: 11, rushSec: 14, botGapD: 9, botNeed: 3.2,
    } }],
    roadEnd: { z: TURN, hold: 0.5, turn: 0.9 },
    allWrong: [[TURN + 2, FINISH + 1]],
    bridgeStop: 110,
    wreckAt: 6,
    oneWay: {
      once: true,   // 小车只让一次
      bays: BAYS, bridge1: BR1, bridge2: BR2, gate: 0,
      tail: { n: 4, back: 120, gap: 22, v: 11 },
      onc: { a: BR2[1] + 190, b: FINISH + 700, gap: [72, 168], v: [10, 14], truck: 0.2, wake: 420, end: TURN - 120 },
      walls: WALLS,
    },
    rural: [
      // 去程：和玩家同向，两条道都有；桥前并进 2 道，一辆一辆过
      { a: 60, b: SHEEP - 110, lane: 2, dir: 1, gap: [170, 270], v: [11, 14], veh: ['mcar', 'mcar', 'mtruck'], merge: { z: BR1[0] - 120, lane: 2 }, untilGo: true, wake: 260, end: TURN + 500 },
      { a: 150, b: SHEEP - 110, lane: 1, dir: 1, gap: [220, 330], v: [13, 15], veh: ['mcar'], merge: { z: BR1[0] - 120, lane: 2 }, untilGo: true, wake: 260, end: TURN + 500 },
      { a: SHEEP + 230, b: BR1[0] - 60, lane: 2, dir: 1, gap: [260, 360], v: [13, 15], veh: ['mcar', 'mtruck'], merge: { z: BR1[0] - 120, lane: 2 }, untilGo: true, wake: 260, end: TURN + 500 },
    ],
    // 弯和坡：规则不用，只给画面（bend）。[起点, 终点, 强度]
    track: {
      ramp: 35,
      curves: [[60, 240, 0.0030], [280, 460, -0.0034], [500, 660, 0.0026], [900, 1080, -0.0032], [1120, 1290, 0.0030], ...seq(1800, FINISH - 180, 230, 170, [-0.0040, 0.0042, -0.0038, 0.0044])],
      hills: [[100, 260, 0.06], [300, 470, 0.05], [920, 1180, 0.05], ...seq(1820, FINISH - 300, 390, 200, [0.08, 0.09])],
    },
  },
};
