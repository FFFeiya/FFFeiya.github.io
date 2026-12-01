// 关卡定义：剧情第 5 段「开道」（下午）。服务区 → 高速 → 市区儿童医院急诊。后座多了一个抱着生病婴儿的家长。
// 前半段（0 ~ ESC）：照常开，路上有警车。开到 ESC 一次指定的拦停（不开罚单），老费看了一眼孩子，拉响警笛在前面开道。
// 后半段：C.escort：跟着警车开。前面的车让道，红灯直接过，贴得越近它开得越快，离远了它等你、让开的车合回来；不算违章。
// 没有教学段：倒计时从开局数。
const LEN = 4600, ESC = 2050;

export const LEVEL5 = {
  id: 'level5',
  title: '开道',
  subtitle: '送孩子去急诊',
  wreckFrame: { gap: 3.5 },   // WRECK：架子再撞一次就散；3.5 秒内的连撞并成一次（notes/wreck.md）
  deadline: 240,        // 开发者实测 203.0（旧规则），新车流下估 204~208，用掉 85%~87%，见 notes/seg5.md 第 17 节
  lateGrace: 0,
  dropOffLen: 70,
  seed: 20261128,
  seeds: [35, 112, 165, 103, 158],
  // 守规矩开到终点要几秒（脚本司机 obey 跑出来的），结算卡「比导航预计的快」用。规则或种子一改就要重算
  navEst: { 35: 467.6, 112: 463.4, 165: 460.1, 103: 447.9, 158: 478.4, 20261128: 472.9 },
  genLen: null,
  airportSigns: false,
  deadlineText: '赶不上了',
  colorMode: 'own',     // 下午
  scenery: ['xway', 'xway', 'city', 'resid', 'city'],
  escortZ: ESC,

  config: {
    trackLen: LEN,
    tCap: 900,
    segs: [
      { name: '服务区出口', a: 0,    b: 250,  tip: '出服务区',     limit: 10, slow: 8 },
      { name: '高速',       a: 250,  b: 2400, tip: '有警车',       limit: 22, slow: 14 },
      { name: '市区',       a: 2400, b: 3200, tip: '红灯多',       limit: 15, slow: 9 },
      { name: '老城',       a: 3200, b: 4000, tip: '堵',           limit: 12.5, slow: 7 },
      { name: '医院路',     a: 4000, b: LEN,  tip: '最后一段',     limit: 12.5, slow: 8 }
    ],
    slowDensity: [1, 0.6, 0.7, 0.6, 0.7],
    onGapMul: [1.2, 0.9, 0.8, 0.8, 0.9],
    slowStart: 60,
    slowEndMul: 0.97,
    oncSec: 700,
    interZ: [2620, 2960, 3330, 3640, 3960, 4280],
    playerStart: { lane: 3, z: 0 },
    quietTo: 200,
    copPlan: [
      { a: 500, b: 1800, n: [3, 3], covers: ['open', 'board', 'pier'] }
    ],
    copNoZone: [1850, 9999],
    tunnel: [-400, -390],
    jamPlan: [{ a: 1180, b: 1220, p: 1 }, { a: 3440, b: 3460, p: 1 }],
    jamLen: [110, 140],
    brokenMin: 1, brokenMax: 2,
    escort: { z: ESC, hold: 2.5, lane: 2, vMin: 13, vMax: 34, vWait: 3, dmgKeep: 0.85, gNear: 11, gFar: 45, wait: 75, interK: 0.62, interLook: 45, lookAhead: 130, keep: 32, stopAt: LEN - 60 },
    track: { ramp: 35, curves: [], hills: [] }
  }
};
