// 关卡定义：剧情第 4 段「大雾」（上午）。高速因为大雾封了，所有车被赶上国道，前面只看得见几十米。
// 这一段独有的：
//   ① 雾（只影响画面：level.fog，见 world4.js）：车只看得见几十米，车灯看得远一些；
//   ② 电子眼拍不到（C.camBlind），警车走到 40 米才看得见（C.copVisMax）；
//   ③ 一辆飞快的大车（scriptTraf 的 guide）：跟着它不用看路，可它会急刹，开到镇子前拐走；第二辆在镇子后面；
//   ④ 一辆一直并排走在辅路上的车（scriptTraf 的 pace），雾散了才看清是警车。
// 没有教学段：倒计时从开局数。
const LEN = 3600;
const CLEAR = 3440;   // 雾散的位置

export const LEVEL4 = {
  id: 'level4',
  title: '大雾',
  subtitle: '高速封了，走国道',
  wreckFrame: { gap: 3.5 },   // WRECK：架子再撞一次就散；3.5 秒内的连撞并成一次（notes/wreck.md）
  deadline: 228,        // 开发者 196.35 秒占 86%（第一段 84%~88%），见 notes/seg4.md 第 17 节（暂定）
  lateGrace: 0,
  dropOffLen: 70,
  seed: 20261128,
  seeds: [26, 103, 83, 5, 86],
  genLen: null,
  airportSigns: false,
  deadlineText: '赶不上了',
  colorMode: 'own',     // 上午
  scenery: ['ramp', 'rural', 'town', 'rural', 'rural'],
  // 雾（只影响画面）：start 开始褪色、end 全褪成纸色、light 车灯和信号灯最远看到多远（离镜头的米数）；开到 clear 散开，用 clearSec 秒
  lightSight: 115,      // HUD 的红绿灯面板：雾里看得见灯才显示（灯离镜头 100 米开始变淡，镜头在车后约 13 米）
  fog: { start: 18, end: 78, light: 165, sideA: 19, sideB: 34, paper: '#e9e7df', clear: CLEAR, clearSec: 1.6 },

  config: {
    trackLen: LEN,
    tCap: 900,
    segs: [
      { name: '国道口',   a: 0,    b: 300,  tip: '高速封了',         limit: 12.5, slow: 6 },
      { name: '国道',     a: 300,  b: 1400, tip: '看不见前面',       limit: 15,   slow: 8.5 },
      { name: '镇子',     a: 1400, b: 2000, tip: '两个路口，雾里看灯', limit: 12.5, slow: 8 },
      { name: '雾最浓处', a: 2000, b: 3100, tip: '看不见前面',       limit: 15,   slow: 8.5 },
      { name: '国道尾',   a: 3100, b: LEN,  tip: '雾快散了',         limit: 15,   slow: 10 }
    ],
    slowDensity: [0.8, 0.8, 0.9, 0.75, 1.1],
    onGapMul: [0.9, 0.75, 0.9, 0.7, 1],
    onSpeeds: [13, 12],
    slowStart: 60,
    slowEndMul: 0.97,
    slowPairGap: 24,               // 慢车可以两道挨着走（雾里大家并排慢慢挪）
    oncSec: 700,
    truckRatio: 0.28,
    interZ: [1520, 1860, 2720],
    interOpt: [
      { red: 18 },
      { red: 18 },
      // 雾最浓处的孤零零一个路口：红灯到了才开始数（一次够说话的停）
      { fixed: true, red: 30, hold: { z: 2660, left: 26 } }
    ],
    camBlind: true,
    copVisMax: 40,
    intel: { missRate: 0.3, fakeRate: 0.15, lead: [330, 430], show: 7 },
    playerStart: { lane: 3, z: 0 },
    quietTo: 250,
    scriptTraf: [
      { id: 'guideA', lane: 5, z0: 470, v: 0, color: 3, truck: true, guide: { go: 330, v: 27, vFar: 17, near: 45, far: 70, brakeV: 5, brakeDur: 1.6, brakes: [760, 1110], jitter: 70, exit: 1370 } },
      { id: 'guideB', lane: 5, z0: 2110, v: 0, color: 1, truck: true, guide: { go: 1965, v: 28, vFar: 17, near: 45, far: 70, brakeV: 4, brakeDur: 1.8, brakes: [2380, 2560, 2960], jitter: 60, exit: 3180 } },
      { id: 'pacer', lane: 3, z0: 13, v: 0, color: 2, pace: { x: 6.7, off: 13, sway: 5 } }
    ],
    copPlan: [
      { a: 600,  b: 1350, n: [1, 1], covers: ['open', 'board'] },
      { a: 1420, b: 2000, n: [1, 1], covers: ['open'] },
      { a: 2150, b: 3050, n: [2, 2], covers: ['open', 'board'] }
    ],
    copNoZone: [-10, -5],
    tunnel: [-400, -390],          // 没有隧道
    jamPlan: [{ a: 3200, b: 3220, p: 1 }],   // 只有雾快散的地方一处
    jamLen: [100, 130],
    brokenMin: 2, brokenMax: 3,
    track: { ramp: 35, curves: [], hills: [] }
  }
};
